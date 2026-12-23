const { open } = require('./lib.cjs');
// A supplement added before the app tracked what's in it: adding its file again fills in the numbers,
// keeps the plan, and never changes numbers that are there.
const it = (name, n, more) => ({ name, brand: 'Test Co', serving: '1 capsule', n, ...more });
const MINE = [it('Test Glow', {}, { id: 'g1', note: 'old', plans: [{ from: '2026-12-10', every: 'day', times: 1, dose: 2 }] }), it('Test Zinc', { zinc: 5 }, { id: 'z1', note: 'mine', plans: [{ from: '2026-12-10', every: 'day', times: 1, dose: 1 }] })];
const N = { collagen: 90, hyaluronic: 40, spermidine: 0.6, exosome: 15 };
(async () => {
  const t = await open({ seed: `__db.intake_settings[0].settings = { ...__db.intake_settings[0].settings, activeSet: 's1', sets: [{ id: 's1', name: 'Mine', icon: 'leaf', main: 'kcal', show: ['protein'], items: [{ k: 'kcal', auto: true }, { k: 'protein', auto: true }, { k: 'zinc', auto: true }] }], supps: { items: ${JSON.stringify(MINE)}, log: {} } };` });
  const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 600);
  const add = async (list) => { await pg.getByLabel('Add from a file').setInputFiles({ name: 'list.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(list)) }); await W(700); };
  await pg.locator('[data-tour=tab-intake]').click(); await W(1000); await pg.meals();
  const slot = pg.getByRole('region', { name: 'Supplements', exact: true });
  const unfold = async () => { const b = slot.getByRole('button', { name: /^Supplements/ }); if (await b.getAttribute('aria-expanded') !== 'true') { await b.click(); await W(); } };
  await unfold(); await slot.getByRole('button', { name: 'Add or change supplements' }).click(); await W();
  await add([it('Test Glow', N, { note: 'new' }), it('Test Zinc', { zinc: 50 }, { note: 'new' })]);
  const dlg = pg.getByRole('dialog', { name: 'Add to your supplements' });
  check('F1 it asks nothing again, and says the numbers will be filled in', await dlg.getByRole('radiogroup').count() === 0 && /already in your list\. Missing numbers will be filled in\./.test(await dlg.innerText()), await dlg.innerText()); await t.shot('460-fill');
  await dlg.getByRole('switch', { name: /Add their nutrients to my goals/ }).click();
  await dlg.getByRole('button', { name: 'Save', exact: true }).click(); await W(1000);
  const s = await db(() => __db.intake_settings[0].settings.supps.items);
  check('F2 blanks filled, plan kept; one with numbers is left alone', s.length === 2 && JSON.stringify(s[0].n) === JSON.stringify(N) && s[0].note === 'new' && s[0].plans.length === 1 && s[0].plans[0].dose === 2 && s[1].n.zinc === 5 && s[1].note === 'mine' && !s.some(p => p.fill || p.img), s);
  const miss = pg.getByRole('region', { name: 'Missing from your goals' }), y = async (l) => (await l.boundingBox()).y;
  check('F4 what’s missing from the goals comes first on the page, by name, and says it isn’t a recommendation', await y(miss) < await y(pg.getByText('Your doses and days stay private.')) && await y(miss) < await y(pg.getByRole('button', { name: 'About Test Glow' })) && /Add to my goals\s*4 missing: Collagen, Hyaluronic acid, Spermidine and 1 more/.test(await miss.innerText()) && /no official amount/.test(await miss.innerText()), await miss.innerText()); await t.shot('462-missing');
  await miss.getByRole('button', { name: /^Add to my goals/ }).click(); await W(900);
  const set = await db(() => __db.intake_settings[0].settings);
  check('F5 one tap adds them, the button goes and it says so; the other goals and their standard stay', set.sets[0].items.map(x => x.k).join() === 'kcal,protein,zinc,collagen,hyaluronic,spermidine,exosome' && (set.profile || {}).std !== 'sg' && await miss.count() === 0 && /4 nutrients are now in your goals/.test(await pg.getByRole('status').first().innerText()), [set.sets[0].items, set.profile]); await t.shot('463-added');
  await pg.getByRole('button', { name: 'Back', exact: true }).first().click(); await W();
  await pg.meals(); await unfold();
  const nut = await slot.getByRole('group', { name: 'Nutrients from supplements' }).innerText();
  check('F3 it counts by itself on a day it’s due, for the two taken', /Collagen\s*180 mg/.test(nut) && /ronic acid\s*80 mg/.test(nut) && /Sp\S*dine\s*1\.2 mg/.test(nut) && /Marine exosomes\s*30 mg/.test(nut) && !/Over/.test(nut), nut); await t.shot('461-day');
  check('no app errors', !t.errs.length, t.errs); await t.b.close();
})().catch(e => { console.log('FAIL ' + String(e.stack || e).slice(0, 900)); process.exit(1); });
