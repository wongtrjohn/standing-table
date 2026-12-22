const { open } = require('./lib.cjs');
// Copying places to a shared list on a slow connection: the button says Copying…, then Copied, and
// extra taps do nothing, so nothing is copied twice, even after opening the sheet again. Several
// places are copied side by side, photos inside the storage. A failed copy can be tried again.
const U = 'https://wgtvajhtqubcujqzqkyc.supabase.co/storage/v1/object/public/photos/me/';
const seed = `(() => { const db = window.__db; db.places.forEach((p, i) => { p.photos = ['${U}a' + i + '.webp', '${U}b' + i + '.jpg']; }); })();`;
const tap = (pg, n) => (loc) => loc.evaluate((b, n) => { for (let i = 0; i < n; i++) b.click(); }, n);
const one = async () => {
  const t = await open({ seed }); const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 500);
  const card = async () => { await pg.locator('[data-tour=tab-overview]').click(); await W(700); await pg.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /Odette/.test(x.textContent || '')); if (b) b.click(); }); await W(900);
    await pg.getByRole('button', { name: 'More actions' }).click(); await W(300); await pg.getByText('Add to a list, or remove', { exact: true }).last().click(); await W(700); };
  const n = () => db(() => __db.shared_places.filter(x => x.table_id === 't1' && x.name === 'Odette'));
  await card();
  const btn = (s) => pg.getByRole('button', { name: s + ': Friday Crew' });
  await pg.evaluate(() => { window.__delay = 400; });
  await tap(pg, 6)(btn('Copy')); await W(80);
  check('A1 it says Copying… at once, and can’t be tapped', await btn('Copying…').isDisabled() && await btn('Copying…').getAttribute('aria-busy') === 'true');
  await t.shot('270-copying');
  await btn('Copied').waitFor({ timeout: 8000 });
  check('A2 then Copied, for good', await btn('Copied').isDisabled());
  let c = await n();
  check('A3 six quick taps made one copy', c.length === 1, c.length);
  check('A4 with its own copy of both photos, made in the storage', c[0].photos.length === 2 && c[0].photos.every(p => !/\/a\d|\/b\d/.test(p)) && await db(() => window.__copies.length === 2 && !(window.__uploads || []).length), c[0].photos);
  // a tick box on my own list: says what it's doing, once
  const row = pg.getByRole('button', { name: /Date spots/ });
  const before = await db(() => __db.personal_list_places.length), was = await row.getAttribute('aria-pressed');
  await tap(pg, 5)(row); await W(80);
  check('A5 my own list: Adding… or Removing… while it works', /Adding…|Removing…/i.test(await row.innerText()) && await row.isDisabled());
  await pg.waitForFunction((w) => { const b = [...document.querySelectorAll('button')].find(x => /Date spots/.test(x.textContent)); return b && !b.disabled && b.getAttribute('aria-pressed') !== w; }, was);
  check('A6 …and five taps count as one', Math.abs(await db(() => __db.personal_list_places.length) - before) === 1);
  await pg.evaluate(() => { window.__delay = 0; });
  await pg.getByRole('button', { name: 'Done' }).first().click(); await W();
  await card();
  check('A7 opened again: it’s on that list, so no second copy', await btn('On this list').isDisabled() && await btn('Copy').count() === 0);
  // a failure can be tried again
  const other = pg.getByRole('button', { name: /^Copy: / }).first(), label = await other.getAttribute('aria-label');
  await pg.evaluate(() => { window.__failOnce = 'shared_places'; }); await other.click(); await W(700);
  check('A8 if it fails it says so, and Copy is back', /No connection/.test(await pg.getByRole('alert').innerText()) && await pg.getByRole('button', { name: label }).isEnabled());
  await pg.getByRole('button', { name: label }).click(); await W(700);
  check('A9 …and works the second time', await pg.getByRole('button', { name: label.replace('Copy', 'Copied') }).count() === 1);
  check('no app errors (one)', !t.errs.length, t.errs); await t.b.close();
};
// ten stalls in the journal, one of them on Friday Crew already
const stalls = seed.replace('})();', `for (let i = 0; i < 10; i++) db.places.push({ id: 'x' + i, owner: 'me', name: 'Stall ' + i, cuisine: 'Hawker', hood: 'CBD', address: i + ' Lane', status: 'want', price: 1, photos: ['${U}x' + i + '.webp'], tags: [], meal: [], occasion: [], created_at: '2026-10-01T10:00:00Z' });
  db.shared_places.push({ id: 'dup', table_id: 't1', created_by: 'f1', name: 'Stall 3', address: '3 Lane', photos: [], tags: [], status: 'want' }); })();`);
const many = async () => {
  const t = await open({ seed: stalls }); const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 500);
  await pg.getByRole('button', { name: /^Wishlist\s*Places you are saving/ }).click(); await W(800);
  await pg.getByRole('button', { name: 'Select', exact: true }).click(); await W(300);
  for (let i = 0; i < 10; i++) await pg.getByText('Stall ' + i, { exact: true }).click();
  await pg.getByRole('button', { name: 'Add to…' }).click(); await W(700);
  await pg.evaluate(() => { window.__delay = 200; });
  const btn = (s) => pg.getByRole('button', { name: new RegExp('^' + s + '.*: Friday Crew$') });
  const t0 = Date.now(); await tap(pg, 5)(btn('Copy all')); await W(350);
  check('B1 it counts as it copies, and can’t be tapped', /Copying \d+ of 9…/i.test(await btn('Copying').innerText()) && await btn('Copying').isDisabled(), await btn('Copying').innerText());
  await t.shot('271-copying-many');
  await btn('Copied').waitFor({ timeout: 15000 }); const ms = Date.now() - t0;
  const c = await db(() => __db.shared_places.filter(x => x.table_id === 't1' && /^Stall/.test(x.name)).map(x => x.name));
  check('B2 every place once; the one already there isn’t copied again, and it says so', c.length === 10 && new Set(c).size === 10 && /Copied 9 to Friday Crew\. 1 was already there\./.test(await pg.getByRole('status').innerText()), c);
  console.log('     9 places, 200 ms a request: ' + ms + ' ms');
  check('B3 side by side: well under one after another', ms < 9 * 3 * 200 * 0.75, ms);
  // all of them onto my own list, in one go
  await pg.evaluate(() => { window.__calls = []; });
  const mine = (s) => pg.getByRole('button', { name: new RegExp('^' + s + ': Date spots$') });
  await tap(pg, 5)(mine('Add all')); await W(80);
  check('B4 my own list: Adding…', await mine('Adding…').isDisabled());
  await mine('Added').waitFor({ timeout: 8000 });
  check('B5 then Added, written once', await mine('Added').isDisabled() && await db(() => window.__calls.filter(x => x === 'upsert personal_list_places').length === 1 && __db.personal_list_places.filter(x => /^x\d/.test(x.place_id)).length === 10));
  check('no app errors (many)', !t.errs.length, t.errs); await t.b.close();
};
// a friend's list into my journal, on a slow connection
const fromShared = async () => {
  const t = await open(); const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 500);
  await pg.locator('[data-tour=tab-tables]').click(); await W(700); await pg.getByRole('button', { name: /Friday Crew/ }).first().click(); await W(900);
  await pg.getByRole('button', { name: /^Wishlist|^Want/ }).first().click().catch(() => {}); await W(300);
  await pg.getByRole('button', { name: 'Select', exact: true }).click(); await W(300);
  await pg.getByText('Lau Pa Sat', { exact: true }).first().click(); await pg.getByRole('button', { name: 'Add to…' }).click(); await W(600);
  await pg.evaluate(() => { window.__delay = 250; });
  await tap(pg, 5)(pg.getByRole('button', { name: 'Add all: My journal' })); await tap(pg, 5)(pg.getByRole('button', { name: 'Add all: Date spots' })); await W(80);
  check('C1 two taps on different lists both say Adding…', await pg.getByRole('button', { name: /^Adding…: / }).count() === 2);
  await pg.getByRole('button', { name: 'Added: Date spots' }).waitFor({ timeout: 8000 });
  const r = await db(() => { const j = __db.places.filter(p => p.owner === 'me' && p.name === 'Lau Pa Sat'); return { n: j.length, on: __db.personal_list_places.some(x => x.place_id === (j[0] || {}).id) }; });
  check('C2 one copy in my journal, and on the list', r.n === 1 && r.on, r);
  check('no app errors (shared)', !t.errs.length, t.errs); await t.b.close();
};
Promise.all([one(), many(), fromShared()]).catch(e => { console.log(String(e.stack || e).slice(0, 900)); process.exit(1); });
