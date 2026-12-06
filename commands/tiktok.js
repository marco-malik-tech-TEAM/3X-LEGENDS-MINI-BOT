'use strict';
const settings = require('../settings');
const { fetchMedia, getArgs } = require('../lib/dl');
async function tiktokCommand(sock, chatId, message) {
    const url = getArgs(message);
    if (!url || !/tiktok/i.test(url)) return sock.sendMessage(chatId, { text: '❌ TikTok link do.\nExample: .tiktok https://vm.tiktok.com/xxx' }, { quoted: message });
    try {
        await sock.sendMessage(chatId, { react: { text: '⏳', key: message.key } });
        const res = await fetchMedia('tiktok', url, ['nowm', 'hdplay', 'play', 'video', 'url']);
        await sock.sendMessage(chatId, { video: { url: res.url }, mimetype: 'video/mp4', caption: `🎵 *${res.title || 'TikTok Video'}*\n\n${settings.botName}\n${settings.poweredBy}` }, { quoted: message });
        await sock.sendMessage(chatId, { react: { text: '✅', key: message.key } });
    } catch (e) { await sock.sendMessage(chatId, { text: '❌ TikTok download fail ho gaya.' }, { quoted: message }); }
}
module.exports = tiktokCommand;
