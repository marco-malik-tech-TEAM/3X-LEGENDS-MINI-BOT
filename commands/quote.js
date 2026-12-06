const axios = require('axios');
async function quoteCommand(sock, chatId, message) {
    try {
        const r = await axios.get('https://zenquotes.io/api/random', { timeout: 10000 });
        const q = r.data?.[0];
        if (!q?.q) throw new Error('empty');
        await sock.sendMessage(chatId, { text: `💬 *Quote*\n\n"${q.q}"\n\n— *${q.a}*` }, { quoted: message });
    } catch (e) { await sock.sendMessage(chatId, { text: '❌ Failed to get quote.' }, { quoted: message }); }
}
module.exports = quoteCommand;
