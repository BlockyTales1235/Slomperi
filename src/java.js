// Downloads a matching Java runtime (Eclipse Temurin JRE) so players don't have to install Java themselves.
const fs = require('fs');
const path = require('path');
const { pipeline } = require('stream/promises');
const { Readable } = require('stream');

function platformInfo() {
  const os = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux';
  const arch = process.arch === 'arm64' ? 'aarch64' : 'x64';
  return { os, arch };
}

function javaBinary(home) {
  const exe = process.platform === 'win32' ? 'javaw.exe' : 'java';
  const candidates = [path.join(home, 'bin', exe), path.join(home, 'Contents', 'Home', 'bin', exe)];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

function findInstalled(runtimeDir, major) {
  const base = path.join(runtimeDir, `java-${major}`);
  if (!fs.existsSync(base)) return null;
  for (const entry of fs.readdirSync(base)) {
    const bin = javaBinary(path.join(base, entry));
    if (bin) return bin;
  }
  return null;
}

async function ensureJava(runtimeDir, major, onProgress = () => {}) {
  const existing = findInstalled(runtimeDir, major);
  if (existing) return existing;

  const { os, arch } = platformInfo();
  const url = `https://api.adoptium.net/v3/binary/latest/${major}/ga/${os}/${arch}/jre/hotspot/normal/eclipse`;
  const base = path.join(runtimeDir, `java-${major}`);
  fs.mkdirSync(base, { recursive: true });
  const archive = path.join(base, os === 'windows' ? 'jre.zip' : 'jre.tar.gz');

  onProgress({ stage: `מוריד Java ${major}...`, percent: 0 });
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`הורדת Java נכשלה (${res.status})`);
  const total = Number(res.headers.get('content-length')) || 0;
  let received = 0;
  const body = Readable.fromWeb(res.body);
  body.on('data', (chunk) => {
    received += chunk.length;
    if (total) onProgress({ stage: `מוריד Java ${major}...`, percent: Math.round((received / total) * 100) });
  });
  await pipeline(body, fs.createWriteStream(archive));

  onProgress({ stage: `מחלץ Java ${major}...`, percent: 100 });
  if (os === 'windows') {
    const AdmZip = require('adm-zip');
    new AdmZip(archive).extractAllTo(base, true);
  } else {
    const tar = require('tar');
    await tar.x({ file: archive, cwd: base });
  }
  fs.rmSync(archive, { force: true });

  const bin = findInstalled(runtimeDir, major);
  if (!bin) throw new Error('לא נמצא קובץ Java אחרי החילוץ');
  if (process.platform !== 'win32') fs.chmodSync(bin, 0o755);
  return bin;
}

module.exports = { ensureJava };
