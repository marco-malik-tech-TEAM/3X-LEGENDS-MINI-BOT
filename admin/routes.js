'use strict';
/**
 * Admin panel API — login, file manager (list/read/write/create/delete),
 * connected-users list, and a safe self-restart so that editing a file
 * here takes effect immediately, with no GitHub push / Railway redeploy
 * needed.
 */
const fs = require('fs');
const path = require('path');
const express = require('express');
const auth = require('./auth');

const ROOT = path.join(__dirname, '..');

// Folders/files the editor will not touch — these hold live WhatsApp
// session credentials or secrets; editing or deleting them by hand would
// log every connected user out or expose the admin password hash.
const PROTECTED = ['node_modules', '.git', 'sessions', 'data/admin.json', 'temp'];

function isProtected(relPath) {
    const norm = String(relPath || '').replace(/\\/g, '/').replace(/^\/+/, '');
    return PROTECTED.some(p => norm === p || norm.startsWith(p + '/'));
}

function safeResolve(relPath) {
    const target = path.normalize(path.join(ROOT, relPath || '.'));
    if (!target.startsWith(ROOT)) throw new Error('Invalid path');
    return target;
}

function listTree(dir, base = '') {
    const entries = [];
    for (const name of fs.readdirSync(dir).sort()) {
        if (name === 'node_modules' || name === '.git') continue;
        const rel = base ? `${base}/${name}` : name;
        const full = path.join(dir, name);
        const stat = fs.statSync(full);
        if (stat.isDirectory()) {
            entries.push({ name, path: rel, type: 'dir', protected: isProtected(rel), children: listTree(full, rel) });
        } else {
            entries.push({ name, path: rel, type: 'file', protected: isProtected(rel), size: stat.size });
        }
    }
    return entries;
}

function cookieToken(req) {
    const raw = req.headers.cookie || '';
    const m = raw.match(/(?:^|;\s*)admin_token=([^;]+)/);
    return m ? decodeURIComponent(m[1]) : null;
}

function requireAuth(req, res, next) {
    const token = cookieToken(req);
    if (!token || !auth.verifyToken(token)) return res.status(401).json({ error: 'Not logged in' });
    next();
}

function createAdminRouter({ getSessionDetails, restartBot, getRuntimeLogs = () => [] }) {
    const router = express.Router();
    // Base64 adds roughly 33%; allow the configured 50 MB file size plus
    // transport overhead for uploads selected from a phone gallery.
    router.use(express.json({ limit: '70mb' }));

    // --- Auth ---
    router.post('/login', (req, res) => {
        const { email, password } = req.body || {};
        if (!auth.checkLogin(email, password)) return res.status(401).json({ error: 'Email ya password galat hai.' });
        const token = auth.createToken(email);
        res.setHeader('Set-Cookie', `admin_token=${encodeURIComponent(token)}; HttpOnly; Path=/; Max-Age=43200; SameSite=Lax`);
        res.json({ ok: true });
    });
    router.post('/logout', (req, res) => {
        res.setHeader('Set-Cookie', 'admin_token=; HttpOnly; Path=/; Max-Age=0');
        res.json({ ok: true });
    });
    router.get('/me', requireAuth, (req, res) => res.json({ ok: true }));
    router.post('/change-password', requireAuth, (req, res) => {
        const { newPassword } = req.body || {};
        if (!newPassword || newPassword.length < 6) return res.status(400).json({ error: 'Password kam se kam 6 characters ka ho.' });
        auth.changePassword(newPassword);
        res.json({ ok: true });
    });

    // --- Connected users ---
    router.get('/users', requireAuth, (req, res) => {
        res.json({ users: getSessionDetails() });
    });
    router.get('/logs', requireAuth, (req, res) => {
        res.json({ logs: getRuntimeLogs() });
    });

    // --- File manager ---
    router.get('/files', requireAuth, (req, res) => {
        res.json({ tree: listTree(ROOT) });
    });
    router.get('/file', requireAuth, (req, res) => {
        try {
            const full = safeResolve(req.query.path);
            if (isProtected(req.query.path)) return res.status(403).json({ error: 'Ye file panel se nahi khulti (session/security file hai).' });
            if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) return res.status(404).json({ error: 'File nahi mili.' });
            res.json({ content: fs.readFileSync(full, 'utf8') });
        } catch (e) { res.status(400).json({ error: e.message }); }
    });
    router.post('/file', requireAuth, (req, res) => {
        try {
            const { path: relPath, content, autoRestart } = req.body || {};
            if (!relPath) return res.status(400).json({ error: 'Path do.' });
            if (isProtected(relPath)) return res.status(403).json({ error: 'Ye file panel se edit nahi hoti (session/security file hai).' });
            const full = safeResolve(relPath);
            fs.mkdirSync(path.dirname(full), { recursive: true });
            fs.writeFileSync(full, content ?? '');
            // Drop this file from require's cache, so a .js file picked up
            // by a fresh require() reflects the edit even without restarting.
            try { delete require.cache[require.resolve(full)]; } catch (e) {}
            res.json({ ok: true });
            if (autoRestart !== false) setTimeout(() => Promise.resolve(restartBot()).catch(err => console.error('[Admin] Restart failed:', err.message)), 300);
        } catch (e) { res.status(400).json({ error: e.message }); }
    });
    router.post('/folder', requireAuth, (req, res) => {
        try {
            const relPath = String(req.body?.path || '').trim();
            if (!relPath) return res.status(400).json({ error: 'Folder path do.' });
            if (isProtected(relPath)) return res.status(403).json({ error: 'Ye folder protected hai.' });
            fs.mkdirSync(safeResolve(relPath), { recursive: false });
            res.json({ ok: true });
        } catch (e) { res.status(400).json({ error: e.code === 'EEXIST' ? 'Folder already exists.' : e.message }); }
    });

    router.delete('/file', requireAuth, (req, res) => {
        try {
            const relPath = req.query.path;
            if (isProtected(relPath)) return res.status(403).json({ error: 'Ye file delete nahi ho sakti.' });
            const full = safeResolve(relPath);
            fs.rmSync(full, { recursive: true, force: true });
            res.json({ ok: true });
        } catch (e) { res.status(400).json({ error: e.message }); }
    });

    // --- Search file contents: find which file an error message is in ---
    router.get('/search', requireAuth, (req, res) => {
        const q = String(req.query.q || '').trim();
        if (!q) return res.json({ matches: [] });
        const matches = [];
        const walk = (dir, base = '') => {
            for (const name of fs.readdirSync(dir)) {
                if (name === 'node_modules' || name === '.git') continue;
                const rel = base ? `${base}/${name}` : name;
                if (isProtected(rel)) continue;
                const full = path.join(dir, name);
                const stat = fs.statSync(full);
                if (stat.isDirectory()) { walk(full, rel); continue; }
                if (stat.size > 2 * 1024 * 1024) continue; // skip big/binary files
                let text;
                try { text = fs.readFileSync(full, 'utf8'); } catch (e) { continue; }
                if (text.includes('\0')) continue; // binary
                text.split('\n').forEach((line, i) => {
                    if (line.toLowerCase().includes(q.toLowerCase())) {
                        matches.push({ path: rel, line: i + 1, text: line.trim().slice(0, 200) });
                    }
                });
            }
        };
        try { walk(ROOT); } catch (e) {}
        res.json({ matches: matches.slice(0, 200) });
    });

    // --- Upload a file to replace (or create) one at a given path ---
    // Body: { path, contentBase64, autoRestart }. Works for text or binary
    // (images, fonts, etc.) since content travels as base64.
    router.post('/upload', requireAuth, (req, res) => {
        try {
            const { path: relPath, contentBase64, autoRestart } = req.body || {};
            if (!relPath || contentBase64 === undefined) return res.status(400).json({ error: 'Path aur file content do.' });
            if (isProtected(relPath)) return res.status(403).json({ error: 'Ye file panel se badli nahi ja sakti.' });
            const full = safeResolve(relPath);
            fs.mkdirSync(path.dirname(full), { recursive: true });
            fs.writeFileSync(full, Buffer.from(contentBase64, 'base64'));
            try { delete require.cache[require.resolve(full)]; } catch (e) {}
            res.json({ ok: true });
            if (autoRestart !== false) setTimeout(() => Promise.resolve(restartBot()).catch(err => console.error('[Admin] Restart failed:', err.message)), 300);
        } catch (e) { res.status(400).json({ error: e.message }); }
    });

    // --- Manual restart ---
    router.post('/restart', requireAuth, async (req, res) => {
        try {
            const result = await restartBot();
            res.json({ ok: true, message: 'Sessions restored.', ...result });
        } catch (e) { res.status(500).json({ error: e.message }); }
    });

    return router;
}

module.exports = { createAdminRouter, requireAuth };
