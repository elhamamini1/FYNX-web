const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const html = fs.readFileSync(path.join(__dirname, "../tools/pip.html"), "utf8");
const source = html.match(/    function shareText\(\)\{[\s\S]*?\n    \}/);
assert.ok(source, "the page must define the share formatter");
const render = new Function("el", "pairEl", "acctEl", "rateStatus", source[0] + "\nreturn shareText();");
const field = textContent => ({ textContent });
const row = (label, distance, value) => ({ cells: [label, distance, value].map(field), classList: { contains: () => label.includes("(yours)") } });
const el = {
  price: { value: " 0.0067 " }, lots: { value: " 0.2 " },
  resultsBox: { style: { display: "flex" } },
  pipSizeOut: field("0.01"), perLotOut: field("6.70 USD"), yourOut: field("1.34 USD"),
  moveBody: { rows: [row("1 pip", "0.01", "1.34"), row("25 pips (yours)", "0.25", "33.50"), row("100 pips", "1.00", "134.00")] },
  riskOut: { hidden: false, querySelectorAll: () => [field("Example risk: 100 USD")] }
};
const pairEl = { value: "USD/JPY" }, acctEl = { value: "USD" };
const rateStatus = field("ECB daily reference rate via Frankfurter, observed 2026-12-11: 1 JPY = 0.0067 USD. Not a live price; use your broker’s rate for exact figures.");
let result = render(el, pairEl, acctEl, rateStatus);
for (const expected of [
  "Selected pair: USD/JPY", "Account currency: USD", "Quote-to-account rate: 0.0067", "Lots: 0.2",
  "Rate source: " + rateStatus.textContent,
  "Pip size: 0.01", "Pip value (per 1.00 lot): 6.70 USD", "Pip value (your lots): 1.34 USD",
  "1 pip | Price distance: 0.01 | Value: 1.34 USD",
  "25 pips (yours) | Price distance: 0.25 | Value: 33.50 USD",
  "100 pips | Price distance: 1.00 | Value: 134.00 USD",
  "Example risk: 100 USD", "standard lot = 100,000 base units", "spread, commission and slippage are not included"
]) assert.ok(result.includes(expected), expected);
pairEl.value = "custom";
acctEl.value = "JPY";
rateStatus.textContent = "Manual rate: you entered it, FYNX did not fetch it.";
el.riskOut.hidden = true;
result = render(el, pairEl, acctEl, rateStatus);
assert.ok(result.includes("Selected pair: Other / unspecified"));
assert.ok(result.includes("Account currency: JPY"));
assert.ok(result.includes("Value: 134.00 JPY"));
assert.ok(!result.includes("Example risk"));
assert.ok(result.includes("Rate source: " + rateStatus.textContent));
assert.ok(!result.includes("2026-12-11"));
pairEl.value = "EUR/USD";
acctEl.value = "USD";
el.price.value = "1";
rateStatus.textContent = "Same currency: USD quote, USD account. Rate is exactly 1.";
result = render(el, pairEl, acctEl, rateStatus);
assert.ok(result.includes("Rate source: " + rateStatus.textContent));
el.resultsBox.style.display = "none";
el.price.value = "";
result = render(el, pairEl, acctEl, rateStatus);
assert.ok(result.includes("Quote-to-account rate: —"));
assert.ok(result.includes("No result yet"));
assert.ok(!result.includes("Modeled price moves"));
assert.ok(!result.includes("134.00"));
assert.ok(!result.includes("Rate source:"));
assert.ok(!result.includes(rateStatus.textContent));
console.log("Pip share text regression passed");
