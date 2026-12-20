const { open } = require('./lib.cjs');
// Photos already stored: a big older place photo (a 1600 px PNG) is shrunk in the
// background once, under the same name; small ones are left alone; someone else's
// folder is never touched; and Account → Check photo sizes reports it all.
const BASE = 'https://wgtvajhtqubcujqzqkyc.supabase.co/storage/v1/object/public/photos/';
const seed = `window.__files = [
  { path: 'me/old-big.png', size: 0, type: 'image/png' },
  { path: 'me/ok.jpg', size: 80 * 1024, type: 'image/jpeg' },
  { path: 'me/meals/a-t.webp', size: 9 * 1024, type: 'image/webp' },
  { path: 'me/meals/a-f.webp', size: 100 * 1024, type: 'image/webp' },
  { path: 'f1/theirs.png', size: 900 * 1024, type: 'image/png' },
];`;
(async () => {
  const t = await open({ seed }); const { pg, check } = t;
  // the stored big photo: 1600×1200 of noise as PNG (several MB)
  const b64 = await pg.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 1600; c.height = 1200;
    const g = c.getContext('2d'), im = g.createImageData(1600, 1200);
    for (let i = 0; i < im.data.length; i++) im.data[i] = (i % 4 === 3) ? 255 : (Math.random() * 256) | 0;
    g.putImageData(im, 0, 0);
    const b = await new Promise(r => c.toBlob(r, 'image/png'));
    return await new Promise(r => { const f = new FileReader(); f.onload = () => r(String(f.result).split(',')[1]); f.readAsDataURL(b); });
  });
  const big = Buffer.from(b64, 'base64');
  const fetched = [];
  await pg.route(BASE + '**', r => { fetched.push(r.request().url().slice(BASE.length)); return r.fulfill({ contentType: 'image/png', body: big }); });
  await pg.evaluate((n) => { window.__files[0].size = n; }, big.length);
  console.log('   older photo: ' + Math.round(big.length / 1024) + ' KB PNG');

  // background pass, a few seconds after opening
  await pg.waitForFunction(() => (window.__uploads || []).some(u => u.path === 'me/old-big.png'), null, { timeout: 30000 });
  await pg.waitForTimeout(500);
  const u = await pg.evaluate(() => window.__uploads);
  const up = u.find(x => x.path === 'me/old-big.png');
  console.log('   shrunk to: ' + Math.round(up.size / 1024) + ' KB ' + up.type);
  check('S1 big older photo shrunk under the same name (links keep working)', up.upsert && up.size <= 110 * 1024 && /^image\/(webp|jpeg)$/.test(up.type) && up.cacheControl === '31536000', up);
  check('S2 only the big one was downloaded and replaced', fetched.length === 1 && fetched[0] === 'me/old-big.png' && u.length === 1, { fetched, u });
  check('S3 someone else’s folder not touched', !fetched.some(x => x.startsWith('f1/')));
  check('S4 done once on this phone', await pg.evaluate(() => !!localStorage.getItem('st-photos-shrunk-v1:me')));

  // Account → Check photo sizes
  await pg.locator('[data-tour=tab-account]').click(); await pg.waitForTimeout(800);
  check('S5 Photo storage section shown', await pg.getByText('Photo storage').count() === 1);
  await pg.getByRole('button', { name: /Check photo sizes/ }).click();
  await pg.getByText(/photo files use/).waitFor({ timeout: 15000 });
  const msg = await pg.getByText(/photo files use/).innerText();
  console.log('   ' + msg);
  check('S6 reports all small, 4 files, largest ≤ 110 KB', /^All small already\. 4 photo files use .+ in all; the largest is (\d+) KB\.$/.test(msg) && +msg.match(/largest is (\d+) KB/)[1] <= 110, msg);
  check('no page errors', t.errs.length === 0, t.errs);
  await t.shot('150-photo-sizes');
  await t.b.close();

  // before meal_photos.sql: no section, no background pass
  const t2 = await open({ seed, pre: 'window.__noPhotos = true;' });
  await t2.pg.waitForTimeout(9500);
  t2.check('S7 without the SQL: nothing shrunk', (await t2.pg.evaluate(() => (window.__uploads || []).length)) === 0);
  await t2.pg.locator('[data-tour=tab-account]').click(); await t2.pg.waitForTimeout(800);
  t2.check('S8 without the SQL: no Photo storage section', await t2.pg.getByText('Photo storage').count() === 0);
  t2.check('no page errors (no SQL)', t2.errs.length === 0, t2.errs);
  await t2.b.close();
})();
