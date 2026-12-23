const { open } = require('./lib.cjs');
// Shared with you: every goal set someone shares, to open, tick and copy into yours. The Daily
// summary (yours, and a friend's who shows places) ends with where the food was eaten: one line
// per place, opening its card, which can go on your wishlist. And choosing what you share.
const seed = `(() => {
  const db = window.__db;
  const d = new Date(), T = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const e = (id, owner, name, x) => ({ id, owner, day: T, slot: 'lunch', name, qty: 1, base: { kcal: 300 }, n: { kcal: 300 }, photos: [], created_at: T + 'T1' + id.length + ':00:00Z', ...x });
  db.places.push({ id: 'fp1', owner: 'f1', name: 'Hill Street Tai Hwa', cuisine: 'Hawker', hood: 'Lavender', address: '466 Crawford Ln', website: 'https://taihwa.com.sg', status: 'reviewed', price: 1, note: 'SECRET NOTE', photos: [], tags: [], meal: [], occasion: [] },
    { id: 'fp2', owner: 'f1', name: 'Odette', cuisine: 'French', hood: 'Civic District', address: '', website: 'javascript:alert(1)', status: 'visited', price: 4, photos: [], tags: [], meal: [], occasion: [] });
  db.intake_entries = [
    e('m1', 'me', 'Xiao long bao', { place_id: 'j4' }), e('m2', 'me', 'Fried rice', { place_id: 'j4', slot: 'dinner' }), e('m3', 'me', 'Banana'),
    e('m4', 'me', 'Satay', { shared_place_id: 'sp2', place_name: 'Lau Pa Sat' }), e('m5', 'me', 'Otah', { place_name: 'lau pa sat' }),
    e('f1', 'f1', 'Bak chor mee', { place_id: 'fp1' }), e('f2', 'f1', 'Fishball soup', { place_id: 'fp1', slot: 'dinner' }), e('f3', 'f1', 'Foie gras', { place_id: 'fp2' }), e('f4', 'f1', 'Apple'),
  ];
  const g = (o) => Object.fromEntries(Object.entries(o).map(([k, [goal, type]]) => [k, { goal, type }]));
  const basics = { name: 'Basics', main: 'kcal', keys: ['protein', 'sodium'], goals: g({ kcal: [1800, 'max'], protein: [60, 'min'], sodium: [2000, 'max'] }) };
  const bones = { name: 'Strong bones', main: 'calcium', keys: ['vitd'], goals: g({ calcium: [1200, 'min'], vitd: [20, 'min'] }) };
  db.intake_viewers = [{ owner: 'f1', viewer: 'me', from_day: null, active: true, summary: true, goal: true, places: true, until_day: null, goal_until: null, goals: { ...basics, use: 'a', sets: [{ id: 'a', icon: 'leaf', ...basics }, { id: 'b', icon: 'bone', ...bones }] }, created_at: '2026-01-01' }];
  db.shared_goal_sets = [{ owner: 'f1', set_id: 'c', name: 'Muscle', data: { v: 1, name: 'Muscle', main: 'protein', icon: 'egg', show: [], items: [{ k: 'protein', type: 'min', perKg: 1.6 }] }, updated_at: '2026-01-01' }];
  const it = (k, goal, type) => ({ k, goal, type });
  db.intake_settings = [{ owner: 'me', settings: { setup: true, activeSet: 's1', sets: [
    { id: 's1', name: 'Mine', icon: 'leaf', main: 'kcal', show: ['protein'], items: [it('kcal', 2000, 'target'), it('protein', 90, 'min')] },
    { id: 's2', name: 'Low salt', icon: 'leaf', main: 'sodium', show: [], items: [it('sodium', 1500, 'max')] }] } }];
})();`;
const toFriend = async (pg, W) => {
  await pg.locator('[data-tour=tab-intake]').click(); await W(1200); await pg.meals();
  const social = pg.getByRole('region', { name: 'Social' });
  await social.getByRole('button', { name: /^Social:/ }).click(); await W();
  const wy = social.getByRole('button', { name: /^Shared with You/ }); if (await wy.getAttribute('aria-expanded') !== 'true') { await wy.click(); await W(); }
  await social.getByRole('listitem', { name: 'Open what Alex shares with you' }).click(); await W(1000);
};
const goals = async () => {
  const t = await open({ seed }); const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 500);
  const mine = () => db(() => __db.intake_settings.find(x => x.owner === 'me').settings);
  await toFriend(pg, W);
  await pg.getByRole('tab', { name: 'Alex’s nutrition goals' }).click(); await W();
  const head = (n) => pg.getByRole('button', { name: new RegExp('^“' + n + '”, ') });
  check('A1 every goal set shared: the one in use, the other picked one, and one shared with friends', await head('Basics').count() === 1 && await head('Strong bones').count() === 1 && await head('Muscle').count() === 1);
  check('A2 the first is open, the rest closed', await head('Basics').getAttribute('aria-expanded') === 'true' && await head('Strong bones').getAttribute('aria-expanded') === 'false' && await pg.getByRole('checkbox', { name: /^Calcium/ }).count() === 0);
  await head('Strong bones').click(); await W();
  check('A3 expand one: its goals', await pg.getByRole('checkbox', { name: 'Calcium at least 1,200 mg' }).count() === 1);
  await head('Strong bones').click(); await W(700);
  check('A4 minimise it again', await pg.getByRole('checkbox', { name: /^Calcium/ }).count() === 0);
  await pg.getByRole('button', { name: 'Expand all' }).click(); await W();
  check('A5 expand all, then minimise all is offered', await pg.getByRole('checkbox', { name: /^Calcium/ }).count() === 1 && await pg.getByRole('button', { name: 'Minimise all' }).count() === 1);
  await t.shot('260-friend-goals');
  // copy a whole set, as a new one
  await pg.getByRole('checkbox', { name: 'Select all of “Strong bones”' }).click(); await W(200);
  await pg.getByRole('button', { name: 'Copy 2 goals to mine' }).click(); await W();
  await t.shot('261-copy-to');
  await pg.getByRole('dialog', { name: 'Copy to your goals' }).getByRole('button', { name: /^As a new goal set/ }).click(); await W();
  let st = await mine(); const nw = st.sets[2];
  check('A6 copied as a new set, with its amounts; the one I use stays', st.sets.length === 3 && nw.name === 'Strong bones' && nw.main === 'calcium' && nw.items.map(i => i.k + i.type + i.goal).join() === 'calciummin1200,vitdmin20' && st.activeSet === 's1', nw);
  check('A6b it says so where you can see it', await pg.getByRole('status').filter({ hasText: 'Copied “Strong bones”' }).evaluate(el => { const r = el.getBoundingClientRect(); return r.top > 0 && r.bottom <= innerHeight; }));
  await pg.getByRole('button', { name: 'Use it now' }).click(); await W();
  check('A7 “Use it now” switches to it', (await mine()).activeSet === nw.id);
  // copy single goals into one of mine
  await pg.getByRole('checkbox', { name: 'Protein at least 60 g' }).click(); await pg.getByRole('checkbox', { name: 'Sodium at most 2,000 mg' }).click(); await W(200);
  check('A8 a set with some picked says so', await pg.getByRole('checkbox', { name: 'Select all of “Basics”' }).getAttribute('aria-checked') === 'mixed');
  await pg.getByRole('button', { name: 'Copy 2 goals to mine' }).click(); await W();
  const into = pg.getByRole('button', { name: /^Mine/ });
  check('A9 it warns that one of mine is replaced', /Replaces 1 goal you already have there/.test(await into.innerText()));
  await into.click(); await W();
  st = await mine();
  check('A10 only the picked goals went in; the rest of my set is kept', st.sets[0].items.map(i => i.k + i.goal).join() === 'kcal2000,protein60,sodium2000', st.sets[0].items);
  // a goal by weight keeps "per kg"; five sets is the limit
  await pg.getByRole('button', { name: 'Select all' }).click(); await W(200);
  await pg.getByRole('button', { name: /^Copy 6 goals/ }).click(); await W();
  check('A11 no room for three more: it says so', await pg.getByRole('button', { name: /^As 3 new goal sets/ }).isDisabled() && /You can keep 5 sets and have 3/.test(await pg.locator('body').innerText()));
  await pg.mouse.click(200, 20); await W(); await pg.getByRole('button', { name: 'Clear all' }).click(); await W(200);
  await pg.getByRole('checkbox', { name: 'Select all of “Muscle”' }).click(); await W(200);
  await pg.getByRole('button', { name: 'Copy 1 goal to mine' }).click(); await W(); await pg.getByRole('button', { name: /^As a new goal set/ }).click(); await W();
  st = await mine();
  check('A12 a goal by body weight is copied by weight, so it uses mine', st.sets[3].name === 'Muscle' && st.sets[3].items[0].perKg === 1.6, st.sets[3]);
  check('no app errors (goals)', !t.errs.length, t.errs); await t.b.close();
};
const spots = async () => {
  const t = await open({ seed }); const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 500);
  const places = pg.getByRole('group', { name: 'Places' }), rows = () => places.getByRole('button').evaluateAll(bs => bs.map(b => b.getAttribute('aria-label')));
  // mine
  await pg.locator('[data-tour=tab-intake]').click(); await W(1200); await pg.meals();
  const sum = pg.getByRole('button', { name: /^Daily Summary for/ }); await sum.click(); await W(800);
  check('B1 my summary ends with where I ate: foods, then the place, each place once', JSON.stringify(await rows()) === JSON.stringify(['Xiao long bao, Fried rice: open Din Tai Fung', 'Satay, Otah: open Lau Pa Sat']), await rows());
  check('B2 …after the goals', await places.evaluate(el => { const g = [...document.querySelectorAll('span')].find(x => /^Other goals · /.test(x.textContent)); return g.getBoundingClientRect().bottom <= el.getBoundingClientRect().top; }));
  await places.scrollIntoViewIfNeeded(); await t.shot('262-my-places');
  await places.getByRole('button', { name: /open Din Tai Fung/ }).click(); await W();
  let card = pg.getByRole('dialog', { name: 'Din Tai Fung' });
  check('B3 one I’ve been to: its details, and my journal instead of the wishlist', /290 Orchard Rd/.test(await card.innerText()) && /You’ve been here/.test(await card.innerText()) && await card.getByRole('button', { name: 'Open in my journal' }).count() === 1 && await card.getByRole('button', { name: 'Add to wishlist' }).count() === 0);
  await pg.mouse.click(200, 20); await W();
  await places.getByRole('button', { name: /open Lau Pa Sat/ }).click(); await W();
  card = pg.getByRole('dialog', { name: 'Lau Pa Sat' });
  check('B4 one only on a shared list: details from the list', /18 Raffles Quay/.test(await card.innerText()) && /Hawker · CBD/.test(await card.innerText()), await card.innerText());
  await card.getByRole('button', { name: 'Add to wishlist' }).click(); await W(800);
  const lp = await db(() => ({ p: __db.places.filter(p => p.owner === 'me' && p.name === 'Lau Pa Sat'), l: __db.place_links }));
  check('B5 added to my wishlist, linked to the list’s place', lp.p.length === 1 && lp.p[0].status === 'want' && lp.p[0].address === '18 Raffles Quay' && lp.l.some(x => x.place_id === lp.p[0].id && x.shared_place_id === 'sp2'), lp);
  await pg.mouse.click(200, 20); await W();
  // a friend's
  await toFriend(pg, W);
  await pg.getByRole('button', { name: /: main goal/ }).first().click(); await W(700);
  check('B6 a friend’s summary: where they ate, each place once', JSON.stringify(await rows()) === JSON.stringify(['Bak chor mee, Fishball soup: open Hill Street Tai Hwa', 'Foie gras: open Odette']) && /Where Alex ate/i.test(await places.innerText()), await rows());
  await places.getByRole('button', { name: /Tai Hwa/ }).click(); await W();
  card = pg.getByRole('dialog', { name: 'Hill Street Tai Hwa' });
  let txt = await card.innerText();
  check('B7 its card: cuisine, area, address, website, what they had; never their note', /Hawker · Lavender/.test(txt) && /466 Crawford Ln/.test(txt) && /taihwa\.com\.sg/.test(txt) && /Alex had\s*Bak chor mee, Fishball soup/.test(txt) && !/SECRET/.test(await pg.content()), txt);
  await t.shot('263-place-card');
  await card.getByRole('button', { name: 'Add to wishlist' }).click(); await W(800);
  const w = await db(() => __db.places.filter(p => p.owner === 'me' && p.name === 'Hill Street Tai Hwa'));
  check('B8 Add to wishlist adds it to my journal, once, without their note', w.length === 1 && w[0].status === 'want' && w[0].cuisine === 'Hawker' && !w[0].note && !w[0].s && /Added to your wishlist/.test(await card.innerText()) && await card.getByRole('button', { name: 'Add to wishlist' }).count() === 0, w);
  await pg.mouse.click(200, 20); await W();
  await places.getByRole('button', { name: /Odette/ }).click(); await W();
  card = pg.getByRole('dialog', { name: 'Odette' });
  check('B9 one already on my wishlist says so; an unsafe link isn’t shown', /On your wishlist/.test(await card.innerText()) && await card.locator('a[href^="javascript"]').count() === 0);
  await card.getByRole('button', { name: 'Open in my journal' }).click(); await W(1000);
  check('B10 …and opens my own page for it', /On your wishlist/.test(await pg.locator('body').innerText()) && await pg.getByRole('button', { name: /I went\. Log the visit/ }).count() === 1);
  check('no app errors (places)', !t.errs.length, t.errs); await t.b.close();
};
const sharing = async () => {
  const t = await open({ seed }); const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 500);
  const v = () => db(() => __db.intake_viewers.find(x => x.owner === 'me'));
  await pg.locator('[data-tour=tab-intake]').click(); await W(1200); await pg.meals();
  const social = pg.getByRole('region', { name: 'Social' });
  const share = async (what) => { await social.getByRole('button', { name: /^Share: / }).click(); await W(700); await pg.getByRole('radio', { name: what }).click(); await W(200); await pg.getByRole('radio', { name: /^Alex/ }).click(); await W(300); };
  await social.getByRole('button', { name: /^Social:/ }).click(); await W();
  await share('My nutrition goals');
  check('C1 sharing my goals: choose which; the one in use always goes', await pg.getByRole('checkbox', { name: 'Mine, in use, always shared' }).isDisabled() && await pg.getByRole('checkbox', { name: 'Low salt' }).getAttribute('aria-checked') === 'true');
  await pg.getByRole('button', { name: 'Share my nutrition goals' }).click(); await W(800);
  let x = await v();
  check('C2 both sets go, with amounts only', x.goals.use === 's1' && x.goals.sets.map(s => s.name).join() === 'Mine,Low salt' && x.goals.sets[1].goals.sodium.goal === 1500 && !/perKg/.test(JSON.stringify(x.goals)), x.goals);
  await pg.getByRole('button', { name: 'Done' }).click(); await W();
  await share('Daily summary');
  check('C3 sharing my summary: Show places, on, saying what they see', await pg.getByRole('switch', { name: 'Show places' }).getAttribute('aria-checked') === 'true' && /Never your scores or notes/.test(await pg.locator('body').innerText()));
  await pg.getByRole('button', { name: 'Share my daily summary' }).click(); await W(800);
  x = await v();
  check('C4 places shared, and the goal sets I picked stay', x.places === true && x.summary && x.goal && x.goals.sets.length === 2, x);
  await pg.getByRole('button', { name: 'See and change what you share, or make a link' }).click(); await W(800);
  await t.shot('264-sharing');
  await pg.getByRole('switch', { name: 'Show places' }).click(); await W();
  await pg.getByRole('checkbox', { name: 'Low salt' }).click(); await W();
  x = await v();
  check('C5 later: turn places off, and stop sharing one of the sets', x.places === false && x.goals.sets.map(s => s.id).join() === 's1', x);
  check('no app errors (sharing)', !t.errs.length, t.errs); await t.b.close();
  // before summary_places.sql
  const t2 = await open({ seed, pre: 'window.__noSummaryPlaces = true;' }); const p2 = t2.pg; const W2 = (ms) => p2.waitForTimeout(ms || 500);
  await toFriend(p2, W2); await p2.getByRole('button', { name: /: main goal/ }).first().click(); await W2(700);
  t2.check('C6 before the SQL: the summary as it was, no places', await p2.getByRole('group', { name: 'Places' }).count() === 0 && /Bak chor mee/.test(await p2.locator('body').innerText()));
  await p2.getByRole('button', { name: 'Back to Intake' }).click(); await W2();
  await p2.getByRole('button', { name: /^Share: / }).click(); await W2(700); await p2.getByRole('radio', { name: 'Daily summary' }).click(); await W2(200); await p2.getByRole('radio', { name: /^Alex/ }).click(); await W2(300);
  t2.check('C7 …and no places switch', await p2.getByRole('switch', { name: 'Show places' }).count() === 0);
  await p2.getByRole('button', { name: 'Share my daily summary' }).click(); await W2(800);
  t2.check('C8 …and sharing still works, without the new column', await t2.db(() => { const r = __db.intake_viewers.find(x => x.owner === 'me'); return !!r && !('places' in r); }));
  t2.check('no app errors (no SQL)', !t2.errs.length, t2.errs); await t2.b.close();
};
Promise.all([goals(), spots(), sharing()]).catch(e => { console.log(String(e.stack || e).slice(0, 900)); process.exit(1); });
