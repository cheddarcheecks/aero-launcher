'use strict';
/* =====================================================================
   Aero Launcher for Android: December update
   Home screen styles (matching the PC's), menu sounds and start-up screens, phone stats,
   Pick a game for me, backlog, emulator set-up guides and the Store.
   ===================================================================== */
const SND_PACKS = {
  aero: { name: 'Aero', move: [['sine', 700, 0.05, 0.05]], tab: [['sine', 600, 0.05, 0.05], ['sine', 900, 0.05, 0.04, 0.04]], open: [['sine', 520, 0.09, 0.06]], back: [['sine', 420, 0.08, 0.05]], launch: [['sine', 880, 0.12, 0.06]], error: [['square', 180, 0.12, 0.04]] },
  ps5: { name: 'Soft light', move: [['sine', 1320, 0.04, 0.035, 0, 1500]], tab: [['sine', 990, 0.07, 0.035, 0, 1180]], open: [['sine', 660, 0.12, 0.05, 0, 990], ['sine', 1320, 0.1, 0.025, 0.05]], back: [['sine', 880, 0.1, 0.04, 0, 600]], launch: [['sine', 523, 0.35, 0.05], ['sine', 784, 0.35, 0.04, 0.08], ['sine', 1046, 0.4, 0.035, 0.16]], error: [['triangle', 220, 0.15, 0.05]] },
  ps4: { name: 'Blue tick', move: [['triangle', 1050, 0.035, 0.06]], tab: [['triangle', 820, 0.05, 0.06]], open: [['triangle', 700, 0.07, 0.06], ['sine', 1400, 0.09, 0.03, 0.03]], back: [['triangle', 560, 0.07, 0.06]], launch: [['sine', 440, 0.3, 0.05], ['sine', 660, 0.3, 0.04, 0.1], ['sine', 990, 0.35, 0.03, 0.2]], error: [['triangle', 200, 0.15, 0.06]] },
  ps3: { name: 'Cross bar', move: [['square', 2400, 0.012, 0.025], ['sine', 1200, 0.03, 0.03]], tab: [['square', 1800, 0.015, 0.025], ['sine', 900, 0.04, 0.035]], open: [['sine', 1500, 0.06, 0.04, 0, 2200]], back: [['sine', 1100, 0.06, 0.04, 0, 700]], launch: [['sine', 660, 0.25, 0.04], ['sine', 1320, 0.3, 0.025, 0.06]], error: [['square', 300, 0.1, 0.03]] },
  switch: { name: 'Snap', move: [['square', 1900, 0.012, 0.03], ['triangle', 950, 0.02, 0.05]], tab: [['square', 1500, 0.015, 0.03]], open: [['triangle', 880, 0.05, 0.06, 0, 1320], ['square', 2600, 0.01, 0.025, 0.05]], back: [['triangle', 700, 0.05, 0.06, 0, 500]], launch: [['triangle', 660, 0.08, 0.06], ['triangle', 990, 0.12, 0.06, 0.08]], error: [['triangle', 260, 0.1, 0.06], ['triangle', 200, 0.12, 0.06, 0.1]] },
  xone: { name: 'Swish', move: [['sine', 800, 0.05, 0.04, 0, 1000]], tab: [['sine', 600, 0.08, 0.04, 0, 900]], open: [['sine', 500, 0.12, 0.05, 0, 900]], back: [['sine', 900, 0.1, 0.04, 0, 500]], launch: [['sine', 392, 0.3, 0.05], ['sine', 587, 0.35, 0.04, 0.09]], error: [['sine', 180, 0.18, 0.06]] },
  x360: { name: 'Click', move: [['square', 3000, 0.008, 0.025], ['triangle', 1400, 0.02, 0.04]], tab: [['triangle', 1000, 0.05, 0.05, 0, 1300]], open: [['triangle', 800, 0.06, 0.05, 0, 1200]], back: [['triangle', 1000, 0.06, 0.05, 0, 700]], launch: [['sine', 523, 0.2, 0.05], ['sine', 1046, 0.25, 0.035, 0.07]], error: [['square', 220, 0.12, 0.04]] },
  wii: { name: 'Bubble', move: [['sine', 1046, 0.05, 0.04, 0, 1396]], tab: [['sine', 784, 0.07, 0.05, 0, 1175]], open: [['sine', 659, 0.07, 0.05], ['sine', 988, 0.1, 0.05, 0.07]], back: [['sine', 988, 0.07, 0.05], ['sine', 659, 0.1, 0.05, 0.07]], launch: [['sine', 523, 0.1, 0.05], ['sine', 659, 0.1, 0.05, 0.1], ['sine', 784, 0.2, 0.05, 0.2]], error: [['sine', 330, 0.12, 0.05], ['sine', 262, 0.15, 0.05, 0.12]] },
  retro: { name: 'Retro', move: [['square', 1200, 0.03, 0.03]], tab: [['square', 900, 0.04, 0.03]], open: [['square', 660, 0.04, 0.03], ['square', 1320, 0.06, 0.03, 0.04]], back: [['square', 1320, 0.04, 0.03], ['square', 660, 0.06, 0.03, 0.04]], launch: [['square', 523, 0.08, 0.03], ['square', 784, 0.08, 0.03, 0.08], ['square', 1046, 0.15, 0.03, 0.16]], error: [['square', 150, 0.2, 0.04]] },
  wood: { name: 'Wood', move: [['triangle', 760, 0.035, 0.07, 0, 560]], tab: [['triangle', 640, 0.045, 0.07, 0, 480]], open: [['triangle', 580, 0.06, 0.08, 0, 430], ['triangle', 1160, 0.04, 0.04, 0.04]], back: [['triangle', 680, 0.05, 0.07, 0, 460]], launch: [['sine', 523, 0.25, 0.05], ['sine', 784, 0.3, 0.04, 0.08]], error: [['triangle', 420, 0.12, 0.07]] },
  silent: { name: 'No sounds' },
};
const STYLES = {
  aero: { name: 'Aero Original', snd: 'aero', a: '#7d6bff', b: '#2a1a66' },
  ps5: { name: 'PS5 style', snd: 'ps5', a: '#1f3a7a', b: '#04060c' },
  ps4: { name: 'PS4 style', snd: 'ps4', a: '#0d4fb8', b: '#03205f' },
  ps3: { name: 'PS3 style', snd: 'ps3', a: '#c45f9e', b: '#3e1030' },
  switch: { name: 'Switch style', snd: 'switch', a: '#ebebeb', b: '#d9d9d9', light: true },
  xone: { name: 'Xbox One style', snd: 'xone', a: '#2a3b4f', b: '#05070a' },
  x360: { name: 'Xbox 360 style', snd: 'x360', a: '#fdfdfd', b: '#a5a5a5', light: true },
  wii: { name: 'Wii style', snd: 'wii', a: '#ffffff', b: '#e6ebee', light: true },
  shelf: { name: 'Game Shelf', snd: 'wood', a: '#f6efe4', b: '#b59d7c', light: true },
  wheel: { name: 'Arcade Wheel', snd: 'retro', a: '#3b1a6b', b: '#0b0418' },
  minimal: { name: 'Minimal', snd: 'ps5', a: '#16181d', b: '#0b0c0f' },
  grid: { name: 'Library Grid', snd: 'aero', a: '#1a1d23', b: '#101216' },
  cinema: { name: 'Cinema', snd: 'xone', a: '#2a1410', b: '#05060a' },
};
const curStyle = () => STYLES[st.style] ? st.style : 'aero';

/* ---------- sounds ---------- */
let sctx = null;
// Phone speakers hardly play low notes, so low notes get a boost, and every pack is evened out to the same loudness.
const loud = (type, f, v) => v * (f < 900 ? Math.min(3.2, Math.pow(900 / f, 0.9)) : 1) * (type === 'square' ? 0.6 : type === 'triangle' ? 0.9 : 1);
const packGain = (pk) => { if (pk._g) return pk._g; const m = pk.move && pk.move[0]; pk._g = m ? Math.max(0.6, Math.min(3, loud('sine', 700, 0.05) / loud(m[0], m[1], m[3]))) : 1; return pk._g; };
// the bump when you can't go any further: in the pack's own sound, pitched where phones can play it
const edgeNotes = (pk) => { const m = pk.move[0]; const f = Math.max(520, Math.min(900, m[1] * 0.6)); return [[m[0] === 'square' ? 'triangle' : m[0], f, 0.07, m[3] * 1.4], [m[0] === 'square' ? 'triangle' : m[0], f * 0.8, 0.09, m[3] * 1.2, 0.06]]; };
function snd(ev) {
  if (st.sounds === false) return;
  const pk = SND_PACKS[st.soundPack && st.soundPack !== 'auto' ? st.soundPack : STYLES[curStyle()].snd] || SND_PACKS.aero;
  if (!pk.move) return;
  const notes = ev === 'edge' ? edgeNotes(pk) : pk[ev] || pk.move;
  try {
    sctx = sctx || new AudioContext(); if (sctx.state === 'suspended') sctx.resume(); const t0 = sctx.currentTime; const vol = (st.soundVolume ?? 0.8) * packGain(pk);
    for (const [type, f, dur, v0, delay = 0, f2] of notes) {
      const v = Math.min(0.22, loud(type, f, v0));
      const o = sctx.createOscillator(), g = sctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t0 + delay); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + delay + dur);
      g.gain.setValueAtTime(0.0001, t0 + delay); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v * vol * 1.25), t0 + delay + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t0 + delay + dur);
      o.connect(g).connect(sctx.destination); o.start(t0 + delay); o.stop(t0 + delay + dur + 0.02);
    }
  } catch {}
  if (st.haptics !== false && navigator.vibrate && (ev === 'open' || ev === 'launch')) navigator.vibrate(ev === 'launch' ? 25 : 8);
}
function chord(notes) { try { sctx = sctx || new AudioContext(); const t0 = sctx.currentTime; const vol = st.soundVolume ?? 0.8; if (st.sounds === false) return; for (const [f, at, dur, v, type = 'sine'] of notes) { const o = sctx.createOscillator(), g = sctx.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t0 + at); g.gain.exponentialRampToValueAtTime(v * vol, t0 + at + Math.min(0.4, dur / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur); o.connect(g).connect(sctx.destination); o.start(t0 + at); o.stop(t0 + at + dur + 0.05); } } catch {} }
// sounds on every move, select and back
{
  const _move = move; move = function (dx, dy) { const before = document.activeElement; _move(dx, dy); snd(document.activeElement !== before ? 'move' : 'edge'); };
  const _setTab = setTab; setTab = function (t) { if (t !== view) snd('tab'); _setTab(t); applyStyle(); };
  const _back = window.goBack; window.goBack = function () { snd('back'); return _back(); };
  const _play = play; play = function (g) { snd('launch'); return _play(g); };
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('button, .box, .gcard, .f'); if (b && !b.closest('#remote')) snd('open'); }, true);
}

/* ---------- start-up screens ---------- */
const BOOT = {
  aero: () => `<div class="bae"><div class="bae-ring"></div><img class="bootlogo" src="logo.png"></div>`,
  ps5: () => `<div class="b5"><div class="b5-glow"></div><img class="bootlogo" src="logo.png"></div>`,
  ps4: () => `<div class="b4" style="--a:#0d4fb8;--b:#03205f"><svg class="b4-w" viewBox="0 0 1600 900" preserveAspectRatio="none"><path d="M-100 520 C 300 380, 600 640, 1000 470 S 1500 380, 1800 470"/></svg><img class="bootlogo" src="logo.png"></div>`,
  ps3: () => `<div class="b3" style="--a:#d77fb3;--b:#3e1030"><svg class="b3-w" viewBox="0 0 1600 900" preserveAspectRatio="none"><path d="M-50 470 C 300 400, 600 560, 900 470 S 1400 400, 1650 470"/><path d="M-50 500 C 350 430, 650 600, 950 500 S 1450 430, 1650 500"/></svg><img class="bootlogo" src="logo.png"></div>`,
  switch: () => `<div class="bsw"><div class="bsw-logo"><img class="bootlogo" src="logo.png"></div></div>`,
  xone: () => `<div class="bxo"><div class="bxo-orb"></div><img class="bootlogo" src="logo.png"></div>`,
  x360: () => `<div class="b360"><div class="b360-r r1"></div><div class="b360-r r2"></div><img class="bootlogo dk" src="logo.png"></div>`,
  wii: () => `<div class="bwi"><img class="bootlogo dk" src="logo.png"><p>Welcome back! Remember to take a break now and then, and enjoy your games.</p></div>`,
  shelf: () => `<div class="bsh"><img class="bootlogo dk" src="logo.png"><div class="bsh-plank"></div></div>`,
  wheel: () => `<div class="bwh"><div class="bwh-rays"></div><img class="bootlogo" src="logo.png"><div class="bwh-ins">PRESS START</div></div>`,
  minimal: () => `<div class="bmn"><img class="bootlogo" src="logo.png"></div>`,
  grid: () => `<div class="bmn"><img class="bootlogo" src="logo.png"></div>`,
  cinema: () => `<div class="bcn"><img class="bootlogo" src="logo.png"></div>`,
};
const BOOT_SND = { aero: [[523, 0, 0.8, 0.035], [784, 0.12, 0.9, 0.03], [1046, 0.24, 1, 0.02]], ps5: [[262, 0, 2.6, 0.05], [392, 0.15, 2.4, 0.04], [523, 0.3, 2.3, 0.035]], ps4: [[330, 0, 1.6, 0.05], [494, 0.25, 1.6, 0.04], [659, 0.5, 1.8, 0.035]], ps3: [[220, 0, 3.4, 0.04], [330, 0.3, 3.1, 0.035], [440, 0.6, 2.9, 0.03]], switch: [[1318, 0.6, 0.09, 0.06, 'square'], [1760, 0.7, 0.18, 0.05, 'square']], xone: [[196, 0, 2.6, 0.05], [294, 0.2, 2.4, 0.04], [392, 0.5, 2.2, 0.035]], x360: [[261, 0, 1.2, 0.04], [392, 0.3, 1.3, 0.035], [523, 0.5, 1.6, 0.03]], wii: [[784, 0, 0.25, 0.04], [1046, 0.12, 0.4, 0.035]], shelf: [[196, 0, 0.5, 0.06, 'triangle'], [392, 0.36, 0.9, 0.04, 'triangle']], wheel: [[523, 0, 0.12, 0.04, 'square'], [784, 0.24, 0.12, 0.04, 'square'], [1046, 0.36, 0.4, 0.04, 'square']], minimal: [[440, 0, 1.4, 0.03], [660, 0.2, 1.3, 0.02]], grid: [[392, 0, 0.6, 0.04], [587, 0.15, 0.8, 0.03]], cinema: [[110, 0, 2.2, 0.06], [220, 0.4, 1.8, 0.03]] };
function boot(force) {
  if (!force && (st.startup === 'off' || sessionStorage.getItem('booted'))) return;
  sessionStorage.setItem('booted', '1');
  const old = $('#boot'); if (old) old.remove();
  const id = curStyle(); const el = document.createElement('div'); el.id = 'boot'; el.className = 'boot-' + id + (isDark() ? ' dark' : '');
  el.innerHTML = (BOOT[id] || BOOT.aero)(); document.body.appendChild(el);
  setTimeout(() => chord(BOOT_SND[id] || BOOT_SND.aero), 250);
  const was = document.activeElement;
  const end = () => { if (!el.isConnected) return; el.classList.add('out'); setTimeout(() => { el.remove(); if (was && was.isConnected) was.focus({ preventScroll: true }); }, 600); };
  boot.end = end;
  el.onclick = end; setTimeout(end, id === 'switch' ? 2200 : 3000);
}

/* ---------- home screen style (look, colours, tiles, sounds) ---------- */
// One light/dark setting: "Match the style" (each style's own look), Dark or Light
if (st.mode == null) { st.mode = st.styleDark != null ? (st.styleDark ? 'dark' : 'light') : st.theme === 'light' ? 'light' : 'auto'; delete st.styleDark; }
function isDark() { return st.mode === 'dark' || (st.mode !== 'light' && !(STYLES[curStyle()] || {}).light); }
function applyStyle() {
  const id = curStyle();
  [...document.body.classList].forEach((c) => { if (c.startsWith('S-')) document.body.classList.remove(c); });
  document.body.classList.add('S-' + id);
  const dark = isDark(); st.theme = dark ? 'dark' : 'light';
  document.body.classList.toggle('dark', dark); document.body.classList.toggle('light', !dark);
}
applyTheme = applyStyle;

/* ---------- phone stats (power, CPU, heat, GPU) ---------- */
const HEAT = ['Normal', 'Light', 'Warm', 'Hot', 'Very hot', 'Emergency', 'Shutting down'];
function statsTick() {
  const host = $('#pstats');
  if (st.stats !== true || !window.AeroSys) { if (host) host.remove(); return; }
  let d = null; try { d = JSON.parse(window.AeroSys.stats()); } catch {}
  if (!d) return;
  const cores = (d.cpu || []).filter((c) => c[0] > 0); const avg = cores.length ? cores.reduce((a, c) => a + c[0], 0) / cores.length : 0; const top = cores.length ? Math.max(...cores.map((c) => c[0])) : 0;
  const parts = [];
  if (d.watts >= 0) parts.push(`<b>⚡ ${d.watts.toFixed(1)} W</b>${d.charging ? '<i>charging</i>' : ''}`);
  if (top) parts.push(`<b>CPU ${(top / 1000).toFixed(1)} GHz</b><i>avg ${(avg / 1000).toFixed(1)}</i>`);
  if (d.gpu >= 0) parts.push(`<b>GPU ${d.gpu}%</b>${d.gpuMhz > 0 ? `<i>${d.gpuMhz} MHz</i>` : ''}`);
  if (d.battTemp > 0) parts.push(`<b>${Math.round(d.battTemp)}°C</b><i>${HEAT[d.thermal] || ''}</i>`);
  let el = host; if (!el) { el = document.createElement('div'); el.id = 'pstats'; el.className = 'f'; el.tabIndex = 0; el.onclick = () => statsSheet(); document.body.appendChild(el); }
  el.innerHTML = parts.map((p) => `<span>${p}</span>`).join('');
  el.classList.toggle('hot', d.thermal >= 3);
}
setInterval(statsTick, 2000);
function statsSheet() {
  let d = null; try { d = JSON.parse(window.AeroSys.stats()); } catch {}
  if (!d) return;
  openSheet(`<h2>Phone stats</h2>
    <div class="row"><div><b>Power use</b><span>${d.watts >= 0 ? d.watts.toFixed(1) + ' W' + (d.charging ? ' (charging, so this is mixed with charging power)' : ' from the battery') : 'Not available on this phone'}</span></div></div>
    <div class="row"><div><b>Battery</b><span>${d.level}% • ${d.battTemp > 0 ? d.battTemp + '°C' : ''} • heat: ${HEAT[d.thermal] || 'unknown'}</span></div></div>
    <div class="row"><div><b>Graphics (GPU)</b><span>${d.gpu >= 0 ? d.gpu + '% busy' + (d.gpuMhz > 0 ? ' • ' + d.gpuMhz + ' MHz' : '') : 'Your phone doesn’t let apps read this'}</span></div></div>
    <div class="row"><div><b>Processor (CPU) cores</b><span>${(d.cpu || []).map((c, i) => `${i + 1}: ${c[0] > 0 ? (c[0] / 1000).toFixed(2) + ' GHz' : 'asleep'}`).join(' • ')}</span></div></div>
    <p class="muted">Android doesn't let apps see GPU and CPU power separately, so power use is for the whole phone.</p>
    <button class="btn f" id="psClose">Close</button>`);
  $('#psClose').onclick = closeSheet;
}

/* ---------- Pick a game for me ---------- */
function pickRandom() {
  if (st.randomOn === false) return;
  let pool = openBox && openBox.games ? openBox.games : [...games(), ...androidGames()];
  if (st.randomFrom === 'unfinished') pool = pool.filter((g) => !['finished', '100', 'dropped'].includes((st.backlog || {})[g.id]));
  if (!pool.length) return toast('No games to pick from');
  const g = pool[Math.floor(Math.random() * pool.length)];
  snd('open');
  openSheet(`<h2>🎲 How about…</h2><div class="rndp"><div class="rndc" id="rndCov"></div><div><b>${esc(g.name)}</b><span>${esc((SYS[g.system] || {}).name || g.system || 'Android')}</span></div></div>
    <div class="row"><button class="btn grey f" id="rnAgain">Spin again</button><button class="btn f" id="rnPlay">▶ Play it</button></div>`);
  coverFor(g, (u) => { const e = $('#rndCov'); if (e && u) e.style.backgroundImage = `url('${u}')`; });
  $('#rnAgain').onclick = () => { closeSheet(); setTimeout(pickRandom, 300); };
  $('#rnPlay').onclick = () => { closeSheet(); play(g); };
  setTimeout(() => { const p = $('#rnPlay'); p && p.focus(); snd('launch'); }, 200);
}
// controller button for it (chosen in Settings)
{
  const prevR = {};
  const loop = () => {
    const p = navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null;
    if (p && st.randomBtn) { const i = { l3: 10, r3: 11, view: 8 }[st.randomBtn]; const down = !!(p.buttons[i] && p.buttons[i].pressed); if (down && !prevR.b && $('#sheet').classList.contains('hidden')) pickRandom(); prevR.b = down; }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

/* ---------- backlog on each game ---------- */
const BL = [['', 'Not set'], ['playing', '▶ Playing'], ['finished', '✓ Finished'], ['100', '★ 100%'], ['wishlist', '♡ Want to play'], ['dropped', '✕ Stopped']];
{
  const _open = openGame; openGame = function (g) {
    _open(g);
    pinButton(g);
    if (st.backlogOn === false) return;
    const box = $('#sheetBox'); if (!box) return;
    st.backlog = st.backlog || {};
    const cur = st.backlog[g.id] || '';
    box.insertAdjacentHTML('beforeend', `<div class="blrow"><span>Backlog</span>${BL.map(([k, t]) => `<button class="pill f ${cur === k ? 'on' : ''}" data-bl="${k}">${t}</button>`).join('')}</div>`);
    box.querySelectorAll('[data-bl]').forEach((b) => (b.onclick = () => { if (b.dataset.bl) st.backlog[g.id] = b.dataset.bl; else delete st.backlog[g.id]; save(); box.querySelectorAll('[data-bl]').forEach((x) => x.classList.toggle('on', x === b)); toast(b.dataset.bl ? 'Backlog: ' + b.textContent.replace(/^\W+/, '') : 'Backlog cleared'); }));
  };
}

/* ---------- emulator set-up guides (Android) ---------- */
const DROID = {
  ps1: ['DuckStation', 'https://play.google.com/store/apps/details?id=com.github.stenzek.duckstation', 'Needs a PS1 BIOS dumped from your own console.'],
  ps2: ['NetherSX2', 'https://github.com/Trixarian/NetherSX2-patch/releases', 'Needs a PS2 BIOS dumped from your own console. Best on phones like yours.'],
  psp: ['PPSSPP', 'https://play.google.com/store/apps/details?id=org.ppsspp.ppsspp', 'Nothing extra needed.'],
  gamecube: ['Dolphin', 'https://dolphin-emu.org/download/', 'Nothing extra needed. Use the Vulkan renderer.'], wii: ['Dolphin', 'https://dolphin-emu.org/download/', 'Nothing extra needed. A controller works best.'],
  switch: ['Eden', 'https://eden-emu.dev/', 'Needs keys and firmware dumped from your own Switch.'],
  '3ds': ['Azahar', 'https://azahar-emu.org/', 'Games must be decrypted copies of games you own.'],
  ds: ['melonDS', 'https://play.google.com/store/apps/details?id=me.magnum.melonds', 'Nothing extra needed for most games.'],
  n64: ['RetroArch (Mupen64Plus-Next)', 'https://play.google.com/store/apps/details?id=com.retroarch', 'Download the N64 core inside RetroArch: Main Menu → Load Core → Download a Core.'],
  nes: ['RetroArch', 'https://play.google.com/store/apps/details?id=com.retroarch', 'Nothing extra needed.'], snes: ['RetroArch', 'https://play.google.com/store/apps/details?id=com.retroarch', 'Nothing extra needed.'],
  gba: ['RetroArch (mGBA core)', 'https://play.google.com/store/apps/details?id=com.retroarch', 'Nothing extra needed.'],
  vita: ['Vita3K', 'https://vita3k.org/', 'Needs the official Vita firmware, installed from inside Vita3K.'],
};
function guideSheet(sys) {
  const gd = DROID[sys]; if (!gd) return; const s = SYSTEMS.find((x) => x.id === sys) || { name: sys };
  openSheet(`<h2>Set up ${esc(s.name)}</h2><p class="muted">Recommended: <b>${esc(gd[0])}</b></p>
    <ol class="gsteps"><li><b>Download it</b> from its official page only.</li><li><b>Install it</b>, then open it once. ${esc(gd[2])}</li><li><b>Come back here</b> and tap <b>Scan for games</b> in Settings. Aero finds the emulator by itself and starts games straight in it.</li><li><b>Choose it</b> for ${esc(s.name)} in Settings → Emulators if you have more than one.</li></ol>
    <p class="muted">Aero never downloads BIOS, keys, firmware or games for you.</p>
    <div class="row"><button class="btn f" id="gOpen">Open the official page</button><button class="btn grey f" id="gClose">Close</button></div>`);
  $('#gOpen').onclick = () => A.openUrl(gd[1]); $('#gClose').onclick = closeSheet;
}

/* ---------- Settings: new sections ---------- */
{
  const _draw = drawSettings; drawSettings = function () {
    _draw();
    const host = $('#setBody'); if (!host) return;
    const cur = curStyle();
    const html = `<div class="sec"><h3>Home screen style</h3>
        <div class="stpick">${Object.entries(STYLES).map(([k, s]) => `<button class="stp f ${k === cur ? 'on' : ''}" data-style="${k}" style="--a:${s.a};--b:${s.b}"><i></i>${esc(s.name)}</button>`).join('')}</div>
        <p class="muted">Changes the colours, tiles, sounds and start-up screen to match the PC's home screen styles. Your games and boxes stay where they are.</p>
        <div class="row"><div><b>Light or dark</b><span>Match the style uses each style's own look</span></div></div>
        <div class="seg">${[['auto', '◐ Match the style'], ['dark', '☾ Dark'], ['light', '☀ Light']].map(([k, t]) => `<button class="f ${(st.mode || 'auto') === k ? 'on' : ''}" data-mode="${k}">${t}</button>`).join('')}</div>
        <div class="row"><div><b>Start-up screen</b><span>Plays when Aero opens</span></div><select class="f" id="xBoot"><option value="on" ${st.startup !== 'off' ? 'selected' : ''}>On</option><option value="off" ${st.startup === 'off' ? 'selected' : ''}>Off</option></select><button class="btn grey f" id="xBootNow">Watch</button></div>
      </div>
      <div class="sec"><h3>Sounds</h3>
        <label class="row f"><div><b>Menu sounds</b><span>Moving, selecting, going back and starting games</span></div><input type="checkbox" id="xSnd" ${st.sounds !== false ? 'checked' : ''}></label>
        <div class="row"><div><b>Sound pack</b><span>Match the style, or pick your own</span></div><select class="f" id="xPack"><option value="auto">Match the style</option>${Object.entries(SND_PACKS).map(([k, p]) => `<option value="${k}" ${st.soundPack === k ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
        <div class="row"><div><b>Volume</b></div><input type="range" class="f" id="xVol" min="0" max="1" step="0.05" value="${st.soundVolume ?? 0.8}"></div>
        <label class="row f"><div><b>Vibration</b><span>A little buzz when you select and start games</span></div><input type="checkbox" id="xHap" ${st.haptics !== false ? 'checked' : ''}></label>
      </div>
      <div class="sec"><h3>Features</h3>
        <label class="row f"><div><b>Phone stats</b><span>Power use, CPU speed, heat and GPU (if your phone allows it) along the bottom</span></div><input type="checkbox" id="xStats" ${st.stats === true ? 'checked' : ''}></label>
        <label class="row f"><div><b>Pick a game for me</b><span>Button on the controller:</span></div><input type="checkbox" id="xRnd" ${st.randomOn !== false ? 'checked' : ''}><select class="f" id="xRndBtn"><option value="">None</option><option value="r3" ${st.randomBtn === 'r3' ? 'selected' : ''}>Right stick press</option><option value="l3" ${st.randomBtn === 'l3' ? 'selected' : ''}>Left stick press</option><option value="view" ${st.randomBtn === 'view' ? 'selected' : ''}>Select / Share</option></select><button class="btn f" id="xRndNow">🎲 Pick now</button></label>
        <label class="row f"><div><b>Backlog</b><span>Mark games as Playing, Finished or 100%</span></div><input type="checkbox" id="xBl" ${st.backlogOn !== false ? 'checked' : ''}></label>
      </div>
      <div class="sec"><h3>Set up emulators</h3><div class="gchips">${Object.keys(DROID).map((k) => `<button class="pill f" data-guide="${k}">${esc((SYSTEMS.find((x) => x.id === k) || { name: k }).name)}</button>`).join('')}</div></div>
      <div class="sec"><h3>Store</h3><p class="muted">Opens the official store. Buying happens there, never in Aero.</p><div class="gchips">${[['Google Play', 'https://play.google.com/store/games'], ['Steam', 'https://store.steampowered.com'], ['Epic Games', 'https://store.epicgames.com'], ['Xbox / Game Pass', 'https://www.xbox.com/games/browse'], ['PlayStation Store', 'https://store.playstation.com'], ['Nintendo eShop', 'https://www.nintendo.com/store/'], ['Humble Bundle', 'https://www.humblebundle.com/store'], ['Fanatical', 'https://www.fanatical.com']].map(([n, u]) => `<button class="pill f" data-url="${u}">${n}</button>`).join('')}</div></div>
      <div class="sec"><h3>Virus safety</h3><p class="muted">Android doesn't let apps scan other apps or files. Keep <b>Google Play Protect</b> on (Play Store → your picture → Play Protect), and only install emulators from the official links above.</p></div>`;
    host.insertAdjacentHTML('afterbegin', html);
    const on = (id, ev, fn) => { const e = $('#' + id); if (e) e[ev] = fn; };
    const refocus = (sel) => setTimeout(() => { const e = document.querySelector(sel); if (e) { e.focus({ preventScroll: true }); e.scrollIntoView({ block: 'nearest' }); } }, 30);
    host.querySelectorAll('[data-style]').forEach((b) => (b.onclick = () => { const k = b.dataset.style; st.style = k; save(); applyStyle(); drawSettings(); refocus(`[data-style="${k}"]`); boot(true); }));
    host.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => { const k = b.dataset.mode; st.mode = k; save(); applyStyle(); drawSettings(); refocus(`[data-mode="${k}"]`); }));
    on('xBoot', 'onchange', (e) => { st.startup = e.target.value; save(); });
    on('xBootNow', 'onclick', () => boot(true));
    on('xSnd', 'onchange', (e) => { st.sounds = e.target.checked; save(); snd('open'); });
    on('xPack', 'onchange', (e) => { st.soundPack = e.target.value; save(); snd('open'); });
    on('xVol', 'onchange', (e) => { st.soundVolume = +e.target.value; save(); snd('move'); });
    on('xHap', 'onchange', (e) => { st.haptics = e.target.checked; save(); });
    on('xStats', 'onchange', (e) => { st.stats = e.target.checked; save(); statsTick(); });
    on('xRnd', 'onchange', (e) => { st.randomOn = e.target.checked; save(); });
    on('xRndBtn', 'onchange', (e) => { st.randomBtn = e.target.value; save(); });
    on('xRndNow', 'onclick', (e) => { e.preventDefault(); pickRandom(); });
    on('xBl', 'onchange', (e) => { st.backlogOn = e.target.checked; save(); });
    host.querySelectorAll('[data-guide]').forEach((b) => (b.onclick = () => guideSheet(b.dataset.guide)));
    host.querySelectorAll('[data-url]').forEach((b) => (b.onclick = () => A.openUrl(b.dataset.url)));
  };
}
// a "Pick a game" button in each box
{
  const _ob = openBoxView; openBoxView = function (b) { _ob(b); const h = document.querySelector('#boxView .bvhead'); if (h && !h.querySelector('#bvRnd') && st.randomOn !== false) { h.insertAdjacentHTML('beforeend', '<button class="round f" id="bvRnd" title="Pick a game for me">🎲</button>'); $('#bvRnd').onclick = pickRandom; } };
}
applyStyle();
boot();

/* ---------- Ask the laptop's AI helper (PC tab) ---------- */
let pAi = [];
function aiSheet() {
  if (!st.pc) return toast('Connect to your laptop first (PC tab)');
  const draw = () => {
    openSheet(`<h2>✨ Aero AI <small class="muted">on your laptop</small></h2>
      <div class="paichat">${pAi.length ? pAi.map((m) => `<div class="paim ${m.role}">${esc(m.content).replace(/\n/g, '<br>')}</div>`).join('') : '<p class="muted">Ask about setting up games on your laptop. Changes it suggests are done on the laptop’s screen.</p>'}</div>
      <div class="gchips">${['Help me set up my PS2 games', 'Why won’t my game start?', 'Which emulator should I use?'].map((q) => `<button class="pill f" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
      <div class="row"><input class="f" id="paiIn" placeholder="Ask Aero AI…" style="flex:1"><button class="btn f" id="paiGo">Ask</button></div>`);
    const go = async (q) => { pAi.push({ role: 'user', content: q }, { role: 'assistant', content: 'Thinking…' }); draw(); const r = await http('POST', pcBase() + '/api/ai', { messages: pAi.slice(0, -1) }, { 'x-pin': st.pc.pin, 'content-type': 'application/json' }); const d = r && r.json; pAi[pAi.length - 1] = { role: 'assistant', content: d && d.ok ? d.text + (d.action ? '\n\n(It suggested a change. Do it from the laptop’s Aero AI screen.)' : '') : (d && d.error) || 'Couldn’t reach the laptop.' }; draw(); };
    document.querySelectorAll('#sheet [data-q]').forEach((b) => (b.onclick = () => go(b.dataset.q)));
    $('#paiGo').onclick = () => { const v = $('#paiIn').value.trim(); if (v) go(v); };
  };
  draw();
}
{
  const _lp = loadPc; loadPc = async function () { const r = await _lp(); const m = $('#pcMain'); if (m && !$('#aiFab')) { m.insertAdjacentHTML('beforeend', '<button id="aiFab" class="fab f" title="Ask Aero AI" style="right:92px">✨</button>'); $('#aiFab').onclick = aiSheet; } return r; };
}
/* ---------- Play PC games on this phone (Moonlight) ---------- */
{
  const _lp2 = loadPc; loadPc = async function () { const r = await _lp2(); const m = $('#pcMain'); if (m && !$('#mlFab')) { m.insertAdjacentHTML('beforeend', '<button id="mlFab" class="fab f" title="Play PC games on this phone" style="right:164px">📺</button>'); $('#mlFab').onclick = () => openSheet(`<h2>📺 Play PC games on this phone</h2><ol class="gsteps"><li>Install <b>Moonlight</b> (free) from Google Play.</li><li>On your laptop: Aero Launcher → Settings → Tools → <b>Play PC games on your phone</b>, and install Sunshine.</li><li>Open Moonlight, tap your laptop, and type the PIN it shows into Sunshine’s settings on the laptop.</li><li>Choose <b>Desktop</b> and open Aero Launcher on the stream.</li></ol><div class="row"><button class="btn f" id="mlGet">Get Moonlight</button><button class="btn grey f" id="mlClose">Close</button></div>`) || ($('#mlGet').onclick = () => A.openUrl('https://play.google.com/store/apps/details?id=com.limelight'), $('#mlClose').onclick = closeSheet); } return r; };
}
/* ---------- profiles on the phone ---------- */
function profList() { const l = st.profiles && st.profiles.length ? st.profiles.slice() : []; if (!l.some((p) => p.id === 'main') && !st.mainGone) l.unshift({ id: 'main', name: 'Player 1' }); return l; }
const PPER = ['favs', 'recent', 'backlog', 'cols', 'playLog', 'style', 'mode', 'soundPack', 'styleBgs'];
function phoneProfile(id) {
  const cur = st.profile || 'main'; if (cur === id) return;
  st.profData = st.profData || {}; const keep = {}; for (const k of PPER) { keep[k] = st[k]; delete st[k]; } st.profData[cur] = keep;
  const load = st.profData[id] || { favs: {}, recent: {}, cols: [], playLog: {} }; Object.assign(st, load); delete st.profData[id];
  for (const [k, v] of Object.entries({ favs: {}, recent: {}, cols: [], playLog: {} })) if (st[k] == null) st[k] = v;
  st.profile = id; save(); applyStyle(); toast('Hi ' + (profList().find((p) => p.id === id) || { name: 'Player 1' }).name + '!'); setTab('device');
}
{
  const _ds = drawSettings; drawSettings = function () {
    _ds();
    const host = $('#setBody'); if (!host) return;
    const list = profList(); const curP = st.profile || 'main';
    host.insertAdjacentHTML('afterbegin', `<div class="sec"><h3>Profiles</h3><p class="muted">Each profile has its own favourites, recently played, backlog, collections and style.</p><div class="gchips">${list.map((p) => `<button class="pill f ${p.id === curP ? 'on' : ''}" data-prof="${p.id}">${esc(p.name)}</button>`).join('')}<button class="pill f" id="profAdd">＋ Add</button></div>
      <div class="gchips"><button class="pill f" id="profRen">✎ Rename ${esc((list.find((p) => p.id === curP) || { name: 'this profile' }).name)}</button>${list.length > 1 ? '<button class="pill f" id="profDel">Delete this profile</button>' : ''}</div></div>`);
    host.querySelectorAll('[data-prof]').forEach((b) => (b.onclick = () => phoneProfile(b.dataset.prof)));
    $('#profAdd').onclick = () => { const n = (prompt('Name for the new profile') || '').trim().slice(0, 20); if (!n) return; st.profiles = [...list, { id: 'p' + Date.now().toString(36), name: n }]; save(); drawSettings(); };
    $('#profRen').onclick = () => { const p = list.find((x) => x.id === curP) || { id: curP, name: '' }; const n = (prompt('New name', p.name) || '').trim().slice(0, 20); if (!n) return; st.profiles = list.map((x) => (x.id === curP ? { ...x, name: n } : x)); save(); drawSettings(); toast('Renamed to ' + n); };
    const d = $('#profDel'); if (d) d.onclick = () => { const p = list.find((x) => x.id === curP); if (!confirm(`Delete ${p ? p.name : 'this profile'}? Its favourites, backlog and collections are removed. Games aren’t touched.`)) return; const gone = curP; const next = list.find((x) => x.id !== gone); phoneProfile(next.id); if (gone === 'main') st.mainGone = true; st.profiles = list.filter((x) => x.id !== gone); if (st.profData) delete st.profData[gone]; save(); drawSettings(); };
  };
}
/* ---------- session timer: a gentle reminder when you come back from a long session ---------- */
{
  let started = 0, game = '';
  const _p = play; play = function (g) { started = Date.now(); game = g.name; return _p(g); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible' || !started) return; const mins = Math.round((Date.now() - started) / 60000); started = 0; if (st.sessionMins && mins >= st.sessionMins) toast(`You played ${game} for ${mins >= 60 ? Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm' : mins + ' minutes'}. Maybe time for a break?`, 5000); });
}
{
  const _ds2 = drawSettings; drawSettings = function () { _ds2(); const f = [...document.querySelectorAll('#setBody .sec h3')].find((h) => h.textContent === 'Features'); if (!f) return; f.parentElement.insertAdjacentHTML('beforeend', `<div class="row"><div><b>Session timer</b><span>When you come back from a long game, remind you how long you played</span></div><select class="f" id="xSess">${[[0, 'Off'], [30, '30 min'], [60, '1 hour'], [90, '1½ hours'], [120, '2 hours']].map(([v, t]) => `<option value="${v}" ${(+(st.sessionMins || 0)) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`); $('#xSess').onchange = (e) => { st.sessionMins = +e.target.value; save(); }; };
}

/* ---------- put a game on the phone's home screen ---------- */
function coverData(g) {
  // the shortcut icon is the game's cover (or the app's own icon for Android games)
  return new Promise((res) => {
    const src = g.pkg ? A.icon(g.pkg) : st.covers[g.id];
    if (!src) return res('');
    if (/^data:/.test(src)) return res(src);
    const im = new Image(); im.crossOrigin = 'anonymous';
    im.onload = () => { try { const c = document.createElement('canvas'); const s = Math.min(512, Math.max(im.naturalWidth, im.naturalHeight)); const k = s / Math.max(im.naturalWidth, im.naturalHeight); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.9)); } catch { res(''); } };
    im.onerror = () => res(''); im.src = src;
  });
}
function pinButton(g) {
  const S2 = window.AeroSys; if (!S2 || !S2.canPin || !S2.canPin()) return;
  const row = document.querySelector('.gbtns'); if (!row || document.getElementById('gPin')) return;
  row.insertAdjacentHTML('beforeend', '<button class="btn grey f" id="gPin" title="Add to home screen">📌 Home screen</button>');
  document.getElementById('gPin').onclick = async () => { const ok = S2.pinGame(g.id, g.name, await coverData(g)); toast(ok ? 'Choose “Add” to put ' + g.name + ' on your home screen' : 'Your phone didn’t allow the shortcut'); };
}
function shortcutLaunch() {
  const S2 = window.AeroSys; if (!S2 || !S2.takeLaunch) return;
  const id = S2.takeLaunch(); if (!id) return;
  const g = (id.startsWith('app:') ? androidGames() : games()).find((x) => x.id === id);
  if (!g) return toast('That game isn’t on this phone any more');
  snd('launch'); play(g);
}
setTimeout(shortcutLaunch, 600);
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(shortcutLaunch, 150); });
window.addEventListener('focus', () => setTimeout(shortcutLaunch, 150));

/* ---------- the controller's ✕ / A button (sent by Android) ---------- */
window.padA = function () {
  const b = $('#boot'); if (b) { (boot.end || (() => b.remove()))(); return; }
  let e = document.activeElement;
  if (!e || e === document.body || !e.offsetParent) { const f = focusables()[0]; if (f) f.focus(); return; }
  if (e.tagName === 'SELECT') {
    // step through the choices, since a phone's pop-up list can't be used with a controller
    e.selectedIndex = (e.selectedIndex + 1) % e.options.length; e.dispatchEvent(new Event('change', { bubbles: true })); snd('move');
    toast(e.options[e.selectedIndex].text, 1200); return;
  }
  if (e.tagName === 'INPUT' && /text|search|number/.test(e.type)) { e.focus(); return; }
  if (e.tagName === 'INPUT' && e.type === 'range') { const v = +e.value + +(e.step || 1); e.value = v > +e.max ? e.min : v; e.dispatchEvent(new Event('change', { bubbles: true })); return; }
  e.click();
};

/* ---------- Backlog box on the home screen, with Playing / Want to play / Finished ---------- */
const BL_NAMES = { playing: 'Playing', wishlist: 'Want to play', finished: 'Finished', '100': '100%', dropped: 'Stopped' };
{
  const _bb = buildBoxes; buildBoxes = function () {
    const out = _bb();
    if (st.backlogOn === false) return out;
    const bl = st.backlog || {}; const all = [...games(), ...androidGames()].filter((g) => bl[g.id]);
    if (all.length) { const at = Math.max(0, out.findIndex((b) => b.key === 'fav') + 1) || (out[0] && out[0].key === 'recent' ? 1 : 0); out.splice(at, 0, { key: 'backlog', name: 'Backlog', label: 'BACKLOG', games: all.sort((a, b) => a.name.localeCompare(b.name)), bl: true }); }
    return out;
  };
  let blFilter = '';
  const _chips = drawColChips; drawColChips = function () {
    if (!openBox || !openBox.bl) return _chips();
    const el = $('#bvChips'); el.classList.remove('hidden');
    const bl = st.backlog || {}; const n = (k) => openBox.games.filter((g) => bl[g.id] === k).length;
    el.innerHTML = [`<button class="chip f ${!blFilter ? 'on' : ''}" data-blf="">All <small>${openBox.games.length}</small></button>`, ...Object.entries(BL_NAMES).filter(([k]) => n(k)).map(([k, t]) => `<button class="chip f ${blFilter === k ? 'on' : ''}" data-blf="${k}">${t} <small>${n(k)}</small></button>`)].join('');
    el.querySelectorAll('[data-blf]').forEach((b) => (b.onclick = () => { blFilter = b.dataset.blf; drawColChips(); drawGrid(); setTimeout(() => { const x = document.querySelector(`[data-blf="${blFilter}"]`); x && x.focus(); }, 20); }));
  };
  const _grid = drawGrid; drawGrid = function () {
    if (openBox && openBox.bl && blFilter) { const keep = openBox.games; openBox.games = keep.filter((g) => (st.backlog || {})[g.id] === blFilter); _grid(); openBox.games = keep; }
    else _grid();
    // a small badge on each game that's in the backlog
    if (st.backlogOn === false) return;
    document.querySelectorAll('#grid .gcard').forEach((c) => { const k = (st.backlog || {})[c.dataset.id]; if (k && !c.querySelector('.blb')) c.querySelector('.case').insertAdjacentHTML('beforeend', `<div class="blb bl-${k}">${esc(BL_NAMES[k])}</div>`); });
  };
  const _obv = openBoxView; openBoxView = function (b) { if (!b.bl) blFilter = ''; _obv(b);
    // Continue Playing: clear it from here
    if (b.key === 'recent') { const h = document.querySelector('#boxView .bvhead'); if (h && !h.querySelector('#bvClr')) { h.insertAdjacentHTML('beforeend', '<button class="round f" id="bvClr" title="Clear Continue Playing">🧹</button>'); $('#bvClr').onclick = () => { st.recent = {}; save(); closeBoxView(); drawShelf(); toast('Continue Playing cleared'); }; } }
  };
}

/* ---------- in each game: your own cover, and take it out of Continue Playing ---------- */
{
  const _og = openGame; openGame = function (g) {
    _og(g);
    const row = document.querySelector('#sheetBox .gbtns'); if (!row) return;
    if (!g.pkg && window.AeroSys && AeroSys.pickImage) { row.insertAdjacentHTML('beforeend', '<button class="btn grey f" id="gCov">🖼 Cover</button>'); $('#gCov').onclick = () => coverSheet(g); }
    if (g.last && st.recentMax !== 0) { row.insertAdjacentHTML('beforeend', '<button class="btn grey f" id="gUnrec">Remove from Continue Playing</button>'); $('#gUnrec').onclick = () => { delete st.recent[g.id]; g.last = 0; save(); drawShelf(); if (openBox && openBox.key === 'recent') { openBox.games = openBox.games.filter((x) => x.id !== g.id); drawGrid(); } closeSheet(); toast('Removed from Continue Playing'); }; }
    // the backlog buttons say what they did right there
    const box = $('#sheetBox'); box.querySelectorAll('[data-bl]').forEach((b) => b.addEventListener('click', () => { drawShelf(); if (openBox) drawGrid(); }));
  };
}
function coverSheet(g) {
  const custom = (st.myCovers || {})[g.id];
  openSheet(`<h2>Cover for ${esc(g.name)}</h2><p class="muted">Use any picture on your phone. It's fitted into the game's case.</p>
    <div class="row"><button class="btn f" id="cvPick">Choose a picture</button>${custom ? '<button class="btn grey f" id="cvAuto">Go back to the automatic cover</button>' : ''}<button class="btn grey f" id="cvClose">Close</button></div>`);
  $('#cvClose').onclick = () => openGame(g);
  $('#cvPick').onclick = () => { pickWait = g; AeroSys.pickImage(); };
  const au = $('#cvAuto'); if (au) au.onclick = () => { try { AeroSys.deleteCover(custom); } catch {} delete st.myCovers[g.id]; delete st.covers[g.id]; save(); refreshCovers(); openGame(g); toast('Back to the automatic cover'); };
  setTimeout(() => { const b = $('#cvPick'); b && b.focus(); }, 60);
}
let pickWait = null;
function pickedBack() {
  if (!pickWait || !window.AeroSys || !AeroSys.takePicked) return;
  const v = AeroSys.takePicked(); if (!v) return;
  const g = pickWait; pickWait = null;
  if (v === 'CANCEL') return;
  if (v === 'ERROR') return toast('That picture couldn’t be used. Try another one.');
  st.myCovers = st.myCovers || {}; const old = st.myCovers[g.id]; if (old) { try { AeroSys.deleteCover(old); } catch {} }
  st.myCovers[g.id] = v; st.covers[g.id] = v; save(); refreshCovers(); openGame(g); toast('Cover changed');
}
function refreshCovers() { drawShelf(); if (openBox) { const k = openBox.key; const nb = boxes.find((b) => b.key === k); if (nb) openBox.games = nb.games; drawGrid(); } }
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(pickedBack, 200); });
window.addEventListener('focus', () => setTimeout(pickedBack, 200));
setInterval(pickedBack, 1500);
// your own covers always win over the automatic ones
{ const _cf = coverFor; coverFor = function (g, cb) { const m = (st.myCovers || {})[g.id]; if (m) return cb(m); return _cf(g, cb); }; }
