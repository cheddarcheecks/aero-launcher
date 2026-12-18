// PC tools for Aero Launcher: GPU monitor, PC stats, junk cleaner, heavy apps, gaming power mode.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

const run = (exe, args, opts = {}) => new Promise((res) => {
  execFile(exe, args, { windowsHide: true, timeout: opts.timeout || 8000, maxBuffer: 8 * 1024 * 1024 }, (err, out) => res(err ? null : String(out)));
});
const ps = (script, timeout) => run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { timeout: timeout || 15000 });

/* ---------- GPU (NVIDIA) ---------- */
let smiPath;
function findSmi() {
  if (smiPath !== undefined) return smiPath;
  const c = [path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'nvidia-smi.exe'), 'C:\\Program Files\\NVIDIA Corporation\\NVSMI\\nvidia-smi.exe'];
  smiPath = c.find((p) => { try { return fs.existsSync(p); } catch { return false; } }) || null;
  return smiPath;
}
async function gpuStats() {
  const smi = findSmi();
  if (!smi) return { ok: false, reason: 'No NVIDIA graphics found (nvidia-smi is missing).' };
  const fields = ['name', 'power.draw', 'power.limit', 'enforced.power.limit', 'temperature.gpu', 'utilization.gpu', 'clocks.gr', 'memory.used', 'memory.total', 'fan.speed', 'pstate'];
  const out = await run(smi, ['--query-gpu=' + fields.join(','), '--format=csv,noheader,nounits'], { timeout: 5000 });
  if (!out) return { ok: false, reason: "Couldn't read the graphics card." };
  const v = out.split(/\r?\n/)[0].split(',').map((s) => s.trim());
  const num = (s) => { const n = parseFloat(s); return isFinite(n) ? n : null; };
  return {
    ok: true, name: v[0], watts: num(v[1]), limit: num(v[3]) || num(v[2]), temp: num(v[4]), usage: num(v[5]),
    clock: num(v[6]), vramUsed: num(v[7]), vramTotal: num(v[8]), fan: num(v[9]), pstate: v[10],
  };
}

/* ---------- CPU / RAM / disks ---------- */
let lastCpu = null;
function cpuPercent() {
  const t = os.cpus().reduce((a, c) => { for (const k in c.times) a[k] = (a[k] || 0) + c.times[k]; return a; }, {});
  const total = Object.values(t).reduce((a, b) => a + b, 0), idle = t.idle;
  let pct = null;
  if (lastCpu) { const dt = total - lastCpu.total, di = idle - lastCpu.idle; pct = dt > 0 ? Math.round(100 * (1 - di / dt)) : null; }
  lastCpu = { total, idle };
  return pct;
}
async function sysStats() {
  const disks = [];
  for (const l of process.platform === 'win32' ? 'CDEFGH' : '/') {
    const root = process.platform === 'win32' ? l + ':\\' : '/';
    try { const s = await fs.promises.statfs(root); disks.push({ drive: process.platform === 'win32' ? l + ':' : '/', free: s.bavail * s.bsize, total: s.blocks * s.bsize }); } catch {}
  }
  return { cpu: cpuPercent(), cpuName: (os.cpus()[0] || {}).model, ramUsed: os.totalmem() - os.freemem(), ramTotal: os.totalmem(), uptime: os.uptime(), disks };
}

/* ---------- junk cleaner (never touches videos) ---------- */
const VIDEO = /\.(mp4|mkv|mov|avi|wmv|webm|m4v|flv|mpg|mpeg|ts|m2ts|3gp|ogv)$/i;
function junkPlaces(userData) {
  const L = process.env.LOCALAPPDATA || '';
  return [
    { id: 'temp', name: 'Temporary files', dir: os.tmpdir(), minAgeH: 24 },
    { id: 'crash', name: 'Crash reports', dir: L && path.join(L, 'CrashDumps'), minAgeH: 0 },
    { id: 'wer', name: 'Windows error reports', dir: L && path.join(L, 'Microsoft', 'Windows', 'WER', 'ReportArchive'), minAgeH: 0 },
    { id: 'thumbs', name: 'Old thumbnail cache', dir: L && path.join(L, 'Microsoft', 'Windows', 'Explorer'), match: /^thumbcache_.*\.db$/i, minAgeH: 0 },
    { id: 'launcher', name: "Aero Launcher's web cache", dir: userData && path.join(userData, 'Cache'), minAgeH: 0 },
    { id: 'launcher2', name: "Aero Launcher's code cache", dir: userData && path.join(userData, 'Code Cache'), minAgeH: 0 },
  ].filter((p) => p.dir);
}
async function walkFiles(dir, cb, depth = 6) {
  let ents;
  try { ents = await fs.promises.readdir(dir, { withFileTypes: true }); } catch { return; }
  for (const e of ents) {
    const p = path.join(dir, e.name);
    if (e.isSymbolicLink()) continue;
    if (e.isDirectory()) { if (depth > 0) await walkFiles(p, cb, depth - 1); }
    else if (e.isFile()) { try { const st = await fs.promises.stat(p); await cb(p, st, e.name); } catch {} }
  }
}
async function junkScan(userData, doDelete) {
  const now = Date.now(), items = [];
  let total = 0, freed = 0, skipped = 0;
  for (const pl of junkPlaces(userData)) {
    let size = 0, files = 0;
    await walkFiles(pl.dir, async (p, st, name) => {
      if (VIDEO.test(name)) return; // videos are never removed
      if (pl.match && !pl.match.test(name)) return;
      if (pl.minAgeH && now - st.mtimeMs < pl.minAgeH * 3600e3) return;
      if (doDelete) { try { await fs.promises.unlink(p); freed += st.size; } catch { skipped++; } }
      else { size += st.size; files++; }
    }, pl.match ? 0 : 6);
    if (!doDelete) { items.push({ id: pl.id, name: pl.name, size, files }); total += size; }
  }
  return doDelete ? { freed, skipped } : { total, items };
}

/* ---------- heavy apps ---------- */
const PROTECT = /^(system|idle|registry|smss|csrss|wininit|winlogon|services|lsass|svchost|fontdrvhost|dwm|explorer|sihost|ctfmon|taskhostw|searchhost|startmenuexperiencehost|shellexperiencehost|runtimebroker|textinputhost|audiodg|spoolsv|memory compression|securityhealthservice|msmpeng|nissrv|wudfhost|dllhost|conhost|lsaiso|smartscreen|nvcontainer|nvdisplay\.container|igfxem|amdrsserv|steam|steamwebhelper|gameoverlayui|aero launcher|game launcher|electron|powershell|nvidia-smi)\.?(exe)?$/i;
async function heavyApps() {
  const out = await run('tasklist', ['/fo', 'csv', '/nh']);
  if (!out) return [];
  const by = {};
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(/^"([^"]+)","(\d+)","[^"]*","\d+","([\d,. ]+)\s*K"/);
    if (!m) continue;
    const name = m[1], kb = parseInt(m[3].replace(/[^\d]/g, ''), 10) || 0;
    if (PROTECT.test(name) || PROTECT.test(name.replace(/\.exe$/i, ''))) continue;
    (by[name] = by[name] || { name, mem: 0, count: 0 }).mem += kb * 1024; by[name].count++;
  }
  return Object.values(by).sort((a, b) => b.mem - a.mem).slice(0, 8);
}
async function closeApp(name) {
  if (name && !/\.exe$/i.test(name)) name += '.exe';
  if (!/^[\w .()+-]+\.exe$/i.test(name) || PROTECT.test(name)) return false;
  const soft = await run('taskkill', ['/im', name, '/t']);
  await new Promise((r) => setTimeout(r, 1500));
  const still = await run('tasklist', ['/fi', `IMAGENAME eq ${name}`, '/fo', 'csv', '/nh']);
  if (still && still.toLowerCase().includes(name.toLowerCase())) await run('taskkill', ['/im', name, '/t', '/f']);
  return soft != null || true;
}

/* ---------- gaming power mode (Windows "Best performance") ---------- */
const OVERLAY_BEST = 'ded574b5-45a0-4f42-8737-46345c09c238';
const POWER_CS = `Add-Type -Namespace Aero -Name Pw -MemberDefinition '[DllImport("powrprof.dll")] public static extern uint PowerGetEffectiveOverlayScheme(out Guid g); [DllImport("powrprof.dll")] public static extern uint PowerSetActiveOverlayScheme(Guid g);';`;
async function getPowerMode() {
  const out = await ps(`${POWER_CS} $g=[Guid]::Empty; [void][Aero.Pw]::PowerGetEffectiveOverlayScheme([ref]$g); $g.ToString()`);
  return out ? out.trim() : null;
}
async function setPowerMode(guid) {
  if (!/^[0-9a-f-]{36}$/i.test(guid)) return false;
  const out = await ps(`${POWER_CS} [Aero.Pw]::PowerSetActiveOverlayScheme([Guid]'${guid}')`);
  return out != null && out.trim() === '0';
}
let savedMode = null;
async function boostOn() {
  if (process.platform !== 'win32') return false;
  const cur = await getPowerMode();
  if (cur && cur.toLowerCase() !== OVERLAY_BEST) savedMode = cur;
  return setPowerMode(OVERLAY_BEST);
}
async function boostOff() {
  if (!savedMode) return false;
  const m = savedMode; savedMode = null;
  return setPowerMode(m);
}

/* ---------- free up RAM, CPU and GPU ---------- */
const SKIP_PS = "'System','Idle','Registry','smss','csrss','wininit','winlogon','services','lsass','svchost','fontdrvhost','dwm','explorer','sihost','ctfmon','taskhostw','SearchHost','StartMenuExperienceHost','ShellExperienceHost','RuntimeBroker','TextInputHost','audiodg','spoolsv','Memory Compression','MsMpEng','NisSrv','SecurityHealthService','conhost','LsaIso','Aero Launcher','Game Launcher','powershell','nvcontainer','NVDisplay.Container','steam','steamwebhelper','gameoverlayui','Discord'";
// Which apps are busy right now: CPU % over one second and GPU % from Windows' own counters
async function busyApps() {
  const out = await ps(`$ErrorActionPreference='SilentlyContinue'
$n=[Environment]::ProcessorCount
$a=@{}; Get-Process | ForEach-Object { $a[$_.Id]=$_.TotalProcessorTime.TotalMilliseconds }
Start-Sleep -Milliseconds 1000
$cpu=@{}; Get-Process | ForEach-Object { if($a.ContainsKey($_.Id)){ $d=($_.TotalProcessorTime.TotalMilliseconds-$a[$_.Id])/10/$n; $k=$_.ProcessName; if(-not $cpu[$k]){$cpu[$k]=0}; $cpu[$k]+=$d } }
$gpu=@{}
try { (Get-Counter '\\GPU Engine(*engtype_3D)\\Utilization Percentage' -ErrorAction Stop).CounterSamples | ForEach-Object { if($_.InstanceName -match 'pid_(\\d+)_'){ $p=Get-Process -Id ([int]$matches[1]) -ErrorAction SilentlyContinue; if($p){ $k=$p.ProcessName; if(-not $gpu[$k]){$gpu[$k]=0}; $gpu[$k]+=$_.CookedValue } } } } catch {}
$mem=@{}; Get-Process | ForEach-Object { $k=$_.ProcessName; if(-not $mem[$k]){$mem[$k]=0}; $mem[$k]+=$_.WorkingSet64 }
[pscustomobject]@{ cpu=$cpu; gpu=$gpu; mem=$mem } | ConvertTo-Json -Compress -Depth 3`, 25000);
  try {
    const j = JSON.parse(out);
    const skip = new Set(SKIP_PS.replace(/'/g, '').split(',').map((x) => x.toLowerCase()));
    const list = (o) => Object.entries(o || {}).filter(([k]) => !skip.has(k.toLowerCase()) && !/^(idle|_total)$/i.test(k)).map(([k, v]) => ({ name: k, pct: Math.round(v * 10) / 10, mem: (j.mem || {})[k] || 0 }));
    return { ok: true, cpu: list(j.cpu).sort((a, b) => b.pct - a.pct).filter((x) => x.pct >= 0.5).slice(0, 8), gpu: list(j.gpu).sort((a, b) => b.pct - a.pct).filter((x) => x.pct >= 0.5).slice(0, 8) };
  } catch { return { ok: false, cpu: [], gpu: [] }; }
}
// Trim memory that background apps are holding but not using, and turn their priority down
let lowered = [];
async function freeUp(opts = {}) {
  if (process.platform !== 'win32') return { ok: false };
  const before = os.freemem();
  const out = await ps(`$ErrorActionPreference='SilentlyContinue'
Add-Type -Namespace Aero -Name Mem -MemberDefinition '[DllImport("psapi.dll")] public static extern bool EmptyWorkingSet(IntPtr h); [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);'
$skip=@(${SKIP_PS})
$fgp=[uint32]0; [void][Aero.Mem]::GetWindowThreadProcessId([Aero.Mem]::GetForegroundWindow(), [ref]$fgp)
$keepP=@(${[].concat(opts.keepPids || []).map((n) => Number(n) | 0).filter(Boolean).join(',') || '0'})
$keepD=@(${[].concat(opts.keepDirs || []).map((d) => "'" + String(d).toLowerCase().replace(/[\\/]+$/, '').replace(/'/g, "''") + "\\'").join(',') || "'::none::'"}, '\\steamapps\\common\\', '\\xboxgames\\', '\\windowsapps\\')
function Test-Game($p) { if ($p.Id -eq $fgp -or $keepP -contains $p.Id) { return $true }; $x=''; try { $x=[string]$p.Path } catch {}; if (-not $x) { return $false }; $x=$x.ToLower(); foreach($d in $keepD){ if($d -match '^[a-z]:' -and $x.StartsWith($d)){ return $true }; if($d -notmatch '^[a-z]:' -and $x.Contains($d)){ return $true } }; return $false }
$me=(Get-Process -Id $PID).SessionId
$trimmed=0; $low=@()
$busy=@{}
$a=@{}; Get-Process | ForEach-Object { $a[$_.Id]=$_.TotalProcessorTime.TotalMilliseconds }
Start-Sleep -Milliseconds 700
Get-Process | Where-Object { $_.SessionId -eq $me -and $skip -notcontains $_.ProcessName -and -not (Test-Game $_) } | ForEach-Object {
  try { if([Aero.Mem]::EmptyWorkingSet($_.Handle)){ $trimmed++ } } catch {}
  ${opts.lowerPriority === false ? '' : `if($a.ContainsKey($_.Id)){ $d=($_.TotalProcessorTime.TotalMilliseconds-$a[$_.Id]); if($d -gt 20 -and $_.PriorityClass -eq 'Normal' -and $_.MainWindowHandle -ne 0){ try { $_.PriorityClass='BelowNormal'; $low+=$_.Id } catch {} } }`}
}
[pscustomobject]@{ trimmed=$trimmed; lowered=$low } | ConvertTo-Json -Compress`, 40000);
  await new Promise((r) => setTimeout(r, 800));
  let j = {}; try { j = JSON.parse(out) || {}; } catch {}
  const ids = [].concat(j.lowered || []).map(Number).filter(Boolean);
  lowered = [...new Set([...lowered, ...ids])];
  const gpuPaused = opts.pauseWallpaper === false ? [] : await pauseWallpapers().catch(() => []);
  return { ok: true, freed: Math.max(0, os.freemem() - before), trimmed: j.trimmed || 0, lowered: ids.length, gpuPaused };
}
// GPU: animated-wallpaper apps draw on the graphics card all the time, even under a game. Pause them (they have
// their own pause command) and play them again when you're back in the launcher.
let pausedWall = [];
async function pauseWallpapers() {
  if (process.platform !== 'win32') return [];
  const out = await ps(`$ErrorActionPreference='SilentlyContinue'; $r=@(); foreach($n in 'wallpaper64','wallpaper32'){ $p=Get-Process -Name $n | Select-Object -First 1; if($p -and $p.Path){ $r+=$p.Path } }; $r -join "\n"`, 15000);
  const exes = String(out || '').split(/\r?\n/).map((x) => x.trim()).filter((x) => /wallpaper(32|64)\.exe$/i.test(x));
  for (const exe of exes) await run(exe, ['-control', 'pause']);
  pausedWall = [...new Set([...pausedWall, ...exes])];
  return exes.length ? ['Wallpaper Engine'] : [];
}
async function resumeWallpapers() {
  const exes = pausedWall; pausedWall = [];
  for (const exe of exes) await run(exe, ['-control', 'play']);
  return exes.length;
}
// Put background apps back to normal priority
async function restorePriority() {
  resumeWallpapers().catch(() => {});
  if (!lowered.length || process.platform !== 'win32') return 0;
  const ids = lowered; lowered = [];
  await ps(`$ErrorActionPreference='SilentlyContinue'; foreach($i in @(${ids.join(',')})){ try { (Get-Process -Id $i).PriorityClass='Normal' } catch {} }`);
  return ids.length;
}

// Browsers (Opera, Chrome, Edge, Firefox, Brave, Vivaldi): give back RAM they aren't using and turn them down while a game runs
const BROWSERS = "'opera','chrome','msedge','firefox','brave','vivaldi','browser'";
async function shrinkBrowsers() {
  if (process.platform !== 'win32') return { ok: false };
  const out = await ps(`$ErrorActionPreference='SilentlyContinue'
Add-Type -Namespace Aero -Name Mem2 -MemberDefinition '[DllImport("psapi.dll")] public static extern bool EmptyWorkingSet(IntPtr h);'
$me=(Get-Process -Id $PID).SessionId
$before=0; $after=0; $low=@(); $n=0
$ps=@(Get-Process -Name @(${BROWSERS}) | Where-Object { $_.SessionId -eq $me })
foreach($p in $ps){ $before+=$p.WorkingSet64; try { [void][Aero.Mem2]::EmptyWorkingSet($p.Handle); $n++ } catch {}; try { if($p.PriorityClass -eq 'Normal'){ $p.PriorityClass='BelowNormal'; $low+=$p.Id } } catch {} }
Start-Sleep -Milliseconds 400
foreach($p in $ps){ try { $p.Refresh(); $after+=$p.WorkingSet64 } catch {} }
[pscustomobject]@{ n=$n; before=$before; after=$after; lowered=$low } | ConvertTo-Json -Compress`, 30000);
  let j = {}; try { j = JSON.parse(out) || {}; } catch {}
  const ids = [].concat(j.lowered || []).map(Number).filter(Boolean);
  lowered = [...new Set([...lowered, ...ids])];
  return { ok: true, processes: j.n || 0, freed: Math.max(0, (j.before || 0) - (j.after || 0)) };
}

/* ---------- screen mode (resolution / refresh rate) per game ---------- */
const DISP_CS = `Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class AeroDisp {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
  public struct DEVMODE {
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmDeviceName;
    public short dmSpecVersion; public short dmDriverVersion; public short dmSize; public short dmDriverExtra; public int dmFields;
    public int dmPositionX; public int dmPositionY; public int dmDisplayOrientation; public int dmDisplayFixedOutput;
    public short dmColor; public short dmDuplex; public short dmYResolution; public short dmTTOption; public short dmCollate;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmFormName;
    public short dmLogPixels; public int dmBitsPerPel; public int dmPelsWidth; public int dmPelsHeight; public int dmDisplayFlags; public int dmDisplayFrequency;
    public int dmICMMethod; public int dmICMIntent; public int dmMediaType; public int dmDitherType; public int dmReserved1; public int dmReserved2; public int dmPanningWidth; public int dmPanningHeight;
  }
  [DllImport("user32.dll", CharSet = CharSet.Ansi)] public static extern bool EnumDisplaySettings(string dev, int mode, ref DEVMODE dm);
  [DllImport("user32.dll", CharSet = CharSet.Ansi)] public static extern int ChangeDisplaySettings(ref DEVMODE dm, int flags);
  [DllImport("user32.dll", EntryPoint = "ChangeDisplaySettingsA")] public static extern int ResetDisplay(IntPtr dm, int flags);
  public static DEVMODE Make() { DEVMODE d = new DEVMODE(); d.dmSize = (short)Marshal.SizeOf(typeof(DEVMODE)); return d; }
}
'@`;
async function displayModes() {
  if (process.platform !== 'win32') return { ok: false, modes: [] };
  const out = await ps(`${DISP_CS}
$cur=[AeroDisp]::Make(); [void][AeroDisp]::EnumDisplaySettings($null, -1, [ref]$cur)
$m=@{}; $i=0; $d=[AeroDisp]::Make()
while([AeroDisp]::EnumDisplaySettings($null, $i, [ref]$d)) { if($d.dmBitsPerPel -ge 32 -and $d.dmPelsWidth -ge 1024){ $m["$($d.dmPelsWidth)x$($d.dmPelsHeight)@$($d.dmDisplayFrequency)"]=1 }; $i++; $d=[AeroDisp]::Make() }
[pscustomobject]@{ current="$($cur.dmPelsWidth)x$($cur.dmPelsHeight)@$($cur.dmDisplayFrequency)"; modes=@($m.Keys) } | ConvertTo-Json -Compress`, 20000);
  try {
    const j = JSON.parse(out);
    const parse = (k) => { const m = String(k).match(/^(\d+)x(\d+)@(\d+)$/); return m ? { w: +m[1], h: +m[2], hz: +m[3] } : null; };
    const modes = [].concat(j.modes || []).map(parse).filter(Boolean).sort((a, b) => b.w * b.h - a.w * a.h || b.hz - a.hz);
    return { ok: true, current: parse(j.current), modes };
  } catch { return { ok: false, modes: [] }; }
}
let screenChanged = false;
async function setScreenMode(m) {
  if (process.platform !== 'win32' || !m || !(m.w > 0 && m.h > 0 && m.hz > 0)) return false;
  const out = await ps(`${DISP_CS}
$d=[AeroDisp]::Make(); [void][AeroDisp]::EnumDisplaySettings($null, -1, [ref]$d)
$d.dmPelsWidth=${m.w | 0}; $d.dmPelsHeight=${m.h | 0}; $d.dmDisplayFrequency=${m.hz | 0}; $d.dmFields = 0x80000 -bor 0x100000 -bor 0x400000
[AeroDisp]::ChangeDisplaySettings([ref]$d, 0)`, 20000);
  const ok = out != null && out.trim() === '0';
  if (ok) screenChanged = true;
  return ok;
}
// Back to the normal Windows screen settings (the changes above are never saved, so this undoes them)
async function resetScreenMode() {
  if (!screenChanged || process.platform !== 'win32') return false;
  screenChanged = false;
  await ps(`${DISP_CS}
[AeroDisp]::ResetDisplay([IntPtr]::Zero, 0)`, 20000);
  return true;
}

module.exports = { displayModes, setScreenMode, resetScreenMode, shrinkBrowsers, gpuStats, sysStats, junkScan, heavyApps, closeApp, boostOn, boostOff, getPowerMode, busyApps, freeUp, restorePriority };
