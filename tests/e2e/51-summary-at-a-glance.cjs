const { open } = require('./lib.cjs');
// Summary at a glance: the card under Daily Summary and its page. The figures are worked out again here
// from the food log, so a wrong sum shows. The day is Sat 19 Dec 2026, so the past week is 12 – 18 Dec.
const F = { oats: ['Overnight oats', 392, 15, 145, 419], thosai: ['Thosai', 393, 11, 501, 22], soya: ['Soya sauce chicken rice', 471, 25, 605, 42], ban: ['Ban mian', 602, 26, 2313, 103], laksa: ['Laksa', 417, 24, 3086, 181],
  duck: ['Roasted duck rice', 681, 41, 641, 149], salmon: ['Salmon don', 608, 36, 702, 50], milk: ['Milk', 102, 8, 107, 305], kopi: ['Kopi C', 130, 2, null, 75] };
const M = 'bldssss', SLOT = { b: 'breakfast', l: 'lunch', d: 'dinner', s: 'snack' };
const iso = (ago) => { const d = new Date(2026, 11, 19 - ago); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const GOALS = { kcal: 2000, protein: 75, sodium: 2000, calcium: 800 };
const logOf = (days) => { const rows = []; Object.keys(days).forEach(ago => days[ago].split(' ').forEach((f, i) => { const [name, ...v] = F[f], n = {}; ['kcal', 'protein', 'sodium', 'calcium'].forEach((k, j) => { if (v[j] != null) n[k] = v[j]; });
  rows.push({ id: 'g' + String(ago).padStart(4, '0') + i, owner: 'me', day: iso(+ago), slot: SLOT[M[i]], name, qty: 1, base: n, n, src: 'SG FoodID', created_at: iso(+ago) + 'T08:00:00Z' }); })); return rows; };
const seedOf = (rows, more) => `__db.intake_entries = ${JSON.stringify(rows)}; __db.intake_settings = [{ owner: 'me', settings: { setup: true, activeSet: 's1', sets: [{ id: 's1', name: 'My set', icon: 'leaf', main: 'kcal', show: ['protein', 'sodium', 'calcium'],
  items: [{ k: 'kcal', goal: 2000, type: 'target' }, { k: 'protein', goal: 75, type: 'min' }, { k: 'sodium', goal: 2000, type: 'max' }, { k: 'calcium', goal: 800, type: 'min' }] }] } }]; ${more || ''}`;
// what a stretch of days should come to
const sums = (rows, days, k) => { const t = {}; rows.forEach(r => { if (days.includes(r.day) && r.n[k] != null) t[r.day] = (t[r.day] || 0) + r.n[k]; }); const v = Object.values(t); return { avg: v.reduce((a, b) => a + b, 0) / v.length, days: v.length, over: v.filter(x => x > GOALS[k] * (k === 'kcal' ? 1.05 : 1)).length, under: v.filter(x => x < GOALS[k] * (k === 'kcal' ? 0.8 : 1)).length }; };
const say = (v) => Math.round(v).toLocaleString('en-US');
const flat = (s) => s.replace(/[\s\u00a0]+/g, ' ');

// calories on goal every day; sodium over on five days, calcium under on six; no sodium number for kopi
const WEEK = { 7: 'thosai laksa duck kopi', 6: 'oats ban salmon kopi', 5: 'oats soya duck milk', 4: 'thosai laksa duck kopi', 3: 'oats soya salmon kopi', 2: 'thosai ban duck kopi', 1: 'thosai laksa duck kopi' };
const page = async (seed, pre) => {
  const t = await open({ seed, pre }), { pg } = t; t.W = (ms) => pg.waitForTimeout(ms || 400);
  await pg.locator('[data-tour=tab-intake]').click(); await t.W(900);
  t.card = pg.getByRole('button', { name: /^Summary at a glance/ });
  t.go = async () => { await t.card.click(); await t.W(800); };
  t.box = pg.locator('.fl').filter({ has: pg.getByRole('tablist', { name: 'How far back' }) }).last();
  t.text = async () => flat(await t.box.innerText());
  t.head = async () => (await pg.locator('[data-say]').count() ? flat(await pg.locator('[data-say]').innerText()) : ''); // said only when there's too little to go on
  t.flags = async () => (await pg.getByRole('article').filter({ has: pg.locator('h3:not(:has(button))') }).all()).reduce(async (a, x) => (await a).concat(await x.getAttribute('aria-label')), Promise.resolve([])).then(x => x.join());
  t.tab = async (n) => { await pg.getByRole('tab', { name: n }).click(); await t.W(700); };
  t.chip = (n) => pg.getByRole('group', { name: 'Metrics to show' }).getByRole('button', { name: n });
  t.row = async (k) => flat(await pg.locator('[data-metric=' + k + ']').innerText());
  t.now = async (k) => flat(await pg.locator('[data-today=' + k + ']').innerText());
  t.on = async (...ns) => { for (const n of ns) if (await t.chip(n).getAttribute('aria-pressed') !== 'true') await t.chip(n).click(); await t.W(500); }; t.all = () => t.on('Calories', 'Protein', 'Sodium', 'Calcium');
  t.art = (n) => pg.getByRole('article', { name: n }); t.btn = (n) => pg.getByRole('button', { name: n, exact: true });
  return t;
};

const full = async () => {
  // two years of food, most days the same: far more rows than the 1,000 the database gives at a time
  const days = { ...WEEK }; for (let a = 8; a <= 760; a++) days[a] = a <= 14 ? 'thosai soya duck milk' : ['oats soya duck milk', 'thosai laksa salmon milk', 'oats duck salmon milk'][a % 3];
  const rows = logOf(days), t = await page(seedOf(rows)), { pg, check } = t;
  const span = (from, to) => { const o = []; for (let a = from; a >= to; a--) o.push(iso(a)); return o; }, wk = span(7, 1), na = sums(rows, wk, 'sodium'), ca = sums(rows, wk, 'calcium');

  // ── the card, and what's around it
  const y = await Promise.all([/^Daily Summary for/, /^Summary at a glance/, /^Weight insights/].map(n => pg.getByRole('button', { name: n }).boundingBox().then(b => b && b.y)));
  check('G1 under Daily Summary; Weight insights next', y.every((v, i) => v != null && (!i || v > y[i - 1])), y);
  check('G2 Past 7 days is gone', await pg.getByText('Past 7 days').count() === 0);
  check('G3 the card says what stands out in the past week', flat(await t.card.innerText()).endsWith('Past week: sodium high on ' + na.over + ' of 7 days. 1 more worth a look.'), await t.card.innerText());
  await t.go();

  // ── a week
  check('G4 a page of its own, the menu bar away', await pg.locator('[data-tour=tab-intake]').isVisible() === false || await pg.locator('[data-tour=tab-intake]').count() === 0);
  check('G5 no big headline: straight to the graph', await t.head() === '' && await pg.getByRole('heading', { level: 1, name: 'Summary at a glance' }).evaluate(e => e.getBoundingClientRect().width <= 1) && !/running high|running low/.test(await t.text()), await t.head());
  const pressed = async () => (await Promise.all(['Calories', 'Protein', 'Sodium', 'Calcium'].map(async n => await t.chip(n).getAttribute('aria-pressed') === 'true' ? n : ''))).filter(Boolean).join(' ');
  check('G5b it starts with just the main metric on the graph', await pressed() === 'Calories' && /Calories each day, in kcal/.test(await t.text()) && await pg.locator('[data-metric]').count() === 1, await pressed());
  check('G5c …and still flags the others, on the page and on their buttons', await pg.getByRole('article').count() === 2 && await t.chip('Sodium, often over').count() === 1 && await t.chip('Calcium, often under').count() === 1 && await t.chip('Protein, often').count() === 0);
  await t.shot('51-start'); await t.all();
  check('G6 the week ends yesterday', /12 – 18 Dec · 7 of 7 days logged/.test(await t.text()), await t.text());
  check('G7 sodium: average and days over', (await t.row('sodium')).includes(say(na.avg) + ' mg') && (await t.row('sodium')).includes('Over ' + na.over + ' of 7 days'), [await t.row('sodium'), na]);
  check('G8 calcium: average and days under', (await t.row('calcium')).includes(say(ca.avg) + ' mg') && (await t.row('calcium')).includes('Under ' + ca.under + ' of 7 days'), [await t.row('calcium'), ca]);
  check('G9 a line for each metric, and the goal', await pg.locator('path[data-line]').count() === 4 && /Goal/.test(await pg.getByRole('img', { name: /^Share of each goal/ }).textContent()));
  await t.shot('51-week');

  // ── worth a look: swaps for what's over, adds for what's under
  const na1 = pg.getByRole('article', { name: 'Sodium' }), ca1 = pg.getByRole('article', { name: 'Calcium' }), naTxt = flat(await na1.innerText());
  check('G10 only what is often over or under is flagged', await pg.getByRole('article').count() === 2 && /^Sodium Over Over on \d of 7 days/.test(naTxt) && /^Calcium Under Under on \d of 7 days/.test(flat(await ca1.innerText())), naTxt);
  const sw = naTxt.match(/Instead of (.+?) (Soya sauce chicken rice|Milk|Overnight oats|Thosai|Salmon don|Roasted duck rice) ([\d,]+) mg less/);
  const num = (n) => Object.values(F).find(f => f[0] === n);
  check('G11 a swap is something you have already had, with less of it', !!sw && num(sw[1])[3] - num(sw[2])[3] === +sw[3].replace(',', '') && num(sw[2])[3] <= num(sw[1])[3] * 0.6, [sw && sw.slice(1), naTxt]);
  check('G12 …and what it would have done to your average', /With (this swap|these swaps) you’d have averaged [\d,]+ mg, (within|closer to) your goal\./.test(naTxt), naTxt);
  check('G13 calcium: milk, which you have already', /Add Milk \+305 mg/.test(flat(await ca1.innerText())) && flat(await ca1.innerText()).includes('Milk once a day would bring you to about ' + say(ca.avg + 305) + ' mg'), await ca1.innerText());
  // which days: under the marks, on a tap of that or of the heading
  const wd = na1.getByRole('button', { name: 'Which days' }), overs = wk.map(d => [d, sums(rows, [d], 'sodium').avg]).filter(x => x[1] > 2000).reverse();
  check('G13b the days start closed', await wd.getAttribute('aria-expanded') === 'false');
  await wd.click(); await t.W(500); const li = (await na1.getByRole('listitem').allInnerTexts()).map(flat);
  check('G13c …and open to each day it was over, the latest first, by how much, and from what', li.length === na.over && li.every((x, i) => x.includes(say(overs[i][1]) + ' mg') && x.includes(say(overs[i][1] - 2000) + ' mg over') && /Most from (Laksa|Ban mian)/.test(x)) && /^(Yesterday|Fri 18 Dec)/.test(li[0]), [li, overs]);
  await na1.getByRole('heading').click(); await t.W(400); check('G13d a tap on the heading closes them, and opens them', await wd.getAttribute('aria-expanded') === 'false');
  const fold = na1.getByRole('button', { name: 'Where it comes from' });
  check('G14 where it comes from starts closed', await fold.getAttribute('aria-expanded') === 'false');
  await fold.click(); await t.W(600);
  const all = rows.filter(r => wk.includes(r.day)).reduce((a, r) => a + (r.n.sodium || 0), 0);
  check('G15 …and opens to the foods, most first', new RegExp('Laksa · 3 times ' + Math.round(3 * 3086 / all * 100) + '% Ban mian · 2 times ' + Math.round(2 * 2313 / all * 100) + '%').test(flat(await na1.innerText())), await na1.innerText());
  check('G16 food with no number for it is said', /6 items had no sodium number, so it may be higher\./.test(flat(await na1.innerText())));

  // one tap adds it to today; another takes it out; so does Undo
  const todays = () => t.db(() => __db.intake_entries.filter(r => r.day === '2026-12-19').map(r => r.name + '/' + r.slot));
  check('G16b nothing logged today: it says so', /Today so far Nothing logged yet today\./.test(await t.text()) && await pg.locator('[data-today]').count() === 0);
  await t.btn('Add Milk to today').click(); await t.W(600);
  check('G16c what you add shows in Today so far at once', /^Calcium 495 mg to go 305 of 800 mg$/.test(await t.now('calcium')), await t.now('calcium'));
  check('G17 add puts it in today, at the meal it is now', JSON.stringify(await todays()) === '["Milk/snack"]' && /Added to today/.test(await ca1.innerText()), await todays());
  await t.btn('Take Milk out of today').click(); await t.W(600);
  check('G18 the tick takes it out again', !(await todays()).length && await t.btn('Add Milk to today').count() === 1);
  await t.btn('Add Milk to today').click(); await t.W(500); await t.btn('Undo').click(); await t.W(600);
  check('G19 Undo does too', !(await todays()).length && await t.btn('Add Milk to today').count() === 1);
  await t.db(() => { window.__down = true; }); await t.btn('Add Milk to today').click(); await t.W(700); await t.db(() => { window.__down = false; });
  check('G20 no connection: it says so, and nothing is ticked', await pg.getByText(/^Couldn’t add it/).count() === 1 && await t.btn('Add Milk to today').count() === 1);

  // the connection goes just as you take something out: it stays, and so does the rest of the page
  await t.btn('Add Milk to today').click(); await t.W(600); await t.db(() => { window.__down = true; }); await t.btn('Take Milk out of today').click(); await t.W(900);
  check('G20b taking it out fails: it says so, it’s still ticked, and your days are all still there', await pg.getByText(/^Couldn’t take it out/).count() === 1 && await t.btn('Take Milk out of today').count() === 1 && /7 of 7 days logged/.test(await t.text()), await t.text());
  await t.db(() => { window.__down = false; }); await t.btn('Take Milk out of today').click(); await t.W(600); check('G20c …and works once you’re back', !(await todays()).length);

  // ── one day, from the graph: a tap, a drag, the arrow keys
  await pg.getByRole('img', { name: /^Share of each goal/ }).scrollIntoViewIfNeeded(); await t.W(200);
  const g = await pg.getByRole('img', { name: /^Share of each goal/ }).boundingBox(), sl = pg.getByRole('slider', { name: 'Pick a day on the graph' });
  await pg.mouse.click(g.x + 48, g.y + 60); await t.W(200);
  const d7 = sums(rows, [iso(7)], 'sodium').avg;
  check('G21 tap the graph: that day’s numbers', await sl.getAttribute('aria-valuetext') === 'Sat 12 Dec' && /Sat 12 Dec Show average/.test(await t.text()) && (await t.row('sodium')).includes(say(d7) + ' mg') && /Over$/.test(await t.row('sodium')), [await sl.getAttribute('aria-valuetext'), await t.row('sodium')]);
  await pg.mouse.move(g.x + 60, g.y + 60); await pg.mouse.down(); await pg.mouse.move(g.x + 120, g.y + 62, { steps: 5 }); await pg.mouse.move(g.x + g.width - 20, g.y + 64, { steps: 8 });
  check('G22 …a sideways drag follows your finger', await sl.getAttribute('aria-valuetext') === 'Today so far' && /Nothing yet$/.test(await t.row('sodium')), await sl.getAttribute('aria-valuetext')); await pg.mouse.up();
  await t.btn('Show average').click(); await sl.focus(); await pg.keyboard.press('ArrowLeft'); const k1 = await sl.inputValue(); await pg.keyboard.press('ArrowLeft'); await t.W(150);
  check('G23 …and the arrow keys, from today back', k1 === '7' && await sl.inputValue() === '6');
  await t.btn('Show average').click(); check('G24 Show average goes back', /Average a day Tap the graph for one day/.test(await t.text()));

  // a metric's line under the graph opens to the days it missed, and one that missed none doesn't
  const line = pg.locator('[data-metric=sodium]').getByRole('button'); await line.click(); await t.W(500);
  check('G24b tap a metric’s line: the days it missed its goal', await line.getAttribute('aria-expanded') === 'true' && await pg.locator('[data-metric=sodium]').getByRole('listitem').count() === na.over && await pg.locator('[data-metric=kcal]').getByRole('button').count() === 0);
  await line.click(); await t.W(400);

  // ── the filter
  const col = await pg.locator('path[data-line=calcium]').getAttribute('stroke');
  await t.chip('Protein').click(); await t.W(200);
  check('G25 a metric taken off leaves the graph; the others keep their colours', await pg.locator('path[data-line]').count() === 3 && await pg.locator('[data-metric=protein]').count() === 0 && await pg.locator('path[data-line=calcium]').getAttribute('stroke') === col && await t.chip('Protein').getAttribute('aria-pressed') === 'false');
  await t.chip('Calcium').click(); await t.chip('Calories').click(); await t.W(500);
  check('G26 one on its own: bunches of grapes in its own unit, and where it comes from is open', /Sodium each day, in mg/.test(await t.text()) && await pg.locator('[data-bar=over]').count() === na.over && await pg.getByRole('button', { name: 'Where it comes from' }).getAttribute('aria-expanded') === 'true');
  check('G26b …and calcium is still flagged, though it’s off the graph', await t.flags() === 'Sodium,Calcium');
  await t.chip('Sodium').click(); await t.W(200); check('G27 the last one can’t be taken off', await t.chip('Sodium').getAttribute('aria-pressed') === 'true' && await pg.locator('[data-metric=sodium]').count() === 1);
  await t.shot('51-one-metric'); for (const c of ['Calories', 'Protein', 'Calcium']) await t.chip(c).click();
  check('G28 and they all come back', await pg.locator('path[data-line]').count() === 4);

  // ── earlier, later, a month, a year
  check('G29 there’s nothing later than now', await t.btn('Later').isDisabled());
  await t.btn('Earlier').click(); await t.W(300);
  check('G30 the week before, on its own numbers', /5 – 11 Dec · 7 of 7 days logged/.test(await t.text()) && (await t.row('sodium')).includes(say(sums(rows, span(14, 8), 'sodium').avg) + ' mg'), await t.text());
  await t.btn('Later').click(); await t.tab('Month');
  const mo = sums(rows, span(30, 1), 'sodium');
  check('G31 a month: 30 days', /19 Nov – 18 Dec · 30 of 30 days logged/.test(await t.text()) && (await t.row('sodium')).includes(say(mo.avg) + ' mg'), [await t.row('sodium'), mo]);
  await t.tab('Year'); await t.W(500);
  const yr = sums(rows, rows.map(r => r.day).filter((d, i, a) => d >= '2026-01-01' && a.indexOf(d) === i), 'sodium');
  check('G32 a year: every day, past the 1,000 rows of one answer', rows.length > 2000 && /Jan – Dec 2026 · 352 of 352 days logged/.test(await t.text()) && (await t.row('sodium')).includes(say(yr.avg) + ' mg') && / of 12 months/.test(await t.row('sodium')), [rows.length, await t.text()]);
  check('G33 …compared with the year before', /sodium vs the year before/.test(await t.text()), await t.text());
  await t.btn('Earlier').click(); await t.W(900);
  check('G34 the year before', /Jan – Dec 2025 · 365 of 365 days logged/.test(await t.text()), await t.text());
  await t.btn('Earlier').click(); await t.W(900);
  check('G35 …and the one before that, as far as your food goes', /Jan – Dec 2024 · 43 of 366 days logged/.test(await t.text()) && await t.btn('Earlier').isDisabled() && /Too few months to say\./.test(await t.head()), await t.text());
  await pg.goBack(); await t.W(600); check('G36 the phone’s Back goes back to Intake', await t.card.count() === 1);

  // ── a narrow phone: nothing small, nothing off the side
  await pg.setViewportSize({ width: 320, height: 700 }); await t.go();
  const bad = async () => pg.evaluate(() => { const out = []; const app = document.querySelector('.app-col'), vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && !e.closest('[aria-hidden=true]') ? r : null; };
    app.querySelectorAll('button').forEach(e => { const r = vis(e); if (r && (Math.round(r.height) < 44 || r.right > innerWidth + 1)) out.push((e.getAttribute('aria-label') || e.innerText) + ' ' + Math.round(r.width) + '×' + Math.round(r.height)); });
    const w = document.createTreeWalker(app, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const p = n.parentElement, r = n.data.trim() && vis(p); if (r && (parseFloat(getComputedStyle(p).fontSize) < 14 || r.right > innerWidth + 1)) out.push(n.data.slice(0, 40)); }
    if ([...app.querySelectorAll('*')].some(e => e.scrollWidth > e.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY))) out.push('scrolls sideways'); return out; });
  let m = []; await t.all(); for (const r of ['Week', 'Month', 'Year']) { await t.tab(r); for (const b of await pg.getByRole('button', { name: /^Which (days|months)$/ }).all()) if (await b.getAttribute('aria-expanded') === 'false') await b.click(); await t.W(400); m = m.concat(await bad()); } check('G37 320 px wide: text 14 px or more, taps 44 px or more, nothing off the side', !m.length, m);
  await t.tab('Week'); await t.shot('51-narrow');
  check('no app errors', !t.errs.length, t.errs); return t;
};

const few = async () => {
  const t = await page(seedOf(logOf({ 3: WEEK[3], 2: WEEK[2], 1: WEEK[1], 0: 'laksa laksa' }))), { pg, check } = t;
  check('H1 three days: the card says how many, and from when it helps', /3 of 7 days logged\. It says more from 4\./.test(flat(await t.card.innerText())), await t.card.innerText());
  await t.go(); const s = await t.text();
  check('H2 too early to say; nothing is flagged', await t.head() === 'Too early to say.' && await pg.getByRole('article').count() === 0 && !/Patterns/.test(s) && /One more day to go/.test(s), s);
  await t.on('Sodium'); check('H3 today isn’t counted until it’s over', /3 of 7 days logged/.test(s) && (await t.row('sodium')).includes(' of 3 days'), await t.row('sodium'));
  const two = await Promise.all(['kcal', 'protein', 'sodium', 'calcium'].map(t.now));
  check('H3b …but Today so far has it, every metric, on the graph or not', two[0] === 'Calories 1,166 kcal to go 834 of 2,000 kcal' && two[1] === 'Protein 27 g to go 48 of 75 g' && two[2] === 'Sodium 4,172 mg over 6,172 of 2,000 mg' && two[3] === 'Calcium 438 mg to go 362 of 800 mg', two);
  const trend = (n) => pg.locator('section[aria-label=Trend]').screenshot({ path: require('./lib.cjs').SHOTS + '/51-today-' + n + '.png' });
  const sld = pg.getByRole('slider', { name: 'Pick a day on the graph' }), last = async () => { await sld.focus(); await pg.keyboard.press('ArrowRight'); await t.W(200); };
  check('H3c today is on the graph, dotted, apart from the days that count', await pg.locator('path[data-now]').count() === 2 && /The dotted end is today so far\./.test(await t.text()));
  await trend('lines'); await last();
  check('H3d …and picking it says what’s left or over', await sld.getAttribute('aria-valuetext') === 'Today so far' && /4,172 mg over$/.test(await t.row('sodium')) && /1,166 kcal to go$/.test(await t.row('kcal')), [await t.row('sodium'), await t.row('kcal')]);
  await t.chip('Calories').click(); await t.W(400);
  check('H3e one metric: today is lighter, and the average leaves it out', await pg.locator('[data-now=sodium]').count() === 1 && +await pg.locator('[data-now=sodium]').getAttribute('opacity') < 0.6 && await pg.locator('[data-bar]').count() === 3 && /of 3 days/.test(await t.row('sodium')), await t.text());
  await trend('bar'); await t.tab('Month'); check('H3f it’s on the month too', await pg.locator('[data-now=sodium]').count() === 1); await trend('month');
  await t.tab('Year'); check('H3g …but not the year', await pg.locator('[data-now]').count() === 0); await t.tab('Week'); await t.on('Calories');
  check('H4 nothing earlier to go to', await t.btn('Earlier').isDisabled());
  await t.shot('51-few-days');
  const was = pg.viewportSize(); await pg.setViewportSize({ width: 320, height: 700 }); await t.W(300);
  check('H4b Today so far fits a 320 px phone', await pg.locator('[data-today] span').evaluateAll(es => es.every(e => e.scrollWidth <= e.clientWidth + 1 || getComputedStyle(e).display === 'inline') && es.every(e => e.getBoundingClientRect().right <= 304)));
  await t.shot('51-today-narrow'); await trend('narrow-graph'); await pg.setViewportSize(was); await t.W(300);
  await t.btn('Log food').click(); await t.W(700); check('H5 Log food opens over the page', await pg.getByRole('dialog', { name: 'Log food' }).count() === 1);
  await pg.goBack(); await t.W(600); check('H6 …and Back returns to it', await pg.getByRole('dialog').count() === 0 && await t.head() === 'Too early to say.');
  check('no app errors', !t.errs.length, t.errs); return t;
};

const calm = async () => {
  const days = {}; for (let a = 1; a <= 7; a++) days[a] = 'oats oats duck salmon'; // on goal, every day
  const rows = logOf(days); rows.forEach(r => { delete r.n.calcium; delete r.base.calcium; }); // calcium: no numbers at all
  const t = await page(seedOf(rows)), { pg, check } = t;
  check('J1 nothing stands out: the card says what’s on track', /Past week: calories, protein and sodium on track\./.test(flat(await t.card.innerText())), await t.card.innerText());
  await t.go(); await t.all(); const s = await t.text();
  check('J2 a calm page: no flags, no swaps', await t.head() === '' && /are on track\./.test(s) && await pg.getByRole('article').count() === 0 && /Nothing here stands out as often high or low\./.test(s), s);
  check('J3 a metric no food has a number for is never called low', /Too few numbers to judge calcium\./.test(s) && /No numbers yet/.test(await t.row('calcium')), s);
  check('J4 …and doesn’t count against your days', /7 of 7 days met all 3 goals/.test(s), s);
  await t.shot('51-calm'); check('no app errors', !t.errs.length, t.errs); return t;
};

// days made of exact amounts: [kcal, protein, sodium, calcium] of one dish a day, or two
const exact = (days) => { const rows = []; Object.keys(days).forEach(ago => days[ago].forEach(([name, ...v], i) => { const n = {}; ['kcal', 'protein', 'sodium', 'calcium'].forEach((k, j) => { if (v[j] != null) n[k] = v[j]; }); rows.push({ id: 'x' + ago + i, owner: 'me', day: iso(+ago), slot: ['lunch', 'dinner'][i], name, qty: 1, base: n, n, src: 'SG FoodID', created_at: iso(+ago) + 'T08:00:00Z' }); })); return rows; };
const each = (n, f) => { const o = {}; for (let a = 1; a <= n; a++) o[a] = f(a); return o; };

const words = async () => {
  // misses by a little every day: neither "over or under" nor "up and down"
  const near = page(seedOf(exact(each(7, () => [['Set lunch', 2000, 73, 2060, 900]])))).then(async t => {
    await t.go(); await t.all(); const s = await t.text();
    t.check('M1 just off a goal every day is close to it, not up and down', /Calories and calcium are on track\. Protein and sodium are close to goal\./.test(s) && !/up and down/.test(s), s);
    t.check('M2 …said in a line each, not as a flag', /Sodium Just over on 7 of 7 days/.test(s) && /Protein Just under on 7 of 7 days/.test(s), s); t.check('M2b …and never as “often” over', !/on most days\./.test(s) && /Met 0 of 7 days/.test(await t.row('sodium')), s); return t; });
  // one high and two low; a swap that would take calories too far; nothing high in calcium
  const mixed = page(seedOf(exact(each(14, (a) => (a % 2 ? [['Feast', 1500, 20, 2400, 100], ['Big plate', 1500, 20, 900, 90]] : [['Feast', 1500, 20, 2400, 100], ['Light bowl', 700, 20, 500, 90]]))))).then(async t => {
    await t.go(); const h = await t.flags(), s = await t.text();
    t.check('M4 two highs, then two lows', h === 'Calories,Sodium,Protein,Calcium', h);
    const kc = flat(await t.pg.getByRole('article', { name: 'Calories' }).innerText());
    t.check('M5 calories: a swap never claims a figure under the goal is within it', !/within your goal/.test(kc) || +kc.match(/averaged ([\d,]+)/)[1].replace(',', '') >= 1600, kc);
    t.check('M6 nothing high in calcium: said in words that fit', /Nothing you’ve had lately is high in calcium without a lot of something else\./.test(s), s); return t; });
  // a year that started in October, and one very salty day
  const late = page(seedOf(exact(each(70, (a) => [['Set lunch', 2000, 80, a === 20 ? 7000 : 1500, 900]])))).then(async t => {
    await t.go(); await t.all(); await t.tab('Month'); t.check('M7 one very high day in a month: the average drawn fits, and nothing says it doesn’t', !/is drawn at the top/.test(await t.text()), await t.text());
    await t.tab('Week'); for (let i = 0; i < 2; i++) await t.btn('Earlier').click(); await t.W(300); t.check('M8 …in its own week it’s past the top, and that’s said', /Anything past 300% of its goal is drawn at the top\./.test(await t.text()), await t.text());
    await t.tab('Year'); const sl = t.pg.getByRole('slider', { name: 'Pick a month on the graph' }); await sl.focus(); for (let i = 0; i < 12; i++) await t.pg.keyboard.press('ArrowLeft'); await t.W(200);
    t.check('M9 a month before you started: not logged', /January 2026 Show average/.test(await t.text()) && /Not logged$/.test(await t.row('sodium')), [await t.row('sodium'), await sl.getAttribute('aria-valuetext')]); return t; });
  // a supplement that meets a goal none of your food has a number for
  const supp = page(seedOf(exact(each(7, () => [['Set lunch', 2000, 80, 1500, null]])), `__db.intake_settings[0].settings.supps = { items: [{ id: 'p1', name: 'Calcium tablet', serving: '1 tablet', n: { calcium: 900 }, plans: [{ from: '2026-01-01', every: 'day', dose: 1 }] }], log: {} };`)).then(async t => { await t.go(); t.check('M3b today with only a supplement: it counts, and what has no number says so', await t.now('calcium') === 'Calcium Goal met 900 of 800 mg' && await t.now('sodium') === 'Sodium No number — of 2,000 mg', [await t.now('calcium'), await t.now('sodium')]); t.check('M3 every goal met, with only the main one on the graph: it says so', /Every goal here is met on most days\. Keep going as you are\./.test(await t.text()) && await t.pg.getByRole('article').count() === 0, await t.text()); await t.all(); return t; });
  const ts = await Promise.all([near, mixed, late, supp]); const n = ts[3];
  if (/900/.test(await n.row('calcium'))) n.check('M10 a goal your supplement meets is met, whatever your food says', !/Too few numbers/.test(await n.text()) && /Met 7 of 7 days/.test(await n.row('calcium')), await n.text()); else n.check('M10 the supplement counts', false, await n.row('calcium'));
  ts.forEach(t => t.check('no app errors', !t.errs.length, t.errs)); return ts;
};

// what used to go by without a word
const quiet = async () => {
  // high on four days of seven, but the average is under the goal; calcium is low by the numbers there are, and most of the food has none
  const often = page(seedOf(exact(each(7, (a) => [['Soup noodles', 900, 40, a <= 4 ? 1900 : 500, 400], ['Rice bowl', 1100, 40, 500, null]])))).then(async t => {
    t.check('N1 the card says it too', /Past week: sodium high on 4 of 7 days\. 1 more worth a look\./.test(flat(await t.card.innerText())), await t.card.innerText());
    await t.go(); const na = flat(await t.art('Sodium').innerText()), ca = flat(await t.art('Calcium').innerText()), s = await t.text();
    t.check('N2 over on 4 of 7 days is flagged, whatever the average', /^Sodium Over Over on 4 of 7 days, at about 2,400 mg\. 1,800 mg a day on average/.test(na), na);
    t.check('N3 low, with most of the food missing a number: flagged as “may be low”, and why', /^Calcium May be low Under on 7 of 7 days/.test(ca) && /It may be higher than this: 7 items had no calcium number\./.test(ca), ca);
    await t.shot('51-maybe'); await t.tab('Month'); t.check('N4 seven days is enough for the month too', await t.art('Sodium').count() === 1 && /Over on 4 of 7 days/.test(await t.art('Sodium').innerText()), await t.text()); return t; });
  // high on two days of seven
  const some = page(seedOf(exact(each(7, (a) => [['Set lunch', 2000, 80, a <= 2 ? 2600 : 1500, 900]])))).then(async t => {
    t.check('N5 two days of seven: met on most, so the card says on track', /Past week: calories, protein and sodium on track\./.test(flat(await t.card.innerText())), await t.card.innerText());
    await t.go(); const s = await t.text(), a = t.art('Sodium'), b = a.getByRole('button').first();
    t.check('N6 …and so does the page, in one line', await t.flags() === '' && /Not on most days, but now and then Sodium Over on 2 of 7 days/.test(s) && !/Nothing here stands out/.test(s) && await b.getAttribute('aria-expanded') === 'false', s);
    await b.click(); await t.W(600); const li = (await a.getByRole('listitem').allInnerTexts()).map(flat);
    t.check('N7 …that opens to which days', li.length === 2 && li.every(x => /2,600 mg Most from Set lunch 600 mg over/.test(x)), li);
    await t.on('Sodium'); await t.pg.locator('[data-metric=sodium]').getByRole('button').click(); await t.W(500); t.check('N8 …as does its line under the graph', await t.pg.locator('[data-metric=sodium]').getByRole('listitem').count() === 2);
    await t.shot('51-now-and-then'); return t; });
  const ts = await Promise.all([often, some]); ts.forEach(t => t.check('no app errors', !t.errs.length, t.errs)); return ts;
};

const empty = async () => {
  const t = await page(seedOf([])), { check } = t;
  check('K1 nothing logged: the card says what it’s for', /Your trends, what often runs high or low, and swaps that help\./.test(flat(await t.card.innerText())), await t.card.innerText());
  await t.go(); check('K2 …and so does the page', await t.head() === 'Nothing here yet.' && /4 more days to go/.test(await t.text()), await t.text());
  check('no app errors', !t.errs.length, t.errs); return t;
};

const lost = async () => {
  const days = { ...WEEK }; for (let a = 40; a <= 100; a++) days[a] = 'oats soya duck milk';
  const t = await page(seedOf(logOf(days))), { pg, check } = t;
  await t.db(() => { window.__failRead = 'intake_entries'; }); await t.go();
  check('L1 the past week still shows when older days can’t load', /^Sodium/.test(await t.flags()) && await pg.getByRole('alert').count() === 0);
  await t.tab('Year'); check('L2 a year says it couldn’t, with a way to try again', await pg.getByRole('alert').getByRole('button', { name: 'Try again' }).count() === 1 && await pg.locator('path[data-line], [data-bar]').count() === 0, await t.text());
  await t.db(() => { window.__failRead = null; }); await t.btn('Try again').click(); await t.W(700);
  check('L3 …and then it’s all there', await pg.getByRole('alert').count() === 0 && /68 of 352 days logged/.test(await t.text()) && await t.flags() === '' && /Sodium Over in 1 of 4 months/.test(await t.text()), await t.text());
  // an older day opened in full, then everything read again (as after a change that couldn't be saved): it's still counted
  await pg.goBack(); await t.W(500); for (let i = 0; i < 46; i++) await t.btn('Previous day').click(); await t.W(600);
  check('L4 an older day opens in full', !/Lunch\s*Nothing yet/.test(await pg.getByRole('region', { name: 'By Meals' }).innerText()), await pg.getByRole('region', { name: 'By Meals' }).innerText());
  await t.go(); await t.tab('Year'); const had = /68 of 352 days logged/.test(await t.text());
  await t.tab('Week'); await t.btn('Add Milk to today').click(); await t.W(500); await t.db(() => { window.__failDelete = 'intake_entries'; }); await t.btn('Take Milk out of today').click(); await t.W(900); await t.tab('Year');
  check('L5 …and still counts after a reload', had && await t.db(() => window.__failDelete == null) && /68 of 352 days logged/.test(await t.text()), await t.text());
  check('no app errors', !t.errs.length, t.errs); return t;
};

(async () => {
  const ts = [].concat(...await Promise.all([full(), few(), calm(), words(), quiet(), empty(), lost()])), all = [].concat(...ts.map(t => t.results));
  const fails = all.filter(r => !r.ok).length; console.log(fails ? fails + ' FAILED' : 'ALL ' + all.length + ' PASSED');
  await Promise.all(ts.map(t => t.b.close()));
})();
