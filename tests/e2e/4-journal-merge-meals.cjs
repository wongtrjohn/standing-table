const { open } = require('./lib.cjs');
(async () => {
  const t = await open(); const { pg, check, db } = t;
  const W = (ms) => pg.waitForTimeout(ms || 500);
  const tab = async (k) => { await pg.locator('[data-tour=tab-' + k + ']').click(); await W(); };
  const btn = (n) => pg.getByRole('button', { name: n }).first();
  const body = () => pg.locator('body').innerText();

  // F — a journal visit becomes my verdict on the linked shared list
  await btn(/Burnt Ends/).click(); await W();
  await t.newVisit();
  await pg.getByRole('radio', { name: 'Dinner' }).click(); await W(300);
  await t.rate(10); await t.again(true);
  await t.save();
  let s = await db(() => ({ v: __db.visits.filter(v => v.place_id === 'j1').length, p: __db.places.find(p => p.id === 'j1'), r: __db.shared_reviews.filter(r => r.user_id === 'me').map(r => [r.place_id, Number(r.overall)]), f1: __db.shared_reviews.find(r => r.user_id === 'f1' && r.place_id === 'sp1') }));
  check('F1 journal visit saved (3 visits at Burnt Ends)', s.v === 3, s.v);
  check('F2 journal score = average of visits (9.0)', Number(s.p.overall) === 9, s.p.overall);
  check('F3 my Friday Crew verdict on Burnt Ends is now 10 (latest visit)', s.r.some(r => r[0] === 'sp1' && r[1] === 10), s.r);
  check('F4 friend\'s verdict untouched', Number(s.f1.overall) === 8);
  check('F5 unlinked places\' shared verdicts untouched (Din Tai Fung)', !s.r.some(r => r[0] === 'sp4'));
  await t.shot('20-journal-after-visit');

  // G — merge the duplicate Candlenut
  await btn('Back').click(); await W(); await pg.yourLists();
  await btn(/in your journal twice/).click(); await W();
  await t.shot('21-merge');
  let txt = await body();
  check('G1 merge sheet lists both Candlenuts, suggests keeping the one with a visit', /17A Dempsey Road, Singapore 249676[\s\S]{0,40}Keep/i.test(txt), txt.slice(0, 500));
  await btn(/Merge into the one ticked/).click(); await W(1500);
  s = await db(() => ({ c: __db.places.filter(p => /Candlenut/.test(p.name)), v: __db.visits.filter(v => v.id === 'v2b')[0], e1: __db.intake_entries.find(e => e.id === 'e1'), list: __db.personal_list_places.filter(x => x.list_id === 'L1') }));
  check('G2 one Candlenut left (the one with the visit)', s.c.length === 1 && s.c[0].id === 'j2b', s.c.map(p => p.id));
  check('G3 star and tags carried over', s.c[0] && s.c[0].fav === true && (s.c[0].tags || []).includes('lunch'), s.c[0] && [s.c[0].fav, s.c[0].tags]);
  check('G4 visit, meal and list spot still attached', s.v && s.v.place_id === 'j2b' && s.e1.place_id === 'j2b' && s.list.some(x => x.place_id === 'j2b'), [s.v && s.v.place_id, s.e1.place_id, s.list]);
  txt = await body();
  check('G5 sheet then shows no duplicates left', /No duplicates left/.test(txt), txt.slice(0, 300));
  await btn('Done').click(); await W();
  txt = await body();
  check('G6 duplicate card gone from Your lists', !/in your journal twice/.test(txt));

  // D — Select → Remove inside a list only takes it off the list
  await btn(/Date spots/).click(); await W();
  await btn('Select').click(); await W(300);
  await btn(/Candlenut/).click();
  await btn(/^Remove$/).click(); await btn(/Remove 1/).click(); await W(800);
  s = await db(() => ({ list: __db.personal_list_places.filter(x => x.list_id === 'L1').length, inJournal: __db.places.some(p => p.id === 'j2b') }));
  check('D1 Remove takes Candlenut off the list', s.list === 0, s.list);
  check('D2 …but it stays in the journal', s.inJournal);
  await btn(/Back to Your lists/).click(); await W();

  // H — meal shows its restaurant
  await tab('intake'); await W(800); await pg.meals();
  await t.shot('22-intake');
  txt = await body();
  check('H1 Intake shows the meal with its restaurant', /Candlenut/.test(txt), txt.slice(0, 600));
  await pg.getByRole('region', { name: /^(Your|By) Meals$/i }).locator('button[aria-expanded]', { hasText: 'Candlenut' }).first().click(); await W(400);
  check('H2 expanded meal links back: "From your Candlenut →"', /From your Candlenut/.test(await body()));

  // I — delete the visit: meal stays, unlinked from the visit
  await tab('overview');
  await db(() => { window.__go = 1; });
  await pg.getByRole('button', { name: /Candlenut/ }).first().click(); await W();
  await t.shot('23-candlenut');
  await pg.getByRole('button', { name: /Oct 2026|1 Oct/ }).first().click(); await W();
  await t.shot('24-visit');
  await btn('Delete this visit').click(); await W(300);
  check('I0 it asks first, and says the food stays unless you say so', /It stays in your lunch/.test(await pg.getByRole('dialog', { name: 'Delete this visit?' }).innerText().catch(() => '')) && await db(() => __db.visits.some(v => v.id === 'v2b')));
  await btn('Delete visit').click(); await W(1000);
  s = await db(() => ({ v: __db.visits.filter(v => v.id === 'v2b').length, e1: __db.intake_entries.find(e => e.id === 'e1') }));
  check('I1 visit deleted', s.v === 0);
  check('I2 its meal is kept, no longer pointing at the visit', s.e1 && s.e1.visit_id == null && s.e1.place_id === 'j2b', s.e1);
  // delete the place: meal keeps the name
  await btn('More actions').click(); await W(300);
  await btn(/Delete place/).click(); await W(200); await btn(/Tap again to delete/).click(); await W(6000);
  s = await db(() => ({ e1: __db.intake_entries.find(e => e.id === 'e1'), gone: !__db.places.some(p => p.id === 'j2b') }));
  check('I3 place deleted after the undo window', s.gone);
  check('I4 meal kept with the restaurant name', s.e1 && s.e1.place_id == null && s.e1.place_name === 'Candlenut', s.e1);
  await tab('intake'); await W(800); await pg.meals();
  txt = await body();
  check('I5a Intake lunch still names Candlenut', /Lunch[\s\S]{0,60}Candlenut/.test(txt), txt.slice(0, 500));
  const lunch = pg.getByRole('region', { name: /^(Your|By) Meals$/i }).locator('button[aria-expanded]', { hasText: 'Candlenut' }).first();
  if (await lunch.getAttribute('aria-expanded') !== 'true') { await lunch.click(); await W(500); }
  txt = await body();
  await t.shot('26-intake-open');
  check('I5b expanded meal says "From Candlenut" (no dead link)', /From Candlenut/.test(txt) && !/From your Candlenut/.test(txt), (txt.match(/From[^\n]*/g) || []).slice(0, 3));

  // K — shared → journal from the place menu, other branch of a chain
  await pg.social();
  await btn(/Friday Crew/).click(); await W(800);
  await pg.getByRole('button', { name: /Din Tai Fung/ }).first().click(); await W();
  await btn('More actions').click(); await W(300);
  txt = await body();
  check('K1 menu offers "Add to my journal" (not already in it: different branch)', /Add to my journal/.test(txt) && !/In your journal/.test(txt.split('Add to one of my lists')[0].slice(-200)), txt.slice(-400));
  await btn(/^Add to my journal/).click(); await W(1200);
  s = await db(() => ({ d: __db.places.filter(p => p.name === 'Din Tai Fung').map(p => [p.id, p.address, p.status]), links: __db.place_links.map(l => l.place_id + '>' + l.shared_place_id) }));
  check('K2 Marina branch added as its own journal place', s.d.length === 2 && s.d.some(x => /Raffles Blvd/.test(x[1])), s.d);
  const newDtf = s.d.find(x => /Raffles Blvd/.test(x[1]));
  check('K3 the copy is linked to the shared place', newDtf && s.links.includes(newDtf[0] + '>sp4'), s.links);
  await btn('More actions').click(); await W(300);
  await btn(/Add to one of my lists/).click(); await W(600);
  await t.shot('25-add-to-my-list');
  await pg.getByRole('button', { name: /^Add all: /i }).nth(1).click();
  await W(1000);
  s = await db(() => ({ d: __db.places.filter(p => p.name === 'Din Tai Fung').length, list: __db.personal_list_places.filter(x => x.list_id === 'L1').map(x => x.place_id) }));
  check('K4 "Add to one of my lists" reuses the journal copy (no 3rd Din Tai Fung)', s.d === 2, s.d);
  check('K5 …and puts it on the list', newDtf && s.list.includes(newDtf[0]), s.list);
  await btn('Done').click(); await W();
  await btn('Back').click(); await W();
  await btn(/Back to Social/).click(); await W();

  // L — journal → shared copy is linked
  await tab('overview');
  await pg.getByRole('button', { name: /Odette/ }).first().click(); await W();
  await btn('More actions').click(); await W(300);
  await btn(/Add to a list/).click(); await W(600);
  await pg.getByRole('button', { name: 'Copy: Friday Crew' }).click(); await W(1500);
  s = await db(() => { const sp = __db.shared_places.filter(p => p.name === 'Odette' && p.table_id === 't1'); return { sp: sp.map(p => p.id), links: __db.place_links.filter(l => l.place_id === 'j5').map(l => l.shared_place_id) }; });
  check('L1 copy to Friday Crew created', s.sp.length === 1, s.sp);
  check('L2 …and linked to the journal place', s.sp.length === 1 && s.links.includes(s.sp[0]), s.links);

  // M — delete a linked journal place: its meal opens the shared-list place
  await btn('Done').click(); await W(); await btn('Back').click(); await W();
  await tab('overview');
  await pg.getByRole('button', { name: /Burnt Ends/ }).first().click(); await W();
  await btn('More actions').click(); await W(300);
  await btn(/Delete place/).click(); await W(200); await btn(/Tap again to delete/).click(); await W(6000);
  s = await db(() => ({ e3: __db.intake_entries.find(e => e.id === 'e3'), sp1: __db.shared_places.some(p => p.id === 'sp1'), r: __db.shared_reviews.find(r => r.place_id === 'sp1' && r.user_id === 'me') }));
  check('M1 shared Burnt Ends and my verdict there are kept', s.sp1 && s.r && Number(s.r.overall) === 10, s.r);
  check('M2 meal now points at the shared place (database)', s.e3.shared_place_id === 'sp1' && s.e3.place_name === 'Burnt Ends', s.e3);
  await tab('intake'); await W(600);
  await pg.meals(); await pg.locator('button[aria-expanded]', { hasText: 'Burnt Ends' }).first().click(); await W(400);
  txt = await body();
  check('M3 Intake still names it right away (no reload)', /From your Burnt Ends/.test(txt), (txt.match(/From[^\n]*/g) || []));
  await btn(/From your Burnt Ends/).click(); await W(1200);
  txt = await body();
  await t.shot('27-meal-opens-shared');
  check('M4 tapping it opens Burnt Ends on Friday Crew', /Burnt Ends/.test(txt) && /Group average|verdict/i.test(txt), txt.slice(0, 300));
  check('no app errors', !t.errs.length, t.errs);
  const fails = t.results.filter(r => !r.ok).length; console.log(fails ? fails + ' FAILED' : 'ALL ' + t.results.length + ' PASSED');
  await t.b.close();
})();
