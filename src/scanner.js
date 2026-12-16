const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

// ---------- Steam ----------
function parseVdf(text) {
  const tokens = [];
  const re = /"((?:[^"\\]|\\.)*)"|([{}])/g;
  let m;
  while ((m = re.exec(text))) tokens.push(m[2] ? m[2] : { s: m[1].replace(/\\\\/g, '\\') });
  let i = 0;
  function obj() {
    const o = {};
    while (i < tokens.length) {
      const t = tokens[i++];
      if (t === '}') return o;
      if (typeof t !== 'object') continue;
      const v = tokens[i++];
      if (v === '{') o[t.s.toLowerCase()] = obj();
      else if (v && typeof v === 'object') o[t.s.toLowerCase()] = v.s;
    }
    return o;
  }
  return obj();
}

function regQuery(key, value) {
  return new Promise((res) => {
    if (process.platform !== 'win32') return res(null);
    execFile('reg', ['query', key, '/v', value], { windowsHide: true }, (err, out) => {
      if (err) return res(null);
      const m = out.match(/REG_SZ\s+(.+)/);
      res(m ? m[1].trim() : null);
    });
  });
}

async function findSteamPath(override) {
  if (override && fs.existsSync(override)) return override;
  const r = await regQuery('HKCU\\Software\\Valve\\Steam', 'SteamPath');
  if (r && fs.existsSync(r)) return path.normalize(r);
  for (const p of ['C:\\Program Files (x86)\\Steam', 'C:\\Program Files\\Steam']) if (fs.existsSync(p)) return p;
  return null;
}

const STEAM_SKIP = /redistributable|steamworks|steam linux runtime|proton|steamvr|dedicated server|soundtrack|\bsdk\b|benchmark|spacewar/i;

async function scanSteam(steamPath) {
  if (!steamPath) return [];
  const libs = new Set([steamPath]);
  try {
    const v = parseVdf(fs.readFileSync(path.join(steamPath, 'steamapps', 'libraryfolders.vdf'), 'utf8'));
    const lf = v.libraryfolders || {};
    for (const k of Object.keys(lf)) {
      const e = lf[k];
      if (typeof e === 'string') libs.add(e); else if (e && e.path) libs.add(e.path);
    }
  } catch {}
  const games = [], seen = new Set();
  for (const lib of libs) {
    const dir = path.join(lib, 'steamapps');
    let files = [];
    try { files = fs.readdirSync(dir).filter((f) => /^appmanifest_\d+\.acf$/.test(f)); } catch { continue; }
    for (const f of files) {
      try {
        const a = parseVdf(fs.readFileSync(path.join(dir, f), 'utf8')).appstate || {};
        if (!a.appid || !a.name || seen.has(a.appid) || a.appid === '228980' || STEAM_SKIP.test(a.name)) continue;
        if (a.stateflags && !(+a.stateflags & 4) && !+a.sizeondisk && !+a.lastupdated) continue; // still downloading, not playable yet
        seen.add(a.appid);
        games.push({ id: 'steam:' + a.appid, name: a.name, source: 'steam', system: 'steam', appid: a.appid, needsUpdate: !!(+a.stateflags & 2) || (+a.stateflags & 4 && !!+a.bytestodownload && +a.bytesdownloaded < +a.bytestodownload), installDir: a.installdir ? path.join(dir, 'common', a.installdir) : null });
      } catch {}
    }
  }
  return games;
}

// ---------- PARAM.SFO (PS3 / PS4 / Vita) ----------
function readSfo(file) {
  try {
    const b = fs.readFileSync(file);
    if (b.readUInt32BE(0) !== 0x00505346) return {};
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
  } catch { return {}; }
}

// ---------- ROM scanning ----------
function walk(dir, depth, cb) {
  let ents = [];
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of ents) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (depth > 0 && !e.name.startsWith('.')) walk(p, depth - 1, cb); }
    else cb(p, e.name);
  }
}

// Switch updates and DLC aren't games of their own (base game title IDs end in 000, updates in 800)
function isSwitchExtra(base) {
  const m = String(base).match(/\[?(0100[0-9a-f]{12})\]?/i);
  if (m && !/000$/i.test(m[1])) return true;
  return /\b(update|upd|dlc|patch)\b|\[v[1-9]\d*\]/i.test(base);
}

function cleanName(base) {
  return base.replace(/_/g, ' ').replace(/\s*[\(\[][^\)\]]*[\)\]]/g, '').replace(/\s+/g, ' ').trim() || base;
}

function scanFolderGames(sys, romDir) {
  const games = [];
  const mode = sys.ext[0];
  const tryDir = (d) => {
    if (mode === 'ps3-folder') {
      const roots = [d, path.join(d, 'PS3_GAME')];
      for (const r of roots) {
        const sfo = path.join(r, 'PARAM.SFO'), eboot = path.join(r, 'USRDIR', 'EBOOT.BIN');
        if (fs.existsSync(sfo) && fs.existsSync(eboot)) {
          const s = readSfo(sfo);
          if (s.CATEGORY === 'GD') return true;
          games.push({ name: s.TITLE || path.basename(d), path: eboot, icon: path.join(r, 'ICON0.PNG') });
          return true;
        }
      }
    } else {
      const sfo = path.join(d, 'sce_sys', 'param.sfo');
      if (fs.existsSync(sfo)) {
        const s = readSfo(sfo);
        const eboot = mode === 'ps4-folder' ? path.join(d, 'eboot.bin') : d;
        if (mode === 'ps4-folder' && !fs.existsSync(eboot)) return true;
        games.push({ name: s.TITLE || path.basename(d), path: eboot, titleId: s.TITLE_ID || path.basename(d), icon: path.join(d, 'sce_sys', mode === 'vita-folder' ? 'icon0.png' : 'icon0.png') });
        return true;
      }
    }
    return false;
  };
  const visit = (d, depth) => {
    if (tryDir(d)) return;
    if (depth <= 0) return;
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      if (e.isDirectory()) visit(path.join(d, e.name), depth - 1);
      else if (mode === 'ps3-folder' && /\.iso$/i.test(e.name)) {
        const base = path.basename(e.name, path.extname(e.name));
        games.push({ name: cleanName(base), path: path.join(d, e.name), fileBase: base });
      }
    }
  };
  visit(romDir, 3);
  return games;
}

function scanSystem(sys, romDir) {
  if (!romDir || !fs.existsSync(romDir) || !sys.ext.length) return [];
  let found = [];
  if (sys.ext[0].endsWith('-folder')) {
    found = scanFolderGames(sys, romDir);
  } else {
    const exts = new Set(sys.ext.map((e) => e.toLowerCase()));
    const m3uDirs = new Set();
    walk(romDir, 3, (p, n) => { if (n.toLowerCase().endsWith('.m3u')) m3uDirs.add(path.dirname(p)); });
    walk(romDir, 3, (p, n) => {
      const ext = path.extname(n).toLowerCase();
      if (!exts.has(ext)) return;
      if (ext === '.cue' && m3uDirs.has(path.dirname(p))) return; // multi-disc handled by .m3u
      const base = path.basename(n, path.extname(n));
      if (sys.id === 'switch' && isSwitchExtra(base)) return;
      found.push({ name: cleanName(base), path: p, fileBase: base });
    });
  }
  return found.map((g) => ({
    id: sys.id + ':' + g.path,
    name: g.name,
    source: 'rom',
    system: sys.id,
    path: g.path,
    fileBase: g.fileBase || g.name,
    titleId: g.titleId,
    icon: g.icon,
  }));
}

module.exports = { findSteamPath, scanSteam, scanSystem, cleanName, isSwitchExtra };
