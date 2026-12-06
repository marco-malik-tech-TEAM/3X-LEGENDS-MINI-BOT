// Normalise any jid / lid / phone-number string to bare digits so that
// admin checks keep working with both @s.whatsapp.net and @lid addressing.
const num = (j = '') => String(j).split('@')[0].split(':')[0];

function idsOf(p) {
    return [p.id, p.jid, p.lid, p.phoneNumber].filter(Boolean).map(num);
}

async function isAdmin(sock, chatId, senderId) {
    try {
        const meta = await sock.groupMetadata(chatId);
        const adminParts = meta.participants.filter(p => p.admin);
        const adminIds = new Set(adminParts.flatMap(idsOf));

        const botIds = [sock.user?.id, sock.user?.lid].filter(Boolean).map(num);
        return {
            isSenderAdmin: adminIds.has(num(senderId)),
            isBotAdmin: botIds.some(b => adminIds.has(b)),
            admins: adminParts.map(p => p.id),
            participants: meta.participants,
        };
    } catch (e) {
        return { isSenderAdmin: false, isBotAdmin: false, admins: [], participants: [] };
    }
}

module.exports = isAdmin;
