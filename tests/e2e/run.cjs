// npm run test:e2e — build first (npm run build). Needs Playwright with Chromium.
const { execFileSync } = require('child_process');
const fs = require('fs'); const path = require('path');
let failed = 0;
for (const f of fs.readdirSync(__dirname).filter(f => /^\d+-.*\.cjs$/.test(f)).sort((a, b) => parseInt(a) - parseInt(b))) {
  console.log('\n== ' + f);
  try { process.stdout.write(execFileSync('node', [path.join(__dirname, f)], { encoding: 'utf8', timeout: 300000 })); }
  catch (e) { failed++; process.stdout.write((e.stdout || '') + (e.stderr || '')); }
}
console.log(failed ? '\n' + failed + ' file(s) failed' : '\nAll e2e files passed');
process.exit(failed ? 1 : 0);
