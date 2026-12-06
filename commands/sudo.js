const { addSudo, removeSudo } = require('../lib/index');
async function sudoCommand(sock, chatId, message) {
    const ctx = message.message?.extendedTextMessage?.contextInfo;
    const target = ctx?.mentionedJid?.[0] || ctx?.participant;
    if (!target) return sock.sendMessage(chatId, { text: '❌ Mention or reply to a user to add as sudo.' }, { quoted: message });
    await addSudo(target);
    await sock.sendMessage(chatId, { text: `✅ @${target.split('@')[0]} added as sudo.`, mentions: [target] }, { quoted: message });
}
async function unsudoCommand(sock, chatId, message) {
    const ctx = message.message?.extendedTextMessage?.contextInfo;
    const target = ctx?.mentionedJid?.[0] || ctx?.participant;
    if (!target) return sock.sendMessage(chatId, { text: '❌ Mention or reply to a user to remove from sudo.' }, { quoted: message });
    await removeSudo(target);
    await sock.sendMessage(chatId, { text: `✅ @${target.split('@')[0]} removed from sudo.`, mentions: [target] }, { quoted: message });
}
module.exports = { sudoCommand, unsudoCommand };
