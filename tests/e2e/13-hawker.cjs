const { open } = require('./lib.cjs');
// Hawker dishes: the Health Promotion Board's SG FoodID list (sg-foods.json) loads in the
// Add sheet, sorts into sections, filters (local spellings too), and logs a dish with its
// HPB numbers; a drink counts its ml as fluid. Search finds hawker dishes the same way.
(async () => {
  const t = await open(); const { pg, check } = t;
  const W = (ms) => pg.waitForTimeout(ms || 500);
  await pg.locator('[data-tour=tab-intake]').click(); await W(1000); await pg.meals();
  await pg.getByRole('button', { name: 'Add to Breakfast' }).click(); await W(800);
  await pg.getByRole('tab', { name: 'Hawker' }).click(); await W(800);
  const rice = pg.getByRole('radio', { name: 'Rice' });
  check('H opens on Rice', await rice.getAttribute('aria-checked') === 'true');
  await pg.getByText('Roasted chicken rice', { exact: true }).waitFor({ timeout: 10000 });
  const row = pg.getByRole('button', { name: /^Roasted chicken rice/ }).first();
  const rowTxt = (await row.innerText()).replace(/\s+/g, ' ');
  check('H HPB numbers on the row', /HPB · 1 plate \(363 g\) · 1,061 mg sodium/.test(rowTxt) && /643/.test(rowTxt), rowTxt);
  check('H long sections page', await pg.getByRole('button', { name: /^Show more \(\d+ left\)/ }).count() === 1);
  check('H source linked', await pg.getByRole('link', { name: /SG FoodID, Singapore Food Insights Database/ }).count() === 1);

  const found = () => pg.getByRole('dialog', { name: 'Log food' }).locator('button:has-text("HPB")');
  // filter: "bee hoon" finds "beehoon" names
  await pg.getByRole('radio', { name: 'Noodles' }).click(); await W();
  await pg.getByLabel('Filter noodles').fill('fish bee hoon'); await W();
  const fish = await pg.getByRole('button', { name: /beehoon soup/i }).count();
  check('H "bee hoon" finds beehoon', fish >= 2, fish);

  // drinks: "kopi c siu dai peng" is the iced one; adding counts fluid
  await pg.getByRole('radio', { name: 'Drinks' }).click(); await W();
  await pg.getByLabel('Filter drinks').fill('kopi c siu dai peng'); await W();
  check('H "peng" finds iced, best match first', /^Iced Kopi C siu dai/.test(await found().first().innerText()));
  await pg.getByRole('button', { name: /^Iced Kopi C siu dai/ }).click(); await W();
  await t.addPage();
  await W(500);
  check('H its page adds it, and Log stays open for more', await pg.getByRole('region', { name: 'Just added' }).getByRole('button', { name: 'Change or remove Iced Kopi C siu dai' }).count() === 1);
  const e = await t.db(() => (window.__db.intake_entries || []).find(r => r.name === 'Iced Kopi C siu dai'));
  check('H logged with HPB numbers and its ml as fluid', e && e.base.kcal === 140 && e.base.fluid === 400 && e.base.sugar === 13.28 && e.n.fluid === 400, e);

  // the search box finds hawker dishes too, everyday ones first
  await t.done();
  await pg.getByRole('button', { name: 'Add to Lunch' }).click(); await W(800);
  await t.find().fill('chicken rice'); await W(800);
  const rows = await found().allInnerTexts();
  check('H search: everyday chicken rices first', /^Steamed chicken rice/.test(rows[0] || '') && /^Roasted chicken rice/.test(rows[1] || ''), rows.slice(0, 3));
  await t.find().fill('ckt'); await W(500);
  check('H search: other names work (ckt)', /^Char kway teow/.test((await found().allInnerTexts())[0] || ''));
  check('no page errors', t.errs.length === 0, t.errs);
  await t.shot('130-hawker');
  await t.b.close();
})();
