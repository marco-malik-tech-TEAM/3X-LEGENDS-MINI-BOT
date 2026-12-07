'use strict';
const api = (path, opts = {}) => fetch('/admin/api' + path, { credentials: 'include', headers: { 'Content-Type': 'application/json' }, ...opts })
    .then(async r => { const data = await r.json().catch(() => ({})); if (!r.ok) throw new Error(data.error || 'Request failed'); return data; });

const loginView = document.getElementById('loginView');
const panelView = document.getElementById('panelView');
let selectedPath = null;
let dirty = false;

async function checkSession() {
    try { await api('/me'); show(panelView); loadFiles(); loadUsers(); }
    catch (e) { show(loginView); }
}
function show(el) { loginView.style.display = el === loginView ? 'flex' : 'none'; panelView.style.display = el === panelView ? 'block' : 'none'; }

document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;
    try {
        await api('/login', { method: 'POST', body: JSON.stringify({ email, password }) });
        show(panelView); loadFiles(); loadUsers();
    } catch (err) { document.getElementById('loginError').textContent = err.message; }
});

document.getElementById('logoutBtn').addEventListener('click', async () => {
    await api('/logout', { method: 'POST' }); show(loginView);
});

// --- Tabs ---
document.querySelectorAll('.tab').forEach(btn => btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
    if (btn.dataset.tab === 'users') loadUsers();
    if (btn.dataset.tab === 'logs') loadLogs();
}));

// --- Restart ---
document.getElementById('restartBtn').addEventListener('click', async () => {
    if (!confirm('Bot ko abhi restart karna hai? Sab WhatsApp sessions khud-ba-khud wapas connect ho jayenge.')) return;
    const result = await api('/restart', { method: 'POST' });
    alert(`Sessions restored: ${result.count || 0}`);
    loadUsers();
});

// --- File tree ---
async function loadFiles() {
    const { tree } = await api('/files');
    const container = document.getElementById('tree');
    container.innerHTML = '';
    container.appendChild(renderTree(tree, 0));
}
function renderTree(nodes, depth) {
    const wrap = document.createElement('div');
    for (const n of nodes) {
        const row = document.createElement('div');
        row.className = 'node ' + (n.type === 'dir' ? 'dir' : 'file') + (n.protected ? ' protected' : '');
        row.style.paddingLeft = (depth * 14 + 8) + 'px';
        row.textContent = (n.type === 'dir' ? '📁 ' : '📄 ') + n.name;
        row.dataset.path = n.path;
        wrap.appendChild(row);
        if (n.type === 'dir') {
            const child = renderTree(n.children, depth + 1);
            child.style.display = 'none';
            row.addEventListener('click', () => { child.style.display = child.style.display === 'none' ? 'block' : 'none'; });
            wrap.appendChild(child);
        } else {
            row.addEventListener('click', () => openFile(n.path, n.protected));
        }
    }
    return wrap;
}

async function openFile(p, isProtected) {
    if (dirty && !confirm('Is file mein bina-save changes hain. Chhod dein?')) return;
    document.querySelectorAll('.node').forEach(n => n.classList.remove('selected'));
    document.querySelectorAll(`.node[data-path="${CSS.escape(p)}"]`).forEach(n => n.classList.add('selected'));
    document.getElementById('currentFilePath').textContent = p;
    const editor = document.getElementById('editor');
    const saveBtn = document.getElementById('saveBtn');
    const deleteBtn = document.getElementById('deleteBtn');
    const uploadLabel = document.getElementById('uploadLabel');
    if (isProtected) {
        editor.value = '(Ye session/security file hai — panel se edit nahi hoti.)';
        editor.disabled = true; saveBtn.disabled = true; deleteBtn.disabled = true;
        uploadLabel.style.display = 'none';
        selectedPath = null;
        return;
    }
    try {
        const { content } = await api('/file?path=' + encodeURIComponent(p));
        editor.disabled = false; editor.value = content; selectedPath = p; dirty = false;
        saveBtn.disabled = false; deleteBtn.disabled = false; uploadLabel.style.display = 'inline-flex';
        setMsg('');
    } catch (e) { setMsg(e.message, true); }
}
document.getElementById('editor').addEventListener('input', () => { dirty = true; });

document.getElementById('saveBtn').addEventListener('click', async () => {
    if (!selectedPath) return;
    const content = document.getElementById('editor').value;
    const autoRestart = document.getElementById('autoRestart').checked;
    try {
        await api('/file', { method: 'POST', body: JSON.stringify({ path: selectedPath, content, autoRestart }) });
        dirty = false;
        setMsg(autoRestart ? '✅ Save ho gaya — bot restart ho raha hai...' : '✅ Save ho gaya.');
    } catch (e) { setMsg(e.message, true); }
});

document.getElementById('deleteBtn').addEventListener('click', async () => {
    if (!selectedPath || !confirm(`${selectedPath} delete karna hai?`)) return;
    try {
        await api('/file?path=' + encodeURIComponent(selectedPath), { method: 'DELETE' });
        document.getElementById('editor').value = ''; selectedPath = null;
        document.getElementById('currentFilePath').textContent = 'Koi file chuniye';
        loadFiles();
    } catch (e) { setMsg(e.message, true); }
});

document.getElementById('newFileBtn').addEventListener('click', async () => {
    const p = prompt('Nayi file ka path likhein (jaise commands/mycmd.js):');
    if (!p) return;
    try {
        await api('/file', { method: 'POST', body: JSON.stringify({ path: p, content: '', autoRestart: false }) });
        await loadFiles();
        openFile(p, false);
    } catch (e) { alert(e.message); }
});

document.getElementById('newFolderBtn').addEventListener('click', async () => {
    const p = prompt('New folder path (for example: uploads/images):');
    if (!p) return;
    try { await api('/folder', { method: 'POST', body: JSON.stringify({ path: p }) }); await loadFiles(); }
    catch (e) { alert(e.message); }
});

function setMsg(text, isErr) {
    const el = document.getElementById('editorMsg');
    el.textContent = text; el.style.color = isErr ? 'var(--danger)' : 'var(--muted)';
}

// --- Search file contents (find which file an error belongs to) ---
async function runSearch() {
    const q = document.getElementById('searchInput').value.trim();
    const box = document.getElementById('searchResults');
    if (!q) { box.innerHTML = ''; return; }
    try {
        const { matches } = await api('/search?q=' + encodeURIComponent(q));
        box.innerHTML = matches.length
            ? matches.map(m => `<div class="result" data-path="${m.path}"><span class="f">${m.path}:${m.line}</span><br><span class="snip">${escapeHtml(m.text)}</span></div>`).join('')
            : '<div class="result">Kuch nahi mila.</div>';
        box.querySelectorAll('.result[data-path]').forEach(el => el.addEventListener('click', () => openFile(el.dataset.path, false)));
    } catch (e) { box.innerHTML = `<div class="result">${e.message}</div>`; }
}
document.getElementById('searchBtn').addEventListener('click', runSearch);
document.getElementById('searchInput').addEventListener('keydown', e => { if (e.key === 'Enter') runSearch(); });
function escapeHtml(s) { return s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])); }

// --- Replace the selected file by uploading a new one from disk ---
document.getElementById('uploadInput').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file || !selectedPath) return;
    const autoRestart = document.getElementById('autoRestart').checked;
    const reader = new FileReader();
    reader.onload = async () => {
        const base64 = reader.result.split(',')[1];
        try {
            await api('/upload', { method: 'POST', body: JSON.stringify({ path: selectedPath, contentBase64: base64, autoRestart }) });
            setMsg(autoRestart ? `✅ ${file.name} se replace ho gaya — bot restart ho raha hai...` : `✅ ${file.name} se replace ho gaya.`);
            openFile(selectedPath, false);
        } catch (err) { setMsg(err.message, true); }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
});

document.getElementById('uploadNewBtn').addEventListener('click', () => document.getElementById('uploadNewInput').click());
document.getElementById('uploadNewInput').addEventListener('change', async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    const p = prompt('Destination path for this file:', file.name);
    if (!p) return;
    const reader = new FileReader();
    reader.onload = async () => {
        try {
            await api('/upload', { method: 'POST', body: JSON.stringify({ path: p, contentBase64: reader.result.split(',')[1], autoRestart: document.getElementById('autoRestart').checked }) });
            await loadFiles(); openFile(p, false); setMsg('✅ File uploaded successfully.');
        } catch (err) { alert(err.message); }
    };
    reader.readAsDataURL(file);
});

// --- Users ---
async function loadUsers() {
    const { users } = await api('/users');
    document.getElementById('userCount').textContent = `Total connected: ${users.length}`;
    const body = document.querySelector('#usersTable tbody');
    body.innerHTML = users.map((u, i) => `<tr><td>${i + 1}</td><td>${u.phone || '—'}</td><td>${u.status}</td><td>${u.connectedAt ? new Date(u.connectedAt).toLocaleString() : '—'}</td></tr>`).join('') || '<tr><td colspan="4">Koi bhi connected nahi hai.</td></tr>';
}

async function loadLogs() {
    try {
        const { logs } = await api('/logs');
        const el = document.getElementById('runtimeLogs');
        el.textContent = logs.map(x => x.line || x).join('\n') || 'No runtime logs yet.';
        el.scrollTop = el.scrollHeight;
    } catch (e) { document.getElementById('runtimeLogs').textContent = e.message; }
}
document.getElementById('refreshLogsBtn').addEventListener('click', loadLogs);

// --- Change password ---
document.getElementById('pwForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const newPassword = document.getElementById('newPassword').value;
    try {
        await api('/change-password', { method: 'POST', body: JSON.stringify({ newPassword }) });
        document.getElementById('pwMsg').textContent = '✅ Password badal diya gaya.';
        document.getElementById('pwMsg').style.color = 'var(--muted)';
        e.target.reset();
    } catch (err) { document.getElementById('pwMsg').textContent = err.message; document.getElementById('pwMsg').style.color = 'var(--danger)'; }
});

checkSession();
