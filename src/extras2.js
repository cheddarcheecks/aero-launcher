// Aero Launcher: auto-updates, layout sharing, quick capture and achievement pop-ups.
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');

const REPO_RAW = 'https://raw.githubusercontent.com/cheddarcheecks/aero-launcher/main/downloads/';
const cmpVer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; };

/* ---------------- Auto-updates (from the GitHub repo) ---------------- */
async function checkUpdate(net, current) {
  try {
    const r = await net.fetch(REPO_RAW + 'version.json?t=' + Date.now(), { headers: { 'Cache-Control': 'no-cache' } });
    if (!r.ok) return { ok: false };
    const j = await r.json();
    return { ok: true, current, latest: j.version, newer: cmpVer(j.version, current) > 0, notes: j.notes || '', asar: j.asar, sha256: j.sha256, apk: j.apk, apkVersion: j.apkVersion };
  } catch { return { ok: false }; }
}
// downloads the new app file next to the current one; it's swapped in when the launcher restarts
async function downloadUpdate(net, info, appPath, onPct) {
  if (!info || !info.asar || !/\.asar$/.test(appPath)) return { ok: false, error: 'Updates only work in the installed launcher.' };
  try {
    const r = await net.fetch(REPO_RAW + info.asar + '?t=' + Date.now());
    if (!r.ok) return { ok: false, error: 'Couldn’t download the update.' };
    const total = +r.headers.get('content-length') || 0; const chunks = []; let got = 0;
    const reader = r.body.getReader();
    for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(Buffer.from(value)); got += value.length; if (total && onPct) onPct(Math.round(got / total * 100)); }
    const buf = Buffer.concat(chunks);
    if (info.sha256 && crypto.createHash('sha256').update(buf).digest('hex') !== info.sha256) return { ok: false, error: 'The download was damaged. Try again.' };
    const dest = appPath + '.update';
    // write through original-fs so Electron doesn't treat the .asar as a folder
    require('original-fs').writeFileSync(dest, buf);
    return { ok: true, file: dest };
  } catch (e) { return { ok: false, error: 'Couldn’t download the update.' }; }
}
// after the launcher closes: back up the old app file, put the new one in, open the launcher again
function applyUpdateAndRestart(app, appPath) {
  const dir = path.dirname(appPath); const exe = process.execPath;
  if (process.platform === 'win32') {
    const script = path.join(os.tmpdir(), 'aero-update.cmd');
    const exeName = path.basename(exe);
    // Wait for the old launcher to really close (its app file stays locked until then), retrying the swap for up to
    // 30 seconds and closing any copy that is stuck. Only start the launcher again once the new file is in place.
    fs.writeFileSync(script, [
      '@echo off', `cd /d "${dir}"`, 'ping -n 3 127.0.0.1 >nul',
      'copy /y "app.asar" "app backup before auto-update.asar" >nul', `copy /y "${path.join(app.getPath('userData'), 'config.json')}" "${path.join(app.getPath('userData'), 'config backup before auto-update.json')}" >nul`, 'set n=0', ':try',
      'move /y "app.asar.update" "app.asar" >nul 2>&1', 'if not exist "app.asar.update" goto done',
      'set /a n=n+1', `if %n%==10 taskkill /im "${exeName}" /f >nul 2>&1`, 'if %n% geq 30 goto done',
      'ping -n 2 127.0.0.1 >nul', 'goto try', ':done', `start "" "${exe}" --after-update`, ''].join('\r\n'));
    spawn('cmd.exe', ['/c', script], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  } else {
    const q = (s) => "'" + s.replace(/'/g, "'\\''") + "'";
    const relaunch = process.platform === 'darwin' ? `open ${q(exe.replace(/\/Contents\/MacOS\/.*$/, ''))}` : `${q(exe)} &`;
    spawn('sh', ['-c', `sleep 2; cd ${q(dir)}; cp app.asar 'app backup before auto-update.asar'; mv app.asar.update app.asar; ${relaunch}`], { detached: true, stdio: 'ignore' }).unref();
  }
  app.quit();
  setTimeout(() => app.exit(0), 3000); // never let anything hold the old copy open
}

/* ---------------- Quick capture: Xbox Game Bar does the capturing ---------------- */
// Win + Alt + PrtScn takes a screenshot of the game; Win + Alt + G saves the last 30 seconds (background recording must be on).
const KEYS_CS = `Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices;
public static class AeroKeys { [DllImport("user32.dll")] static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);
  public static void Combo(byte key) { keybd_event(0x5B,0,0,UIntPtr.Zero); keybd_event(0x12,0,0,UIntPtr.Zero); keybd_event(key,0,0,UIntPtr.Zero); keybd_event(key,0,2,UIntPtr.Zero); keybd_event(0x12,0,2,UIntPtr.Zero); keybd_event(0x5B,0,2,UIntPtr.Zero); } }
"@
`;
function capture(kind) {
  if (process.platform !== 'win32') return false;
  const key = kind === 'clip' ? '0x47' : '0x2C';
  execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', KEYS_CS + `[AeroKeys]::Combo(${key})`], { windowsHide: true, timeout: 15000 }, () => {});
  return true;
}

/* ---------------- Achievement pop-ups ---------------- */
class AchWatch {
  constructor(fetchList, onNew) { this.fetchList = fetchList; this.onNew = onNew; this.w = new Map(); }
  async start(game) {
    this.stop(game.id);
    const first = await this.fetchList(game).catch(() => null);
    if (!first || !first.ok) return;
    const seen = new Set(first.list.filter((a) => a.done).map((a) => a.name));
    const timer = setInterval(async () => {
      const r = await this.fetchList(game).catch(() => null); if (!r || !r.ok) return;
      for (const a of r.list) if (a.done && !seen.has(a.name)) { seen.add(a.name); this.onNew(game, a, r); }
    }, 75000);
    this.w.set(game.id, timer);
  }
  stop(id) { clearInterval(this.w.get(id)); this.w.delete(id); }
}

module.exports = { checkUpdate, downloadUpdate, applyUpdateAndRestart, capture, AchWatch, cmpVer };
