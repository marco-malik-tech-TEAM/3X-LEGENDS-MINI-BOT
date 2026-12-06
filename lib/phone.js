'use strict';

function normalizePhoneNumber(value) {
    const phone = String(value ?? '').replace(/\D/g, '');
    if (!/^[1-9]\d{9,14}$/.test(phone)) {
        throw new Error('Phone number must contain 10–15 digits with country code and no leading zero.');
    }
    return phone;
}

module.exports = { normalizePhoneNumber };
