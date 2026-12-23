const { open } = require('./lib.cjs');
// Inside a meal (Lunch opened), Reorder lets you drag a food to the top, or move it there in a
// tap; the top food's photo becomes the meal's photo. The order is kept in your settings.
const U = 'https://wgtvajhtqubcujqzqkyc.supabase.co/storage/v1/object/public/photos/me/meals/';
const ph = (id) => `[{ id: '${id}', t: '${U}${id}-t.webp', f: '${U}${id}-f.webp', dish: null }]`;
const seed = `(() => {
  const db = window.__db; const T = '2026-12-19';
  db.intake_entries = db.intake_entries.filter(e => !(e.day === T && e.slot === 'lunch'));
  db.intake_entries.push(
    { id: 'l1', owner: 'me', day: T, slot: 'lunch', name: 'Teh peng', qty: 1, base: { kcal: 90 }, n: { kcal: 90 }, photos: [], created_at: T + 'T12:00:00Z' },
    { id: 'l2', owner: 'me', day: T, slot: 'lunch', name: 'Fishball noodles', qty: 1, base: { kcal: 400 }, n: { kcal: 400 }, photos: ${ph('fbn')}, created_at: T + 'T12:01:00Z' },
    { id: 'l3', owner: 'me', day: T, slot: 'lunch', name: 'Ngoh hiang', qty: 1, base: { kcal: 300 }, n: { kcal: 300 }, photos: ${ph('ngh')}, created_at: T + 'T12:02:00Z' });
})();`;
(async () => {
  const t = await open({ seed }); const { pg, check, db } = t;
  const W = (ms) => pg.waitForTimeout(ms || 500);
  const names = () => pg.getByRole('button', { name: /^Change or remove / }).evaluateAll(bs => bs.map(b => b.getAttribute('aria-label').replace('Change or remove ', '').replace(/, \d+ photos?$/, '')));
  await pg.locator('[data-tour=tab-intake]').click(); await W(1500); await pg.meals();
  const lunch = pg.getByRole('button', { name: /^Lunch/ }).first();
  if (await lunch.getAttribute('aria-expanded') !== 'true') { await lunch.click(); await W(600); }
  check('I1 the logged order to start', (await names()).join() === 'Teh peng,Fishball noodles,Ngoh hiang', await names());
  check('I2 no meal-order control: Reorder sits inside the open meal', await pg.getByRole('button', { name: 'Reorder meals' }).count() === 0 && await pg.getByRole('button', { name: 'Reorder Lunch' }).count() === 1);
  await pg.getByRole('button', { name: 'Reorder Lunch' }).click(); await W();
  const list = pg.getByRole('list', { name: 'Order of Lunch' });
  const order = () => list.getByRole('listitem').evaluateAll(xs => xs.map(x => x.getAttribute('aria-label')));
  check('I3 each food has a handle; the first photo is the meal photo', await list.getByRole('button', { name: /^Drag / }).count() === 3 && (await order())[1] === '2. Fishball noodles, featured photo', await order());
  // drag Ngoh hiang (last) to the top
  await list.evaluate(e => e.scrollIntoView({ block: 'center' })); await W(300);
  const h = await list.getByRole('button', { name: 'Drag Ngoh hiang' }).boundingBox();
  await pg.mouse.move(h.x + h.width / 2, h.y + h.height / 2); await pg.mouse.down();
  for (let i = 1; i <= 10; i++) { await pg.mouse.move(h.x + h.width / 2, h.y + h.height / 2 - i * 14); await W(20); }
  await t.shot('230-item-drag');
  await pg.mouse.up(); await W(600);
  check('I4 dragged to the top, and its photo is now the meal photo', (await order()).join('|') === '1. Ngoh hiang, featured photo|2. Teh peng|3. Fishball noodles', await order());
  await list.getByRole('button', { name: 'Move Fishball noodles to the top' }).click(); await W(500);
  check('I5 Move to the top in one tap', (await order())[0] === '1. Fishball noodles, featured photo', await order());
  await t.shot('231-item-order');
  const st = await db(() => window.__db.intake_settings[0].settings.itemOrder);
  check('I6 kept in your settings for that day and meal', JSON.stringify(st && st['2026-12-19|lunch']) === '["l2","l3","l1"]', st);
  await pg.getByRole('button', { name: 'Done' }).first().click(); await W(500);
  check('I7 the meal shows the new order', (await names()).join() === 'Fishball noodles,Ngoh hiang,Teh peng', await names());
  const cover = await lunch.locator('img').first().getAttribute('src');
  check('I8 the meal’s photo is the top food’s', /fbn-t/.test(cover || ''), cover);
  await pg.locator('[data-tour=tab-overview]').click(); await W(800);
  await pg.locator('[data-tour=tab-intake]').click(); await W(1200); await pg.meals();
  const l2 = pg.getByRole('button', { name: /^Lunch/ }).first();
  if (await l2.getAttribute('aria-expanded') !== 'true') { await l2.click(); await W(600); }
  check('I9 still in that order after leaving Intake and coming back', (await names()).join() === 'Fishball noodles,Ngoh hiang,Teh peng', await names());
  check('no app errors', !t.errs.length, t.errs);
  await t.b.close();
})();
