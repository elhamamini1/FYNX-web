/* Public market tape and demo launcher, using closing bids on shared UTC dates.
   No account state, billable services, subscriber feeds or portfolio storage. */
const names = {
  SPX500:'S&P 500', NAS100:'Nasdaq 100', US30:'Dow Jones', BTCUSD:'Bitcoin', ETHUSD:'Ether',
  XAUUSD:'Gold', XAGUSD:'Silver', EURUSD:'Euro / Dollar', GBPUSD:'Pound / Dollar', USDJPY:'Dollar / Yen',
  AUDUSD:'Aussie / Dollar', NZDUSD:'Kiwi / Dollar', USDCHF:'Dollar / Franc', USDCAD:'Dollar / CAD',
  EURJPY:'Euro / Yen', GBPJPY:'Pound / Yen', EURGBP:'Euro / Pound'
};
const symbols = Object.keys(names);
const tone = n => n < 0 ? 'neg' : n > 0 ? 'pos' : '';
const percent = n => (n > 0 ? '+' : '') + n.toFixed(2) + '%';
const move = (a,b) => 100 * (a / b - 1);
const price = n => {
  const digits = n < 3 ? 5 : n < 200 ? 3 : 2;
  return n.toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits});
};
const day = (date, year = true) => new Date(date).toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:year?'numeric':undefined});
const initial = data => data.dates.length - 2;
function spark(values) {
  const low = Math.min(...values), height = Math.max(...values) - low || 1;
  const points = values.map((n,i) => i*2+','+(18-16*(n-low)/height).toFixed(1)).join(' ');
  return `<svg aria-hidden="true" viewBox="0 0 ${2*(values.length-1)} 20" preserveAspectRatio="none"><polyline points="${points}" stroke="currentColor" fill="none" stroke-width="1.3" vector-effect="non-scaling-stroke"/></svg>`;
}

export function tape(host, data, begin) {
  const index = initial(data);
  host.querySelector('[data-asof]').textContent = 'Sample replay · ' + day(data.dates[index]);
  const strip = host.querySelector('[data-tape]');
  for (const symbol of ['SPX500','NAS100','XAUUSD','BTCUSD','EURUSD','USDJPY','US30','ETHUSD','GBPUSD']) {
    const values = data.prices[symbol], change = move(values[index],values[index-1]);
    const button = document.createElement('button');
    button.title = 'Try the demo with ' + names[symbol];
    button.innerHTML = `<b>${symbol}</b><span>${price(values[index])}</span><span class="${tone(change)}">${percent(change)}</span><span class="${tone(change)}">${spark(values.slice(index-21,index+1))}</span>`;
    button.onclick = () => begin(symbol);
    strip.append(button);
  }
}

// A separate document lets the real Terminal styles, element IDs and keyboard
// shortcuts run unmodified. Closing the cover also destroys the frame.
export async function prepareDesk(dialog,data) {
  if (!/^\/assets\/js\/terminal-demo-view-[a-f0-9]{16}\.js$/.test(data.view)) throw Error('Missing demo view');
  const frame = document.createElement('iframe');
  frame.title = 'FYNX Terminal · Demo';
  frame.allowFullscreen = true;
  const styles = [...document.querySelectorAll('link[rel=stylesheet]')]
    .filter(n=>/fonts\.googleapis\.com|\/assets\/(?:site-design|funded-system|css\/terminal-(?:all|phone|black|topbar|fullscreen|prodesk|trader|course|demo))\.css/.test(n.href));
  const model = document.querySelector('script[src^="/assets/js/macro-desk/model.js"]');
  const ready = new Promise((resolve,reject) => {
    frame.onload = () => frame.contentWindow.mountDemo ? resolve() : reject(Error('Terminal unavailable'));
    frame.onerror = reject;
  });
  frame.srcdoc = `<!doctype html><html lang="en" data-theme="dark"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    ${styles.map(n=>n.outerHTML).join('')}
    </head><body class="fx-terminal fx-demo" data-fynx-layout="standalone">
    <script src="${model.src}"></script><script src="${data.view}"></script></body></html>`;
  let timer;
  const deadline = new Promise((_,reject) => {
    timer = setTimeout(()=>reject(Error('Demo load timed out')),18000);
  });
  dialog.replaceChildren(frame);
  try {
    const [ranges] = await Promise.all([
      fetch('/assets/data/terminal-ranges.json',{credentials:'omit',signal:AbortSignal.timeout(15000)}).then(r=>{
        if (!r.ok) throw Error('Ranges unavailable');
        return r.json();
      }), Promise.race([ready,deadline])
    ]);
    return actions => frame.contentWindow.mountDemo({...data,ranges,names,index:initial(data)},{
      exit:()=>dialog.close(),upgrade:()=>actions.plans('pro')
    });
  } catch(error) { frame.remove(); throw error; } finally { clearTimeout(timer); }
}
