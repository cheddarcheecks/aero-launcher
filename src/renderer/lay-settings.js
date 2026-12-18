/* =====================================================================
   Settings → Home Screen: choose a layout, customise it, start-up screen and sounds
   Changes show straight away and are saved straight away.
   ===================================================================== */
let homeAdv = false;
const SND_EVENTS = [['move', 'Moving'], ['open', 'Selecting'], ['back', 'Going back'], ['tab', 'Changing tab'], ['launch', 'Starting a game'], ['error', 'Can’t go further']];
const LAY_ORDER = ['aero', 'ps5', 'ps4', 'ps3', 'switch', 'xone', 'x360', 'wii', 'shelf', 'wheel', 'minimal', 'grid', 'cinema', 'club', 'maid', 'shinobi'];
// little drawings of each layout for the picker (simple shapes, no logos)
function layThumb(id) {
  const T = {
    aero: '<div class="th aero"><i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="fl"></i></div>',
    ps5: '<div class="th ps5"><i class="row"></i><i class="ttl"></i><i class="btn"></i><i class="cards"></i></div>',
    ps4: '<div class="th ps4"><i class="bar"></i><i class="big"></i><i class="row"></i><i class="cards"></i></div>',
    ps3: '<div class="th ps3"><i class="cats"></i><i class="list"></i><i class="wave"></i></div>',
    switch: '<div class="th sw"><i class="row"></i><i class="dots"></i><i class="line"></i></div>',
    xone: '<div class="th xo"><i class="top"></i><i class="row"></i><i class="cards"></i></div>',
    x360: '<div class="th x3"><i class="tabs"></i><i class="g1"></i><i class="g2"></i><i class="g3"></i></div>',
    wii: '<div class="th wi"><i class="grid"></i><i class="bar"></i></div>',
    shelf: '<div class="th sh"><i class="s1"></i><i class="s2"></i></div>',
    wheel: '<div class="th wh"><i class="cov"></i><i class="w"></i></div>',
    minimal: '<div class="th mn"><i class="cov"></i></div>',
    grid: '<div class="th gr"><i class="side"></i><i class="grid"></i></div>',
    cinema: '<div class="th cn"><i class="ttl"></i><i class="row"></i></div>',
    club: '<div class="th clt"><i class="side"></i><i class="row"></i><i class="box"></i></div>',
    maid: '<div class="th mdt"><i class="card"></i><i class="bub"></i><i class="shelf"></i></div>',
    shinobi: '<div class="th sht"><i class="moon"></i><i class="ttl"></i><i class="row"></i></div>',
  };
  return T[id] || T.aero;
}
function curLayId() { return S.config.layout || 'aero'; }
async function saveLay(patch, redraw = true) {
  Object.assign(S.config, patch); if (draft) Object.assign(draft, JSON.parse(JSON.stringify(patch)));
  await window.api.saveConfig(patch);
  if (redraw) { layApply(); }
}
function setLayOpt(k, v) {
  const id = curLayId();
  if (id.startsWith('my-')) { const m = (S.config.myLayouts || []).find((x) => x.id === id); if (m) { m.opts = { ...(m.opts || {}), [k]: v }; return saveLay({ myLayouts: S.config.myLayouts }); } }
  const all = { ...(S.config.layoutOpts || {}) }; all[id] = { ...(all[id] || {}), [k]: v };
  return saveLay({ layoutOpts: all });
}
function homeTabHTML() {
  const id = curLayId(); const e = layEntry(id); const base = e.base; const def = LAYOUTS[base]; const o = (() => { const keep = L.id; L.id = id; const r = layOpts(); L.id = keep; return r; })();
  const dark = o.dark == null ? !!def.darkDefault : !!o.dark;
  const card = (lid, name, sub, extra = '') => `<button class="lp ${lid === id ? 'on' : ''}" data-lay="${lid}">${layThumb(LAYOUTS[lid] ? lid : (S.config.myLayouts || []).find((m) => m.id === lid)?.base)}<b>${esc(name)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}${extra}</button>`;
  const groups = [['Aero', LAY_ORDER.filter((k) => LAYOUTS[k].group === 'Aero')], ['Console styles', LAY_ORDER.filter((k) => LAYOUTS[k].group === 'Consoles')], ['Aero originals', LAY_ORDER.filter((k) => LAYOUTS[k].group === 'Aero originals')], ['Anime styles', LAY_ORDER.filter((k) => LAYOUTS[k].group === 'Anime')]];
  let h = `<p class="muted" style="margin-top:0">Choose how your home screen looks. Every style has all of Aero Launcher's features, works fully with a controller, and changes straight away. Logos are always your Aero logo.</p>`;
  for (const [g, ids] of groups) h += `<div class="section-h">${g}</div><div class="lpick">${ids.map((k) => card(k, LAYOUTS[k].name)).join('')}</div>`;
  const mine = S.config.myLayouts || [];
  if (mine.length) h += `<div class="section-h">My layouts</div><div class="lpick">${mine.map((m) => card(m.id, m.name, 'Based on ' + (LAYOUTS[m.base] || {}).name)).join('')}</div>`;
  h += `<div class="section-h">Customise ${esc(e.name || def.name)} <small>${esc(def.desc || '')}</small></div>`;
  // ----- simple options -----
  h += `<div class="toggle">Light or dark <span class="seg" style="display:inline-flex">${[['auto', '◐ Match the style'], ['dark', '☾ Dark'], ['light', '☀ Light']].map(([k, t]) => `<button data-mode="${k}" class="${(S.config.mode || 'auto') === k ? 'on' : ''}">${t}</button>`).join('')}</span></div>`;
  if (base === 'aero') h += `<p class="muted">Aero Original's colours, theme packs and box style are in <b>Music &amp; Look</b>.</p>`;
  if (base === 'ps4') h += `<div class="toggle">Theme colour ${swatches('theme', Object.entries(def.themes).map(([k, v]) => [k, v[0], v[2]]), o.theme || 'blue')}</div>`;
  if (base === 'xone') h += `<div class="toggle">Accent colour ${swatches('accent', Object.entries(def.accents).map(([k, v]) => [k, v[0], v[1]]), o.accent || '')}</div>`;
  if (base === 'x360' || base === 'grid') h += `<div class="toggle">Accent colour ${swatches('accent', [['', base === 'x360' ? '#109010' : '#3d8bff', 'Default'], ['#e81123', '#e81123', 'Red'], ['#ff8c00', '#ff8c00', 'Orange'], ['#744da9', '#744da9', 'Purple'], ['#0078d7', '#0078d7', 'Blue'], ['#e3008c', '#e3008c', 'Pink']], o.accent || '')}</div>`;
  if (base === 'ps3') h += `<div class="toggle">Background colour ${swatches('colour', [['month', 'conic-gradient(' + XMB_MONTHS.join(',') + ')', 'Changes every month'], ...XMB_MONTHS.map((c, i) => [c, c, new Date(2026, i, 1).toLocaleDateString('en-GB', { month: 'long' })])], o.colour || 'month')}</div>
      <label class="toggle"><input type="checkbox" data-lo="wave" ${o.wave !== false ? 'checked' : ''}> Flowing wave in the background</label>`;
  if (base === 'shelf') h += `<div class="toggle">Shelf wood ${swatches('wood', Object.entries(def.woods).map(([k, v]) => [k, v[0], v[2]]), o.wood || 'oak')}</div>`;
  if (base === 'wii') h += `<div class="toggle">Channel order <select data-lo="order">${[['recent', 'Recently played first'], ['name', 'A to Z (favourites first)'], ['console', 'By console (favourites first)']].map(([v, t]) => `<option value="${v}" ${(o.order || 'recent') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`;
  if (base === 'x360' || base === 'ps5' || base === 'ps4') h += `<p class="muted">Pin games to the front of your home screen: press ${padStyle === 'ps' ? '□' : 'X'} on a game and choose <b>Pin to Home</b>.</p>`;
  if (base !== 'aero') h += `<div class="toggle">Background <button class="btn small" id="loWp">${o.wallpaper ? 'Change photo or video' : 'Choose a photo or video'}</button>${o.wallpaper ? '<button class="btn small grey" id="loWpClear">Use the style’s own</button>' : ''}</div>`;
  // saved backgrounds: keep several and swap between them with one press
  if (base !== 'aero') {
    const wl = (o.wallpapers || []).filter((w) => w && w.url);
    if (o.wallpaper && !wl.some((w) => w.url === o.wallpaper)) wl.unshift({ url: o.wallpaper, video: !!o.wallpaperVideo });
    h += `<div class="toggle wpl"><span>Your backgrounds</span><div class="wpl-list">${wl.map((w, i) => `<button class="wpl-it ${w.url === o.wallpaper ? 'on' : ''}" data-wp="${i}" title="Use this background">${w.video ? `<video src="${esc(w.url)}" muted></video><i>▶</i>` : `<span style="background-image:url('${esc(w.url)}')"></span>`}</button><button class="wpl-x" data-wpx="${i}" title="Remove from the list">✕</button>`).join('')}<button class="btn small" id="loWpAdd">＋ Add another</button></div></div>`;
  }
  h += `<div class="toggle">Start-up screen <select data-lo="startup"><option value="launch" ${o.startup !== 'off' ? 'selected' : ''}>Show when Aero Launcher opens</option><option value="off" ${o.startup === 'off' ? 'selected' : ''}>Off</option></select><button class="btn small grey" id="loBoot">Watch it now</button></div>`;
  // ----- advanced -----
  h += `<div class="toggle"><button class="btn small grey" id="loAdv">${homeAdv ? 'Hide advanced options' : 'Show advanced options'}</button><button class="btn small grey" id="loSaveAs">Save as my own layout</button><button class="btn small grey" id="loExport">Share this layout</button><button class="btn small grey" id="loImport">Import a layout</button>${id.startsWith('my-') ? '<button class="btn small red" id="loDelMine">Delete this layout</button>' : ''}<button class="btn small grey" id="loReset">Reset this style</button></div>`;
  if (homeAdv && base !== 'aero') {
    h += `<div class="toggle">Tile size <select data-lo="tile">${[['s', 'Small'], ['m', 'Normal'], ['l', 'Large']].map(([v, t]) => `<option value="${v}" ${(o.tile || 'm') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="toggle">Animations <select data-lo="motion">${[['normal', 'Normal'], ['calm', 'Slower and calmer'], ['off', 'Off']].map(([v, t]) => `<option value="${v}" ${(o.motion || 'normal') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <label class="toggle"><input type="checkbox" data-lo="clock" ${o.clock !== false ? 'checked' : ''}> Show the clock</label>
      <label class="toggle"><input type="checkbox" data-lo="hints" ${o.hints !== false ? 'checked' : ''}> Show button hints</label>
      ${['ps5', 'ps4', 'switch', 'xone', 'wii'].includes(base) ? `<label class="toggle"><input type="checkbox" data-lo="cats" ${o.cats !== false ? 'checked' : ''}> Show console boxes (PlayStation 2, Switch, Steam…) on the home screen</label>` : ''}
      ${['ps5', 'ps4'].includes(base) ? `<label class="toggle"><input type="checkbox" data-lo="content" ${o.content !== false ? 'checked' : ''}> Show the row of extra cards under the games</label>` : ''}
      ${!['ps4', 'xone', 'x360', 'grid', 'ps3', 'shelf'].includes(base) ? `<div class="toggle">Highlight colour <input type="color" data-lo="accent" value="${o.accent || '#3d8bff'}"> <button class="btn small grey" id="loAccClear">Default</button></div>` : ''}
      <div class="toggle">Profile name <input type="text" id="loProf" value="${esc(profileName())}" placeholder="Player 1" style="max-width:260px"><button class="btn small" id="loProfSave">Save</button></div>`;
  }
  // ----- sounds -----
  const sf = S.config.soundFiles || {};
  h += `<div class="section-h">Sounds</div>
    <label class="toggle"><input type="checkbox" id="sndOn" ${S.config.sounds !== false ? 'checked' : ''}> Menu sounds</label>
    <div class="toggle">Sound pack <select id="sndPack"><option value="auto">Match the home screen style</option>${Object.entries(SND_PACKS).map(([k, p]) => `<option value="${k}" ${S.config.soundPack === k ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select><button class="btn small grey" id="sndTest">Test</button></div>
    <div class="toggle">Menu sound volume <input type="range" id="sndVol" min="0" max="1" step="0.05" value="${S.config.soundVolume ?? 0.8}" style="flex:1;max-width:300px"><span class="muted">Music volume is in Music &amp; Look</span></div>
    <div class="toggle"><button class="btn small grey" id="sndAdv">${homeAdv ? 'Hide your own sounds' : 'Use your own sounds…'}</button>${Object.keys(sf).length ? `<span class="muted">${Object.keys(sf).length} custom sound${Object.keys(sf).length === 1 ? '' : 's'}</span><button class="btn small grey" id="sndReset">Reset sounds</button>` : ''}</div>`;
  if (homeAdv) h += SND_EVENTS.map(([k, t]) => `<div class="toggle">${t} <span class="muted" style="flex:1">${sf[k] ? esc(fileName(sf[k])) : 'from the sound pack'}</span><button class="btn small" data-sndpick="${k}">Choose</button>${sf[k] ? `<button class="btn small grey" data-sndrm="${k}">Remove</button>` : ''}<button class="btn small grey" data-sndtry="${k}">▶</button></div>`).join('');
  return h;
}
function swatches(key, list, cur) {
  return `<span class="lsw">${list.map(([v, c, t]) => `<button class="lswb ${v === cur ? 'on' : ''}" data-sw="${key}" data-v="${esc(v)}" title="${esc(t)}" style="background:${c}"></button>`).join('')}</span>`;
}
function wireHome(b) {
  const redraw = () => { const sc = $('#sbody').scrollTop; drawTab(); $('#sbody').scrollTop = sc; refreshModalNav(true); };
  b.querySelectorAll('[data-lay]').forEach((x) => (x.onclick = async () => { const id = x.dataset.lay; await saveLay({ layout: id }); sndPlay('open'); redraw(); toast('Home screen: ' + (LAYOUTS[id] ? LAYOUTS[id].name : (S.config.myLayouts.find((m) => m.id === id) || {}).name)); if (layOpts().startup !== 'off') setTimeout(() => { sessionStorage.removeItem('aeroBooted'); layStartup(true); }, 150); }));
  b.querySelectorAll('[data-mode]').forEach((x) => (x.onclick = async () => { await setMode(x.dataset.mode); redraw(); }));
  b.querySelectorAll('[data-lo]').forEach((x) => x.addEventListener(x.type === 'color' ? 'input' : 'change', async () => { const v = x.type === 'checkbox' ? x.checked : x.value; await setLayOpt(x.dataset.lo, v); if (x.type !== 'color') redraw(); }));
  b.querySelectorAll('[data-sw]').forEach((x) => (x.onclick = async () => { await setLayOpt(x.dataset.sw, x.dataset.v); sndPlay('move'); redraw(); }));
  const on = (id, fn) => { const el = $('#' + id); if (el) el.onclick = fn; };
  const wpList = () => { const o2 = layOpts(); const wl = (o2.wallpapers || []).filter((w) => w && w.url); if (o2.wallpaper && !wl.some((w) => w.url === o2.wallpaper)) wl.unshift({ url: o2.wallpaper, video: !!o2.wallpaperVideo }); return wl; };
  const addWp = async () => { const f = await pickFile('media', 'Choose a photo or video for the background'); if (!f) return; const video = /\.(mp4|webm|mov|m4v|mkv|ogv)$/i.test(f.path); const wl = wpList(); if (!wl.some((w) => w.url === f.url)) wl.push({ url: f.url, video }); await setLayOpt('wallpapers', wl); await setLayOpt('wallpaperVideo', video); await setLayOpt('wallpaper', f.url); redraw(); };
  on('loWp', addWp); on('loWpAdd', addWp);
  b.querySelectorAll('[data-wp]').forEach((x) => (x.onclick = async () => { const w = wpList()[+x.dataset.wp]; if (!w) return; await setLayOpt('wallpapers', wpList()); await setLayOpt('wallpaperVideo', !!w.video); await setLayOpt('wallpaper', w.url); sndPlay('tab'); redraw(); }));
  b.querySelectorAll('[data-wpx]').forEach((x) => (x.onclick = async () => { const wl = wpList(); const gone = wl.splice(+x.dataset.wpx, 1)[0]; await setLayOpt('wallpapers', wl); if (gone && gone.url === layOpts().wallpaper) { const nx = wl[0]; await setLayOpt('wallpaperVideo', !!(nx && nx.video)); await setLayOpt('wallpaper', nx ? nx.url : ''); } redraw(); }));
  on('loWpClear', async () => { await setLayOpt('wallpaper', ''); redraw(); });
  on('loBoot', () => { closeModal(); setTimeout(() => layStartup(true), 200); });
  on('loAdv', () => { homeAdv = !homeAdv; redraw(); });
  on('loExport', exportLayout);
  on('loImport', importLayout);
  on('sndAdv', () => { homeAdv = !homeAdv; redraw(); });
  on('loAccClear', async () => { await setLayOpt('accent', ''); redraw(); });
  on('loProfSave', async () => { const v = ($('#loProf').value || '').trim().slice(0, 24); if (!v) return toast('Type a name first'); await renameProfile(v); toast('Profile renamed to ' + v); });
  on('loReset', () => confirmModal('Reset this style?', 'Its colours, background and options go back to how they started. Your games and music aren’t touched.', 'Reset', async () => {
    const id = curLayId(); if (id.startsWith('my-')) { const m = S.config.myLayouts.find((x) => x.id === id); if (m) m.opts = {}; await saveLay({ myLayouts: S.config.myLayouts }); }
    else { const all = { ...(S.config.layoutOpts || {}) }; delete all[id]; await saveLay({ layoutOpts: all }); }
    tab = 'home'; openSettings();
  }, () => { tab = 'home'; openSettings(); }));
  on('loSaveAs', () => namePrompt('Name your layout', '', async (n) => {
    const e = layEntry(curLayId()); const keep = L.id; L.id = curLayId(); const opts = { ...((S.config.layoutOpts || {})[e.id] || {}), ...(e.id.startsWith('my-') ? e.opts : {}) }; L.id = keep;
    const m = { id: 'my-' + Date.now().toString(36), name: n, base: e.base, opts };
    await saveLay({ myLayouts: [...(S.config.myLayouts || []), m], layout: m.id });
    toast('Saved “' + n + '”. Change it any way you like.'); tab = 'home'; openSettings();
  }));
  on('loDelMine', () => confirmModal('Delete this layout?', 'Only your saved layout is removed. Your games and music aren’t touched.', 'Delete', async () => {
    const id = curLayId(); const m = S.config.myLayouts.find((x) => x.id === id); await saveLay({ myLayouts: S.config.myLayouts.filter((x) => x.id !== id), layout: m ? m.base : 'aero' }); tab = 'home'; openSettings();
  }, () => { tab = 'home'; openSettings(); }));
  // sounds (saved straight away so you can hear them)
  const so = $('#sndOn'); if (so) so.onchange = async () => { await saveLay({ sounds: so.checked }, false); if (so.checked) sndPlay('open'); };
  const sp = $('#sndPack'); if (sp) sp.onchange = async () => { await saveLay({ soundPack: sp.value }, false); sndPlay('open'); };
  on('sndTest', () => { let t = 0; for (const ev of ['move', 'move', 'tab', 'open', 'back', 'launch']) { setTimeout(() => sndPlay(ev), t); t += ev === 'launch' ? 0 : 320; } });
  const sv = $('#sndVol'); if (sv) { sv.oninput = () => { S.config.soundVolume = +sv.value; if (draft) draft.soundVolume = +sv.value; }; sv.onchange = async () => { await saveLay({ soundVolume: +sv.value }, false); sndPlay('move'); }; }
  b.querySelectorAll('[data-sndpick]').forEach((x) => (x.onclick = async () => { const f = await pickFile('audio', 'Choose a sound for ' + SND_EVENTS.find((e) => e[0] === x.dataset.sndpick)[1].toLowerCase()); if (!f) return; await saveLay({ soundFiles: { ...(S.config.soundFiles || {}), [x.dataset.sndpick]: f.path } }, false); sndPlay(x.dataset.sndpick); redraw(); }));
  b.querySelectorAll('[data-sndrm]').forEach((x) => (x.onclick = async () => { const s = { ...(S.config.soundFiles || {}) }; delete s[x.dataset.sndrm]; await saveLay({ soundFiles: s }, false); redraw(); }));
  b.querySelectorAll('[data-sndtry]').forEach((x) => (x.onclick = () => sndPlay(x.dataset.sndtry)));
  on('sndReset', async () => { await saveLay({ soundFiles: {} }, false); redraw(); });
}
