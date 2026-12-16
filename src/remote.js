// Phone remote: a small web page on your home Wi-Fi to browse and start games from your phone.
const http = require('http');
const os = require('os');
const crypto = require('crypto');
const fs = require('fs');

function lanAddress() {
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) {
    if (a.family === 'IPv4' && !a.internal && !/^169\.254\./.test(a.address)) return a.address;
  }
  return '127.0.0.1';
}

const PAGE = (title) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0d1117"><title>${title}</title>
<style>
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#0d1117;color:#e9edf2}
header{position:sticky;top:0;z-index:5;padding:14px 16px 10px;background:linear-gradient(#0d1117 75%,rgba(13,17,23,0))}
h1{margin:0 0 10px;font-size:22px;letter-spacing:.5px}h1 span{color:#3ad8ff}
input{width:100%;padding:12px 14px;border-radius:14px;border:0;background:#1c2330;color:#fff;font-size:16px}
.chips{display:flex;gap:8px;overflow-x:auto;padding:10px 0 2px;scrollbar-width:none}.chip{flex:none;padding:7px 14px;border-radius:20px;background:#1c2330;font-weight:700;font-size:13px;border:0;color:#cfd6df}.chip.on{background:#3ad8ff;color:#00222c}
main{display:grid;grid-template-columns:repeat(auto-fill,minmax(105px,1fr));gap:12px;padding:6px 16px 150px}
.g{border:0;padding:0;background:none;color:inherit;text-align:left}.g .c{aspect-ratio:3/4;border-radius:10px;overflow:hidden;background:linear-gradient(160deg,#2b3240,#151a22);display:grid;place-items:center;font-weight:800;font-size:13px;padding:6px;text-align:center;box-shadow:0 4px 12px rgba(0,0,0,.4)}
.g img{width:100%;height:100%;object-fit:cover}.g b{display:block;font-size:12px;margin-top:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.g small{display:block;font-size:11px;color:#8a95a5}
.pad{position:fixed;left:0;right:0;bottom:0;padding:12px 16px calc(14px + env(safe-area-inset-bottom));background:rgba(13,17,23,.94);backdrop-filter:blur(10px);display:flex;justify-content:space-between;align-items:center;gap:10px}
.pad button{border:0;border-radius:50%;width:52px;height:52px;background:#1c2330;color:#fff;font-size:20px;font-weight:800}.pad .ok{background:#3ad8ff;color:#00222c;width:62px;height:62px}
.dpad{display:grid;grid-template-columns:repeat(3,48px);grid-template-rows:repeat(2,40px);gap:4px}.dpad button{width:48px;height:40px;border-radius:10px;font-size:16px}
#pin{position:fixed;inset:0;background:#0d1117;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:30px;z-index:9}#pin input{max-width:220px;text-align:center;font-size:30px;letter-spacing:10px}
#pin button{padding:12px 30px;border-radius:14px;border:0;background:#3ad8ff;font-weight:800;font-size:16px}
#toast{position:fixed;left:50%;top:18px;transform:translate(-50%,-90px);transition:.3s;background:#3ad8ff;color:#00222c;padding:10px 18px;border-radius:12px;font-weight:800;z-index:10}#toast.on{transform:translate(-50%,0)}
</style></head><body>
<div id="pin" style="display:none"><h1>Aero <span>Remote</span></h1><div>Enter the code shown on your laptop<br><small style="color:#8a95a5">Settings → Tools → Phone remote</small></div><input id="code" inputmode="numeric" maxlength="6"><button id="go">Connect</button><div id="err" style="color:#ff6b6b"></div></div>
<header><h1>Aero <span>Remote</span></h1><input id="q" placeholder="Search your games"><div class="chips" id="chips"></div></header>
<main id="list"></main>
<div class="pad"><div class="dpad"><span></span><button data-k="up">▲</button><span></span><button data-k="left">◀</button><button data-k="down">▼</button><button data-k="right">▶</button></div>
<button data-k="b">✕</button><button class="ok" data-k="a">OK</button><button data-k="x">⋯</button></div>
<div id="toast"></div>
<script>
let pin=localStorage.getItem('aeroPin')||'',games=[],sys='';
const $=(s)=>document.querySelector(s);
const api=(p,o={})=>fetch(p,{...o,headers:{'x-pin':pin,'content-type':'application/json'}}).then(r=>{if(r.status===401){showPin();throw 0}return r.json()});
function toast(t){$('#toast').textContent=t;$('#toast').classList.add('on');setTimeout(()=>$('#toast').classList.remove('on'),2200)}
function showPin(){$('#pin').style.display='flex'}
$('#go').onclick=async()=>{pin=$('#code').value.trim();try{await api('/api/games').then(load);localStorage.setItem('aeroPin',pin);$('#pin').style.display='none'}catch{$('#err').textContent='Wrong code, try again'}};
function load(d){games=d.games;const ss=[...new Set(games.map(g=>g.sys))].sort();$('#chips').innerHTML=['<button class="chip on" data-s="">All</button>',...ss.map(s=>'<button class="chip" data-s="'+s+'">'+s+'</button>')].join('');
document.querySelectorAll('.chip').forEach(c=>c.onclick=()=>{sys=c.dataset.s;document.querySelectorAll('.chip').forEach(x=>x.classList.toggle('on',x===c));draw()});draw()}
function draw(){const q=$('#q').value.toLowerCase();$('#list').innerHTML=games.filter(g=>(!sys||g.sys===sys)&&(!q||g.name.toLowerCase().includes(q))).map(g=>'<button class="g" data-id="'+encodeURIComponent(g.id)+'"><div class="c">'+'<img loading="lazy" src="/cover/'+encodeURIComponent(g.id)+'?pin='+pin+'" onerror="this.outerHTML=this.alt" alt="'+g.name.replace(/[<"]/g,'')+'">'+'</div><b>'+g.name.replace(/</g,'')+'</b><small>'+g.sys+(g.needsDownload?' • download':'')+'</small></button>').join('');
document.querySelectorAll('.g').forEach(b=>b.onclick=async()=>{const g=games.find(x=>encodeURIComponent(x.id)===b.dataset.id);if(!confirm('Start '+g.name+' on your laptop?'))return;const r=await api('/api/launch',{method:'POST',body:JSON.stringify({id:g.id})});toast(r.ok?(r.download?'Opening Xbox app…':'Starting '+g.name):(r.error||'Could not start'))})}
$('#q').oninput=draw;
document.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>api('/api/key',{method:'POST',body:JSON.stringify({k:b.dataset.k})}).catch(()=>{}));
api('/api/games').then(load).catch(()=>{});if(!pin)showPin();
</script></body></html>`;

class Remote {
  constructor(handlers) { this.h = handlers; this.server = null; this.pin = null; this.port = 47800; this.fails = new Map(); }
  start(pin) {
    this.stop();
    this.pin = pin || String(crypto.randomInt(100000, 999999));
    this.server = http.createServer((req, res) => this.route(req, res).catch(() => { res.writeHead(500); res.end(); }));
    this.server.on('error', () => { this.server = null; });
    this.server.listen(this.port, '0.0.0.0');
    return this.info();
  }
  stop() { if (this.server) { try { this.server.close(); } catch {} } this.server = null; }
  info() { return { on: !!this.server, url: `http://${lanAddress()}:${this.port}`, pin: this.pin }; }
  async route(req, res) {
    const u = new URL(req.url, 'http://x');
    const send = (code, obj, type = 'application/json') => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' }); res.end(type === 'application/json' ? JSON.stringify(obj) : obj); };
    if (u.pathname === '/') return send(200, PAGE('Aero Remote'), 'text/html; charset=utf-8');
    const pin = req.headers['x-pin'] || u.searchParams.get('pin');
    // too many wrong codes from one device: wait 5 minutes (stops anyone guessing the 6-digit code)
    const ip = req.socket.remoteAddress || '?', f = this.fails.get(ip) || { n: 0, until: 0 };
    if (f.until > Date.now()) return send(429, { error: 'wait' });
    if (pin !== this.pin) {
      if (pin) { f.n++; if (f.n >= 8) { f.n = 0; f.until = Date.now() + 5 * 60e3; } this.fails.set(ip, f); }
      return send(401, { error: 'pin' });
    }
    if (f.n) this.fails.delete(ip);
    if (u.pathname === '/api/games') return send(200, { games: await this.h.games() });
    if (u.pathname === '/api/status' && this.h.status) return send(200, await this.h.status());
    if (u.pathname.startsWith('/cover/')) {
      const f = await this.h.coverFile(decodeURIComponent(u.pathname.slice(7)));
      if (!f) return send(404, {});
      res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'max-age=86400' });
      return fs.createReadStream(f).on('error', () => res.end()).pipe(res);
    }
    if (req.method === 'POST') {
      let body = ''; for await (const c of req) { body += c; if (body.length > 32768) break; }
      let j = {}; try { j = JSON.parse(body); } catch {}
      if (u.pathname === '/api/launch') return send(200, await this.h.launch(String(j.id || ''), { resume: !!j.resume }));
      if (u.pathname === '/api/ai' && this.h.ai) return send(200, await this.h.ai(Array.isArray(j.messages) ? j.messages.slice(-10).map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '').slice(0, 2000) })) : []));
      if (u.pathname === '/api/key') { this.h.key(String(j.k || '')); return send(200, { ok: true }); }
    }
    send(404, {});
  }
}
module.exports = { Remote, lanAddress };
