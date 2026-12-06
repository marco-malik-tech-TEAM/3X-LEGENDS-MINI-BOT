'use strict';
const axios = require('axios');

// Several public downloader APIs are tried one after another, so if one is down the next is used.
const API = {
    ytmp3: u => [
        `https://api.siputzx.my.id/api/d/ytmp3?url=${encodeURIComponent(u)}`,
        `https://api.vreden.my.id/api/ytmp3?url=${encodeURIComponent(u)}`,
        `https://api.ryzendesu.vip/api/downloader/ytmp3?url=${encodeURIComponent(u)}`,
    ],
    ytmp4: u => [
        `https://api.siputzx.my.id/api/d/ytmp4?url=${encodeURIComponent(u)}`,
        `https://api.vreden.my.id/api/ytmp4?url=${encodeURIComponent(u)}`,
        `https://api.ryzendesu.vip/api/downloader/ytmp4?url=${encodeURIComponent(u)}`,
    ],
    tiktok: u => [
        `https://api.siputzx.my.id/api/d/tiktok?url=${encodeURIComponent(u)}`,
        `https://api.vreden.my.id/api/tiktok?url=${encodeURIComponent(u)}`,
        `https://api.ryzendesu.vip/api/downloader/ttdl?url=${encodeURIComponent(u)}`,
    ],
    instagram: u => [
        `https://api.siputzx.my.id/api/d/instagram?url=${encodeURIComponent(u)}`,
        `https://api.vreden.my.id/api/instagram?url=${encodeURIComponent(u)}`,
        `https://api.ryzendesu.vip/api/downloader/igdl?url=${encodeURIComponent(u)}`,
    ],
    facebook: u => [
        `https://api.siputzx.my.id/api/d/facebook?url=${encodeURIComponent(u)}`,
        `https://api.vreden.my.id/api/fbdl?url=${encodeURIComponent(u)}`,
        `https://api.ryzendesu.vip/api/downloader/fbdl?url=${encodeURIComponent(u)}`,
    ],
};

const MEDIA_KEYS = ['url', 'download', 'download_url', 'downloadUrl', 'dl', 'link', 'play', 'hdplay', 'video', 'video_url', 'mp4', 'mp3', 'audio', 'nowm', 'hd', 'sd'];
const isHttp = s => typeof s === 'string' && /^https?:\/\//i.test(s);

// Walk any JSON shape and return the best media url + a title if present.
function extract(json, prefer = []) {
    let title = '';
    const found = [];
    const walk = (o, key) => {
        if (!o) return;
        if (typeof o === 'string') { if (isHttp(o) && MEDIA_KEYS.includes(key)) found.push({ key, url: o }); return; }
        if (Array.isArray(o)) { o.forEach(x => walk(x, key)); return; }
        if (typeof o === 'object') {
            if (!title && typeof o.title === 'string') title = o.title;
            for (const k of Object.keys(o)) walk(o[k], k);
        }
    };
    walk(json, '');
    const order = [...prefer, ...MEDIA_KEYS];
    found.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
    return { url: found[0]?.url || null, all: found.map(f => f.url), title };
}

async function fetchMedia(type, link, prefer = []) {
    let lastErr;
    for (const endpoint of API[type](link)) {
        try {
            const r = await axios.get(endpoint, { timeout: 45000 });
            const res = extract(r.data, prefer);
            if (res.url) return res;
        } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error('No media URL from any API');
}

const getText = (m) => m.message?.conversation || m.message?.extendedTextMessage?.text || m.message?.imageMessage?.caption || m.message?.videoMessage?.caption || '';
const getArgs = (m) => getText(m).trim().split(/\s+/).slice(1).join(' ').trim();

module.exports = { fetchMedia, extract, getText, getArgs };
