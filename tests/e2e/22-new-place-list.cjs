const { open } = require('./lib.cjs');
// A new place: "Add to wishlist", then the last step asks whether to put it on a list
// (your lists, or a shared list), or not now.
(async () => {
  const t = await open(); const { pg, check, db } = t;
  const W = (ms) => pg.waitForTimeout(ms || 600);
  const body = () => pg.locator('body').innerText();
  const byHand = async () => { const b = pg.getByRole('button', { name: 'Enter it by hand instead' }); if (await b.count()) { await b.click(); await W(); } };
  const addPlace = async (name) => {
    await pg.getByRole('button', { name: 'Add a place' }).click(); await W(); await byHand();
    await pg.locator('[aria-label="Place name"]').fill(name);
    await pg.getByRole('button', { name: 'Add to wishlist' }).click(); await W(900);
  };

  // ── add to one of your lists and a shared list ──
  await addPlace('Zhen Zhen Porridge');
  let txt = await body();
  check('L1 after Add to wishlist: saved, and asked about a list', /Saved to your wishlist\./.test(txt) && /Add to a list\?/i.test(txt) && /Put it on a list too\?/.test(txt), txt.slice(0, 400));
  check('L2 your lists and shared lists to pick from, and Not now', /Date spots/.test(txt) && /Friday Crew/.test(txt) && await pg.getByRole('button', { name: 'Not now' }).count() === 1);
  await t.shot('220-new-place-list-prompt');
  await pg.getByRole('button', { name: /Date spots/ }).click(); await W(800);
  const row = pg.locator('div').filter({ hasText: /^Friday Crew/ }).last();
  await row.getByRole('button').click(); await W(1200);
  let s = await db(() => { const p = __db.places.find(x => x.name === 'Zhen Zhen Porridge'); return { p, inList: __db.personal_list_places.filter(x => x.place_id === (p && p.id)).map(x => x.list_id), sp: __db.shared_places.filter(x => x.name === 'Zhen Zhen Porridge') }; });
  check('L3 on the wishlist, on Date spots, and copied to Friday Crew', s.p && s.p.status === 'want' && s.inList.includes('L1') && s.sp.length === 1 && s.sp[0].table_id === 't1' && s.sp[0].status === 'want', s);
  check('L4 the button now says Done', await pg.getByRole('button', { name: 'Done' }).count() >= 1 && await pg.getByRole('button', { name: 'Not now' }).count() === 0);
  await t.shot('221-new-place-list-picked');
  await pg.getByRole('button', { name: 'Done' }).last().click(); await W(800);
  txt = await body();
  check('L5 Done goes to the place', /Zhen Zhen Porridge/.test(txt) && /I went — log the visit/.test(txt), txt.slice(0, 300));

  // ── or not now ──
  await pg.getByRole('button', { name: /^Back/ }).first().click().catch(() => {}); await W(600);
  await pg.locator('[data-tour=tab-overview]').click(); await W(600);
  await addPlace('Ah Chiang’s Porridge');
  await pg.getByRole('button', { name: 'Not now' }).click(); await W(800);
  s = await db(() => { const p = __db.places.find(x => x.name === 'Ah Chiang’s Porridge'); return { p, inList: __db.personal_list_places.filter(x => x.place_id === (p && p.id)).length }; });
  check('L6 Not now: on the wishlist only, and on to the place', s.p && s.p.status === 'want' && s.inList === 0 && /I went — log the visit/.test(await body()), s);
  check('no app errors', !t.errs.length, t.errs);
  await t.b.close();
})();
