const { open } = require('./lib.cjs');
// Intake: the Daily summary opens and closes, above Summary at a glance; it lists the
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
  const week = pg.getByRole('button', { name: /^Summary at a glance/ });
  check('D summary card shows', await sum.count() === 1);
  check('D Summary at a glance shows', await week.count() === 1);
  // Daily Summary sits above Summary at a glance
  const ys = await Promise.all([sum, week].map(l => l.boundingBox().then(b => b && b.y)));
  check('D summary above Summary at a glance', ys[0] != null && ys[1] != null && ys[0] < ys[1], ys);
  check('D share hidden while closed', await pg.getByRole('button', { name: 'Share this day' }).count() === 0);

  // the day as fruit, supplements and each meal, the goals, then the summaries
  const inBy = pg.getByRole('region', { name: 'By Meals' }), tiles = pg.getByRole('group', { name: 'Your set’s key metrics' });
  const at = await Promise.all([pg.locator('svg[data-still]'), inBy, pg.getByRole('region', { name: 'Add a meal' }), tiles, sum, week].map(l => l.boundingBox().then(b => b.y)));
  check('N1 the day, By Meals, Add a meal, the goals, Daily Summary, then Summary at a glance', at.every((y, i) => !i || y > at[i - 1]), at);
  check('N2 Daily Summary says how many goals are met, once', /Daily Summary\s*(\d+ goals? met|\d+ over|\d+ to go)/.test(await sum.innerText()) && /: \d+ of \d+ goals met/.test(await sum.getAttribute('aria-label')) && await pg.getByRole('button', { name: /^Daily summary/i }).count() === 1, await sum.innerText());
  check('N3 every meal shows without a tap, each closed', await inBy.locator('button[aria-expanded=true]').count() === 0 && await pg.getByRole('button', { name: 'Add to Breakfast' }).count() === 1);
  check('N4 supplements, then each meal', await inBy.getByRole('region', { name: 'Supplements', exact: true }).count() === 1 && /Supplements[\s\S]*Breakfast[\s\S]*Lunch[\s\S]*Snack[\s\S]*Dinner/.test(await inBy.innerText()), await inBy.innerText());
  await inBy.locator('#meal-lunch > div > button[aria-expanded]').click(); await W(); check('N5 a tap opens one to its foods', await inBy.getByRole('button', { name: /^Change or remove/ }).count() > 0);
  let box = await pg.summary();
  check('N5b its page has a small heading, and no big headline', await box.getByRole('heading', { level: 1 }).evaluate(e => e.innerText + ' ' + getComputedStyle(e).fontSize) === 'Daily Summary 17px');
  const goals = box.getByRole('button', { name: /what adds to it$/ }), n = await goals.count(); let ok = n > 1;
  for (let i = 0; i < n; i++) { await goals.nth(i).click(); await W(420); ok = ok && await goals.nth(i).getAttribute('aria-expanded') === 'true' && await box.getByRole('list', { name: /^What adds to/ }).count() === 1; }
  check('N6 every metric in it can be tapped to see what adds to it', ok, n);
  await goals.nth(n - 1).click(); check('N7 each is a wheel, and Edit set is there', await box.locator('[data-goal] [data-wheel]').count() === n && await box.getByRole('button', { name: /^Edit set/ }).count() === 1);
  await pg.toIntake(); check('N8 Back returns to Intake', await sum.count() === 1);

  box = await pg.summary();
  await t.shot('80-day-summary');
  const txt = (await box.innerText()).split('What you’ve eaten')[1] || '';
  const order = ['Chicken rice', 'Fish soup', 'Kopi C', 'Mystery kueh'].map(n => txt.indexOf(n));
  check('D items biggest first, unknown last', order.every((v, i) => v >= 0 && (i === 0 || v > order[i - 1])), { order, txt: txt.slice(0, 400) });
  check('D same food put together', /2 × Kopi C/.test(txt) && (txt.match(/Kopi C/g) || []).length === 1, txt.slice(0, 400));
  check('D main goal first, with where it stands', /^Calories\s*[\d,]+\s*(Met|[\d,]+ kcal (to go|over))/.test(await box.locator('[data-goal]').first().innerText()), await box.locator('[data-goal]').first().innerText());
  check('D yesterday not in today', !/Laksa/.test(txt));

  await pg.getByRole('button', { name: 'Share this day' }).click(); await W();
  const shared = await pg.evaluate(() => window.__shared);
  check('D share text has the food in order', !!shared && shared.indexOf('Chicken rice') < shared.indexOf('Fish soup') && shared.indexOf('Fish soup') < shared.indexOf('2 × Kopi C'), shared);
  check('D share text has goals', !!shared && /Main goal (met|not met)/.test(shared) && /[✓✗–] Calories: /.test(shared), shared);
  check('D copied note', await pg.getByRole('button', { name: /Copied/ }).count() === 1);


  check('no app errors', !t.errs.length, t.errs);
  const fails = t.results.filter(r => !r.ok).length; console.log(fails ? fails + ' FAILED' : 'ALL ' + t.results.length + ' PASSED');
  await t.b.close();
})();
