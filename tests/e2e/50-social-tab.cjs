const { open } = require('./lib.cjs');
// The bar is Home, Social, Log, Map, Intake. Social has everything between people: Days, shared
// lists and invites to them, food and goals. Your own lists open from Home. Both
// survive a refresh, and "Pick up where you left off" knows them.
const T = '2026-12-19';
const seen = "window.__db.intake_settings = [{ owner: 'me', settings: { setup: true, prefs: { tourSeen: true, tableSeen: { t1: '2027', t2: '2027', t3: '2027', t4: '2027', t5: '2027' } } } }];";
const day = `window.__db.day_plans = [{ id: 'm1', owner: 'me', day: '${T}', name: 'Dinner run', private: false, closed_at: null, token: 'c'.repeat(64), link_on: false, link_full: false, told: [], created_at: '${T}T01:00:00Z' }]; window.__db.day_stops = [{ id: 'ms1', plan_id: 'm1', added_by: 'me', pos: 1, at_time: null, note: null, place: { name: 'Odette' }, place_id: 'j5', shared_place_id: null }];`;
const kit = (t) => { const { pg } = t; return { W: (ms) => pg.waitForTimeout(ms || 500), btn: (name, r) => (r || pg).getByRole('button', { name }).first(), body: () => pg.locator('body').innerText(), at: () => pg.locator('nav [aria-current=page]').getAttribute('data-tour') }; };

const bar = async () => {
  const t = await open({ seed: 'window.__db.notifications = [];' }), { pg, check } = t, { W, btn, body, at } = kit(t);
  check('A1 the bar: Home, Social, Log, Map, Intake', (await pg.locator('nav').last().getByRole('button').allInnerTexts()).map(x => x.trim()).join() === 'Home,Social,Log,Map,Intake', await pg.locator('nav').last().getByRole('button').allInnerTexts());
  check('A2 something new on a shared list puts a dot on Social', await btn('Social (new activity)').count() === 1);
  await pg.social();
  const heads = await pg.locator('h2').allInnerTexts();
  check('A3 Social: Plan my day, Shared lists, Food and goals', heads.join() === 'Plan my day,Shared lists,Food and goals', heads);
  check('A4 private lists aren’t in it', !/Date spots/.test(await body())); await t.shot('500-social');
  await btn('+ Start or join').click(); await W(700); check('A5 starting or joining a list', /code/i.test(await body()) && await at().catch(() => null) == null || /Join/.test(await body()));
  await pg.goBack(); await W(700);
  await pg.locator('[data-tour=tab-overview]').click(); await W(700);
  const yl = pg.getByRole('region', { name: 'Your lists' });
  check('A6 Home has your own lists, and only yours', /Date spots/.test(await yl.innerText()) && !/Friday Crew/.test(await yl.innerText()), await yl.innerText());
  await btn(/^Date spots/, yl).click(); await W(800); check('A7 one opens from Home', /Candlenut/.test(await body()) && await btn('Add places').count() === 1);
  await btn('Back to Home').click(); await W(700); check('A8 and goes back there', /Good (morning|afternoon|evening)/.test(await body()));
  await pg.yourLists(); await t.shot('501-your-lists');
  check('A9 See all: the lists page, with Home lit in the bar', await pg.getByRole('heading', { name: 'Your lists' }).count() === 1 && await at() === 'tab-overview');
  await btn('+ New list').click(); await W(300); await pg.getByPlaceholder(/^Name the list/).fill('Brunch'); await pg.keyboard.press('Enter'); await W(900);
  check('A10 a new list opens straight away', await t.db(() => window.__db.personal_lists.some(l => l.name === 'Brunch')) && await btn('Back to Your lists').count() === 1);
  await btn('Back to Your lists').click(); await W(600); await btn(/shared lists are in Social/).click(); await W(800);
  check('A11 the page points to Social for shared ones', await at() === 'tab-social');
  await pg.yourLists(); await pg.goBack(); await W(700); check('A12 the phone’s Back goes from the lists page to Home', /Good (morning|afternoon|evening)/.test(await body()));
  check('A no errors', !t.errs.length, t.errs); await t.b.close();
};
const back = async () => {
  const t = await open({ seed: seen + day + `window.__db.notifications = [{ id: 'i1', recipient: 'me', sender: 'f1', kind: 'list_invite', read_at: '${T}T02:00:00Z', answer: null, created_at: '${T}T01:00:00Z', data: { by: 'Alex', table_id: 't5', name: 'Brunch club', code: 'BRUN' } }]; window.__db.shared_tables.push({ id: 't5', name: 'Brunch club', code: 'BRUN', created_by: 'f1', created_at: '2026-05-01' });` });
  const { pg, check } = t, { W, btn, body, at } = kit(t);
  check('B1 your Day for today leads Home', (await pg.locator('h2').first().innerText()) === 'Plan my day' && await btn(/^Open Dinner run/).count() === 1, await pg.locator('h2').allInnerTexts());
  await pg.social(); const ask = pg.getByRole('region', { name: 'Waiting for you' });
  check('B2 an invite waits in Social until you answer', /Brunch club/.test(await ask.innerText())); await t.shot('502-asks');
  await btn(/^Join/, ask).click(); await W(1200);
  check('B3 joining there works', await t.db(() => window.__db.shared_table_members.some(m => m.table_id === 't5' && m.user_id === 'me')) && await t.db(() => window.__db.notifications[0].answer) === 'yes');
  await pg.social(); await btn(/^Open Dinner run/).click(); await W(800);
  check('B4 no bar over an open Day', await pg.locator('[data-tour=tab-social]').count() === 0 && await pg.locator('[data-day=m1]').count() === 1);
  await pg.goBack(); await W(700); check('B5 the phone’s Back returns to Social', await at() === 'tab-social' && await pg.locator('[data-day]').count() === 0);
  check('B no errors', !t.errs.length, t.errs); await t.b.close();
};
// "Did you eat at …?" is a question for the bell, not for Social
const bell = async () => {
  const t = await open({ seed: seen + `window.__db.notifications = [{ id: 'v1', recipient: 'me', sender: 'f1', kind: 'visit_tag', read_at: null, answer: null, created_at: '${T}T01:00:00Z', data: { by: 'Alex', day: '${T}', slot: 'lunch', place: { name: 'Shiok Kitchen' }, people: [{ name: 'Alex', uid: 'f1' }, { name: 'Sam', uid: 'me' }], you: 1, dishes: [] } }];` });
  const { pg, check } = t, { W, btn, body } = kit(t), q = /Did you eat at Shiok Kitchen/, social = () => pg.locator('[data-tour=tab-social]');
  await btn('Dismiss').click().catch(() => {}); await W(300);
  check('C1 its dot is on Home, not Social', await btn('Home (new activity)').count() === 1 && await btn('Social (new activity)').count() === 0);
  await pg.social(); check('C2 Social doesn’t ask it', !q.test(await body()) && await pg.getByRole('region', { name: 'Waiting for you' }).count() === 0); await t.shot('503-no-question');
  await btn('Notifications, 1 new').click(); await W(700); const inbox = pg.getByRole('dialog', { name: 'Notifications' });
  check('C3 the bell does', q.test(await inbox.innerText()) && await btn(/^See the visit/, inbox).count() === 1);
  await btn('Close notifications').click(); await W(500); check('C4 looked at but not answered: still not in Social', !q.test(await body()) && await social().getAttribute('aria-label') === 'Social');
  await btn('Notifications').click(); await W(700); check('C5 and it stays in the bell until you answer', await btn(/^See the visit/, inbox).count() === 1 && await t.db(() => window.__db.notifications[0].answer) === null);
  await btn(/^See the visit/, inbox).click(); await W(700); await btn(/^No$/, pg.getByRole('dialog', { name: 'Visit invite' })).click(); await W(700);
  check('C6 answering from the bell works', await t.db(() => window.__db.notifications[0].answer) === 'no');
  check('C no errors', !t.errs.length, t.errs); await t.b.close();
};
// smaller phone: nothing cut off or too small to tap, on every new screen
const small = async () => {
  const t = await open({ seed: seen + day.replace("name: 'Odette' }", "name: 'A Very Long Restaurant Name That Goes On And On, Dempsey Hill', cuisine: 'Modern Australian', hood: 'Dempsey Hill' }").replace("place_id: 'j5'", 'place_id: null') + 'window.__db.notifications = [];' }), { pg, check } = t, { W, btn } = kit(t);
  await pg.setViewportSize({ width: 320, height: 640 }); await W();
  const ok = async (name) => { const m = await pg.evaluate(() => { const top = [...document.querySelectorAll('[role=dialog][aria-modal=true]')].filter(e => e.getClientRects().length).pop() || document.querySelector('.app-col'), out = { wide: document.documentElement.scrollWidth > innerWidth, small: [], side: [], text: [] };
    top.querySelectorAll('button,a[href],input,textarea').forEach(e => { const r = e.getBoundingClientRect(); if (r.width < 2) return; if (r.height < 43.5 && !e.classList.contains('fl-hit')) out.small.push((e.getAttribute('aria-label') || e.innerText).slice(0, 40) + ' ' + Math.round(r.height)); if (r.right > innerWidth + 1 && !e.closest('.hscroll,[data-strip]')) out.side.push((e.getAttribute('aria-label') || e.innerText).slice(0, 40)); });
    const w = document.createTreeWalker(top, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { if (n.data.trim() && !n.parentElement.closest('svg,.fl-sr,[aria-hidden=true]') && parseFloat(getComputedStyle(n.parentElement).fontSize) < 14) out.text.push(n.data.trim().slice(0, 30)); } return out; });
    await t.shot('51-' + name.replace(/\W+/g, '-')); check('S ' + name + ' fits a 320 px phone', !m.wide && !m.small.length && !m.side.length && !m.text.length, m); };
  await pg.social(); await ok('Social'); await btn('+ Plan a day').click(); await W(); await btn; await pg.getByRole('radio', { name: 'Another date' }).click(); await W(300); await ok('a new Day'); await pg.keyboard.press('Escape'); await W();
  await btn(/^Who sees my Days/).click(); await W(700); await pg.getByRole('switch', { name: /Alex/ }).click(); await W(); await ok('who sees my Days'); await pg.keyboard.press('Escape'); await W();
  await btn(/^Open Dinner run/).click(); await W(800); await ok('a Day'); await btn('Share').click(); await W(600); await pg.getByRole('switch', { name: /^Link on/ }).click(); await W(); await ok('sharing a Day'); await pg.keyboard.press('Escape'); await W();
  await btn(/^1\. A Very Long/).click(); await W(600); await ok('a place in a Day'); await pg.keyboard.press('Escape'); await W();
  await pg.evaluate(() => { [...document.querySelectorAll('button')].find(x => x.getAttribute('aria-label') === 'Back').click(); }); await W(700); await pg.yourLists(); await ok('your lists');
  check('S no errors', !t.errs.length, t.errs); await t.b.close();
};
const parts = { bar, back, bell, small }, only = process.argv[2];
(async () => { for (const r of await Promise.allSettled(Object.keys(parts).filter(k => !only || k === only).map(k => parts[k]()))) if (r.status === 'rejected') { process.exitCode = 1; console.log('FAIL crashed: ' + r.reason.stack.slice(0, 600)); } process.exit(); })();
