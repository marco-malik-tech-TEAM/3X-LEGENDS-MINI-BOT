const settings = require('../settings');
const { isSudo } = require('./index');

// Strip domain / device suffix: '923001234567:12@s.whatsapp.net' → '923001234567'
function toNumber(jid = '') {
    return String(jid).split('@')[0].split(':')[0].replace(/[^0-9]/g, '');
}

// True only for the real bot owners (MARCO MALIK / WAQAR WRITES / MALIK ZIA)
function isOwnerNumber(jid) {
    const n = toNumber(jid);
    return !!n && settings.ownerNumbers.includes(n);
}

async function isOwnerOrSudo(senderId, sock) {
    if (isOwnerNumber(senderId)) return true;
    return await isSudo(senderId);
}

module.exports = isOwnerOrSudo;
module.exports.isOwnerNumber = isOwnerNumber;
module.exports.toNumber = toNumber;
