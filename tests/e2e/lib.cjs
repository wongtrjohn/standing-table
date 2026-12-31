// Test harness: runs the built app (dist/) in headless Chromium, signed in,
// against an in-memory stand-in for Supabase (fake.js) seeded by seed.js.
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..', '..'); const NM = path.join(ROOT, 'node_modules') + '/'; const DIST = path.join(ROOT, 'dist') + '/';
// Which style the app is in: Still Life, or Classic with STYLE=classic. A file that differs between them has a
// second version in classic/, and `npm run test:e2e` runs every file in both.
const STYLE = exports.STYLE = process.env.STYLE === 'classic' ? 'classic' : 'still';
const SHOTS = exports.SHOTS = path.join(ROOT, 'tests', 'e2e', 'shots', ...(STYLE === 'classic' ? ['classic'] : [])); fs.mkdirSync(SHOTS, { recursive: true });
// Steps many tests share, by the names the app gives things. Each takes the page.
const steps = exports.steps = (pg) => {
  const W = (ms) => pg.waitForTimeout(ms);
  const btn = (name) => pg.getByRole('button', { name }).first();
  const s = {
    // from a place's page: a new visit slip, or an earlier visit opened again
    newVisit: async () => { await btn(/^New visit$|^I went\. Log the visit$/).click(); await W(900); },
    openVisit: async (re) => { await pg.getByRole('region', { name: 'Your visits' }).getByRole('button', { name: re }).filter({ hasNotText: 'Score it' }).first().click(); await W(1000); },
    // a dish by name only (an exact name on the lists would bring its numbers with it, as Enter does)
    dish: async (name) => { await pg.getByLabel('Dish name').fill(name); await btn('Add “' + name + '” without numbers').click(); await W(300); },
    dishSheet: async (name) => { await btn(new RegExp('^Change ' + name + ', ')).click(); await W(500); return pg.getByRole('dialog', { name }); },
    closeSheet: async (name) => { await pg.getByRole('dialog', { name }).getByRole('button', { name: 'Done' }).click(); await W(400); },
    fold: async (title) => { const b = pg.locator('button[aria-expanded]').filter({ hasText: title }).first(); if (await b.getAttribute('aria-expanded') !== 'true') { await b.click(); await W(300); } },
    // one part at a time: tap the part, then its number
    rate: async (n) => { for (const ax of ['Food', 'Value', 'Vibe', 'Service']) { await btn(new RegExp('^' + ax + ', ')).click(); await pg.getByRole('radio', { name: ax + ' ' + n + ' out of 10' }).click(); } },
    again: (yes) => pg.getByRole('radio', { name: yes ? 'Go again' : 'Once was enough' }).click(),
    countInDay: async (on) => { const x = pg.getByRole('switch', { name: /^Count it in my day/ }); if ((await x.getAttribute('aria-checked') === 'true') !== on) { await x.click(); await W(200); } },
    // save, then leave the "Saved" page if it's up (a new visit has one; an earlier visit goes straight back)
    save: async (ms) => { await btn(/^Save (visit|review)/).click(); await W(ms || 1500); const d = pg.getByRole('region', { name: 'Saved' }).getByRole('button', { name: 'Done' }); if (await d.count()) { await d.click(); await W(600); } },
    // Log food: a tap adds the food at once; Done closes it
    // Daily Summary is a page of its own: its text and buttons are in here, once it's open
    summary: async () => { await btn(/^Daily Summary for/).click(); await W(800); return pg.locator('.fl', { has: pg.getByRole('heading', { name: 'Daily Summary', exact: true }) }).last(); },
    // Supplements and each meal sit in Your meals (By Meals in Classic), which starts closed.
    // Still Life: this also opens the meal it is now, if it has food
    meals: STYLE === 'classic'
      ? async () => { const b = btn(/^By Meals/); if (await b.getAttribute('aria-expanded') !== 'true') { await b.click(); await W(500); } }
      : async () => { const y = btn(/^Your meals:/); if (await y.getAttribute('aria-expanded') !== 'true') { await y.click(); await W(500); } const h = await pg.evaluate(() => new Date().getHours()), b = pg.locator('#meal-' + (h < 11 ? 'breakfast' : h < 15 ? 'lunch' : h < 18 ? 'snack' : 'dinner') + ' > div > button[aria-expanded]').first(); if (await b.count() && await b.getAttribute('aria-expanded') !== 'true') { await b.click(); await W(500); } },
    // Add a meal starts closed: open it, then tap a meal for what can go in it
    addMeal: async (m) => { const a = pg.getByRole('region', { name: 'Add a meal' }), b = a.getByRole('button', { name: 'Add a meal' }); if (await b.getAttribute('aria-expanded') !== 'true') { await b.click(); await W(500); } if (m) { await a.getByRole('radio', { name: new RegExp('^' + m) }).click(); await W(500); } },
    done: async (ms) => { await pg.getByRole('dialog', { name: 'Log food' }).getByRole('button', { name: 'Done' }).click(); await W(ms || 600); },
    find: () => pg.getByLabel('A dish, a drink or a place'),
    // a food that isn't yours yet opens its page first: add it, saving it as an item or not when it asks (it doesn't for one with no numbers)
    addPage: async (keep) => { const d = pg.getByRole('dialog', { name: 'Add a food' }); await d.getByRole('button', { name: /^Add to / }).click(); await W(400); const a = pg.getByRole('dialog', { name: 'Save it as an item too?' }); if (await a.count()) await a.getByRole('button', { name: keep === false ? 'Just add it this once' : 'Add and save as an item' }).click(); await W(900); },
  };
  return s;
};
exports.open = async function (opts = {}) {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 1 });
  // The seed's day (seed.js) is 19 Dec 2026: the page's clock starts there at 4 pm (no meal open) and runs on,
  // so tests written against it don't drift with the real date.
  // `day` starts it on another day.
  if (!opts.realClock) await ctx.addInitScript((day) => {
    const R = Date, off = new R(day + 'T16:00:00').getTime() - R.now();
    class D extends R { constructor(...a) { super(...(a.length ? a : [R.now() + off])); } static now() { return R.now() + off; } }
    window.Date = D;
  }, opts.day || '2026-12-19');
  await ctx.addInitScript((k) => { window.ST_STYLE_DEFAULT = k; }, opts.style || STYLE); // the style everyone starts on
  const pg = await ctx.newPage();
  if (process.env.E2E_TIMEOUT) pg.setDefaultTimeout(+process.env.E2E_TIMEOUT); // shorter waits while working on a test
  pg.summary = () => steps(pg).summary(); pg.toIntake = async () => { await pg.getByRole('button', { name: 'Back to intake' }).click(); await pg.waitForTimeout(500); };
  pg.meals = () => steps(pg).meals(); // opens the meal it is now on Intake
  pg.addMeal = (m) => steps(pg).addMeal(m);
  // Social: shared lists, Days, and (the region this gives back) people's food and goals
  pg.social = async (ms) => { await pg.locator('[data-tour=tab-social]').click(); await pg.waitForTimeout(ms || 900); return pg.getByRole('region', { name: 'Food and goals' }); };
  pg.yourLists = async (ms) => { await pg.locator('[data-tour=tab-overview]').click(); await pg.waitForTimeout(700); await pg.getByRole('button', { name: 'See all: Your lists' }).click(); await pg.waitForTimeout(ms || 700); };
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
  return { b, pg, errs, check, db, shot, results, ...steps(pg) };
};
