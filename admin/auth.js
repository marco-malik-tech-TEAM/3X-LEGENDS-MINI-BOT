'use strict';
/**
 * Admin auth — email/password login with a signed, expiring cookie token.
 * No external packages: uses Node's built-in crypto only.
 * Credentials and the signing secret live in data/admin.json (created on
 * first boot, or overridden by ADMIN_EMAIL / ADMIN_PASSWORD / ADMIN_SECRET
 * environment variables, which always win — set these on Railway instead
 * of editing the file, so a password never sits in a file you might share).
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const FILE = path.join(__dirname, '..', 'data', 'admin.json');
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

function scrypt(password, salt) {
    return crypto.scryptSync(password, salt, 64).toString('hex');
}
function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    return `${salt}:${scrypt(password, salt)}`;
}
function verifyPassword(password, stored) {
    const [salt, hash] = (stored || '').split(':');
    if (!salt || !hash) return false;
    const check = scrypt(password, salt);
    const a = Buffer.from(hash, 'hex'), b = Buffer.from(check, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function loadStore() {
    try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { return null; }
}
function saveStore(store) {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(store, null, 2));
}

// First-boot setup: creates the admin account once, from env vars if given,
// otherwise from the defaults passed in. Never overwrites an existing account.
function ensureAccount({ email, password }) {
    let store = loadStore();
    if (!store) {
        const finalEmail = process.env.ADMIN_EMAIL || email;
        const finalPassword = process.env.ADMIN_PASSWORD || password;
        store = {
            email: finalEmail,
            passwordHash: hashPassword(finalPassword),
            secret: process.env.ADMIN_SECRET || crypto.randomBytes(32).toString('hex'),
        };
        saveStore(store);
        console.log(`[Admin] Account created for ${finalEmail}. Change the password from the panel after logging in.`);
    }
    return store;
}

function getSecret() {
    const store = loadStore();
    return process.env.ADMIN_SECRET || store?.secret;
}

function checkLogin(email, password) {
    const store = loadStore();
    if (!store) return false;
    const envEmail = process.env.ADMIN_EMAIL;
    const okEmail = (envEmail || store.email).toLowerCase() === String(email || '').toLowerCase();
    const okPass = process.env.ADMIN_PASSWORD
        ? password === process.env.ADMIN_PASSWORD
        : verifyPassword(password, store.passwordHash);
    return okEmail && okPass;
}

function changePassword(newPassword) {
    const store = loadStore();
    if (!store) return false;
    store.passwordHash = hashPassword(newPassword);
    saveStore(store);
    return true;
}

// --- Token: base64("email.expiry").hmac, all built on crypto only ---
function createToken(email) {
    const secret = getSecret();
    // Expiry goes first: it's a plain number with no dots, so it's always
    // parsed back correctly even though an email address itself contains them.
    const payload = Buffer.from(`${Date.now() + TOKEN_TTL_MS}.${email}`).toString('base64');
    const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
    return `${payload}.${sig}`;
}
function verifyToken(token) {
    try {
        const secret = getSecret();
        const parts = String(token || '').split('.');
        const sig = parts.pop();
        const payload = parts.join('.');
        if (!payload || !sig) return false;
        const expectedSig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
        const a = Buffer.from(sig), b = Buffer.from(expectedSig);
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
        const [expiry] = Buffer.from(payload, 'base64').toString('utf8').split('.');
        return Date.now() < Number(expiry);
    } catch (e) { return false; }
}

module.exports = { ensureAccount, checkLogin, changePassword, createToken, verifyToken };
