const { open } = require('./lib.cjs');
// Photos everywhere open big (and swipe); a product's item shows the product's picture in its
// sheet; a visit has "Other Photos" at the bottom; a place shows every photo it has (its own and
// every visit's) right on its page, where any one can become the display photo that lists show;
// a visit photo that's a display photo keeps its files when it leaves the visit; and "Who came"
// suggests people on a list with you and people you've been out with.
const U = 'https://wgtvajhtqubcujqzqkyc.supabase.co/storage/v1/object/public/photos/me/';
const ph = (id, dish, review) => `{ id: '${id}', t: '${U}meals/${id}-t.webp', f: '${U}meals/${id}-f.webp', dish: ${dish ? `'${dish}'` : 'null'}${review == null ? '' : ', review: ' + review} }`;
const CW = 'MyProtein Clear Whey (Peach Tea)';
const seed = `(() => {
  const db = window.__db;
  const d = new Date(); const T = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  window.__T = T;
  db.places.find(p => p.id === 'j2b').photos = ['${U}front.webp'];
  db.visits.push({ id: 'vP', owner: 'me', place_id: 'j2b', day: T, slot: 'lunch', s: null, people: [{ name: 'Sam', me: true }, { name: 'Jamie' }], dishes: [{ name: 'Laksa', base: { kcal: 600 }, eaters: [0, 1] }],
    meals: {}, photos: [${ph('lak', 'Laksa', true)}, ${ph('room', null, false)}], legacy: false, created_at: T + 'T12:00:00Z' });
  db.intake_entries = db.intake_entries.filter(e => e.id !== 'e1');
  db.intake_entries.push({ id: 'eC', owner: 'me', day: T, slot: 'breakfast', name: '${CW}', qty: 1, base: { kcal: 85 }, n: { kcal: 85 }, src: 'Product', photos: [], created_at: T + 'T08:00:00Z' });
  db.intake_settings[0].settings.products = [{ id: 'pc', name: '${CW}', brand: 'MyProtein', serving: '1 scoop', n: { kcal: 85 }, fromSample: 'sample-clear-whey', photo: ${ph('cw1')} }];
})();`;
(async () => {
  const t = await open({ seed, pre: 'window.__noProductsTable = true;' }); const { pg, check, db } = t;
  const W = (ms) => pg.waitForTimeout(ms || 600);
  const viewer = () => pg.getByRole('dialog', { name: 'Photo viewer' });
  const bigSrc = async () => viewer().locator('img').getAttribute('src');
  const closeViewer = async () => { await viewer().getByRole('button', { name: 'Close photo' }).click(); await W(200); };
  const mk = await pg.evaluate(async () => { const c = document.createElement('canvas'); c.width = c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#c84'; g.fillRect(0, 0, 200, 200); return c.toDataURL('image/png').split(',')[1]; });
  const file = { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(mk, 'base64') };
  const choose = async (button, f) => { const [fc] = await Promise.all([pg.waitForEvent('filechooser'), button.click()]); await fc.setFiles(f); };

  // ── a product's picture: on the item, in its sheet, in Products; each opens big ──
  await pg.locator('[data-tour=tab-intake]').click(); await W(2000);
  const bf = pg.getByRole('button', { name: /^Breakfast/ }).first();
  if (await bf.getAttribute('aria-expanded') !== 'true') { await bf.click(); await W(); }
  await pg.getByRole('button', { name: 'View photo of ' + CW }).click(); await W(300);
  check('Q1 tapping an item’s photo opens it big', await viewer().count() === 1 && /cw1-f/.test(await bigSrc()));
  await closeViewer();
  await pg.getByRole('button', { name: /Change or remove MyProtein/ }).click(); await W(600);
  check('Q2 the item’s sheet shows the product’s picture (not an empty photo box)', await pg.getByRole('button', { name: 'View the picture of ' + CW }).count() === 1 && await pg.getByText('The product’s picture.', { exact: false }).count() === 1);
  await pg.getByRole('button', { name: 'View the picture of ' + CW }).click(); await W(300);
  check('Q3 …and it opens big', /cw1-f/.test(await bigSrc()));
  await closeViewer();
  await pg.locator('.fl-sheet-bg').click({ position: { x: 20, y: 20 } }); await W(500);
  await pg.getByRole('button', { name: 'Add to Snack' }).click(); await W(800);
  await pg.getByRole('tab', { name: 'Products' }).click(); await W(400);
  await pg.getByRole('button', { name: 'View picture of ' + CW }).click(); await W(300);
  check('Q4 a product’s picture in Products opens big, without adding it', /cw1-f/.test(await bigSrc()) && await pg.getByRole('button', { name: /^Add to snack/ }).count() === 0);
  await closeViewer();
  await pg.getByRole('button', { name: 'Close' }).first().click(); await W(600);

  // ── the place: every photo, right on its page ──
  // open Candlenut (the one with the visit) from Home
  await pg.goto('http://app.test/'); await W(1800);
  await pg.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /Candlenut/.test(x.textContent || '') && /Peranakan|Dempsey/.test(x.textContent || '')); if (b) b.click(); });
  await W(900);
  let gal = pg.getByRole('region', { name: 'Photos of this place' });
  if (!(await gal.count())) { await pg.locator('[data-tour=tab-tables]').click(); await W(700); await pg.getByText('Candlenut', { exact: true }).first().click(); await W(900); gal = pg.getByRole('region', { name: 'Photos of this place' }); }
  check('Q5 the place page shows a Photos section before any review is opened', await gal.count() === 1);
  const thumbs = gal.getByRole('button', { name: /^Open / });
  const names = await thumbs.evaluateAll(bs => bs.map(b => b.getAttribute('aria-label')));
  check('Q6 it has all of them: the place’s own and each visit’s (dish and other)', names.length === 3 && /display photo: Place photo/.test(names[0]) && names.some(n => /Laksa/.test(n)) && names.some(n => /Other photo/.test(n)), names);
  await thumbs.nth(1).click(); await W(300);
  check('Q7 tapping one opens the viewer, which goes through all of them', /2 of 3/.test(await viewer().innerText()));
  await viewer().getByRole('button', { name: 'Next photo' }).click(); await W(200);
  check('Q8 next works', /3 of 3/.test(await viewer().innerText()));
  // swipe right → back one
  await viewer().dispatchEvent('touchstart', { touches: [{ identifier: 1, clientX: 100, clientY: 400 }] });
  await viewer().dispatchEvent('touchend', { changedTouches: [{ identifier: 1, clientX: 260, clientY: 405 }] });
  await W(200);
  check('Q9 swiping moves between photos', /2 of 3/.test(await viewer().innerText()));
  const lakIdx = names.findIndex(n => /Laksa/.test(n));
  await closeViewer(); await thumbs.nth(lakIdx).click(); await W(300);
  await viewer().getByRole('button', { name: /Make display photo/ }).click(); await W(800);
  let s = await db(() => window.__db.places.find(p => p.id === 'j2b').photos);
  check('Q10 “Make display photo” puts that visit photo first on the place (what lists show)', s[0] && /lak-f/.test(s[0]) && s.some(u => /front/.test(u)), s);
  check('Q11 the viewer now says it’s the display photo', await viewer().getByText('Display photo').count() === 1);
  await closeViewer();
  const names2 = await gal.getByRole('button', { name: /^Open / }).evaluateAll(bs => bs.map(b => b.getAttribute('aria-label')));
  check('Q12 the strip marks it as the display photo, first', /display photo: Laksa/.test(names2[0]), names2);
  // back to the place's own photo: the visit photo isn't kept on the place any more
  await gal.getByRole('button', { name: /Place photo/ }).click(); await W(300);
  await viewer().getByRole('button', { name: /Make display photo/ }).click(); await W(800);
  s = await db(() => window.__db.places.find(p => p.id === 'j2b').photos);
  check('Q13 choosing the place’s own photo again leaves just that', s.length === 1 && /front/.test(s[0]), s);
  await closeViewer();
  // add a place photo right here
  const up0 = await pg.evaluate(() => (window.__uploads || []).length);
  await choose(gal.getByRole('button', { name: 'Add photos of this place' }), file);
  await pg.waitForFunction((n) => (window.__uploads || []).length > n, up0, { timeout: 30000 }); await W(800);
  s = await db(() => window.__db.places.find(p => p.id === 'j2b').photos);
  check('Q14 “Add” puts a new photo on the place (uploaded small), display unchanged', s.length === 2 && /front/.test(s[0]) && /^https:/.test(s[1]), s);
  // remove it again from the viewer
  const names3 = await gal.getByRole('button', { name: /^Open / }).evaluateAll(bs => bs.map(b => b.getAttribute('aria-label')));
  await gal.getByRole('button', { name: /^Open / }).nth(names3.findIndex((n, i) => i > 0 && /Place photo/.test(n))).click(); await W(300);
  await viewer().getByRole('button', { name: 'Remove' }).click(); await W(100);
  await viewer().getByRole('button', { name: 'Tap again to remove' }).click(); await W(800);
  s = await db(() => window.__db.places.find(p => p.id === 'j2b').photos);
  check('Q15 a place photo can be removed (two taps)', s.length === 1 && /front/.test(s[0]), s);
  if (await viewer().count()) await closeViewer();

  // the "other" photo as display, then removed from the visit: its files stay
  const otherBtn = gal.getByRole('button', { name: /Other photo/ });
  await otherBtn.click(); await W(300);
  await viewer().getByRole('button', { name: /Make display photo/ }).click(); await W(800);
  await closeViewer();

  // ── the visit: Other Photos at the bottom; Who came suggests people ──
  await pg.getByRole('button', { name: /Lunch/ }).filter({ hasText: /dish/ }).first().click(); await W(1000);
  const other = pg.getByRole('region', { name: 'Other Photos' });
  const order = await pg.evaluate(() => { const h = [...document.querySelectorAll('section')]; const i = h.findIndex(x => /How was it/.test(x.textContent)); const j = h.findIndex(x => x.getAttribute('aria-label') === 'Other Photos'); return [i, j]; });
  check('Q16 “Other Photos” is its own section at the bottom, after the review', await other.count() === 1 && order[1] > order[0], order);
  check('Q17 it holds the photo that isn’t on a dish, with “Include in review?”', await other.getByRole('button', { name: 'Remove photo' }).count() === 1 && await other.getByRole('checkbox', { name: 'Include photo in review?' }).count() === 1);
  await choose(other.getByRole('button', { name: 'Add other photos' }), file);
  await pg.waitForFunction(() => document.querySelectorAll('[aria-label="Other Photos"] button[aria-label="Remove photo"]').length === 2, null, { timeout: 30000 }); await W(300);
  // remove the display one from the visit, add a guest, save
  await other.getByRole('button', { name: 'Remove photo' }).first().click(); await W(200);

  await pg.getByRole('button', { name: 'Add someone' }).click(); await W(800);
  const who = pg.getByRole('group', { name: 'Who else came?' });
  check('Q18 “Add” suggests people on a list with you (not “Guest 1”)', await who.getByRole('button', { name: 'Add Alex, on a list with you' }).count() === 1, await who.innerText().catch(() => ''));
  check('Q19 …but not people already there', await who.getByRole('button', { name: /^Add Jamie/ }).count() === 0);
  await who.getByRole('button', { name: 'Add Alex, on a list with you' }).click(); await W(300);
  await pg.getByRole('button', { name: 'Add someone' }).click(); await W(300);
  await pg.getByRole('group', { name: 'Who else came?' }).getByLabel('Someone else’s name').fill('Priya');
  await pg.getByRole('button', { name: 'Add Priya' }).click(); await W(300);
  await pg.getByRole('button', { name: /Save visit/ }).click(); await W(4500);
  s = await db(() => ({ v: window.__db.visits.find(v => v.id === 'vP'), removed: window.__removed || [] }));
  check('Q20 Alex (with their account) and Priya are saved on the visit', s.v.people.some(p => p.name === 'Alex' && p.uid === 'f1') && s.v.people.some(p => p.name === 'Priya'), s.v.people);
  check('Q21 the new other photo is saved with the visit, off any dish and out of the review', s.v.photos.filter(p => !p.dish).length === 1 && s.v.photos.find(p => !p.dish).review === false && !s.v.photos.some(p => p.id === 'room'), s.v.photos);
  check('Q22 the removed photo is still the place’s display photo, so its files stay', !s.removed.some(x => /room/.test(x)), s.removed);
  check('no page errors', t.errs.length === 0, t.errs);
  await t.shot('170-photo-gallery');
  await t.b.close();

  // a new visit somewhere else: past companions are suggested too
  const t2 = await open({ seed });
  await t2.pg.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /Burnt Ends/.test(x.textContent || '')); if (b) b.click(); }); await t2.pg.waitForTimeout(900);
  t2.check('setup: on Burnt Ends', await t2.pg.getByRole('region', { name: 'Photos of this place' }).count() === 1);
  await t2.pg.getByRole('button', { name: /We went again|log the visit|Log a visit/ }).first().click(); await t2.pg.waitForTimeout(900);
  await t2.pg.getByRole('button', { name: 'Add someone' }).click(); await t2.pg.waitForTimeout(800);
  const w2 = t2.pg.getByRole('group', { name: 'Who else came?' });
  t2.check('Q23 people you went with before are suggested too', await w2.getByRole('button', { name: 'Add Jamie, came before' }).count() === 1 && await w2.getByRole('button', { name: 'Add Alex, on a list with you' }).count() === 1);
  await t2.pg.getByRole('button', { name: 'Add a guest' }).click(); await t2.pg.waitForTimeout(300);
  t2.check('Q24 adding with no name still makes a guest', (await t2.pg.locator('body').innerText()).includes('Guest 1'));
  t2.check('no page errors (2)', t2.errs.length === 0, t2.errs);
  await t2.b.close();
})();
