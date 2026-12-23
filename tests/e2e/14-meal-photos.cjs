const { open } = require('./lib.cjs');
// Photos belong to what you ate: a photo added while logging a product goes on that item,
// shrunk small whatever its size (full ≤ 110 KB, thumbnail ≤ 16 KB, WebP/JPEG, kept a year);
// an item logged from a visit shows its dish's review photos; on a visit each dish takes
// photos and you choose which go in the review; removed photos lose their files, except
// when Undo brings the item back; and without the SQL no photo buttons show.
const U = 'https://wgtvajhtqubcujqzqkyc.supabase.co/storage/v1/object/public/photos/me/meals/';
const ph = (id, dish, review) => `{ id: '${id}', t: '${U}${id}-t.webp', f: '${U}${id}-f.webp', dish: ${dish ? `'${dish}'` : 'null'}${review == null ? '' : ', review: ' + review} }`;
const seed = `(() => {
  const db = window.__db;
  const d = new Date(); const T = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  window.__T = T;
  db.visits.push({ id: 'vP', owner: 'me', place_id: 'j2b', day: T, slot: 'lunch', s: null, people: [{ name: 'Sam', me: true }], dishes: [{ name: 'Laksa', base: { kcal: 600 }, eaters: [0] }, { name: 'Otah', base: { kcal: 120 }, eaters: [0] }],
    meals: { logged: ['eP'] }, photos: [${ph('old1', 'Laksa')}, ${ph('old2', 'Otah', false)}], legacy: false, created_at: T + 'T12:00:00Z' });
  db.intake_entries = db.intake_entries.filter(e => e.id !== 'e1');
  db.intake_entries.push({ id: 'eP', owner: 'me', day: T, slot: 'lunch', name: 'Laksa', qty: 1, base: { kcal: 600 }, n: { kcal: 600 }, place_id: 'j2b', visit_id: 'vP', photos: [], created_at: T + 'T12:00:00Z' });
})();`;
// a 12 MP photo of pure noise at top quality: far bigger and harder to shrink than a real one
async function bigPhoto(pg) {
  const b64 = await pg.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 4032; c.height = 3024;
    const g = c.getContext('2d'); const im = g.createImageData(4032, 3024);
    for (let i = 0; i < im.data.length; i++) im.data[i] = (i % 4 === 3) ? 255 : (Math.random() * 256) | 0;
    g.putImageData(im, 0, 0);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.97));
    return await new Promise(r => { const f = new FileReader(); f.onload = () => r(String(f.result).split(',')[1]); f.readAsDataURL(blob); });
  });
  return { name: 'IMG_0001.JPG', mimeType: 'image/jpeg', buffer: Buffer.from(b64, 'base64') };
}
const CW = 'MyProtein Clear Whey (Peach Tea)';
(async () => {
  const t = await open({ seed }); const { pg, check, db } = t;
  const W = (ms) => pg.waitForTimeout(ms || 600);
  const ups = () => pg.evaluate(() => window.__uploads || []);
  const choose = async (button, file) => { const [fc] = await Promise.all([pg.waitForEvent('filechooser'), button.click()]); await fc.setFiles(file); };
  const file = await bigPhoto(pg);
  console.log('   test photo: ' + Math.round(file.buffer.length / 1024) + ' KB, 4032×3024');

  // ── Logging a product with a photo of it ──
  await pg.locator('[data-tour=tab-intake]').click(); await W(1000); await pg.meals();
  await pg.getByRole('button', { name: 'Add to Breakfast' }).click(); await W(800);
  await pg.getByRole('tab', { name: 'Items' }).click(); await W(500);
  const cw = pg.locator('button', { hasText: CW }).first();
  check('C1 Clear Whey renamed, and no sample tag on it or Ensure Plus (Resource keeps one)',
    await cw.count() === 1 && !/sample/.test(await cw.innerText()) && !/sample/.test(await pg.locator('button', { hasText: 'Ensure Plus (vanilla)' }).first().innerText()) && /sample/.test(await pg.locator('button', { hasText: 'Resource Fruit' }).first().innerText()));
  await choose(pg.getByRole('button', { name: 'Take a photo of the food' }), file);
  await pg.waitForFunction(() => (window.__uploads || []).length === 2, null, { timeout: 30000 }); await W(300);
  check('C2 the photo waits for its food, and says so', /Photo ready\. Pick the food and it goes with it\./.test(await pg.getByRole('dialog', { name: 'Log food' }).innerText()));
  await cw.click(); await W(1000); await t.done();
  let u = await ups();
  const full = u.find(x => /-f\.(webp|jpg)$/.test(x.path)), thumb = u.find(x => /-t\.(webp|jpg)$/.test(x.path));
  console.log('   uploaded: full ' + (full && Math.round(full.size / 1024)) + ' KB, thumbnail ' + (thumb && Math.round(thumb.size / 1024)) + ' KB, ' + (full && full.type));
  check('M1 two files: full and thumbnail, in my meals folder', u.length === 2 && full && thumb && full.path.startsWith('me/meals/'), u);
  check('M2 full photo ≤ 110 KB', full && full.size <= 110 * 1024, full);
  check('M3 thumbnail ≤ 16 KB', thumb && thumb.size <= 16 * 1024, thumb);
  check('M4 WebP or JPEG only, kept a year by phones', u.every(x => /^image\/(webp|jpeg)$/.test(x.type) && x.contentType === x.type && x.cacheControl === '31536000'), u);
  let row = await db(() => window.__db.intake_entries.find(e => e.slot === 'breakfast' && e.day === window.__T));
  check('M5 the photo is saved on the item, not the meal', row && row.name === 'MyProtein Clear Whey (Peach Tea)' && row.photos.length === 1 && !!row.photos[0].t && !row.photos[0]._local && !('_busy' in row.photos[0]), row);
  const bf = pg.getByRole('button', { name: /^Breakfast/ }).first();
  check('M6 meal header shows the item’s photo', await bf.locator('img').count() === 1);
  if (await bf.getAttribute('aria-expanded') !== 'true') { await bf.click(); await W(600); }
  check('M7 the item row shows its photo', await pg.getByRole('button', { name: /Change or remove MyProtein Clear Whey \(Peach Tea\), 1 photo/ }).count() === 1 && await pg.getByRole('button', { name: /View photo of MyProtein Clear Whey/ }).locator('img').count() === 1);

  // remove the item, then Undo: its photo comes back and its files stay
  await pg.getByRole('button', { name: /Change or remove MyProtein/ }).click(); await W(500);
  const rm = pg.getByRole('button', { name: /Remove from Breakfast|Tap again to remove it/ });
  await rm.click(); await W(200); await rm.click(); await W(600);
  await pg.getByRole('button', { name: 'Undo' }).click(); await W(1000);
  row = await db(() => window.__db.intake_entries.find(e => e.slot === 'breakfast' && e.day === window.__T));
  check('M8 Undo brings the item back with its photo', row && row.photos && row.photos.length === 1, row);

  // ── An item logged from a visit shows its dish's review photo ──
  const lunch = pg.getByRole('button', { name: /^Lunch/ }).first();
  if (await lunch.getAttribute('aria-expanded') !== 'true') { await lunch.click(); await W(600); }
  const laksaRow = pg.getByRole('button', { name: /Change or remove Laksa, 1 photo/ });
  check('M9 Laksa (from the visit) shows its review photo; Otah’s photo isn’t on it', await laksaRow.count() === 1 && await pg.getByRole('button', { name: 'View photo of Laksa' }).locator('img').getAttribute('src').then(s => /old1-t/.test(s)));
  await laksaRow.click(); await W(600);
  check('M10 its sheet shows the review photo', await pg.getByText('From your review of Candlenut').count() === 1);
  const before = (await ups()).length;
  await choose(pg.getByRole('button', { name: 'Add a photo of Laksa' }), file);
  await pg.waitForFunction(() => (window.__db.intake_entries.find(e => e.id === 'eP').photos || []).filter(p => !p.auto).length === 1, null, { timeout: 30000 });
  u = (await ups()).slice(before);
  check('M11 item photo shrunk the same way', u.length === 2 && u.every(x => x.size <= 110 * 1024) && u.some(x => /-t\./.test(x.path) && x.size <= 16 * 1024), u);
  await pg.getByRole('button', { name: /^Remove photo/ }).click(); await W(4000); // files go once nothing shows them (checked after 3 s)
  let s = await db(() => ({ e: window.__db.intake_entries.find(e => e.id === 'eP'), removed: window.__removed || [] }));
  check('M12 removing it clears it from the item and deletes both files', s.e.photos.length === 0 && s.removed.filter(p => p.startsWith('me/meals/') && !/old/.test(p)).length === 2, s);
  await pg.locator('.fl-sheet-bg').click({ position: { x: 20, y: 20 } }); await W(500); // tap outside the sheet

  // ── The visit: a photo on each dish, then “Include in review?” ──
  await pg.getByRole('button', { name: /From your Candlenut/ }).click(); await W(1000);
  await t.openVisit(/lunch/);
  const inc = (d) => pg.getByRole('checkbox', { name: 'Include photo of ' + d + ' in review?' });
  await t.dishSheet('Laksa');
  const lak = [await inc('Laksa').getAttribute('aria-checked'), await pg.getByRole('button', { name: 'Add a photo of Laksa' }).count()];
  await t.closeSheet('Laksa'); await t.dishSheet('Otah');
  const ota = [await inc('Otah').getAttribute('aria-checked'), await pg.getByRole('button', { name: 'Add a photo of Otah' }).count()];
  check('M13 each dish’s page has its photo; the older one is in the review, the other isn’t', lak[0] === 'true' && ota[0] === 'false', [lak, ota]);
  check('M14 each dish offers a photo', lak[1] === 1 && ota[1] === 1, [lak, ota]);
  const before2 = (await ups()).length;
  await pg.getByRole('button', { name: 'Remove photo of Otah' }).click(); await W(300);
  await choose(pg.getByRole('button', { name: 'Add a photo of Otah' }), file);
  await pg.waitForFunction((n) => (window.__uploads || []).length >= n + 2, before2, { timeout: 30000 }); await W(400);
  check('M15 a new dish photo starts out of the review', await inc('Otah').getAttribute('aria-checked') === 'false');
  await inc('Otah').click(); await t.closeSheet('Otah'); await t.dishSheet('Laksa'); await inc('Laksa').click(); await t.closeSheet('Laksa');
  check('M16 removed photo keeps its files until the visit is saved', !(await db(() => window.__removed || [])).some(p => /old2/.test(p)));
  await t.save(4200);
  s = await db(() => ({ v: window.__db.visits.find(x => x.id === 'vP'), removed: window.__removed || [] }));
  const vp = s.v.photos;
  check('M17 saved: Laksa’s photo now out of the review, Otah’s new one in', vp.length === 2 && vp.find(p => p.id === 'old1').review === false && vp.some(p => p.id !== 'old1' && p.dish === 'Otah' && p.review === true && !p._local), vp);
  check('M18 the removed photo’s files deleted on save', s.removed.includes('me/meals/old2-t.webp') && s.removed.includes('me/meals/old2-f.webp'), s.removed);
  const newId = vp.find(p => p.dish === 'Otah').id;
  check('M19 place page shows the photo that’s in the review', await pg.getByRole('region', { name: 'Your visits' }).locator('img').first().getAttribute('src').then(x => x.includes(newId)));

  // the item's photo deleted 20 s after removal unless Undo: Undo happened, so the files stay
  await pg.waitForTimeout(21000);
  check('M20 after Undo the item’s photo files were kept', !(await db(() => window.__removed || [])).some(p => u.length && p === row.photos[0].t.split('/photos/')[1]), await db(() => window.__removed));
  check('no page errors', t.errs.length === 0, t.errs);
  await t.shot('140-meal-photos');
  await t.b.close();

  // ── Before the SQL: no photo buttons, everything else works ──
  const t2 = await open({ seed, pre: 'window.__noPhotos = true;' });
  const p2 = t2.pg;
  await p2.locator('[data-tour=tab-intake]').click(); await p2.waitForTimeout(1000); await p2.meals();
  await p2.getByRole('button', { name: 'Add to Breakfast' }).click(); await p2.waitForTimeout(800);
  await p2.getByRole('tab', { name: 'Items' }).click(); await p2.waitForTimeout(400);
  t2.check('M21 without the SQL: no photo button when logging', await p2.getByRole('button', { name: /Add a photo of|Take a photo/ }).count() === 0);
  await p2.locator('button', { hasText: CW }).first().click(); await p2.waitForTimeout(1000); await t2.done();
  const r2 = await t2.db(() => window.__db.intake_entries.find(e => e.slot === 'breakfast' && e.day === window.__T));
  t2.check('M22 without the SQL: the item is logged without a photos field', r2 && !('photos' in r2), r2);
  await p2.getByRole('button', { name: /^Lunch/ }).first().click(); await p2.waitForTimeout(600);
  await p2.getByRole('button', { name: /Change or remove Laksa/ }).click(); await p2.waitForTimeout(500);
  t2.check('M23 without the SQL: no photos in the item sheet', await p2.getByText('Photos of this').count() === 0);
  t2.check('no page errors (no SQL)', t2.errs.length === 0, t2.errs);
  await t2.b.close();
})();
