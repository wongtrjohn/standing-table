const { open } = require('./lib.cjs');
// Intake share links: make one for chosen dates, turn it off and on, change its dates, delete it;
// and what someone sees when they open a link (on, off, only the link's days).
(async () => {
  const seed = `(() => {
    const db = window.__db;
    const iso = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    window.__iso = iso;
    const e = (id, day, slot, name, n) => ({ id, owner: 'me', day, slot, name, qty: 1, base: n, n, created_at: day + 'T10:00:00Z' });
    db.intake_entries = [
      e('a1', iso(0), 'lunch', 'Chicken rice', { kcal: 600, protein: 30 }),
      e('a2', iso(0), 'dinner', 'Fish soup', { kcal: 350, protein: 28 }),
      e('b1', iso(2), 'lunch', 'Laksa', { kcal: 650, protein: 20 }),
      e('c1', iso(20), 'lunch', 'Nasi lemak', { kcal: 800, protein: 18 }),
      // someone else's liquid day: no ml stored on the food, only in the share's drinks
      { id: 'x1', owner: 'f1', day: iso(1), slot: 'breakfast', name: 'Ensure Plus (vanilla)', qty: 2, base: { kcal: 356 }, n: { kcal: 712 }, created_at: iso(1) + 'T08:00:00Z' },
      // logged under the built-in's earlier name, with ml left blank (stored as 0)
      { id: 'x2', owner: 'f1', day: iso(1), slot: 'lunch', name: 'Clear Whey Isolate', qty: 3, base: { kcal: 80, fluid: null }, n: { kcal: 240, fluid: 0 }, created_at: iso(1) + 'T12:00:00Z' },
    ];
    const goals = { name: 'Basics', main: 'kcal', keys: ['protein'], goals: { kcal: { goal: 1000, type: 'max' }, protein: { goal: 50, type: 'min' } } };
    db.intake_shares = [
      { id: 'sh1', owner: 'me', token: 'on'.repeat(20), label: 'Dietitian', from_day: iso(6), to_day: null, active: true, goals, created_at: '2026-01-01' },
      { id: 'sh3', owner: 'me', token: 'al'.repeat(20), label: null, from_day: null, to_day: null, active: true, goals, created_at: '2026-01-03' },
      { id: 'sh4', owner: 'f1', token: 'fl'.repeat(20), label: null, from_day: null, to_day: null, active: true, created_at: '2026-01-04',
        goals: { name: 'Liquid', main: 'fluid', keys: ['kcal'], goals: { fluid: { goal: 1500, type: 'min' }, kcal: { goal: 1800, type: 'target' } }, ml: { 'ensure plus (vanilla)': 237, 'clear whey isolate': 400 } } },
      { id: 'sh2', owner: 'me', token: 'of'.repeat(20), label: 'Old', from_day: iso(30), to_day: iso(1), active: false, goals, created_at: '2026-01-02' },
    ];
  })();`;

  // ── the owner manages links ───────────────────────────────────────────────
  let t = await open({ seed: seed.replace(/db\.intake_shares = \[[\s\S]*?\];/, 'db.intake_shares = [];') });
  let { pg, check } = t;
  const W = (ms) => pg.waitForTimeout(ms || 600);
  await pg.evaluate(() => { window.__shared = null; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (s) => { window.__shared = s; return Promise.resolve(); } } }); });
  await pg.locator('[data-tour=tab-intake]').click(); await W(1000);
  const sum = pg.getByRole('button', { name: /^Daily Summary for/ });
  await sum.scrollIntoViewIfNeeded(); await sum.click(); await W();
  await pg.getByRole('button', { name: 'Share more days, or all of them' }).click(); await W();
  check('S sharing screen opens', await pg.getByRole('heading', { name: 'Links' }).count() === 1 && await pg.getByRole('heading', { name: 'People' }).count() === 1);
  await pg.getByRole('button', { name: 'New link' }).click(); await W();
  await pg.getByPlaceholder('e.g. Dietitian, Mum').fill('Coach');
  await pg.getByRole('button', { name: 'Last 30 days' }).click();
  await pg.getByRole('button', { name: 'Make the link' }).click(); await W();
  const made = await pg.evaluate(() => window.__db.intake_shares[0]);
  check('S link saved with dates and goals', !!made && made.label === 'Coach' && made.from_day === await pg.evaluate(() => window.__iso(29)) && made.to_day === await pg.evaluate(() => window.__iso(0)) && made.active === true && made.goals && made.goals.main === 'kcal', made);
  const sent = await pg.evaluate(() => window.__shared);
  check('S link sent on making it', !!sent && sent.includes('/f/' + made.token) && /for Coach/.test(sent), sent);
  await t.shot('90-share-links');

  const sw = pg.getByRole('switch', { name: /sharing with Coach/ });
  await sw.click(); await W();
  check('S turn off', (await pg.evaluate(() => window.__db.intake_shares[0].active)) === false && await pg.getByText('Off · the link shows nothing').count() === 1);
  check('S send disabled while off', await pg.getByRole('button', { name: 'Send link' }).isDisabled());
  await sw.click(); await W();
  check('S turn back on', (await pg.evaluate(() => window.__db.intake_shares[0].active)) === true);

  await pg.getByRole('button', { name: 'Change dates' }).click(); await W();
  await pg.getByRole('switch', { name: 'Keep adding new days' }).click(); await W(300);
  await pg.getByLabel('From', { exact: true }).fill(await pg.evaluate(() => window.__iso(3)));
  await pg.getByRole('button', { name: 'Save dates' }).click(); await W();
  const ed = await pg.evaluate(() => window.__db.intake_shares[0]);
  check('S dates changed, ongoing', ed.from_day === await pg.evaluate(() => window.__iso(3)) && ed.to_day === null, ed);

  await pg.getByRole('button', { name: 'Delete' }).click(); await W(200);
  await pg.getByRole('button', { name: 'Tap again to delete' }).click(); await W();
  check('S deleted', (await pg.evaluate(() => window.__db.intake_shares.length)) === 0 && await pg.getByText('Coach').count() === 0);
  // an all-days link: from the first day logged, and new days as they come
  await pg.getByRole('button', { name: 'New link' }).click(); await W();
  await pg.getByRole('button', { name: 'All days' }).click(); await W(200);
  await pg.getByRole('button', { name: 'Make the link' }).click(); await W();
  const allLink = await pg.evaluate(() => window.__db.intake_shares[0]);
  check('S all-days link', !!allLink && allLink.from_day === null && allLink.to_day === null && /All days, and new ones/.test(await pg.locator('body').innerText()), allLink);
  check('no app errors (owner)', !t.errs.length, t.errs);
  const ownerResults = t.results;
  await t.b.close();

  // ── someone opens a link ──────────────────────────────────────────────────
  t = await open({ seed }); pg = t.pg; check = t.check;
  // goals follow the owner's set: opening Intake refreshes the link's copy
  await pg.locator('[data-tour=tab-intake]').click(); await pg.waitForTimeout(1200);
  const synced = await pg.evaluate(() => window.__db.intake_shares[0].goals);
  check('V link goals follow the goals in use', synced && synced.name !== 'Basics', synced);
  check('V link carries drink ml', synced && synced.ml && synced.ml['ensure plus (vanilla)'] > 0, synced && synced.ml);
  check('V link carries ml for a built-in’s earlier name', synced && synced.ml && synced.ml['clear whey isolate'] === 400, synced && synced.ml);
  // the owner's own view: old name, blank ml stored as 0
  const own = await pg.evaluate(() => intakeFillFluid([{ name: 'Clear Whey Isolate', qty: 3, base: { kcal: 80, fluid: null }, n: { kcal: 240, fluid: 0 } }, { name: 'Clear Whey Isolate', qty: 1, base: { kcal: 80, fluid: 0 }, n: { kcal: 80, fluid: 0 } }], intakeProducts({ settings: {} })).map(r => r.n.fluid));
  check('V owner: blank ml filled from the earlier name, a real 0 kept', own[0] === 1200 && own[1] === 0, own);
  check('V a blank stays unknown when logged', await pg.evaluate(() => scaleN({ kcal: 80, fluid: null, sugar: '' }, 2)).then(n => n.kcal === 160 && !('fluid' in n) && !('sugar' in n)));
  await pg.evaluate(() => { const g = { name: 'Basics', main: 'kcal', keys: ['protein'], goals: { kcal: { goal: 1000, type: 'max' }, protein: { goal: 50, type: 'min' } } }; window.__db.intake_shares.forEach(x => { x.goals = g; }); });
  await pg.evaluate(() => { history.pushState({}, '', '/f/' + 'on'.repeat(20)); });
  await pg.reload(); await pg.waitForTimeout(1200);
  // the reload re-seeds, so the seeded goals are back
  const body = await pg.locator('body').innerText();
  check('V shows the owner and range', /Sam’s food log/.test(body) && /today, and on/.test(body), body.slice(0, 300));
  check('V only the link’s days', /Today/.test(body) && !/Nasi lemak/.test(body) && (body.match(/kcal · goal (met|not met)/g) || []).length === 2, body.slice(0, 600));
  check('V stats', /2\s*days logged/.test(body) && /2 \/ 2\s*days main goal met/.test(body), body.slice(0, 600));
  const day = pg.getByRole('button', { name: /: main goal met/ }).first();
  await day.click(); await pg.waitForTimeout(600);
  const open1 = await pg.locator('body').innerText();
  check('V day opens with food biggest first', open1.indexOf('Chicken rice') > 0 && open1.indexOf('Chicken rice') < open1.indexOf('Fish soup'), open1.slice(0, 800));
  check('V goals shown', /Basics · 1 of 1 met/i.test(open1), open1.slice(0, 900));
  check('V no sign-in or app tabs', await pg.locator('[data-tour=tab-intake]').count() === 0);
  await t.shot('91-share-view');

  await pg.evaluate(() => { history.pushState({}, '', '/f/' + 'al'.repeat(20)); });
  await pg.reload(); await pg.waitForTimeout(1200);
  const allBody = await pg.locator('body').innerText();
  check('V all-days link shows every day', /All days, and new ones/.test(allBody) && /3\s*days logged/.test(allBody), allBody.slice(0, 400));

  await pg.evaluate(() => { history.pushState({}, '', '/f/' + 'fl'.repeat(20)); });
  await pg.reload(); await pg.waitForTimeout(1200);
  const flBody = await pg.locator('body').innerText();
  check('V liquid day shows ml worked out from the drinks', /1,674 ml · goal met/.test(flBody), flBody.slice(0, 500));
  await pg.getByRole('button', { name: /: main goal met/ }).first().click(); await pg.waitForTimeout(600);
  const flOpen = await pg.locator('body').innerText();
  check('V liquid items and goal in ml', /2 × Ensure Plus \(vanilla\)\s*\n?\s*Breakfast\s*\n?\s*474 ml/.test(flOpen) && /3 × Clear Whey Isolate\s*\n?\s*Lunch\s*\n?\s*1,200 ml/.test(flOpen) && /Fluid\s*\n?\s*1,674 ml/.test(flOpen), flOpen.slice(0, 900));
  await t.shot('93-share-view-liquid');

  await pg.evaluate(() => { history.pushState({}, '', '/f/' + 'of'.repeat(20)); });
  await pg.reload(); await pg.waitForTimeout(1200);
  check('V off link shows nothing', await pg.getByText('This link is off').count() === 1 && !/Laksa/.test(await pg.locator('body').innerText()));
  await pg.evaluate(() => { history.pushState({}, '', '/f/' + 'zz'.repeat(20)); });
  await pg.reload(); await pg.waitForTimeout(1200);
  check('V unknown link shows nothing', await pg.getByText('This link is off').count() === 1);

  check('no app errors', !t.errs.length, t.errs);
  const all = ownerResults.concat(t.results);
  const fails = all.filter(r => !r.ok).length; console.log(fails ? fails + ' FAILED' : 'ALL ' + all.length + ' PASSED');
  await t.b.close();
})();
