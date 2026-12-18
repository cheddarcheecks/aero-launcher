// Close button: hold PS (or Xbox) and press Options (or Menu) to close whatever game is in front straight away, then Aero comes back.
// Home button: press the PlayStation button (or the Xbox / Home button) on the controller at any time,
// even in the middle of a game, and Aero Launcher comes to the front on its home screen. The game keeps running.
// Windows hides the controller from the launcher while a game has focus, so a small hidden helper reads it directly:
//  - PlayStation pads (DualSense, DualSense Edge, DualShock 4) over USB or Bluetooth, straight from the controller (HID)
//  - Xbox and XInput pads (8BitDo in X-input mode, Steam Input, DS4Windows) through XInput's Guide button
// Touchpad mouse: the same helper turns a PlayStation pad's touchpad into a laptop mouse while no game is running.
//  one finger moves the pointer, pressing the touchpad clicks, pressing with two fingers right-clicks,
//  and sliding two fingers up or down scrolls.
const { spawn } = require('child_process');

const SCRIPT = `
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -TypeDefinition @"
using System; using System.IO; using System.Threading; using System.Collections.Generic; using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;
public static class AeroHome {
  [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
  static extern SafeFileHandle CreateFile(string name, uint access, uint share, IntPtr sec, uint disp, uint flags, IntPtr tmpl);
  [StructLayout(LayoutKind.Sequential)] public struct GP { public ushort b; public byte lt; public byte rt; public short lx; public short ly; public short rx; public short ry; }
  [StructLayout(LayoutKind.Sequential)] public struct ST { public uint pkt; public GP g; }
  [DllImport("xinput1_4.dll", EntryPoint = "#100")] static extern uint GetEx(uint i, out ST s);
  [DllImport("hid.dll")] static extern bool HidD_GetFeature(SafeFileHandle h, byte[] buf, int len);
  [DllImport("hid.dll")] static extern bool HidD_GetPreparsedData(SafeFileHandle h, out IntPtr pd);
  [DllImport("hid.dll")] static extern bool HidD_FreePreparsedData(IntPtr pd);
  [StructLayout(LayoutKind.Sequential)] public struct CAPS { public ushort Usage, UsagePage, InLen, OutLen, FeatLen; [MarshalAs(UnmanagedType.ByValArray, SizeConst = 17)] public ushort[] Res; public ushort a, b, c, d, e, f, g, h, i, j; }
  [DllImport("hid.dll")] static extern int HidP_GetCaps(IntPtr pd, out CAPS caps);
  [DllImport("user32.dll")] static extern void mouse_event(uint flags, int dx, int dy, int data, UIntPtr extra);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  public static volatile bool CloseOn = true;
  public static int CloseReq = 0;           // process id of the game to close (0 = none)
  static int downFg = 0; static bool comboUsed = false; static int heldBy = 0;
  static int FgPid() { uint p; GetWindowThreadProcessId(GetForegroundWindow(), out p); return (int)p; }
  // Home button pressed: remember which game was in front. Released: go home, unless Options/Start was pressed with it (then close that game)
  static void HomeEdge(bool down, int src) {
    lock (mk) {
      if (down) { if (heldBy == 0) { heldBy = src; downFg = FgPid(); comboUsed = false; } }
      else if (heldBy == src) { heldBy = 0; if (!comboUsed) Interlocked.Increment(ref Presses); }
    }
  }
  static void OptionsEdge(int src) {
    lock (mk) { if (heldBy == src && !comboUsed && CloseOn) { comboUsed = true; Interlocked.Exchange(ref CloseReq, downFg); } }
  }
  public static int TakeClose() { return Interlocked.Exchange(ref CloseReq, 0); }
  public static volatile bool MouseOn = false;
  public static volatile float Speed = 1.6f;
  static readonly object mk = new object();
  // ask a Bluetooth pad for its full report (with touchpad data) by reading its calibration feature report
  static void Extended(string path, ushort pid) {
    try {
      using (SafeFileHandle h = CreateFile(path, 0, 3, IntPtr.Zero, 3, 0, IntPtr.Zero)) {
        if (h.IsInvalid) return;
        IntPtr pd; if (!HidD_GetPreparsedData(h, out pd)) return;
        CAPS c; HidP_GetCaps(pd, out c); HidD_FreePreparsedData(pd);
        int len = c.FeatLen > 0 ? c.FeatLen : 64;
        byte[] f = new byte[len]; f[0] = (byte)(IsDs4(pid) ? 0x02 : 0x05);
        HidD_GetFeature(h, f, len);
      }
    } catch { }
  }
  static bool IsDs4(ushort pid) { return pid == 0x05C4 || pid == 0x09CC || pid == 0x0BA0; }

  // per-pad touchpad state
  class Touch { public bool down, two, btn, right; public int lx, ly; public float fx, fy, sy; }
  static void Pointer(Touch t, bool f0, int x0, int y0, bool f1, int y1, bool press) {
    if (!MouseOn) { if (t.btn) { mouse_event(t.right ? 0x0010u : 0x0004u, 0, 0, 0, UIntPtr.Zero); t.btn = false; } t.down = false; return; }
    lock (mk) {
      bool two = f0 && f1;
      if (f0) {
        if (t.down && t.two == two) {
          int dx = x0 - t.lx, dy = y0 - t.ly;
          if (!two) {
            float sp = (float)Math.Sqrt(dx * dx + dy * dy);
            float acc = Speed * (1f + Math.Min(sp, 60f) / 40f);
            t.fx += dx * acc * 0.55f; t.fy += dy * acc * 0.55f;
            int mx = (int)t.fx, my = (int)t.fy; t.fx -= mx; t.fy -= my;
            if (mx != 0 || my != 0) mouse_event(0x0001, mx, my, 0, UIntPtr.Zero);
          } else {
            t.sy += dy; int steps = (int)(t.sy / 45f);
            if (steps != 0) { t.sy -= steps * 45f; mouse_event(0x0800, 0, 0, steps * 120, UIntPtr.Zero); }
          }
        } else { t.fx = 0; t.fy = 0; t.sy = 0; }
        t.lx = x0; t.ly = y0; t.down = true; t.two = two;
      } else t.down = false;
      if (press && !t.btn) { t.right = two; mouse_event(t.right ? 0x0008u : 0x0002u, 0, 0, 0, UIntPtr.Zero); t.btn = true; }
      else if (!press && t.btn) { mouse_event(t.right ? 0x0010u : 0x0004u, 0, 0, 0, UIntPtr.Zero); t.btn = false; }
    }
  }
  static int TX(byte[] r, int o) { return r[o + 1] | ((r[o + 2] & 0x0F) << 8); }
  static int TY(byte[] r, int o) { return (r[o + 2] >> 4) | (r[o + 3] << 4); }
  static bool TOn(byte[] r, int o) { return (r[o] & 0x80) == 0; }
  // where the touch points and the touchpad button are, by controller and report type (-1 = no touch data)
  static int TouchAt(ushort pid, byte[] r, int n, out int clickByte) {
    clickByte = -1;
    if (IsDs4(pid)) {
      if (r[0] == 0x01 && n >= 64) { clickByte = 7; return 35; }
      if (r[0] == 0x11 && n >= 66) { clickByte = 9; return 37; }
      return -1;
    }
    if (r[0] == 0x01 && n >= 64) { clickByte = 10; return 33; }
    if (r[0] == 0x31 && n >= 64) { clickByte = 11; return 34; }
    return -1;
  }
  public static int Presses = 0;
  static readonly object lk = new object();
  static Dictionary<string, bool> open = new Dictionary<string, bool>();
  static bool xiOk = true;
  static bool xiPrev = false, xiStart = false;

  // PS button bit, by controller and connection type (report id = first byte)
  static bool PsDown(ushort pid, byte[] r, int n) {
    if (n < 8) return false;
    bool ds4 = pid == 0x05C4 || pid == 0x09CC || pid == 0x0BA0;
    if (ds4) {
      if (r[0] == 0x01 && n > 7) return (r[7] & 1) != 0;   // USB, or Bluetooth basic
      if (r[0] == 0x11 && n > 9) return (r[9] & 1) != 0;   // Bluetooth full
      return false;
    }
    if (r[0] == 0x01 && n >= 64) return (r[10] & 1) != 0;  // DualSense USB
    if (r[0] == 0x01 && n > 7) return (r[7] & 1) != 0;     // DualSense Bluetooth basic
    if (r[0] == 0x31 && n > 11) return (r[11] & 1) != 0;   // DualSense Bluetooth full
    return false;
  }
  static bool OptDown(ushort pid, byte[] r, int n) {
    if (IsDs4(pid)) {
      if (r[0] == 0x01 && n > 6) return (r[6] & 0x20) != 0;
      if (r[0] == 0x11 && n > 8) return (r[8] & 0x20) != 0;
      return false;
    }
    if (r[0] == 0x01 && n >= 64) return (r[9] & 0x20) != 0;
    if (r[0] == 0x01 && n > 6) return (r[6] & 0x20) != 0;
    if (r[0] == 0x31 && n > 10) return (r[10] & 0x20) != 0;
    return false;
  }
  static int srcN = 10;
  static void Reader(string path, ushort pid) {
    try {
      using (SafeFileHandle h = CreateFile(path, 0x80000000, 3, IntPtr.Zero, 3, 0, IntPtr.Zero)) {
        if (h.IsInvalid) return;
        if (path.IndexOf("00001124", StringComparison.OrdinalIgnoreCase) >= 0) Extended(path, pid);
        using (FileStream fs = new FileStream(h, FileAccess.Read, 1, false)) {
          byte[] buf = new byte[1024]; bool prev = false, oprev = false; Touch t = new Touch(); int me = Interlocked.Increment(ref srcN);
          while (true) {
            int n = fs.Read(buf, 0, buf.Length);
            if (n <= 0) break;
            bool d = PsDown(pid, buf, n);
            if (d != prev) HomeEdge(d, me);
            prev = d;
            bool od = OptDown(pid, buf, n);
            if (od && !oprev) OptionsEdge(me);
            oprev = od;
            int cb; int o = TouchAt(pid, buf, n, out cb);
            if (o > 0 && o + 7 < n) {
              bool f0 = TOn(buf, o), f1 = TOn(buf, o + 4);
              Pointer(t, f0 || f1, f0 ? TX(buf, o) : TX(buf, o + 4), f0 ? TY(buf, o) : TY(buf, o + 4), f0 && f1, f1 ? TY(buf, o + 4) : 0, (buf[cb] & 2) != 0);
            }
          }
          Pointer(t, false, 0, 0, false, 0, false);
          if (prev) HomeEdge(false, me);
        }
      }
    } catch { }
    finally { lock (lk) { open.Remove(path); } }
  }
  public static void AddPad(string path, ushort pid) {
    lock (lk) { if (open.ContainsKey(path)) return; open[path] = true; }
    Thread t = new Thread(() => Reader(path, pid)); t.IsBackground = true; t.Start();
  }
  public static void PollXInput() {
    if (!xiOk) return;
    bool down = false, start = false;
    try { for (uint i = 0; i < 4; i++) { ST s; if (GetEx(i, out s) == 0 && (s.g.b & 0x0400) != 0) { down = true; if ((s.g.b & 0x0010) != 0) start = true; } } }
    catch { xiOk = false; return; }
    if (down != xiPrev) HomeEdge(down, 1);
    if (start && !xiStart) OptionsEdge(1);
    xiPrev = down; xiStart = start;
  }
  public static int Take() { return Interlocked.Exchange(ref Presses, 0); }
}
"@
$hidGuid = '{4d1e55b2-f16f-11cf-88cb-001111000030}'
$pids = @(0x0CE6, 0x0DF2, 0x05C4, 0x09CC, 0x0BA0)
function Find-Pads {
  Get-PnpDevice -PresentOnly -Class HIDClass | Where-Object { $_.InstanceId -match '^HID\\\\(VID_054C&PID_([0-9A-F]{4})|\\{00001124-0000-1000-8000-00805F9B34FB\\}_VID&0002054C_PID&([0-9A-F]{4}))' } | ForEach-Object {
    $p = if ($Matches[2]) { $Matches[2] } else { $Matches[3] }
    $prod = [Convert]::ToUInt16($p, 16)
    if ($pids -contains $prod) { [AeroHome]::AddPad('\\\\?\\' + ($_.InstanceId -replace '\\\\', '#') + '#' + $hidGuid, $prod) }
  }
}
Find-Pads
$tick = 0
# never close these: Windows itself, Aero Launcher, Claude, game stores and controller tools
$skip = @('explorer','aero launcher','game launcher','electron','claude','steam','steamwebhelper','eadesktop','eabackgroundservice','origin','epicgameslauncher','gamebar','xboxpcapp','ds4windows','dsx','searchhost','shellexperiencehost','startmenuexperiencehost','applicationframehost','lockapp','taskmgr','dwm','csrss','winlogon','idle','system','powershell','pwsh','cmd','windowsterminal','code')
$flags = $env:AERO_PADFLAGS
function Read-Flags { if ($flags -and (Test-Path -LiteralPath $flags)) { $t = Get-Content -LiteralPath $flags -Raw; [AeroHome]::MouseOn = ($t -match 'mouse=1'); [AeroHome]::CloseOn = ($t -match 'close=1'); if ($t -match 'speed=([0-9.]+)') { [AeroHome]::Speed = [float]$Matches[1] } } else { [AeroHome]::MouseOn = $false } }
Read-Flags
while ($true) {
  [AeroHome]::PollXInput()
  if ([AeroHome]::Take() -gt 0) { [Console]::Out.WriteLine('HOME'); [Console]::Out.Flush() }
  $cp = [AeroHome]::TakeClose()
  if ($cp -gt 0) {
    $pr = Get-Process -Id $cp -ErrorAction SilentlyContinue
    if ($pr -and $skip -notcontains $pr.ProcessName.ToLower()) {
      $nm = if ($pr.MainWindowTitle) { $pr.MainWindowTitle } else { $pr.ProcessName }
      try { $pr.Kill() } catch { Start-Process -FilePath taskkill.exe -ArgumentList '/F','/T','/PID',$cp -WindowStyle Hidden }
      [Console]::Out.WriteLine('CLOSED|' + ($nm -replace '[\\r\\n|]', ' ')); [Console]::Out.Flush()
    } else { [Console]::Out.WriteLine('HOME'); [Console]::Out.Flush() }
  }
  $tick++
  if ($tick % 10 -eq 0) { Read-Flags }
  if ($tick -ge 200) { $tick = 0; Find-Pads }
  Start-Sleep -Milliseconds 50
}
`;

let onClosed = null;
function onClose(cb) { onClosed = cb; }
let proc = null, onHome = null, wanted = false, restarts = 0, flagsFile = null, lastFlags = '';
// what the helper should do right now (touchpad mouse on or off, and its speed); it rereads this twice a second
function setFlags(file, f) {
  flagsFile = file;
  const t = 'mouse=' + (f.mouse ? 1 : 0) + '\nspeed=' + (Number(f.speed) || 1.6) + '\nclose=' + (f.close ? 1 : 0) + '\n';
  if (t === lastFlags) return; lastFlags = t;
  try { require('fs').writeFileSync(file, t); } catch {}
}

function start(cb) {
  onHome = cb; wanted = true;
  if (process.platform !== 'win32' || proc) return;
  try {
    proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', SCRIPT], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, AERO_PADFLAGS: flagsFile || '' } });
    let buf = '';
    proc.stdout.on('data', (d) => {
      buf += d; let i;
      while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line === 'HOME' && onHome) onHome(); else if (line.startsWith('CLOSED|') && onClosed) onClosed(line.slice(7)); }
    });
    proc.on('exit', () => {
      proc = null;
      // if the helper stops by itself, start it again (a few times at most)
      if (wanted && restarts < 5) { restarts++; setTimeout(() => { if (wanted && !proc) start(onHome); }, 3000); }
    });
  } catch { proc = null; }
}
function stop() { wanted = false; if (proc) { try { proc.kill(); } catch {} proc = null; } }
const running = () => !!proc;

module.exports = { start, stop, running, setFlags, onClose, SCRIPT };
