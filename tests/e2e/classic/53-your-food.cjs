const { open } = require('../lib.cjs');
// Your Food on Intake: shut until it's tapped; saved items first (the last had or saved, or A to Z), then what you
// eat most, then saved meals, five of each, and an arrow to the full lists. Log's items sort the same way.
// And past a goal, the main one too, is marked with a "!".
const seed = `(() => {
  const db = window.__db, day = (n) => '2026-12-' + String(n).padStart(2, '0');
  const item = (id, name, made, kcal) => ({ id, owner: 'me', name, brand: '', serving: '1 pack', n: { kcal }, created_at: day(made) + 'T03:00:00Z' });
  db.products = [item('p1', 'Zucchini chips', 14, 90), item('p2', 'almond bar', 13, 200), item('p3', 'Milk tea', 12, 300), item('p4', 'Banana bread', 11, 250), item('p5', 'Dark chocolate', 10, 150), item('p6', 'Yoghurt', 9, 110)];
  db.intake_entries = []; db.visits = [];
  let i = 0;
  const ate = (name, d, kcal, src, slot, n) => db.intake_entries.push({ id: 'x' + (++i), owner: 'me', day: day(d), slot: slot || 'lunch', name, qty: 1, base: { kcal, ...(n || {}) }, n: { kcal, ...(n || {}) }, src: src === undefined ? 'Item' : src, photos: [], created_at: day(d) + 'T04:00:00Z' });
  ate('Yoghurt', 15, 110); ate('Yoghurt', 16, 110, 'Item', 'dinner'); ate('Yoghurt', 18, 110);
  ate('Milk tea', 16, 300); ate('Milk tea', 17, 300);
  ate('Fishball noodles', 15, 400, 'SG FoodID'); ate('Fishball noodles', 16, 400, 'SG FoodID', 'dinner'); ate('Fishball noodles', 17, 400, 'SG FoodID'); ate('Fishball noodles', 18, 400, 'SG FoodID', 'dinner');
  ate('Buffet', 19, 2500, null, 'lunch', { sodium: 4000 });
  db.saved_meals = Array.from({ length: 6 }, (_, k) => ({ id: 'm' + k, owner: 'me', name: 'Meal ' + (k + 1), slot: 'lunch', items: [{ name: 'Toast', qty: 1, base: { kcal: 100 + k } }], created_at: day(18 - k) + 'T03:00:00Z' }));
})();`;
(async () => {
  const t = await open({ seed }); const { pg, check, db } = t;
  const W = (ms) => pg.waitForTimeout(ms || 500);
  const food = () => pg.getByRole('region', { name: 'Your Food' });
  const names = (box) => box.getByRole('button', { name: /^Add .* to / }).evaluateAll(bs => bs.map(b => b.getAttribute('aria-label').replace(/^Add (.*) to .*$/, '$1')));
  const snacks = () => db(() => __db.intake_entries.filter(r => r.day === '2026-12-19' && r.slot === 'snack').map(r => r.name));

  // ── over a goal: the main one, and the others ──
  await pg.locator('[data-tour=tab-overview]').click(); await W(800);
  await pg.locator('[data-tour=tab-intake]').click(); await W(1500);
  const main = pg.getByRole('button', { name: /kcal over, / });
  check('O1 the main goal, passed, has the “!” and says it’s over', await main.count() === 1 && await main.locator('[data-badge=over]').count() === 1);
  const na = pg.getByRole('group', { name: 'Your set’s key metrics' }).getByRole('button', { name: /^Sodium/ });
  check('O2 so does sodium, the same mark', await na.locator('[data-badge=over]').count() === 1);
  const gap = await na.locator('[data-badge=over] svg').evaluate(e => { const [a, b] = [...e.children].map(x => x.getBoundingClientRect()); return [b.top - a.bottom, b.width, a.width]; });
  check('O3 its dot stands clear of its stroke (at least 1.5 px), so it can’t read as a 1', gap[0] >= 1.5 && gap[1] >= 4 && gap[2] >= 5, gap);
  await t.shot('520-over');

  // ── the card ──
  const head = food().getByRole('button', { name: /^Your Food: / });
  check('F1 Your Food starts shut, and says what’s in it', await head.getAttribute('aria-expanded') === 'false' && /items, 6 saved meals/.test(await head.innerText()) && await food().getByRole('tab').count() === 0);
  await head.click(); await W(600);
  check('F2 the tabs, in order, on Saved Items', JSON.stringify(await food().getByRole('tab').allInnerTexts()) === '["Saved Items","Most Eaten Items","Saved Meals"]' && await food().getByRole('tab', { name: 'Saved Items' }).getAttribute('aria-selected') === 'true');
  let n = await names(food());
  check('F3 five, the last had or saved first', JSON.stringify(n) === '["Yoghurt","Milk tea","Zucchini chips","almond bar","Banana bread"]', n);
  await food().scrollIntoViewIfNeeded(); await t.shot('521-your-food');
  await food().getByRole('radio', { name: 'A to Z' }).click(); await W(300);
  n = await names(food());
  check('F4 or by name, capitals or not', JSON.stringify(n.slice(0, 5)) === '["almond bar","Banana bread","Brownes ProGo High Protein Yogurt Pouch (Strawberry)","Chobani Greek Yogurt Natural Light","Dark chocolate"]' && n.length === 5, n);
  await food().getByRole('radio', { name: 'Recent' }).click(); await W(300);
  await food().getByRole('button', { name: 'Add Banana bread to snack' }).click(); await W(900);
  check('F5 a tap adds one to the meal it is now, and the list stays put under your finger', JSON.stringify(await snacks()) === '["Banana bread"]' && (await names(food()))[4] === 'Banana bread', [await snacks(), await names(food())]);
  await head.click(); await W(600); await head.click(); await W(600);
  check('F6 opened again, what you just had is first', (await names(food()))[0] === 'Banana bread', await names(food()));
  await food().getByRole('tab', { name: 'Most Eaten Items' }).click(); await W(300);
  n = await names(food());
  check('F7 most eaten: single foods, saved or not, the most often first', n[0] === 'Fishball noodles' && n[1] === 'Yoghurt' && n[2] === 'Milk tea' && n.length === 3 && /Had 4 times lately/.test(await food().innerText()), n);
  await t.shot('522-most-eaten');
  await food().getByRole('tab', { name: 'Saved Meals' }).click(); await W(300);
  check('F8 saved meals: five, and a way to all six', await food().getByRole('button', { name: /^Meal \d/ }).count() === 5 && await food().getByRole('button', { name: 'See all 6 meals' }).count() === 1);
  await food().getByRole('button', { name: /^Meal 1/ }).click(); await W(500);
  check('F9 a meal opens to what’s in it', await food().getByRole('button', { name: 'Add to lunch' }).count() === 1);

  // ── the arrow: the full lists ──
  await food().getByRole('tab', { name: 'Saved Items' }).click(); await W(200);
  await food().getByRole('button', { name: 'Open the full list of your food' }).click(); await W(800);
  const item = (x) => pg.getByRole('button', { name: new RegExp('^' + x) }).first();
  check('L1 a page of its own, on the same tab', await pg.getByRole('heading', { level: 1, name: 'Your Food' }).count() === 1 && await pg.getByRole('tab', { name: 'Saved Items' }).getAttribute('aria-selected') === 'true');
  const edits = () => pg.getByRole('button', { name: /^Edit / }).evaluateAll(bs => bs.map(b => b.getAttribute('aria-label').slice(5)));
  n = await edits();
  check('L2 every item is there, recent first', n.length >= 6 && n[0] === 'Banana bread' && ['Zucchini chips', 'almond bar', 'Milk tea', 'Dark chocolate', 'Yoghurt'].every(x => n.includes(x)), n);
  await t.shot('523-full-list');
  await pg.getByRole('radio', { name: 'Dinner' }).click(); await item('Dark chocolate').click(); await W(900);
  check('L3 a tap adds it to the meal picked', await db(() => __db.intake_entries.filter(r => r.day === '2026-12-19' && r.slot === 'dinner' && r.name === 'Dark chocolate').length) === 1 && JSON.stringify(await edits()) === JSON.stringify(n));
  await pg.getByRole('button', { name: 'Undo' }).click(); await W(500);
  check('L4 …with Undo', await db(() => __db.intake_entries.filter(r => r.name === 'Dark chocolate').length) === 0);
  await pg.getByRole('button', { name: 'Edit almond bar' }).click(); await W(500);
  check('L5 an item can be changed here', await pg.getByRole('dialog', { name: 'Item: almond bar' }).count() === 1);
  await pg.getByRole('button', { name: 'Back to your food' }).click(); await W(400);
  await pg.getByRole('radio', { name: 'A to Z' }).click(); await W(300);
  n = await edits(); check('L6 and sorted by name', n[0] === 'almond bar' && n[1] === 'Banana bread', n);
  await pg.evaluate(() => { const f = window.sb.from; window.__from = f; window.sb.from = function (x) { const q = f.apply(this, arguments); if (x === 'intake_entries') q.insert = () => ({ select: async () => ({ data: null, error: { message: 'offline' } }) }); return q; }; });
  await item('Yoghurt').click(); await W(700);
  check('L7 a food that didn’t save says so', /Yoghurt wasn’t added/.test(await pg.locator('body').innerText()));
  await pg.evaluate(() => { window.sb.from = window.__from; });
  await pg.goBack(); await W(800);
  check('L8 the phone’s Back returns to the card, still open', await head.getAttribute('aria-expanded') === 'true' && await pg.getByRole('button', { name: 'Open the full list of your food' }).evaluate(e => { const r = e.getBoundingClientRect(); return e === document.activeElement && r.top >= 0 && r.bottom <= innerHeight; }));

  // ── Log's items ──
  await pg.locator('[data-tour=tab-log]').click(); await W(800);
  await pg.getByRole('tab', { name: 'Items' }).click(); await W(400);
  check('S1 Log’s items keep the order you chose', await pg.getByRole('radio', { name: 'A to Z' }).getAttribute('aria-checked') === 'true' && (await edits())[0] === 'almond bar', await edits());
  await pg.getByRole('radio', { name: 'Recent' }).click(); await W(300);
  check('S2 …and go back to recent', (await edits())[0] === 'Banana bread', await edits());
  await pg.getByRole('radiogroup', { name: 'Sort items' }).scrollIntoViewIfNeeded(); await t.shot('524-log-items');
  await pg.keyboard.press('Escape'); await W(500);

  // ── a narrow phone ──
  await pg.setViewportSize({ width: 320, height: 700 }); await W(500);
  await food().scrollIntoViewIfNeeded(); await W(300);
  const wide = () => pg.evaluate(() => [...document.querySelectorAll('.app-col button, .app-col span')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 1 && r.right > innerWidth + 1; }).length);
  check('N1 at 320 px the card fits', await wide() === 0, await wide()); await t.shot('525-narrow');
  await food().getByRole('button', { name: 'Open the full list of your food' }).click(); await W(700);
  check('N2 and so does the page', await wide() === 0, await wide()); await t.shot('526-narrow-page');
  await pg.getByRole('button', { name: 'Back to Intake' }).click(); await W(500);
  check('no app errors', !t.errs.length, t.errs);
  await t.b.close();
})();
