const { open } = require('./lib.cjs');
// The private Supplements list: added by a link or by hand, ticked off by day, compared with
// Singapore's limits, and never in the food log, Items or anything a friend can read.
const LIST = [
  { name: 'Test Fish Oil', brand: 'Test Co', serving: '4 capsules', n: { epa: 1600, dha: 800 } },
  { name: 'Test Multivitamin', brand: 'Test Co', serving: '2 capsules', n: { vitd: 50, zinc: 15, bogus: 9, b12: 'x' } },
  { name: 'Test D3', serving: '1 softgel', n: { vitd: 25 } },
  { name: 'Testostatin 10 mg', serving: '1 tablet', med: true, n: { zinc: 99 }, note: 'As prescribed.', url: 'https://www.healthhub.sg/medication-devices-and-treatment/medications' },
  { name: 'Testimide 1 mg', serving: '1 tablet', med: true, url: 'javascript:alert(1)' },
];
const link = (x) => '/?supps#supps=' + Buffer.from(JSON.stringify(x)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
(async () => {
  const t = await open(); const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 500);
  const stored = () => db(() => { const r = (__db.intake_settings || []).find(x => x.owner === 'u1') || (__db.intake_settings || [])[0]; return (r && r.settings.supps) || null; });
  const base = new URL(pg.url()).origin;
  const names = await pg.evaluate(() => PRODUCT_SAMPLES.filter(p => p.med || /capsule|softgel|tablet/i.test(p.serving || '')).map(p => p.name));
  check('P1 no supplement or medicine is built into the app', !names.length, names);
  await pg.goto(base + link(LIST)); await W(2500);
  const dlg = pg.getByRole('dialog', { name: 'Add to your supplements?' }); await dlg.waitFor({ timeout: 5000 }).catch(() => {});
  check('P2 the link opens Intake and asks first; the list has left the address', await dlg.count() === 1 && !/supps/.test(pg.url()) && !(await stored()), pg.url()); await t.shot('340-ask');
  await dlg.getByRole('button', { name: 'Add all 5' }).click(); await W(900);
  let s = await stored();
  check('P3 all five are saved, medicines with no nutrients, nothing odd let through', s && s.items.length === 5 && s.items.filter(p => p.med).length === 2 && !Object.keys(s.items[3].n).length && !s.items[4].url && s.items[1].n.bogus === undefined && s.items[1].n.b12 === undefined, s);
  const box = (n) => pg.getByRole('checkbox', { name: new RegExp('^' + n) });
  for (const n of ['Test Multivitamin', 'Test D3', 'Testostatin']) await box(n).click(); // quickly, one after another
  check('P4 ticks show at once', await box('Test D3').getAttribute('aria-checked') === 'true' && await box('Testostatin').getAttribute('aria-checked') === 'true'); await W(700);
  s = await stored(); check('P5 and all are saved', s && Object.keys(Object.values(s.log)[0] || {}).length === 3, s && s.log);
  const tot = await pg.getByRole('region', { name: 'From these supplements' }).innerText();
  check('P6 the day’s total against Singapore’s limit: vitamin D over, zinc exactly at it isn’t', /Vitamin D\s*Over Singapore’s limit of 25 µg\s*75 µg/.test(tot) && (tot.match(/Over/g) || []).length === 1 && /Zinc\s*15 mg/.test(tot), tot); await t.shot('341-list');
  const db1 = await db(() => JSON.stringify(Object.keys(__db).filter(k => k !== 'intake_settings').map(k => __db[k])));
  check('P7 nothing outside your own settings knows of them', !/Test Fish|Test Multi|Test D3|Testo|Testi/.test(db1));
  const snap = await pg.evaluate((sp) => JSON.stringify(intakeShareSnapshot({ settings: { ...INTAKE_DEFAULTS, supps: sp }, weights: [], entries: [], products: [] })), s);
  check('P8 nor do shared goals', !/Test|supps/.test(snap), snap.slice(0, 300));
  // the day before, then details
  await pg.getByRole('button', { name: 'Day before' }).click(); await W(300);
  check('P9 another day is its own', await box('Test D3').getAttribute('aria-checked') === 'false'); await box('Testostatin').click(); await W(500);
  await pg.getByRole('button', { name: 'About Testostatin 10 mg' }).click(); await W(500);
  const about = pg.getByRole('dialog', { name: 'Testostatin 10 mg' }); const at = await about.innerText();
  check('P10 its page: days taken, the note and an official link', /Taken 2 of the last 30 days/.test(at) && /As prescribed/.test(at) && await about.getByRole('link', { name: /HealthHub/ }).count() === 1, at); await t.shot('342-about');
  await about.getByRole('button', { name: 'Edit' }).click(); await W(600);
  check('P11 a medicine’s form has no nutrients, photo or sharing', await pg.getByLabel('Zinc in mg').count() === 0 && await pg.getByText('Share with friends').count() === 0 && await pg.getByRole('switch', { name: /medicine/ }).getAttribute('aria-checked') === 'true'); await t.shot('343-edit');
  await pg.getByLabel('One serving').fill('1 tablet at night'); await pg.getByRole('button', { name: /^Save/ }).last().click(); await W(800);
  s = await stored(); check('P12 a change keeps its history and link', s.items[3].serving === '1 tablet at night' && /healthhub/.test(s.items[3].url) && Object.values(s.log).filter(r => r[s.items[3].id]).length === 2, s);
  await pg.keyboard.press('Escape'); const bg = pg.getByRole('dialog', { name: 'Testostatin 10 mg' }); if (await bg.count()) { await pg.mouse.click(200, 20); await W(500); }
  // by hand
  await pg.getByRole('button', { name: 'Add a supplement or medicine' }).click(); await W(500);
  await pg.getByLabel('Item name').fill('Test Zinc'); await pg.getByLabel('Zinc in mg').fill('30'); await pg.getByRole('button', { name: /^Save/ }).last().click(); await W(800);
  s = await stored(); check('P13 one added by hand', s.items.length === 6 && s.items[5].n.zinc === 30, s.items);
  // another device ticks something while this one is open, then this one saves something else
  await db(() => { const x = (__db.intake_settings || []).find(r => r.settings.supps).settings.supps; x.log['2026-01-01'] = {}; x.items[0].note = 'from my tablet'; });
  await box('Test Fish Oil').click(); await W(600);
  s = await stored(); check('P14 a tick keeps what another device saved', s.items[0].note === 'from my tablet' && Object.values(s.log).some(r => r[s.items[0].id]), s.items[0]);
  await db(() => { (__db.intake_settings || []).find(r => r.settings.supps).settings.supps.items[0].note = 'again'; });
  await pg.evaluate(() => 0); await pg.getByRole('button', { name: 'Back', exact: true }).first().click(); await W(600);
  const card = pg.getByRole('button', { name: /^Supplements\./ });
  check('P15 the card on Intake counts, without naming any', /3 of 6 taken today/.test(await card.innerText()) && !/Test/.test(await card.innerText()), await card.innerText()); await card.scrollIntoViewIfNeeded(); await t.shot('344-card');
  check('no app errors', !t.errs.length, t.errs); await t.b.close();
  // some were logged as food before the list existed, and the same link comes again
  const have = LIST.slice(0, 2).map((p, i) => ({ ...p, id: 'h' + i }));
  const t2 = await open({ seed: `(function(){ const d = (n) => new Date(new Date(2026, 11, 19, 12).getTime() - n * 864e5).toISOString().slice(0, 10);
    let r = (__db.intake_settings = __db.intake_settings || [])[0]; if (!r) { r = { owner: 'u1', settings: {} }; __db.intake_settings.push(r); } r.settings.supps = { items: ${JSON.stringify(have)}, log: {} };
    const o = __db.intake_entries[0].owner; __db.intake_entries.push({ id: 'old1', owner: o, day: d(0), slot: 'breakfast', name: 'Test Fish Oil', qty: 1, base: {}, n: {} }, { id: 'old2', owner: o, day: d(1), slot: 'dinner', name: 'Test Fish Oil', qty: 2, base: {}, n: {} }); })();` });
  const p2 = t2.pg, W2 = (ms) => p2.waitForTimeout(ms || 500);
  await p2.goto(base + link(LIST.slice(0, 2))); await W2(2500);
  const again = p2.getByRole('button', { name: 'Open my supplements' }); t2.check('Q1 the same link again has nothing to add', await again.count() === 1); await again.click(); await W2(700);
  const before = await t2.db(() => __db.intake_entries.length); await t2.shot('345-move');
  await p2.getByRole('button', { name: 'Move all 2 here' }).click(); await W2(1200);
  const r2 = await t2.db(() => ({ n: __db.intake_entries.length, left: __db.intake_entries.filter(e => /Test Fish/.test(e.name)).length, log: __db.intake_settings[0].settings.supps.log }));
  t2.check('Q2 moved out of the food log with their days and amounts; other food untouched', r2.n === before - 2 && !r2.left && Object.values(r2.log).map(x => x.h0).sort().join() === '1,2', r2);
  t2.check('Q3 the offer goes, and today’s shows as taken', await p2.getByRole('button', { name: /^Move/ }).count() === 0 && await p2.getByRole('checkbox', { name: /^Test Fish/ }).getAttribute('aria-checked') === 'true'); await t2.shot('346-moved');
  t2.check('no app errors (moved)', !t2.errs.length, t2.errs); await t2.b.close();
})().catch(e => { console.log('FAIL ' + String(e.stack || e).slice(0, 900)); process.exit(1); });
