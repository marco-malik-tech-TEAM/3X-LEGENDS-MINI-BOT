'use strict';
const fs = require('fs');
const path = require('path');
const settings = require('../settings');

/* ─────────────────────────────────────────────────────────────
 *  MENU — 7 rotating styles.  Every ".menu" shows the next style.
 *  Force a style:  .menu 1  …  .menu 7
 *  Edit commands in CATEGORIES below. Edit looks in STYLES below.
 * ───────────────────────────────────────────────────────────── */

// [command, optional note]
const CATEGORIES = [
    { icon: '👑', name: 'OWNER', cmds: [['owner'], ['sudo'], ['unsudo'], ['mode'], ['anticall'], ['cleartmp'], ['vv', 'reply to view-once']] },
    { icon: '🛡️', name: 'GROUP', cmds: [['kick'], ['ban'], ['unban'], ['promote'], ['demote'], ['mute'], ['unmute'], ['open'], ['close'], ['tagall'], ['tagnotadmin'], ['hidetag'], ['tag'], ['setpp'], ['resetlink'], ['groupinfo'], ['delete'], ['warn'], ['warnings']] },
    { icon: '🔒', name: 'PROTECTION', cmds: [['antilink'], ['antibadword'], ['antitag'], ['antidelete'], ['anticall'], ['welcome'], ['goodbye']] },
    { icon: '🤖', name: 'AUTO', cmds: [['autostatus'], ['autoread'], ['autotyping'], ['areact'], ['chatbot'], ['pmblocker']] },
    { icon: '📥', name: 'DOWNLOADER', cmds: [
        ['play', 'song name → audio'], ['song', 'song info'], ['video', 'name → video'],
        ['ytmp3', 'YouTube link → audio'], ['ytmp4', 'YouTube link → video'],
        ['tiktok', 'TikTok reel/video'], ['instagram', 'Instagram reel/post'], ['facebook', 'Facebook video'],
        ['apk', 'app name → APK file'], ['spotify']] },
    { icon: '🔎', name: 'SEARCH & MEDIA', cmds: [['gif'], ['ss'], ['igs'], ['lyrics']] },
    { icon: '🖼️', name: 'STICKER & IMAGE', cmds: [['s'], ['sticker'], ['attp'], ['take', 'video = sound sticker'], ['simage'], ['blur'], ['removebg'], ['imagine'], ['sora'], ['emojimix'], ['metallic'], ['ice'], ['snow'], ['neon'], ['fire'], ['glitch'], ['matrix']] },
    { icon: '🎮', name: 'GAMES & FUN', cmds: [['ttt'], ['move'], ['hangman'], ['guess'], ['trivia'], ['answer'], ['8ball'], ['ship'], ['joke'], ['quote'], ['fact'], ['meme'], ['truth'], ['dare'], ['flirt'], ['shayari'], ['compliment'], ['insult'], ['simp'], ['stupid'], ['hug'], ['pat'], ['kiss'], ['cry'], ['wink']] },
    { icon: '🧠', name: 'AI & TOOLS', cmds: [['ai'], ['gpt'], ['translate'], ['tts']] },
    { icon: '🧩', name: 'EXTRAS & ALIASES', cmds: [
        ['menu'], ['help'], ['commands'], ['list'], ['bot'], ['status'], ['crop'], ['steal'],
        ['rmbg'], ['nobg'], ['ytv'], ['ig'], ['fb'], ['trt'], ['del'], ['revoke'],
        ['viewonce'], ['vv2'], ['rvo'], ['roseday'], ['goodnight'], ['gn'], ['pies'],
        ['nom'], ['poke'], ['wasted'], ['glass'], ['jail'], ['passed'], ['triggered'],
        ['china'], ['india'], ['japan'], ['korea'], ['malaysia'], ['indonesia'],
        ['thailand'], ['usa'], ['pakistan'], ['uk']
    ] },
    { icon: '📋', name: 'INFO', cmds: [['ping'], ['alive'], ['settings'], ['staff'], ['github'], ['news']] },
];

const note = (n) => (n ? `  _(${n})_` : '');
const owners = () => settings.owners.map(o => o.name);
const bar = (ch, n) => ch.repeat(n);

// Each style: header(ctx) / open(cat) / item(cmd, isLast) / close(cat) / gap / footer
const STYLES = [
    // 1 ── BOX
    {
        header: c => `╔═══════════════════════╗\n║  ⚡ *${c.name}* ⚡\n║  🔖 v${c.ver}  •  Prefix: *${c.p}*\n║  ⏱ Uptime: ${c.up}\n╚═══════════════════════╝\n\n👑 *Owners*\n${owners().map(n => `  ➤ ${n}`).join('\n')}`,
        open:  cat => `┏━━〔 ${cat.icon} *${cat.name}* 〕━━┓`,
        item:  (c, p) => `┃ ➤ ${p}${c[0]}${note(c[1])}`,
        close: () => `┗━━━━━━━━━━━━━━━━┛`,
    },
    // 2 ── ROUNDED
    {
        header: c => `╭━━━━━━━━━━━━━━━━━━━╮\n┃   ✨ *${c.name}* ✨\n┃   🔖 Version: ${c.ver}\n┃   🔰 Prefix: ${c.p}\n┃   ⏱ Uptime: ${c.up}\n┃   👑 ${owners().join(' • ')}\n╰━━━━━━━━━━━━━━━━━━━╯`,
        open:  cat => `╭─❖ ${cat.icon} *${cat.name}* ❖─╮`,
        item:  (c, p) => `│ ◈ ${p}${c[0]}${note(c[1])}`,
        close: () => `╰─────────────────╯`,
    },
    // 3 ── SIDE-LINE
    {
        header: c => `▛▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▜\n   🔥 *${c.name}* 🔥\n   v${c.ver}  ⌁  Prefix: ${c.p}\n   Uptime: ${c.up}\n▙▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▟\n\n👑 ${owners().join(' • ')}`,
        open:  cat => `▌${cat.icon} *${cat.name}*`,
        item:  (c, p) => `▌ ⌬ ${p}${c[0]}${note(c[1])}`,
        close: () => `▌━━━━━━━━━━━━━━`,
    },
    // 4 ── STAR
    {
        header: c => `━━━━━━━━━━━━━━━━━━━━━\n      ⚜️ *${c.name}* ⚜️\n━━━━━━━━━━━━━━━━━━━━━\n ✦ Version  : ${c.ver}\n ✦ Prefix   : ${c.p}\n ✦ Uptime   : ${c.up}\n ✦ Owners   : ${owners().join(' • ')}\n━━━━━━━━━━━━━━━━━━━━━`,
        open:  cat => `◤━━ ${cat.icon} *${cat.name}* ━━◥`,
        item:  (c, p) => `  ✦ ${p}${c[0]}${note(c[1])}`,
        close: () => `◣━━━━━━━━━━━━━━◢`,
    },
    // 5 ── NEON BLOCKS
    {
        header: c => `▰▱▰▱▰▱▰▱▰▱▰▱▰▱▰▱▰▱\n   💎 *${c.name}* 💎\n▰▱▰▱▰▱▰▱▰▱▰▱▰▱▰▱▰▱\n⟡ Version : ${c.ver}\n⟡ Prefix  : ${c.p}\n⟡ Uptime  : ${c.up}\n⟡ Owners  : ${owners().join(' • ')}`,
        open:  cat => `▰▱ ${cat.icon} *${cat.name}* ▱▰`,
        item:  (c, p) => ` ⟡ ${p}${c[0]}${note(c[1])}`,
        close: () => `▱▰▱▰▱▰▱▰▱▰▱▰▱▰`,
        noGap: true,
    },
    // 6 ── TREE
    {
        header: c => `┌──────────────────────┐\n│  👑 *${c.name}*\n│  ◦ v${c.ver}   ◦ Prefix: ${c.p}\n│  ◦ Uptime: ${c.up}\n└──────────────────────┘\n👑 ${owners().join(' • ')}`,
        open:  cat => `╭─⟪ ${cat.icon} *${cat.name}* ⟫`,
        item:  (c, p, last) => `${last ? '╰' : '├'}⊳ ${p}${c[0]}${note(c[1])}`,
        close: () => null,
    },
    // 7 ── ORNATE
    {
        header: c => `❖━━━━━━━━━━━━━━━━━━❖\n  🌟 *${c.name}* 🌟\n❖━━━━━━━━━━━━━━━━━━❖\n❖ Version ➜ ${c.ver}\n❖ Prefix  ➜ ${c.p}\n❖ Uptime  ➜ ${c.up}\n❖ Owners  ➜ ${owners().join(' • ')}`,
        open:  cat => `▓▒░ ${cat.icon} *${cat.name}* ░▒▓`,
        item:  (c, p) => ` ⦿ ${p}${c[0]}${note(c[1])}`,
        close: () => `░▒▓▓▒░░▒▓▓▒░░▒▓▓▒░`,
        noGap: true,
    },
];

// Style counter is saved to disk, so the menu keeps changing even after a bot restart.
const STATE = path.join(__dirname, '..', 'data', 'menustyle.json');
function nextStyle() {
    let prev = -1;
    try { prev = JSON.parse(fs.readFileSync(STATE, 'utf8')).last; } catch (e) {}
    const idx = Number.isInteger(prev) ? (prev + 1) % STYLES.length : Math.floor(Math.random() * STYLES.length);
    try { fs.writeFileSync(STATE, JSON.stringify({ last: idx })); } catch (e) {}
    return idx;
}

function build(styleIdx) {
    const up = process.uptime();
    const d = Math.floor(up / 86400), h = Math.floor((up % 86400) / 3600), m = Math.floor((up % 3600) / 60);
    const p = settings.prefix;
    const ctx = { name: settings.botName, ver: settings.version, p, up: `${d}d ${h}h ${m}m` };
    const S = STYLES[styleIdx];
    const out = [S.header(ctx), ''];
    for (const cat of CATEGORIES) {
        out.push(S.open(cat));
        cat.cmds.forEach((c, i) => out.push(S.item(c, p, i === cat.cmds.length - 1)));
        const cl = S.close(cat);
        if (cl) out.push(cl);
        out.push('');
    }
    out.push(`⚡ ${settings.botName}\n👑 Powered by: ${owners().join(' • ')}`);
    return out.join('\n');
}

async function helpCommand(sock, chatId, message) {
    const raw = (message.message?.conversation || message.message?.extendedTextMessage?.text || '').trim();
    const pick = raw.match(/(\d)\s*$/);                       // ".menu 3" or ".menu3"
    let idx;
    if (pick && +pick[1] >= 1 && +pick[1] <= STYLES.length) idx = +pick[1] - 1;   // manual choice
    else idx = nextStyle();                                                        // automatic: new style every time
    const text = build(idx);
    // The menu must never fail just because the optional branding image is
    // unavailable. Send the complete text menu as the guaranteed response;
    // then try the image as a best-effort branded preview. A failed remote
    // image fetch must not become "Error processing command" for .menu/.help.
    await sock.sendMessage(chatId, { text }, { quoted: message });
    if (settings.menuImage) {
        try {
            await sock.sendMessage(chatId, { image: { url: settings.menuImage }, caption: `⚡ ${settings.botName}` }, { quoted: message });
        } catch (imageError) {
            console.warn(`[Help] Menu image unavailable: ${imageError.message}`);
        }
    }
}

module.exports = helpCommand;
module.exports.build = build;
module.exports.STYLE_COUNT = STYLES.length;
