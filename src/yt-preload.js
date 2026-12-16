// Runs inside the YouTube page: passes controller buttons to Aero Launcher, which turns them into key presses.
const { ipcRenderer } = require('electron');
const prev = {}, rep = {};
const map = { 12: 'up', 13: 'down', 14: 'left', 15: 'right', 0: 'a', 1: 'b', 2: 'x', 3: 'y', 4: 'lb', 5: 'rb', 9: 'start', 8: 'view' };
function poll() {
  const p = [...(navigator.getGamepads ? navigator.getGamepads() : [])].find(Boolean);
  if (p && document.hasFocus()) {
    const ax = p.axes[0] || 0, ay = p.axes[1] || 0, now = performance.now();
    const st = {};
    for (const [i, k] of Object.entries(map)) st[k] = !!(p.buttons[i] && p.buttons[i].pressed);
    st.up = st.up || ay < -0.6; st.down = st.down || ay > 0.6; st.left = st.left || ax < -0.6; st.right = st.right || ax > 0.6;
    for (const k in st) {
      if (st[k] && !prev[k]) { ipcRenderer.send('yt-pad', k); rep[k] = now + 400; }
      else if (st[k] && ['up', 'down', 'left', 'right'].includes(k) && now > rep[k]) { ipcRenderer.send('yt-pad', k); rep[k] = now + 120; }
      prev[k] = st[k];
    }
  }
  requestAnimationFrame(poll);
}
window.addEventListener('DOMContentLoaded', () => requestAnimationFrame(poll));
