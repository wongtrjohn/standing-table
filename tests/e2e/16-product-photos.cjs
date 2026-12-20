const { open } = require('./lib.cjs');
// Product pictures and keeping things for next time: your photos of Ensure Plus and
// MyProtein Clear Whey become those products' pictures (once, on your own copies), and
// every item of them shows that same file; logging a product or a saved meal uploads
// nothing; a visit offers "Save as a meal" and "Save as a product" side by side; and a
// photo's files stay while anything still shows it.
const U = 'https://wgtvajhtqubcujqzqkyc.supabase.co/storage/v1/object/public/photos/me/meals/';
const ph = (id, dish, review) => `{ id: '${id}', t: '${U}${id}-t.webp', f: '${U}${id}-f.webp', dish: ${dish ? `'${dish}'` : 'null'}${review == null ? '' : ', review: ' + review} }`;
const CW = 'MyProtein Clear Whey (Peach Tea)', EN = 'Ensure Plus (vanilla)';
const seed = `(() => {
  const db = window.__db;
  const d = new Date(); const T = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const Y = (() => { const x = new Date(d); x.setDate(x.getDate() - 1); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); })();
  window.__T = T;
  db.visits.push({ id: 'vP', owner: 'me', place_id: 'j2b', day: T, slot: 'lunch', s: null, people: [{ name: 'Sam', me: true }], dishes: [{ name: 'Laksa', base: { kcal: 600, protein: 25 }, eaters: [0] }, { name: 'Otah', base: { kcal: 120 }, eaters: [0] }],
    meals: { logged: ['eP'] }, photos: [${ph('lak', 'Laksa', true)}, ${ph('ota', 'Otah', false)}], legacy: false, created_at: T + 'T12:00:00Z' });
  db.intake_entries = db.intake_entries.filter(e => e.id !== 'e1');
  db.intake_entries.push(
    { id: 'eP', owner: 'me', day: T, slot: 'lunch', name: 'Laksa', qty: 1, base: { kcal: 600 }, n: { kcal: 600 }, place_id: 'j2b', visit_id: 'vP', photos: [], created_at: T + 'T12:00:00Z' },
    { id: 'eC', owner: 'me', day: T, slot: 'breakfast', name: '${CW}', qty: 1, base: { kcal: 85, fluid: 400 }, n: { kcal: 85, fluid: 400 }, src: 'Product', photos: [${ph('cw1')}], created_at: T + 'T08:00:00Z' },
    { id: 'eE', owner: 'me', day: T, slot: 'breakfast', name: '${EN}', qty: 1, base: { kcal: 356 }, n: { kcal: 356 }, src: 'Product', photos: [${ph('en1')}], created_at: T + 'T08:01:00Z' },
    { id: 'eE0', owner: 'me', day: Y, slot: 'breakfast', name: '${EN}', qty: 1, base: { kcal: 356 }, n: { kcal: 356 }, src: 'Product', photos: [], created_at: Y + 'T08:01:00Z' });
  db.products = [];
})();`;
(async () => {
  const t = await open({ seed }); const { pg, check, db } = t;
  const W = (ms) => pg.waitForTimeout(ms || 600);
  const ups = () => pg.evaluate(() => (window.__uploads || []).length);
  const removed = () => pg.evaluate(() => window.__removed || []);
  await pg.locator('[data-tour=tab-intake]').click(); await W(2500);

  // ── your photos of the two built-ins become their pictures ──
  let s = await db(() => ({ prods: window.__db.products, eC: window.__db.intake_entries.find(e => e.id === 'eC'), eE: window.__db.intake_entries.find(e => e.id === 'eE') }));
  const pc = s.prods.find(p => p.from_sample === 'sample-clear-whey'), pe = s.prods.find(p => p.from_sample === 'sample-ensure-plus');
  check('P1 MyProtein Clear Whey and Ensure Plus now have your photos as their pictures', pc && pe && pc.photo && pc.photo.id === 'cw1' && pe.photo.id === 'en1' && pc.name === 'MyProtein Clear Whey (Peach Tea)' && pc.n.kcal === 85, s.prods);
  check('P2 …and the photos came off the items (they show the product’s picture instead)', s.eC.photos.length === 0 && s.eE.photos.length === 0, [s.eC.photos, s.eE.photos]);
  await W(3500);
  check('P3 no files removed: the products show them', !(await removed()).some(p => /cw1|en1/.test(p)));
  const bf = pg.getByRole('button', { name: /^Breakfast/ }).first();
  if (await bf.getAttribute('aria-expanded') !== 'true') { await bf.click(); await W(600); }
  const src = async (re) => pg.getByRole('button', { name: re }).first().locator('img').getAttribute('src');
  check('P4 each item shows its product’s picture', /cw1-t/.test(await src(/View photo of MyProtein Clear Whey/)) && /en1-t/.test(await src(/View photo of Ensure Plus/)));

  // ── logging a product: its picture comes along, nothing is uploaded ──
  const up0 = await ups();
  await pg.getByRole('button', { name: 'Add to Snack' }).click(); await W(800);
  await pg.getByRole('tab', { name: 'Products' }).click(); await W(500);
  const cwBtn = pg.locator('button', { hasText: CW }).first();
  check('P5 Products shows its picture', /cw1-t/.test(await pg.getByRole('button', { name: 'View picture of ' + CW }).locator('img').getAttribute('src')));
  await cwBtn.click(); await W(400);
  check('P6 in the basket it shows the picture, no camera needed', await pg.getByRole('button', { name: 'Add a photo of ' + CW }).count() === 0);
  await pg.getByRole('button', { name: /^Add to snack/ }).click(); await W(1000);
  const sn = pg.getByRole('button', { name: /^Snack/ }).first();
  if (await sn.getAttribute('aria-expanded') !== 'true') { await sn.click(); await W(600); }
  check('P7 the logged item shows the same picture, and nothing was uploaded', /cw1-t/.test(await src(/View photo of MyProtein Clear Whey/).catch(() => '')) && await ups() === up0);

  // ── on the visit: Save as a meal / Save as a product, side by side ──
  const lunch = pg.getByRole('button', { name: /^Lunch/ }).first();
  if (await lunch.getAttribute('aria-expanded') !== 'true') { await lunch.click(); await W(600); }
  await pg.getByRole('button', { name: /From your Candlenut/ }).click(); await W(1000);
  await pg.getByRole('button', { name: /Lunch/ }).filter({ hasText: /dishes/ }).first().click(); await W(1000);
  const asMeal = pg.getByRole('button', { name: /^Save as a meal/ }), asProd = pg.getByRole('button', { name: /^Save as a product/ });
  check('P8 the visit offers both, clearly apart', await asMeal.count() === 1 && await asProd.count() === 1 && /Saved/.test(await asMeal.innerText()) && /Products/.test(await asProd.innerText()));
  await asMeal.click(); await W(800);
  s = await db(() => window.__db.saved_meals.slice(-1)[0]);
  check('P9 saved as a meal, with each dish’s photo', s && s.name === 'Candlenut' && s.items.find(i => i.name === 'Laksa').photos[0].id === 'lak' && s.items.find(i => i.name === 'Otah').photos[0].id === 'ota', s);
  await asProd.click(); await W(300);
  await pg.getByRole('group', { name: 'Which dish to save as a product' }).getByRole('button', { name: 'Otah' }).click(); await W(800);
  check('P10 the product starts from the dish: name, numbers and its photo', await pg.getByLabel('Product name').inputValue() === 'Otah' && await pg.getByLabel('Brand').inputValue() === 'Candlenut' && /ota-t/.test(await pg.locator('img[src*="ota-t"]').first().getAttribute('src')));
  await pg.getByRole('button', { name: /^Save product/ }).click(); await W(800);
  s = await db(() => window.__db.products.find(p => p.name === 'Otah'));
  check('P11 saved as a product with the dish’s photo', s && s.photo && s.photo.id === 'ota' && s.n.kcal === 120 && s.serving === '1 dish', s);
  check('P12 it says where to find it', await pg.getByText(/“Otah” saved as a product\. Find it under Products/).count() === 1);

  // remove Laksa's photo from the visit: the saved meal still shows it, so its files stay
  await pg.getByRole('button', { name: 'Remove photo of Laksa' }).click(); await W(300);
  await pg.getByRole('button', { name: /Save visit/ }).click(); await W(4200);
  check('P13 a photo still in a saved meal keeps its files', !(await removed()).some(p => /lak/.test(p)), await removed());

  // ── log the saved meal: its photos come along, nothing uploaded ──
  const up1 = await ups();
  await pg.locator('[data-tour=tab-intake]').click(); await W(800);
  await pg.getByRole('button', { name: 'Add to Dinner' }).click(); await W(800);
  await pg.getByRole('tab', { name: 'Saved' }).click(); await W(400);
  await pg.getByRole('button', { name: /^Candlenut/ }).first().click(); await W(400);
  await pg.getByRole('button', { name: /^Add to dinner/ }).click(); await W(1000);
  s = await db(() => window.__db.intake_entries.filter(e => e.slot === 'dinner' && e.day === window.__T));
  check('P14 logged from Saved: each item points to the same photo, nothing uploaded', s.find(e => e.name === 'Laksa').photos[0].id === 'lak' && s.find(e => e.name === 'Otah').photos[0].id === 'ota' && await ups() === up1, s);

  // ── a logged item → Save as a product ──
  const dn = pg.getByRole('button', { name: /^Dinner/ }).first();
  if (await dn.getAttribute('aria-expanded') !== 'true') { await dn.click(); await W(600); }
  await pg.getByRole('button', { name: /Change or remove Laksa/ }).last().click(); await W(600);
  await pg.getByRole('button', { name: /^Save as a product/ }).click(); await W(800);
  check('P15 an item opens as a new product with its photo', await pg.getByLabel('Product name').inputValue() === 'Laksa' && await pg.locator('img[src*="lak-t"]').count() >= 1);
  await pg.getByRole('button', { name: /^Save product/ }).click(); await W(800);
  s = await db(() => window.__db.products.find(p => p.name === 'Laksa'));
  check('P16 saved with that photo', s && s.photo && s.photo.id === 'lak', s);

  // ── change a product's picture: the old one goes once nothing shows it ──
  await pg.getByRole('button', { name: 'Add to Snack' }).click(); await W(800);
  await pg.getByRole('tab', { name: 'Products' }).click(); await W(400);
  await pg.getByRole('button', { name: 'Edit ' + CW }).click(); await W(600);
  await pg.getByRole('button', { name: /^Remove photo/ }).click(); await W(200);
  await pg.getByRole('button', { name: /^Save$/ }).click(); await W(4200);
  s = await db(() => window.__db.products.find(p => p.from_sample === 'sample-clear-whey'));
  check('P17 picture removed from the product, and its files with it', s && !s.photo && (await removed()).includes('me/meals/cw1-t.webp'), [s, await removed()]);
  check('no page errors', t.errs.length === 0, t.errs);
  await t.shot('160-product-photos');
  await t.b.close();

  // ── before product_photos.sql: no picture on products, logging works ──
  const t2 = await open({ seed, pre: 'window.__noProductPhotos = true;' });
  await t2.pg.locator('[data-tour=tab-intake]').click(); await t2.pg.waitForTimeout(2500);
  const s2 = await t2.db(() => ({ prods: window.__db.products, eC: window.__db.intake_entries.find(e => e.id === 'eC') }));
  t2.check('P18 without the SQL: nothing moved, the photo stays on the item', s2.prods.length === 0 && s2.eC.photos.length === 1, s2);
  await t2.pg.getByRole('button', { name: 'Add to Snack' }).click(); await t2.pg.waitForTimeout(800);
  await t2.pg.getByRole('tab', { name: 'Products' }).click(); await t2.pg.waitForTimeout(400);
  await t2.pg.getByRole('button', { name: 'Edit ' + CW }).click(); await t2.pg.waitForTimeout(500);
  t2.check('P19 without the SQL: no picture button on products', await t2.pg.getByRole('button', { name: 'Add a picture of this product' }).count() === 0);
  t2.check('no page errors (no SQL)', t2.errs.length === 0, t2.errs);
  await t2.b.close();

  // ── no products table (products.sql never run): products live in your settings, with pictures ──
  const t3 = await open({ seed, pre: 'window.__noProductsTable = true;' }); const p3 = t3.pg;
  await p3.locator('[data-tour=tab-intake]').click(); await p3.waitForTimeout(2500);
  let s3 = await t3.db(() => ({ prods: (window.__db.intake_settings[0].settings.products || []), eC: window.__db.intake_entries.find(e => e.id === 'eC'), eE: window.__db.intake_entries.find(e => e.id === 'eE') }));
  const qc = s3.prods.find(p => p.fromSample === 'sample-clear-whey'), qe = s3.prods.find(p => p.fromSample === 'sample-ensure-plus');
  t3.check('P20 no products table: the two pictures go on your products in settings', qc && qe && qc.photo.id === 'cw1' && qe.photo.id === 'en1' && s3.eC.photos.length === 0 && s3.eE.photos.length === 0, s3);
  const bf3 = p3.getByRole('button', { name: /^Breakfast/ }).first();
  if (await bf3.getAttribute('aria-expanded') !== 'true') { await bf3.click(); await p3.waitForTimeout(600); }
  t3.check('P21 …and the items show them', /cw1-t/.test(await p3.getByRole('button', { name: /View photo of MyProtein Clear Whey/ }).first().locator('img').getAttribute('src')));
  await p3.evaluate((U) => { window.releasePhotos([{ id: 'cw1', t: U + 'cw1-t.webp', f: U + 'cw1-f.webp' }, { id: 'gone', t: U + 'gone-t.webp', f: U + 'gone-f.webp' }], 0); }, U);
  await p3.waitForTimeout(1500);
  const rm3 = await p3.evaluate(() => window.__removed || []);
  t3.check('P22 a picture on a product in settings keeps its files; an unused photo’s go', !rm3.some(x => /cw1/.test(x)) && rm3.some(x => /gone-t/.test(x)), rm3);
  await p3.getByRole('button', { name: 'Add to Snack' }).click(); await p3.waitForTimeout(800);
  await p3.getByRole('tab', { name: 'Products' }).click(); await p3.waitForTimeout(400);
  t3.check('P23 Products shows the picture', /cw1-t/.test(await p3.getByRole('button', { name: 'View picture of ' + CW }).locator('img').getAttribute('src')));
  t3.check('no page errors (no products table)', t3.errs.length === 0, t3.errs);
  await t3.b.close();
})();
