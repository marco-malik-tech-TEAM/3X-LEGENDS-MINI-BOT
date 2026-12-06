'use strict';
const settings = require('../settings');
const { fetchMedia, getArgs } = require('../lib/dl');
async function instagramCommand(sock, chatId, message) {
    const url = getArgs(message);
    if (!url || !/instagram/i.test(url)) return sock.sendMessage(chatId, { text: '❌ Instagram reel/post ka link do.\nExample: .ig https://instagram.com/reel/xxx' }, { quoted: message });
    try {
        await sock.sendMessage(chatId, { react: { text: '⏳', key: message.key } });
        const res = await fetchMedia('instagram', url, ['video_url', 'video', 'mp4', 'url', 'download']);
        const caption = `📸 Instagram\n\n${settings.botName}\n${settings.poweredBy}`;
        if (/\.(jpe?g|png|webp)(\?|$)/i.test(res.url)) await sock.sendMessage(chatId, { image: { url: res.url }, caption }, { quoted: message });
        else await sock.sendMessage(chatId, { video: { url: res.url }, mimetype: 'video/mp4', caption }, { quoted: message });
        await sock.sendMessage(chatId, { react: { text: '✅', key: message.key } });
    } catch (e) { await sock.sendMessage(chatId, { text: '❌ Instagram download fail ho gaya (private post ho sakta hai).' }, { quoted: message }); }
}
module.exports = instagramCommand;
