const { open } = require('./lib.cjs');
// The built-in Ensure Plus and Resource 2.0 match their pack labels (checked line by line against
// photos, 21 Dec 2026), and pasting either label gives the same numbers: both of Ensure's vitamin A
// lines (palmitate 0.3 µg/IU + beta-carotene 0.1 µg RE/IU), vitamin D 159 IU ÷ 40, copper in mcg.
const ENS = `Energy kcal 150 356
Energy kJ 632 1497
Protein g 6.25 14.81
Fat g 4.92 11.66
Saturated fatty acids g 0.59 1.40
Monounsaturated fatty acids g 2.25 5.33
Polyunsaturated fatty acids g 0.95 2.25
Linoleic acid (Omega-6) g 0.84 1.99
a-Linolenic acid (Omega-3) mg 105 249
Trans fatty acids g 0.02 0.05
Cholesterol mg 3 7
Carbohydrate g 20.20 47.9
Sugars g 4.8 11.4
Sucrose g 2.45 5.81
Lactose g <0.2 <0.5
Vitamin A (Palmitate) IU 292 692
Vitamin A (Beta Carotene) IU 292 692
Vitamin D3 IU 67 159
Vitamin E IU 3.6 8.5
Vitamin K1 mcg 12 28
Vitamin C mg 12 28
Folic acid mcg 33 78
Vitamin B1 mg 0.15 0.36
Vitamin B2 mg 0.27 0.64
Vitamin B6 mg 0.27 0.64
Vitamin B12 mcg 0.65 1.54
Niacin mg NE 2.6 6.2
Pantothenic acid mg 1.1 2.6
Biotin mcg 6.0 14
Choline mg 55 130
Sodium mg 120 284
Potassium mg 200 474
Chloride mg 110 261
Calcium mg 117 277
Phosphorus mg 92 218
Magnesium mg 30 71
Iron mg 2.1 5.0
Zinc mg 1.6 3.8
Manganese mg 0.50 1.2
Copper mcg 180 427
Iodine mcg 22 52
Selenium mcg 8.3 19.7
Chromium mcg 7.5 17.8
Molybdenum mcg 16 38`;
const RES = `Energy kcal 200 400
Energy kJ 840 1680
Fat g 8.7 17.4
Saturates g 1.1 2.2
Monounsaturates g 5.0 10
Polyunsaturates g 2.3 4.6
Carbohydrate g 21.4 42.8
Sugars g 5.6 11.2
Fibre g 0.0 0.0
Protein g 9.0 18
Sodium mg 110 220
Potassium mg 190 380
Chloride mg 100 200
Calcium mg 175 350
Phosphorus mg 120 240
Magnesium mg 20 40
Iron mg 1.3 2.6
Zinc mg 1.4 2.8
Copper mg 0.15 0.30
Manganese µg 280 560
Fluoride mg 0.075 0.15
Selenium µg 6.2 12.4
Chromium µg 3.2 6.4
Molybdenum µg 8.7 17.4
Iodine µg 16 32
Vitamin A µg RE 144 288
Vitamin D µg 1.7 3.4
Vitamin E mg TE 3.5 7.0
Vitamin K µg 13 26
Vitamin C mg 15 30
Thiamin mg 0.17 0.34
Riboflavin mg 0.19 0.38
Niacin mg 0.80 1.60
Niacin equivalent mg NE 2.6 5.2
Vitamin B6 mg 0.30 0.60
Folic acid µg 35 70
Vitamin B12 µg 0.27 0.54
Biotin µg 6.1 12.2
Pantothenic acid mg 0.77 1.54`;
(async () => {
  const t = await open(); const { check } = t;
  const ENSURE = { kcal: 356, fluid: 237, protein: 14.81, fat: 11.66, satfat: 1.4, carbs: 47.9, sugar: 11.4, sodium: 284, potassium: 474, calcium: 277, phosphorus: 218, magnesium: 71, iron: 5, zinc: 3.8, copper: 0.427, manganese: 1.2, vita: 276.8, vitd: 3.975, vitk: 28, vitc: 28, b6: 0.64, folate: 78, b12: 1.54, b1: 0.36, b2: 0.64, niacin: 6.2, panto: 2.6, biotin: 14, iodine: 52, selenium: 19.7, chromium: 17.8, molybdenum: 38 };
  const RESOURCE = { kcal: 400, fluid: 200, protein: 18, fat: 17.4, satfat: 2.2, carbs: 42.8, sugar: 11.2, fiber: 0, sodium: 220, potassium: 380, calcium: 350, phosphorus: 240, magnesium: 40, iron: 2.6, zinc: 2.8, copper: 0.3, manganese: 0.56, vita: 288, vitd: 3.4, vitk: 26, vitc: 30, b6: 0.6, folate: 70, b12: 0.54, vite: 7, b1: 0.34, b2: 0.38, niacin: 5.2, panto: 1.54, biotin: 12.2, iodine: 32, selenium: 12.4, chromium: 6.4, molybdenum: 17.4 };
  const r = await t.pg.evaluate(([a, b]) => {
    const out = {};
    for (const [nm, txt] of [['ensure', a], ['resource', b]]) { const p = parseLabelText(txt); out[nm] = { col: labelColumn(p, 1), per100: labelColumn(p, 0), skipped: p.skipped, notes: p.notes }; }
    out.samples = {}; PRODUCT_SAMPLES.forEach(x => { out.samples[x.id] = x.n; });
    return out;
  }, [ENS, RES]);
  const same = (a, b, skip) => { const bad = []; Object.keys(b).forEach(k => { if (skip && skip.includes(k)) return; if (Math.abs(Number(a[k]) - b[k]) > 1e-9) bad.push(k + ': ' + a[k] + ' ≠ ' + b[k]); }); Object.keys(a).forEach(k => { if (!(k in b)) bad.push(k + ' extra'); }); return bad; };
  let bad = same(r.samples['sample-ensure-plus'], ENSURE);
  check('E1 built-in Ensure Plus = the pack, every value', !bad.length, bad);
  bad = same(r.samples['sample-resource-2'], RESOURCE);
  check('R1 built-in Resource 2.0 = the bottle, every value', !bad.length, bad);
  bad = same(r.ensure.col, ENSURE, ['fluid']);
  check('E2 pasting the Ensure label gives the same (both vitamin A lines, D from IU, copper from mcg)', !bad.length && r.ensure.col.fluid == null, bad);
  check('E3 per 100 ml too: vitamin A 292 IU × 0.3 + 292 IU × 0.1 = 116.8 µg', r.ensure.per100.vita === 116.8 && r.ensure.per100.vitd === 1.675 && r.ensure.per100.copper === 0.18, r.ensure.per100);
  bad = same(r.resource.col, RESOURCE, ['fluid']);
  check('R2 pasting the Resource label gives the same (manganese from µg)', !bad.length, bad);
  const eu = r.ensure.notes.untracked, ru = r.resource.notes.untracked;
  const wantE = ['Monounsaturated fatty acids', 'Polyunsaturated fatty acids', 'Linoleic acid (Omega-6)', 'a-Linolenic acid (Omega-3)', 'Trans fatty acids', 'Cholesterol', 'Sucrose', 'Lactose', 'Vitamin E', 'Choline', 'Chloride']; // vitamin E: IU, natural or synthetic not said
  check('U1 Ensure: every line not used is listed as not tracked (and mono/poly fat aren’t read as saturated)', wantE.every(x => eu.includes(x)) && eu.length === wantE.length && !eu.some(x => /^Energy/.test(x)), eu);
  const wantR = ['Monounsaturates', 'Polyunsaturates', 'Chloride', 'Fluoride'];
  check('U2 Resource: the same', wantR.every(x => ru.includes(x)) && ru.length === wantR.length, ru);
  check('U3 nothing left out of either, no less-than values on tracked nutrients', !r.ensure.notes.unplaced.length && !r.resource.notes.unplaced.length && !r.ensure.notes.lessThan.length, [r.ensure.notes, r.resource.notes]);
  // a jumbled paste (as from a curved bottle) and a less-than value
  const j = await t.pg.evaluate(() => parseLabelText('Energy kcal 200 400\nProtein g 9.0 18\nSugars g <0.5 <1\nVitamin K µg 13\nCalcium mg 175 350 99\nFluoride mg 16 32').notes);
  check('U4 a line with the wrong number of values is named as left out; a “<” value is flagged', j.unplaced.some(x => x.k === 'calcium' && /Calcium mg 175 350 99/.test(x.line)) && j.lessThan.some(x => x.k === 'sugar') && j.untracked.includes('Fluoride'), j);
  // small amounts: "D 3.4 µg" isn't vitamin D3 with 4 µg, ".5 mg" isn't 5, "Fat, total" is fat
  const P = 'Energy kcal 200 400\nProtein g 9 18\nFat g 4 8\n';
  const small = [
    ['Vitamin D 3.4 µg', 'vitd', [3.4]], ['Vitamin D 2.0 µg', 'vitd', [2]], ['Vitamin D 2 µg', 'vitd', [2]], ['Vitamin D 3µg', 'vitd', [3]], ['Vitamin D 2 10%', 'vitd', [2]], ['Vitamin D 3,4 µg', 'vitd', [3.4]],
    ['Vitamin D 2.5 5.0 µg', 'vitd', [2.5, 5]], ['Vitamin D 2 µg 4 µg', 'vitd', [2, 4]], ['Vitamin K 1.5 mcg', 'vitk', [1.5]], ['Vitamin K 2 mcg', 'vitk', [2]],
    ['Vitamin D3 10 µg', 'vitd', [10]], ['Vitamin D 3 10 µg', 'vitd', [10]], ['Vitamin D-3 10 µg', 'vitd', [10]], ['Vitamin D3 2.5 µg', 'vitd', [2.5]], ['Vitamin K 2 (MK-7) 90 mcg', 'vitk', [90]], ['Vitamin K-2 90 mcg', 'vitk', [90]], ['Vitamin D 200 IU', 'vitd', [5]],
    [P + 'Vitamin D 3 6', 'vitd', [3, 6]], [P + 'Vitamin D 3 1.7 3.4', 'vitd', [1.7, 3.4]], [P + 'Vitamin D 3 µg 1.7 3.4', 'vitd', [1.7, 3.4]],
    ['Vitamin B 12 µg 0.27 0.54', 'b12', [0.27, 0.54]], ['Vitamin B6 0.3 mg', 'b6', [0.3]], ['Vitamin B2 .5 mg', 'b2', [0.5]], ['Iron .5 mg', 'iron', [0.5]], ['Calcium ........350 mg', 'calcium', [350]], ['Calcium . . . .350 mg', 'calcium', [350]],
    ['Fat, total 3.6 g 12.0 g', 'fat', [3.6, 12]], ['Fat, total (g) 3.6 12', 'fat', [3.6, 12]], ['Fat, total <1 g', 'fat', [1]], ['Fiber, total dietary 2.4 g', 'fiber', [2.4]], ['Energy 80 kcal, Fat, total 3.6 g, Protein 4 g', 'fat', [3.6]],
    ['Protein 8 g, total fat 5 g', 'fat', [5]], ['Protein 8 g, total fat 5 g', 'protein', [8]], ['Fatty acids, total saturated 1.2 g', 'satfat', [1.2]], ['Fat, trans 0 g', 'fat', null], ['Sugars, added 2 g', 'sugar', null],
  ];
  const got = await t.pg.evaluate(a => a.map(([x, k]) => parseLabelText(x).rows[k] || null), small);
  const off = small.map(([x, k, want], i) => JSON.stringify(got[i]) === JSON.stringify(want) ? null : x + ' → ' + k + ' ' + JSON.stringify(got[i])).filter(Boolean);
  check('S1 small vitamin D and K amounts, “.5”, “D-3” and “Fat, total” read right (' + small.length + ' lines)', !off.length, off);
  // the paste box shows it
  await t.pg.locator('[data-tour=tab-intake]').click(); await t.pg.waitForTimeout(1200); await t.pg.meals();
  await t.pg.getByRole('button', { name: 'Add to Breakfast' }).click(); await t.pg.waitForTimeout(700);
  await t.pg.getByRole('tab', { name: 'Items' }).click(); await t.pg.waitForTimeout(300);
  await t.pg.getByRole('button', { name: /^New$/ }).click(); await t.pg.waitForTimeout(600);
  await t.pg.getByLabel('Pasted nutrition label').fill('Energy kcal 200 400\nProtein g 9.0 18\nSugars g <0.5 <1\nCalcium mg 175 350 99\nFluoride mg 16 32\nChloride mg 3.5 7.0');
  await t.pg.waitForTimeout(300);
  const note = t.pg.getByRole('note', { name: 'What wasn’t used' });
  const txt = await note.innerText().catch(() => '');
  check('U5 the paste box lists what wasn’t used, and why', /Left out — couldn’t tell which column \(1\)/.test(txt) && /Calcium: “Calcium mg 175 350 99”/.test(txt) && /Read “less than” as that number \(1\)/.test(txt) && /Not tracked in the app \(2\): Fluoride, Chloride/.test(txt), txt);
  await note.scrollIntoViewIfNeeded().catch(() => {}); await t.shot('240-label-not-used');
  // and in the form itself
  await t.pg.getByLabel('Pasted nutrition label').fill('Energy 400 kcal\nFat, total 3.6 g\nVitamin D 3.4 µg\nVitamin K 1.5 µg');
  await t.pg.getByRole('button', { name: 'Fill 4 nutrients' }).click(); await t.pg.waitForTimeout(400);
  const seen = await t.pg.evaluate(() => { const o = {}; document.querySelectorAll('input').forEach(i => { const n = i.getAttribute('aria-label') || ''; if (/^(Fat|Vitamin D|Vitamin K)\b/.test(n)) o[n] = i.value; }); return o; });
  const val = (n) => { const k = Object.keys(seen).find(x => x.startsWith(n)); return k ? seen[k] : null; };
  check('S2 the form gets 3.6 g fat, 3.4 µg vitamin D and 1.5 µg vitamin K', val('Fat') === '3.6' && val('Vitamin D') === '3.4' && val('Vitamin K') === '1.5', seen);
  await t.shot('241-small-amounts');
  check('no app errors', !t.errs.length, t.errs);
  await t.b.close();
})();
