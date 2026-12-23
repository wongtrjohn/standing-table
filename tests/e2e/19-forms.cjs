const { open } = require('./lib.cjs');
// Adding a place puts it on the wishlist (journal or shared list), with one form for both; the visit
// (when, the meal, who came, what you ate, the verdict) comes with "We went", which on a shared list
// now opens the same visit form as the journal. The visit form is numbered steps, and an answered
// step folds to one line (the meal, the bill).
(async () => {
  const t = await open(); const { pg, check, db } = t;
  const W = (ms) => pg.waitForTimeout(ms || 600);
  const body = () => pg.locator('body').innerText();
  const byHand = async () => { const b = pg.getByRole('button', { name: 'Enter it by hand instead' }); if (await b.count()) { await b.click(); await W(); } };

  // ── a new place in the journal: the wishlist ────────────────────────────────
  await pg.getByRole('button', { name: 'Add a place' }).click(); await W(); await byHand();
  let txt = await body();
  check('A1 new place: no Wishlist / Visited / Reviewed choice, no visit or verdict', !/Where it stands/.test(txt) && !/Your visit/.test(txt) && !/The verdict/.test(txt), txt.slice(0, 400));
  check('A2 it says it goes on the wishlist, and that you can log the visit now if you’ve been', /It goes on your wishlist\. Been already\? Log the visit now/.test(txt));
  check('A2b the cuisine starts blank, not guessed', /^Cuisine: not chosen\./.test(await pg.getByRole('button', { name: /^Cuisine: / }).getAttribute('aria-label')) && await pg.evaluate(() => gCuisineFromTypes(['restaurant', 'food']) === ''));
  await t.shot('189-cuisine-blank');
  await pg.locator('[aria-label="Place name"]').fill('Hjh Maimunah');
  await pg.getByRole('button', { name: 'Add to wishlist' }).click(); await W(1000);
  let p = await db(() => __db.places.find(x => x.name === 'Hjh Maimunah'));
  check('A3 saved on the wishlist', p && p.status === 'want' && !p.date && !p.s && p.cuisine === '', p);
  await pg.getByRole('button', { name: 'Not now' }).click(); await W(600);
  await t.shot('190-new-place-wishlist');

  // ── a new place on a shared list: the same form ───────────────────────────────
  await pg.locator('[data-tour=tab-tables]').click(); await W(800);
  await pg.getByRole('button', { name: /Friday Crew/ }).first().click(); await W(900);
  await pg.getByRole('button', { name: /^Add a place|^Log a place|^Add$/ }).first().click(); await W(800); await byHand();
  txt = await body();
  check('B1 shared list: the same sections as the journal (the place, notes with tags, photos)', /Add to the list/.test(txt) && /The place/i.test(txt) && /Order this/i.test(txt) && /Tags/i.test(txt) && /Photos/i.test(txt) && !/Where it stands/.test(txt), txt.slice(0, 500));
  check('B2 …and the visit comes with “We went”', /It goes on the list’s wishlist\. When you’ve been, tap “We went”/.test(txt));
  await pg.locator('[aria-label="Place name"]').fill('Zion Road Char Kway Teow');
  await pg.locator('input[placeholder="Natural wine, Walk-in"]').fill('Hawker, Late night');
  await pg.getByRole('button', { name: 'Add to the list' }).last().click(); await W(1200);
  const sp = await db(() => __db.shared_places.find(x => x.name === 'Zion Road Char Kway Teow'));
  check('B3 saved on the list’s wishlist, with its tags', sp && sp.status === 'want' && JSON.stringify(sp.tags) === '["Hawker","Late night"]', sp);

  // ── "We went" on a shared list opens your visit ─────────────────────────────────
  await pg.getByRole('button', { name: /^Wishlist|^Want/ }).first().click().catch(() => {}); await W(300);
  await pg.getByRole('button', { name: /Lau Pa Sat/ }).first().click(); await W(700);
  await pg.getByRole('button', { name: /We went/ }).first().click(); await W(1500);
  txt = await body();
  check('C1 We went: your visit on one slip (the day, the meal, who came, what you ate, how it was, the bill)', /Today, Sat 19 Dec/.test(txt) && /Which meal was it\?/.test(txt) && await pg.getByRole('group', { name: 'Who came' }).count() === 1 && await pg.getByLabel('Dish name').count() === 1 && /How was it\?/.test(txt) && /The bill/.test(txt), txt.slice(0, 300));
  const meals = pg.getByRole('radiogroup', { name: 'Which meal' });
  check('C2 it asks which meal; none is guessed', await meals.count() === 1 && await meals.getByRole('radio', { checked: true }).count() === 0 && /Which meal was it\?/.test(txt) && /Pick one/.test(txt) && await db(() => __db.visits.filter(x => x.shared_place_id === 'sp2').every(x => !x.slot)));
  await t.dish('Satay');
  await t.rate(8);
  await pg.getByRole('button', { name: /^Save review/ }).click(); await W(900);
  check('C2b saving without a meal goes back to it and asks', await pg.getByRole('alert').filter({ hasText: 'Pick one to save' }).count() === 1 && await meals.evaluate(el => { const r = el.getBoundingClientRect(); return r.top > 0 && r.bottom < window.innerHeight; }) && await db(() => !__db.visits.some(x => x.shared_place_id === 'sp2' && x.s)));
  await t.shot('192-pick-a-meal');
  await meals.getByRole('radio', { name: 'Dinner' }).click(); await W(300);
  await t.save(1800);
  const s = await db(() => { const jp = __db.places.find(x => x.name === 'Lau Pa Sat'); return { jp, v: __db.visits.filter(x => x.place_id === jp.id), r: __db.shared_reviews.find(x => x.place_id === 'sp2' && x.user_id === 'me') }; });
  check('C3 the visit saved in your journal, with the dish and the score', s.v.length === 1 && s.v[0].dishes.length === 1 && s.v[0].dishes[0].name === 'Satay' && s.v[0].slot === 'dinner' && s.v[0].s && s.v[0].s.food === 8 && s.v[0].shared_place_id === 'sp2', s.v);
  check('C4 your verdict shows on the shared list', s.r && Number(s.r.overall) === 8, s.r);
  txt = await body();
  check('C5 back on the list’s place, with your verdict', /Lau Pa Sat/.test(txt) && /Edit my verdict/.test(txt), txt.slice(0, 300));

  // ── the slip: meal, scores left blank, the bill ──────────────────────────────────
  await pg.locator('[data-tour=tab-overview]').click(); await W(800);
  await pg.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /Candlenut/.test(x.textContent || '') && /Peranakan|Dempsey/.test(x.textContent || '')); if (b) b.click(); }); await W(900);
  await t.newVisit();
  check('D1 a new visit asks which meal', await pg.getByRole('radiogroup', { name: 'Which meal' }).count() === 1 && /Which meal was it\?/.test(await body()));
  await pg.getByRole('radio', { name: 'Dinner' }).click(); await W(300);
  check('D2 picking one marks it, and the others stay in reach', await pg.getByRole('radio', { name: 'Dinner' }).getAttribute('aria-checked') === 'true' && await pg.getByRole('radio', { name: 'Lunch' }).count() === 1);
  await pg.getByRole('radio', { name: 'Lunch' }).click(); await W(200);
  check('D3 one more tap changes it', await pg.getByRole('radio', { name: 'Lunch' }).getAttribute('aria-checked') === 'true' && await pg.getByRole('radiogroup', { name: 'Which meal' }).getByRole('radio', { checked: true }).count() === 1);
  check('D4 scores start blank, and it says they can wait', await pg.getByRole('button', { name: /^(Food|Value|Vibe|Service), not scored$/ }).count() === 4 && await pg.getByRole('radio', { name: /out of 10$/, checked: true }).count() === 0 && /You can score it later\./.test(await body()));
  await pg.getByRole('button', { name: 'Add someone' }).click(); await W(600);
  await pg.getByRole('button', { name: 'Add Alex, on a list with you' }).click(); await W(300);
  await t.fold('The bill');
  await pg.getByLabel('Total spent').click(); await pg.keyboard.type('86'); await W(200);
  check('D5a the bill keeps every key you press', await pg.getByLabel('Total spent').inputValue() === '86' && /\$43 each for 2/.test(await body()));
  await pg.keyboard.press('Enter'); await W(300);
  check('D5 the bill folds to a line, with each person’s share', await pg.getByLabel('Total spent').count() === 0 && /The bill\s*\$86 · \$43 each/.test(await body()));
  await t.shot('191-visit-steps');
  await t.save();
  const v = await db(() => __db.visits.filter(x => x.place_id === 'j2b').slice(-1)[0]);
  check('D6 saved with the meal and the bill', v && v.slot === 'lunch' && Number(v.spent) === 86 && v.people.length === 2, v);
  check('no app errors', !t.errs.length, t.errs);
  await t.b.close();
})();
