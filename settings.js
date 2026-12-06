'use strict';

/**
 * ─────────────────────────────────────────────────────────────
 *  3X LEGENDS MINI BOT — settings.js
 *  Central branding + owner configuration. Change things HERE only.
 * ─────────────────────────────────────────────────────────────
 */

// ── The 3 owners ─────────────────────────────────────────────
// Numbers must be digits only, with country code (no +, no spaces).
// ⚠️ WAQAR WRITES ka number abhi nahi diya gaya — neeche number likh do.
const owners = [
    { name: 'MARCO MALIK',  number: '923377857866' },
    { name: 'WAQAR WRITES', number: '923497083071' },
    { name: 'MALIK ZIA',    number: '923136302967' },
];

const clean = (n) => String(n || '').replace(/[^0-9]/g, '');
const ownerNumbers = owners.map(o => clean(o.number)).filter(Boolean);
const ownerNames   = owners.map(o => o.name);

const botName = '3X LEGENDS MINI BOT';

module.exports = {
    // ── Identity ─────────────────────────────────────────────
    botName,
    shortName: '3X LEGENDS',
    version: '4.0.0',
    description: 'Public Multi-User WhatsApp Bot',
    menuImage: 'https://i.ibb.co/wN3m89Qw/file-00000000fca081f5a2ea6aaec8792eba.png',

    // ── Owners ───────────────────────────────────────────────
    owners,                                   // [{ name, number }]
    ownerNumbers,                             // ['9233…', '9231…']  (used for owner checks)
    ownerNumber: ownerNumbers[0] || '',       // primary owner (backward compatible)
    botOwner: ownerNames.join(' • '),         // 'MARCO MALIK • WAQAR WRITES • MALIK ZIA'
    ownerNames,

    // ── Footer / credits (shown under bot messages & website) ─
    poweredBy: `Powered by ${ownerNames.join(' • ')}`,
    setupBy:   `Setup by ${ownerNames.join(' • ')}`,
    footer:    `⚡ ${botName}\n👑 Powered by: ${ownerNames.join(' • ')}`,

    // ── Sticker branding ─────────────────────────────────────
    packname: `𓆩 ${botName} 𓆪`,
    author: ownerNames.join(' & '),

    // ── Behaviour ────────────────────────────────────────────
    commandMode: 'public',
    prefix: '.',

    // API keys (optional). Can also be set via environment variables.
    giphyApiKey:   process.env.GIPHY_API_KEY   || 'qnl7ssQChTdPjsKta2Ax2LMaGXz303tq',
    removeBgApiKey: process.env.REMOVEBG_API_KEY || '',   // get free key at remove.bg/api

    // Max sessions allowed (0 = unlimited)
    maxSessions: 0,
    // Session timeout in ms (0 = keep forever)
    sessionTimeout: 0,
};
