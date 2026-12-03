/*
  It's alive! claims: the referee that hands out parts.

  One Durable Object per room (the test site and the real site each have one).
  A Durable Object handles one request at a time, so two people pressing
  "Give me a part" at the same moment can never get the same part.

  POST /claim    { room, device, name }  -> { section, round, existing }
  POST /release  { room, device }        -> { ok }
  GET  /status?room=                     -> { counts }
  GET  /admin?room=&key=                 -> every claim (host only)
  POST /reset    { room, key }           -> clears the room (host only)
*/

const SECTIONS = ['nav', 'hero', 'product-cards', 'how-it-works', 'testimonial', 'logo-wall',
  'page-header', 'product-grid', 'price-table', 'lightning-calculator', 'basket',
  'map-and-hours', 'team', 'faq', 'contact-form', 'newsletter', 'footer'];
const ROOMS = ['its-alive', 'its-alive-test'];
const ORIGINS = ['https://satrude.github.io', 'http://localhost:4719'];
const PER_MINUTE = 6; // new claims per browser each minute. Not per IP address: the whole room shares one wifi.

function cors(req) {
  const o = req.headers.get('Origin');
  return {
    'Access-Control-Allow-Origin': ORIGINS.includes(o) ? o : ORIGINS[0],
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  };
}
const json = (req, data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors(req) } });

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
    const url = new URL(req.url);
    let room = url.searchParams.get('room');
    let body = null;
    if (req.method === 'POST') {
      try { body = await req.json(); } catch (e) { return json(req, { error: 'Bad request' }, 400); }
      room = body && body.room;
    }
    if (!ROOMS.includes(room)) return json(req, { error: 'Unknown room' }, 404);
    const stub = env.ROOM.get(env.ROOM.idFromName(room));
    const res = await stub.fetch('https://room' + url.pathname + url.search, {
      method: req.method,
      headers: { 'Content-Type': 'application/json', 'X-IP': req.headers.get('CF-Connecting-IP') || '' },
      body: body ? JSON.stringify(body) : undefined
    });
    return json(req, await res.json(), res.status);
  }
};

export class Room {
  constructor(state, env) { this.state = state; this.env = env; this.hits = new Map(); }

  async load() {
    if (!this.claims) this.claims = (await this.state.storage.get('claims')) || {};
    return this.claims;
  }
  async save() { await this.state.storage.put('claims', this.claims); }

  counts() {
    const c = Object.fromEntries(SECTIONS.map((s) => [s, 0]));
    for (const k in this.claims) if (c[this.claims[k].section] !== undefined) c[this.claims[k].section]++;
    return c;
  }

  limited(key) {
    const now = Date.now();
    const list = (this.hits.get(key) || []).filter((t) => now - t < 60000);
    list.push(now);
    this.hits.set(key, list);
    return list.length > PER_MINUTE;
  }

  host(key) { return typeof key === 'string' && key.length > 0 && key === this.env.HOST_KEY; }

  async fetch(req) {
    const url = new URL(req.url);
    const body = req.method === 'POST' ? await req.json() : {};
    await this.load();
    const r = (data, status = 200) => new Response(JSON.stringify(data), { status });

    if (url.pathname === '/status' && req.method === 'GET') {
      return r({ counts: this.counts(), people: Object.keys(this.claims).length });
    }

    if (url.pathname === '/claim' && req.method === 'POST') {
      const device = String(body.device || '').slice(0, 64);
      const name = String(body.name || '').trim().slice(0, 40);
      if (!/^[a-z0-9-]{8,64}$/i.test(device) || !name) return r({ error: 'Missing name or device' }, 400);
      const mine = this.claims[device];
      if (mine) {
        if (mine.name !== name) { mine.name = name; await this.save(); }
        return r({ section: mine.section, existing: true });
      }
      if (this.limited('d:' + device)) return r({ error: 'Too many tries, wait a minute' }, 429);
      const counts = this.counts();
      const low = Math.min(...SECTIONS.map((s) => counts[s]));
      const open = SECTIONS.filter((s) => counts[s] === low);
      const section = open[Math.floor(Math.random() * open.length)];
      this.claims[device] = { section, name, t: Date.now() };
      await this.save();
      return r({ section, round: low + 1, existing: false });
    }

    if (url.pathname === '/release' && req.method === 'POST') {
      const device = String(body.device || '');
      if (this.claims[device]) { delete this.claims[device]; await this.save(); }
      return r({ ok: true });
    }

    if (url.pathname === '/admin' && req.method === 'GET') {
      if (!this.host(url.searchParams.get('key'))) return r({ error: 'Not allowed' }, 403);
      const list = Object.values(this.claims).sort((a, b) => a.t - b.t).map((c) => ({ name: c.name, section: c.section, at: new Date(c.t).toISOString() }));
      return r({ counts: this.counts(), people: list.length, claims: list });
    }

    if (url.pathname === '/reset' && req.method === 'POST') {
      if (!this.host(body.key)) return r({ error: 'Not allowed' }, 403);
      this.claims = {};
      await this.save();
      return r({ ok: true });
    }

    return r({ error: 'Not found' }, 404);
  }
}
