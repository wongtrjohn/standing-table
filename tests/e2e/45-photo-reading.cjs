const { open } = require('./lib.cjs');
const path = require('path');
// Photo reading: the notice first, the owner picking friends, a photo of the food, and a photo of a label.
// The AI is a stand-in here: each check says what it "saw".
const ON = (more) => `window.__photoAi = Object.assign({ allowed: true, owner: true, running: true, engine: 'google', people: [], words: null, agreedTo: null, left: 15, per_person: 15, used: 3, resets: new Date(2026, 11, 20, 16).toISOString() }, ${JSON.stringify(more || {})});`;
const AGREED = { words: 3, agreedTo: 'google' };
const JPG = path.join(__dirname, 'label.jpg');
const D = (name, more) => ({ name, others: [], drink: false, portion: 1, pieces: 0, sure: true, kcal: [500, 700], protein: 25, carbs: 70, fat: 22, ...more });
const meal = (...dishes) => ({ ok: true, left: 14, meal: { dishes } });
const label = (more) => ({ ok: true, left: 4, label: { name: 'Hi-Cal Drink', brand: 'Acme', serving: '1 bottle (200 ml)', columns: ['Per 100 ml', 'Per serving (200 ml)'], rows: [
  ['Energy', 'kcal', '150', '300'], ['Energy', 'kJ', '628', '1255'], ['Protein', 'g', '6.0', '12.0'], ['Total fat', 'g', '5.0', '10.0'], ['Saturated fat', 'g', '0.5', '1.0'], ['Carbohydrate', 'g', '20.2', '40.4'], ['Sugars', 'g', '', '9.0'], ['Salt', 'g', '0.1', '0.2'], ['Vitamin D3', 'IU', '80', '160'], ['Calcium', 'mg', '120', '340'], ['Zinc', 'mg', '1.1', '2.2', false], ['Iron', 'mg', '', '', false], ['Choline', 'mg', '30', '60'],
].map(([name, unit, a, b, sure]) => ({ name, unit, amounts: [a, b], sure: sure !== false })), ...(more || {}) } });
// each part has its own page, so they run side by side
const part = async (seed, run) => {
  const t = await open(seed ? { seed } : {}), { pg, check, db } = t;
  const W = (ms) => pg.waitForTimeout(ms || 500), btn = (n) => pg.getByRole('button', { name: n }).first(), dlg = (n) => pg.getByRole('dialog', { name: n });
  const snap = async (el) => { const [fc] = await Promise.all([pg.waitForEvent('filechooser'), el.click()]); await fc.setFiles(JPG); };
  // what the reader answers: one thing every time, or a list, in order
  const say = (r) => pg.evaluate((x) => { let n = 0; window.__photoReply = () => (Array.isArray(x) ? x[Math.min(n++, x.length - 1)] : x); }, r);
  const page = dlg(/^(Check|Nutrition of) your /), form = dlg('Add a food');
  try {
    await run({ t, pg, check, db, W, btn, snap, say, page, form, notice: dlg('Before you use photo logging'), shot: dlg('Photo of the food'), log: dlg('Log food'), acc: dlg('Photo reading'),
      food: btn(/^Take a photo of the food for /), addBtn: page.getByRole('button', { name: /^(Add|Nothing|Next)/ }), dish: (i) => page.getByRole('region', { name: new RegExp('^Dish ' + i + ':') }),
      cam: form.getByRole('button', { name: /^Take (a|another) photo of the label/ }), val: (l) => form.getByLabel(new RegExp('^(' + l + ') in ')).inputValue(),
      mine: () => db(() => __db.intake_entries.filter(e => e.owner === 'me' && e.day === '2026-12-19')),
      sent: () => db(() => (window.__photoSent || []).map(({ image, ...b }) => ({ ...b, len: (image || '').length, head: (image || '').slice(0, 6) }))) });
    check('no errors on the page', t.errs.length === 0, t.errs);
  } catch (e) { check('a part stopped early', false, String(e && e.stack || e).slice(0, 380)); }
  await t.b.close();
};
Promise.all([
  // ── nothing shows until it's set up, or for someone who isn't switched on ──
  part(null, async ({ t, pg, check, db, W, btn, snap, say, page, form, notice, shot, log, acc, food, addBtn, dish, cam, val, mine, sent }) => {
  await btn('Intake').click(); await W(900); await pg.addMeal('Snack');
  check('A1 not set up: no photo reading on Intake', await pg.getByText('Photo of the food').count() === 0 && await btn(/^Find food for /).count() === 1);
  await btn(/^Find food for /).click(); await W(700);
  check('A2 …nor in Log food, where the plain photo stays', await pg.getByText('AI names the dishes').count() === 0 && await btn('Take a photo of the food').count() === 1);
  await btn('Close').click(); await W(400); await btn(/account/i).click(); await W(900);
  check('A3 …nor in your account', await pg.getByText('Photo reading').count() === 0 && await pg.getByText('Export a backup').count() === 1);
  }),
  part(ON({ allowed: false, owner: false }), async ({ t, pg, check, db, W, btn, snap, say, page, form, notice, shot, log, acc, food, addBtn, dish, cam, val, mine, sent }) => {
  await btn('Intake').click(); await W(900); await pg.addMeal('Snack');
  check('A4 not switched on by the owner: nothing shows', await pg.getByText('Photo of the food').count() === 0);
  }),

  // ── the notice ──
  part(ON(), async ({ t, pg, check, db, W, btn, snap, say, page, form, notice, shot, log, acc, food, addBtn, dish, cam, val, mine, sent }) => {
  await btn('Intake').click(); await W(900); await pg.addMeal('Snack');
  check('B1 the owner sees it on Intake', await food.count() === 1, await pg.locator('main').innerText().then(x => x.slice(0, 300)));
  await food.click(); await W(700);
  const words = await notice.innerText();
  check('B2 the notice is first, in full', /AI can get it wrong/.test(words) && /oil, sugar or allergens/.test(words) && /isn’t medical advice/.test(words) && /sent to Google/.test(words) && /people there may see it/.test(words) && /18 or over/.test(words) && /names of foods you often log, and up to 4 of your earlier food photos/.test(words) && /small copy is kept/.test(words) && /delete them in your account/.test(words), words);
  await t.shot('45-notice');
  await notice.getByRole('button', { name: 'Not now' }).click(); await W(500);
  check('B3 “Not now” sends nothing and keeps nothing', (await sent()).length === 0 && await db(() => window.__photoAi.words) === null && await notice.count() === 0);
  await pg.getByRole('dialog', { name: 'Log food' }).getByRole('button', { name: /^Take a photo of the food for/ }).click(); await W(500);
  await db(() => { window.__photoFail = 'photo_ai_agree'; });
  await notice.getByRole('button', { name: /I agree$/ }).click(); await W(500);
  check('B4 an agreement that didn’t save says so', /wasn’t saved/.test(await notice.innerText()));
  await db(() => { window.__photoFail = null; window.__photoAi.engine = 'claude'; });
  await notice.getByRole('button', { name: /I agree$/ }).click(); await W(600);
  const w2 = await notice.innerText();
  check('B5 the AI was changed meanwhile: the new notice, to agree to again', /sent to Anthropic/.test(w2) && /changed just now/.test(w2) && !/sent to Google/.test(w2), w2);
  await notice.getByRole('button', { name: /I agree$/ }).click(); await W(600);
  check('B6 agreed: ready for a photo', await notice.count() === 0 && await shot.getByRole('button', { name: 'Take or choose a photo' }).count() === 1 && await db(() => window.__photoAi.words) === 3);

  // ── a photo of the food ──
  await say(meal(D('Laksa', { others: ['Mee rebus'] }), D('Kopi', { drink: true, kcal: [90, 130] })));
  await snap(shot.getByRole('button', { name: 'Take or choose a photo' })); await W(1800);
  const one = (await sent())[0];
  check('C1 one small photo is sent, with the dish names and nothing about you', one.name === 'read-photo' && one.kind === 'meal' && /^\/9j\//.test(one.head) && one.len < 600000 && /(^|\n)Laksa(\n|$)/.test(one.dishes) && Object.keys(one).sort().join() === 'at,dishes,head,kind,len,name,type,usual', { ...one, dishes: one.dishes && one.dishes.length });
  const names = one.dishes.split('\n');
  check('C1b the whole list goes, everyday dishes first, each once', names.length === new Set(names).size && names.length > 1800 && names.length === await db(() => new Set(SG_ALL.map(d => d.name)).size) && names.indexOf('Caesar salad') > 200 && names.indexOf('Kopi') < 250 && one.dishes.length < 60000, [names.length, one.dishes.length]);
  check('C1c nothing is kept, and it doesn’t say it learns, until that’s set up', !/It learns/.test(await page.innerText()));
  const txt = await page.innerText();
  check('C2 the check page: what it looks like, and that AI can be wrong', /Laksa/.test(txt) && /Kopi/.test(txt) && /Read by AI, so it may be wrong\. Check it before you add it\./.test(txt), txt);
  await t.shot('45-check');
  const hpb = await db(() => ({ l: SG_ALL.find(d => d.name === 'Laksa').n.kcal, k: SG_ALL.find(d => d.name === 'Kopi').n.kcal, s: SG_ALL.find(d => d.name === 'Kopi siu dai').n.kcal, m: SG_ALL.find(d => d.name === 'Mee rebus').n.kcal }));
  check('C3 with the board’s numbers, not the AI’s', txt.includes(Math.round(hpb.l) + ' kcal') && txt.includes(Math.round(hpb.k) + ' kcal') && !/guess/.test(txt), [txt, hpb]);
  check('C3b names first: step 1 of 2, with nutrition next', /Step 1 of 2/.test(txt) && /^Next: nutrition of 2 foods$/.test((await addBtn.innerText()).trim()) && await page.getByLabel(/ in kcal$/).count() === 0, txt);
  check('C4 the other dish it could be is offered', await dish(1).getByRole('checkbox', { name: /^Mee rebus\./ }).count() === 1);
  const many = await dish(1).getByRole('checkbox').count(); check('C4b seven to tick, with only its first guess ticked', many === 7 && await dish(1).getByRole('checkbox', { checked: true }).count() === 1, many);
  await dish(2).getByRole('radio', { name: 'Less (siu dai)' }).click(); await W(300);
  check('C5 “How sweet?” changes the drink', await dish(2).getByRole('checkbox', { name: /^Kopi siu dai/ }).getAttribute('aria-checked') === 'true');
  await addBtn.click(); await W(500);
  const num = (i, l) => dish(i).getByLabel(new RegExp('^' + l + ' in '));
  check('C5b step 2: one food at a time, with how much and its numbers to change', /Step 2 of 2/.test(await page.innerText()) && /Food 1 of 2/.test(await page.innerText()) && Math.round(+await num(1, 'Calories').inputValue()) === Math.round(hpb.l) && await dish(2).count() === 0 && (await addBtn.innerText()).trim() === 'Next: Kopi siu dai', [await page.innerText(), await addBtn.innerText()]);
  await t.shot('45-numbers');
  const lots = dish(1).getByLabel(/^How many .* of Laksa$/);
  await lots.fill('0.7'); await W(200);
  check('C5a how much can be typed, and its numbers follow', Math.abs(+await num(1, 'Calories').inputValue() - hpb.l * 0.7) < 1, await num(1, 'Calories').inputValue());
  await t.shot('45-typed'); await lots.fill('1'); await lots.press('Enter');
  await dish(1).getByRole('button', { name: 'Less Laksa' }).click(); await W(200);
  check('C5c the numbers follow the amount', Math.abs(+await num(1, 'Calories').inputValue() - hpb.l / 2) < 1, await num(1, 'Calories').inputValue());
  const n0 = (await mine()).length;
  await addBtn.click(); await W(500);
  check('C5d then the next one, and the total on the last', /Food 2 of 2/.test(await page.innerText()) && await dish(1).count() === 0 && await num(2, 'Sugar').count() === 1 && (await addBtn.innerText()).includes(Math.round(hpb.l / 2 + hpb.s) + ' kcal') && (await mine()).length === n0, await addBtn.innerText());
  await addBtn.click(); await W(1500);
  const now = (await mine()).slice(n0);
  check('C6 both go in, the laksa at half', now.length === 2 && now[0].name === 'Laksa' && now[0].qty === 0.5 && Math.abs(now[0].n.kcal - hpb.l / 2) < 1 && now[1].name === 'Kopi siu dai', now);
  check('C7 each is marked: named by AI, numbers from the board', now.every(r => r.src === 'SG FoodID, named by AI'), now.map(r => r.src));
  check('C8 the photo is on the first, and it doesn’t become an item', (now[0].photos || []).length === 1 && !(now[1].photos || []).length && await db(() => !(__db.products || []).some(p => p.photo)), [now.map(r => (r.photos || []).length), await db(() => (__db.products || []).map(p => [p.name, p.note, !!p.photo]))]);
  await btn('Undo').click(); await W(800);
  check('C9 one Undo takes them back', (await mine()).length === n0);
  await btn('Close').click(); await W(500);
  }),

  part(ON(AGREED), async ({ t, pg, check, db, W, btn, snap, say, page, form, notice, shot, log, acc, food, addBtn, dish, cam, val, mine, sent }) => {
  await btn('Intake').click(); await W(900); await pg.addMeal('Snack');
  // agreed before: straight to the camera. Not on the list, pieces, "Something else", missed, leave out
  await say(meal(D('Truffle arancini', { sure: false, kcal: [600, 800] }), D('Chicken satay with sauce', { pieces: 6, portion: 1 }), D('Hainanese chicken rice')));
  await snap(food); await W(2200);
  check('D1 agreed already: straight to the camera, then the check page', await page.count() === 1 && await notice.count() === 0);
  const r1 = await dish(1).innerText();
  check('D2 a dish the board doesn’t have: the AI’s own guess, as a range, said to be one', /Not sure/.test(r1) && /own guess/.test(r1) && /600 to 800 kcal/.test(r1) && /~700 kcal/.test(r1), r1);
  check('D4 another name for a dish finds the board’s', /closest to “Hainanese chicken rice”/.test(await dish(3).innerText()) && /Steamed chicken rice/.test(await dish(3).innerText()), await dish(3).innerText());
  await t.shot('45-check-2');
  await dish(3).getByRole('button', { name: /^Leave out/ }).click(); await W(300);
  check('D5 leave one out', await dish(3).count() === 0 && /^Next/.test(await addBtn.innerText()));
  await dish(2).getByRole('button', { name: 'Something else' }).click(); await W(500);
  const find = pg.getByRole('dialog', { name: 'What is it?' });
  await find.getByLabel('A dish or a drink').fill('beef satay'); await W(400);
  await find.getByRole('button', { name: /^Use Beef satay with sauce/ }).click(); await W(500);
  check('D6 “Something else” swaps it, still six', /^Dish 2: Beef satay with sauce$/.test(await dish(2).getAttribute('aria-label')), await dish(2).innerText());
  await page.getByRole('button', { name: 'Something it missed' }).click(); await W(500);
  await find.getByLabel('A dish or a drink').fill('barley drink'); await W(400);
  await find.getByRole('button', { name: /^Use Barley drink,/ }).click(); await W(500);
  check('D7 “Something it missed” adds one', /You added/.test(await dish(3).innerText()));
  await addBtn.click(); await W(500); await addBtn.click(); await W(500);
  check('D7b six sticks of satay are six, and three go in', /6/.test(await dish(2).getByRole('group', { name: /^How much/ }).innerText()) && /sticks/.test(await dish(2).innerText()) && /^Next: Barley/.test((await addBtn.innerText()).trim()), await dish(2).innerText());
  await addBtn.click(); await W(400); check('D7c three go in', /^Add 3 to /.test((await addBtn.innerText()).trim()), await addBtn.innerText());
  const n1 = (await mine()).length; await addBtn.click(); await W(1500);
  const now = (await mine()).slice(n1);
  check('D8 marked for what each is: a guess, and your own picks', now.length === 3 && now[0].src === 'AI estimate' && now[0].n.kcal === 700 && now[1].src === 'SG FoodID' && now[1].qty === 6 && now[2].src === 'SG FoodID', now.map(r => [r.name, r.src, r.qty]));
  await pg.getByRole('dialog', { name: 'Log food' }).getByRole('button', { name: 'Done' }).click(); await W(900);
  await pg.meals(); check('D9 the day says which are AI estimates', /AI estimate/.test(await pg.locator('main').innerText()));

  // ── when it doesn't work ──
  await say([{ ok: false, why: 'busy', wait: 3, left: 13 }, meal(D('Laksa'))]);
  await snap(food); await W(1300);
  check('E1 busy: it says it’s trying again by itself', /The AI is busy/.test(await shot.innerText()) && /Trying again in \d second/.test(await shot.innerText()), await shot.innerText());
  await W(3200);
  check('E2 …and then it does', await page.count() === 1);
  await page.getByRole('button', { name: 'Close' }).click(); await W(500);
  check('E3 closed: nothing added, and the photo waits for the food you pick', /Pick the food and it goes with it/.test(await pg.getByRole('dialog', { name: 'Log food' }).innerText()));
  const again = log.getByRole('button', { name: /^Take a photo of the food for/ });
  const cases = [['person', /used your 15 photos\. More from 4 pm tomorrow/, false], ['app', /all used, for everyone\. More from 4 pm tomorrow/, false], ['nothing', /No food found/, 'Take another photo'], ['blocked', /wouldn’t read that photo/, 'Take another photo'], ['key', /isn’t set up right yet/, 'Try again'], ['failed', /didn’t work/, 'Try again']];
  for (const [why, re, next] of cases) {
    await say({ ok: false, why }); await snap(again); await W(900);
    const x = await shot.innerText();
    check('E4 ' + why + ': says what happened and what to do', re.test(x) && /Type it instead/.test(x) && (next ? x.includes(next) : !/Try again|another photo/.test(x)), x);
    await shot.getByRole('button', { name: 'Type it instead' }).click(); await W(400);
  }
  await say({ error: { name: 'FunctionsFetchError' } }); await snap(again); await W(900);
  check('E5 no signal: the photo is kept', /photo is still here/.test(await shot.innerText()));
  await say(meal(D('Laksa'))); await shot.getByRole('button', { name: 'Try again' }).click(); await W(900);
  check('E6 …and goes with one tap', await page.count() === 1);
  await page.getByRole('button', { name: 'Close' }).click(); await W(400);
  await db(() => { window.__photoReply = () => new Promise(() => {}); });
  await snap(again); await W(900);
  check('E7 while it looks, you can type it instead', /Looking at your plate/.test(await shot.innerText()));
  await shot.getByRole('button', { name: 'Type it instead' }).click(); await W(500);
  check('E8 …and you’re in the search box', await pg.evaluate(() => document.activeElement.getAttribute('aria-label')) === 'A dish, a drink or a place' && await shot.count() === 0);
  // never an answer, or a slow one that came to nothing: it stops, and doesn't start over by itself
  const asked = async () => (await sent()).length;
  await db(() => { PHOTO_WAIT.most = 1200; window.__photoReply = () => new Promise(() => {}); }); const a0 = await asked();
  await snap(again); await W(2600);
  check('E8a no answer: it stops waiting and says so, with the photo kept', /took too long/.test(await shot.innerText()) && await shot.getByRole('button', { name: 'Try again' }).count() === 1 && await asked() === a0 + 1, await shot.innerText());
  await say({ ok: false, why: 'busy', wait: 3, slow: true }); await shot.getByRole('button', { name: 'Try again' }).click(); await W(4200);
  check('E8b the AI was too slow: said at once, and not started over', /took too long/.test(await shot.innerText()) && await asked() === a0 + 2, await shot.innerText());
  await db(() => { PHOTO_WAIT.most = 55e3; PHOTO_WAIT.slow = 300; window.__photoReply = () => new Promise(r => setTimeout(() => r({ ok: false, why: 'busy', wait: 3 }), 600)); });
  await shot.getByRole('button', { name: 'Try again' }).click(); await W(4500);
  check('E8c …the same from a reader that doesn’t say it was slow', /took too long/.test(await shot.innerText()) && await asked() === a0 + 3, await shot.innerText());
  await db(() => { PHOTO_WAIT.slow = 25e3; }); await say(meal(D('Laksa'))); await shot.getByRole('button', { name: 'Try again' }).click(); await W(1200);
  check('E8d trying again works', await page.count() === 1); await page.getByRole('button', { name: 'Close' }).click(); await W(400);
  await db(() => { window.__photoAi.running = false; window.__photoAi.owner = false; window.__photoReply = () => ({ ok: false, why: 'off' }); });
  await snap(again); await W(900);
  check('E9 paused while you were at it: said, and gone', /isn’t switched on for you now/.test(await shot.innerText()));
  await shot.getByRole('button', { name: 'Type it instead' }).click(); await W(400);
  check('E10 …from Log food too', await again.count() === 0);
  }),

  // ── it learns from what you pick ──
  part(ON({ ...AGREED, kept: [] }), async ({ t, pg, check, db, W, btn, snap, say, page, acc, food, addBtn, dish, sent }) => {
  await btn('Intake').click(); await W(900); await pg.addMeal('Snack');
  const usual = await db(() => photoUsual({ settings: { supps: { items: [{ id: 'a', name: 'Zinc 25 mg' }] } }, entries: [['Kaya toast', 1], ['Laksa', 2], ['kaya toast ', 3], ['Zinc 25 mg', 1], ['Zinc', 1], ['Old porridge', 200]].map(([name, d]) => ({ name, day: isoOf(new Date(Date.now() - d * 864e5)) })) }));
  check('K1 your usual foods: the most often first, none old, never a supplement', usual === 'Kaya toast\nLaksa', usual);
  const kept = () => db(() => window.__photoAi.kept.map(({ image, ...k }) => ({ ...k, head: image.slice(0, 4), len: image.length })));
  const L = (r, look) => ({ ...r, learns: true, look });
  await say(L(meal(D('Char kway teow', { others: ['Hokkien mee'] }), D('Kopi', { drink: true })), [1, 0, 0.5]));
  await snap(food); await W(2000);
  check('K2 it says it learns from what you pick', /It learns from what you pick\./.test(await page.innerText()));
  await dish(1).getByRole('checkbox', { name: /^Hokkien mee\./ }).click(); await dish(1).getByRole('checkbox', { checked: true }).first().click(); await dish(2).getByRole('button', { name: /^Leave out/ }).click(); await W(300);
  await page.getByRole('button', { name: 'Something it missed' }).click(); await W(500);
  const find = pg.getByRole('dialog', { name: 'What is it?' }); await find.getByLabel('A dish or a drink').fill('barley drink'); await W(400); await find.getByRole('button', { name: /^Use Barley drink,/ }).click(); await W(400);
  await addBtn.click(); await W(400); check('K3 nothing is kept before you add it', (await kept()).length === 0);
  await addBtn.click(); await W(400); await addBtn.click(); await W(1800);
  const k = (await kept())[0];
  check('K4 added: a small copy, what you picked, what the AI had said, and what it got wrong', !!k && k.head === '/9j/' && k.len < 62000 && JSON.stringify(k.dishes) === JSON.stringify([{ name: 'Hokkien mee', said: 'Char kway teow' }, { name: 'Barley drink' }]) && JSON.stringify(k.wrong) === '["Kopi"]' && JSON.stringify(k.look) === '[1,0,0.5]', k);
  // closed without adding, and one from a reader that doesn't learn: neither is kept
  const log = pg.getByRole('dialog', { name: 'Log food' }), again = log.getByRole('button', { name: /^Take a photo of the food for/ });
  await snap(again); await W(1500); await page.getByRole('button', { name: 'Close' }).click(); await W(500);
  await say(meal(D('Laksa'))); await snap(again); await W(1500); await addBtn.click(); await W(400); await addBtn.click(); await W(1300);
  check('K5 not added, or not set up to learn: not kept', (await kept()).length === 1, await kept());
  await say(L(meal(D('Laksa')), null)); await db(() => { window.__photoFail = 'photo_ai_remember'; }); await snap(again); await W(1500); await addBtn.click(); await W(400); await addBtn.click(); await W(1300);
  check('K6 it couldn’t be kept: the food goes in all the same', await page.count() === 0 && await db(() => __db.intake_entries.filter(e => e.owner === 'me' && e.name === 'Laksa').length) >= 2);
  await db(() => { window.__photoFail = null; const s = window.__photoAi; for (let i = 0; i < 13; i++) s.kept.push({ id: 'old' + i, at: new Date(Date.now() - (i + 1) * 864e5).toISOString(), image: s.kept[0].image, dishes: [{ name: 'Satay ' + i, said: 'Satay ' + i }], wrong: [] }); });

  // ── seeing and deleting it ──
  await log.getByRole('button', { name: 'Done' }).click(); await W(600); await btn(/account/i).click(); await W(900);
  await btn(/^Food and labels by photo/).click(); await W(1000);
  const rows = acc.getByRole('listitem'), one = await rows.first().innerText();
  check('K7 your account shows what it has learnt, newest first', await rows.count() === 3 && /14 photos/.test(await acc.innerText()) && /Hokkien mee, Barley drink/.test(one) && /AI said: Char kway teow, Kopi\. AI missed: Barley drink/.test(one) && /AI had it right/.test(await rows.nth(1).innerText()), one);
  check('K7b it says how many of a dish it keeps, and nothing about being full', /newest 10 of each dish/.test(await acc.innerText()) && !/full:/i.test(await acc.innerText()));
  await acc.getByRole('heading', { name: 'What it has learnt' }).scrollIntoViewIfNeeded(); await t.shot('45-learnt');
  check('K8 no sideways scrolling', await acc.evaluate(d => [...d.querySelectorAll('*')].every(e => e.scrollWidth <= e.clientWidth + 1 || getComputedStyle(e).overflowX === 'visible')));
  await acc.getByRole('button', { name: 'Show more' }).click(); await W(500); const twelve = await rows.count();
  await acc.getByRole('button', { name: 'Show more' }).click(); await W(500);
  check('K9 the rest, 12 at a time', twelve === 12 && await rows.count() === 14 && await acc.getByRole('button', { name: 'Show more' }).count() === 0);
  await acc.getByRole('button', { name: 'Delete the photo of Satay 0' }).click(); await W(500);
  check('K10 delete one', await rows.count() === 13 && await acc.getByText('Satay 0').count() === 0 && (await kept()).length === 13);
  await db(() => { window.__photoFail = 'photo_ai_forget'; }); await acc.getByRole('button', { name: 'Delete everything it has learnt' }).click(); await W(300);
  await acc.getByRole('group', { name: 'Delete everything it has learnt' }).getByRole('button', { name: 'Delete' }).click(); await W(500);
  check('K11 one that didn’t work says so', /wasn’t deleted/.test(await acc.innerText()) && await rows.count() === 13);
  await db(() => { window.__photoFail = null; }); await acc.getByRole('group', { name: 'Delete everything it has learnt' }).getByRole('button', { name: 'Delete' }).click(); await W(500);
  check('K12 delete all, after asking', await rows.count() === 0 && (await kept()).length === 0 && /Nothing yet\./.test(await acc.innerText()), await acc.innerText());
  for (const [r, re] of [[{ memory: true }, /key\. It learns from what you pick/], [{ memory: true, looks: false }, /can’t look for photos like yours/], [{ memory: false }, /run photo_memory\.sql/], [{}, /newest read-photo function/]]) {
    await say({ ok: true, engine: 'google', ...r }); await acc.getByRole('button', { name: 'Check it’s working' }).click(); await W(400);
    check('K13 the check says whether it learns: ' + JSON.stringify(r), re.test(await acc.innerText()), await acc.innerText());
  }
  }),

  // ── nearly full, and full ──
  part(ON({ ...AGREED, kept: [] }), async ({ t, pg, check, W, btn, acc }) => {
  const fill = (n) => pg.evaluate((n) => { window.__photoAi.kept = Array.from({ length: n }, (_, i) => ({ id: 'p' + i, at: new Date(Date.now() - i * 6e4).toISOString(), image: '', dishes: [{ name: 'Dish ' + i, said: 'Dish ' + i }], wrong: [] })); }, n);
  const see = async (n) => { await fill(n); await btn(/^Food and labels by photo/).click(); await W(800); const x = await acc.innerText(); if (n === 285) await t.shot('45-nearly-full'); await acc.getByRole('button', { name: 'Back to your account' }).click(); await W(400); return x; };
  await btn(/account/i).click(); await W(900);
  const a = await see(269), b = await see(285), c = await see(300);
  check('M1 room left: nothing said', /269 photos/.test(a) && !/full:/i.test(a), a);
  check('M2 nearly full: how many, and what happens then', /Nearly full: 285 of 300\. Once it’s full, the oldest photo goes each time you add a new one\./.test(b), b);
  check('M3 full: said, and nothing to do', /Full: 300 of 300\. The oldest photo goes/.test(c) && /nothing you need to do/.test(c) && !/Nearly/.test(c), c);
  }),

  // ── a dish whose name starts like another isn't offered ──
  part(ON(AGREED), async ({ check, db }) => {
  await db(() => sgFoodsLoad());
  const f = await db(() => plateOptions({ name: 'Fish soup', others: [], kcal: [300, 400], protein: 1, carbs: 1, fat: 1, pieces: 0, portion: 1 }, { entries: [], products: [], friendProducts: [], settings: {}, uid: 'me' }).map(o => o.name));
  check('L1 fish soup is fish soup, not fishball noodles', /fish soup/i.test(f[0]) && !f.some(n => /fishball/i.test(n)), f);
  }),

  // ── paused by the owner while a friend is checking ──
  part(ON({ owner: false, ...AGREED }), async ({ check, db, W, btn, snap, say, page, food, addBtn, mine, pg }) => {
  await btn('Intake').click(); await W(900); await pg.addMeal('Snack');
  await say(meal(D('Laksa'))); await snap(food); await W(1800);
  await db(() => { window.__photoAi.running = false; }); await pg.evaluate(() => photoAiLoad('me', true)); await W(500);
  await addBtn.click(); await W(400);
  check('H1 paused with the dishes already read: you can still add them', await page.count() === 1 && /^Add to /.test((await addBtn.innerText()).trim()));
  const n = (await mine()).length; await addBtn.click(); await W(1200);
  check('H2 …and they go in', (await mine()).length === n + 1);
  }),

  // ── changing the numbers before adding ──
  part(ON(AGREED), async ({ t, check, db, W, btn, snap, say, page, food, addBtn, dish, mine, pg }) => {
  await btn('Intake').click(); await W(900); await pg.addMeal('Snack');
  await say(meal(D('Laksa', { others: ['Mee rebus'] }), D('Truffle arancini'), D('Kopi', { drink: true }))); await snap(food); await W(2000);
  const kcal = (i) => dish(i).getByLabel('Calories in kcal'), l = await db(() => SG_ALL.find(d => d.name === 'Laksa').n), m = await db(() => SG_ALL.find(d => d.name === 'Mee rebus').n);
  await addBtn.click(); await W(500);
  await dish(1).getByRole('button', { name: 'More Laksa' }).click(); await W(200);
  const q = 1.5; await kcal(1).fill('900'); await W(200);
  const said = await dish(1).innerText(); await addBtn.click(); await W(300); await addBtn.click(); await W(300); const total = await addBtn.innerText();
  for (let i = 0; i < 2; i++) { await page.getByRole('button', { name: 'Back', exact: true }).click(); await W(300); }
  check('I1 a number you type counts at once, and is said to be yours; Back goes one food at a time', /Your numbers/.test(said) && /Food 1 of 3/.test(await page.innerText()) && total.includes(String(900 + 600 + Math.round(await db(() => SG_ALL.find(d => d.name === 'Kopi').n.kcal))).replace(/(\d)(\d{3})$/, '$1,$2')), [said, total]);
  await dish(1).getByRole('button', { name: 'Less Laksa' }).click(); await W(200);
  check('I2 a different amount works it out from yours', Math.abs(+await kcal(1).inputValue() - 900 / q) < 1, await kcal(1).inputValue());
  await dish(1).getByRole('button', { name: 'Undo my changes' }).click(); await W(200);
  check('I3 and it can go back', Math.abs(+await kcal(1).inputValue() - l.kcal) < 1 && !/Your numbers/.test(await dish(1).innerText()), await kcal(1).inputValue());
  await kcal(1).fill('555'); await page.getByRole('button', { name: 'Back', exact: true }).click(); await W(400);
  check('I4 Back goes to the names, not out', /Step 1 of 2/.test(await page.innerText()));
  await addBtn.click(); await W(400);
  check('I5 …and what you typed is still there', await kcal(1).inputValue() === '555');
  await pg.keyboard.press('Escape'); await W(400);
  await dish(1).getByRole('checkbox', { name: /^Mee rebus\./ }).click(); await dish(1).getByRole('checkbox', { name: /^Laksa\. HPB/ }).click(); await addBtn.click(); await W(400);
  check('I6 another name brings its own numbers', Math.abs(+await kcal(1).inputValue() - m.kcal) < 1, await kcal(1).inputValue());
  await kcal(1).fill('480'); await dish(1).getByLabel('Sodium in mg').fill(''); await addBtn.click(); await W(400);
  await dish(2).getByRole('button', { name: 'All nutrients' }).click(); await W(200); await dish(2).getByLabel('Fibre in g').fill('4,5'); await W(200); await t.shot('45-numbers-2');
  check('I7 no sideways scrolling', await page.evaluate(d => [...d.querySelectorAll('*')].every(e => e.scrollWidth <= e.clientWidth + 1 || getComputedStyle(e).overflowX === 'visible' || e.tagName === 'INPUT')));
  await addBtn.click(); await W(300);
  const n = (await mine()).length; await addBtn.click(); await W(1400); const now = (await mine()).slice(n);
  check('I8 logged as you left them: changed ones are yours, the rest keep their source', now.length === 3 && now[0].name === 'Mee rebus' && now[0].n.kcal === 480 && now[0].n.sodium == null && now[0].src === 'Yours' && now[1].n.fiber === 4.5 && now[1].src === 'Yours' && now[2].src === 'SG FoodID, named by AI', now.map(r => [r.name, r.src, r.n]));
  }),

  // ── one photo, several foods from one list ──
  part(ON({ ...AGREED, kept: [] }), async ({ t, check, db, W, btn, snap, say, page, food, addBtn, dish, mine, pg }) => {
  await btn('Intake').click(); await W(900); await pg.addMeal('Snack');
  await say({ ...meal(D('Chicken rice', { portion: 1.5, others: ['Char siew rice', 'Fishball noodles', 'Popiah', 'Rojak', 'Ice kachang'] }), D('Popiah'), D('Kopi', { drink: true })), learns: true, look: [1] }); await snap(food); await W(2000);
  const box = (i, n) => dish(i).getByRole('checkbox', { name: n }), names = (i) => dish(i).getByRole('checkbox').evaluateAll(l => l.map(x => x.getAttribute('aria-label').split('. ')[0]));
  const a = await names(1);
  check('N1 seven to tick, each once, the other names it gave among them', a.length === 7 && new Set(a).size === 7 && a.some(x => /^Chinese rojak/.test(x)) && a.some(x => /^Ice kacang/.test(x)), a);
  check('N2 a dish that has its own list isn’t in another’s too', !a.some(x => x === 'Popiah'), [a, await names(2)]);
  await t.shot('45-seven');
  await box(1, /^Chinese rojak/).click(); await box(1, /^Ice kacang/).click(); await W(300);
  check('N3 any number can be ticked, and the button counts them', await dish(1).getByRole('checkbox', { checked: true }).count() === 3 && /^Next: nutrition of 5 foods$/.test((await addBtn.innerText()).trim()), await addBtn.innerText());
  await t.shot('45-ticked');
  await box(3, /^Kopi\./).click(); await W(200); check('N4 none ticked: that dish is left out', /of 4 foods/.test(await addBtn.innerText()));
  await box(2, /^Popiah\./).click(); await box(1, /^Chinese rojak/).click(); await box(1, /^Ice kacang/).click(); const first = dish(1).getByRole('checkbox', { checked: true }); await first.click(); await W(200);
  check('N5 nothing ticked at all: nothing to go on with', await addBtn.count() === 0 && await page.getByRole('button', { name: 'Tick what you’re having' }).isDisabled());
  await dish(1).getByRole('checkbox').first().click(); await box(1, /^Chinese rojak/).click(); await dish(1).getByRole('button', { name: 'Something else' }).click(); await W(400);
  const find = pg.getByRole('dialog', { name: 'What is it?' }); await find.getByLabel('A dish or a drink').fill('barley drink'); await W(400); await find.getByRole('button', { name: /^Use Barley drink,/ }).click(); await W(400);
  check('N6 “Something else” after you’ve ticked some is one more, not instead', await dish(1).getByRole('checkbox', { checked: true }).count() === 3 && await box(1, /^Barley drink/).getAttribute('aria-checked') === 'true');
  const seen = []; await addBtn.click(); await W(400);
  for (let i = 1; i <= 3; i++) { seen.push([await page.getByRole('region').count(), (await dish(i).getAttribute('aria-label')).replace(/^Dish \d: /, '')]); if (i === 2) { await dish(2).getByLabel('Calories in kcal').fill('321'); await t.shot('45-one-by-one'); } if (i < 3) { await addBtn.click(); await W(400); } }
  check('N7 then their nutrition, one food a page', seen.every(x => x[0] === 1) && new Set(seen.map(x => x[1])).size === 3 && /Food 3 of 3/.test(await page.innerText()), seen);
  const n = (await mine()).length; await addBtn.click(); await W(1500); const now = (await mine()).slice(n);
  check('N8 all three go in, with what you changed on one only on that one', now.length === 3 && now.map(r => r.name).join() === seen.map(x => x[1]).join() && now[1].n.kcal === 321 && now.filter(r => r.src === 'Yours').length === 1, now.map(r => [r.name, r.src, r.n.kcal]));
  check('N8b the photo is on the first, and the others say they have none', now[0].photos.length === 1 && now.slice(1).every(r => Array.isArray(r.photos) && !r.photos.length), now.map(r => r.photos));
  const k = await db(() => window.__photoAi.kept.map(({ image, ...x }) => x)[0]);
  check('N9 it learns which one was its own, and what wasn’t there', k.dishes.length === 3 && k.dishes.filter(d => d.said).length === 1 && k.dishes.find(d => d.said).said === 'Chicken rice' && k.wrong.join() === 'Popiah,Kopi', k);
  }),

  // ── a photo of the label ──
  part(ON(AGREED), async ({ t, pg, check, db, W, btn, snap, say, page, form, notice, shot, log, acc, food, addBtn, dish, cam, val, mine, sent }) => {
  await btn('Intake').click(); await W(900); await pg.addMeal('Snack');
  await btn(/^Type or paste a new food for/).click(); await W(900);
  check('F1 a new food offers a photo of the label', await cam.count() === 1);
  await say(label()); await snap(cam); await W(1500);
  const lb = (await sent())[0], ft = await form.innerText();
  check('F2 the label is sent bigger than a meal, on its own', lb.kind === 'label' && !lb.dishes && lb.len < 960000, lb);
  check('F3 the serving’s column is picked, by its name', await form.getByRole('radio', { name: /^Per serving \(200 ml\)/ }).getAttribute('aria-checked') === 'true' && await val('Calories|Energy') === '300', await val('Calories|Energy'));
  check('F4 every number is in, units worked out: salt to sodium, IU to µg, and a blank in one column moves nothing', await val('Protein') === '12' && await val('Sugar') === '9' && await val('Sodium') === '80' && await val('Vitamin D') === '4' && await val('Carb[a-z]*') === '40.4', [await val('Protein'), await val('Sugar'), await val('Sodium'), await val('Vitamin D')]);
  check('F5 the ones to look at first: one hard to read, one whose columns don’t match', /Look at the 2 in yellow first/.test(ft) && /Zinc \(hard to read\)/.test(ft) && /Calcium \(its columns don’t match\)/.test(ft) && await form.getByLabel(/^Calcium in mg, check this one/).count() === 1 && await form.getByLabel(/check this one/).count() === 2, ft.slice(0, 1500));
  check('F6 what it couldn’t read, and what isn’t tracked, are said', /couldn’t read: Iron/.test(ft) && /Not tracked in the app: Choline/.test(ft) && await form.getByLabel(/^Iron in /).inputValue() === '');
  check('F7 name, brand, serving and note are filled in', await form.getByLabel('Item name').inputValue() === 'Hi-Cal Drink' && await form.getByLabel('Brand').inputValue() === 'Acme' && await form.getByLabel('One serving').inputValue() === '1 bottle (200 ml)' && /^Read by AI from a photo of the label, 19 Dec 2026$/.test(await form.getByLabel('Source or note').inputValue()), await form.getByLabel('Source or note').inputValue());
  check('F8 the warning, and how many photos are left when it’s few', /Read by AI, so it may be wrong/.test(ft) && /4 photos left until 4 pm tomorrow/.test(ft));
  await cam.scrollIntoViewIfNeeded(); await t.shot('45-label');
  await form.getByLabel(/^Calcium in mg/).fill('240'); await W(300); await form.getByLabel(/^Zinc in/).scrollIntoViewIfNeeded(); await t.shot('45-label-2');
  check('F9 a yellow one you’ve corrected isn’t yellow', await form.getByLabel(/^Calcium in mg, check/).count() === 0 && await form.getByLabel(/check this one/).count() === 1);
  await form.getByRole('radio', { name: /^Per 100 ml/ }).click(); await W(300);
  check('F10 the other column, with a way to make it one serving', await val('Calories|Energy') === '150' && await val('Sugar') === '' && /not your serving/.test(await form.innerText()) && await form.getByLabel('Serving size in grams or ml').inputValue() === '200', await form.getByLabel('Serving size in grams or ml').inputValue());
  await form.getByRole('button', { name: 'Scale' }).click(); await W(300);
  check('F11 …and it scales', await val('Calories|Energy') === '300' && await val('Protein') === '12');
  const n2 = (await mine()).length; await t.addPage(false); await W(300);
  const now = (await mine()).slice(n2);
  check('F12 logged once only: marked as read by AI', now.length === 1 && now[0].src === 'Label, read by AI' && now[0].n.kcal === 300, now);
  const odd = await pg.evaluate(() => { const x = labelFromAi({ columns: ['Per serving', '% NRV'], rows: [{ name: 'Energy', unit: 'kJ/kcal', amounts: ['1255/300', ''], sure: true }, { name: 'Protein', unit: 'g', amounts: ['6,5', '13%'], sure: true }] }); return [x.cols, x.rows.kcal, x.rows.protein]; });
  check('F12b “1255/300 kJ/kcal” is 300 kcal, a comma is a point, and a % column is left out', JSON.stringify(odd) === '[1,[300],[6.5]]', odd);
  // numbers that can't be right, with one column and nothing marked unsure
  await btn(/^New food/).click(); await W(900);
  await say(label({ name: '', columns: ['Per bar'], rows: [['Energy', 'kcal', '95'], ['Protein', 'g', '12'], ['Fat', 'g', '10'], ['Carbohydrate', 'g', '40'], ['Sugars', 'g', '4']].map(([name, unit, a]) => ({ name, unit, amounts: [a], sure: true })) }));
  await snap(cam); await W(1300);
  check('F13 calories that don’t add up are pointed out', /don’t add up/.test(await form.innerText()) && await form.getByLabel(/check this one/).count() === 4 && await form.getByRole('radio').count() === 0);
  await say({ ok: false, why: 'nothing', left: 3 }); await snap(form.getByRole('button', { name: /^Take another photo of the label/ })); await W(1200);
  check('F14 no table in the picture: says how to take a better one, and keeps what was there', /No nutrition table found/.test(await form.innerText()) && await val('Protein') === '12');
  await form.getByRole('button', { name: 'Back to log' }).click(); await W(400);
  }),

  // ── your account ──
  part(ON(), async ({ t, pg, check, db, W, btn, snap, say, page, form, notice, shot, log, acc, food, addBtn, dish, cam, val, mine, sent }) => {
  await btn(/account/i).click(); await W(900);
  await btn(/^Food and labels by photo/).click(); await W(900);
  const use = acc.getByRole('switch', { name: /^Use photo reading/ }), alex = acc.getByRole('switch', { name: 'Alex can use photo reading' });
  check('G1 the owner’s page lists friends, none on yet', await alex.getAttribute('aria-checked') === 'false' && await acc.getByRole('switch').count() === 3, await acc.innerText());
  await alex.click(); await W(500);
  check('G2 a friend is switched on', await alex.getAttribute('aria-checked') === 'true' && await db(() => window.__photoAi.people.join()) === 'f1');
  await t.shot('45-account');
  await db(() => { window.__photoFail = 'photo_ai_let'; }); await alex.click(); await W(500);
  check('G3 a change that didn’t save says so, and stays as it was', /Alex wasn’t changed/.test(await acc.innerText()) && await alex.getAttribute('aria-checked') === 'true');
  await db(() => { window.__photoFail = null; }); await alex.click(); await W(500);
  check('G4 …and off again', await alex.getAttribute('aria-checked') === 'false' && await db(() => window.__photoAi.people.length) === 0);
  await use.click(); await W(400); await notice.getByRole('button', { name: /I agree$/ }).click(); await W(500);
  check('G5 switching it on for yourself shows the notice first', await use.getAttribute('aria-checked') === 'true' && /15 of your 15 photos left/.test(await acc.innerText()));
  await say({ ok: false, why: 'key', missing: true, secret: 'GEMINI_API_KEY' }); await acc.getByRole('button', { name: 'Check it’s working' }).click(); await W(500);
  check('G6 “Check it’s working” says what’s missing', /No key yet/.test(await acc.innerText()) && /GEMINI_API_KEY/.test(await acc.innerText()));
  await say({ ok: true, engine: 'google' }); await acc.getByRole('button', { name: 'Check it’s working' }).click(); await W(500);
  check('G7 …or that it’s fine', /It’s working/.test(await acc.innerText()));
  await acc.getByRole('radio', { name: /^Claude/ }).click(); await W(300);
  check('G8 changing the AI says what it costs and does first', /Claude is paid/.test(await acc.innerText()) && /asked to agree again/.test(await acc.innerText()) && await db(() => window.__photoAi.engine) === 'google');
  await acc.getByRole('button', { name: 'Switch to Claude' }).click(); await W(600);
  check('G9 …then does it, and everyone agrees again, you too', await db(() => window.__photoAi.engine) === 'claude' && await use.getAttribute('aria-checked') === 'false' && /Photos go to Anthropic/.test(await acc.innerText()), await acc.innerText());
  await use.click(); await W(400); await notice.getByRole('button', { name: /I agree$/ }).click(); await W(500);
  await acc.getByRole('switch', { name: 'Photo reading is on' }).click(); await W(500);
  check('G10 pause it for everyone', await db(() => window.__photoAi.running) === false && /Paused\. Nobody can send a photo/.test(await acc.innerText()));
  await acc.getByRole('button', { name: 'Back to your account' }).click(); await W(400); await btn('Intake').click(); await W(900); await pg.addMeal('Snack');
  check('G11 …and Intake no longer offers it', await pg.getByText('Photo of the food').count() === 0);
  }),
  part(ON({ owner: false, ...AGREED }), async ({ t, pg, check, db, W, btn, snap, say, page, form, notice, shot, log, acc, food, addBtn, dish, cam, val, mine, sent }) => {
  await btn(/account/i).click(); await W(900); await btn(/^Food and labels by photo/).click(); await W(700);
  const use = acc.getByRole('switch', { name: /^Use photo reading/ });
  check('G12 a friend has only their own switch', await acc.getByRole('switch').count() === 1 && !/Who can use it|Which AI/.test(await acc.innerText()), await acc.innerText());
  await use.click(); await W(500);
  check('G13 …and can switch it off for themselves', await use.getAttribute('aria-checked') === 'false' && await db(() => window.__photoAi.words) === null);
  await acc.getByRole('button', { name: 'Back to your account' }).click(); await W(400); await btn('Intake').click(); await W(900); await pg.addMeal('Snack');
  check('G14 …which takes it off Intake', await pg.getByText('Photo of the food').count() === 0);
  }),
]);
