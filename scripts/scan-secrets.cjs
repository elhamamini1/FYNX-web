'use strict';
const {spawnSync, execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const {existsSync} = require('node:fs');

// Only the reviewed public Firebase identifiers and reCAPTCHA site keys. A
// different value, even in the same file, needs a fresh review.
const publicIds = new Map([
  ['gcp-api-key', new Set([
    '2187361277cd893d25c395c8934a7a9c1684660b97dd16a42485c36f3660ef46',
    '8a6abc53be62d878529a959164ae7476091c714c33f2822df55f9dc40e60fd08'
  ])],
  ['generic-api-key', new Set([
    '81086d8447d0c98631347658caa6e26b27547f1e121eb3d178c0c56ea71c1a4d',
    'a7a75d015b2b9511c5f63c56c38cde5b87a58b9363d23624110004f9404bb8d2'
  ])]
]);
const labels = new Set([
  'THEME_KEY', 'endingEquityP10', 'markets/filings', 'boundary-20260921',
  '20261114-consistency-2', 'fynx.careers.guest.v1', 'fynx-newsletters-v1',
  'fynx.hpi.private.v1', 'fynx_market_intelligence_v3_', 'fynx-sector-rotation-v1',
  'fynx-volatility-regime-v1', 'fynx-yield-curve-move-v1', 'fynx_intel_saved_v1',
  'fynx_forex_presets_v1', 'fynx_trader_journal_v1'
]);
function reviewed({RuleID, Secret, File, Match}, satelliteFingerprint) {
  if (publicIds.get(RuleID)?.has(createHash('sha256').update(Secret).digest('hex'))) return true;
  if (RuleID !== 'generic-api-key') return false;
  // Only the expected, intentionally public map identifier in the generated
  // style URL may pass. Other credentials or copies elsewhere still fail.
  if (satelliteFingerprint && File === 'dist/assets/config/satellite.json' &&
      createHash('sha256').update(Secret).digest('hex') === satelliteFingerprint) return true;
  if (labels.has(Secret)) return true;
  // Legacy market-hours preference constant and one retired article map ID.
  if (File === 'tools/market-hours.html' && createHash('sha256').update(Secret).digest('hex') ===
      '8d5b8fa79a0901f88fd19dc466420380463143a815a0fc7d2b2b7679bde688fe') return true;
  if (File === 'intelligence/data/map.json' && createHash('sha256').update(Secret).digest('hex') ===
      '6b6d324713ccb21b8869c6d6a8940152a90ea5dfe40301543909e93cf33acb10') return true;
  // Old intelligence JSON joins an article slug ending in a short ID to a second slug.
  return /^(?:dist\/)?intelligence\/data\/(?:articles|map)\.json$/.test(File) &&
    /^[a-z0-9-]+-[a-f0-9]{6,8}","[a-z0-9-]+"$/.test(Match) && /^[a-z0-9-]+-[a-f0-9]{6,8}$/.test(Secret);
}
function privateFile(file) {
  if (['.env.example','.env.quant.example','scripts/membership-public.pem'].includes(file)) return false;
  return /(?:^|\/)(?:\.env(?:\..*)?|\.npmrc|\.netrc|credentials\.json|service[-_]?account[^/]*\.json|[^/]*firebase-adminsdk[^/]*\.json|id_(?:rsa|ed25519))$|\.(?:key|p12|pfx|pem|jks|sqlite3?)$/i.test(file);
}
function scan(mode) {
  const args = {
    history: ['git', '--log-opts=HEAD --full-history --diff-merges=first-parent', '.'],
    changes: ['git', '--log-opts=-1 HEAD --diff-merges=first-parent', '.'],
    release: ['dir', 'dist']
  }[mode];
  if (!Array.isArray(args) || (mode === 'release' && !existsSync('dist/index.html'))) throw Error('Invalid scan mode or missing release');
  const files = execFileSync('git', ['ls-files','-z'], {encoding:'utf8'}).split('\0').filter(privateFile);
  // The report travels through a private pipe and never enters a log, file or artifact.
  const result = spawnSync('gitleaks', [...args, '--no-banner', '--no-color', '--ignore-gitleaks-allow',
    '--report-format=json', '--report-path=-', '--exit-code=17'], {maxBuffer:64*1024*1024});
  if (![0,17].includes(result.status)) throw Error('Gitleaks did not complete');
  const findings = JSON.parse(result.stdout.toString());
  if (!Array.isArray(findings) || (result.status === 17 && !findings.length)) throw Error('Invalid scan report');
  const fingerprint = mode === 'release' ? process.env.SATELLITE_BROWSER_KEY_SHA256 : undefined;
  if (fingerprint) {
    const config = JSON.parse(require('node:fs').readFileSync('dist/assets/config/satellite.json','utf8'));
    const key = /^https:\/\/api\.maptiler\.com\/maps\/satellite\/style\.json\?key=([A-Za-z0-9_-]{8,128})$/.exec(config.style)?.[1];
    if (!key || Object.keys(config).length !== 2 || config.provider !== 'maptiler' ||
        createHash('sha256').update(key).digest('hex') !== fingerprint) throw Error('Unexpected map configuration');
  }
  const unknown = findings.filter(item => !reviewed(item, fingerprint));
  console.log(mode, 'scan checked', findings.length, 'matches;', unknown.length, 'need review;', files.length, 'private files tracked.');
  for (const file of files) console.error('Private filename:', JSON.stringify(file));
  for (const item of unknown.slice(0,30)) console.error(item.RuleID, JSON.stringify(item.File), item.StartLine);
  if (files.length || unknown.length) process.exitCode = 1;
}
if (require.main === module) {
  try { scan(process.argv[2]); }
  catch { console.error('Secret scan failed to complete. Check Gitleaks, Git history and the requested mode.'); process.exitCode=2; }
}
module.exports = {reviewed, privateFile};
