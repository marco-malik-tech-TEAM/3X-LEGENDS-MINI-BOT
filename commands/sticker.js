'use strict';
/**
 * .s / .sticker / .crop — make a sticker from a photo, GIF or video.
 *
 *  • Reply to a PHOTO / GIF   → normal sticker.
 *  • Reply to a VIDEO         → SOUND sticker (animated WebP + its audio, max 10 s),
 *                               the new WhatsApp sticker that plays its own sound.
 *
 * Sound stickers need a Baileys build that exposes `sock.sendSoundSticker`.
 * With stock @whiskeysockets/baileys the bot automatically falls back to a normal
 * animated sticker and tells the user so — it never pretends to send sound.
 */
const { getBaileys } = require('../lib/baileys');
const webp = require('node-webpmux');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const settings = require('../settings');
const { writeExifImg } = require('../lib/exif');

const MAX_VIDEO_SECONDS = 10;
const MAX_VIDEO_BYTES   = 50 * 1024 * 1024;
const MAX_STICKER_BYTES = 900 * 1024;
const MAX_AUDIO_BYTES   = 16 * 1024 * 1024;

const tmp = (ext) => path.join(os.tmpdir(), `3xl-${crypto.randomBytes(8).toString('hex')}.${ext}`);
const rm  = (f) => fs.promises.unlink(f).catch(() => {});

function run(cmd, args) {
    return new Promise((resolve, reject) => {
        const child = spawn(cmd, args);
        let stdout = '', stderr = '';
        child.stdout.on('data', d => { stdout += d; });
        child.stderr.on('data', d => { stderr += d; });
        child.on('error', reject);
        child.on('close', code => code === 0
            ? resolve({ stdout, stderr })
            : reject(new Error(`${cmd} exited ${code}: ${stderr.slice(-300)}`)));
    });
}

async function probe(file) {
    const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type',
        '-show_entries', 'format=duration', '-of', 'json', file]);
    const info = JSON.parse(stdout);
    const d = parseFloat(info?.format?.duration);
    return {
        duration: Number.isFinite(d) ? d : undefined,
        hasAudio: (info?.streams || []).some(s => s.codec_type === 'audio'),
    };
}

// Video → animated WebP 512x512 (contain + transparent padding), 15 fps, first 10 s
async function videoToWebp(input, quality, size) {
    const out = tmp('webp');
    try {
        await run('ffmpeg', ['-y', '-i', input, '-t', String(MAX_VIDEO_SECONDS),
            '-vf', `scale=${size}:${size}:force_original_aspect_ratio=decrease,pad=${size}:${size}:(ow-iw)/2:(oh-ih)/2:color=0x00000000,format=yuva420p,fps=15`,
            '-c:v', 'libwebp', '-loop', '0', '-quality', String(quality), '-an', out]);
        return await fs.promises.readFile(out);
    } finally { await rm(out); }
}

// Same segment's audio → Opus/OGG (mono, 48 kHz, 64k). null when there is no usable audio.
async function videoToOgg(input) {
    const out = tmp('ogg');
    try {
        await run('ffmpeg', ['-y', '-i', input, '-map', '0:a:0', '-t', String(MAX_VIDEO_SECONDS),
            '-c:a', 'libopus', '-ac', '1', '-ar', '48000', '-b:a', '64k', '-vn', out]);
        const buf = await fs.promises.readFile(out);
        return buf.length > 100 && buf.slice(0, 4).toString('ascii') === 'OggS' ? buf : null;
    } catch (e) { return null; }
    finally { await rm(out); }
}

// Sticker pack name / author inside the WebP
async function addPackExif(webpBuffer) {
    const img = new webp.Image();
    await img.load(webpBuffer);
    const json = {
        'sticker-pack-id': crypto.randomBytes(32).toString('hex'),
        'sticker-pack-name': settings.packname,
        'sticker-pack-publisher': settings.author,
        emojis: ['🤖'],
    };
    const attr = Buffer.from([0x49,0x49,0x2A,0x00,0x08,0x00,0x00,0x00,0x01,0x00,0x41,0x57,0x07,0x00,0x00,0x00,0x00,0x00,0x16,0x00,0x00,0x00]);
    const jb = Buffer.from(JSON.stringify(json), 'utf8');
    const exif = Buffer.concat([attr, jb]);
    exif.writeUIntLE(jb.length, 14, 4);
    img.exif = exif;
    return img.save(null);
}

async function download(node, type) {
    const { downloadContentFromMessage } = await getBaileys();
    const stream = await downloadContentFromMessage(node, type);
    const chunks = [];
    for await (const c of stream) chunks.push(c);
    return Buffer.concat(chunks);
}

async function stickerCommand(sock, chatId, message) {
    const ctx = message.message?.extendedTextMessage?.contextInfo
        || message.message?.imageMessage?.contextInfo
        || message.message?.videoMessage?.contextInfo;
    const src = ctx?.quotedMessage || message.message;

    const image = src?.imageMessage;
    const video = src?.videoMessage || (src?.documentMessage?.mimetype || '').startsWith('video/') && src.documentMessage;
    const sticker = src?.stickerMessage;
    const node = video || image || sticker;
    if (!node) {
        return sock.sendMessage(chatId, { text: '❌ Reply to a photo / GIF / video with *.s* to make a sticker.' }, { quoted: message });
    }

    try {
        await sock.sendMessage(chatId, { react: { text: '⏳', key: message.key } });

        // ── Photo / sticker → normal sticker ──────────────────────────────
        if (!video) {
            const buf = await download(node, image ? 'image' : 'sticker');
            const out = await writeExifImg(buf, { packname: settings.packname, author: settings.author });
            try { await sock.sendMessage(chatId, { sticker: fs.readFileSync(out) }, { quoted: message }); }
            finally { await rm(out); }
            return;
        }

        // ── Video → sound sticker ─────────────────────────────────────────
        const buf = await download(node, 'video');
        if (buf.length > MAX_VIDEO_BYTES) {
            return sock.sendMessage(chatId, { text: '❌ Video is too big (over 50 MB). Try a shorter one.' }, { quoted: message });
        }

        const input = tmp('mp4');
        try {
            await fs.promises.writeFile(input, buf);

            let info = { duration: undefined, hasAudio: false };
            try { info = await probe(input); } catch (e) { console.error('[sticker] ffprobe failed:', e.message); }
            const trimmed = typeof info.duration === 'number' && info.duration > MAX_VIDEO_SECONDS;
            const seconds = typeof info.duration === 'number' ? Math.min(info.duration, MAX_VIDEO_SECONDS) : undefined;

            let anim = await videoToWebp(input, 80, 512);
            if (anim.length > MAX_STICKER_BYTES) anim = await videoToWebp(input, 55, 512);
            if (anim.length > MAX_STICKER_BYTES) anim = await videoToWebp(input, 50, 384);
            anim = await addPackExif(anim);

            let ogg = info.hasAudio ? await videoToOgg(input) : null;
            if (ogg && ogg.length > MAX_AUDIO_BYTES) ogg = null;

            const canSound = typeof sock.sendSoundSticker === 'function';

            if (ogg && canSound) {
                if (trimmed) await sock.sendMessage(chatId, { text: '✂️ Video was longer than 10 s — using the first 10 seconds.' }, { quoted: message });
                await sock.sendSoundSticker(chatId, { sticker: anim, audio: ogg, ...(seconds ? { seconds } : {}) }, { quoted: message });
                return;
            }

            // Fallback: plain animated sticker — and say why
            const why = !info.hasAudio
                ? 'This video has no sound, so I made a normal animated sticker.'
                : 'Sound stickers are not enabled on this bot build, so I made a normal animated sticker.';
            await sock.sendMessage(chatId, { text: `ℹ️ ${why}` }, { quoted: message });
            await sock.sendMessage(chatId, { sticker: anim, isAnimated: true }, { quoted: message });
        } finally { await rm(input); }
    } catch (err) {
        console.error('[sticker]', err.message);
        await sock.sendMessage(chatId, { text: '❌ Failed to create sticker. Make sure ffmpeg is installed.' }, { quoted: message });
    }
}

module.exports = stickerCommand;
