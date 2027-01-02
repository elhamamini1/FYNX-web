/* Shared helpers for the free FYNX desk pages (Screener, Earnings, Insiders, World Monitor, Paper Trading, Learn Paths…).
 * DOM is always built with textContent, so names and headlines from data files can never inject markup. */
(function (root) {
  'use strict';
  if (root.FynxDesk) return;
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const $ = s => document.querySelector(s);
  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') node.className = v; else if (k === 'text') node.textContent = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v); else node.setAttribute(k, v === true ? '' : v);
    }
    for (const c of children.flat()) if (c != null) node.append(c);
    return node;
  }
  const safeURL = u => /^https:\/\//.test(String(u || '')) ? String(u) : null;
  const link = (text, href, external) => el('a', {href, class: 'inline-link', ...(external ? {target: '_blank', rel: 'noopener noreferrer'} : {})}, text + (external ? ' ↗︎' : ''));
  const DATA = branch => ['EA-LA', 'elhamamini1'].map(o => `https://raw.githubusercontent.com/${o}/FYNX-web/${branch}/`);
  async function getJSON(urls, timeout = 25000) {
    let last;
    for (const url of [].concat(urls)) {
      try {
        const r = await fetch(url, {credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(timeout)});
        const type = r.headers.get('content-type') || '';
        const text = await r.text(); let body;
        try { body = JSON.parse(text); } catch (_) { throw new Error(/html/.test(type) ? 'Not a data response' : 'Invalid data'); }
        if (!r.ok) throw Object.assign(new Error(body?.error || 'HTTP ' + r.status), {status: r.status});
        return body;
      } catch (e) { last = e; if (e.status === 400) break; }
    }
    throw last || new Error('Unavailable');
  }
  const snapshot = (branch, file) => getJSON(DATA(branch).map(b => b + file));
  const vercel = typeof location !== 'undefined' && /(^|\.)vercel\.app$/.test(location.hostname);
  const RESEARCH = [vercel ? '/fn/research.js' : 'https://fynxfinanceworld.vercel.app/fn/research.js'];
  const research = qs => getJSON(RESEARCH.map(b => b + qs), 45000);

  const compact = (v, d = 1) => !finite(v) ? '—' : new Intl.NumberFormat('en-US', {notation: 'compact', maximumFractionDigits: d}).format(v);
  const num = (v, d = 2) => !finite(v) ? '—' : v.toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d});
  const price = v => !finite(v) ? '—' : num(v, Math.abs(v) < 1 ? 4 : 2);
  const money = (v, d = 2) => !finite(v) ? '—' : (v < 0 ? '−$' : '$') + num(Math.abs(v), d);
  const pct = (v, d = 2) => !finite(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(v), d) + '%';
  const tone = v => !finite(v) || v === 0 ? '' : v > 0 ? 'positive' : 'negative';
  const stamp = iso => { const t = Date.parse(iso); return Number.isFinite(t) ? new Date(t).toLocaleString(undefined, {dateStyle: 'medium', timeStyle: 'short'}) : 'time not given'; };
  const day = d => { const t = Date.parse(String(d).slice(0, 10) + 'T12:00:00Z'); return Number.isFinite(t) ? new Date(t).toLocaleDateString(undefined, {weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'}) : '—'; };

  /* columns: [{label, num?, cell: row => string | Node, tone?: row => class}] */
  function table(label, columns, rows) {
    const head = el('tr', null, columns.map(c => el('th', {scope: 'col', class: c.num ? 'num' : null}, c.label)));
    const body = rows.map(r => el('tr', null, columns.map((c, i) => el(i === 0 ? 'th' : 'td', {scope: i === 0 ? 'row' : null, class: [c.num ? 'num' : '', c.tone ? c.tone(r) : '', i === 0 ? 'dk-rowhead' : ''].filter(Boolean).join(' ') || null}, c.cell(r)))));
    return el('div', {class: 'table-wrap', tabindex: '0', role: 'region', 'aria-label': label}, el('table', {class: 'research-table'}, el('thead', null, head), el('tbody', null, body)));
  }
  const metric = (label, value, foot, cls) => el('div', {class: 'metric'}, el('span', {class: 'metric-label'}, label), el('strong', {class: 'metric-value ' + (cls || '')}, value), foot ? el('span', {class: 'metric-foot'}, foot) : null);
  const metrics = list => el('div', {class: 'metric-grid'}, list.map(m => metric(...m)));
  const empty = (title, text, ...more) => el('div', {class: 'empty-state'}, el('h3', null, title), el('p', null, text), more);
  const failed = (what, retry) => empty(what + (/rates$|figures$|prices$/i.test(what) ? ' are' : ' is') + ' unavailable right now', 'The source could not be reached. No substitute figures are shown.', el('button', {type: 'button', class: 'secondary', onclick: retry}, 'Try again'));
  const loading = text => el('p', {class: 'loading', role: 'status'}, text);

  // Spreadsheet programs run cells that start with = + - @, so those are neutralised unless they are plain numbers.
  const csvCell = v => { let s = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const csv = rows => rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
  function download(name, text, type = 'text/csv;charset=utf-8') {
    const a = el('a', {href: URL.createObjectURL(new Blob([text], {type})), download: name});
    document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  const store = {
    get(key, fallback) { try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; } catch (_) { return fallback; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (_) { return false; } }
  };
  const api = {$, el, link, safeURL, finite, getJSON, snapshot, research, compact, num, price, money, pct, tone, stamp, day, table, metric, metrics, empty, failed, loading, csv, csvCell, download, store};
  root.FynxDesk = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis === 'undefined' ? this : globalThis);
