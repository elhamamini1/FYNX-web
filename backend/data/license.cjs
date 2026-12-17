'use strict';
// Distribution guard. Every response that leaves FYNX through an external channel
// (Developer API, MCP, downloads) must pass `assertDistributable`. Unknown sources and
// unknown channels are denied by default.
const registry = require('./sources.cjs');

const CHANNELS = ['internal', 'api', 'mcp', 'download'];

class LicenseError extends Error {
  constructor(message, details) { super(message); this.name = 'LicenseError'; this.code = 'license_restricted'; this.details = details; }
}

function decide(sourceId, channel, { series } = {}) {
  if (!CHANNELS.includes(channel)) return { allowed: false, reason: 'Unknown distribution channel.' };
  const source = registry.get(sourceId);
  if (!source) return { allowed: false, reason: 'Source is not in the FYNX Data registry.' };
  // Series-level ownership (FRED): the series owner's terms apply externally.
  if (series && source.series) {
    const entry = source.series[series];
    if (!entry && channel !== 'internal') return { allowed: false, reason: `Series ${series} has not been reviewed.` };
    if (entry && channel !== 'internal') return { allowed: false, reason: entry.external, redirect: entry.owner };
  }
  const allowed = Boolean(source.channels && source.channels[channel]);
  return {
    allowed,
    reason: allowed ? 'Permitted by the source license.' : `${source.name} is licensed as "${source.license.class}" and is not cleared for the ${channel} channel.`,
    licenseClass: source.license.class
  };
}

function assertDistributable(sourceId, channel, opts) {
  const d = decide(sourceId, channel, opts);
  if (!d.allowed) throw new LicenseError(d.reason, { source: sourceId, channel });
  return d;
}

// License block added to external responses so downstream users see the source and terms.
function notice(sourceId) {
  const s = registry.get(sourceId);
  if (!s) return null;
  return { source: s.name, provider: s.provider, license: s.license.class, attribution: s.license.attribution || null, terms: s.license.terms || null };
}

module.exports = { CHANNELS, LicenseError, decide, assertDistributable, notice };
