// Aero Launcher features added in the big December update:
//  store & prices, game news, how long to beat, trailers, virus checks (Microsoft Defender / ClamAV),
//  music matching, Spotify soundtracks, profiles and the session timer.
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const http = require('http');
const { execFile, spawn } = require('child_process');

const UA = { 'User-Agent': 'AeroLauncher/2.0' };
async function getJson(net, url, opts = {}) { try { const r = await net.fetch(url, { headers: { ...UA, ...(opts.headers || {}) }, method: opts.method || 'GET', body: opts.body }); return r.ok ? await r.json() : null; } catch { return null; } }
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[®™©:'’!?.,()[\]-]/g, ' ').replace(/\s+/g, ' ').trim();
const sim = (a, b) => { const A = new Set(norm(a).split(' ').filter(Boolean)), B = new Set(norm(b).split(' ').filter(Boolean)); if (!A.size || !B.size) return 0; let n = 0; for (const t of A) if (B.has(t)) n++; return n / (A.size + B.size - n); };
const memo = new Map();
async function cached(key, ms, fn) { const m = memo.get(key); if (m && Date.now() - m.t < ms) return m.v; const v = await fn(); if (v != null) memo.set(key, { t: Date.now(), v }); return v; }

/* ---------------- Store ---------------- */
// CheapShark lists prices from official stores and authorised key sellers only (Steam, GOG, Humble, Fanatical, Green Man Gaming...)
let csStores = null;
async function cheapStores(net) {
  if (csStores) return csStores;
  const j = await getJson(net, 'https://www.cheapshark.com/api/1.0/stores');
  csStores = {}; for (const s of j || []) csStores[s.storeID] = { name: s.storeName, active: !!s.isActive, icon: s.images && s.images.icon ? 'https://www.cheapshark.com' + s.images.icon : null };
  return csStores;
}
const dealUrl = (id) => 'https://www.cheapshark.com/redirect?dealID=' + encodeURIComponent(id);
async function deals(net) {
  return cached('deals', 30 * 60e3, async () => {
    const st = await cheapStores(net);
    const j = await getJson(net, 'https://www.cheapshark.com/api/1.0/deals?pageSize=36&sortBy=Deal%20Rating&onSale=1&AAA=1');
    if (!j) return null;
    return j.map((d) => ({ title: d.title, price: '£' === 0 ? '' : '$' + d.salePrice, was: '$' + d.normalPrice, off: Math.round(+d.savings), store: (st[d.storeID] || {}).name || 'Store', thumb: d.thumb, steamAppID: d.steamAppID, url: dealUrl(d.dealID), rating: d.steamRatingPercent }));
  });
}
async function priceCheck(net, title) {
  return cached('price|' + norm(title), 60 * 60e3, async () => {
    const st = await cheapStores(net);
    const list = await getJson(net, 'https://www.cheapshark.com/api/1.0/games?limit=8&title=' + encodeURIComponent(title));
    if (!list || !list.length) return { found: false };
    let best = null, sc = 0; for (const g of list) { const s = sim(title, g.external) + (norm(g.external) === norm(title) ? 1 : 0); if (s > sc) { sc = s; best = g; } }
    if (!best || sc < 0.6) return { found: false };
    const d = await getJson(net, 'https://www.cheapshark.com/api/1.0/games?id=' + best.gameID);
    const offers = ((d && d.deals) || []).map((x) => ({ store: (st[x.storeID] || {}).name || 'Store', price: +x.price, retail: +x.retailPrice, off: Math.round(+x.savings), url: dealUrl(x.dealID) })).sort((a, b) => a.price - b.price);
    return { found: true, name: best.external, cheapestEver: d && d.cheapestPriceEver ? +d.cheapestPriceEver.price : null, offers, currency: 'USD' };
  });
}
async function storeSearch(net, q) {
  const [steam, cs] = await Promise.all([
    getJson(net, 'https://store.steampowered.com/api/storesearch/?l=english&cc=GB&term=' + encodeURIComponent(q)),
    getJson(net, 'https://www.cheapshark.com/api/1.0/games?limit=20&title=' + encodeURIComponent(q)),
  ]);
  const out = [];
  for (const it of ((steam && steam.items) || []).slice(0, 12)) out.push({ title: it.name, store: 'Steam', price: it.price ? '£' + (it.price.final / 100).toFixed(2) : 'Free', thumb: it.tiny_image, url: 'https://store.steampowered.com/app/' + it.id, steamAppID: String(it.id) });
  for (const g of (cs || []).slice(0, 12)) if (!out.some((o) => norm(o.title) === norm(g.external))) out.push({ title: g.external, store: 'Best price', price: '$' + g.cheapest, thumb: g.thumb, url: dealUrl(g.cheapestDealID) });
  return out;
}
async function steamFeatured(net) {
  return cached('steamfeat', 30 * 60e3, async () => {
    const j = await getJson(net, 'https://store.steampowered.com/api/featuredcategories/?cc=GB&l=english');
    if (!j) return null;
    const pick = (k) => (((j[k] || {}).items) || []).slice(0, 12).map((x) => ({ title: x.name, price: x.final_price ? '£' + (x.final_price / 100).toFixed(2) : 'Free', off: x.discount_percent || 0, thumb: x.large_capsule_image || x.header_image, url: 'https://store.steampowered.com/app/' + x.id, store: 'Steam', steamAppID: String(x.id) }));
    return { specials: pick('specials'), top: pick('top_sellers'), new: pick('new_releases') };
  });
}
async function epicFree(net) {
  return cached('epicfree', 60 * 60e3, async () => {
    const j = await getJson(net, 'https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=en-GB&country=GB&allowCountries=GB');
    const els = (((((j || {}).data || {}).Catalog || {}).searchStore || {}).elements) || [];
    const now = Date.now();
    return els.map((e) => {
      const promo = ((e.promotions || {}).promotionalOffers || [])[0]; const up = ((e.promotions || {}).upcomingPromotionalOffers || [])[0];
      const on = promo && promo.promotionalOffers && promo.promotionalOffers.some((o) => new Date(o.startDate) <= now && new Date(o.endDate) >= now && o.discountSetting && o.discountSetting.discountPercentage === 0);
      const img = (e.keyImages || []).find((k) => k.type === 'OfferImageWide' || k.type === 'DieselStoreFrontWide') || (e.keyImages || [])[0];
      const slug = e.productSlug || (((e.catalogNs || {}).mappings || [])[0] || {}).pageSlug || e.urlSlug;
      return { title: e.title, free: !!on, soon: !on && !!up, thumb: img && img.url, url: slug ? 'https://store.epicgames.com/en-GB/p/' + slug : 'https://store.epicgames.com/en-GB/free-games', store: 'Epic Games' };
    }).filter((x) => x.free || x.soon);
  });
}

/* ---------------- News and updates ---------------- */
async function steamNews(net, appid) {
  return cached('news|' + appid, 3 * 3600e3, async () => {
    const j = await getJson(net, `https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=${appid}&count=4&maxlength=280&format=json`);
    return (((j || {}).appnews || {}).newsitems || []).map((n) => ({ title: n.title, text: String(n.contents || '').replace(/\[[^\]]+\]|<[^>]+>|\{STEAM_CLAN_IMAGE\}\S*/g, '').replace(/\s+/g, ' ').trim(), url: n.url, date: n.date * 1000, patch: /patch|update|hotfix|notes/i.test(n.title + ' ' + (n.tags || []).join(' ')) }));
  });
}

/* ---------------- How long to beat (best effort; their site has no official API) ---------------- */
async function howLong(net, title) {
  return cached('hltb|' + norm(title), 7 * 864e5, async () => {
    const body = JSON.stringify({ searchType: 'games', searchTerms: norm(title).split(' '), searchPage: 1, size: 5, searchOptions: { games: { userId: 0, platform: '', sortCategory: 'popular', rangeCategory: 'main', rangeTime: { min: null, max: null }, gameplay: { perspective: '', flow: '', genre: '', difficulty: '' }, rangeYear: { min: '', max: '' }, modifier: '' }, users: { sortCategory: 'postcount' }, lists: { sortCategory: 'follows' }, filter: '', sort: 0, randomizer: 0 }, useCache: true });
    for (const ep of ['https://howlongtobeat.com/api/search', 'https://howlongtobeat.com/api/s']) {
      const j = await getJson(net, ep, { method: 'POST', body, headers: { 'Content-Type': 'application/json', Referer: 'https://howlongtobeat.com', Origin: 'https://howlongtobeat.com' } });
      const list = (j && j.data) || [];
      if (!list.length) continue;
      let best = null, sc = 0; for (const g of list) { const s = sim(title, g.game_name) + (norm(g.game_name) === norm(title) ? 1 : 0); if (s > sc) { sc = s; best = g; } }
      if (!best || sc < 0.6) return { found: false };
      const h = (s) => (s ? Math.round(s / 360) / 10 : null);
      return { found: true, name: best.game_name, main: h(best.comp_main), extra: h(best.comp_plus), complete: h(best.comp_100), url: 'https://howlongtobeat.com/game/' + best.game_id };
    }
    return { found: false };
  });
}

/* ---------------- Trailers (Steam's own trailer videos) ---------------- */
async function trailer(net, appid) {
  return cached('trailer|' + appid, 7 * 864e5, async () => {
    const j = await getJson(net, `https://store.steampowered.com/api/appdetails?appids=${appid}&filters=movies`);
    const m = ((((j || {})[appid] || {}).data || {}).movies || [])[0];
    if (!m) return { url: null };
    return { url: (m.webm && (m.webm.max || m.webm['480'])) || (m.mp4 && (m.mp4.max || m.mp4['480'])) || null };
  });
}

/* ---------------- Virus checks ---------------- */
// Windows: Microsoft Defender (already on every Windows PC). Mac / Linux: ClamAV if it's installed.
const run = (exe, args, timeout) => new Promise((res) => execFile(exe, args, { windowsHide: true, timeout: timeout || 0, maxBuffer: 16 * 1024 * 1024 }, (e, out, err) => res({ code: e ? (typeof e.code === 'number' ? e.code : -1) : 0, out: String(out || '') + String(err || '') })));
function defenderExe() {
  const base = path.join(process.env.ProgramData || 'C:\\ProgramData', 'Microsoft', 'Windows Defender', 'Platform');
  try { const vs = fs.readdirSync(base).sort().reverse(); for (const v of vs) { const p = path.join(base, v, 'MpCmdRun.exe'); if (fs.existsSync(p)) return p; } } catch {}
  const p = path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Windows Defender', 'MpCmdRun.exe');
  return fs.existsSync(p) ? p : null;
}
function clamExe() { for (const p of ['/usr/bin/clamscan', '/usr/local/bin/clamscan', '/opt/homebrew/bin/clamscan']) if (fs.existsSync(p)) return p; return null; }
function scanner() { return process.platform === 'win32' ? (defenderExe() ? 'defender' : null) : (clamExe() ? 'clamav' : null); }
async function scanPath(p) {
  if (!p || !fs.existsSync(p)) return { ok: false, error: 'That file or folder no longer exists.' };
  const s = scanner();
  if (s === 'defender') {
    const r = await run(defenderExe(), ['-Scan', '-ScanType', '3', '-File', p], 2 * 3600e3);
    if (r.code === 0) return { ok: true, clean: true, by: 'Microsoft Defender' };
    if (r.code === 2) { const threats = [...r.out.matchAll(/Threat\s*:\s*(.+)/gi)].map((m) => m[1].trim()); return { ok: true, clean: false, threats: threats.length ? threats : ['A threat'], by: 'Microsoft Defender', note: 'Defender has quarantined it. Nothing was deleted.' }; }
    return { ok: false, error: /0x80508023|not supported|disabled/i.test(r.out) ? 'Microsoft Defender is turned off, or another antivirus is in charge. Use that antivirus to scan instead.' : 'Microsoft Defender couldn’t scan that (' + r.code + ').' };
  }
  if (s === 'clamav') {
    const r = await run(clamExe(), ['-r', '--infected', '--no-summary', p], 2 * 3600e3);
    if (r.code === 0) return { ok: true, clean: true, by: 'ClamAV' };
    if (r.code === 1) return { ok: true, clean: false, threats: r.out.split('\n').filter((l) => /FOUND$/.test(l)).map((l) => l.replace(/^.*: /, '').replace(/ FOUND$/, '')), by: 'ClamAV', note: 'ClamAV only reports what it finds. Delete or move the file yourself if you don’t trust it.' };
    return { ok: false, error: 'ClamAV couldn’t scan that.' };
  }
  return { ok: false, error: process.platform === 'win32' ? 'Microsoft Defender wasn’t found on this PC.' : 'ClamAV isn’t installed. Install it (e.g. brew install clamav) to scan files.' };
}
async function quickScan(full) {
  const s = scanner();
  if (s === 'defender') {
    const r = await run(defenderExe(), ['-Scan', '-ScanType', full ? '2' : '1'], 6 * 3600e3);
    if (r.code === 0) return { ok: true, clean: true, by: 'Microsoft Defender' };
    if (r.code === 2) return { ok: true, clean: false, threats: [...r.out.matchAll(/Threat\s*:\s*(.+)/gi)].map((m) => m[1].trim()), by: 'Microsoft Defender', note: 'Defender has quarantined it. Nothing was deleted.' };
    // standard accounts may not be allowed to start system scans: ask Defender through PowerShell instead
    const ps = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `Start-MpScan -ScanType ${full ? 'FullScan' : 'QuickScan'}; (Get-MpThreatDetection | Where-Object { $_.InitialDetectionTime -gt (Get-Date).AddHours(-1) }).Count`], 6 * 3600e3);
    if (ps.code === 0) { const n = parseInt(ps.out.trim().split(/\s+/).pop(), 10) || 0; return { ok: true, clean: !n, threats: n ? [n + ' threat' + (n === 1 ? '' : 's') + ' found'] : [], by: 'Microsoft Defender', note: n ? 'Open Windows Security → Protection history to see them.' : '' }; }
    return { ok: false, error: 'Microsoft Defender couldn’t run a scan right now.' };
  }
  if (s === 'clamav') return scanPath(full ? os.homedir() : path.join(os.homedir(), 'Downloads'));
  return { ok: false, error: 'No virus scanner found.' };
}

/* ---------------- Music: match your own music files and Steam soundtracks to games ---------------- */
const AUDIO = /\.(mp3|ogg|wav|m4a|flac|opus|aac)$/i;
function listAudio(dir, depth = 4, out = []) {
  if (depth < 0 || out.length > 20000) return out;
  let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of ents) { const p = path.join(dir, e.name); if (e.isDirectory()) { if (!/^\.|node_modules|\$recycle/i.test(e.name)) listAudio(p, depth - 1, out); } else if (AUDIO.test(e.name)) out.push(p); }
  return out;
}
const STOP = new Set(['the', 'of', 'and', 'a', 'edition', 'remastered', 'hd', 'deluxe', 'definitive', 'game', 'goty', 'complete', 'collection']);
const keyWords = (s) => norm(s).split(' ').filter((w) => w && !STOP.has(w));
// picks a file whose name or folder clearly names the game (all of the game's main words appear)
function matchMusic(gameList, files) {
  const out = {};
  const idx = files.map((f) => ({ f, n: norm(path.basename(path.dirname(f)) + ' ' + path.basename(f).replace(AUDIO, '')), theme: /theme|title|menu|main|intro|opening|ost|soundtrack/i.test(path.basename(f)) }));
  for (const g of gameList) {
    const ws = keyWords(g.name); if (!ws.length || (ws.length === 1 && ws[0].length < 4)) continue;
    const hits = idx.filter((x) => ws.every((w) => (' ' + x.n + ' ').includes(' ' + w + ' ')));
    if (!hits.length) continue;
    hits.sort((a, b) => (b.theme - a.theme) || a.f.length - b.f.length);
    out[g.id] = hits[0].f;
  }
  return out;
}
function steamSoundtracks(steamPath, libsExtra = []) {
  const out = [];
  const libs = new Set([steamPath, ...libsExtra].filter(Boolean));
  for (const lib of libs) { const dir = path.join(lib, 'steamapps', 'music'); out.push(...listAudio(dir, 3)); }
  return out;
}

/* ---------------- Spotify: play a game's official soundtrack in your Spotify app ---------------- */
// Uses Spotify's sign-in with PKCE (no secret needed) and Spotify Connect, so the music plays in your own
// Spotify app. Spotify only lets apps start music for Premium accounts.
const SP_CLIENT = '53c195cd474a4a49a9977c6386b4e4f2';
const SP_REDIRECT = 'http://127.0.0.1:43821/callback';
const b64u = (b) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function spotifyLogin(shell) {
  return new Promise((resolve) => {
    const verifier = b64u(crypto.randomBytes(48)); const challenge = b64u(crypto.createHash('sha256').update(verifier).digest()); const state = b64u(crypto.randomBytes(12));
    const srv = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1:43821');
      if (u.pathname !== '/callback') { res.writeHead(404); return res.end(); }
      const ok = u.searchParams.get('state') === state && u.searchParams.get('code');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<html><body style="font-family:sans-serif;background:#111;color:#fff;display:grid;place-items:center;height:100vh"><h2>${ok ? 'Spotify is connected. You can close this tab.' : 'Spotify sign-in was cancelled.'}</h2></body></html>`);
      clearTimeout(tm); srv.close();
      resolve(ok ? { code: u.searchParams.get('code'), verifier } : null);
    });
    const tm = setTimeout(() => { try { srv.close(); } catch {} resolve(null); }, 5 * 60e3);
    srv.on('error', () => resolve(null));
    srv.listen(43821, '127.0.0.1', () => {
      const q = new URLSearchParams({ client_id: SP_CLIENT, response_type: 'code', redirect_uri: SP_REDIRECT, code_challenge_method: 'S256', code_challenge: challenge, state, scope: 'user-modify-playback-state user-read-playback-state' });
      shell.openExternal('https://accounts.spotify.com/authorize?' + q);
    });
  });
}
async function spotifyToken(net, body) {
  try {
    const r = await net.fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: SP_CLIENT, ...body }).toString() });
    if (!r.ok) return null; const j = await r.json();
    return { access: j.access_token, refresh: j.refresh_token || body.refresh_token, exp: Date.now() + (j.expires_in - 60) * 1000 };
  } catch { return null; }
}
class Spotify {
  constructor(net, store) { this.net = net; this.store = store; } // store: { get(), set(tok) }
  async connect(shell) { const r = await spotifyLogin(shell); if (!r) return false; const t = await spotifyToken(this.net, { grant_type: 'authorization_code', code: r.code, redirect_uri: SP_REDIRECT, code_verifier: r.verifier }); if (!t) return false; this.store.set(t); return true; }
  async token() { let t = this.store.get(); if (!t || !t.refresh) return null; if (Date.now() > t.exp) { t = await spotifyToken(this.net, { grant_type: 'refresh_token', refresh_token: t.refresh }); if (!t) return null; this.store.set(t); } return t.access; }
  async api(p, opts = {}) { const tk = await this.token(); if (!tk) return { status: 401 }; try { const r = await this.net.fetch('https://api.spotify.com/v1' + p, { method: opts.method || 'GET', headers: { Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json' }, body: opts.body ? JSON.stringify(opts.body) : undefined }); let j = null; try { j = await r.json(); } catch {} return { status: r.status, j }; } catch { return { status: 0 }; } }
  async findSoundtrack(name) {
    return cached('spst|' + norm(name), 7 * 864e5, async () => {
      const r = await this.api('/search?type=album&limit=8&q=' + encodeURIComponent(name + ' soundtrack'));
      const items = (((r.j || {}).albums || {}).items) || [];
      let best = null, sc = 0;
      for (const a of items) { const s = sim(name, a.name.replace(/\(?(original )?(game )?soundtrack\)?|ost/gi, '')) + (/soundtrack|ost|score/i.test(a.name) ? 0.3 : 0); if (s > sc) { sc = s; best = a; } }
      return best && sc >= 0.75 ? { uri: best.uri, name: best.name } : { uri: null };
    });
  }
  async play(name) {
    const st = await this.findSoundtrack(name); if (!st || !st.uri) return { ok: false, reason: 'none' };
    let r = await this.api('/me/player/play', { method: 'PUT', body: { context_uri: st.uri } });
    if (r.status === 404) { // no active device: wake the Spotify app on this PC
      const d = await this.api('/me/player/devices'); const dev = (((d.j || {}).devices) || []).find((x) => x.type === 'Computer') || (((d.j || {}).devices) || [])[0];
      if (dev) r = await this.api('/me/player/play?device_id=' + dev.id, { method: 'PUT', body: { context_uri: st.uri } });
    }
    if (r.status === 403) return { ok: false, reason: 'premium' };
    return { ok: r.status >= 200 && r.status < 300, album: st.name };
  }
  async pause() { return this.api('/me/player/pause', { method: 'PUT' }); }
}

/* ---------------- Profiles ---------------- */
// Each profile keeps its own playtime, favourites, backlog, pins, home screen and recently played.
// Profile "main" is the original setup, so nothing changes until you add a second profile.
const PER_GAME = ['fav', 'playtime', 'lastPlayed', 'plays', 'backlog', 'resume'];
const PER_PROFILE = ['playLog', 'pins', 'layout', 'layoutOpts', 'myLayouts', 'lastTop', 'profileName', 'soundPack'];
function switchProfile(cfg, to) {
  const from = cfg.activeProfile || 'main'; if (from === to) return false;
  cfg.profileData = cfg.profileData || {};
  const save = { games: {}, top: {} };
  for (const [id, g] of Object.entries(cfg.games || {})) { const o = {}; for (const k of PER_GAME) if (g[k] != null) { o[k] = g[k]; delete g[k]; } if (Object.keys(o).length) save.games[id] = o; }
  for (const k of PER_PROFILE) { if (cfg[k] !== undefined) save.top[k] = cfg[k]; delete cfg[k]; }
  cfg.profileData[from] = save;
  const load = cfg.profileData[to] || { games: {}, top: {} };
  for (const [id, o] of Object.entries(load.games || {})) cfg.games[id] = Object.assign(cfg.games[id] || {}, o);
  Object.assign(cfg, load.top || {});
  delete cfg.profileData[to];
  cfg.activeProfile = to;
  return true;
}

module.exports = { deals, priceCheck, storeSearch, steamFeatured, epicFree, steamNews, howLong, trailer, scanner, scanPath, quickScan, listAudio, matchMusic, steamSoundtracks, Spotify, switchProfile };
