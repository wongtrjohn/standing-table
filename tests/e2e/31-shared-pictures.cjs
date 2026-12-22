const { open } = require('./lib.cjs');
// Pictures reach the other person as they are. A dish on a visit you add someone to: its photo (ticked
// for the review or not), or its item's picture, with your numbers; they get their own copy, on the food
// and on the visit. Changes before they answer reach them. And your Daily summary, shared: each food
// carries the picture you see.
const U = 'https://wgtvajhtqubcujqzqkyc.supabase.co/storage/v1/object/public/photos/';
const P = (who, id) => ({ id, t: U + who + '/meals/' + id + '-t.webp', f: U + who + '/meals/' + id + '-f.webp' });
const files = (pg) => pg.route(/supabase\.co\/storage\/v1\/object\/public\/photos\//, r => (/broken/.test(r.request().url()) ? r.fulfill({ status: 404, body: '' }) : r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'image/webp' }, body: Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64') })));
const T = '2026-12-19';
const msg = (o) => `window.__db.notifications = [${JSON.stringify({ id: 'n1', recipient: 'me', sender: 'f1', kind: 'visit_tag', read_at: null, answer: null, created_at: T + 'T07:00:00Z', data: { visit_id: 'fv', by: 'Alex', day: T, slot: 'lunch', place: { name: 'Shiok Kitchen', address: '1 East Coast Rd', price: 2 }, people: [{ name: 'Alex', uid: 'f1' }, { name: 'Sam', uid: 'me' }], you: 1,
  dishes: [{ name: 'Sliced fish porridge', base: { kcal: 333, protein: 41 }, src: 'Item', eaters: [0, 1], photos: [P('f1', 'por')] }, { name: 'Otah', base: { kcal: 120 }, src: 'Yours', eaters: [1], photos: [P('f1', 'broken')] }, { name: 'Tea', base: { kcal: 5 }, eaters: [1] }], photos: [] }, ...o })}];`;
const receive = async () => {
  const t = await open({ seed: msg({}) }); const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 500); await files(pg);
  await pg.getByRole('status').getByRole('button').first().click(); await W(700);
  const inv = pg.getByRole('dialog', { name: 'Visit invite' });
  check('A1 the page shows each dish’s picture', await inv.getByRole('img', { name: 'Photo of Sliced fish porridge' }).count() === 1); await t.shot('310-invite');
  await inv.getByRole('button', { name: /Add to my food log/ }).click(); await W(1500);
  let e = await db(() => __db.intake_entries.filter(r => /porridge|Otah|Tea/.test(r.name)));
  const por = e.find(r => /porridge/.test(r.name));
  check('A2 added as it is: my half, their numbers, and the picture', por.qty === 0.5 && por.base.kcal === 333 && por.base.protein === 41 && por.photos.length === 1, por);
  check('A3 …my own copy, in my folder, so it stays if they delete theirs', /\/photos\/me\/meals\//.test(por.photos[0].t) && por.photos[0].id !== 'por' && await db(() => window.__uploads.length === 2), por.photos);
  check('A4 a photo that can’t be copied is shown from theirs, not lost', e.find(r => r.name === 'Otah').photos[0].id === 'broken' && !(e.find(r => r.name === 'Tea').photos || []).length);
  await inv.getByRole('button', { name: /Yes — add to my reviews/ }).click(); await W(1800);
  const v = await db(() => __db.visits.find(x => x.meals && x.meals.from));
  check('A5 the visit has the dish, its numbers and the same photo, not uploaded twice', v.dishes[0].base.protein === 41 && v.photos.some(p => p.dish === 'Sliced fish porridge' && p.id === por.photos[0].id && p.review === false) && await db(() => window.__uploads.length === 2), v);
  check('no app errors (receive)', !t.errs.length, t.errs); await t.b.close();
};
const again = async () => {
  const mine = { id: 'mv', owner: 'me', place_id: 'mp', day: T, slot: 'lunch', s: null, people: [{ name: 'Sam', me: true }, { name: 'Alex', uid: 'f1' }], dishes: [{ name: 'Sliced fish porridge', base: { kcal: 300 }, src: 'Yours', eaters: [0, 1] }], photos: [], meals: { logged: ['le'], from: { by: 'f1' } }, legacy: false, created_at: T + 'T07:00:00Z' };
  const t = await open({ seed: msg({}) + `(() => { const db = window.__db; db.places.push({ id: 'mp', owner: 'me', name: 'Shiok Kitchen', address: '1 East Coast Rd', status: 'visited', price: 2, photos: [], tags: [], meal: [], occasion: [] }); db.visits.push(${JSON.stringify(mine)});
    db.intake_entries = [{ id: 'le', owner: 'me', day: '${T}', slot: 'lunch', name: 'Sliced fish porridge', qty: 0.5, base: { kcal: 300 }, n: { kcal: 150 }, src: 'Yours', photos: [], place_id: 'mp', visit_id: 'mv', created_at: '${T}T07:00:00Z' }]; })();` });
  const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 500); await files(pg);
  await pg.getByRole('status').getByRole('button').first().click(); await W(700);
  const inv = pg.getByRole('dialog', { name: 'Visit invite' });
  check('B1 one I added before: it says so, and doesn’t offer the food twice', /You have this visit already/.test(await inv.innerText()) && await inv.getByRole('button', { name: /Add to my food log/ }).count() === 0);
  await inv.getByRole('button', { name: /Yes/ }).click(); await W(1800);
  const r = await db(() => ({ v: __db.visits.filter(x => x.place_id === 'mp'), e: __db.intake_entries.filter(x => x.id === 'le' || /Otah|Tea/.test(x.name)) }));
  check('B2 the picture comes back, on the visit and the food; my numbers stay; no second visit', r.v.length === 1 && r.v[0].dishes.length === 3 && r.v[0].dishes[0].base.kcal === 300 && r.v[0].photos.some(p => p.dish === 'Sliced fish porridge') && r.e.length === 1 && r.e[0].photos.length === 1 && r.e[0].n.kcal === 150, r);
  check('no app errors (again)', !t.errs.length, t.errs); await t.b.close();
};
const send = async () => {
  const own = { ...P('me', 'lak'), dish: 'Laksa', review: false };
  const t = await open({ seed: `(() => { const db = window.__db; db.notifications = []; db.intake_settings = [{ owner: 'me', settings: { itemVersions: 1 } }];
    db.products = [{ id: 'pk', owner: 'me', name: 'House kopi', brand: 'Candlenut', serving: '1 cup', n: { kcal: 90 }, photo: ${JSON.stringify(P('me', 'kop'))}, created_at: '2026-12-01' }];
    db.visits.push({ id: 'vs1', owner: 'me', place_id: 'j2b', day: '${T}', slot: 'lunch', s: null, people: [{ name: 'Sam', me: true }, { name: 'Alex', uid: 'f1' }], dishes: [{ name: 'Laksa', base: { kcal: 555 }, src: 'Yours', eaters: [0, 1] }, { name: 'House kopi', base: { kcal: 90 }, src: 'Item', item: 'pk', eaters: [0, 1] }], photos: [${JSON.stringify(own)}], meals: { logged: ['e1', 'e2'] }, legacy: false, created_at: '${T}T04:00:00Z' });
    const e = (id, name, src, kcal, x) => ({ id, owner: 'me', day: '${T}', slot: 'lunch', name, qty: 0.5, base: { kcal }, n: { kcal: kcal / 2 }, src, photos: [], place_id: 'j2b', visit_id: 'vs1', created_at: '${T}T04:00:00Z', ...x });
    db.intake_entries = [e('e1', 'Laksa', 'Yours', 555), e('e2', 'House kopi', 'Item', 90), { ...e('e9', 'House kopi', 'Item', 90, { visit_id: null }), day: '2026-08-02' }, e('e3', 'Kaya toast', 'SG FoodID', 200, { visit_id: null, place_id: null })]; })();` });
  const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 500); await files(pg);
  await W(2500);
  const e = await db(() => Object.fromEntries(__db.intake_entries.map(r => [r.id, (r.photos || []).map(p => p.id).join()])));
  check('C1 each food carries the picture I see, so it shows in what I share: the visit’s photo, the item’s; none on a plain one', e.e1 === 'lak' && e.e2 === 'kop' && !e.e3, e);
  check('C1b …and on foods from months ago', e.e9 === 'kop', e);
  await pg.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /Candlenut/.test(x.textContent || '') && /Peranakan|Dempsey/.test(x.textContent || '')); if (b) b.click(); }); await W(1000);
  const openVisit = async () => { await pg.getByRole('button', { name: /Lunch/ }).filter({ hasText: /dishes/ }).first().click(); await W(1000); };
  await openVisit(); await pg.getByRole('button', { name: /Save visit/ }).click(); await W(1500);
  let n = await db(() => __db.notifications);
  check('C2 the message carries both pictures, though the photo isn’t in the review, and my numbers', n.length === 1 && n[0].data.dishes[0].photos[0].id === 'lak' && n[0].data.dishes[1].photos[0].id === 'kop' && n[0].data.dishes[0].base.kcal === 555 && !n[0].data.photos.length, n[0] && n[0].data);
  const id0 = n[0].id;
  await openVisit(); await pg.getByRole('button', { name: /Save visit/ }).click(); await W(1500);
  check('C3 saved again unchanged: nothing new is sent', (await db(() => __db.notifications.map(x => x.id).join())) === id0);
  await openVisit(); await pg.getByLabel('Dish name').fill('Otah'); await pg.getByRole('button', { name: 'Add dish' }).click(); await W(300);
  await pg.getByRole('button', { name: /Save visit/ }).click(); await W(1500);
  n = await db(() => __db.notifications);
  check('C4 changed before they answer: they get it as it is now, still one message', n.length === 1 && n[0].id !== id0 && n[0].data.dishes.length === 3 && n[0].data.changed === true, n.map(x => x.id));
  check('no app errors (send)', !t.errs.length, t.errs); await t.b.close();
};
Promise.all([receive(), again(), send()]).catch(e => { console.log(String(e.stack || e).slice(0, 900)); process.exit(1); });
