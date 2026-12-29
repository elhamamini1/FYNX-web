import {catalog, categories, challenge, count, matches, next, pad, prompt, workbook} from './catalog.js?v=20261228-1';
import {progressStore} from './progress.js?v=20261228-1';
import {calendar} from './calendar.js?v=20261228-1';
import {studyPass, download} from './pass.js?v=20261228-1';

const bookmark = '<svg aria-hidden="true" width="18" height="21" viewBox="0 0 18 21" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round"><path d="M3 2h12v17l-6-4-6 4z"/></svg>';
const searchIcon = '<svg aria-hidden="true" width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="8" cy="8" r="6"/><path d="m12 12 6 6"/></svg>';
const escape = text => String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const pathFor = (book,i) => '#careers/' + book.slug + (i == null ? '' : '/' + (i+1));
const shareUrl = (book,i) => location.origin + location.pathname + pathFor(book,i);
const lookup = slug => catalog.find(book => book.slug === slug);

function cover(book, completed) {
  const art = (book.number-1)%25;
  const longest = Math.max(...book.title.split(' ').map(s => s.length));
  const size = Math.min(book.title.split(' ').length > 2 ? 10 : 13, 165/longest);
  const words = book.title.split(' ').map(escape).join('<br>');
  return `<span class="cl-cover" style="--tone:${book.color};--size:${size}cqw">
    <span class="cl-plate"><span>VOL. ${pad(book.number)}</span>
      <i data-art="${book.number}" style="--sheet:url('/assets/img/learn/field-guide-${book.number > 25 ? 2 : 1}.webp');--x:${art%5*25}%;--y:${Math.floor(art/5)*25}%"></i>
    </span>
    <span class="cl-binding">
      <span class="cl-subject">${book.category} <span> / </span> FYNX</span>
      <strong>${words}</strong>
      <span class="cl-imprint"><span>${completed ? completed+' / 12 DONE' : '12 MONTHS'}</span><span>2027</span></span>
      ${completed ? `<span class="cl-track" style="width:${completed*100/12}%"></span>` : ''}
    </span>
  </span>`;
}

function monthRow(book, i) {
  const [title,study,project,test,artifact] = book.months[i].map(escape);
  return `<details data-month="${i}" name="cl-months">
    <summary><small>Month ${pad(i+1)}</small><span>${title}</span><b aria-hidden="true"></b></summary>
    <div class="cl-task">
      <p class="cl-reading"><strong>Study</strong> ${study}</p>
      <p>${project}</p>
      <dl><div><dt>Done when</dt><dd>${test}</dd></div>
        <div><dt>Deliverable</dt><dd>${artifact}</dd></div></dl>
      <div class="cl-challenge" hidden><strong>Honors review</strong> ${escape(challenge(book,i))}</div>
      <div class="cl-actions">
        <button type="button" class="cl-dark" data-complete="${i}">Mark complete</button>
        <button type="button" data-prompt="${i}">Copy tutor prompt</button>
        <button type="button" data-link="${i}">Copy link</button>
      </div>
      <p class="cl-hint">Paste your prompt into
        <a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">ChatGPT ↗</a> or
        <a href="https://claude.ai/new" target="_blank" rel="noopener noreferrer">Claude ↗</a>.
        Nothing is sent automatically.</p>
    </div>
  </details>`;
}

const resourceLink = ([label,url]) => `<a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(label)} ↗</a>`;
function roadmap(book) {
  return `<div class="cl-bar">
    <small><i style="background:${book.color}"></i> VOL. ${pad(book.number)} &nbsp; / &nbsp; ${book.category}</small>
    <button type="button" data-close>Close ×</button>
  </div>
  <div class="cl-spread">
    <aside>
      <div class="cl-mini" aria-hidden="true"></div>
      <div class="cl-actions">
        <button type="button" data-save="${book.slug}"></button>
        <button type="button" data-pass>Study pass</button>
      </div>
      <details class="cl-materials" ${matchMedia("(min-width:721px)").matches ? "open" : ""}><summary>Reading &amp; resources</summary>
        <small>Primary resource</small>${resourceLink(book.resource)}
        <p>${escape(book.access)}</p>
        <small>Reference</small>${resourceLink(book.reference)}
        ${book.reading ? `<small>Inside FYNX</small><a href="/${book.reading[1]}">${book.reading[0]} →</a>` : ''}
      </details>
      <button type="button" data-workbook title="Markdown file with all 12 projects and your progress">Download workbook ↓</button>
      <details class="cl-plan">
        <summary>Plan my year</summary>
        <form>
          <label>First project due <input type="date" min="1000-01-01" max="9998-12-31" required></label>
          <p>Download 12 monthly deadlines to import into your calendar. Shorter months use their last day.</p>
          <button type="submit">Download calendar ↓</button>
        </form>
      </details>
    </aside>
    <div class="cl-chapters">
      <small>12-month roadmap</small>
      <h2 id="cl-book-title">${escape(book.title)}</h2>
      <p>${escape(book.goal)}</p>
      ${book.category==='Finance' ? '<p class="cl-hint">Educational exercises only. Use hypothetical inputs for investment decisions.</p>' : ''}
      <div class="cl-progress" role="status"></div>
      <div class="cl-continue"></div>
      <div class="cl-options">
        <label class="cl-check"><input type="checkbox" data-honors> Honors mode</label>
        <span>Extra challenges and stricter tutor feedback</span>
      </div>
      <div class="cl-months">${book.months.map((_,i)=>monthRow(book,i)).join('')}</div>
    </div>
  </div>
  <p class="cl-toast" role="status" hidden></p>`;
}

export function mount(panel) {
  panel.innerHTML = `<div class="cl-library">
    <div class="cl-heading">
      <div><small>Class of 2027</small><h2>Career Library</h2>
        <p>50 free roadmaps · 12 months each</p></div>
      <div class="cl-actions">
        <button type="button" data-saved aria-pressed="false">${bookmark} Saved <span></span></button>
        <button type="button" class="cl-dark" data-pass aria-label="Study pass · Student ID">Study pass</button>
      </div>
    </div>
    <div class="cl-resume" hidden></div>
    <div class="cl-tools">
      <div class="cl-filters" role="group" aria-label="Career categories">${categories.map((c,i) => `<button type="button" data-category="${i}" aria-label="${c}" aria-pressed="${!i}">${i ? c : 'All<span> careers</span>'}</button>`).join('')}</div>
      <label class="cl-search">${searchIcon}<input type="search" aria-label="Search careers or skills" placeholder="Search careers" autocomplete="off" aria-keyshortcuts="/"><kbd>/</kbd></label>
      <select aria-label="Sort careers"><option value="featured">Featured</option><option value="az">A to Z</option><option value="progress">Progress</option></select>
    </div>
    <div class="cl-meta"><span role="status" data-count></span><span data-status></span></div>
    <div class="cl-shelf"></div>
    <p class="cl-end">Independent study from FYNX Learn. Progress is self-reported. These projects do not confer academic credit or guarantee employment.</p>
  </div>
  <dialog class="cl-dialog" aria-labelledby="cl-book-title"></dialog>
  <dialog class="cl-dialog cl-pass" aria-labelledby="cl-pass-title"></dialog>
  <dialog class="cl-dialog cl-copy" aria-label="Copy manually">
    <div class="cl-bar"><strong>Copy manually</strong><button type="button" data-close>Close ×</button></div>
    <p>Your browser blocked copying. Select the text and copy it to continue.</p>
    <textarea aria-label="Text to copy" readonly></textarea>
    <button type="button" data-select>Select all</button>
  </dialog>
  <p class="cl-toast" role="status" hidden></p>`;
  const $ = sel => panel.querySelector(sel);
  const modal = $('dialog'), pass = $('.cl-pass'), copyBox = $('.cl-copy');
  const shelf = $('.cl-shelf'), saved = $('[data-saved]'), search = $('.cl-search input'), sort = $('select');
  const filters = {category:0, query:'', sort:'featured', saved:false};
  let records = {}, current, honors = false, timer;
  const isSaved = b => records[b.slug]?.saved === true;
  const setHonors = value => {
    honors = value;
    if (current) {
      modal.querySelector('[data-honors]').checked = honors;
      for (const el of modal.querySelectorAll('.cl-challenge')) el.hidden = !honors;
    }
  };
  const card = studyPass(pass, {read:()=>({records,honors}), setHonors, openBook:navigate, shareUrl});
  function notify(text) {
    const el = modal.open ? modal.querySelector('.cl-toast') : $(':scope > .cl-toast');
    clearTimeout(timer);
    panel.querySelectorAll('.cl-toast').forEach(node => node.hidden = true);
    el.textContent = text;
    el.hidden = false;
    timer = setTimeout(()=> el.hidden = true,3500);
  }

  function drawShelf() {
    const focus = document.activeElement;
    const onShelf = shelf.contains(focus);
    const onResume = $('.cl-resume').contains(focus);
    const list = matches(filters, records);
    saved.setAttribute('aria-pressed',String(filters.saved));
    saved.querySelector('span').textContent = catalog.filter(isSaved).length || '';
    for (const button of panel.querySelectorAll('[data-category]')) {
      button.setAttribute('aria-pressed',String(+button.dataset.category === filters.category));
    }
    $('[data-count]').textContent = `${list.length} ${list.length === 1 ? 'career' : 'careers'} · ${list.length*12} projects`;
    const active = catalog.filter(b=>count(b,records) && next(b,records)!==-1)
      .sort((a,b)=>records[b.slug].updated - records[a.slug].updated)[0];
    const resume = $('.cl-resume');
    resume.hidden = !active;
    if (active) {
      const n = next(active, records);
      resume.innerHTML = `<span><small>Continue studying</small><strong>${active.title} · Month ${pad(n+1)}</strong> ${escape(active.months[n][0])}</span><a data-book="${active.slug}" href="${pathFor(active,n)}">Resume →</a>`;
    }
    shelf.innerHTML = list.map(b=>{
      const done = count(b,records);
      return `<div class="cl-volume">
        <a href="${pathFor(b)}" data-book="${b.slug}" aria-label="${b.title} · ${done} of 12 months complete">${cover(b,done)}</a>
        <button type="button" data-save="${b.slug}" aria-label="Save ${b.title}" aria-pressed="${isSaved(b)}">${bookmark}</button>
      </div>`;
    }).join('') || `<div class="cl-empty"><h3>${filters.saved && !catalog.some(isSaved) ? 'Your saved shelf is empty' : 'No matching careers'}</h3>
      <p>${filters.saved ? 'Use the bookmark on a cover to keep it here.' : 'Try another skill or clear your filters.'}</p>
      <button type="button" data-reset>Browse all careers</button></div>`;
    if (onShelf || onResume) {
      const key = focus.hasAttribute('data-save') ? 'save' : 'book';
      const replacement = (onResume && !resume.hidden && resume.querySelector('a')) ||
        shelf.querySelector(`[data-${key}="${focus.dataset[key]}"]`);
      (replacement || saved).focus({preventScroll:true});
    }
  }

  function drawProgress() {
    const b = current, done = count(b, records), n = next(b,records), percent = Math.round(done*100/12);
    const save = modal.querySelector('[data-save]');
    save.innerHTML = bookmark + (isSaved(b) ? ' Saved' : ' Save');
    save.setAttribute('aria-pressed',String(isSaved(b)));
    modal.querySelector('.cl-mini').innerHTML = cover(b,done);
    modal.querySelector('.cl-progress').innerHTML = `<span>${done} of 12 months complete</span><strong>${percent}%</strong><progress aria-label="Roadmap completion" max="12" value="${done}"></progress><span class="cl-storage">${escape($('[data-status]').textContent)}</span>`;
    modal.querySelector('.cl-continue').innerHTML = n === -1
      ? '<strong>All 12 projects complete</strong><button type="button" class="cl-dark" data-pass>Get study pass</button>'
      : `<span><small>Next project</small>Month ${pad(n+1)} · ${escape(b.months[n][0])}</span><button type="button" class="cl-dark" data-next="${n}">Continue →</button>`;
    for (const button of modal.querySelectorAll('[data-complete]')) {
      const i = +button.dataset.complete, completed = records[b.slug]?.['m'+i] === true;
      button.setAttribute('aria-pressed',String(completed));
      button.textContent = completed ? '✓ Done · Undo' : 'Mark complete';
      button.closest('details').querySelector('small').textContent = (completed ? '✓ ' : '') + 'Month ' + pad(i+1);
    }
  }

  const change = progressStore((state,label,switched)=>{
    records = state;
    if (switched) {
      if (pass.open) pass.close();
      if (copyBox.open) copyBox.close();
      setHonors(false);
      filters.saved = false;
    }
    $('[data-status]').textContent = label;
    drawShelf();
    if (current) drawProgress();
    card.refresh();
  });

  function openMonth(i, focus) {
    const details = modal.querySelector(`[data-month="${i}"]`);
    if (!details) return;
    for (const other of modal.querySelectorAll('[data-month][open]')) if (other !== details) other.open = false;
    details.open = true;
    if (focus) {
      details.querySelector('summary').focus({preventScroll:true});
      details.scrollIntoView({block:'start'});
    }
  }

  function openBook(book, i) {
    if (current?.slug !== book.slug) {
      current = book;
      modal.innerHTML = roadmap(book);
      drawProgress();
      setHonors(honors);
      if (!modal.open) modal.showModal();
      modal.scrollTop = 0;
      modal.querySelector('[data-close]').focus({preventScroll:true});
    }
    const n = next(book, records);
    openMonth(i ?? (n === -1 ? 0 : n),i != null);
  }

  function route() {
    const [prefix,slug,month] = location.hash.split('/');
    const book = prefix === '#careers' && lookup(slug);
    if (pass.open) pass.close();
    if (copyBox.open) copyBox.close();
    if (book) openBook(book, /^(?:[1-9]|1[0-2])$/.test(month) ? +month-1 : undefined);
    else if (modal.open) dismiss();
  }

  function dismiss() {
    const book = current;
    current = null;
    modal.close();
    const target = shelf.querySelector(`[data-book="${book.slug}"]`) || search;
    if (!panel.hidden) target.focus({preventScroll:true});
  }
  function closeBook() {
    if (history.state?.careerFromShelf) history.back();
    else {
      history.replaceState(history.state,'','#careers');
      dismiss();
    }
  }
  function navigate(book,i) {
    if (current) history.replaceState(history.state,'',pathFor(book,i));
    else history.pushState({careerFromShelf:true},'',pathFor(book,i));
    openBook(book,i);
  }
  async function copy(text, message) {
    try { await navigator.clipboard.writeText(text); notify(message); }
    catch {
      if (!modal.open) return;
      const area = copyBox.querySelector('textarea');
      area.value = text;
      copyBox.showModal();
      area.focus();
      area.select();
    }
  }

  modal.addEventListener('submit',event=>{
    event.preventDefault();
    const date = event.target.querySelector('input').value;
    try {
      const plan = calendar(current,date,shareUrl(current));
      download(new Blob([plan],{type:'text/calendar;charset=utf-8'}),`fynx-${current.slug}.ics`);
    } catch (error) { notify(error.message); }
  });
  modal.addEventListener('cancel',e=>{e.preventDefault(); closeBook();});
  modal.addEventListener('toggle',e=>{
    const row = e.target.closest('[data-month]');
    if (!current || !row?.open || !modal.contains(row)) return;
    const i = +row.dataset.month;
    if (location.hash.split('/').length > 2 || e.target.contains(document.activeElement)) {
      history.replaceState(history.state,'',pathFor(current,i));
    }
  },true);
  for (const dialog of [modal,pass,copyBox]) {
    dialog.addEventListener('click',e=>{
      if(e.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)
        dialog === modal ? closeBook() : dialog.close();
    });
  }
  panel.addEventListener('click',async event=>{
    const el = event.target.closest('button,[data-book]');
    if (!el || event.defaultPrevented) return;
    const d = el.dataset;
    if (d.book) {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const b = lookup(d.book);
      navigate(b,el.closest('.cl-resume') ? next(b,records) : undefined);
    } else if ('category' in d) {
      filters.category = +d.category;
      drawShelf();
    } else if ('saved' in d) {
      filters.saved = !filters.saved;
      drawShelf();
    } else if ('reset' in d) {
      Object.assign(filters,{category:0,saved:false,query:'',sort:'featured'});
      search.value = '';
      sort.value = filters.sort;
      drawShelf();
      search.focus();
    } else if ('pass' in d) {
      card.open(current || lookup(shelf.querySelector('[data-book]')?.dataset.book) || catalog[0]);
    } else if ('close' in d) {
      if (el.closest('dialog') === modal) closeBook();
      else el.closest('dialog').close();
    } else if ('select' in d) {
      const area = copyBox.querySelector('textarea');
      area.focus();
      area.select();
    } else if (d.save || 'complete' in d) {
      const b = d.save ? lookup(d.save) : current;
      const patch = d.save ? {saved:!isSaved(b)} :
        {['m'+d.complete]:records[b.slug]?.['m'+d.complete] !== true,updated:Date.now()};
      try { await change(b,patch); }
      catch (error) { notify(error.message); }
    } else if ('next' in d) {
      navigate(current,+d.next);
    } else if ('link' in d) {
      await copy(shareUrl(current,+d.link),'Month link copied');
    } else if ('prompt' in d) {
      await copy(prompt(current,+d.prompt,honors),honors ? 'Honors prompt copied' : 'Tutor prompt copied');
    } else if ('workbook' in d) {
      download(new Blob([workbook(current,records)],{type:'text/markdown;charset=utf-8'}),`fynx-${current.slug}-workbook.md`);
    }
  });
  panel.addEventListener('change',e=>{
    if (e.target.matches('[data-honors]')) setHonors(e.target.checked);
  });
  search.oninput = () => { filters.query = search.value; drawShelf(); };
  sort.onchange = () => { filters.sort = sort.value; drawShelf(); };
  document.addEventListener('keydown', e=>{
    if (panel.hidden || e.defaultPrevented || e.key !== '/' || e.altKey || e.metaKey || e.ctrlKey ||
        document.querySelector('dialog[open]') || e.target.closest('input,select,textarea,[contenteditable]')) return;
    e.preventDefault();
    search.focus();
    search.select();
  });
  window.addEventListener('hashchange',route);
  route();
}
