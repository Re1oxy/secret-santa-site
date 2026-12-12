// secret santa server, no deps. run: node server.js
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const DATA = path.join(process.env.DATA_DIR || __dirname, 'data.json');
const PUB = path.join(__dirname, 'public');

let db = { adminKey: crypto.randomBytes(6).toString('hex'), people: [], pairs: {}, round: 0, msgs: [] };
try { db = Object.assign(db, JSON.parse(fs.readFileSync(DATA, 'utf8'))); } catch {}
if (process.env.ADMIN_KEY) db.adminKey = process.env.ADMIN_KEY;
let saveT = null;
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => fs.writeFile(DATA, JSON.stringify(db, null, 1), () => {}), 200); };
save();

const newPin = () => String(crypto.randomInt(100000, 1000000));
// older entries don't have a personal code yet
for (const p of db.people) if (!p.pin) p.pin = newPin();
save();

const byToken = t => db.people.find(p => p.token === t);
const byId = id => db.people.find(p => p.id === id);
const santaOf = id => Object.keys(db.pairs).find(k => db.pairs[k] === id);
const pub = p => p && { name: p.name, want: p.want || '', nowant: p.nowant || '', links: p.links || [] };
const clean = (s, n) => String(s || '').trim().slice(0, n);

function send(res, code, obj) { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); }

function body(req) {
  return new Promise(r => { let d = ''; req.on('data', c => { d += c; if (d.length > 1e5) req.destroy(); }); req.on('end', () => { try { r(JSON.parse(d || '{}')); } catch { r({}); } }); });
}

const api = {
  'POST /api/join': b => {
    const name = clean(b.name, 40);
    if (!name) return [400, { error: "Введіть ім'я" }];
    let p = db.people.find(x => x.name.toLowerCase() === name.toLowerCase());
    if (p) {
      // name is taken - need the personal code (or a one-time code from the admin)
      const code = clean(b.code, 10);
      if (!code) return [409, { error: "Це ім'я вже зайняте. Якщо це ти, введи свій особистий код.", taken: true }];
      if (p.lockUntil && p.lockUntil > Date.now()) return [429, { error: 'Забагато спроб, спробуй через кілька хвилин', taken: true }];
      if (code === p.pin) { p.fails = 0; save(); }
      else if (p.loginCode && code === p.loginCode) { p.loginCode = null; p.fails = 0; save(); }
      else {
        // lock the name for 5 min every 10 wrong tries so the code can't be guessed
        p.fails = (p.fails || 0) + 1;
        if (p.fails % 10 === 0) p.lockUntil = Date.now() + 5 * 60 * 1000;
        if (p.loginCode && p.fails >= 5) p.loginCode = null;
        save();
        return [403, { error: 'Невірний код', taken: true }];
      }
    } else {
      if (Object.keys(db.pairs).length) return [409, { error: 'Жеребкування вже відбулося, нових учасників додати не можна' }];
      p = { id: crypto.randomBytes(8).toString('hex'), token: crypto.randomBytes(16).toString('hex'), pin: newPin(), name, want: '', nowant: '', t: Date.now() };
      db.people.push(p); save();
    }
    return [200, { token: p.token }];
  },
  'POST /api/state': b => {
    const me = byToken(b.token);
    const drawn = Object.keys(db.pairs).length > 0;
    const kid = me && drawn ? byId(db.pairs[me.id]) : null;
    return [200, { me: me && Object.assign(pub(me), { pin: me.pin }), people: db.people.map(p => p.name), drawn, kid: pub(kid), isAdmin: b.admin === db.adminKey }];
  },
  'POST /api/rename': b => {
    const me = byToken(b.token); if (!me) return [401, { error: 'Немає такого учасника' }];
    const name = clean(b.name, 40);
    if (!name) return [400, { error: "Введіть ім'я" }];
    if (db.people.some(p => p !== me && p.name.toLowerCase() === name.toLowerCase())) return [409, { error: "Таке ім'я вже є" }];
    me.name = name; save();
    return [200, { ok: true }];
  },
  'POST /api/wish': b => {
    const me = byToken(b.token); if (!me) return [401, { error: 'Немає такого учасника' }];
    me.want = clean(b.want, 400); me.nowant = clean(b.nowant, 400);
    me.links = (Array.isArray(b.links) ? b.links : []).map(l => clean(l, 500)).filter(l => /^https?:\/\/\S+$/i.test(l)).slice(0, 8); save();
    return [200, { ok: true }];
  },
  'POST /api/chat': b => {
    const me = byToken(b.token); if (!me) return [401, { error: 'Немає такого учасника' }];
    const giver = b.with === 'kid' ? me.id : santaOf(me.id);
    if (!giver || !db.pairs[giver]) return [400, { error: 'Чат з’явиться після жеребкування' }];
    const myRole = b.with === 'kid' ? 's' : 'r';
    const text = clean(b.text, 500);
    if (text) { db.msgs.push({ giver, from: myRole, text, t: Date.now(), round: db.round }); save(); }
    const list = db.msgs.filter(m => m.giver === giver && m.round === db.round).map(m => ({ mine: m.from === myRole, from: m.from, text: m.text, t: m.t }));
    return [200, { msgs: list }];
  },
  'POST /api/draw': b => {
    if (b.admin !== db.adminKey) return [403, { error: 'Тільки для організатора' }];
    if (db.people.length < 3) return [400, { error: 'Потрібно щонайменше 3 учасники' }];
    const ids = db.people.map(p => p.id);
    for (let i = ids.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    db.pairs = {}; ids.forEach((id, i) => db.pairs[id] = ids[(i + 1) % ids.length]);
    db.round = Date.now(); save();
    return [200, { ok: true }];
  },
  'POST /api/reset': b => {
    if (b.admin !== db.adminKey) return [403, { error: 'Тільки для організатора' }];
    db.pairs = {}; db.round = Date.now(); save();
    return [200, { ok: true }];
  },
  'POST /api/code': b => {
    if (b.admin !== db.adminKey) return [403, { error: 'Тільки для організатора' }];
    const p = db.people.find(x => x.name === b.name);
    if (!p) return [404, { error: 'Немає такого учасника' }];
    p.loginCode = newPin(); p.fails = 0; p.lockUntil = 0; save();
    return [200, { code: p.loginCode }];
  },
  'POST /api/remove': b => {
    if (b.admin !== db.adminKey) return [403, { error: 'Тільки для організатора' }];
    if (Object.keys(db.pairs).length) return [400, { error: 'Спочатку скиньте жеребкування' }];
    db.people = db.people.filter(p => p.name !== b.name); save();
    return [200, { ok: true }];
  }
};

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const h = api[req.method + ' ' + url.pathname];
  if (h) { const [c, o] = h(await body(req)); return send(res, c, o); }
  if (req.method !== 'GET') return send(res, 404, { error: 'not found' });
  const f = path.join(PUB, url.pathname === '/' ? 'index.html' : path.normalize(url.pathname));
  if (!f.startsWith(PUB)) return send(res, 403, {});
  fs.readFile(f, (e, data) => {
    if (e) { res.writeHead(404); return res.end('Not found'); }
    const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
    res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }); res.end(data);
  });
}).listen(PORT, '0.0.0.0', () => {
  console.log(`listening on http://localhost:${PORT}`);
  console.log(`admin link: /?admin=${db.adminKey}`);
});
