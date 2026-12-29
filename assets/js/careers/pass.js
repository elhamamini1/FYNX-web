import {catalog, count, pad} from './catalog.js?v=20261228-1';

export function download(blob, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

// The preview and the exported PNG use the same canvas. No member identifiers,
// form values or other private information are placed in share links.
function passCode(book,name) {
  // A decorative, repeatable reference printed on the pass, never an account key.
  let code = 0;
  for (const ch of name.toUpperCase()) code = (code*31 + ch.codePointAt(0)) % 1679616;
  return '27-' + pad(book.number) + '-' + code.toString(36).padStart(4,'0').toUpperCase();
}

function paint(canvas, book, name, completed, honors) {
  const ctx = canvas.getContext('2d');
  const ink = '#17251e', paper = '#fcf9ef';
  function box(x,y,w,h,color) { ctx.fillStyle = color; ctx.fillRect(x,y,w,h); }
  function line(text, x, y, font, color=ink, max=1010) {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.fillText(text,x,y,max);
  }
  box(0,0,1200,720,paper);
  box(0,0,1200,134,book.color);
  line('FYNX',55,91,'bold 72px Arial',paper);
  line('LEARN    /    STUDY PASS',290,85,'bold 34px monospace',paper);
  line('2027',1004,88,'bold 49px Georgia',paper);
  line('INDEPENDENT STUDY     /     '+book.category.toUpperCase(),56,215,'bold 30px monospace');
  line(book.title,52,320,'bold 86px Georgia',ink,1090);
  line(name || 'Your name',55,407,'50px Arial',name ? ink : '#74746f',1080);
  for (let i=0;i<12;i++) box(58+i*91,480,81,14,i < completed ? book.color : '#dbd9d0');
  line(`${completed} / 12 PROJECTS     ·     ${honors ? 'HONORS' : 'STANDARD'} MODE`,56,553,'bold 32px monospace');
  box(56,599,1088,2,'#bdbcb5');
  line('Self-study only  /  No academic credit or identity verification',56,663,'26px Arial');
  line(passCode(book,name),932,663,'bold 30px monospace');
  canvas.setAttribute('aria-label',`FYNX Learn study pass for ${name || 'your name'}, ${book.title}, ${completed} of 12 projects, ${honors ? 'Honors' : 'Standard'} mode`);
}

export function studyPass(dialog, {read, setHonors, openBook, shareUrl}) {
  dialog.innerHTML = `
    <div class="cl-bar"><strong id="cl-pass-title">Your study pass</strong><button type="button" data-close>Close ×</button></div>
    <div class="cl-pass-body">
      <p>A personal record of your self-study. Your name stays on this page and in your downloaded image.</p>
      <label>Find a career <input type="search" placeholder="Filter 50 careers" autocomplete="off"></label>
      <label>Career <select data-track>${catalog.slice().sort((a,b)=>a.title.localeCompare(b.title,'en')).map(b=>`<option value="${b.slug}">${b.title}</option>`).join('')}</select></label>
      <label>Name or handle <input type="text" maxlength="40" autocomplete="off" placeholder="How you want to appear" required></label>
      <label class="cl-check"><input type="checkbox"> Honors mode</label>
      <canvas role="img" width="1200" height="720"></canvas>
      <div class="cl-actions">
        <button type="button" class="cl-dark" data-download>Download PNG</button>
        <a class="cl-btn" href="#" target="_blank" rel="noopener noreferrer">Share track on X ↗</a>
        <button type="button" data-open>Open roadmap</button>
      </div>
      <p>Sharing opens an X draft with the career and roadmap link only.</p>
      <p role="status"></p>
    </div>`;
  const find = sel => dialog.querySelector(sel);
  const select = find('select'), input = find('[type=text]'), canvas = find('canvas'), check = find('[type=checkbox]');
  const selected = () => catalog.find(b=>b.slug===select.value);
  const filter = find('[type=search]');
  const options = [...select.options];
  filter.oninput = () => {
    const previous = select.value;
    const list = options.filter(option=>option.textContent.toLowerCase().includes(filter.value.trim().toLowerCase()));
    select.replaceChildren(...list);
    if (list.some(o=>o.value === previous)) select.value = previous;
    const empty = !list.length;
    select.disabled = empty;
    for (const node of dialog.querySelectorAll('canvas,.cl-actions')) node.hidden = empty;
    find('[role=status]').textContent = empty ? 'No matching careers. Try a shorter search.' : '';
    update();
  };
  function update() {
    const book = selected();
    if (!book) return;
    const {records,honors} = read();
    check.checked = honors;
    paint(canvas, book, input.value.trim(), count(book,records), honors);
    find('a').href = 'https://x.com/intent/tweet?' + new URLSearchParams({text:`I’m studying ${book.title} with FYNX Learn.`, url:shareUrl(book)});
  }
  input.oninput = () => { input.setCustomValidity(''); update(); };
  select.onchange = update;
  check.onchange = () => { setHonors(check.checked); update(); };
  find('[data-close]').onclick = () => dialog.close();
  find('[data-open]').onclick = () => { dialog.close(); openBook(selected()); };
  find('[data-download]').onclick = () => {
    if (!input.value.trim()) { input.setCustomValidity('Add a name or handle to download.'); input.reportValidity(); return; }
    const book = selected();
    canvas.toBlob(blob => {
      if (blob) download(blob,`fynx-learn-${book.slug}-2027.png`);
      else find('[role=status]').textContent = 'Unable to export this image. Try another browser.';
    },'image/png');
  };
  dialog.addEventListener('close', () => {
    input.value = '';
    input.setCustomValidity('');
    canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);
  });
  return {
    open(book) {
      filter.value = '';
      filter.oninput();
      select.value = book.slug;
      update();
      dialog.showModal();
      dialog.scrollTop = 0;
    },
    refresh() { if (dialog.open) update(); }
  };
}
