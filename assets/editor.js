/*
  The editor that lives inside every downloaded file.
  Open the file in a browser: this script reads the marked part, shows the controls
  and a live preview, and Save downloads a fresh copy of the whole file.
  Only the marked part ever goes on the website. This script never does.
*/
(function (root) {
  'use strict';
  var D = root.DECK, M = root.Maker, CHECK = root.ItsAliveCheck;
  var START = CHECK.START, END = CHECK.END;
  var CLOSE_STYLE = '</' + 'style>', CLOSE_SCRIPT = '</' + 'script>';

  function sectionInfo(id) {
    var s = D.sections.filter(function (x) { return x.id === id; })[0];
    var page = s.page === 'shared' ? 'every page' : 'the ' + D.pages.filter(function (p) { return p.id === s.page; })[0].name + ' page';
    if (s.page === 'lab') page = 'the Visit the lab page';
    return { section: s, page: page };
  }

  function defaults(id, name) {
    return {
      section: id, name: name || '', author: 'you',
      headFont: 'Creepster', bodyFont: 'Inter',
      bg: '#f5f1e8', text: '#1c1917', accent: '#16a34a',
      layout: 'stacked', corners: 12, spacing: 100, size: 100,
      shadow: true, outline: false, grain: false, tilt: false, wobble: false, gradient: false
    };
  }

  function slug(s) { return String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24); }
  // One file per person: price-table-mary.html. In Chrome and Edge, Save writes over it.
  // Browsers that cannot do that download a copy ending in -edited instead.
  function filename(id, name, kind) {
    return id + (slug(name) ? '-' + slug(name) : '') + (kind ? '-' + kind : '') + '.html';
  }

  // Keep the editor's own script safe inside a <script> element.
  function safeScript(js) { return js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--'); }

  function assemble(o) {
    var info = sectionInfo(o.section);
    return '<!doctype html>\n<html lang="en-GB">\n<head>\n<meta charset="utf-8">\n' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
      '<title>' + info.section.name + ' | It\'s alive! editor</title>\n' +
      '<style id="ia-editor-css">\n' + o.css.trim() + '\n' + CLOSE_STYLE + '\n</head>\n<body class="ia">\n' +
      '<' + '!-- Open this file in a web browser to edit your section, then press Save.\n' +
      '     Only the part between the two its-alive:part comments goes on the website. --' + '>\n' +
      START + '\n' + o.part.trim() + '\n' + END + '\n' +
      '<script id="ia-editor-js">\n' + safeScript(o.js.trim()) + '\n' + CLOSE_SCRIPT + '\n</body>\n</html>\n';
  }

  var fileHandle = null;
  // The name of the file this editor was opened from, so Save can suggest writing over it.
  function ownName() {
    try { var n = decodeURIComponent(location.pathname.split('/').pop() || ''); return /\.html?$/i.test(n) ? n : ''; } catch (e) { return ''; }
  }

  function download(text, name) {
    var blob = new Blob([text], { type: 'text/html' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }

  // ---------- The editor UI ----------

  function readSettings() {
    var el = document.querySelector('section[class^="c-"], section[class*=" c-"]');
    if (!el) return null;
    var id = (el.className.match(/\bc-([a-z-]+)/) || [])[1];
    var d = el.dataset, s = defaults(id);
    var fx = (d.effects || '').split(/\s+/);
    var num = function (v, fallback) { var n = parseFloat(v); return isNaN(n) ? fallback : n; };
    var hex = function (v, fallback) { return /^#[0-9a-f]{6}$/i.test(v || '') ? v : fallback; };
    var fontOk = function (f, fallback) { return M.FONTS.some(function (x) { return x.name === f; }) ? f : fallback; };
    s.name = d.name || '';
    s.headFont = fontOk(d.headingFont, s.headFont);
    s.bodyFont = fontOk(d.bodyFont, s.bodyFont);
    s.bg = hex(d.background, s.bg); s.text = hex(d.text, s.text); s.accent = hex(d.accent, s.accent);
    s.layout = M.LAYOUTS.indexOf(d.layout) !== -1 ? d.layout : s.layout;
    s.corners = num(d.corners, s.corners); s.spacing = num(d.spacing, s.spacing); s.size = num(d.textSize, s.size);
    ['shadow', 'outline', 'grain', 'tilt', 'wobble', 'gradient'].forEach(function (k) { s[k] = fx.indexOf(k) !== -1; });
    return s;
  }

  function fontOptions() {
    var groups = {};
    M.FONTS.forEach(function (f) { (groups[f.group] = groups[f.group] || []).push(f.name); });
    return Object.keys(groups).map(function (g) {
      return '<optgroup label="' + g + '">' + groups[g].map(function (n) { return '<option>' + n + '</option>'; }).join('') + '</optgroup>';
    }).join('');
  }

  function lower(n) { return n === n.toUpperCase() ? n : n.toLowerCase(); }

  function ui(info) {
    var sw = function (id, label) { return '<label class="ia-switch-row"><span>' + label + '</span><input class="ia-switch" type="checkbox" role="switch" id="' + id + '"></label>'; };
    var col = function (id, label) { return '<label class="ia-colour"><span class="ia-swatch"><input type="color" id="' + id + '"></span><span class="ia-colour-name">' + label + '</span><span class="ia-colour-hex" data-for="' + id + '"></span></label>'; };
    var sl = function (id, label, min, max, step) { return '<div class="ia-slider-field"><div class="ia-slider-top"><label class="ia-label" for="' + id + '">' + label + '</label><span class="ia-value" id="' + id + 'Value"></span></div><input class="ia-slider" type="range" id="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '"></div>'; };
    return '' +
      '<header class="ia-top"><span class="ia-logo"><span class="ia-logo-mark">⚡</span><span class="ia-logo-text">It\'s alive!</span></span>' +
      '<p class="ia-building">You\'re building: <strong>' + info.section.name + '</strong> on ' + info.page + '</p></header>' +
      '<div class="ia-layout"><aside class="ia-panel" aria-label="Controls">' +
        '<div class="ia-card"><div class="ia-field"><label class="ia-label" for="name">Your name</label><input class="ia-input" id="name" autocomplete="name" placeholder="e.g. Mary"><p class="ia-hint">Shown on the site as the builder of this ' + info.section.name.toLowerCase() + '.</p></div></div>' +
        '<div class="ia-card"><h2 class="ia-card-title">Type</h2>' +
          '<div class="ia-field"><label class="ia-label" for="headFont">Heading font</label><select class="ia-select" id="headFont">' + fontOptions() + '</select></div>' +
          '<div class="ia-field"><label class="ia-label" for="bodyFont">Body font</label><select class="ia-select" id="bodyFont">' + fontOptions() + '</select></div></div>' +
        '<div class="ia-card"><h2 class="ia-card-title">Colour</h2><div class="ia-colours">' + col('bg', 'Background') + col('text', 'Text') + col('accent', 'Accent') + '</div><p class="ia-hint" id="contrastHint"></p></div>' +
        '<div class="ia-card"><h2 class="ia-card-title">Layout</h2>' +
          '<div class="ia-segmented" role="radiogroup" aria-label="Layout" id="layout">' +
            M.LAYOUTS.map(function (l) { return '<button type="button" role="radio" data-value="' + l + '">' + (l.charAt(0).toUpperCase() + l.slice(1)) + '</button>'; }).join('') + '</div>' +
          sl('corners', 'Corners', 0, 40, 1) + sl('spacing', 'Spacing', 50, 200, 5) + sl('size', 'Text size', 80, 140, 5) + '</div>' +
        '<div class="ia-card"><h2 class="ia-card-title">Effects</h2><div class="ia-switches">' +
          sw('shadow', 'Shadow') + sw('outline', 'Outline') + sw('grain', 'Grain') + sw('tilt', 'Tilt') + sw('wobble', 'Wobble') + sw('gradient', 'Gradient') + '</div></div>' +
        '<div class="ia-actions">' +
          '<button class="ia-btn ia-btn-outline ia-btn-block" type="button" id="randomise"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1"/><circle cx="15.5" cy="15.5" r="1"/><circle cx="15.5" cy="8.5" r="1"/><circle cx="8.5" cy="15.5" r="1"/></svg>Randomise</button>' +
          '<button class="ia-btn ia-btn-primary ia-btn-block" type="button" id="save">Save ' + lower(info.section.name) + '</button>' +
          '<p class="ia-hint" id="saveHint" style="text-align:center">' + (window.showSaveFilePicker ? 'The first time, choose <b>Replace</b>. After that, Save updates this same file.' : 'Saves a copy ending in <b>-edited</b> to your Downloads.') + '</p>' +
        '</div>' +
      '</aside>' +
      '<main class="ia-stage"><div class="ia-stage-bar">' +
        '<div class="ia-tabs" role="tablist" aria-label="View"><button type="button" role="tab" id="tabPreview" aria-selected="true">Preview</button><button type="button" role="tab" id="tabCode" aria-selected="false">Code</button></div>' +
        '<div class="ia-tabs" role="radiogroup" aria-label="Preview width" id="widths"><button type="button" role="radio" data-value="desktop" aria-checked="true">Desktop</button><button type="button" role="radio" data-value="mobile" aria-checked="false">Mobile</button></div>' +
      '</div>' +
      '<div class="ia-canvas" id="canvas"><div class="ia-frame" id="frame"><div class="ia-slot" id="preview"></div></div></div>' +
      '<div class="ia-code" id="code" hidden><p class="ia-hint">This is the part that goes on the website. The <code>&lt;style&gt;</code> says how it looks. The <code>&lt;section&gt;</code> says what is in it. Everything else in the file is the editor you are using now.</p><pre><code id="codeText"></code></pre></div>' +
      '</main></div>' +
      '<dialog class="ia-dialog" id="done" aria-labelledby="doneTitle"><form method="dialog"><button class="ia-close" aria-label="Close">×</button></form>' +
        '<h2 class="ia-dialog-title" id="doneTitle">Saved! Now send it to GitHub</h2>' +
        '<p class="ia-dialog-sub">Your design is saved in <code id="doneFile"></code>.</p>' +
        '<ol class="ia-steps">' +
          '<li><span class="ia-step-num">1</span><div><strong>Make your own copy on GitHub</strong><p>This is called a fork. Sign in if it asks, then click <b>Create fork</b>. Only once: skip this if you have done it before.</p><a class="ia-btn ia-btn-outline ia-btn-sm" href="https://github.com/' + D.repo + '/fork" target="_blank" rel="noopener">Fork on GitHub</a></div></li>' +
          '<li><span class="ia-step-num">2</span><div><strong>Copy your code and open GitHub</strong><p>One button does both.</p><a class="ia-btn ia-btn-primary ia-btn-sm" id="send" href="' + D.uploadUrl + '" target="_blank" rel="noopener">Copy code and open GitHub</a> <span class="ia-hint" id="sendHint"></span></div></li>' +
          '<li><span class="ia-step-num">3</span><div><strong>Paste it in</strong><p>Click in the big empty box and press <b>Cmd+V</b> (<b>Ctrl+V</b> on Windows). Check the name says <code id="doneFile2"></code>.</p></div></li>' +
          '<li><span class="ia-step-num">4</span><div><strong>Propose it</strong><p>Click <b>Commit changes</b>, then <b>Propose changes</b>, then <b>Create pull request</b>.</p></div></li>' +
        '</ol>' +
        '<p class="ia-foot">A robot checks your file in about 30 seconds. If it passes, the robot merges it and your section is live about a minute later. If not, it leaves a comment that says how to fix it.</p>' +
      '</dialog>';
  }

  function start() {
    var s = readSettings();
    if (!s) return;
    var info = sectionInfo(s.section);
    var css = document.getElementById('ia-editor-css').textContent;
    var js = document.getElementById('ia-editor-js').textContent;
    var me = document.getElementById('ia-editor-js');

    // Take the part off the page; the preview shows it instead.
    Array.prototype.slice.call(document.body.childNodes).forEach(function (n) { if (n !== me) n.remove(); });
    document.body.className = 'ia';
    document.body.insertAdjacentHTML('afterbegin', ui(info));
    var $ = function (id) { return document.getElementById(id); };

    var fontLinks = {};
    function loadFont(name) {
      if (fontLinks[name]) return;
      var l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = M.fontsUrl([name]);
      document.head.appendChild(l);
      fontLinks[name] = l;
    }
    loadFont('Inter');

    function sync() {
      $('name').value = s.name;
      $('headFont').value = s.headFont; $('bodyFont').value = s.bodyFont;
      ['bg', 'text', 'accent'].forEach(function (k) { $(k).value = s[k]; $(k).parentNode.style.background = s[k]; document.querySelector('[data-for="' + k + '"]').textContent = s[k]; });
      Array.prototype.forEach.call($('layout').children, function (b) { b.setAttribute('aria-checked', String(b.dataset.value === s.layout)); });
      [['corners', 'px'], ['spacing', '%'], ['size', '%']].forEach(function (p) {
        var el = $(p[0]);
        el.value = s[p[0]];
        el.style.setProperty('--pct', ((s[p[0]] - el.min) / (el.max - el.min) * 100) + '%');
        $(p[0] + 'Value').textContent = s[p[0]] + p[1];
      });
      ['shadow', 'outline', 'grain', 'tilt', 'wobble', 'gradient'].forEach(function (k) { $(k).checked = s[k]; });
      var c = M.contrast(s.bg, s.text);
      $('contrastHint').textContent = 'Text contrast ' + c.toFixed(1) + ':1. ' + (c >= 4.5 ? 'Easy to read.' : 'Hard to read, try more contrast.');
      $('contrastHint').className = 'ia-hint ' + (c >= 4.5 ? 'ok' : 'warn');
    }

    function render() {
      loadFont(s.headFont); loadFont(s.bodyFont);
      var out = M.make(s);
      $('preview').innerHTML = '<style>' + out.css + CLOSE_STYLE + out.html;
      $('codeText').textContent = out.part;
      return out;
    }
    function update() { sync(); render(); }

    $('name').addEventListener('input', function (e) { s.name = e.target.value.slice(0, 40); render(); });
    ['headFont', 'bodyFont'].forEach(function (k) { $(k).addEventListener('change', function (e) { s[k] = e.target.value; update(); }); });
    ['bg', 'text', 'accent'].forEach(function (k) { $(k).addEventListener('input', function (e) { s[k] = e.target.value; update(); }); });
    ['corners', 'spacing', 'size'].forEach(function (k) { $(k).addEventListener('input', function (e) { s[k] = Number(e.target.value); update(); }); });
    ['shadow', 'outline', 'grain', 'tilt', 'wobble', 'gradient'].forEach(function (k) { $(k).addEventListener('change', function (e) { s[k] = e.target.checked; update(); }); });
    $('layout').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { s.layout = b.dataset.value; update(); } });
    $('widths').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      Array.prototype.forEach.call($('widths').children, function (x) { x.setAttribute('aria-checked', String(x === b)); });
      $('frame').classList.toggle('mobile', b.dataset.value === 'mobile');
    });
    function tab(code) {
      $('tabPreview').setAttribute('aria-selected', String(!code)); $('tabCode').setAttribute('aria-selected', String(code));
      $('canvas').hidden = code; $('code').hidden = !code;
    }
    $('tabPreview').addEventListener('click', function () { tab(false); });
    $('tabCode').addEventListener('click', function () { tab(true); });
    $('preview').addEventListener('click', function (e) { if (e.target.closest('a')) e.preventDefault(); });

    $('randomise').addEventListener('click', function () { randomise(s); update(); });

    $('save').addEventListener('click', function () {
      var out = render();
      var file = assemble({ section: s.section, css: css, js: js, part: out.part });
      var check = CHECK.prepare(file, 'you');
      if (check.problems.length) {
        $('saveHint').textContent = 'Something is off: ' + check.problems[0].title + '. Try Randomise, then Save.';
        $('saveHint').className = 'ia-hint warn';
        return;
      }
      var done = function (name, how) {
        $('doneFile').textContent = name; $('doneFile2').textContent = filename(s.section, s.name);
        $('send').href = D.uploadUrl + '?filename=' + encodeURIComponent(filename(s.section, s.name));
        $('sendHint').textContent = '';
        $('saveHint').textContent = how + ' ' + name + '. The robot\'s checks pass.';
        $('saveHint').className = 'ia-hint ok';
        if ($('done').showModal) $('done').showModal();
      };
      var fallback = function () {
        var name = filename(s.section, s.name, 'edited');
        download(file, name);
        done(name, 'Saved a copy:');
      };
      if (!window.showSaveFilePicker) return fallback();
      // Chrome and Edge: ask once where to save (this same file), then write over it every time.
      (fileHandle ? Promise.resolve(fileHandle) : window.showSaveFilePicker({
        suggestedName: ownName() || filename(s.section, s.name),
        startIn: 'downloads',
        types: [{ description: 'Web page', accept: { 'text/html': ['.html'] } }]
      })).then(function (h) {
        fileHandle = h;
        return h.createWritable().then(function (w) { return w.write(file).then(function () { return w.close(); }); }).then(function () { return h.name; });
      }).then(function (name) { done(name, 'Saved over'); })
        .catch(function (err) {
          if (err && err.name === 'AbortError') {
            $('saveHint').textContent = 'Not saved. Press Save and choose Replace to keep your changes.';
            $('saveHint').className = 'ia-hint warn';
            return;
          }
          fileHandle = null;
          fallback();
        });
    });

    // Guests cannot use GitHub's upload page (it needs write access), but anyone can create a file:
    // GitHub forks the repository for them and opens a pull request. So we copy the part and they paste it.
    $('send').addEventListener('click', function () {
      var text = START + '\n' + render().part.trim() + '\n' + END + '\n';
      var ok = function () { $('sendHint').textContent = 'Copied. Now paste it on GitHub.'; $('sendHint').className = 'ia-hint ok'; };
      var old = function () {
        var ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        var done = false; try { done = document.execCommand('copy'); } catch (e) { /* no copy */ }
        ta.remove();
        if (done) ok(); else { $('sendHint').textContent = 'Could not copy. Open the Code tab, select it all and copy it.'; $('sendHint').className = 'ia-hint warn'; }
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, old); else old();
    });

    update();
    if (!s.name) $('name').focus();
  }

  // ---------- Randomise ----------
  function hsl(h, s, l) {
    s /= 100; l /= 100;
    var k = function (n) { return (n + h / 30) % 12; }, a = s * Math.min(l, 1 - l);
    var f = function (n) { return l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); };
    return '#' + [f(0), f(8), f(4)].map(function (x) { return Math.round(x * 255).toString(16).padStart(2, '0'); }).join('');
  }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function rand(min, max, step) { return Math.round((min + Math.random() * (max - min)) / step) * step; }
  function randomise(s) {
    var bodyFonts = M.FONTS.filter(function (f) { return ['Serif', 'Sans', 'Mono', 'Handwritten'].indexOf(f.group) !== -1; });
    s.headFont = pick(M.FONTS).name;
    s.bodyFont = pick(bodyFonts).name;
    for (var tries = 0; tries < 40; tries++) {
      var dark = Math.random() < 0.45, h = Math.random() * 360;
      s.bg = dark ? hsl(h, rand(10, 60, 1), rand(6, 20, 1)) : hsl(h, rand(15, 90, 1), rand(82, 97, 1));
      s.text = dark ? hsl(h + rand(-30, 30, 1), rand(10, 40, 1), rand(88, 98, 1)) : hsl(h + rand(-30, 30, 1), rand(10, 50, 1), rand(6, 18, 1));
      s.accent = hsl(h + rand(90, 270, 1), rand(65, 100, 1), rand(42, 62, 1));
      if (M.contrast(s.bg, s.text) >= 7) break;
    }
    s.layout = pick(M.LAYOUTS);
    s.corners = rand(0, 40, 1); s.spacing = rand(60, 180, 5); s.size = rand(85, 130, 5);
    ['shadow', 'outline', 'grain', 'tilt', 'wobble', 'gradient'].forEach(function (k) { s[k] = Math.random() < 0.35; });
  }

  root.ItsAliveEditor = { assemble: assemble, defaults: defaults, filename: filename, download: download, sectionInfo: sectionInfo };

  if (typeof document !== 'undefined' && document.currentScript && document.currentScript.id === 'ia-editor-js') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
  }
})(this);
