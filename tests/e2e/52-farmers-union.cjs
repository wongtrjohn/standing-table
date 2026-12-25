const { open } = require('./lib.cjs');
// The built-in Farmers Union blueberry pouch matches its label (checked line by line against a photo,
// 25 Dec 2026): pasted, logged and found by its barcode.
const LABEL = `NUTRITION INFORMATION
SERVINGS PER PACKAGE: 1 SERVING SIZE: 150 g
ENERGY 473 kJ (113 Cal) 5% 315 kJ (75 Cal)
PROTEIN 15.3 g 31% 10.2 g
- 9 ESSENTIAL
AMINO ACIDS 6.5 g 4.3 g
FAT, TOTAL 3.9 g 6% 2.6 g
- SATURATED 2.5 g 11% 1.7 g
CARBOHYDRATE 4.1 g 1% 2.7 g
- SUGARS, TOTAL 3.4 g 4% 2.3 g
- ADDED SUGAR 0.0 g 0.0 g
DIETARY FIBRE 0.0 g 0% 0.0 g
SODIUM 93 mg 4% 62 mg
CALCIUM 356 mg 45% RDI* 237 mg`;
const WANT = { kcal: 113, protein: 15.3, fat: 3.9, satfat: 2.5, carbs: 4.1, sugar: 3.4, fiber: 0, sodium: 93, calcium: 356 };
const NAME = 'Farmers Union Greek Style High Protein Yogurt Pouch (Blueberry)', CODE = '9300658411748';
(async () => {
  const t = await open(); const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 500);
  const eq = (a, b) => JSON.stringify(Object.entries(a || {}).sort()) === JSON.stringify(Object.entries(b).sort());
  const r = await pg.evaluate(([l, id]) => {
    const p = parseLabelText(l);
    return { item: PRODUCT_SAMPLES.find(x => x.id === id), col: labelColumn(p, 0), per100: labelColumn(p, 1), notes: p.notes,
    };
  }, [LABEL, 'sample-farmers-union-blueberry']);
  check('F1 the built-in = the pouch, every value', r.item && r.item.core && r.item.name === NAME && eq(r.item.n, WANT), r.item);
  check('F2 pasting the label gives the same (energy is in kJ there); the amino acid line isn’t read as protein', eq({ ...r.col, kcal: Math.round(r.col.kcal) }, WANT) && !r.notes.unplaced.length, [r.col, r.notes]);
  check('F3 and per 100 g', r.per100.protein === 10.2 && r.per100.sugar === 2.3 && r.per100.calcium === 237, r.per100);
  await pg.locator('[data-tour=tab-intake]').click(); await W(1000); await pg.meals();
  await pg.getByRole('button', { name: 'Add to Breakfast' }).click(); await W(700);
  await pg.getByRole('tab', { name: 'Items' }).click(); await W();
  const it = pg.locator('button', { hasText: NAME }).first();
  check('F8 it’s in Items, without a sample tag', /1 pouch · 150 g/.test(await it.innerText()) && !/sample/i.test(await it.innerText()));
  await it.scrollIntoViewIfNeeded(); await t.shot('520-item'); await it.click(); await W(900); await t.done();
  const row = await db(() => __db.intake_entries.find(e => /Farmers Union/.test(e.name)));
  check('F9 one tap logs one pouch', row && Number(row.qty) === 1 && eq(row.n, WANT), row);
  const bf = pg.getByRole('button', { name: /^Breakfast/ }).first(); if (await bf.getAttribute('aria-expanded') !== 'true') { await bf.click(); await W(600); }
  await pg.getByRole('button', { name: /Change or remove Farmers Union/ }).click(); await W(600);
  const sheet = await pg.getByRole('dialog').last().innerText();
  const dlg = pg.getByRole('dialog').last(), val = (l) => dlg.getByLabel(l).first().inputValue();
  check('F10 its sheet shows its numbers', await val('Protein in g') === '15.3' && await val('Calcium in mg') === '356' && !/NaN|undefined/.test(sheet), sheet.slice(0, 600)); await t.shot('521-sheet');
  await pg.keyboard.press('Escape'); await W(500);
  const again = pg.getByRole('dialog'); if (await again.count()) { await pg.goto(pg.url()); await W(2000); await pg.locator('[data-tour=tab-intake]').click(); await W(900); await pg.meals(); }
  await pg.getByRole('button', { name: 'Add to Lunch' }).click(); await W(700);
  await pg.getByRole('button', { name: 'Scan a barcode' }).last().click(); await W(500);
  await pg.getByRole('dialog').last().locator('input').first().fill(CODE); await pg.keyboard.press('Enter'); await W(1200);
  const found = await pg.getByRole('dialog', { name: 'Barcode' }).innerText();
  check('F11 its barcode finds the built-in item, not a web lookup', found.includes(NAME) && !/Open Food Facts/.test(found), found); await t.shot('522-barcode');
  check('no app errors', !t.errs.length, t.errs); await t.b.close();
})().catch(e => { console.log('FAIL ' + String(e.stack || e).slice(0, 900)); process.exit(1); });
