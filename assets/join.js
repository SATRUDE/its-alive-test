/*
  The join page: type a name, get a part, download its editor file.
  No server. Coverage comes from public data (the site's manifest and the open
  pull requests the robot has labelled), cached for 30 seconds. People who join
  at the same moment are spread out by a hash of their name.
*/
(function () {
  'use strict';
  var D = window.DECK, M = window.Maker, E = window.ItsAliveEditor;
  var $ = function (id) { return document.getElementById(id); };
  var IDS = D.sections.map(function (s) { return s.id; });
  var store = {
    get: function (k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode: fine */ } }
  };

  // The editor file is assembled from the same files this page uses.
  var SOURCES = ['../assets/deck.js', '../assets/validate.js', '../assets/maker.js', '../assets/editor.js'];
  // Always ask the server for the latest copy: a cached older editor would carry old instructions.
  var fresh = function (u) { return fetch(u + '?t=' + Date.now(), { cache: 'no-store' }); };
  var bundle = Promise.all([fresh('../assets/editor.css')].concat(SOURCES.map(fresh)))
    .then(function (rs) { return Promise.all(rs.map(function (r) { if (!r.ok) throw new Error(r.url); return r.text(); })); })
    .then(function (t) { return { css: t[0], js: t.slice(1).join('\n') }; });

  function hash(str) {
    var h = 2166136261;
    str = String(str).trim().toLowerCase();
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  // ---------- Coverage ----------
  function coverage() {
    var cached = store.get('ia-coverage');
    if (cached && Date.now() - cached.t < 30000) return Promise.resolve(cached);
    var counts = {}, merged = {}, open = {}, live = false;
    IDS.forEach(function (id) { counts[id] = 0; merged[id] = 0; open[id] = 0; });
    var manifest = fetch('../parts/manifest.json?t=' + Date.now()).then(function (r) { return r.ok ? r.json() : null; }).then(function (m) {
      if (!m || !m.sections) return;
      live = true;
      IDS.forEach(function (id) { merged[id] = (m.sections[id] || []).length; });
    }).catch(function () {});
    var pulls = fetch('https://api.github.com/repos/' + D.repo + '/pulls?state=open&per_page=100', { headers: { Accept: 'application/vnd.github+json' } })
      .then(function (r) { return r.ok ? r.json() : null; }).then(function (list) {
        if (!Array.isArray(list)) return;
        live = true;
        list.forEach(function (pr) {
          (pr.labels || []).forEach(function (l) {
            var id = String(l.name || '').replace(/^part:/, '');
            if (/^part:/.test(l.name) && open[id] !== undefined) open[id]++;
          });
        });
      }).catch(function () {});
    return Promise.all([manifest, pulls]).then(function () {
      IDS.forEach(function (id) { counts[id] = merged[id] + open[id]; });
      var out = { t: Date.now(), live: live, counts: counts, merged: merged, open: open };
      if (live) store.set('ia-coverage', out);
      return out;
    });
  }

  // ---------- The referee ----------
  // One shared referee hands out parts, so two people never get the same one
  // until every part is taken. If it cannot be reached, we fall back to choose().
  var ROOM = D.repo.split('/')[1];
  function device() {
    var d = store.get('ia-device');
    if (!d) {
      d = (window.crypto && crypto.randomUUID ? crypto.randomUUID() : 'd-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12));
      store.set('ia-device', d);
    }
    return d;
  }
  var DEVICE = device();
  function call(path, body, ms) {
    var ctl = window.AbortController ? new AbortController() : null;
    var timer = ctl && setTimeout(function () { ctl.abort(); }, ms || 5000);
    return fetch(D.claims + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl && ctl.signal, keepalive: path === '/release' } : { signal: ctl && ctl.signal })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) { var e = new Error(j.error || r.status); e.status = r.status; throw e; } return j; }); })
      .finally(function () { if (timer) clearTimeout(timer); });
  }
  function claim(name) {
    var tries = 0;
    function attempt() {
      tries++;
      return call('/claim', { room: ROOM, device: DEVICE, name: name }).then(function (j) {
        if (IDS.indexOf(j.section) === -1) throw new Error('Unknown part');
        return j.section;
      }).catch(function (err) {
        if (tries >= 3 || err.status === 400) throw err;
        return new Promise(function (ok) { setTimeout(ok, 700 * tries); }).then(attempt);
      });
    }
    return attempt();
  }
  function status() {
    return call('/status?room=' + ROOM, null, 4000).then(function (j) { return { live: true, claims: true, counts: j.counts }; })
      .catch(function () { return coverage(); });
  }

  // Add the person to the repository on GitHub, so its upload page works for them.
  var INVITES = 'https://github.com/' + D.repo + '/invitations';
  function invite(login) {
    var box = function (text, cls) { $('inviteText').innerHTML = text; $('inviteText').className = cls || ''; };
    $('inviteLink').hidden = true; $('inviteFix').hidden = true;
    box('Adding you to the project…');
    return call('/invite', { room: ROOM, device: DEVICE, login: login }, 10000).then(function (j) {
      if (j.status === 'invited') {
        box('GitHub has an invite waiting for <b>@' + esc(j.login) + '</b>. Open it and click <b>Accept invitation</b>.');
        $('inviteLink').href = INVITES; $('inviteLink').hidden = false;
      } else if (j.status === 'member') {
        box('Done: <b>@' + esc(j.login) + '</b> can upload to the project.', 'ok');
        $('inviteStep').classList.add('done');
      } else {
        box('GitHub has no user called <b>' + esc(login) + '</b>. Check the spelling (it is the name in your GitHub profile link, not your email).', 'warn');
        $('login2').value = login; $('inviteFix').hidden = false;
      }
    }).catch(function (err) {
      box('Could not add you just now (' + esc(err.message) + '). Try again, or put your hand up.', 'warn');
      $('login2').value = login; $('inviteFix').hidden = false;
    });
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function cleanLogin(v) { return String(v || '').trim().replace(/^@/, '').replace(/^https?:\/\/github\.com\//i, '').replace(/\/.*$/, '').slice(0, 39); }

  // Step 5: watch the site's list of parts until this person's part is on it.
  function sectionUrl(id) {
    var s = D.sections.filter(function (x) { return x.id === id; })[0];
    return D.site + (s.page === 'shared' ? '' : D.pages.filter(function (p) { return p.id === s.page; })[0].path) + '#ia-slot-' + id;
  }
  var liveFound = false;
  function checkLive() {
    var a = store.get('ia-assignment');
    if (!a || !a.login || !current || liveFound) return;
    fetch('../parts/manifest.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (m) {
      var mine = ((m && m.sections && m.sections[current.id]) || []).filter(function (p) { return String(p.author).toLowerCase() === a.login.toLowerCase(); });
      if (!mine.length) return;
      var last = mine.sort(function (x, y) { return String(y.merged).localeCompare(String(x.merged)); })[0];
      var when = new Date(last.merged);
      liveFound = true;
      $('liveText').innerHTML = '<b>It\'s alive!</b> Added at ' + when.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) + '. Here is the link to your part:';
      $('liveText').className = 'ok';
      $('liveLink').href = sectionUrl(current.id);
      $('liveActions').hidden = false;
      $('liveStep').classList.add('done');
    }).catch(function () {});
  }

  function choose(name, cov, avoid) {
    var pool = IDS.filter(function (id) { return avoid.indexOf(id) === -1; });
    if (!pool.length) pool = IDS.slice();
    if (cov && cov.live) {
      var low = Math.min.apply(null, pool.map(function (id) { return cov.counts[id]; }));
      pool = pool.filter(function (id) { return cov.counts[id] === low; });
    }
    return pool[hash(name) % pool.length];
  }

  // ---------- Page ----------
  var TICK = '<svg class="ia-tick" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Taken"><path d="M20 6 9 17l-5-5"/></svg>';
  function renderStatus(cov, mine) {
    $('status').innerHTML = D.sections.map(function (s) {
      var n = cov && cov.live ? cov.counts[s.id] : null;
      var cls = (n === 0 ? 'empty' : '') + (s.id === mine ? ' mine' : '');
      return '<li class="' + cls + '"><span>' + s.name + '</span><span>' + (n === null ? '?' : n === 0 ? (cov.claims ? 'free' : 'empty') : TICK) + '</span></li>';
    }).join('');
    $('statusNote').textContent = cov && cov.claims ? 'People on each part, live' : cov && cov.live ? 'Built or in review' : 'Could not reach GitHub';
  }

  function pageName(s) {
    if (s.page === 'shared') return 'every page';
    return 'the ' + D.pages.filter(function (p) { return p.id === s.page; })[0].name + ' page';
  }

  var current = null;

  function makeFile(id, name) {
    return bundle.then(function (b) {
      var part = M.make(E.defaults(id, name)).part;
      return { text: E.assemble({ section: id, css: b.css, js: b.js, part: part }), name: E.filename(id, name) };
    });
  }

  function give(id, name, download) {
    var s = D.sections.filter(function (x) { return x.id === id; })[0];
    current = { id: id, name: name };
    $('partName').textContent = s.name;
    $('partPage').textContent = pageName(s);
    $('partAbout').textContent = s.about + ' Built by you, ' + name + '.';
    $('uploadLink').href = D.uploadUrl;
    liveFound = false;
    $('liveText').textContent = 'Waiting for your upload. This updates by itself.'; $('liveText').className = '';
    $('liveActions').hidden = true;
    setTimeout(checkLive, 300);
    $('result').hidden = false;
    $('joinForm').hidden = true;
    $('intro').hidden = true; $('introLead').hidden = true;
    status().then(function (c) { renderStatus(c, id); });
    if (download) return save();
    $('fileName').textContent = 'your file';
  }

  function save() {
    return makeFile(current.id, current.name).then(function (f) {
      E.download(f.text, f.name);
      $('fileName').textContent = f.name;
    }).catch(function () {
      $('fileName').textContent = 'nothing yet (the download failed, try again)';
    });
  }

  $('joinForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var name = $('name').value.trim().slice(0, 40);
    var login = cleanLogin($('login').value);
    if (!name || !login) return;
    $('go').disabled = true;
    $('go').textContent = 'Finding you a part…';
    $('joinNote').hidden = true;
    var started = Date.now();
    claim(name).catch(function (err) {
      // The referee could not be reached: pick from what GitHub shows, so nobody is stuck.
      console.warn('Referee unavailable, picking locally:', err);
      return coverage().then(function (c) { return choose(name, c, []); }).catch(function () { return choose(name, null, []); });
    }).then(function (id) {
      // A short pause so the moment registers, even when the referee is instant.
      return new Promise(function (ok) { setTimeout(function () { ok(id); }, Math.max(0, 900 - (Date.now() - started))); });
    }).then(function (id) {
      store.set('ia-assignment', { name: name, id: id, login: login });
      give(id, name, true);
      invite(login);
      $('go').disabled = false;
      $('go').textContent = 'Give me a part';
    });
  });

  $('again').addEventListener('click', save);
  $('liveCopy').addEventListener('click', function () {
    var url = $('liveLink').href;
    var done = function () { $('liveCopy').textContent = 'Copied'; setTimeout(function () { $('liveCopy').textContent = 'Copy link'; }, 2000); };
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, function () { window.prompt('Copy this link', url); }); else window.prompt('Copy this link', url);
  });
  $('inviteRetry').addEventListener('click', function () {
    var login = cleanLogin($('login2').value);
    if (!login) return;
    var a = store.get('ia-assignment') || {};
    a.login = login; store.set('ia-assignment', a);
    $('login').value = login;
    invite(login);
  });

  $('back').addEventListener('click', function () {
    // Going back gives the part up, so it goes back in the pool.
    call('/release', { room: ROOM, device: DEVICE }).catch(function () {});
    store.set('ia-assignment', null);
    $('result').hidden = true;
    $('joinForm').hidden = false;
    $('intro').hidden = false; $('introLead').hidden = false;
    $('name').value = '';
    window.scrollTo(0, 0);
    $('name').focus();
    status().then(function (c) { renderStatus(c, null); });
  });

  // Coming back: show the same part again, without downloading.
  var back = store.get('ia-assignment');
  if (back && back.name && IDS.indexOf(back.id) !== -1) {
    $('name').value = back.name;
    if (back.login) $('login').value = back.login;
    give(back.id, back.name, false);
    if (back.login) invite(back.login); else { $('inviteText').textContent = 'Type your GitHub username so we can add you.'; $('inviteFix').hidden = false; }
    // Check with the referee: the room may have been cleared since (before a session, say).
    claim(back.name).then(function (id) {
      if (id !== back.id) { store.set('ia-assignment', { name: back.name, id: id }); give(id, back.name, false); }
    }).catch(function () {});
  } else {
    status().then(function (c) { renderStatus(c, null); });
  }
  setInterval(function () { if (!document.hidden && !$('result').hidden) checkLive(); }, 10000);
  setInterval(function () { if (!document.hidden) status().then(function (c) { renderStatus(c, current && !$('result').hidden ? current.id : null); }); }, 10000);
})();
