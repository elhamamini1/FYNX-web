'use strict';
// Browser entry for the calculation routes. It mirrors statelessRoute() and the response
// shape in backend/developer-api.cjs. No key, network request or stored data is involved.
const engine = require('../../backend/developer-engine.cjs');
const {indicator, portfolio, INDICATORS, PORTFOLIO} = require('../../backend/developer-analytics.cjs');
const {markets, MARKETS} = require('../../backend/developer-markets.cjs');
const {finance, FINANCE} = require('../../backend/developer-finance.cjs');
const {options, OPTIONS} = require('../../backend/developer-options.cjs');
const {trader, ENDPOINTS} = require('../../backend/developer-trader.cjs');
const org = require('../../backend/enterprise-core.cjs');

const RISK = ['position-size', 'risk-reward', 'pip-value', 'margin', 'break-even', 'atr-stop'];
const GROUPS = {
  risk: [RISK, engine.risk], indicators: [INDICATORS, indicator], portfolio: [PORTFOLIO, portfolio],
  markets: [MARKETS, markets], finance: [FINANCE, finance], options: [OPTIONS, options],
  ...Object.fromEntries(Object.entries(ENDPOINTS).map(([group, names]) => [group, [names, (name, input) => trader(group, name, input)]]))
};
const routes = Object.entries(GROUPS).flatMap(([group, [names]]) => names.map(name => group + '/' + name));

function run(route, input) {
  const failure = (status, code, message) => ({status, error: {code, message}});
  if (!routes.includes(route)) return failure(404, 'not_found', 'Endpoint not found.');
  if (!input || typeof input !== 'object' || Array.isArray(input) || new TextEncoder().encode(JSON.stringify(input)).length > 20000) {
    return failure(400, 'invalid_request', 'Send a JSON body under 20KB.');
  }
  const [group, name] = route.split('/');
  try {
    return {status: 200, result: GROUPS[group][1](name, input)};
  } catch (error) {
    if (error instanceof engine.InputError) return failure(422, error.code, error.message);
    return failure(500, 'internal', 'Temporary service error.');
  }
}
module.exports = {
  run, routes,
  rules: {rules: engine.rules, account: engine.account, event: engine.event},
  org: {
    ROLES: org.ROLES, ROLE_LABELS: org.ROLE_LABELS, LIMITS: org.LIMITS, can: org.can, canManage: org.canManage,
    assignableRoles: org.assignableRoles, allocation: org.allocation, auditEntry: org.auditEntry
  }
};
