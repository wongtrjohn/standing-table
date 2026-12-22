const { open } = require('./lib.cjs');
// Adding a place from Google: small section labels, a name that wraps instead of being cut off,
// a note that Google filled it in, the cuisine Google gave even if it isn't on the list, a sheet
// of cuisines in groups to change it, and a Save at the bottom. Also: the Intake tab's Social card shows even when no one shares.
(async () => {
  const t = await open(); const { pg, check, db } = t;
  const W = (ms) => pg.waitForTimeout(ms || 600);
  await pg.evaluate(() => {
    window.GMAPS_KEY = 'test';
    window.gAutocomplete = async () => [{ placeId: 'g1', name: 'Tian Tian Hainanese Chicken Rice', address: 'Maxwell Food Centre, 1 Kadayanallur St, Singapore' }];
    window.gDetails = async () => ({ name: 'Tian Tian Hainanese Chicken Rice', cuisine: 'Zi Char', hood: 'Chinatown', address: '1 Kadayanallur St, #01-10/11', website: 'https://tiantianchickenrice.com', price: 1, lat: 1.28, lng: 103.84, photos: [], hours: null });
  });
  await pg.getByRole('button', { name: 'Add a place' }).click(); await W();
  await pg.locator('input[placeholder="Search Google Maps…"]').fill('tian tian'); await W(900);
  await pg.getByRole('button', { name: /Tian Tian/ }).click(); await W(900);
  await t.shot('120-place-form');
  const f = await pg.evaluate(() => {
    const name = document.querySelector('[aria-label="Place name"]');
    const h = [...document.querySelectorAll('h2')].find(x => x.textContent === 'The place');
    return { tag: name.tagName, value: name.value, fits: name.scrollWidth <= name.clientWidth + 1 && name.scrollHeight <= name.clientHeight + 1,
      nameSize: parseFloat(getComputedStyle(name).fontSize), hSize: h && parseFloat(getComputedStyle(h).fontSize) };
  });
  check('G name is all there, nothing cut off', f.value === 'Tian Tian Hainanese Chicken Rice' && f.fits, f);
  check('G "The place" is a small label, well under the name', f.hSize && f.hSize <= 13 && f.hSize < f.nameSize / 1.5, f);
  const field = pg.getByRole('button', { name: /^Cuisine: / });
  check('G cuisine shows what Google gave', /^Cuisine: Zi Char\./.test(await field.getAttribute('aria-label')), await field.getAttribute('aria-label'));
  await field.click(); await W();
  const cs = pg.getByRole('dialog', { name: 'Cuisine' });
  const groups = await cs.locator('section').evaluateAll(ss => ss.map(s => [s.getAttribute('aria-label'), [...s.querySelectorAll('[role=radio]')].map(b => b.textContent)]));
  const inG = (g, c) => (groups.find(x => x[0] === g) || [0, []])[1].includes(c);
  check('G it opens a sheet with the cuisines in groups: Asian, Western, Dessert, Bar, then the rest', groups.map(g => g[0]).join() === 'Asian,Western,Dessert,Bar,Other' && inG('Asian', 'Chinese') && inG('Asian', 'Japanese') && inG('Western', 'Italian') && inG('Western', 'French') && inG('Dessert', 'Bakery') && inG('Bar', 'Cocktail Bar'), groups);
  check('G every cuisine the app knows is in one group, once', await pg.evaluate(() => { const all = CUISINE_GROUPS.flatMap(g => g.items); return all.length === new Set(all).size && Object.keys(CUISINE_META).sort().join() === all.slice().sort().join(); }));
  check('G one that isn’t on the list shows under Other, picked', inG('Other', 'Zi Char') && await cs.getByRole('radio', { name: 'Zi Char' }).getAttribute('aria-checked') === 'true', groups);
  await t.shot('121-cuisine-sheet');
  await cs.getByRole('radio', { name: 'Chinese' }).click(); await W(500);
  check('G picking one closes the sheet and fills the field', await cs.count() === 0 && /^Cuisine: Chinese\./.test(await field.getAttribute('aria-label')));
  check('G Google’s Chinese and burger places get their own cuisine', await pg.evaluate(() => gCuisineFromTypes(['chinese_restaurant', 'restaurant']) === 'Chinese' && gCuisineFromTypes(['hamburger_restaurant']) === 'American'));
  check('G says it was filled in from Google', await pg.getByRole('note').filter({ hasText: 'Filled in from Google' }).count() === 1 && (await pg.getByRole('note').filter({ hasText: 'Filled in from Google' }).innerText()).trim() === 'Filled in from Google.');
  check('G address shows it is on the map', /On your map\./.test(await pg.locator('body').innerText()));
  await pg.locator('[aria-label="Place name"]').fill('Tian Tian\nChicken Rice');
  check('G a new line in the name becomes a space', await pg.locator('[aria-label="Place name"]').inputValue() === 'Tian Tian Chicken Rice');
  await pg.getByRole('button', { name: 'Add to wishlist' }).click(); await W(1000);
  const saved = await db(() => __db.places.find(p => p.name === 'Tian Tian Chicken Rice'));
  check('G the bottom Save saves it with Google’s details', saved && saved.cuisine === 'Chinese' && saved.lat === 1.28, saved);
  await pg.getByRole('button', { name: 'Not now' }).click(); await W(600);

  // ── Social, before anyone shares ─────────────────────────────────────────
  await pg.locator('[data-tour=tab-intake]').click(); await W(1200);
  const social = pg.getByRole('region', { name: 'Social' });
  const card = social.getByRole('button', { name: /^Social:/ });
  check('S Social shows with no one sharing', await card.count() === 1 && /Share your food, goals and supplements/.test(await social.innerText()));
  await card.scrollIntoViewIfNeeded(); await card.click(); await W();
  await social.getByRole('button', { name: /^Shared with You: no one yet/ }).click(); await W();
  check('S it explains how sharing reaches you', /No one is sharing with you yet/.test(await pg.locator('body').innerText()));
  await t.shot('121-shared-empty');
  check('no app errors', !t.errs.length, t.errs);
  const fails = t.results.filter(r => !r.ok).length; console.log(fails ? fails + ' FAILED' : 'ALL ' + t.results.length + ' PASSED');
  await t.b.close();
})();
