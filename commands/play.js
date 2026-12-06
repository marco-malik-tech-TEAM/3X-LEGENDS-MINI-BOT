'use strict';
const yts = require('yt-search');
const { fetchMedia, getArgs } = require('../lib/dl');
async function playCommand(sock, chatId, message) {
    const query = getArgs(message);
    if (!query) return sock.sendMessage(chatId, { text: '❌ Gaane ka naam likho.\nExample: .play Shape of You' }, { quoted: message });
    try {
        await sock.sendMessage(chatId, { react: { text: '🔍', key: message.key } });
        const r = await yts(query); const v = r.videos[0];
        if (!v) return sock.sendMessage(chatId, { text: '❌ Kuch nahi mila.' }, { quoted: message });
        await sock.sendMessage(chatId, { image: { url: v.thumbnail }, caption: `🎵 *${v.title}*\n👤 ${v.author.name}\n⏱ ${v.timestamp}\n🔗 ${v.url}\n\n_Downloading..._` }, { quoted: message });
        const res = await fetchMedia('ytmp3', v.url, ['mp3', 'audio', 'url']);
        await sock.sendMessage(chatId, { audio: { url: res.url }, mimetype: 'audio/mpeg', fileName: `${v.title}.mp3` }, { quoted: message });
        await sock.sendMessage(chatId, { react: { text: '✅', key: message.key } });
    } catch (e) { await sock.sendMessage(chatId, { text: '❌ Gaana download nahi ho paya. Dobara try karo.' }, { quoted: message }); }
}
module.exports = playCommand;
