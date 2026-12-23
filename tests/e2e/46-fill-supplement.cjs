const { open } = require('./lib.cjs');
// A supplement added before the app tracked what's in it: adding its file again fills in the numbers,
// keeps the plan, and never changes numbers that are there.
const it = (name, n, more) => ({ name, brand: 'Test Co', serving: '1 capsule', n, ...more });
const MINE = [it('Test Glow', {}, { id: 'g1', note: 'old', plans: [{ from: '2026-12-10', every: 'day', times: 1, dose: 2 }] }), it('Test Zinc', { zinc: 5 }, { id: 'z1', note: 'mine', plans: [{ from: '2026-12-10', every: 'day', times: 1, dose: 1 }] })];
const N = { collagen: 90, hyaluronic: 40, spermidine: 0.6, exosome: 15 };
(async () => {
  const t = await open({ seed: `__db.intake_settings[0].settings = { ...__db.intake_settings[0].settings, supps: { items: ${JSON.stringify(MINE)}, log: {} } };` });
  const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 600);
  const add = async (list) => { await pg.getByLabel('Add from a file').setInputFiles({ name: 'list.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(list)) }); await W(700); };
  await pg.locator('[data-tour=tab-intake]').click(); await W(1000); await pg.meals();
  const slot = pg.getByRole('region', { name: 'Supplements', exact: true });
  const unfold = async () => { const b = slot.getByRole('button', { name: /^Supplements/ }); if (await b.getAttribute('aria-expanded') !== 'true') { await b.click(); await W(); } };
  await unfold(); await slot.getByRole('button', { name: 'Add or change supplements' }).click(); await W();
  await add([it('Test Glow', N, { note: 'new' }), it('Test Zinc', { zinc: 50 }, { note: 'new' })]);
  const dlg = pg.getByRole('dialog', { name: 'Add to your supplements' });
  check('F1 it asks nothing again, and says the numbers will be filled in', await dlg.getByRole('radiogroup').count() === 0 && /already in your list\. Missing numbers will be filled in\./.test(await dlg.innerText()), await dlg.innerText()); await t.shot('460-fill');
  await dlg.getByRole('button', { name: 'Save', exact: true }).click(); await W(1000);
  const s = await db(() => __db.intake_settings[0].settings.supps.items);
  check('F2 blanks filled, plan kept; one with numbers is left alone', s.length === 2 && JSON.stringify(s[0].n) === JSON.stringify(N) && s[0].note === 'new' && s[0].plans.length === 1 && s[0].plans[0].dose === 2 && s[1].n.zinc === 5 && s[1].note === 'mine' && !s.some(p => p.fill || p.img), s);
  await pg.getByRole('button', { name: 'Back', exact: true }).first().click(); await W();
  await pg.meals(); await unfold();
  const nut = await slot.getByRole('group', { name: 'Nutrients from supplements' }).innerText();
  check('F3 it counts by itself on a day it’s due, for the two taken', /Collagen\s*180 mg/.test(nut) && /ronic acid\s*80 mg/.test(nut) && /Sp\S*dine\s*1\.2 mg/.test(nut) && /Marine exosomes\s*30 mg/.test(nut) && !/Over/.test(nut), nut); await t.shot('461-day');
  check('no app errors', !t.errs.length, t.errs); await t.b.close();
})().catch(e => { console.log('FAIL ' + String(e.stack || e).slice(0, 900)); process.exit(1); });
