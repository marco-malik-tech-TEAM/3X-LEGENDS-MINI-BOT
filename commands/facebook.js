'use strict';
const settings = require('../settings');
const { fetchMedia, getArgs } = require('../lib/dl');
async function facebookCommand(sock, chatId, message) {
    const url = getArgs(message);
    if (!url || !/(facebook|fb\.watch|fb\.com)/i.test(url)) return sock.sendMessage(chatId, { text: '❌ Facebook video ka link do.\nExample: .fb https://fb.watch/xxx' }, { quoted: message });
    try {
        await sock.sendMessage(chatId, { react: { text: '⏳', key: message.key } });
        const res = await fetchMedia('facebook', url, ['hd', 'sd', 'video', 'url', 'download']);
        await sock.sendMessage(chatId, { video: { url: res.url }, mimetype: 'video/mp4', caption: `📘 Facebook\n\n${settings.botName}\n${settings.poweredBy}` }, { quoted: message });
        await sock.sendMessage(chatId, { react: { text: '✅', key: message.key } });
    } catch (e) { await sock.sendMessage(chatId, { text: '❌ Facebook download fail ho gaya.' }, { quoted: message }); }
}
module.exports = facebookCommand;
