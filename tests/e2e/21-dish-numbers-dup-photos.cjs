const { open } = require('./lib.cjs');
// On the visit form each dish shows its calories, protein, carbs and fat, and "Nutrition"
// opens every number to read and change. A place's Photos spots photos that look the same
// (the same picture saved twice, on the place or on its visits) and lets you keep one.
const U = 'https://wgtvajhtqubcujqzqkyc.supabase.co/storage/v1/object/public/photos/me/';
const ph = (id, dish) => `{ id: '${id}', t: '${U}meals/${id}-t.webp', f: '${U}meals/${id}-f.webp', dish: ${dish ? `'${dish}'` : 'null'}, review: true }`;
const seed = `(() => {
  const db = window.__db;
  const d = new Date(); const T = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  db.places.find(p => p.id === 'j2b').photos = ['${U}front-a.webp'];
  db.visits.push({ id: 'vA', owner: 'me', place_id: 'j2b', day: T, slot: 'lunch', s: null, people: [{ name: 'Sam', me: true }, { name: 'Jamie' }],
    dishes: [{ name: 'Porridge', base: { kcal: 320, protein: 18, carbs: 45, fat: 7, sodium: 900 }, src: 'SG FoodID', eaters: [0, 1] }, { name: 'You tiao', base: null, src: null, eaters: [0] }],
    meals: {}, photos: [${ph('pA', 'Porridge')}, ${ph('pB', null)}], legacy: false, created_at: T + 'T12:00:00Z' });
  db.visits.push({ id: 'vB', owner: 'me', place_id: 'j2b', day: '2026-11-02', slot: 'dinner', s: null, people: [{ name: 'Sam', me: true }], dishes: [],
    meals: {}, photos: [${ph('pA2', null)}], legacy: false, created_at: '2026-11-02T12:00:00Z' });
})();`;
(async () => {
  const t = await open({ seed }); const { pg, check, db } = t;
  const W = (ms) => pg.waitForTimeout(ms || 600);
  const body = () => pg.locator('body').innerText();
  // pictures: A (and its copies) and B, made in the page; storage serves them
  const pics = await pg.evaluate(() => {
    const mk = (seedN) => { const c = document.createElement('canvas'); c.width = 300; c.height = 225; const x = c.getContext('2d');
      const g = x.createLinearGradient(0, 0, 300, 225); g.addColorStop(0, seedN ? '#1d4f7a' : '#f2c14e'); g.addColorStop(1, seedN ? '#e8e2d0' : '#7a2e1d'); x.fillStyle = g; x.fillRect(0, 0, 300, 225);
      for (let i = 0; i < 9; i++) { x.fillStyle = i % 2 ? '#fff' : '#222'; if (seedN) x.fillRect(20 + i * 30, 30 + (i % 3) * 50, 22, 80); else { x.beginPath(); x.arc(40 + (i % 3) * 100, 40 + Math.floor(i / 3) * 70, 20 + i * 2, 0, 6.3); x.fill(); } }
      return c.toDataURL('image/png').split(',')[1]; };
    return { A: mk(0), B: mk(1) };
  });
  await pg.route(/supabase\.co\/storage\/v1\/object\/public\/photos\//, (route) => {
    const u = route.request().url();
    const which = /\/(pA|pA2|front-a)-?[tf]?\.webp|front-a\.webp/.test(u) ? 'A' : 'B';
    return route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'image/png' }, body: Buffer.from(pics[which], 'base64') });
  });

  // ── the place: Photos finds the same picture three times ──
  await pg.goto('http://app.test/'); await W(1800);
  await pg.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /Candlenut/.test(x.textContent || '') && /Peranakan|Dempsey/.test(x.textContent || '')); if (b) b.click(); });
  await W(900);
  let gal = pg.getByRole('region', { name: 'Photos of this place' });
  if (!(await gal.count())) { await pg.yourLists(); await pg.getByText('Date spots', { exact: true }).click(); await W(700); await pg.getByText('Candlenut', { exact: true }).first().click(); await W(900); gal = pg.getByRole('region', { name: 'Photos of this place' }); }
  await W(1500);
  check('D1 the place shows all four photos', await gal.getByRole('button', { name: /^Open / }).count() === 4);
  const flag = gal.getByRole('button', { name: /look like duplicates|looks like a duplicate/ });
  check('D2 it says two look like duplicates (three copies of one, not the different one)', await flag.count() === 1 && /2 photos look like duplicates/.test(await flag.innerText()), await gal.innerText());
  await t.shot('210-dup-flag');
  await flag.click(); await W(600);
  const sheet = pg.getByRole('dialog', { name: 'Photos that look the same' });
  const grp = sheet.getByRole('group', { name: 'Same photo, 3 copies' });
  check('D3 one set of three copies, each saying where it is', await grp.count() === 1 && /Added to the place/.test(await grp.innerText()) && /Porridge/.test(await grp.innerText()) && /visit/.test(await grp.innerText()));
  await t.shot('211-dup-sheet');
  // keep the porridge one
  const labels = await grp.getByRole('button', { name: /^Open copy/ }).evaluateAll(bs => bs.map(b => b.getAttribute('aria-label')));
  const k = labels.findIndex(l => /Porridge/.test(l)) + 1;
  await grp.getByRole('button', { name: 'Keep copy ' + k + ', remove the others' }).click(); await W(1500);
  const s = await db(() => ({ place: window.__db.places.find(p => p.id === 'j2b').photos, a: window.__db.visits.find(v => v.id === 'vA').photos.map(p => p.id), b: window.__db.visits.find(v => v.id === 'vB').photos.map(p => p.id) }));
  check('D4 the other copies are gone: off the place and off the other visit; the kept one and the different one stay', s.place.length === 0 && s.a.join() === 'pA,pB' && s.b.length === 0, s);
  check('D5 it says so, and no duplicates are left', /2 copies removed\./.test(await sheet.innerText()) && /No duplicates left\./.test(await sheet.innerText()));
  await W(3500);
  const rm = await pg.evaluate(() => window.__removed || []);
  check('D6 the removed visit photo’s files are deleted', rm.some(x => /pA2-t/.test(x)) && !rm.some(x => /pA-t/.test(x)), rm);
  await sheet.getByRole('button', { name: 'Done' }).click(); await W(400);
  check('D7 the flag has gone', await gal.getByRole('button', { name: /look like duplicates|looks like a duplicate/ }).count() === 0 && await gal.getByRole('button', { name: /^Open / }).count() === 2);

  // ── the visit: each dish's numbers, to see and change ──
  await t.openVisit(/lunch/);
  const lines = () => pg.getByRole('list', { name: 'Dishes' }).innerText();
  check('N1 the dish shows your share of its calories, and that it’s shared', await pg.getByRole('button', { name: /^Change Porridge, .*160 kcal$/ }).count() === 1 && /Half each with Jamie · HPB/.test(await lines()), await lines());
  check('N2 a dish without numbers asks for them', await pg.getByRole('button', { name: 'Add the nutrition of You tiao' }).count() === 1);
  await t.shot('212-dish-numbers');
  const ps = await t.dishSheet('Porridge');
  check('N1b its page has your half: calories, protein, carbs and fat', /Your half\s*160 kcal/.test(await ps.innerText()) && /Protein\s*9 g/.test(await ps.innerText()) && /Split evenly, so half each\./.test(await ps.innerText()), await ps.innerText());
  await pg.getByRole('button', { name: 'See or change the nutrition of Porridge' }).click(); await W(500);
  const ns = pg.getByRole('dialog', { name: 'Porridge' });
  check('N3 Nutrition opens on every number, for one serving, shared by 2', await ns.getByRole('tab', { name: 'Nutrition', selected: true }).count() === 1 && await ns.getByLabel('Sodium in mg').inputValue() === '900' && /For 1 serving, from the Health Promotion Board \(HPB\)/.test(await ns.innerText()) && /each person gets 1\/2/.test(await ns.innerText()));
  await ns.getByRole('button', { name: 'All nutrients' }).click(); await W(200);
  check('N4 All nutrients shows the rest', await ns.getByLabel(/^Fibre in g|^Fiber in g/).count() === 1);
  await t.shot('213-dish-nutrition-sheet');
  await ns.getByLabel('Protein in g').fill('22');
  await ns.getByRole('button', { name: 'Save numbers' }).click(); await W(400);
  check('N5 the change shows on the dish, marked as yours', /Half each with Jamie · Your numbers/.test(await lines()));
  await pg.getByRole('button', { name: 'Add the nutrition of You tiao' }).click(); await W(500);
  const ys = pg.getByRole('dialog', { name: 'You tiao' });
  check('N6 a dish without numbers opens on Look up, with Type numbers beside it', await ys.getByRole('tab', { name: 'Look up', selected: true }).count() === 1 && await ys.getByRole('tab', { name: 'Type numbers' }).count() === 1);
  await ys.getByRole('tab', { name: 'Type numbers' }).click(); await W(200);
  await ys.getByLabel('Calories in kcal').fill('250'); await ys.getByLabel('Fat in g').fill('14');
  await ys.getByRole('button', { name: 'Save numbers' }).click(); await W(400);
  check('N7 typed numbers show on the dish', await pg.getByRole('button', { name: /^Change You tiao, .*250 kcal$/ }).count() === 1);
  check('N8 my meal adds them up (half the shared porridge)', /Your lunch\s*410\s*kcal/.test(await body()));
  await t.save();
  const v = await db(() => window.__db.visits.find(x => x.id === 'vA').dishes);
  check('N9 saved', v[0].base.protein === 22 && v[0].base.sodium === 900 && v[0].src === 'Yours' && v[1].base.kcal === 250, v);
  check('no app errors', !t.errs.length, t.errs);
  await t.b.close();
})();
