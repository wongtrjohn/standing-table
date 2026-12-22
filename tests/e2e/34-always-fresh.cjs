const { open } = require('./lib.cjs');
// Opened: if an older saved copy loaded, the app loads itself again, once, and not over something typed or being
// saved. Only minimised: it never reloads, however long; a new version is offered. A friend's summary gets their
// latest food, and a food picture that didn't load is tried again. Account can refresh it by hand.
const U = 'https://wgtvajhtqubcujqzqkyc.supabase.co/storage/v1/object/public/photos/f1/meals/', T = '2026-12-19';
const row = (id, day) => ({ id, owner: 'f1', day: day || T, slot: 'lunch', name: 'Food ' + id, qty: 1, base: { kcal: 100 }, n: { kcal: 100 }, src: 'Yours', photos: [{ id, t: U + id + '-t.webp', f: U + id + '-f.webp' }], created_at: T + 'T01:00:00Z' });
const goals = { name: 'Basics', main: 'kcal', keys: [], goals: { kcal: { goal: 2000, type: 'max' } } };
const seed = `(() => { const db = window.__db; db.intake_entries.push(${JSON.stringify(row('a'))}, ${JSON.stringify(row('old', '2026-09-20'))});
  db.intake_viewers = [{ owner: 'f1', viewer: 'me', from_day: null, active: true, summary: true, goal: false, places: false, until_day: null, goal_until: null, goals: ${JSON.stringify(goals)}, created_at: '2026-01-01' }]; })();`;
const NEW = 'app.aaaaaaaaaaaa.js', GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
const start = async () => {
  const t = await open({ seed }); const { pg } = t; t.W = (ms) => pg.waitForTimeout(ms || 500);
  t.v = null; t.pics = true; t.asked = 0;
  await pg.route('**/version.json', r => { t.asked++; return t.v === 'off' ? r.abort() : t.v ? r.fulfill({ contentType: 'application/json', body: JSON.stringify({ app: t.v }) }) : r.fallback(); });
  await pg.route(/storage\/v1\/object\/public\/photos\//, r => t.pics ? r.fulfill({ contentType: 'image/gif', headers: { 'Access-Control-Allow-Origin': '*' }, body: GIF }) : r.abort());
  // closed and opened again: a new session, so nothing is remembered; how many times the page loaded
  t.reopen = async (wait) => { let n = 0; const h = (f) => { if (f === pg.mainFrame()) n++; }; await pg.evaluate(() => sessionStorage.clear()); pg.on('framenavigated', h); await pg.goto('http://app.test/'); if (t.onOpen) await t.onOpen(); await t.W(wait || 5000); pg.off('framenavigated', h); return n; };
  // minimise for this many seconds and come back; true if the page loaded itself again
  t.away = async (s, wait) => {
    await pg.evaluate((s) => {
      window.__same = true; const now = Date.now, set = (h) => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); };
      set(true); Date.now = () => now.call(Date) + s * 1000; set(false);
    }, s);
    await t.W(wait || 3500);
    return !(await pg.evaluate(() => window.__same));
  };
  t.friend = async () => {
    await pg.locator('[data-tour=tab-intake]').click(); await t.W(1000);
    const so = pg.getByRole('region', { name: 'Social' }); await so.getByRole('button', { name: /^Social:/ }).click(); await t.W();
    const wy = so.getByRole('button', { name: /^Shared with You/ }); if (await wy.getAttribute('aria-expanded') !== 'true') { await wy.click(); await t.W(); }
    await so.getByRole('listitem', { name: /^Open what/ }).click(); await t.W(900);
  };
  t.banner = () => pg.getByText('A new version is ready').count();
  t.end = async (n) => { t.check('no app errors (' + n + ')', !t.errs.length, t.errs); await t.b.close(); };
  return t;
};
const minimised = async () => {
  const t = await start(), { pg, check } = t;
  check('A1 minimised, same version: nothing reloads, nothing shows', !(await t.away(60, 1500)) && !(await t.banner()));
  t.v = 'off'; check('A2 offline: left as it is', !(await t.away(3600, 1500)) && !(await t.banner()));
  t.v = NEW; await pg.locator('[data-tour=tab-intake]').click(); await t.W(800);
  check('A3 a new version, hours away: still not reloaded, offered', !(await t.away(36000)) && await t.banner() === 1);
  await t.shot('340-new-version');
  await pg.getByRole('button', { name: 'Refresh', exact: true }).click(); await t.W(3500);
  check('A4 …Refresh loads it, on the tab you were on', !(await pg.evaluate(() => window.__same)) && await pg.locator('[data-tour=tab-intake]').getAttribute('aria-current') === 'page');
  await t.end('minimised');
};
const opened = async () => {
  const t = await start(), { pg, check } = t;
  check('B1 opened, already the newest: loads once', await t.reopen() === 1 && !(await t.banner()));
  t.v = NEW; const n = await t.reopen(7000);
  check('B2 opened on an old saved copy: loads itself again, once, never round and round', n === 2 && await t.banner() === 1, n);
  t.v = 'off'; check('B3 opened offline: loads once, nothing shows', await t.reopen() === 1 && !(await t.banner()));
  t.v = NEW; t.onOpen = () => pg.evaluate(() => { const i = document.createElement('input'); document.body.appendChild(i); i.value = 'half typed'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  check('B4 already typing: not reloaded, offered instead', await t.reopen() === 1 && await t.banner() === 1);
  t.onOpen = () => pg.evaluate(() => { FL_NET.saving = 1; });
  const m = await t.reopen(3000); await pg.evaluate(() => { window.__same = true; FL_NET.saving = 0; FL_NET.last = Date.now(); }); await t.W(3500);
  check('B5 still saving: waits, then loads', m === 1 && !(await pg.evaluate(() => window.__same)), m);
  await t.end('opened');
};
const account = async () => {
  const t = await start(), { pg, check } = t;
  await pg.locator('[data-tour=tab-account]').click(); await t.W(900);
  const go = pg.getByRole('button', { name: /^Refresh the app/ }); check('D1 Account has it, with the version', /This is version [0-9a-f]{6}\./.test(await go.innerText()), await go.innerText());
  t.v = 'off'; await pg.evaluate(() => { window.__same = true; }); await go.click(); await t.W(1500);
  check('D2 offline: says so, and stays', await pg.evaluate(() => window.__same) === true && await pg.getByText(/Couldn’t reach the app/).count() === 1);
  t.v = null; await go.scrollIntoViewIfNeeded(); await t.shot('341-account-refresh'); await go.click(); await t.W(3000);
  check('D3 online: loads again, back on Account', !(await pg.evaluate(() => window.__same)) && await pg.locator('[data-tour=tab-account]').getAttribute('aria-current') === 'page');
  await t.end('account');
};
const friend = async () => {
  const t = await start(), { pg, check } = t; t.pics = false; await t.friend();
  await pg.getByRole('button', { name: 'Show earlier days' }).click(); await t.W(800);
  const days = await pg.getByRole('button', { name: /: main goal/ }).count();
  await pg.getByRole('button', { name: /: main goal/ }).first().click(); await t.W(1200);
  const pic = (n) => pg.getByRole('button', { name: 'View photo of ' + n, exact: true }).locator('img'), img = (n) => pg.locator('section img[src*="/' + n + '-"]');
  check('E1 a picture that can’t load is an icon', await img('a').count() === 0);
  t.pics = true; await t.W(2500);
  check('E2 …and comes by itself once it can', await img('a').count() === 1);
  await pg.evaluate((r) => { __db.intake_entries.push(r); }, row('b'));
  check('E3 back after a minute: their new food and its picture, the day still open', !(await t.away(60, 1500)) && await pic('Food b').count() === 1);
  check('E4 …earlier days you’d opened are still there', days > 0 && await pg.getByRole('button', { name: /: main goal/ }).count() === days, days);
  t.v = NEW; await t.away(60); await pg.getByRole('button', { name: 'Refresh', exact: true }).click(); await t.W(3500);
  check('E5 a new version, Refresh: Intake opens at them', await pg.getByRole('listitem', { name: /^Open what/ }).count() === 1);
  await t.end('friend');
};
Promise.all([minimised(), opened(), account(), friend()]).catch(e => { console.log(String(e.stack || e).slice(0, 900)); process.exit(1); });
