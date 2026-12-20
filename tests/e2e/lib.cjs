// Test harness: runs the built app (dist/) in headless Chromium, signed in,
// against an in-memory stand-in for Supabase (fake.js) seeded by seed.js.
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..', '..'); const NM = path.join(ROOT, 'node_modules') + '/'; const DIST = path.join(ROOT, 'dist') + '/';
const SHOTS = path.join(ROOT, 'tests', 'e2e', 'shots'); fs.mkdirSync(SHOTS, { recursive: true });
exports.open = async function (opts = {}) {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 1 });
  // The seed's day (seed.js) is 19 Dec 2026: the page's clock starts there at 4 pm (no meal open) and runs on,
  // so tests written against it don't drift with the real date.
  if (!opts.realClock) await ctx.addInitScript(() => {
    const R = Date, off = new R(2026, 11, 19, 16, 0, 0).getTime() - R.now();
    class D extends R { constructor(...a) { super(...(a.length ? a : [R.now() + off])); } static now() { return R.now() + off; } }
    window.Date = D;
  });
  const pg = await ctx.newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push('pageerror: ' + e.message));
  pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|maps|fonts|favicon/i.test(m.text())) errs.push('console: ' + m.text().slice(0, 200)); });
  await pg.route('**/*', async (route) => {
    const u = route.request().url();
    if (u.includes('unpkg.com/react@')) return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(NM + 'react/umd/react.production.min.js') });
    if (u.includes('unpkg.com/react-dom@')) return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(NM + 'react-dom/umd/react-dom.production.min.js') });
    if (u.includes('supabase-js')) return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(__dirname + '/fake.js', 'utf8') + '\n' + (opts.pre || '') + '\n' + fs.readFileSync(__dirname + '/seed.js', 'utf8') + '\n' + (opts.seed || '') });
    if (u.startsWith('http://app.test/')) {
      let p = new URL(u).pathname.slice(1) || 'index.html';
      if (p === 'sw.js') return route.abort();
      if (!fs.existsSync(DIST + p)) p = 'index.html';
      const ct = p.endsWith('.js') ? 'text/javascript' : p.endsWith('.html') ? 'text/html' : p.endsWith('.json') ? 'application/json' : 'image/png';
      return route.fulfill({ contentType: ct, body: fs.readFileSync(DIST + p) });
    }
    return route.abort();
  });
  await pg.goto('http://app.test/');
  await pg.waitForTimeout(1500);
  const results = [];
  const check = (name, ok, detail) => { if (!ok) process.exitCode = 1; results.push({ name, ok: !!ok }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || !detail ? '' : '  → ' + JSON.stringify(detail).slice(0, 400))); };
  const db = (f) => pg.evaluate(f);
  const shot = (n) => pg.screenshot({ path: path.join(SHOTS, n + '.png') });
  return { b, pg, errs, check, db, shot, results };
};
