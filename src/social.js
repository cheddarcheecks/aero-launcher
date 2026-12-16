// Xbox / PC Game Pass games, Steam friends and the screenshot gallery.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

const ps = (script, timeout = 60000) => new Promise((res) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { windowsHide: true, timeout, maxBuffer: 32 * 1024 * 1024 }, (e, out) => res(e ? null : String(out))));
async function getJson(net, url) { try { const r = await net.fetch(url, { headers: { 'User-Agent': 'AeroLauncher/1.0' } }); return r.ok ? await r.json() : null; } catch { return null; } }
async function getText(net, url) { try { const r = await net.fetch(url, { headers: { 'User-Agent': 'AeroLauncher/1.0', 'Accept-Language': 'en-GB' } }); return r.ok ? await r.text() : null; } catch { return null; } }

/* =====================================================================
   Xbox app games installed on this PC
   ===================================================================== */
const INSTALLED_PS = `
$ErrorActionPreference='SilentlyContinue'
$out = @()
Get-AppxPackage -PackageTypeFilter Main | Where-Object { -not $_.IsFramework -and $_.InstallLocation } | ForEach-Object {
  $p = $_
  $cfg = Join-Path $p.InstallLocation 'MicrosoftGame.config'
  if (-not (Test-Path -LiteralPath $cfg)) { $cfg = Join-Path $p.InstallLocation 'Content\\MicrosoftGame.config' }
  if (Test-Path -LiteralPath $cfg) {
    $x = [xml](Get-Content -LiteralPath $cfg -Raw)
    $man = Get-AppxPackageManifest $p
    $app = @($man.Package.Applications.Application)[0].Id
    $out += [pscustomobject]@{ name = [string]$x.Game.ShellVisuals.DefaultDisplayName; storeId = [string]$x.Game.StoreId; pfn = $p.PackageFamilyName; app = [string]$app; dir = $p.InstallLocation }
  }
}
ConvertTo-Json -InputObject @($out) -Compress -Depth 3
`;
async function installedXbox() {
  if (process.platform !== 'win32') return [];
  const out = await ps(INSTALLED_PS);
  try { const a = JSON.parse(out || '[]'); return (Array.isArray(a) ? a : [a]).filter((g) => g && g.pfn && g.app); } catch { return []; }
}

/* =====================================================================
   PC Game Pass catalogue (Microsoft's public store lists)
   ===================================================================== */
const PC_GAMEPASS_LIST = 'fdd9e2a7-0fee-49f6-ad69-4354098401ff';
async function catalogDetails(net, ids) {
  const out = {};
  for (let i = 0; i < ids.length; i += 20) {
    const chunk = ids.slice(i, i + 20);
    const j = await getJson(net, `https://displaycatalog.mp.microsoft.com/v7.0/products?bigIds=${chunk.join(',')}&market=GB&languages=en-gb&MS-CV=DGU1mcuYo0WMMp+F.1`);
    for (const p of (j && j.Products) || []) {
      const lp = (p.LocalizedProperties || [])[0] || {};
      const imgs = lp.Images || [];
      const pick = (purpose) => { const im = imgs.filter((x) => x.ImagePurpose === purpose).sort((a, b) => (b.Height || 0) - (a.Height || 0))[0]; return im && im.Uri ? (im.Uri.startsWith('//') ? 'https:' + im.Uri : im.Uri) : null; };
      const props = p.Properties || {};
      const gens = [].concat(props.XboxConsoleGenCompatible || [], props.XboxConsoleGenOptimized || []);
      out[p.ProductId] = {
        id: p.ProductId, name: lp.ProductTitle || p.ProductId,
        poster: pick('Poster') || pick('BoxArt') || pick('Tile'), boxart: pick('BoxArt'),
        gen9: gens.some((g) => /Gen9/i.test(g)), gen8: gens.some((g) => /Gen8/i.test(g)),
        about: lp.ShortDescription || '',
      };
    }
  }
  return out;
}
async function gamePass(net, cacheFile) {
  try { const st = fs.statSync(cacheFile); if (Date.now() - st.mtimeMs < 24 * 3600e3) return JSON.parse(fs.readFileSync(cacheFile, 'utf8')); } catch {}
  const list = await getJson(net, `https://catalog.gamepass.com/sigls/v2?id=${PC_GAMEPASS_LIST}&language=en-gb&market=GB`);
  if (!Array.isArray(list)) { try { return JSON.parse(fs.readFileSync(cacheFile, 'utf8')); } catch { return null; } }
  const ids = list.filter((x) => x && x.id).map((x) => x.id);
  const details = await catalogDetails(net, ids);
  const games = ids.map((id) => details[id]).filter(Boolean);
  try { fs.writeFileSync(cacheFile, JSON.stringify(games)); } catch {}
  return games;
}
// Everything from the Xbox app: installed games plus (optionally) the whole PC Game Pass catalogue
async function xboxLibrary(net, userData, includeCatalog) {
  const installed = await installedXbox();
  const catalog = includeCatalog ? (await gamePass(net, path.join(userData, 'gamepass.json'))) || [] : [];
  const byId = Object.fromEntries(catalog.map((g) => [g.id, g]));
  const missing = installed.map((g) => g.storeId).filter((id) => id && !byId[id]);
  if (missing.length) Object.assign(byId, await catalogDetails(net, missing));
  const games = [], seen = new Set();
  const system = (d) => (d && !d.gen9 && d.gen8 ? 'xboxone' : 'xboxseries');
  for (const g of installed) {
    const d = (g.storeId && byId[g.storeId]) || {};
    const name = d.name || (g.name && !/^ms-resource/i.test(g.name) ? g.name : g.pfn.split('_')[0]);
    games.push({ id: 'xbox:' + (g.storeId || g.pfn), name, source: 'xbox', system: system(d), installed: true, aumid: `${g.pfn}!${g.app}`, storeId: g.storeId, installDir: g.dir, coverUrl: d.poster || d.boxart, about: d.about, gamePass: !!byId[g.storeId] && catalog.some((c) => c.id === g.storeId) });
    seen.add(g.storeId);
  }
  for (const d of catalog) {
    if (seen.has(d.id)) continue;
    games.push({ id: 'xbox:' + d.id, name: d.name, source: 'xbox', system: system(d), installed: false, storeId: d.id, coverUrl: d.poster || d.boxart, about: d.about, gamePass: true });
  }
  return games;
}

/* =====================================================================
   Steam friends
   ===================================================================== */
const STATE = ['Offline', 'Online', 'Busy', 'Away', 'Snooze', 'Looking to trade', 'Looking to play'];
async function steamFriends(net, user, apiKey) {
  if (!user) return { ok: false, reason: 'Sign in to Steam on this PC first.' };
  if (apiKey && /^[0-9A-F]{32}$/i.test(apiKey)) {
    const fl = await getJson(net, `https://api.steampowered.com/ISteamUser/GetFriendList/v1/?key=${apiKey}&steamid=${user.id64}&relationship=friend`);
    const ids = ((fl && fl.friendslist && fl.friendslist.friends) || []).map((f) => f.steamid);
    const people = [];
    for (let i = 0; i < ids.length; i += 100) {
      const s = await getJson(net, `https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/?key=${apiKey}&steamids=${ids.slice(i, i + 100).join(',')}`);
      for (const p of (s && s.response && s.response.players) || []) people.push({ name: p.personaname, avatar: p.avatarmedium, game: p.gameextrainfo || '', state: p.gameextrainfo ? 'In-game' : STATE[p.personastate] || 'Offline', last: (p.lastlogoff || 0) * 1000, url: p.profileurl });
    }
    if (people.length) return { ok: true, people: sortPeople(people), via: 'api' };
  }
  const html = await getText(net, `https://steamcommunity.com/profiles/${user.id64}/friends/`);
  if (!html) return { ok: false, reason: "Couldn't reach Steam." };
  const people = [];
  for (const m of html.matchAll(/<div class="selectable[^"]*friend_block_v2 persona ([a-z-]+)[^"]*"[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/g)) {
    const b = m[0];
    const name = ((b.match(/<div class="friend_block_content">([\s\S]*?)<br/) || [])[1] || '').replace(/<[^>]+>/g, '').trim();
    if (!name) continue;
    const small = ((b.match(/<span class="friend_small_text">([\s\S]*?)<\/span>/) || [])[1] || '').replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '').trim();
    const st = m[1] === 'in-game' ? 'In-game' : m[1] === 'online' ? 'Online' : 'Offline';
    const game = st === 'In-game' ? (small.split('\n').map((x) => x.trim()).filter(Boolean).pop() || '') : '';
    people.push({ name: name.replace(/&amp;/g, '&').replace(/&#39;/g, "'"), avatar: (b.match(/<img src="([^"]+)"/) || [])[1] || '', game, state: st, url: (b.match(/href="([^"]+)"/) || [])[1] || '' });
  }
  if (!people.length) return { ok: false, reason: /private|This profile is private/i.test(html) ? 'Your Steam friends list is private. Set "Friends list" to Public in Steam → Profile → Edit Profile → Privacy Settings, or add a Steam Web API key below.' : 'No friends found. Add a Steam Web API key below to load them.' };
  return { ok: true, people: sortPeople(people), via: 'profile' };
}
function sortPeople(p) { const o = { 'In-game': 0, Online: 1, 'Looking to play': 1, Busy: 2, Away: 3, Snooze: 4, Offline: 5 }; return p.sort((a, b) => ((o[a.state] ?? 4) - (o[b.state] ?? 4)) || a.name.localeCompare(b.name)); }

/* =====================================================================
   Screenshots from Steam, Xbox Game Bar, NVIDIA and emulators
   ===================================================================== */
const IMG = /\.(png|jpe?g|webp|bmp)$/i;
async function listImgs(dir, depth = 2, out = [], sub = '') {
  let ents; try { ents = await fs.promises.readdir(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of ents) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (depth > 0 && !/^thumbnails$/i.test(e.name)) await listImgs(p, depth - 1, out, sub ? sub : e.name); }
    else if (e.isFile() && IMG.test(e.name)) { try { const st = await fs.promises.stat(p); out.push({ path: p, mtime: st.mtimeMs, size: st.size, sub }); } catch {} }
  }
  return out;
}
const cleanShotName = (n) => n.replace(/\.[^.]+$/, '').replace(/[ _-]*\d{1,2}[_.-]\d{1,2}[_.-]\d{2,4}.*$/, '').replace(/[ _-]*(19|20)\d{2}[-_.]?\d{2}[-_.]?\d{2}.*$/, '').replace(/[ _-]*(screenshot|snap|shot)?[ _-]*\d{3,}$/i, '').replace(/_/g, ' ').trim();
async function screenshots(ctx) {
  const { steamPath, library, systems, videos, documents } = ctx;
  const R = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  const nameOfApp = Object.fromEntries(library.filter((g) => g.appid).map((g) => [String(g.appid), g.name]));
  const byGameId = Object.fromEntries(library.filter((g) => g.gameId).map((g) => [g.gameId.toUpperCase(), g.name]));
  const shots = [];
  const add = (list, source, gameFor) => { for (const f of list) shots.push({ path: f.path, mtime: f.mtime, source, game: gameFor(f) || source }); };
  // Steam (every account on this PC)
  if (steamPath) {
    let accounts = []; try { accounts = fs.readdirSync(path.join(steamPath, 'userdata')); } catch {}
    for (const acc of accounts) {
      const base = path.join(steamPath, 'userdata', acc, '760', 'remote');
      let apps = []; try { apps = fs.readdirSync(base); } catch { continue; }
      for (const id of apps) add(await listImgs(path.join(base, id, 'screenshots'), 0), 'Steam', () => nameOfApp[id] || 'Steam game ' + id);
    }
  }
  // Xbox Game Bar (Win+Alt+PrtScn) and NVIDIA app
  if (videos) {
    add(await listImgs(path.join(videos, 'Captures'), 0), 'Xbox Game Bar', (f) => cleanShotName(path.basename(f.path)));
    let dirs = []; try { dirs = fs.readdirSync(videos, { withFileTypes: true }).filter((d) => d.isDirectory() && !/^captures$/i.test(d.name)); } catch {}
    for (const d of dirs) add(await listImgs(path.join(videos, d.name), 1), 'NVIDIA', () => d.name);
  }
  // emulators
  const emu = (id) => { const s = systems.find((x) => x.id === id); return s && s.emulator ? path.dirname(s.emulator) : null; };
  const E = [
    ['PCSX2', [emu('ps2') && path.join(emu('ps2'), 'snaps'), path.join(documents, 'PCSX2', 'snaps')]],
    ['RPCS3', [emu('ps3') && path.join(emu('ps3'), 'screenshots')]],
    ['DuckStation', [emu('ps1') && path.join(emu('ps1'), 'screenshots'), path.join(documents, 'DuckStation', 'screenshots')]],
    ['PPSSPP', [emu('psp') && path.join(emu('psp'), 'memstick', 'PSP', 'SCREENSHOT'), path.join(documents, 'PPSSPP', 'PSP', 'SCREENSHOT')]],
    ['Dolphin', [path.join(R, 'Dolphin Emulator', 'ScreenShots'), path.join(documents, 'Dolphin Emulator', 'ScreenShots'), emu('wii') && path.join(emu('wii'), 'User', 'ScreenShots')]],
    ['Ryujinx', [path.join(R, 'Ryujinx', 'screenshots')]],
    ['Eden', [path.join(R, 'eden', 'screenshots'), emu('switch') && path.join(emu('switch'), 'user', 'screenshots')]],
    ['Cemu', [emu('wiiu') && path.join(emu('wiiu'), 'screenshots')]],
    ['Azahar', [path.join(R, 'Azahar', 'screenshots')]],
    ['xemu', [path.join(R, 'xemu', 'xemu', 'screenshots')]],
    ['shadPS4', [emu('ps4') && path.join(emu('ps4'), 'user', 'screenshots')]],
  ];
  for (const [name, dirs] of E) for (const d of new Set(dirs.filter(Boolean))) {
    add(await listImgs(d, 2), name, (f) => {
      if (f.sub) return byGameId[f.sub.toUpperCase()] || f.sub;
      const n = cleanShotName(path.basename(f.path));
      return n && !/^[A-Z]{4}\d{5}$/.test(n) ? n : name;
    });
  }
  const seen = new Set();
  return shots.filter((s) => (seen.has(s.path) ? false : seen.add(s.path))).sort((a, b) => b.mtime - a.mtime).slice(0, 3000);
}

/* =====================================================================
   RetroAchievements (achievements for retro & emulated games)
   ===================================================================== */
const RA_CONSOLE = { nes: 7, snes: 3, n64: 2, gb: 4, gbc: 6, gba: 5, vb: 28, ds: 18, gamecube: 16, wii: 19, ps1: 12, ps2: 21, psp: 41 };
const raNorm = (s) => String(s || '').toLowerCase().replace(/~[^~]*~/g, ' ').replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/, the\b/g, ' ').replace(/\bthe\b/g, ' ').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
function raSim(a, b) { const A = new Set(raNorm(a).split(' ').filter(Boolean)), B = new Set(raNorm(b).split(' ').filter(Boolean)); if (!A.size || !B.size) return 0; let n = 0; for (const t of A) if (B.has(t)) n++; return n / (A.size + B.size - n); }
const raUrl = (fn, q, user, key) => `https://retroachievements.org/API/${fn}.php?z=${encodeURIComponent(user)}&y=${encodeURIComponent(key)}&${q}`;
async function raGameId(net, user, key, game, cacheDir) {
  const cid = RA_CONSOLE[game.system]; if (!cid) return null;
  fs.mkdirSync(cacheDir, { recursive: true });
  const f = path.join(cacheDir, `ra_list_${cid}.json`);
  let list = null;
  try { const st = fs.statSync(f); if (Date.now() - st.mtimeMs < 7 * 864e5) list = JSON.parse(fs.readFileSync(f, 'utf8')); } catch {}
  if (!list) { list = await getJson(net, raUrl('API_GetGameList', `i=${cid}&f=1`, user, key)); if (Array.isArray(list)) try { fs.writeFileSync(f, JSON.stringify(list)); } catch {} }
  if (!Array.isArray(list)) return null;
  const want = raNorm(game.name);
  let best = null, score = 0;
  for (const g of list) { const n = raNorm(g.Title); const s = n === want ? 2 : raSim(game.name, g.Title) + (n.startsWith(want) || want.startsWith(n) ? 0.2 : 0); if (s > score) { score = s; best = g; } }
  return best && score >= 0.7 ? best.ID : null;
}
async function raProgress(net, user, key, game, cacheDir) {
  if (!user || !key) return { ok: false, setup: true, reason: 'Add your RetroAchievements username and key in Settings → Tools to see achievements for retro games.' };
  if (!RA_CONSOLE[game.system]) return { ok: false, reason: 'RetroAchievements doesn\'t support this console.' };
  const id = await raGameId(net, user, key, game, cacheDir);
  if (!id) return { ok: false, reason: "Couldn't find this game on RetroAchievements." };
  const d = await getJson(net, raUrl('API_GetGameInfoAndUserProgress', `u=${encodeURIComponent(user)}&g=${id}`, user, key));
  if (!d || !d.Achievements) return { ok: false, reason: "Couldn't reach RetroAchievements." };
  const list = Object.values(d.Achievements).map((a) => ({ done: !!(a.DateEarnedHardcore || a.DateEarned), name: a.Title, desc: a.Description, icon: `https://media.retroachievements.org/Badge/${a.BadgeName}${a.DateEarned || a.DateEarnedHardcore ? '' : '_lock'}.png`, when: Date.parse(a.DateEarnedHardcore || a.DateEarned || '') || 0 }));
  if (!list.length) return { ok: false, reason: 'This game has no achievements yet.' };
  list.sort((a, b) => (b.done - a.done) || (b.when - a.when));
  return { ok: true, list, done: list.filter((a) => a.done).length, total: list.length, title: d.Title, ra: true };
}
async function raRecent(net, user, key) {
  if (!user || !key) return null;
  const d = await getJson(net, raUrl('API_GetUserRecentAchievements', `u=${encodeURIComponent(user)}&m=${60 * 24 * 14}`, user, key));
  return Array.isArray(d) ? d.slice(0, 12).map((a) => ({ name: a.Title, desc: a.Description, game: a.GameTitle, icon: 'https://media.retroachievements.org' + a.BadgeURL, when: Date.parse(a.Date) || 0 })) : null;
}

/* =====================================================================
   News for the sleep screen: Steam deals + new on Game Pass
   ===================================================================== */
async function steamDeals(net) {
  const d = await getJson(net, 'https://store.steampowered.com/api/featuredcategories?cc=GB&l=english');
  const items = ((d && d.specials && d.specials.items) || []).filter((i) => i.discounted && i.discount_percent);
  const seen = new Set();
  return items.filter((i) => (seen.has(i.id) ? false : seen.add(i.id))).slice(0, 12).map((i) => ({ name: i.name, discount: i.discount_percent, price: (i.final_price / 100).toLocaleString('en-GB', { style: 'currency', currency: i.currency || 'GBP' }), img: i.large_capsule_image || i.header_image }));
}

module.exports = { raProgress, raRecent, steamDeals, RA_CONSOLE, xboxLibrary, installedXbox, steamFriends, screenshots, cleanShotName };
