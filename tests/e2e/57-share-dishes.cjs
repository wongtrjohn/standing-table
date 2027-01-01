const { open } = require('./lib.cjs');
// A visit with others: each dish is yours alone until it's shared, one button shares them all equally (and back),
// and people are called by their names, whatever an older message called them.
const T = '2026-12-19';
const who = (v, n) => v.dishes.map(d => d.name + ':' + (d.eaters || []).join('')).slice(0, n || 9).join(' ');
const share = async () => {
  const t = await open(), { pg, check } = t, W = (ms) => pg.waitForTimeout(ms || 400);
  const draft = () => pg.evaluate(() => { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('st-draft:')) return JSON.parse(localStorage.getItem(k)).v; } return null; });
  await pg.locator('[data-tour=tab-overview]').click(); await W(700);
  await pg.getByRole('button', { name: /Candlenut/ }).first().click(); await W(900); await t.newVisit();
  const all = pg.getByRole('button', { name: /^Share all equally/ });
  await t.dish('Laksa'); await t.dish('Otah'); check('A1 on your own there’s nothing to share', await all.count() === 0);
  await pg.getByRole('button', { name: 'Add someone' }).click(); await W(800); await pg.getByRole('button', { name: 'Add Alex, on a list with you' }).click(); await W(600);
  check('A2 someone added later doesn’t halve your dishes', who(await draft()) === 'Laksa:0 Otah:0', await draft());
  await t.dish('Kueh'); await W(400); check('A3 a dish added with others there is your own portion', who(await draft()) === 'Laksa:0 Otah:0 Kueh:0');
  const ys = await Promise.all([all, pg.getByRole('list', { name: 'Dishes' })].map(l => l.boundingBox().then(b => b.y)));
  check('A4 Share all equally is above the dishes, not on yet', ys[0] < ys[1] && await all.getAttribute('aria-pressed') === 'false' && /between the 2 of you/.test(await all.innerText()));
  await t.shot('570-separate');
  await pg.getByRole('button', { name: /^Change Otah, / }).click(); await W(500); const d = pg.getByRole('dialog', { name: 'Otah' });
  await d.getByRole('checkbox', { name: /^Alex/ }).click(); await d.getByRole('checkbox', { name: /^You/ }).click(); await d.getByRole('button', { name: 'Done' }).click(); await W(600);
  await all.click(); await W(600);
  check('A5 a tap splits every dish between everyone, and says so', who(await draft()) === 'Laksa:01 Otah:01 Kueh:01' && await all.getAttribute('aria-pressed') === 'true' && /Half of each dish per person/.test(await all.innerText()) && await pg.getByRole('button', { name: /^Change (Laksa|Otah|Kueh), Half each with Alex/ }).count() === 3, await draft());
  await t.shot('571-shared');
  await pg.getByRole('button', { name: 'Undo' }).click(); await W(500); check('A6 Undo puts each back as it was', who(await draft()) === 'Laksa:0 Otah:1 Kueh:0', await draft());
  await all.click(); await W(500); await all.click(); await W(500); check('A7 …and so does tapping it again', who(await draft()) === 'Laksa:0 Otah:1 Kueh:0', await draft());
  await all.click(); await W(400); await t.dish('Kopi'); await W(400);
  check('A8 a dish added after that is yours alone, and the button offers again', who(await draft()) === 'Laksa:01 Otah:01 Kueh:01 Kopi:0' && await all.getAttribute('aria-pressed') === 'false');
  await pg.getByRole('button', { name: 'Add someone' }).click(); await W(400); await pg.getByLabel('Someone else’s name').fill('Priya'); await pg.keyboard.press('Enter'); await W(400);
  await all.click(); await W(500); check('A9 three people: a third each', /A third of each dish per person/.test(await all.innerText()) && who(await draft()) === 'Laksa:012 Otah:012 Kueh:012 Kopi:012', await draft());
  check('no app errors (share)', !t.errs.length, t.errs); await t.b.close();
};
const names = async () => {
  // sent and saved before the fix: Alex goes by "Me" in both
  const seed = `__db.visits.push({ id: 'vm', owner: 'me', place_id: 'j2b', day: '2026-12-18', slot: 'dinner', s: null, people: [{ name: 'Sam', me: true }, { name: 'Me', uid: 'f1' }], dishes: [{ name: 'Laksa', base: { kcal: 600 }, src: 'Yours', eaters: [0, 1] }], photos: [], meals: {} });
    __db.notifications = [{ id: 'n1', recipient: 'me', sender: 'f1', kind: 'visit_tag', read_at: null, answer: null, created_at: '${T}T04:00:00Z', data: { visit_id: 'x', day: '${T}', slot: 'lunch', place: { name: 'Odette' }, people: [{ name: 'Me', uid: 'f1' }, { name: 'Sam', uid: 'me' }], you: 1, dishes: [{ name: 'Otah', base: { kcal: 120 }, eaters: [0, 1] }], overall: null } }];`;
  const t = await open({ seed }), { pg, check } = t, W = (ms) => pg.waitForTimeout(ms || 500);
  const ping = pg.getByRole('button', { name: /See the visit|Did you eat at Odette/ }).first(); await ping.click(); await W(900);
  const inv = pg.getByRole('dialog', { name: 'Visit invite' });
  check('B1 a visit shared with you says who it’s from, not “Me”', /\bAlex\s*S\s*You\b/.test((await inv.innerText()).replace(/\n/g, ' ')) && !/\bMe\b/.test(await inv.innerText()), await inv.innerText());
  await t.shot('572-invite');
  await inv.getByRole('button', { name: /^Yes/ }).click(); await W(1500);
  const v = await t.db(() => __db.visits.find(x => x.meals && x.meals.from));
  check('B2 …and is saved with their name', v && v.people[0].me && v.people[1].name === 'Alex' && v.people[1].uid === 'f1', v && v.people);
  await pg.locator('[data-tour=tab-overview]').click(); await W(700); await pg.getByRole('button', { name: /Candlenut/ }).first().click(); await W(900);
  await t.openVisit(/18 Dec/); const g = pg.getByRole('group', { name: 'Who came' });
  check('B3 one saved as “Me” before shows their name too', /You\s*A\s*Alex/.test(await g.innerText()) && /Half each with Alex/.test(await pg.getByRole('list', { name: 'Dishes' }).innerText()), await g.innerText());
  const sent = await pg.evaluate(() => { const v = { people: [{ name: 'Me', me: true }, { name: 'Alex', uid: 'f1' }], dishes: [], photos: [] }, n = (m) => visitInviteData(v, { name: 'X' }, 'f1', 'me', m).people[0].name, was = window.__flMe; window.__flMe = 'sam-1'; const a = [n('Me'), n('Sam')]; window.__flMe = was; return a; });
  check('B4 what you send has your name, or your account’s if you never picked one', sent.join() === 'sam-1,Sam', sent);
  check('no app errors (names)', !t.errs.length, t.errs); await t.b.close();
};
(async () => { await Promise.all([share(), names()]); })();
