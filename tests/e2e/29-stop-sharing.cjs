const { open } = require('./lib.cjs');
// Taking things back: a place off a shared list (only a copy you put there, saying whose verdicts go
// with it), your Daily summary or your Nutrition goals from one person, and someone off your
// "Shared with You".
const lists = async () => {
  const t = await open(); const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 500);
  const sheet = async (name) => { await pg.locator('[data-tour=tab-overview]').click(); await W(700); await pg.evaluate((n) => { const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').includes(n)); if (b) b.click(); }, name); await W(900);
    await pg.getByRole('button', { name: 'More actions' }).click(); await W(300); await pg.getByText('Add to a list, or remove', { exact: true }).click(); await W(800); };
  const on = (n) => db((n) => __db.shared_places.filter(x => x.table_id === 't1' && x.name === n).map(x => x.id), n);
  await sheet('Odette');
  await pg.getByRole('button', { name: 'Copy: Friday Crew' }).click(); await pg.getByRole('button', { name: 'Copied: Friday Crew' }).waitFor();
  const rm = pg.getByRole('button', { name: 'Remove from Friday Crew' });
  check('A1 a place I copied can be taken off again', await rm.count() === 1);
  const id = (await pg.evaluate(() => __db.shared_places.find(x => x.table_id === 't1' && x.name === 'Odette').id));
  await pg.evaluate((id) => { __db.shared_places.find(x => x.id === id).created_by = 'me'; __db.shared_reviews.push({ place_id: id, user_id: 'f1', overall: 8 }); }, id);
  await rm.click(); await W(400);
  check('A2 the first tap only asks, and says a friend’s verdict goes too', /Everyone on Friday Crew loses it, with someone else’s verdict\. It stays in your journal\./.test(await pg.getByRole('alert').innerText()) && await pg.evaluate((id) => __db.shared_places.some(x => x.id === id), id));
  await t.shot('290-remove-from-list');
  await pg.getByRole('button', { name: 'Tap again to remove from Friday Crew' }).click(); await W(700);
  check('A3 the second removes it from the list, not from my journal', await pg.evaluate((id) => !__db.shared_places.some(x => x.id === id) && __db.places.some(x => x.name === 'Odette' && x.owner === 'me'), id) && /Removed from Friday Crew\./.test(await pg.getByRole('status').innerText()));
  await pg.getByRole('button', { name: 'Copy: Friday Crew' }).click(); await pg.getByRole('button', { name: 'Copied: Friday Crew' }).waitFor();
  check('A4 …and it can be copied again', true);
  // reviewed places reach the sheet too; one a friend added has no Remove
  await pg.getByRole('button', { name: 'Done' }).first().click(); await W();
  await sheet('Burnt Ends');
  check('A5 a friend’s own entry isn’t mine to remove', await pg.getByRole('button', { name: 'On this list: Friday Crew' }).count() === 1 && await pg.getByRole('button', { name: 'Remove from Friday Crew' }).count() === 0);
  check('no app errors (lists)', !t.errs.length, t.errs); await t.b.close();
};
const seed = `(() => { const db = window.__db; const g = { name: 'Basics', main: 'kcal', keys: ['protein'], goals: { kcal: { goal: 1800, type: 'max' }, protein: { goal: 60, type: 'min' } } };
  const row = (owner, viewer) => ({ owner, viewer, from_day: null, active: true, summary: true, goal: true, places: true, until_day: null, goal_until: null, goals: g, created_at: '2026-01-01' });
  db.intake_viewers = [row('f1', 'me'), row('me', 'f1')]; })();`;
const people = async () => {
  const t = await open({ seed }); const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 500);
  const mine = () => db(() => __db.intake_viewers.find(x => x.owner === 'me') || null);
  await pg.locator('[data-tour=tab-intake]').click(); await W(1200);
  const social = pg.getByRole('region', { name: 'Social' });
  await social.getByRole('button', { name: /^Social:/ }).click(); await W();
  const alex = social.getByRole('listitem', { name: 'Open what Alex shares with you' });
  if (!(await alex.count())) { await social.getByRole('button', { name: /^Shared with You/ }).click(); await W(); }
  await alex.click(); await W(900);
  await pg.getByRole('button', { name: 'Manage sharing with Alex' }).click(); await W();
  await t.shot('291-manage');
  await pg.getByRole('button', { name: 'Stop sharing your daily summary with Alex' }).click(); await W(200);
  check('B1 it asks once more first', (await mine()).summary === true);
  await pg.getByRole('button', { name: 'Tap again: Stop sharing your daily summary with Alex' }).click(); await W();
  let v = await mine();
  check('B2 only the Daily summary stops; the goals stay shared, places go with it', v && v.summary === false && v.goal === true && v.places === false, v);
  await pg.getByRole('button', { name: 'Stop sharing your nutrition goals with Alex' }).click(); await pg.getByRole('button', { name: /^Tap again: Stop sharing your nutrition goals/ }).click(); await W();
  check('B3 stopping the last one ends it', await mine() === null && /You share with Alex\s*Nothing right now\./.test(await pg.getByRole('dialog').innerText()));
  await pg.getByRole('button', { name: 'Remove Alex from Shared with you' }).click(); await pg.getByRole('button', { name: /^Tap again: Remove Alex/ }).click(); await W(800);
  check('B4 removed from Shared with You; what Alex shares isn’t touched', await alex.count() === 0 && /You removed Alex/.test(await social.innerText()) && await db(() => __db.intake_viewers.some(x => x.owner === 'f1' && x.active)));
  await social.getByRole('button', { name: 'Show Alex again' }).click(); await W();
  check('B5 …and can be brought back', await alex.count() === 1);
  check('no app errors (people)', !t.errs.length, t.errs); await t.b.close();
};
const screen = async () => {
  const t = await open({ seed }); const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 500);
  await pg.locator('[data-tour=tab-intake]').click(); await W(1200);
  const social = pg.getByRole('region', { name: 'Social' }); await social.getByRole('button', { name: /^Social:/ }).click(); await W();
  await social.getByRole('button', { name: 'Change or stop sharing' }).click(); await W(800); await t.shot('292-sharing');
  await pg.getByRole('button', { name: 'Stop sharing your nutrition goals with Alex' }).click(); await pg.getByRole('button', { name: /^Tap again: Stop sharing your nutrition goals/ }).click(); await W();
  const v = await db(() => __db.intake_viewers.find(x => x.owner === 'me'));
  check('C1 Social leads straight to what I share, and one of the two can stop', v.goal === false && v.summary === true, v);
  await pg.getByRole('button', { name: 'Stop sharing', exact: true }).click(); await W(200); await pg.getByRole('button', { name: 'Tap again to stop sharing' }).click(); await W();
  check('C2 and all of it', await db(() => !__db.intake_viewers.some(x => x.owner === 'me')));
  check('no app errors (screen)', !t.errs.length, t.errs); await t.b.close();
};
Promise.all([lists(), people(), screen()]).catch(e => { console.log(String(e.stack || e).slice(0, 900)); process.exit(1); });
