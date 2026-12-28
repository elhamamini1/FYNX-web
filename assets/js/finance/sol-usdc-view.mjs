import {DISPLAY_MS, format, lamports, params, QUOTE_PATH, readQuote, SLIPPAGE, SOL} from './sol-usdc.mjs';

const time = ms => new Date(ms).toISOString().slice(11, 19) + ' UTC';
const percent = bps => format(String(bps), 2) + '%';

export function mount(section, el) {
  if (section.childElementCount) return;
  const input = el('input', {id: 'sol-amount', type: 'text', inputmode: 'decimal', autocomplete: 'off',
    spellcheck: 'false', value: '1', 'aria-describedby': 'sol-hint sol-status'});
  const submit = el('button', {type: 'submit', class: 'primary'}, 'Get estimate');
  const status = el('p', {id: 'sol-status', role: 'status', 'aria-atomic': 'true'});
  const output = el('div', {class: 'sol-output', 'aria-live': 'polite', 'aria-atomic': 'true'});
  const source = el('span');
  const label = (name, value) => el('div', null, el('dt', null, name), el('dd', null, value));
  const form = el('form', {novalidate: true},
    el('label', {for: input.id}, 'Amount in SOL'),
    el('div', {class: 'sol-input'}, input, el('span', {'aria-hidden': 'true'}, 'SOL')),
    el('p', {id: 'sol-hint'}, 'Up to 9 decimal places'),
    submit, status,
    el('p', {class: 'sol-private'}, 'Bitpont receives only the amount and quote settings. No wallet or trade.'));
  section.append(
    el('div', {class: 'sol-head'}, el('h2', {id: 'sol-title'}, 'SOL to USDC'),
      el('span', null, percent(SLIPPAGE) + ' slippage tolerance')),
    el('p', {class: 'sol-intro'}, 'One-way estimate on Solana. Broker costs and per-side trading fees stay separate.'),
    el('div', {class: 'sol-grid'}, form, output),
    el('div', {class: 'sol-source'}, el('strong', null, 'Bitpont via Jupiter'), source));

  let active, expiry, cooldown, retryAt = 0;
  function empty() {
    output.replaceChildren(
      el('strong', null, 'Estimated USDC'),
      el('p', null, 'Request a quote to see the estimated amount, minimum and included interface fee.'),
      el('p', null, 'Quotes expire. Network fees and account rent are separate.'));
    output.classList.add('sol-empty');
    source.textContent = '';
  }

  function buttonState() {
    clearTimeout(cooldown);
    const wait = Math.ceil((retryAt - Date.now()) / 1000);
    submit.disabled = Boolean(active) || wait > 0;
    if (wait > 0) {
      submit.textContent = 'Retry in ' + wait + 's';
      cooldown = setTimeout(buttonState, 1000);
    } else {
      submit.textContent = active ? 'Getting estimate…' : status.textContent && !input.hasAttribute('aria-invalid')
        ? 'Try again' : source.textContent ? 'Refresh estimate' : 'Get estimate';
    }
  }

  function reset(message = '') {
    active?.abort();
    active = null;
    clearTimeout(expiry);
    input.removeAttribute('aria-invalid');
    status.textContent = message;
    empty();
    buttonState();
  }

  function show({data, servedAt, observedAt}) {
    const fee = data.fee;
    const onInput = fee?.mint === SOL;
    const amount = format(data.outAmount, 6);
    const breakdown = fee ? el('span', null, 'Interface fee included', el('small', null, fee.side + ' · ' + percent(fee.feeBps) + ' (' + fee.feeBps + ' bps)')) : 'Interface fee';
    output.classList.remove('sol-empty');
    output.replaceChildren(
      el('div', {class: 'sol-caption'}, 'Estimated output for ' + format(data.amount, 9) + ' SOL'),
      el('div', {class: 'sol-total'}, amount, el('span', null, 'USDC')),
      el('dl', null,
        label('Estimated minimum', format(data.minOut, 6) + ' USDC'),
        label(breakdown,
          fee ? format(fee.amount, onInput ? 9 : 6) + (onInput ? ' SOL' : ' USDC') : 'Unavailable')),
      el('p', {class: 'sol-cost'}, data.networkFeeLamports
        ? 'Network fee ' + format(data.networkFeeLamports, 9) + ' SOL. ' : 'Network fee unavailable. ',
        'Account rent unavailable. Total wallet cost is incomplete.'),
      el('p', null, 'Both estimates can change before the quote expires.'));
    source.textContent = 'Response time ' + time(servedAt) + ' · ' +
      (observedAt == null ? 'Source time unavailable' : 'Source time ' + time(observedAt));
  }

  input.addEventListener('input', () => reset());
  section.parentElement.addEventListener('fynx:scenario-open', () => reset());
  window.addEventListener('pagehide', () => reset());
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (active || Date.now() < retryAt) return;
    reset();
    const amount = lamports(input.value.trim());
    if (!amount) {
      input.setAttribute('aria-invalid', 'true');
      status.textContent = /^\d{11,}(?:\.\d{1,9})?$/.test(input.value.trim())
        ? 'The largest supported amount is 18446744073.709551615 SOL.'
        : 'Enter an amount above zero with up to 9 decimal places, such as 0.01.';
      input.focus();
      return;
    }
    if (!navigator.onLine) return reset('You’re offline. Reconnect to request a quote.');
    const controller = active = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9500);
    buttonState();
    try {
      const response = await fetch(QUOTE_PATH, {
        method: 'POST', mode: 'same-origin', credentials: 'omit', referrerPolicy: 'strict-origin',
        cache: 'no-store', redirect: 'error', signal: controller.signal,
        headers: {'Content-Type': 'application/json', Accept: 'application/json'},
        body: JSON.stringify(params(amount))
      });
      if (active !== controller) return;
      if (response.status === 429 || (response.status === 503 && response.headers.has('Retry-After'))) {
        retryAt = Date.now() + (Number(response.headers.get('Retry-After')) || 60) * 1000;
        return reset(response.status === 429 ? 'Quote limit reached. Wait before trying again.'
          : 'The quote service is temporarily unavailable. Wait before trying again.');
      }
      if (response.status === 504) return reset('The quote took too long. Try again.');
      if (!response.ok) throw Error();
      const quote = readQuote(await response.json(), amount);
      if (active !== controller || lamports(input.value.trim()) !== amount) return;
      if (!quote) throw Error();
      const age = Math.max(0, Date.now() - quote.servedAt);
      if (age >= DISPLAY_MS) return reset('This estimate expired. Request a new quote.');
      show(quote);
      expiry = setTimeout(() => reset('Estimate cleared after 30 seconds. Request a new quote.'), DISPLAY_MS - age);
    } catch {
      if (active === controller) reset(controller.signal.aborted ? 'The quote took too long. Try again.'
        : 'No verified estimate is available for this amount. Check your connection or try again.');
    } finally {
      clearTimeout(timeout);
      if (active === controller) {
        active = null;
        buttonState();
      }
    }
  });
  empty();
}
