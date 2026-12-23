const { open } = require('./lib.cjs');
// In a Daily summary (yours, one shared with you, a share link) tapping a goal shows which foods add to it,
// the most first: the same list as the metric under the ring.
const T = '2026-12-19', TOKEN = 'a'.repeat(40);
const e = (id, owner, slot, name, n, qty) => ({ id, owner, day: T, slot, name, qty: qty || 1, base: n, n, photos: [], src: 'Yours', created_at: T + 'T0' + (id.length % 9) + ':00:00Z' });
const foods = (o) => [e(o + '1', o, 'breakfast', 'Kopi C', { kcal: 120, protein: 1, sodium: 50 }), e(o + '2', o, 'lunch', 'Chicken rice', { kcal: 600, protein: 30, sodium: 1200 }),
  e(o + '3', o, 'dinner', 'Fish soup', { kcal: 350, protein: 28, sodium: 1500 }, 2), e(o + '4', o, 'snack', 'Mystery kueh', { kcal: 200 }), e(o + '5', o, 'snack', 'Kopi C', { kcal: 120, protein: 0, sodium: 50 })];
const goals = { name: 'Basics', main: 'kcal', keys: ['protein', 'sodium', 'calcium'], goals: { kcal: { goal: 2000, type: 'max' }, protein: { goal: 60, type: 'min' }, sodium: { goal: 2000, type: 'max' }, calcium: { goal: 800, type: 'min' } } };
const seed = `(() => { const db = window.__db; db.intake_entries = ${JSON.stringify(foods('me').concat(foods('f1')))};
  db.intake_viewers = [{ owner: 'f1', viewer: 'me', from_day: null, active: true, summary: true, goal: false, places: false, until_day: null, goal_until: null, goals: ${JSON.stringify(goals)}, created_at: '2026-01-01' }];
  db.intake_shares = [{ id: 's1', owner: 'f1', token: '${TOKEN}', from_day: null, to_day: null, active: true, goals: ${JSON.stringify(goals)}, created_at: '2026-01-01' }];
  db.intake_settings = [{ owner: 'me', settings: { setup: true, itemVersions: 1, picsOlder: 1, activeSet: 's1', sets: [{ id: 's1', name: 'Mine', icon: 'leaf', main: 'kcal', show: ['sodium'], items: [{ k: 'kcal', goal: 2000, type: 'max' }, { k: 'sodium', goal: 2000, type: 'max' }, { k: 'protein', goal: 60, type: 'min' }, { k: 'calcium', goal: 800, type: 'min' }] }] } }]; })();`;
const run = async (name, go, shot) => {
  const t = await open({ seed }); const { pg, check } = t; const W = (ms) => pg.waitForTimeout(ms || 600);
  const box = await go(t, W);
  const goal = (n) => box.getByRole('button', { name: new RegExp('^' + n + ' .*what adds to it$') });
  const list = async (n) => (await box.getByRole('list', { name: 'What adds to ' + n }).getByRole('listitem').allInnerTexts()).map(x => x.replace(/\s*\n\s*/g, ' | '));
  check(name + '1 each goal can be opened, and starts closed', await goal('Calories').getAttribute('aria-expanded') === 'false' && await goal('Protein').count() === 1 && await box.getByRole('list', { name: /^What adds to/ }).count() === 0);
  await goal('Sodium').click(); await W();
  const na = await list('sodium');
  check(name + '2 sodium: what added to it, the most first, with its meal and servings', na.length === 4 && /^Fish soup \| Dinner · 2 servings \| 1,500 mg$/.test(na[0]) && /^Chicken rice \| Lunch \| 1,200 mg$/.test(na[1]) && /^Kopi C/.test(na[2]), na);
  check(name + '3 …and how many foods have no number for it', await box.getByText('1 food has no number for sodium, so it may be higher.').count() === 1);
  if (shot) { await goal('Sodium').scrollIntoViewIfNeeded(); await t.shot(shot); }
  await goal('Protein').click(); await W();
  const pr = await list('protein');
  check(name + '4 another goal: that one instead, without foods that add none', pr.map(x => x.split(' | ')[0]).join() === 'Chicken rice,Fish soup,Kopi C' && await goal('Sodium').getAttribute('aria-expanded') === 'false' && !(await box.getByRole('list', { name: 'What adds to sodium' }).count()), pr);
  await goal('Calories').click(); await W(); const kc = await list('calories');
  check(name + '5 the main goal too', kc.length === 5 && /^Chicken rice/.test(kc[0]) && /^Mystery kueh/.test(kc[2]), kc);
  await goal('Calcium').click(); await W();
  check(name + '6 nothing adds to it: says so', await box.getByText('Nothing logged with calcium yet.').count() === 1);
  await goal('Calcium').click(); await W(); check(name + '7 tap again to close', await goal('Calcium').getAttribute('aria-expanded') === 'false');
  if (name === 'A') {
    const ring = pg.getByRole('group', { name: 'Your set’s key metrics' }); await ring.getByRole('button', { name: /^Sodium/ }).click(); await W();
    const same = (await pg.getByRole('list', { name: 'What adds to sodium' }).first().getByRole('listitem').allInnerTexts()).map(x => x.replace(/\s*\n\s*/g, ' | '));
    check('A8 the same list as the metric under the ring', JSON.stringify(same) === JSON.stringify(na), same);
  }
  check('no app errors (' + name + ')', !t.errs.length, t.errs); await t.b.close();
};
const day = async (pg, W) => { await pg.getByRole('button', { name: /: main goal/ }).first().click(); await W(700); return pg.getByRole('button', { name: /: main goal/ }).first().locator('xpath=ancestor::section[1]'); };
Promise.all([
  run('A', async ({ pg }, W) => { await pg.locator('[data-tour=tab-intake]').click(); await W(1200); const h = pg.getByRole('button', { name: /^Daily Summary for/ }); await h.click(); await W(); return h.locator('xpath=ancestor::section[1]'); }, '350-mine'),
  run('B', async ({ pg }, W) => {
    await pg.locator('[data-tour=tab-intake]').click(); await W(1200); const so = pg.getByRole('region', { name: 'Social' }); await so.getByRole('button', { name: /^Social:/ }).click(); await W();
    const wy = so.getByRole('button', { name: /^Shared with You/ }); if (await wy.getAttribute('aria-expanded') !== 'true') { await wy.click(); await W(); }
    await so.getByRole('listitem', { name: /^Open what/ }).click(); await W(900); return day(pg, W);
  }, '351-friend'),
  run('C', async ({ pg }, W) => { await pg.goto('http://app.test/f/' + TOKEN); await W(1500); return day(pg, W); }, '352-link'),
]).catch(x => { console.log(String(x.stack || x).slice(0, 900)); process.exit(1); });
