const { open } = require('./lib.cjs');
// Supplements and medicines: added from a file or link, or by hand, each with how often and how much; shown
// above Breakfast; counted in your own totals, goals and Daily summary; never in anything shared.
const PNG = 'data:image/jpeg;base64,' + require('fs').readFileSync(__dirname + '/label.jpg').toString('base64');
const LIST = [
  { name: 'Test Fish Oil', brand: 'Test Co', serving: '4 capsules', n: { kcal: 40, epa: 1600, dha: 800 }, img: PNG },
  { name: 'Test Multivitamin', brand: 'Test Co', serving: '2 capsules', n: { vitd: 50, zinc: 15, selenium: 200, bogus: 9, b12: 'x' } },
  { name: 'Test D3', serving: '1 softgel', n: { vitd: 25 } },
  { name: 'Testostatin 10 mg', serving: '1 tablet', med: true, n: { zinc: 99 }, note: 'As prescribed.', url: 'https://www.healthhub.sg/medication-devices-and-treatment/medications' },
  { name: 'Testimide 1 mg', serving: '1 tablet', med: true, url: 'javascript:alert(1)' },
];
const link = (x) => '/?supps#supps=' + Buffer.from(JSON.stringify(x)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const SET = `__db.intake_settings[0].settings = { ...__db.intake_settings[0].settings, activeSet: 's1', sets: [{ id: 's1', name: 'Mine', icon: 'leaf', main: 'kcal', show: ['protein'], items: [{ k: 'kcal', auto: true }, { k: 'protein', auto: true }, { k: 'zinc', auto: true }] }] };
  __db.intake_viewers = (__db.intake_viewers || []).concat([{ owner: 'me', viewer: 'fr1', active: true, goal: false, goals: null, from_day: null }]);`;
const secret = /Test Fish|Test Multi|Test D3|Testo|Testi/;
(async () => {
  const t = await open({ seed: SET }); const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 500);
  const stored = () => db(() => __db.intake_settings[0].settings);
  const names = await pg.evaluate(() => PRODUCT_SAMPLES.filter(p => /capsule|softgel|tablet/i.test(p.serving || '')).map(p => p.name));
  check('P1 no supplement or medicine is built into the app', !names.length, names);
  await pg.locator('[data-tour=tab-intake]').click(); await W(1000); await pg.meals();
  const slot = pg.getByRole('region', { name: 'Supplements', exact: true });
  const above = await slot.boundingBox(), bf = await pg.getByRole('button', { name: 'Add to Breakfast' }).boundingBox();
  check('P2 it sits just above Breakfast', above && bf && above.y < bf.y && bf.y - above.y < 140, [above, bf]);
  await slot.getByRole('button').first().click(); await W();
  await pg.getByLabel('Add from a file').setInputFiles({ name: 'list.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(LIST)) }); await W(700);
  const dlg = pg.getByRole('dialog', { name: 'Add to your supplements' });
  const go = dlg.getByRole('button').last();
  check('P3 a file lists all five, and can’t be saved until each says how often and how much', await dlg.getByRole('radiogroup').count() === 5 && /5 left to fill in/.test(await go.innerText()) && await go.isDisabled()); await t.shot('340-setup');
  const often = (n, o) => dlg.getByRole('radiogroup', { name: 'How often: ' + n }).getByRole('radio', { name: o }).click();
  const dose = (n, v) => dlg.getByLabel('Servings each time: ' + n, { exact: true }).fill(v);
  const y = async (q) => (await dlg.getByRole('button', { name: q + ' servings each time: Test Fish Oil' }).boundingBox()).y; check('P3b the quick amounts are on one line', Math.abs(await y(0.5) - await y(2)) < 2);
  await often('Test Fish Oil', 'Once a day'); await dose('Test Fish Oil', '0.5');
  check('P4 half a serving is said in capsules', /1 serving is 4 capsules, so 2 capsules/.test(await dlg.innerText()));
  await often('Test Multivitamin', 'Twice a day'); await dose('Test Multivitamin', '0.5');
  await often('Test D3', 'Certain days'); await dose('Test D3', '1');
  check('P5 certain days need a day', /3 left/.test(await go.innerText()), await go.innerText());
  await dlg.getByRole('button', { name: 'Saturday' }).click(); // the test’s day, 19 Dec 2026
  for (const n of ['Testostatin 10 mg', 'Testimide 1 mg']) { await often(n, 'Once a day'); await dose(n, '1'); }
  await go.scrollIntoViewIfNeeded(); await t.shot('341-filled'); await go.click(); await W(2200);
  let st = await stored(), s = st.supps;
  check('P6 all are saved with their plan; medicines have no nutrients, nothing odd let through', s && s.items.length === 5 && s.items.every(p => p.plans.length === 1 && p.plans[0].from === '2026-12-19') && !Object.keys(s.items[3].n).length && !s.items[4].url && s.items[1].n.bogus === undefined && s.items[1].n.b12 === undefined && !s.items.some(p => p.img), s);
  check('P7 the label picture is uploaded and kept with it', !!(s.items[0].photo && s.items[0].photo.t && s.items[0].photo.f), s.items[0]);
  const set = st.sets[0]; check('P8 their nutrients join the goals, on Singapore’s amounts; those with none come last; the rest of the set stays', set.items.slice(0, 3).map(x => x.k).join() === 'kcal,protein,zinc' && ['vitd', 'selenium'].every(k => set.items.some(x => x.k === k && x.auto && x.sp)) && set.items.slice(-2).map(x => x.k).sort().join() === 'dha,epa' && set.items.slice(-2).every(x => x.auto && x.sp) && st.profile.std === 'sg' && set.show.join() === 'protein', [set, st.profile]);
  await pg.getByRole('button', { name: 'Back', exact: true }).first().click(); await W(700);
  const fold = slot.getByRole('button', { name: /^Supplements/ }), shut = await slot.innerText();
  check('P9a closed like the meals: how many are taken, and no list', await fold.getAttribute('aria-expanded') === 'false' && /3 of 5 taken/.test(shut) && !/Test Fish Oil|Testostatin/.test(shut) && await slot.getByRole('checkbox').count() === 0, shut); await t.shot('341-closed');
  await fold.click(); await W(600); await fold.click(); await W(600); const again = await slot.getByRole('checkbox').count(); await fold.click(); await W(600);
  check('P9b it opens and closes', again === 0 && await slot.getByRole('checkbox').count() === 5, again);
  const txt = await slot.innerText();
  check('P9 open, it says what’s taken and how often', /Test Fish Oil\s*½ serving \(2 capsules\), once a day/.test(txt) && /½ serving \(1 capsule\), twice a day/.test(txt) && /1 serving \(1 softgel\), Sat/.test(txt) && /3 of 5 taken/.test(txt), txt); await slot.scrollIntoViewIfNeeded(); await t.shot('342-slot');
  const box = (n) => slot.getByRole('checkbox', { name: new RegExp('^' + n) });
  check('P10 supplements count by themselves; a medicine is never assumed taken', await box('Test D3').getAttribute('aria-checked') === 'true' && await box('Testostatin').getAttribute('aria-checked') === 'false');
  await box('Testostatin').click(); await W(100); check('P11 a tick shows at once', await box('Testostatin').getAttribute('aria-checked') === 'true'); await W(600);
  const nut = await slot.getByRole('group', { name: 'Nutrients from supplements' }).innerText();
  check('P12 under them, the nutrients by dose, against Singapore’s limits (15 mg of zinc is at it, not over)', /Vitamin D\s*Over Singapore’s limit of 25 µg\s*75 µg/.test(nut) && /EPA \(omega-3\)\s*800 mg/.test(nut) && /Zinc\s*15 mg/.test(nut) && (nut.match(/Over/g) || []).length === 1, nut); await t.shot('343-open');
  // the ring, a skip, and the goals
  const ring = () => pg.getByRole('button', { name: /what adds to it/ }).first().getAttribute('aria-label');
  const r1 = await ring(), food = await db(() => __db.intake_entries.filter(e => e.owner === 'me' && e.day === '2026-12-19').reduce((a, e) => a + (e.n.kcal || 0), 0));
  await box('Test Fish Oil').click(); await W(700); const r2 = await ring(); const num = (x) => Number(x.match(/([\d,]+) of/)[1].replace(',', ''));
  check('P13 they add to the day’s ring; skipping one takes it off', num(r1) === food + 20 && num(r2) === food && /skipped/.test(await slot.innerText()), [r1, r2, food]);
  await box('Test Fish Oil').click(); await W(700);
  s = (await stored()).supps; check('P14 ticking it back leaves no trace; the medicine’s tick is saved', JSON.stringify(Object.values(s.log).map(r => Object.values(r))) === '[[1]]', s.log);
  // Daily summary
  await pg.getByRole('button', { name: /^Daily Summary for/ }).click(); await W(800);
  const mine = pg.getByRole('region', { name: /only you see this/ }), mt = await mine.innerText();
  check('S1 a section of its own: everything due that day, how much, and whether it was taken', /Supplements for today\s*4 of 5 taken/.test(mt) && /Test Fish Oil\s*½ serving \(2 capsules\), once a day\s*Taken/.test(mt) && /Medicines\s*Testostatin 10 mg\s*medicine\s*1 serving \(1 tablet\), once a day\s*Taken\s*Testimide 1 mg[\s\S]*Not ticked/.test(mt), mt);
  const more = mine.getByRole('button', { name: /^Nutrition added up/ });
  check('S1a the long list starts hidden, still saying what is over the limit', await more.getAttribute('aria-expanded') === 'false' && /6 nutrients\s*Over Singapore’s limit: Vitamin D/.test(mt) && !/Selenium/.test(mt), mt); await mine.scrollIntoViewIfNeeded(); await t.shot('344-summary');
  await more.click(); await W(600); const m1 = await mine.innerText();
  check('S1b all their nutrition added up, marked where food has none or it’s over Singapore’s limit', /Calories\s*20 kcal/.test(m1) && /Vitamin D\s*Over Singapore’s 25 µg limit\s*75 µg/.test(m1) && /Zinc\s*None logged from food\s*15 mg/.test(m1) && /Selenium[\s\S]*200 µg/.test(m1) && /EPA \(omega-3\)[\s\S]*800 mg[\s\S]*400 mg/.test(m1) && !/Full day/.test(m1), m1);
  const vk = mine.getByRole('button', { name: /^Vitamin D 75 µg/ }); await vk.click(); await W(500); const adds = await mine.getByRole('list', { name: 'What adds to vitamin d' }).innerText();
  check('S1d tapping a nutrient shows which supplements add to it, the most first', /^\s*Test (D3|Multivitamin)[\s\S]*Test (D3|Multivitamin)/.test(adds) && !/Fish Oil|Testostatin/.test(adds) && (adds.match(/(\d+) µg/g) || []).reduce((a, x) => a + parseInt(x), 0) === 75, adds); await vk.scrollIntoViewIfNeeded(); await t.shot('344c-adds');
  await vk.click(); await mine.getByRole('button', { name: 'Hide nutrients' }).click(); await W(500);
  check('S1e and it hides again', await more.getAttribute('aria-expanded') === 'false' && !/Selenium/.test(await mine.innerText()));
  await mine.getByRole('button', { name: 'See the details of Test Fish Oil' }).click(); await W(600); const dt = pg.getByRole('dialog', { name: 'Test Fish Oil' }), sf = await dt.innerText();
  check('S1f a supplement opens its details like a meal item: picture, amount and nutrition', /Amount \(servings\)\s*2 capsules\s*½/.test(sf) && /Supplement\s*Taken/.test(sf) && await dt.getByRole('group', { name: 'EPA (omega-3): 800 mg' }).count() === 1 && /Tap the picture to see it big/.test(sf), sf); await t.shot('344d-details'); check('S1i it can be shared from its details, in Social', await dt.getByRole('button', { name: /^Share it in Social/ }).count() === 1);
  await dt.getByRole('button', { name: 'Done' }).click(); await W(500);
  await mine.getByRole('button', { name: 'See the details of Testostatin 10 mg' }).click(); await W(600); const sm = await pg.getByRole('dialog', { name: 'Testostatin 10 mg' }).innerText();
  check('S1g so does a medicine, with no nutrition and its HealthHub page', /Medicine\s*Taken/.test(sm) && /don’t add to your nutrition/.test(sm) && /Read more on HealthHub/.test(sm) && !/Calories/.test(sm), sm); await t.shot('344e-medicine');
  await pg.getByRole('dialog', { name: 'Testostatin 10 mg' }).getByRole('button', { name: 'Done' }).click(); await W(500);
  await pg.getByRole('button', { name: /^See the nutrition of/ }).first().click(); await W(600);
  check('S1h your own meal items open the same way', /To change it, tap it under its meal/.test(await pg.getByRole('dialog').last().innerText())); await pg.getByRole('dialog').last().getByRole('button', { name: 'Done' }).click(); await W(500);
  await box('Test D3').click(); await W(700); await more.click(); await W(600); const m2 = await mine.innerText(); await mine.scrollIntoViewIfNeeded(); await t.shot('344b-skipped');
  check('S1c with one skipped: what was taken beside the full day', /3 of 5 taken/.test(m2) && /Test D3[\s\S]*Skipped/.test(m2) && /Taken\s*Full day/.test(m2) && /Vitamin D\s*Over Singapore’s 25 µg limit\s*50 µg\s*75 µg/.test(m2), m2); await box('Test D3').click(); await W(700);
  const vd = pg.getByRole('button', { name: /^Vitamin D 75 µg, at least/ }); check('S2 a goal only supplements fill is marked', await vd.count() === 1 && /Supplements only\s*Over Singapore’s 25 µg limit/.test(await vd.innerText()), await vd.count()); await vd.scrollIntoViewIfNeeded(); await t.shot('345-goals');
  await db(() => { window.__shared = ''; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (x) => { window.__shared = x; } } }); });
  await pg.getByRole('button', { name: 'Share this day, without supplements' }).click(); await W(400);
  const sh = await db(() => window.__shared);
  check('S3 the shared text has the food and other goals, and nothing from supplements', /Laksa/.test(sh) && !secret.test(sh) && !/Vitamin D|Selenium|EPA|upplement/i.test(sh) && sh.includes(food.toLocaleString('en-US')), sh);
  const others = await db(() => JSON.stringify(Object.keys(__db).filter(k => k !== 'intake_settings').map(k => __db[k])));
  const vg = await db(() => (__db.intake_viewers.find(v => v.viewer === 'fr1') || {}).goals);
  check('S4 nor do friends: not the names, not the goals they fill', !secret.test(others) && vg && vg.keys.includes('protein') && !vg.keys.some(k => /vitd|selenium|zinc/.test(k)) && !vg.goals.vitd, vg);
  const lk = await pg.evaluate(() => JSON.stringify(setForShare(__db.intake_settings[0].settings.sets[0]))); check('S5 nor a goal set you share by link', !/vitd|selenium|"sp"/.test(lk) && /protein/.test(lk), lk);
  // changing how often
  await slot.getByRole('button', { name: 'Add or change supplements' }).click(); await W(600); await t.shot('346-manage');
  await pg.getByRole('button', { name: 'About Test Multivitamin' }).click(); await W(500);
  await db(() => { const x = __db.intake_settings[0].settings.supps.items[1].plans[0]; x.from = '2026-12-10'; });
  await pg.getByRole('button', { name: 'Change how often or how much' }).click(); await W(500);
  const ed = pg.getByRole('dialog', { name: 'How often you take it' }); await ed.getByRole('radio', { name: 'Once a day' }).click(); await ed.getByRole('button', { name: 'Save from today' }).click(); await W(900);
  s = (await stored()).supps; const pl = s.items[1].plans;
  check('C1 a change starts today; earlier days keep the old plan', pl.length === 2 && pl[0].times === 2 && pl[1].from === '2026-12-19' && pl[1].times === 1, pl);
  const due = await pg.evaluate((sp) => ['2026-12-09', '2026-12-18', '2026-12-19'].map(d => suppDue(sp.items[1], d)).concat(suppRows({ supps: sp }, '2026-12-12').length, suppDue({ plans: [{ from: '2026-12-01', every: 'alt', dose: 1 }] }, '2026-12-03'), suppDue({ plans: [{ from: '2026-12-01', every: 'alt', dose: 1 }] }, '2026-12-04'), suppDue({ plans: [{ from: '2026-12-01', every: 'need', dose: 1 }] }, '2026-12-04')), s);
  check('C2 what’s due by day', due.join() === '0,1,0.5,1,1,0,0', due);
  const bg = pg.getByRole('dialog', { name: 'Test Multivitamin' }); if (await bg.count()) { await pg.mouse.click(200, 20); await W(500); }
  await pg.getByRole('button', { name: 'About Test D3' }).click(); await W(500); await t.shot('347-about');
  await pg.getByRole('button', { name: 'Remove', exact: true }).click(); await pg.getByRole('button', { name: 'Remove from today?' }).click(); await W(700);
  s = (await stored()).supps; check('C3 removed from today; earlier days keep it', s.items.length === 5 && s.items[2].end === '2026-12-19' && await pg.getByRole('button', { name: 'About Test D3' }).count() === 0, s.items[2]);
  // by hand
  await pg.getByRole('button', { name: 'Add a supplement or medicine' }).click(); await W();
  await pg.getByLabel('Item name').fill('Test Zinc'); await pg.getByLabel('One serving').fill('1 tablet'); await pg.getByLabel('Zinc in mg').fill('30'); await pg.getByRole('button', { name: /^Save/ }).last().click(); await W(600);
  const one = pg.getByRole('dialog', { name: 'Add to your supplements' }); await one.getByRole('radio', { name: 'When needed' }).click(); await one.getByRole('button', { name: '1 servings each time: Test Zinc' }).click(); await one.getByRole('button', { name: 'Save' }).click(); await W(900);
  s = (await stored()).supps; check('C4 one added by hand asks the same', s.items.length === 6 && s.items[5].n.zinc === 30 && s.items[5].plans[0].every === 'need', s.items[5]);
  // sharing: only in Social, person by person, and only the product goes
  const rows = () => db(() => __db.shared_supps), alexSees = () => db(() => (__db.intake_viewers.find(v => v.viewer === 'f1') || {}).supps || null);
  check('H1 nothing is shared by itself; supplements and medicines are listed apart', !(await rows()).length && await pg.getByRole('region', { name: 'Medicines' }).getByRole('button', { name: /^About/ }).count() === 2 && await pg.getByRole('region', { name: 'Supplements' }).getByRole('button', { name: /^About Test/ }).count() === 3); await t.shot('349-groups');
  await pg.getByRole('button', { name: 'About Test Fish Oil' }).click(); await W(500);
  await pg.getByRole('button', { name: /^Share it in Social/ }).click(); await W(700);
  check('H2 an item’s Share goes to Social’s Share, on Supplements', await pg.getByRole('radio', { name: /^Supplements/ }).getAttribute('aria-checked') === 'true');
  await pg.getByRole('radiogroup', { name: 'Who to share with' }).getByRole('radio', { name: /^Alex/ }).click(); await W(400);
  const tk = (n) => pg.getByRole('group', { name: 'Which supplements to share' }).getByRole('checkbox', { name: new RegExp('^' + n) });
  check('H3 you pick the person, and the item you came from is ticked', await tk('Test Fish Oil').getAttribute('aria-checked') === 'true' && await tk('Test Multivitamin').getAttribute('aria-checked') === 'false');
  await tk('Testostatin 10 mg').click(); await W(300);
  check('H4 a ticked medicine says what it tells them', await pg.getByText(/Alex will see your name beside Testostatin 10 mg/).count() === 1); await pg.getByText(/Alex will see your name/).scrollIntoViewIfNeeded(); await t.shot('350-share-supps');
  await pg.getByRole('button', { name: 'Share 2 supplements' }).click(); await W(900); let rw = await rows();
  check('H5 only Alex sees them, and only the product: no dose, plan, days or note', JSON.stringify(await alexSees()) === JSON.stringify(await db(() => { const i = __db.intake_settings[0].settings.supps.items; return [i[0].id, i[3].id]; })) && rw.length === 2 && rw.every(r => r.owner === 'me' && !('note' in r) && !/plans|dose|every|2026-12-19"/.test(JSON.stringify({ ...r, updated_at: 0 }))) && rw.find(r => r.med).url && !Object.keys(rw.find(r => r.med).n).length && rw.find(r => !r.med).n.epa === 1600 && !!rw.find(r => !r.med).photo && await db(() => { const v = __db.intake_viewers.find(v => v.viewer === 'f1'); return v.summary === false && v.goal === false; }), [rw, await alexSees()]);
  await pg.getByRole('button', { name: 'Done' }).click(); await W(600);
  check('H6 and it comes back to Supplements, marked shared', /Shared · 1/.test(await pg.getByRole('button', { name: 'About Test Fish Oil' }).innerText()));
  await pg.getByRole('button', { name: 'About Testostatin 10 mg' }).click(); await W(500);
  await pg.getByRole('button', { name: 'Remove', exact: true }).click(); await pg.getByRole('button', { name: 'Remove from today?' }).click(); await W(900);
  check('H7 removing one stops sharing it', (await rows()).length === 1 && (await alexSees()).length === 1);
  await pg.getByRole('button', { name: /^Share supplements in Social/ }).click(); await W(600); await pg.getByRole('radiogroup', { name: 'Who to share with' }).getByRole('radio', { name: /^Alex/ }).click(); await W(400);
  check('H8 Share again shows what Alex already sees', await tk('Test Fish Oil').getAttribute('aria-checked') === 'true');
  await tk('Test Zinc').click(); await pg.getByRole('button', { name: 'Share 2 supplements' }).click(); await W(900); await pg.getByRole('button', { name: 'Done' }).click(); await W(600);
  await pg.getByRole('button', { name: 'About Test Zinc' }).click(); await W(500);
  await pg.getByRole('button', { name: 'Edit details' }).click(); await W(600); await pg.getByRole('switch', { name: /medicine/i }).first().click(); await pg.getByRole('button', { name: /^Save/ }).last().click(); await W(1000); rw = await rows();
  check('H9 a shared supplement changed to a medicine stops being shared', rw.length === 1 && rw[0].name === 'Test Fish Oil' && (await alexSees()).length === 1, [rw, await alexSees()]);
  if (await pg.getByRole('dialog').count()) { await pg.mouse.click(200, 20); await W(500); }
  // another device
  await db(() => { const x = __db.intake_settings[0].settings.supps; x.items[0].note = 'from my tablet'; });
  await pg.getByRole('button', { name: 'Back', exact: true }).first().click(); await W(600); check('C4a back from Supplements, the list is still open', await fold.getAttribute('aria-expanded') === 'true'); await box('Testimide').click(); await W(700);
  s = (await stored()).supps; check('C5 a tick keeps what another device saved', s.items[0].note === 'from my tablet', s.items[0]);
  const soc = pg.getByRole('region', { name: 'Social' }); await soc.scrollIntoViewIfNeeded(); await soc.getByRole('button').first().click(); await W(700);
  await soc.getByRole('button', { name: 'Change or stop sharing' }).click(); await W(900); const mng = await pg.locator('.fl').last().innerText();
  check('H10 Change or stop sharing lists them for Alex', /Supplements \(1\)/.test(mng) && /Supplements they see\s*Test Fish Oil/.test(mng), mng); await pg.getByText('Supplements they see').scrollIntoViewIfNeeded(); await t.shot('355-manage');
  await pg.getByRole('button', { name: 'Stop sharing', exact: true }).last().click(); await W(300); await pg.getByRole('button', { name: /^Tap again|Stop sharing\?|Sure/ }).first().click().catch(() => {}); await W(900);
  check('H11 stopping takes them all away', !(await rows()).length && await db(() => !__db.intake_viewers.some(v => v.viewer === 'f1')), [await rows(), await db(() => __db.intake_viewers)]);
  await pg.getByRole('button', { name: 'Back', exact: true }).first().click(); await W(600);
  check('no app errors', !t.errs.length, t.errs); await t.b.close();
})().catch(e => { console.log('FAIL ' + String(e.stack || e).slice(0, 900)); process.exit(1); });
