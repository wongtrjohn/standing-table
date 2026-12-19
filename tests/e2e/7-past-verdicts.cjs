// Places I reviewed on shared lists but never had in my journal show up there
// after a refresh, with my verdict as a dated visit.
const { open } = require('./lib.cjs');
(async () => {
  const t = await open(); const { pg, check, db } = t;
  const W = (ms) => pg.waitForTimeout(ms || 500);
  const s = await db(() => {
    const byName = (n) => __db.places.filter(p => p.name === n);
    const visitsOf = (id) => __db.visits.filter(v => v.place_id === id);
    const b = byName('Bennelong'), q = byName('Quay');
    return {
      b, q, mw: byName('Mr Wong').length,
      bv: b[0] ? visitsOf(b[0].id) : [], qv: q[0] ? visitsOf(q[0].id) : [],
      links: __db.place_links.map(l => l.place_id + '>' + l.shared_place_id),
      sharedReviews: __db.shared_reviews.filter(r => r.user_id === 'me' && ['sp6', 'sp7', 'sp8'].includes(r.place_id)).map(r => [r.place_id, Number(r.overall)]),
    };
  });
  check('P1 Bennelong (reviewed on Sydney eats) is now in the journal', s.b.length === 1, s.b.length);
  const b = s.b[0] || {};
  check('P2 …as Reviewed 9, would go again', b.status === 'reviewed' && Number(b.overall) === 9 && b.again === true, [b.status, b.overall, b.again]);
  check('P3 …dated when I reviewed it, with my note and bill', b.date === '2026-03-10' && b.note === 'Pavlova!' && Number(b.spent) === 480, [b.date, b.note, b.spent]);
  check('P4 …keeping the photo, address and map pin', (b.photos || []).length === 1 && /Bennelong Point/.test(b.address || '') && b.lat != null, [b.photos, b.address, b.lat]);
  check('P5 …with one visit carrying that verdict', s.bv.length === 1 && Number(s.bv[0].overall) === 9 && s.bv[0].day === '2026-03-10' && s.bv[0].shared_place_id === 'sp6', s.bv);
  check('P6 …and linked to the shared place', s.links.includes(b.id + '>sp6'), s.links);
  check('P7 Quay, reviewed on two Sydney lists, is in the journal once', s.q.length === 1, s.q.length);
  check('P8 …with one visit (same verdict on both lists)', s.qv.length === 1 && Number(s.qv[0].overall) === 8, s.qv);
  check('P9 …linked to both lists', s.q[0] && s.links.includes(s.q[0].id + '>sp7') && s.links.includes(s.q[0].id + '>sp8'), s.links);
  check('P10 Mr Wong (only a friend reviewed it) is not added', s.mw === 0, s.mw);
  check('P11 my shared verdicts are unchanged', JSON.stringify(s.sharedReviews.sort()) === JSON.stringify([['sp6', 9], ['sp7', 8], ['sp8', 8]]), s.sharedReviews);
  // what you see after the refresh
  const txt = await pg.locator('body').innerText();
  check('P12 Home shows Bennelong among your finest', /Bennelong/.test(txt), txt.slice(0, 500));
  await pg.locator('[data-tour=tab-tables]').click(); await W();
  await pg.getByRole('button', { name: /Sydney eats/ }).first().click(); await W(800);
  await pg.getByRole('button', { name: /Bennelong/ }).first().click(); await W();
  await t.shot('40-sydney-bennelong');
  check('P13 the Sydney place says it is in your journal', /In your journal — your verdict and visits stay in step/.test(await pg.locator('body').innerText()));
  check('no app errors', !t.errs.length, t.errs);
  const fails = t.results.filter(r => !r.ok).length; console.log(fails ? fails + ' FAILED' : 'ALL ' + t.results.length + ' PASSED');
  await t.b.close();
})();
