const { open } = require('./lib.cjs');
// Adding someone to a visit tells them. On their side it pops up even if the app was closed when it was
// sent, once, and in the background through the service worker (Android allows nothing else). On yours
// the visit says who's been told, and a send that fails isn't counted as sent.
const note = (id, x) => `{ id: '${id}', recipient: 'me', sender: 'f1', kind: 'visit_tag', read_at: null, answer: null, created_at: new Date(Date.now() - 3600e3).toISOString(), data: { by: 'Alex', day: '2026-12-19', slot: 'lunch', place: { name: 'Shiok Kitchen' }, people: [{ name: 'Alex', uid: 'f1' }, { name: 'Sam', uid: 'me' }], you: 1, dishes: [] }, ${x || ''} }`;
const receiver = async () => {
  const t = await open({ seed: `window.__db.notifications = [${note('n1')}, ${note('n0', "read_at: '2026-12-01T00:00:00Z', answer: 'yes',")}];` }); const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 500);
  const pop = pg.getByRole('status').filter({ hasText: 'Did you eat at Shiok Kitchen with Alex?' });
  check('R1 sent while my app was closed: it pops up when I open it', await pop.count() === 1);
  await t.shot('300-pop-up');
  await W(8000);
  check('R2 it stays long enough to tap, as it needs an answer', await pop.count() === 1);
  await pop.getByRole('button').first().click(); await W(700);
  check('R3 tapping it opens the visit', /Shiok Kitchen/.test(await pg.locator('body').innerText()) && await pg.getByRole('button', { name: /Yes/ }).count() >= 1);
  await pg.goto('http://app.test/'); await W(2500);
  check('R4 opened again: it doesn’t pop up twice, but the bell still counts it', await pop.count() === 0 && await pg.getByRole('button', { name: 'Notifications, 1 new' }).count() === 1);
  // in the background
  await pg.evaluate((n) => {
    window.__shown = []; window.Notification = function () { throw new TypeError('Illegal constructor'); }; window.Notification.permission = 'granted';
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { getRegistration: async () => ({ showNotification: async (title, o) => { window.__shown.push([title, o.tag]); } }) } });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    window.__db.notifications.push(eval('(' + n + ')'));
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.__hid !== 0 });
    window.dispatchEvent(new Event('focus'));
  }, note('n2'));
  await pg.evaluate(() => { window.__hid = 0; document.dispatchEvent(new Event('visibilitychange')); window.__hid = 1; }); await W(900);
  check('R5 in the background it alerts through the service worker, as Android needs', await pg.evaluate(() => window.__shown.length === 1 && window.__shown[0][1] === 'n2'), await pg.evaluate(() => window.__shown));
  check('no app errors (receiver)', !t.errs.length, t.errs); await t.b.close();
};
const sender = async () => {
  const t = await open({ seed: 'window.__db.notifications = [];' }); const { pg, check, db } = t; const W = (ms) => pg.waitForTimeout(ms || 500);
  await pg.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /Din Tai Fung/.test(x.textContent || '')); if (b) b.click(); }); await W(1000);
  await pg.getByRole('button', { name: /We went again/ }).click(); await W(900);
  await pg.getByRole('radio', { name: 'Dinner' }).click(); await W(200);
  await pg.getByRole('button', { name: 'Add someone' }).click(); await W(700);
  await pg.getByLabel('Someone else’s name').fill('alex'); await pg.keyboard.press('Enter'); await W(400);
  const who = pg.getByRole('group', { name: 'Who’s been told' });
  check('S1 typing the name of someone on a list with me links them, and says they’ll be told', /Alex will be told when you save/.test(await who.innerText()), await who.innerText());
  await pg.evaluate(() => { window.__failOnce = 'notifications'; });
  await pg.getByRole('button', { name: /Save visit/ }).click(); await W(1500);
  let s = await db(() => ({ n: __db.notifications.length, v: __db.visits.filter(x => x.place_id === 'j4').slice(-1)[0] }));
  check('S2 a send that fails: the visit is saved, it says Alex wasn’t told, and doesn’t count them as told', s.n === 0 && s.v && s.v.people.length === 2 && !((s.v.meals || {}).tagged || []).length && /Your visit is saved, but Alex wasn’t told\./.test(await who.innerText()), [s, await who.innerText()]);
  await t.shot('301-not-told');
  await pg.getByRole('button', { name: 'Tell them: Alex' }).click(); await W(900);
  s = await db(() => __db.notifications);
  check('S3 “Tell them” sends it, and the visit says so', s.length === 1 && s[0].recipient === 'f1' && s[0].data.place.name === 'Din Tai Fung' && s[0].data.visit_id && /Alex has been told, not opened yet/.test(await who.innerText()), await who.innerText());
  await pg.getByRole('button', { name: 'Send again: Alex' }).click(); await W(900);
  check('S4 “Send again” replaces it: one per visit', await db(() => __db.notifications.length) === 1);
  await pg.getByRole('button', { name: /Save visit/ }).click(); await W(1500);
  s = await db(() => ({ n: __db.notifications.length, k: __db.visits.filter(x => x.place_id === 'j4' && !x.legacy).length, t: __db.visits.filter(x => x.place_id === 'j4').slice(-1)[0].meals.tagged }));
  check('S5 saving again: no second message, no second visit', s.n === 1 && s.k === 1 && s.t.join() === 'f1', s);
  await db(() => { __db.notifications[0].read_at = '2026-12-19T09:00:00Z'; __db.notifications[0].answer = 'yes'; });
  await pg.getByRole('button', { name: /Dinner/ }).first().click(); await W(1200);
  check('S6 later it says what they answered', /Alex said yes/.test(await who.innerText()), await who.innerText());
  check('no app errors (sender)', !t.errs.length, t.errs); await t.b.close();
};
Promise.all([receiver(), sender()]).catch(e => { console.log(String(e.stack || e).slice(0, 900)); process.exit(1); });
