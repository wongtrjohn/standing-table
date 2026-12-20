const { open } = require('./lib.cjs');
// Meal photos: a huge, hard-to-shrink photo is still uploaded small (full ≤ 110 KB,
// thumbnail ≤ 16 KB, WebP/JPEG, cached a year) on an Intake meal and on a visit;
// the meal shows its review's photos; removed photos lose their files; and
// without meal_photos.sql nothing about photos shows.
const U = 'https://wgtvajhtqubcujqzqkyc.supabase.co/storage/v1/object/public/photos/me/meals/';
const seed = `(() => {
  const db = window.__db;
  const d = new Date(); const T = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  window.__T = T;
  db.visits.push({ id: 'vP', owner: 'me', place_id: 'j2b', day: T, slot: 'lunch', s: null, people: [{ name: 'Sam', me: true }], dishes: [{ name: 'Laksa', base: { kcal: 600 }, eaters: [0] }, { name: 'Otah', base: { kcal: 120 }, eaters: [0] }],
    meals: { logged: ['eP'] }, photos: [{ id: 'old1', t: '${U}old1-t.webp', f: '${U}old1-f.webp', dish: 'Otah' }], legacy: false, created_at: T + 'T12:00:00Z' });
  db.intake_entries.push({ id: 'eP', owner: 'me', day: T, slot: 'lunch', name: 'Laksa', qty: 1, base: { kcal: 600 }, n: { kcal: 600 }, place_id: 'j2b', visit_id: 'vP', created_at: T + 'T12:00:00Z' });
  db.intake_entries = db.intake_entries.filter(e => e.id !== 'e1');
  db.intake_photos = [];
})();`;
// a 12 MP photo of pure noise at top quality: far bigger and harder to shrink than a real one
async function bigPhoto(pg) {
  const b64 = await pg.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 4032; c.height = 3024;
    const g = c.getContext('2d'); const im = g.createImageData(4032, 3024);
    for (let i = 0; i < im.data.length; i++) im.data[i] = (i % 4 === 3) ? 255 : (Math.random() * 256) | 0;
    g.putImageData(im, 0, 0);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.97));
    window.__bigSize = blob.size;
    return await new Promise(r => { const f = new FileReader(); f.onload = () => r(String(f.result).split(',')[1]); f.readAsDataURL(blob); });
  });
  return { name: 'IMG_0001.JPG', mimeType: 'image/jpeg', buffer: Buffer.from(b64, 'base64') };
}
const ups = (pg) => pg.evaluate(() => window.__uploads || []);
(async () => {
  const t = await open({ seed }); const { pg, check, db } = t;
  const W = (ms) => pg.waitForTimeout(ms || 600);
  const file = await bigPhoto(pg);
  console.log('   test photo: ' + Math.round(file.buffer.length / 1024) + ' KB, 4032×3024');

  // ── Intake: the meal shows its review's photo, and takes its own ──
  await pg.locator('[data-tour=tab-intake]').click(); await W(1000);
  const lunch = pg.getByRole('button', { name: /^Lunch/ }).first();
  check('M1 meal header shows a photo', await lunch.locator('img').count() === 1);
  await lunch.click(); await W(800);
  check('M2 review photos shown on the meal', await pg.getByText('From your review of Candlenut').count() === 1);
  await pg.locator('input[type=file]').first().setInputFiles(file);
  await pg.waitForFunction(() => (window.__db.intake_photos || []).length === 1, null, { timeout: 30000 });
  let u = await ups(pg);
  const full = u.find(x => /-f\.(webp|jpg)$/.test(x.path)), thumb = u.find(x => /-t\.(webp|jpg)$/.test(x.path));
  console.log('   uploaded: full ' + (full && Math.round(full.size / 1024)) + ' KB, thumbnail ' + (thumb && Math.round(thumb.size / 1024)) + ' KB, ' + (full && full.type));
  check('M3 two files: full and thumbnail, in my meals folder', u.length === 2 && full && thumb && full.path.startsWith('me/meals/'), u);
  check('M4 full photo ≤ 110 KB', full && full.size <= 110 * 1024, full);
  check('M5 thumbnail ≤ 16 KB', thumb && thumb.size <= 16 * 1024, thumb);
  check('M6 WebP or JPEG only, kept a year by phones', u.every(x => /^image\/(webp|jpeg)$/.test(x.type) && x.contentType === x.type && x.cacheControl === '31536000'), u);
  let row = await db(() => ({ ...window.__db.intake_photos[0], T: window.__T }));
  check('M7 meal photo saved for the day and meal', row.day === row.T && row.slot === 'lunch' && row.photos.length === 1 && !!row.photos[0].t && !!row.photos[0].f && !row.photos[0]._local && !row.photos[0]._busy, row);
  // remove it: the row goes and so do both files
  await pg.getByRole('button', { name: /^Remove photo/ }).first().click(); await W(800);
  row = await db(() => ({ rows: window.__db.intake_photos.length, removed: window.__removed || [] }));
  check('M8 removing deletes the row and both files', row.rows === 0 && row.removed.filter(p => p.startsWith('me/meals/')).length === 2, row);

  // ── Visit: add a photo, tag it, drop the old one, save ──
  await pg.getByRole('button', { name: /From your Candlenut/ }).click(); await W(1000);
  await pg.getByRole('button', { name: /Lunch/ }).filter({ hasText: /dishes/ }).first().click(); await W(1000);
  check('M9 visit has a Photos section with its photo', await pg.getByText('Photos', { exact: true }).count() === 1 && await pg.getByRole('button', { name: 'Open photo of Otah' }).count() === 1);
  const before = (await ups(pg)).length;
  await pg.locator('input[type=file]').first().setInputFiles(file);
  await pg.waitForFunction((n) => (window.__uploads || []).length >= n + 2, before, { timeout: 30000 }); await W(400);
  await pg.getByLabel('Which dish is this?').nth(1).selectOption('Laksa');
  await pg.getByRole('button', { name: 'Remove photo of Otah' }).click(); await W();
  const removedBefore = await db(() => (window.__removed || []).length);
  check('M10 a saved photo keeps its files until the visit is saved', removedBefore === 2);
  await pg.getByRole('button', { name: /Save visit/ }).click(); await W(1200);
  const v = await db(() => ({ v: window.__db.visits.find(x => x.id === 'vP'), removed: window.__removed || [] }));
  check('M11 visit saved with the new, tagged photo only', v.v.photos.length === 1 && v.v.photos[0].dish === 'Laksa' && /\/me\/meals\//.test(v.v.photos[0].f) && !v.v.photos[0]._local, v.v.photos);
  check('M12 the removed photo’s files deleted on save', v.removed.includes('me/meals/old1-t.webp') && v.removed.includes('me/meals/old1-f.webp'), v.removed);
  check('M13 place page shows the visit’s photo', await pg.locator('button:has-text("dishes") img').count() >= 1);
  u = (await ups(pg)).slice(before);
  check('M14 visit photo shrunk the same way', u.length === 2 && u.every(x => x.size <= 110 * 1024) && u.some(x => /-t\./.test(x.path) && x.size <= 16 * 1024), u);
  check('no page errors', t.errs.length === 0, t.errs);
  await t.shot('140-meal-photos');
  await t.b.close();

  // ── Before meal_photos.sql: no photo buttons, everything else works ──
  const t2 = await open({ seed, pre: 'window.__noPhotos = true;' });
  await t2.pg.locator('[data-tour=tab-intake]').click(); await t2.pg.waitForTimeout(1000);
  await t2.pg.getByRole('button', { name: /^Lunch/ }).first().click(); await t2.pg.waitForTimeout(800);
  t2.check('M15 without the SQL: no photo picker on meals', await t2.pg.getByRole('button', { name: 'Add photos' }).count() === 0 && await t2.pg.locator('input[type=file]').count() === 0);
  await t2.pg.getByRole('button', { name: /From your Candlenut/ }).click(); await t2.pg.waitForTimeout(1000);
  await t2.pg.getByRole('button', { name: /Lunch/ }).filter({ hasText: /dishes/ }).first().click(); await t2.pg.waitForTimeout(1000);
  t2.check('M16 without the SQL: no Photos section on visits', await t2.pg.getByText('Photos', { exact: true }).count() === 0);
  await t2.pg.getByRole('button', { name: /Save visit/ }).click(); await t2.pg.waitForTimeout(1000);
  const vv = await t2.db(() => window.__db.visits.find(x => x.id === 'vP'));
  t2.check('M17 without the SQL: visit saves without a photos field', vv && !('photos' in vv && vv.photos !== undefined && vv.photos.length === 0) , vv);
  t2.check('no page errors (no SQL)', t2.errs.length === 0, t2.errs);
  await t2.b.close();
})();
