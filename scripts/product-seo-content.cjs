'use strict';
// Shared by the full product build and the scheduled, dependency-free news
// publisher. Keep this module free of DOM libraries and network side effects.
const {canonicalPath} = require('./url-routing.cjs');
const {products} = require('../content/product-seo.cjs');
const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels = {'terminal-demo':'Free historical demo only · Plus includes four Markets panels · Professional includes all desks','free':'Free public tool','free-account':'Free account for personal saved work','paid':'Membership required for the tool','developer-preview':'Developer preview; access is capability gated','paused':'Service paused','waitlist':'Waitlist; not generally available','information':'Public information'};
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
  const help={
    'learn.html':['How to review a missed question','Open the lesson beside the missed answer, try its worked example and return to Practice missed questions. Only full quiz attempts count toward your saved history.'],
    'financial-terminal.html':['Which Terminal can I open?',p.audience],
    'calculator.html':['How to check a result','Check the currency, time period and units first. Change one input and compare the two results. The Journal tools include public sample reports.'],
    'pro.html':['Which plan includes my tools?','Compare billing intervals and the features you will use. You can inspect a sample Journal report before subscribing.'],
    'trading-quizzes.html':['What gets saved?','Sign in before a full quiz to save its score. Short practice rounds let you retry missed questions without changing that history.']
  }[p.file];
  const intro=help ? '<h2>'+esc(help[0])+'</h2><p>'+esc(help[1])+'</p>'
    : '<h2>'+esc(p.category==='Learning'?'Practice and review':'Practical guidance')+'</h2>';
  const sections=help ? (p.file==='financial-terminal.html'?p.sections:[p.sections[0]].filter(Boolean)) : p.sections;
  const show=sections.map(item=>'<section><h3>'+esc(item.heading)+'</h3><p>'+esc(item.body)+'</p></section>').join('');
  const launch=p.file==='financial-terminal.html'?'<p><a href="/terminal?demo=1">Open free historical demo</a> · <a href="/pro#plans">Compare paid access</a></p>':'';

  const related = p.related.map(url => {
    const match = products.find(x=>canonicalPath(x.file)===url.split(/[?#]/)[0]);
    const fallback = url.split(/[?#]/)[0].split('/').filter(Boolean).at(-1)?.replaceAll('-',' ') || 'FYNX Finance World';
    return `<li><a href="${esc(url)}">${esc(match?.h1 || fallback)}</a></li>`;
  }).join('');
  return `<!-- product-seo:start -->\n${accountInvite(p)}<section class="product-seo-content" data-product-seo="${esc(p.id)}" aria-label="Product guide">${intro}${launch}${show}${p.faq.length?`<section><h2>Frequently asked questions</h2>${p.faq.map(q=>`<details><summary>${esc(q.question)}</summary><p>${esc(q.answer)}</p></details>`).join('')}</section>`:''}${related?`<nav aria-label="Related FYNX products"><h2>Related tools and resources</h2><ul>${related}</ul></nav>`:''}<p class="product-seo-access">${esc(labels[p.availability] || p.availability)}. <a href="/risk-disclosure">Financial risk disclosure</a> · <a href="/data-sources">Data sources and limitations</a></p></section>\n<!-- product-seo:end -->`;
}
function forFile(file) { return products.find(p=>p.file===file); }
module.exports = {esc,labels,content,forFile,accountInvite};
