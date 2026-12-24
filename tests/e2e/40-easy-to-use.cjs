const { open } = require('./lib.cjs');
// Ease of use on a narrow phone: text and tap sizes, nothing off the side, and every sheet working
// with a keyboard or a screen reader: focus goes in, stays in, and comes back; Escape and Back close it.
(async () => {
  const t = await open({ seed: `__db.visits.push({ id: 'vq', owner: 'me', place_id: 'j2b', day: '2026-12-18', slot: 'dinner', s: null, people: [{ name: 'Sam', me: true }], dishes: [{ name: 'Beef rendang', eaters: [0], base: { kcal: 468 }, src: 'SG FoodID' }], meals: {}, legacy: false, created_at: '2026-12-18T20:00:00Z' });
    __db.intake_settings[0].settings.products = undefined;` });
  const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 500);
  await pg.setViewportSize({ width: 320, height: 700 }); await W(300);
  const btn = (n) => pg.getByRole('button', { name: n }).first();
  const go = async (id) => { await pg.evaluate(id => window.dispatchEvent(new CustomEvent('fl-go', { detail: { placeId: id } })), id); await W(900); };
  const tab = async (k) => { await pg.locator('[data-tour=tab-' + k + ']').click(); await W(900); };
  // what's wrong on the screen now, by the size a finger, an eye and an iPhone need
  const measure = () => pg.evaluate(() => {
    const out = { small: [], text: [], input: [], side: [], unnamed: [] }, W = innerWidth;
    const top = [...document.querySelectorAll('[role=dialog][aria-modal=true]')].filter(e => e.getClientRects().length).pop() || document.querySelector('.app-col');
    const vis = (e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 1 && r.height > 1 && c.visibility !== 'hidden' && +c.opacity > .05 && !e.closest('[aria-hidden=true]') ? r : null; };
    top.querySelectorAll('button,[role=button],a[href],input,select,textarea,[role=radio],[role=switch],[role=tab],[role=checkbox]').forEach(e => {
      const r = vis(e); if (!r) return; const nm = (e.getAttribute('aria-label') || e.innerText || e.placeholder || '').trim().slice(0, 50);
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) && !/date|file|checkbox|range/.test(e.type) && parseFloat(getComputedStyle(e).fontSize) < 16) out.input.push(nm);
      if (!nm && !e.closest('label') && e.type !== 'file' && !e.getAttribute('aria-labelledby')) out.unnamed.push(e.outerHTML.slice(0, 90));
      if (e.type === 'date' || (e.tagName === 'A' && getComputedStyle(e).display === 'inline')) return; // over a full-size label; a link inside a sentence
      const box = e.tagName === 'INPUT' && e.closest('.fl-box') ? e.closest('.fl-box').getBoundingClientRect() : r;
      const reach = (dy) => { const y = r.top + r.height / 2 + dy, x = r.left + r.width / 2; if (y < 0 || y > innerHeight) return true; const h = document.elementFromPoint(x, y); return !!h && (e === h || e.contains(h)); };
      if (Math.round(box.height) < 44 && !(e.classList.contains('fl-hit') && reach(-20) && reach(20))) out.small.push(nm + ' ' + Math.round(box.width) + '×' + Math.round(box.height));
    });
    const w = document.createTreeWalker(top, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) { if (!n.data.trim()) continue; const p = n.parentElement, r = vis(p); if (!r || p.closest('svg,.fl-sr,[role=img]')) continue; if (parseFloat(getComputedStyle(p).fontSize) < 14) out.text.push(n.data.trim().slice(0, 30)); if (r.right > W + 1 && !p.closest('[data-strip]') && ![...(function* (e) { while ((e = e.parentElement)) yield e; })(p)].some(a => /auto|scroll/.test(getComputedStyle(a).overflowX) && a.scrollWidth > a.clientWidth + 1)) out.side.push(n.data.trim().slice(0, 30)); }
    out.wide = document.documentElement.scrollWidth > W; return out;
  });
  const clean = async (name) => { const m = await measure(); check(name + ': text 14 px or more, taps 44 px or more, nothing off the side', !m.small.length && !m.text.length && !m.input.length && !m.side.length && !m.unnamed.length && !m.wide, m); };

  await clean('E1 Home'); await tab('social'); await clean('E2 Social'); await pg.yourLists(); await clean('E2b Your lists'); await tab('intake'); await clean('E3 Intake');
  await btn(/^(Your )?[Aa]ccount/).click(); await W(800); await clean('E4 Account');
  check('E5 the account page has a heading', await pg.locator('h1').count() === 1);
  await go('j4'); await clean('E6 a place');

  // the actions sheet, by keyboard: in, round, out, and back to where you were
  const more = btn('More actions'); await more.focus(); await pg.keyboard.press('Enter'); await W(500);
  const dlg = pg.getByRole('dialog', { name: 'More actions' });
  const inside = (d) => d.evaluate(e => e.contains(document.activeElement));
  check('E7 focus moves into a sheet when it opens', await inside(dlg));
  for (let i = 0; i < 14; i++) await pg.keyboard.press('Tab');
  check('E8 …and Tab stays inside it', await inside(dlg));
  await pg.keyboard.press('Escape'); await W(500);
  check('E9 Escape closes it and focus goes back to the button', await dlg.count() === 0 && await pg.evaluate(() => (document.activeElement.getAttribute('aria-label') || '')) === 'More actions');

  await t.newVisit(); await clean('E10 an empty slip');
  check('E11 a new page puts focus on its name', await pg.evaluate(() => document.activeElement && document.activeElement.tagName) === 'H1');
  // arrow keys move through a set of choices, as a radio group should
  await pg.getByRole('radio', { name: 'Breakfast' }).focus(); await pg.keyboard.press('ArrowRight'); await W(200);
  check('E12 arrow keys move between the meals', await pg.getByRole('radio', { name: 'Lunch' }).getAttribute('aria-checked') === 'true' && await pg.evaluate(() => document.activeElement.innerText.trim()) === 'Lunch');
  await pg.getByLabel('Dish name').fill('beef rendang'); await W(900);
  check('E13 how many matches there are is said aloud', /\d+ match/.test(await pg.locator('#dish-hits').innerText()));
  await pg.getByLabel('Dish name').press('Enter'); await W(400); await t.dish('A very long dish name that goes on and on, with extra sambal');
  await clean('E14 a slip with dishes');
  await btn(/^Change Beef rendang|^Change beef rendang/).click(); await W(500); await clean('E15 a dish’s sheet');
  await pg.goBack(); await W(500);
  check('E16 the phone’s Back closes the sheet, not the slip', await pg.getByRole('dialog').count() === 0 && await pg.getByLabel('Dish name', { exact: true }).count() === 1, [await pg.getByRole('dialog').evaluateAll(d => d.map(x => x.getAttribute('aria-label'))), await pg.getByLabel('Dish name').count(), await pg.locator('h1').allInnerTexts()]);
  await btn(/^Change Beef rendang|^Change beef rendang/).click(); await W(500);
  await pg.getByRole('dialog').getByRole('button', { name: /numbers|nutrition/i }).first().click(); await W(700); await clean('E17 its numbers');
  await pg.keyboard.press('Escape'); await W(400);
  await btn('Close, keeping the draft').click(); await W(700);

  await pg.locator('[data-tour=tab-log]').click(); await W(900); await clean('E18 Log');
  await t.find().fill('economic rice'); await W(1000); await clean('E19 Log, searching');
  await pg.getByRole('button', { name: 'Clear search' }).click(); await W(400);
  await pg.getByRole('tab', { name: 'Hawker' }).click(); await W(900); await clean('E20 Log, the hawker list');
  await pg.keyboard.press('Escape'); await W(600);
  await go('j4'); await btn('Add to…').click().catch(() => {}); await W(700); await clean('E21 adding to a list');
  check('E22 no page errors', t.errs.length === 0, t.errs);
  await t.b.close();
})();
