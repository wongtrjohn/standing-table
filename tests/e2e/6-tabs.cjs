const { open } = require('./lib.cjs');
(async () => {
  const t = await open(); const { pg, check } = t;
  const W = (ms) => pg.waitForTimeout(ms || 600);
  for (const k of ['overview', 'social', 'map', 'intake', 'account', 'overview']) {
    await pg.locator('[data-tour=tab-' + k + ']').click(); await W();
    const txt = await pg.locator('body').innerText();
    check('T ' + k + ' tab renders', txt.length > 100);
  }
  // add a place to the journal by hand, and to a shared list
  await pg.getByRole('button', { name: /Add a place|One-tap|Log/ }).first().click().catch(() => {});
  await W();
  await t.shot('30-add');
  check('no app errors', !t.errs.length, t.errs);
  const fails = t.results.filter(r => !r.ok).length; console.log(fails ? fails + ' FAILED' : 'ALL ' + t.results.length + ' PASSED');
  await t.b.close();
})();
