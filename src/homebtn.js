// Home button: press the PlayStation button (or the Xbox / Home button) on the controller at any time,
// even in the middle of a game, and Aero Launcher comes to the front on its home screen. The game keeps running.
// Windows hides the controller from the launcher while a game has focus, so a small hidden helper reads it directly:
//  - PlayStation pads (DualSense, DualSense Edge, DualShock 4) over USB or Bluetooth, straight from the controller (HID)
//  - Xbox and XInput pads (8BitDo in X-input mode, Steam Input, DS4Windows) through XInput's Guide button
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
  public static int Presses = 0;
  static readonly object lk = new object();
  static Dictionary<string, bool> open = new Dictionary<string, bool>();
  static bool xiOk = true;
  static bool xiPrev = false;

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
  static void Reader(string path, ushort pid) {
    try {
      using (SafeFileHandle h = CreateFile(path, 0x80000000, 3, IntPtr.Zero, 3, 0, IntPtr.Zero)) {
        if (h.IsInvalid) return;
        using (FileStream fs = new FileStream(h, FileAccess.Read, 1, false)) {
          byte[] buf = new byte[1024]; bool prev = false;
          while (true) {
            int n = fs.Read(buf, 0, buf.Length);
            if (n <= 0) break;
            bool d = PsDown(pid, buf, n);
            if (d && !prev) Interlocked.Increment(ref Presses);
            prev = d;
          }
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
    bool down = false;
    try { for (uint i = 0; i < 4; i++) { ST s; if (GetEx(i, out s) == 0 && (s.g.b & 0x0400) != 0) down = true; } }
    catch { xiOk = false; return; }
    if (down && !xiPrev) Interlocked.Increment(ref Presses);
    xiPrev = down;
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
while ($true) {
  [AeroHome]::PollXInput()
  if ([AeroHome]::Take() -gt 0) { [Console]::Out.WriteLine('HOME'); [Console]::Out.Flush() }
  $tick++
  if ($tick -ge 200) { $tick = 0; Find-Pads }
  Start-Sleep -Milliseconds 50
}
`;

let proc = null, onHome = null, wanted = false, restarts = 0;

function start(cb) {
  onHome = cb; wanted = true;
  if (process.platform !== 'win32' || proc) return;
  try {
    proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', SCRIPT], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    let buf = '';
    proc.stdout.on('data', (d) => {
      buf += d; let i;
      while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line === 'HOME' && onHome) onHome(); }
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

module.exports = { start, stop, running, SCRIPT };
