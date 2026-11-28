'use strict';
// Runs every test file in this folder, several at once; exit code 1 if any fails.
// TEST_JOBS=1 runs them one after another (default: 3/4 of the logical cores, at most 12, the fastest on a 16-thread PC; each test loads the whole game engine).
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

// the long ones start first, so the run does not end with one of them going on alone (a name missing here only costs a little time)
const SLOW = ['phase6-promotion', 'late-switch', 'u64-pool', 'u64-switch', 'u64-club', 'btier-reserve', 'phase11-regression', 'phase4b-season', 'late-offers', 'ux-swiss-engine', 'ux-series-length',
  'phase3-engine', 'ux-majors', 'late-bids', 'academy-part4', 'late-fair'].map((x) => x + '.test.js');
const rank = (f) => (SLOW.indexOf(f) + 1 || SLOW.length + 1);
const files = fs.readdirSync(__dirname).filter((x) => x.endsWith('.test.js')).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
const jobs = Math.max(1, Number(process.env.TEST_JOBS) || Math.min(12, Math.floor(os.cpus().length * 0.75)));
const started = Date.now();
let failed = 0;

const run = (f) => new Promise((resolve) => {
  const t0 = Date.now();
  let out = '';
  const child = spawn(process.execPath, [path.join(__dirname, f)]);
  for (const stream of [child.stdout, child.stderr]) stream.setEncoding('utf8').on('data', (d) => { out = (out + d).slice(-20000); });
  child.on('error', (e) => { out += e.stack; });
  child.on('close', (code) => {
    const ok = code === 0;
    if (!ok) failed++;
    console.log((ok ? 'PASS ' : 'FAIL ') + f + ' (' + ((Date.now() - t0) / 1000).toFixed(1) + 's)');
    if (!ok) console.log(out.split('\n').filter((l) => !/^\s+at /.test(l)).slice(-12).join('\n'));
    resolve();
  });
});

let next = 0;
const worker = async () => { while (next < files.length) await run(files[next++]); };
Promise.all(Array.from({ length: jobs }, worker)).then(() => {
  console.log(files.length + ' files in ' + ((Date.now() - started) / 1000).toFixed(0) + 's (' + jobs + ' at once)');
  console.log(failed ? failed + ' test file(s) failed' : 'all test files passed');
  process.exit(failed ? 1 : 0);
});
