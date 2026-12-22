const { open } = require('./lib.cjs');
// Supplements set while making a goal set, moved out of the food log, added by link, and shared by a friend.
const LIST = [
  { name: 'Test Fish Oil', brand: 'Test Co', serving: '4 capsules', n: { kcal: 40, epa: 1600, dha: 800 } },
  { name: 'Test Multivitamin', brand: 'Test Co', serving: '2 capsules', n: { vitd: 50, zinc: 15, selenium: 200, bogus: 9, b12: 'x' } },
  { name: 'Test D3', serving: '1 softgel', n: { vitd: 25 } },
  { name: 'Testostatin 10 mg', serving: '1 tablet', med: true, n: { zinc: 99 }, note: 'As prescribed.', url: 'https://www.healthhub.sg/medication-devices-and-treatment/medications' },
  { name: 'Testimide 1 mg', serving: '1 tablet', med: true, url: 'javascript:alert(1)' },
];
const link = (x) => '/?supps#supps=' + Buffer.from(JSON.stringify(x)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const goals = async () => {
  // setting them first, while making a goal set; then ones logged as food earlier; then a link
  const have = LIST.slice(0, 2).map((p, i) => ({ ...p, img: undefined, id: 'h' + i, plans: [{ from: '2026-12-19', every: 'day', times: 1, days: [], dose: 1 }] }));
  const t2 = await open({ seed: `__db.intake_settings[0].settings.supps = { items: ${JSON.stringify(have)}, log: {} };
    __db.intake_entries.push({ id: 'old1', owner: 'me', day: '2026-12-19', slot: 'breakfast', name: 'Test Fish Oil', qty: 1, base: {}, n: {} }, { id: 'old2', owner: 'me', day: '2026-12-18', slot: 'dinner', name: 'Test Fish Oil', qty: 2, base: {}, n: {} });` });
  const p2 = t2.pg, W2 = (ms) => p2.waitForTimeout(ms || 500);
  await p2.locator('[data-tour=tab-intake]').click(); await W2(900);
  await p2.getByRole('button', { name: /nutrition goals/i }).first().click(); await W2(700); await p2.getByRole('button', { name: 'New set' }).click(); await W2(700);
  const addB = p2.getByRole('button', { name: /Add their \d+ nutrients, at Singapore’s amounts/ }); t2.check('G1 a new goal set offers supplements', await addB.count() === 1);
  const at = async (l) => (await l.first().boundingBox()).y, ys = [await at(p2.getByText('Presets', { exact: true })), await at(p2.getByText('Add my supplements', { exact: true })), await at(p2.getByRole('separator', { name: 'Metrics in this set' })), await at(p2.getByText('Main metric', { exact: true }))];
  t2.check('G1b in order: presets, supplements, a line, then the metrics', ys.every((y, i) => !i || y > ys[i - 1]), ys); await p2.getByRole('separator', { name: 'Metrics in this set' }).scrollIntoViewIfNeeded(); await W2(200); await t2.shot('348-newset'); await addB.click(); await W2(400);
  await p2.getByRole('button', { name: 'Change my supplements' }).click(); await W2(500); t2.check('G2 the list opens from there and comes back', await p2.getByText('Test Multivitamin').count() > 0);
  const before = await t2.db(() => __db.intake_entries.length);
  await p2.getByRole('button', { name: 'Move all 2 here' }).click(); await W2(1200);
  const r3 = await t2.db(() => ({ n: __db.intake_entries.length, left: __db.intake_entries.filter(e => /Test Fish/.test(e.name)).length, log: __db.intake_settings[0].settings.supps.log }));
  t2.check('Q1 ones logged as food move out of it with their days and amounts; other food untouched', r3.n === before - 2 && !r3.left && JSON.stringify(r3.log) === '{"2026-12-18":{"h0":2}}', r3);
  await p2.getByRole('button', { name: 'Back', exact: true }).first().click(); await W2(500);
  await p2.getByLabel('Set name').fill('With supps'); await p2.getByRole('button', { name: /^Save/ }).last().click(); await W2(900);
  const ns = await t2.db(() => __db.intake_settings[0].settings); const n1 = (ns.sets || []).find(x => x.name === 'With supps');
  t2.check('G3 the set keeps them, on Singapore’s amounts', n1 && ['vitd', 'zinc', 'selenium'].every(k => n1.items.some(x => x.k === k && x.sp)) && ns.profile.std === 'sg' && ns.supps.items.length === 2, [n1, ns.profile]);
  t2.check('no app errors (goals)', !t2.errs.length, t2.errs);
  await p2.goto(new URL(p2.url()).origin + link(LIST.slice(1, 4).map(p => ({ ...p })))); await W2(2500);
  const d2 = p2.getByRole('dialog', { name: 'Add to your supplements' }); t2.check('L1 a link asks only about the new ones, and leaves the address', await d2.getByRole('radiogroup').count() === 2 && /Test Multivitamin is already in your list/.test(await d2.innerText()) && !/supps/.test(p2.url()), p2.url());
  await t2.b.close();
};
const friends = async () => {
  // what a friend shared: on the Supplements screen only, never among foods
  const t3 = await open({ seed: `__db.shared_supps.push(
    { owner: 'fr1', supp_id: 'x1', med: false, name: 'Friend Iron', brand: 'Test Co', serving: '1 tablet', n: { iron: 14 }, url: null, photo: null },
    { owner: 'fr1', supp_id: 'x2', med: true, name: 'Friendipine 5 mg', brand: null, serving: '1 tablet', n: { zinc: 5 }, url: 'https://www.healthhub.sg/medication-devices-and-treatment/medications', photo: null });
  __db.products.push({ id: 'f3', owner: 'fr1', name: 'Old Friend Fish Oil', brand: null, serving: '1 capsule', n: { epa: 300 }, note: null, from_sample: 'supp:x3', shared: true, created_at: '2026-12-01T00:00:00Z' });` });
  const p3 = t3.pg, W3 = (ms) => p3.waitForTimeout(ms || 500);
  await p3.locator('[data-tour=tab-intake]').click(); await W3(900);
  await p3.getByRole('button', { name: 'Add to Breakfast' }).click(); await W3(600); await p3.getByRole('tab', { name: 'Items' }).click(); await W3();
  t3.check('F1 a friend’s supplement or medicine is never in Items', await p3.getByText(/Friend Iron|Friendipine|Old Friend/).count() === 0);
  await p3.locator('.fl button').first().click(); await W3(600);
  await p3.getByRole('region', { name: 'Supplements', exact: true }).getByRole('button').first().click(); await W3(600);
  const fr = p3.getByRole('region', { name: 'Shared by friends' }), ft = await fr.innerText();
  t3.check('F2 it’s on Supplements, by kind, saying who shared it', /Supplements\s*Friend Iron[\s\S]*from [\s\S]*Medicines[\s\S]*Prescribed for them, not for you[\s\S]*Friendipine 5 mg/.test(ft), ft); await t3.shot('351-friends');
  await fr.getByRole('button', { name: 'Add Friendipine 5 mg to my list' }).click(); await W3();
  const d3 = p3.getByRole('dialog', { name: 'Add to your supplements' }); await d3.getByRole('radio', { name: 'Once a day' }).click(); await d3.getByRole('button', { name: '1 servings each time: Friendipine 5 mg' }).click();
  const sv = d3.getByRole('button').last(); t3.check('F3 a friend’s medicine needs your own doctor’s prescription', await sv.isDisabled() && /Confirm/.test(await sv.innerText())); await t3.shot('352-rx');
  await d3.getByRole('switch', { name: 'My own doctor prescribed this to me' }).click(); await sv.click(); await W3(900);
  const my = await t3.db(() => __db.intake_settings[0].settings.supps.items);
  t3.check('F4 added as your own, with your dose and no nutrients', my.length === 1 && my[0].med && !my[0].by && !my[0].key && !Object.keys(my[0].n).length && my[0].plans.length === 1 && await p3.getByText('In your list').count() === 1, my);
  t3.check('no app errors (friends)', !t3.errs.length, t3.errs); await t3.b.close();
};
// no products table: the share screen says why instead of having no switches
const noTable = async () => {
  const t4 = await open({ pre: 'window.__noSharedSupps = true;', seed: `__db.intake_settings[0].settings = { ...__db.intake_settings[0].settings, supps: { items: [{ id: 'a1', name: 'Test Zinc', brand: '', serving: '1 tablet', n: { zinc: 15 }, med: false, plans: [{ from: '2026-12-01', every: 'day', times: 1, days: [], dose: 1 }] }], log: {} } };` });
  await t4.pg.locator('[data-tour=tab-intake]').click(); await t4.pg.waitForTimeout(900);
  const slot = t4.pg.getByRole('region', { name: 'Supplements', exact: true }); await slot.screenshot({ path: __dirname + '/shots/354-pen.png' });
  await slot.getByRole('button', { name: 'Edit your supplements' }).click(); await t4.pg.waitForTimeout(600);
  t4.check('P1 the pen by the header opens your supplements', await t4.pg.getByRole('button', { name: 'Add a supplement or medicine' }).count() === 1);
  await t4.pg.locator('.fl button').first().click(); await t4.pg.waitForTimeout(600); await slot.getByRole('button').first().click(); await t4.pg.waitForTimeout(600);
  await slot.getByRole('button', { name: 'Share supplements with friends' }).click(); await t4.pg.waitForTimeout(500);
  t4.check('N1 it says why sharing can’t be used', /Sharing needs a one-time database step: run supabase\/shared_supps.sql/.test(await t4.pg.getByRole('dialog', { name: 'Share with friends' }).innerText())); await t4.b.close();
};
Promise.all([goals(), friends(), noTable()]).catch(e => { console.log('FAIL ' + String(e.stack || e).slice(0, 900)); process.exit(1); });
