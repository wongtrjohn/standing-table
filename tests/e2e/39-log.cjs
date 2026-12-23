const { open } = require('./lib.cjs');
// The Log button: food at home goes in with one tap and an Undo; eating out opens the slip; a visit
// saved without a score can be scored later from Intake in a few taps; the round table shows the day.
(async () => {
  const t = await open({ pre: 'try { localStorage.clear(); } catch (e) {}' }); const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 500);
  const btn = (n) => pg.getByRole('button', { name: n }).first();
  const mine = () => db(() => __db.intake_entries.filter(e => e.owner === 'me'));
  const log = pg.getByRole('dialog', { name: 'Log food' });
  const openLog = async () => { await pg.locator('[data-tour=tab-log]').click(); await W(900); };

  await openLog();
  check('L1 Log is in the bottom bar and opens one question', /What did you eat\?/.test(await log.innerText()));
  await t.find().fill('burnt'); await W(700);
  check('L2 one search finds your places…', await btn('Log a visit to Burnt Ends').count() === 1);
  await t.find().fill('roasted chicken ri'); await W(1000);
  const row = log.getByRole('button').filter({ hasText: /^Roasted chicken rice/ }).first();
  check('L3 …and dishes, each with where its numbers come from', /HPB/.test(await row.innerText()) && /kcal/.test(await row.innerText()), await row.innerText());
  check('L4 …or a new place by that name', await btn('Find “roasted chicken ri” as a new place').count() === 1);
  const n0 = (await mine()).length;
  await row.click(); await W(900); await t.addPage(false);
  let now = await mine();
  check('L5 its page adds it, and says which meal', now.length === n0 + 1 && /Roasted chicken rice.* is in your /.test(await pg.locator('body').innerText()), now.slice(-1));
  await btn('Undo').click(); await W(800);
  check('L6 one tap takes it back', (await mine()).length === n0);
  // a save that fails keeps the food on the screen
  await db(() => { window.__failOnce = 'intake_entries'; });
  await t.find().fill('laksa'); await W(900); await log.getByRole('button').filter({ hasText: /^Laksa/ }).first().click(); await W(900); if (await pg.getByRole('dialog', { name: 'Add a food' }).count()) await t.addPage(false);
  check('L7 a failed save says so, and the food waits there', (await mine()).length === n0 && await btn('Try again').count() === 1);
  await btn('Try again').click(); await W(900);
  check('L8 Try again puts it in', (await mine()).length === n0 + 1 && await btn('Try again').count() === 0);
  await btn('More Laksa').click(); await W(700);
  check('L9 the amount changes where it was added', (await mine()).slice(-1)[0].qty === 1.5, (await mine()).slice(-1)[0]);
  // the number itself is a box: tap it and type any amount
  const amt = log.getByLabel('Servings of Laksa'), last = async () => (await mine()).slice(-1)[0];
  await amt.click(); check('Q1 tapped, it’s ready to type over', await amt.inputValue() === '1.5' && await amt.evaluate(e => e.selectionStart === 0 && e.selectionEnd === 3 && e.inputMode === 'decimal'));
  await pg.keyboard.type('0.8'); await pg.keyboard.press('Enter'); await W(500);
  let l = await last(); check('Q2 any amount can be typed, and its numbers follow', l.qty === 0.8 && Math.abs(l.n.kcal - l.base.kcal * 0.8) < 0.01 && await amt.inputValue() === '0.8', l);
  await amt.click(); await pg.keyboard.type('2.25'); await W(1100); check('Q3 it’s saved when you stop typing, without leaving the box', (await last()).qty === 2.25, await last());
  await btn('More Laksa').click(); await W(500); check('Q4 + goes on from what was typed', (await last()).qty === 2.75, await last());
  await amt.click(); await pg.keyboard.type('100'); await W(1000); check('Q5 too much is marked, and isn’t saved', await amt.getAttribute('aria-invalid') === 'true' && (await last()).qty === 2.75, await last());
  await pg.keyboard.press('Enter'); await W(500); check('Q6 …it goes back, and says why', await amt.inputValue() === '2.75' && /from 0\.05 to 50/.test(await pg.locator('body').innerText()));
  await amt.click(); await pg.keyboard.type('1/3'); await pg.keyboard.press('Tab'); await W(500); check('Q7 a third is a third', (await last()).qty === 0.33 && await amt.inputValue() === '⅓', await last());
  await amt.click(); await pg.keyboard.press('Backspace'); await pg.keyboard.press('Enter'); await W(500); check('Q8 emptied, it keeps what it had', (await last()).qty === 0.33 && await amt.inputValue() === '⅓');
  await t.shot('390-any-amount');
  await t.done();

  // ── eating out, from the same button ──
  await openLog();
  const heads = log.locator('h2 button[aria-expanded]');
  const names = await heads.allInnerTexts(), shut = await heads.evaluateAll(a => a.map(x => x.getAttribute('aria-expanded')));
  check('L9a your usuals come first, then eating out, both shut', names.length === 2 && /^Your usual /.test(names[0]) && /^Eating out\?/.test(names[1]) && shut.join() === 'false,false' && await btn(/^Somewhere new/).count() === 0, { names, shut });
  await t.shot('391-log-shut');
  await t.fold('Your usual ');
  check('L9b a tap shows your usuals, and only those', await log.getByRole('region', { name: /^Your usual / }).getByRole('button', { name: /^Add / }).count() > 0 && await btn(/^Somewhere new/).count() === 0);
  await t.fold('Eating out?'); await t.shot('392-log-open');
  check('L9c a tap shows places to eat out', await btn(/^Somewhere new/).count() === 1);
  await heads.first().click(); await W(300);
  check('L9d another tap shuts it', await log.getByRole('region', { name: /^Your usual / }).getByRole('button', { name: /^Add / }).count() === 0);
  await btn(/^Log a visit to Burnt Ends|^Log a visit to .*Burnt Ends/).click().catch(() => {}); await W(1000);
  check('L10 a place opens its slip', await pg.getByLabel('Dish name').count() === 1 && /Burnt Ends/.test(await pg.locator('h1').last().innerText()));
  await pg.getByRole('radio', { name: 'Snack' }).click(); await t.dish('Brisket'); await W(500);
  await btn('Close, keeping the draft').click(); await W(900); 
  await openLog();
  check('L10a an unfinished slip shows before you open “Eating out?”', /Burnt Ends isn’t finished yet/.test(await log.innerText()));
  await t.fold('Eating out?');
  check('L11 a slip you left is first under “Eating out?”, to finish', await btn(/^Finish your visit to Burnt Ends/).count() === 1);
  await btn(/^Finish your visit to Burnt Ends/).click(); await W(1000);
  check('L12 …with what you had put down', await btn(/^Change Brisket/).count() === 1);
  await t.save(1600);

  // ── score it later ──
  await pg.locator('[data-tour=tab-intake]').click(); await W(1000);
  const nudge = pg.getByRole('region', { name: 'A visit to score' });
  check('L13 Intake asks once about the visit you haven’t scored', /How was Burnt Ends\?/.test(await nudge.innerText()) && /not scored yet/.test(await nudge.innerText()));
  await btn('Score it: Burnt Ends').click(); await W(600);
  const sh = pg.getByRole('dialog', { name: 'How was it?' }); const vis = () => db(() => __db.visits.find(v => v.place_id === 'j1' && v.day === '2026-12-19'));
  await sh.getByRole('button', { name: /^Food, / }).click(); await sh.getByRole('radio', { name: 'Food 9 out of 10' }).click();
  await sh.getByRole('button', { name: 'Save score' }).click(); await W(1000);
  let v = await vis();
  check('L14 one part is kept without making up an overall score', !v.s && v.meals.part && v.meals.part.food === 9 && /1 of 4 scored/.test(await nudge.innerText()), v);
  await btn('Score it: Burnt Ends').click(); await W(600);
  check('L15 it opens with what you gave', /9/.test(await sh.getByRole('button', { name: /^Food, / }).getAttribute('aria-label')));
  for (const ax of ['Value', 'Vibe', 'Service']) { await sh.getByRole('button', { name: new RegExp('^' + ax + ', ') }).click(); await sh.getByRole('radio', { name: ax + ' 7 out of 10' }).click(); }
  await sh.getByRole('radio', { name: 'Go again' }).click(); await sh.getByRole('button', { name: 'Save score' }).click(); await W(1000);
  v = await vis();
  check('L16 all four make the review, and it stops asking', v.s && v.s.food === 9 && v.s.service === 7 && v.again === true && !v.meals.part && await nudge.getByText('Burnt Ends').count() === 0, v);
  await btn('Undo').click(); await W(1000);
  check('L17 Undo brings the question back', !(await vis()).s && await nudge.count() === 1);
  await btn('Score it: Burnt Ends').click(); await W(600);
  await sh.getByRole('button', { name: 'Don’t ask about this one' }).click(); await W(1000);
  check('L18 “Don’t ask about this one” is kept, and the visit stays', (await vis()).meals.noask === true && await nudge.getByText('Burnt Ends').count() === 0);

  // ── the round table ──
  const mid = pg.getByRole('button', { name: /^[\d,]+ kcal (to go|over), / }).first();
  check('L19 the middle of the table says what’s left, in words', await mid.count() === 1, await pg.getByRole('button', { name: /kcal/ }).first().getAttribute('aria-label'));
  await t.shot('390-table');
  const seat = btn('Breakfast: nothing yet. Add food');
  check('L20 a meal with nothing yet is an empty seat', await seat.count() === 1); await seat.click(); await W(900);
  check('L21 …that opens Log on that meal', await log.getByRole('radio', { name: 'Breakfast' }).getAttribute('aria-checked') === 'true');
  await pg.keyboard.press('Escape'); await W(500);
  check('L22 Escape closes it', await log.count() === 0);
  await btn('Previous day').click(); await W(700);
  check('L23 the day before is one tap away, and Next day comes back', /18 Dec/.test(await pg.locator('h1').first().innerText()) && await btn('Next day').count() === 1); await btn('Next day').click(); await W(600);
  check('L24 …to today, with no day after it', /19 Dec/.test(await pg.locator('h1').first().innerText()) && await btn('Next day').count() === 0);
  // ── one search over everything you have ──
  await pg.locator('[data-tour=tab-overview]').click(); await W(900); await btn(/^Search your places/).click(); await W(800);
  const box = pg.getByPlaceholder('Name, dish or area'); await box.fill('demps'); await W(700);
  const seen = await pg.locator('body').innerText();
  check('L25 Home’s search looks through your wishlist, visited and reviewed places at once', /Burnt Ends/.test(seen) && /Candlenut/.test(seen), seen.slice(0, 400));
  await box.fill('zzqq'); await W(500);
  check('L26 finding nothing says so', /Nothing|No (place|match)/i.test(await pg.locator('body').innerText()));
  check('L27 no page errors', t.errs.length === 0, t.errs);
  await t.b.close();
})();
