'use strict';
/* ---------------- Shinobi: a ninja fighting-game menu ----------------
   Like a big anime fighting game's mode select: an ink-brush banner, a huge painted title for the box
   you're on with arrows to flip between boxes, your games on slanted plates along the bottom, a large
   cover on the right, and a dark strip with a line about the box and the buttons. Looks best with a
   moving (video) background. */

// built-in sounds: wooden "clack" and a sword-like ring. Your own sound files can replace them.
SND_PACKS.shinobi = { name: 'Shinobi', move: [['triangle', 820, 0.04, 0.08, 0, 560]], tab: [['square', 520, 0.05, 0.05, 0, 1400], ['triangle', 1660, 0.12, 0.03, 0.03]], open: [['triangle', 980, 0.06, 0.07], ['sine', 1960, 0.35, 0.04, 0.04]], back: [['triangle', 620, 0.06, 0.07, 0, 420]], launch: [['square', 440, 0.06, 0.05], ['sine', 1760, 0.5, 0.05, 0.05], ['sine', 2637, 0.6, 0.03, 0.12]], error: [['triangle', 300, 0.12, 0.07]] };

const SHI_COLS = [['#ff7a1a', '#ffd21f'], ['#2fbf3a', '#c8f53a'], ['#1d8fe8', '#55e0ff'], ['#8a3fe0', '#e08aff'], ['#e8233a', '#ff9a6b'], ['#e8a21d', '#fff36b']];

LAYOUTS.shinobi = {
  name: 'Shinobi', group: 'Anime', darkDefault: true, sound: 'shinobi',
  desc: 'A ninja fighting-game menu: an ink-brush banner, a huge painted title for each box, games on slanted plates and a big cover. Made for a moving video background.',
  st: { fi: 0, sels: {} },
  homeSel() { return 0; },
  boxes() { return [{ key: 'recent', name: 'Continue', games: layRecent(30), cat: null }, ...layFilters().filter((f) => !f.sub), ...storeActsRow().map((a) => ({ key: 'act-' + a.act, name: a.act === 'random' ? 'Random' : a.act === 'library' ? 'Library' : a.name, act: a.act, games: [] }))]; },
  draw() {
    const root = $('#lay'); const st = this.st; const c = layTop();
    $('#layBg').innerHTML = layWallpaper('<div class="sh-bgd"><div class="sh-moon"></div><div class="sh-cloud"></div></div>');
    if (c.kind === 'library') { root.innerHTML = '<div class="shi shi-libwrap"></div>'; libDraw(root.firstChild, { cls: 'shilib', cols: 7 }); return; }
    const fs = this.boxes(); this._fs = fs; st.fi = Math.min(st.fi, fs.length - 1);
    root.innerHTML = `<div class="shi">
      <div class="shi-brush"><span>Game Select</span></div>
      <div class="shi-note"><span class="shi-n"></span><span class="shi-clock">${layClock()}</span></div>
      <div class="shi-up">▲</div><div class="shi-title"></div><div class="shi-dn">▼</div>
      <div class="shi-port"></div>
      <div class="shi-row"></div>
      <div class="shi-bar"><span class="shi-desc"></span><span class="shi-keys">${[['x', 'Options'], ['y', 'Favourite'], ['a', 'Confirm'], ['b', 'Back']].map(([k, t]) => `<span>${padLbl(k)} ${t}</span>`).join('')}</span></div>
    </div>`;
    root.querySelector('.shi-up').onclick = () => this.flip(-1); root.querySelector('.shi-dn').onclick = () => this.flip(1);
    this.box(true);
  },
  flip(d) { const st = this.st; st.fi = (st.fi + d + this._fs.length) % this._fs.length; sndPlay('tab'); this.box(false, d); },
  box(first, dir = 1) {
    const st = this.st; const root = $('#lay'); const f = this._fs[st.fi];
    const [a, b] = SHI_COLS[st.fi % SHI_COLS.length];
    const t = root.querySelector('.shi-title');
    t.innerHTML = `<span style="--a:${a};--b:${b}">${esc(f.name)}</span>`;
    t.classList.remove('in', 'in-up', 'in-dn'); void t.offsetWidth; t.classList.add(first ? 'in' : dir > 0 ? 'in-dn' : 'in-up');
    t.style.fontSize = (f.name.length > 11 ? Math.max(70, 150 - (f.name.length - 11) * 9) : 150) + 'px';
    root.querySelector('.shi-n').textContent = f.act ? '' : `${f.games.length} game${f.games.length === 1 ? '' : 's'} ready!`;
    const row = root.querySelector('.shi-row');
    row.innerHTML = f.games.map((g, i) => `<div class="shi-g" data-i="${i}">${covHTML(g)}</div>`).join('');
    covHydrate(row);
    row.querySelectorAll('.shi-g').forEach((e) => (e.onclick = () => { const i = +e.dataset.i; if ((st.sels[f.key] || 0) === i) layAct(L.focus); else { st.sels[f.key] = i; sndPlay('move'); this.sel(); } }));
    this.sel();
  },
  sel() {
    const st = this.st; const root = $('#lay'); const f = this._fs[st.fi]; const n = f.games.length;
    const i = Math.min(st.sels[f.key] || 0, Math.max(0, n - 1)); st.sels[f.key] = i;
    const row = root.querySelector('.shi-row');
    row.querySelectorAll('.shi-g').forEach((e, k) => e.classList.toggle('sel', k === i));
    const s = row.children[i]; if (s) { const fresh = !row._shown; row._shown = 1; row.scrollTo({ left: Math.max(0, s.offsetLeft - row.clientWidth / 2 + s.offsetWidth / 2), behavior: fresh ? 'instant' : 'smooth' }); }
    const g = f.games[i];
    const port = root.querySelector('.shi-port');
    port.innerHTML = g ? `<div class="shi-pc">${covHTML(g)}</div>` : f.act ? `<div class="shi-pa">${ico(actItem(f.act).icon)}</div>` : '';
    if (g) covHydrate(port);
    port.classList.remove('pop'); void port.offsetWidth; port.classList.add('pop');
    const desc = f.act ? { store: 'In this menu, you can find new games to buy.', library: 'In this menu, you can see every game you have.', random: 'In this menu, a game is picked for you at random.', settings: 'In this menu, you can change how the launcher looks and sounds.' }[f.act]
      : g ? `${g.name}  •  ${sysShort(g)}${playSecs(g) >= 60 ? '  •  ' + fmtTime(playSecs(g)) + ' played' : ''}` : `In this box, you'll find your ${f.name} games.`;
    root.querySelector('.shi-desc').textContent = desc;
    layFocus(f.act ? actItem(f.act) : g ? gameItem(g) : null, f.cat || null);
  },
  input(btn) {
    const c = layTop(); const st = this.st;
    if (c.kind === 'library') return libInput($('#lay .shi-libwrap'), btn) ? undefined : false;
    const f = this._fs[st.fi]; const n = f.games.length; const i = st.sels[f.key] || 0;
    if (btn === 'up' || btn === 'lb') return this.flip(-1);
    if (btn === 'down' || btn === 'rb') return this.flip(1);
    if (btn === 'left' || btn === 'right') { if (!n) return false; const s = Math.max(0, Math.min(n - 1, i + (btn === 'right' ? 1 : -1))); if (s !== i) { st.sels[f.key] = s; sndPlay('move'); this.sel(); } else return false; return; }
    if (btn === 'a') { if (f.act) { sndPlay('open'); return ACTS[f.act].run(); } if (!n) return sndPlay('error'); return layAct(L.focus); }
    if (btn === 'x') return layOptions(L.focus);
    if (btn === 'y') return layFav(L.focus);
    if (btn === 'b') { if (st.fi) { st.fi = 0; sndPlay('back'); this.box(false, -1); } return; }
    return false;
  },
  tick() { const c = $('#lay .shi-clock'); if (c) c.textContent = layClock(); },
  boot() { return `<div class="bshi"><div class="bshi-slash"></div><div class="bshi-logo">${AERO_LOGO}</div><div class="bshi-t">Press ${padLbl('a')}</div></div>`; },
  bootMs: 2600, bootSound() { bootChord([[220, 0, 0.3, 0.05], [1760, 0.12, 0.9, 0.035], [2637, 0.2, 1.2, 0.025]]); },
};
