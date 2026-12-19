// Minecraft + Fabric version helpers.
const fs = require('fs');
const path = require('path');

const MANIFEST = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';
const FABRIC = 'https://meta.fabricmc.net/v2';

let manifestCache = null;

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`בקשה נכשלה: ${url} (${res.status})`);
  return res.json();
}

async function getManifest() {
  if (!manifestCache) manifestCache = await getJson(MANIFEST);
  return manifestCache;
}

async function listReleases() {
  const m = await getManifest();
  return m.versions.filter((v) => v.type === 'release').map((v) => v.id);
}

// Which Java major version a Minecraft version needs.
async function requiredJava(mcVersion) {
  try {
    const m = await getManifest();
    const entry = m.versions.find((v) => v.id === mcVersion);
    if (entry) {
      const json = await getJson(entry.url);
      if (json.javaVersion && json.javaVersion.majorVersion) return json.javaVersion.majorVersion;
    }
  } catch (_) { /* fall back to the table below */ }
  const [, minor = 0, patch = 0] = mcVersion.split('.').map(Number);
  if (minor < 17) return 8;
  if (minor === 17) return 16;
  if (minor < 20 || (minor === 20 && patch < 5)) return 17;
  return 21;
}

// Installs the Fabric loader profile into <root>/versions and returns its id.
async function installFabric(root, mcVersion) {
  const loaders = await getJson(`${FABRIC}/versions/loader/${mcVersion}`);
  if (!loaders.length) throw new Error(`Fabric לא זמין לגרסה ${mcVersion}`);
  const loader = (loaders.find((l) => l.loader.stable) || loaders[0]).loader.version;
  const profile = await getJson(`${FABRIC}/versions/loader/${mcVersion}/${loader}/profile/json`);
  const dir = path.join(root, 'versions', profile.id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${profile.id}.json`), JSON.stringify(profile, null, 2));
  return profile.id;
}

module.exports = { listReleases, requiredJava, installFabric };
