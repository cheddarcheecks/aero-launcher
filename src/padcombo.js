// Controller shortcut while an emulator is running: hold Select (Back / Share / -) + Start (Menu / Options / +)
// for about a second and a half to close the emulator and go straight back to Aero Launcher.
// Windows hides the controller from the launcher while a game has focus, so this reads it through XInput instead.
// XInput sees Xbox controllers, and PlayStation / Switch controllers through Steam Input or DS4Windows.
const { spawn } = require('child_process');

const SCRIPT = `
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices;
public static class AeroPad {
  [StructLayout(LayoutKind.Sequential)] public struct GP { public ushort b; public byte lt; public byte rt; public short lx; public short ly; public short rx; public short ry; }
  [StructLayout(LayoutKind.Sequential)] public struct ST { public uint pkt; public GP g; }
  [DllImport("xinput1_4.dll", EntryPoint = "XInputGetState")] static extern uint G14(uint i, out ST s);
  [DllImport("xinput9_1_0.dll", EntryPoint = "XInputGetState")] static extern uint G91(uint i, out ST s);
  static bool old = false;
  public static ushort Buttons() {
    ushort all = 0;
    for (uint i = 0; i < 4; i++) {
      ST s; uint r;
      try { r = old ? G91(i, out s) : G14(i, out s); } catch (DllNotFoundException) { old = true; r = G91(i, out s); }
      if (r == 0) all |= s.g.b;
    }
    return all;
  }
}
"@
$held = 0
while ($true) {
  $b = [AeroPad]::Buttons()
  if (($b -band 0x0030) -eq 0x0030) { $held++ } else { $held = 0 }
  if ($held -ge 15) { [Console]::Out.WriteLine('COMBO'); [Console]::Out.Flush(); $held = -30 }
  Start-Sleep -Milliseconds 100
}
`;

let proc = null, onCombo = null;

function start(cb) {
  onCombo = cb;
  if (process.platform !== 'win32' || proc) return;
  try {
    proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', SCRIPT], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    let buf = '';
    proc.stdout.on('data', (d) => {
      buf += d; let i;
      while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line === 'COMBO' && onCombo) onCombo(); }
    });
    proc.on('exit', () => { proc = null; });
  } catch { proc = null; }
}
function stop() { if (proc) { try { proc.kill(); } catch {} proc = null; } onCombo = null; }
const running = () => !!proc;

module.exports = { start, stop, running };
