'use strict';
const axios = require('axios');
const settings = require('../settings');
const { getArgs } = require('../lib/dl');

const MAX_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB (WhatsApp document limit); bigger files get a direct link

// .apk <app name>   — searches Aptoide's public store API
async function apkCommand(sock, chatId, message) {
    const q = getArgs(message);
    if (!q) return sock.sendMessage(chatId, { text: '❌ App ka naam likho.\nExample: .apk whatsapp' }, { quoted: message });
    try {
        await sock.sendMessage(chatId, { react: { text: '🔍', key: message.key } });
        const r = await axios.get(`https://ws75.aptoide.com/api/7/apps/search?query=${encodeURIComponent(q)}&limit=1`, { timeout: 30000 });
        const app = r.data?.datalist?.list?.[0];
        const path = app?.file?.path || app?.file?.path_alt;
        if (!app || !path) return sock.sendMessage(chatId, { text: '❌ Ye app nahi mila. Naam sahi likho.' }, { quoted: message });

        const size = app.size || app.file?.filesize || 0;
        const mb = size ? (size / 1024 / 1024).toFixed(1) + ' MB' : 'N/A';
        const caption = `📦 *${app.name}*\n🆔 ${app.package}\n🔖 Version: ${app.file?.vername || 'N/A'}\n💾 Size: ${mb}\n⭐ Rating: ${app.stats?.rating?.avg ?? 'N/A'}\n⬇️ Downloads: ${app.stats?.downloads ?? 'N/A'}\n\n${settings.botName}`;

        if (app.icon) await sock.sendMessage(chatId, { image: { url: app.icon }, caption: caption + '\n\n_APK bhej raha hoon..._' }, { quoted: message });
        else await sock.sendMessage(chatId, { text: caption }, { quoted: message });

        if (size && size > MAX_BYTES) {
            return sock.sendMessage(chatId, { text: `⚠️ File bahut badi hai (${mb}). Direct link:\n${path}` }, { quoted: message });
        }
        await sock.sendMessage(chatId, {
            document: { url: path },
            mimetype: 'application/vnd.android.package-archive',
            fileName: `${app.name}.apk`,
        }, { quoted: message });
        await sock.sendMessage(chatId, { react: { text: '✅', key: message.key } });
    } catch (e) {
        await sock.sendMessage(chatId, { text: '❌ APK download fail ho gaya. Baad mein dobara try karo.' }, { quoted: message });
    }
}
module.exports = apkCommand;
