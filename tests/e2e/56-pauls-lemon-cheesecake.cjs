const { open } = require('./lib.cjs');
// The built-in Pauls Plus Protein lemon cheesecake pouch matches its label (checked line by line against a photo,
// 29 Dec 2026): pasted, logged and found by its barcode.
const LABEL = `NUTRITION INFORMATION
Servings per package: 1
Serving size: 150 g
Average quantity per serving Average quantity per 100 g
Energy 435 kJ (104 Cal) 290 kJ (69 Cal)
Protein 15.3 g 10.2 g
Fat, total 0.6 g 0.4 g
- saturated 0.3 g 0.2 g
Carbohydrate 7.2 g 4.8 g
- sugars 5.3 g 3.5 g
Dietary fibre 0.0 g 0.0 g
Sodium 65 mg 43 mg
Calcium 165 mg (21% RDI*) 110 mg
Gluten NIL NIL`;
const WANT = { kcal: 104, protein: 15.3, fat: 0.6, satfat: 0.3, carbs: 7.2, sugar: 5.3, fiber: 0, sodium: 65, calcium: 165 };
const NAME = 'Pauls Plus Protein Yoghurt Pouch (Lemon Cheesecake)', CODE = '9310036244875';
(async () => {
  const t = await open(); const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 500);
  const eq = (a, b) => JSON.stringify(Object.entries(a || {}).sort()) === JSON.stringify(Object.entries(b).sort());
  const r = await pg.evaluate(([l, id]) => {
    const p = parseLabelText(l);
    return { item: PRODUCT_SAMPLES.find(x => x.id === id), col: labelColumn(p, 0), per100: labelColumn(p, 1), notes: p.notes,
    };
  }, [LABEL, 'sample-pauls-plus-lemon-cheesecake']);
  check('P1 the built-in = the pouch, every value', r.item && r.item.core && r.item.name === NAME && eq(r.item.n, WANT), r.item);
  check('P2 pasting the label gives the same (energy is in kJ there); the gluten line fills nothing', eq({ ...r.col, kcal: Math.round(r.col.kcal) }, WANT) && !r.notes.unplaced.length, [r.col, r.notes]);
  check('P3 and per 100 g', r.per100.protein === 10.2 && r.per100.sugar === 3.5 && r.per100.calcium === 110, r.per100);
  await pg.locator('[data-tour=tab-intake]').click(); await W(1000); await pg.meals();
  await pg.getByRole('button', { name: 'Add to Breakfast' }).click(); await W(700);
  await pg.getByRole('tab', { name: 'Items' }).click(); await W();
  const it = pg.locator('button', { hasText: NAME }).first();
  check('P8 it’s in Items, without a sample tag', /1 pouch · 150 g/.test(await it.innerText()) && !/sample/i.test(await it.innerText()));
  await it.scrollIntoViewIfNeeded(); await t.shot('560-item'); await it.click(); await W(900); await t.done();
  const row = await db(() => __db.intake_entries.find(e => /Pauls/.test(e.name)));
  check('P9 one tap logs one pouch', row && Number(row.qty) === 1 && eq(row.n, WANT), row);
  const bf = pg.getByRole('button', { name: /^Breakfast/ }).first(); if (await bf.getAttribute('aria-expanded') !== 'true') { await bf.click(); await W(600); }
  await pg.getByRole('button', { name: /Change or remove Pauls Plus/ }).click(); await W(600);
  const sheet = await pg.getByRole('dialog').last().innerText();
  const dlg = pg.getByRole('dialog').last(), val = (l) => dlg.getByLabel(l).first().inputValue();
  check('P10 its sheet shows its numbers', await val('Protein in g') === '15.3' && await val('Calcium in mg') === '165' && !/NaN|undefined/.test(sheet), sheet.slice(0, 600)); await t.shot('561-sheet');
  await pg.keyboard.press('Escape'); await W(500);
  const again = pg.getByRole('dialog'); if (await again.count()) { await pg.goto(pg.url()); await W(2000); await pg.locator('[data-tour=tab-intake]').click(); await W(900); await pg.meals(); }
  await pg.getByRole('button', { name: 'Add to Lunch' }).click(); await W(700);
  await pg.getByRole('button', { name: 'Scan a barcode' }).last().click(); await W(500);
  await pg.getByRole('dialog').last().locator('input').first().fill(CODE); await pg.keyboard.press('Enter'); await W(1200);
  const found = await pg.getByRole('dialog', { name: 'Barcode' }).innerText();
  check('P11 its barcode finds the built-in item, not a web lookup', found.includes(NAME) && !/Open Food Facts/.test(found), found); await t.shot('562-barcode');
  check('no app errors', !t.errs.length, t.errs); await t.b.close();
})().catch(e => { console.log('FAIL ' + String(e.stack || e).slice(0, 900)); process.exit(1); });
