const { open } = require('./lib.cjs');
// One slip for a visit and its food: one Save keeps the review and puts what you ate in your day.
// The slip is kept as you go, a failed save says so and loses nothing, and one tap takes both back.
(async () => {
  const t = await open({ seed: `__db.intake_entries.push({ id: 'e9', owner: 'me', day: '2026-12-19', slot: 'lunch', name: 'Fish soup', qty: 1, base: { kcal: 300 }, n: { kcal: 300 }, place_id: null, visit_id: null, created_at: '2026-12-19T12:10:00Z' });` }); const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 500);
  const btn = (n) => pg.getByRole('button', { name: n }).first();
  const go = async (id) => { await pg.evaluate(id => window.dispatchEvent(new CustomEvent('fl-go', { detail: { placeId: id } })), id); await W(900); };
  const mine = () => db(() => __db.intake_entries.filter(e => e.owner === 'me'));
  const visits = (p) => pg.evaluate(p => __db.visits.filter(v => v.place_id === p && !v.legacy), p);
  const body = () => pg.locator('body').innerText();
  const nDraft = () => db(() => Object.keys(localStorage).filter(k => k.startsWith('st-draft:')).length);

  // ── as you type, the Health Promotion Board's list; you pick the match ──
  await go('j4'); await t.newVisit();
  check('S1 it never guesses the meal: none is picked', await pg.getByRole('radio', { name: /^(Breakfast|Lunch|Snack|Dinner)$/, checked: true }).count() === 0);
  await pg.getByLabel('Dish name').fill('roasted chicken ri'); await W(900);
  const hit = btn(/^Add Roasted chicken rice,/);
  check('S2 dishes match the HPB list as you type, with the numbers on each', await hit.count() === 1 && /kcal/.test(await hit.getAttribute('aria-label')), await hit.getAttribute('aria-label').catch(() => null));
  check('S3 nothing is added until you pick', await btn(/^Change Roasted/).count() === 0);
  await hit.click(); await W(400);
  await pg.getByLabel('Dish name').fill('teh o'); await W(700); await pg.getByLabel('Dish name').press('Enter'); await W(400);
  // typed but not added: Save asks, instead of leaving it out
  await pg.getByLabel('Dish name').fill('Mystery kueh'); await W(500); await btn(/^Save (visit|review)/).click(); await W(500);
  check('S3b a dish typed but not added can’t be left out unnoticed', (await visits('j4')).length === 0 && /“Mystery kueh” isn’t on the slip yet/.test(await pg.getByRole('alert').first().innerText()) && await pg.evaluate(() => document.activeElement.getAttribute('aria-label')) === 'Dish name');
  await btn('Add “Mystery kueh” without numbers').click(); await W(400);
  check('S3c …and the note goes once it’s added', await pg.getByText('isn’t on the slip yet').count() === 0 && await btn(/^Change Mystery kueh/).count() === 1);
  check('S4 the total is live, with a + while a dish has no numbers', /\d\+\s*kcal/.test(await body()) && /Mystery kueh has no numbers yet/.test(await body()));

  // ── kept as you go ──
  await W(500); check('S5 it says the draft is kept', /Draft kept/.test(await body()) && await nDraft() === 1);
  await btn('Close, keeping the draft').click(); await W(700);
  check('S6 the place offers to finish it', await btn('Finish your visit').count() === 1);
  await btn('Finish your visit').click(); await W(900);
  check('S7 opened again, the dishes are back', await btn(/^Change Roasted chicken rice/).count() === 1 && await btn(/^Change Mystery kueh/).count() === 1);
  await btn('Start again').click(); await W(500);
  check('S8 Start again empties it…', await btn(/^Change Roasted chicken rice/).count() === 0);
  await btn('Undo').click(); await W(500);
  check('S9 …and Undo brings it back', await btn(/^Change Roasted chicken rice/).count() === 1);

  // ── a save that fails keeps everything ──
  await btn(/^Save visit/).click(); await W(500);
  check('S10 the food can’t go in without a meal: it asks, and saves nothing yet', (await visits('j4')).length === 0 && /Pick one to save/.test(await pg.getByRole('alert').first().innerText()), await pg.getByRole('alert').allInnerTexts());
  await pg.getByRole('radio', { name: 'Snack' }).click(); await t.rate(8); await t.again(true);
  check('S11 the button says what one Save will do', /^Save review and log [\d,]+\+? kcal$/.test(await btn(/^Save review/).innerText()), await btn(/^Save review/).innerText());
  await db(() => { window.__failOnce = 'visits'; });
  const n0 = (await mine()).length;
  await btn(/^Save review/).click(); await W(1500);
  check('S12 it says it isn’t saved, and that the slip is safe', /Not saved/.test(await pg.getByRole('alert').first().innerText()) && /safe on this phone/.test(await pg.getByRole('alert').first().innerText()) && await nDraft() === 1 && (await mine()).length === n0);
  await btn('Try again').click(); await W(1800);
  let v = (await visits('j4'))[0], added = (await mine()).filter(e => e.visit_id === (v && v.id));
  check('S13 Try again saves the review and the food together', v && v.s && v.s.food === 8 && v.again === true && v.slot === 'snack' && added.length === 3 && added.every(e => e.slot === 'snack' && e.day === '2026-12-19'), { v, added: added.map(e => [e.name, e.slot, e.n]) });
  check('S14 a dish without numbers stays blank, never 0', added.find(e => e.name === 'Mystery kueh').n.kcal == null, added.find(e => e.name === 'Mystery kueh'));
  const page = await pg.getByRole('region', { name: 'Saved' }).innerText();
  check('S15 it says it went to both places, with your score', /Saved in both places/.test(page) && /8\.0 overall/.test(page) && /Your snack/i.test(page), page); await t.shot('380-saved');
  check('S16 the draft is gone', await nDraft() === 0);
  await btn('Undo both').click(); await W(1500);
  check('S17 Undo takes back the visit and the food, and the slip is open again as it was', (await visits('j4')).length === 0 && (await mine()).length === n0 && await btn(/^Change Roasted chicken rice/).count() === 1 && await pg.getByRole('radio', { name: 'Snack' }).getAttribute('aria-checked') === 'true');

  // ── switched off, only the review is saved ──
  await t.countInDay(false);
  check('S18 switched off, the button drops the food', (await btn(/^Save review/).innerText()).trim() === 'Save review');
  await btn(/^Save review/).click(); await W(1500);
  check('S19 …and nothing goes in your day', (await visits('j4')).length === 1 && (await mine()).length === n0 && /^Saved\.$/m.test(await pg.getByRole('region', { name: 'Saved' }).innerText()));
  await pg.getByRole('region', { name: 'Saved' }).getByRole('button', { name: 'Done' }).click(); await W(700);
  // turned on later, it goes in; a change to the visit then changes the day; off again takes it out
  await t.openVisit(/19 Dec|Today/); await t.countInDay(true); await btn(/^Save review/).click(); await W(1500);
  const inDay = async () => { const id = (await visits('j4'))[0].id; return (await mine()).filter(e => e.visit_id === id); };
  check('S20 turned on later, the food goes in', (await inDay()).length === 3);
  await t.openVisit(/19 Dec|Today/); await btn(/^Change Mystery kueh/).click(); await W(500);
  await pg.getByRole('dialog', { name: 'Mystery kueh' }).getByRole('button', { name: /^Remove|^Take/ }).first().click(); await W(500);
  await btn(/^Save review/).click(); await W(1500);
  check('S21 a dish taken off the visit leaves your day too', (await inDay()).length === 2, (await inDay()).map(e => e.name));
  await t.openVisit(/19 Dec|Today/); await t.countInDay(false); await btn(/^Save review/).click(); await W(1500);
  check('S22 switched off, the food comes out and the review stays', (await inDay()).length === 0 && !!(await visits('j4'))[0].s);

  // ── the same plate logged twice ──
  await go('j1'); await t.newVisit(); await pg.getByRole('radio', { name: 'Lunch' }).click();
  await t.dish('Fish soup'); await btn(/^Save visit/).click(); await W(900);
  const same = pg.getByRole('dialog', { name: 'Is this the same plate?' });
  check('S23 a food already in that meal: it asks if it’s the same plate', await same.count() === 1 && /Fish soup is in your lunch today already/.test(await same.innerText()));
  await same.getByRole('button', { name: 'Same one, count it once' }).click(); await W(1500);
  const lak = (await mine()).filter(e => e.name === 'Fish soup' && e.slot === 'lunch');
  check('S24 the same one is counted once, and now belongs to the visit', lak.length === 1 && lak[0].n.kcal === 300 && lak[0].visit_id === ((await visits('j1')).find(v => v.day === '2026-12-19') || {}).id, lak);
  check('S25 no page errors', t.errs.length === 0, t.errs);
  await t.b.close();
})();
