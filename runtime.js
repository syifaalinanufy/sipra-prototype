// Mini runtime: merender template layar ({{hole}}, sc-for, sc-if, onClick/onChange)
// dan berpindah layar lewat hash (#/P01-Katalog-Publik).
(function () {
  'use strict';
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var HOLE_ONLY = /^\s*\{\{\s*([\w.$]+)\s*\}\}\s*$/;
  var HOLE = /\{\{\s*([\w.$]+)\s*\}\}/g;
  var app = document.getElementById('app');
  var current = null;

  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (patch) {
    this.state = Object.assign({}, this.state, typeof patch === 'function' ? patch(this.state) : patch);
    render();
  };
  DCLogic.prototype.forceUpdate = function () { render(); };
  window.DCLogic = DCLogic;

  function lookup(path, scope) {
    if (path === 'true') return true;
    if (path === 'false') return false;
    var parts = path.split('.');
    var cur = scope;
    for (var i = 0; i < parts.length; i++) {
      if (cur == null) return undefined;
      cur = cur[parts[i]];
    }
    return cur;
  }
  function interp(str, scope) {
    return str.replace(HOLE, function (_, p) { var v = lookup(p, scope); return v == null ? '' : String(v); });
  }

  // <sc-for>/<sc-if> diubah menjadi <template> agar tidak dipindah parser HTML di dalam tabel
  function prepare(html) {
    return html
      .replace(/<sc-for\b/g, '<template data-sc="for"').replace(/<\/sc-for>/g, '</template>')
      .replace(/<sc-if\b/g, '<template data-sc="if"').replace(/<\/sc-if>/g, '</template>');
  }

  var EVENTS = { onclick: 'click', onchange: 'change', oninput: 'input' };

  function build(node, scope, out) {
    if (node.nodeType === 3) { out.appendChild(document.createTextNode(interp(node.nodeValue, scope))); return; }
    if (node.nodeType !== 1) return;
    if (node.tagName === 'TEMPLATE' && node.getAttribute('data-sc')) {
      var kind = node.getAttribute('data-sc');
      var kids = node.content.childNodes;
      if (kind === 'if') {
        var m = HOLE_ONLY.exec(node.getAttribute('value') || '');
        if (m && lookup(m[1], scope)) for (var i = 0; i < kids.length; i++) build(kids[i], scope, out);
      } else {
        var lm = HOLE_ONLY.exec(node.getAttribute('list') || '');
        var list = lm ? lookup(lm[1], scope) : null;
        var as = node.getAttribute('as') || 'item';
        (list || []).forEach(function (item, idx) {
          var s = Object.create(scope); s[as] = item; s.$index = idx;
          for (var j = 0; j < kids.length; j++) build(kids[j], s, out);
        });
      }
      return;
    }
    var isSvg = node.namespaceURI === SVG_NS;
    var el = isSvg ? document.createElementNS(SVG_NS, node.localName) : document.createElement(node.localName);
    var valueToSet;
    for (var a = 0; a < node.attributes.length; a++) {
      var name = node.attributes[a].name, raw = node.attributes[a].value;
      var only = HOLE_ONLY.exec(raw);
      if (EVENTS[name]) {
        var fn = only ? lookup(only[1], scope) : null;
        if (typeof fn === 'function') {
          var tag = node.localName, type = (node.getAttribute('type') || '').toLowerCase();
          var ev = EVENTS[name];
          if (ev === 'change' && (tag === 'textarea' || (tag === 'input' && type !== 'checkbox' && type !== 'radio' && type !== 'file'))) ev = 'input';
          el.addEventListener(ev, fn);
        }
        continue;
      }
      var val = only ? lookup(only[1], scope) : interp(raw, scope);
      if (name === 'disabled' || name === 'checked') {
        if (only) { if (val) el.setAttribute(name, ''); if (name === 'checked') el.checked = !!val; }
        else el.setAttribute(name, val);
        continue;
      }
      if (name === 'value' && !isSvg) { valueToSet = val == null ? '' : String(val); continue; }
      if (name === 'href' && /\.dc\.html$/.test(val)) val = '#/' + val.replace(/\.dc\.html$/, '');
      if (val === false || val == null) continue;
      el.setAttribute(name, val === true ? '' : String(val));
    }
    var children = node.localName === 'template' ? node.content.childNodes : node.childNodes;
    for (var c = 0; c < children.length; c++) build(children[c], scope, el);
    if (valueToSet !== undefined) el.value = valueToSet;
    out.appendChild(el);
  }

  var parsed = {};
  function render() {
    if (!current) return;
    var active = document.activeElement, focusId = active && active.id, selStart, selEnd;
    try { selStart = active.selectionStart; selEnd = active.selectionEnd; } catch (e) {}
    var vals = current.instance.renderVals();
    var frag = document.createDocumentFragment();
    var tpl = parsed[current.id];
    for (var i = 0; i < tpl.content.childNodes.length; i++) build(tpl.content.childNodes[i], vals, frag);
    app.replaceChildren(frag);
    if (focusId) {
      var again = document.getElementById(focusId);
      if (again) { again.focus(); try { if (selStart != null) again.setSelectionRange(selStart, selEnd); } catch (e) {} }
    }
  }

  function go() {
    var id = (location.hash || '').replace(/^#\/?/, '') || 'P01-Katalog-Publik';
    var screen = window.SCREENS[id];
    if (!screen) { id = 'P01-Katalog-Publik'; screen = window.SCREENS[id]; }
    if (!parsed[id]) { var t = document.createElement('template'); t.innerHTML = prepare(screen.html); parsed[id] = t; }
    var Component = screen.logic(DCLogic);
    current = { id: id, instance: new Component({}) };
    document.title = screen.title + ' · SIPRA';
    render();
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', go);
  go();
})();
