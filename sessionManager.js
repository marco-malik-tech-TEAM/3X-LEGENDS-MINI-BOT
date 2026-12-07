'use strict';

/**
 * 3X LEGENDS MINI BOT — sessionManager.js
 * Manages unlimited independent WhatsApp sessions (one per user).
 * Supports both QR code and Pairing Code connection methods.
 */

const { Boom } = require('@hapi/boom');
const pino = require('pino');
const fs = require('fs');
const fse = require('fs-extra');
const path = require('path');
const QRCode = require('qrcode');

const settings = require('./settings');
const config = require('./config');
const { handleMessages, handleGroupParticipantUpdate } = require('./main');
const { getBaileys } = require('./lib/baileys');
const { normalizePhoneNumber } = require('./lib/phone');

// Active sessions map: sessionId → { sock, store, status, connectedAt, ... }
const activeSessions = new Map();

// Socket.IO instance — set by server.js
let io = null;
function setIO(ioInstance) { io = ioInstance; }

function getSessionDir(sessionId) {
    return path.join(config.SESSION_DIR, sessionId);
}

function emitToSession(sessionId, event, data) {
    if (io) io.to(sessionId).emit(event, data);
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function readDataFlag(file, def) {
    try {
        const f = path.join(process.cwd(), 'data', file);
        if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f));
    } catch (e) {}
    return def;
}

async function createSession(sessionId, usePairingCode = false, phoneNumber = null) {
    const {
        default: makeWASocket,
        DisconnectReason,
        useMultiFileAuthState,
        makeInMemoryStore,
        fetchLatestBaileysVersion,
    } = await getBaileys();
    if (phoneNumber) phoneNumber = normalizePhoneNumber(phoneNumber);
    if (activeSessions.has(sessionId)) {
        console.log(`[SessionManager] Session ${sessionId} already exists.`);
        return;
    }

    if (settings.maxSessions > 0 && activeSessions.size >= settings.maxSessions) {
        emitToSession(sessionId, 'error', { message: '❌ Server is full. Please try again later.' });
        return;
    }

    const sessionDir = getSessionDir(sessionId);
    await fse.ensureDir(sessionDir);

    const logger = pino({ level: 'silent' });

    // In-memory store (used for antidelete + message retries)
    let store = null;
    let storeTimer = null;
    try {
        if (typeof makeInMemoryStore === 'function') {
            store = makeInMemoryStore({ logger });
            const storeFile = path.join(sessionDir, 'store.json');
            if (fs.existsSync(storeFile)) { try { store.readFromFile(storeFile); } catch (e) {} }
            storeTimer = setInterval(() => {
                try { store.writeToFile(storeFile); } catch (e) {}
            }, 15000);
        }
    } catch (e) {
        store = null;
    }

    const { state, saveCreds } = await useMultiFileAuthState(sessionDir);
    let credentialWrite = Promise.resolve();
    const persistCreds = () => {
        credentialWrite = credentialWrite.then(() => saveCreds()).catch((err) => {
            console.error(`[SessionManager] Credential save failed for ${sessionId}: ${err.message}`);
        });
        return credentialWrite;
    };

    let version;
    try { ({ version } = await fetchLatestBaileysVersion()); } catch (e) { version = undefined; }

    const sock = makeWASocket({
        ...(version ? { version } : {}),
        logger,
        printQRInTerminal: false,
        auth: state,
        // Use a Linux/Chrome identity in Railway containers. The macOS
        // profile can produce pairing codes that WhatsApp rejects in cloud
        // environments.
        browser: ['Ubuntu', 'Chrome', '20.0.04'],
        connectTimeoutMs: 60000,
        defaultQueryTimeoutMs: 30000,
        keepAliveIntervalMs: 20000,
        emitOwnEvents: true,
        fireInitQueries: true,
        markOnlineOnConnect: false,
        generateHighQualityLinkPreview: true,
        getMessage: async (key) => {
            if (store) {
                const msg = await store.loadMessage(key.remoteJid, key.id);
                return msg?.message || undefined;
            }
            return undefined;
        },
    });

    if (store) store.bind(sock.ev);

    activeSessions.set(sessionId, {
        sock,
        store,
        status: 'connecting',
        connectedAt: null,
        phoneNumber: phoneNumber || null,
        storeTimer,
    });

    // --- Pairing Code flow ---------------------------------------------------
    let pairingRequested = false;
    let pairingInProgress = false;
    async function requestPairing() {
        if (pairingRequested || pairingInProgress || !phoneNumber) return;
        pairingInProgress = true;
        const num = phoneNumber.replace(/[^0-9]/g, '');
        for (let attempt = 1; attempt <= 3; attempt++) {
            try {
                // WhatsApp must finish its initial handshake before accepting
                // requestPairingCode; calling it immediately often returns an
                // unusable code or a generic "couldn't link device" error.
                await sleep(attempt === 1 ? 3500 : 4000);
                const code = await sock.requestPairingCode(num);
                if (!code) throw new Error('WhatsApp returned an empty pairing code');
                const rawCode = String(code).replace(/[^A-Za-z0-9]/g, '');
                const formatted = rawCode.match(/.{1,4}/g)?.join('-');
                if (!formatted) throw new Error('WhatsApp returned an invalid pairing code');
                pairingRequested = true;
                emitToSession(sessionId, 'pairing_code', { code: formatted, rawCode });
                console.log(`[SessionManager] Pairing code generated for session ${sessionId}`);
                return;
            } catch (err) {
                console.error(`[SessionManager] Pairing attempt ${attempt} failed: ${err.message}`);
                if (attempt === 3) {
                    emitToSession(sessionId, 'error', { message: 'Failed to generate pairing code. Check the phone number and try again.' });
                    await destroySession(sessionId);
                    try { await fse.remove(sessionDir); } catch (e) {}
                }
            }
        }
        pairingInProgress = false;
    }
    const wantsPairing = usePairingCode && phoneNumber && !sock.authState.creds.registered;

    // --- Connection update handler ------------------------------------------
    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;

        // Pairing: ask for the code as soon as the socket starts talking to WhatsApp
        // Baileys emits `qr` in pairing-code mode too. This is the reliable
        // signal that the socket is ready to accept requestPairingCode.
        if (wantsPairing && (qr || connection === 'connecting')) {
            requestPairing().catch(() => {});
        }

        if (qr && !usePairingCode) {
            try {
                const qrDataURL = await QRCode.toDataURL(qr, { width: 300, margin: 2 });
                emitToSession(sessionId, 'qr', { qr: qrDataURL });
            } catch (e) {
                emitToSession(sessionId, 'qr', { qr });
            }
        }

        if (connection === 'open') {
            const session = activeSessions.get(sessionId);
            if (session) {
                session.status = 'connected';
                session.connectedAt = new Date();
            }
            await persistCreds();
            console.log(`[SessionManager] ✅ Session ${sessionId} connected!`);

            emitToSession(sessionId, 'connected', {
                message: `Connected Successfully! ${settings.botName} is now active.`,
                sessionId
            });

            // Welcome message to the linked number (once per session)
            try {
                const flag = path.join(sessionDir, 'welcome_sent');
                const me = sock.user?.id;
                if (me && !fs.existsSync(flag)) {
                    const jid = me.split(':')[0].split('@')[0] + '@s.whatsapp.net';
                    await sock.sendMessage(jid, {
                        text: `✅ *${settings.botName}* connected successfully!\n\nType *${settings.prefix}help* to see all commands.\n\n${settings.footer}`
                    });
                    fs.writeFileSync(flag, '1');
                }
            } catch (e) {}

            setTimeout(() => emitToSession(sessionId, 'reset_ui', {}), 5000);
        }

        if (connection === 'close') {
            const reason = new Boom(lastDisconnect?.error)?.output?.statusCode;
            console.log(`[SessionManager] ⚠️ Session ${sessionId} closed. Reason: ${reason}`);

            if (reason === DisconnectReason.loggedOut || reason === DisconnectReason.badSession || reason === 401) {
                // Credentials are no longer valid → forget them completely
                console.log(`[SessionManager] 🔴 Session ${sessionId} logged out — removing.`);
                emitToSession(sessionId, 'logged_out', { message: 'Session logged out. Please reconnect.' });
                await destroySession(sessionId);
                try { await fse.remove(getSessionDir(sessionId)); } catch (e) {}
            } else if (reason === DisconnectReason.connectionReplaced) {
                await destroySession(sessionId);
            } else {
                // restartRequired (normal right after pairing), connectionLost, timedOut, etc.
                const quick = reason === DisconnectReason.restartRequired;
                console.log(`[SessionManager] 🔄 Session ${sessionId} reconnecting...`);
                await destroySession(sessionId);
                setTimeout(() => {
                    createSession(sessionId, false, null).catch(e => console.error('[SessionManager] reconnect failed:', e.message));
                }, quick ? 500 : 5000);
            }
        }
    });

    // --- Credentials update ---
    sock.ev.on('creds.update', persistCreds);

    // --- Message handler ---
    sock.ev.on('messages.upsert', async (chatUpdate) => {
        try {
            if (chatUpdate.type !== 'notify') return;

            // Antidelete: forward deleted messages to the bot's own chat
            try {
                const m = chatUpdate.messages?.[0];
                const proto = m?.message?.protocolMessage;
                if (proto && proto.type === 0 && readDataFlag('antidelete.json', { enabled: false }).enabled && store) {
                    const orig = await store.loadMessage(m.key.remoteJid, proto.key?.id);
                    if (orig?.message && !orig.key.fromMe) {
                        const me = sock.user.id.split(':')[0] + '@s.whatsapp.net';
                        const who = (orig.key.participant || orig.key.remoteJid || '').split('@')[0];
                        await sock.sendMessage(me, { text: `🗑️ *Antidelete*\nFrom: @${who}\nChat: ${m.key.remoteJid}`, mentions: [(orig.key.participant || orig.key.remoteJid)] });
                        await sock.sendMessage(me, { forward: orig }).catch(() => {});
                    }
                }
            } catch (e) {}

            // Baileys may deliver more than one notify message in a batch.
            // Process each message separately so no manually typed command is
            // silently skipped when WhatsApp groups events together.
            for (const message of (chatUpdate.messages || [])) {
                await handleMessages(sock, { ...chatUpdate, messages: [message] }, false, sessionId);
            }
        } catch (err) {
            console.error(`[Session ${sessionId}] Message error:`, err.message);
        }
    });

    // --- Group participant update ---
    sock.ev.on('group-participants.update', async (update) => {
        try {
            await handleGroupParticipantUpdate(sock, update, sessionId);
        } catch (err) {
            console.error(`[Session ${sessionId}] Group update error:`, err.message);
        }
    });

    // --- Call handler (anticall) ---
    sock.ev.on('call', async (calls) => {
        try {
            if (!readDataFlag('anticall.json', { enabled: false }).enabled) return;
            for (const call of calls) {
                if (call.status === 'offer') {
                    await sock.rejectCall(call.id, call.from);
                    await sock.sendMessage(call.from, {
                        text: `📵 *Auto-Rejected Call*\nCalls are blocked on ${settings.botName}.`
                    });
                }
            }
        } catch (err) {}
    });

    return sock;
}

async function destroySession(sessionId) {
    const session = activeSessions.get(sessionId);
    if (session) {
        if (session.storeTimer) clearInterval(session.storeTimer);
        try { session.sock?.ev?.removeAllListeners?.(); } catch (e) {}
        try { session.sock?.end?.(undefined); } catch (e) {}
    }
    activeSessions.delete(sessionId);
    console.log(`[SessionManager] Session ${sessionId} released from memory.`);
}

// Restart only WhatsApp sockets. Do not terminate the Node process: Railway
// kills a detached child when the parent exits, which caused admin restarts to
// look like failed deployments. Saved auth files remain untouched.
async function restartAllSessions() {
    const ids = [...activeSessions.keys()];
    for (const sessionId of ids) await destroySession(sessionId);
    await sleep(500);
    await restoreAllSessions();
    return ids.length;
}

function getActiveSessions() {
    return activeSessions.size;
}

// Full detail per session, for the admin panel's "Connected Users" list.
function getSessionDetails() {
    const list = [];
    for (const [sessionId, session] of activeSessions.entries()) {
        let phone = null;
        try { phone = session.sock?.user?.id ? session.sock.user.id.split(':')[0].split('@')[0] : null; } catch (e) {}
        list.push({
            sessionId,
            phone,
            status: session.status || 'unknown',
            connectedAt: session.connectedAt || null,
        });
    }
    return list;
}

// Restore all existing sessions on startup
async function restoreAllSessions() {
    const sessionsDir = config.SESSION_DIR;
    if (!fs.existsSync(sessionsDir)) return;

    const dirs = fs.readdirSync(sessionsDir).filter(d => {
        try { return fs.statSync(path.join(sessionsDir, d)).isDirectory(); } catch (e) { return false; }
    });

    let restored = 0;
    for (const sessionId of dirs) {
        try {
            const credsFile = path.join(sessionsDir, sessionId, 'creds.json');
            let linked = false;
            try {
                const c = JSON.parse(fs.readFileSync(credsFile, 'utf8'));
                linked = !!(c?.me?.id || c?.registered);
            } catch (e) {}
            if (!linked) {
                // Abandoned (never linked) session folder → clean it up
                await fse.remove(path.join(sessionsDir, sessionId));
                continue;
            }
            console.log(`[SessionManager] Restoring session: ${sessionId}`);
            await createSession(sessionId, false, null);
            restored++;
            await sleep(2000); // avoid rate limiting
        } catch (err) {
            console.error(`[SessionManager] Failed to restore session ${sessionId}:`, err.message);
        }
    }
    console.log(`[SessionManager] Restored ${restored} session(s).`);
}

module.exports = {
    createSession,
    destroySession,
    restartAllSessions,
    getActiveSessions,
    getSessionDetails,
    restoreAllSessions,
    setIO,
    activeSessions,
};
