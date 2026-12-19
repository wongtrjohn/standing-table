const { open } = require('./lib.cjs');
(async () => {
  const t = await open(); const { pg, check, db } = t;
  const s = await db(() => ({ links: __db.place_links.map(l => l.place_id + '>' + l.shared_place_id).sort(), j1: __db.places.find(p => p.id === 'j1'), j1v: __db.visits.filter(v => v.place_id === 'j1').map(v => [v.day, v.overall, v.shared_place_id || null, v.legacy]), sp5: __db.shared_places.find(p => p.id === 'sp5'), j5: __db.places.find(p => p.id === 'j5') }));
  check('A1 catch-up links Burnt Ends and Odette to their matches', s.links.includes('j1>sp1') && s.links.includes('j5>sp5'), s.links);
  check('A2 other Din Tai Fung branch (different address) not linked', !s.links.some(l => l.includes('sp4')));
  check('A3 past shared verdict (9) added as a visit, original review kept as a visit', s.j1v.length === 2 && s.j1v.some(v => v[1] === 9 && v[2] === 'sp1') && s.j1v.some(v => v[1] === 8 && v[3]), s.j1v);
  check('A4 journal score is the average of visits (8.5)', Number(s.j1.overall) === 8.5, s.j1.overall);
  check('A5 missing hours + website filled into journal', s.j1.hours === 'Tue-Sat 6pm-11pm' && s.j1.website === 'https://burntends.com.sg', [s.j1.hours, s.j1.website]);
  check('A6 journal address not overwritten', s.j1.address === '7 Dempsey Rd');
  check('A7 Odette address + website filled from shared', s.j5.address === "1 St Andrew's Rd" && s.j5.website === 'https://odetterestaurant.com', [s.j5.address, s.j5.website]);
  check('A8 shared review unchanged by catch-up (still 9)', await db(() => __db.shared_reviews.find(r => r.place_id === 'sp1' && r.user_id === 'me').overall) === 9);
  check('no app errors', !t.errs.length, t.errs);
  const fails = t.results.filter(r => !r.ok).length; console.log(fails ? fails + ' FAILED' : 'ALL ' + t.results.length + ' PASSED');
  await t.b.close();
})();
