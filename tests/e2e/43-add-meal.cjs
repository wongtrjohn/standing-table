const { open } = require('./lib.cjs');
// "Add a meal" on Home (nutrition first) and Intake, and the page a new food opens on: a pasted label fills it
// in, Add asks whether to save it as an item too, and next time that food is one tap.
(async () => {
  const t = await open({ seed: `__db.intake_entries.push({ id: 'y1', owner: 'me', day: '2026-12-18', slot: 'breakfast', name: 'Kaya toast', qty: 2, base: { kcal: 190, protein: 4 }, n: { kcal: 380, protein: 8 }, src: 'Yours', created_at: '2026-12-18T08:00:00Z' },
    { id: 'y2', owner: 'me', day: '2026-12-18', slot: 'breakfast', name: 'Kopi', qty: 1, base: { kcal: 110 }, n: { kcal: 110 }, src: 'Yours', created_at: '2026-12-18T08:01:00Z' });` });
  const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 500);
  const btn = (n) => pg.getByRole('button', { name: n }).first();
  const mine = () => db(() => __db.intake_entries.filter(e => e.owner === 'me' && e.day === '2026-12-19'));
  const items = () => db(() => (__db.products || []).filter(p => p.owner === 'me'));
  const add = pg.getByRole('region', { name: 'Add a meal' }), page = pg.getByRole('dialog', { name: 'Add a food' }), ask = pg.getByRole('dialog', { name: 'Save it as an item too?' });

  check('A1 Home with reviews first has no “Add a meal”', await add.count() === 0);
  await btn('Home layout').click(); await W(300); await pg.getByText('Your nutrition', { exact: true }).last().click(); await W(900);
  check('A2 with nutrition first it’s the first section', await add.count() === 1 && await pg.locator('main section[aria-label]').first().getAttribute('aria-label') === 'Add a meal');
  const head = add.getByRole('button', { name: 'Add a meal' });
  check('A2a it starts closed: only its name shows', await head.getAttribute('aria-expanded') === 'false' && await add.getByRole('radio').count() === 0 && await add.getByRole('button').count() === 1); await t.shot('432-closed');
  await head.click(); await W(500); await t.shot('433-meals');
  const meals = await add.getByRole('radio').evaluateAll(r => r.map(x => x.getAttribute('aria-label').split(',')[0]));
  check('A3 open: breakfast, lunch, dinner, snack, none picked and no foods yet', meals.join() === 'Breakfast,Lunch,Dinner,Snack' && await add.locator('[aria-checked=true]').count() === 0 && await add.getByRole('button').count() === 1, meals);
  await add.getByRole('radio', { name: /^Breakfast/ }).click(); await W(500);
  check('A3a a tapped meal shows its foods', await add.getByRole('button', { name: /^Find food for breakfast/ }).count() === 1); await t.shot('434-picked');
  await head.click(); await W(600); const shut = await add.getByRole('radio').count(); await head.click(); await W(500);
  check('A3b it closes again, and opens on the meals', shut === 0 && await add.getByRole('radio').count() === 4 && await add.locator('[aria-checked=true]').count() === 0);
  await add.getByRole('radio', { name: /^Breakfast/ }).click(); await W(500);
  const n0 = (await mine()).length, same = add.getByRole('button', { name: /^Quick add .*Kaya toast.* Same as yesterday/ });
  check('A4 a meal with nothing yet offers yesterday’s', await same.count() === 1 && /490 kcal/.test(await same.innerText()), await add.innerText());
  await same.click(); await W(900);
  let now = (await mine()).slice(n0);
  check('A5 …all of it in one tap, with the amounts, in that meal', now.length === 2 && now.every(r => r.slot === 'breakfast') && now[0].qty === 2 && now[0].n.kcal === 380, now);
  check('A6 …and it’s not offered twice', await same.count() === 0 && /Breakfast, 490 kcal so far/.test(await add.getByRole('radio', { name: /^Breakfast/ }).getAttribute('aria-label')));
  await btn('Undo').click(); await W(800);
  check('A7 one Undo takes it all back', (await mine()).length === n0);
  await db(() => { window.__failOnce = 'intake_entries'; }); await same.click(); await W(900);
  check('A8 a failed save says so, and nothing is added', /wasn’t added/.test(await add.innerText()) && (await mine()).length === n0);

  // a new food, pasted, from Intake
  await pg.locator('[data-tour=tab-intake]').click(); await W(1000);
  const tops = await pg.evaluate(() => ['Add a meal', 'Today so far'].map(l => document.querySelector('section[aria-label="' + l + '"]').getBoundingClientRect().top).concat(document.querySelector('button[aria-label^="Daily Summary for"]').getBoundingClientRect().top));
  check('B1 on Intake it’s above the day, and the day is above the summary', tops[0] < tops[1] && tops[1] < tops[2], tops);
  check('B1a closed there too', await head.getAttribute('aria-expanded') === 'false'); await pg.addMeal('Lunch'); await btn('Type or paste a new food for lunch').click(); await W(900);
  check('B2 its page opens, for that meal, asking nothing yet', await page.count() === 1 && /Add to lunch/.test(await page.innerText()) && await ask.count() === 0);
  check('B3 it needs a name first', await page.getByRole('button', { name: /^Add to lunch/ }).isDisabled());
  const paste = page.getByLabel('Pasted nutrition label');
  await paste.fill('Energy 400 kcal\nProtein 18 g\nCalcium 350 mg'); await W(300);
  await paste.fill('Energy 210 kcal\nProtein 6.5 g\nSodium 90 mg'); await W(300);
  const val = (l) => page.getByLabel(l, { exact: true }).inputValue();
  check('B4 a pasted label fills the numbers as you paste, and a second one leaves nothing of the first', await val('Calories in kcal') === '210' && await val('Protein in g') === '6.5' && await val('Calcium in mg') === '', [await val('Calories in kcal'), await val('Calcium in mg')]);
  await page.getByLabel('Item name').fill('Oat bar'); await page.getByLabel('Protein in g').fill('7'); await page.getByRole('button', { name: 'More servings' }).click(); await W(200);
  check('B5 the button says what it adds', /Add to lunch · 315 kcal/.test(await page.getByRole('button', { name: /^Add to lunch/ }).innerText()));
  const many = page.getByLabel('Servings you had');
  await many.fill('1.2'); await W(200);
  check('B5a the number of servings can be typed, and the button follows as you type', /Add to lunch · 252 kcal/.test(await page.getByRole('button', { name: /^Add to lunch/ }).innerText()));
  await many.fill('100'); await W(200); check('B5b too much leaves it as it was', /· 315 kcal/.test(await page.getByRole('button', { name: /^Add to lunch/ }).innerText()));
  await many.fill('1,5'); await many.press('Enter'); await W(200); check('B5c a comma works too', await many.inputValue() === '1½');
  await many.scrollIntoViewIfNeeded(); await t.shot('43-servings');
  const p0 = (await items()).length, m0 = (await mine()).length;
  await page.getByRole('button', { name: /^Add to lunch/ }).click(); await W(500); await t.shot('43-ask');
  check('B5d Add asks whether to save it as an item, with nothing added yet', await ask.count() === 1 && /Oat bar goes in your lunch either way/.test(await ask.innerText()) && await ask.getByRole('button', { name: 'Just add it this once' }).count() === 1 && (await mine()).length === m0, await ask.innerText());
  await ask.getByRole('button', { name: 'Close' }).click(); await W(500);
  check('B5e closing it goes back to the page as it was, nothing added', await ask.count() === 0 && await page.count() === 1 && await page.getByLabel('Item name').inputValue() === 'Oat bar' && (await mine()).length === m0 && (await items()).length === p0);
  await t.addPage();
  now = await mine(); let r = now[now.length - 1], it = (await items()).find(p => p.name === 'Oat bar');
  check('B6 it’s in lunch, with what I typed over the label', r.name === 'Oat bar' && r.slot === 'lunch' && r.qty === 1.5 && r.base.protein === 7 && r.n.kcal === 315 && r.src === 'Item', r);
  check('B7 …and it’s an item, once', !!it && it.n.kcal === 210 && (await items()).length === p0 + 1 && /saved under Items/.test(await pg.locator('body').innerText()), it);
  await btn('Undo').click(); await W(900);
  check('B8 one Undo takes back both', !(await mine()).some(x => x.name === 'Oat bar') && (await items()).length === p0);

  // the same food twice is one item; next time it's one tap
  const again = async (o) => { await btn(/^New food: type/).click(); await W(600); await page.getByLabel('Item name').fill('Oat bar'); await page.getByLabel('Calories in kcal').fill(String(o.kcal)); await t.addPage(o.keep); };
  await again({ kcal: 210 }); await again({ kcal: 210 });
  check('C1 added again with the same numbers: still one item', (await items()).filter(p => p.name === 'Oat bar').length === 1 && (await mine()).filter(x => x.name === 'Oat bar').length === 2);
  await again({ kcal: 230 });
  let oats = (await items()).filter(p => p.name === 'Oat bar');
  check('C2 with other numbers: a second one, told apart by its day', oats.length === 2 && oats.some(p => !p.brand) && oats.some(p => /^Logged 19 Dec 2026/.test(p.brand || '')), oats.map(p => [p.brand, p.n.kcal]));
  await again({ kcal: 250, keep: false }); oats = (await items()).filter(p => p.name === 'Oat bar');
  check('C3 “Just add it this once”: logged, not saved', oats.length === 2 && (await mine()).some(x => x.name === 'Oat bar' && x.base.kcal === 250 && x.src === 'Yours'));
  await btn(/^New food: type/).click(); await W(600); await page.getByLabel('Item name').fill('Mystery bun'); await page.getByRole('button', { name: /^Add to / }).click(); await W(900);
  check('C3a no numbers: nothing to save, so it goes in without asking', await ask.count() === 0 && await page.count() === 0 && (await mine()).some(x => x.name === 'Mystery bun') && !(await items()).some(p => p.name === 'Mystery bun'));
  await t.find().fill('oat bar'); await W(900);
  const k = (await mine()).length;
  await pg.getByRole('button').filter({ hasText: /^Oat bar\s*Item/ }).first().click(); await W(900);
  check('C4 next time it’s one tap, with no page', (await mine()).length === k + 1 && await page.count() === 0);

  // a search result: its page is filled in, and says where the numbers come from
  await t.find().fill('roasted chicken rice'); await W(1000);
  await pg.getByRole('button').filter({ hasText: /^Roasted chicken rice[\s\S]*HPB/ }).first().click(); await W(700);
  check('D1 a dish from the lists opens filled in', await page.getByLabel('Item name').inputValue() === 'Roasted chicken rice' && Number(await val('Calories in kcal')) > 300 && /HPB/.test(await page.getByLabel('Source or note').inputValue()) && !!(await page.getByLabel('One serving').inputValue()));
  await pg.keyboard.press('Escape'); await W(500);
  check('D2 Escape goes back to Log with nothing added', await page.count() === 0 && (await mine()).length === k + 1 && await pg.getByRole('dialog', { name: 'Log food' }).count() === 1);
  await db(() => { window.__failOnce = 'products'; });
  await pg.getByRole('button').filter({ hasText: /^Roasted chicken rice[\s\S]*HPB/ }).first().click(); await W(700); await t.addPage();
  r = (await mine()).slice(-1)[0];
  check('D3 if the item can’t be saved, the food is still logged, and it says so', r.name === 'Roasted chicken rice' && r.src === 'SG FoodID' && /wasn’t saved under Items/.test(await pg.locator('body').innerText()), r);
  await t.find().fill('oat bar'); await W(900); await btn('Edit Oat bar before adding').click(); await W(700);
  check('D4 the pencil opens the saved item to change it first', await pg.getByRole('dialog', { name: 'Item: Oat bar' }).count() === 1);
  await btn('Back to log').click(); await W(400); await t.done();
  await pg.setViewportSize({ width: 320, height: 700 }); await W(400);
  const fits = () => pg.evaluate(() => [...document.querySelectorAll('section[aria-label="Add a meal"] button, [role=dialog][aria-label="Add a food"] button')].every(b => { const q = b.getBoundingClientRect(); return !q.width || (q.right <= innerWidth && q.height >= 43.5 && b.scrollWidth <= b.clientWidth + 1); }));
  check('E1 on a narrow phone nothing is cut and every button is big enough', await fits()); await t.shot('430-add-meal');
  await btn(/^Type or paste a new food/).click(); await W(800); check('E2 …on the new food’s page too', await fits()); await t.shot('431-new-food');
  await btn('Back to log').click(); await W(400); await btn('Close').click(); await W(500); await btn('Scan a barcode for').click(); await W(700);
  check('E3 the barcode button opens the barcode sheet', await pg.getByRole('dialog', { name: 'Barcode' }).count() === 1);
  await pg.keyboard.press('Escape'); await W(500);
  check('E4 Escape closes only that', await pg.getByRole('dialog', { name: 'Barcode' }).count() === 0 && await pg.getByRole('dialog', { name: 'Log food' }).count() === 1);
  check('E5 no page errors', t.errs.length === 0, t.errs);
  await t.b.close();
})();
