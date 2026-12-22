const { open } = require('./lib.cjs');
// A visit can take dishes from your saved items (their numbers and picture come too), and
// saved meals and saved items read as two different things: "Meals" and "Items", each with
// its own colour, icon and one line saying what it is. Old logs that say "Product" read "Item".
const U = 'https://wgtvajhtqubcujqzqkyc.supabase.co/storage/v1/object/public/photos/me/meals/';
const KOPI = 'Kopi O Kosong (can)', EN = 'Ensure Plus (vanilla)';
const seed = `(() => {
  const db = window.__db;
  const d = new Date(); const T = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  db.products = [{ id: 'pk', owner: 'me', name: '${KOPI}', brand: 'Nanyang', serving: '1 can', n: { kcal: 12, fluid: 240 }, photo: { id: 'kopi', t: '${U}kopi-t.webp', f: '${U}kopi-f.webp' }, created_at: T + 'T07:00:00Z' }];
  db.intake_entries.push({ id: 'eOld', owner: 'me', day: T, slot: 'breakfast', name: 'Milo Kosong', qty: 1, base: { kcal: 40 }, n: { kcal: 40 }, src: 'Product', photos: [], created_at: T + 'T07:30:00Z' });
})();`;
(async () => {
  const t = await open({ seed }); const { pg, check, db } = t;
  const W = (ms) => pg.waitForTimeout(ms || 600);
  const body = () => pg.locator('body').innerText();

  // ── a new visit: add dishes from your saved items ───────────────────────────────
  await pg.locator('[data-tour=tab-overview]').click(); await W(800);
  await pg.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /Candlenut/.test(x.textContent || '') && /Peranakan|Dempsey/.test(x.textContent || '')); if (b) b.click(); }); await W(900);
  await pg.getByRole('button', { name: /We went again|log the visit|Log a visit|Write the review/ }).first().click(); await W(900);
  await pg.getByRole('radio', { name: 'Lunch' }).click(); await W(300);
  check('V1 “What you ate” offers your saved items', /Type each dish, or add from your saved items\./.test(await body()) && await pg.getByRole('button', { name: /^Add from my saved items/ }).count() === 1);
  await pg.getByRole('button', { name: /^Add from my saved items/ }).click(); await W(600);
  const sheet = pg.getByRole('dialog', { name: 'Your saved items' });
  check('V2 a sheet of your items, saying what an item is', await sheet.count() === 1 && await sheet.getByRole('note', { name: 'What an item is' }).count() === 1);
  check('V3 picking only: no New, no edit pencils', await sheet.getByRole('button', { name: /^New$/ }).count() === 0 && await sheet.getByRole('button', { name: /^Edit / }).count() === 0);
  check('V4 your item shows its picture, and the built-ins are there too', await sheet.getByRole('button', { name: 'View picture of ' + KOPI }).count() === 1 && await sheet.getByRole('button', { name: 'Add ' + EN }).count() === 1);
  await sheet.getByRole('button', { name: 'Add ' + KOPI }).click(); await W(300);
  check('V5 tapping one adds it and ticks it; the sheet stays open for more', await sheet.getByRole('button', { name: KOPI + ', added' }).count() === 1 && await sheet.count() === 1);
  await sheet.getByRole('button', { name: 'Add ' + EN }).click(); await W(300);
  await sheet.getByRole('button', { name: EN + ', added' }).click(); await W(300);
  check('V6 the Done button counts the dishes (no double from a second tap)', await sheet.getByRole('button', { name: /^Done · 2 dishes$/ }).count() === 1);
  await t.shot('200-visit-items-sheet');
  await sheet.getByRole('button', { name: /^Done/ }).click(); await W(400);
  const txt = await body();
  check('V7 both are dishes, with their numbers from the item', /Kopi O Kosong \(can\)/.test(txt) && /A serving · Item/.test(txt) && /Nutrition of Kopi O Kosong \(can\): 12 kcal/.test(await pg.getByRole('button', { name: /^Nutrition of Kopi/ }).getAttribute('aria-label')) && /Ensure Plus \(vanilla\)/.test(txt), txt.slice(0, 900));
  check('V8 the item’s picture shows on its dish', await pg.getByRole('button', { name: 'View picture of ' + KOPI }).count() === 1);
  await pg.getByLabel('Dish name').fill('Ayam buah keluak'); await pg.getByRole('button', { name: 'Add dish' }).click(); await W(300);
  await t.shot('201-visit-items-dishes');
  await pg.getByRole('button', { name: /Save visit/ }).click(); await W(1800);
  const v = await db(() => __db.visits.filter(x => x.place_id && (x.dishes || []).some(d => d.name === 'Kopi O Kosong (can)')));
  const ds = v[0] && v[0].dishes;
  check('V9 saved with the item’s numbers', v.length === 1 && ds.length === 3 && ds[0].src === 'Item' && ds[0].base.kcal === 12 && ds[1].base && ds[1].base.kcal > 0 && ds[2].name === 'Ayam buah keluak', ds);

  // ── Log food: Meals and Items, told apart ───────────────────────────────────────
  await pg.locator('[data-tour=tab-intake]').click(); await W(1500);
  const bf = pg.getByRole('button', { name: /^Breakfast/ }).first();
  if (await bf.count() && await bf.getAttribute('aria-expanded') !== 'true') { await bf.click(); await W(600); }
  const it = await body();
  check('L0 a food logged as “Product” before now reads “Item”', /1 serving · Item/.test(it) && !/· Product/.test(it), it.slice(0, 1200));
  await pg.getByRole('button', { name: /^Log food|^Log$|^Add food/ }).first().click(); await W(800);
  check('L1 the tabs are Meals and Items', await pg.getByRole('tab', { name: 'Meals' }).count() === 1 && await pg.getByRole('tab', { name: 'Items' }).count() === 1 && await pg.getByRole('tab', { name: 'Products' }).count() === 0);
  await pg.getByRole('tab', { name: 'Meals' }).click(); await W(300);
  check('L2 Meals says what a meal is', /Meals are a few foods eaten together, saved as one and added all at once\./.test(await body()));
  await pg.getByRole('tab', { name: 'Items' }).click(); await W(300);
  check('L3 Items says what an item is, and still has New', /Items are one food each — a drink, a bar, a scoop, a dish — logged by the serving\./.test(await body()) && await pg.getByRole('button', { name: /^New$/ }).count() === 1);
  await t.shot('202-log-items-tab');
  check('L4 the search says items, not products', await pg.getByLabel('Search meals, items and foods').count() === 1);
  await pg.getByLabel('Search meals, items and foods').fill('kopi o kosong'); await W(800);
  check('L5 search results head “Items”, each “Item · …”', /Item · ([^·\n]+ · )?1 can/.test(await body()));
  check('no app errors', !t.errs.length, t.errs);
  await t.b.close();
})();
