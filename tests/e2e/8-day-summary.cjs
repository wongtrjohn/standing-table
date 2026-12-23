const { open } = require('./lib.cjs');
// Intake: the Daily summary and Past 7 days cards open and close; the summary lists the
// day's food biggest first (same food put together), says how the goals went, and shares as text.
(async () => {
  const seed = `(() => {
    const db = window.__db;
    const iso = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const T = iso(0), Y = iso(1);
    const e = (id, day, slot, name, n, qty) => ({ id, owner: 'me', day, slot, name, qty: qty || 1, base: n, n, created_at: day + 'T0' + id.length + ':00:00Z' });
    db.intake_entries = [
      e('s1', T, 'breakfast', 'Kopi C', { kcal: 120, protein: 1 }),
      e('s2', T, 'lunch', 'Chicken rice', { kcal: 600, protein: 30, sodium: 1200 }),
      e('s3', T, 'snack', 'Kopi C', { kcal: 120, protein: 1 }),
      e('s4', T, 'dinner', 'Fish soup', { kcal: 350, protein: 28, sodium: 1500 }),
      e('s5', T, 'snack', 'Mystery kueh', {}),
      e('y1', Y, 'lunch', 'Laksa', { kcal: 650, protein: 20 }),
    ];
  })();`;
  const t = await open({ seed }); const { pg, check } = t;
  const W = (ms) => pg.waitForTimeout(ms || 600);
  await pg.evaluate(() => { window.__shared = null; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (s) => { window.__shared = s; return Promise.resolve(); } } }); });
  await pg.locator('[data-tour=tab-intake]').click(); await W(1000);

  const sum = pg.getByRole('button', { name: /^Daily Summary for/ });
  const week = pg.getByRole('button', { name: /^Past 7 days/ });
  check('D summary card shows', await sum.count() === 1);
  check('D past 7 days card shows', await week.count() === 1);
  // summary sits above past 7 days
  const ys = await Promise.all([sum, week].map(l => l.boundingBox().then(b => b && b.y)));
  check('D summary above past 7 days', ys[0] != null && ys[1] != null && ys[0] < ys[1], ys);
  check('D both start closed', await sum.getAttribute('aria-expanded') === 'false' && await week.getAttribute('aria-expanded') === 'false');
  check('D share hidden while closed', await pg.getByRole('button', { name: 'Share this day' }).count() === 0);

  // the green box right under the ring, then By Meals
  const by = pg.getByRole('button', { name: /^By Meals/ }), box = pg.getByRole('region', { name: 'Daily Summary' }), tiles = pg.getByRole('group', { name: 'Your set’s key metrics' });
  const at = await Promise.all([tiles, sum, by, week].map(l => l.boundingBox().then(b => b.y)));
  check('N1 the ring’s metrics, Daily Summary, By Meals, then the rest', at.every((y, i) => !i || y > at[i - 1]), at);
  check('N2 it’s the green box, and the old one is gone', /gradient/.test(await sum.evaluate(b => getComputedStyle(b).backgroundImage)) && /Daily Summary\s*\d+ of \d+ goals met/.test(await box.innerText()) && await pg.getByText('All your goals').count() === 0 && await pg.getByRole('button', { name: /^Daily summary/i }).count() === 1, await box.innerText());
  const add = pg.getByRole('button', { name: 'Add to Breakfast' }), supp = pg.getByRole('region', { name: 'Supplements', exact: true });
  check('N3 By Meals starts closed, saying what’s in it', await by.getAttribute('aria-expanded') === 'false' && await add.count() === 0 && await supp.count() === 0 && /logged/.test(await by.innerText()), await by.innerText());
  await by.click(); await W();
  const inBy = pg.getByRole('region', { name: 'By Meals' });
  check('N4 open: supplements, then each meal', await inBy.getByRole('region', { name: 'Supplements', exact: true }).count() === 1 && /Supplements[\s\S]*Breakfast[\s\S]*Lunch[\s\S]*Snack[\s\S]*Dinner/.test(await inBy.innerText()), await inBy.innerText());
  await by.click(); await W(); check('N5 …and it closes again', await add.count() === 0);
  await sum.click(); await W();
  const goals = box.getByRole('button', { name: /what adds to it$/ }), n = await goals.count(); let ok = n > 1;
  for (let i = 0; i < n; i++) { await goals.nth(i).click(); await W(420); ok = ok && await goals.nth(i).getAttribute('aria-expanded') === 'true' && await box.getByRole('list', { name: /^What adds to/ }).count() === 1; }
  check('N6 every metric in it can be tapped to see what adds to it', ok, n);
  await goals.nth(n - 1).click(); check('N7 each has its bar, and Edit set is there', await box.locator('[data-goal]').count() === n && await box.getByRole('button', { name: /^Edit set/ }).count() === 1);
  await sum.click(); await W();

  await week.click(); await W();
  check('D past 7 days opens', await week.getAttribute('aria-expanded') === 'true' && await pg.getByText(/avg protein/).count() > 0);

  await sum.scrollIntoViewIfNeeded(); await sum.click(); await W();
  check('D summary opens', await sum.getAttribute('aria-expanded') === 'true');
  await t.shot('80-day-summary');
  const card = sum.locator('xpath=ancestor::section[1]');
  const txt = await card.innerText();
  const order = ['Chicken rice', 'Fish soup', 'Kopi C', 'Mystery kueh'].map(n => txt.indexOf(n));
  check('D items biggest first, unknown last', order.every((v, i) => v >= 0 && (i === 0 || v > order[i - 1])), { order, txt: txt.slice(0, 400) });
  check('D same food put together', /2 × Kopi C/.test(txt) && (txt.match(/Kopi C/g) || []).length === 1, txt.slice(0, 400));
  check('D main goal status shown', /Main goal (met|so far)/i.test(txt));
  check('D yesterday not in today', !/Laksa/.test(txt));

  await pg.getByRole('button', { name: 'Share this day' }).click(); await W();
  const shared = await pg.evaluate(() => window.__shared);
  check('D share text has the food in order', !!shared && shared.indexOf('Chicken rice') < shared.indexOf('Fish soup') && shared.indexOf('Fish soup') < shared.indexOf('2 × Kopi C'), shared);
  check('D share text has goals', !!shared && /Main goal (met|not met)/.test(shared) && /[✓✗–] Calories: /.test(shared), shared);
  check('D copied note', await pg.getByRole('button', { name: /Copied/ }).count() === 1);

  await sum.click(); await W(500);
  check('D summary closes', await sum.getAttribute('aria-expanded') === 'false');

  check('no app errors', !t.errs.length, t.errs);
  const fails = t.results.filter(r => !r.ok).length; console.log(fails ? fails + ' FAILED' : 'ALL ' + t.results.length + ' PASSED');
  await t.b.close();
})();
