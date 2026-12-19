const { open } = require('./lib.cjs');
// Intake sharing with people: share my meals with someone on a shared list (all days or from a day),
// turn it off and on, stop sharing; and seeing the meals someone shares with me, in the app.
(async () => {
  const seed = `(() => {
    const db = window.__db;
    const iso = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    window.__iso = iso;
    const e = (id, owner, day, slot, name, n) => ({ id, owner, day, slot, name, qty: 1, base: n, n, created_at: day + 'T10:00:00Z' });
    db.intake_entries = [
      e('m1', 'me', iso(0), 'lunch', 'Chicken rice', { kcal: 600, protein: 30 }),
      e('f1a', 'f1', iso(0), 'breakfast', 'Kaya toast', { kcal: 300, protein: 8 }),
      e('f1b', 'f1', iso(0), 'lunch', 'Yong tau foo', { kcal: 450, protein: 25 }),
      e('f1c', 'f1', iso(10), 'dinner', 'Bak kut teh', { kcal: 550, protein: 35 }),
      e('f1d', 'f1', iso(80), 'lunch', 'Hokkien mee', { kcal: 620, protein: 22 }),
    ];
    const goals = { name: 'Basics', main: 'kcal', keys: ['protein'], goals: { kcal: { goal: 1800, type: 'max' }, protein: { goal: 60, type: 'min' } } };
    db.intake_viewers = [{ owner: 'f1', viewer: 'me', from_day: null, active: true, goals, created_at: '2026-01-01' }];
  })();`;
  const t = await open({ seed }); const { pg, check } = t;
  const W = (ms) => pg.waitForTimeout(ms || 600);
  await pg.locator('[data-tour=tab-intake]').click(); await W(1200);

  // ── someone shares with me ───────────────────────────────────────────────
  const card = pg.getByRole('button', { name: /^Shared with you/ });
  check('P shared-with-you card shows', await card.count() === 1);
  await card.scrollIntoViewIfNeeded(); await card.click(); await W();
  await pg.getByRole('button', { name: 'Open Alex’s food log' }).click(); await W(1000);
  let body = await pg.locator('body').innerText();
  check('P friend log opens', /Alex’s food log/.test(body) && /All days, and new ones/.test(body), body.slice(0, 300));
  check('P first eight weeks only', /2\s*days shown so far/.test(body) && !/Hokkien mee/.test(body) && await pg.getByRole('button', { name: 'Show earlier days' }).count() === 1, body.slice(0, 500));
  await pg.getByRole('button', { name: /: main goal met/ }).first().click(); await W();
  body = await pg.locator('body').innerText();
  check('P a day opens, biggest first', body.indexOf('Yong tau foo') > 0 && body.indexOf('Yong tau foo') < body.indexOf('Kaya toast'), body.slice(0, 700));
  await t.shot('100-friend-log');
  await pg.getByRole('button', { name: 'Show earlier days' }).click(); await W(800);
  body = await pg.locator('body').innerText();
  check('P earlier days load', /3\s*days logged/.test(body) && /Show earlier days/.test(body) === false, body.slice(0, 400));
  await pg.getByRole('button', { name: 'Back' }).click(); await W();

  // when they turn it off, it's gone
  await pg.evaluate(() => { window.__db.intake_viewers[0].active = false; });
  await card.scrollIntoViewIfNeeded(); await card.click().catch(() => {}); await W(300);
  await pg.getByRole('button', { name: 'Open Alex’s food log' }).click(); await W(1000);
  check('P off shows nothing', await pg.getByText('Not shared with you now').count() === 1 && !/Kaya toast/.test(await pg.locator('body').innerText()));
  await pg.getByRole('button', { name: 'Back' }).click(); await W();

  // ── I share with someone ─────────────────────────────────────────────────
  const sum = pg.getByRole('button', { name: /^Daily summary for/ });
  await sum.scrollIntoViewIfNeeded(); await sum.click(); await W();
  await pg.getByRole('button', { name: 'Share more days, or all of them' }).click(); await W(800);
  await pg.getByRole('button', { name: 'Share with someone' }).click(); await W();
  await pg.getByRole('radio', { name: 'Alex' }).click();
  await pg.getByRole('button', { name: 'Share', exact: true }).click(); await W();
  let v = await pg.evaluate(() => window.__db.intake_viewers.find(x => x.owner === 'me'));
  check('P shared with Alex, all days', !!v && v.viewer === 'f1' && v.from_day === null && v.active === true && v.goals && v.goals.main, v);
  check('P shows in People', await pg.getByText('On · they can see your meals').count() === 1 && await pg.getByText('All days, and new days').count() === 1);
  check('P no one left to add', await pg.getByRole('button', { name: 'Everyone on your lists is added' }).isDisabled());
  await t.shot('101-sharing-people');

  const sw = pg.getByRole('switch', { name: /sharing with Alex/ });
  await sw.click(); await W();
  v = await pg.evaluate(() => window.__db.intake_viewers.find(x => x.owner === 'me'));
  check('P turn off', v.active === false && await pg.getByText('Off · they see nothing').count() === 1);
  await sw.click(); await W();
  check('P turn back on', (await pg.evaluate(() => window.__db.intake_viewers.find(x => x.owner === 'me').active)) === true);

  await pg.getByRole('button', { name: 'Change start' }).click(); await W();
  await pg.getByRole('switch', { name: 'All days' }).click(); await W(300);
  await pg.getByLabel('From').fill(await pg.evaluate(() => window.__iso(14)));
  await pg.getByRole('button', { name: 'Save', exact: true }).click(); await W();
  v = await pg.evaluate(() => window.__db.intake_viewers.find(x => x.owner === 'me'));
  check('P start changed', v.from_day === await pg.evaluate(() => window.__iso(14)) && /^From /.test(await pg.getByText(/, and new days$/).first().innerText()), v);

  await pg.getByRole('button', { name: 'Stop sharing' }).click(); await W(200);
  await pg.getByRole('button', { name: 'Tap again to stop sharing' }).click(); await W();
  check('P stopped', !(await pg.evaluate(() => window.__db.intake_viewers.some(x => x.owner === 'me'))) && await pg.getByRole('button', { name: 'Share with someone' }).count() === 1);

  check('no app errors', !t.errs.length, t.errs);
  const fails = t.results.filter(r => !r.ok).length; console.log(fails ? fails + ' FAILED' : 'ALL ' + t.results.length + ' PASSED');
  await t.b.close();
})();
