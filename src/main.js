const { app, BrowserWindow, ipcMain, shell, safeStorage } = require('electron');
const fs = require('fs');
const path = require('path');
const { Auth } = require('msmc');
const { Client } = require('minecraft-launcher-core');
const { ensureJava } = require('./java');
const { listReleases, requiredJava, installFabric } = require('./versions');

const GAME_DIR = path.join(app.getPath('appData'), '.orlaclient');
const RUNTIME_DIR = path.join(GAME_DIR, 'runtime');
const SETTINGS_FILE = path.join(app.getPath('userData'), 'settings.json');
const ACCOUNT_FILE = path.join(app.getPath('userData'), 'account.dat');

// JVM flags tuned for smooth, low-stutter PvP (G1GC with short pauses).
const PVP_JVM_ARGS = [
  '-XX:+UnlockExperimentalVMOptions', '-XX:+UseG1GC', '-XX:G1NewSizePercent=20',
  '-XX:G1ReservePercent=20', '-XX:MaxGCPauseMillis=50', '-XX:G1HeapRegionSize=32M',
  '-XX:+DisableExplicitGC', '-XX:+AlwaysPreTouch', '-XX:+ParallelRefProcEnabled',
];

const DEFAULT_SETTINGS = {
  version: '1.8.9',
  fabric: false,
  ramMax: 4096,
  ramMin: 1024,
  width: 1280,
  height: 720,
  fullscreen: false,
  pvpFlags: true,
  closeOnLaunch: false,
  javaPath: '',
  extraJvmArgs: '',
};

let win = null;
let mcToken = null; // msmc Minecraft object for the logged-in account
let gameRunning = false;
const authManager = new Auth('select_account');

// ---------- persistence ----------
function loadSettings() {
  try { return { ...DEFAULT_SETTINGS, ...JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')) }; }
  catch { return { ...DEFAULT_SETTINGS }; }
}
function saveSettings(s) {
  fs.mkdirSync(path.dirname(SETTINGS_FILE), { recursive: true });
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(s, null, 2));
}
function saveRefreshToken(token) {
  const data = safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(token) : Buffer.from(token, 'utf8');
  fs.writeFileSync(ACCOUNT_FILE, data);
}
function readRefreshToken() {
  if (!fs.existsSync(ACCOUNT_FILE)) return null;
  const data = fs.readFileSync(ACCOUNT_FILE);
  try { return safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(data) : data.toString('utf8'); }
  catch { return null; }
}

function profileOf(token) {
  return token ? { name: token.profile.name, uuid: token.profile.id } : null;
}

const send = (channel, payload) => win && !win.isDestroyed() && win.webContents.send(channel, payload);
const log = (line) => send('log', String(line));

// ---------- window ----------
function createWindow() {
  win = new BrowserWindow({
    width: 1100,
    height: 680,
    minWidth: 900,
    minHeight: 580,
    frame: false,
    backgroundColor: '#0d0b14',
    title: 'Orla Client',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => { if (!gameRunning) app.quit(); });

// ---------- IPC ----------
ipcMain.on('window', (_e, action) => {
  if (!win) return;
  if (action === 'min') win.minimize();
  else if (action === 'max') win.isMaximized() ? win.unmaximize() : win.maximize();
  else if (action === 'close') win.close();
});

ipcMain.handle('settings:get', () => loadSettings());
ipcMain.handle('settings:set', (_e, s) => { const merged = { ...loadSettings(), ...s }; saveSettings(merged); return merged; });
ipcMain.handle('versions', () => listReleases());
ipcMain.handle('open-folder', () => { fs.mkdirSync(GAME_DIR, { recursive: true }); shell.openPath(GAME_DIR); });

// Restore a saved Microsoft login on startup.
ipcMain.handle('account:restore', async () => {
  const refresh = readRefreshToken();
  if (!refresh) return null;
  try {
    const xbox = await authManager.refresh(refresh);
    mcToken = await xbox.getMinecraft();
    saveRefreshToken(xbox.save());
    return profileOf(mcToken);
  } catch (e) {
    log(`[Orla] Saved login expired: ${e.message || e}`);
    return null;
  }
});

ipcMain.handle('account:login', async () => {
  const xbox = await authManager.launch('electron', { width: 500, height: 650, resizable: false, title: 'Microsoft Login' });
  mcToken = await xbox.getMinecraft();
  saveRefreshToken(xbox.save());
  return profileOf(mcToken);
});

ipcMain.handle('account:logout', () => {
  mcToken = null;
  fs.rmSync(ACCOUNT_FILE, { force: true });
  return null;
});

ipcMain.handle('launch', async () => {
  if (gameRunning) throw new Error('המשחק כבר פועל');
  if (!mcToken) throw new Error('צריך להתחבר עם חשבון Microsoft קודם');
  const s = loadSettings();
  const progress = (stage, percent) => send('progress', { stage, percent });

  // Make sure the token is still fresh before launching.
  mcToken = await mcToken.refresh();

  let javaPath = s.javaPath;
  if (!javaPath) {
    const major = await requiredJava(s.version);
    javaPath = await ensureJava(RUNTIME_DIR, major, ({ stage, percent }) => progress(stage, percent));
  }
  log(`[Orla] Java: ${javaPath}`);

  const version = { number: s.version, type: 'release' };
  if (s.fabric) {
    progress('מתקין Fabric...', 0);
    version.custom = await installFabric(GAME_DIR, s.version);
    log(`[Orla] Fabric profile: ${version.custom}`);
  }

  const jvmArgs = [...(s.pvpFlags ? PVP_JVM_ARGS : []), ...s.extraJvmArgs.split(/\s+/).filter(Boolean)];

  const launcher = new Client();
  launcher.on('debug', log);
  launcher.on('data', log);
  launcher.on('progress', (p) => progress(`מוריד ${p.type}...`, p.total ? Math.round((p.task / p.total) * 100) : 0));
  launcher.on('close', (code) => {
    gameRunning = false;
    log(`[Orla] Minecraft closed (code ${code})`);
    send('game-state', { running: false });
    if (!win || win.isDestroyed()) app.quit();
    else if (s.closeOnLaunch) win.show();
  });

  progress('מכין את המשחק...', 0);
  const child = await launcher.launch({
    root: GAME_DIR,
    authorization: mcToken.mclc(),
    version,
    javaPath,
    memory: { max: `${s.ramMax}M`, min: `${s.ramMin}M` },
    window: { width: s.width, height: s.height, fullscreen: s.fullscreen },
    customArgs: jvmArgs,
    overrides: { detached: false },
  });
  if (!child) throw new Error('המשחק לא הצליח לעלות - בדוק את הקונסול');

  gameRunning = true;
  send('game-state', { running: true });
  progress('המשחק פועל!', 100);
  if (s.closeOnLaunch && win) win.hide();
  return true;
});
