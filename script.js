// Header scroll effect
const header = document.getElementById('header');
window.addEventListener('scroll', () => {
  if (window.scrollY > 50) header.classList.add('scrolled');
  else header.classList.remove('scrolled');
});

// Create particles
const bg = document.querySelector('.animated-bg');
for (let i = 0; i < 40; i++) {
  const p = document.createElement('div');
  p.className = 'particle';
  p.style.left = Math.random() * 100 + '%';
  p.style.animationDelay = (Math.random() * 15) + 's';
  p.style.animationDuration = (10 + Math.random() * 10) + 's';
  bg.appendChild(p);
}

// The category triggers move into the shared utility row after initial render.
// Keep the panel aligned when the terminal header mounts or wraps.
function setHeaderHeightVar() {
  document.documentElement.style.setProperty('--header-h', header.getBoundingClientRect().height + 'px');
}
if (typeof ResizeObserver === 'function') new ResizeObserver(setHeaderHeightVar).observe(header);
else window.addEventListener('resize', setHeaderHeightVar);
setHeaderHeightVar();

const entryMenus = Array.from(header.querySelectorAll('.entry-toggle'), trigger => ({
  trigger,
  panel: document.getElementById(trigger.getAttribute('aria-controls')),
  state: trigger.id.replace('Toggle', '-open')
}));
const marketsToggle = document.getElementById('marketsToggle');
const homeMarkets = document.getElementById('homeMarketsSubnav');
let openEntry = null;
let entryTimer;

function disclose(trigger, panel, expanded) {
  trigger.setAttribute('aria-expanded', String(expanded));
  panel.hidden = !expanded;
  panel.setAttribute('aria-hidden', String(!expanded));
}

// Also used by the product directory and mobile menu.
function closeAllBars() {
  clearTimeout(entryTimer);
  if (!openEntry) return;
  disclose(openEntry.trigger, openEntry.panel, false);
  document.body.classList.remove(openEntry.state);
  if (marketsToggle) disclose(marketsToggle, homeMarkets, false);
  openEntry = null;
}
function showEntry(menu, pinned) {
  closeAllBars();
  setHeaderHeightVar();
  openEntry = menu;
  menu.pinned = pinned;
  disclose(menu.trigger, menu.panel, true);
  document.body.classList.add(menu.state);
}
function leaveEntry() {
  clearTimeout(entryTimer);
  if (!openEntry?.pinned) entryTimer = setTimeout(closeAllBars, 220);
}
for (const menu of entryMenus) {
  const {trigger, panel} = menu;
  const stops = () => Array.from(panel.querySelectorAll('a,button:not([tabindex="-1"])')).filter(el => !el.closest('[hidden]'));
  trigger.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'mouse' || openEntry?.panel.contains(document.activeElement)) return;
    clearTimeout(entryTimer);
    if (openEntry !== menu) entryTimer = setTimeout(() => showEntry(menu, false), 100);
  });
  trigger.addEventListener('click', event => {
    if (openEntry === menu && menu.pinned) return closeAllBars();
    showEntry(menu, true);
    if (!event.detail) stops()[0]?.focus();
  });
  trigger.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown' || (event.key === 'Tab' && openEntry === menu && !event.shiftKey)) {
      event.preventDefault();
      showEntry(menu, true);
      stops()[0]?.focus();
    }
  });
  panel.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const items = stops();
    // WebKit may skip links when tabbing from a button. Walk the visible
    // links within the open disclosure and release Tab at its trailing edge.
    const next = items.indexOf(event.target) + (event.shiftKey ? -1 : 1);
    if (next < items.length) {
      event.preventDefault();
      (items[next] || trigger).focus();
    } else {
      closeAllBars();
      trigger.focus();
    }
  });
  trigger.addEventListener('pointerleave', leaveEntry);
  panel.addEventListener('pointerleave', leaveEntry);
  panel.addEventListener('pointerenter', () => clearTimeout(entryTimer));
  panel.addEventListener('focusin', () => { menu.pinned = true; clearTimeout(entryTimer); });
  panel.addEventListener('click', e => { if (e.target.closest('a')) closeAllBars(); });
}
marketsToggle?.addEventListener('click', () => {
  disclose(marketsToggle, homeMarkets, homeMarkets.hidden);
});

const learnTopics = Array.from(document.querySelectorAll('.learn-pill[data-topic]'));
function topicPath(path, topic) {
  return path.replace(/\/learn\/[^/]+-([a-z]+)$/, '/learn/' + topic + '-$1');
}
function selectTopic(tab) {
  for (const item of learnTopics) {
    item.tabIndex = item === tab ? 0 : -1;
    item.setAttribute('aria-selected', String(item === tab));
  }
  const panel = document.getElementById('learnDetailSubnav');
  panel.setAttribute('aria-labelledby', tab.id);
  for (const link of panel.querySelectorAll('a')) {
    // Preserve the locale path added by the language selector.
    link.pathname = topicPath(link.pathname, tab.dataset.topic);
  }
}
learnTopics.forEach((tab, index) => {
  tab.addEventListener('click', () => selectTopic(tab));
  tab.addEventListener('keydown', event => {
    const step = getComputedStyle(tab).direction === 'rtl' ? -1 : 1;
    const next = { ArrowRight: index + step, ArrowLeft: index - step, Home: 0, End: learnTopics.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const target = learnTopics[(next + learnTopics.length) % learnTopics.length];
    selectTopic(target);
    target.focus();
  });
});
function dismissOutside(event) {
  if (!openEntry?.trigger.contains(event.target) && !openEntry?.panel.contains(event.target)) closeAllBars();
}
document.addEventListener('pointerdown', dismissOutside);
document.addEventListener('focusin', dismissOutside);
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  const trigger = openEntry?.trigger;
  closeAllBars();
  trigger?.focus({ preventScroll: true });
  closeMobileMenu({ returnFocus: true });
});
window.addEventListener('resize', () => {
  if (openEntry && !openEntry.trigger.getClientRects().length) closeAllBars();
});
window.addEventListener('scroll', () => {
  if (openEntry && header.getBoundingClientRect().top < 0) closeAllBars();
}, {passive: true});

// On narrow non-iPhone screens the utility bar is hidden. Give the existing
// section drawer the same destinations without maintaining a second URL list.
// The iPhone menu has its own complete inventory and disclosure controls.
document.addEventListener('fynx:masthead-ready', () => {
  const sections = document.querySelector('#fw-dialog .fw-sections');
  if (!sections || sections.querySelector('.entry-directory')) return;
  const shortcuts = document.createElement('div');
  shortcuts.className = 'entry-directory';
  for (const {trigger, panel} of entryMenus) {
    const group = document.createElement('details');
    group.className = 'fw-group';
    group.name = 'entry-directory';
    const summary = document.createElement('summary');
    summary.textContent = trigger.textContent;
    group.append(summary);
    const links = document.createElement('div');
    links.className = 'fw-links';
    function addLink(source, topic) {
      const link = document.createElement('a');
      link.href = source.href;
      const label = source.querySelector('span')?.firstChild.textContent || source.textContent;
      if (topic) {
        link.pathname = topicPath(link.pathname, topic.dataset.topic);
        link.textContent = topic.textContent + ' · ' + label;
      } else link.textContent = label;
      links.append(link);
    }
    const targets = panel.querySelectorAll('a');
    if (panel.id === 'learnSubnav') {
      for (const topic of learnTopics) targets.forEach(link => addLink(link, topic));
    } else targets.forEach(link => addLink(link));
    group.append(links);
    shortcuts.append(group);
  }
  sections.prepend(shortcuts);
}, { once: true });

// ===== MOBILE MENU (NEW FIX) =====
const mobileMenuBtn = document.getElementById('mobileMenuBtn');
const mobileOverlay = document.getElementById('mobileOverlay');
const mobileCloseBtn = document.getElementById('mobileCloseBtn');
const mobileDrawer = document.getElementById('mobileDrawer');

function setMobileAccordion(accordion, expanded) {
  const trigger = accordion.querySelector(':scope > .m-acc-btn');
  const panel = accordion.querySelector(':scope > .m-acc-panel');
  accordion.classList.toggle('open', expanded);
  trigger?.setAttribute('aria-expanded', String(expanded));
  panel?.setAttribute('aria-hidden', String(!expanded));
  // Overflow clipping alone leaves closed links reachable by keyboard.
  panel?.toggleAttribute('inert', !expanded);
  if (!expanded) {
    accordion.querySelectorAll('.m-accordion.open').forEach(nested => setMobileAccordion(nested, false));
  }
}

function openMobileMenu() {
  if (mobileDrawer.closest('dialog')) return; // The shared iPhone dialog owns this drawer.
  closeAllBars();
  document.body.classList.add('mobile-menu-open');
  mobileMenuBtn.setAttribute('aria-expanded', 'true');
  mobileMenuBtn.setAttribute('aria-label', 'Close menu');
  mobileOverlay.setAttribute('aria-hidden', 'false');
  mobileDrawer.setAttribute('aria-hidden', 'false');
  mobileDrawer.removeAttribute('inert');
  mobileCloseBtn.focus();
}

function closeMobileMenu({ returnFocus = false } = {}) {
  if (mobileDrawer.closest('dialog')) return; // The shared iPhone dialog owns this drawer.
  const wasOpen = document.body.classList.contains('mobile-menu-open');
  document.body.classList.remove('mobile-menu-open');
  mobileMenuBtn.setAttribute('aria-expanded', 'false');
  mobileMenuBtn.setAttribute('aria-label', 'Open menu');
  mobileOverlay.setAttribute('aria-hidden', 'true');
  mobileDrawer.setAttribute('aria-hidden', 'true');
  mobileDrawer.setAttribute('inert', '');
  document.querySelectorAll('.mobile-drawer .m-accordion.open').forEach(acc => setMobileAccordion(acc, false));
  if (wasOpen && returnFocus) mobileMenuBtn.focus();
}

mobileMenuBtn.addEventListener('click', () => {
  const isOpen = document.body.classList.contains('mobile-menu-open');
  if (isOpen) closeMobileMenu({ returnFocus: true });
  else openMobileMenu();
});

mobileCloseBtn.addEventListener('click', () => closeMobileMenu({ returnFocus: true }));
mobileOverlay.addEventListener('click', () => closeMobileMenu({ returnFocus: true }));

// Accordion behavior in drawer
document.querySelectorAll('.m-accordion > .m-acc-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const acc = btn.parentElement;
    const isNested = acc.closest('.m-acc-panel') !== null;
    if (!isNested) {
      document.querySelectorAll('.mobile-drawer > .mobile-list > .m-accordion').forEach(other => {
        if (other !== acc) setMobileAccordion(other, false);
      });
    }
    setMobileAccordion(acc, !acc.classList.contains('open'));
  });
});

// Close drawer when user clicks any link
document.querySelectorAll('.mobile-drawer a').forEach(a => {
  a.addEventListener('click', () => closeMobileMenu());
});

/* ========= FYNX DOWNLOAD QR (NEW) ========= */
(function(){
  const APP_URL = "https://fynxnews.com/apps#iphone";
  const widget = document.getElementById("fynxDownload");
  const closeBtn = document.getElementById("fynxClose");
  const qrHost = document.getElementById("fynxQr");
  if (!widget || !closeBtn || !qrHost) return;

  // Dismissal is remembered for 30 days on this device (older sessions used sessionStorage).
  const DISMISS_KEY = 'fynx.download-dismissed-at', DISMISS_MS = 30 * 86400000;
  let downloadDismissed = false;
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY) || 0);
    downloadDismissed = sessionStorage.getItem('fynx.download-dismissed') === '1' || (at > 0 && Date.now() - at < DISMISS_MS);
  } catch {}
  function dismiss(){
    downloadDismissed = true;
    try { sessionStorage.setItem('fynx.download-dismissed', '1'); localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch {}
    widget.classList.add("is-hidden");
  }
  closeBtn.addEventListener("click", function(e){
    e.preventDefault();
    e.stopPropagation();
    dismiss();
  });
  widget.addEventListener("keydown", function(e){ if (e.key === "Escape") { dismiss(); } });

  qrHost.innerHTML = "";
  if (window.QRCode) {
    new QRCode(qrHost, {
      text: APP_URL,
      width: 145,
      height: 145,
      correctLevel: QRCode.CorrectLevel.M
    });
    const qrEl = qrHost.querySelector("img, canvas");
    if (qrEl) {
      qrEl.style.borderRadius = "10px";
      qrEl.style.background = "white";
      qrEl.style.padding = "6px";
    }
  } else {
    qrHost.innerHTML = '<div style="font-size:12px;opacity:.75;line-height:1.2;padding:10px;text-align:center;">QR failed to load.<br>Tap to open mobile access.</div>';
  }

  let lastY = window.scrollY || 0;
  const isMobile = () => window.matchMedia("(max-width: 768px)").matches;

  // Desktop: wait for real engagement (scrolled well past the first screen and some time on the page)
  // instead of covering the newsroom on arrival.
  const loadedAt = Date.now();
  let engaged = false;
  function engagedNow(){
    if (engaged) return true;
    engaged = (window.scrollY || 0) > window.innerHeight * 1.5 && Date.now() - loadedAt > 8000;
    return engaged;
  }
  const consentVisible = () => !!document.documentElement.style.getPropertyValue('--fynx-consent-room');
  window.addEventListener('fynx:consent-banner', applyInitialState);
  function applyInitialState(){
    if (consentVisible() || downloadDismissed) { widget.classList.add("is-hidden"); return; }
    if (!isMobile()) {
      widget.classList.toggle("is-hidden", !engagedNow());
      return;
    }
    widget.classList.add("is-hidden");
  }

  function onScroll(){
    if (downloadDismissed || consentVisible()) return;
    if (!isMobile()) { if (engagedNow()) widget.classList.remove("is-hidden"); return; }
    const y = window.scrollY || 0;
    const goingDown = y > lastY;
    if (y < 80) {
      widget.classList.add("is-hidden");
      lastY = y;
      return;
    }
    if (goingDown) widget.classList.remove("is-hidden");
    else widget.classList.add("is-hidden");
    lastY = y;
  }

  applyInitialState();
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", applyInitialState);
})();
