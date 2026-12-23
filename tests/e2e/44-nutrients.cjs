const { open } = require('./lib.cjs');
// Plain foods come with USDA's vitamins and minerals, built in; hawker dishes with estimates marked ≈;
// and foods logged or saved with blanks can have them filled, never changing a number that's there.
const foods = require('../../sg-foods.json');
const tmpl = (name) => { const r = foods.items.find(x => x[1] === name), n = {}; r[8].forEach((v, i) => { if (v != null) n[foods.keys[i]] = v; }); if (r[7]) n.fluid = r[7]; return n; };
const pick = (n, ks) => Object.fromEntries(ks.map(k => [k, n[k]]));
const MAIN = ['kcal', 'protein', 'fat', 'satfat', 'carbs', 'sugar', 'fiber', 'sodium'];
const BAN = tmpl('Banana'), CKT = tmpl('Char kway teow');
const half = (n) => Object.fromEntries(Object.entries(n).map(([k, v]) => [k, v / 2]));
const seed = `(() => {
  const db = window.__db, d = new Date(), at = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const e = (id, name, n, src, qty) => ({ id, owner: 'me', day: at, slot: 'breakfast', name, qty: qty || 1, base: n, n: Object.fromEntries(Object.entries(n).map(([k, v]) => [k, v * (qty || 1)])), src, photos: [], place_id: null, visit_id: null, created_at: at + 'T01:00:00Z' });
  db.intake_entries = [
    e('ban', 'Banana', ${JSON.stringify({ ...half(pick(BAN, MAIN)), potassium: 999 })}, 'Yours', 2),
    e('ckt', 'Char kway teow', ${JSON.stringify(pick(CKT, MAIN))}, 'SG FoodID'),
    e('odd', 'Banana', { kcal: 450, protein: 0, carbs: 75, fat: 15 }, 'Open Food Facts'),
  ];
  db.products = [{ id: 'p1', owner: 'me', name: 'Banana', brand: '', serving: '1 fruit', n: { kcal: 450, protein: 0, carbs: 75, fat: 15 }, shared: false, created_at: at + 'T00:00:00Z', updated_at: at + 'T00:00:00Z' }];
  db.intake_settings = [{ owner: 'me', settings: { itemVersions: 1 } }];
})();`;
(async () => {
  // the data itself: a plain food reads as USDA has it (and Google shows it)
  const near = (a, b, p) => Math.abs(a - b) <= b * (p || 0.02);
  const t = await open({ seed }); const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 500);
  check('N1 a medium banana, 118 g: 105 kcal, 422 mg potassium, 0.43 mg B6, 32 mg magnesium', near(BAN.kcal, 105) && near(BAN.potassium, 422) && near(BAN.b6, 0.43) && near(BAN.magnesium, 32) && near(BAN.vitc, 10.3), BAN);
  const u = foods.items.filter(x => x[5] === 'U'), need = ['potassium', 'calcium', 'iron', 'magnesium', 'phosphorus', 'zinc', 'copper'];
  check('N2 every everyday food has its minerals', u.length > 150 && u.every(x => need.every(k => x[8][foods.keys.indexOf(k)] != null)), u.filter(x => !need.every(k => x[8][foods.keys.indexOf(k)] != null)).map(x => x[1]));

  await pg.locator('[data-tour=tab-intake]').click(); await W(1500); await pg.meals();
  const card = pg.getByRole('region', { name: 'Missing vitamins and minerals' });
  check('N3 Intake offers to fill the blanks, and leaves out the food that isn’t really a banana', /2 foods you logged have blanks.*some are estimates/.test(await card.innerText()), await card.innerText());
  await t.shot('440-fill-gaps');
  await card.getByRole('button', { name: 'Fill them in' }).click(); await W(1200);
  const rows = await db(() => Object.fromEntries(window.__db.intake_entries.map(r => [r.id, r])));
  check('N4 blanks filled for the amount had; a number already there is kept', near(rows.ban.base.magnesium, BAN.magnesium / 2) && near(rows.ban.n.magnesium, BAN.magnesium) && rows.ban.base.potassium === 999 && near(rows.ban.n.b6, BAN.b6), rows.ban);
  check('N5 a hawker dish gets the list’s; main numbers unchanged', rows.ckt.n.potassium === CKT.potassium && rows.ckt.n.kcal === CKT.kcal && rows.ckt.src === 'SG FoodID', rows.ckt.n);
  check('N6 the odd one is untouched, and the card goes', Object.keys(rows.odd.base).length === 4 && await card.count() === 0);

  // search: the plain fruit first, and its page has every number
  await pg.getByRole('button', { name: 'Add to Lunch' }).click(); await W(800);
  await t.find().fill('bananas'); await W(800);
  const row = pg.getByRole('button', { name: /^Banana USDA/ }).first();
  const txt = (await row.innerText()).replace(/\s+/g, ' ');
  check('N7 “bananas” finds Banana, with its potassium', /USDA · 1 medium, peeled \(118 g\) · 422 mg potassium/.test(txt) && /105/.test(txt), txt);
  await t.shot('441-everyday');
  await row.click(); await W(700);
  const dlg = pg.getByRole('dialog', { name: 'Add a food' });
  check('N8 its page: potassium, magnesium and vitamin A filled', await dlg.getByLabel('Potassium in mg').inputValue() === '422' && await dlg.getByLabel('Magnesium in mg').inputValue() !== '' && await dlg.getByLabel('Vitamin A in µg').inputValue() !== '');
  check('N9 nothing to offer on a page that has them all', await dlg.getByRole('region', { name: /^USDA numbers/ }).count() === 0);
  await dlg.getByRole('button', { name: 'Back to log' }).click(); await W(600);

  // a new food typed by name: USDA's numbers on offer, for the grams typed
  await t.find().fill(''); await W(300);
  await pg.getByRole('button', { name: /New food/ }).first().click(); await W(700);
  await dlg.getByLabel('Item name').fill('Boiled egg'); await dlg.getByLabel('One serving').fill('100 g'); await W(500);
  const facts = dlg.getByRole('region', { name: 'USDA numbers for Egg, hard-boiled' });
  check('N10 a typed name brings USDA’s numbers, for its grams', /100 g: 155 kcal, 126 mg potassium|100 g: 15[56] kcal/.test(await facts.innerText()), await facts.innerText());
  await t.shot('442-facts');
  await facts.getByRole('button', { name: 'Use these numbers' }).click(); await W(400);
  check('N11 one tap fills the page', near(parseFloat(await dlg.getByLabel('Vitamin B12 in µg').inputValue()), 1.11, 0.05) && await facts.count() === 0, await dlg.getByLabel('Vitamin B12 in µg').inputValue());
  await dlg.getByRole('button', { name: 'Back to log' }).click(); await W(600);

  // a saved item with wrong numbers: put right from its page
  await pg.getByRole('tab', { name: 'Items' }).click(); await W(500);
  await pg.getByRole('button', { name: /^Edit Banana/ }).first().click(); await W(700);
  const item = pg.getByRole('dialog', { name: /^Item: Banana/ });
  await item.getByRole('region', { name: 'USDA numbers for Banana' }).getByRole('button', { name: 'Use all of these' }).click(); await W(300);
  await item.getByRole('button', { name: 'Save', exact: true }).click(); await W(800);
  const p = await db(() => window.__db.products.find(x => x.id === 'p1'));
  check('N12 the saved item now has USDA’s', p.n.kcal === BAN.kcal && p.n.potassium === BAN.potassium && p.serving === '1 fruit', p.n);
  await pg.getByRole('dialog', { name: 'Log food' }).getByRole('button', { name: 'Close' }).click(); await W(600);

  // an estimate says so
  const est = foods.items.find(x => x[1] === 'Char kway teow')[10] || [];
  await pg.getByRole('button', { name: 'Add to Lunch' }).click(); await W(800);
  await t.find().fill('char kway teow'); await W(700);
  await pg.getByRole('button', { name: 'Edit Char kway teow before adding' }).first().click(); await W(700);
  const note = dlg.getByRole('note').filter({ hasText: 'Worked out from the dish’s ingredients' });
  check('N13 estimates are marked and named; measured ones aren’t', est.length > 0 && await note.count() === 1 && /Magnesium/.test(await note.innerText()) && !/Sodium|Protein/.test(await note.innerText()), est);
  await note.scrollIntoViewIfNeeded(); await t.shot('443-estimates');
  check('no page errors', t.errs.length === 0, t.errs);
  await t.b.close();
})();
