#!/usr/bin/env node
/*
  Host controls for the referee that hands out parts.
    node tools/claims.js list            who has which part
    node tools/claims.js reset           clear every claim (run before a session)
  Add --live to act on the real workshop instead of this test site.
  Reads the host key from claims/.host-key (kept out of git).
*/
'use strict';
const fs = require('fs');
const path = require('path');
const DECK = require('../assets/deck.js');

const live = process.argv.includes('--live');
const room = live ? 'its-alive' : DECK.repo.split('/')[1];
const cmd = process.argv[2];
const key = fs.readFileSync(path.join(__dirname, '..', 'claims', '.host-key'), 'utf8').trim();

(async () => {
  if (cmd === 'list') {
    const r = await fetch(`${DECK.claims}/admin?room=${room}&key=${key}`).then((x) => x.json());
    if (r.error) throw new Error(r.error);
    console.log(`${room}: ${r.people} ${r.people === 1 ? 'person' : 'people'}`);
    r.claims.forEach((c) => console.log(`  ${c.name.padEnd(20)} ${(c.login ? '@' + c.login : '').padEnd(22)} ${c.section}`));
  } else if (cmd === 'reset') {
    const r = await fetch(`${DECK.claims}/reset`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ room, key }) }).then((x) => x.json());
    if (r.error) throw new Error(r.error);
    console.log(`${room}: cleared.`);
  } else {
    console.log('Use: node tools/claims.js list|reset [--live]');
  }
})().catch((e) => { console.error(e.message); process.exit(1); });
