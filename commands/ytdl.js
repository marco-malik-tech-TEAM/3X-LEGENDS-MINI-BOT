'use strict';
const yts = require('yt-search');
const settings = require('../settings');
const { fetchMedia, getArgs } = require('../lib/dl');

const isYt = s => /(youtube\.com|youtu\.be)/i.test(s);

// .ytmp3 <link|name>   .ytmp4 <link|name>   .video <name|link>
async function ytdl(sock, chatId, message, mode /* 'audio' | 'video' */) {
    const q = getArgs(message);
    const cmd = mode === 'audio' ? '.ytmp3' : '.ytmp4';
    if (!q) return sock.sendMessage(chatId, { text: `❌ Link ya naam do.\nExample:\n${cmd} https://youtu.be/xxxx\n${cmd} Shape of You` }, { quoted: message });
    try {
        await sock.sendMessage(chatId, { react: { text: '🔍', key: message.key } });
        let url = q, v = null;
        if (!isYt(q)) {
            const r = await yts(q); v = r.videos[0];
            if (!v) return sock.sendMessage(chatId, { text: '❌ Kuch nahi mila.' }, { quoted: message });
            url = v.url;
        }
        const info = v ? `🎬 *${v.title}*\n👤 ${v.author.name}\n⏱ ${v.timestamp}\n🔗 ${v.url}\n\n_Downloading..._` : '_Downloading..._';
        if (v?.thumbnail) await sock.sendMessage(chatId, { image: { url: v.thumbnail }, caption: info }, { quoted: message });
        else await sock.sendMessage(chatId, { text: info }, { quoted: message });
        await sock.sendMessage(chatId, { react: { text: '⏳', key: message.key } });

        const res = await fetchMedia(mode === 'audio' ? 'ytmp3' : 'ytmp4', url, mode === 'audio' ? ['mp3', 'audio', 'url'] : ['mp4', 'video', 'url']);
        const title = v?.title || res.title || 'YouTube';
        if (mode === 'audio') {
            await sock.sendMessage(chatId, { audio: { url: res.url }, mimetype: 'audio/mpeg', fileName: `${title}.mp3` }, { quoted: message });
        } else {
            await sock.sendMessage(chatId, { video: { url: res.url }, mimetype: 'video/mp4', caption: `🎬 *${title}*\n\n${settings.botName}\n${settings.poweredBy}` }, { quoted: message });
        }
        await sock.sendMessage(chatId, { react: { text: '✅', key: message.key } });
    } catch (e) {
        await sock.sendMessage(chatId, { text: '❌ Download fail ho gaya. Thodi der baad dobara try karo ya dusra link do.' }, { quoted: message });
    }
}
module.exports = ytdl;
