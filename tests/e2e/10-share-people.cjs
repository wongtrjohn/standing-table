const { open } = require('./lib.cjs');
// Intake → Social (a warm card with two lines: Share, and Shared with You).
// Share: pick what (your Daily summary or your Nutrition goals), who (people on a shared list with
// you) and for how long (until you stop, a week, a month or a day you pick). Shared with You: the
// people sharing with you; open one to switch between their Daily summary (with a picture of
// each food) and their nutrition goals, see how long it's shared, and offer yours back.
// A notification that someone shared opens Intake with Social open and glowing on them.
(async () => {
  const seed = `(() => {
    const db = window.__db;
    const iso = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    window.__iso = iso;
    const e = (id, owner, day, slot, name, n, photos) => ({ id, owner, day, slot, name, qty: 1, base: n, n, photos: photos || [], created_at: day + 'T10:00:00Z' });
    db.intake_entries = [
      e('m1', 'me', iso(0), 'lunch', 'Chicken rice', { kcal: 600, protein: 30 }),
      e('f1a', 'f1', iso(0), 'breakfast', 'Kaya toast', { kcal: 300, protein: 8 }),
      e('f1b', 'f1', iso(0), 'lunch', 'Yong tau foo', { kcal: 450, protein: 25 }, [{ id: 'ph1', t: 'https://photos.test/storage/v1/object/public/photos/f1/meals/ph1-t.webp', f: 'https://photos.test/storage/v1/object/public/photos/f1/meals/ph1-f.webp' }]),
      e('f1e', 'f1', iso(0), 'dinner', 'Teh peng', { kcal: 120 }),
      e('f1c', 'f1', iso(10), 'dinner', 'Bak kut teh', { kcal: 550, protein: 35 }),
      e('f1d', 'f1', iso(80), 'lunch', 'Hokkien mee', { kcal: 620, protein: 22 }),
    ];
    const goals = { name: 'Basics', main: 'kcal', keys: ['protein'], goals: { kcal: { goal: 1800, type: 'max' }, protein: { goal: 60, type: 'min' } }, pp: { 'kaya toast': 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==' } };
    db.intake_viewers = [{ owner: 'f1', viewer: 'me', from_day: null, active: true, summary: true, goal: false, until_day: null, goal_until: null, goals, created_at: '2026-01-01' }];
  })();`;
  const t = await open({ seed }); const { pg, check } = t;
  await pg.route(/photos\.test\//, r => r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'image/gif' }, body: Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64') }));
  const W = (ms) => pg.waitForTimeout(ms || 600);
  const body = () => pg.locator('body').innerText();
  await pg.locator('[data-tour=tab-intake]').click(); await W(1200);

  // ── Social: two lines ──────────────────────────────────────────────────────
  const social = pg.getByRole('region', { name: 'Social' });
  const head = social.getByRole('button', { name: /^Social:/ });
  check('S1 a Social card', await social.count() === 1 && /Social/.test(await social.innerText()));
  await head.scrollIntoViewIfNeeded(); await head.click(); await W();
  check('S2 opened, it has Share and Shared with You', await social.getByRole('button', { name: /^Share: / }).count() === 1 && await social.getByRole('button', { name: /^Shared with You: 1 person/ }).count() === 1);
  await social.getByRole('button', { name: /^Shared with You/ }).click(); await W();
  await t.shot('100-social');

  // ── someone shares with me ─────────────────────────────────────────────────
  await social.getByRole('listitem', { name: 'Open what Alex shares with you' }).click(); await W(1000);
  let txt = await body();
  check('F1 their page: Daily summary, all days, until Alex stops', /Daily summary · all days, until Alex stops/.test(txt), txt.slice(0, 300));
  check('F2 a switch between their Daily summary and their nutrition goals (not shared yet)', await pg.getByRole('tab', { name: 'Daily summary' }).getAttribute('aria-selected') === 'true' && await pg.getByRole('tab', { name: 'Alex’s nutrition goals' }).isDisabled());
  check('F3 the first eight weeks', /2\s*days shown so far/.test(txt) && !/Hokkien mee/.test(txt) && await pg.getByRole('button', { name: 'Show earlier days' }).count() === 1, txt.slice(0, 500));
  await pg.getByRole('button', { name: /: main goal met/ }).first().click(); await W();
  txt = await body();
  check('F4 a day opens, biggest first', txt.indexOf('Yong tau foo') > 0 && txt.indexOf('Yong tau foo') < txt.indexOf('Kaya toast'), txt.slice(0, 700));
  const pics = await pg.evaluate(() => [...document.querySelectorAll('img')].filter(i => /^data:image\/gif|ph1-t\.webp$/.test(i.src)).length);
  check('F5 foods show their picture: their photo, or their product’s picture', pics === 2, pics);
  await pg.getByRole('button', { name: 'View photo of Yong tau foo' }).click(); await W(400);
  const viewer = pg.getByRole('dialog', { name: 'Photo viewer' });
  check('F5b tapping a food’s picture opens it big (the full-size photo)', await viewer.count() === 1 && /ph1-f\.webp$/.test(await viewer.locator('img').getAttribute('src')));
  check('F5c …and you can go on to the day’s other pictures', /1 of 2|1 \/ 2/.test(await viewer.innerText()) || await viewer.getByRole('button', { name: /Next/ }).count() === 1, await viewer.innerText());
  await viewer.getByRole('button', { name: 'Close photo' }).click(); await W(300);
  check('F5d the product’s picture opens too', await pg.getByRole('button', { name: 'View photo of Kaya toast' }).count() === 1 && await pg.getByRole('button', { name: 'View photo of Teh peng' }).count() === 0);
  check('F6 …and a food icon where there is none', await pg.evaluate(() => { const b = document.querySelector('button[aria-label="See the nutrition of Teh peng"]'); const box = b && b.parentElement.querySelector(':scope > span[aria-hidden="true"] svg'); return !!box; }));
  await pg.getByRole('button', { name: 'See the nutrition of Yong tau foo' }).click(); await W(500);
  const info = pg.getByRole('group', { name: 'Nutrition of Yong tau foo' });
  check('F6b tapping a food shows its nutrition, like your own item’s sheet', await info.count() === 1 && await info.getByRole('group', { name: 'Calories: 450 kcal' }).count() === 1 && await info.getByRole('group', { name: 'Protein: 25 g' }).count() === 1 && /Amount \(servings\)/.test(await info.innerText()) && /Lunch/.test(await info.innerText()));
  check('F6c …to look at only: nothing to type in or save', await info.locator('input, textarea').count() === 0 && await info.getByRole('button', { name: /Save|Remove/ }).count() === 0 && /Only Alex can change it/.test(await info.innerText()));
  await info.getByRole('button', { name: 'All nutrients' }).click(); await W(200);
  check('F6d all nutrients can be shown', /Vitamin C/.test(await info.innerText()));
  await t.shot('101b-friend-food-info');
  await info.getByRole('button', { name: 'Done' }).click(); await W(400);
  check('F6e Done closes it', await pg.getByRole('group', { name: 'Nutrition of Yong tau foo' }).count() === 0);
  await t.shot('101-friend-summary');
  await pg.getByRole('button', { name: 'Show earlier days' }).click(); await W(800);
  check('F7 earlier days load', /3\s*days logged/.test(await body()));

  // share mine back, from the prompt at the bottom
  const back = pg.getByRole('region', { name: 'Share back' });
  check('F8 the prompt: Share my daily summary with Alex also?', await back.getByRole('button', { name: 'Share my daily summary with Alex also?' }).count() === 1 && await back.getByRole('button', { name: 'Close this suggestion' }).count() === 1);
  await back.getByRole('button', { name: /Share my daily summary/ }).click(); await W(800);
  check('F9 it opens Share with Daily summary and Alex already picked', await pg.getByRole('radio', { name: 'Daily summary' }).getAttribute('aria-checked') === 'true' && await pg.getByRole('radio', { name: 'Alex' }).getAttribute('aria-checked') === 'true');
  await pg.getByRole('radio', { name: 'A week' }).click(); await W(200);
  check('F10 it says how long', /Shared until 26 Dec 2026\. You can stop it any time\./.test(await body()));
  await pg.getByRole('button', { name: 'Share my daily summary' }).click(); await W(800);
  let v = await pg.evaluate(() => window.__db.intake_viewers.find(x => x.owner === 'me'));
  check('F11 shared: Daily summary with Alex until 26 Dec, with my goals', v && v.viewer === 'f1' && v.summary === true && v.goal === false && v.until_day === '2026-12-26' && v.goals && v.goals.main, v);
  check('F12 …and it says so', /Your daily summary is shared with Alex, until 26 Dec 2026\./.test(await body()));
  await pg.getByRole('button', { name: 'Done' }).click(); await W(800);
  check('F13 back on Alex’s page, the prompt now offers my nutrition goals', await pg.getByRole('button', { name: 'Share my nutrition goals with Alex also?' }).count() === 1);
  await pg.getByRole('button', { name: 'Close this suggestion' }).click(); await W(300);
  check('F14 × closes the prompt', await pg.getByRole('region', { name: 'Share back' }).count() === 0);

  // they share their goals too, for a while
  await pg.evaluate(() => { Object.assign(window.__db.intake_viewers.find(x => x.owner === 'f1'), { goal: true, goal_until: '2026-12-31' }); });
  await pg.getByRole('button', { name: 'Back to Intake' }).click(); await W();
  await head.click(); await W(200); await head.click(); await W(800);   // closing and opening Social looks again
  check('G0 Social stayed open after coming back', await social.getByRole('button', { name: /^Shared with You/ }).getAttribute('aria-expanded') === 'true');
  await social.getByRole('listitem', { name: 'Open what Alex shares with you' }).click(); await W(1000);
  check('G1 both shown, with how long', /Nutrition goals · until 31 Dec 2026/.test(await body()));
  await pg.getByRole('tab', { name: 'Alex’s nutrition goals' }).click(); await W();
  txt = await body();
  check('G2 their goals: the main one and the rest', /Basics\s*In use\s*2 goals/.test(txt) && /Calories\s*Main/.test(txt) && /1,800 kcal/.test(txt) && /Protein/.test(txt) && /60 g/.test(txt), txt.slice(0, 600));
  await t.shot('102-friend-goals');
  await pg.getByRole('button', { name: 'Back to Intake' }).click(); await W();

  // ── I share my goals ─────────────────────────────────────────────────────────
  await social.getByRole('button', { name: /^Share: / }).click(); await W(800);
  check('M1 Share asks what first', await pg.getByRole('radiogroup', { name: 'What to share' }).count() === 1 && await pg.getByRole('radiogroup', { name: 'Who to share with' }).count() === 0);
  await pg.getByRole('radio', { name: 'My nutrition goals' }).click(); await W(300);
  await pg.getByRole('radio', { name: /^Alex/ }).click(); await W(300);
  check('M2 then for how long (until I stop by default)', await pg.getByRole('radio', { name: 'Until I stop' }).getAttribute('aria-checked') === 'true');
  await t.shot('103-share-flow');
  await pg.getByRole('button', { name: 'Share my nutrition goals' }).click(); await W(800);
  v = await pg.evaluate(() => window.__db.intake_viewers.find(x => x.owner === 'me'));
  check('M3 Alex now gets my goals too, until I stop; the daily summary stays', v.goal === true && v.goal_until == null && v.summary === true && v.until_day === '2026-12-26', v);
  await pg.getByRole('button', { name: 'See and change what you share, or make a link' }).click(); await W(800);
  check('M4 Sharing lists both, with how long', /Daily summary: all days, and new days, until 26 Dec 2026 · Nutrition goals until you stop/.test(await body()), (await body()).slice(0, 600));
  const sw = pg.getByRole('switch', { name: /sharing with Alex/ });
  await sw.click(); await W();
  check('M5 turn off', (await pg.evaluate(() => window.__db.intake_viewers.find(x => x.owner === 'me').active)) === false);
  await sw.click(); await W();
  await pg.getByRole('button', { name: 'Stop sharing all' }).click(); await W(200);
  await pg.getByRole('button', { name: 'Tap again to stop sharing all' }).click(); await W();
  check('M6 stopped', !(await pg.evaluate(() => window.__db.intake_viewers.some(x => x.owner === 'me'))));
  await pg.getByRole('button', { name: 'Back' }).first().click(); await W();

  // a share that has ended is gone
  await pg.evaluate(() => { Object.assign(window.__db.intake_viewers.find(x => x.owner === 'f1'), { until_day: '2026-12-18', goal_until: '2026-12-18' }); });
  await head.click(); await W(200); await head.click(); await W(800);
  check('E1 when it ends, they’re no longer under Shared with You', await social.getByRole('button', { name: /^Shared with You: no one yet/ }).count() === 1);
  check('no app errors', !t.errs.length, t.errs);
  await t.b.close();

  // ── a notification that someone shared: Intake, Social open and glowing on them ──
  const t2 = await open({ seed: seed + `window.__db.notifications = [{ id: 'n9', recipient: 'me', sender: 'f1', kind: 'food_share', read_at: null, answer: null, created_at: '2026-12-19T10:00:00Z', data: { by: 'Alex', summary: true, goal: false, from_day: null, until_day: null } }];` });
  const p2 = t2.pg;
  await p2.waitForTimeout(900);
  await p2.getByRole('button', { name: /^Notifications/ }).click(); await p2.waitForTimeout(800);
  t2.check('N1 it reads “Alex shared their daily summary with you”', /Alex shared their daily summary with you/.test(await p2.getByRole('dialog', { name: 'Notifications' }).innerText()));
  await p2.getByRole('button', { name: /^See it: Alex shared their daily summary/ }).click(); await p2.waitForTimeout(1500);
  const s2 = p2.getByRole('region', { name: 'Social' });
  t2.check('N2 it opens Intake with Social open', await s2.count() === 1 && await s2.getByRole('button', { name: /^Social:/ }).getAttribute('aria-expanded') === 'true' && await s2.getByRole('button', { name: /^Shared with You/ }).getAttribute('aria-expanded') === 'true');
  const glow = await s2.evaluate(e => e.style.boxShadow);
  t2.check('N3 …glowing, with Alex marked new', /2\.5px/.test(glow) && /New/.test(await s2.getByRole('listitem', { name: 'Open what Alex shares with you' }).innerText()), [glow, await s2.innerText()]);
  await t2.shot('104-social-from-notification');
  t2.check('no app errors (notification)', !t2.errs.length, t2.errs);
  await t2.b.close();

  // ── before social.sql: the daily summary as before; goals need the SQL ───────
  const t3 = await open({ seed, pre: 'window.__noSocial = true;' });
  const p3 = t3.pg;
  await p3.locator('[data-tour=tab-intake]').click(); await p3.waitForTimeout(1200);
  const s3 = p3.getByRole('region', { name: 'Social' });
  await s3.getByRole('button', { name: /^Social:/ }).scrollIntoViewIfNeeded(); await s3.getByRole('button', { name: /^Social:/ }).click(); await p3.waitForTimeout(600);
  await s3.getByRole('button', { name: /^Share: / }).click(); await p3.waitForTimeout(800);
  await p3.getByRole('radio', { name: 'My nutrition goals' }).click(); await p3.waitForTimeout(300);
  t3.check('O1 without social.sql, sharing goals asks for it', /run supabase\/social\.sql/.test(await p3.locator('body').innerText()) && await p3.getByRole('button', { name: 'Share my nutrition goals' }).isDisabled());
  await p3.getByRole('radio', { name: 'Daily summary' }).click(); await p3.waitForTimeout(300);
  await p3.getByRole('radio', { name: /^Alex/ }).click(); await p3.waitForTimeout(300);
  await p3.getByRole('button', { name: 'Share my daily summary' }).click(); await p3.waitForTimeout(800);
  const v3 = await p3.evaluate(() => window.__db.intake_viewers.find(x => x.owner === 'me'));
  t3.check('O2 …the daily summary still shares (until you stop)', v3 && v3.viewer === 'f1' && v3.summary === undefined && v3.active, v3);
  t3.check('no app errors (no social.sql)', !t3.errs.length, t3.errs);
  await t3.b.close();
})();
