/* Source-attributed section coverage. No generated news or invented market data. */
(function () {
  'use strict';
  const app = document.querySelector('[data-newsroom-page]');
  if (!app || app.dataset.newsroomReady) return;
  const configuration = document.getElementById('newsroom-config');
  let config;
  try { config = JSON.parse(configuration.textContent); } catch (_) { return; }
  if (!config?.category || !config?.title) return;
  app.dataset.newsroomReady = 'true';
  const $ = selector => app.querySelector(selector);
  const cadence = 15 * 60 * 1000;
  const headlineURLs = new WeakMap();
  let requestNumber = 0, lastAttempt = 0, timer, rows = [], visibleLatest = 6, activeEdition = '', lastResult = null;

  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }
  function plain(value, length) { return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, length) : ''; }
  function safeURL(value) {
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return null;
      if (!url.hostname.includes('.') || url.hostname.includes(':') || url.hostname.endsWith('.local') || url.hostname.endsWith('.localhost') || /^[\d.]+$/.test(url.hostname)) return null;
      return url.href;
    } catch (_) { return null; }
  }
  function edition() {
    try { return window.FynxEdition?.get() || 'global'; } catch (_) { return 'global'; }
  }
  function editionInfo(code) {
    const item = window.FynxEdition?.editions?.find(item => item.id === code);
    return { label: item?.label || (code === 'global' ? 'Global' : code), locale: item?.locale };
  }
  function date(value, options) {
    if (!value) return "";
    const time = new Date(value);
    if (!Number.isFinite(time.getTime())) return '';
    const settings = options || { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' };
    try { return time.toLocaleString(editionInfo(activeEdition).locale || undefined, settings); }
    catch (_) { return time.toLocaleString(undefined, settings); }
  }
  const coverage = window.FynxCoverage;
  let archive;
  function preferredHeadlineLanguage() {
    const language=String(window.FynxTranslate?.language || document.documentElement.lang || 'en').split('-')[0].toLowerCase();
    return !config.section && ['es','fr'].includes(language) ? language : '';
  }
  function preferLanguage(list, language) {
    if (!language) return list;
    return [...list.filter(item=>item.language===language),...list.filter(item=>item.language!==language)];
  }
  let windowHours = 24, windowEdition = null, widenNote = '';
  function normalized(items, hours = windowHours, ed = windowEdition || activeEdition) {
    const seen = new Set();
    const valid = (Array.isArray(items) ? items : []).flatMap(item => {
      if (!item || typeof item !== 'object') return [];
      const canonical=item.schemaVersion===2;
      const url = canonical?item.url:safeURL(item.url || item.link), title = canonical?item.title:plain(item.title, 500), source = canonical?item.source:plain(item.source, 160);
      const published = Date.parse(item.publishedAt || item.pubDate);
      if (!safeURL(url) || !title || !source || seen.has(url) || !Number.isFinite(published) || published > Date.now() + 300000 || Date.now() - published > (canonical?168:hours) * 60 * 60 * 1000 || (ed !== '*' && item.edition && item.edition !== ed && !(item.fromGlobal && item.edition==='global'))) return [];
      // Section pages show only stories whose subject belongs to the section (assets/js/content-relevance.js).
      if (window.FynxRelevance?.matchesTopic?.(item,config.category)===false) return [];
      seen.add(url);
      return [{ ...item, url, title, source, publishedAt: canonical?item.publishedAt:new Date(published).toISOString() }];
    });
    return (valid.every(item=>item.schemaVersion===2)?valid:valid.sort((a, b) => (a.rank||1000)-(b.rank||1000) || (b.priorityScore||0)-(a.priorityScore||0) || Date.parse(b.publishedAt) - Date.parse(a.publishedAt))).slice(0, 60);
  }
  function imageFor(item, lead=true) {
    if(Object.prototype.hasOwnProperty.call(item,'imageUrl'))return window.FYNXNewsroomMedia?.canonicalFigure(item,{className:'newsroom-story-image',loading:lead?'eager':'lazy'})||null;
    const metadata = item.image;
    if (!metadata || typeof metadata !== 'object') return null;
    const url = safeURL(metadata.url), credit = plain(metadata.credit, 200), license = plain(metadata.license, 160);
    const permitted = metadata.licensed === true || /^(cc0|cc[- ]by(?:[- ]sa)?(?:[ -]4\.0)?|public domain|publisher[- ]licensed)$/i.test(license);
    if (!url || !credit || !license || !permitted) return null;
    const figure = node('figure', 'newsroom-story-image');
    const image = node('img');
    image.src = url;
    image.alt = plain(metadata.alt, 300);
    image.loading = lead?'eager':'lazy'; image.fetchPriority = lead?'high':'auto';
    image.decoding = 'async';
    image.referrerPolicy = 'no-referrer';
    image.addEventListener('error', () => { const fallback = contextFigure(item); if (fallback) figure.replaceWith(fallback); else figure.remove(); }, { once: true });
    const caption = node('figcaption', '', credit + ' · ' + license);
    const licenseURL = safeURL(metadata.licenseUrl || metadata.licenseURL);
    if (licenseURL) { const link = node('a', '', 'Image license'); link.href = licenseURL; link.target = '_blank'; link.rel = 'noopener noreferrer'; caption.append(document.createTextNode(' · '), link); }
    figure.append(image, caption);
    return figure;
  }
  function contextFigure(story) {
    const contextId = config.id;
    return window.FYNXNewsroomMedia?.createFigure(contextId, story ? {story,loading:'eager'} : undefined) || null;
  }
  function story(item, kind) {
    const article = node('article', 'newsroom-story newsroom-story-' + kind);
    article.dataset.articleId = item.articleId || item.id || '';
    const source = node('p', 'newsroom-story-source', plain(item.source,120) || (item.kind === 'official-release' ? 'Official release' : config.title || 'News'));
    if (kind === 'lead') source.prepend(node('span', 'newsroom-lead-label', 'LATEST LEAD'), document.createTextNode(' '));
    const title = node(kind === 'lead' ? 'h2' : 'h3');
    const link = node('a', '', item.title);
    headlineURLs.set(link, item.url);
    link.href = coverage?.href(item) || window.FYNXNewsReaderData?.href(item) || '/news/article';
    const arrow = node('span', 'newsroom-story-arrow', '→'); arrow.setAttribute('aria-hidden', 'true'); link.append(document.createTextNode(' '), arrow);
    title.append(link);
    const meta = node('div', 'newsroom-story-meta');
    const published = node('time', '', date(item.publishedAt)); published.dateTime = item.publishedAt;
    meta.append(published);
    if (item.status === 'cached' || item.stale === true) meta.append(node('span', 'newsroom-saved-label', 'Saved coverage'));
    const photo = item.provisional ? null : imageFor(item,kind==='lead') || window.FynxSports?.photo(item,kind) || (kind==='lead' ? contextFigure(item) : null)
      || window.FYNXNewsroomMedia?.canonicalFigure?.(item,{className:'newsroom-story-image',loading:kind==='lead'?'eager':'lazy',section:config.category});
    if (photo) article.append(photo);
    article.append(source, title, meta);
    if (kind === 'lead') {
      // Research paths are separate from the headline. No publisher text or inferred cause.
      const paths = [
        [/\b(?:US|U\.S\.|American) (?:weekly )?(?:jobless|unemployment) claims\b/i, 'Compare 150 US claims dates with other days', '/research?event=claims#events'],
        [/\b(?:Federal Reserve|Fed rate|FOMC|Fed cuts|Fed raises|Fed holds)\b/i, 'Check how often markets moved 1% on Fed days', '/research#events'],
        [/\b(?:10-K|profit margins?|cash flows?|quarterly earnings|earnings reports?)\b/i, 'Compare reported profits with operating cash flow', '/tools/company-financials'],
        [/\b(?:gold prices?|gold futures|bullion|XAUUSD)\b/i, 'Explore gold returns and drawdowns', '/research?focus=XAUUSD#brief'],
        [/\bEUR\/USD\b/i, 'Compare EUR/USD with gold and US equities', '/research?focus=EURUSD#brief']
      ];
      const path = paths.find(([pattern]) => pattern.test(item.title));
      if (path) {
        const context = node('p', 'newsroom-story-access', 'FYNX research · ');
        const study = node('a', '', path[1] + ' →');
        study.href = path[2];
        context.append(study);
        article.append(context);
      } else if (Date.now() - Date.parse(item.publishedAt) > 86400000) {
        const business = !config.section || ['business', null].includes(window.FynxRelevance?.familyOf?.(config.category) ?? null);
        article.append(node('p', 'newsroom-story-access', business ? 'Published over 24 hours ago. Check the report date before comparing it with current prices.' : 'Published over 24 hours ago. Check the report date; events may have moved on since.'));
      }
    }
    return article;
  }
  function message(title, detail) {
    const box = node('div', 'newsroom-feed-message');
    box.append(node('p', 'newsroom-kicker', config.title.toUpperCase() + ' / ' + editionInfo(activeEdition).label.toUpperCase()), node('h2', '', title), node('p', '', detail));
    const sources = node('a', '', 'Search related coverage →');
    sources.href = '#newsroom-sources'; if(!config.section) box.append(sources);
    return box;
  }
  function focusedHeadline() {
    return headlineURLs.get(document.activeElement);
  }
  function restoreHeadlineFocus(url) {
    if (!url) return;
    const links = $('[data-newsroom-stories]').querySelectorAll('.newsroom-story h2 a, .newsroom-story h3 a');
    const same = [...links].find(link => headlineURLs.get(link) === url);
    if (same) { same.focus({preventScroll: true}); return; }
    // A removed headline has no replacement. Keep keyboard focus inside this feed,
    // at its status, without jumping to an unrelated headline.
    focusFeedStatus();
  }
  function focusFeedStatus() {
    const status = $('[data-newsroom-status]');
    status.tabIndex = -1;
    status.focus({preventScroll: true});
  }
  let painted='';
  function render() {
    // Every path into a section page (saved index, live feed, widened window) passes this subject check.
    if (window.FynxRelevance) rows = rows.filter(item => (window.FynxRelevance.matchesTopic || window.FynxRelevance.accepts)(item,config.category));
    const signature=JSON.stringify([activeEdition,visibleLatest,rows.length,rows.slice(0,visibleLatest+4).map(row=>[row.id,row.url,row.title,row.source,row.publishedAt,row.imageUrl,row.imageError,row.stale,row.status,row.provisional,row.image])]);
    if(rows.length && painted===signature){updateMore(Math.max(0,rows.length-4));return;}
    painted=signature;
    if (!rows.length) {
      $('[data-newsroom-secondary]').hidden = true;
      $('[data-newsroom-latest-section]').hidden = true;
      $('[data-newsroom-lead]').replaceChildren(message('No ' + config.title + ' reporting in the current index.', 'Stories that only mention the topic in passing are left out. Use Refresh to check again or browse the related sections.'));
      return;
    }
    const focused = focusedHeadline();
    window.FYNXNewsReaderData?.prefetch(rows.slice(0,6).filter(i=>!i.desk));
    $('[data-newsroom-lead]').replaceChildren(story(rows[0], 'lead'));
    const secondary = $('[data-newsroom-secondary]');
    secondary.replaceChildren(...rows.slice(1, 4).map(item => story(item, 'secondary')));
    secondary.hidden = rows.length < 2;
    const latest = rows.slice(4);
    $('[data-newsroom-latest-section]').hidden = !latest.length;
    $('[data-newsroom-latest]').replaceChildren(...latest.slice(0, visibleLatest).map(item => story(item, 'latest')));
    $('[data-newsroom-count]').textContent = latest.length + (latest.length === 1 ? ' report' : ' reports');
    updateMore(latest.length);
    restoreHeadlineFocus(focused);
  }
  function updateMore(count) {
    const more = $('[data-newsroom-more]');
    more.hidden = count <= visibleLatest && !archive?.more;
    if (more.getAttribute('aria-disabled') !== 'true') more.textContent = 'Load More';
  }
  async function showMore() {
    const more=$('[data-newsroom-more]'), source=archive;
    if (more.getAttribute('aria-disabled') === 'true') return;
    if (source?.more && rows.length < visibleLatest + 14) {
      // Native disabled drops keyboard focus during the archive request.
      // Keep the button focusable but guard both click and keyboard activation.
      more.setAttribute('aria-disabled', 'true');
      more.textContent='Loading…';
      try {
        const batch=await source.fill(rows,visibleLatest+14);
        if(source!==archive) return;
        rows=batch;
      } catch {
        if(source===archive) more.textContent='Retry older reporting';
        return;
      } finally {
        more.removeAttribute('aria-disabled');
        if (source !== archive) more.textContent='Load More';
      }
    }
    // Check before hiding the button, and never steal focus if the reader moved.
    const stillFocused = document.activeElement === more;
    const keyboardFocus = stillFocused && more.matches(':focus-visible');
    const latest = rows.slice(4);
    const additional = latest.slice(visibleLatest, visibleLatest + 10).map(item => story(item, 'latest'));
    if (!additional.length) {
      updateMore(latest.length);
      $('[data-newsroom-status]').textContent = archive?.more ? 'No reports in this period. Load More to check earlier weeks.' : 'End of available reporting.';
      if (stillFocused && more.hidden) focusFeedStatus();
      return;
    }
    painted='';
    visibleLatest += additional.length;
    // Only add the newly revealed reports. Rebuilding the lead or prior list
    // restarts images and discards the reader's current place in the feed.
    $('[data-newsroom-latest]').append(...additional);
    updateMore(latest.length);
    $('[data-newsroom-count]').textContent=latest.length+' reports';
    if (keyboardFocus || (stillFocused && more.hidden)) additional[0].querySelector('h3 a')?.focus();
  }
  function setStatus(result) {
    const saved = result.status === 'cached';
    const unavailable = result.status === 'unavailable';
    const partial = result.stale === true || result.partial === true;
    const label = saved ? 'Saved coverage' : unavailable ? 'Sources unavailable' : partial ? 'Partly refreshed' : 'Coverage updated';
    $('[data-newsroom-status-label]').textContent = label;
    const retrieved = date(result.fetchedAt);
    // Canonical and fallback coverage can include older reports. Describe the
    // actual displayed publication times, not just the preferred search window.
    const includesOlder = rows.some(item => Date.now() - Date.parse(item.publishedAt) > 24 * 60 * 60 * 1000);
    const freshDetail = (rows.length ? (includesOlder ? '' : 'Past 24 hours · ') : 'No matching reports returned · ') + 'Checks every 15 minutes · Publication times shown.';
    $('[data-newsroom-status]').textContent = [editionInfo(activeEdition).label + ' edition', retrieved ? 'Retrieved ' + retrieved : '', rows.length + (rows.length === 1 ? ' report' : ' reports'), saved || unavailable || partial ? plain(result.message, 400) : freshDetail, includesOlder ? 'Includes reports published more than 24 hours ago.' : ''].filter(Boolean).join(' · ');
    app.dataset.feedState = saved ? 'cached' : unavailable ? 'unavailable' : partial ? 'partial' : 'fresh';
    if (widenNote) $('[data-newsroom-status]').textContent += ' · ' + widenNote;
  }
  function pruneCoverage() {
    if (archive) return;
    const recent = normalized(rows);
    if (recent.length === rows.length) return;
    rows = recent;
    if (rows.length) render();
    // Everything on screen aged out: load again, which widens to the latest older reports instead of an empty page.
    else refresh(false);
    if (lastResult) setStatus(lastResult);
  }
  const savedLeads = $('[data-saved-leads]');
  async function refresh(force) {
    const requestedEdition = edition();
    const headlineLanguage=preferredHeadlineLanguage();
    const run = ++requestNumber;
    const changedEdition = requestedEdition !== activeEdition;
    activeEdition = requestedEdition;
    if (coverage && (changedEdition || !archive || force)) archive=coverage.archive(config.id,requestedEdition);
    const source=archive;
    lastAttempt = Date.now();
    $('[data-newsroom-edition]').textContent = editionInfo(activeEdition).label + ' edition';
    if (changedEdition || !rows.length) {
      $('[data-newsroom-secondary]').replaceChildren();
      $('[data-newsroom-latest]').replaceChildren();
      painted=''; rows = []; visibleLatest = 6; lastResult = null;
      $('[data-newsroom-secondary]').hidden = true;
      $('[data-newsroom-latest-section]').hidden = true;
      if (!savedLeads?.isConnected || (changedEdition && run>1)) $('[data-newsroom-lead]').replaceChildren(message('Checking the latest coverage.', 'Reading ' + config.title.toLowerCase() + ' reporting for the ' + editionInfo(activeEdition).label + ' edition.'));
    }
    pruneCoverage();
    // Retain only recently validated coverage from this edition during a source outage.
    // A changed edition must never inherit reports from the previous selection.
    const priorRows = changedEdition ? [] : rows.slice();
    const priorWindowHours = windowHours;
    const priorWindowEdition = windowEdition;
    const priorWidenNote = widenNote;
    const priorFetchedAt = lastResult?.fetchedAt || null;
    $('[data-newsroom-status-label]').textContent = 'Checking sources';
    $('[data-newsroom-status]').textContent = 'Refreshing ' + editionInfo(activeEdition).label + ' edition coverage…';
    // Keep the focused refresh control in the tab order while fetching.
    $('[data-newsroom-refresh]').setAttribute('aria-disabled','true');
    $('[data-newsroom-stories]').setAttribute('aria-busy', 'true');
    let starter, pending=true;
    const local = !priorRows.length && source ? coverage.starter?.(config.id,requestedEdition,!!config.opinion)?.catch(()=>null) : null;
    local?.then(saved=>{
      if(!pending)return;
      if (!saved || run!==requestNumber || requestedEdition!==edition() || rows.length)return;
      starter=saved;lastResult=saved;rows=preferLanguage(saved.items,headlineLanguage).map(row=>({...row,provisional:true}));render();setStatus(saved);
    });
    let result;
    try {
      if (config.section && source) result=await source.first(force);
      else {
        if (!window.FYNXMarketIntelligenceData?.loadHeadlines) throw new Error('Feed unavailable');
        result = await window.FYNXMarketIntelligenceData.loadHeadlines(config.category, { edition: requestedEdition, force: force === true });
      }
      if (!result || !Array.isArray(result.items)) throw new Error('Invalid feed');
      if(result.edition && result.edition!==requestedEdition)throw new Error('Wrong feed edition');
      if(result.borrowed && result.items[0]?.edition==='global')result={...result,items:result.items.map(row=>({...row,fromGlobal:true}))};
    } catch (_) {
      result = { items: [], status: 'unavailable', fetchedAt: null, message: 'Reporting could not be refreshed. Try again or use the primary sources and FYNX reading guide below.' };
    }
    pending=false;
    if(!result.items.length && local)starter=await local;
    // An old edition response must never replace the selection made afterwards.
    if (run !== requestNumber || requestedEdition !== edition()) return;
    // A failed refresh should not erase still-valid, source-checked stories.
    // Preserve the retrieval timestamp and show an explicit Saved coverage state;
    // a genuine successful empty response may still clear the previous list.
    if (source && priorRows.length && !force && !priorRows.some(row=>row.provisional)) {
      // Never replace the reader's DOM or shrink an expanded archive on a timer.
      if (result.items.some(item=>!priorRows.some(i=>i.url===item.url))) {
        $('[data-newsroom-status]').textContent='New coverage available. Refresh when ready.';
      } else setStatus(lastResult || result);
      $('[data-newsroom-status-label]').textContent=result.status==='unavailable'?'Saved coverage':'Coverage checked';
      $('[data-newsroom-refresh]').removeAttribute('aria-disabled');
      $('[data-newsroom-stories]').setAttribute('aria-busy','false');
      return;
    }
    if (force) visibleLatest=6;
    if (result.status === 'unavailable' && priorRows.length) {
      const retained = source ? coverage.unique(priorRows) : normalized(priorRows, priorWindowHours, priorWindowEdition || activeEdition);
      if (retained.length) {
        rows = retained;
        windowHours = priorWindowHours;
        windowEdition = priorWindowEdition;
        widenNote = priorWidenNote;
        lastResult = {
          ...result,
          status: 'cached',
          fetchedAt: priorFetchedAt,
          message: 'Source refresh unavailable. Showing previously verified reports; use Refresh to try again.'
        };
        render();
        setStatus(lastResult);
        $('[data-newsroom-refresh]').removeAttribute('aria-disabled');
        $('[data-newsroom-stories]').setAttribute('aria-busy', 'false');
        return;
      }
    }
    if(!result.items.length && starter) result=starter;
    lastResult = result;
    windowHours = 24; windowEdition = null; widenNote = '';
    rows = config.section && coverage ? coverage.unique(result.items) : normalized(result.items);
    if (source) {
      const primary=coverage.unique(rows);
      let combined=preferLanguage(primary,headlineLanguage);
      if (primary.length && primary.length<10 && !priorRows.length && !headlineLanguage) {
        rows=combined;render();setStatus(result);
      }
      if (headlineLanguage && combined.slice(0,10).filter(item=>item.language===headlineLanguage).length < 10) {
        // Use recent reporting in the chosen language even when the primary
        // desk already has enough English to fill the first page.
        try {
          const local=await source.recentInLanguage?.() || [];
          if(run!==requestNumber || source!==archive || requestedEdition!==edition())return;
          const primaryLocal=primary.filter(item=>item.language===headlineLanguage);
          const fallback=primary.filter(item=>item.language!==headlineLanguage);
          combined=coverage.unique([...primaryLocal,...local,...fallback]);
        } catch { /* An unavailable archive does not hide the primary desk. */ }
      }
      try { combined=await source.fill(combined,10); } catch { /* Retain the named desk and its retry action. */ }
      if(run!==requestNumber || source!==archive || requestedEdition!==edition())return;
      rows=combined;
      if (rows.length && result.status==='unavailable') {
        const supplemental=await source.first().catch(()=>null);
        if(run!==requestNumber || source!==archive)return;
        if(supplemental)result={...supplemental,partial:true,message:'Primary feed unavailable. Showing section archive coverage.'};
      }
      if (rows.some(item=>!primary.includes(item))) widenNote='Includes additional reporting from the section archive.';
    }
    // Never leave the desk empty: widen to the past week, then use the Global edition's desk.
    if (!rows.length) { const week = normalized(result.items, 168); if (week.length) { rows = week; windowHours = 168; widenNote = 'No reports in the past 24 hours for this edition — showing the latest from the past 7 days.'; } }
    if (!rows.length) { const month = normalized(result.items, 720, '*'); if (month.length) { rows = month; windowHours = 720; windowEdition = '*'; widenNote = 'Showing the latest available reports for this desk, newest first.'; } }
    if (!config.section && !rows.length && requestedEdition !== 'global' && !result.checkedRelated) {
      // The market-data module may not have loaded (or its method may throw
      // synchronously). Failure of the optional Global fallback must not leave
      // Refresh disabled or the reporting area stuck in aria-busy state.
      let g = null;
      try {
        if (typeof window.FYNXMarketIntelligenceData?.loadHeadlines === 'function') {
          g = await window.FYNXMarketIntelligenceData.loadHeadlines(config.category, {edition: 'global'});
        }
      } catch (_) { /* The selected-edition failure state is shown below. */ }
      if (run !== requestNumber || requestedEdition !== edition()) return;
      // Global fallback is a different source result. Its freshness and retrieval
      // time must determine the displayed status, not the failed/empty edition.
      // Ignore a Global response explicitly marked unavailable, even if it carries items.
      const gr = g?.status !== 'unavailable' && Array.isArray(g?.items)
        ? [72, 168, 720].map(h => normalized(g.items, h, 'global')).find(list => list.length) || [] : [];
      if (gr.length) {
        rows = gr; windowHours = Math.max(72, ...gr.map(item => Math.ceil((Date.now() - Date.parse(item.publishedAt)) / 3600000) + 1)); windowEdition = 'global';
        const selectedUnavailable = result.status === 'unavailable';
        const savedGlobal = g.status === 'cached';
        result = {
          ...g,
          status: savedGlobal ? 'cached' : 'fresh',
          partial: !savedGlobal && (selectedUnavailable || g.stale === true),
          message: selectedUnavailable
            ? 'Selected edition sources could not be refreshed; showing Global edition reporting.'
            : g.message
        };
        widenNote = selectedUnavailable
          ? 'Selected edition sources unavailable — showing the Global edition desk.'
          : 'No reports for this edition right now — showing the Global edition desk.';
      }
    }
    if (rows.length) render();
    else {
      painted='';
      const focused = focusedHeadline();
      $('[data-newsroom-secondary]').hidden = true;
      $('[data-newsroom-latest-section]').hidden = true;
      $('[data-newsroom-lead]').replaceChildren(savedLeads || message('No reporting available right now.', 'Use Refresh to check again or browse the related sections below.'));
      restoreHeadlineFocus(focused);
    }
    setStatus(result);
    $('[data-newsroom-refresh]').removeAttribute('aria-disabled');
    $('[data-newsroom-stories]').setAttribute('aria-busy', 'false');
  }
  function checkCoverage() {
    if (document.hidden) return;
    pruneCoverage();
    if (Date.now() - lastAttempt >= cadence) refresh(false);
  }
  function schedule() { clearInterval(timer); timer = window.setInterval(checkCoverage, 60000); }
  window.addEventListener('fynx:news-updated', event => {
    if(event.detail?.official || (event.detail?.category && event.detail.category!==config.category))return;
    if(!document.hidden && (!event.detail || $('[data-newsroom-stories]').getAttribute('aria-busy')!=='true'))refresh(false);
  });
  const sources = app.querySelector('.newsroom-source-list');
  if (sources) sources.id = 'newsroom-sources';
  const follow = $('[data-newsroom-follow]');
  function syncFollow() {
    if (!follow || config.section) return;
    const preferences = window.FYNXYourNews;
    follow.hidden = !preferences;
    const following = preferences?.getTopics().includes(config.category);
    follow.setAttribute('aria-pressed', String(!!following));
    follow.textContent = following ? 'Following ' + config.title + ' ✓' : 'Follow ' + config.title;
    follow.title = 'Personalize Your News in this browser';
  }
  follow?.addEventListener('click', () => {
    const preferences = window.FYNXYourNews;
    if (!preferences) return;
    const topics = preferences.getTopics();
    preferences.setTopics(topics.includes(config.category) ? topics.filter(id => id !== config.category) : [...topics, config.category]);
    syncFollow();
  });
  document.addEventListener('fynx:news-preferences-change', syncFollow);
  syncFollow();
  $('[data-newsroom-refresh]').addEventListener('click', event => {
    if (event.currentTarget.getAttribute('aria-disabled') !== 'true') refresh(true);
  });
  $('[data-newsroom-more]').addEventListener('click', showMore);
  document.addEventListener('fynx:edition-change', () => refresh(true));
  document.addEventListener('visibilitychange', checkCoverage);
  window.addEventListener('pagehide', () => clearInterval(timer));
  window.addEventListener('pageshow', event => { schedule(); if (event.persisted) checkCoverage(); });
  schedule();
  refresh(false);
})();
