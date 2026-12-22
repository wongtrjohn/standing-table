const { open } = require('./lib.cjs');
// OmegaRx in the catalogue as its bottle prints it, per 4 capsules, with fish oil, EPA and DHA as
// nutrients of their own: logged, added up, pasted from a label, and as goals never called official.
const LABEL = `Supplement Facts
Serving Size 4 Capsules
Servings Per Container 30
Amount Per Serving %Daily Value*
Calories 40
Total Fat 4g 5%
Protein <1 g 2%
Fish Oil Concentrate 4000mg †
EPA (Eicosapentaenoic Acid) 1600mg †
DHA (Docosahexaenoic Acid) 800mg †`;
const MIX = `Supplement Facts
Amount Per Serving of 2 capsules
Vitamin A (as beta-carotene, ........ 5,000 IU
acetate)
Vitamin C (as ascorbic acid, .......... 470 mg
calcium & niacinamide ascorbates)
Vitamin D3 (as cholecalciferol) ...... 2000 IU
Vitamin E (as D-alpha tocopheryl .... 67 mg
succinate, D-alpha tocopherol)
Vitamin B1 (as thiamine HCl) ........... 75 mg
Vitamin B2 (as riboflavin, ................. 50 mg
riboflavin 5'-phosphate)
Niacin (as niacinamide, ................... 50 mg*
niacinamide ascorbate)
Vitamin B6 (as pyridoxine HCl, ........ 75 mg
pyridoxal 5'-phosphate)
Folate ............. 680 mcg*
(as L-5-methyltetrahydrofolate calcium salt)
Vitamin B12 (as methylcobalamin) .. 300 mcg
Biotin ............ 300 mcg
Pantothenic acid (as D-calcium ....... 50 mg
pantothenate)
Iodine (as potassium iodide) ........ 150 mcg
Magnesium (as magnesium oxide) .. 100 mg
Zinc (as zinc citrate, L-OptiZinc® ...... 25 mg
zinc mono-L-methionine sulfate)
Selenium [as sodium selenite, ..... 200 mcg
SelenoExcell® high selenium yeast,
Se-methyl L-selenocysteine]
Manganese (as manganese ............. 2 mg
citrate, gluconate)
Chromium [as Crominex® 3+ ....... 200 mcg
chromium stabilized with Capros® amla
extract (fruit), PrimaVie® Shilajit]
Molybdenum (as molybdenum ..... 100 mcg
amino acid chelate)
Inositol ......... 50 mg
Alpha lipoic acid ......... 25 mg
Natural mixed tocopherols ......... 20 mg
(providing gamma, delta, alpha, beta)
Bio-Quercetin® Proprietary Blend .... 14 mg
Marigold extract [std. to 5 mg ...... 11.12 mg
trans-lutein, 155 mcg trans-zeaxanthin]
Apigenin ........ 5 mg
Boron (as boron amino acid chelate) ... 3 mg
Lycopene [as LycoBeads®] ......... 1 mg`;
const MIXN = { vita: 1500, vitc: 470, vitd: 50, vite: 67, b1: 75, b2: 50, niacin: 50, b6: 75, folate: 680, b12: 300, biotin: 300, panto: 50, iodine: 150, magnesium: 100, zinc: 25, selenium: 200, manganese: 2, chromium: 200, molybdenum: 100, inositol: 50, lipoic: 25, mixtoc: 20, apigenin: 5, boron: 3, lycopene: 1 };
const WANT = { kcal: 40, protein: 1, fat: 4, fishoil: 4000, epa: 1600, dha: 800 };
(async () => {
  const t = await open(); const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 500);
  const eq = (a, b) => JSON.stringify(Object.entries(a || {}).sort()) === JSON.stringify(Object.entries(b).sort());
  const r = await pg.evaluate((l) => ({ s: PRODUCT_SAMPLES.find(x => x.id === 'sample-omegarx'), p: labelColumn(parseLabelText(l), 0), both: parseLabelText('EPA + DHA 600 mg\nCalories 10'), orders: ['us', 'sg'].map(o => LABEL_ORDERS[o].filter(k => /fishoil|epa|dha/.test(k)).length) }), LABEL);
  check('O1 every value as on the bottle, per 4 capsules', eq(r.s.n, WANT) && r.s.serving === '4 capsules', r.s);
  check('O2 pasting the label reads the same', eq(r.p, WANT), r.p);
  check('O3 one number for EPA + DHA together isn’t put under either', !r.both.rows.epa && !r.both.rows.dha && r.both.notes.untracked.length === 1, r.both);
  await pg.locator('[data-tour=tab-intake]').click(); await W(1000);
  await pg.getByRole('button', { name: 'Add to Breakfast' }).click(); await W(700);
  await pg.getByRole('tab', { name: 'Items' }).click(); await W();
  const it = pg.locator('button', { hasText: 'OmegaRx Fish Oil (Dr. Sears Zone)' }).first();
  check('O4 it’s in Items, without a sample tag', await it.count() === 1 && /Zone Labs · 4 capsules/.test(await it.innerText()) && !/sample/.test(await it.innerText()), await it.innerText().catch(() => ''));
  await it.scrollIntoViewIfNeeded(); await t.shot('330-catalogue');
  await it.click(); await W(400); await pg.getByRole('button', { name: /^Add to breakfast/ }).click(); await W(900);
  const row = await db(() => __db.intake_entries.find(e => /OmegaRx/.test(e.name)));
  check('O5 one tap logs the full serving', row && Number(row.qty) === 1 && eq(row.n, WANT), row);
  const bf = pg.getByRole('button', { name: /^Breakfast/ }).first(); if (await bf.getAttribute('aria-expanded') !== 'true') { await bf.click(); await W(600); }
  await pg.getByRole('button', { name: /Change or remove OmegaRx/ }).click(); await W(600);
  const sheet = await pg.getByRole('dialog').last().innerText().catch(() => '');
  check('O6 its sheet shows fish oil, EPA and DHA', /Fish oil/.test(sheet) && /EPA/.test(sheet) && /DHA/.test(sheet), sheet.slice(0, 500)); await t.shot('331-sheet');
  const g = await pg.evaluate(() => ({ epa: recSummary('epa', { prof: {} }), iron: recSummary('iron', { prof: {} }), info: ['fishoil', 'epa', 'dha'].every(k => NUT_INFO[k] && NUT_INFO[k].src.length && IP[NUT[k].icon]) }));
  check('O7 as a goal: says there’s no official amount; others unchanged', /^no official amount; starts at 125 mg$/.test(g.epa) && !/official/.test(g.iron) && g.info, g);
  const v = await pg.evaluate(() => ({ s: PRODUCT_SAMPLES.find(x => x.id === 'sample-le-d3-25'), p: labelColumn(parseLabelText('Supplement Facts\nServing Size 1 Softgel\nAmount Per Serving % Daily Value\nVitamin D3 25 mcg 125%\n(as cholecalciferol)'), 0) }));
  check('V1 Life Extension Vitamin D3: 25 mcg per softgel, and its label pasted reads the same', eq(v.s.n, { vitd: 25 }) && v.s.serving === '1 softgel' && eq(v.p, { vitd: 25 }), v);
  const h = await pg.evaluate(() => ({ d: hsaLine('vitd'), z: hsaLine('zinc'), mn: hsaLine('manganese'), epa: hsaLine('epa'), n: Object.keys(HSA_MAX).length, bare: Object.keys(NUT_INFO).filter(k => NUT_INFO[k].why.some(w => /(^|[.:] )Upper limit [\d]/.test(w))) }));
  check('H1 Singapore’s HSA limits, first and named; none made up where there isn’t one; the others say whose they are', /Singapore’s limit \(HSA\).* 25 µg a day \(1,000 IU\)/.test(h.d) && / 15 mg a day/.test(h.z) && / 3\.5 mg a day/.test(h.mn) && h.epa === null && h.n === 25 && !h.bare.length, h);
  // the multivitamin
  const m = await pg.evaluate((l) => { const p = parseLabelText(l); return { s: PRODUCT_SAMPLES.find(x => x.id === 'sample-daily-mix'), p: labelColumn(p, 0), notes: p.notes,
    all: NUTS.filter(n => n.more).filter(n => !NUT_INFO[n.k] || !NUT_INFO[n.k].src.every(x => x && /^https:/.test(x[1])) || !IP[n.icon] || !LABEL_ORDERS.us.includes(n.k) || !(nutRec(n.k, null).goal > 0)).map(n => n.k),
    sg: ['b1', 'b2', 'niacin'].map(k => nutRec(k, { sex: 'f', age: 62, std: 'sg' }).goal), us: ['b1', 'b2', 'niacin', 'chromium'].map(k => nutRec(k, { sex: 'f', age: 62 }).goal),
    ve: ['Vitamin E (d-alpha) 100 IU', 'Vitamin E (dl-alpha) 100 IU', 'Vitamin E 100 IU'].map(x => labelColumn(parseLabelText(x), 0).vite || null) }; }, MIX);
  check('D1 Enhanced Daily Mix: every value on the bottle, per 2 capsules', eq(m.s.n, { ...MIXN, quercetin: 5, lutein: 5, zeaxanthin: 155 }) && m.s.serving === '2 capsules', m.s.n);
  check('D2 its label pasted, names running over lines, reads the same; blends and extracts are listed as not used', eq(m.p, MIXN) && m.notes.untracked.length >= 2 && !m.notes.unplaced.length, [m.p, m.notes]);
  check('D3 every new nutrient has a goal, an explanation with sources, an icon and a place in the label order', !m.all.length, m.all);
  check('D4 Singapore’s and the US values by sex and age; vitamin E in IU only when natural or synthetic is said', m.sg.join() === '0.8,1.2,13.2' && m.us.join() === '1.1,1.1,14,20' && m.ve[0] === 67 && m.ve[1] === 45 && m.ve[2] === null, [m.sg, m.us, m.ve]);
  await pg.keyboard.press('Escape'); await W(500);
  await pg.goto(pg.url()); await W(2500); await pg.locator('[data-tour=tab-intake]').click(); await W(1000);
  await pg.getByRole('button', { name: 'Add to Breakfast' }).click(); await W(700);
  await pg.getByRole('tab', { name: 'Items' }).click(); await W();
  const d3 = pg.locator('button', { hasText: 'Vitamin D3 25 mcg (1,000 IU)' }).first(); await d3.scrollIntoViewIfNeeded(); await t.shot('336-d3');
  check('V2 it’s in Items', /Life Extension · 1 softgel/.test(await d3.innerText()) && !/sample/.test(await d3.innerText()));
  const dm = pg.locator('button', { hasText: 'Enhanced Daily Mix' }).first(); await dm.scrollIntoViewIfNeeded(); await dm.click(); await W(400); await t.shot('333-mix-picked');
  await pg.getByRole('button', { name: /^Add to breakfast/ }).click(); await W(900);
  const b2 = pg.getByRole('button', { name: /^Breakfast/ }).first(); if (await b2.getAttribute('aria-expanded') !== 'true') { await b2.click(); await W(600); }
  const mr = pg.getByRole('button', { name: /Change or remove Enhanced Daily Mix/ }); const body = await pg.locator('body').innerText();
  check('D7 logged with no calories: nothing on the screen reads NaN or undefined', await mr.count() === 1 && !/NaN|undefined/.test(body)); await mr.scrollIntoViewIfNeeded(); await t.shot('334-logged');
  await mr.click(); await W(600); await t.shot('335-mix-sheet'); await pg.keyboard.press('Escape'); await W(500);
  await pg.goto(pg.url()); await W(2500); await pg.locator('[data-tour=tab-intake]').click(); await W(1000);
  await pg.getByRole('button', { name: 'Add to Breakfast' }).click(); await W(700); await pg.getByRole('tab', { name: 'Items' }).click(); await W();
  await pg.getByRole('button', { name: /^New$/ }).click(); await W(700);
  const more = pg.getByRole('button', { name: /More vitamins, minerals and supplements \(22\)/ });
  check('D5 a new item’s form stays short: the new ones are folded away', await more.count() === 1 && await pg.getByLabel('Zinc in mg').count() === 1 && await pg.getByLabel('Selenium in µg').count() === 0);
  await pg.getByLabel('Item name').fill('Selenium tablets'); await more.click(); await W(300);
  await pg.getByLabel('Selenium in µg').fill('100'); await W(200); await pg.getByLabel('Selenium in µg').scrollIntoViewIfNeeded(); await t.shot('332-form');
  await pg.getByRole('button', { name: /^Save/ }).last().click(); await W(900);
  check('D6 an item with no calories can be saved', await db(() => (__db.products || []).some(p => p.name === 'Selenium tablets' && Number(p.n.selenium) === 100)), await db(() => (__db.products || []).map(p => [p.name, p.n])));
  await pg.goto(pg.url()); await W(2500); await pg.locator('[data-tour=tab-intake]').click(); await W(800);
  await pg.evaluate(() => { const el = document.createElement('div'); el.id = 'why'; el.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#fff;padding:16px;overflow:auto'; document.body.appendChild(el); ReactDOM.createRoot(el).render(React.createElement(NutWhy, { k: 'zinc', prof: {} })); }); await W(300);
  check('H2 it leads the explanation, with its source', /Per kg[\s\S]*Singapore’s limit \(HSA\)[\s\S]*RDA[\s\S]*Sources\s*Singapore HSA/.test(await pg.locator('#why').innerText()), await pg.locator('#why').innerText()); await t.shot('337-why');
  check('no app errors', !t.errs.length, t.errs); await t.b.close();
})().catch(e => { console.log('FAIL ' + String(e.stack || e).slice(0, 900)); process.exit(1); });
