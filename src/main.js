const { app, BrowserWindow, WebContentsView, ipcMain, dialog, shell, nativeImage, powerMonitor } = require('electron');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');
const SYSTEMS = require('./systems');
const scanner = require('./scanner');
const covers = require('./covers');
const detect = require('./detect');
const tools = require('./tools');
const extras = require('./extras');
const social = require('./social');
const { Remote } = require('./remote');
const more = require('./more');
const padcombo = require('./padcombo');
const homebtn = require('./homebtn');
const feat = require('./features');
const ai = require('./ai');
const x2 = require('./extras2');
const finder = require('./finder');
const crypto = require('crypto');

const DEFAULT_FRANCHISES = [
  ['Grand Theft Auto', 'grand theft auto, gta'], ['Mario', 'mario'], ['Zelda', 'zelda'], ['Pokemon', 'pokemon'],
  ['Sonic', 'sonic'], ['Call of Duty', 'call of duty'], ['Need for Speed', 'need for speed'], ['FIFA & EA FC', 'fifa, ea sports fc'],
  ['Forza', 'forza'], ['LEGO', 'lego'], ['Resident Evil', 'resident evil, biohazard'], ['Crash Bandicoot', 'crash bandicoot, crash team'],
  ['Spyro', 'spyro'], ['Gran Turismo', 'gran turismo'], ['Tony Hawk', 'tony hawk'], ['Halo', 'halo'],
  ["Assassin's Creed", "assassin's creed, assassins creed"], ['Ratchet & Clank', 'ratchet'], ['Kingdom Hearts', 'kingdom hearts'],
  ['Final Fantasy', 'final fantasy'], ['Metroid', 'metroid'], ['Kirby', 'kirby'], ['Donkey Kong', 'donkey kong'],
  ['Tekken', 'tekken'], ['Mortal Kombat', 'mortal kombat'], ['Burnout', 'burnout'], ['Red Dead', 'red dead'],
  ['Uncharted', 'uncharted'], ['God of War', 'god of war'], ['Minecraft', 'minecraft'], ['Fortnite', 'fortnite'],
].map(([name, kw]) => ({ name, keywords: kw, enabled: true }));

// Renamed to Aero Launcher, but keep using the original settings folder so every game, song and change stays.
app.setPath('userData', path.join(app.getPath('appData'), 'Game Launcher'));
app.setName('Aero Launcher');
if (process.platform === 'win32') app.setAppUserModelId('Aero Launcher');

let cfgFile, cfg, win, steamPath = null, library = [];

/* Only one Aero Launcher at a time. A second copy (Start-up, Steam, the Start menu, a desktop shortcut) just
   brings the open one to the front. Two copies running together each kept their own settings and saved over
   each other, which is how a home screen style or background could go back to an old one. */
const INST = Date.now();
let gotLock = !!process.env.LAUNCHER_MOCK || app.requestSingleInstanceLock();
if (!gotLock) {
  // straight after an update the old copy may still be closing: wait for it rather than giving up
  if (process.argv.includes('--after-update')) {
    const t0 = Date.now();
    while (!gotLock && Date.now() - t0 < 12000) { const until = Date.now() + 400; while (Date.now() < until) {} gotLock = app.requestSingleInstanceLock(); }
  }
  if (!gotLock) app.exit(0);
}
app.on('second-instance', () => { if (win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } else { app.relaunch(); app.exit(0); } });

function defaults() {
  return {
    minimizeOnLaunch: true, startFullscreen: false, steamPath: '', groupConsoles: true, sounds: true,
    systems: {}, customSystems: [], franchises: DEFAULT_FRANCHISES, customGames: [], games: {}, backgrounds: {},
    music: true, musicVolume: 0.6, boxMusic: {}, boxArt: {}, theme: 'light', autoFolders: [], autoWatch: true, autoEmulators: true, gameBoost: false, gameFreeUp: false, ytMode: 'tv', saveAuto: true, saveKeep: 10, saveDir: '', saveSigs: {}, playLog: {}, discordId: '', sleepMins: 10, consoleSounds: true, controllerOverride: {}, xboxGames: true, gamePassAll: true, steamApiKey: '', boxStyle: 'covers', raUser: '', raKey: '', remoteOn: false, remotePin: '', gpSeen: {}, sleepNews: true,
    musicSource: 'off', playlist: [], shuffle: false, musicInBackground: false, spotifyPauseOnLaunch: false,
    startWithWindows: false, rememberLast: true, showClock: true, showHints: true, bgDim: 0,
    pcFolders: null, browserShrink: true, emuUpdateCheck: true, emuUpdates: null, leftoverIgnore: [],
    collections: [], padProfiles: true, ds4Default: '', ds4Path: '', wakeToLauncher: true,
    batteryWarn: true, boostWhenPlugged: true, crashHelper: true,
  };
}
// Settings are saved safely: written to a temp file first, then swapped in, with the last good copy kept as config.bak.
// If config.json is ever damaged (power cut mid-save), the backup is used and nothing is lost.
let cfgBroken = false;
function loadCfg() {
  const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
  try { cfg = Object.assign(defaults(), read(cfgFile)); return; } catch (e) { if (e.code === 'ENOENT') { cfg = defaults(); return; } }
  // config.json is damaged: keep a copy of it, then use the backup
  try { fs.copyFileSync(cfgFile, cfgFile.replace(/\.json$/, '') + '.damaged-' + Date.now() + '.json'); } catch {}
  try { cfg = Object.assign(defaults(), read(cfgFile + '.bak')); return; } catch {}
  cfg = defaults(); cfgBroken = true; // no good copy at all: don't overwrite anything until something changes
}
let cfgStale = false;
function saveCfg() {
  try {
    if (cfgStale) return;
    // if a newer copy of Aero Launcher has started since this one, its settings win: never save old ones over them
    try { const disk = JSON.parse(fs.readFileSync(cfgFile, 'utf8')); if (disk && disk._inst && disk._inst > INST) { cfgStale = true; setTimeout(() => app.quit(), 500); return; } } catch {}
    cfg._inst = INST;
    const txt = JSON.stringify(cfg, null, 2);
    const tmp = cfgFile + '.tmp';
    fs.writeFileSync(tmp, txt);
    try { if (fs.existsSync(cfgFile)) { JSON.parse(fs.readFileSync(cfgFile, 'utf8')); fs.copyFileSync(cfgFile, cfgFile + '.bak'); } } catch {}
    try { fs.renameSync(tmp, cfgFile); } catch { fs.writeFileSync(cfgFile, txt); try { fs.unlinkSync(tmp); } catch {} }
    cfgBroken = false;
  } catch {}
}

function allSystems() {
  return SYSTEMS.map((s) => {
    const u = cfg.systems[s.id] || {};
    return { ...s, emulator: u.emulator || '', romDir: u.romDir || '', args: u.args != null ? u.args : s.args, extra: u.extra || '' };
  }).concat(cfg.customSystems.map((s) => ({ family: 'Other', label: (s.name || '').toUpperCase(), color: s.color || '#555', libretro: '', ...s, ext: String(s.extList || '').split(/[\s,]+/).filter(Boolean).map((e) => (e.startsWith('.') ? e : '.' + e).toLowerCase()) })));
}

function mockLibrary() {
  const t = {
    steam: ['Grand Theft Auto V', 'Grand Theft Auto IV', 'Forza Horizon 5', 'Red Dead Redemption 2', 'Call of Duty: Black Ops III', 'Minecraft Dungeons', 'Rocket League', 'LEGO Star Wars: The Skywalker Saga', 'Need for Speed Heat', 'Sonic Frontiers'],
    ps2: ['Grand Theft Auto: San Andreas', 'Grand Theft Auto: Vice City', 'Grand Theft Auto III', 'Burnout 3: Takedown', 'Gran Turismo 4', 'Need for Speed Underground 2', 'Ratchet & Clank', 'Kingdom Hearts', 'Tony Hawk\'s Underground'],
    wii: ['Mario Kart Wii', 'Super Mario Galaxy', 'Wii Sports', 'The Legend of Zelda: Twilight Princess', 'Super Smash Bros. Brawl', 'Donkey Kong Country Returns'],
    ds: ['New Super Mario Bros.', 'Pokemon HeartGold', 'Mario Kart DS', 'Grand Theft Auto: Chinatown Wars', 'Nintendogs'],
    psp: ['Grand Theft Auto: Liberty City Stories', 'Grand Theft Auto: Vice City Stories', 'God of War: Chains of Olympus'],
    gba: ['Grand Theft Auto Advance', 'Pokemon Emerald', 'Mario Kart: Super Circuit'],
    ps1: ['Crash Bandicoot', 'Spyro the Dragon', 'Tony Hawk\'s Pro Skater 2', 'Grand Theft Auto 2'],
    ps3: ['The Last of Us', 'Uncharted 2: Among Thieves', 'LittleBigPlanet'],
    xbox360: ['Halo 3', 'Forza Horizon', 'Gears of War 2'],
    xbox: ['Halo: Combat Evolved', 'Fable'],
    gamecube: ['Super Mario Sunshine', 'Mario Kart: Double Dash!!', 'Sonic Adventure 2: Battle'],
    switch: ['Mario Kart 8 Deluxe', 'The Legend of Zelda: Breath of the Wild', 'Pokemon Scarlet'],
    n64: ['Super Mario 64', 'GoldenEye 007', 'The Legend of Zelda: Ocarina of Time'],
    '3ds': ['Pokemon X', 'Mario Kart 7'],
  };
  const out = [];
  for (const [sys, names] of Object.entries(t)) names.forEach((n, i) => out.push({ id: sys + ':' + i, name: n, source: sys === 'steam' ? 'steam' : 'rom', system: sys, appid: sys === 'steam' ? String(i) : undefined }));
  return out;
}

async function scanAll() {
  if (process.env.LAUNCHER_MOCK) { library = mockLibrary().filter((g) => process.env.LAUNCHER_MOCK !== 'steam' || g.system === 'steam'); return; }
  steamPath = await scanner.findSteamPath(cfg.steamPath);
  const games = await scanner.scanSteam(steamPath);
  for (const s of allSystems()) games.push(...scanner.scanSystem(s, s.romDir), ...scanner.scanSystem(s, s.extra));
  // Game folders: every game inside is sorted into its console automatically
  const auto = detect.scanAutoFolders(cfg.autoFolders || []);
  for (const g of auto.games) {
    let base = g.fileBase || g.name || path.basename(g.path);
    if (/^(default|eboot)$/i.test(base)) base = path.basename(path.dirname(g.path));
    if (g.system === 'switch' && scanner.isSwitchExtra(base)) continue;
    games.push({ id: g.system + ':' + g.path, name: g.name || scanner.cleanName(base), source: 'rom', system: g.system, path: g.path, fileBase: base, titleId: g.titleId, gameId: g.gameId, icon: g.icon, auto: true });
  }
  // Fill in any emulator that hasn't been set yet
  if (cfg.autoEmulators !== false) {
    const found = Object.assign(findEmulators(), auto.emulators);
    let changed = false;
    for (const [id, exe] of Object.entries(found)) {
      const cur = (cfg.systems[id] = cfg.systems[id] || {});
      if (!cur.emulator || !fs.existsSync(cur.emulator)) { if (cur.emulator !== exe) { cur.emulator = exe; changed = true; } }
    }
    if (changed) saveCfg();
  }
  if (cfg.xboxGames !== false) games.push(...xboxCache.filter((g) => g.installed || cfg.gamePassAll !== false));
  for (const g of cfg.customGames) games.push({ id: 'custom:' + g.id, name: g.name, source: 'custom', system: g.system || 'pc', target: g.target, args: g.args || '', cwd: g.cwd || '' });
  // PC games installed into game folders like D:\Games (not Steam / Xbox) are found by themselves
  try {
    const have = new Set(games.map((g) => String(g.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '')));
    for (const g of more.scanPcFolders(pcFolders(), cfg.customGames)) if (!have.has(g.name.toLowerCase().replace(/[^a-z0-9]+/g, ''))) games.push(g);
  } catch {}
  const seen = new Set();
  library = games.filter((g) => (seen.has(g.id) ? false : seen.add(g.id)));
  try { steamPlay = extras.steamPlaytimes(steamPath); } catch { steamPlay = {}; }
  // Disc ID for exact covers (GameCube / Wii / DS / 3DS) for games in console folders too
  for (const g of library) if (g.source === 'rom' && !g.gameId && ['gamecube', 'wii', 'ds', '3ds'].includes(g.system)) { try { const d = detect.detectFile(g.path); if (d && d.gameId) g.gameId = d.gameId; } catch {} }
}

// Folders with installed PC games. Not set yet = D:\Games / C:\Games if they exist.
function pcFolders() {
  if (Array.isArray(cfg.pcFolders)) return cfg.pcFolders.filter(Boolean);
  if (process.env.LAUNCHER_MOCK) return [];
  return ['D:\\Games', 'C:\\Games', 'E:\\Games'].filter((d) => { try { return fs.existsSync(d); } catch { return false; } });
}

// Look for emulators in the usual install places and next to games
let emuCache = null, emuCacheT = 0;
function findEmulators() {
  if (emuCache && Date.now() - emuCacheT < 10 * 60e3) return emuCache;
  const roots = [];
  const env = process.env;
  for (const p of [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Programs'), app.getPath('downloads'), app.getPath('desktop'), app.getPath('documents'), 'C:\\Emulators', 'C:\\Games', 'D:\\Emulators', 'D:\\Games']) if (p) roots.push(p);
  for (const s of allSystems()) for (const d of [s.romDir, s.extra]) if (d) roots.push(path.dirname(d));
  const out = {};
  const visit = (d, lvl) => {
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      if (e.isFile() && /\.exe$/i.test(e.name)) { for (const [ids, re] of detect.EMULATORS) if (re.test(e.name)) for (const id of ids) out[id] = out[id] || path.join(d, e.name); }
      else if (e.isDirectory() && lvl > 0 && !/^(windows|\$recycle\.bin|system volume information|common files|microsoft.*|windowsapps|steamapps|node_modules)$/i.test(e.name)) visit(path.join(d, e.name), lvl - 1);
    }
  };
  for (const r of [...new Set(roots)]) if (fs.existsSync(r)) visit(r, 2);
  emuCache = out; emuCacheT = Date.now();
  return out;
}

// ---------- spot new games while the launcher is open ----------
let watchers = [], rescanT = null, scanning = false, lastScan = 0;
function stateForRenderer() { return { platform: process.platform, config: cfg, systems: allSystems(), library: libraryForRenderer(), steamFound: !!steamPath, pcFoldersNow: pcFolders() }; }
async function rescanAndNotify(reason, force) {
  if ((scanning && !force) || process.env.LAUNCHER_MOCK) return;
  scanning = true;
  try {
    const before = new Set(library.map((g) => g.id));
    await scanAll(); lastScan = Date.now();
    const added = library.filter((g) => !before.has(g.id) && !(reason === 'xbox' && !g.installed) && before.size > 0), removed = [...before].filter((id) => !library.some((g) => g.id === id));
    if ((added.length || removed.length || reason === 'xbox') && win && !win.isDestroyed()) {
      const sysName = (id) => (allSystems().find((s) => s.id === id) || {}).name || (id === 'steam' ? 'Steam' : 'PC');
      win.webContents.send('library-changed', { ...stateForRenderer(), added: added.map((g) => ({ name: g.name, system: sysName(g.system) })), removed: removed.length });
    }
  } catch {}
  scanning = false;
  setupWatchers();
}
function queueRescan(ms = 4000) { clearTimeout(rescanT); rescanT = setTimeout(() => rescanAndNotify('watch'), ms); }
function setupWatchers() {
  watchers.forEach((w) => { try { w.close(); } catch {} }); watchers = [];
  if (cfg.autoWatch === false || process.env.LAUNCHER_MOCK) return;
  const dirs = new Set();
  for (const d of cfg.autoFolders || []) dirs.add(d);
  for (const s of allSystems()) for (const d of [s.romDir, s.extra]) if (d) dirs.add(d);
  const steamDirs = [];
  if (steamPath) {
    steamDirs.push(path.join(steamPath, 'steamapps'));
    try {
      const txt = fs.readFileSync(path.join(steamPath, 'steamapps', 'libraryfolders.vdf'), 'utf8');
      for (const m of txt.matchAll(/"path"\s+"([^"]+)"/g)) steamDirs.push(path.join(m[1].replace(/\\\\/g, '\\'), 'steamapps'));
    } catch {}
  }
  const ignore = /\.(part|crdownload|!qb|tmp|download|img|none|json)$/i;
  for (const d of dirs) { try { if (fs.existsSync(d)) watchers.push(fs.watch(d, { recursive: true }, (ev, f) => { if (!f || !ignore.test(f)) queueRescan(); })); } catch {} }
  // PC game folders: only new or removed game folders matter, so don't watch inside them
  for (const d of pcFolders()) { try { if (fs.existsSync(d)) watchers.push(fs.watch(d, () => queueRescan(8000))); } catch {} }
  for (const d of new Set(steamDirs)) { try { if (fs.existsSync(d)) watchers.push(fs.watch(d, (ev, f) => { if (f && /^appmanifest_\d+\.acf$/i.test(f)) queueRescan(6000); })); } catch {} }
}

let steamPlay = {};
// Xbox app / Game Pass games load in the background so start-up stays quick
let xboxCache = [], xboxLoading = null;
function refreshXbox() {
  if (xboxLoading || process.env.LAUNCHER_MOCK || cfg.xboxGames === false) return xboxLoading;
  xboxLoading = social.xboxLibrary(require('electron').net, app.getPath('userData'), cfg.gamePassAll !== false)
    .then((list) => {
      if (!list || !list.length) return;
      const seen = (cfg.gpSeen = cfg.gpSeen || {}), first = !Object.keys(seen).length;
      for (const g of list) if (g.gamePass && !seen[g.storeId]) seen[g.storeId] = first ? 1 : Date.now();
      saveCfg();
      xboxCache = list; rescanAndNotify('xbox', true);
    })
    .catch(() => {}).finally(() => { xboxLoading = null; });
  return xboxLoading;
}
function libraryForRenderer() {
  return library.map((g) => {
    const o = { ...g, ...(cfg.games[g.id] || {}) };
    if (o.resume && (!more.resumeSupported(g.system) || !o.resume.file || !fs.existsSync(o.resume.file))) delete o.resume;
    const sp = g.appid && steamPlay[g.appid];
    if (sp) { o.steamMinutes = sp.minutes; if (sp.last && !(o.lastPlayed > sp.last)) o.lastPlayed = sp.last; }
    return o;
  });
}

function splitArgs(tpl, vars) {
  const out = [];
  const re = /"([^"]*)"|(\S+)/g; let m;
  while ((m = re.exec(tpl || ''))) out.push((m[1] != null ? m[1] : m[2]).replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? vars[k] : '')));
  return out;
}

// cmd.exe gets its command line exactly as written (like a Windows shortcut does)
function runRaw(exe, cmdline, cwd) {
  return new Promise((res) => {
    try {
      const p = spawn(exe, [cmdline], { cwd: cwd || path.dirname(exe), detached: true, stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true });
      p.on('error', (e) => res({ ok: false, error: e.message }));
      p.unref();
      setTimeout(() => res({ ok: true }), 400);
    } catch (e) { res({ ok: false, error: e.message }); }
  });
}

// If Windows refuses a direct start (EACCES/EPERM), start it the way a double-click does,
// which lets Windows show its own prompt (SmartScreen / admin) instead of failing silently.
function shellStart(exe, args, cwd) {
  return new Promise((res) => {
    const q = (x) => "'" + String(x).replace(/'/g, "''") + "'";
    let cmd = `Start-Process -FilePath ${q(exe)} -WorkingDirectory ${q(cwd || path.dirname(exe))}`;
    if (args && args.length) cmd += ' -ArgumentList ' + args.map((a) => q(/\s/.test(a) ? '"' + a + '"' : a)).join(',');
    try {
      const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(cmd, 'utf16le').toString('base64')], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
      let err = '';
      p.stderr.on('data', (d) => (err += d));
      p.on('error', (e) => res({ ok: false, error: e.message }));
      p.on('exit', (code) => res(code === 0 ? { ok: true } : { ok: false, error: 'Windows blocked ' + path.basename(exe) + (err ? ': ' + err.split(/\r?\n/).find((l) => l.trim()) : '') + ' — try double-clicking it once in File Explorer and choose Run anyway / allow it in Windows Security.' }));
    } catch (e) { res({ ok: false, error: e.message }); }
  });
}

function runExe(exe, args, cwd) {
  return new Promise((res) => {
    try {
      let failed = false;
      const p = spawn(exe, args, { cwd: cwd || path.dirname(exe), detached: true, stdio: 'ignore', windowsHide: false });
      p.on('error', (e) => {
        failed = true;
        if (/EACCES|EPERM|UNKNOWN/i.test(e.code || e.message)) shellStart(exe, args, cwd).then(res);
        else res({ ok: false, error: e.message });
      });
      p.unref();
      setTimeout(() => { if (!failed) res({ ok: true, pid: p.pid }); }, 400);
    } catch (e) { res({ ok: false, error: e.message }); }
  });
}

const launchStart = {};
let ds4Temp = false;
async function launch(id, opts = {}) {
  const g = library.find((x) => x.id === id);
  if (!g) return { ok: false, error: 'Game not found' };
  let r;
  if (g.source === 'steam') {
    const la = opts.safe ? '' : (cfg.games[id] || {}).launchArgs;
    await shell.openExternal(la ? `steam://run/${g.appid}//${encodeURIComponent(la)}/` : 'steam://rungameid/' + g.appid); r = { ok: true };
  } else if (g.source === 'xbox') {
    if (g.installed && g.aumid) { const p = spawn('explorer.exe', ['shell:AppsFolder\\' + g.aumid], { detached: true, stdio: 'ignore' }); p.on('error', () => {}); p.unref(); r = { ok: true }; }
    else { try { await shell.openExternal('msxbox://game/?productId=' + g.storeId); } catch { await shell.openExternal('ms-windows-store://pdp/?productid=' + g.storeId); } return { ok: true, download: true }; }
  } else if (g.source === 'rom') {
    const s0 = allSystems().find((x) => x.id === g.system);
    const per = cfg.games[id] || {};
    const s = s0 && { ...s0, emulator: per.emuOverride || s0.emulator, args: (!opts.safe && per.launchArgs) || s0.args };
    if (!s || !s.emulator) return { ok: false, error: `Set the ${s0 ? s0.name : ''} emulator in Settings first` };
    if (!fs.existsSync(s.emulator)) return { ok: false, error: 'Emulator not found: ' + s.emulator };
    const romname = g.titleId || path.basename(g.path, path.extname(g.path));
    let args = splitArgs(s.args || '"{rom}"', { rom: g.path, romdir: path.dirname(g.path), romname });
    const rs = opts.resume && (cfg.games[id] || {}).resume;
    if (rs && rs.file && fs.existsSync(rs.file) && more.resumeSupported(g.system)) args = more.resumeArgs(g.system, rs.file).concat(args);
    r = await runExe(s.emulator, args);
  } else {
    const t = g.target || '';
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(t) || /^ms-[a-z-]+:/i.test(t)) { await shell.openExternal(t); r = { ok: true }; }
    else if (/(^|[\\/])cmd\.exe$/i.test(t)) r = await runRaw(t, g.args || '', g.cwd);
    else if (/\.(exe|bat|cmd)$/i.test(t)) r = await runExe(t, splitArgs(g.args, {}), g.cwd);
    else { const e = await shell.openPath(t); r = e ? { ok: false, error: e } : { ok: true }; }
  }
  if (r.ok) {
    const onBattery = (() => { try { return powerMonitor.isOnBatteryPower(); } catch { return false; } })();
    if (onBattery && cfg.batteryWarn !== false) { r.battery = true; setTimeout(() => achPopup({ kind: 'warn', title: 'You’re on battery', sub: 'Plug in so your graphics card runs at full speed' }), 3500); }
    if (cfg.gameBoost || (!onBattery && cfg.boostWhenPlugged !== false)) tools.boostOn().catch(() => {});
    const sm = !opts.safe && (cfg.games[id] || {}).screenMode;
    if (sm) tools.setScreenMode(sm).catch(() => {});
    if (cfg.gameFreeUp) {
      const keep = [g.installDir, g.cwd, g.target && /\.exe$/i.test(g.target) ? path.dirname(g.target) : '', g.source === 'rom' ? path.dirname((cfg.games[id] || {}).emuOverride || (allSystems().find((x) => x.id === g.system) || {}).emulator || '') : ''].filter((d) => d && d !== '.' && !/system32/i.test(d));
      setTimeout(() => tools.freeUp({ keepDirs: keep, keepPids: r.pid ? [r.pid] : [] }).catch(() => {}), 5000);
    }
    if (cfg.browserShrink !== false) startBrowserShrink();
    launchStart[id] = Date.now() - 5000;
    // this game's own controller profile (DS4Windows), back to normal when you return
    const pp = (cfg.games[id] || {}).padProfile;
    if (cfg.padProfiles !== false && pp && !opts.safe) more.ds4Load(ds4(), pp, true).then((ok) => { if (ok) ds4Temp = true; }).catch(() => {});
    const st = (cfg.games[id] = cfg.games[id] || {});
    st.lastPlayed = Date.now(); st.plays = (st.plays || 0) + 1; saveCfg();
    if (cfg.minimizeOnLaunch && win) setTimeout(() => win.minimize(), r.battery ? 3500 : 800);
    // playtime: watch the game while it runs
    const watch = {};
    if (g.source === 'steam' || g.source === 'xbox') watch.dirs = g.installDir ? [g.installDir] : [];
    else if (g.source === 'rom') watch.pid = r.pid;
    else { if (r.pid) watch.pid = r.pid; const t = g.target || ''; const d = g.installDir || g.cwd || (/\.(exe|bat|cmd)$/i.test(t) ? path.dirname(t) : ''); if (d && !/system32/i.test(d)) watch.dirs = [d]; }
    if (watch.pid || (watch.dirs && watch.dirs.length)) playtime.start(g, watch);
    startSessionTimer(g);
    // emulators: hold Select + Start to close the game and come back to the launcher
    if ((g.source === 'rom' && r.pid && cfg.padCloseCombo !== false) || cfg.captureOn !== false) padcombo.start((k) => {
      if (k === 'combo') { if (cfg.padCloseCombo !== false && playtime.active().some((a) => (library.find((x) => x.id === a.id) || {}).source === 'rom')) closeRunningEmulators(); }
      else if (cfg.captureOn !== false && x2.capture(k === 'clip' ? 'clip' : 'shot')) achPopup({ title: k === 'clip' ? 'Clip saved' : 'Screenshot saved', sub: k === 'clip' ? 'The last 30 seconds (if Game Bar background recording is on)' : 'Find it in Aero Launcher → Screenshots', kind: 'capture' });
    });
    if (cfg.achPopups !== false) achWatch.start(g);
    const sys = allSystems().find((s) => s.id === g.system);
    discord.set({ details: g.name, state: g.system === 'steam' ? 'Steam' : sys ? sys.name : 'PC', timestamps: { start: Date.now() } });
  }
  return r;
}

/* ---------- session timer: a gentle reminder after you've played for a while ---------- */
const sessionTimers = new Map();
function startSessionTimer(g) {
  clearInterval(sessionTimers.get(g.id));
  const mins = +cfg.sessionMins || 0; if (!mins) return;
  let n = 0;
  sessionTimers.set(g.id, setInterval(() => {
    if (!playtime.active().some((a) => a.id === g.id)) { clearInterval(sessionTimers.get(g.id)); sessionTimers.delete(g.id); return; }
    n++; const t = n * mins; const h = Math.floor(t / 60), m = t % 60;
    try { const { Notification } = require('electron'); new Notification({ title: 'Aero Launcher', body: `You've been playing ${g.name} for ${h ? h + ' hour' + (h > 1 ? 's' : '') : ''}${h && m ? ' and ' : ''}${m ? m + ' minutes' : ''}. Maybe time for a break?`, silent: false }).show(); } catch {}
  }, mins * 60e3));
}

/* ---------- virus checks: hourly quick scan, weekly full scan, new downloads ---------- */
let virusBusy = false, virusLast = null;
function gameRunning() { return playtime.active().some((a) => a.seen); }
async function virusJob(kind, target) {
  if (virusBusy) return { ok: false, error: 'A scan is already running.' };
  virusBusy = true; if (win && !win.isDestroyed()) win.webContents.send('virus', { busy: true, kind, target });
  let r;
  try { r = kind === 'file' ? await feat.scanPath(target) : await feat.quickScan(kind === 'full'); } finally { virusBusy = false; }
  r = { ...r, kind, target, t: Date.now() };
  virusLast = r; cfg.virusLog = [r, ...(cfg.virusLog || [])].slice(0, 30);
  if (kind === 'quick') cfg.virusQuickT = Date.now(); if (kind === 'full') cfg.virusFullT = Date.now(); saveCfg();
  if (win && !win.isDestroyed()) win.webContents.send('virus', { busy: false, result: r });
  if (r.ok && !r.clean) { try { const { Notification } = require('electron'); new Notification({ title: 'Aero Launcher: virus check', body: `${(r.threats || []).join(', ')} found${kind === 'file' ? ' in ' + path.basename(target) : ''}. ${r.note || ''}` }).show(); } catch {} }
  return r;
}
function virusTick() {
  if (cfg.virusOn === false || virusBusy || gameRunning() || process.env.LAUNCHER_MOCK) return;
  const now = Date.now(); const qh = +cfg.virusQuickHours || 1; const fd = +cfg.virusFullDays || 7;
  if (fd && now - (cfg.virusFullT || 0) > fd * 864e5 && new Date().getHours() >= 1) return virusJob('full');
  if (qh && now - (cfg.virusQuickT || 0) > qh * 3600e3) return virusJob('quick');
}
// new installers and game files in Downloads get checked when they finish downloading
const RISKY = /\.(exe|msi|msix|appx|bat|cmd|ps1|vbs|js|jar|scr|zip|7z|rar|iso|apk|dmg|pkg|deb|appimage)$/i;
let dlWatch = null; const dlSeen = new Map();
function watchDownloads() {
  if (dlWatch || cfg.virusOn === false || cfg.virusDownloads === false || process.env.LAUNCHER_MOCK) return;
  try {
    const dir = app.getPath('downloads');
    dlWatch = fs.watch(dir, (ev, name) => {
      if (!name || !RISKY.test(name) || /\.(crdownload|part|tmp|download)$/i.test(name)) return;
      const p = path.join(dir, name);
      clearTimeout(dlSeen.get(p)); dlSeen.set(p, setTimeout(async () => {
        try { const st = fs.statSync(p); if (!st.isFile() || Date.now() - st.mtimeMs < 4000) return; } catch { return; }
        if (gameRunning()) return;
        virusJob('file', p);
      }, 6000));
    });
  } catch {}
}
setInterval(virusTick, 5 * 60e3);

/* ---------- music: your own files and Steam soundtracks put on games automatically ---------- */
async function autoMusic() {
  if (process.env.LAUNCHER_MOCK) return 0;
  const want = cfg.musicMatchLocal !== false, steamOst = cfg.musicSteamOst !== false; if (!want && !steamOst) return 0;
  const files = [];
  if (want) for (const d of [app.getPath('music'), ...(cfg.musicDirs || [])]) files.push(...feat.listAudio(d, 4));
  if (steamOst && steamPath) files.push(...feat.steamSoundtracks(steamPath, library.filter((g) => g.installDir).map((g) => path.resolve(g.installDir, '..', '..', '..'))));
  if (!files.length) return 0;
  const need = library.filter((g) => !(cfg.games[g.id] || {}).music && !(cfg.games[g.id] || {}).noAutoMusic);
  const m = feat.matchMusic(need, files); let n = 0;
  for (const [id, f] of Object.entries(m)) { (cfg.games[id] = cfg.games[id] || {}).music = f; cfg.games[id].autoMusic = true; n++; }
  if (n) { saveCfg(); if (win && !win.isDestroyed()) win.webContents.send('library-changed', { ...stateForRenderer(), added: [], removed: 0 }); }
  return n;
}

/* ---------- YouTube soundtracks: the official upload, played by YouTube's own player in a hidden window ---------- */
let ytm = null, ytmFor = null; const ytmCache = {};
// Adverts: blocked at the source for Aero Launcher's YouTube (soundtracks and the YouTube screen)
const ytAdSessions = new WeakSet();
function ytBlockAds(ses) {
  if (!ses || ytAdSessions.has(ses)) return; ytAdSessions.add(ses);
  const urls = ['*://*.doubleclick.net/*', '*://*.googlesyndication.com/*', '*://*.googleadservices.com/*', '*://*.youtube.com/pagead/*', '*://*.youtube.com/api/stats/ads*', '*://*.youtube.com/get_midroll_*', '*://*.youtube.com/ptracking*', '*://*.google.com/pagead/*', '*://imasdk.googleapis.com/*'];
  try { ses.webRequest.onBeforeRequest({ urls }, (_d, cb) => cb({ cancel: true })); } catch {}
}
async function ytFindSoundtrack(name) {
  if (ytmCache[name] !== undefined) return ytmCache[name];
  let id = null;
  try {
    const r = await require('electron').net.fetch('https://www.youtube.com/results?search_query=' + encodeURIComponent(name + ' soundtrack main theme') + '&sp=EgIQAQ%253D%253D', { headers: { 'Accept-Language': 'en-GB', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36' } });
    const html = await r.text();
    const re = /"videoRenderer":\{"videoId":"([\w-]{11})".{0,1500}?"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/g; let m; const words = name.toLowerCase().split(/\W+/).filter((w) => w.length > 2);
    // only a real soundtrack of THIS game: every main word of its name, a soundtrack word as a whole word, and no
    // covers, remixes, reactions, trailers or gameplay videos
    const need = words.filter((w) => !/^(the|and|for|edition|remastered|definitive|deluxe|ultimate|goty|demo)$/.test(w)).slice(0, 4);
    while ((m = re.exec(html))) {
      const t = m[2].toLowerCase().replace(/\\u0026/g, '&');
      if (!/\b(soundtrack|ost|main theme|theme song|title theme|menu (music|theme)|title screen)\b/.test(t)) continue;
      if (/\b(cover|remix|piano|guitar|reaction|meme|trailer|gameplay|walkthrough|review|tiktok|shorts|8.?bit|lofi|nightcore|slowed|reverb|1 hour|10 hours)\b/.test(t)) continue;
      if (need.length && !need.every((w) => t.includes(w))) continue;
      id = m[1]; break;
    }
  } catch {}
  ytmCache[name] = id; return id;
}
async function ytMusicPlay(g, vol) {
  if (!g) return { ok: false };
  if (ytmFor === g.id && ytm && !ytm.isDestroyed()) return { ok: true };
  const id = await ytFindSoundtrack(g.name); if (!id) { ytMusicStop(); return { ok: false, reason: 'none' }; }
  ytmFor = g.id;
  if (!ytm || ytm.isDestroyed()) ytm = new BrowserWindow({ show: false, width: 640, height: 360, webPreferences: { partition: 'persist:youtube', backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' } });
  ytBlockAds(ytm.webContents.session);
  // silent until the real song is playing, so an advert is never heard
  ytm.webContents.setAudioMuted(true);
  await ytm.loadURL(`https://www.youtube.com/watch?v=${id}`).catch(() => {});
  const v = Math.max(0, Math.min(1, +vol || 0.5));
  ytm.webContents.executeJavaScript(`(function f(n){const v=document.querySelector('video');if(!v){if(n<40)setTimeout(()=>f(n+1),250);return;}v.loop=true;v.volume=${v};v.play().catch(()=>{});
    clearInterval(window.__aeroAd); window.__aeroAd=setInterval(()=>{const p=document.querySelector('#movie_player');const ad=!!(p&&(p.classList.contains('ad-showing')||p.classList.contains('ad-interrupting')));const vv=document.querySelector('video');
      if(ad){ if(vv){vv.muted=true; if(isFinite(vv.duration)&&vv.duration>0) vv.currentTime=vv.duration;} document.querySelectorAll('.ytp-skip-ad-button,.ytp-ad-skip-button,.ytp-ad-skip-button-modern,.ytp-ad-overlay-close-button').forEach(b=>b.click()); }
      else if(vv&&vv.muted){vv.muted=false;} window.__aeroAdNow=ad;},250);})(0)`).catch(() => {});
  // let the sound through once the soundtrack itself (not an advert) is playing
  const forId = g.id; let tries = 0;
  const unmute = async () => {
    if (ytmFor !== forId || !ytm || ytm.isDestroyed()) return;
    const st = await ytm.webContents.executeJavaScript(`(()=>{const v=document.querySelector('video');return {ad:!!window.__aeroAdNow, playing: !!(v&&!v.paused&&v.currentTime>0.3)}})()`).catch(() => null);
    if (st && st.playing && !st.ad) { ytm.webContents.setAudioMuted(false); return; }
    if (++tries < 60) setTimeout(unmute, 500);
  };
  setTimeout(unmute, 600);
  return { ok: true, id };
}
function ytMusicStop() { ytmFor = null; if (ytm && !ytm.isDestroyed()) { try { ytm.webContents.executeJavaScript("document.querySelectorAll('video').forEach(v=>v.pause())").catch(() => {}); ytm.loadURL('about:blank').catch(() => {}); } catch {} } }

/* ---------- Spotify soundtracks ---------- */
const spotifyApi = new feat.Spotify(require('electron').net, { get: () => cfg.spotifyTok || null, set: (t) => { cfg.spotifyTok = t; saveCfg(); } });

function aiContext() { return ai.context({ systems: allSystems(), library, cfg, downloads: app.getPath('downloads') }); }

/* ---------- achievement pop-ups (and capture notices): a small corner window over the game ---------- */
const achWatch = new x2.AchWatch(async (g) => {
  const net = require('electron').net;
  if (g.source === 'steam' && g.appid) return extras.achievements(net, steamPath, g.appid);
  if (g.source === 'rom' && cfg.raUser && cfg.raKey) return social.raProgress(net, cfg.raUser, cfg.raKey, g, path.join(app.getPath('userData'), 'info'));
  return null;
}, (g, a, r) => achPopup({ title: a.name, sub: a.desc, icon: a.icon, game: g.name, count: `${r.done}/${r.total}`, kind: 'ach' }));
let popWins = [];
function achPopup(d) {
  try {
    const { screen } = require('electron');
    const wa = screen.getPrimaryDisplay().workArea; const W = 420, H = 104;
    const slot = popWins.filter((w) => !w.isDestroyed()).length;
    const pw = new BrowserWindow({ width: W, height: H, x: wa.x + wa.width - W - 24, y: wa.y + wa.height - H - 24 - slot * (H + 12), frame: false, transparent: true, resizable: false, movable: false, focusable: false, skipTaskbar: true, alwaysOnTop: true, show: false, webPreferences: { contextIsolation: true, sandbox: true } });
    pw.setAlwaysOnTop(true, 'screen-saver'); pw.setIgnoreMouseEvents(true);
    pw.loadFile(path.join(__dirname, 'renderer', 'popup.html'), { query: { d: JSON.stringify({ ...d, theme: cfg.theme, pack: cfg.soundPack || '', vol: cfg.sounds === false ? 0 : (cfg.soundVolume ?? 0.8) }) } });
    pw.once('ready-to-show', () => pw.showInactive());
    popWins.push(pw);
    setTimeout(() => { try { pw.destroy(); } catch {} popWins = popWins.filter((w) => w !== pw); }, 7000);
  } catch {}
}

/* ---------- auto-updates ---------- */
let updInfo = null;
let finderRun = null;
async function updCheck(force) {
  if (process.env.LAUNCHER_MOCK) return null;
  // checked every time the launcher opens and every 3 hours while it's open (it used to wait 6 hours between
  // checks even across restarts, so a new version could take hours to show up)
  if (!force && cfg.autoUpdate === false) return updInfo;
  const r = await x2.checkUpdate(require('electron').net, app.getVersion());
  if (!r || !r.ok) return updInfo; // offline: try again next time
  updInfo = r; cfg.updCheckedT = Date.now(); saveCfg();
  if (updInfo && updInfo.newer && win && !win.isDestroyed()) win.webContents.send('update', updInfo);
  return updInfo;
}

/* ---------- profiles ---------- */
function setProfile(id) {
  if (!feat.switchProfile(cfg, id)) return false;
  saveCfg();
  if (win && !win.isDestroyed()) win.webContents.send('library-changed', { ...stateForRenderer(), added: [], removed: 0, profile: true });
  return true;
}

// Close the emulator(s) the launcher started. Asked politely first so the emulator can save, then forced if it won't close.
function closeRunningEmulators() {
  const ids = playtime.active().map((a) => a.id);
  for (const id of ids) {
    const g = library.find((x) => x.id === id); const pid = (playtime.sessions.get(id) || {}).watch?.pid;
    if (!g || g.source !== 'rom' || !pid) continue;
    if (process.platform === 'win32') {
      execFileQuiet('taskkill.exe', ['/PID', String(pid), '/T']);
      setTimeout(() => { try { process.kill(pid, 0); execFileQuiet('taskkill.exe', ['/PID', String(pid), '/T', '/F']); } catch {} }, 4000);
    } else { try { process.kill(pid); } catch {} }
  }
}
function execFileQuiet(exe, args) { try { require('child_process').execFile(exe, args, { windowsHide: true, timeout: 8000 }, () => {}); } catch {} }
// PS / Xbox / Home button: bring Aero Launcher to the front on its home screen (the game keeps running)
let homeT = 0;
function homePressed(force) {
  if ((cfg.homeButton === false && !force) || !win || win.isDestroyed()) return;
  const now = Date.now(); if (now - homeT < 800) return; homeT = now;
  bringBackLauncher();
  win.webContents.send('go-home');
}
// touchpad mouse: on while no game is running (games get the touchpad to themselves)
function padFlags() {
  homebtn.setFlags(path.join(app.getPath('userData'), 'padflags.txt'), { mouse: cfg.padMouse !== false && !playtime.active().length, speed: Number(cfg.padMouseSpeed) || 1.6, close: cfg.padCloseAny !== false });
}
homebtn.onClose((name) => {
  homeT = 0; homePressed(true);
  try { if (win && !win.isDestroyed()) win.webContents.send('game-closed-pad', name); } catch {}
});
function syncHomeBtn() {
  padFlags();
  if ((cfg.homeButton !== false || cfg.padMouse !== false || cfg.padCloseAny !== false) && !process.env.LAUNCHER_MOCK) homebtn.start(homePressed); else homebtn.stop();
}
function bringBackLauncher() {
  if (!win || win.isDestroyed()) return;
  try { if (win.isMinimized()) win.restore(); win.show(); win.setAlwaysOnTop(true); win.focus(); win.moveTop(); setTimeout(() => { try { win.setAlwaysOnTop(false); } catch {} }, 600); } catch {}
}

const ds4 = () => more.ds4Info({ downloads: app.getPath('downloads') }, cfg.ds4Path);
function ds4Restore() {
  if (!ds4Temp) return; ds4Temp = false;
  const info = ds4(); const back = cfg.ds4Default || info.current;
  if (back) more.ds4Load(info, back, false).catch(() => {});
}

/* ---------- keep browsers small while a game runs ---------- */
let shrinkT = null;
function startBrowserShrink() {
  stopBrowserShrink();
  setTimeout(() => tools.shrinkBrowsers().catch(() => {}), 4000);
  // browsers creep back up, so trim them again every 2 minutes until you're back in the launcher
  shrinkT = setInterval(() => { if (win && !win.isDestroyed() && !win.isFocused()) tools.shrinkBrowsers().catch(() => {}); else stopBrowserShrink(); }, 120e3);
}
function stopBrowserShrink() { if (shrinkT) { clearInterval(shrinkT); shrinkT = null; } }

/* ---------- storage, mods, emulator updates, Eden ---------- */
let lastLeftovers = [];
function drivesList() {
  if (process.platform !== 'win32') return [];
  return 'CDEFGH'.split('').map((l) => l + ':\\').filter((d) => { try { return fs.existsSync(d); } catch { return false; } });
}
async function checkEmuUpdates(force) {
  const c = cfg.emuUpdates;
  if (!force && c && Date.now() - c.t < 20 * 3600e3) return c.list;
  if (process.env.LAUNCHER_MOCK) return (c && c.list) || [];
  const exes = Object.values(cfg.systems || {}).map((s) => s && s.emulator).filter(Boolean);
  const list = await more.emuUpdates(require('electron').net, exes).catch(() => null);
  if (!list) return (c && c.list) || [];
  cfg.emuUpdates = { t: Date.now(), list }; saveCfg();
  if (win && !win.isDestroyed()) win.webContents.send('emu-updates', list);
  return list;
}

/* ---------- phone remote ---------- */
const remote = new Remote({
  games: async () => libraryForRenderer().filter((g) => !g.hidden).sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0) || a.name.localeCompare(b.name))
    .map((g) => ({ id: g.id, name: g.name, sys: g.system === 'steam' ? 'Steam' : ((allSystems().find((s) => s.id === g.system) || {}).name || 'PC'), needsDownload: g.source === 'xbox' && !g.installed, resume: !!g.resume, cols: (cfg.collections || []).filter((c) => (c.games || []).includes(g.id)).map((c) => c.name) })),
  coverFile: async (id) => {
    const g = library.find((x) => x.id === id); if (!g) return null;
    const c = await covers.getCover(g, allSystems().find((s) => s.id === g.system), steamPath, (cfg.games[id] || {}).cover).catch(() => null);
    return c && c.file && fs.existsSync(c.file) ? c.file : null;
  },
  launch: async (id, opts) => { const r = await launch(id, opts || {}); if (win && !win.isDestroyed()) win.webContents.send('remote-launched', id); return r; },
  key: (k) => { if (!win || win.isDestroyed()) return; if (yt) return ytKey(k); win.webContents.send('remote-key', k); },
  ai: async (messages) => {
    if (!cfg.aiOn) return { ok: false, error: 'The AI helper is turned off on the laptop. Turn it on in Aero Launcher → Settings → Tools.' };
    return ai.chat(messages, aiContext());
  },
  status: async () => {
    const cut = extras.dayKey(Date.now() - 6 * 864e5);
    const week = Object.entries(cfg.playLog || {}).filter(([d]) => d >= cut).reduce((a, [, v]) => a + Object.values(v).reduce((x, y) => x + y, 0), 0);
    const g = await tools.gpuStats().catch(() => null);
    const sy = await tools.sysStats().catch(() => null);
    const wk = more.netWakeInfo();
    return { playing: playtime.active().filter((s) => s.seen).map((s) => ({ name: s.name, since: s.start })), week, gpu: g && g.ok ? { watts: g.watts, temp: g.temp, usage: g.usage, limit: g.limit } : null, cpu: sy ? { usage: sy.cpu, ramUsed: sy.ramUsed, ramTotal: sy.ramTotal } : null, wake: wk ? { mac: wk.mac, broadcast: wk.broadcast } : null };
  },
});
async function remoteInfo() {
  const i = remote.info();
  if (i.on) { try { i.qr = await require('qrcode').toDataURL(i.url, { margin: 1, width: 360, color: { dark: '#0d1117', light: '#ffffff' } }); } catch {} }
  return i;
}

/* ---------- playtime, save backups, Discord ---------- */
const discord = new extras.DiscordRpc();
const playtime = new extras.Playtime((g, secs, seen) => {
  // closed within 30 seconds of starting: probably crashed, so offer help
  if (seen && secs < 30 && cfg.crashHelper !== false && launchStart[g.id] && Date.now() - launchStart[g.id] < 4 * 60e3 && win && !win.isDestroyed()) {
    const s = allSystems().find((x) => x.id === g.system) || {};
    const per = cfg.games[g.id] || {};
    try { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } catch {}
    win.webContents.send('crashed', { id: g.id, name: g.name, log: g.source === 'rom' ? more.emuLog(g.system, per.emuOverride || s.emulator, app.getPath('documents')) : null, custom: !!(per.padProfile || per.screenMode || per.launchArgs) });
  }
  tools.resetScreenMode().catch(() => {});
  extras.recordPlay(cfg, g.id, secs);
  try {
    if (g.source === 'rom' && more.resumeSupported(g.system)) {
      const s = allSystems().find((x) => x.id === g.system) || {};
      const emu = (cfg.games[g.id] || {}).emuOverride || s.emulator;
      const st = more.newestState(g.system, emu, g.path, launchStart[g.id] || (Date.now() - secs * 1000 - 60e3), app.getPath('documents'));
      if (st) (cfg.games[g.id] = cfg.games[g.id] || {}).resume = { file: st.file, t: st.t };
    }
  } catch {}
  saveCfg();
  discord.set(null);
  achWatch.stop(game.id);
  if (!playtime.active().length || (cfg.captureOn === false && !playtime.active().some((a) => (library.find((x) => x.id === a.id) || {}).source === 'rom'))) padcombo.stop();
  // back to the launcher when the game closes (not when another game is still running)
  if (seen && cfg.backToLauncher !== false && !playtime.active().some((a) => a.seen)) bringBackLauncher();
  if (win && !win.isDestroyed()) win.webContents.send('played', { id: g.id, secs, playtime: (cfg.games[g.id] || {}).playtime || 0, playLog: cfg.playLog, resume: (cfg.games[g.id] || {}).resume || null });
  if (cfg.saveAuto !== false) backupSaves(g.system).catch(() => {});
});
const saveDest = () => cfg.saveDir || path.join(app.getPath('documents'), 'Aero Launcher Save Backups');
let backingUp = false;
async function backupSaves(system, force, onlyId) {
  if (backingUp) return [];
  backingUp = true;
  const out = [];
  try {
    const sources = extras.saveSources(cfg, allSystems(), app.getPath('documents')).filter((s) => (!system || s.systems.includes(system)) && (!onlyId || s.id === onlyId));
    cfg.saveSigs = cfg.saveSigs || {};
    for (const s of sources) out.push(await extras.backupSource(s, saveDest(), cfg.saveKeep || 10, !!force, cfg.saveSigs));
    cfg.lastSaveBackup = Date.now(); saveCfg();
  } finally { backingUp = false; }
  return out;
}

/* ---------- Spotify app control (Windows) ----------
   One hidden PowerShell helper reads the Spotify window title (that's the song that's playing)
   and sends play/pause/next/previous to the Spotify window, or as media keys if the window is hidden. */
const SPOTIFY_PS = `
$ErrorActionPreference = 'SilentlyContinue'
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class AeroSp {
  [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte sc, uint f, UIntPtr e);
}
'@
$codes = @{ playpause = @(14, 0xB3); next = @(11, 0xB0); prev = @(12, 0xB1) }
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($line -eq $null) { break }
  $procs = @(Get-Process Spotify -ErrorAction SilentlyContinue)
  $p = $procs | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
  if ($line -eq 'title') {
    if ($p) { [Console]::Out.WriteLine('T|' + $p.MainWindowTitle) }
    elseif ($procs.Count -gt 0) { [Console]::Out.WriteLine('T|~hidden') }
    else { [Console]::Out.WriteLine('T|~off') }
  } else {
    $c = $codes[$line]
    if ($c) {
      if ($p) { [void][AeroSp]::SendMessage($p.MainWindowHandle, 0x319, [IntPtr]::Zero, [IntPtr]([int]$c[0] -shl 16)) }
      else { [AeroSp]::keybd_event([byte]$c[1], 0, 0, [UIntPtr]::Zero); [AeroSp]::keybd_event([byte]$c[1], 0, 2, [UIntPtr]::Zero) }
    }
    [Console]::Out.WriteLine('OK')
  }
  [Console]::Out.Flush()
}
`;
let spProc = null, spBuf = '', spQueue = [];
function spEnsure() {
  if (process.platform !== 'win32') return null;
  if (spProc && !spProc.killed && spProc.exitCode == null) return spProc;
  try {
    spProc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(SPOTIFY_PS, 'utf16le').toString('base64')], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
  } catch { spProc = null; return null; }
  spBuf = ''; spQueue = [];
  spProc.stdout.setEncoding('utf8');
  spProc.stdout.on('data', (d) => {
    spBuf += d;
    let i;
    while ((i = spBuf.indexOf('\n')) >= 0) { const line = spBuf.slice(0, i).replace(/\r$/, ''); spBuf = spBuf.slice(i + 1); const r = spQueue.shift(); r && r(line); }
  });
  spProc.on('exit', () => { spQueue.splice(0).forEach((r) => r(null)); spProc = null; });
  return spProc;
}
function spotify(cmd) {
  return new Promise((resolve) => {
    const p = spEnsure();
    if (!p) return resolve(null);
    const t = setTimeout(() => resolve(null), 4000);
    spQueue.push((line) => { clearTimeout(t); resolve(line); });
    try { p.stdin.write(cmd + '\n'); } catch { clearTimeout(t); resolve(null); }
  });
}
async function spotifyStatus() {
  const line = await spotify('title');
  if (line == null) return { state: 'unavailable' };
  const t = line.replace(/^T\|/, '');
  if (t === '~off') return { state: 'closed' };
  if (t === '~hidden') return { state: 'hidden' };
  const i = t.indexOf(' - ');
  if (i > 0) return { state: 'playing', artist: t.slice(0, i), song: t.slice(i + 3) };
  if (/^advertisement$/i.test(t)) return { state: 'playing', song: 'Advert', artist: 'Spotify' };
  return { state: 'paused' };
}
// Desktop shortcut with the blue "A" icon (made once; can be made again from Settings -> General)
function makeDesktopShortcut(force) {
  if (process.platform !== 'win32' || !app.isPackaged) return false;
  try {
    const ico = path.join(app.getPath('userData'), 'Aero Launcher.ico');
    fs.copyFileSync(path.join(__dirname, '..', 'build', 'aero.ico'), ico);
    const desk = app.getPath('desktop');
    const target = process.execPath;
    if (!force && cfg.desktopShortcutDone) return true;
    // swap any old shortcut on the desktop that opens this launcher for the new one
    for (const f of fs.readdirSync(desk)) {
      if (!/\.lnk$/i.test(f) || /^aero launcher\.lnk$/i.test(f)) continue;
      try { const l = shell.readShortcutLink(path.join(desk, f)); if (l.target && path.resolve(l.target).toLowerCase() === path.resolve(target).toLowerCase()) fs.unlinkSync(path.join(desk, f)); } catch {}
    }
    const ok = shell.writeShortcutLink(path.join(desk, 'Aero Launcher.lnk'), fs.existsSync(path.join(desk, 'Aero Launcher.lnk')) ? 'replace' : 'create',
      { target, cwd: path.dirname(target), icon: ico, iconIndex: 0, description: 'Aero Launcher', appUserModelId: 'Aero Launcher' });
    cfg.desktopShortcutDone = true; saveCfg();
    return ok;
  } catch { return false; }
}
// Start menu shortcut, so Aero Launcher shows up when you type its name in the Windows search bar.
// Checked every time it opens: it's put back if it's missing or still points at an old copy of the launcher.
/* On laptops with two graphics chips, run the launcher on the power-saving one (Windows' own per-app graphics
   setting), so the main graphics card is completely free for games and the battery lasts longer. A menu barely needs
   any power. Takes effect from the next time Aero Launcher opens. Turn off in Settings → Tools. */
function closeOldCopies() {
  if (process.platform !== 'win32' || process.env.LAUNCHER_MOCK) return;
  const exe = path.basename(process.execPath).replace(/'/g, "''");
  const script = `$me=${process.pid}; Get-CimInstance Win32_Process -Filter "Name='${exe}'" | Where-Object { $_.ProcessId -ne $me -and $_.ParentProcessId -ne $me -and ([string]$_.CommandLine) -notmatch '--type=' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`;
  execFileQuiet('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script]);
}
function setLauncherGpu() {
  if (process.platform !== 'win32' || process.env.LAUNCHER_MOCK) return;
  const key = 'HKCU\\Software\\Microsoft\\DirectX\\UserGpuPreferences', exe = process.execPath;
  if (cfg.launcherLowGpu === false) execFileQuiet('reg.exe', ['delete', key, '/v', exe, '/f']);
  else execFileQuiet('reg.exe', ['add', key, '/v', exe, '/t', 'REG_SZ', '/d', 'GpuPreference=1;', '/f']);
}
function makeStartMenuShortcut() {
  if (process.platform !== 'win32' || !app.isPackaged || cfg.startMenuShortcut === false) return false;
  try {
    const ico = path.join(app.getPath('userData'), 'Aero Launcher.ico');
    if (!fs.existsSync(ico)) fs.copyFileSync(path.join(__dirname, '..', 'build', 'aero.ico'), ico);
    const dir = path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs');
    fs.mkdirSync(dir, { recursive: true });
    const lnk = path.join(dir, 'Aero Launcher.lnk'), target = process.execPath;
    let ok = false; try { const l = shell.readShortcutLink(lnk); ok = l.target && path.resolve(l.target).toLowerCase() === path.resolve(target).toLowerCase(); } catch {}
    if (ok) return true;
    return shell.writeShortcutLink(lnk, fs.existsSync(lnk) ? 'replace' : 'create', { target, cwd: path.dirname(target), icon: ico, iconIndex: 0, description: 'Aero Launcher: all your games in one place', appUserModelId: 'Aero Launcher' });
  } catch { return false; }
}
function applyLoginItem() {
  try { if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: !!cfg.startWithWindows }); } catch {}
}

/* ---------- YouTube inside the launcher ---------- */
const YT_TV_UA = 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) Version/6.0 TV Safari/537.36';
const YT_BAR = 44;
let yt = null;
function layoutYt() { if (!yt || !win) return; const [w, h] = win.getContentSize(); yt.setBounds({ x: 0, y: YT_BAR, width: w, height: Math.max(0, h - YT_BAR) }); }
function openYouTube() {
  if (!win) return false;
  if (yt) { yt.webContents.focus(); return true; }
  const tv = cfg.ytMode !== 'web';
  yt = new WebContentsView({ webPreferences: { partition: 'persist:youtube', preload: path.join(__dirname, 'yt-preload.js'), contextIsolation: true, sandbox: false } });
  ytBlockAds(yt.webContents.session);
  if (tv) yt.webContents.setUserAgent(YT_TV_UA);
  yt.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\/(accounts\.google|www\.youtube|youtube|m\.youtube)\./.test(url)) yt.webContents.loadURL(url); return { action: 'deny' }; });
  yt.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && (i.key === 'F10' || (i.control && i.key.toLowerCase() === 'w'))) { e.preventDefault(); closeYouTube(); } });
  win.contentView.addChildView(yt);
  layoutYt();
  yt.webContents.loadURL(tv ? 'https://www.youtube.com/tv' : 'https://www.youtube.com/');
  yt.webContents.focus();
  win.webContents.send('yt-state', { open: true, tv });
  return true;
}
function closeYouTube() {
  if (!yt) return;
  const v = yt; yt = null;
  try { win.contentView.removeChildView(v); } catch {}
  try { v.webContents.close(); } catch {}
  win.webContents.send('yt-state', { open: false });
  win.webContents.focus();
}
const YT_KEYS = { up: 'Up', down: 'Down', left: 'Left', right: 'Right', a: 'Return', b: 'Escape', x: 'MediaPlayPause', y: 'S', lb: 'MediaPreviousTrack', rb: 'MediaNextTrack' };
function ytKey(btn) {
  if (!yt) return;
  if (btn === 'start') return closeYouTube();
  if (btn === 'view') return win.setFullScreen(!win.isFullScreen());
  const k = YT_KEYS[btn]; if (!k) return;
  yt.webContents.sendInputEvent({ type: 'keyDown', keyCode: k });
  if (k.length === 1) yt.webContents.sendInputEvent({ type: 'char', keyCode: k.toLowerCase() });
  yt.webContents.sendInputEvent({ type: 'keyUp', keyCode: k });
}

function allowControllerHid(ses) {
  const ok = (d) => d && [0x054c, 0x057e, 0x2dc8, 0x045e].includes(d.vendorId);
  ses.setPermissionCheckHandler((wc, perm) => perm === 'hid' ? true : true);
  ses.setDevicePermissionHandler((d) => d.deviceType === 'hid' && ok(d.device));
  ses.on('select-hid-device', (e, details, cb) => { e.preventDefault(); const d = details.deviceList.find(ok); cb(d ? d.deviceId : ''); });
}
function createWindow() {
  try { allowControllerHid(require('electron').session.defaultSession); } catch {}
  win = new BrowserWindow({
    width: 1440, height: 810, minWidth: 960, minHeight: 540, frame: false, backgroundColor: '#7cc312', show: false, title: 'Aero Launcher',
    fullscreen: !!cfg.startFullscreen, icon: path.join(__dirname, '..', 'build', process.platform === 'win32' ? 'aero.ico' : 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: false },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => win.show());
  win.on('resize', layoutYt);
  win.on('enter-full-screen', () => setTimeout(layoutYt, 50)); win.on('leave-full-screen', () => setTimeout(layoutYt, 50));
  // back from a game: put the normal power mode back
  win.on('focus', () => { if (Date.now() - (cfg.updCheckedT || 0) > 30 * 60e3) updCheck().catch(() => {}); stopBrowserShrink(); ds4Restore(); tools.resetScreenMode().catch(() => {}); tools.boostOff().catch(() => {}); tools.restorePriority().catch(() => {}); });
  // pause the launcher's own animations and video while it's in the background
  win.on('blur', () => win.webContents.send('app-visible', false)); win.on('focus', () => win.webContents.send('app-visible', true));
  if (process.env.LAUNCHER_SHOT) {
    const steps = JSON.parse(process.env.LAUNCHER_STEPS || '[]');
    win.webContents.once('did-finish-load', async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      await wait(1500);
      let n = 0;
      for (const st of steps) {
        if (st.size) { win.unmaximize(); win.setFullScreen(false); win.setContentSize(st.size[0], st.size[1]); await wait(400); }
        if (st.js) await win.webContents.executeJavaScript(st.js).catch((e) => console.log('JSERR', e.message));
        await wait(st.wait || 900);
        if (st.shot) { const img = await win.webContents.capturePage(); fs.writeFileSync(process.env.LAUNCHER_SHOT + '_' + (n++) + '.png', img.toPNG()); }
      }
      app.quit();
    });
    win.webContents.on('console-message', (e, l, m) => console.log('CONSOLE', m));
  }
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
}

app.whenReady().then(async () => {
  setTimeout(makeStartMenuShortcut, 4000);
  setTimeout(setLauncherGpu, 5000);
  // older versions of Aero Launcher (before only one copy could run) can still be running hidden with old settings,
  // saving them over yours now and then: close any such copy (only main launcher processes, never this one's helpers)
  setTimeout(closeOldCopies, 1500);
  // a half-finished update from before (the old copy was still open): clear it so the next update starts clean
  setTimeout(() => { try { const ofs = require('original-fs'); const u = app.getAppPath() + '.update'; if (ofs.existsSync(u) && Date.now() - ofs.statSync(u).mtimeMs > 120e3) ofs.unlinkSync(u); } catch {} }, 8000);
  // update check doesn't wait for the game scan, so a slow scan can't hold it up
  setTimeout(() => updCheck().catch(() => {}), 20000); setInterval(() => updCheck().catch(() => {}), 3 * 3600e3);
  cfgFile = path.join(app.getPath('userData'), 'config.json');
  loadCfg();
  covers.init(app.getPath('userData'));
  const scanP = scanAll();
  if (process.platform === 'darwin') { try { app.dock && app.dock.setIcon(path.join(__dirname, '..', 'build', 'icon.png')); } catch {} }
  scanP.then(() => { watchDownloads(); setTimeout(() => autoMusic().catch(() => {}), 20000); setTimeout(virusTick, 120000); }).catch(() => {});

  ipcMain.handle('get-state', async () => { await scanP; return { ...stateForRenderer(), mock: !!process.env.LAUNCHER_MOCK }; });
  ipcMain.handle('rescan', async () => { covers.clearMisses(); emuCache = null; await scanAll(); lastScan = Date.now(); setupWatchers(); return stateForRenderer(); });
  ipcMain.handle('check-new', async () => { if (Date.now() - lastScan > 60e3) rescanAndNotify('focus'); return true; });
  ipcMain.handle('save-config', async (_, patch) => { Object.assign(cfg, patch); saveCfg(); if ('launcherLowGpu' in patch) setLauncherGpu(); if ('homeButton' in patch || 'padCloseAny' in patch || 'padMouse' in patch || 'padMouseSpeed' in patch) syncHomeBtn(); if ('virusOn' in patch || 'virusDownloads' in patch) { try { dlWatch && dlWatch.close(); } catch {} dlWatch = null; watchDownloads(); } if ('musicMatchLocal' in patch || 'musicSteamOst' in patch || 'musicDirs' in patch) autoMusic().catch(() => {}); return true; });
  ipcMain.handle('set-game', async (_, id, patch) => {
    const st = (cfg.games[id] = Object.assign(cfg.games[id] || {}, patch));
    for (const k of Object.keys(st)) if (st[k] == null || st[k] === false) delete st[k];
    saveCfg(); return true;
  });
  ipcMain.handle('get-cover', async (_, id) => {
    if (process.env.LAUNCHER_MOCK) return process.env.MOCK_COVER ? { url: pathToFileURL(process.env.MOCK_COVER).href, wide: /wide/.test(id), square: false, src: 'scan' } : null;
    const g = library.find((x) => x.id === id);
    if (!g) return null;
    const sys = allSystems().find((s) => s.id === g.system);
    const c = await covers.getCover(g, sys, steamPath, (cfg.games[id] || {}).cover);
    if (c && c.src === 'custom' && !c.wide) {
      try { const sz = nativeImage.createFromPath(c.file).getSize(); if (sz.width && sz.width / sz.height > 1.25) c.wide = true; else if (sz.width && sz.width / sz.height > 0.85) c.square = true; } catch {}
    }
    return c ? { url: pathToFileURL(c.file).href + '?v=' + (fs.statSync(c.file).mtimeMs | 0), wide: !!c.wide, square: !!c.square, src: c.src || 'icon' } : null;
  });
  ipcMain.handle('launch', (_, id, opts) => launch(id, opts || {}));
  ipcMain.handle('pick', async (_, kind, title) => {
    const opts = { title: title || 'Choose', properties: [kind === 'folder' ? 'openDirectory' : 'openFile'] };
    if (kind === 'exe') opts.filters = [{ name: 'Programs', extensions: ['exe', 'bat', 'cmd', 'lnk', 'url'] }, { name: 'All files', extensions: ['*'] }];
    if (kind === 'image') opts.filters = [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }];
    if (kind === 'media') opts.filters = [{ name: 'Photos & videos', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'mp4', 'webm', 'mov', 'm4v', 'mkv', 'ogv'] }];
    if (kind === 'audio-multi') { opts.properties = ['openFile', 'multiSelections']; opts.filters = [{ name: 'Music', extensions: ['mp3', 'ogg', 'wav', 'm4a', 'flac', 'opus', 'aac'] }]; }
    if (kind === 'layout') opts.filters = [{ name: 'Aero layout', extensions: ['aerolayout'] }];
    if (kind === 'audio') opts.filters = [{ name: 'Music', extensions: ['mp3', 'ogg', 'wav', 'm4a', 'flac', 'opus', 'aac'] }];
    const r = await dialog.showOpenDialog(win, opts);
    if (r.canceled || !r.filePaths[0]) return null;
    if (kind === 'audio-multi') return { paths: r.filePaths };
    return { path: r.filePaths[0], url: pathToFileURL(r.filePaths[0]).href };
  });
  ipcMain.handle('spotify', async (_, cmd) => {
    if (cmd === 'status') return spotifyStatus();
    if (cmd === 'open') { shell.openExternal('spotify:').catch(() => {}); return true; }
    if (['playpause', 'next', 'prev'].includes(cmd)) return (await spotify(cmd)) != null;
    return null;
  });
  ipcMain.handle('list-dir', async (_, dir) => {
    if (!dir) {
      const places = [['Desktop', 'desktop'], ['Downloads', 'downloads'], ['Music', 'music'], ['Videos', 'videos'], ['Pictures', 'pictures'], ['Documents', 'documents'], ['Home folder', 'home']]
        .map(([name, k]) => { try { return { name, path: app.getPath(k), dir: true, place: true }; } catch { return null; } }).filter((x) => x && fs.existsSync(x.path));
      const drives = [];
      if (process.platform === 'win32') for (const l of 'CDEFGHIJKLMNOPQRSTUVWXYZ') { const d = l + ':\\'; try { if (fs.existsSync(d)) drives.push({ name: 'Drive ' + l + ':', path: d, dir: true, drive: true }); } catch {} }
      else drives.push({ name: 'Computer', path: '/', dir: true, drive: true });
      return { dir: null, parent: null, entries: [...places, ...drives] };
    }
    let list = [];
    try { list = await fs.promises.readdir(dir, { withFileTypes: true }); } catch { return { dir, parent: path.dirname(dir) !== dir ? path.dirname(dir) : null, entries: [], error: true }; }
    const entries = list.filter((d) => !d.name.startsWith('.') && !/^(\$|desktop\.ini$|thumbs\.db$|ntuser)/i.test(d.name))
      .map((d) => { let isDir = d.isDirectory(); if (d.isSymbolicLink()) { try { isDir = fs.statSync(path.join(dir, d.name)).isDirectory(); } catch {} } return { name: d.name, path: path.join(dir, d.name), dir: isDir }; })
      .sort((a, b) => (b.dir - a.dir) || a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
    const parent = path.dirname(dir);
    return { dir, parent: parent !== dir ? parent : null, entries };
  });
  ipcMain.handle('tools', async (_, cmd, arg) => {
    switch (cmd) {
      case 'gpu': return tools.gpuStats();
      case 'sys': return tools.sysStats();
      case 'junk-scan': return tools.junkScan(app.getPath('userData'), false);
      case 'junk-clean': return tools.junkScan(app.getPath('userData'), true);
      case 'heavy': return tools.heavyApps();
      case 'close-app': return tools.closeApp(String(arg || ''));
      case 'busy': return tools.busyApps();
      case 'free-up': return tools.freeUp();
      case 'restore': return tools.restorePriority();
      case 'boost-test': { const ok = await tools.boostOn(); setTimeout(() => tools.boostOff(), 8000); return ok; }
      case 'yt-open': return openYouTube();
      case 'yt-close': closeYouTube(); return true;
      case 'yt-key': ytKey(arg); return true;
    }
    return null;
  });
  ipcMain.on('yt-pad', (_, btn) => ytKey(btn));
  ipcMain.handle('extras', async (_, cmd, a) => {
    switch (cmd) {
      case 'ra': { const g = library.find((x) => x.id === a); return g ? social.raProgress(require('electron').net, cfg.raUser, cfg.raKey, g, path.join(app.getPath('userData'), 'info')) : null; }
      case 'ra-recent': return social.raRecent(require('electron').net, cfg.raUser, cfg.raKey);
      case 'news': {
        const deals = await social.steamDeals(require('electron').net).catch(() => []);
        const cut = Date.now() - 21 * 864e5;
        const gp = xboxCache.filter((g) => g.gamePass && (cfg.gpSeen || {})[g.storeId] > cut).slice(0, 8).map((g) => ({ name: g.name, img: g.coverUrl ? g.coverUrl + '?w=300' : '' }));
        return { deals, gp };
      }
      case 'remote': {
        if (a === 'on') { cfg.remoteOn = true; cfg.remotePin = cfg.remotePin || String(require('crypto').randomInt(100000, 999999)); saveCfg(); remote.start(cfg.remotePin); }
        else if (a === 'off') { cfg.remoteOn = false; saveCfg(); remote.stop(); }
        else if (a === 'newpin') { cfg.remotePin = String(require('crypto').randomInt(100000, 999999)); saveCfg(); if (cfg.remoteOn) remote.start(cfg.remotePin); }
        return remoteInfo();
      }
      case 'friends': return social.steamFriends(require('electron').net, extras.steamUser(steamPath), cfg.steamApiKey);
      case 'shots': {
        const list = await social.screenshots({ steamPath, library, systems: allSystems(), videos: app.getPath('videos'), documents: app.getPath('documents') });
        return list.map((s) => ({ ...s, url: pathToFileURL(s.path).href }));
      }
      case 'show-file': if (a && fs.existsSync(a)) shell.showItemInFolder(a); return true;
      case 'xbox-refresh': await refreshXbox(); return true;
      case 'info': { const g = library.find((x) => x.id === a); return g ? extras.gameInfo(require('electron').net, path.join(app.getPath('userData'), 'info'), g) : null; }
      case 'ach': return extras.achievements(require('electron').net, steamPath, String(a));
      case 'saves': {
        const sources = extras.saveSources(cfg, allSystems(), app.getPath('documents'));
        return { dest: saveDest(), sources: sources.map((s) => ({ id: s.id, name: s.name, dirs: s.dirs })), backups: extras.listBackups(saveDest()), last: cfg.lastSaveBackup || 0 };
      }
      case 'backup': return backupSaves(null, true, a || null);
      case 'restore': {
        const sources = extras.saveSources(cfg, allSystems(), app.getPath('documents'));
        const r = await extras.restoreBackup(String(a), sources, saveDest(), cfg.saveKeep || 10, cfg.saveSigs || {}); saveCfg(); return r;
      }
      case 'open-saves': fs.mkdirSync(saveDest(), { recursive: true }); shell.openPath(saveDest()); return true;
      case 'discord': discord.connect(cfg.discordId); return true;
      case 'active': return playtime.active();
    }
    return null;
  });
  ipcMain.handle('feat', async (_, cmd, a, b) => {
    const net = require('electron').net;
    switch (cmd) {
      case 'deals': return feat.deals(net);
      case 'price': return feat.priceCheck(net, a);
      case 'search': return feat.storeSearch(net, a);
      case 'steam-featured': return feat.steamFeatured(net);
      case 'epic': return feat.epicFree(net);
      case 'gamepass': { try { return JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'gamepass.json'), 'utf8')); } catch { return []; } }
      case 'open': if (/^https:\/\//.test(a)) shell.openExternal(a); return true;
      case 'open-store': if (/^ms-windows-store:\/\/pdp\/\?productid=[A-Za-z0-9]+$/.test(a)) shell.openExternal(a); return true;
      case 'news': { const g = library.find((x) => x.id === a); return g && g.appid ? feat.steamNews(net, g.appid) : []; }
      case 'hltb': return feat.howLong(net, a);
      case 'trailer': { const g = library.find((x) => x.id === a); return g && g.appid ? feat.trailer(net, g.appid) : { url: null }; }
      case 'virus-file': return virusJob('file', a);
      case 'virus-quick': return virusJob('quick');
      case 'virus-full': return virusJob('full');
      case 'virus-status': return { scanner: feat.scanner(), busy: virusBusy, last: virusLast || (cfg.virusLog || [])[0] || null, log: cfg.virusLog || [], quickT: cfg.virusQuickT || 0, fullT: cfg.virusFullT || 0 };
      case 'music-match': return autoMusic();
      case 'sp-connect': { const ok = await spotifyApi.connect(shell); return ok; }
      case 'sp-disconnect': cfg.spotifyTok = null; saveCfg(); return true;
      case 'sp-status': return { connected: !!(cfg.spotifyTok && cfg.spotifyTok.refresh) };
      case 'sp-play': { if (!cfg.spotifyTok) return { ok: false, reason: 'off' }; const g = library.find((x) => x.id === a); return spotifyApi.play(g ? g.name : String(a)); }
      case 'sp-pause': return spotifyApi.pause();
      case 'yt-music': { const g = library.find((x) => x.id === a); return ytMusicPlay(g, b); }
      case 'yt-music-stop': ytMusicStop(); return true;
      case 'profile': return setProfile(a);
      case 'profile-delete': {
        const list = (cfg.profiles && cfg.profiles.length ? cfg.profiles : [{ id: 'main', name: cfg.profileName || 'Player 1' }]).slice();
        if (list.length < 2 || !list.some((x) => x.id === a)) return false;
        if ((cfg.activeProfile || 'main') === a) { const next = list.find((x) => x.id !== a); feat.switchProfile(cfg, next.id); }
        if (cfg.profileData) delete cfg.profileData[a];
        cfg.profiles = list.filter((x) => x.id !== a); saveCfg();
        if (win && !win.isDestroyed()) win.webContents.send('library-changed', { ...stateForRenderer(), added: [], removed: 0, profile: true });
        return { active: cfg.activeProfile || 'main', list: cfg.profiles };
      }
      case 'pad-log': { try { const f = path.join(app.getPath('userData'), 'padlog.txt'); let t = ''; try { t = fs.readFileSync(f, 'utf8'); } catch {} const lines = (t + new Date().toISOString() + ' ' + String(a).slice(0, 600) + '\n').split('\n').slice(-120); fs.writeFileSync(f, lines.join('\n')); } catch {} return true; }
      case 'popup': if (a && typeof a.title === 'string') achPopup({ kind: a.kind === 'warn' ? 'warn' : 'info', title: a.title.slice(0, 80), sub: String(a.sub || '').slice(0, 120) }); return true;
      case 'profiles': return { active: cfg.activeProfile || 'main', list: cfg.profiles || [{ id: 'main', name: cfg.profileName || 'Player 1' }] };
      case 'sunshine': { const p = [path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Sunshine', 'sunshine.exe')]; const exe = p.find((x) => fs.existsSync(x)); let inst = null; try { inst = fs.readdirSync(path.join(app.getPath('downloads'), 'Game Launcher')).find((f) => /^Sunshine.*\.msi$/i.test(f)); } catch {} return { installed: !!exe, installer: inst ? path.join(app.getPath('downloads'), 'Game Launcher', inst) : null }; }
      case 'sunshine-open': shell.openExternal('https://localhost:47990'); return true;
      case 'sunshine-install': if (a && /\.msi$/i.test(a) && fs.existsSync(a)) { shell.openPath(a); return true; } return false;
      case 'find-games': {
        if (finderRun) return { busy: true };
        finderRun = { stop: false };
        const run = finderRun;
        const known = library.map((g) => g.installDir || (g.target ? path.dirname(g.target) : '') || (g.path ? path.dirname(g.path) : '')).filter((d) => d && d.length > 3);
        (async () => {
          let r = null;
          try { r = await finder.findAll({ known, cancelled: () => run.stop, onProgress: (p) => { if (win && !win.isDestroyed()) win.webContents.send('finder', { ...p, running: true }); } }); } catch (e) { r = null; }
          const res = { running: false, done: true, romFolders: 0, romCount: 0, pc: 0, emulators: 0, cancelled: run.stop };
          if (r) {
            const af = new Set((cfg.autoFolders || []).map((d) => d.toLowerCase()));
            const covered = (d) => [...af].some((p) => d.toLowerCase() === p || d.toLowerCase().startsWith(p + path.sep));
            const sysDirs = allSystems().flatMap((s) => [s.romDir, s.extra]).filter(Boolean).map((d) => d.toLowerCase());
            const add = r.romDirs.filter((d) => !covered(d) && !sysDirs.some((p) => d.toLowerCase().startsWith(p)));
            cfg.autoFolders = [...(cfg.autoFolders || []), ...add];
            const haveT = new Set([...(cfg.customGames || []).map((g) => String(g.target).toLowerCase()), ...library.map((g) => String(g.target || '').toLowerCase())]);
            const names = new Set(library.map((g) => g.name.toLowerCase().replace(/[^a-z0-9]+/g, '')));
            const pcAdd = r.pcGames.filter((g) => !haveT.has(g.target.toLowerCase()) && !names.has(g.name.toLowerCase().replace(/[^a-z0-9]+/g, '')));
            for (const g of pcAdd) cfg.customGames.push({ id: 'found' + crypto.createHash('md5').update(g.target.toLowerCase()).digest('hex').slice(0, 10), name: g.name, target: g.target, args: '', cwd: path.dirname(g.target), found: true });
            let emus = 0;
            for (const [id, exe] of Object.entries(r.emulators)) { const cur = (cfg.systems[id] = cfg.systems[id] || {}); if (!cur.emulator || !fs.existsSync(cur.emulator)) { cur.emulator = exe; emus++; } }
            saveCfg();
            Object.assign(res, { romFolders: add.length, romCount: r.romCount, pc: pcAdd.length, emulators: emus, dirs: r.dirs });
            await rescanAndNotify('finder', true);
            if (win && !win.isDestroyed()) win.webContents.send('library-changed', { ...stateForRenderer(), added: [], removed: 0 });
          }
          finderRun = null;
          if (win && !win.isDestroyed()) win.webContents.send('finder', res);
        })();
        return { started: true };
      }
      case 'find-games-stop': if (finderRun) finderRun.stop = true; return true;
      case 'upd-check': return updCheck(true);
      case 'upd-download': { const info = updInfo || await updCheck(true); if (!info || !info.newer) return { ok: false, error: 'You’re already on the newest version.' }; return x2.downloadUpdate(require('electron').net, info, app.getAppPath(), (p) => { if (win && !win.isDestroyed()) win.webContents.send('update-progress', p); }); }
      case 'upd-restart': if (fs.existsSync(app.getAppPath() + '.update')) { x2.applyUpdateAndRestart(app, app.getAppPath()); return true; } return false;
      case 'version': return app.getVersion();
      case 'layout-export': { const r = await dialog.showSaveDialog(win, { title: 'Save your layout', defaultPath: path.join(app.getPath('documents'), (String(a.name || 'My layout').replace(/[^\w .-]/g, '') || 'My layout') + '.aerolayout'), filters: [{ name: 'Aero layout', extensions: ['aerolayout'] }] }); if (r.canceled || !r.filePath) return false; fs.writeFileSync(r.filePath, JSON.stringify(a, null, 1)); return r.filePath; }
      case 'layout-read': { try { const t = fs.readFileSync(a, 'utf8'); if (t.length > 25e6) return null; return JSON.parse(t); } catch { return null; } }
      case 'file-data': { try { if (/^file:/.test(a)) a = require('url').fileURLToPath(String(a).split('?')[0]); const st = fs.statSync(a); if (st.size > 8e6) return null; const ext = path.extname(a).slice(1).toLowerCase(); const mime = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav' }[ext]; if (!mime) return null; return `data:${mime};base64,` + fs.readFileSync(a).toString('base64'); } catch { return null; } }
      case 'save-data-file': { try { const m = String(a).match(/^data:([\w/+-]+);base64,(.+)$/); if (!m) return null; const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'audio/mpeg': 'mp3', 'audio/ogg': 'ogg', 'audio/wav': 'wav' }[m[1]]; if (!ext) return null; const dir = path.join(app.getPath('userData'), 'imported'); fs.mkdirSync(dir, { recursive: true }); const f = path.join(dir, crypto.randomBytes(6).toString('hex') + '.' + ext); fs.writeFileSync(f, Buffer.from(m[2], 'base64')); return { path: f, url: require('url').pathToFileURL(f).href }; } catch { return null; } }
      case 'ai-status': return { on: !!cfg.aiOn, ...(await ai.status()) };
      case 'ai-pull': return ai.pull((p) => { if (win && !win.isDestroyed()) win.webContents.send('ai-progress', p); });
      case 'ai-chat': { if (!cfg.aiOn) return { ok: false, error: 'Turn the AI helper on first.' }; return ai.chat(a || [], aiContext(), (t) => { if (win && !win.isDestroyed()) win.webContents.send('ai-token', t); }); }
      case 'ai-open-download': shell.openExternal('https://ollama.com/download'); return true;
      case 'rescan-emus': { await scanAll(); return stateForRenderer(); }
      case 'cloud-dirs': {
        const out = []; const home = app.getPath('home');
        const od = process.env.OneDrive || process.env.OneDriveConsumer || path.join(home, 'OneDrive');
        if (od && fs.existsSync(od)) out.push({ name: 'OneDrive', path: path.join(od, 'Aero Launcher Save Backups') });
        for (const g of [path.join(home, 'Google Drive', 'My Drive'), path.join(home, 'My Drive'), ...'GHIJKLMNOPQRSTUVWXYZ'.split('').map((l) => l + ':\\My Drive')]) { try { if (fs.existsSync(g)) { out.push({ name: 'Google Drive', path: path.join(g, 'Aero Launcher Save Backups') }); break; } } catch {} }
        return out;
      }
    }
    return null;
  });
  ipcMain.handle('more', async (_, cmd, a) => {
    const paths = { desktop: app.getPath('desktop'), downloads: app.getPath('downloads'), documents: app.getPath('documents') };
    switch (cmd) {
      case 'mods': {
        const g = library.find((x) => x.id === a); if (!g) return [];
        return more.modActions({ ...g, ...(cfg.games[a] || {}) }, paths);
      }
      case 'mod-run': {
        const g = library.find((x) => x.id === a.id); if (!g) return false;
        const act = more.modActions({ ...g, ...(cfg.games[a.id] || {}) }, paths).find((x) => x.target === a.target);
        if (!act) return false;
        if (act.kind === 'url') { await shell.openExternal(act.target); return true; }
        if (act.kind === 'folder') { try { fs.mkdirSync(act.target, { recursive: true }); } catch {} return !(await shell.openPath(act.target)); }
        const r = await runExe(act.target, [], path.dirname(act.target));
        if (r.ok && cfg.minimizeOnLaunch && win) setTimeout(() => win.minimize(), 800);
        return r.ok;
      }
      case 'storage': {
        const s = await tools.sysStats();
        lastLeftovers = process.env.LAUNCHER_MOCK ? JSON.parse(process.env.LAUNCHER_MOCK_LEFT || '[]') : await more.findLeftovers({ downloads: paths.downloads, drives: drivesList(), libraryNames: library.map((g) => g.name), pcFolders: pcFolders(), ignore: cfg.leftoverIgnore });
        return { disks: s.disks, leftovers: lastLeftovers, pcFolders: pcFolders() };
      }
      case 'leftover-delete': {
        const it = lastLeftovers.find((x) => x.path === a);
        if (!it || !fs.existsSync(it.path)) return { ok: false, error: 'Already gone' };
        try { await shell.trashItem(it.path); lastLeftovers = lastLeftovers.filter((x) => x !== it); return { ok: true, size: it.size }; } catch (e) { return { ok: false, error: e.message }; }
      }
      case 'leftover-keep': {
        cfg.leftoverIgnore = [...new Set([...(cfg.leftoverIgnore || []), a])]; saveCfg();
        lastLeftovers = lastLeftovers.filter((x) => x.path !== a); return true;
      }
      case 'leftover-show': if (lastLeftovers.some((x) => x.path === a)) shell.showItemInFolder(a); return true;
      case 'emu-updates': return checkEmuUpdates(!!a);
      case 'wake-info': return { net: process.env.LAUNCHER_MOCK ? { mac: 'A4:C3:F0:12:34:56', broadcast: '192.168.1.255', ip: '192.168.1.20', adapter: 'Wi-Fi' } : more.netWakeInfo(), status: process.env.LAUNCHER_MOCK ? { armed: [], net: [], pads: [] } : await more.wakeStatus() };
      case 'wake-set': {
        const out = path.join(app.getPath('temp'), 'aero-wake.json');
        const r = await more.runElevated(more.wakeScript(a.net == null ? null : !!a.net, a.pad == null ? null : !!a.pad, out), out);
        return { ...r, status: await more.wakeStatus() };
      }
      case 'netplay': {
        // Dolphin can't start NetPlay from the command line, so open it with your name and the code already filled in
        const g = library.find((x) => x.id === a.id); if (!g || !['gamecube', 'wii'].includes(g.system)) return { ok: false, error: 'Online play works with GameCube and Wii games' };
        const s0 = allSystems().find((x) => x.id === g.system) || {}; const emu = (cfg.games[g.id] || {}).emuOverride || s0.emulator;
        if (!emu || !fs.existsSync(emu)) return { ok: false, error: 'Set up Dolphin first' };
        const name = String(a.name || '').replace(/[^\w .'-]/g, '').slice(0, 30) || 'Aero Player';
        cfg.netplayName = name; saveCfg();
        const args = ['-C', 'Dolphin.NetPlay.Nickname=' + name, '-C', 'Dolphin.NetPlay.TraversalChoice=traversal'];
        if (a.mode === 'join') { const code = String(a.code || '').trim().replace(/[^A-Za-z0-9.:-]/g, '').slice(0, 40); if (!code) return { ok: false, error: 'Type the code your friend sent' }; args.push('-C', 'Dolphin.NetPlay.HostCode=' + code); }
        return runExe(emu, args);
      }
      case 'display-modes': if (process.env.LAUNCHER_MOCK) return { ok: true, current: { w: 2880, h: 1800, hz: 120 }, modes: [{ w: 2880, h: 1800, hz: 120 }, { w: 2880, h: 1800, hz: 60 }, { w: 2560, h: 1600, hz: 120 }, { w: 1920, h: 1200, hz: 120 }, { w: 1920, h: 1080, hz: 60 }] }; return tools.displayModes();
      case 'open-log': if (a && fs.existsSync(a)) shell.showItemInFolder(a); return true;
      case 'battery': try { return powerMonitor.isOnBatteryPower(); } catch { return false; }
      case 'ds4': { if (process.env.LAUNCHER_MOCK) return { found: true, profiles: ['Default', 'Racing (soft triggers)', 'Retro games'], current: 'Default' }; const i = ds4(); return { found: !!i.exe, exe: i.exe, profiles: i.profiles, current: i.current }; }
      case 'open-page': if (/^https:\/\//.test(String(a))) shell.openExternal(a); return true;
      case 'eden-find': {
        const sw = (cfg.systems || {}).switch || {};
        return { zip: more.findEdenZip(paths.downloads), current: sw.emulator && fs.existsSync(sw.emulator) ? sw.emulator : '', dest: drivesList().includes('D:\\') ? 'D:\\Emulators' : 'C:\\Emulators' };
      }
      case 'eden-setup': {
        const zip = more.findEdenZip(paths.downloads);
        const dest = drivesList().includes('D:\\') ? 'D:\\Emulators' : 'C:\\Emulators';
        const r = await more.setupEden(zip, dest);
        if (r.ok) {
          const sw = (cfg.systems.switch = cfg.systems.switch || {});
          sw.emulator = r.exe;
          if (!sw.romDir) sw.romDir = path.join(path.parse(dest).root, 'Switch Games');
          if (sw.args == null || sw.args === '"{rom}"') sw.args = '-f -g "{rom}"';
          try { fs.mkdirSync(sw.romDir, { recursive: true }); } catch {}
          saveCfg(); emuCache = null;
          await scanAll(); setupWatchers();
          return { ...r, games: sw.romDir, state: stateForRenderer() };
        }
        return r;
      }
    }
    return null;
  });
  ipcMain.handle('desktop-shortcut', () => makeDesktopShortcut(true));
  ipcMain.handle('login-item', () => { applyLoginItem(); return true; });
  ipcMain.handle('file-url', (_, p) => (p && fs.existsSync(p) ? pathToFileURL(p).href : null));
  ipcMain.handle('show-in-folder', (_, id) => { const g = library.find((x) => x.id === id); if (g && g.path) shell.showItemInFolder(g.path); });
  ipcMain.handle('win', (_, a) => {
    if (a === 'close') win.close();
    else if (a === 'min') win.minimize();
    else if (a === 'full') win.setFullScreen(!win.isFullScreen());
    else if (a === 'full-front') { if (!win.isMinimized() && win.isVisible() && win.isFocused()) win.setFullScreen(!win.isFullScreen()); }
  });

  applyLoginItem();
  makeDesktopShortcut(false);
  createWindow();
  syncHomeBtn();
  setInterval(padFlags, 1000);
  scanP.then(() => { lastScan = Date.now(); setupWatchers(); refreshXbox(); });
  setInterval(() => refreshXbox(), 30 * 60e3);
  // backups: shortly after start, then every 6 hours (only when saves changed)
  setTimeout(() => { if (cfg.saveAuto !== false && !process.env.LAUNCHER_MOCK) backupSaves().catch(() => {}); }, 60e3);
  setInterval(() => { if (cfg.saveAuto !== false && !process.env.LAUNCHER_MOCK) backupSaves().catch(() => {}); }, 6 * 3600e3);
  if (cfg.discordId) discord.connect(cfg.discordId);
  if (cfg.remoteOn && !process.env.LAUNCHER_MOCK) remote.start(cfg.remotePin);
  setInterval(() => rescanAndNotify('timer'), 10 * 60e3);
  // like a console: when the laptop wakes up (controller, phone or power button), Aero Launcher comes to the front
  try { powerMonitor.on('resume', () => { if (cfg.wakeToLauncher !== false && win && !win.isDestroyed() && !playtime.active().some((x) => x.seen)) setTimeout(() => { try { if (win.isMinimized()) win.restore(); win.show(); win.focus(); win.moveTop(); } catch {} }, 1500); }); } catch {}
  // emulator updates: once a day, a minute after start
  setTimeout(() => { if (cfg.emuUpdateCheck !== false) checkEmuUpdates(false).catch(() => {}); }, 60e3);
  setInterval(() => { if (cfg.emuUpdateCheck !== false) checkEmuUpdates(false).catch(() => {}); }, 6 * 3600e3);
});

app.on('window-all-closed', () => app.quit());
// Closing the main window closes Aero Launcher completely. Hidden helper windows (the YouTube soundtrack player,
// achievement pop-ups) used to keep it running invisibly, still saving old settings over new ones.
app.on('browser-window-created', (_e, w) => { setImmediate(() => { if (w === win) w.on('closed', () => { try { BrowserWindow.getAllWindows().forEach((x) => { try { x.destroy(); } catch {} }); } catch {} app.quit(); setTimeout(() => app.exit(0), 4000); }); }); });
app.on('will-quit', () => { try { ytm && !ytm.isDestroyed() && ytm.destroy(); } catch {} try { padcombo.stop(); } catch {} try { homebtn.stop(); } catch {} try { dlWatch && dlWatch.close(); } catch {} try { spProc && spProc.kill(); } catch {} try { remote.stop(); } catch {} });
