// Aero AI helper: a small AI model running on this PC through Ollama (free, nothing goes online).
// Off by default. It only suggests changes; the launcher shows them as buttons and nothing happens until you press Yes.
const fs = require('fs');
const path = require('path');
const http = require('http');

const HOST = '127.0.0.1', PORT = 11434;
const MODEL = 'llama3.2:3b'; // about 2 GB, runs well on a laptop GPU
function req(method, p, body, onChunk, timeout = 120000) {
  return new Promise((resolve) => {
    const data = body ? Buffer.from(JSON.stringify(body)) : null;
    const r = http.request({ host: HOST, port: PORT, path: p, method, headers: data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {}, timeout }, (res) => {
      let buf = '';
      res.on('data', (d) => { buf += d; if (onChunk) { let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); try { onChunk(JSON.parse(line)); } catch {} } } });
      res.on('end', () => { if (onChunk) { if (buf.trim()) { try { onChunk(JSON.parse(buf)); } catch {} } return resolve({ ok: res.statusCode < 300 }); } try { resolve({ ok: res.statusCode < 300, json: JSON.parse(buf) }); } catch { resolve({ ok: res.statusCode < 300, text: buf }); } });
    });
    r.on('error', () => resolve({ ok: false, down: true })); r.on('timeout', () => { r.destroy(); resolve({ ok: false, timeout: true }); });
    if (data) r.write(data); r.end();
  });
}
async function status() {
  const t = await req('GET', '/api/tags', null, null, 3000);
  if (!t.ok) return { installed: false };
  const models = ((t.json || {}).models || []).map((m) => m.name);
  return { installed: true, model: MODEL, hasModel: models.some((m) => m === MODEL || m.startsWith(MODEL.split(':')[0] + ':' + MODEL.split(':')[1])), models };
}
async function pull(onProgress) {
  let last = 0;
  const r = await req('POST', '/api/pull', { name: MODEL, stream: true }, (c) => { if (c.total && c.completed && Date.now() - last > 400) { last = Date.now(); onProgress({ pct: Math.round(c.completed / c.total * 100), status: c.status }); } else if (c.status && !c.total) onProgress({ status: c.status }); }, 3 * 3600e3);
  return r.ok;
}
function systemPrompt(ctx) {
  return `You are Aero, the friendly helper built into Aero Launcher, a console-style game launcher for Windows.
You help set up emulators, game folders and fix games that won't start. Keep answers short, clear and in plain UK English, with numbered steps when there are steps.
Rules: Never suggest piracy or downloading games, BIOS, keys or firmware; tell people to dump them from consoles and games they own. Never suggest deleting files. Only recommend official emulator websites.
You can suggest ONE action for the launcher to do, by ending your reply with a line like:
ACTION: {"do":"setRomDir","system":"<console id>","path":"<folder path from the list>"}
Possible actions: setRomDir (system, path), setEmulator (system, path to an .exe from the list), rescan, openGuide (system), openSettings (tab: consoles|music|tools|storage|saves|general|home).
Only use paths that appear in the information below. The user must press Yes before anything happens.

Information about this PC's launcher:
${ctx}`;
}
async function chat(messages, ctx, onToken) {
  let text = '';
  const r = await req('POST', '/api/chat', { model: MODEL, stream: true, messages: [{ role: 'system', content: systemPrompt(ctx) }, ...messages.slice(-10)], options: { temperature: 0.3, num_ctx: 4096 } }, (c) => { if (c.message && c.message.content) { text += c.message.content; onToken && onToken(text); } }, 180000);
  if (!r.ok && !text) return { ok: false, error: r.down ? 'Ollama isn’t running. Open Ollama from the Start menu, then try again.' : 'The AI didn’t answer. Try again.' };
  let action = null; const m = text.match(/ACTION:\s*(\{[\s\S]*?\})/);
  if (m) { try { action = JSON.parse(m[1]); } catch {} text = text.replace(/ACTION:\s*\{[\s\S]*?\}/, '').trim(); }
  return { ok: true, text, action };
}
// a short description of the launcher's setup for the AI (names and folders only, never file contents)
function context({ systems, library, cfg, downloads }) {
  const lines = [];
  for (const s of systems) {
    if (!s.ext || !s.ext.length) continue;
    const n = library.filter((g) => g.system === s.id).length;
    const u = cfg.systems[s.id] || {};
    if (!n && !u.emulator && !u.romDir) continue;
    lines.push(`- ${s.name} (id ${s.id}): ${n} games; emulator ${u.emulator || s.emulator || 'not set'} (recommended ${s.emu}); games folder ${u.romDir || 'not set'}`);
  }
  const folders = [];
  for (const d of [...(cfg.autoFolders || []), downloads, 'C:\\Emulators', 'D:\\Emulators', 'D:\\Games']) {
    try { if (!d || !fs.existsSync(d)) continue; const ents = fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory() && !/^\$|^\./.test(e.name)).slice(0, 40).map((e) => path.join(d, e.name)); folders.push(...ents); } catch {}
  }
  const exes = [];
  for (const d of ['C:\\Emulators', 'D:\\Emulators']) { try { for (const e of fs.readdirSync(d)) { const sub = path.join(d, e); try { for (const f of fs.readdirSync(sub)) if (/\.exe$/i.test(f)) exes.push(path.join(sub, f)); } catch {} } } catch {} }
  return `Consoles:\n${lines.join('\n') || '- none set up yet'}\nFolders:\n${folders.slice(0, 80).map((f) => '- ' + f).join('\n') || '- none'}\nEmulator programs found:\n${exes.slice(0, 30).map((f) => '- ' + f).join('\n') || '- none'}\nTotal games: ${library.length}`;
}
module.exports = { status, pull, chat, context, MODEL };
