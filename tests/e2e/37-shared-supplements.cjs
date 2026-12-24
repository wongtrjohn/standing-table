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
  await p2.locator('[data-tour=tab-intake]').click(); await W2(900); await p2.meals();
  await p2.getByRole('button', { name: /nutrition goals/i }).first().click(); await W2(700); await p2.getByRole('button', { name: 'New set' }).click(); await W2(700);
  const addB = p2.getByRole('button', { name: /Add their \d+ nutrients/ }); t2.check('G1 a new goal set offers supplements', await addB.count() === 1);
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
  // what a friend shares with you: on their page in Social, never among foods
  const t3 = await open({ seed: `__db.shared_supps.push(
    { owner: 'f1', supp_id: 'x1', med: false, name: 'Friend Iron', brand: 'Test Co', serving: '1 tablet', n: { iron: 14, vitc: 60 }, url: null, photo: null },
    { owner: 'f1', supp_id: 'x2', med: true, name: 'Friendipine 5 mg', brand: null, serving: '1 tablet', n: { zinc: 5 }, url: 'https://www.healthhub.sg/medication-devices-and-treatment/medications', photo: null });
  __db.intake_viewers = (__db.intake_viewers || []).concat([{ owner: 'f1', viewer: 'me', active: true, summary: false, goal: false, goals: null, supps: ['x1', 'x2'], supps_until: null, created_at: '2026-12-18T00:00:00Z' }]);
  __db.intake_settings[0].settings = { ...__db.intake_settings[0].settings, activeSet: 's1', sets: [{ id: 's1', name: 'Mine', icon: 'leaf', main: 'kcal', show: [], items: [{ k: 'kcal', auto: true }] }] };` });
  const p3 = t3.pg, W3 = (ms) => p3.waitForTimeout(ms || 500), mine = () => t3.db(() => __db.intake_settings[0].settings.supps.items);
  await p3.locator('[data-tour=tab-intake]').click(); await W3(900); await p3.meals();
  await p3.getByRole('button', { name: 'Add to Breakfast' }).click(); await W3(600); await p3.getByRole('tab', { name: 'Items' }).click(); await W3();
  t3.check('F1 a friend’s supplement or medicine is never in Items', await p3.getByText(/Friend Iron|Friendipine/).count() === 0);
  await p3.getByRole('dialog', { name: 'Log food' }).getByRole('button', { name: 'Close' }).click(); await W3(600);
  const soc = p3.getByRole('region', { name: 'Social' }); await soc.scrollIntoViewIfNeeded(); await soc.getByRole('button').first().click(); await W3(700);
  await soc.getByRole('button', { name: /^Shared with You/ }).click(); await W3(500);
  t3.check('F2 Social lists who shares supplements with you', /Alex\s*Supplements/.test(await soc.innerText()), await soc.innerText()); await soc.getByRole('listitem', { name: 'Open what Alex shares with you' }).click(); await W3(900);
  const pgT = await p3.locator('.fl').last().innerText();
  t3.check('F3 their page opens on their supplements, by kind', await p3.getByRole('tab', { name: 'Supplements' }).getAttribute('aria-selected') === 'true' && /Supplements\s*Friend Iron[\s\S]*Medicines[\s\S]*Prescribed for them, not for you[\s\S]*Friendipine 5 mg/.test(pgT), pgT); await t3.shot('351-friends');
  await p3.getByRole('button', { name: 'Save Friend Iron to my list, not taking it' }).click(); await W3(900); let my = await mine();
  t3.check('F4 Save keeps it in your list without taking it', my.length === 1 && my[0].plans[0].every === 'none' && my[0].fromFriend && !my[0].by && await p3.getByText('✓ Saved in your list, not taking it').count() === 1, my);
  const gl = await t3.db(() => __db.intake_settings[0].settings.sets[0].items.length);
  await p3.getByRole('button', { name: 'I take Friendipine 5 mg: add it with my dose' }).click(); await W3();
  const d3 = p3.getByRole('dialog', { name: 'Add to your supplements' }); await d3.getByRole('radio', { name: 'Once a day' }).click(); await d3.getByRole('button', { name: '1 servings each time: Friendipine 5 mg' }).click();
  const sv = d3.getByRole('button').last(); t3.check('F5 a friend’s medicine needs your own doctor’s prescription', await sv.isDisabled() && /Confirm/.test(await sv.innerText())); await t3.shot('352-rx');
  await d3.getByRole('switch', { name: 'My own doctor prescribed this to me' }).click(); await sv.click(); await W3(900);
  my = await mine(); t3.check('F6 added as your own, with your dose and no nutrients', my.length === 2 && my[1].med && !my[1].by && !Object.keys(my[1].n).length && my[1].plans[0].every === 'day', my);
  await p3.getByRole('button', { name: 'Back to Intake' }).first().click(); await W3(700);
  const slot = p3.getByRole('region', { name: 'Supplements', exact: true }); await slot.getByRole('button', { name: /^Supplements/ }).click(); await W3(600); const st = await slot.innerText();
  t3.check('F7 one saved, not taking, isn’t above Breakfast or in your goals', !/Friend Iron/.test(st) && /Friendipine/.test(st) && await t3.db(() => __db.intake_settings[0].settings.sets[0].items.length) === gl, st);
  await slot.getByRole('button', { name: 'Edit your supplements' }).click(); await W3(700);
  const kept = p3.getByRole('region', { name: 'Saved, not taking' });
  t3.check('F8 Supplements lists it under Saved, not taking', /Friend Iron\s*Saved · not taking it/.test(await kept.innerText()), await kept.innerText()); await t3.shot('356-kept');
  t3.check('F9 and sends you to Alex’s page in Social for more', await p3.getByRole('button', { name: 'See the supplements Alex shares with you, in Social' }).count() === 1);
  await kept.getByRole('button', { name: 'About Friend Iron' }).click(); await W3(500); await p3.getByRole('button', { name: 'Start taking it' }).click(); await W3(600);
  const d4 = p3.getByRole('dialog', { name: 'How often you take it' }); await d4.getByRole('radio', { name: 'Once a day' }).click(); await d4.getByRole('button', { name: '1 servings each time: Friend Iron' }).click(); await d4.getByRole('button', { name: 'Save from today' }).click(); await W3(900);
  my = await mine(); t3.check('F10 Start taking it gives it a plan from today', my[0].plans.length === 1 && my[0].plans[0].every === 'day' || (my[0].plans.length === 2 && my[0].plans[1].every === 'day'), my[0].plans);
  t3.check('no app errors (friends)', !t3.errs.length, t3.errs); await t3.b.close();
};
// before social_supps.sql: Share says which step to run, and ones shared the old way can be stopped
const noTable = async () => {
  const t4 = await open({ pre: 'window.__noSuppSocial = true;', seed: `__db.intake_settings[0].settings = { ...__db.intake_settings[0].settings, supps: { items: [{ id: 'a1', name: 'Test Zinc', brand: '', serving: '1 tablet', n: { zinc: 15 }, med: false, plans: [{ from: '2026-12-01', every: 'day', times: 1, days: [], dose: 1 }] }], log: {} } };
  __db.shared_supps.push({ owner: 'me', supp_id: 'a1', med: false, name: 'Test Zinc', n: { zinc: 15 } });` });
  const pg = t4.pg, W = (ms) => pg.waitForTimeout(ms || 500);
  await pg.locator('[data-tour=tab-intake]').click(); await W(900); await pg.meals();
  const slot = pg.getByRole('region', { name: 'Supplements', exact: true }); await slot.screenshot({ path: __dirname + '/shots/354-pen.png' });
  await slot.getByRole('button', { name: 'Edit your supplements' }).click(); await W(600);
  t4.check('P1 the pen by the header opens your supplements', await pg.getByRole('button', { name: 'Add a supplement or medicine' }).count() === 1);
  t4.check('N1 one shared the old way says so', /Shared with everyone on your lists/.test(await pg.getByRole('button', { name: /^Share supplements in Social/ }).innerText()));
  await pg.getByRole('button', { name: /^Share supplements in Social/ }).click(); await W(600);
  t4.check('N2 Share says which step lets you pick people', /run supabase\/social_supps.sql/.test(await pg.getByRole('alert').first().innerText()));
  await pg.getByRole('button', { name: 'Back', exact: true }).first().click(); await W(500); await pg.getByRole('button', { name: 'Back', exact: true }).first().click(); await W(600);
  const soc = pg.getByRole('region', { name: 'Social' }); await soc.scrollIntoViewIfNeeded(); await soc.getByRole('button').first().click(); await W(600);
  await soc.getByRole('button', { name: 'Change or stop sharing' }).click(); await W(900);
  await pg.getByRole('button', { name: 'Stop sharing supplements with everyone on your lists' }).click(); await W(200); await pg.getByRole('button', { name: /^Tap again: Stop sharing supplements with everyone/ }).click(); await W(800);
  t4.check('N3 and they can be stopped there', !(await t4.db(() => __db.shared_supps.length)));
  t4.check('no app errors (before the step)', !t4.errs.length, t4.errs); await t4.b.close();
};
Promise.all([goals(), friends(), noTable()]).catch(e => { console.log('FAIL ' + String(e.stack || e).slice(0, 900)); process.exit(1); });
