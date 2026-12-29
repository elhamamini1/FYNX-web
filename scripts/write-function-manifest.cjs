'use strict';

const fs = require('node:fs');
const path = require('node:path');
const backend = require('../backend/package.json');
const lock = require('../backend/package-lock.json');

// Narrow Firebase bundles still need the audited versions, including nested
// dependencies. Follow npm's nearest node_modules lookup in the v3 lockfile.
function writeFunctionManifest(dir, name, main, required) {
  if (lock.lockfileVersion !== 3) throw Error('Review the backend lockfile format before packaging.');
  const dependencies = Object.fromEntries(required.map(key => {
    const version = backend.dependencies[key];
    if (!version || version !== lock.packages[''].dependencies[key]) throw Error('Backend lock mismatch for ' + key);
    return [key, version];
  }));
  const {engines, overrides} = backend;
  const manifest = {name, private: true, main, engines, dependencies, overrides};
  const packages = {'': {name, engines, dependencies}};
  function include(parent, info) {
    const children = {...info.dependencies, ...info.optionalDependencies, ...info.peerDependencies};
    for (const key of Object.keys(children)) {
      let ancestor = parent;
      const modulePath = 'node_modules/' + key;
      while (ancestor && !lock.packages[ancestor + modulePath]) {
        ancestor = ancestor.slice(0, ancestor.lastIndexOf('node_modules/'));
      }
      const location = ancestor + modulePath;
      const record = lock.packages[location];
      if (!record && (info.optionalDependencies?.[key] || info.peerDependenciesMeta?.[key]?.optional)) continue;
      if (!record || record.link) throw Error('Expected a locked backend package for ' + key);
      if (packages[location]) continue;
      packages[location] = record;
      include(location + '/', record);
    }
  }
  include('', packages['']);
  const write = (file, value) => fs.writeFileSync(path.join(dir, file), JSON.stringify(value, null, 2) + '\n');
  write('package.json', manifest);
  write('package-lock.json', {name, lockfileVersion: 3, requires: true, packages});
}

module.exports = writeFunctionManifest;
