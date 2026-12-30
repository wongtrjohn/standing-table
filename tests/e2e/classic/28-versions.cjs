const { open } = require('../lib.cjs');
// Search results are templates: no picture, and nothing changes them. A photo or changed numbers
// make your own version, a saved item; two places' sliced fish porridge are two items, even with the
// same numbers. Everything logged so far is sorted out once, and listed to look over.
const U = 'https://wgtvajhtqubcujqzqkyc.supabase.co/storage/v1/object/public/photos/me/meals/';
const ph = (id, dish) => `{ id: '${id}', t: '${U}${id}-t.webp', f: '${U}${id}-f.webp'${dish ? `, dish: '${dish}', review: true` : ''} }`;
const foods = require('../../../sg-foods.json');
const tmpl = (name) => { const r = foods.items.find(x => x[1] === name), n = {}; r[8].forEach((v, i) => { if (v != null) n[foods.keys[i]] = v; }); if (r[7]) n.fluid = r[7]; return n; };
const SFP = tmpl('Sliced fish porridge'), CP = tmpl('Chicken porridge'), LAKSA = tmpl('Laksa');
const seed = `(() => {
  const db = window.__db, SFP = ${JSON.stringify(SFP)}, CP = ${JSON.stringify(CP)}, LAKSA = ${JSON.stringify(LAKSA)};
  const d = new Date(), at = (n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() - n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  window.__T = at(0);
  const e = (id, day, slot, name, n, x) => ({ id, owner: 'me', day: at(day), slot, name, qty: 1, base: n, n, src: 'SG FoodID', photos: [], place_id: null, visit_id: null, created_at: at(day) + 'T0' + (day % 9) + ':00:00Z', ...x });
  db.products = [];
  db.visits.push({ id: 'vA', owner: 'me', place_id: 'j2b', day: at(3), slot: 'lunch', s: null, people: [{ name: 'Sam', me: true }], meals: {}, legacy: false, created_at: at(3) + 'T12:00:00Z',
    dishes: [{ name: 'Laksa', base: LAKSA, src: 'SG FoodID', eaters: [0] }, { name: 'Kopi', base: null, src: null, eaters: [0] }], photos: [${ph('lak', 'Laksa')}] });
  db.intake_entries = [
    e('a', 0, 'lunch', 'Sliced fish porridge', SFP, { place_id: 'j4', photos: [${ph('pA')}] }),
    e('b', 0, 'lunch', 'Sliced fish porridge', SFP, { place_name: 'Zhen Zhen', photos: [${ph('pB')}] }),
    e('c', 0, 'dinner', 'Sliced fish porridge', SFP),
    e('d', 0, 'snack', 'Chicken porridge', { ...CP, kcal: CP.kcal + 90, sodium: 300 }),
    e('l', 3, 'lunch', 'Laksa', LAKSA, { place_id: 'j2b', visit_id: 'vA' }),
    e('n1', 5, 'dinner', 'Duck porridge', { kcal: 400 }, { src: 'Yours', photos: [${ph('d1')}] }),
    e('n2', 6, 'dinner', 'Duck porridge', { kcal: 400 }, { src: 'Yours', photos: [${ph('d2')}] }),
    e('old', 200, 'dinner', 'Rojak', { kcal: 350 }, { src: 'Yours', photos: [${ph('rj')}] }),
  ];
  window.__before = JSON.stringify(db.intake_entries.map(r => [r.id, r.name, r.n, r.base, r.photos]));
})();`;
(async () => {
  const t = await open({ seed }); const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 500);
  await pg.route(/supabase\.co\/storage\/v1\/object\/public\/photos\//, r => r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'image/gif' }, body: Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64') }));
  await pg.locator('[data-tour=tab-intake]').click(); await pg.meals();
  await pg.waitForFunction(() => { const s = window.__db.intake_settings && window.__db.intake_settings.find(x => x.owner === 'me'); return s && s.settings.itemVersions; }, null, { timeout: 10000 }); await W();
  let p = await db(() => __db.products); const by = (n) => p.filter(x => x.name === n);
  const sfp = by('Sliced fish porridge');
  check('A1 two places’ porridge: two items, each with its own photo and place, the same numbers', sfp.length === 2 && sfp.map(x => x.brand + ':' + x.photo.id).sort().join() === 'Din Tai Fung:pA,Zhen Zhen:pB' && sfp.every(x => x.n.kcal === SFP.kcal), sfp);
  check('A2 changed numbers: an item with yours', by('Chicken porridge').length === 1 && by('Chicken porridge')[0].n.sodium === 300 && !by('Chicken porridge')[0].photo, by('Chicken porridge'));
  check('A3 a visit’s dish, once, with its photo and place', by('Laksa').length === 1 && by('Laksa')[0].brand === 'Candlenut' && by('Laksa')[0].photo.id === 'lak' && by('Kopi').length === 0, by('Laksa'));
  check('A4 two photos and no place: two items, told apart by the day', by('Duck porridge').length === 2 && by('Duck porridge').some(x => /^Logged \d/.test(x.brand)), by('Duck porridge').map(x => x.brand));
  check('A5 older than the last months too', by('Rojak').length === 1);
  check('A6 nothing logged changed: names, numbers and photos are as they were; no files removed or copied', await db(() => JSON.stringify(__db.intake_entries.map(r => [r.id, r.name, r.n, r.base, (r.photos || []).filter(p => !p.auto)])) === window.__before && !(window.__removed || []).length && !(window.__uploads || []).length));
  const src = await db(() => Object.fromEntries(__db.intake_entries.map(r => [r.id, r.src])));
  check('A7 the plain one is still the search result’s; the others are items', src.c === 'SG FoodID' && src.a === 'Item' && src.b === 'Item' && src.d === 'Item', src);
  // the list to look over
  const card = pg.getByRole('region', { name: 'Saved under Items' });
  check('A8 Intake says what was saved', /7 dishes saved under Items/.test(await card.innerText()), await card.innerText());
  await card.getByRole('button', { name: 'See them' }).click(); await W(); await t.shot('280-versions-new');
  await pg.getByRole('button', { name: 'Remove Rojak from Items' }).click(); await W(300);
  await pg.getByRole('dialog').getByRole('button', { name: 'Done' }).click(); await W();
  check('A9 one removed, the note gone, and the food logged stays', await card.count() === 0 && await db(() => __db.products.length === 6 && __db.intake_entries.some(r => r.id === 'old')));

  // each logged porridge shows its own picture; the plain one shows none
  const open_ = async (n) => { const b = pg.getByRole('button', { name: new RegExp('^' + n) }).first(); if (await b.getAttribute('aria-expanded') !== 'true') { await b.click(); await W(600); } };
  await open_('Lunch');
  const pics = await pg.locator('img').evaluateAll(is => is.map(i => i.src).filter(x => /p[AB]-t/.test(x)).map(x => x.match(/p[AB]/)[0]));
  check('B1 each logged porridge has its own picture', pics.includes('pA') && pics.includes('pB'), pics);
  await open_('Dinner');
  check('B2 the plain one has none', await pg.getByRole('button', { name: 'Change or remove Sliced fish porridge' }).count() > 0 && await pg.getByRole('button', { name: /^Dinner/ }).first().locator('img').count() === 0);

  // the Daily summary keeps the two apart
  const sum = pg.getByRole('button', { name: /^Daily Summary for/ }); await sum.click(); await W(800);
  const eaten = await sum.locator('xpath=ancestor::section[1]').locator('img').evaluateAll(is => is.map(i => i.src.match(/(\w+)-t/)[1]));
  check('B3 the Daily summary lists the two apart, each with its picture', eaten.includes('pA') && eaten.includes('pB'), eaten);
  // sorting again would add nothing
  check('B4 a second run finds nothing to add', await db((x) => { const mine = __db.products.map(p => ({ ...p, brand: p.brand || '' })); const c = __db.intake_entries.filter(r => r.photos.length && r.id !== 'old').map(r => ({ name: r.name, place: r.place_name || (r.place_id === 'j4' ? 'Din Tai Fung' : ''), base: r.base, photo: r.photos[0], day: r.day, ids: [] })); return intakePlanVersions(mine, c).add.length === 0; }));

  // search: both versions, then the template, plain
  await pg.getByRole('button', { name: 'Add to Snack' }).click(); await W(800);
  await t.find().fill('sliced fish porridge'); await W(900);
  let rows = await pg.getByRole('button').filter({ hasText: /^Sliced fish porridge/ }).evaluateAll(bs => bs.map(b => ({ t: b.innerText.replace(/\s+/g, ' '), img: b.querySelector('img') ? b.querySelector('img').src.match(/(\w+)-t/)[1] : null })));
  check('C1 search: two items with place and picture, and the search result with no picture', rows.some(r => /Item · Din Tai Fung/.test(r.t) && r.img === 'pA') && rows.some(r => /Item · Zhen Zhen/.test(r.t) && r.img === 'pB') && rows.filter(r => /HPB/.test(r.t)).length >= 1 && rows.filter(r => /HPB/.test(r.t)).every(r => !r.img), rows);
  await t.shot('281-versions-search');
  await pg.getByRole('button').filter({ hasText: /^Sliced fish porridge\s*Item · Zhen Zhen/ }).click();
  await W(900); await t.find().fill('sliced fish porridge'); await W(900);
  await pg.getByRole('button').filter({ hasText: /^Sliced fish porridge\s*HPB/ }).first().click(); await W(900); await t.addPage(false); await t.done(); await W(1500); // long enough for the pictures to be looked over
  let s = await db(() => __db.intake_entries.filter(r => r.slot === 'snack' && r.name === 'Sliced fish porridge').map(r => [r.src, (r.photos || []).map(x => x.id).join()]));
  check('C2 the item brings its own picture; the search result brings none', s.length === 2 && s.some(x => x[0] === 'Item' && x[1] === 'pB') && s.some(x => x[0] === 'SG FoodID' && !x[1]), s);

  // change the plain one's numbers: a version of mine; the template stays
  const sfpNow = () => db(() => __db.products.filter(x => x.name === 'Sliced fish porridge'));
  await open_('Dinner'); await pg.getByRole('button', { name: 'Change or remove Sliced fish porridge' }).last().click(); await W(600);
  const sh = pg.getByRole('dialog', { name: 'Change this item' });
  await sh.getByLabel('Protein in g').fill('40'); await W(200);
  check('D1 it says it’s kept as your version, and the search result stays', /Kept as your own version under Items\. The search result stays as it is\./.test(await sh.innerText()));
  await t.shot('282-version-note');
  await sh.getByRole('button', { name: 'Save changes' }).click(); await W(900);
  let now = await sfpNow();
  check('D2 a third item, with my protein; the first two untouched', now.length === 3 && now.filter(x => x.n.protein === 40).length === 1 && now.filter(x => x.n.protein === SFP.protein).length === 2, now.map(x => [x.brand, x.n.protein]));
  // change it again: the saved item can follow
  await pg.getByRole('button', { name: 'Change or remove Sliced fish porridge' }).last().click(); await W(600);
  await sh.getByLabel('Protein in g').fill('42'); await W(200);
  check('D3 changed again: it offers to change the saved item too', await sh.getByRole('switch', { name: 'Change the saved item too' }).getAttribute('aria-checked') === 'true');
  await sh.getByRole('button', { name: 'Save changes' }).click(); await W(900);
  now = await sfpNow();
  check('D4 …the same item, not a fourth', now.length === 3 && now.filter(x => x.n.protein === 42).length === 1 && !now.some(x => x.n.protein === 40), now.map(x => x.n.protein));
  await pg.getByRole('button', { name: 'Add to Snack' }).click(); await W(800);
  await pg.getByRole('tab', { name: 'Hawker' }).click().catch(() => {}); await t.find().fill('sliced fish porridge'); await W(900);
  check('D5 the search result still has its own numbers', (await pg.getByRole('button').filter({ hasText: /^Sliced fish porridge\s*HPB/ }).first().innerText()).replace(/,/g, '').includes(String(Math.round(SFP.kcal))));
  // the item's own page and a new food's: the nutrients' icons and colours, boxes in line, on a narrow phone
  await t.find().fill(''); await W(300);
  await pg.setViewportSize({ width: 360, height: 780 });
  const grid = (root) => root.locator(['kcal', 'ml', 'g', 'mg', 'µg'].map(u => 'label input[aria-label$=" in ' + u + '"]').join()).evaluateAll(is => { const right = Math.max(...is.map(i => i.nextElementSibling.getBoundingClientRect().right)); return { n: is.length, lefts: new Set(is.map(i => Math.round(i.getBoundingClientRect().left))).size, widths: new Set(is.map(i => Math.round(i.getBoundingClientRect().width))).size, icons: is.filter(i => { const w = i.previousElementSibling.previousElementSibling; return w && w.querySelector('svg path') && getComputedStyle(w).backgroundColor !== 'rgba(0, 0, 0, 0)'; }).length, tones: new Set(is.map(i => getComputedStyle(i.previousElementSibling.previousElementSibling).backgroundColor)).size, cut: is.filter(i => i.scrollWidth > i.clientWidth).map(i => i.value), fits: right <= innerWidth - 16 && !is.some(i => i.previousElementSibling.scrollWidth > i.previousElementSibling.clientWidth + 1) }; });
  await pg.getByRole('tab', { name: 'Items' }).click(); await W(400);
  await pg.getByRole('button', { name: 'Edit Laksa' }).click(); await W(700);
  const g1 = await grid(pg);
  // 24 always shown, and the five more (B1, B2, B3, B5, selenium) the list has for laksa
  check('F1 an item’s page: every nutrient has its icon and colour, boxes in two even columns', g1.n === 29 && g1.icons === 29 && g1.tones === 11 && g1.lefts === 2 && g1.widths === 1 && g1.fits && !g1.cut.length, g1);
  await pg.getByLabel('Calories in kcal').scrollIntoViewIfNeeded(); await t.shot('283-item-page');
  await pg.getByLabel('Zinc in mg').fill('2.5'); await pg.getByRole('button', { name: /^Save$/ }).click(); await W(900);
  check('F2 …and typing in them still saves', await db(() => __db.products.find(x => x.name === 'Laksa').n.zinc === 2.5));
  await pg.getByRole('button', { name: /^New food/ }).click(); await W(600);
  const g2 = await grid(pg);
  check('F3 a new food’s page has them too', g2.n === 24 && g2.icons === 24 && g2.lefts === 2 && g2.widths === 1 && g2.fits, g2);
  await pg.getByRole('button', { name: 'Back to log' }).click(); await W(400);
  await pg.setViewportSize({ width: 400, height: 860 });
  // opened again: not sorted a second time
  const n0 = await db(() => __db.products.length);
  await pg.getByRole('button', { name: 'Close' }).first().click(); await W(500); await pg.locator('[data-tour=tab-map]').click(); await W(500); await pg.locator('[data-tour=tab-intake]').click(); await W(1500); await pg.meals();
  check('E1 it only sorts once', await db(() => __db.products.length) === n0 && await card.count() === 0);
  check('no app errors', !t.errs.length, t.errs); await t.b.close();

  // cut short: not marked as done, so the next time starts again
  const t2 = await open({ seed: seed.replace(/\}\)\(\);$/, "window.__failOnce = 'products'; })();") });
  await t2.pg.locator('[data-tour=tab-intake]').click(); await t2.pg.waitForTimeout(3500); await t2.pg.meals();
  t2.check('E2 if saving fails, it isn’t marked as done, nothing is half-changed, and it says so', await t2.db(() => { const s = (__db.intake_settings || []).find(x => x.owner === 'me'); return !(s && s.settings.itemVersions) && __db.products.length === 0 && __db.intake_entries.every(r => r.src !== 'Item'); }) && /Could not save your version/.test(await t2.pg.locator('body').innerText()));
  await t2.b.close();
})().catch(e => { console.log(String(e.stack || e).slice(0, 900)); process.exit(1); });
