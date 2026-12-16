// Aero Launcher extras added Dec 2026:
//  - PC game folders (finds games installed in e.g. D:\Games and picks the right .exe)
//  - Mods button helpers (Frosty, tModLoader, SMAPI, Vortex, mod folders)
//  - Storage panel (drive space + leftover setup files after a game is installed)
//  - Emulator update check (GitHub releases)
//  - Eden (Switch) one-click setup from a downloaded zip
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');

const exists = (p) => { try { return !!p && fs.existsSync(p); } catch { return false; } };
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '');
const run = (exe, args, timeout = 20000) => new Promise((res) => execFile(exe, args, { windowsHide: true, timeout, maxBuffer: 8 * 1024 * 1024 }, (e, out) => res(e ? null : String(out))));
const ps = (script, timeout) => run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], timeout || 30000);

/* ---------------- PC game folders ---------------- */
// Things that are never the game itself
const NOT_GAME_EXE = /(^|[^a-z])(unins\d*|uninstall|setup|install(er)?|redist|vc_?redist|vcredist|dxweb|dxsetup|directx|crash|reporter|report|quicksfv|ue4prereq|ueprereq|prereq|helper|updater?|patch(er)?|cleanup|easyanticheat|eac_?launcher|battleye|be_?service|dotnet|oalinst|physx|7z|7za|unrar|winrar|notification|cefprocess|webhelper|subprocess|dxwebsetup|touchup|activation|register|config(urator)?|settings|benchmark|server|dedicated)([^a-z]|$)/i;
const SKIP_SUBDIR = /^(_?redist|_commonredist|commonredist|__installer|installers?|directx|dotnet|vcredist|support|_support|engine|tools?|docs?|manuals?|extras?|soundtrack|artbook|md5|_redist|redistributables?|prerequisites|crashreport.*|easyanticheat|battleye|plugins?|mods?|logs?|saves?|screenshots?|cache)$/i;
const SKIP_GAME_DIR = /^(gamesave|game ?saves?|saves?|savegames?|mods?|tools?|emulators?|steamlibrary|steamapps|xboxgames|windowsapps|backups?|temp|tmp|\$recycle\.bin|system volume information)$/i;

function cleanFolderName(n) {
  return String(n)
    .replace(/\[[^\]]*\]|\([^)]*(repack|edition|build|v\d)[^)]*\)/gi, ' ')
    .replace(/[._]+/g, ' ')
    .replace(/\b(fitgirl|dodi|elamigos|kaos|repack|gog|steamrip|portable|multi\d*|win64|x64)\b/gi, ' ')
    .replace(/\s+/g, ' ').trim();
}

function listExes(dir, depth, out = [], rel = 0) {
  let ents = [];
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of ents) {
    const p = path.join(dir, e.name);
    if (e.isFile() && /\.exe$/i.test(e.name) && !NOT_GAME_EXE.test(e.name.replace(/\.exe$/i, ''))) {
      let size = 0; try { size = fs.statSync(p).size; } catch {}
      out.push({ path: p, name: e.name, depth: rel, size });
    } else if (e.isDirectory() && depth > 0 && !SKIP_SUBDIR.test(e.name)) listExes(p, depth - 1, out, rel + 1);
  }
  return out;
}

// Pick the exe that starts the game: name like the folder > shallow > big
function bestExe(dir, gameName) {
  const exes = listExes(dir, 4);
  if (!exes.length) return null;
  const want = norm(gameName), wantNoNum = want.replace(/\d+$/, '');
  const score = (x) => {
    const n = norm(x.name.replace(/\.exe$/i, '').replace(/[-_](win64|shipping|x64|dx1[12]|vulkan)$/i, ''));
    let s = 0;
    if (n && (want.includes(n) || n.includes(want) || (wantNoNum.length > 3 && (wantNoNum.includes(n) || n.includes(wantNoNum))))) s += 100;
    else if (n.length > 2 && want.slice(0, 4) === n.slice(0, 4)) s += 40;
    if (/launcher/i.test(x.name)) s -= 15; // a launcher is fine but the game itself is better
    s -= x.depth * 12;
    s += Math.min(20, Math.log10(Math.max(1, x.size)) * 2);
    return s;
  };
  exes.sort((a, b) => score(b) - score(a));
  return exes[0].path;
}

// Every game folder inside the PC game folders. Skips folders that already have a shortcut.
function scanPcFolders(folders, customGames) {
  const taken = (customGames || []).map((g) => String(g.cwd || (g.target ? path.dirname(g.target) : '')).toLowerCase()).filter(Boolean);
  const out = [];
  for (const root of folders || []) {
    let ents = [];
    try { ents = fs.readdirSync(root, { withFileTypes: true }); } catch { continue; }
    for (const e of ents) {
      if (!e.isDirectory() || e.name.startsWith('.') || SKIP_GAME_DIR.test(e.name)) continue;
      const dir = path.join(root, e.name);
      const low = dir.toLowerCase() + path.sep;
      if (taken.some((t) => (t + path.sep).startsWith(low))) continue; // already added by hand
      const name = cleanFolderName(e.name) || e.name;
      const exe = bestExe(dir, name);
      if (!exe) continue;
      out.push({ id: 'pcdir:' + dir.toLowerCase(), name, source: 'custom', system: 'pc', target: exe, args: '', cwd: path.dirname(exe), installDir: dir, auto: true, pcFolder: true });
    }
  }
  return out;
}

/* ---------------- Mods ---------------- */
function findFile(roots, re, depth = 3) {
  let hit = null;
  const visit = (d, lvl) => {
    if (hit) return;
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) { if (e.isFile() && re.test(e.name)) { hit = path.join(d, e.name); return; } }
    if (lvl > 0) for (const e of ents) if (e.isDirectory() && !/^(windows|\$recycle\.bin|system volume information|node_modules|steamapps|windowsapps)$/i.test(e.name)) visit(path.join(d, e.name), lvl - 1);
  };
  for (const r of roots) if (exists(r)) visit(r, depth);
  return hit;
}
let modToolCache = null, modToolT = 0;
function modTools(paths) {
  if (modToolCache && Date.now() - modToolT < 10 * 60e3) return modToolCache;
  const env = process.env, home = os.homedir();
  const roots = [paths.desktop, path.join(home, 'OneDrive', 'Desktop'), paths.downloads, paths.documents, path.join(home, 'OneDrive', 'Documents'), 'D:\\', 'C:\\Modding', 'D:\\Modding'].filter(Boolean);
  const prog = [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Programs')].filter(Boolean);
  modToolCache = {
    frosty: findFile(roots, /^frostymodmanager\.exe$/i, 4),
    vortex: findFile(prog, /^vortex\.exe$/i, 3),
  };
  modToolT = Date.now();
  return modToolCache;
}
const VORTEX_GAMES = /cyberpunk|red dead redemption 2|stardew|elden ring|skyrim|fallout|witcher|baldur|starfield|watch.?dogs|grand theft auto v|monster hunter|cities skylines|mount.*blade/i;
// Buttons for the game info page's Mods menu
function modActions(g, paths, steamApps) {
  const n = String(g.name || '');
  const dir = g.installDir || (g.cwd && !/system32/i.test(g.cwd) ? g.cwd : '');
  const acts = [];
  const tools = modTools(paths);
  const add = (label, kind, target) => { if (target) acts.push({ label, kind, target }); };
  if (g.modTool && exists(g.modTool)) add('Open ' + path.basename(g.modTool).replace(/\.exe$/i, ''), 'exe', g.modTool);
  if (/plants vs\.? zombies.*garden warfare|pvz ?gw|battlefront|mass effect.*andromeda|need for speed (heat|unbound|payback)|fifa|dragon age.*inquisition/i.test(n) && tools.frosty) add('Frosty Mod Manager', 'exe', tools.frosty);
  if (/^terraria/i.test(n)) { add('tModLoader (Terraria with mods)', 'url', 'steam://rungameid/1281930'); add('Open tModLoader mods folder', 'folder', path.join(paths.documents, 'My Games', 'Terraria', 'tModLoader', 'Mods')); }
  if (/stardew/i.test(n) && dir) { const smapi = path.join(dir, 'StardewModdingAPI.exe'); if (exists(smapi)) add('Play with mods (SMAPI)', 'exe', smapi); add('Open Mods folder', 'folder', path.join(dir, 'Mods')); }
  if (/cyberpunk/i.test(n) && dir) { add('Open mods folder (archive\\pc\\mod)', 'folder', path.join(dir, 'archive', 'pc', 'mod')); add('Open CET / RED4ext plugins', 'folder', path.join(dir, 'bin', 'x64', 'plugins')); }
  if (/^minecraft(?!.*(dungeons|legends|story))/i.test(n)) add('Open my Minecraft add-ons', 'folder', path.join(paths.downloads, 'Minecraft Add-ons'));
  if (tools.vortex && VORTEX_GAMES.test(n)) add('Vortex mod manager', 'exe', tools.vortex);
  if (dir) add('Open game folder', 'folder', dir);
  // only offer folders that exist (plus the Terraria one, made on first use) and remove duplicates
  const seen = new Set();
  return acts.filter((a) => (a.kind !== 'folder' || exists(a.target) || /tModLoader/.test(a.target)) && !seen.has(a.target) && seen.add(a.target));
}

/* ---------------- Storage: leftovers ---------------- */
async function folderSize(dir, limit = 200000) {
  let size = 0, n = 0, newest = 0, hasVideo = false;
  const visit = async (d, lvl) => {
    let ents = [];
    try { ents = await fs.promises.readdir(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      if (++n > limit) return;
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (lvl > 0) await visit(p, lvl - 1); }
      else if (e.isFile()) { if (/\.(mp4|mkv|mov|avi|wmv|webm|m4v|flv|mpg|mpeg|m2ts|3gp)$/i.test(e.name)) hasVideo = true; try { const st = await fs.promises.stat(p); size += st.size; if (st.mtimeMs > newest) newest = st.mtimeMs; } catch {} }
    }
  };
  await visit(dir, 8);
  return { size, newest, hasVideo };
}
const REPACK_DIR = /\[(fitgirl|dodi|elamigos|kaos|xatab|masquerade|chovka|decepticon)[^\]]*\]|\brepack\b|setup files/i;
function looksLikeSetup(dir) {
  try {
    const f = fs.readdirSync(dir).map((x) => x.toLowerCase());
    return f.includes('setup.exe') && f.some((x) => /^(fg-|setup-|data\d|.*\.bin$)/.test(x)) || (f.length <= 3 && f.includes('md5'));
  } catch { return false; }
}
// Leftovers = setup folders / torrents for games that are already installed, and old broken downloads.
async function findLeftovers({ downloads, drives, libraryNames, pcFolders, ignore }) {
  const names = new Set((libraryNames || []).map(norm).filter((x) => x.length > 3));
  for (const r of pcFolders || []) { try { for (const d of fs.readdirSync(r)) names.add(norm(cleanFolderName(d))); } catch {} }
  const installed = (raw) => {
    const n = norm(cleanFolderName(raw.replace(/\.torrent$/i, '')));
    if (n.length < 4) return false;
    for (const x of names) if (x === n || x.startsWith(n) || n.startsWith(x)) return true;
    return false;
  };
  const ign = new Set((ignore || []).map((x) => x.toLowerCase()));
  const out = [];
  const places = [];
  if (downloads) places.push(downloads, path.join(downloads, 'Torrents'));
  for (const d of drives || []) if (!/^c:/i.test(d)) places.push(d);
  const now = Date.now();
  for (const pl of places) {
    let ents = [];
    try { ents = fs.readdirSync(pl, { withFileTypes: true }); } catch { continue; }
    for (const e of ents) {
      const p = path.join(pl, e.name);
      if (ign.has(p.toLowerCase())) continue;
      if (e.isDirectory()) {
        if (!(REPACK_DIR.test(e.name) || (pl === downloads && looksLikeSetup(p)))) continue;
        if (!installed(e.name) && !(looksLikeSetup(p) && /\bmd5\b/i.test(fs.readdirSync(p).join(' ')) && fs.readdirSync(p).length <= 2)) continue;
        const { size, newest, hasVideo } = await folderSize(p);
        if (now - newest < 24 * 3600e3) continue; // still downloading or just used
        if (hasVideo) continue; // never offer to delete anything with videos in it
        out.push({ path: p, name: e.name, size, kind: 'Setup files for a game you\'ve installed', dir: true });
      } else if (e.isFile()) {
        let st; try { st = fs.statSync(p); } catch { continue; }
        if (/\.torrent$/i.test(e.name) && installed(e.name)) out.push({ path: p, name: e.name, size: st.size, kind: 'Torrent for a game you\'ve installed' });
        else if (/\.(opdownload|crdownload|part|partial)$/i.test(e.name) && now - st.mtimeMs > 14 * 864e5) out.push({ path: p, name: e.name, size: st.size, kind: 'Download that stopped over 2 weeks ago' });
      }
    }
  }
  return out.sort((a, b) => b.size - a.size);
}

/* ---------------- Emulator updates ---------------- */
const EMU_SOURCES = [
  { re: /^dolphin\.exe$/i, name: 'Dolphin', repo: 'dolphin-emu/dolphin', tags: true, page: 'https://dolphin-emu.org/download/' },
  { re: /^rpcs3\.exe$/i, name: 'RPCS3', repo: 'RPCS3/rpcs3-binaries-win', page: 'https://rpcs3.net/download', build: true },
  { re: /^eden\.exe$/i, name: 'Eden', repo: 'eden-emulator/Releases', page: 'https://github.com/eden-emulator/Releases/releases' },
  { re: /^pcsx2.*\.exe$/i, name: 'PCSX2', repo: 'PCSX2/pcsx2', page: 'https://pcsx2.net/downloads' },
  { re: /^ppsspp.*\.exe$/i, name: 'PPSSPP', repo: 'hrydgard/ppsspp', page: 'https://www.ppsspp.org/download/' },
  { re: /^cemu\.exe$/i, name: 'Cemu', repo: 'cemu-project/Cemu', page: 'https://github.com/cemu-project/Cemu/releases' },
  { re: /^melonds\.exe$/i, name: 'melonDS', repo: 'melonDS-emu/melonDS', page: 'https://melonds.kuribo64.net/downloads.php' },
  { re: /^azahar\.exe$/i, name: 'Azahar', repo: 'azahar-emu/azahar', page: 'https://github.com/azahar-emu/azahar/releases' },
  { re: /^shadps4.*\.exe$/i, name: 'shadPS4', repo: 'shadps4-emu/shadPS4', page: 'https://github.com/shadps4-emu/shadPS4/releases' },
  { re: /^mgba\.exe$/i, name: 'mGBA', repo: 'mgba-emu/mgba', page: 'https://mgba.io/downloads.html' },
  { re: /^xemu\.exe$/i, name: 'xemu', repo: 'xemu-project/xemu', page: 'https://xemu.app/' },
  { re: /^vita3k\.exe$/i, name: 'Vita3K', repo: 'Vita3K/Vita3K', page: 'https://vita3k.org/' },
];
const nums = (s) => (String(s || '').match(/\d+/g) || []).map(Number);
function newer(latest, current) {
  const a = nums(latest), b = nums(current);
  if (!a.length || !b.length) return false;
  for (let i = 0; i < Math.max(a.length, b.length); i++) { const x = a[i] || 0, y = b[i] || 0; if (x !== y) return x > y; }
  return false;
}
async function exeVersions(exes) {
  if (process.platform !== 'win32' || !exes.length) return {};
  const list = exes.map((e) => `'${e.replace(/'/g, "''")}'`).join(',');
  const out = await ps(`$ErrorActionPreference='SilentlyContinue'; $r=@{}; foreach($p in @(${list})){ $v=(Get-Item -LiteralPath $p).VersionInfo; $r[$p]=@($v.ProductVersion,$v.FileVersion) }; $r | ConvertTo-Json -Compress`);
  try { return JSON.parse(out) || {}; } catch { return {}; }
}
async function latestRelease(net, src) {
  const H = { 'User-Agent': 'AeroLauncher', Accept: 'application/vnd.github+json' };
  try {
    if (src.tags) {
      const r = await net.fetch(`https://api.github.com/repos/${src.repo}/tags?per_page=10`, { headers: H });
      if (!r.ok) return null;
      const t = (await r.json()).map((x) => x.name).filter((x) => /^\d{4}$|^\d+\.\d+/.test(x));
      return t.sort((a, b) => (newer(a, b) ? -1 : 1))[0] || null;
    }
    const r = await net.fetch(`https://api.github.com/repos/${src.repo}/releases/latest`, { headers: H });
    if (!r.ok) return null;
    const j = await r.json();
    return src.build ? (j.name || j.tag_name) : (j.tag_name || j.name);
  } catch { return null; }
}
// Version numbers for comparing: RPCS3 builds compare by build number, others by version
function versionFor(src, info) {
  const [prod, file] = info || [];
  return src.build ? (String(prod || file || '').match(/\d+\.\d+\.\d+-(\d+)/) || [])[1] || '' : String(prod || file || '').trim();
}
async function emuUpdates(net, emulators) {
  const uniq = [...new Set(emulators.filter(exists))];
  const vers = await exeVersions(uniq);
  const out = [];
  for (const exe of uniq) {
    const src = EMU_SOURCES.find((s) => s.re.test(path.basename(exe)));
    if (!src) continue;
    let cur = versionFor(src, vers[exe]);
    if (!cur && src.build) cur = (exe.match(/\d+\.\d+\.\d+-(\d+)/) || [])[1] || '';
    if (!cur) cur = (exe.match(/v?(\d+\.\d+(\.\d+)?)/) || [])[1] || '';
    if (!cur) { try { cur = fs.readFileSync(path.join(path.dirname(exe), 'aero-version.txt'), 'utf8').trim(); } catch {} }
    const latestRaw = await latestRelease(net, src);
    const latest = src.build ? ((String(latestRaw || '').match(/\d+\.\d+\.\d+-(\d+)/) || [])[1] || '') : String(latestRaw || '').replace(/^v/i, '');
    out.push({ name: src.name, exe, current: cur || '?', latest: latest || '?', page: src.page, update: !!(cur && latest && newer(latest, cur)) });
  }
  return out;
}

/* ---------------- Eden (Switch) setup ---------------- */
function findEdenZip(downloads) {
  const dirs = [downloads, path.join(downloads, 'Installers and Apps')];
  for (const d of dirs) { try { const z = fs.readdirSync(d).filter((f) => /^eden.*windows.*\.zip$/i.test(f)).sort().pop(); if (z) return path.join(d, z); } catch {} }
  return null;
}
async function setupEden(zip, destRoot) {
  if (!exists(zip)) return { ok: false, error: 'Eden zip not found' };
  const dest = path.join(destRoot, 'Eden');
  fs.mkdirSync(dest, { recursive: true });
  const out = await ps(`$ErrorActionPreference='Stop'; try { Expand-Archive -LiteralPath '${zip.replace(/'/g, "''")}' -DestinationPath '${dest.replace(/'/g, "''")}' -Force; 'OK' } catch { 'ERR ' + $_.Exception.Message }`, 180000);
  const exe = findFile([dest], /^eden\.exe$/i, 2);
  if (!exe) return { ok: false, error: (out || '').trim() || 'Could not unzip Eden' };
  const v = (path.basename(zip).match(/v(\d+\.\d+(\.\d+)?)/i) || [])[1];
  if (v) { try { fs.writeFileSync(path.join(path.dirname(exe), 'aero-version.txt'), v); } catch {} }
  return { ok: true, exe };
}


/* ---------------- Wake this laptop (Wake-on-LAN + controller) ---------------- */
// The laptop's own address on the home network, so the phone app can wake it
function netWakeInfo() {
  const ifs = os.networkInterfaces();
  const cands = [];
  for (const [name, list] of Object.entries(ifs)) for (const a of list || []) {
    if (a.family !== 'IPv4' || a.internal || !a.mac || /^00(:00){5}$/.test(a.mac)) continue;
    if (/vethernet|virtual|vmware|hyper-v|loopback|bluetooth|tailscale|zerotier|vpn|wsl/i.test(name)) continue;
    const ip = a.address.split('.').map(Number), mask = a.netmask.split('.').map(Number);
    const bc = ip.map((x, i) => (x | (~mask[i] & 255))).join('.');
    cands.push({ name, mac: a.mac.toUpperCase(), ip: a.address, broadcast: bc, score: (/^(wi-?fi|wlan|wireless)/i.test(name) ? 2 : /ethernet/i.test(name) ? 3 : 1) + (/^192\.168\.|^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(a.address) ? 5 : 0) });
  }
  cands.sort((a, b) => b.score - a.score);
  return cands[0] ? { mac: cands[0].mac, broadcast: cands[0].broadcast, ip: cands[0].ip, adapter: cands[0].name } : null;
}
async function wakeStatus() {
  if (process.platform !== 'win32') return { armed: [] };
  const out = await run('powercfg', ['/devicequery', 'wake_armed'], 10000);
  const armed = String(out || '').split(/\r?\n/).map((x) => x.trim()).filter((x) => x && !/^none$/i.test(x));
  return { armed, net: armed.filter((x) => /wi-?fi|wireless|ethernet|network|realtek|intel.*(wi|ax|be)|killer|lan/i.test(x)), pads: armed.filter((x) => PAD_RE.test(x)) };
}
const PAD_RE = /game ?controller|gamepad|xbox|xinput|8bitdo|dualsense|dualshock|wireless controller|pro controller|joy-?con/i;
// Runs as admin (Windows asks once with a Yes/No prompt). net / pad = true (turn on), false (turn off), null (leave alone)
function wakeScript(net, pad, outFile) {
  const q = (x) => `'${String(x).replace(/'/g, "''")}'`;
  return `$ErrorActionPreference='SilentlyContinue'
$r=@{ net=@(); pads=@(); errors=@() }
function Set-Wake($ids, $on) {
  $done=@()
  foreach($w in Get-CimInstance -Namespace root\\wmi -ClassName MSPower_DeviceWakeEnable) {
    foreach($id in $ids) { if($id -and $w.InstanceName -like ($id + '*')) { try { Set-CimInstance -InputObject $w -Property @{Enable=[bool]$on} -ErrorAction Stop; $done += $id } catch {} } }
  }
  return $done
}
${net === null ? '' : `
foreach($a in @(Get-NetAdapter -Physical | Where-Object { $_.Status -eq 'Up' })) {
  try { Set-NetAdapterPowerManagement -Name $a.Name -WakeOnMagicPacket ${net ? 'Enabled' : 'Disabled'} -ErrorAction Stop } catch { $r.errors += ($a.Name + ': ' + $_.Exception.Message) }
  if((Set-Wake @($a.PnPDeviceID) ${net ? '$true' : '$false'}).Count){ $r.net += $a.InterfaceDescription }
}`}
${pad === null ? '' : `
$ids=@(); $names=@()
foreach($d in @(Get-PnpDevice -PresentOnly | Where-Object { $_.FriendlyName -match ${q(PAD_RE.source)} -or $_.Class -eq 'XnaComposite' -or $_.Class -eq 'XboxComposite' })) {
  $names += $d.FriendlyName; $id=$d.InstanceId
  for($i=0; $i -lt 4 -and $id; $i++) { $ids += $id; $id=(Get-PnpDeviceProperty -InstanceId $id -KeyName 'DEVPKEY_Device_Parent').Data }
}
$done = Set-Wake ($ids | Select-Object -Unique) ${pad ? '$true' : '$false'}
if($done.Count){ $r.pads = $names | Select-Object -Unique }`}
$r | ConvertTo-Json -Compress | Set-Content -LiteralPath ${q(outFile)} -Encoding UTF8`;
}
async function runElevated(script, outFile) {
  if (process.platform !== 'win32') return { ok: false, error: 'Windows only' };
  try { fs.unlinkSync(outFile); } catch {}
  const enc = Buffer.from(script, 'utf16le').toString('base64');
  await ps(`try { Start-Process powershell.exe -Verb RunAs -WindowStyle Hidden -Wait -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-EncodedCommand','${enc}' -ErrorAction Stop; 'OK' } catch { 'NO' }`, 120000);
  try { return { ok: true, ...JSON.parse(fs.readFileSync(outFile, 'utf8').replace(/^\uFEFF/, '')) }; } catch { return { ok: false, error: 'Windows said no, or the change was cancelled' }; }
}

/* ---------------- Controller profiles (DS4Windows) ---------------- */
let ds4Cache = null, ds4T = 0;
function ds4Info(paths, override) {
  if (ds4Cache && Date.now() - ds4T < 5 * 60e3 && !override) return ds4Cache;
  const env = process.env;
  let exe = override && exists(override) ? override : null;
  if (!exe) exe = findFile([paths.downloads, path.join(paths.downloads, 'Installers and Apps'), env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Programs'), 'C:\\DS4Windows', 'D:\\DS4Windows', 'D:\\Emulators'].filter(Boolean), /^ds4windows\.exe$/i, 3);
  const info = { exe, cmd: null, profiles: [], current: '' };
  if (exe) {
    const dir = path.dirname(exe);
    const cmd = path.join(dir, 'DS4WindowsCmd.exe'); if (exists(cmd)) info.cmd = cmd;
    // portable (settings next to the exe) or the normal AppData folder
    const roots = [dir, env.APPDATA && path.join(env.APPDATA, 'DS4Windows')].filter(Boolean);
    for (const r of roots) {
      try { info.profiles = fs.readdirSync(path.join(r, 'Profiles')).filter((f) => /\.xml$/i.test(f)).map((f) => f.replace(/\.xml$/i, '')).sort(); } catch {}
      try { const m = fs.readFileSync(path.join(r, 'Profiles.xml'), 'utf8').match(/<Controller1>([^<]*)<\/Controller1>/i); if (m) info.current = m[1]; } catch {}
      if (info.profiles.length) break;
    }
  }
  ds4Cache = info; ds4T = Date.now();
  return info;
}
async function ds4Running() {
  const out = await run('tasklist', ['/fi', 'IMAGENAME eq DS4Windows.exe', '/fo', 'csv', '/nh'], 8000);
  return !!out && /ds4windows\.exe/i.test(out);
}
async function ds4Load(info, profile, temp) {
  if (!info || !info.exe || !profile || !/^[\w .()+'&-]{1,80}$/.test(profile)) return false;
  if (!(await ds4Running())) return false; // only when DS4Windows is already running
  return run(info.cmd || info.exe, ['-command', `${temp ? 'LoadTempProfile' : 'LoadProfile'}.1.${profile}`], 10000).then(() => true);
}

/* ---------------- Quick resume (save states) ---------------- */
const STATE_KINDS = {
  ps1: { re: /\.sav$/i, args: (f) => ['-statefile', f], dirs: (e, D, R, L) => [J(e, 'savestates'), J(D, 'DuckStation', 'savestates'), J(L, 'DuckStation', 'savestates')] },
  ps2: { re: /\.p2s$/i, args: (f) => ['-statefile', f], dirs: (e, D, R) => [J(e, 'sstates'), J(D, 'PCSX2', 'sstates'), J(R, 'PCSX2', 'sstates')] },
  gamecube: { re: /\.s\d\d$/i, args: (f) => ['--save_state=' + f], dirs: (e, D, R) => [J(e, 'User', 'StateSaves'), J(R, 'Dolphin Emulator', 'StateSaves'), J(D, 'Dolphin Emulator', 'StateSaves')] },
  gb: { re: /\.ss\d$/i, args: (f) => ['-t', f], dirs: (e, D, R, L, rom) => [rom && path.dirname(rom), J(R, 'mGBA', 'states')] },
};
STATE_KINDS.wii = STATE_KINDS.gamecube; STATE_KINDS.gbc = STATE_KINDS.gb; STATE_KINDS.gba = STATE_KINDS.gb;
function J(...a) { return a.every(Boolean) ? path.join(...a) : null; }
const resumeSupported = (system) => !!STATE_KINDS[system];
// After a game closes: the newest save state the emulator wrote while it was running belongs to that game
function newestState(system, emuExe, romPath, since, documents) {
  const k = STATE_KINDS[system]; if (!k) return null;
  const env = process.env;
  const dirs = k.dirs(emuExe && path.dirname(emuExe), documents, env.APPDATA, env.LOCALAPPDATA, romPath).filter(Boolean);
  const base = romPath ? path.basename(romPath, path.extname(romPath)).toLowerCase() : '';
  let best = null;
  for (const d of [...new Set(dirs)]) {
    let ents = [];
    try { ents = fs.readdirSync(d); } catch { continue; }
    for (const f of ents) {
      if (!k.re.test(f)) continue;
      if (system.startsWith('g') && system !== 'gamecube' && !f.toLowerCase().startsWith(base)) continue; // mGBA: state next to the game
      const p = path.join(d, f);
      let st; try { st = fs.statSync(p); } catch { continue; }
      if (st.mtimeMs >= since && (!best || st.mtimeMs > best.t)) best = { file: p, t: st.mtimeMs };
    }
  }
  return best;
}
const resumeArgs = (system, file) => (STATE_KINDS[system] ? STATE_KINDS[system].args(file) : []);

/* ---------------- "It crashed" helper: emulator log files ---------------- */
function emuLog(system, emuExe, documents) {
  const env = process.env, e = emuExe && path.dirname(emuExe);
  const c = {
    ps1: [J(e, 'duckstation.log'), J(documents, 'DuckStation', 'duckstation.log'), J(env.LOCALAPPDATA, 'DuckStation', 'duckstation.log')],
    ps2: [J(e, 'logs', 'emulog.txt'), J(documents, 'PCSX2', 'logs', 'emulog.txt'), J(env.APPDATA, 'PCSX2', 'logs', 'emulog.txt')],
    ps3: [J(e, 'RPCS3.log')],
    gamecube: [J(e, 'User', 'Logs', 'dolphin.log'), J(env.APPDATA, 'Dolphin Emulator', 'Logs', 'dolphin.log'), J(documents, 'Dolphin Emulator', 'Logs', 'dolphin.log')],
    switch: [J(env.APPDATA, 'eden', 'log', 'eden_log.txt'), J(e, 'user', 'log', 'eden_log.txt'), J(env.APPDATA, 'Ryujinx', 'Logs')],
    psp: [J(e, 'memstick', 'PSP', 'SYSTEM', 'ppsspp.log')],
    wiiu: [J(e, 'log.txt')],
    xbox360: [J(e, 'xenia.log')],
  };
  c.wii = c.gamecube;
  return (c[system] || []).find(exists) || null;
}
module.exports = { emuLog, netWakeInfo, wakeStatus, wakeScript, runElevated, ds4Info, ds4Load, resumeSupported, newestState, resumeArgs, scanPcFolders, bestExe, cleanFolderName, modActions, findLeftovers, folderSize, emuUpdates, newer, findEdenZip, setupEden, EMU_SOURCES };
