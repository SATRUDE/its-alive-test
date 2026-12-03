/*
  Assembles a page of the Frankenstein & Co. site from everyone's parts.
  Reads parts/manifest.json, puts one part in each section's slot, shows a
  placeholder for empty sections, and checks for new parts every 20 seconds.
*/
(function () {
  'use strict';
  var D = window.DECK;
  var BASE = new URL('..', document.currentScript.src).href;
  var REPO = 'https://github.com/' + D.repo;
  var page = document.body.getAttribute('data-page');
  var ids = ['nav'].concat(D.sections.filter(function (s) { return s.page === page; }).map(function (s) { return s.id; }), ['footer']);
  var main = document.getElementById('ia-monster');
  // Only the host sees Reanimate. It only reshuffles this browser's screen, so a link is enough.
  var q = new URLSearchParams(location.search).get('host');
  try { if (q === 'off') localStorage.removeItem('ia-host'); else if (q !== null) localStorage.setItem('ia-host', '1'); } catch (err) {}
  var host = q !== null && q !== 'off';
  try { host = host || (q !== 'off' && localStorage.getItem('ia-host') === '1'); } catch (err) {}
  var manifest = { sections: {} }, shown = {}, files = {}, seen = null;

  function info(id) { return D.sections.filter(function (s) { return s.id === id; })[0]; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function pageUrl(go) { var p = D.pages.filter(function (x) { return x.id === go; })[0]; return BASE + (p ? p.path : ''); }

  // Belt and braces: the robot already checked every part, but strip anything active anyway.
  function clean(html) {
    var t = document.createElement('template');
    t.innerHTML = html;
    t.content.querySelectorAll('script,iframe,object,embed,link,meta,base,img,svg,form,frame,frameset').forEach(function (n) { n.remove(); });
    t.content.querySelectorAll('*').forEach(function (el) {
      Array.prototype.slice.call(el.attributes).forEach(function (a) {
        if (/^on/i.test(a.name) || a.name === 'src' || a.name === 'srcdoc' || a.name === 'action' || a.name === 'formaction') el.removeAttribute(a.name);
        if (a.name === 'href' && a.value.trim().charAt(0) !== '#') el.setAttribute('href', '#');
      });
      if (el.hasAttribute('data-go')) el.setAttribute('href', pageUrl(el.getAttribute('data-go')));
      if (el.getAttribute('href') === '#') el.setAttribute('href', '#top');
    });
    return t.content;
  }

  // Empty sections: the real section, with its real copy and layout, as a plain grey wireframe.
  var SPLIT = { nav: 1, hero: 1, footer: 1, 'map-and-hours': 1, 'contact-form': 1, basket: 1, 'lightning-calculator': 1 };
  var wires = {};
  function placeholder(id) {
    if (!wires[id]) {
      var m = window.Maker.make({
        section: id, author: 'wireframe', name: '',
        bg: '#ffffff', text: '#52525b', accent: '#e4e4e7',
        headFont: 'Inter', bodyFont: 'Inter',
        layout: SPLIT[id] ? 'split' : 'stacked', corners: 6, spacing: 100, size: 100
      });
      wires[id] = '<div class="ia-wire"><style>' + m.css + '</style>' + m.html + '</div>';
    }
    var t = document.createElement('div');
    t.appendChild(clean(wires[id]));
    return t.innerHTML;
  }

  function wireBadge(id) {
    return '<span class="ia-sec">' + esc(info(id).name) + '</span><span class="ia-count">Not built yet</span>';
  }
  function badge(id, entries, i) {
    var e = entries[i];
    var who = (e.name ? esc(e.name) + ', ' : '') + '@' + esc(e.author);
    var href = e.pr ? REPO + '/pull/' + e.pr : REPO + '/commit/' + e.sha;
    return '<span class="ia-sec">' + esc(info(id).name) + '</span><span>Built by <a href="' + href + '" target="_blank" rel="noopener">' + who + '</a></span>' +
      (entries.length > 1 ? '<span class="ia-count">' + (i + 1) + ' of ' + entries.length + '</span><button type="button" class="ia-next" data-next="' + id + '">Next version</button>' : '');
  }

  function render(id) {
    var slot = document.getElementById('ia-slot-' + id);
    var part = slot.querySelector('.ia-part');
    var entries = manifest.sections[id] || [];
    var b = slot.querySelector('.ia-badge');
    if (!entries.length) {
      slot.classList.add('is-empty');
      part.innerHTML = placeholder(id);
      b.innerHTML = wireBadge(id);
      b.hidden = false;
      return Promise.resolve();
    }
    if (shown[id] === undefined || shown[id] >= entries.length) shown[id] = entries.length - 1;
    var e = entries[shown[id]];
    var url = BASE + e.path + '?v=' + encodeURIComponent(e.sha || '');
    files[url] = files[url] || fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); });
    return files[url].then(function (html) {
      slot.classList.remove('is-empty');
      part.replaceChildren(clean(html));
      b.innerHTML = badge(id, entries, shown[id]);
      b.hidden = false;
    }).catch(function () {
      delete files[url];
      slot.classList.add('is-empty');
      part.innerHTML = placeholder(id);
      b.innerHTML = wireBadge(id);
      b.hidden = false;
    });
  }

  function counter() {
    var total = D.sections.length, alive = 0, versions = 0;
    D.sections.forEach(function (s) { var n = (manifest.sections[s.id] || []).length; versions += n; if (n) alive++; });
    document.getElementById('ia-alive').textContent = alive + ' of ' + total + ' parts alive' + (versions > alive ? ', ' + versions + ' versions' : '');
  }

  function toast(text) {
    var t = document.createElement('div');
    t.className = 'ia-toast';
    t.setAttribute('role', 'status');
    t.textContent = text;
    document.body.appendChild(t);
    setTimeout(function () { t.classList.add('out'); }, 4200);
    setTimeout(function () { t.remove(); }, 4800);
  }

  function load() {
    return fetch(BASE + 'parts/manifest.json?t=' + Date.now())
      .then(function (r) { return r.ok ? r.json() : { sections: {} }; })
      .catch(function () { return null; });
  }

  // ---------- Build the page ----------
  main.innerHTML = ids.map(function (id) {
    return '<div class="ia-slot" id="ia-slot-' + id + '" data-section="' + id + '" tabindex="0" aria-label="' + esc(info(id).name) + '">' +
      '<div class="ia-part"></div><div class="ia-badge" hidden></div></div>';
  }).join('');

  document.body.insertAdjacentHTML('beforeend',
    '<div class="ia-bar" role="toolbar" aria-label="Site tools">' +
      (host ? '<button type="button" class="ia-bar-btn" id="ia-reanimate"><span aria-hidden="true">⚡</span> Reanimate</button>' : '') +
      '<span class="ia-bar-text" id="ia-alive"></span>' +
      '<a class="ia-bar-link" href="' + BASE + 'builder/">Build a part</a>' +
    '</div>');

  main.addEventListener('click', function (e) {
    var n = e.target.closest('[data-next]');
    if (!n) return;
    var id = n.getAttribute('data-next');
    shown[id] = (shown[id] + 1) % (manifest.sections[id] || []).length;
    render(id);
  });

  if (host) document.getElementById('ia-reanimate').addEventListener('click', function () {
    ids.forEach(function (id) {
      var n = (manifest.sections[id] || []).length;
      if (n > 1) {
        var next = shown[id];
        while (next === shown[id]) next = Math.floor(Math.random() * n);
        shown[id] = next;
      }
    });
    main.classList.remove('ia-jolt');
    void main.offsetWidth;
    main.classList.add('ia-jolt');
    Promise.all(ids.map(render));
  });

  function refresh(first) {
    return load().then(function (m) {
      if (!m) return;
      var before = seen;
      manifest = m;
      manifest.sections = manifest.sections || {};
      seen = {};
      D.sections.forEach(function (s) { (manifest.sections[s.id] || []).forEach(function (e) { seen[e.path] = true; }); });
      counter();
      ids.forEach(function (id) {
        var entries = manifest.sections[id] || [];
        var fresh = before ? entries.filter(function (e) { return !before[e.path]; }) : [];
        if (fresh.length) {
          shown[id] = entries.indexOf(fresh[fresh.length - 1]);
          var e = fresh[fresh.length - 1];
          toast((e.name || '@' + e.author) + ' just brought the ' + (info(id).name === info(id).name.toUpperCase() ? info(id).name : info(id).name.toLowerCase()) + ' to life');
        }
        if (first || fresh.length || (before && entries.length === 0)) render(id);
      });
    });
  }

  refresh(true);
  setInterval(function () { if (!document.hidden) refresh(false); }, 20000);
})();
