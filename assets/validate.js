/*
  The robot's checklist. It reads a section file as plain text and never runs it.
  Used by the GitHub Action (Node), the builder (browser) and tools/check.js.

  checkUpload('uploads/anything.html', bytes) -> [problems]
  prepare(fileText, 'SATRUDE') -> { problems, section, part, name }
  checkFile(partText, { section: 'hero', login: 'SATRUDE' }) -> [problems]
  A problem is { kind: 'path' | 'content', title, detail }.
*/
(function (root) {
  'use strict';

  var DECK = (typeof module !== 'undefined' && module.exports) ? require('./deck.js') : root.DECK;
  var SECTION_IDS = DECK.sections.map(function (s) { return s.id; });
  var MAX_BYTES = 50 * 1024;

  var ALLOWED_TAGS = toSet('section div span p a h1 h2 h3 h4 h5 h6 header footer nav article aside main ' +
    'ul ol li dl dt dd strong em b i small mark abbr br hr blockquote q cite address time figure figcaption ' +
    'details summary button label input textarea select option table thead tbody tfoot tr th td caption');
  var VOID_TAGS = toSet('br hr input wbr');
  var ALLOWED_ATTRS = toSet('class id title role lang dir hidden tabindex href type name placeholder value ' +
    'min max step checked disabled readonly maxlength autocomplete for rows cols colspan rowspan scope open ' +
    'selected datetime label size start reversed');
  var INPUT_TYPES = toSet('text email number range checkbox radio search tel');
  var DANGEROUS_TAGS = /<\s*(iframe|object|embed|link|meta|base|frame|frameset|applet|svg|math|img|video|audio|form)\b/i;

  function toSet(str) {
    var s = {};
    str.split(/\s+/).forEach(function (w) { if (w) s[w] = true; });
    return s;
  }

  function problem(kind, title, detail) { return { kind: kind, title: title, detail: detail }; }

  function byteLength(text) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(text).length;
    return Buffer.byteLength(text, 'utf8');
  }

  function lineOf(text, index) { return text.slice(0, index).split('\n').length; }

  // ---------- The uploaded file ----------

  var UPLOAD_MAX = 200 * 1024;
  var START = '<' + '!-- its-alive:part start --' + '>';
  var END = '<' + '!-- its-alive:part end --' + '>';

  function checkUpload(path, size) {
    var out = [];
    var parts = String(path).split('/');
    if (parts.length !== 2 || parts[0] !== 'uploads') {
      out.push(problem('path', 'The file is not in the uploads folder',
        'It was uploaded to `' + path + '`. Use the link in the editor, which puts it in `uploads/` for you: ' + DECK.uploadUrl));
    } else if (!/\.html$/i.test(parts[1])) {
      out.push(problem('path', 'The file is not an .html file',
        'It is called `' + parts[1] + '`. Upload the `.html` file you saved from the editor.'));
    }
    if (size > UPLOAD_MAX) {
      out.push(problem('path', 'The file is too big', 'It is ' + Math.round(size / 1024) + ' KB and the limit is 200 KB. A file from the editor is about 80 KB.'));
    }
    return out;
  }

  // Finds the publishable part: between the markers, or else the single c-<id> section
  // (with the style block just before it). Everything else in the file is ignored.
  function extractPart(text) {
    text = String(text || '').replace(/^\uFEFF/, '');
    var s = text.indexOf(START), e = text.indexOf(END);
    if (s !== -1 && e > s && text.indexOf(START, s + 1) === -1 && text.indexOf(END, e + 1) === -1) {
      return { part: text.slice(s + START.length, e).trim(), how: 'markers' };
    }
    var re = /<section\b[^>]*\bclass\s*=\s*["'][^"']*\bc-[a-z-]+/gi, m, found = [];
    while ((m = re.exec(text))) found.push(m.index);
    if (found.length !== 1) return { part: null, how: found.length ? 'many' : 'none' };
    var open = found[0], depth = 0, tagRe = /<(\/?)section\b[^>]*>/gi, t, close = -1;
    tagRe.lastIndex = open;
    while ((t = tagRe.exec(text))) {
      depth += t[1] ? -1 : 1;
      if (depth === 0) { close = tagRe.lastIndex; break; }
    }
    if (close === -1) return { part: null, how: 'unclosed' };
    var before = text.slice(0, open), st = before.toLowerCase().lastIndexOf('<style');
    var startAt = open;
    if (st !== -1 && /^[\s\S]*?<\/style\s*>\s*$/i.test(before.slice(st))) startAt = st;
    return { part: text.slice(startAt, close).trim(), how: 'section' };
  }

  function sectionOf(part) {
    var m = /<section\b[^>]*\bclass\s*=\s*["']([^"']*)["']/i.exec(part || '');
    if (!m) return null;
    var c = m[1].split(/\s+/).filter(function (x) { return /^c-/.test(x); })[0];
    return c ? c.slice(2) : null;
  }

  // The robot's whole job, as text: find the part, find the section, give it to the
  // PR author, then check it. Returns { problems, section, part, name }.
  function prepare(text, login) {
    var out = { problems: [], section: null, part: null, name: '' };
    var ex = extractPart(text);
    if (!ex.part) {
      out.problems.push(problem('content', 'The robot could not find your section in the file',
        ex.how === 'many' ? 'The file has more than one section in it. Upload the file exactly as the editor saved it.'
          : 'Upload the file exactly as the editor saved it. It has a marked part with one `<section>` in it.'));
      return out;
    }
    var id = sectionOf(ex.part);
    if (!id || SECTION_IDS.indexOf(id) === -1) {
      out.problems.push(problem('content', 'The robot does not recognise this section',
        'The section says `class="c-' + (id || '?') + '"`. It should be one of: ' + SECTION_IDS.map(function (x) { return 'c-' + x; }).join(', ') + '.'));
      return out;
    }
    out.section = id;
    var part = ex.part;
    var am = /<section\b[^>]*\sdata-author\s*=\s*["']([^"']*)["']/i.exec(part);
    var was = am ? am[1] : null;
    var nm = /<section\b[^>]*\sdata-name\s*=\s*["']([^"']*)["']/i.exec(part);
    out.name = nm ? nm[1].replace(/&amp;/g, '&').replace(/[<>"]/g, '').slice(0, 40).trim() : '';
    if (was !== null && /^[A-Za-z0-9-]+$/.test(was)) {
      // Hand the section to the PR author: the scope, the animation names and the attribute.
      part = part.split('[data-author="' + was + '"]').join('[data-author="' + login + '"]')
        .split(id + '-' + was + '-').join(id + '-' + login + '-')
        .replace(/(<section\b[^>]*\sdata-author\s*=\s*["'])[^"']*(["'])/i, '$1' + login + '$2');
    }
    out.part = part;
    out.problems = checkFile(part, { section: id, login: login });
    return out;
  }

  // ---------- What is inside the file ----------

  function checkFile(text, opts) {
    var section = opts.section;
    var login = opts.login;
    var out = [];
    var add = function (title, detail) {
      if (!out.some(function (p) { return p.title === title; })) out.push(problem('content', title, detail));
    };
    text = String(text || '').replace(/^﻿/, '');

    var size = byteLength(text);
    if (size > MAX_BYTES) {
      add('Your section is too big', 'Its website part is ' + Math.round(size / 1024) + ' KB and the limit is 50 KB. The editor usually makes about 8 KB.');
      return out; // no point reading a huge file any further
    }
    if (!text.trim()) {
      add('The file is empty', 'There is nothing in it. Save again from the editor and upload the new file.');
      return out;
    }

    // Blunt text checks first. These catch the dangerous things whatever the structure.
    if (/<\s*script/i.test(text)) add('Your section contains a script', 'Scripts (`<script>`) are not allowed, because a script could change other people\'s work on the shared site. The editor never adds one, so save a fresh copy from the editor.');
    if (/javascript\s*:/i.test(text)) add('Your section contains a JavaScript link', '`javascript:` links are not allowed. Save a fresh copy from the editor.');
    var dt = text.match(DANGEROUS_TAGS);
    if (dt) add('Your section contains a `<' + dt[1].toLowerCase().split(/\s/)[0] + '>` tag', 'Tags that load or embed other things (iframe, object, embed, link, meta, base, img, svg, form and friends) are not allowed. Save a fresh copy from the editor.');
    if (/<[^>]*\son[a-z]+\s*=/i.test(text)) add('Your section contains an event attribute', 'Attributes that start with `on` (like `onclick=`) run code, so they are not allowed. Save a fresh copy from the editor.');

    var urlRe = /url\s*\(\s*['"]?\s*([^'")\s]*)/gi, m;
    while ((m = urlRe.exec(text))) {
      if (!/^https:\/\/fonts\.gstatic\.com\//i.test(m[1])) {
        add('Your section loads something from the internet', 'It uses `url(' + m[1].slice(0, 60) + ')`. Only Google Fonts are allowed. Save a fresh copy from the editor.');
      }
    }
    var impRe = /@import\s+(?:url\(\s*)?['"]?\s*([^'")\s;]*)/gi;
    while ((m = impRe.exec(text))) {
      if (!/^https:\/\/fonts\.googleapis\.com\//i.test(m[1])) {
        add('Your section imports something that is not a Google Font', 'It has `@import ' + m[1].slice(0, 60) + '`. Only `https://fonts.googleapis.com/` is allowed.');
      }
    }

    // Walk through the HTML tag by tag.
    var TAG_RE = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^\s"'>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/y;
    var ATTR_RE = /([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
    var stack = [], top = [], styles = [], sectionAttrs = null, i = 0;

    while (i < text.length) {
      var lt = text.indexOf('<', i);
      var chunk = text.slice(i, lt === -1 ? text.length : lt);
      if (stack.length === 0 && chunk.trim()) {
        add('There is text outside the section', 'Line ' + lineOf(text, i) + ' has text that is not inside the `<section>`. Everything visible must be inside it.');
      }
      if (lt === -1) break;

      if (text.startsWith('<!--', lt)) {
        var endC = text.indexOf('-->', lt + 4);
        if (endC === -1) { add('A comment is never closed', 'Line ' + lineOf(text, lt) + ' starts a comment with `<!--` but it never ends with `-->`.'); break; }
        i = endC + 3;
        continue;
      }

      TAG_RE.lastIndex = lt;
      var t = TAG_RE.exec(text);
      if (!t) {
        add('Something on line ' + lineOf(text, lt) + ' is not a proper tag', 'There is a `<` that does not start a normal tag. If you wrote it as text, use `&lt;` instead.');
        i = lt + 1;
        continue;
      }
      i = TAG_RE.lastIndex;
      var closing = t[1] === '/';
      var name = t[2].toLowerCase();

      if (name === 'style' && !closing) {
        var endS = text.toLowerCase().indexOf('</style', i);
        if (endS === -1) { add('The style block is never closed', 'Add `</style>` at the end of the styles.'); break; }
        if (stack.length) add('The style block is inside the section', 'Keep the `<style>` block above the `<section>`, the way the editor saves it.');
        styles.push(text.slice(i, endS));
        top.push('style');
        i = text.indexOf('>', endS) + 1;
        continue;
      }

      if (!ALLOWED_TAGS[name] && name !== 'script' && !DANGEROUS_TAGS.test('<' + name + '>')) {
        add('Your section uses a `<' + name + '>` tag', 'Only simple text and layout tags are allowed (like section, div, p, h2, ul, button). Save a fresh copy from the editor.');
      }

      if (!closing) {
        var attrs = {};
        ATTR_RE.lastIndex = 0;
        var a;
        while ((a = ATTR_RE.exec(t[3]))) {
          var an = a[1].toLowerCase();
          var av = a[2] !== undefined ? a[2] : a[3] !== undefined ? a[3] : a[4] !== undefined ? a[4] : '';
          attrs[an] = av;
          if (/^on/.test(an)) continue; // already reported above
          if (!(ALLOWED_ATTRS[an] || /^data-[a-z0-9-]+$/.test(an) || /^aria-[a-z]+$/.test(an))) {
            add('Your section uses a `' + an + '` attribute', 'That attribute is not allowed (line ' + lineOf(text, lt) + '). Save a fresh copy from the editor.');
          }
          if (an === 'href' && av.trim().charAt(0) !== '#') {
            add('A link points somewhere else', 'Links must stay on the site, like `href="#"`. Line ' + lineOf(text, lt) + ' has `href="' + av.slice(0, 60) + '"`.');
          }
          if (an === 'id' && /^ia-/i.test(av)) add('An id is reserved', 'Ids that start with `ia-` are used by the site itself. Pick another id.');
          if (an === 'type' && name === 'button' && av.toLowerCase() !== 'button') add('A button is not type="button"', 'Buttons must be `type="button"` so they cannot submit anything.');
          if (an === 'type' && name === 'input' && !INPUT_TYPES[av.toLowerCase()]) add('An input has an unusual type', '`type="' + av + '"` is not allowed on an input.');
        }
        if (stack.length === 0) {
          top.push(name);
          if (name === 'section' && !sectionAttrs) sectionAttrs = attrs;
        }
        if (!VOID_TAGS[name] && t[4] !== '/') stack.push(name);
      } else {
        if (stack.length === 0 || stack[stack.length - 1] !== name) {
          add('The tags are out of order', 'Line ' + lineOf(text, lt) + ' closes `</' + name + '>` but the last open tag was `<' + (stack[stack.length - 1] || 'nothing') + '>`. Save a fresh copy from the editor.');
          var at = stack.lastIndexOf(name);
          if (at !== -1) stack.length = at;
        } else {
          stack.pop();
        }
      }
    }
    if (stack.length) add('A tag is never closed', '`<' + stack[stack.length - 1] + '>` is opened but never closed. Save a fresh copy from the editor.');

    // The shape of the file: at most one style block, exactly one section.
    var sections = top.filter(function (n) { return n === 'section'; }).length;
    var others = top.filter(function (n) { return n !== 'section' && n !== 'style'; });
    if (sections !== 1) add('The file needs exactly one section', 'It has ' + sections + ' top-level `<section>` tags. A file from the editor has exactly one.');
    if (others.length) add('Something is outside the section', 'Only one `<style>` block and one `<section>` can be at the top level, but there is also `<' + others[0] + '>`.');
    if (styles.length > 1) add('There is more than one style block', 'Put all the styles in one `<style>` block above the section.');

    var author = null;
    if (sectionAttrs) {
      var classes = (sectionAttrs['class'] || '').split(/\s+/);
      if (classes.indexOf('c-' + section) === -1) {
        add('The section is for a different part of the site', 'The file is in the `' + section + '` folder, but the section tag says `class="' + (sectionAttrs['class'] || '') + '"`. ' +
          'It should say `c-' + section + '`. Either pick "' + section + '" in the builder and save again, or upload this file to the folder it was made for.');
      }
      author = sectionAttrs['data-author'];
      if (!author) add('The section has no author', 'The `<section>` tag needs `data-author="your-username"`. Save a fresh copy from the editor.');
      else if (login && author.toLowerCase() !== String(login).toLowerCase()) {
        add('The author inside the file is someone else', 'The file says `data-author="' + author + '"`, but you are `' + login + '`. In the editor, type `' + login + '` as your GitHub username and save again.');
      }
    }

    // Every style rule must only reach this one section.
    if (styles.length && author && /^[A-Za-z0-9-]+$/.test(author)) {
      checkCss(styles[0], '.c-' + section + '[data-author="' + author + '"]', section + '-' + author, add);
    } else if (styles.length && author) {
      add('The author name has odd characters', 'GitHub usernames only use letters, numbers and dashes.');
    }

    return out;
  }

  // A tiny CSS reader: enough to prove that every rule stays inside one section.
  function checkCss(css, scope, keyframePrefix, add) {
    if (css.indexOf('\\') !== -1) add('The styles contain a backslash', 'Backslashes (`\\`) are not allowed in the styles. Save a fresh copy from the editor.');
    css = css.replace(/\/\*[\s\S]*?\*\//g, ' ');
    var scopeHelp = 'Every style rule has to start with `' + scope + '` so it can only change your own section, never anyone else\'s.';

    function readUntil(src, i, stops) {
      var depth = 0;
      while (i < src.length) {
        var c = src[i];
        if (c === '"' || c === "'") { var e = src.indexOf(c, i + 1); i = e === -1 ? src.length : e + 1; continue; }
        if (c === '(') depth++;
        else if (c === ')') depth--;
        else if (depth <= 0 && stops.indexOf(c) !== -1) return i;
        i++;
      }
      return i;
    }
    function matchBrace(src, open) {
      var depth = 0;
      for (var i = open; i < src.length; i++) {
        var c = src[i];
        if (c === '"' || c === "'") { var e = src.indexOf(c, i + 1); if (e === -1) return src.length; i = e; continue; }
        if (c === '{') depth++;
        else if (c === '}') { depth--; if (depth === 0) return i; }
      }
      return src.length;
    }
    function splitSelectors(sel) {
      var parts = [], depth = 0, cur = '';
      for (var i = 0; i < sel.length; i++) {
        var c = sel[i];
        if (c === '(' || c === '[') depth++;
        if (c === ')' || c === ']') depth--;
        if (c === ',' && depth === 0) { parts.push(cur); cur = ''; } else cur += c;
      }
      parts.push(cur);
      return parts.map(function (p) { return p.trim(); });
    }

    function walk(src, isTop) {
      var i = 0, seenRule = false;
      while (i < src.length) {
        while (i < src.length && /\s/.test(src[i])) i++;
        if (i >= src.length) break;
        var stop = readUntil(src, i, '{;}');
        var prelude = src.slice(i, stop).trim();
        var ch = src[stop];
        if (ch === ';' || ch === undefined) {
          if (/^@import\b/i.test(prelude)) {
            if (!isTop || seenRule) add('A font @import is in the wrong place', '`@import` must be the very first line in the style block.');
          } else if (prelude) {
            add('The styles have something odd in them', '`' + prelude.slice(0, 60) + '` is not inside a rule. Save a fresh copy from the editor.');
          }
          i = stop + 1;
          continue;
        }
        if (ch === '}') { add('The styles have an extra }', 'There is a closing brace with no opening one. Save a fresh copy from the editor.'); i = stop + 1; continue; }
        var close = matchBrace(src, stop);
        var body = src.slice(stop + 1, close);
        i = close + 1;
        seenRule = true;

        if (prelude.charAt(0) === '@') {
          var at = prelude.match(/^@([a-z-]+)\s*(.*)$/i) || [];
          var kind = (at[1] || '').toLowerCase();
          if (kind === 'media' || kind === 'container' || kind === 'supports') {
            walk(body, false);
          } else if (kind === 'keyframes' || kind === '-webkit-keyframes') {
            var kname = (at[2] || '').trim();
            if (kname.toLowerCase().indexOf(keyframePrefix.toLowerCase()) !== 0) {
              add('An animation has a shared name', 'Animation names must start with `' + keyframePrefix + '` so they cannot clash with anyone else\'s. This one is called `' + kname + '`.');
            }
          } else {
            add('The styles use @' + kind, 'Only `@media`, `@container`, `@supports`, `@keyframes` and one Google Fonts `@import` are allowed.');
          }
          continue;
        }

        if (body.indexOf('{') !== -1) add('The styles have a rule inside a rule', 'Nested rules are not allowed. ' + scopeHelp);
        splitSelectors(prelude).forEach(function (sel) {
          if (sel.indexOf(scope) !== 0) {
            add('A style rule reaches outside your section', 'The rule `' + sel.slice(0, 80) + '` does not start with `' + scope + '`. ' + scopeHelp);
            return;
          }
          var rest = sel.slice(scope.length);
          if (/^\s*[+~]/.test(rest)) add('A style rule reaches outside your section', 'The rule `' + sel.slice(0, 80) + '` styles things next to your section. ' + scopeHelp);
        });
      }
    }
    walk(css, true);
  }

  var api = { checkUpload: checkUpload, extractPart: extractPart, prepare: prepare, checkFile: checkFile, START: START, END: END, UPLOAD_MAX: UPLOAD_MAX, SECTION_IDS: SECTION_IDS, MAX_BYTES: MAX_BYTES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ItsAliveCheck = api;
})(this);
