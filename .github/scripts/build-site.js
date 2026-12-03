/*
  Builds the folder that GitHub Pages publishes: _site/.
  Only the site pages, the join page, the shared assets and the checked parts go in.
  Never uploads/, never anything else. Every part is checked again on the way in,
  and parts/manifest.json is written from the parts' own meta lines.
  Run: node .github/scripts/build-site.js
*/
'use strict';
const fs = require('fs');
const path = require('path');
const DECK = require('../../assets/deck.js');
const check = require('../../assets/validate.js');

const ROOT = path.join(__dirname, '../..');
const OUT = path.join(ROOT, '_site');

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

function copy(rel) {
  const from = path.join(ROOT, rel), to = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

// Stamp each page's links to the shared files with this build, so a normal refresh always gets the latest.
const STAMP = (process.env.GITHUB_SHA || String(Date.now())).slice(0, 8);
['index.html', 'shop/index.html', 'lab/index.html', 'builder/index.html'].forEach((rel) => {
  copy(rel);
  const to = path.join(OUT, rel);
  fs.writeFileSync(to, fs.readFileSync(to, 'utf8').replace(/(assets\/[\w-]+\.(?:js|css))"/g, `$1?v=${STAMP}"`));
});
fs.readdirSync(path.join(ROOT, 'assets')).filter((f) => /\.(js|css)$/.test(f)).forEach((f) => copy('assets/' + f));

const manifest = { generated: new Date().toISOString(), repo: DECK.repo, sections: {} };
DECK.sections.forEach((s) => { manifest.sections[s.id] = []; });

for (const s of DECK.sections) {
  const dir = path.join(ROOT, 'parts', s.id);
  if (!fs.existsSync(dir)) continue;
  for (const file of fs.readdirSync(dir)) {
    if (!/^[A-Za-z0-9-]+-[0-9a-f]{7}\.html$/.test(file)) continue;
    const rel = `parts/${s.id}/${file}`;
    const text = fs.readFileSync(path.join(dir, file), 'utf8');
    const m = text.match(/^<!-- its-alive:meta (\{.*\}) -->/);
    let meta = {};
    try { meta = m ? JSON.parse(m[1]) : {}; } catch (e) { meta = {}; }
    const author = meta.author || file.replace(/-[0-9a-f]{7}\.html$/, '');
    const problems = check.checkFile(text, { section: s.id, login: author });
    if (problems.length) { console.log(`Skipping ${rel}: ${problems[0].title}`); continue; }
    copy(rel);
    manifest.sections[s.id].push({
      path: rel, author, name: String(meta.name || '').slice(0, 40), pr: meta.pr || null,
      sha: meta.sha || '', merged: meta.merged || ''
    });
  }
  manifest.sections[s.id].sort((a, b) => String(a.merged).localeCompare(String(b.merged)));
}

fs.mkdirSync(path.join(OUT, 'parts'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'parts/manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
const count = Object.values(manifest.sections).reduce((n, a) => n + a.length, 0);
console.log(`Built _site with ${count} part${count === 1 ? '' : 's'}.`);
