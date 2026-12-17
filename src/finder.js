// "Find all my games": looks through every drive for console games (ROMs and disc images), emulators
// and PC games that aren't in Steam, Epic, the Xbox app or another launcher. Runs in small steps so
// the launcher stays smooth while it works, and can be stopped at any time.
const fs = require('fs');
const path = require('path');
const os = require('os');
const detect = require('./detect');
const more = require('./more');

// folders that never hold games (Windows itself, programs' own data, caches and other launchers' libraries, which are found separately)
const SKIP = /^(windows|winsxs|\$recycle\.bin|system volume information|recovery|perflogs|msocache|config\.msi|programdata|appdata|application data|node_modules|\.git|\.cache|\.vscode|site-packages|__pycache__|steamapps|steamlibrary|windowsapps|xboxgames|epic games|gog galaxy|origin games|ea games|ubisoft game launcher|battle\.net|riot games|temp|tmp|cache|caches|shadercache|crashdumps|drivers?|intel|amd|nvidia|nvidia corporation|microsoft.*|windows .*|common files|internet explorer|reference assemblies|dotnet|java|python\d*|android|\.android|\.gradle|\.npm|\.nuget|\.rustup|\.cargo|go|covers|thumbnails|game launcher)$/i;
// signs that a folder is an installed PC game (a game engine's files next to an .exe)
const ENGINE = /^(unityplayer\.dll|gameassembly\.dll|steam_api(64)?\.dll|eossdk-win64-shipping\.dll|galaxy(64)?\.dll|xinput1_3\.dll|fmod(studio)?\.dll|bink2w64\.dll|binkw64\.dll|d3dx9_43\.dll|renpy|nw\.dll|libgodot.*|.*\.pck)$/i;

function roots() {
  if (process.platform === 'win32') return 'CDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((l) => l + ':\\').filter((d) => { try { return fs.existsSync(d); } catch { return false; } });
  const home = os.homedir();
  const out = [home];
  for (const d of process.platform === 'darwin' ? ['/Volumes', '/Applications'] : ['/media', '/mnt', '/run/media']) if (fs.existsSync(d)) out.push(d);
  return out;
}

async function findAll({ known = [], onProgress, cancelled = () => false, maxDirs = 400000, depth = 9, rootList } = {}) {
  const romDirs = new Map(); // folder -> number of games
  const pcGames = [];
  const emulators = {};
  const knownLow = known.map((k) => String(k).toLowerCase());
  let dirs = 0, last = 0, files = 0;
  const visit = async (d, lvl) => {
    if (cancelled() || dirs > maxDirs) return;
    dirs++;
    if (Date.now() - last > 400) { last = Date.now(); onProgress && onProgress({ dirs, games: [...romDirs.values()].reduce((a, b) => a + b, 0) + pcGames.length, where: d }); await new Promise((r) => setImmediate(r)); }
    // a whole game in a folder (PS3 / PS4 / Switch / Wii U style)
    try { const fg = detect.detectFolder(d); if (fg) { if (!fg.skip) romDirs.set(path.dirname(d), (romDirs.get(path.dirname(d)) || 0) + 1); return; } } catch {}
    let ents;
    try { ents = await fs.promises.readdir(d, { withFileTypes: true }); } catch { return; }
    let roms = 0, exe = false, engine = false;
    for (const e of ents) {
      if (!e.isFile()) continue;
      files++;
      const n = e.name;
      if (/\.exe$/i.test(n)) {
        exe = true;
        for (const [ids, re] of detect.EMULATORS) if (re.test(n)) for (const id of ids) emulators[id] = emulators[id] || path.join(d, n);
        continue;
      }
      if (ENGINE.test(n)) { engine = true; continue; }
      if (/\.(part|crdownload|!qb|tmp|download|bin|dll|txt|ini|log|json|xml|cfg|dat|png|jpe?g|mp[34]|mkv|avi|pdf|docx?|zip|rar|7z)$/i.test(n)) continue;
      try { if (detect.detectFile(path.join(d, n))) roms++; } catch {}
    }
    if (roms) romDirs.set(d, (romDirs.get(d) || 0) + roms);
    // a PC game: an .exe with a game engine's files, or a "<Game>_Data" / "Engine" folder beside it
    if (exe && !engine) engine = ents.some((e) => e.isDirectory() && (/_data$/i.test(e.name) || /^engine$/i.test(e.name))); // Unity's "<Game>_Data" or Unreal's "Engine" folder
    if (exe && engine && !knownLow.some((k) => k.startsWith(d.toLowerCase()) || d.toLowerCase().startsWith(k))) {
      const name = more.cleanFolderName(path.basename(d)) || path.basename(d);
      const target = more.bestExe(d, name);
      if (target) { pcGames.push({ dir: d, name, target }); return; } // don't look inside a game's own folders
    }
    if (lvl <= 0) return;
    for (const e of ents) {
      if (!e.isDirectory() || e.isSymbolicLink() || e.name.startsWith('.') || e.name.startsWith('$') || SKIP.test(e.name)) continue;
      await visit(path.join(d, e.name), lvl - 1);
      if (cancelled()) return;
    }
  };
  for (const r of rootList || roots()) { await visit(r, depth); if (cancelled()) break; }
  // one entry per games folder
  // (the launcher looks 4 folders deep inside each one, so a sub-folder nearer than that is covered already)
  const depthOf = (p) => p.split(/[\\/]+/).filter(Boolean).length;
  const keep = [];
  for (const d of [...romDirs.keys()].sort((a, b) => a.length - b.length)) if (!keep.some((p) => d.toLowerCase().startsWith(p.toLowerCase() + path.sep) && depthOf(d) - depthOf(p) <= 3)) keep.push(d);
  return { romDirs: keep, romCount: [...romDirs.values()].reduce((a, b) => a + b, 0), pcGames, emulators, dirs, cancelled: cancelled() };
}

module.exports = { findAll };
