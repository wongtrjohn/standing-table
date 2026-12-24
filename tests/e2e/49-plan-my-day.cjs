const { open } = require('./lib.cjs');
// Plan my day (supabase/day_plans.sql): a date, a name if you like, and places in order with a time
// and a note each. Shared with the people you pick, until you switch them off; or by a link for one
// Day. A friend adds the places to their own lists, and closes the Day for themselves only.
const T = '2026-12-19'; // the tests' today, a Saturday
const HOURS = `{ weekdayDescriptions: ['Monday: 11:00 AM – 9:00 PM', 'Saturday: Closed', 'Sunday: 6:00 – 10:00 PM'], periods: [{ open: { day: 1, hour: 11, minute: 0 }, close: { day: 1, hour: 21, minute: 0 } }, { open: { day: 0, hour: 18, minute: 0 }, close: { day: 0, hour: 22, minute: 0 } }] }`;
// Alex shares their Days: one for today with a scored place, one Sam doesn't have, and one Sam has already
const alex = (canAdd, extra) => `(() => { const db = window.__db; db.notifications = [];
  db.places.push({ id: 'a1', owner: 'f1', name: 'Birds of Paradise', cuisine: 'Gelato', hood: 'Katong', address: '63 East Coast Rd', status: 'reviewed', s: { food: 9, value: 7, vibe: 8, service: 8 }, overall: 8.2, again: true, dish: 'White chrysanthemum', note: 'Go before the queue', spent: 24, people: 2, price: 1, photos: ['https://example.com/bop.jpg'], tags: [], meal: [], occasion: [], created_at: '2026-11-01T10:00:00Z' });
  db.day_plans = [{ id: 'd1', owner: 'f1', day: '${T}', name: 'Katong crawl', private: false, closed_at: null, token: 'a'.repeat(64), link_on: false, link_full: false, told: [], created_at: '2026-12-18T10:00:00Z' }];
  db.day_stops = [{ id: 's1', plan_id: 'd1', added_by: 'f1', pos: 1, at_time: '15:00', note: 'Meet outside', place: { name: 'Birds of Paradise', address: '63 East Coast Rd' }, place_id: 'a1', shared_place_id: null },
    { id: 's2', plan_id: 'd1', added_by: 'f1', pos: 2, at_time: null, note: null, place: { name: 'Burnt Ends', cuisine: 'BBQ', hood: 'Dempsey', address: '7 Dempsey Rd' }, place_id: null, shared_place_id: null },
    { id: 's3', plan_id: 'd1', added_by: 'f1', pos: 3, at_time: '19:30', note: null, place: { name: '328 Katong Laksa', cuisine: 'Peranakan', hood: 'Katong', address: '51 East Coast Rd', website: 'javascript:alert(1)', photos: ['javascript:alert(2)', 'https://example.com/l.jpg'] }, place_id: null, shared_place_id: null }];
  db.day_viewers = [{ owner: 'f1', viewer: 'me', active: true, can_add: ${canAdd}, since: '2026-12-01', told: true }]; ${extra || ''} })();`;
const tools = (t) => {
  const { pg } = t, W = (ms) => pg.waitForTimeout(ms || 500), btn = (name, r) => (r || pg).getByRole('button', { name }).first();
  const foot = () => pg.locator('[data-flfoot]').last(), dlg = (name) => pg.getByRole('dialog', { name });
  const social = async () => { await pg.locator('[data-tour=tab-social]').click(); await W(900); };
  const order = () => pg.locator('[data-stop]').evaluateAll(a => a.map(x => x.querySelector('button').getAttribute('aria-label').replace(/^\d+\. /, '').split(/, |\. See/)[0]));
  return { W, btn, foot, dlg, social, order };
};

const making = async () => {
  const t = await open({ seed: `window.__db.notifications = []; window.__db.places[0].hours = ${HOURS};` }), { pg, check, db } = t, { W, btn, foot, dlg, social, order } = tools(t);
  await btn(/^Plan a day/).click(); await W(900);
  check('A1 Home offers “Plan a day”, and it opens in Social', await dlg('Plan a day').count() === 1 && /Social/.test(await pg.locator('nav [aria-current=page]').textContent()));
  await pg.getByLabel('Name, if you like').fill('Dempsey crawl'); await btn('Start planning').click(); await W(700);
  let d = await db(() => window.__db.day_plans[0]);
  check('A2 a Day starts as today, private to you, with its link off', d.day === T && d.name === 'Dempsey crawl' && !d.link_on && !d.link_full, d);
  check('A3 it says only you can see it', await btn('Only you can see this').count() === 1);
  await btn('Add places', foot()).click(); await W(700);
  for (const n of ['Burnt Ends', 'Din Tai Fung', 'Odette']) await pg.getByText(n, { exact: true }).first().click();
  await btn('Add 3 to the Day').click(); await W(700);
  check('A4 places are added in the order you ticked them', (await order()).join() === 'Burnt Ends,Din Tai Fung,Odette', await order());
  let s = await db(() => window.__db.day_stops);
  check('A5 what’s kept of a place has no score, review or spending', s.length === 3 && s.every(x => !['s', 'overall', 'note', 'again', 'spent', 'people', 'dish'].some(k => k in x.place)) && s[0].place_id === 'j1', s[0]);
  await t.shot('490-day');
  check('A6 it warns when a place is closed that day', await pg.getByText('Closed on Saturdays').count() === 1);
  await btn(/^1\. Burnt Ends/).click(); await W();
  await pg.getByLabel(/^Time/).fill('12:30'); await pg.getByLabel(/^Note/).fill('Booked for 4'); await pg.keyboard.press('Escape'); await W(700);
  s = await db(() => window.__db.day_stops);
  check('A7 a time and note are saved as the sheet closes', s[0].at_time === '12:30' && s[0].note === 'Booked for 4' && await pg.getByText('12:30 pm').count() === 1, s[0]);
  // order: by keyboard, then by dragging
  const h = pg.getByRole('button', { name: /^Move Odette/ }); await h.focus(); await pg.keyboard.press('ArrowUp'); await W();
  check('A8 the arrow keys move a place, and keep hold of it', (await order()).join() === 'Burnt Ends,Odette,Din Tai Fung' && /^Move Odette\. It’s 2 of 3/.test(await pg.evaluate(() => document.activeElement.getAttribute('aria-label'))), await order());
  const from = await pg.getByRole('button', { name: /^Move Burnt Ends/ }).boundingBox(), to = await pg.locator('[data-stop]').last().boundingBox();
  await pg.mouse.move(from.x + 15, from.y + 20); await pg.mouse.down(); await pg.mouse.move(from.x + 15, from.y + 90, { steps: 4 }); await pg.mouse.move(from.x + 15, to.y + to.height - 10, { steps: 6 }); await t.shot('491-drag'); await pg.mouse.up(); await W();
  check('A9 dragging moves it, and the order is saved', (await order()).join() === 'Odette,Din Tai Fung,Burnt Ends' && await db(() => window.__db.day_stops.slice().sort((a, b) => a.pos - b.pos).map(x => x.place.name).join()) === 'Odette,Din Tai Fung,Burnt Ends', await order());
  await btn(/^2\. Din Tai Fung/).click(); await W(); await btn('Take it off this Day').click(); await W();
  check('A10 a place comes off', (await order()).join() === 'Odette,Burnt Ends');
  await btn('Undo').click(); await W();
  check('A11 and Undo puts it back where it was', (await order()).join() === 'Odette,Din Tai Fung,Burnt Ends', await order());
  // sharing: nobody hears until someone is switched on
  check('A12 nobody is told about a Day that isn’t shared', (await db(() => window.__db.notifications.length)) === 0);
  await btn('Share').click(); await W(700); await t.shot('492-share');
  const sheet = dlg('Share this Day');
  check('A13 sharing says scores, reviews and spending are part of it', await sheet.getByText(/your scores, reviews and what you spent/).count() === 1);
  await pg.getByRole('switch', { name: 'Share my Days with Alex' }).click(); await W();
  let v = await db(() => window.__db.day_viewers[0]);
  check('A14 one switch per person: they can see, not add, from today on', v.viewer === 'f1' && v.active && v.can_add === false && v.since === T, v);
  await pg.getByRole('radio', { name: 'Can add places' }).click(); await W();
  check('A15 each person can be let add places', await db(() => window.__db.day_viewers[0].can_add) === true);
  await pg.keyboard.press('Escape'); await W();
  check('A16 the Day says who sees it', await btn('Alex can see this').count() === 1);
  await btn('Back').click(); await W(700);
  let n = await db(() => window.__db.notifications);
  check('A17 Alex is told once, as you leave the Day', n.length === 1 && n[0].recipient === 'f1' && n[0].kind === 'day_plan' && n[0].data.n === 3 && n[0].data.places.length === 3, n);
  check('A18 the notification has no scores, reviews or link in it', !/overall|spent|token|day\w*yyyy/.test(JSON.stringify(n[0].data)), n[0].data);
  check('A19 the Day is listed in Social, shared with Alex', await btn(/^Open Dempsey crawl, Today\. Shared with Alex\. 3 places/).count() === 1);
  await btn(/^Open Dempsey crawl/).click(); await W(); await btn('Back').click(); await W(700);
  check('A20 opening it again tells nobody twice', (await db(() => window.__db.notifications.length)) === 1);
  // kept to yourself
  await btn(/^Open Dempsey crawl/).click(); await W(); await btn('Share').click(); await W();
  await pg.getByRole('switch', { name: /^Keep this Day to myself/ }).click(); await W(); await pg.keyboard.press('Escape'); await W();
  check('A21 one Day can be kept to yourself', await db(() => window.__db.day_plans[0].private) === true && await btn('Only you can see this').count() === 1);
  // the link
  await btn('Share').click(); await W(); await pg.getByRole('switch', { name: /^Link on/ }).click(); await W(); await t.shot('493-link');
  d = await db(() => window.__db.day_plans[0]);
  check('A22 the link is switched on for this Day, with scores and spending left out', d.link_on && !d.link_full, d);
  await pg.getByRole('switch', { name: /^Show my scores/ }).click(); await W(); await pg.getByRole('switch', { name: /^Link on/ }).click(); await W();
  d = await db(() => window.__db.day_plans[0]);
  check('A23 switching the link off also takes the scores back off it', !d.link_on && !d.link_full, d);
  await pg.keyboard.press('Escape'); await W();
  // close, undo, close, plan again
  await btn('Close Day', foot()).click(); await W(700);
  check('A24 closing puts it under Closed', await btn('Closed (1)').count() === 1 && !!(await db(() => window.__db.day_plans[0].closed_at)));
  await btn('Undo').click(); await W(700);
  check('A25 Undo opens it again', !(await db(() => window.__db.day_plans[0].closed_at)) && await btn('Close Day', foot()).count() === 1);
  await btn('Close Day', foot()).click(); await W(700); await btn('Closed (1)').click(); await W(); await btn(/^Open Dempsey crawl/).click(); await W();
  await btn('Plan it again', foot()).click(); await W(); await pg.getByRole('radio', { name: 'Tomorrow' }).click(); await btn('Plan it').last().click().catch(() => {}); await dlg('Plan it again').getByRole('button', { name: 'Plan it', exact: true }).click().catch(() => {}); await W(900);
  const again = await db(() => ({ p: window.__db.day_plans.map(x => [x.day, x.name, !!x.closed_at]), s: window.__db.day_stops.filter(x => x.plan_id === window.__db.day_plans[1].id).sort((a, b) => a.pos - b.pos).map(x => [x.place.name, x.at_time, x.note]) }));
  check('A26 a closed Day can be planned again on another date, with its times and notes', again.p.length === 2 && again.p[1].join() === '2026-12-20,Dempsey crawl,false' && again.p[0][2] && again.s.length === 3 && again.s[2].join() === 'Burnt Ends,12:30,Booked for 4', again);
  check('A27 it warns when a time is outside opening hours', await pg.getByText(/^Not open at 12:30 pm/).count() === 1);
  // from a place's own page
  await pg.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.getAttribute('aria-label') === 'Back'); b.click(); }); await W(600);
  await pg.locator('[data-tour=tab-overview]').click(); await W(900);
  await pg.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /Candlenut/.test(x.textContent || '') && /Peranakan|Dempsey|Not scored/.test(x.textContent || '')); if (b) b.click(); }); await W(900);
  await btn(/^More/).click(); await W(); await pg.getByRole('menuitem', { name: 'Add to a Day' }).or(btn('Add to a Day')).first().click(); await W(700); await t.shot('494-add-to-day');
  await btn(/^Add to Dempsey crawl/).click(); await W(700);
  check('A28 a place’s own page adds it to a Day', await db(() => window.__db.day_stops.filter(x => x.plan_id === window.__db.day_plans[1].id).map(x => x.place.name).join()) === 'Odette,Din Tai Fung,Burnt Ends,Candlenut');
  await btn('See it').click(); await W(900);
  check('A29 and offers to show the Day', (await order()).join() === 'Odette,Din Tai Fung,Burnt Ends,Candlenut', await order());
  await btn('More for this Day').click(); await W(); await btn('Delete this Day').click(); await W(300); await btn(/^Tap again to delete/).click(); await W(700);
  check('A30 a Day can be deleted, places and all', await db(() => window.__db.day_plans.length) === 1 && await db(() => window.__db.day_stops.every(x => x.plan_id === window.__db.day_plans[0].id)) && await db(() => window.__db.places.length) >= 5);
  check('A no errors', t.errs.length === 0, t.errs);
  await t.b.close();
};

// ── a friend's Day ──
const friend = async () => {
  const t = await open({ seed: alex(false) }), { pg, check, db } = t, { W, btn, foot, dlg, social, order } = tools(t);
  check('B1 a friend’s Day for today leads Home', await btn(/^Open Katong crawl, Today\. From Alex\. 3 places/).count() === 1);
  await btn(/^Open Katong crawl/).click(); await W(900); await t.shot('495-friend');
  check('B2 it opens in order, with times and notes, and their score', (await order()).join() === 'Birds of Paradise,Burnt Ends,328 Katong Laksa' && await pg.getByText('Meet outside').count() === 1 && await pg.getByLabel('Scored 8.2 out of 10').count() === 1, await order());
  check('B3 it says which ones you have', await pg.getByText('You have this already').count() === 1);
  check('B4 you can’t change it: no handles, no Share, no Add places', await pg.getByRole('button', { name: /^Move / }).count() === 0 && await btn('Share').count() === 0 && await btn('Add places').count() === 0);
  await btn(/^1\. Birds of Paradise/).click(); await W();
  const sh = dlg('Birds of Paradise'), tx = await sh.textContent(); await t.shot('496-friend-place');
  check('B5 a place shows their review, what to order and what they spent', /Alex’s review/.test(tx) && /White chrysanthemum/.test(tx) && /Go before the queue/.test(tx) && /Spent 24\.00 for 2 · 12\.00 each/.test(tx), tx);
  await pg.keyboard.press('Escape'); await W();
  check('B6 an address that isn’t a web address is never a link or a photo', !(await pg.content()).includes('javascript:alert'));
  // add to lists
  await btn('Add to list?', foot()).click(); await W(700); await t.shot('497-keep');
  const k = dlg('Add to list?');
  check('B7 it asks which places, and where: yours, your lists, shared lists or a new one', await k.getByRole('checkbox').count() === 3 + 1 + 1 + 4 && await k.getByLabel('A new list').count() === 1, await k.getByRole('checkbox').count());
  await k.getByRole('checkbox', { name: /^Date spots/ }).click(); await k.getByRole('checkbox', { name: /^Date nights/ }).click(); await k.getByLabel('A new list').fill('Katong'); await W(200);
  await btn('Add 3 places').click(); await W(1500); await t.shot('498-kept');
  const r = await db(() => { const db = window.__db, by = (n) => db.places.filter(p => p.owner === 'me' && p.name === n); return { bop: by('Birds of Paradise'), lak: by('328 Katong Laksa'), be: by('Burnt Ends'),
    ds: db.personal_list_places.filter(x => x.list_id === 'L1').length, kat: (db.personal_lists.find(l => l.name === 'Katong') || {}).id, t2: db.shared_places.filter(p => p.table_id === 't2').map(p => p.name), copies: window.__copies || [], lp: db.personal_list_places }; });
  check('B8 the places are copied to your wishlist, without their score, note or spending', r.bop.length === 1 && r.bop[0].status === 'want' && r.bop[0].overall == null && !r.bop[0].note && !r.bop[0].dish && r.bop[0].spent == null && r.lak.length === 1, r.bop);
  check('B9 a place you had already isn’t doubled or changed', r.be.length === 1 && r.be[0].status === 'reviewed' && r.be[0].id === 'j1', r.be);
  check('B10 they’re on the lists you ticked, and the new one', r.ds === 4 && r.kat && r.lp.filter(x => x.list_id === r.kat).length === 3, r);
  check('B11 and on the shared list', ['Birds of Paradise', 'Burnt Ends', '328 Katong Laksa'].every(n => r.t2.includes(n)), r.t2);
  check('B12 it says what happened', /2 places added to your wishlist\. You had the other one already\./.test(await dlg('Added').textContent()) && /Date spots and Katong/.test(await dlg('Added').textContent()), await dlg('Added').textContent());
  // closing, for you only
  await btn('Close the Day').click(); await W(800);
  const c = await db(() => ({ mine: window.__db.day_closed, at: window.__db.day_plans[0].closed_at, had: window.__db.places.filter(p => p.owner === 'me').length }));
  check('B13 Close puts it away for you and not for Alex', c.mine.length === 1 && c.mine[0].user_id === 'me' && c.at == null, c);
  await social();
  check('B14 it’s under Closed in Social, and the places you saved stay', await btn('Closed (1)').count() === 1 && await btn(/^Open Katong crawl/).isVisible().catch(() => false) === false && c.had >= 7, c.had);
  await btn('Closed (1)').click(); await W(); await btn(/^Open Katong crawl/).click(); await W(); await btn('Open it again', foot()).click(); await W();
  check('B15 and can be opened again', await db(() => window.__db.day_closed.length) === 0 && await btn('Close', foot()).count() === 1);
  // Alex switches Sam off
  await db(() => { window.__db.day_viewers[0].active = false; }); await btn('Back').click(); await W(); await pg.locator('[data-tour=tab-overview]').click(); await W(500); await social();
  check('B16 when Alex stops sharing, the Day is gone and your places stay', await btn(/^Open Katong crawl/).count() === 0 && await db(() => window.__db.places.some(p => p.owner === 'me' && p.name === 'Birds of Paradise')));
  check('B no errors', t.errs.length === 0, t.errs);
  await t.b.close();
};
const adding = async () => {
  const t = await open({ seed: alex(true, "db.notifications = [{ id: 'nd', recipient: 'me', sender: 'f1', kind: 'day_plan', read_at: null, answer: null, created_at: '2026-12-19T06:00:00Z', data: { by: 'Alex', plan_id: 'd1', day: '2026-12-19', name: 'Katong crawl', n: 3, places: ['Birds of Paradise', 'Burnt Ends', '328 Katong Laksa'], can_add: true } }];") }), { pg, check, db } = t, { W, btn, foot, dlg, social, order } = tools(t);
  await pg.locator('[role=status]').filter({ hasText: 'Alex planned' }).getByRole('button').first().click(); await W(700); // the banner for a new one
  check('C1 the notification says who planned what', await pg.getByText('Alex planned “Katong crawl”').count() > 0 && await pg.getByText(/Birds of Paradise, Burnt Ends, 328 Katong Laksa\. You can add places too\./).count() > 0);
  await btn('See the Day').click(); await W(900);
  check('C2 and opens the Day', (await order()).length === 3, await order());
  await btn('Add places').click(); await W(700); await pg.getByText('Odette', { exact: true }).first().click(); await btn('Add 1 to the Day').click(); await W(700);
  const s = await db(() => window.__db.day_stops[3]);
  check('C3 someone who can add, adds a place as themselves', s && s.added_by === 'me' && s.plan_id === 'd1' && s.place.name === 'Odette' && await pg.getByText('You added this').count() === 1, s);
  await btn(/^4\. Odette/).click(); await W(); check('C4 their own place has a time and note to fill in', await pg.getByLabel(/^Time/).count() === 1); await pg.keyboard.press('Escape'); await W();
  await btn(/^2\. Burnt Ends/).click(); await W(); check('C5 the owner’s doesn’t', await pg.getByLabel(/^Time/).count() === 0 && await btn('Take it off this Day').count() === 0); await pg.keyboard.press('Escape'); await W();
  await btn('Back').click(); await W(700);
  const n = await db(() => window.__db.notifications.filter(x => x.recipient === 'f1'));
  check('C6 Alex hears about it', n.length === 1 && n[0].kind === 'day_plan' && n[0].data.added === 1 && n[0].data.places.join() === 'Odette', n);
  check('C no errors', t.errs.length === 0, t.errs);
  await t.b.close();
};

// ── less usual: a new place, a save that fails, a Day that has passed, several at once ──
const edges = async () => {
  const mk = (id, day, name, x) => `{ id: '${id}', owner: 'me', day: '${day}', name: '${name}', private: false, closed_at: null, token: '${id}'.padEnd(64, 'z'), link_on: false, link_full: false, told: [], created_at: '${T}T01:00:00Z' }`;
  const t = await open({ seed: `window.__db.notifications = []; window.__db.day_plans = [${mk('p1', '2026-12-18', 'Yesterday out')}, ${mk('p2', '2026-12-24', 'Christmas Eve')}, ${mk('p3', T, 'Lunch run')}];
    window.__db.day_stops = [{ id: 'q1', plan_id: 'p1', added_by: 'me', pos: 1, at_time: null, note: null, place: { name: 'Odette' }, place_id: 'j5', shared_place_id: null }];` }), { pg, check, db } = t, { W, btn, foot, dlg, social, order } = tools(t);
  await social();
  const rows = await pg.getByRole('button', { name: /^Open (Lunch|Christmas|Yesterday)/ }).evaluateAll(a => a.filter(x => x.getClientRects().length && x.getBoundingClientRect().height > 0 && !x.closest('[inert],[aria-hidden=true]')).map(x => x.getAttribute('aria-label').split(',')[0]));
  check('F1 several Days, soonest first; one that has passed is under Closed by itself', rows[0] === 'Open Lunch run' && rows[1] === 'Open Christmas Eve' && await btn('Closed (1)').count() === 1, rows);
  await btn(/^Open Lunch run/).click(); await W(700); await btn('Add places', foot()).click(); await W(700);
  await btn('New place').click(); await W(900); await t.shot('4992-new-place');
  if (await btn('Enter it by hand instead').count()) { await btn('Enter it by hand instead').click(); await W(); }
  await pg.locator('[aria-label="Place name"]').fill('Keng Eng Kee'); await btn('Add to wishlist').click(); await W(1500);
  const n = await db(() => ({ p: window.__db.places.filter(x => x.name === 'Keng Eng Kee'), s: window.__db.day_stops.filter(x => x.plan_id === 'p3') }));
  check('F2 a place you don’t have yet can be added from the Day: it’s in your places and in the Day', n.p.length === 1 && n.p[0].status === 'want' && n.s.length === 1 && n.s[0].place_id === n.p[0].id && (await order()).join() === 'Keng Eng Kee', n);
  // a save that fails says so, and nothing is half done
  await btn('Add places', foot()).click(); await W(700); await pg.getByText('Odette', { exact: true }).first().click(); await db(() => { window.__failOnce = 'day_stops'; });
  await btn('Add 1 to the Day').click(); await W(700);
  check('F3 when a place can’t be saved it says so, with your choice still ticked', await btn('Add 1 to the Day').count() === 1 && /Try again|didn’t|Couldn’t/.test(await pg.locator('body').innerText()));
  await btn('Add 1 to the Day').click(); await W(700); check('F4 and trying again adds it once', (await order()).join() === 'Keng Eng Kee,Odette', await order());
  await btn('Add places', foot()).click(); await W(700); check('F5 the picker says what’s in the Day already', await pg.getByText('Already in this Day').count() >= 1); await btn('Done').click(); await W();
  await btn('More for this Day').click(); await W(300); await btn('Change the date or name').click(); await W(600); await pg.getByRole('radio', { name: 'Tomorrow' }).click(); await pg.getByLabel('Name, if you like').fill('Sunday run'); await btn('Save').click(); await W(700);
  check('F6 the date and name can change', await db(() => { const d = window.__db.day_plans.find(x => x.id === 'p3'); return d.day + d.name; }) === '2026-12-20Sunday run' && await pg.getByRole('heading', { name: 'Sunday run' }).count() === 1);
  await btn('Back').click(); await W(700); await btn('Closed (1)').click(); await W(); await btn(/^Open Yesterday out/).click(); await W(700);
  check('F7 a Day that has passed can be looked at and planned again, not opened again', await pg.getByText('This Day has passed.').count() === 1 && await btn('Plan it again', foot()).count() === 1 && await btn('Open it again', foot()).count() === 0 && await pg.getByRole('button', { name: /^Move / }).count() === 0);
  await btn('Back').click(); await W(600); await pg.locator('[data-tour=tab-social]').click(); await btn(/Friday Crew/).click(); await W(900);
  await btn('Select').click(); await W(300); await pg.getByText('Burnt Ends', { exact: true }).first().click(); await pg.getByText('Din Tai Fung', { exact: true }).first().click(); await btn('Add to…').click(); await W(700); await btn('Add to a Day').click(); await W(700); await btn(/^Add to Christmas Eve/).click(); await W(900);
  check('F8 several places from a shared list go into a Day together', await db(() => window.__db.day_stops.filter(x => x.plan_id === 'p2').map(x => x.shared_place_id).sort().join()) === 'sp1,sp4', await db(() => window.__db.day_stops.filter(x => x.plan_id === 'p2')));
  check('F no errors', t.errs.length === 0, t.errs);
  await t.b.close();
};

// ── a poor connection, and keeping what's yours yours ──
// Sam's own Day for today, shared with Alex, who has added a place with a note
const own = `(() => { const db = window.__db; db.notifications = [];
  db.day_plans = [{ id: 'o1', owner: 'me', day: '${T}', name: 'Lunch run', private: false, closed_at: null, token: 'o'.repeat(64), link_on: true, link_full: false, told: [], created_at: '${T}T01:00:00Z' }];
  const st = (id, pos, name, x) => ({ id, plan_id: 'o1', added_by: 'me', pos, at_time: null, note: null, place: { name }, place_id: null, shared_place_id: null, ...x });
  db.day_stops = [st('o11', 1, 'Burnt Ends', { place_id: 'j1' }), st('o12', 2, 'Odette', { place_id: 'j5' }), st('o13', 3, 'Kok Sen', { added_by: 'f1', note: 'My treat' })];
  db.day_viewers = [{ owner: 'me', viewer: 'f1', active: true, can_add: true, since: '2026-12-01', told: true }]; })();`;
const offline = async () => {
  const t = await open({ seed: own + "window.__failRead = 'shared_table_members';" }), { pg, check, db } = t, { W, btn, foot, dlg, social, order } = tools(t);
  const down = (x) => pg.evaluate((v) => { window.__down = v; }, x), pos = () => db(() => window.__db.day_stops.filter(x => x.plan_id === 'o1').sort((a, b) => a.pos - b.pos).map(x => x.place.name).join());
  await social(); await btn(/^Open Lunch run/).click(); await W(700);
  check('G1 when your people can’t be looked up, it still says who sees the Day', await btn(/^Alex can see this/).count() === 1 && await btn('Only you can see this').count() === 0);
  await btn('Share').click(); await W(700);
  check('G2 and Share says it couldn’t load them, not that there’s nobody', await dlg('Share this Day').getByText(/Couldn’t load your people\. Check your connection\. Alex still sees your Days\./).count() === 1 && await pg.getByRole('switch', { name: /^Keep this Day to myself/ }).count() === 1);
  await db(() => { window.__failRead = null; }); await btn('Try again').click(); await W(); check('G3 trying again brings the switch back', await pg.getByRole('switch', { name: 'Share my Days with Alex' }).getAttribute('aria-checked') === 'true'); await pg.keyboard.press('Escape'); await W();
  // a note typed with no signal
  await btn(/^1\. Burnt Ends/).click(); await W(); await down(true); await pg.getByLabel(/^Note/).fill('Ask for the counter'); await pg.getByLabel(/^Time/).focus(); await W();
  check('G4 a note that doesn’t save says so, and stays in the box', await pg.getByText(/That didn’t save/).count() >= 1 && await pg.getByLabel(/^Note/).inputValue() === 'Ask for the counter' && await db(() => window.__db.day_stops[0].note) == null);
  await down(false); await pg.keyboard.press('Escape'); await W(700); check('G5 back online, closing the sheet saves it', await db(() => window.__db.day_stops[0].note) === 'Ask for the counter');
  // order
  const h = pg.getByRole('button', { name: /^Move Burnt Ends/ }); await down(true); await h.focus(); await pg.keyboard.press('ArrowDown'); await W(120); await pg.getByRole('button', { name: /^Move Burnt Ends/ }).focus(); await pg.keyboard.press('ArrowDown'); await W();
  check('G6 moves that can’t be saved go back to the order that is', (await order()).join() === 'Burnt Ends,Odette,Kok Sen' && await pos() === 'Burnt Ends,Odette,Kok Sen', await order()); await down(false);
  await db(() => { window.__delay = 150; }); await pg.getByRole('button', { name: /^Move Burnt Ends/ }).focus(); await pg.keyboard.press('ArrowDown'); await W(80); await pg.keyboard.press('ArrowDown'); await W(1500); await db(() => { window.__delay = 0; });
  check('G7 two quick moves on a slow connection: what you see is what’s saved', (await order()).join() === 'Odette,Kok Sen,Burnt Ends' && await pos() === (await order()).join(), [await order(), await pos()]);
  // too many at once: no empty Day left behind
  await pg.evaluate(() => flDayAdd(Array.from({ length: 41 }, (_, i) => ({ place: { name: 'Stall ' + i, address: i + ' Food St' } })), '41 selected')); await W(700); await btn('A new Day').click(); await W(300);
  await btn('Start the Day').click(); await W(700);
  check('G8 more than 40 places: it says so, and leaves no empty Day', await pg.getByText('A Day holds up to 40 places. You picked 41.').count() === 1 && await db(() => window.__db.day_plans.length) === 1); await pg.keyboard.press('Escape'); await W();
  await pg.evaluate(() => { window.__failOnce = 'day_stops'; flDayAdd([{ place: { name: 'Stall 1' } }], 'Stall 1'); }); await W(700); await btn('A new Day').click(); await W(300); await btn('Start the Day').click(); await W(700);
  check('G9 nor does one whose places didn’t save', await db(() => window.__db.day_plans.length) === 1);
  await pg.getByRole('switch', { name: /^Keep this Day to myself/ }).click(); await btn('Start the Day').click(); await W(900);
  check('G10 a new Day can be kept to yourself from the start', await db(() => window.__db.day_plans.length === 2 && window.__db.day_plans[1].private === true && window.__db.day_stops.filter(x => x.plan_id === window.__db.day_plans[1].id).length === 1));
  check('G11 1 am on a Day is the night after it', await pg.evaluate(() => { const h = { periods: [{ open: { day: 6, hour: 18, minute: 0 }, close: { day: 0, hour: 2, minute: 0 } }] }; return [dayClash(h, '2026-12-19', '01:00'), dayClash(h, '2026-12-19', '17:00'), dayClash(h, '2026-12-19', '19:00')].join(); }) === 'false,true,false');
  check('G no errors', t.errs.length === 0, t.errs);
  await t.b.close();
};
const yours = async () => {
  const t = await open({ seed: own }), { pg, check, db } = t, { W, btn, foot, dlg, social, order } = tools(t);
  await social(); await btn(/^Open Lunch run/).click(); await W(700);
  await btn(/^3\. Kok Sen/).click(); await W();
  check('H1 a friend’s note on your Day is theirs: you set the time, not their words', await pg.getByLabel(/^Time/).count() === 1 && await pg.getByLabel(/^Note/).count() === 0 && /Alex: My treat/.test(await dlg('Kok Sen').innerText())); await pg.keyboard.press('Escape'); await W();
  await btn('Back').click(); await W(800); const n1 = await db(() => window.__db.notifications.length);
  await btn(/^Open Lunch run/).click(); await W(600); await btn('Share').click(); await W(600); await pg.getByRole('switch', { name: /^Keep this Day to myself/ }).click(); await W();
  check('H2 kept to yourself, what Alex was sent about it goes too', n1 === 1 && await db(() => window.__db.notifications.length) === 0, n1);
  await btn('Make a new link').click(); await W(200); const k0 = await db(() => window.__db.day_plans[0].token); await btn(/^Tap again/).click(); await W(); const k1 = await db(() => window.__db.day_plans[0].token);
  check('H3 a new link stops the old one, after asking', k0 === 'o'.repeat(64) && /^[0-9a-f]{64}$/.test(k1), [k0, k1]); await pg.keyboard.press('Escape'); await W();
  await btn('More for this Day').click(); await W(300); await btn('Plan it again on another date').click(); await W(600); await pg.getByRole('radio', { name: 'Tomorrow' }).click(); await btn('Plan it').last().click().catch(() => {}); await W(900);
  const c = await db(() => ({ s: window.__db.day_stops.filter(x => x.plan_id !== 'o1').map(x => [x.place.name, x.note, x.added_by].join('|')), n: window.__db.notifications.length }));
  check('H4 planned again, a friend’s note keeps their name on it', c.s.includes('Kok Sen|Alex: My treat|me'), c); check('H5 and friends aren’t told the moment it’s made', c.n === 0, c.n);
  check('H no errors', t.errs.length === 0, t.errs);
  await t.b.close();
  // a friend's Day that goes away, and a list made once
  const u = await open({ seed: alex(false) }), x = tools(u);
  await x.btn(/^Open Katong crawl/).click(); await x.W(800); await x.btn('Add to list?', x.foot()).click(); await x.W(600); const kp = x.dlg('Add to list?');
  await kp.getByLabel('A new list').fill('Katong'); await kp.getByRole('checkbox', { name: /^Date nights/ }).click(); await u.db(() => { window.__failOnce = 'shared_places'; }); await x.btn('Add 3 places').click(); await x.W(1300);
  u.check('H6 a copy that stops part-way says so', await u.pg.getByText(/Not everything was added/).count() === 1); await x.btn('Add 3 places').click(); await x.W(1300);
  const r = await u.db(() => ({ l: window.__db.personal_lists.filter(l => l.name === 'Katong').length, t: window.__db.shared_places.filter(p => p.table_id === 't2').map(p => p.name).sort(), m: window.__db.places.filter(p => p.owner === 'me').map(p => p.name).sort() }));
  u.check('H7 trying again makes nothing twice', r.l === 1 && new Set(r.t).size === r.t.length && r.m.filter(k => k === 'Birds of Paradise').length === 1, r); await x.btn('Done').click(); await x.W();
  await u.db(() => { window.__db.day_viewers[0].active = false; }); await u.pg.evaluate(() => window.dispatchEvent(new Event('fl-fresh'))); await x.W(2600);
  u.check('H8 a Day that’s no longer shared while you look at it says so', await u.pg.getByText('This Day isn’t here').count() === 1);
  await u.pg.goBack(); await x.W(700); u.check('H9 and the phone’s Back leaves it', await u.pg.getByRole('heading', { name: 'Social', exact: true }).count() === 1);
  u.check('H no errors (friend)', u.errs.length === 0, u.errs);
  await u.b.close();
};

// ── before the SQL has run ──
const without = async () => {
  const t = await open({ seed: 'window.__noDays = true; window.__db.notifications = [];' }), { pg, check } = t, { W, btn, social } = tools(t);
  check('E1 before the SQL has run, Home doesn’t offer it', await pg.getByText('Plan my day').count() === 0);
  await social();
  check('E2 Social says what to run, and the rest of it works', await pg.getByText(/run supabase\/day_plans\.sql/).count() === 1 && await btn(/^Friday Crew|Friday Crew/).count() === 1);
  await pg.locator('[data-tour=tab-overview]').click(); await W(700);
  await pg.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /Candlenut/.test(x.textContent || '')); if (b) b.click(); }); await W(900); await btn(/^More/).click(); await W();
  check('E3 and places don’t offer “Add to a Day”', await pg.getByText('Add to a Day').count() === 0);
  check('E no errors', t.errs.length === 0, t.errs);
  await t.b.close();
};

// ── a Day's link ──
const token = 'b'.repeat(64);
const link = (extra) => alex(false, `db.day_viewers = []; Object.assign(db.day_plans[0], { token: '${token}', link_on: true ${extra || ''} });`);
const signedOut = "const c0 = window.supabase.createClient; window.supabase = { createClient: () => { const c = c0(); return window.__in ? c : { ...c, auth: { ...c.auth, getSession: async () => ({ data: { session: null } }), getUser: async () => ({ data: { user: null } }) } }; } };";
const linked = async () => {
  const t = await open({ seed: link(), pre: signedOut }), { pg, check, db } = t, { W, btn } = tools(t);
  await pg.goto('http://app.test/d/' + token); await W(1200); await t.shot('499-link');
  const tx = await pg.locator('body').textContent();
  check('L1 the link opens without signing in: places, times and notes', /Katong crawl/.test(tx) && /From Alex/.test(tx) && /Birds of Paradise/.test(tx) && /Meet outside/.test(tx) && /3 pm/.test(tx), tx.slice(0, 300));
  await btn(/^1\. Birds of Paradise/).click(); await W();
  check('L2 with no scores, reviews or spending', !/8\.2|review|Spent|chrysanthemum|queue/.test(await pg.locator('body').innerText()), await pg.locator('body').innerText());
  check('L3 and somewhere to go: directions', await pg.getByRole('button', { name: /^Directions to Birds/ }).count() >= 1);
  await pg.keyboard.press('Escape'); await W();
  await btn('Save these places').click(); await W(800);
  check('L4 saving them asks you to sign in, and says why', await pg.getByText('Sign in, and the Day opens so you can save its places.').count() === 1 && await pg.evaluate(() => localStorage.getItem('st7-pending-day')) === token);
  check('L no errors', t.errs.length === 0, t.errs);
  await t.b.close();
  // signed in
  const u = await open({ seed: link(', link_full: true') }), x = tools(u);
  await u.pg.goto('http://app.test/d/' + token); await x.W(1800); await u.shot('4991-link-in');
  check('L5 signed in, the link opens in the app', (await x.order()).length === 3 && new URL(u.pg.url()).pathname === '/', u.pg.url());
  check('L6 with scores when Alex switched those on for the link', await u.pg.getByLabel('Scored 8.2 out of 10').count() === 1);
  await x.btn('Add to list?', x.foot()).click(); await x.W(700); await x.btn('Add 3 places').click(); await x.W(1500);
  check('L7 and its places can be saved', await u.db(() => window.__db.places.filter(p => p.owner === 'me' && /Birds of Paradise|328 Katong/.test(p.name)).length) === 2);
  await x.btn('Done').click(); await x.W(); await x.btn('Close', x.foot()).click(); await x.W();
  check('L8 Close leaves you in Social', await u.pg.getByRole('heading', { name: 'Social', exact: true }).count() === 1);
  check('L no errors (signed in)', u.errs.length === 0, u.errs);
  await u.b.close();
  const v = await open({ seed: link(', link_on: false'), pre: signedOut }), y = tools(v);
  await v.pg.goto('http://app.test/d/' + token); await y.W(1200);
  check('L9 a link that’s off says so', await v.pg.getByText('This link is off').count() === 1 && !/Katong/.test(await v.pg.locator('body').textContent()));
  await v.b.close();
};
// node tests/e2e/49-plan-my-day.cjs friend: just that part
const parts = { making, friend, adding, edges, offline, yours, without, linked }, only = process.argv[2];
(async () => { for (const r of await Promise.allSettled(Object.keys(parts).filter(k => !only || k === only).map(k => parts[k]()))) if (r.status === 'rejected') { process.exitCode = 1; console.log('FAIL crashed: ' + r.reason.stack.slice(0, 600)); } process.exit(); })();
