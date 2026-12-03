/*
  The robot. Runs on pull_request_target with the code from main, never the pull request's code.
  It reads the uploaded file as text through the API, finds the marked part, checks it,
  and either explains what to fix or merges, publishes the part and starts a deploy.
*/
'use strict';
const fs = require('fs');
const DECK = require('../../assets/deck.js');
const check = require('../../assets/validate.js');

const TOKEN = process.env.GITHUB_TOKEN;
const REPO = process.env.GITHUB_REPOSITORY;
const API = 'https://api.github.com';
const event = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
const pr = event.pull_request;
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

function sectionOf(id) { return DECK.sections.find((s) => s.id === id); }
function pageOf(s) { return s.page === 'shared' ? DECK.pages[0] : DECK.pages.find((p) => p.id === s.page); }
function where(s) { return s.page === 'shared' ? 'every page' : 'the ' + pageOf(s).name + ' page'; }

async function comment(body) {
  const r = await gh('POST', `/repos/${REPO}/issues/${pr.number}/comments`, { body });
  if (!r.ok) console.log('Could not comment:', r.status, r.text);
}

function failure(login, problems) {
  const n = problems.length;
  return [
    '## Not alive yet',
    '',
    `Thanks @${login}, nearly there. The robot found ${n === 1 ? 'one thing' : n + ' things'} to fix before it can add your part to the site:`,
    '',
    ...problems.map((p, i) => `${i + 1}. **${p.title}.** ${p.detail}`),
    '',
    '### How to fix it',
    '',
    '1. Open your file in the browser again (double-click it in Downloads) and press **Save**. That makes a fresh, tidy copy.',
    '2. Click **Copy code and open GitHub**, paste it in and propose it again, just like before.',
    '3. Close this pull request with the **Close pull request** button at the bottom of this page. The new one replaces it.',
    '',
    'Nothing is broken and nobody else is affected. Stuck? Put your hand up and we will look at it together.'
  ].join('\n');
}

function success(login, s, name, partPath) {
  const url = DECK.site + pageOf(s).path + '#ia-slot-' + s.id;
  return [
    '## It\'s alive! ⚡',
    '',
    `Thanks ${name ? name + ' (@' + login + ')' : '@' + login}. Your **${s.name}** passed every check, so the robot merged it.`,
    '',
    `It will be on ${where(s)} in about a minute: ${url}`,
    '',
    '**What just happened**',
    '- You made a **branch**: your own copy of the project to work in.',
    '- You made a **commit**: a saved change, with your file in it.',
    '- You opened a **pull request**: asking to add your change to the main project.',
    '- The robot **reviewed** it and **merged** it into `main`.',
    '',
    `The robot then copied the website part of your file to \`${partPath}\` and published the site. The editor inside your file never goes on the website.`
  ].join('\n');
}

async function main() {
  if (!pr || pr.state !== 'open' || pr.base.ref !== 'main') return console.log('Nothing to do.');
  const login = pr.user.login;
  if (pr.user.type === 'Bot') return console.log('Pull request from a bot, skipping.');

  const files = (await gh('GET', `/repos/${REPO}/pulls/${pr.number}/files?per_page=100`)).data;
  if (!Array.isArray(files)) throw new Error('Could not list the files in the pull request.');
  const owner = REPO.split('/')[0];
  if (!files.some((f) => f.filename.startsWith('uploads/')) && login.toLowerCase() === owner.toLowerCase()) {
    return console.log('A pull request from the owner that does not touch uploads/. Leaving it for a human.');
  }

  let problems = [];
  let result = null;
  const f = files[0];
  if (files.length !== 1) {
    const list = files.slice(0, 5).map((x) => '`' + x.filename + '`').join(', ');
    problems.push({ title: 'The pull request changes more than one file', detail: `It changes ${files.length} files (${list}${files.length > 5 ? ' and more' : ''}). It should add just one: the file you saved from the editor.` });
  } else if (f.status !== 'added') {
    problems.push({ title: 'The pull request does not add a new file', detail: `It ${f.status === 'removed' ? 'removes' : 'changes'} \`${f.filename}\`. It should add one new file to \`uploads/\`.` });
  } else {
    const head = pr.head.repo;
    if (!head) throw new Error('The branch for this pull request no longer exists.');
    const raw = await gh('GET', `/repos/${head.full_name}/contents/${encodeURI(f.filename)}?ref=${pr.head.sha}`, null, 'application/vnd.github.raw');
    if (!raw.ok) throw new Error('Could not read the uploaded file: ' + raw.status);
    const text = raw.text;
    problems = check.checkUpload(f.filename, Buffer.byteLength(text, 'utf8'));
    if (!problems.length || problems.every((p) => p.title !== 'The file is too big')) {
      result = check.prepare(text, login);
      problems = problems.concat(result.problems);
    }
  }

  // Label the pull request with its section, so the join page can count parts in review.
  if (result && result.section) {
    const s = sectionOf(result.section);
    await gh('POST', `/repos/${REPO}/issues/${pr.number}/labels`, { labels: ['part:' + s.id] });
    if (/^(add files via upload|create |upload)/i.test(pr.title) || /\.html\b/i.test(pr.title)) {
      await gh('PATCH', `/repos/${REPO}/pulls/${pr.number}`, { title: `${s.name} by ${result.name || '@' + login}` });
    }
  }

  if (problems.length) {
    await comment(failure(login, problems));
    console.log('Problems:\n' + problems.map((p) => '- ' + p.title + ': ' + p.detail).join('\n'));
    process.exitCode = 1;
    return;
  }

  const s = sectionOf(result.section);
  const who = result.name || '@' + login;

  // 1. Merge the pull request (squash), only if nothing new was pushed since the check.
  let merged = null;
  for (let i = 0; i < 4 && !merged; i++) {
    const r = await gh('PUT', `/repos/${REPO}/pulls/${pr.number}/merge`, {
      merge_method: 'squash', sha: pr.head.sha,
      commit_title: `Add the ${(s.name === s.name.toUpperCase() ? s.name : s.name.toLowerCase())} by ${who} (#${pr.number})`,
      commit_message: `Uploaded by @${login}. Checked and merged by the robot.`
    });
    if (r.ok) merged = r.data;
    else { console.log('Merge attempt failed:', r.status, r.text); if (r.status === 409 && /Head branch was modified/i.test(r.text)) break; await sleep(3000 * (i + 1)); }
  }
  if (!merged) {
    await comment(`Your file passed every check, @${login}, but the robot could not merge it just now. Mark will take a look.`);
    process.exitCode = 1;
    return;
  }

  // 2. Publish: put the checked part in parts/, and take the raw upload out of main.
  const sha7 = merged.sha.slice(0, 7);
  const partPath = `parts/${s.id}/${login}-${sha7}.html`;
  const meta = { section: s.id, author: login, name: result.name.replace(/--/g, '-'), pr: pr.number, sha: merged.sha, merged: new Date().toISOString() };
  const partText = `<!-- its-alive:meta ${JSON.stringify(meta)} -->\n${result.part}\n`;
  let published = false;
  for (let i = 0; i < 6 && !published; i++) {
    const ref = (await gh('GET', `/repos/${REPO}/git/ref/heads/main`)).data;
    const parent = (await gh('GET', `/repos/${REPO}/git/commits/${ref.object.sha}`)).data;
    const stillThere = (await gh('GET', `/repos/${REPO}/contents/${encodeURI(f.filename)}?ref=${ref.object.sha}`)).ok;
    const entries = [{ path: partPath, mode: '100644', type: 'blob', content: partText }];
    if (stillThere) entries.push({ path: f.filename, mode: '100644', type: 'blob', sha: null });
    const tree = await gh('POST', `/repos/${REPO}/git/trees`, { base_tree: parent.tree.sha, tree: entries });
    if (!tree.ok) { console.log('Tree failed:', tree.text); await sleep(2000); continue; }
    const commit = await gh('POST', `/repos/${REPO}/git/commits`, {
      message: `Publish the ${(s.name === s.name.toUpperCase() ? s.name : s.name.toLowerCase())} by ${who} (#${pr.number})\n\nThe robot copied the checked part to ${partPath} and removed the raw upload.`,
      tree: tree.data.sha, parents: [ref.object.sha]
    });
    const upd = await gh('PATCH', `/repos/${REPO}/git/refs/heads/main`, { sha: commit.data.sha, force: false });
    if (upd.ok) published = true;
    else { console.log('Main moved, trying again:', upd.status); await sleep(1000 + Math.random() * 3000); }
  }
  if (!published) {
    await comment(`Your pull request is merged, @${login}, but the robot could not publish it to the site yet. Mark will take a look.`);
    process.exitCode = 1;
    return;
  }

  // 3. Start the deploy. (A commit made by the robot does not trigger other workflows; a dispatch does.)
  const d = await gh('POST', `/repos/${REPO}/dispatches`, { event_type: 'publish', client_payload: { pr: pr.number } });
  if (!d.ok) console.log('Dispatch failed:', d.status, d.text);

  await comment(success(login, s, result.name, partPath));
  console.log(`Merged #${pr.number} and published ${partPath}.`);
}

main().catch(async (err) => {
  console.error(err);
  try { await comment('The robot tripped over something on its side, not yours. Mark will take a look.'); } catch (e) { /* ignore */ }
  process.exitCode = 1;
});
