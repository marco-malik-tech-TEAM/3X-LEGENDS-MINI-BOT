const settings = require('../settings');
async function pingCommand(sock, chatId, message) {
    const start = Date.now();
    const sent = await sock.sendMessage(chatId, { text: '🏓 Pinging...' }, { quoted: message });
    const ms = Date.now() - start;
    const text = `🏓 *Pong!*\n📶 Speed: *${ms} ms*\n⚡ ${settings.botName}`;
    try { await sock.sendMessage(chatId, { text, edit: sent.key }); }
    catch (e) { await sock.sendMessage(chatId, { text }, { quoted: message }); }
}
module.exports = pingCommand;
