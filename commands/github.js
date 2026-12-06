const settings = require('../settings');
async function githubCommand(sock, chatId, message) {
    await sock.sendMessage(chatId, {
        text: `🤖 *${settings.botName}*\n\n📌 *Bot Name:* ${settings.botName}\n👨‍💻 *Developers:* ${settings.botOwner}\n🌐 *System:* Public Multi-User\n🔖 *Version:* ${settings.version}\n\nType *${settings.prefix}help* to see all commands!\n\n${settings.footer}`
    }, { quoted: message });
}
module.exports = githubCommand;
