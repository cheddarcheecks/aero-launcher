'use strict';
/* ---------- Anime styles (Club, Dragon Café, Shinobi) and your own backgrounds ----------
   The same three styles as the PC, with their sounds and start-up screens, shown together as "Anime styles".
   Every style can keep a list of your own background pictures: the first one you choose is used,
   and you can switch between them or remove them in Settings → Home screen style. */

SND_PACKS.club = { name: 'Club', move: [['sine', 1175, 0.06, 0.045, 0, 1318]], tab: [['sine', 880, 0.08, 0.05, 0, 1046]], open: [['sine', 784, 0.08, 0.05], ['sine', 1175, 0.12, 0.05, 0.08]], back: [['sine', 1046, 0.08, 0.05], ['sine', 784, 0.12, 0.05, 0.08]], launch: [['sine', 659, 0.12, 0.05], ['sine', 880, 0.12, 0.05, 0.11], ['sine', 1318, 0.3, 0.05, 0.22]] };
SND_PACKS.maid = { name: 'Café bell', move: [['triangle', 1568, 0.05, 0.05, 0, 1760]], tab: [['triangle', 1175, 0.07, 0.05]], open: [['triangle', 1318, 0.09, 0.05], ['triangle', 1976, 0.18, 0.04, 0.07]], back: [['triangle', 1318, 0.07, 0.05], ['triangle', 988, 0.12, 0.05, 0.07]], launch: [['triangle', 1568, 0.12, 0.05], ['triangle', 2093, 0.14, 0.05, 0.1], ['sine', 2637, 0.5, 0.04, 0.2]] };
SND_PACKS.shinobi = { name: 'Shinobi', move: [['triangle', 820, 0.04, 0.08, 0, 560]], tab: [['square', 520, 0.05, 0.05, 0, 1400], ['triangle', 1660, 0.12, 0.03, 0.03]], open: [['triangle', 980, 0.06, 0.07], ['sine', 1960, 0.35, 0.04, 0.04]], back: [['triangle', 620, 0.06, 0.07, 0, 420]], launch: [['square', 440, 0.06, 0.05], ['sine', 1760, 0.5, 0.05, 0.05], ['sine', 2637, 0.6, 0.03, 0.12]] };
// "No sounds" stays last in the sound pack list
{ const s = SND_PACKS.silent; delete SND_PACKS.silent; SND_PACKS.silent = s; }

Object.assign(STYLES, {
  club: { name: 'Club', snd: 'club', a: '#ffb3d6', b: '#fff3f9', light: true, anime: true },
  maid: { name: 'Dragon Café', snd: 'maid', a: '#ffd9a8', b: '#5fa463', light: true, anime: true },
  shinobi: { name: 'Shinobi', snd: 'shinobi', a: '#b3121f', b: '#12060a', anime: true },
});
Object.assign(BOOT, {
  club: () => `<div class="bcl"><img class="bootlogo dk" src="logo.png"><div class="bcl-t">Welcome to the club!</div></div>`,
  maid: () => `<div class="bmd"><div class="bmd-frill"></div><img class="bootlogo dk" src="logo.png"><div class="bmd-t">Welcome home!</div></div>`,
  shinobi: () => `<div class="bsn"><div class="bsn-moon"></div><div class="bsn-brush"><img class="bootlogo" src="logo.png"></div></div>`,
});
Object.assign(BOOT_SND, {
  club: [[784, 0, 0.5, 0.04], [988, 0.18, 0.5, 0.04], [1175, 0.36, 0.5, 0.04], [1568, 0.54, 1.2, 0.035]],
  maid: [[1568, 0, 0.6, 0.035], [2093, 0.12, 0.6, 0.03], [1318, 0.5, 0.5, 0.035], [1568, 0.62, 1.2, 0.03]],
  shinobi: [[220, 0, 0.3, 0.05], [1760, 0.12, 0.9, 0.035], [2637, 0.2, 1.2, 0.025]],
});

/* ---------- your own backgrounds, per style ---------- */
const styleBgs = (id) => { st.styleBgs = st.styleBgs || {}; const o = st.styleBgs[id] = st.styleBgs[id] || { cur: '', list: [] }; o.list = (o.list || []).filter(Boolean); if (o.cur && !o.list.includes(o.cur)) o.list.unshift(o.cur); return o; };
function applyStyleBg() {
  const o = (st.styleBgs || {})[curStyle()]; const url = o && o.cur;
  const bg = $('#bg'); if (!bg) return;
  document.body.classList.toggle('hasbg', !!url);
  bg.style.setProperty('--ubg', url ? `url("${url.replace(/"/g, '%22')}")` : 'none');
}
{ const _as = applyStyle; applyStyle = function () { _as(); applyStyleBg(); }; applyTheme = applyStyle; applyStyle(); }

let bgWait = null;
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !bgWait) return;
  setTimeout(() => {
    if (!bgWait || !window.AeroSys || !AeroSys.takePicked) return;
    const v = AeroSys.takePicked(); if (!v) return;
    const id = bgWait; bgWait = null;
    if (v === 'CANCEL') return;
    if (v === 'ERROR') return toast('That picture couldn’t be used. Try another one.');
    const o = styleBgs(id); if (!o.list.includes(v)) o.list.push(v); o.cur = v; save(); applyStyle(); drawSettings();
    setTimeout(() => { const e = document.querySelector(`[data-ubg="${o.list.indexOf(v)}"]`); if (e) { e.focus({ preventScroll: true }); e.scrollIntoView({ block: 'nearest' }); } }, 40);
    toast('Background added');
  }, 200);
});

/* ---------- Settings: Anime styles group and the backgrounds list ---------- */
{
  const _draw = drawSettings; drawSettings = function () {
    _draw();
    const pick = document.querySelector('#setBody .stpick'); if (!pick) return;
    // move the anime styles into their own group (the buttons keep their click handlers)
    const an = [...pick.querySelectorAll('[data-style]')].filter((b) => (STYLES[b.dataset.style] || {}).anime);
    if (an.length) {
      pick.insertAdjacentHTML('afterend', '<h4 class="sgrp">Anime styles</h4><div class="stpick anime"></div>');
      const box = pick.parentNode.querySelector('.stpick.anime'); an.forEach((b) => box.appendChild(b));
      pick.insertAdjacentHTML('beforebegin', '<h4 class="sgrp">Console and classic styles</h4>');
    }
    // backgrounds for the current style
    const id = curStyle(); const o = styleBgs(id); const canPick = !!(window.AeroSys && AeroSys.pickImage);
    const html = `<div class="ubg"><div class="row"><div><b>Your backgrounds for ${esc(STYLES[id].name)}</b><span>${o.list.length ? 'Tap one to use it. The ✕ takes it off the list.' : 'Use any picture on your phone as this style’s background.'}</span></div></div>
      <div class="ubg-list">${o.list.map((u, i) => `<button class="ubg-it f ${u === o.cur ? 'on' : ''}" data-ubg="${i}" style="background-image:url('${esc(u)}')"></button><button class="ubg-x f" data-ubgx="${i}" title="Remove">✕</button>`).join('')}
        ${canPick ? '<button class="btn f" id="ubgAdd">＋ Add a picture</button>' : ''}${o.cur ? '<button class="btn grey f" id="ubgOff">Use the style’s own</button>' : ''}</div></div>`;
    const last = (pick.parentNode.querySelector('.stpick.anime') || pick).nextElementSibling;
    (last || pick).insertAdjacentHTML('afterend', html);
    const host = $('#setBody'); const re = (sel) => { drawSettings(); setTimeout(() => { const e = document.querySelector(sel); if (e) { e.focus({ preventScroll: true }); e.scrollIntoView({ block: 'nearest' }); } }, 30); };
    host.querySelectorAll('[data-ubg]').forEach((b) => (b.onclick = () => { o.cur = o.list[+b.dataset.ubg] || ''; save(); applyStyle(); re(`[data-ubg="${b.dataset.ubg}"]`); }));
    host.querySelectorAll('[data-ubgx]').forEach((b) => (b.onclick = () => {
      const i = +b.dataset.ubgx; const gone = o.list.splice(i, 1)[0];
      if (gone === o.cur) o.cur = o.list[0] || '';
      const used = Object.values(st.styleBgs || {}).some((x) => (x.list || []).includes(gone)) || Object.values(st.myCovers || {}).includes(gone);
      if (!used) { try { AeroSys.deleteCover(gone); } catch {} }
      save(); applyStyle(); re(o.list.length ? `[data-ubg="${Math.min(i, o.list.length - 1)}"]` : '#ubgAdd');
    }));
    const add = $('#ubgAdd'); if (add) add.onclick = () => { bgWait = id; AeroSys.pickImage(); };
    const off = $('#ubgOff'); if (off) off.onclick = () => { o.cur = ''; save(); applyStyle(); re('#ubgAdd'); };
  };
}
