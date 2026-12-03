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
  var bundle = Promise.all([fetch('../assets/editor.css')].concat(SOURCES.map(function (u) { return fetch(u); })))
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
  function renderStatus(cov, mine) {
    $('status').innerHTML = D.sections.map(function (s) {
      var n = cov && cov.live ? cov.counts[s.id] : null;
      var cls = (n === 0 ? 'empty' : '') + (s.id === mine ? ' mine' : '');
      return '<li class="' + cls + '"><span>' + s.name + '</span><span>' + (n === null ? '?' : n === 0 ? 'empty' : n) + '</span></li>';
    }).join('');
    $('statusNote').textContent = cov && cov.live ? 'Built or in review, updated every 30 seconds' : 'Could not reach GitHub, picking by name';
  }

  function pageName(s) {
    if (s.page === 'shared') return 'every page';
    return 'the ' + D.pages.filter(function (p) { return p.id === s.page; })[0].name + ' page';
  }

  var current = null;

  function makeFile(id, name) {
    return bundle.then(function (b) {
      var part = M.make(E.defaults(id, name)).part;
      return { text: E.assemble({ section: id, css: b.css, js: b.js, part: part }), name: E.filename(id, name, 'START') };
    });
  }

  function give(id, name, download) {
    var s = D.sections.filter(function (x) { return x.id === id; })[0];
    current = { id: id, name: name };
    $('partName').textContent = s.name;
    $('partPage').textContent = pageName(s);
    $('partAbout').textContent = s.about + ' Built by you, ' + name + '.';
    $('uploadLink').href = D.uploadUrl;
    $('result').hidden = false;
    $('joinForm').hidden = true;
    $('intro').hidden = true; $('introLead').hidden = true;
    coverage().then(function (c) { renderStatus(c, id); });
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
    if (!name) return;
    $('go').disabled = true;
    $('go').textContent = 'Finding you a part…';
    var saved = store.get('ia-assignment');
    var ready = saved && saved.name.toLowerCase() === name.toLowerCase() && IDS.indexOf(saved.id) !== -1
      ? Promise.resolve(saved.id)
      : coverage().then(function (c) { return choose(name, c, []); }).catch(function () { return choose(name, null, []); });
    ready.then(function (id) {
      store.set('ia-assignment', { name: name, id: id, avoid: (saved && saved.name.toLowerCase() === name.toLowerCase() && saved.avoid) || [] });
      give(id, name, true);
      $('go').disabled = false;
      $('go').textContent = 'Give me a part';
    });
  });

  $('again').addEventListener('click', save);

  $('different').addEventListener('click', function () {
    var saved = store.get('ia-assignment') || { name: current.name, avoid: [] };
    var avoid = (saved.avoid || []).concat(current.id);
    if (avoid.length >= IDS.length) avoid = [current.id];
    coverage().then(function (c) { return choose(current.name + avoid.length, c, avoid); }).then(function (id) {
      store.set('ia-assignment', { name: current.name, id: id, avoid: avoid });
      give(id, current.name, true);
    });
  });

  $('back').addEventListener('click', function () {
    store.set('ia-assignment', null);
    $('result').hidden = true;
    $('joinForm').hidden = false;
    $('intro').hidden = false; $('introLead').hidden = false;
    $('name').value = '';
    window.scrollTo(0, 0);
    $('name').focus();
    coverage().then(function (c) { renderStatus(c, null); });
  });

  // Coming back: show the same part again, without downloading.
  var back = store.get('ia-assignment');
  if (back && back.name && IDS.indexOf(back.id) !== -1) {
    $('name').value = back.name;
    give(back.id, back.name, false);
  } else {
    coverage().then(function (c) { renderStatus(c, null); });
  }
})();
