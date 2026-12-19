// Fabric mod management backed by Modrinth (https://modrinth.com).
const fs = require('fs');
const path = require('path');
const { pipeline } = require('stream/promises');
const { Readable } = require('stream');

const API = 'https://api.modrinth.com/v2';
const HEADERS = { 'User-Agent': 'OrlaClient/1.0.0 (Minecraft PvP launcher)' };

// Recommended mods for PvP, shown before any search.
const RECOMMENDED = [
  'sodium', 'lithium', 'iris', 'entityculling', 'ferrite-core',
  'xaeros-minimap', 'xaeros-world-map', 'zoomify', 'appleskin', 'modmenu', 'fabric-api',
];

async function api(url) {
  const res = await fetch(`${API}${url}`, { headers: HEADERS });
  if (!res.ok) throw new Error(`Modrinth: ${res.status}`);
  return res.json();
}

const indexFile = (modsDir) => path.join(modsDir, '.orla-mods.json');
function readIndex(modsDir) {
  try { return JSON.parse(fs.readFileSync(indexFile(modsDir), 'utf8')); } catch { return {}; }
}
function writeIndex(modsDir, index) {
  fs.mkdirSync(modsDir, { recursive: true });
  fs.writeFileSync(indexFile(modsDir), JSON.stringify(index, null, 2));
}
const baseName = (file) => file.replace(/\.disabled$/, '');

function cardOf(p) {
  return {
    id: p.project_id || p.id,
    slug: p.slug,
    title: p.title,
    description: p.description,
    icon: p.icon_url || '',
    downloads: p.downloads,
  };
}

function list(modsDir) {
  if (!fs.existsSync(modsDir)) return [];
  const index = readIndex(modsDir);
  return fs.readdirSync(modsDir)
    .filter((f) => f.endsWith('.jar') || f.endsWith('.jar.disabled'))
    .map((file) => {
      const meta = index[baseName(file)] || {};
      return { file, enabled: !file.endsWith('.disabled'), title: meta.title || baseName(file), icon: meta.icon || '', projectId: meta.projectId || null };
    })
    .sort((a, b) => a.title.localeCompare(b.title));
}

async function recommended(mcVersion) {
  const projects = await api(`/projects?ids=${encodeURIComponent(JSON.stringify(RECOMMENDED))}`);
  const order = (p) => RECOMMENDED.indexOf(p.slug);
  return projects
    .filter((p) => p.loaders.includes('fabric') && p.game_versions.includes(mcVersion))
    .sort((a, b) => order(a) - order(b))
    .map(cardOf);
}

async function search(query, mcVersion) {
  const facets = JSON.stringify([['project_type:mod'], ['categories:fabric'], [`versions:${mcVersion}`]]);
  const data = await api(`/search?query=${encodeURIComponent(query)}&facets=${encodeURIComponent(facets)}&limit=30`);
  return data.hits.map(cardOf);
}

async function bestVersion(projectId, mcVersion) {
  const q = `loaders=${encodeURIComponent('["fabric"]')}&game_versions=${encodeURIComponent(JSON.stringify([mcVersion]))}`;
  const versions = await api(`/project/${projectId}/version?${q}`);
  return versions.find((v) => v.version_type === 'release') || versions[0] || null;
}

// Installs a mod and its required dependencies. Returns the titles installed.
async function install(modsDir, projectId, mcVersion, onStatus = () => {}, seen = new Set()) {
  if (seen.has(projectId)) return [];
  seen.add(projectId);
  fs.mkdirSync(modsDir, { recursive: true });
  const index = readIndex(modsDir);

  const already = Object.entries(index).find(([file, m]) => m.projectId === projectId &&
    (fs.existsSync(path.join(modsDir, file)) || fs.existsSync(path.join(modsDir, `${file}.disabled`))));
  if (already) return [];

  const project = await api(`/project/${projectId}`);
  const version = await bestVersion(projectId, mcVersion);
  if (!version) throw new Error(`${project.title} לא זמין ל-${mcVersion} עם Fabric`);
  const file = version.files.find((f) => f.primary) || version.files[0];

  onStatus(`מוריד ${project.title}...`);
  const res = await fetch(file.url, { headers: HEADERS });
  if (!res.ok) throw new Error(`הורדת ${project.title} נכשלה (${res.status})`);
  const safeName = path.basename(file.filename);
  await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(path.join(modsDir, safeName)));

  const fresh = readIndex(modsDir);
  fresh[safeName] = { projectId, title: project.title, icon: project.icon_url || '', version: version.version_number };
  writeIndex(modsDir, fresh);

  const installed = [project.title];
  for (const dep of version.dependencies || []) {
    if (dep.dependency_type === 'required' && dep.project_id) {
      installed.push(...await install(modsDir, dep.project_id, mcVersion, onStatus, seen));
    }
  }
  return installed;
}

function toggle(modsDir, file) {
  const from = path.join(modsDir, path.basename(file));
  const to = file.endsWith('.disabled') ? from.replace(/\.disabled$/, '') : `${from}.disabled`;
  fs.renameSync(from, to);
}

function remove(modsDir, file) {
  fs.rmSync(path.join(modsDir, path.basename(file)), { force: true });
  const index = readIndex(modsDir);
  delete index[baseName(path.basename(file))];
  writeIndex(modsDir, index);
}

function addFiles(modsDir, paths) {
  fs.mkdirSync(modsDir, { recursive: true });
  for (const p of paths) if (p.endsWith('.jar')) fs.copyFileSync(p, path.join(modsDir, path.basename(p)));
}

module.exports = { list, recommended, search, install, toggle, remove, addFiles };
