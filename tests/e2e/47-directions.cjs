const { open } = require('./lib.cjs');
// Directions on the map's place card, and the address on a place's page, ask which app: Google Maps or Waze.
// Google's map is stood in for here.
const maps = `
  window.__pins = [];
  class M { constructor(o) { this.o = o; this.on = {}; if (o && o.icon && o.title && o.clickable !== false) window.__pins.push(this); } addListener(k, f) { this.on[k] = f; }
    setMap() {} setCenter() {} setZoom() {} panTo() {} fitBounds() {} setIcon() {} setZIndex() {} setPosition() {} }
  class Map_ extends M { constructor(el) { super(null); } }
  class B { extend() {} getCenter() { return {}; } }
  window.google = { maps: { Map: Map_, Marker: M, LatLngBounds: B, Size: class {}, Point: class {} } };
  window.__db.places.forEach((p, i) => { p.lat = 1.28 + i / 100; p.lng = 103.84; });
  window.addEventListener('DOMContentLoaded', () => { const t = setInterval(() => { if (window.loadGoogleMaps) { window.loadGoogleMaps = () => Promise.resolve(window.google.maps); clearInterval(t); } }, 5); });
`;
const card = async () => {
  const t = await open({ seed: maps }), { pg, check } = t, W = (ms) => pg.waitForTimeout(ms || 500);
  await pg.locator('[data-tour=tab-map]').click(); await W(1200);
  await pg.getByRole('button', { name: /^Show \d+ place/ }).click(); await W(1200);
  const pin = await pg.evaluate(() => { const m = window.__pins[window.__pins.length - 1]; m.on.click(); return { name: m.__entry.name, lat: m.o.position.lat, lng: m.o.position.lng }; }); await W();
  const dir = pg.getByRole('button', { name: 'Directions' }), menu = pg.getByRole('menu', { name: 'Open in' });
  check('D1 the card has Directions, closed', await dir.getAttribute('aria-expanded') === 'false' && await menu.count() === 0);
  await dir.click(); await W();
  const items = await menu.getByRole('menuitem').evaluateAll(a => a.map(x => ({ n: x.textContent.trim(), h: x.href, t: x.target, b: x.getBoundingClientRect().toJSON() })));
  check('D2 it offers Google Maps and Waze', items.map(x => x.n).join() === 'Google Maps,Waze', items);
  check('D3 Google Maps looks the place up by name', items[0].h.startsWith('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(pin.name)), items[0]);
  const w = new URL(items[1].h);
  check('D4 Waze is given the pin, and doesn’t set off by itself', w.host === 'waze.com' && w.pathname === '/ul' && w.searchParams.get('ll') === pin.lat + ',' + pin.lng && !w.searchParams.has('navigate'), [items[1], pin]);
  check('D5 each is easy to tap and on screen', items.every(x => x.b.height >= 44 && x.b.left >= 0 && x.b.right <= 400 && x.b.top >= 0 && x.b.bottom <= 860), items);
  await t.shot('470-directions');
  await pg.keyboard.press('Escape'); await W();
  check('D6 Escape closes the menu and keeps the card', await menu.count() === 0 && await dir.count() === 1);
  for (const [name, host] of [['Google Maps', 'www.google.com'], ['Waze', 'waze.com']]) {
    await dir.click(); await W();
    const asked = pg.context().waitForEvent('request', r => new URL(r.url()).host === host).then(() => true, () => false);
    const popup = pg.waitForEvent('popup');
    await menu.getByRole('menuitem', { name }).click();
    const pop = await popup; await W();
    check('D7 ' + name + ' opens in its own window, and the menu closes', await asked && await menu.count() === 0 && await dir.count() === 1);
    await pop.close();
  }
  check('D8 no page errors', !t.errs.length, t.errs);
  await t.b.close();
};
// the address on a place's page, from your journal or a shared list; without a pin, Waze looks up the address
const page = async (n, seed, name, address, waze, go) => {
  const t = await open({ seed }), { pg, check } = t, W = (ms) => pg.waitForTimeout(ms || 500);
  await go(pg, W);
  const row = pg.getByRole('button', { name: new RegExp('^Address ?' + address) }), menu = pg.getByRole('menu', { name: 'Open in' });
  await row.scrollIntoViewIfNeeded(); await W();
  check(n + 'a the address is a menu, closed', await row.getAttribute('aria-haspopup') === 'menu' && await row.getAttribute('aria-expanded') === 'false' && await menu.count() === 0);
  await row.click(); await W();
  const items = await menu.getByRole('menuitem').evaluateAll(a => a.map(x => ({ n: x.textContent.trim(), h: x.href, b: x.getBoundingClientRect().toJSON() })));
  check(n + 'b it offers Google Maps and Waze', items.map(x => x.n).join() === 'Google Maps,Waze', items);
  check(n + 'c each goes to this place', items[0].h === 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(name + ' ' + address) && items[1].h === 'https://waze.com/ul?' + waze, items);
  check(n + 'd both are on screen', items.every(x => x.b.left >= 0 && x.b.right <= 400 && x.b.top >= 0 && x.b.bottom <= 860), items);
  await t.shot('471-address-' + n);
  await pg.keyboard.press('Escape'); await W();
  check(n + 'e Escape closes the menu, not the page', await menu.count() === 0 && await row.count() === 1);
  check(n + 'f no page errors', !t.errs.length, t.errs);
  await t.b.close();
};
const journal = async (pg, W) => { await pg.getByRole('button', { name: /Burnt Ends/ }).first().click(); await W(900); };
const shared = async (pg, W) => {
  await pg.locator('[data-tour=tab-tables]').click(); await W();
  await pg.getByRole('button', { name: /Friday Crew/ }).first().click(); await W(800);
  await pg.getByRole('button', { name: /^Wishlist|^Want/ }).first().click().catch(() => {}); await W(300);
  await pg.getByRole('button', { name: /Lau Pa Sat/ }).first().click(); await W(700);
};
(async () => {
  await card();
  await page('J', '', 'Burnt Ends', '7 Dempsey Rd', 'q=' + encodeURIComponent('7 Dempsey Rd'), journal);
  await page('S', '', 'Lau Pa Sat', '18 Raffles Quay', 'll=' + encodeURIComponent('1.2807,103.8504'), shared);
})().catch(e => { console.log(String(e.stack || e).slice(0, 900)); process.exit(1); });
