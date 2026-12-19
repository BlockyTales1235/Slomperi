const $ = (id) => document.getElementById(id);
const PINNED = ['1.8.9', '1.12.2', '1.16.5', '1.20.1']; // popular PvP versions
let account = null;
let settings = null;

// ---------- helpers ----------
function toast(msg, ok = false) {
  const t = $('toast');
  t.textContent = msg;
  t.className = 'toast show' + (ok ? ' ok' : '');
  clearTimeout(t._h);
  t._h = setTimeout(() => (t.className = 'toast'), 4000);
}
function setProgress(stage, percent) {
  $('progressText').textContent = stage;
  $('progressBar').style.width = `${percent || 0}%`;
}
function appendLog(line) {
  const el = $('log');
  const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 20;
  el.textContent += line.endsWith('\n') ? line : line + '\n';
  if (el.textContent.length > 300000) el.textContent = el.textContent.slice(-200000);
  if (atBottom) el.scrollTop = el.scrollHeight;
}
const errMsg = (e) => String(e && e.message ? e.message : e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

// ---------- window + nav ----------
document.querySelectorAll('[data-win]').forEach((b) => b.addEventListener('click', () => orla.window(b.dataset.win)));
document.querySelectorAll('.nav').forEach((b) =>
  b.addEventListener('click', () => {
    document.querySelectorAll('.nav').forEach((n) => n.classList.toggle('active', n === b));
    document.querySelectorAll('.page').forEach((p) => p.classList.toggle('active', p.id === `page-${b.dataset.page}`));
  })
);

// ---------- account ----------
$('avatar').addEventListener('error', () => $('avatar').removeAttribute('src'));
function renderAccount() {
  $('accountName').textContent = account ? account.name : 'לא מחובר';
  $('accountBtn').textContent = account ? 'התנתק' : 'התחבר עם Microsoft';
  $('avatar').src = account ? `https://mc-heads.net/avatar/${account.uuid}/40` : '';
}
$('accountBtn').addEventListener('click', async () => {
  try {
    if (account) account = await orla.logout();
    else {
      $('accountBtn').textContent = 'מתחבר...';
      account = await orla.login();
      toast(`ברוך הבא, ${account.name}!`, true);
    }
  } catch (e) {
    toast('ההתחברות בוטלה או נכשלה');
    appendLog(`[Orla] Login error: ${errMsg(e)}`);
  }
  renderAccount();
});

// ---------- settings ----------
const fields = ['ramMax', 'ramMin', 'width', 'height', 'fullscreen', 'pvpFlags', 'closeOnLaunch', 'javaPath', 'extraJvmArgs'];
const fmtRam = (mb) => (mb >= 1024 ? `${(mb / 1024).toFixed(1).replace('.0', '')}GB` : `${mb}MB`);

function fillSettings() {
  for (const f of fields) {
    const el = $(f);
    if (el.type === 'checkbox') el.checked = !!settings[f];
    else el.value = settings[f];
  }
  $('fabricToggle').checked = settings.fabric;
  $('ramMaxVal').textContent = fmtRam(settings.ramMax);
  $('ramMinVal').textContent = fmtRam(settings.ramMin);
}

let saveTimer;
async function save(patch) {
  settings = await orla.setSettings(patch);
  $('savedMsg').classList.add('show');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => $('savedMsg').classList.remove('show'), 1200);
}

for (const f of fields) {
  const el = $(f);
  el.addEventListener(el.type === 'range' ? 'input' : 'change', () => {
    let v = el.type === 'checkbox' ? el.checked : el.type === 'text' ? el.value.trim() : Number(el.value);
    if (f === 'ramMin' && v > Number($('ramMax').value)) { v = Number($('ramMax').value); el.value = v; }
    if (f === 'ramMax' && v < Number($('ramMin').value)) { $('ramMin').value = v; save({ ramMin: v }); $('ramMinVal').textContent = fmtRam(v); }
    if (f === 'ramMax' || f === 'ramMin') $(`${f}Val`).textContent = fmtRam(v);
    save({ [f]: v });
  });
}
$('fabricToggle').addEventListener('change', (e) => save({ fabric: e.target.checked }));
$('versionSelect').addEventListener('change', (e) => save({ version: e.target.value }));
$('openFolder').addEventListener('click', () => orla.openFolder());
$('clearLog').addEventListener('click', () => ($('log').textContent = ''));

async function loadVersions() {
  const sel = $('versionSelect');
  let all = PINNED;
  try { all = await orla.versions(); } catch (e) { appendLog(`[Orla] Could not load version list: ${errMsg(e)}`); }
  const pinned = PINNED.filter((v) => all.includes(v));
  const latest = all.filter((v) => !pinned.includes(v));
  sel.innerHTML = '';
  const group = (label, list) => {
    const g = document.createElement('optgroup');
    g.label = label;
    list.forEach((v) => g.appendChild(new Option(v, v)));
    sel.appendChild(g);
  };
  group('⚔️ PvP פופולרי', pinned);
  group('כל הגרסאות', latest);
  if (!all.includes(settings.version)) sel.appendChild(new Option(settings.version, settings.version));
  sel.value = settings.version;
}

// ---------- launch ----------
$('playBtn').addEventListener('click', async () => {
  if (!account) return toast('צריך להתחבר עם חשבון Microsoft כדי לשחק');
  const btn = $('playBtn');
  btn.disabled = true;
  btn.textContent = 'טוען...';
  try {
    await orla.launch();
  } catch (e) {
    toast(errMsg(e));
    appendLog(`[Orla] Launch error: ${errMsg(e)}`);
    setProgress('הפעלה נכשלה', 0);
    btn.disabled = false;
    btn.textContent = 'שחק';
  }
});

orla.on('log', appendLog);
orla.on('progress', ({ stage, percent }) => setProgress(stage, percent));
orla.on('game-state', ({ running }) => {
  $('playBtn').disabled = running;
  $('playBtn').textContent = running ? 'במשחק' : 'שחק';
  if (!running) setProgress('מוכן לשחק', 0);
});

// ---------- init ----------
(async () => {
  settings = await orla.getSettings();
  fillSettings();
  loadVersions();
  $('accountBtn').textContent = 'בודק חשבון...';
  account = await orla.restore().catch(() => null);
  renderAccount();
})();
