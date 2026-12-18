const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { net } = require('electron');

const { execFile } = require('child_process');
let coverDir, userDir;
const indexCache = {};
const queue = [];
let active = 0;

function init(userData) {
  userDir = userData;
  coverDir = path.join(userData, 'covers');
  fs.mkdirSync(coverDir, { recursive: true });
}

function limit(fn) {
  return new Promise((res) => {
    const run = async () => { active++; try { res(await fn()); } catch { res(null); } finally { active--; if (queue.length) queue.shift()(); } };
    if (active < 4) run(); else queue.push(run);
  });
}

async function download(url, dest) {
  try {
    const r = await net.fetch(url);
    if (!r.ok) return false;
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 500) return false;
    fs.writeFileSync(dest, buf);
    return true;
  } catch { return false; }
}

const hash = (s) => crypto.createHash('md5').update(s).digest('hex').slice(0, 16);
const exists = (p) => { try { return fs.statSync(p).size > 0; } catch { return false; } };

function norm(s) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/&/g, ' and ').replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').replace(/\bthe\b/g, ' ').replace(/\s+/g, ' ').trim();
}

async function libretroIndex(system) {
  if (indexCache[system]) return indexCache[system];
  const f = path.join(coverDir, 'index_' + hash(system) + '.json');
  try {
    const st = fs.statSync(f);
    if (Date.now() - st.mtimeMs < 14 * 864e5) return (indexCache[system] = JSON.parse(fs.readFileSync(f, 'utf8')));
  } catch {}
  try {
    const r = await net.fetch('https://thumbnails.libretro.com/' + encodeURIComponent(system) + '/Named_Boxarts/');
    if (!r.ok) throw 0;
    const html = await r.text();
    const names = [];
    const re = /href="([^"]+\.png)"/gi; let m;
    while ((m = re.exec(html))) { try { names.push(decodeURIComponent(m[1]).replace(/\.png$/i, '')); } catch {} }
    const idx = {};
    for (const n of names) { const k = norm(n); (idx[k] = idx[k] || []).push(n); }
    fs.writeFileSync(f, JSON.stringify(idx));
    return (indexCache[system] = idx);
  } catch { return (indexCache[system] = {}); }
}

function regionScore(n) {
  let s = 0;
  if (/\((?:[^)]*)(Europe|UK)/.test(n)) s += 3;
  else if (/\(World/.test(n)) s += 2.5;
  else if (/\((?:[^)]*)USA/.test(n)) s += 2;
  if (/\((Beta|Proto|Demo|Kiosk|Sample)/i.test(n)) s -= 3;
  return s;
}

const tokens = (s) => new Set(norm(s).split(' ').filter(Boolean));
function similarity(a, b) {
  const A = tokens(a), B = tokens(b); if (!A.size || !B.size) return 0;
  let n = 0; for (const t of A) if (B.has(t)) n++;
  return n / (A.size + B.size - n);
}
// closest name in the index when there's no exact match (e.g. missing subtitle or edition words)
function fuzzyKey(idx, name) {
  const want = norm(name); if (!want) return null;
  const short = want.split(' ').slice(0, 2).join(' ');
  let best = null, score = 0;
  for (const k of Object.keys(idx)) {
    if (!k.startsWith(short.split(' ')[0])) continue;
    const s = similarity(want, k) + (k.startsWith(want) || want.startsWith(k) ? 0.15 : 0);
    if (s > score) { score = s; best = k; }
  }
  return score >= 0.72 ? best : null;
}
async function libretroCover(system, names, dest) {
  const idx = await libretroIndex(system);
  for (const pass of [0, 1]) for (const n of names) {
    const key = pass === 0 ? norm(n) : fuzzyKey(idx, n);
    const cands = key && idx[key];
    if (!cands || !cands.length) continue;
    const best = cands.slice().sort((a, b) => regionScore(b) - regionScore(a))[0];
    const url = 'https://thumbnails.libretro.com/' + encodeURIComponent(system) + '/Named_Boxarts/' + encodeURIComponent(best) + '.png';
    if (await download(url, dest)) return true;
  }
  return false;
}

// GameTDB covers by disc ID: exact match for GameCube, Wii, DS and 3DS games
async function gametdbCover(game, dest) {
  const id = (game.gameId || '').trim(); if (!id || id.length < 4) return false;
  const r = { E: 'US', J: 'JA', K: 'KO', P: 'EN', D: 'DE', F: 'FR', S: 'ES', I: 'IT', X: 'EN', Y: 'EN', U: 'EN' }[id[3]] || 'EN';
  const regions = [...new Set([r, 'EN', 'US'])];
  const urls = [];
  if (game.system === 'wii' || game.system === 'gamecube') for (const g of regions) urls.push(`https://art.gametdb.com/wii/cover/${g}/${id}.png`);
  else if (game.system === 'ds') for (const g of regions) urls.push(`https://art.gametdb.com/ds/coverM/${g}/${id}.jpg`);
  else if (game.system === '3ds') for (const g of regions) urls.push(`https://art.gametdb.com/3ds/coverM/${g}/${id}.jpg`);
  for (const u of urls) if (await download(u, dest)) return true;
  return false;
}

// Steam store lookup by name: tall art for PC games and console games that also came out on PC
async function steamSearchCover(name, tall, wide) {
  if (!name) return null;
  try {
    const r = await net.fetch('https://store.steampowered.com/api/storesearch/?l=english&cc=GB&term=' + encodeURIComponent(name.replace(/[®™]/g, '')));
    if (!r.ok) return null;
    const items = ((await r.json()).items || []).filter((i) => i.type === 'app' || !i.type);
    let best = null, score = 0;
    for (const it of items.slice(0, 10)) { const s = similarity(name, it.name) + (norm(it.name) === norm(name) ? 1 : 0); if (s > score) { score = s; best = it; } }
    if (!best || score < 0.75) return null;
    for (const u of [`https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${best.id}/library_600x900_2x.jpg`, `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${best.id}/library_600x900.jpg`])
      if (await download(u, tall)) return { file: tall, src: 'scan' };
    if (await download(`https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${best.id}/header.jpg`, wide)) return { file: wide, wide: true };
  } catch {}
  return null;
}

function findLocalSteam(steamPath, appid) {
  if (!steamPath) return null;
  const lc = path.join(steamPath, 'appcache', 'librarycache');
  const direct = [path.join(lc, appid + '_library_600x900.jpg'), path.join(lc, appid, 'library_600x900.jpg')];
  for (const p of direct) if (exists(p)) return p;
  try {
    const d = path.join(lc, appid);
    const stack = [d];
    while (stack.length) {
      const cur = stack.pop();
      for (const e of fs.readdirSync(cur, { withFileTypes: true })) {
        const p = path.join(cur, e.name);
        if (e.isDirectory()) stack.push(p);
        else if (/^library_600x900/i.test(e.name)) return p;
      }
    }
  } catch {}
  return null;
}

/* ---------- Shortcuts and PC games: work out the real game name, then search online ---------- */
const psRun = (script) => new Promise((res) => {
  if (process.platform !== 'win32') return res(null);
  execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { windowsHide: true, timeout: 12000, maxBuffer: 1024 * 1024 }, (e, out) => res(e ? null : String(out)));
});
const psq = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const SYS_EXE = /\\windows\\|\\system32\\|\\syswow64\\|(^|\\)(cmd|powershell|pwsh|wscript|cscript|explorer|rundll32)\.exe$/i;
const JUNK_NAME = /^(games?|my games|pc games|program files( \(x86\))?|steamlibrary|steamapps|common|epic games|xboxgames|gog games|content|launcher|setup|start|run|play|win64|win32|x64|bin|binaries|shipping|client|main|app|default|unity|unreal|engine|retail|release)$/i;
function cleanTitle(s) {
  return String(s || '').replace(/[_.]+/g, ' ').replace(/\b(win(64|32)|x64|x86|shipping|launcher|dx1[12]|vulkan|retail|setup|\[.*?\]|\(.*?\))\b/gi, ' ')
    .replace(/[®™©]/g, '').replace(/\s+/g, ' ').trim();
}
const nameMemo = new Map();
async function nameCandidates(game) {
  if (nameMemo.has(game.id)) return nameMemo.get(game.id);
  const wp = path.win32;
  const out = []; const add = (n) => { n = cleanTitle(n); if (n && n.length > 1 && !JUNK_NAME.test(n) && !out.some((x) => norm(x) === norm(n))) out.push(n); };
  add(game.name);
  let target = String(game.target || ''), steamId = null;
  const sm = (target + ' ' + (game.args || '')).match(/steam:\/\/(?:rungameid|run|launch)\/(\d+)/i); if (sm) steamId = sm[1];
  try {
    if (/\.url$/i.test(target) && fs.existsSync(target)) {
      const u = (fs.readFileSync(target, 'utf8').match(/^URL=(.*)$/mi) || [])[1] || '';
      const m = u.match(/steam:\/\/(?:rungameid|run)\/(\d+)/i); if (m) steamId = m[1];
    }
    if (/\.lnk$/i.test(target)) {
      add(wp.basename(target, '.lnk'));
      const r = await psRun(`$s=(New-Object -ComObject WScript.Shell).CreateShortcut(${psq(target)}); $s.TargetPath`);
      if (r && r.trim()) target = r.trim();
    }
    if (/\.exe$/i.test(target) && !SYS_EXE.test(target)) {
      const r = await psRun(`$v=(Get-Item -LiteralPath ${psq(target)}).VersionInfo; $v.ProductName; $v.FileDescription`);
      for (const l of String(r || '').split(/\r?\n/)) if (l.trim() && !/microsoft|windows|launcher|bootstrap|unreal|unity/i.test(l)) add(l.trim());
      add(wp.basename(target, '.exe'));
      // folder names: D:\Games\Hollow Knight\hollow_knight.exe -> "Hollow Knight"
      let d = wp.dirname(target);
      for (let i = 0; i < 3 && d && d !== wp.dirname(d); i++) { add(wp.basename(d)); d = wp.dirname(d); }
    }
    if (game.installDir) add(wp.basename(game.installDir));
    if (game.cwd && !SYS_EXE.test(game.cwd + '\\x.exe')) { add(wp.basename(game.cwd)); add(wp.basename(wp.dirname(game.cwd))); }
  } catch {}
  const r = { names: out.slice(0, 6), steamId };
  nameMemo.set(game.id, r);
  return r;
}
async function getJ(url) { try { const r = await net.fetch(url, { headers: { 'User-Agent': 'AeroLauncher/1.0' } }); return r.ok ? await r.json() : null; } catch { return null; } }
// Game Pass list already on this PC (gamepass.json), then the Microsoft Store
async function microsoftCover(name, tall) {
  const want = norm(name); if (!want) return false;
  try {
    const gp = JSON.parse(fs.readFileSync(path.join(userDir, 'gamepass.json'), 'utf8'));
    const hit = (gp || []).find((x) => norm(x.name) === want) || (gp || []).find((x) => similarity(x.name, name) >= 0.8);
    if (hit && (hit.poster || hit.boxart) && await download((hit.poster || hit.boxart) + '?w=600', tall)) return true;
  } catch {}
  const j = await getJ('https://displaycatalog.mp.microsoft.com/v7.0/productFamilies/autosuggest?market=GB&languages=en-GB&productFamilyNames=Games&query=' + encodeURIComponent(name));
  const sug = ((j && j.ResultSets) || []).flatMap((r) => r.Suggests || []);
  let best = null, score = 0;
  for (const x of sug) { const sc = similarity(name, x.Title || '') + (norm(x.Title || '') === want ? 1 : 0); if (sc > score) { score = sc; best = x; } }
  if (!best || score < 0.75) return false;
  const id = ((best.Metas || []).find((m) => /BigCatalogId/i.test(m.Key)) || {}).Value;
  if (!id) return false;
  const d = await getJ(`https://displaycatalog.mp.microsoft.com/v7.0/products?bigIds=${id}&market=GB&languages=en-gb&MS-CV=DGU1mcuYo0WMMp+F.1`);
  const lp = ((((d && d.Products) || [])[0] || {}).LocalizedProperties || [])[0] || {};
  const im = (lp.Images || []).filter((x) => x.ImagePurpose === 'Poster' || x.ImagePurpose === 'BoxArt').sort((a, b) => ((a.ImagePurpose === 'Poster' ? 0 : 1) - (b.ImagePurpose === 'Poster' ? 0 : 1)) || (b.Height || 0) - (a.Height || 0))[0];
  if (!im || !im.Uri) return false;
  return download((im.Uri.startsWith('//') ? 'https:' + im.Uri : im.Uri) + '?w=600', tall);
}
// last try: the game's Wikipedia page picture, which is usually its box art
async function wikiCover(name, tall) {
  const j = await getJ('https://en.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrlimit=4&prop=pageimages&piprop=original&gsrsearch=' + encodeURIComponent(name + ' video game'));
  const pages = Object.values((j && j.query && j.query.pages) || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
  for (const p of pages) {
    const t = String(p.title || '').replace(/\s*\((?:\d{4} )?video game\)$/i, '');
    if (!p.original || !p.original.source || similarity(t, name) < 0.6) continue;
    if (/\.svg$/i.test(p.original.source) || (p.original.width && p.original.height && p.original.width > p.original.height * 1.15)) continue; // logos and screenshots
    if (await download(p.original.source, tall)) return true;
  }
  return false;
}
async function shortcutCover(game, sysDef, tall, wide) {
  const { names, steamId } = await nameCandidates(game);
  if (steamId) for (const u of [`https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${steamId}/library_600x900_2x.jpg`, `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${steamId}/library_600x900.jpg`])
    if (await download(u, tall)) return { file: tall, src: 'steam' };
  // a shortcut put in a console box (e.g. a PS5 or Switch game) can use that console's box art
  if (sysDef && sysDef.libretro && await libretroCover(sysDef.libretro, names, tall)) return { file: tall, src: 'scan' };
  for (const n of names) { const st = await steamSearchCover(n, tall, wide); if (st && !st.wide) return st; if (st) return st; }
  for (const n of names.slice(0, 3)) if (await microsoftCover(n, tall)) return { file: tall, src: 'scan' };
  for (const n of names.slice(0, 2)) if (await wikiCover(n, tall)) return { file: tall, src: 'scan' };
  return null;
}

// returns {file, wide} or null
async function getCover(game, sysDef, steamPath, custom) {
  if (custom && exists(custom)) return { file: custom, src: 'custom' };
  const key = hash(game.id);
  const tall = path.join(coverDir, key + '.img');
  const wide = path.join(coverDir, key + '_w.img');
  const none = path.join(coverDir, key + '.none');
  if (exists(tall)) return { file: tall, src: game.source === 'steam' ? 'steam' : 'scan' };
  if (exists(wide)) return { file: wide, wide: true };
  if (fs.existsSync(none) && Date.now() - fs.statSync(none).mtimeMs < 864e5) return null;

  return limit(async () => {
    if (game.source === 'steam') {
      const local = findLocalSteam(steamPath, game.appid);
      if (local) return { file: local, src: 'steam' };
      for (const u of [
        `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${game.appid}/library_600x900_2x.jpg`,
        `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${game.appid}/library_600x900.jpg`,
        `https://cdn.cloudflare.steamstatic.com/steam/apps/${game.appid}/library_600x900.jpg`,
      ]) if (await download(u, tall)) return { file: tall, src: 'steam' };
      for (const u of [
        `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${game.appid}/header.jpg`,
        `https://cdn.cloudflare.steamstatic.com/steam/apps/${game.appid}/header.jpg`,
      ]) if (await download(u, wide)) return { file: wide, wide: true };
      // newer store pictures live at addresses only Steam's own app details give out
      try {
        const r = await net.fetch(`https://store.steampowered.com/api/appdetails?appids=${game.appid}&filters=basic`);
        const d = r.ok ? ((await r.json())[game.appid] || {}).data || {} : {};
        if (d.header_image && await download(d.header_image, wide)) return { file: wide, wide: true };
        // demos and playtests: use the full game's picture
        if (d.fullgame && d.fullgame.appid) for (const u of [`https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${d.fullgame.appid}/library_600x900_2x.jpg`, `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${d.fullgame.appid}/library_600x900.jpg`]) if (await download(u, tall)) return { file: tall, src: 'steam' };
      } catch {}
      // Steam's own copy of the wide picture on this PC
      const lh = steamPath && path.join(steamPath, 'appcache', 'librarycache', String(game.appid), 'header.jpg');
      if (lh && exists(lh)) return { file: lh, wide: true };
      const st = await steamSearchCover(String(game.name || '').replace(/\b(demo|playtest|prologue|beta)\b/gi, '').trim(), tall, wide); if (st) return st;
    } else if (game.source === 'rom') {
      // 1. image next to the game, or in a "covers" folder
      const dir = path.dirname(game.path);
      const bases = [game.fileBase, game.name].filter(Boolean);
      for (const folder of [dir, path.join(dir, 'covers'), path.join(dir, 'Covers'), path.join(dir, 'boxart')])
        for (const b of bases) for (const e of ['.png', '.jpg', '.jpeg', '.webp']) {
          const p = path.join(folder, b + e);
          if (exists(p)) return { file: p, src: 'custom' };
        }
      // 2. exact cover by disc ID (GameCube / Wii / DS / 3DS)
      if (await gametdbCover(game, tall)) return { file: tall, src: 'scan' };
      // 3. libretro box art database (exact name, then closest name)
      if (sysDef && sysDef.libretro) {
        const tries = [game.fileBase, game.name];
        if (await libretroCover(sysDef.libretro, tries.filter(Boolean), tall)) return { file: tall, src: 'scan' };
      }
      // 4. Switch: artwork by title ID in the file name, e.g. [0100ABCD12340000]
      const tid = game.system === 'switch' && String(game.fileBase || '').match(/\[(0100[0-9A-Fa-f]{12})\]/);
      if (tid && await download(`https://tinfoil.media/ti/${tid[1].toUpperCase()}/512/512/`, tall)) return { file: tall, square: true, src: 'scan' };
      // 5. Steam store artwork by name (lots of console games are on PC too)
      if (!(game.icon && exists(game.icon) && game.system === 'vita')) { const st = await steamSearchCover(game.name, tall, wide); if (st) return st; }
      // 6. Wikipedia box art
      if (await wikiCover(game.name, tall)) return { file: tall, src: 'scan' };
      // 7. game's own icon (PS3/PS4/Vita)
      if (game.icon && exists(game.icon)) return { file: game.icon, wide: game.system === 'ps3' || game.system === 'ps4', square: game.system === 'vita' };
    }
    else if (game.source === 'xbox') {
      const u = game.coverUrl ? game.coverUrl + (game.coverUrl.includes('?') ? '' : '?w=600') : null;
      if (u && await download(u, tall)) return { file: tall, src: 'scan' };
      if (await microsoftCover(game.name, tall)) return { file: tall, src: 'scan' };
    }
    else if (game.source === 'custom') {
      const st = await shortcutCover(game, sysDef, tall, wide); if (st) return st;
    }
    // only remember "no picture" when the PC is online: offline it just means we couldn't look
    try { if (net.isOnline()) fs.writeFileSync(none, ''); } catch {}
    return null;
  });
}

function clearMisses() {
  try { for (const f of fs.readdirSync(coverDir)) if (f.endsWith('.none')) fs.unlinkSync(path.join(coverDir, f)); } catch {}
}

module.exports = { init, getCover, clearMisses, nameCandidates };
