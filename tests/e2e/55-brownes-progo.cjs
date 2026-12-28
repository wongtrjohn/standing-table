const { open } = require('./lib.cjs');
// The built-in Brownes ProGo strawberry pouch matches its label (checked line by line against a photo,
// 28 Dec 2026): pasted, logged and found by its barcode.
const LABEL = `NUTRITION INFORMATION
Servings Per Pack: 1 Serving Size: 150 g
AVG. QUANTITY PER SERVE AVG. QUANTITY PER 100 g
Energy 438 kJ (105 Cal) 292 kJ (70 Cal)
Protein 15.0 g 10.0 g
Fat, total 0.5 g 0.3 g
- saturated 0.3 g 0.2 g
Carbohydrate 8.9 g 5.9 g
- sugars, total 3.2 g 2.1 g
- added sugar 0.0 g 0.0 g
Dietary Fibre 2.1 g 1.4 g
Sodium 78 mg 52 mg
Calcium 297 mg (37% RDI*) 198 mg
B. Lactis (BB-12™) 1.5 billion cfu# (min.) 1 billion cfu# (min.)`;
const WANT = { kcal: 105, protein: 15, fat: 0.5, satfat: 0.3, carbs: 8.9, sugar: 3.2, fiber: 2.1, sodium: 78, calcium: 297 };
const NAME = 'Brownes ProGo High Protein Yogurt Pouch (Strawberry)', CODE = '9300662893264';
(async () => {
  const t = await open(); const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 500);
  const eq = (a, b) => JSON.stringify(Object.entries(a || {}).sort()) === JSON.stringify(Object.entries(b).sort());
  const r = await pg.evaluate(([l, id]) => {
    const p = parseLabelText(l);
    return { item: PRODUCT_SAMPLES.find(x => x.id === id), col: labelColumn(p, 0), per100: labelColumn(p, 1), notes: p.notes,
    };
  }, [LABEL, 'sample-brownes-progo-strawberry']);
  check('B1 the built-in = the pouch, every value', r.item && r.item.core && r.item.name === NAME && eq(r.item.n, WANT), r.item);
  check('B2 pasting the label gives the same (energy is in kJ there); added sugar doesn’t replace the total, and the probiotic line fills nothing', eq({ ...r.col, kcal: Math.round(r.col.kcal) }, WANT) && !r.notes.unplaced.length, [r.col, r.notes]);
  check('B3 and per 100 g', r.per100.protein === 10 && r.per100.sugar === 2.1 && r.per100.calcium === 198, r.per100);
  await pg.locator('[data-tour=tab-intake]').click(); await W(1000); await pg.meals();
  await pg.getByRole('button', { name: 'Add to Breakfast' }).click(); await W(700);
  await pg.getByRole('tab', { name: 'Items' }).click(); await W();
  const it = pg.locator('button', { hasText: NAME }).first();
  check('B8 it’s in Items, without a sample tag', /1 pouch · 150 g/.test(await it.innerText()) && !/sample/i.test(await it.innerText()));
  await it.scrollIntoViewIfNeeded(); await t.shot('550-item'); await it.click(); await W(900); await t.done();
  const row = await db(() => __db.intake_entries.find(e => /ProGo/.test(e.name)));
  check('B9 one tap logs one pouch', row && Number(row.qty) === 1 && eq(row.n, WANT), row);
  const bf = pg.getByRole('button', { name: /^Breakfast/ }).first(); if (await bf.getAttribute('aria-expanded') !== 'true') { await bf.click(); await W(600); }
  await pg.getByRole('button', { name: /Change or remove Brownes ProGo/ }).click(); await W(600);
  const sheet = await pg.getByRole('dialog').last().innerText();
  const dlg = pg.getByRole('dialog').last(), val = (l) => dlg.getByLabel(l).first().inputValue();
  check('B10 its sheet shows its numbers', await val('Protein in g') === '15' && await val('Calcium in mg') === '297' && !/NaN|undefined/.test(sheet), sheet.slice(0, 600)); await t.shot('551-sheet');
  await pg.keyboard.press('Escape'); await W(500);
  const again = pg.getByRole('dialog'); if (await again.count()) { await pg.goto(pg.url()); await W(2000); await pg.locator('[data-tour=tab-intake]').click(); await W(900); await pg.meals(); }
  await pg.getByRole('button', { name: 'Add to Lunch' }).click(); await W(700);
  await pg.getByRole('button', { name: 'Scan a barcode' }).last().click(); await W(500);
  await pg.getByRole('dialog').last().locator('input').first().fill(CODE); await pg.keyboard.press('Enter'); await W(1200);
  const found = await pg.getByRole('dialog', { name: 'Barcode' }).innerText();
  check('B11 its barcode finds the built-in item, not a web lookup', found.includes(NAME) && !/Open Food Facts/.test(found), found); await t.shot('552-barcode');
  check('no app errors', !t.errs.length, t.errs); await t.b.close();
})().catch(e => { console.log('FAIL ' + String(e.stack || e).slice(0, 900)); process.exit(1); });
