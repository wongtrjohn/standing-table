const { open } = require('./lib.cjs');
// Notifications: adding someone with an account to a visit pings them (once), with what they
// need to answer; a shared list's Invite can ping people you already share a list with. The
// person pinged sees a bell count, a banner for new ones, and an inbox: join a list in a tap, or
// open "Did you eat at … with …?", put their share of the food in their log, then Yes (the place
// goes under Visited with the food filled in and no score) or No. Without the SQL: no bell.
const T = '2026-12-19';
const tag = (id, place, extra) => `{ id: '${id}', recipient: 'me', sender: 'f1', kind: 'visit_tag', read_at: null, answer: null, created_at: '${T}T13:00:00Z',
  data: { by: 'Alex', day: '${T}', slot: 'dinner', place: ${place}, you: 2,
    people: [{ name: 'Alex', uid: 'f1' }, { name: 'Jamie', uid: null }, { name: 'Sam', uid: 'me' }],
    dishes: [{ name: 'Laksa', base: { kcal: 600, protein: 30 }, eaters: [0, 2] }, { name: 'Otah', base: { kcal: 120 }, eaters: [2] }, { name: 'Kueh', base: { kcal: 200 }, eaters: [1] }],
    s: { food: 8, value: 7, vibe: 8, service: 7 }, again: true, note: 'Great laksa', photos: [] ${extra || ''} } }`;
const seedB = `(() => {
  const db = window.__db;
  db.shared_tables.push({ id: 't5', name: 'Brunch club', code: 'BRUN', created_by: 'f1', created_at: '2026-05-01' });
  db.shared_table_members.push({ table_id: 't5', user_id: 'f1' });
  db.notifications = [
    ${tag('n1', "{ name: 'Shiok Kitchen', cuisine: 'Peranakan', hood: 'Katong', address: '1 East Coast Rd', price: 2 }")},
    ${tag('n2', "{ name: 'Burnt Ends', cuisine: 'BBQ', hood: 'Dempsey', address: '7 Dempsey Rd', price: 4 }")},
    { id: 'n3', recipient: 'me', sender: 'f1', kind: 'list_invite', read_at: null, answer: null, created_at: '${T}T12:00:00Z', data: { by: 'Alex', table_id: 't5', name: 'Brunch club', code: 'BRUN' } },
    { id: 'n4', recipient: 'me', sender: 'f1', kind: 'food_share', read_at: '${T}T12:00:00Z', answer: null, created_at: '${T}T11:00:00Z', data: { by: 'Alex', goals: true } },
  ];
})();`;
(async () => {
  // ── Sam adds Alex to a visit, and invites Alex to a list ──
  const t = await open({ seed: 'window.__db.notifications = [];' }); const { pg, check, db } = t;
  const W = (ms) => pg.waitForTimeout(ms || 600);
  await pg.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /Candlenut/.test(x.textContent || '') && /Peranakan|Dempsey/.test(x.textContent || '')); if (b) b.click(); }); await W(900);
  await t.newVisit();
  await pg.getByRole('radio', { name: 'Lunch' }).click(); await W(300);
  await pg.getByRole('button', { name: 'Add someone' }).click(); await W(800);
  await pg.getByRole('button', { name: 'Add Alex, on a list with you' }).click(); await W(300);
  await t.dish('Laksa'); await pg.getByRole('button', { name: /^Share all equally/ }).click(); await W(300);
  await t.save();
  let s = await db(() => ({ n: window.__db.notifications, v: window.__db.visits.filter(v => v.place_id === 'j2b').slice(-1)[0] }));
  const n0 = s.n[0];
  check('S1 saving the visit pings Alex (added from a shared list)', s.n.length === 1 && n0.recipient === 'f1' && n0.sender === 'me' && n0.kind === 'visit_tag', s.n);
  check('S2 the ping carries the place, the day, who came, the dishes and which one Alex is', n0 && n0.data.place.name === 'Candlenut' && n0.data.day === s.v.day && n0.data.people[n0.data.you].uid === 'f1' && n0.data.dishes[0].name === 'Laksa' && n0.data.dishes[0].eaters.includes(n0.data.you), n0 && n0.data);
  check('S2b it carries only what they may see: no note, scores by part, bill or place photos', n0 && Object.keys(n0.data).sort().join() === 'by,day,dishes,overall,people,place,slot,visit_id,you' || !['note', 's', 'spent', 'again', 'photos'].some(k => k in n0.data), n0 && Object.keys(n0.data));
  check('S3 the visit remembers who was pinged', s.v && s.v.meals && (s.v.meals.tagged || []).includes('f1'), s.v && s.v.meals);
  // open it again and save: no second ping
  await t.openVisit(/lunch/);
  await t.save(1200);
  check('S4 saving again doesn’t ping again', (await db(() => window.__db.notifications.length)) === 1);
  // a shared list's Invite → Alex isn't on "Sydney round 2" yet
  await pg.social();
  await pg.getByRole('button', { name: /Sydney round 2/ }).first().click(); await W(1200);
  await pg.getByRole('button', { name: /^Invite/ }).first().click(); await W(1000);
  await pg.getByRole('button', { name: 'Invite Alex' }).click(); await W(600);
  s = await db(() => window.__db.notifications.filter(n => n.kind === 'list_invite'));
  check('S5 Invite → “Invite Alex” sends Alex a list invite with the code', s.length === 1 && s[0].recipient === 'f1' && s[0].data.code === 'SYD2' && s[0].data.name === 'Sydney round 2', s);
  check('S6 …and says it was sent', await pg.getByRole('button', { name: 'Invite sent to Alex' }).count() === 1);
  check('no page errors (sender)', t.errs.length === 0, t.errs);
  await t.b.close();

  // ── Sam gets pinged ──
  // every shared list counts as seen here, so Social's dot can only be about notifications (test 50 has the lists' own)
  const seen = "window.__db.intake_settings = [{ owner: 'me', settings: { setup: true, prefs: { tourSeen: true, tableSeen: { t1: '2027', t2: '2027', t3: '2027', t4: '2027', t5: '2027' } } } }];";
  const t2 = await open({ seed: seedB + seen }); const p2 = t2.pg; const c2 = t2.check; const d2 = (f, a) => p2.evaluate(f, a);
  const W2 = (ms) => p2.waitForTimeout(ms || 600);
  const bell = async () => {   // the bell sits on Home: go back there first if a list or place is open
    for (let i = 0; i < 3 && !(await p2.getByRole('button', { name: /^Notifications/ }).count()); i++) {
      const tab = p2.locator('[data-tour=tab-overview]');
      if (await tab.count()) await tab.click(); else await p2.getByRole('button', { name: /^Back/ }).first().click().catch(() => {});
      await W2(700);
    }
    if (!(await p2.getByRole('dialog', { name: 'Notifications' }).count())) { await p2.getByRole('button', { name: /^Notifications/ }).first().click(); await W2(800); }
  };
  await W2(800);
  c2('R1 the bell shows how many need a look', await p2.getByRole('button', { name: 'Notifications, 3 new' }).count() === 1);
  c2('R2 dots: Home for the question about a visit, Social for the list invite', await p2.getByRole('button', { name: 'Home (new activity)' }).count() === 1 && await p2.getByRole('button', { name: 'Social (new activity)' }).count() === 1);
  // a new one arriving while the app is open: a banner
  await p2.evaluate((T) => { window.__db.notifications.unshift({ id: 'n5', recipient: 'me', sender: 'f1', kind: 'goal_set', read_at: null, answer: null, created_at: new Date().toISOString(), data: { by: 'Alex', set_id: 'cut', name: 'Cutting' } }); window.dispatchEvent(new Event('focus')); }, T);
  await W2(1000);
  c2('R3 a new one pops up as a banner', await p2.getByRole('status').filter({ hasText: 'Alex shared nutrition goals: “Cutting”' }).count() === 1);
  await p2.getByRole('button', { name: 'Dismiss' }).click(); await W2(200);
  await p2.getByRole('button', { name: /^Notifications/ }).click(); await W2(800);
  const inbox = p2.getByRole('dialog', { name: 'Notifications' });
  const txt = await inbox.innerText();
  c2('R4 the inbox lists them all, newest first', /Alex shared nutrition goals/.test(txt) && /Did you eat at Shiok Kitchen with Alex and Jamie\?/.test(txt) && /Alex invited you to “Brunch club”/.test(txt) && /Alex shared their daily summary with you/.test(txt), txt.slice(0, 500));
  await W2(600);
  let st = await d2(() => window.__db.notifications.map(n => [n.id, !!n.read_at, n.answer]));
  c2('R5 opening the inbox marks them read', st.every(x => x[1]), st);
  await t2.shot('181-seen-not-answered');
  const red = await inbox.locator('div').filter({ has: p2.getByRole('button', { name: /See the visit: Did you eat at Shiok Kitchen/ }) }).evaluateAll(l => l.some(x => /1\.5px/.test(getComputedStyle(x).boxShadow) && /inset/.test(getComputedStyle(x).boxShadow)));
  await p2.getByRole('button', { name: 'Close notifications' }).click(); await W2(600);
  c2('R5b seen but not answered: no number on the bell, no dot on Home or Social, and the question keeps its red border', red && await p2.getByRole('button', { name: 'Notifications', exact: true }).count() === 1 && await p2.getByRole('button', { name: /new activity/ }).count() === 0, red);
  await p2.evaluate(() => { window.dispatchEvent(new Event('focus')); }); await W2(800);
  c2('R5c …and the number doesn’t come back', await p2.getByRole('button', { name: 'Notifications', exact: true }).count() === 1);
  await bell();
  // join a list
  await inbox.getByRole('button', { name: 'Join' }).click(); await W2(1500);
  st = await d2(() => ({ m: window.__db.shared_table_members.some(m => m.table_id === 't5' && m.user_id === 'me'), a: window.__db.notifications.find(n => n.id === 'n3').answer }));
  c2('R6 “Join” joins the list and opens it', st.m && st.a === 'yes' && /Brunch club/.test(await p2.locator('body').innerText()), st);
  // the visit question
  await bell();
  await p2.getByRole('button', { name: /See the visit: Did you eat at Shiok Kitchen/ }).click(); await W2(800);
  const inv = p2.getByRole('dialog', { name: 'Visit invite' });
  const it = await inv.innerText();
  c2('R7 it asks “Did you eat at Shiok Kitchen with Alex and Jamie?” and shows Alex’s score, not the scores behind it or the note', /Did you eat at Shiok Kitchen with Alex and Jamie\?/.test(it) && /7\.\d[\s\S]*Alex’s score/.test(it) && !/Great laksa/.test(it) && !/Vibe|Service/.test(it), it.slice(0, 400));
  c2('R8 “What you had”: half the Laksa and the Otah, ticked; not the Kueh', await inv.getByRole('checkbox', { name: /½ × Laksa/ }).getAttribute('aria-checked') === 'true' && await inv.getByRole('checkbox', { name: /Otah/ }).count() === 1 && await inv.getByRole('checkbox', { name: /Kueh/ }).count() === 0 && /Also on the table: Kueh/.test(it));
  await inv.getByRole('button', { name: /Add to my food log · 420 kcal/ }).click(); await W2(1000);
  st = await d2((T) => window.__db.intake_entries.filter(e => e.day === T && e.slot === 'dinner' && /Laksa|Otah/.test(e.name)).map(e => [e.name, e.qty, e.place_name]), T);
  c2('R9 “Add to my food log” logs your share for that day’s dinner', st.length === 2 && st.some(x => x[0] === 'Laksa' && x[1] === 0.5) && st.some(x => x[0] === 'Otah' && x[1] === 1), st);
  await inv.getByRole('button', { name: /Yes — add to my reviews/ }).click(); await W2(1500);
  st = await d2((T) => {
    const p = window.__db.places.find(x => x.name === 'Shiok Kitchen');
    const v = p && window.__db.visits.find(x => x.place_id === p.id);
    return { p, v, n: window.__db.notifications.find(n => n.id === 'n1').answer, e: window.__db.intake_entries.filter(e => e.day === T && e.slot === 'dinner' && /Laksa|Otah/.test(e.name)).map(e => [e.place_id, e.visit_id]) };
  }, T);
  c2('R10 Yes: the place goes in your journal under Visited', st.p && st.p.status === 'visited' && st.p.date === T, st.p);
  c2('R11 …with a visit: you first, the food filled in (your shares kept), no score yet', st.v && st.v.s == null && st.v.people[0].me && st.v.people[1].name === 'Alex' && st.v.people[1].uid === 'f1' && st.v.dishes.length === 3 && JSON.stringify(st.v.dishes.find(d => d.name === 'Laksa').eaters) === '[0,1]' && JSON.stringify(st.v.dishes.find(d => d.name === 'Otah').eaters) === '[0]' && JSON.stringify(st.v.dishes.find(d => d.name === 'Kueh').eaters) === '[2]', st.v);
  c2('R12 …and the food you logged is tied to it; the question is answered', st.n === 'yes' && st.e.length === 2 && st.e.every(x => x[0] === st.p.id && x[1] === st.v.id), st.e);
  const body = await p2.locator('body').innerText();
  c2('R13 it opens the place, waiting for your review', /Shiok Kitchen/.test(body) && /Visited \d+ \w+ · not scored yet/i.test(body) && await p2.getByRole('button', { name: 'Score your visit', exact: true }).count() === 1);
  // the other one: say no
  await bell();
  await p2.getByRole('button', { name: /See the visit: Did you eat at Burnt Ends/ }).click(); await W2(800);
  const before = await d2(() => window.__db.visits.length);
  await p2.getByRole('dialog', { name: 'Visit invite' }).getByRole('button', { name: 'No', exact: true }).click(); await W2(800);
  st = await d2(() => ({ a: window.__db.notifications.find(n => n.id === 'n2').answer, v: window.__db.visits.length }));
  c2('R14 No: answered, nothing added', st.a === 'no' && st.v === before, st);
  if (!(await p2.getByRole('dialog', { name: 'Notifications' }).count())) await bell();
  c2('R15 nothing left to answer: the bell has no count', await p2.getByRole('button', { name: /^Notifications, \d+ new/ }).count() === 0 && /Answered|You said no|No thanks|Added/i.test(await p2.getByRole('dialog', { name: 'Notifications' }).innerText()));
  c2('no page errors (recipient)', t2.errs.length === 0, t2.errs);
  await t2.shot('180-notifications');
  await t2.b.close();

  // ── before notifications.sql ──
  const t3 = await open({ seed: seedB, pre: 'window.__noNotifications = true;' });
  await t3.pg.waitForTimeout(800);
  t3.check('N1 without the SQL: no bell', await t3.pg.getByRole('button', { name: /^Notifications/ }).count() === 0);
  await t3.pg.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /Candlenut/.test(x.textContent || '') && /Peranakan|Dempsey/.test(x.textContent || '')); if (b) b.click(); }); await t3.pg.waitForTimeout(900);
  await t3.newVisit();
  await t3.pg.getByRole('radio', { name: 'Lunch' }).click(); await t3.pg.waitForTimeout(300);
  await t3.pg.getByRole('button', { name: 'Add someone' }).click(); await t3.pg.waitForTimeout(800);
  await t3.pg.getByRole('button', { name: 'Add Alex, on a list with you' }).click(); await t3.pg.waitForTimeout(300);
  await t3.save(1200);
  const v3 = await t3.db(() => window.__db.visits.filter(v => v.place_id === 'j2b').slice(-1)[0]);
  t3.check('N2 without the SQL: the visit saves; nobody is marked as pinged', v3 && v3.people.some(p => p.uid === 'f1') && !((v3.meals || {}).tagged || []).length, v3 && v3.meals);
  t3.check('no page errors (no SQL)', t3.errs.length === 0, t3.errs);
  await t3.b.close();
})();
