const { open } = require('./lib.cjs'); const path = require('path');
// Your own photo of a food shows at the place it's linked to, whenever it was added: on the visit, among the place's
// Photos and under "What you've had here". One taken off the visit stays off.
const T = '2026-12-19', U = 'https://wgtvajhtqubcujqzqkyc.supabase.co/storage/v1/object/public/photos/me/meals/';
const P = (id, x) => ({ id, t: U + id + '-t.webp', f: U + id + '-f.webp', ...x });
const row = (id, name, x) => ({ id, owner: 'me', day: T, slot: 'lunch', name, qty: 1, base: { kcal: 318 }, n: { kcal: 318 }, src: 'Yours', place_id: 'j5', visit_id: 'w1', place_name: 'Odette', photos: [], created_at: T + 'T04:00:0' + id.slice(-1) + 'Z', ...x });
const dish = (name) => ({ name, base: { kcal: 318 }, src: 'Yours', eaters: [0] });
const FOODS = [
  row('f1', 'sliced fish porridge', { photos: [P('late')] }),   // its photo came after it was linked
  row('f2', 'Tart', { photos: [P('off')] }),                    // its photo was taken off the visit since
  row('f3', 'Laksa bowl', { src: 'Item' }),                     // only its item has a picture
  row('f4', 'Plain tea', { slot: 'snack' }),
];
const seed = `(() => { const db = window.__db; db.intake_entries = ${JSON.stringify(FOODS)}; db.intake_settings = [{ owner: 'me', settings: { setup: true, picsOlder: 1, itemVersions: 1 } }];
  db.products = [{ id: 'p1', owner: 'me', name: 'Laksa bowl', brand: null, serving: '1 serving', n: { kcal: 318 }, photo: ${JSON.stringify(P('item'))}, shared: false, from_sample: null, created_at: '2026-12-01' }];
  db.places.find(p => p.id === 'j5').status = 'visited';
  db.visits.push({ id: 'w1', owner: 'me', place_id: 'j5', day: '${T}', slot: 'lunch', s: null, people: [{ name: 'Sam', me: true }], party: 1, dishes: ${JSON.stringify([dish('Sliced fish porridge'), dish('Tart'), dish('Laksa bowl'), dish('Plain tea')])}, photos: [], meals: { logged: ['f1', 'f2', 'f3', 'f4'], foodPh: ['off'] }, legacy: false, created_at: '${T}T05:00:00Z' }); })();`;
(async () => {
  const t = await open({ seed }), { pg, check } = t, W = (ms) => pg.waitForTimeout(ms || 700);
  const visit = () => pg.evaluate(() => JSON.parse(JSON.stringify(__db.visits.find(v => v.id === 'w1'))));
  const goPlace = async () => { await pg.evaluate(() => flGo({ placeId: 'j5' })); await W(900); };
  const goFood = async (n) => { await pg.locator('[data-tour=tab-intake]').click(); await W(900); await pg.meals(); const b = pg.locator('button[aria-expanded]').filter({ hasText: /^(Lunch|Snack)/ }).filter({ hasText: n === 'Plain tea' ? /^Snack/ : /^Lunch/ }).first(); if (await b.getAttribute('aria-expanded') !== 'true') { await b.click(); await W(); } await pg.getByRole('button', { name: new RegExp('^Change or remove ' + n) }).first().click(); await W(); };
  const had = pg.getByRole('region', { name: 'What you’ve had here' }), gallery = pg.getByRole('region', { name: 'Photos of this place' });
  await W(1500); let v = await visit();
  check('P1 a photo already on a linked food is put on its visit, under the visit’s dish, out of the review until ticked', v.photos.length === 1 && v.photos[0].id === 'late' && v.photos[0].dish === 'Sliced fish porridge' && v.photos[0].review === false, v.photos);
  check('P2 one you took off the visit stays off', !v.photos.some(p => p.id === 'off'), v.photos);
  await goPlace(); await had.scrollIntoViewIfNeeded(); await W(300);
  check('P3 “What you’ve had here” shows it', await had.getByRole('button', { name: 'View photo of Sliced fish porridge' }).count() === 1);
  check('P4 …and a dish whose picture is its item’s shows that, as Intake does', await had.getByRole('button', { name: 'View photo of Laksa bowl' }).count() === 1);
  check('P5 the place’s Photos have yours, not the item’s', await gallery.count() === 1 && /late-/.test(await gallery.innerHTML()) && !/item-/.test(await gallery.innerHTML()));
  await t.shot('480-place');
  // one added now, from Intake
  const file = path.join(__dirname, 'label.jpg'), sheet = pg.getByRole('dialog', { name: 'Change this item' });
  await goFood('Plain tea');
  await sheet.locator('input[type=file]').first().setInputFiles(file); await W(3500);
  v = await visit(); const tea = v.photos.find(p => p.dish === 'Plain tea'), e = await pg.evaluate(() => __db.intake_entries.find(r => r.id === 'f4').photos);
  check('P6 a photo added in Intake after the visit was saved goes on the visit', tea && e.length === 1 && e[0].id === tea.id && v.photos.length === 2, [v.photos, e]);
  await pg.keyboard.press('Escape'); await W(500); await goPlace();
  check('P7 …and shows at the place', await had.getByRole('button', { name: 'View photo of Plain tea' }).count() === 1);
  // taken off the food again
  await goFood('Plain tea'); await sheet.getByRole('button', { name: /^Remove (this |the )?photo/i }).first().click(); await W(400);
  const sure = sheet.getByRole('button', { name: /again to remove|Remove it/i }); if (await sure.count()) await sure.first().click();
  await W(2500); v = await visit(); const f4 = await pg.evaluate(() => __db.intake_entries.find(r => r.id === 'f4').photos);
  check('P8 removed from the food, it comes off the visit, and doesn’t come back', v.photos.length === 1 && v.photos[0].id === 'late' && !(f4 || []).some(p => !p.auto), f4); // the item it was kept as still has the picture (auto)
  await pg.keyboard.press('Escape'); await W(400);
  check('P9 no page errors', !t.errs.length, t.errs); await t.b.close();

  const t2 = await open({ seed: seed + `(() => { const v = __db.visits.find(v => v.id === 'w1'); v.photos = [${JSON.stringify(P('late', { dish: 'Sliced fish porridge', review: true }))}]; })();` }), p2 = t2.pg;
  await p2.waitForTimeout(1500); await p2.locator('[data-tour=tab-intake]').click(); await p2.waitForTimeout(900); await p2.meals();
  await p2.locator('button[aria-expanded]').filter({ hasText: /^Lunch/ }).first().click(); await p2.waitForTimeout(700);
  await p2.getByRole('button', { name: /^Change or remove sliced fish/ }).first().click(); await p2.waitForTimeout(600);
  const s2 = p2.getByRole('dialog', { name: 'Change this item' }); await s2.getByRole('button', { name: /^Remove (this |the )?photo/i }).first().click(); await p2.waitForTimeout(2000);
  const v2 = await p2.evaluate(() => __db.visits.find(v => v.id === 'w1').photos);
  t2.check('P10 one in your review stays there when it’s removed from the food', v2.length === 1 && v2[0].id === 'late', v2);
  t2.check('P11 no page errors', !t2.errs.length, t2.errs); await t2.b.close();
})().catch(e => { console.log(String(e.stack || e).slice(0, 900)); process.exit(1); });
