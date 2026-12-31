const { open } = require('./lib.cjs');
// Nutrient colours and icons. The Intake screen keeps its status colours (met, over, on the way)
// and gives each nutrient its own icon, with a tick or "!" for met or over. Elsewhere a nutrient
// keeps its own colour: the list that opens when you tap it, and the boxes where you type its
// numbers, which line up in columns even on a narrow phone.
(async () => {
  const seed = `(() => {
    const db = window.__db;
    const iso = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const T = iso(0);
    const e = (id, slot, name, n) => ({ id, owner: 'me', day: T, slot, name, qty: 1, base: n, n, created_at: T + 'T1' + id.length + ':00:00Z' });
    db.intake_entries = [
      e('a1', 'lunch', 'Chicken rice', { kcal: 600, protein: 30, carbs: 70, fat: 20, sugar: 3, sodium: 2400, iron: 1.5 }),
      e('a2', 'snack', 'Orange', { kcal: 62, protein: 1.2, carbs: 15, fat: 0.2, sugar: 12, sodium: 0, vitc: 70 }),
    ];
    db.intake_settings = [{ owner: 'me', settings: { setup: true, activeSet: 's1', sets: [{ id: 's1', name: 'Mine', icon: 'leaf', main: 'kcal', show: ['protein', 'carbs', 'fat', 'sodium'],
      items: [{ k: 'kcal', goal: 2000, type: 'target' }, { k: 'protein', goal: 60, type: 'min' }, { k: 'carbs', goal: 260, type: 'max' }, { k: 'fat', goal: 70, type: 'max' }, { k: 'sodium', goal: 2000, type: 'max' }, { k: 'iron', goal: 8, type: 'min' }, { k: 'vitc', goal: 60, type: 'min' }] }] } }];
  })();`;
  const t = await open({ seed }); const { pg, check } = t;
  const W = (ms) => pg.waitForTimeout(ms || 600);
  await pg.locator('[data-tour=tab-intake]').click(); await W(1200); await pg.meals();

  // ── the tiles under the table ──
  const tiles = pg.getByRole('group', { name: 'Your set’s key metrics' });
  const tile = (n) => tiles.getByRole('button', { name: new RegExp('^' + n + ' ') });
  check('A1 a met or over tile says so', /, met\./.test(await tile('Carbs').getAttribute('aria-label')) && /, over\./.test(await tile('Sodium').getAttribute('aria-label')) && !/, (met|over)\./.test(await tile('Protein').getAttribute('aria-label')));
  const said = async (n) => (await tile(n).innerText()).replace(/\s+/g, ' ');
  const words = [await said('Protein'), await said('Carbs'), await said('Fat'), await said('Sodium')];
  check('A2 each tile says in words where you stand: a floor, a ceiling, over it', /at least 60 g/.test(words[0]) && /up to 260 g/.test(words[1]) && /up to 70 g/.test(words[2]) && /0\.4 g over/.test(words[3]), words);
  // colour by how you're doing, always with ▲ and words, never colour alone
  const look = (n) => tile(n).evaluate(b => { const w = b.querySelector('[data-wheel]'); return { state: w.dataset.wheel, fill: w.querySelector('circle').getAttribute('fill'), up: w.querySelectorAll(':scope > circle').length, badge: (b.querySelector('[data-badge]') || { dataset: {} }).dataset.badge || null }; });
  const carbs = await look('Carbs'), fat = await look('Fat'), protein = await look('Protein'), sodium = await look('Sodium');
  check('A3 Carbs and Fat, both met, share the green; Sodium, over, is red; Protein, on the way, is teal', carbs.fill === '#8DBE5E' && fat.fill === carbs.fill && sodium.fill === '#D90F1E' && protein.fill === '#2C7F6B', { carbs, fat, sodium, protein });
  check('A3b …and only the one that’s over has the ▲ in its middle', sodium.badge === 'over' && sodium.up === 3 && [carbs, fat, protein].every(x => x.badge === null && x.up === 2), { carbs, fat, sodium, protein });

  // ── the goals in the set: status colours kept for status ──
  check('A3c the line for it says how many are met, over and to go', /3 goals met, 1 over, 3 to go/.test(await pg.getByRole('button', { name: /^Daily Summary for/ }).innerText()), await pg.getByRole('button', { name: /^Daily Summary for/ }).innerText());
  const card = await pg.summary();
  const wheels = await card.locator('[data-goal]').evaluateAll(rs => rs.map(r => r.dataset.goal + ' ' + r.querySelector('[data-wheel] circle').getAttribute('fill')));
  check('A3d its wheels are green for met, red for over, teal on the way', wheels.includes('met #8DBE5E') && wheels.includes('over #D90F1E') && wheels.includes('short #2C7F6B') && wheels.filter(x => /D90F1E/.test(x)).every(x => /^over/.test(x)), wheels);
  const icons = await pg.evaluate(() => ({ Iron: IP[NUT.iron.icon], 'Vitamin C': IP[NUT.vitc.icon], Fat: IP[NUT.fat.icon], Fluid: IP[NUT.fluid.icon] }));
  check('A4 iron and vitamin C have icons of their own, not the drop or leaf they shared', icons.Iron && icons['Vitamin C'] && new Set([icons.Iron, icons['Vitamin C'], icons.Fat]).size === 3, icons);
  await pg.toIntake();

  // ── tap Protein: its list takes protein's colour ──
  await tile('Protein').click(); await W(800);
  const bar = await pg.locator('.fl-bar-fill').evaluateAll(els => els.map(e => getComputedStyle(e).backgroundColor));
  check('A5 the bars in Protein’s list are in protein’s colour', bar.includes('rgb(2, 140, 123)'), bar);
  await tile('Protein').click(); await W(500);

  // ── the boxes where you type numbers ──
  await pg.setViewportSize({ width: 360, height: 860 }); await W(300);
  await pg.meals(); await pg.getByRole('region', { name: 'Your meals' }).getByRole('button', { name: /Chicken rice/ }).first().click(); await W(600); // opens Lunch
  await pg.getByRole('button', { name: 'Change or remove Chicken rice' }).click(); await W(800);
  const sh = pg.getByRole('dialog', { name: 'Change this item' });
  await sh.getByRole('button', { name: 'All nutrients' }).click(); await W(400);
  const grid = await sh.locator('input[aria-label$=" in kcal"], input[aria-label$=" in g"], input[aria-label$=" in mg"], input[aria-label$=" in ml"], input[aria-label$=" in µg"]').evaluateAll(ins => ins.map(i => { const b = i.getBoundingClientRect(); const name = i.previousElementSibling, nb = name.getBoundingClientRect(), cell = i.parentElement.getBoundingClientRect(); return { gap: Math.round(b.top - nb.bottom), out: nb.right > cell.right + 1, h: Math.round(b.height), fs: parseFloat(getComputedStyle(i).fontSize), l: Math.round(b.left), w: Math.round(b.width), over: name.scrollWidth > name.clientWidth + 1 }; }));
  const lefts = new Set(grid.map(x => x.l)), widths = new Set(grid.map(x => x.w));
  check('A6 at 360 px every box lines up in two columns, all the same width', grid.length === 24 && lefts.size === 2 && widths.size === 1 && grid[0].w >= 46, { n: grid.length, lefts: [...lefts], widths: [...widths] });
  check('A7 each name sits above its box, clear of it and inside its own space', grid.every(x => !x.over && !x.out && x.gap >= 2 && x.gap < 20), grid.filter(x => x.over || x.out || x.gap < 2 || x.gap >= 20));
  check('A7b every box is tall enough to tap, with text big enough that an iPhone doesn’t zoom in', grid.every(x => x.h >= 44 && x.fs >= 16), grid.filter(x => x.h < 44 || x.fs < 16));
  await sh.getByText('Sodium', { exact: true }).click(); await W(200);
  check('A8 tapping a name still puts you in its box', await pg.evaluate(() => document.activeElement && document.activeElement.getAttribute('aria-label')) === 'Sodium in mg');

  check('A9 no page errors', t.errs.length === 0, t.errs);
  await t.b.close();
})();
