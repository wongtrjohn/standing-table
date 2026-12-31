const { open, STYLE } = require('./lib.cjs');
// The style (the grid button on Home): Classic or Still Life. It's settled before anything is drawn, so changing it
// loads the app again, on the tab you were on. It's kept on the phone and follows your account.
const other = STYLE === 'still' ? 'classic' : 'still', name = { classic: 'Classic', still: 'Still Life' };
const now = (pg) => pg.evaluate(() => ({ k: window.ST_STYLE, attr: document.documentElement.dataset.style, bar: document.querySelector('meta[name=theme-color]').content, bg: getComputedStyle(document.querySelector('.app-col')).backgroundColor, font: (document.querySelector('link[href*="fonts.googleapis.com/css2"]') || {}).href || '' }));
const is = (x, k) => x.k === k && x.attr === k && (k === 'still' ? x.bar === '#FFFFFF' && x.bg === 'rgb(255, 255, 255)' && /Bodoni/.test(x.font) && !/Cormorant/.test(x.font) : x.bar === '#FBF6EC' && x.bg === 'rgb(251, 246, 236)' && /Cormorant/.test(x.font) && !/Bodoni/.test(x.font));
const settings = (p) => `window.__db.intake_settings = [{ owner: 'me', settings: { setup: true, prefs: ${JSON.stringify(p)} } }];`;
const menu = async (pg) => { await pg.getByRole('button', { name: 'Home layout and style' }).click(); await pg.waitForTimeout(400); return pg.getByRole('group', { name: 'Style' }); };
const saved = (pg) => pg.evaluate(() => window.__db.intake_settings[0].settings.prefs.style);
const count = (pg) => { const c = { n: 0 }; pg.on('framenavigated', f => { if (f === pg.mainFrame()) c.n++; }); return c; };

const change = async () => {
  const t = await open({ seed: settings({ homeMode: 'food' }) }), { pg, check } = t, W = (ms) => pg.waitForTimeout(ms);
  check('S1 it opens in the style everyone starts on', is(await now(pg), STYLE), await now(pg));
  if (STYLE === 'still') check('S1b its serif comes at one optical size, so big figures keep their fine strokes', /opsz,wght@0,14,/.test((await now(pg)).font) && !/\d\.\.96/.test((await now(pg)).font), (await now(pg)).font);
  let g = await menu(pg);
  const opts = await g.getByRole('menuitemradio').evaluateAll(bs => bs.map(b => b.innerText.split('\n')[0] + ' ' + b.getAttribute('aria-checked')));
  check('S2 the menu has both, by name, with yours ticked', opts.join() === 'Classic ' + (STYLE === 'classic') + ',Still Life ' + (STYLE === 'still'), opts);
  check('S3 …under Home layout, which works as before', await pg.getByRole('group', { name: 'Home layout' }).getByRole('menuitemradio').count() === 2);
  await t.shot('560-menu');
  const n = count(pg);
  await g.getByRole('menuitemradio', { name: new RegExp('^' + name[STYLE]) }).click(); await W(600);
  check('S4 picking the one you have just closes the menu', await pg.getByRole('menu').count() === 0 && n.n === 0);
  g = await menu(pg); await pg.evaluate(() => { FL_NET.saving = 1; }); await g.getByRole('menuitemradio', { name: new RegExp('^' + name[other]) }).click(); await W(1500); // (a slow save)
  check('S5 picking the other says it’s changing, is saved to your account, and waits for that', n.n === 0 && new RegExp('Changing to ' + name[other]).test(await g.innerText()) && await saved(pg) === other, [n.n, await saved(pg)]);
  await pg.evaluate(() => { FL_NET.saving = 0; }); await W(4000);
  check('S6 the app loads once, in the other style, still on Home', n.n === 1 && is(await now(pg), other) && await pg.locator('[data-tour=tab-overview]').getAttribute('aria-current') === 'page', [n.n, await now(pg)]);
  // (the stand-in for the account forgets everything on a load, like a save that didn't get there: what you picked still counts)
  await W(1200); check('S7 it stays, even if the account hadn’t heard yet, and then the account has it', n.n === 1 && await saved(pg) === other, [n.n, await saved(pg)]);
  await t.shot('561-changed');
  await pg.locator('[data-tour=tab-intake]').click(); await W(1200);
  check('S8 Intake is drawn that way too: fruit in Still Life, a round table in Classic', await pg.locator('svg[data-still]').count() === (other === 'still' ? 1 : 0) && await pg.getByRole('button', { name: other === 'still' ? /^Your meals:/ : /^By Meals:/ }).count() === 1);
  await t.shot('562-intake');
  await pg.locator('[data-tour=tab-overview]').click(); await W(700);
  g = await menu(pg); await g.getByRole('menuitemradio', { name: new RegExp('^' + name[STYLE]) }).click(); await W(4200);
  check('S9 and back again', n.n === 2 && is(await now(pg), STYLE), [n.n, await now(pg)]);
  check('no app errors', !t.errs.length, t.errs); await t.b.close();
};
// picked on another phone: this one follows, once, when the app opens
const follow = async () => {
  const t = await open({ seed: settings({ style: other }) }), { pg, check } = t; await pg.waitForTimeout(2500);
  check('F1 your account has the other style: this phone changes to it as it opens', is(await now(pg), other), await now(pg));
  const n = count(pg); await pg.waitForTimeout(3000); check('F2 …once, never round and round', n.n === 0);
  await pg.goto('http://app.test/'); await pg.waitForTimeout(3000); check('F3 the next time it opens that way at once', n.n === 1 && is(await now(pg), other), n.n);
  check('no app errors', !t.errs.length, t.errs); await t.b.close();
};
// someone else signs in on this phone, or it can't remember anything
const edge = async () => {
  const t = await open({ seed: settings({ homeMode: 'food' }) }), { pg, check } = t;
  await pg.evaluate((k) => { localStorage.setItem('st7-style', k); }, other); await pg.goto('http://app.test/'); await pg.waitForTimeout(4500);
  check('E1 an account that never picked one gets the one everyone starts on', is(await now(pg), STYLE), await now(pg));
  await pg.evaluate(() => { localStorage.setItem('st7-style', 'nonsense'); }); await pg.goto('http://app.test/'); await pg.waitForTimeout(2500);
  check('E2 …and so does a phone with something odd saved', is(await now(pg), STYLE));
  await t.b.close();
  const u = await open({ seed: settings({ style: other }), pre: "Storage.prototype.setItem = () => { throw new Error('full'); };" }), n = count(u.pg); await u.pg.waitForTimeout(3500);
  check('E3 a phone that can’t remember it doesn’t load again for ever', n.n === 0 && is(await now(u.pg), STYLE), n.n);
  await u.pg.setViewportSize({ width: 320, height: 568 }); await menu(u.pg);
  const box = await u.pg.getByRole('menu').evaluate(e => { const r = e.getBoundingClientRect(); e.scrollTop = 9999; const l = e.querySelector('[aria-label=Style] button:last-of-type').getBoundingClientRect(); return [r.left >= 0, r.right <= innerWidth, r.top >= 0, r.bottom <= innerHeight + 1, l.bottom <= r.bottom + 1, e.scrollWidth <= e.clientWidth, [...e.querySelectorAll('button')].every(b => b.getBoundingClientRect().height >= 44)]; });
  check('E4 on a small phone the menu fits, and scrolls to the last one', box.every(Boolean), box); await u.shot('563-small');
  await u.b.close();
};
// "New style available - Still Life", for everyone, once: tapped, it goes to the layout button on Home, which glows
const news = async () => {
  const title = 'New style available - Still Life', glows = (pg) => pg.locator('.fl-beckon').getByRole('button', { name: 'Home layout and style' }).count();
  const dots = (pg) => pg.locator('[data-tour^="tab-"]').evaluateAll(bs => bs.filter(b => /new activity/.test(b.getAttribute('aria-label') || '')).map(b => b.dataset.tour));
  const early = await open({ day: '2026-12-29', style: 'classic' }), before = await dots(early.pg); early.check('N1 not before its day', !(await early.pg.getByText(title).count())); await early.b.close();
  const has = await open({ day: '2027-01-02', style: 'still' }); await has.pg.waitForTimeout(800); has.check('N2 not if you’re already in Still Life', !(await has.pg.getByText(title).count()) && await has.pg.getByRole('button', { name: 'Notifications', exact: true }).count() === 1); await has.b.close();
  const t = await open({ day: '2027-01-02', style: 'classic', seed: settings({ homeMode: 'nutrition' }) }), { pg, check } = t, W = (ms) => pg.waitForTimeout(ms);
  const ping = pg.getByRole('status').filter({ hasText: title });
  check('N3 a banner says so when the app opens, on whichever page', await ping.count() === 1 && await pg.locator('[data-tour=tab-intake]').getAttribute('aria-current') === 'page', await ping.count()); await t.shot('564-news');
  const after = await dots(pg); check('N4 …with a dot on Home for it, and none added to Social', !before.includes('tab-overview') && after.join() === ['tab-overview'].concat(before).join(), [before, after]);
  await ping.getByRole('button', { name: new RegExp(title) }).click(); await W(900);
  check('N5 tapped: Home, with the layout button glowing, and the banner gone', await pg.locator('[data-tour=tab-overview]').getAttribute('aria-current') === 'page' && await glows(pg) === 1 && !(await ping.count()) && await pg.evaluate(() => document.activeElement.getAttribute('aria-label')) === 'Home layout and style'); await t.shot('565-glow');
  const g = await menu(pg); check('N6 tapping it stops the glow and opens the menu, with Still Life in it', await glows(pg) === 0 && await g.getByRole('menuitemradio', { name: /^Still Life/ }).count() === 1);
  await pg.keyboard.press('Escape'); await W(400);
  const bell = pg.getByRole('button', { name: /^Notifications/ }); check('N7 it’s read, and kept with your account', await bell.getAttribute('aria-label') === 'Notifications' && await pg.evaluate(() => !!window.__db.intake_settings[0].settings.prefs.news['style-still'].read));
  await bell.click(); await W(500); const box = pg.getByRole('dialog', { name: 'Notifications' });
  check('N8 it stays in the inbox', (await box.innerText()).includes(title)); await t.shot('566-inbox');
  await box.getByRole('button', { name: /^Show me where/ }).click(); await W(900); check('N9 …and goes to the same place from there', await box.count() === 0 && await glows(pg) === 1);
  await W(10000); check('N10 the glow ends by itself', await glows(pg) === 0);
  await bell.click(); await W(500); await box.getByRole('button', { name: 'Delete this notification' }).click(); await W(1200); check('N11 deleted, it’s gone', !(await box.innerText()).includes(title));
  check('no app errors', !t.errs.length, t.errs); await t.b.close();
  // another device, or opened again: your account knows
  const u = await open({ day: '2027-01-02', style: 'classic', seed: settings({ news: { 'style-still': { at: '2027-01-01T08:00:00Z' } } }) });
  u.check('N12 not said again on your other devices, but it counts on the bell until you look', !(await u.pg.getByRole('status').filter({ hasText: title }).count()) && await u.pg.getByRole('button', { name: 'Notifications, 1 new' }).count() === 1); await u.b.close();
};
Promise.all([change(), follow(), edge(), news()]).catch(e => { console.log('FAIL ' + String(e.stack || e).slice(0, 700)); process.exit(1); });
