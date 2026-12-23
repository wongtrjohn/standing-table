const { open } = require('./lib.cjs');
// Home layout also picks where the app opens: "Your nutrition" opens at Intake every time, "Food reviews" at Home.
// Minimised or refreshed by itself the app stays where you were, and an invite link still opens its list.
const at = (pg) => pg.locator('[data-tour^="tab-"][aria-current="page"]').getAttribute('data-tour');
const reopen = async (pg, q) => { await pg.evaluate(() => sessionStorage.clear()); await pg.goto('http://app.test/' + (q || '')); await pg.waitForTimeout(1500); };
const pick = async (t, name) => { await t.pg.getByRole('button', { name: 'Home layout' }).click(); await t.pg.waitForTimeout(400); await t.pg.getByRole('menuitemradio', { name }).click(); await t.pg.waitForTimeout(1200); };
const prefs = (p) => `window.__db.intake_settings = [{ owner: 'me', settings: { setup: true, prefs: ${JSON.stringify(p)} } }];`;
const resume = (pg) => pg.getByRole('button', { name: /^Continue in/ }).count();

const chosen = async () => {
  const t = await open(), { pg, check } = t, tab = async (k) => { await pg.locator('[data-tour=tab-' + k + ']').click(); await pg.waitForTimeout(900); };
  check('O1 it opens at Home until you change the layout', await at(pg) === 'tab-overview');
  await pg.getByRole('button', { name: 'Home layout' }).click(); await pg.waitForTimeout(400);
  check('O2 the menu says where each one opens', await pg.getByRole('menuitemradio', { name: /Your nutrition.*opens at Intake/s }).count() === 1 && await pg.getByRole('menuitemradio', { name: /Food reviews.*opens at Home/s }).count() === 1);
  await t.shot('410-layout-menu'); await pg.keyboard.press('Escape'); await pg.waitForTimeout(400);
  await pick(t, /^Your nutrition/);
  check('O3 picking it leaves you on Home for now', await at(pg) === 'tab-overview');
  await reopen(pg);
  check('O4 opened again: Intake, on today', await at(pg) === 'tab-intake' && /19 Dec/.test(await pg.locator('h1').first().innerText()), await at(pg));
  await t.shot('411-opens-at-intake');
  await reopen(pg);
  check('O5 …and every time after that', await at(pg) === 'tab-intake');
  await tab('overview');
  check('O6 Home still leads with nutrition, and doesn’t offer to continue where you never went', (await pg.locator('h2').allInnerTexts()).slice(0, 2).join() === 'Add a meal,Your nutrition' && await resume(pg) === 0, await pg.locator('h2').first().innerText());
  await tab('intake'); await tab('overview');
  check('O7 …but does once you’ve gone there yourself', await resume(pg) === 1);
  await tab('map');
  await pg.evaluate(() => { const set = (h) => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }; set(true); set(false); }); await pg.waitForTimeout(800);
  check('O8 only minimised: still where you were', await at(pg) === 'tab-map');
  await pg.evaluate(() => { flRefreshNow(); }); await pg.waitForTimeout(3500);
  check('O9 refreshed by the app: still where you were', await at(pg) === 'tab-map', await at(pg));
  await reopen(pg, '?join=ABCD');
  check('O10 an invite link still opens its list', await at(pg) === 'tab-tables', await at(pg));
  await reopen(pg); await tab('overview'); await pick(t, /^Food reviews/); await reopen(pg);
  check('O11 back to Food reviews: it opens at Home again', await at(pg) === 'tab-overview');
  check('O12 no page errors', !t.errs.length, t.errs); await t.b.close();
};
// nothing kept on this phone: the layout comes with the account
const newPhone = async () => {
  const t = await open({ seed: prefs({ homeMode: 'nutrition' }) }), { pg, check } = t;
  check('O13 a new phone: Intake opens as soon as your account says so', await at(pg) === 'tab-intake', await at(pg));
  check('O14 no page errors', !t.errs.length, t.errs); await t.b.close();
};
// the account's answer comes after you've tapped something: you aren't moved
const tapped = async () => {
  const t = await open(), { pg, check } = t;
  await pg.locator('h1').first().click();
  await pg.evaluate(() => { prefAdopt('me', { homeMode: 'nutrition' }, () => {}); }); await pg.waitForTimeout(600);
  check('O15 already tapping: you stay where you are', await at(pg) === 'tab-overview'); await t.b.close();
};
// someone else's choice left on this phone isn't yours
const other = async () => {
  const t = await open({ seed: prefs({ homeMode: 'food' }) + `localStorage.setItem('st7-prefs', JSON.stringify({ owner: 'someone', prefs: { homeMode: 'nutrition' } }));` }), { pg, check } = t;
  await pg.waitForTimeout(500);
  check('O16 another account’s layout on this phone isn’t used', await at(pg) === 'tab-overview'); await t.b.close();
};
(async () => { await chosen(); await newPhone(); await tapped(); await other(); })().catch(e => { console.log(String(e.stack || e).slice(0, 900)); process.exit(1); });
