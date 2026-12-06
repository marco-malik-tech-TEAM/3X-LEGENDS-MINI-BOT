'use strict';

// Baileys 7.x is ESM-only while the bot remains CommonJS. Keep one cached
// dynamic import so all message commands share the same module instance.
let baileysPromise;
function getBaileys() {
    if (!baileysPromise) baileysPromise = import('@whiskeysockets/baileys');
    return baileysPromise;
}
module.exports = { getBaileys };
