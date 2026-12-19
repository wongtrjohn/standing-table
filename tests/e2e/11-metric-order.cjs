const { open } = require('./lib.cjs');
// Metric order: the Daily summary and shared logs list the set's goals in the set's order or in
// food label order (the choice is kept); the set editor moves metrics up and down, or sorts them
// like a food label, and the goals bubble, the metrics under the ring and the summary follow it.
(async () => {
  const seed = `(() => {
    const db = window.__db;
    const iso = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const T = iso(0);
    db.intake_entries = [{ id: 'm1', owner: 'me', day: T, slot: 'lunch', name: 'Chicken rice', qty: 1, base: { kcal: 600, protein: 30, sodium: 1200, fat: 20 }, n: { kcal: 600, protein: 30, sodium: 1200, fat: 20 }, created_at: T + 'T12:00:00Z' }];
    db.intake_settings = [{ owner: 'me', settings: { setup: true, activeSet: 's1', sets: [{ id: 's1', name: 'Mine', icon: 'leaf', main: 'kcal', show: ['protein', 'sodium'],
      items: [{ k: 'kcal', goal: 2000, type: 'target' }, { k: 'sodium', goal: 2000, type: 'max' }, { k: 'protein', goal: 60, type: 'min' }, { k: 'fat', goal: 70, type: 'max' }] }] } }];
  })();`;
  const t = await open({ seed }); const { pg, check } = t;
  const W = (ms) => pg.waitForTimeout(ms || 600);
  const order = async (sel, names) => { const txt = await sel.innerText(); const ix = names.map(n => txt.indexOf(n)); return { ok: ix.every((v, i) => v >= 0 && (i === 0 || v > ix[i - 1])), ix }; };
  await pg.locator('[data-tour=tab-intake]').click(); await W(1200);

  // ── the Daily summary ────────────────────────────────────────────────────
  const sum = pg.getByRole('button', { name: /^Daily summary for/ });
  await sum.scrollIntoViewIfNeeded(); await sum.click(); await W();
  const card = sum.locator('xpath=ancestor::section[1]');
  let o = await order(card, ['Sodium', 'Protein', 'Fat']);
  check('O summary in the set’s order', o.ok, o.ix);
  await card.getByRole('radio', { name: 'US label' }).click(); await W();
  o = await order(card, ['Fat', 'Sodium', 'Protein']);
  check('O summary in US label order', o.ok, o.ix);
  await card.getByRole('radio', { name: 'SG label' }).click(); await W();
  o = await order(card, ['Protein', 'Fat', 'Sodium']);
  check('O summary in Singapore label order', o.ok, o.ix);
  await t.shot('110-label-order');
  // kept after closing and opening
  await sum.click(); await W(500); await sum.click(); await W();
  check('O label order kept', await card.getByRole('radio', { name: 'SG label' }).getAttribute('aria-checked') === 'true');
  await card.getByRole('radio', { name: 'Yours' }).click(); await W();
  o = await order(card, ['Sodium', 'Protein', 'Fat']);
  check('O back to the set’s order', o.ok, o.ix);

  // ── the set editor ───────────────────────────────────────────────────────
  await pg.evaluate(() => document.querySelector('.fl').scrollTo(0, 0)); await W(300);
  await pg.getByRole('button', { name: /^Your nutrition goals:/ }).click(); await W();
  await pg.getByRole('button', { name: /^Edit set “Mine”/ }).click(); await W();
  await pg.getByRole('button', { name: 'Edit Mine' }).click(); await W();
  check('O first can’t move up, last can’t move down', await pg.getByRole('button', { name: 'Move Sodium up' }).isDisabled() && await pg.getByRole('button', { name: 'Move Fat down' }).isDisabled());
  await pg.getByRole('button', { name: 'Move Fat up' }).click(); await W(200);
  await pg.getByRole('button', { name: 'Move Fat up' }).click(); await W(200);
  await t.shot('111-set-editor-order');
  await pg.getByRole('button', { name: 'Save set' }).click(); await W();
  let set = await pg.evaluate(() => window.__db.intake_settings[0].settings.sets[0]);
  check('O new order saved', set.items.map(i => i.k).join() === 'kcal,fat,sodium,protein', set.items.map(i => i.k));
  check('O under-ring list follows it', set.show.join() === 'sodium,protein', set.show);

  await pg.getByRole('button', { name: 'Edit Mine' }).click(); await W();
  await pg.getByRole('button', { name: 'Sort like a Singapore label' }).click(); await W(200);
  const moves = await pg.evaluate(() => [...document.querySelectorAll('button[aria-label$=" up"]')].map(b => b.getAttribute('aria-label').replace(/^Move | up$/g, '')).join());
  check('O sort like a Singapore label', moves === 'Protein,Fat,Sodium', moves);
  await pg.getByRole('button', { name: 'Sort like a US label' }).click(); await W(200);
  await pg.getByRole('button', { name: 'Move Protein up' }).click(); await W(200);
  await pg.getByRole('button', { name: 'Save set' }).click(); await W();
  set = await pg.evaluate(() => window.__db.intake_settings[0].settings.sets[0]);
  check('O sort like a US label, then a move', set.items.map(i => i.k).join() === 'kcal,fat,protein,sodium', set.items.map(i => i.k));
  check('O Singapore label order', await pg.evaluate(() => intakeLabelSort(['sodium', 'fiber', 'sugar', 'carbs', 'satfat', 'fat', 'protein', 'calcium', 'fluid'], 'sg').join()) === 'protein,fat,satfat,carbs,sugar,fiber,sodium,calcium,fluid');
  check('O an earlier “label” choice reads as US', await pg.evaluate(() => intakeOrderKey('label')) === 'us');
  await pg.getByRole('button', { name: 'Back' }).first().click(); await W(800);

  // ── other screens follow the set ─────────────────────────────────────────
  const ring = pg.getByRole('group', { name: 'Your set’s key metrics' });
  o = await order(ring, ['Protein', 'Sodium']);
  check('O under the ring follows the set', o.ok, o.ix);
  const bubble = pg.getByRole('button', { name: /^Your nutrition goals:/ });
  if (await bubble.getAttribute('aria-expanded') !== 'true') { await bubble.click(); await W(); }
  const goals = pg.getByRole('button', { name: /^Edit set “Mine”/ }).locator('xpath=ancestor::div[3]');
  o = await order(goals, ['Fat', 'Protein', 'Sodium']);
  check('O goals bubble follows the set', o.ok, o.ix);
  await sum.scrollIntoViewIfNeeded();
  if (await sum.getAttribute('aria-expanded') !== 'true') { await sum.click(); await W(); }
  o = await order(card, ['Fat', 'Protein', 'Sodium']);
  check('O summary follows the set', o.ok, o.ix);
  const snap = await pg.evaluate(() => intakeShareSnapshot({ settings: window.__db.intake_settings[0].settings, weights: [], products: [] }).keys);
  check('O shares carry the set’s order', snap.join() === 'fat,protein,sodium', snap);

  check('no app errors', !t.errs.length, t.errs);
  const fails = t.results.filter(r => !r.ok).length; console.log(fails ? fails + ' FAILED' : 'ALL ' + t.results.length + ' PASSED');
  await t.b.close();
})();
