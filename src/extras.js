// Aero Launcher extras: playtime tracking, Steam playtime & achievements, save backups, game info, Discord status.
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const crypto = require('crypto');
const { execFile } = require('child_process');

const run = (exe, args, timeout = 15000) => new Promise((res) => execFile(exe, args, { windowsHide: true, timeout, maxBuffer: 32 * 1024 * 1024 }, (e, out) => res(e ? null : String(out))));
const exists = (p) => { try { return !!p && fs.existsSync(p); } catch { return false; } };
const dayKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/* =====================================================================
   Steam: account, playtime, achievements
   ===================================================================== */
function parseVdf(text) {
  const tokens = []; const re = /"((?:[^"\\]|\\.)*)"|([{}])/g; let m;
  while ((m = re.exec(text))) tokens.push(m[2] ? m[2] : { s: m[1].replace(/\\\\/g, '\\') });
  let i = 0;
  const obj = () => { const o = {}; while (i < tokens.length) { const t = tokens[i++]; if (t === '}') return o; if (typeof t !== 'object') continue; const v = tokens[i++]; if (v === '{') o[t.s.toLowerCase()] = obj(); else if (v && typeof v === 'object') o[t.s.toLowerCase()] = v.s; } return o; };
  return obj();
}
function steamUser(steamPath) {
  try {
    const users = parseVdf(fs.readFileSync(path.join(steamPath, 'config', 'loginusers.vdf'), 'utf8')).users || {};
    const ids = Object.keys(users);
    const id = ids.find((k) => users[k].mostrecent === '1') || ids[0];
    if (!id) return null;
    return { id64: id, account: String(BigInt(id) - 76561197960265728n), name: users[id].personaname };
  } catch { return null; }
}
// minutes played per appid, straight from Steam's own records
function steamPlaytimes(steamPath) {
  const u = steamPath && steamUser(steamPath);
  if (!u) return {};
  try {
    const v = parseVdf(fs.readFileSync(path.join(steamPath, 'userdata', u.account, 'config', 'localconfig.vdf'), 'utf8'));
    const apps = (((((v.userlocalconfigstore || {}).software || {}).valve || {}).steam || {}).apps) || {};
    const out = {};
    for (const [id, a] of Object.entries(apps)) if (a && (a.playtime || a.lastplayed)) out[id] = { minutes: +a.playtime || 0, last: (+a.lastplayed || 0) * 1000 };
    return out;
  } catch { return {}; }
}

async function fetchText(netMod, url) {
  try { const r = await netMod.fetch(url, { headers: { 'User-Agent': 'AeroLauncher/1.0' } }); return r.ok ? await r.text() : null; } catch { return null; }
}
const unxml = (s) => (s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
async function achievements(netMod, steamPath, appid) {
  const u = steamPath && steamUser(steamPath);
  if (!u) return { ok: false, reason: 'Sign in to Steam on this PC to see achievements.' };
  const xml = await fetchText(netMod, `https://steamcommunity.com/profiles/${u.id64}/stats/${appid}/achievements/?xml=1&l=english`);
  if (!xml) return { ok: false, reason: "Couldn't reach Steam." };
  if (/<error>/i.test(xml)) {
    if (/private/i.test(xml)) return { ok: false, reason: 'Your Steam "Game details" are private. Set them to Public in Steam → Profile → Edit Profile → Privacy Settings to see achievements here.' };
    return { ok: false, reason: 'This game has no achievements.' };
  }
  const list = [];
  for (const m of xml.matchAll(/<achievement closed="(\d)">([\s\S]*?)<\/achievement>/g)) {
    const b = m[2], tag = (t) => { const x = b.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`)); return x ? unxml(x[1]) : ''; };
    list.push({ done: m[1] === '1', name: tag('name'), desc: tag('description'), icon: m[1] === '1' ? tag('iconClosed') : tag('iconOpen'), when: (+tag('unlockTimestamp') || 0) * 1000 });
  }
  if (!list.length) return { ok: false, reason: 'This game has no achievements.' };
  list.sort((a, b) => (b.done - a.done) || (b.when - a.when));
  return { ok: true, list, done: list.filter((a) => a.done).length, total: list.length };
}

/* =====================================================================
   Game info (Steam store, then Wikipedia)
   ===================================================================== */
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/&/g, ' and ').replace(/['’®™]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
function similarity(a, b) { const A = new Set(norm(a).split(' ').filter(Boolean)), B = new Set(norm(b).split(' ').filter(Boolean)); if (!A.size || !B.size) return 0; let n = 0; for (const t of A) if (B.has(t)) n++; return n / (A.size + B.size - n); }
async function gameInfo(netMod, cacheDir, game) {
  fs.mkdirSync(cacheDir, { recursive: true });
  const f = path.join(cacheDir, crypto.createHash('md5').update(game.id).digest('hex').slice(0, 16) + '.json');
  try { const st = fs.statSync(f); if (Date.now() - st.mtimeMs < 30 * 864e5) return JSON.parse(fs.readFileSync(f, 'utf8')); } catch {}
  let info = null;
  let appid = game.appid;
  if (!appid) {
    const s = await fetchText(netMod, 'https://store.steampowered.com/api/storesearch/?l=english&cc=GB&term=' + encodeURIComponent(game.name));
    try { const items = JSON.parse(s).items || []; let best = null, sc = 0; for (const it of items.slice(0, 8)) { const v = similarity(game.name, it.name) + (norm(it.name) === norm(game.name) ? 1 : 0); if (v > sc) { sc = v; best = it; } } if (best && sc >= 0.8) appid = best.id; } catch {}
  }
  if (appid) {
    const s = await fetchText(netMod, `https://store.steampowered.com/api/appdetails?appids=${appid}&cc=gb&l=english`);
    try {
      const d = JSON.parse(s)[appid];
      if (d && d.success) {
        const x = d.data;
        info = {
          source: 'Steam', about: (x.short_description || '').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&'),
          year: ((x.release_date && x.release_date.date) || '').match(/\d{4}/)?.[0] || '', released: (x.release_date && x.release_date.date) || '',
          rating: x.metacritic ? x.metacritic.score : null, ratingName: x.metacritic ? 'Metacritic' : '',
          genres: (x.genres || []).map((g) => g.description).slice(0, 3), developer: (x.developers || [])[0] || '', publisher: (x.publishers || [])[0] || '',
          shots: (x.screenshots || []).slice(0, 6).map((s2) => s2.path_thumbnail), hero: x.background_raw || x.background || x.header_image || '',
          pcVersion: !game.appid,
        };
      }
    } catch {}
  }
  if (!info || !info.about) {
    const q = await fetchText(netMod, 'https://en.wikipedia.org/w/api.php?action=opensearch&format=json&limit=3&search=' + encodeURIComponent(game.name + ' video game'));
    try {
      const titles = JSON.parse(q)[1] || [];
      const title = titles.find((t) => similarity(game.name, t.replace(/\(.*?\)/g, '')) >= 0.5) || titles[0];
      if (title) {
        const sm = JSON.parse(await fetchText(netMod, 'https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(title.replace(/ /g, '_'))));
        if (sm && sm.extract && /game/i.test(sm.extract + sm.description)) {
          const ex = sm.extract.length > 700 ? sm.extract.slice(0, 700).replace(/\s+\S*$/, '') + '…' : sm.extract;
          info = Object.assign(info || {}, { source: 'Wikipedia', about: ex, year: (info && info.year) || (sm.extract.match(/\b(19[7-9]\d|20[0-4]\d)\b/) || [])[1] || '', shots: (info && info.shots) || [], hero: (info && info.hero) || (sm.originalimage && sm.originalimage.source) || '' });
        }
      }
    } catch {}
  }
  info = info || { about: '', shots: [] };
  try { fs.writeFileSync(f, JSON.stringify(info)); } catch {}
  return info;
}

/* =====================================================================
   Playtime: watch the game's process while it runs
   ===================================================================== */
async function processPaths() {
  if (process.platform !== 'win32') return null;
  const out = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Get-CimInstance Win32_Process -Property ProcessId,ExecutablePath | ForEach-Object { "$($_.ProcessId)|$($_.ExecutablePath)" }'], 20000);
  if (out == null) return null;
  return out.split(/\r?\n/).map((l) => { const i = l.indexOf('|'); return { pid: +l.slice(0, i), path: l.slice(i + 1).trim().toLowerCase() }; }).filter((x) => x.path);
}
const pidAlive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

class Playtime {
  constructor(onEnd) { this.sessions = new Map(); this.onEnd = onEnd; this.timer = null; }
  // watch: { pid } and/or { dirs: [folder], exeNames: [...] }
  start(game, watch) {
    this.sessions.set(game.id, { game, watch, start: Date.now(), seen: !!watch.pid, lastSeen: Date.now(), misses: 0 });
    if (!this.timer) this.timer = setInterval(() => this.tick(), 10000);
    // games started directly (emulators): notice straight away when they close
    if (watch.pid && !this.fast) this.fast = setInterval(() => this.fastTick(), 1500);
    setTimeout(() => this.tick(), 8000);
  }
  fastTick() {
    let any = false;
    for (const [id, s] of this.sessions) {
      if (!s.watch.pid || (s.watch.dirs && s.watch.dirs.length)) continue;
      any = true;
      if (pidAlive(s.watch.pid)) { s.lastSeen = Date.now(); s.fastMiss = 0; continue; }
      s.fastMiss = (s.fastMiss || 0) + 1;
      if (s.fastMiss >= 2 && !this.busy) {
        this.sessions.delete(id);
        this.onEnd(s.game, Math.round((s.lastSeen - s.start) / 1000), true);
      }
    }
    if (!any) { clearInterval(this.fast); this.fast = null; }
  }
  async tick() {
    if (this.busy) return; // a slow check is still running: don't run two at once (that could count a game twice)
    this.busy = true;
    try { await this.tickNow(); } finally { this.busy = false; }
  }
  async tickNow() {
    if (!this.sessions.size) { clearInterval(this.timer); this.timer = null; return; }
    let procs = null;
    for (const [id, s] of this.sessions) {
      let alive = false;
      if (s.watch.pid && pidAlive(s.watch.pid)) alive = true;
      if (!alive && s.watch.dirs && s.watch.dirs.length) {
        if (procs === null) procs = (await processPaths()) || [];
        const dirs = s.watch.dirs.map((d) => d.toLowerCase().replace(/[\\/]+$/, '') + path.sep);
        alive = procs.some((p) => dirs.some((d) => p.path.startsWith(d)) && !/(unins|crash|report|launcher_helper|redist|setup|vc_redist)/i.test(path.basename(p.path)));
      }
      if (alive) { if (!s.seen) { s.seen = true; s.start = Date.now(); } s.lastSeen = Date.now(); s.misses = 0; continue; }
      s.misses++;
      if (s.watch.pid && !(s.watch.dirs && s.watch.dirs.length) && this.fast) continue; // the fast check handles these
      const waited = Date.now() - s.start;
      if ((s.seen && s.misses >= 2) || (!s.seen && waited > 5 * 60e3)) {
        this.sessions.delete(id);
        const secs = s.seen ? Math.round((s.lastSeen - s.start) / 1000) : 0;
        this.onEnd(s.game, secs, s.seen);
      }
    }
  }
  active() { return [...this.sessions.values()].map((s) => ({ id: s.game.id, name: s.game.name, start: s.start, seen: s.seen })); }
}
function recordPlay(cfg, gameId, secs) {
  if (secs < 30) return;
  const st = (cfg.games[gameId] = cfg.games[gameId] || {});
  st.playtime = (st.playtime || 0) + secs;
  const log = (cfg.playLog = cfg.playLog || {}), k = dayKey();
  (log[k] = log[k] || {})[gameId] = (log[k][gameId] || 0) + secs;
  const cutoff = dayKey(Date.now() - 400 * 864e5);
  for (const d of Object.keys(log)) if (d < cutoff) delete log[d];
}

/* =====================================================================
   Save backups for emulators
   ===================================================================== */
const SAVE_EXT = /\.(sav|srm|eep|fla|sra|mpk|dsv|ps2|mcd|mcr|gci|raw)$/i;
const ROAMING = () => process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
function saveSources(cfg, systems, documents) {
  const emu = (id) => { const s = systems.find((x) => x.id === id); return s && s.emulator ? path.dirname(s.emulator) : null; };
  const R = ROAMING(), D = documents;
  const J = (...p) => (p[0] ? path.join(...p) : null);
  const list = [
    { id: 'pcsx2', name: 'PS2 (PCSX2)', systems: ['ps2'], dirs: [J(emu('ps2'), 'memcards'), J(D, 'PCSX2', 'memcards')] },
    { id: 'rpcs3', name: 'PS3 (RPCS3)', systems: ['ps3'], dirs: [J(emu('ps3'), 'dev_hdd0', 'home', '00000001', 'savedata')] },
    { id: 'duckstation', name: 'PS1 (DuckStation)', systems: ['ps1'], dirs: [J(emu('ps1'), 'memcards'), J(D, 'DuckStation', 'memcards')] },
    { id: 'ppsspp', name: 'PSP (PPSSPP)', systems: ['psp'], dirs: [J(emu('psp'), 'memstick', 'PSP', 'SAVEDATA'), J(D, 'PPSSPP', 'PSP', 'SAVEDATA')] },
    { id: 'vita3k', name: 'PS Vita (Vita3K)', systems: ['vita'], dirs: [J(R, 'Vita3K', 'Vita3K', 'ux0', 'user', '00', 'savedata'), J(emu('vita'), 'ux0', 'user', '00', 'savedata')] },
    { id: 'shadps4', name: 'PS4 (shadPS4)', systems: ['ps4'], dirs: [J(emu('ps4'), 'user', 'savedata'), J(R, 'shadPS4', 'savedata')] },
    { id: 'dolphin', name: 'GameCube & Wii (Dolphin)', systems: ['gamecube', 'wii'], dirs: [J(R, 'Dolphin Emulator', 'GC'), J(R, 'Dolphin Emulator', 'Wii', 'title'), J(D, 'Dolphin Emulator', 'GC'), J(D, 'Dolphin Emulator', 'Wii', 'title'), J(emu('wii'), 'User', 'GC'), J(emu('wii'), 'User', 'Wii', 'title')] },
    { id: 'cemu', name: 'Wii U (Cemu)', systems: ['wiiu'], dirs: [J(emu('wiiu'), 'mlc01', 'usr', 'save'), J(R, 'Cemu', 'mlc01', 'usr', 'save')] },
    { id: 'switch', name: 'Switch (Ryujinx / Eden)', systems: ['switch'], dirs: [J(R, 'Ryujinx', 'bis', 'user', 'save'), J(R, 'eden', 'nand', 'user', 'save'), J(R, 'citron', 'nand', 'user', 'save'), J(R, 'yuzu', 'nand', 'user', 'save'), J(emu('switch'), 'portable', 'bis', 'user', 'save'), J(emu('switch'), 'user', 'nand', 'user', 'save')] },
    { id: 'azahar', name: '3DS (Azahar)', systems: ['3ds'], dirs: [J(R, 'Azahar', 'sdmc', 'Nintendo 3DS'), J(R, 'Lime3DS', 'sdmc', 'Nintendo 3DS'), J(emu('3ds'), 'user', 'sdmc', 'Nintendo 3DS')], maxFile: 64e6 },
    { id: 'xenia', name: 'Xbox 360 (Xenia)', systems: ['xbox360'], dirs: [J(D, 'Xenia', 'content'), J(emu('xbox360'), 'content')], maxFile: 64e6 },
  ];
  // cartridge-style saves that sit next to the games
  const romDirs = [...new Set([...(cfg.autoFolders || []), ...systems.flatMap((s) => [s.romDir, s.extra])].filter(Boolean))];
  list.push({ id: 'roms', name: 'Retro saves next to games (NES, SNES, N64, GB, DS…)', systems: ['nes', 'snes', 'n64', 'gb', 'gbc', 'gba', 'vb', 'ds'], dirs: romDirs, filter: SAVE_EXT, depth: 4 });
  for (const s of list) s.dirs = [...new Set(s.dirs.filter((d) => exists(d)))];
  return list.filter((s) => s.dirs.length);
}
async function listFiles(dir, opts, out = [], rel = '', depth = 8) {
  let ents; try { ents = await fs.promises.readdir(path.join(dir, rel), { withFileTypes: true }); } catch { return out; }
  for (const e of ents) {
    const r = path.join(rel, e.name);
    if (e.isDirectory()) { if (depth > 0 && !e.isSymbolicLink()) await listFiles(dir, opts, out, r, depth - 1); continue; }
    if (!e.isFile()) continue;
    if (opts.filter && !opts.filter.test(e.name)) continue;
    try { const st = await fs.promises.stat(path.join(dir, r)); if (st.size <= (opts.maxFile || 300e6)) out.push({ rel: r, size: st.size, mtime: st.mtimeMs }); } catch {}
  }
  return out;
}
const stamp = () => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`; };
const label = (dir, i) => String(i + 1) + ' ' + path.basename(dir).replace(/[^\w .-]/g, '_');
async function backupSource(src, dest, keep, force, sigs) {
  const files = [];
  for (let i = 0; i < src.dirs.length; i++) for (const f of await listFiles(src.dirs[i], src, [], '', src.depth || 8)) files.push({ ...f, i });
  if (!files.length) return { id: src.id, skipped: 'empty' };
  const sig = crypto.createHash('md5').update(files.map((f) => `${f.i}|${f.rel}|${f.size}|${Math.round(f.mtime)}`).sort().join('\n')).digest('hex');
  if (!force && sigs[src.id] === sig) return { id: src.id, skipped: 'unchanged' };
  const snap = path.join(dest, src.name.replace(/[^\w &()+-]/g, ''), stamp());
  let bytes = 0;
  for (const f of files) {
    const to = path.join(snap, label(src.dirs[f.i], f.i), f.rel);
    try { await fs.promises.mkdir(path.dirname(to), { recursive: true }); await fs.promises.copyFile(path.join(src.dirs[f.i], f.rel), to); bytes += f.size; } catch {}
  }
  fs.writeFileSync(path.join(snap, 'aero-backup.json'), JSON.stringify({ source: src.id, name: src.name, when: Date.now(), dirs: src.dirs.map((d, i) => ({ label: label(d, i), path: d })), files: files.length, bytes }, null, 1));
  sigs[src.id] = sig;
  // keep only the newest N backups
  const parent = path.dirname(snap);
  const snaps = fs.readdirSync(parent).filter((n) => exists(path.join(parent, n, 'aero-backup.json'))).sort();
  for (const old of snaps.slice(0, Math.max(0, snaps.length - keep))) { try { fs.rmSync(path.join(parent, old), { recursive: true, force: true }); } catch {} }
  return { id: src.id, files: files.length, bytes, snap };
}
function listBackups(dest) {
  const out = [];
  let groups = []; try { groups = fs.readdirSync(dest); } catch { return out; }
  for (const g of groups) {
    let snaps = []; try { snaps = fs.readdirSync(path.join(dest, g)); } catch { continue; }
    for (const s of snaps) { try { const m = JSON.parse(fs.readFileSync(path.join(dest, g, s, 'aero-backup.json'), 'utf8')); out.push({ ...m, folder: path.join(dest, g, s) }); } catch {} }
  }
  return out.sort((a, b) => b.when - a.when);
}
async function restoreBackup(folder, sourcesNow, dest, keep, sigs) {
  const m = JSON.parse(fs.readFileSync(path.join(folder, 'aero-backup.json'), 'utf8'));
  // safety copy of the saves as they are right now
  const src = sourcesNow.find((s) => s.id === m.source);
  if (src) await backupSource(src, dest, keep + 1, true, {});
  let n = 0;
  for (const d of m.dirs) {
    const from = path.join(folder, d.label);
    const files = await listFiles(from, {});
    for (const f of files) { const to = path.join(d.path, f.rel); try { await fs.promises.mkdir(path.dirname(to), { recursive: true }); await fs.promises.copyFile(path.join(from, f.rel), to); n++; } catch {} }
  }
  delete sigs[m.source];
  return { restored: n };
}

/* =====================================================================
   Discord status (needs a Discord Application ID from the user)
   ===================================================================== */
class DiscordRpc {
  constructor() { this.sock = null; this.ready = false; this.clientId = null; this.pending = null; }
  connect(clientId) {
    if (process.platform !== 'win32' || !/^\d{15,22}$/.test(String(clientId || ''))) return;
    if (this.sock && this.clientId === clientId) return;
    this.close(); this.clientId = clientId;
    const tryPipe = (i) => {
      if (i > 9) return;
      const s = net.connect(`\\\\?\\pipe\\discord-ipc-${i}`);
      s.once('error', () => { s.destroy(); tryPipe(i + 1); });
      s.once('connect', () => {
        this.sock = s;
        s.on('error', () => this.close()); s.on('close', () => { this.sock = null; this.ready = false; });
        s.on('data', (b) => { if (b.length >= 8 && b.readInt32LE(0) === 1 && !this.ready) { this.ready = true; if (this.pending) this.set(this.pending); } });
        this.send(0, { v: 1, client_id: String(clientId) });
      });
    };
    tryPipe(0);
  }
  send(op, obj) { if (!this.sock) return; const j = Buffer.from(JSON.stringify(obj)); const h = Buffer.alloc(8); h.writeInt32LE(op, 0); h.writeInt32LE(j.length, 4); try { this.sock.write(Buffer.concat([h, j])); } catch {} }
  set(activity) {
    this.pending = activity;
    if (!this.ready) return;
    this.send(1, { cmd: 'SET_ACTIVITY', args: { pid: process.pid, activity: activity || undefined }, nonce: crypto.randomUUID() });
  }
  close() { try { this.sock && this.sock.destroy(); } catch {} this.sock = null; this.ready = false; }
}

module.exports = { steamUser, steamPlaytimes, achievements, gameInfo, Playtime, recordPlay, saveSources, backupSource, listBackups, restoreBackup, DiscordRpc, dayKey, parseVdf };
