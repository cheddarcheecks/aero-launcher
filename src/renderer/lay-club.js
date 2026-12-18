'use strict';
/* ---------------- Club: a cute visual-novel style home screen ----------------
   A menu down the left on a striped pastel panel, your games in a row, and a story-style text box at the
   bottom that "types out" the game you're on, with a little name tag. Looks best with your own background. */

SND_PACKS.club = { name: 'Club', move: [['sine', 1175, 0.06, 0.045, 0, 1318]], tab: [['sine', 880, 0.08, 0.05, 0, 1046]], open: [['sine', 784, 0.08, 0.05], ['sine', 1175, 0.12, 0.05, 0.08]], back: [['sine', 1046, 0.08, 0.05], ['sine', 784, 0.12, 0.05, 0.08]], launch: [['sine', 659, 0.12, 0.05], ['sine', 880, 0.12, 0.05, 0.11], ['sine', 1318, 0.3, 0.05, 0.22]], error: [['sine', 587, 0.12, 0.05]] };

LAYOUTS.club = {
  name: 'Club', group: 'Anime', darkDefault: false, sound: 'club',
  desc: 'A sweet visual-novel look: a pastel menu down the side, your games in a row and a story text box that types out what you\'re on. Great with your own background picture.',
  defaults: { typing: true },
  st: { zone: 'menu', mi: 0, sels: {} },
  homeSel() { return 0; },
  menu() {
    const fs = [{ key: 'recent', name: 'Continue', games: layRecent(30), cat: null }, ...layFilters().filter((f) => !f.sub)];
    const acts = storeActsRow().map((a) => ({ name: a.act === 'random' ? 'Pick for me' : a.act === 'library' ? 'Library' : a.name, act: a.act }));
    return [...fs.map((f) => ({ ...f, kind: 'f' })), ...acts.map((a) => ({ ...a, kind: 'act' }))];
  },
  draw() {
    const root = $('#lay'); const st = this.st; const c = layTop();
    $('#layBg').innerHTML = layWallpaper('<div class="cl-bg"></div>');
    if (c.kind === 'library') { root.innerHTML = '<div class="cl cl-libwrap"></div>'; libDraw(root.firstChild, { cls: 'cllib', cols: 7 }); return; }
    const m = this.menu(); this._m = m; st.mi = Math.min(st.mi, m.length - 1);
    root.innerHTML = `<div class="cl ${layDark() ? 'dark' : ''}">
      <div class="cl-side"><div class="cl-logo">${AERO_LOGO}</div>
        <div class="cl-menu">${m.map((x, i) => `<div class="cl-m" data-i="${i}">${esc(x.name)}</div>`).join('')}</div></div>
      <div class="cl-row"></div>
      <div class="cl-box"><div class="cl-name"></div><div class="cl-text"></div><div class="cl-next">▼</div></div>
      <div class="cl-quick">${[['a', 'Play'], ['x', 'Options'], ['y', 'Favourite'], ['b', 'Back'], ['start', 'Settings']].map(([k, t]) => `<span>${padLbl(k)} ${t}</span>`).join('')}<span class="cl-clock">${layClock()}</span></div>
    </div>`;
    root.querySelectorAll('.cl-m').forEach((e) => (e.onclick = () => { const i = +e.dataset.i; if (st.mi === i && st.zone === 'menu') this.enter(); else { st.mi = i; st.zone = 'menu'; sndPlay('tab'); this.sel(); } }));
    this.sel(true);
  },
  cur() { return this._m[this.st.mi]; },
  row() {
    const st = this.st; const f = this.cur(); const row = $('#lay .cl-row'); if (!row) return;
    const games = f.kind === 'f' ? f.games : [];
    if (row.dataset.k !== f.key + games.length) {
      row.dataset.k = f.key + games.length;
      row.innerHTML = games.length ? games.map((g, i) => `<div class="cl-g" data-i="${i}">${covHTML(g)}</div>`).join('') : '';
      covHydrate(row);
      row.querySelectorAll('.cl-g').forEach((e) => (e.onclick = () => { const i = +e.dataset.i; if (st.zone === 'games' && (st.sels[f.key] || 0) === i) layAct(L.focus); else { st.zone = 'games'; st.sels[f.key] = i; sndPlay('move'); this.sel(); } }));
    }
    const i = Math.min(st.sels[f.key] || 0, Math.max(0, games.length - 1)); st.sels[f.key] = i;
    row.querySelectorAll('.cl-g').forEach((e, k) => e.classList.toggle('sel', st.zone === 'games' && k === i));
    const s = row.querySelector('.cl-g.sel') || row.children[i];
    if (s) { const fresh = !row._shown; row._shown = 1; row.scrollTo({ left: Math.max(0, s.offsetLeft - row.clientWidth / 2 + s.offsetWidth / 2), behavior: fresh ? 'instant' : 'smooth' }); }
  },
  sel() {
    const st = this.st; const root = $('#lay'); const f = this.cur(); if (!f) return;
    root.querySelectorAll('.cl-m').forEach((e, k) => { e.classList.toggle('on', k === st.mi); e.classList.toggle('here', k === st.mi && st.zone === 'games'); });
    this.row();
    let name, text, item = null;
    if (f.kind === 'act') { name = 'Aero'; text = { store: 'Want to find something new to play? Let\'s look at the store together!', library: 'Here\'s every single game you have, all in one place.', random: 'Can\'t decide? Leave it to me, I\'ll pick something fun!', settings: 'Let\'s change how things look and sound. Take your time.' }[f.act] || f.name; item = actItem(f.act); }
    else if (st.zone === 'menu') { name = 'Aero'; const n = f.games.length; text = f.key === 'recent' ? (n ? `Welcome back! Shall we carry on with ${f.games[0].name}?` : 'Welcome to the club! Pick a game to start.') : `${f.name}: ${n} game${n === 1 ? '' : 's'}. Press ${'→'} to choose one.`; item = f.cat || null; }
    else {
      const g = f.games[st.sels[f.key] || 0]; item = g ? gameItem(g) : null;
      name = g ? g.name : 'Aero';
      text = g ? [sysShort(g), playSecs(g) >= 60 ? `you've played for ${fmtTime(playSecs(g))}` : 'you haven\'t played this one yet'].filter(Boolean).join(', ') + '. Ready to play?' : 'Nothing here yet.';
    }
    root.querySelector('.cl-name').textContent = name;
    this.type(root.querySelector('.cl-text'), text);
    layFocus(item, f.cat || null);
  },
  // the text box types its words out, like a story game (turn it off in the style's options)
  type(el, text) {
    clearInterval(this._ti);
    if (layOpts().typing === false || document.body.classList.contains('lowfx')) { el.textContent = text; return; }
    let k = 0; el.textContent = '';
    this._ti = setInterval(() => { k += 2; el.textContent = text.slice(0, k); if (k >= text.length) clearInterval(this._ti); }, 18);
  },
  enter() {
    const st = this.st; const f = this.cur();
    if (f.kind === 'act') { sndPlay('open'); return ACTS[f.act].run(); }
    if (!f.games.length) return sndPlay('error');
    st.zone = 'games'; sndPlay('open'); this.sel();
  },
  input(btn) {
    const c = layTop(); const st = this.st;
    if (c.kind === 'library') return libInput($('#lay .cl-libwrap'), btn) ? undefined : false;
    const f = this.cur(); const n = f.kind === 'f' ? f.games.length : 0; const i = st.sels[f.key] || 0;
    if (st.zone === 'menu') {
      if (btn === 'up' || btn === 'down') { const m = Math.max(0, Math.min(this._m.length - 1, st.mi + (btn === 'down' ? 1 : -1))); if (m !== st.mi) { st.mi = m; sndPlay('move'); this.sel(); } }
      else if (btn === 'right' || btn === 'a') this.enter();
      else if (btn === 'lb' || btn === 'rb') { st.mi = (st.mi + (btn === 'rb' ? 1 : -1) + this._m.length) % this._m.length; sndPlay('tab'); this.sel(); }
      else if (btn === 'x' && f.kind === 'f' && f.games[0]) { st.zone = 'games'; this.sel(); layOptions(L.focus); }
      else return false;
      return;
    }
    if (btn === 'left' && i === 0) { st.zone = 'menu'; sndPlay('back'); return this.sel(); }
    if (btn === 'left' || btn === 'right') { const s = Math.max(0, Math.min(n - 1, i + (btn === 'right' ? 1 : -1))); if (s !== i) { st.sels[f.key] = s; sndPlay('move'); this.sel(); } }
    else if (btn === 'up' || btn === 'down' || btn === 'lb' || btn === 'rb') { st.zone = 'menu'; st.mi = Math.max(0, Math.min(this._m.length - 1, st.mi + (btn === 'down' || btn === 'rb' ? 1 : -1))); sndPlay('tab'); this.sel(); }
    else if (btn === 'a') layAct(L.focus); else if (btn === 'x') layOptions(L.focus); else if (btn === 'y') { layFav(L.focus); }
    else if (btn === 'b') { st.zone = 'menu'; sndPlay('back'); this.sel(); }
    else return false;
  },
  tick() { const c = $('#lay .cl-clock'); if (c) c.textContent = layClock(); },
  boot() { return `<div class="bcl"><div class="bcl-logo">${AERO_LOGO}</div><div class="bcl-t">Welcome to the club!</div></div>`; },
  bootMs: 2600, bootSound() { bootChord([[784, 0, 0.5, 0.04], [988, 0.18, 0.5, 0.04], [1175, 0.36, 0.5, 0.04], [1568, 0.54, 1.2, 0.035]]); },
};
