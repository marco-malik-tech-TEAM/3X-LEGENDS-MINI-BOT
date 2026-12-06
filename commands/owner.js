const settings = require('../settings');

// .owner → shows all 3 owners + sends tappable contact cards
async function ownerCommand(sock, chatId, message) {
    const list = settings.owners
        .map((o, i) => {
            const n = String(o.number || '').replace(/[^0-9]/g, '');
            return `*${i + 1}. ${o.name}*\n   📱 ${n ? `+${n}\n   💬 wa.me/${n}` : '_number coming soon_'}`;
        })
        .join('\n\n');

    await sock.sendMessage(chatId, {
        text: `╭━━━〔 👑 *BOT OWNERS* 〕━━━╮\n\n${list}\n\n╰━━━━━━━━━━━━━━━━━━━╯\n\n${settings.footer}`
    }, message ? { quoted: message } : {});

    // Contact cards (only for owners that have a number)
    const contacts = settings.owners
        .filter(o => String(o.number || '').replace(/[^0-9]/g, ''))
        .map(o => {
            const n = o.number.replace(/[^0-9]/g, '');
            return {
                displayName: o.name,
                vcard: `BEGIN:VCARD\nVERSION:3.0\nFN:${o.name}\nORG:${settings.botName};\nTEL;type=CELL;type=VOICE;waid=${n}:+${n}\nEND:VCARD`
            };
        });
    if (contacts.length) {
        try { await sock.sendMessage(chatId, { contacts: { displayName: settings.botName, contacts } }); } catch (e) {}
    }
}
module.exports = ownerCommand;
