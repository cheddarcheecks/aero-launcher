// Works out which console a game file or game folder belongs to, by reading the file itself
// (disc headers, ISO contents) and falling back to folder-name hints for formats that can't be read.
const fs = require('fs');
const path = require('path');

function readAt(fd, pos, len) {
  const b = Buffer.alloc(len);
  try { const n = fs.readSync(fd, b, 0, len, pos); return b.subarray(0, n); } catch { return Buffer.alloc(0); }
}
const u32be = (b, o) => (b.length >= o + 4 ? b.readUInt32BE(o) : 0);
const u32le = (b, o) => (b.length >= o + 4 ? b.readUInt32LE(o) : 0);
const ascii = (b, o, n) => (b.length >= o + n ? b.toString('latin1', o, o + n) : '');

// ---------- Nintendo disc header (GameCube / Wii) ----------
function nintendoDisc(hdr) {
  if (u32be(hdr, 0x18) === 0x5d1c9ea3) return { system: 'wii', gameId: ascii(hdr, 0, 6) };
  if (u32be(hdr, 0x1c) === 0xc2339f3d) return { system: 'gamecube', gameId: ascii(hdr, 0, 6) };
  return null;
}

// ---------- ISO 9660 root folder names ----------
function isoRootNames(fd) {
  const pvd = readAt(fd, 0x8000, 2048);
  if (ascii(pvd, 1, 5) !== 'CD001') return null;
  const lba = u32le(pvd, 158), size = Math.min(u32le(pvd, 166), 65536);
  const dir = readAt(fd, lba * 2048, size || 2048);
  const names = [];
  let p = 0;
  while (p < dir.length) {
    const len = dir[p];
    if (!len) { p = (Math.floor(p / 2048) + 1) * 2048; continue; }
    const nl = dir[p + 32];
    const n = ascii(dir, p + 33, nl).replace(/;\d+$/, '').toUpperCase();
    if (n && n !== '\u0000' && n !== '\u0001') names.push({ name: n, lba: u32le(dir, p + 2), size: u32le(dir, p + 10) });
    p += len;
  }
  return names;
}

function xboxKind(fd) {
  const MAGIC = 'MICROSOFT*XBOX*MEDIA';
  for (const [base, sys] of [[0x18300000, 'xbox'], [0xfd90000, 'xbox360'], [0x2080000, 'xbox360'], [0, null]]) {
    const h = readAt(fd, base + 0x10000, 32);
    if (ascii(h, 0, 20) !== MAGIC) continue;
    if (sys) return sys;
    // plain XISO: look in the root folder for default.xex (360) or default.xbe (original Xbox)
    const sector = u32le(h, 20), size = Math.min(u32le(h, 24) || 2048, 65536);
    const dir = readAt(fd, base + sector * 2048, size).toString('latin1').toLowerCase();
    if (dir.includes('default.xex')) return 'xbox360';
    return 'xbox';
  }
  return null;
}

// ---------- folder-name hints (for formats whose contents can't be read) ----------
const HINTS = [
  ['xbox360', /xbox ?360|\bx360\b|xenia/], ['xbox', /\bxbox\b|xemu/],
  ['wiiu', /wii ?u\b|cemu/], ['wii', /\bwii\b/], ['gamecube', /gamecube|\bngc\b|\bgcn?\b/],
  ['ps2', /\bps ?2\b|playstation ?2|pcsx2/], ['ps3', /\bps ?3\b|playstation ?3|rpcs3/], ['ps4', /\bps ?4\b|playstation ?4|shadps4/],
  ['psp', /\bpsp\b|ppsspp/], ['ps1', /\bps ?1\b|\bpsx\b|playstation ?1|duckstation/],
  ['switch', /\bswitch\b|ryujinx|yuzu|\beden\b|citron/], ['3ds', /\b3ds\b|azahar|citra/], ['ds', /\bnds\b|\bds\b|melonds/],
];
function hint(p, allowed) {
  const s = p.toLowerCase().replace(/[_.]+/g, ' ');
  for (const [sys, re] of HINTS) if (allowed.includes(sys) && re.test(s)) return sys;
  return null;
}

const UNIQUE = {
  '.nes': 'nes', '.sfc': 'snes', '.smc': 'snes', '.z64': 'n64', '.n64': 'n64', '.v64': 'n64',
  '.gb': 'gb', '.gbc': 'gbc', '.gba': 'gba', '.vb': 'vb', '.vboy': 'vb', '.nds': 'ds',
  '.3ds': '3ds', '.cci': '3ds', '.cxi': '3ds', '.3dsx': '3ds', '.nsp': 'switch', '.xci': 'switch',
  '.wbfs': 'wii', '.wad': 'wii', '.wua': 'wiiu', '.wud': 'wiiu', '.wux': 'wiiu', '.rpx': 'wiiu',
  '.cue': 'ps1', '.m3u': 'ps1', '.gcm': 'gamecube', '.xex': 'xbox360', '.zar': 'xbox360',
};
const GAME_EXTS = new Set([...Object.keys(UNIQUE), '.iso', '.chd', '.cso', '.pbp', '.rvz', '.wia', '.gcz', '.ciso', '.xiso']);

// Returns { system, gameId? } or null if it isn't a game this launcher knows.
function detectFile(file) {
  const ext = path.extname(file).toLowerCase();
  if (!GAME_EXTS.has(ext)) return null;
  let fd;
  try { fd = fs.openSync(file, 'r'); } catch { return null; }
  try {
    const size = fs.fstatSync(fd).size;
    if (ext === '.nds') { const h = readAt(fd, 0, 16); return { system: 'ds', gameId: ascii(h, 0x0c, 4).replace(/[^A-Z0-9]/g, '') || undefined }; }
    if (ext === '.3ds' || ext === '.cci') {
      const h = readAt(fd, 0x100, 0x30);
      if (ascii(h, 0, 4) === 'NCSD') { const off = u32le(h, 0x20) * 0x200; const pc = ascii(readAt(fd, off + 0x150, 16), 0, 16); const m = pc.match(/CTR-[A-Z]-([A-Z0-9]{4})/); return { system: '3ds', gameId: m ? m[1] : undefined }; }
      return { system: '3ds' };
    }
    if (ext === '.wbfs') { const d = nintendoDisc(readAt(fd, 0x200, 0x40)); return { system: 'wii', gameId: d && d.gameId }; }
    if (ext === '.rvz' || ext === '.wia') { const d = nintendoDisc(readAt(fd, 0x58, 0x40)); return d || { system: hint(file, ['gamecube']) || 'wii' }; }
    if (ext === '.ciso') { const d = nintendoDisc(readAt(fd, 0x8000, 0x40)); return d || { system: hint(file, ['gamecube']) || 'wii' }; }
    if (ext === '.gcm') { const d = nintendoDisc(readAt(fd, 0, 0x40)); return { system: 'gamecube', gameId: d && d.gameId }; }
    if (ext === '.gcz') return { system: hint(file, ['gamecube', 'wii']) || (size > 1.46e9 ? 'wii' : 'gamecube') };
    if (ext === '.pbp') {
      const h = readAt(fd, 0, 0x28);
      if (ascii(h, 1, 3) !== 'PBP') return null;
      const psar = ascii(readAt(fd, u32le(h, 0x24), 10), 0, 10);
      return { system: /^PS(ISO|TITLE)IMG/.test(psar) ? 'ps1' : 'psp' };
    }
    if (ext === '.cso') return { system: hint(file, ['psp', 'ps2']) || (size > 1.9e9 ? 'ps2' : 'psp') };
    if (ext === '.chd') return { system: hint(file, ['ps1', 'ps2', 'psp', 'gamecube', 'wii']) || (size > 0.95e9 ? 'ps2' : 'ps1') };
    if (ext === '.iso' || ext === '.xiso') {
      const nd = nintendoDisc(readAt(fd, 0, 0x40));
      if (nd) return nd;
      const names = isoRootNames(fd);
      if (names) {
        const has = (n) => names.find((x) => x.name === n);
        if (has('PSP_GAME') || has('UMD_DATA.BIN')) return { system: 'psp' };
        if (has('PS3_GAME') || has('PS3_DISC.SFB')) return { system: 'ps3' };
        const cnf = has('SYSTEM.CNF');
        if (cnf) { const t = readAt(fd, cnf.lba * 2048, Math.min(cnf.size, 512)).toString('latin1'); return { system: /BOOT2/i.test(t) ? 'ps2' : 'ps1' }; }
      }
      const xb = xboxKind(fd);
      if (xb) return { system: xb };
      const h = hint(file, ['ps2', 'psp', 'gamecube', 'wii', 'xbox', 'xbox360', 'ps1', 'ps3']);
      return h ? { system: h } : null;
    }
    const u = UNIQUE[ext];
    return u ? { system: u } : null;
  } finally { try { fs.closeSync(fd); } catch {} }
}

// ---------- PARAM.SFO (PS3 / PS4 / Vita game folders) ----------
function readSfo(file) {
  try {
    const b = fs.readFileSync(file);
    if (b.readUInt32BE(0) !== 0x00505346) return null;
    const keyT = b.readUInt32LE(8), dataT = b.readUInt32LE(12), n = b.readUInt32LE(16);
    const out = {};
    for (let i = 0; i < n; i++) {
      const o = 20 + i * 16;
      const ko = b.readUInt16LE(o), fmt = b.readUInt16LE(o + 2), len = b.readUInt32LE(o + 4), dofs = b.readUInt32LE(o + 12);
      let ke = keyT + ko; while (b[ke]) ke++;
      const key = b.toString('utf8', keyT + ko, ke);
      out[key] = fmt === 0x0404 ? b.readUInt32LE(dataT + dofs) : b.toString('utf8', dataT + dofs, dataT + dofs + len).replace(/\0+$/, '');
    }
    return out;
  } catch { return null; }
}
const ex = (p) => { try { return fs.existsSync(p); } catch { return false; } };

// Is this folder itself a PS3 / PS4 / Vita game? Returns a game or null.
function detectFolder(d) {
  for (const r of [d, path.join(d, 'PS3_GAME')]) {
    const sfo = path.join(r, 'PARAM.SFO'), eboot = path.join(r, 'USRDIR', 'EBOOT.BIN');
    if (ex(sfo) && ex(eboot)) {
      const s = readSfo(sfo) || {};
      if (s.CATEGORY === 'GD') return { skip: true }; // a game update, not a game
      return { system: 'ps3', name: s.TITLE || path.basename(d), path: eboot, icon: path.join(r, 'ICON0.PNG'), titleId: s.TITLE_ID };
    }
  }
  const sfo = path.join(d, 'sce_sys', 'param.sfo');
  if (ex(sfo)) {
    const s = readSfo(sfo) || {};
    if (Object.keys(s).some((k) => k.startsWith('PSP2'))) return { system: 'vita', name: s.TITLE || path.basename(d), path: d, titleId: s.TITLE_ID || path.basename(d), icon: path.join(d, 'sce_sys', 'icon0.png') };
    const eboot = path.join(d, 'eboot.bin');
    if (ex(eboot)) return { system: 'ps4', name: s.TITLE || path.basename(d), path: eboot, titleId: s.TITLE_ID || path.basename(d), icon: path.join(d, 'sce_sys', 'icon0.png') };
  }
  return null;
}

// ---------- emulator finder ----------
const EMULATORS = [
  [['ps1'], /^duckstation.*\.exe$/i], [['ps2'], /^pcsx2.*\.exe$/i], [['ps3'], /^rpcs3\.exe$/i], [['ps4'], /^shadps4.*\.exe$/i],
  [['psp'], /^ppsspp(wx|qt)?(64)?\.exe$/i], [['vita'], /^vita3k\.exe$/i], [['nes'], /^mesen\.exe$/i], [['snes'], /^snes9x.*\.exe$/i],
  [['n64'], /^(simple64-gui|project64)\.exe$/i], [['gamecube', 'wii'], /^dolphin\.exe$/i], [['wiiu'], /^cemu\.exe$/i],
  [['switch'], /^(ryujinx|eden|citron|sudachi)\.exe$/i], [['gb', 'gbc', 'gba'], /^mgba\.exe$/i], [['vb'], /^mednafen\.exe$/i],
  [['ds'], /^melonds\.exe$/i], [['3ds'], /^(azahar|lime3ds|citra-qt|citra)\.exe$/i], [['xbox'], /^xemu\.exe$/i], [['xbox360'], /^xenia_canary\.exe$/i],
];
const SKIP_DIRS = /^(windows|\$recycle\.bin|system volume information|node_modules|\.git|steamapps|winsxs|drivers?|temp|cache|shadercache|covers)$/i;

// Walk folders (not too deep) looking for game files, game folders and emulators.
function scanAutoFolders(dirs, { depth = 4, maxFiles = 60000 } = {}) {
  const games = [], emulators = {};
  let count = 0;
  const visit = (d, lvl) => {
    if (count > maxFiles) return;
    const fg = detectFolder(d);
    if (fg) { if (!fg.skip) games.push(fg); return; }
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    const m3uHere = ents.some((e) => e.isFile() && /\.m3u$/i.test(e.name));
    for (const e of ents) {
      count++;
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (lvl > 0 && !e.name.startsWith('.') && !SKIP_DIRS.test(e.name)) visit(p, lvl - 1); continue; }
      if (!e.isFile()) continue;
      if (/\.exe$/i.test(e.name)) { for (const [ids, re] of EMULATORS) if (re.test(e.name)) for (const id of ids) emulators[id] = emulators[id] || p; continue; }
      if (/\.(part|crdownload|!qb|tmp|download)$/i.test(e.name)) continue;
      if (/\.cue$/i.test(e.name) && m3uHere) continue; // multi-disc games use the .m3u
      if (/\.bin$/i.test(e.name)) continue;
      const det = detectFile(p);
      if (det) games.push({ system: det.system, gameId: det.gameId, path: p, fileBase: path.basename(e.name, path.extname(e.name)) });
    }
  };
  for (const d of dirs) if (d && ex(d)) visit(d, depth);
  return { games, emulators };
}

module.exports = { detectFile, detectFolder, scanAutoFolders, readSfo, EMULATORS };
