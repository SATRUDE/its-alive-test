/*
  Direct uploads. People with write access (the owner, collaborators) are offered
  "Commit directly to main" on GitHub's upload page, so their file lands in uploads/
  without a pull request and the PR robot never sees it. This picks those files up:
  it checks each one exactly like the robot, publishes the part, removes the raw
  upload, starts the deploy and comments on the commit. It never runs the file.
*/
'use strict';
const DECK = require('../../assets/deck.js');
const check = require('../../assets/validate.js');

const TOKEN = process.env.GITHUB_TOKEN;
const REPO = process.env.GITHUB_REPOSITORY;
const API = 'https://api.github.com';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function gh(method, path, body, accept) {
  const res = await fetch(path.startsWith('http') ? path : API + path, {
    method,
    headers: {
      Authorization: 'Bearer ' + TOKEN,
      Accept: accept || 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'its-alive-robot',
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let data = text;
  try { data = JSON.parse(text); } catch (e) { /* raw text */ }
  return { ok: res.ok, status: res.status, data, text };
}

const sectionOf = (id) => DECK.sections.find((s) => s.id === id);
const lower = (s) => (s.name === s.name.toUpperCase() ? s.name : s.name.toLowerCase());
const pageUrl = (s) => DECK.site + (s.page === 'shared' ? '' : DECK.pages.find((p) => p.id === s.page).path) + '#ia-slot-' + s.id;

async function commentOn(sha, body) {
  const r = await gh('POST', `/repos/${REPO}/commits/${sha}/comments`, { body });
  if (!r.ok) console.log('Could not comment:', r.status, r.text);
}

async function handle(file) {
  // Who uploaded it, and in which commit.
  const commits = (await gh('GET', `/repos/${REPO}/commits?sha=main&path=${encodeURIComponent(file.path)}&per_page=1`)).data;
  const c = Array.isArray(commits) && commits[0];
  if (!c || !c.author || !c.author.login) { console.log('No GitHub author for', file.path, '- leaving it.'); return false; }
  const login = c.author.login;

  const raw = await gh('GET', `/repos/${REPO}/contents/${encodeURI(file.path)}?ref=main`, null, 'application/vnd.github.raw');
  if (!raw.ok) throw new Error('Could not read ' + file.path + ': ' + raw.status);
  let problems = check.checkUpload(file.path, Buffer.byteLength(raw.text, 'utf8'));
  let result = null;
  if (problems.every((p) => p.title !== 'The file is too big')) {
    result = check.prepare(raw.text, login);
    problems = problems.concat(result.problems);
  }
  if (problems.length) {
    await commentOn(c.sha, [
      '## Not alive yet',
      '',
      `@${login}, the robot found ${problems.length === 1 ? 'one thing' : problems.length + ' things'} to fix in \`${file.path}\`, so it is not on the site:`,
      '',
      ...problems.map((p, i) => `${i + 1}. **${p.title}.** ${p.detail}`),
      '',
      'The robot has taken this file out again. Open your file in the browser, press **Save**, and send it again with **Copy code and open GitHub**.'
    ].join('\n'));
    console.log('Problems in ' + file.path + ':\n' + problems.map((p) => '- ' + p.title).join('\n'));
    // Take the failed file out, so it is not checked again on every later upload. The comment says why.
    const del = await gh('DELETE', `/repos/${REPO}/contents/${encodeURI(file.path)}`, { message: `Remove ${file.path}: it did not pass the robot's checks`, sha: file.sha, branch: 'main' });
    if (!del.ok) console.log('Could not remove the failed upload:', del.status, del.text);
    return false;
  }

  const s = sectionOf(result.section);
  const who = result.name || '@' + login;
  const partPath = `parts/${s.id}/${login}-${c.sha.slice(0, 7)}.html`;
  const meta = { section: s.id, author: login, name: result.name.replace(/--/g, '-'), sha: c.sha, merged: new Date().toISOString() };
  const partText = `<!-- its-alive:meta ${JSON.stringify(meta)} -->\n${result.part}\n`;

  for (let i = 0; i < 6; i++) {
    const ref = (await gh('GET', `/repos/${REPO}/git/ref/heads/main`)).data;
    const parent = (await gh('GET', `/repos/${REPO}/git/commits/${ref.object.sha}`)).data;
    const tree = await gh('POST', `/repos/${REPO}/git/trees`, {
      base_tree: parent.tree.sha,
      tree: [
        { path: partPath, mode: '100644', type: 'blob', content: partText },
        { path: file.path, mode: '100644', type: 'blob', sha: null }
      ]
    });
    if (!tree.ok) { console.log('Tree failed:', tree.text); await sleep(2000); continue; }
    const commit = await gh('POST', `/repos/${REPO}/git/commits`, {
      message: `Publish the ${lower(s)} by ${who}\n\nUploaded straight to main by @${login} in ${c.sha.slice(0, 7)}. The robot checked it, copied the part to ${partPath} and removed the raw upload.`,
      tree: tree.data.sha, parents: [ref.object.sha]
    });
    const upd = await gh('PATCH', `/repos/${REPO}/git/refs/heads/main`, { sha: commit.data.sha, force: false });
    if (upd.ok) {
      await commentOn(c.sha, `## It's alive! ⚡\n\nThanks ${result.name ? result.name + ' (@' + login + ')' : '@' + login}. Your **${s.name}** passed every check. It will be on the site in about a minute: ${pageUrl(s)}`);
      console.log('Published', partPath);
      return true;
    }
    console.log('Main moved, trying again:', upd.status);
    await sleep(1000 + Math.random() * 3000);
  }
  throw new Error('Could not publish ' + file.path);
}

async function main() {
  const list = await gh('GET', `/repos/${REPO}/contents/uploads?ref=main`);
  const files = Array.isArray(list.data) ? list.data.filter((f) => f.type === 'file' && f.name !== 'README.md') : [];
  if (!files.length) return console.log('No uploads waiting.');
  let any = false;
  for (const f of files) any = (await handle(f)) || any;
  if (any) {
    const d = await gh('POST', `/repos/${REPO}/dispatches`, { event_type: 'publish', client_payload: { direct: true } });
    if (!d.ok) console.log('Dispatch failed:', d.status, d.text);
  }
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
