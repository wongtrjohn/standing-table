const { open } = require('./lib.cjs');
// Whoever you share your Daily summary with sees the same pictures you do, whatever each food got its
// picture from; "See what they see" shows it; and it doesn't wait on anything else having worked.
const U = 'https://wgtvajhtqubcujqzqkyc.supabase.co/storage/v1/object/public/photos/me/meals/', T = '2026-12-19';
const P = (id, x) => ({ id, t: U + id + '-t.webp', f: U + id + '-f.webp', ...x });
const prod = (id, name, photo, x) => ({ id, owner: 'me', name, brand: null, serving: '1 serving', n: { kcal: 100 }, photo: photo ? P(photo) : null, shared: false, from_sample: null, created_at: '2026-12-01', ...x });
const row = (id, name, x) => ({ id, owner: 'me', day: T, slot: 'lunch', name, qty: 1, base: { kcal: 100 }, n: { kcal: 100 }, src: 'Item', photos: [], place_id: null, visit_id: null, created_at: T + 'T0' + (id.length % 9) + ':00:00Z', ...x });
const FOODS = [
  ['Own photo', 'own', row('r1', 'Own photo', { photos: [P('own')] })],
  ['One item', 'one', row('r2', 'One item')],
  ['Two items', 'two2', row('r3', 'Two items')],                                  // same name, same numbers: the newest
  ['Two numbers', 'num', row('r4', 'Two numbers', { base: { kcal: 250 }, n: { kcal: 250 } })],
  ['By place', 'plc', row('r5', 'By place', { place_id: 'j4' })],
  ['Laksa bowl', 'dish', row('r6', 'Laksa bowl', { visit_id: 'v9', place_id: 'j2b', src: 'Yours', slot: 'dinner' })],
  ['Loose photo', 'loose', row('r7', 'Loose photo', { visit_id: 'v8', place_id: 'j2b', src: 'Yours', slot: 'breakfast' })], // on the visit, not on a dish
  ['Kopi', 'kopi', row('r8', 'Kopi', { src: 'SG FoodID' })],                       // from before search results were plain
  ['Ensure Plus (vanilla)', 'ens', row('r9', 'Ensure Plus (vanilla)')],             // your own copy of a built-in
  ['No photo', null, row('ra', 'No photo', { src: 'Yours' })],
  ['Teh plain', null, row('rb', 'Teh plain', { src: 'SG FoodID', created_at: '2026-12-23T09:00:00Z' })], // plain, as asked
];
const mine = [prod('p2', 'One item', 'one'), prod('p3b', 'Two items', 'two2', { created_at: '2026-12-09' }), prod('p3a', 'Two items', 'two1'), prod('p4a', 'Two numbers', 'x1'), prod('p4b', 'Two numbers', 'num', { n: { kcal: 250 } }),
  prod('p5a', 'By place', 'x2', { brand: 'Zhen Zhen' }), prod('p5b', 'By place', 'plc', { brand: 'Din Tai Fung' }), prod('p8', 'Kopi', 'kopi'), prod('p9', 'Ensure Plus (vanilla)', 'ens', { n: { kcal: 356 } }), prod('pb', 'Teh plain', 'x3')];
const goals = { name: 'Basics', main: 'kcal', keys: [], goals: { kcal: { goal: 2000, type: 'max' } } };
const seed = (flag) => `(() => { const db = window.__db; db.products = ${JSON.stringify(mine)}; db.intake_entries = ${JSON.stringify(FOODS.map(f => f[2]))};
  db.intake_settings = [{ owner: 'me', settings: { setup: true, picsOlder: 1${flag} } }];
  const v = (id, slot, dishes, photos) => ({ id, owner: 'me', place_id: 'j2b', day: '${T}', slot, s: null, people: [{ name: 'Sam', me: true }], dishes, photos, meals: {}, legacy: false, created_at: '${T}T01:00:00Z' });
  db.visits.push(v('v9', 'dinner', [{ name: 'Laksa bowl', base: { kcal: 100 }, eaters: [0] }], [${JSON.stringify(P('dish', { dish: 'Laksa bowl', review: false }))}]), v('v8', 'breakfast', [{ name: 'Loose photo', base: { kcal: 100 }, eaters: [0] }], [${JSON.stringify(P('loose', { dish: null, review: false }))}]));
  db.intake_viewers = [{ owner: 'me', viewer: 'f1', from_day: null, active: true, summary: true, goal: false, places: false, until_day: null, goal_until: null, goals: ${JSON.stringify(goals)}, created_at: '2026-01-01' }]; })();`;
const want = Object.fromEntries(FOODS.map(f => [f[0], f[1]]));
const run = async (name, flag, shot) => {
  const t = await open({ seed: seed(flag) }); const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 500);
  await pg.route(/supabase\.co\/storage\/v1\/object\/public\/photos\//, r => /\/plc-/.test(r.request().url()) ? r.fulfill({ status: 404, body: '' }) : r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'image/gif' }, body: Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64') }));
  await pg.locator('[data-tour=tab-intake]').click(); await W(4500); await pg.meals();
  const seen = {};
  for (const s of ['Breakfast', 'Lunch', 'Dinner']) {
    const h = pg.getByRole('button', { name: new RegExp('^' + s) }).first(); if (await h.getAttribute('aria-expanded') !== 'true') { await h.click(); await W(500); }
    Object.assign(seen, await pg.evaluate(() => Object.fromEntries([...document.querySelectorAll('button[aria-label^="View photo of "]')].map(b => [b.getAttribute('aria-label').replace('View photo of ', ''), (b.querySelector('img') || { src: '' }).src.replace(/^.*\/(\w+)-[tf]\..*$/, '$1')]))));
  }
  const diff = (got, sent) => Object.keys(want).filter(k => (sent || k !== 'By place') && (got[k] || null) !== want[k]).map(k => k + ': ' + (got[k] || 'none') + ', not ' + (want[k] || 'none'));
  check(name + '1 I see the right picture on each food', !diff(seen).length, diff(seen));
  const grab = () => pg.evaluate(() => Object.fromEntries([...document.querySelectorAll('button[aria-label^="View photo of "]')].filter(b => b.offsetParent).map(b => [b.getAttribute('aria-label').replace('View photo of ', ''), b.querySelector('img').src.replace(/^.*\/(\w+)-[tf]\..*$/, '$1')])));
  // what the database hands the other person, drawn the way their app does
  const theirs = await db(() => { const v = __db.intake_viewers[0], pp = v.goals.pp || {}; return Object.fromEntries(__db.intake_entries.map(e => [e.name, (((e.photos || [])[0] || {}).t || pp[e.name.toLowerCase()] || '').replace(/^.*\/(\w+)-[tf]\..*$/, '$1') || null])); });
  check(name + '2 what they’re sent is the same', !diff(theirs, true).length, diff(theirs, true));
  const social = pg.getByRole('region', { name: 'Social' }); await social.getByRole('button', { name: /^Social:/ }).click(); await W();
  await social.getByRole('button', { name: 'Change or stop sharing' }).click(); await W(700);
  await pg.getByRole('button', { name: 'See what they see' }).click(); await W(700);
  check(name + '3 “See what they see” counts them', /9 of 11 foods from the last weeks show a picture/.test(await pg.getByRole('note').innerText()), await pg.getByRole('note').innerText());
  check(name + '3b …and names one whose file is missing', /One picture won’t load: By place\./.test(await pg.getByRole('alert').innerText()));
  await pg.getByRole('button', { name: /: main goal/ }).first().click(); await W(800);
  const prev = await grab(); check(name + '4 …and shows the same pictures', !diff(prev).length, diff(prev)); if (shot) await t.shot(shot);
  check(name + ' no app errors', !t.errs.length, t.errs); await t.b.close();
};
Promise.all([run('A', ', itemVersions: 1', '320-preview'), run('B (nothing sorted yet)', ', itemVersions: 0')]).catch(e => { console.log(String(e.stack || e).slice(0, 900)); process.exit(1); });
