// The little corner pop-up for achievements, screenshots and clips
const d = JSON.parse(new URLSearchParams(location.search).get('d') || '{}');
if (d.theme === 'light') document.body.classList.add('light');
document.getElementById('k').textContent = d.kind === 'ach' ? `🏆 Achievement unlocked${d.count ? ' • ' + d.count : ''}` : d.kind === 'capture' ? '📸 Captured' : d.kind === 'warn' ? '⚠ Heads up' : 'Aero Launcher';
document.getElementById('t').textContent = d.title || '';
document.getElementById('s').textContent = d.kind === 'ach' ? (d.game ? d.game + ' — ' : '') + (d.sub || '') : (d.sub || '');
const ic = document.getElementById('ic');
if (d.icon) ic.src = d.icon; else { ic.remove(); document.querySelector('.ic').textContent = d.kind === 'capture' ? '📸' : d.kind === 'warn' ? '🔋' : '🏆'; }
// a short chime that matches the sound pack
try {
  if (d.vol > 0) {
    const c = new AudioContext(); const t0 = c.currentTime + 0.25;
    const notes = d.kind === 'capture' ? [[1568, 0, 0.12]] : d.pack === 'retro' ? [[659, 0, 0.1], [988, 0.1, 0.1], [1319, 0.2, 0.25]] : [[784, 0, 0.35], [1175, 0.12, 0.45], [1568, 0.24, 0.6]];
    for (const [f, at, dur] of notes) { const o = c.createOscillator(), g = c.createGain(); o.type = d.pack === 'retro' ? 'square' : 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t0 + at); g.gain.exponentialRampToValueAtTime(0.06 * d.vol, t0 + at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur); o.connect(g).connect(c.destination); o.start(t0 + at); o.stop(t0 + at + dur + 0.05); }
  }
} catch {}
