'use strict';
const { spawnSync } = require('child_process');
const path = require('path');
let fail = 0;
['unit.test.js', 'api.test.js'].forEach((f) => {
  console.log('\n== ' + f);
  const r = spawnSync(process.execPath, [path.join(__dirname, f)], { stdio: 'inherit' });
  if (r.status !== 0) { fail++; }
});
process.exit(fail ? 1 : 0);
