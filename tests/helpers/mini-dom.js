// A very small DOM for the client tests that load a page script in node:vm
// (no jsdom in the repo, no browser: the PC must not run Playwright for these).
// Enough for the markup the scripts write with innerHTML: elements, text,
// attributes, classList, dataset, hidden/disabled, querySelector(All) with
// simple selectors (tag, #id, .class, [attr], [attr="v"], :checked, descendant
// and comma), closest, events that bubble up to the document.
'use strict';

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
const decode = (s) => String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, k) => {
  if (k[0] === '#') return String.fromCodePoint(k[1] === 'x' || k[1] === 'X' ? parseInt(k.slice(2), 16) : Number(k.slice(1)));
  return ENTITIES[k.toLowerCase()] ?? all;
});
const escText = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const escAttr = (s) => String(s).replace(/[&"]/g, (c) => ({ '&': '&amp;', '"': '&quot;' }[c]));

class Node {
  constructor(doc) { this.ownerDocument = doc; this.parentNode = null; this.childNodes = []; this.listeners = {}; }
  get parentElement() { return this.parentNode instanceof Element ? this.parentNode : null; }
  get isConnected() { let n = this; while (n) { if (n === this.ownerDocument) return true; n = n.parentNode; } return false; }
  get textContent() { return this.childNodes.map((c) => c.textContent).join(''); }
  set textContent(v) { this.childNodes.forEach((c) => { c.parentNode = null; }); this.childNodes = []; if (String(v ?? '') !== '') this.appendChild(new Text(this.ownerDocument, String(v))); }
  appendChild(child) { child.parentNode?.removeChild(child); child.parentNode = this; this.childNodes.push(child); return child; }
  removeChild(child) { const i = this.childNodes.indexOf(child); if (i >= 0) this.childNodes.splice(i, 1); child.parentNode = null; return child; }
  remove() { this.parentNode?.removeChild(this); }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter((f) => f !== fn); }
  dispatchEvent(event) {
    if (!event.target) event.target = this;
    for (let n = this; n; n = n.parentNode) {
      event.currentTarget = n;
      for (const fn of [...(n.listeners[event.type] || [])]) fn.call(n, event);
      if (event.stopped || event.bubbles === false) break;
    }
    return !event.defaultPrevented;
  }
}

class Text extends Node {
  constructor(doc, data) { super(doc); this.nodeType = 3; this.data = data; }
  get textContent() { return this.data; }
  set textContent(v) { this.data = String(v); }
}

class ClassList {
  constructor(el) { this.el = el; }
  get list() { return String(this.el.getAttribute('class') || '').split(/\s+/).filter(Boolean); }
  write(list) { this.el.setAttribute('class', [...new Set(list)].join(' ')); }
  add(...names) { this.write([...this.list, ...names]); }
  remove(...names) { this.write(this.list.filter((n) => !names.includes(n))); }
  contains(name) { return this.list.includes(name); }
  toggle(name, force) { const on = force ?? !this.contains(name); if (on) this.add(name); else this.remove(name); return on; }
}

const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const kebab = (s) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

class Element extends Node {
  constructor(doc, tag) {
    super(doc);
    this.nodeType = 1;
    this.localName = String(tag).toLowerCase();
    this.attrs = new Map();
    this.classList = new ClassList(this);
    this.style = {};
    this.scrollTop = 0;
    this.offsetWidth = 0;
    this.focused = false;
    const el = this;
    this.dataset = new Proxy({}, {
      get: (_, k) => (typeof k === 'string' ? el.getAttribute(`data-${kebab(k)}`) ?? undefined : undefined),
      set: (_, k, v) => { el.setAttribute(`data-${kebab(String(k))}`, v); return true; },
      deleteProperty: (_, k) => { el.removeAttribute(`data-${kebab(String(k))}`); return true; },
      has: (_, k) => el.hasAttribute(`data-${kebab(String(k))}`),
      ownKeys: () => [...el.attrs.keys()].filter((a) => a.startsWith('data-')).map((a) => camel(a.slice(5))),
      getOwnPropertyDescriptor: (_, k) => (el.hasAttribute(`data-${kebab(String(k))}`) ? { enumerable: true, configurable: true, value: el.getAttribute(`data-${kebab(String(k))}`) } : undefined)
    });
  }
  get tagName() { return this.localName.toUpperCase(); }
  get nodeName() { return this.tagName; }
  get children() { return this.childNodes.filter((c) => c instanceof Element); }
  getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null; }
  setAttribute(name, value) { this.attrs.set(String(name).toLowerCase(), String(value)); }
  hasAttribute(name) { return this.attrs.has(name); }
  removeAttribute(name) { this.attrs.delete(name); }
  get id() { return this.getAttribute('id') || ''; }
  set id(v) { this.setAttribute('id', v); }
  get className() { return this.getAttribute('class') || ''; }
  set className(v) { this.setAttribute('class', v); }
  get hidden() { return this.hasAttribute('hidden'); }
  set hidden(v) { if (v) this.setAttribute('hidden', ''); else this.removeAttribute('hidden'); }
  get disabled() { return this.hasAttribute('disabled'); }
  set disabled(v) { if (v) this.setAttribute('disabled', ''); else this.removeAttribute('disabled'); }
  get checked() { return this._checked ?? this.hasAttribute('checked'); }
  set checked(v) { this._checked = Boolean(v); }
  get value() { return this._value ?? this.getAttribute('value') ?? ''; }
  set value(v) { this._value = String(v); }
  get innerHTML() { return this.childNodes.map(serialize).join(''); }
  set innerHTML(html) { this.childNodes.forEach((c) => { c.parentNode = null; }); this.childNodes = []; parseInto(this, String(html ?? '')); }
  get outerHTML() { return serialize(this); }
  focus() { this.focused = true; }
  blur() { this.focused = false; }
  click() { this.dispatchEvent(makeEvent('click')); }
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100 }; }
  getContext() { return new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } }); }
  matches(selector) { return parseSelector(selector).some((chain) => matchChain(this, chain)); }
  closest(selector) { const chains = parseSelector(selector); for (let n = this; n instanceof Element; n = n.parentNode) if (chains.some((c) => matchChain(n, c))) return n; return null; }
  querySelectorAll(selector) { const chains = parseSelector(selector); const out = []; walk(this, (n) => { if (chains.some((c) => matchChain(n, c))) out.push(n); }); return out; }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
}

function walk(root, fn) { for (const c of root.childNodes) if (c instanceof Element) { fn(c); walk(c, fn); } }

function serialize(node) {
  if (node instanceof Text) return escText(node.data);
  const attrs = [...node.attrs].map(([k, v]) => (v === '' ? ` ${k}` : ` ${k}="${escAttr(v)}"`)).join('');
  if (VOID.has(node.localName)) return `<${node.localName}${attrs}>`;
  return `<${node.localName}${attrs}>${node.childNodes.map(serialize).join('')}</${node.localName}>`;
}

function parseInto(parent, html) {
  const doc = parent.ownerDocument;
  const stack = [parent];
  const top = () => stack[stack.length - 1];
  const re = /<!--[\s\S]*?-->|<\/([a-zA-Z][\w:-]*)\s*>|<([a-zA-Z][\w:-]*)((?:\s+[^\s=/>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+|<)/g;
  let m;
  while ((m = re.exec(html))) {
    if (m[0].startsWith('<!--')) continue;
    if (m[1]) {
      const tag = m[1].toLowerCase();
      const at = stack.map((n) => n.localName).lastIndexOf(tag);
      if (at > 0) stack.length = at;
      continue;
    }
    if (m[2]) {
      const el = new Element(doc, m[2]);
      const attrRe = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
      let a;
      while ((a = attrRe.exec(m[3] || ''))) el.setAttribute(a[1], decode(a[2] ?? a[3] ?? a[4] ?? ''));
      top().appendChild(el);
      if (!m[4] && !VOID.has(el.localName)) stack.push(el);
      continue;
    }
    if (m[5]) top().appendChild(new Text(doc, decode(m[5])));
  }
}

// ---- selectors
function parseCompound(src) {
  const parts = { tag: '', ids: [], classes: [], attrs: [], checked: false };
  const re = /^([a-zA-Z][\w-]*|\*)|#([\w-]+)|\.([\w-]+)|\[\s*([\w:-]+)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\]\s]+)))?\s*\]|:(checked)/g;
  let m, used = 0;
  while ((m = re.exec(src))) {
    if (m.index !== used) throw new Error(`mini-dom: selector not supported: ${src}`);
    used = re.lastIndex;
    if (m[1] && m[1] !== '*') parts.tag = m[1].toLowerCase();
    else if (m[2]) parts.ids.push(m[2]);
    else if (m[3]) parts.classes.push(m[3]);
    else if (m[4]) parts.attrs.push([m[4].toLowerCase(), m[5] ?? m[6] ?? m[7]]);
    else if (m[8]) parts.checked = true;
  }
  if (used !== src.length) throw new Error(`mini-dom: selector not supported: ${src}`);
  return parts;
}
const selectorCache = new Map();
function parseSelector(selector) {
  if (!selectorCache.has(selector)) {
    const groups = [];
    let depth = 0, cur = '';
    for (const ch of String(selector)) {
      if (ch === '[') depth += 1; else if (ch === ']') depth -= 1;
      if (ch === ',' && !depth) { groups.push(cur); cur = ''; } else cur += ch;
    }
    groups.push(cur);
    selectorCache.set(selector, groups.map((g) => {
      const tokens = [];
      let d = 0, t = '';
      for (const ch of g.trim()) {
        if (ch === '[') d += 1; else if (ch === ']') d -= 1;
        if (/\s/.test(ch) && !d) { if (t) tokens.push(t); t = ''; } else t += ch;
      }
      if (t) tokens.push(t);
      if (tokens.some((x) => x === '>' || x === '+' || x === '~')) throw new Error(`mini-dom: combinator not supported: ${selector}`);
      return tokens.map(parseCompound);
    }));
  }
  return selectorCache.get(selector);
}
function matchCompound(el, p) {
  if (!(el instanceof Element)) return false;
  if (p.tag && el.localName !== p.tag) return false;
  if (p.ids.some((id) => el.id !== id)) return false;
  if (p.classes.some((c) => !el.classList.contains(c))) return false;
  if (p.attrs.some(([k, v]) => !el.hasAttribute(k) || (v !== undefined && el.getAttribute(k) !== v))) return false;
  if (p.checked && !el.checked) return false;
  return true;
}
function matchChain(el, chain) {
  if (!matchCompound(el, chain[chain.length - 1])) return false;
  let i = chain.length - 2;
  for (let n = el.parentNode; i >= 0 && n; n = n.parentNode) if (matchCompound(n, chain[i])) i -= 1;
  return i < 0;
}

function makeEvent(type, init = {}) {
  return {
    type, bubbles: init.bubbles !== false, defaultPrevented: false, stopped: false, target: null, currentTarget: null,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() { this.stopped = true; },
    stopImmediatePropagation() { this.stopped = true; },
    ...init
  };
}

function createDocument() {
  const doc = new Node(null);
  doc.ownerDocument = doc;
  doc.nodeType = 9;
  doc.readyState = 'complete';
  doc.hidden = false;
  doc.visibilityState = 'visible';
  const html = new Element(doc, 'html');
  const head = new Element(doc, 'head');
  const body = new Element(doc, 'body');
  html.appendChild(head); html.appendChild(body);
  doc.appendChild(html);
  doc.documentElement = html;
  doc.head = head;
  doc.body = body;
  doc.createElement = (tag) => new Element(doc, tag);
  doc.createTextNode = (data) => new Text(doc, data);
  doc.getElementById = (id) => html.querySelectorAll(`#${id}`)[0] || (html.id === id ? html : null);
  doc.querySelectorAll = (s) => [html, ...html.querySelectorAll(s)].filter((n, i) => i > 0 || n.matches(s));
  doc.querySelector = (s) => doc.querySelectorAll(s)[0] || null;
  return doc;
}

// Fire an event on an element (it bubbles to the document unless bubbles: false).
function fire(target, type, init = {}) {
  const event = makeEvent(type, init);
  event.target = target;
  target.dispatchEvent(event);
  return event;
}

// Timers and a clock under the test's control: nothing runs until advance().
function fakeTimers(start = Date.parse('2026-12-19T10:00:00Z')) {
  let now = start, seq = 0;
  const timers = new Map();
  const add = (fn, ms, every) => { const id = ++seq; timers.set(id, { fn, at: now + Math.max(0, Number(ms) || 0), every: every ? Math.max(1, Number(ms) || 0) : 0 }); return id; };
  const api = {
    now: () => now,
    setTimeout: (fn, ms) => add(fn, ms, false),
    setInterval: (fn, ms) => add(fn, ms, true),
    clearTimeout: (id) => { timers.delete(id); },
    clearInterval: (id) => { timers.delete(id); },
    pending: () => timers.size,
    // Move the clock, running every timer that falls due, in order.
    advance(ms) {
      const end = now + ms;
      for (;;) {
        let next = null;
        for (const [id, t] of timers) if (t.at <= end && (!next || t.at < next[1].at)) next = [id, t];
        if (!next) break;
        const [id, t] = next;
        now = t.at;
        if (t.every) t.at += t.every; else timers.delete(id);
        try { t.fn(); } catch (error) { api.errors.push(error); }
      }
      now = end;
    },
    errors: []
  };
  class FakeDate extends Date {
    constructor(...args) { if (args.length) super(...args); else super(now); }
    static now() { return now; }
  }
  api.Date = FakeDate;
  return api;
}

const flush = async (times = 8) => { for (let i = 0; i < times; i += 1) await new Promise((resolve) => setImmediate(resolve)); };

module.exports = { createDocument, fire, fakeTimers, flush, Element, Text };
