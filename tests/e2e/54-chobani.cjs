const { open } = require('./lib.cjs');
// The built-in Chobani Natural Light tub matches its label (checked line by line against a photo,
// 27 Dec 2026): pasted, logged and found by its barcode.
const LABEL = `NUTRITION INFORMATION
Servings Per Pack: 1 Serving Size: 160 g
Average Quantity: Per Serving Per 100 g
Energy 374 kJ (89 Cal) 234 kJ (56 Cal)
Protein 14.9 g 9.3 g
Fat - Total 0.3 g 0.2 g
- Saturated 0.2 g 0.1 g
Carbohydrate 6.4 g 4.0 g
- Sugars, Total 5.3 g 3.3 g
- Natural Sugars** 5.3 g 3.3 g
- Added Sugar 0.0 g 0.0 g
Dietary Fibre 0.0 g 0.0 g
Sodium 51 mg 32 mg
Calcium 192 mg (24% RDI*) 120 mg`;
const WANT = { kcal: 89, protein: 14.9, fat: 0.3, satfat: 0.2, carbs: 6.4, sugar: 5.3, fiber: 0, sodium: 51, calcium: 192 };
const NAME = 'Chobani Greek Yogurt Natural Light', CODE = '9310653105658';
(async () => {
  const t = await open(); const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 500);
  const eq = (a, b) => JSON.stringify(Object.entries(a || {}).sort()) === JSON.stringify(Object.entries(b).sort());
  const r = await pg.evaluate(([l, id]) => {
    const p = parseLabelText(l);
    return { item: PRODUCT_SAMPLES.find(x => x.id === id), col: labelColumn(p, 0), per100: labelColumn(p, 1), notes: p.notes,
    };
  }, [LABEL, 'sample-chobani-natural-light']);
  check('C1 the built-in = the tub, every value', r.item && r.item.core && r.item.name === NAME && eq(r.item.n, WANT), r.item);
  check('C2 pasting the label gives the same (energy is in kJ there); natural and added sugar don’t replace the total', eq({ ...r.col, kcal: Math.round(r.col.kcal) }, WANT) && !r.notes.unplaced.length, [r.col, r.notes]);
  check('C3 and per 100 g', r.per100.protein === 9.3 && r.per100.sugar === 3.3 && r.per100.calcium === 120, r.per100);
  await pg.locator('[data-tour=tab-intake]').click(); await W(1000); await pg.meals();
  await pg.getByRole('button', { name: 'Add to Breakfast' }).click(); await W(700);
  await pg.getByRole('tab', { name: 'Items' }).click(); await W();
  const it = pg.locator('button', { hasText: NAME }).first();
  check('C8 it’s in Items, without a sample tag', /1 tub · 160 g/.test(await it.innerText()) && !/sample/i.test(await it.innerText()));
  await it.scrollIntoViewIfNeeded(); await t.shot('540-item'); await it.click(); await W(900); await t.done();
  const row = await db(() => __db.intake_entries.find(e => /Chobani/.test(e.name)));
  check('C9 one tap logs one tub', row && Number(row.qty) === 1 && eq(row.n, WANT), row);
  const bf = pg.getByRole('button', { name: /^Breakfast/ }).first(); if (await bf.getAttribute('aria-expanded') !== 'true') { await bf.click(); await W(600); }
  await pg.getByRole('button', { name: /Change or remove Chobani/ }).click(); await W(600);
  const sheet = await pg.getByRole('dialog').last().innerText();
  const dlg = pg.getByRole('dialog').last(), val = (l) => dlg.getByLabel(l).first().inputValue();
  check('C10 its sheet shows its numbers', await val('Protein in g') === '14.9' && await val('Calcium in mg') === '192' && !/NaN|undefined/.test(sheet), sheet.slice(0, 600)); await t.shot('541-sheet');
  await pg.keyboard.press('Escape'); await W(500);
  const again = pg.getByRole('dialog'); if (await again.count()) { await pg.goto(pg.url()); await W(2000); await pg.locator('[data-tour=tab-intake]').click(); await W(900); await pg.meals(); }
  await pg.getByRole('button', { name: 'Add to Lunch' }).click(); await W(700);
  await pg.getByRole('button', { name: 'Scan a barcode' }).last().click(); await W(500);
  await pg.getByRole('dialog').last().locator('input').first().fill(CODE); await pg.keyboard.press('Enter'); await W(1200);
  const found = await pg.getByRole('dialog', { name: 'Barcode' }).innerText();
  check('C11 its barcode finds the built-in item, not a web lookup', found.includes(NAME) && !/Open Food Facts/.test(found), found); await t.shot('542-barcode');
  check('no app errors', !t.errs.length, t.errs); await t.b.close();
})().catch(e => { console.log('FAIL ' + String(e.stack || e).slice(0, 900)); process.exit(1); });
