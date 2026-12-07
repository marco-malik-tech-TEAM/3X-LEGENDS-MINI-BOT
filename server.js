'use strict';

/**
 * 3X LEGENDS MINI BOT — server.js
 * Public multi-user WhatsApp bot web server.
 * Handles QR code and Pairing Code connection flows.
 */

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const fs = require('fs');
const fse = require('fs-extra');
const { v4: uuidv4 } = require('uuid');

const { createSession, restoreAllSessions, restartAllSessions, setIO, getActiveSessions, getSessionDetails } = require('./sessionManager');
const config = require('./config');
const settings = require('./settings');
const adminAuth = require('./admin/auth');
const { createAdminRouter } = require('./admin/routes');
const { normalizePhoneNumber } = require('./lib/phone');

const app = express();
const server = http.createServer(app);
const runtimeLogs = [];
const keepLog = (level, args) => {
    const line = `[${new Date().toISOString()}] ${args.map(a => {
        if (typeof a === 'string') return a;
        try { return JSON.stringify(a); } catch (e) { return String(a); }
    }).join(' ')}`;
    runtimeLogs.push({ level, line });
    if (runtimeLogs.length > 500) runtimeLogs.splice(0, runtimeLogs.length - 500);
};
for (const level of ['log', 'warn', 'error']) {
    const original = console[level].bind(console);
    console[level] = (...args) => { keepLog(level, args); original(...args); };
}
const io = new Server(server, {
    cors: { origin: '*', methods: ['GET', 'POST'] },
    transports: ['websocket', 'polling']
});

// Set IO instance in session manager
setIO(io);

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Ensure directories exist
fse.ensureDirSync(config.SESSION_DIR);
fse.ensureDirSync(config.DATA_DIR);
fse.ensureDirSync(config.TEMP_DIR || './temp');

// Admin account: created once on first boot. Set ADMIN_EMAIL / ADMIN_PASSWORD
// as environment variables on Railway to use your own — they always take
// priority over the defaults below.
adminAuth.ensureAccount({
    email: 'am77857866@gmail.com',
    password: 'MALIK.7866', // change this from the admin panel after first login
});

// Restart WhatsApp sessions without exiting the Railway process. Auth files
// remain on disk, so every linked user is restored after code/file changes.
let restarting = false;
async function restartBot() {
    if (restarting) return { ok: false, message: 'Restart already running' };
    restarting = true;
    console.log('[Admin] Restarting WhatsApp sessions in-process...');
    try {
        const count = await restartAllSessions();
        console.log(`[Admin] Restored ${count} WhatsApp session(s).`);
        return { ok: true, count };
    } finally { restarting = false; }
}

// --- Routes ---

// Health check
app.get('/api/health', (req, res) => {
    res.json({
        status: 'online',
        bot: settings.botName,
        version: settings.version,
        owners: settings.ownerNames,
        activeSessions: getActiveSessions(),
        timestamp: new Date().toISOString()
    });
});

// Main page
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Admin panel
app.use('/admin/api', createAdminRouter({ getSessionDetails, restartBot, getRuntimeLogs: () => runtimeLogs.slice(-200) }));
app.get('/admin', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// --- Socket.IO Events ---
io.on('connection', (socket) => {
    console.log(`[Server] Client connected: ${socket.id}`);

    // Generate a new session ID for this client
    const sessionId = uuidv4();
    socket.join(sessionId);
    socket.emit('session_id', { sessionId });

    // Start QR connection
    socket.on('start_qr', async (data) => {
        try {
            console.log(`[Server] QR request for session: ${sessionId}`);
            socket.emit('status', { message: '🔄 Generating QR Code...' });
            await createSession(sessionId, false, null);
        } catch (err) {
            socket.emit('error', { message: `Failed to start session: ${err.message}` });
        }
    });

    // Start Pairing Code connection
    socket.on('start_pairing', async (data) => {
        try {
            const { phone } = data;
            let cleanPhone;
            try { cleanPhone = normalizePhoneNumber(phone); } catch (err) {
                socket.emit('error', { message: `❌ ${err.message}` });
                return;
            }
            console.log(`[Server] Pairing code request for session: ${sessionId}, phone: ${cleanPhone}`);
            socket.emit('status', { message: '🔄 Requesting pairing code...' });
            await createSession(sessionId, true, cleanPhone);
            socket.emit('status', { message: '📱 Check your WhatsApp → Linked Devices for the code!' });
        } catch (err) {
            socket.emit('error', { message: `Failed to start pairing: ${err.message}` });
        }
    });

    // Client manually resets
    socket.on('reset', () => {
        socket.emit('reset_ui', {});
    });

    socket.on('disconnect', () => {
        console.log(`[Server] Client disconnected: ${socket.id}`);
    });
});

// --- Start server ---
process.on('unhandledRejection', (e) => console.error('[Server] Unhandled rejection:', e?.message || e));
process.on('uncaughtException',  (e) => console.error('[Server] Uncaught exception:', e?.message || e));

const PORT = process.env.PORT || 3000;

server.listen(PORT, '0.0.0.0', async () => {
    const line = (s) => '║ ' + s.padEnd(46) + '║';
    console.log('');
    console.log('╔' + '═'.repeat(48) + '╗');
    console.log(line(`${settings.botName}  v${settings.version}`));
    console.log(line('Public Multi-User WhatsApp Bot System'));
    console.log(line(`Owners: ${settings.botOwner}`.slice(0, 46)));
    console.log(line(`Running on: http://localhost:${PORT}`));
    console.log('╚' + '═'.repeat(48) + '╝');
    console.log('');

    // Restore previously connected sessions
    await restoreAllSessions();
    console.log('[Server] ✅ Ready for connections!');
});

module.exports = { app, server, io };
