// Step 17: run the collector with the new scam checks on the boards that send full postings
// (Lever, Ashby, Workable) and save its log, to see how many listings the checks leave out.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const t0 = Date.now();
const run = (only) => new Promise((resolve) => {
  const p = spawn('node', ['collector/collect.mjs', '--only', only, '--out', `/tmp/t-${only}`, '--minutes', '40']);
  let log = '';
  p.stdout.on('data', (d) => (log += d)); p.stderr.on('data', (d) => (log += d));
  p.on('close', () => resolve(`### ${only} (${((Date.now() - t0) / 60000).toFixed(1)} min)\n${log.split('\n').filter((l) => /Scam|Not jobs|Done|rror/.test(l)).join('\n')}`));
});
const logs = await Promise.all([run('lever,ashby'), run('workable')]);
writeFileSync('probe/out/scam-run.txt', logs.join('\n\n') + '\n');
