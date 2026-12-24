const { open } = require('./lib.cjs');
// A meal already in the food log, given the place it was eaten at: from its card in Intake or straight after adding it
// in Log. It's saved at once as a visit (under Visited, no score yet), the foods are linked and never added again, and
// one Undo takes it all back.
const T = '2026-12-19', U = 'https://wgtvajhtqubcujqzqkyc.supabase.co/storage/v1/object/public/photos/me/meals/';
const row = (id, slot, name, kcal, x) => ({ id, owner: 'me', day: T, slot, name, qty: 1, base: { kcal }, n: { kcal }, src: 'Yours', place_id: null, visit_id: null, place_name: null, photos: [], created_at: T + 'T08:00:0' + id.slice(-1) + 'Z', ...(x || {}) });
const seed = `window.__db.intake_entries.push(${JSON.stringify(row('b1', 'breakfast', 'Kaya toast', 300, { qty: 2, n: { kcal: 600 }, photos: [{ id: 'k1', t: U + 'k1-t.webp', f: U + 'k1-f.webp' }] }))}, ${JSON.stringify(row('b2', 'breakfast', 'Protein shake', 120))}, ${JSON.stringify(row('p1', 'lunch', 'Fish soup', 350, { day: '2026-12-18' }))});`;
const start = async (o) => {
  const t = await open({ seed, ...(o || {}) }), { pg } = t; t.W = (ms) => pg.waitForTimeout(ms || 700);
  t.btn = (n) => pg.getByRole('button', { name: n }).first();
  t.scr = pg.getByRole('dialog', { name: 'Where did you eat?' });
  t.intake = async () => { await pg.locator('[data-tour=tab-intake]').click(); await t.W(1000); await pg.meals(); };
  t.card = async (slot) => { const b = pg.locator('button[aria-expanded]').filter({ hasText: new RegExp('^' + slot) }).first(); if (await b.getAttribute('aria-expanded') !== 'true') { await b.click(); await t.W(); } };
  t.at = (name) => t.scr.getByRole('button', { name: new RegExp('^I ate at ' + name) });
  t.which = t.scr.getByRole('heading', { name: 'Which visit?' });
  t.tick = (name) => t.scr.getByRole('checkbox', { name: 'Had ' + name + ' there' }).click();
  t.newVisit = async () => { if (await t.which.count()) { await t.scr.getByRole('button', { name: /^New visit/ }).click(); await t.W(1200); } };
  t.state = (name) => pg.evaluate((name) => { const p = __db.places.find(x => x.name === name); return JSON.parse(JSON.stringify({ p: p || null, v: p ? __db.visits.filter(x => x.place_id === p.id) : [], e: __db.intake_entries, places: __db.places.length, visits: __db.visits.length })); }, name);
  t.e = (s, id) => s.e.find(x => x.id === id);
  return t;
};
const intake = async () => {
  const t = await start(), { pg, check, W } = t; let s = await t.state('Odette'); const n0 = s.e.length, v0 = s.visits;
  await t.intake(); await t.card('Breakfast');
  await t.shot('420-meal-card');
  await t.btn('Add the place you ate at').click(); await W();
  check('T1 it lists the meal’s foods, none ticked for you, and your places', await t.scr.getByRole('checkbox').count() === 2 && await t.scr.getByRole('checkbox', { checked: true }).count() === 0 && await t.at('Burnt Ends').count() === 1);
  await t.shot('421-where');
  check('T2 with nothing ticked there’s nothing to save', await t.at('Burnt Ends').isDisabled() && await t.scr.getByText('Tick at least one food').count() === 1);
  await t.scr.getByRole('checkbox', { name: 'Had Kaya toast there' }).click();
  await t.scr.getByLabel('Search your places').fill('odet'); await W(300);
  check('T3 search finds a wishlist place', await t.at('Odette').count() === 1 && await t.at('Burnt Ends').count() === 0);
  await t.at('Odette').click(); await W(1200);
  s = await t.state('Odette'); let v = s.v[0];
  check('T4 one tap: the place is under Visited, with that day', await t.scr.count() === 0 && s.p.status === 'visited' && s.p.date === T, s.p);
  check('T5 …with a visit for that meal: the food, its amount and numbers, you, no score', s.v.length === 1 && v.day === T && v.slot === 'breakfast' && v.dishes.length === 1 && v.dishes[0].name === 'Kaya toast' && v.dishes[0].qty === 2 && v.dishes[0].base.kcal === 300 && v.people[0].me && v.people[0].name === 'Sam' && !v.s, v);
  check('T6 …and its photo, the same file, out of the review until ticked', v.photos.length === 1 && v.photos[0].id === 'k1' && v.photos[0].dish === 'Kaya toast' && v.photos[0].review === false, v.photos);
  check('T7 nothing is added to the day: the food is linked, and what was unticked is left alone', s.e.length === n0 && t.e(s, 'b1').visit_id === v.id && t.e(s, 'b1').place_name === 'Odette' && t.e(s, 'b1').n.kcal === 600 && !t.e(s, 'b2').visit_id && v.meals.logged.join() === 'b1', s.e);
  const body = await pg.locator('body').innerText();
  check('T8 it says so, with Undo and Score it, and the meal shows where', /2 × Kaya toast saved as a visit to Odette/.test(body) && await t.btn('Undo').count() === 1 && await t.btn(/^Score it$/).count() === 1 && /From your Odette/.test(body) && await t.btn('Add a place for the rest').count() === 1, body.slice(0, 900));
  await t.shot('422-saved');
  await pg.getByRole('button', { name: 'Undo', exact: true }).click(); await W(1200); s = await t.state('Odette');
  check('T9 Undo: back on the wishlist, no visit, the food still there and unlinked', s.p.status === 'want' && !s.v.length && s.visits === v0 && s.e.length === n0 && !t.e(s, 'b1').visit_id && !t.e(s, 'b1').place_id && !t.e(s, 'b1').place_name, [s.p, t.e(s, 'b1')]);
  // the two halves, one after the other
  const tag = async (tick) => { await t.btn(/^Add (the|a) place/).click(); await W(); if (tick) await t.tick(tick); await t.scr.getByLabel('Search your places').fill('odette'); await W(300); };
  await tag('Kaya toast'); await t.at('Odette').click(); await W(1200); await tag();
  check('T10 a place you’ve a visit to at that meal says so', /You’ve a visit there today already/.test(await t.at('Odette').innerText()));
  await t.at('Odette').click(); await W();
  check('T10b …and picking it asks which visit: a new one, or that one', await t.which.count() === 1 && await t.scr.getByRole('button', { name: /^New visit\. Today, breakfast/ }).count() === 1 && await t.scr.getByRole('button', { name: /^Add to your visit: Today, breakfast\. Kaya toast · not scored yet/ }).count() === 1);
  await t.shot('427-which-visit');
  await t.scr.getByRole('button', { name: /^Add to your visit: Today, breakfast/ }).click(); await W(1200); s = await t.state('Odette'); v = s.v[0];
  check('T11 …and the food joins that visit', s.v.length === 1 && v.dishes.map(d => d.name).join() === 'Kaya toast,Protein shake' && v.meals.logged.length === 2 && t.e(s, 'b2').visit_id === v.id && s.e.length === n0, v);
  check('T12 with every food placed, the button goes', await pg.getByRole('button', { name: /place for the rest|place you ate at/ }).count() === 0);
  // the visit is an ordinary one from here
  await t.btn('From your Odette →').click(); await W(1000); await t.openVisit(/breakfast/i); await t.rate(9); await t.again(true); await t.save(); s = await t.state('Odette');
  check('T13 scoring it later doesn’t ask about, add or change the food', s.p.status === 'reviewed' && s.v.length === 1 && s.v[0].s.food === 9 && s.e.length === n0 && t.e(s, 'b1').n.kcal === 600 && t.e(s, 'b1').visit_id === v.id, [s.p, s.e.length]);
  // a place already scored, that the food says it came from; and another day
  await t.intake(); await t.card('Dinner');
  await t.btn('Save as a visit').click(); await W();
  check('T14 food that says where it’s from: that place is first, and a single food has nothing to tick', /Burnt Ends/.test(await t.scr.getByRole('button', { name: /^I ate at/ }).first().innerText()) && await t.scr.getByRole('checkbox').count() === 0);
  const was = await t.state('Burnt Ends'); await t.at('Burnt Ends').click(); await W(1200); await t.newVisit(); s = await t.state('Burnt Ends');
  check('T15 a scored place stays under Reviewed with its score, its first review kept, and gains the visit', s.p.status === 'reviewed' && s.p.overall === was.p.overall && s.v.length === was.v.length + 1 && s.v.filter(x => x.s).length === was.v.length && s.v.some(x => !x.s && x.slot === 'dinner'), [s.p, s.v]);
  await t.btn('Previous day').click(); await W(800); await t.card('Lunch'); await t.btn('Add the place you ate at').click(); await W(); await t.at('Candlenut').first().click(); await W(1200); await t.newVisit();
  s = await t.state('x'); const pv = await pg.evaluate(() => __db.visits.find(v => (v.dishes || []).some(d => d.name === 'Fish soup')));
  check('T16 an earlier day works the same', pv && pv.day === '2026-12-18' && pv.slot === 'lunch' && t.e(s, 'p1').visit_id === pv.id, pv);
  // a dish the visit has already
  const d = await pg.evaluate(() => { const r = (k, q) => [{ name: 'laksa', qty: q || 1, base: { kcal: k }, src: 'Yours' }], v = [{ name: 'Laksa', base: { kcal: 600 }, eaters: [0, 1] }];
    return [dishesWithRows(v, r(600), 0, []), dishesWithRows([{ ...v[0], eaters: [0] }], r(600), 0, ['laksa']), dishesWithRows([], r(600).concat(r(300)), 0, [])]; });
  check('T17a on the visit but never logged: the same plate, left as it is', d[0].length === 1 && !d[0][0].qty && d[0][0].eaters.length === 2, d[0]);
  check('T17b logged from the visit already: one more of it', d[1].length === 1 && d[1][0].qty === 2 && d[1][0].base.kcal === 600, d[1]);
  check('T17c the same food twice with different numbers: one dish that adds up to both', d[2].length === 1 && d[2][0].qty === 2 && d[2][0].base.kcal === 450, d[2]);
  check('T17 no page errors', !t.errs.length, t.errs); await t.b.close();
};
const failing = async () => {
  const t = await start(), { pg, check, W } = t; let s = await t.state('Odette'); const n0 = s.e.length;
  await t.intake(); await t.card('Breakfast'); await t.btn('Add the place you ate at').click(); await W(); await t.tick('Kaya toast');
  await pg.evaluate(() => { window.__failOnce = 'visits'; }); await t.at('Odette').click(); await W(1200); s = await t.state('Odette');
  check('T18 a failed save says so and changes nothing', await t.scr.getByRole('alert').count() === 1 && s.p.status === 'want' && !s.v.length && !t.e(s, 'b1').visit_id && !t.e(s, 'b1').place_id, s.p);
  await t.scr.getByRole('button', { name: 'Try again' }).click(); await W(1200); s = await t.state('Odette');
  check('T19 …and Try again saves it once', s.v.length === 1 && s.p.status === 'visited' && t.e(s, 'b1').visit_id === s.v[0].id && s.e.length === n0);
  await pg.getByRole('button', { name: 'Score it', exact: true }).last().click(); await W();
  check('T20 “Score it” opens the score for that visit', /Odette/.test(await pg.getByRole('dialog', { name: 'How was it?' }).innerText()));
  await t.b.close();
};
const fromLog = async () => {
  const t = await start(), { pg, check, W } = t, log = pg.getByRole('dialog', { name: 'Log food' });
  await pg.locator('[data-tour=tab-log]').click(); await W(900);
  await log.getByRole('radio', { name: 'Snack' }).click(); await t.find().fill('Mee goreng'); await W(500); await t.btn('Add “Mee goreng” without numbers').click(); await W(900);
  await log.getByRole('button', { name: 'Add the place you ate at' }).click(); await W();
  await pg.keyboard.press('Escape'); await W(400);
  check('T21 Escape goes back to Log, with nothing saved', await t.scr.count() === 0 && await log.count() === 1);
  // a new place, by hand; the first try fails
  let s = await t.state('Zam Zam'); const p0 = s.places;
  await log.getByRole('button', { name: 'Add the place you ate at' }).click(); await W();
  await t.scr.getByLabel('Search your places').fill('Zam Zam'); await W(300); await t.scr.getByRole('button', { name: 'Find “Zam Zam” as a new place' }).click(); await W(900);
  const hand = t.scr.getByRole('button', { name: 'Enter it by hand instead' }); if (await hand.count()) { await hand.click(); await W(); }
  await t.shot('423-new-place');
  await pg.evaluate(() => { window.__failOnce = 'places'; });
  await t.scr.locator('button').filter({ hasText: /^(Save|Next|Continue|Add|On to)/ }).last().click(); await W(1200); s = await t.state('Zam Zam');
  check('T22 a new place that couldn’t be added isn’t left behind', !s.p && s.places === p0 && await t.scr.getByRole('alert').count() === 1 && await t.at('Zam Zam').count() === 0, s.p);
  await t.scr.getByRole('button', { name: 'Try again' }).click(); await W(1500); s = await t.state('Zam Zam');
  check('T23 Try again adds it, visited, with the meal', s.p && s.p.status === 'visited' && s.places === p0 + 1 && s.v.length === 1 && s.v[0].dishes[0].name === 'Mee goreng' && s.v[0].slot === 'snack', s.p);
  check('T24 you’re back in Log, which says where it was', await log.count() === 1 && /At Zam Zam/.test(await log.innerText()) && await log.getByRole('button', { name: 'Add the place you ate at' }).count() === 0);
  await t.shot('424-log');
  await pg.getByRole('button', { name: 'Undo', exact: true }).click(); await W(7000); s = await t.state('Zam Zam');
  check('T25 Undo takes the new place away too, and keeps the food', !s.p && s.places === p0 && s.e.some(x => x.name === 'Mee goreng' && !x.visit_id && !x.place_id), s.p);
  check('T26 no page errors', !t.errs.length, t.errs); await t.b.close();
};
const small = async () => {
  const t = await start(), { pg, check, W } = t; await pg.setViewportSize({ width: 320, height: 640 });
  await t.intake(); await t.card('Breakfast'); await t.btn('Add the place you ate at').click(); await W();
  const bad = await t.scr.evaluate(d => { const out = []; d.querySelectorAll('button,input').forEach(b => { const r = b.getBoundingClientRect(); if (r.width && (r.height < 43.5 || r.right > 321)) out.push([b.getAttribute('aria-label') || b.textContent, r.width, r.height, r.right]); }); d.querySelectorAll('span,p').forEach(x => { if (!x.children.length && x.textContent.trim() && !x.classList.contains('fl-sr') && parseFloat(getComputedStyle(x).fontSize) < 14) out.push(x.textContent); }); return out; });
  check('T27 at 320 px everything fits and is easy to tap and read', !bad.length, bad); await t.shot('425-small');
  await t.tick('Kaya toast'); await t.at('Burnt Ends').click(); await W(900); await t.newVisit(); await t.shot('426-small-saved'); await t.b.close();
};
// breakfast at home and out: a food added in Log goes to its place alone, on a new visit or one of those there
const one = async () => {
  const t = await start({ seed: seed + `window.__db.visits.push({ id: 'ov1', owner: 'me', place_id: 'j5', day: '2026-12-10', slot: 'lunch', people: [{ name: 'Me', me: true }], party: 1, s: null, again: null, note: '', spent: null, dishes: [{ name: 'Tart', base: { kcal: 200 }, eaters: [0] }], meals: {}, photos: [], created_at: '2026-12-10T05:00:00Z' });` });
  const { pg, check, W } = t, log = pg.getByRole('dialog', { name: 'Log food' }), sheet = pg.getByRole('dialog', { name: 'Change this item' });
  const addFood = async (name) => { await t.find().fill(name); await W(500); await t.btn('Add “' + name + '” without numbers').click(); await W(900); };
  await pg.locator('[data-tour=tab-log]').click(); await W(900);
  await log.getByRole('radio', { name: 'Breakfast' }).click(); await addFood('Iced tea'); await addFood('Pork porridge');
  await log.getByRole('button', { name: /^Add (the|a) place/ }).click(); await W();
  const ticked = await t.scr.getByRole('checkbox', { checked: true }).evaluateAll(a => a.map(x => x.getAttribute('aria-label')));
  check('T28 from Log only the food just added is ticked, not the whole breakfast', ticked.join() === 'Had Pork porridge there' && await t.scr.getByRole('checkbox').count() === 4, ticked);
  await t.shot('428-one-ticked');
  await t.scr.getByLabel('Search your places').fill('odette'); await W(300); await t.at('Odette').click(); await W();
  check('T29 a place with a visit on another day asks too', await t.scr.getByRole('button', { name: /^New visit\. Today, breakfast/ }).count() === 1 && await t.scr.getByRole('button', { name: /^Add to your visit: Thu 10 Dec, lunch\. Tart/ }).count() === 1);
  await pg.keyboard.press('Escape'); await W(400);
  check('T30 Escape goes back to the places, the tick kept', await t.which.count() === 0 && await t.scr.getByRole('checkbox', { checked: true }).count() === 1);
  await t.at('Odette').click(); await W(); await t.newVisit(); let s = await t.state('Odette');
  const nv = s.v.find(v => v.id !== 'ov1'), id = (n) => s.e.find(x => x.name === n);
  check('T31 a new visit has the porridge and nothing else', s.v.length === 2 && nv.day === T && nv.slot === 'breakfast' && nv.dishes.map(d => d.name).join() === 'Pork porridge' && s.v.find(v => v.id === 'ov1').dishes.length === 1, s.v);
  check('T32 the rest of breakfast is left alone', ['Iced tea', 'Kaya toast', 'Protein shake'].every(n => !id(n).visit_id && !id(n).place_id) && id('Pork porridge').visit_id === nv.id);
  // one more, from the food's own page, to the visit on another day
  await log.getByRole('button', { name: 'Change or remove Iced tea' }).click(); await W();
  await sheet.getByRole('button', { name: 'Add the place you ate at' }).click(); await W();
  check('T33 from a food’s own page, that food is the one ticked', await sheet.count() === 0 && await t.scr.getByRole('checkbox', { name: 'Had Iced tea there' }).getAttribute('aria-checked') === 'true' && await t.scr.getByRole('checkbox', { checked: true }).count() === 1);
  await t.scr.getByLabel('Search your places').fill('odette'); await W(300); await t.at('Odette').click(); await W();
  await pg.evaluate(() => { window.__failUpdate = 'visits'; });
  await t.scr.getByRole('button', { name: /^Add to your visit: Thu 10 Dec/ }).click(); await W(1200); s = await t.state('Odette');
  check('T34 a failed save says so, and changes nothing', await t.scr.getByRole('alert').count() === 1 && s.v.find(v => v.id === 'ov1').dishes.length === 1 && !id('Iced tea').visit_id);
  await t.scr.getByRole('button', { name: 'Try again' }).click(); await W(1200); s = await t.state('Odette');
  let ov = s.v.find(v => v.id === 'ov1');
  check('T35 Try again adds it to the visit you chose, which keeps its own day and meal', s.v.length === 2 && ov.day === '2026-12-10' && ov.slot === 'lunch' && ov.dishes.map(d => d.name).join() === 'Tart,Iced tea' && id('Iced tea').visit_id === 'ov1' && String(id('Iced tea').day).slice(0, 10) === T && id('Iced tea').slot === 'breakfast', ov);
  check('T36 it says so', /Iced tea added to your visit to Odette/.test(await pg.locator('body').innerText()));
  await pg.getByRole('button', { name: 'Undo', exact: true }).click(); await W(1200); s = await t.state('Odette'); ov = s.v.find(v => v.id === 'ov1');
  check('T37 Undo takes it off that visit, and leaves the visit as it was', s.v.length === 2 && ov.dishes.map(d => d.name).join() === 'Tart' && !id('Iced tea').visit_id && !id('Iced tea').place_id, ov);
  check('T38 no page errors', !t.errs.length, t.errs); await t.b.close();
};
// a food put on a visit by mistake comes off it, and stays in the day
const off = async () => {
  const t = await start(), { pg, check, W } = t, sheet = pg.getByRole('dialog', { name: 'Change this item' });
  await t.intake(); await t.card('Breakfast'); await t.btn('Add the place you ate at').click(); await W();
  await t.tick('Kaya toast'); await t.tick('Protein shake'); await t.scr.getByLabel('Search your places').fill('odette'); await W(300); await t.at('Odette').click(); await W(1200);
  let s = await t.state('Odette'); const n0 = s.e.length;
  check('T39 you can still tick more than one', s.v.length === 1 && s.v[0].dishes.length === 2);
  const open = async (n) => { await pg.getByRole('button', { name: new RegExp('^Change or remove ' + n) }).first().click(); await W(); };
  await open('Kaya toast'); await sheet.getByText('On your visit to Odette').scrollIntoViewIfNeeded(); await t.shot('429-on-a-visit');
  await pg.evaluate(() => { window.__failUpdate = 'intake_entries'; });
  await sheet.getByRole('button', { name: /^Not from here/ }).click(); await W(1200); s = await t.state('Odette');
  check('T40 if that fails, it stays on the visit', s.v[0].dishes.length === 2 && t.e(s, 'b1').visit_id === s.v[0].id, s.v);
  await open('Kaya toast'); await sheet.getByRole('button', { name: /^Not from here/ }).click(); await W(1200); s = await t.state('Odette');
  check('T41 off the visit with its photo, and still in your day with its numbers and photo', s.v[0].dishes.map(d => d.name).join() === 'Protein shake' && !s.v[0].photos.length && s.v[0].meals.logged.join() === 'b2' && s.e.length === n0 && !t.e(s, 'b1').visit_id && !t.e(s, 'b1').place_id && !t.e(s, 'b1').place_name && t.e(s, 'b1').n.kcal === 600 && t.e(s, 'b1').photos.length === 1, [s.v, t.e(s, 'b1')]);
  await pg.getByRole('button', { name: 'Undo', exact: true }).click(); await W(1200); s = await t.state('Odette');
  check('T42 Undo puts it back', s.v[0].dishes.length === 2 && s.v[0].photos.length === 1 && t.e(s, 'b1').visit_id === s.v[0].id && t.e(s, 'b1').place_name === 'Odette', s.v);
  check('T43 no page errors', !t.errs.length, t.errs); await t.b.close();
};
(async () => { await Promise.all([intake(), failing(), fromLog(), small()]); await Promise.all([one(), off()]); })().catch(e => { console.log(String(e.stack || e).slice(0, 900)); process.exit(1); });
