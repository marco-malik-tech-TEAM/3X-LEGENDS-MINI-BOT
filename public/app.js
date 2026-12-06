'use strict';

const socket = io({ transports: ['websocket', 'polling'] });
let sessionId = null;
let connected = false;
let pairingTimer = null;
let qrTimer = null;
let rawPairingCode = '';

socket.on('connect', () => setConnectionBadge(true));
socket.on('disconnect', () => setConnectionBadge(false));
socket.on('session_id', ({ sessionId: sid }) => { sessionId = sid; });
socket.on('status', ({ message }) => setStatus(message));
socket.on('qr', ({ qr }) => showQR(qr));
socket.on('pairing_code', ({ code, rawCode }) => showPairingCode(code, rawCode));
socket.on('connected', ({ message }) => {
    connected = true;
    clearPairingTimers();
    showSuccess();
    showToast(message || 'Connected successfully!', 'success');
});
socket.on('logged_out', ({ message }) => {
    showToast(message || 'Session logged out. Please connect again.', 'error');
    resetUI();
});
socket.on('error', ({ message }) => {
    clearPairingTimers();
    removePairSpinner();
    showToast(message || 'Connection failed. Please try again.', 'error');
    resetPairingControls();
});

function setConnectionBadge(isOnline) {
    const badge = document.querySelector('.header-badge');
    if (!badge) return;
    badge.innerHTML = `<span class="dot ${isOnline ? '' : 'offline'}"></span>${isOnline ? 'Live system' : 'Reconnecting'}`;
}

function switchTab(tab) {
    document.getElementById('tabQR').classList.toggle('active', tab === 'qr');
    document.getElementById('tabPair').classList.toggle('active', tab === 'pair');
    document.getElementById('panelQR').classList.toggle('hidden', tab !== 'qr');
    document.getElementById('panelPair').classList.toggle('hidden', tab !== 'pair');
}

function startQR() {
    clearPairingTimers();
    const btn = document.getElementById('btnQR');
    btn.disabled = true;
    document.getElementById('qrPlaceholder').classList.add('hidden');
    document.getElementById('qrImage').classList.add('hidden');
    document.getElementById('qrLoader').classList.remove('hidden');
    setStatus('Waiting for a fresh QR code from WhatsApp…');
    socket.emit('start_qr');
    qrTimer = setTimeout(() => {
        if (!document.getElementById('qrImage').classList.contains('hidden')) return;
        btn.disabled = false;
        setStatus('QR expired or unavailable. Generate a fresh code.');
        showToast('The QR request timed out. Please try again.', 'error');
        resetQRControls();
    }, 60000);
}

function showQR(qrDataURL) {
    clearTimeout(qrTimer);
    const img = document.getElementById('qrImage');
    document.getElementById('qrPlaceholder').classList.add('hidden');
    document.getElementById('qrLoader').classList.add('hidden');
    img.src = qrDataURL;
    img.classList.remove('hidden');
    document.getElementById('btnQR').disabled = false;
    showToast('QR code ready — scan it from WhatsApp Linked Devices.', 'success');
}

function startPairing() {
    clearPairingTimers();
    const input = document.getElementById('phoneInput');
    const phone = input.value.replace(/\D/g, '');
    if (!/^\d{10,15}$/.test(phone)) {
        showToast('Enter 10–15 digits with your country code, without + or spaces.', 'error');
        input.focus();
        return;
    }
    const btn = document.getElementById('btnPair');
    btn.disabled = true;
    document.getElementById('pairPlaceholder').classList.add('hidden');
    document.getElementById('pairCodeDisplay').classList.add('hidden');
    removePairSpinner();
    const spinner = createSpinner();
    document.getElementById('pairZone').appendChild(spinner);
    setStatus('Preparing a secure WhatsApp pairing request…');
    socket.emit('start_pairing', { phone });
    pairingTimer = setTimeout(() => {
        btn.disabled = false;
        removePairSpinner();
        showToast('No code arrived. Check the number and request a fresh code.', 'error');
        resetPairingControls();
    }, 60000);
}

function createSpinner() {
    const div = document.createElement('div');
    div.id = 'pairSpinner';
    div.innerHTML = '<div class="pair-spinner-inner"><div class="spinner"></div><p>Requesting a fresh code…</p></div>';
    return div;
}

function showPairingCode(code, rawCode = '') {
    clearTimeout(pairingTimer);
    removePairSpinner();
    document.getElementById('pairPlaceholder').classList.add('hidden');
    rawPairingCode = rawCode || String(code || '').replace(/[^A-Za-z0-9]/g, '');
    document.getElementById('pairCode').textContent = code || '--------';
    document.getElementById('pairCodeDisplay').classList.remove('hidden');
    document.getElementById('btnPair').disabled = false;
    setStatus('Code ready. Copy it and enter it in WhatsApp now.');
    showToast('Pairing code ready — copy it into WhatsApp.', 'success');
}

async function copyPairingCode() {
    // WhatsApp expects the original 8-character value. The hyphenated value
    // is only for readability on screen.
    const code = rawPairingCode || document.getElementById('pairCode').textContent.replace(/[^A-Za-z0-9]/g, '');
    if (!code || code === '----' || code === '--------') return;
    try {
        await navigator.clipboard.writeText(code);
    } catch (_) {
        const area = document.createElement('textarea');
        area.value = code;
        area.style.position = 'fixed'; area.style.opacity = '0';
        document.body.appendChild(area); area.select();
        document.execCommand('copy'); area.remove();
    }
    const button = document.getElementById('copyPairCode');
    button.textContent = 'Copied';
    showToast('Pairing code copied. Enter it in WhatsApp.', 'success');
    setTimeout(() => { button.textContent = 'Copy code'; }, 1800);
}

function showSuccess() {
    document.getElementById('mainCard').classList.add('hidden');
    document.getElementById('successCard').classList.remove('hidden');
}

function resetQRControls() {
    document.getElementById('qrPlaceholder').classList.remove('hidden');
    document.getElementById('qrImage').classList.add('hidden');
    document.getElementById('qrImage').src = '';
    document.getElementById('qrLoader').classList.add('hidden');
    document.getElementById('btnQR').disabled = false;
}

function resetPairingControls() {
    removePairSpinner();
    document.getElementById('pairPlaceholder').classList.remove('hidden');
    document.getElementById('pairCodeDisplay').classList.add('hidden');
    document.getElementById('pairCode').textContent = '--------';
    rawPairingCode = '';
    document.getElementById('btnPair').disabled = false;
}

function resetUI() {
    connected = false;
    clearPairingTimers();
    resetQRControls();
    resetPairingControls();
    document.getElementById('phoneInput').value = '';
    document.getElementById('mainCard').classList.remove('hidden');
    document.getElementById('successCard').classList.add('hidden');
    switchTab('qr');
}

function removePairSpinner() {
    document.getElementById('pairSpinner')?.remove();
}

function clearPairingTimers() {
    clearTimeout(pairingTimer); clearTimeout(qrTimer);
    pairingTimer = null; qrTimer = null;
}

function showToast(msg, type = '') {
    const toast = document.getElementById('toast');
    toast.textContent = msg;
    toast.className = `toast ${type}`.trim();
    toast.classList.remove('hidden');
    clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(() => toast.classList.add('hidden'), 5000);
}

function setStatus(msg) {
    const el = document.getElementById('statusText');
    if (el) el.textContent = msg;
}
