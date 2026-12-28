// Shared by the quote boundary and calculator. Base units never pass through a float.
export const SOL = 'So11111111111111111111111111111111111111112';
export const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const SLIPPAGE = 50;
export const QUOTE_PATH = '/fn/sol-usdc-quote';
export const DISPLAY_MS = 30_000;

export function units(value, zero = false) {
  return typeof value === 'string' && /^(0|[1-9]\d{0,19})$/.test(value)
    && (zero || value !== '0') && BigInt(value) <= 18446744073709551615n;
}

export function lamports(value) {
  if (typeof value !== 'string' || value.length > 32 || !/^(?:\d+(?:\.\d{1,9})?|\.\d{1,9})$/.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  const amount = BigInt(whole + fraction.padEnd(9, '0')).toString();
  return units(amount) ? amount : null;
}

export function format(value, precision) {
  const s = value.padStart(precision + 1, '0');
  return s.slice(0, -precision) + '.' + s.slice(-precision);
}

export function params(amount) {
  return {inputMint: SOL, outputMint: USDC, amount, slippageBps: SLIPPAGE};
}

export function validParams(data) {
  return data?.inputMint === SOL && data.outputMint === USDC
    && data.slippageBps === SLIPPAGE && units(data.amount);
}

function includedFee(data) {
  const fee = data.fee;
  const expected = fee?.side === 'output' ? USDC : fee?.side === 'input' ? SOL : null;
  if (!expected || fee.mint !== expected || data.feeReady === false || !units(fee.amount, true)
      || !Number.isInteger(fee.feeBps) || fee.feeBps < 0 || fee.feeBps >= 10000
      || (fee.bps != null && fee.bps !== fee.feeBps)
      || (fee.feeBps === 0 && fee.amount !== '0')
      || (expected === SOL && BigInt(fee.amount) >= BigInt(data.amount))) return null;
  return {mint: expected, side: fee.side, amount: fee.amount, feeBps: fee.feeBps};
}

const timestamp = value => Number.isSafeInteger(value) && value > 0 && value <= 8640000000000000;

// Return only fields used by the calculator. Ignore collection addresses, IDs and free text.
// outAmount is already net. The minimum is a tolerance threshold, never another cost.
export function readQuote(body, amount) {
  const d = body?.data;
  if (body?.resource !== 'agent.solQuote' || body.state !== 'available' || d?.submitted !== false
      || !validParams(d) || d.amount !== amount || !units(d.outAmount) || !units(d.minOut)
      || (d.inputDecimals != null && d.inputDecimals !== 9)
      || (d.outputDecimals != null && d.outputDecimals !== 6)
      || !timestamp(body.servedAt) || !['unknown', 'fresh'].includes(body.freshness)
      || (body.observedAt != null && (!timestamp(body.observedAt) || body.observedAt > body.servedAt))) return null;
  // Allow rounding in either direction at the USDC base-unit boundary.
  const scaled = BigInt(d.outAmount) * BigInt(10000 - SLIPPAGE);
  const minimum = BigInt(d.minOut);
  if (minimum < scaled / 10000n || minimum > (scaled + 9999n) / 10000n) return null;
  return {
    resource: body.resource, state: body.state, servedAt: body.servedAt,
    observedAt: body.observedAt ?? null, freshness: body.freshness,
    data: {...params(amount), outAmount: d.outAmount, minOut: d.minOut, submitted: false,
      fee: includedFee(d), networkFeeLamports: units(d.networkFeeLamports) ? d.networkFeeLamports : null}
  };
}
