const settings = require('../settings');
const { load } = require('../lib/index');
async function staffCommand(sock, chatId, message) {
    const data = load();
    const sudo = data.sudo || [];
    const owners = settings.owners
        .map(o => `• *${o.name}*${o.number ? ` (+${o.number})` : ''}`)
        .join('\n');
    let text = `👥 *Bot Staff*\n\n👑 *Owners:*\n${owners}\n\n`;
    text += sudo.length
        ? `🛡️ *Sudo Admins:*\n${sudo.map(s => `• +${s.split('@')[0].split(':')[0]}`).join('\n')}`
        : '🛡️ *Sudo Admins:* None';
    text += `\n\n${settings.footer}`;
    await sock.sendMessage(chatId, { text }, { quoted: message });
}
module.exports = staffCommand;
