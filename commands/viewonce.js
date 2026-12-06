'use strict';
const { getBaileys } = require('../lib/baileys');
const settings = require('../settings');
const { unwrap, findMedia, getCached } = require('../lib/viewonce');

/**
 * .vv  — reply to a view-once photo / video / voice note and the bot re-sends it
 *        as a normal message. Works with every WhatsApp view-once wrapper
 *        (V1, V2, V2-Extension and the newer `viewOnce` flag).
 */
async function viewOnceCommand(sock, chatId, message) {
    const { downloadContentFromMessage } = await getBaileys();
    const ctx = message.message?.extendedTextMessage?.contextInfo
        || message.message?.imageMessage?.contextInfo
        || message.message?.videoMessage?.contextInfo;

    if (!ctx?.quotedMessage && !ctx?.stanzaId) {
        return sock.sendMessage(chatId, {
            text: `❌ Reply to a *view-once* photo, video or voice note with *${settings.prefix}vv*.`
        }, { quoted: message });
    }

    try {
        await sock.sendMessage(chatId, { react: { text: '👁️', key: message.key } });

        // 1) the quoted payload sent with the reply, 2) our own in-memory copy of the original
        let { content, wasViewOnce } = unwrap(ctx.quotedMessage || {});
        let media = findMedia(content);
        if (!media || !media.node.mediaKey) {
            const cached = getCached(ctx.stanzaId);
            if (cached) {
                ({ content, wasViewOnce } = unwrap(cached));
                media = findMedia(content);
            }
        }

        if (!media || !media.node.mediaKey) {
            return sock.sendMessage(chatId, {
                text: '❌ Could not read that message. Reply to a view-once media that arrived *while the bot was online*.'
            }, { quoted: message });
        }
        if (!wasViewOnce && !media.node.viewOnce) {
            return sock.sendMessage(chatId, { text: '❌ That is not a view-once message.' }, { quoted: message });
        }

        const stream = await downloadContentFromMessage(media.node, media.type);
        const chunks = [];
        for await (const c of stream) chunks.push(c);
        const buffer = Buffer.concat(chunks);
        if (!buffer.length) throw new Error('empty media');

        const caption = `👁️ *View Once — Unlocked*\n${media.node.caption ? `\n${media.node.caption}\n` : ''}\n⚡ ${settings.botName}`;
        const opts = { quoted: message };

        if (media.type === 'image') {
            await sock.sendMessage(chatId, { image: buffer, caption }, opts);
        } else if (media.type === 'video') {
            await sock.sendMessage(chatId, { video: buffer, caption, mimetype: media.node.mimetype || 'video/mp4' }, opts);
        } else {
            await sock.sendMessage(chatId, {
                audio: buffer, mimetype: media.node.mimetype || 'audio/ogg; codecs=opus', ptt: !!media.node.ptt
            }, opts);
        }
    } catch (e) {
        console.error('[vv]', e.message);
        await sock.sendMessage(chatId, {
            text: '❌ Failed to open the view-once media. It may have expired or been removed from WhatsApp servers.'
        }, { quoted: message });
    }
}

module.exports = viewOnceCommand;
