// npm run test:e2e — build first (npm run build). Needs Playwright with Chromium.
// Every file runs in both styles; one with a version in classic/ uses that for Classic.
// Just some: npm run test:e2e -- still 8 51   (a style, and the files' numbers). JOBS sets how many run at once.
const { execFile } = require('child_process');
const fs = require('fs'); const path = require('path');
const args = process.argv.slice(2), nums = args.filter(a => /^\d+$/.test(a)), styles = ['still', 'classic'].filter(s => !args.some(a => /^(still|classic)$/.test(a)) || args.includes(s));
const files = fs.readdirSync(__dirname).filter(f => /^\d+-.*\.cjs$/.test(f) && (!nums.length || nums.includes(f.split('-')[0]))).sort((a, b) => parseInt(a) - parseInt(b));
const jobs = [].concat(...styles.map(s => files.map(f => ({ s, f, at: s === 'classic' && fs.existsSync(path.join(__dirname, 'classic', f)) ? path.join(__dirname, 'classic', f) : path.join(__dirname, f) }))));
const failed = []; let passed = 0;
const one = (j) => new Promise(done => execFile('node', [j.at], { encoding: 'utf8', timeout: 300000, maxBuffer: 1 << 26, env: { ...process.env, STYLE: j.s } }, (e, out, err) => {
  passed += (out.match(/^PASS /gm) || []).length;
  console.log('\n== ' + j.s + ' · ' + j.f + '\n' + out + (e ? err : '')); if (e) failed.push(j.s + ' · ' + j.f + '\n' + (out.match(/^FAIL .*$/gm) || ['  ' + String(err || e).split('\n').slice(0, 3).join('\n  ')]).join('\n')); done();
}));
(async () => {
  const next = async () => { while (jobs.length) await one(jobs.shift()); };
  await Promise.all(Array.from({ length: +process.env.JOBS || 4 }, next));
  console.log('\n' + passed + ' checks passed. ' + (failed.length ? failed.length + ' file(s) failed:\n' + failed.join('\n') : 'All e2e files passed'));
  process.exit(failed.length ? 1 : 0);
})();
