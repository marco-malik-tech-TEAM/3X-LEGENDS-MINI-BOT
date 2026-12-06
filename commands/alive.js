const settings = require('../settings');
async function aliveCommand(sock, chatId, message) {
    const up = process.uptime();
    const d = Math.floor(up / 86400), h = Math.floor((up % 86400) / 3600), m = Math.floor((up % 3600) / 60), s = Math.floor(up % 60);
    const mem = (process.memoryUsage().rss / 1024 / 1024).toFixed(2);
    await sock.sendMessage(chatId, {
        text: `╭━━〔 *${settings.botName}* 〕━━╮\n\n✅ Status: *Online*\n⏱ Uptime: *${d}d ${h}h ${m}m ${s}s*\n💾 RAM: *${mem} MB*\n🤖 Version: *${settings.version}*\n🔰 Prefix: *${settings.prefix}*\n👑 Owners: *${settings.botOwner}*\n\n╰━━━━━━━━━━━━━━━━━━╯\n\n${settings.footer}`
    }, { quoted: message });
}
module.exports = aliveCommand;
