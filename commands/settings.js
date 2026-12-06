const settings = require('../settings');
async function settingsCommand(sock, chatId, message) {
    const owners = settings.owners.map(o => `   • ${o.name}${o.number ? ` — +${o.number}` : ''}`).join('\n');
    await sock.sendMessage(chatId, {
        text: `⚙️ *Bot Settings*\n\n🤖 *Bot Name:* ${settings.botName}\n👑 *Owners:*\n${owners}\n🔖 *Version:* ${settings.version}\n📦 *Pack Name:* ${settings.packname}\n🔰 *Prefix:* ${settings.prefix}\n⚡ *Mode:* ${settings.commandMode}\n\n${settings.footer}`
    }, { quoted: message });
}
module.exports = settingsCommand;
