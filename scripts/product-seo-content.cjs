'use strict';
// Shared by the full product build and the scheduled, dependency-free news
// publisher. Keep this module free of DOM libraries and network side effects.
const {canonicalPath} = require('./url-routing.cjs');
const {products} = require('../content/product-seo.cjs');
const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels = {'free':'Free public tool','free-account':'Free account for personal saved work','paid':'Membership required for the tool','developer-preview':'Developer preview; access is capability gated','paused':'Service paused','waitlist':'Waitlist; not generally available','information':'Public information'};
// One quiet line above the guide on free tools (page-polish.js folds the guide itself). The sign-in window opens over the page and returns the reader to it;
// company-products.js hides the line for people who are already signed in. The translation build skips it, so
// a language edition is never held back by an unreviewed line, and the script hides it on those pages.
function accountInvite(p) {
  // The holidays page is very long, so its own copy sits beside the dates.
  if (p.availability !== 'free' || !p.file.startsWith('tools/') || p.file === 'tools/market-holidays.html') return '';
  const back = encodeURIComponent(canonicalPath(p.file));
  return `<aside class="product-seo-account" data-account-invite data-i18n-skip aria-label="Free FYNX account"><p><strong>Keep your work in one place.</strong> A free FYNX account saves your watchlists, research notes and saved results, and shows them on every device you sign in to.</p><a href="/auth/signup?returnTo=${back}">Create a free account</a></aside>`;
}
function content(p) {
  // The homepage and founder note stand on their own without a product guide.
  if (p.file === 'index.html' || p.file === 'founder.html') return '';
  const related = p.related.map(url => {
    const match = products.find(x=>canonicalPath(x.file)===url.split(/[?#]/)[0]);
    const fallback = url.split(/[?#]/)[0].split('/').filter(Boolean).at(-1)?.replaceAll('-',' ') || 'FYNX Finance World';
    return `<li><a href="${esc(url)}">${esc(match?.h1 || fallback)}</a></li>`;
  }).join('');
  return `<!-- product-seo:start -->\n${accountInvite(p)}<section class="product-seo-content" data-product-seo="${esc(p.id)}" aria-label="Product guide"><h2>Using ${esc(p.name)}</h2><p>${esc(p.audience)}</p>${p.sections.map(s=>`<section><h3>${esc(s.heading)}</h3><p>${esc(s.body)}</p></section>`).join('')}${p.faq.length?`<section><h2>Frequently asked questions</h2>${p.faq.map(q=>`<details><summary>${esc(q.question)}</summary><p>${esc(q.answer)}</p></details>`).join('')}</section>`:''}${related?`<nav aria-label="Related FYNX products"><h2>Related tools and resources</h2><ul>${related}</ul></nav>`:''}<p class="product-seo-access">${esc(labels[p.availability] || p.availability)}. <a href="/risk-disclosure">Financial risk disclosure</a> · <a href="/data-sources">Data sources and limitations</a></p></section>\n<!-- product-seo:end -->`;
}
function forFile(file) { return products.find(p=>p.file===file); }
module.exports = {esc,labels,content,forFile,accountInvite};
