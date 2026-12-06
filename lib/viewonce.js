'use strict';

/**
 * View-once helpers — compatible with all current WhatsApp wrappers:
 *   viewOnceMessage        (legacy)
 *   viewOnceMessageV2      (2022+)
 *   viewOnceMessageV2Extension (audio / newer clients)
 *   <media>.viewOnce = true (flag inside image/video/audio message)
 * plus ephemeral / caption wrappers that can hide them.
 */

const WRAPPERS = [
    'viewOnceMessageV2Extension',
    'viewOnceMessageV2',
    'viewOnceMessage',
    'ephemeralMessage',
    'documentWithCaptionMessage',
];
const VIEW_ONCE_WRAPPERS = ['viewOnceMessageV2Extension', 'viewOnceMessageV2', 'viewOnceMessage'];

// Peel every wrapper → { content, wasViewOnce }
function unwrap(msg) {
    let cur = msg;
    let wasViewOnce = false;
    for (let i = 0; i < 6 && cur; i++) {
        const key = WRAPPERS.find(k => cur[k]?.message);
        if (!key) break;
        if (VIEW_ONCE_WRAPPERS.includes(key)) wasViewOnce = true;
        cur = cur[key].message;
    }
    return { content: cur || {}, wasViewOnce };
}

// Remove only ephemeral/caption wrappers (so normal commands work in disappearing-message chats)
function unwrapEphemeral(msg) {
    let cur = msg;
    for (let i = 0; i < 4 && cur; i++) {
        const inner = cur.ephemeralMessage?.message || cur.documentWithCaptionMessage?.message;
        if (!inner) break;
        cur = inner;
    }
    return cur;
}

// Find the media node inside an (unwrapped) message
function findMedia(content) {
    for (const [field, type] of [['imageMessage', 'image'], ['videoMessage', 'video'], ['audioMessage', 'audio']]) {
        if (content?.[field]) return { node: content[field], type, field };
    }
    return null;
}

function isViewOnce(msg) {
    const { content, wasViewOnce } = unwrap(msg);
    const media = findMedia(content);
    return !!(media && (wasViewOnce || media.node.viewOnce));
}

// ── Small LRU cache of view-once messages (kept in memory only, nothing is written to disk)
const CACHE_MAX = 300;
const cache = new Map();

function cacheIfViewOnce(message) {
    try {
        const id = message?.key?.id;
        if (!id || !message.message || !isViewOnce(message.message)) return;
        cache.set(id, message.message);
        if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
    } catch (e) {}
}

function getCached(id) {
    return id ? cache.get(id) : undefined;
}

module.exports = { unwrap, unwrapEphemeral, findMedia, isViewOnce, cacheIfViewOnce, getCached };
