(function () {
  const db = window.__db;
  const S = (n) => ({ food: n, value: n, vibe: n, service: n });
  db.profiles = [{ id: 'me', name: 'Sam', handle: 'sam-1', guide_public: false }, { id: 'f1', name: 'Alex', handle: 'alex-1' }];
  db.shared_tables = [{ id: 't1', name: 'Friday Crew', code: 'ABCD', created_by: 'f1', created_at: '2026-01-01' }, { id: 't2', name: 'Date nights', code: 'EFGH', created_by: 'me', created_at: '2026-02-01' },
    { id: 't3', name: 'Sydney eats', code: 'SYD1', created_by: 'f1', created_at: '2026-03-01' }, { id: 't4', name: 'Sydney round 2', code: 'SYD2', created_by: 'me', created_at: '2026-04-01' }];
  db.shared_table_members = [{ table_id: 't1', user_id: 'me' }, { table_id: 't1', user_id: 'f1' }, { table_id: 't2', user_id: 'me' }, { table_id: 't2', user_id: 'f1' },
    { table_id: 't3', user_id: 'me' }, { table_id: 't3', user_id: 'f1' }, { table_id: 't4', user_id: 'me' }];
  db.places = [
    { id: 'j1', owner: 'me', name: 'Burnt Ends', cuisine: 'BBQ', hood: 'Dempsey', address: '7 Dempsey Rd', status: 'reviewed', s: S(8), overall: 8, again: true, date: '2026-09-01', price: 4, photos: [], tags: [], meal: [], occasion: [], created_at: '2026-09-01T10:00:00Z' },
    { id: 'j2', owner: 'me', name: 'Candlenut', cuisine: 'Peranakan', hood: 'Dempsey', address: '17A Dempsey Rd', status: 'want', fav: true, price: 3, photos: [], tags: ['lunch'], meal: [], occasion: [], created_at: '2026-08-01T10:00:00Z' },
    { id: 'j2b', owner: 'me', name: 'Candlenut', cuisine: 'Peranakan', hood: 'Dempsey', address: '17A Dempsey Road, Singapore 249676', status: 'visited', hours: 'Mon-Sun 12-3', price: 3, photos: [], tags: [], meal: [], occasion: [], date: '2026-10-01', created_at: '2026-10-01T10:00:00Z' },
    { id: 'j4', owner: 'me', name: 'Din Tai Fung', cuisine: 'Chinese', hood: 'Orchard', address: '290 Orchard Rd', status: 'reviewed', s: S(7), overall: 7, again: true, date: '2026-07-01', price: 2, photos: [], tags: [], meal: [], occasion: [], created_at: '2026-07-01T10:00:00Z' },
    { id: 'j5', owner: 'me', name: 'Odette', cuisine: 'French', hood: 'Civic District', address: '', status: 'want', price: 4, photos: [], tags: [], meal: [], occasion: [], created_at: '2026-06-01T10:00:00Z' },
  ];
  db.shared_places = [
    { id: 'sp1', table_id: 't1', created_by: 'f1', name: 'Burnt Ends', cuisine: 'BBQ', hood: 'Dempsey', address: '7 Dempsey Road', hours: 'Tue-Sat 6pm-11pm', website: 'https://burntends.com.sg', status: 'visited', price: 4, photos: [], tags: [], created_at: '2026-10-20T10:00:00Z' },
    { id: 'sp2', table_id: 't1', created_by: 'f1', name: 'Lau Pa Sat', cuisine: 'Hawker', hood: 'CBD', address: '18 Raffles Quay', status: 'want', price: 1, photos: ['https://example.com/lps.jpg'], lat: 1.2807, lng: 103.8504, tags: [], created_at: '2026-11-01T10:00:00Z' },
    { id: 'sp3', table_id: 't2', created_by: 'me', name: 'Lau Pa Sat', cuisine: 'Hawker', hood: 'CBD', address: '18 Raffles Quay', status: 'want', price: 1, photos: [], tags: [], created_at: '2026-11-02T10:00:00Z' },
    { id: 'sp4', table_id: 't1', created_by: 'f1', name: 'Din Tai Fung', cuisine: 'Chinese', hood: 'Marina', address: '6 Raffles Blvd, Marina Square', status: 'visited', price: 2, photos: [], tags: [], created_at: '2026-11-03T10:00:00Z' },
    { id: 'sp6', table_id: 't3', created_by: 'f1', name: 'Bennelong', cuisine: 'Modern Australian', hood: 'Sydney Opera House', address: 'Bennelong Point, Sydney NSW 2000', status: 'visited', price: 4, photos: ['https://example.com/benne.jpg'], lat: -33.8568, lng: 151.2153, tags: [], created_at: '2026-03-05T10:00:00Z' },
    { id: 'sp7', table_id: 't3', created_by: 'me', name: 'Quay', cuisine: 'Modern Australian', hood: 'The Rocks', address: 'Upper Level, Overseas Passenger Terminal, The Rocks NSW 2000', status: 'visited', price: 4, photos: [], tags: [], created_at: '2026-03-06T10:00:00Z' },
    { id: 'sp8', table_id: 't4', created_by: 'me', name: 'Quay', cuisine: 'Modern Australian', hood: 'The Rocks', address: 'Upper Level, Overseas Passenger Terminal, The Rocks NSW 2000', status: 'visited', price: 4, photos: [], tags: [], created_at: '2026-04-06T10:00:00Z' },
    { id: 'sp9', table_id: 't3', created_by: 'f1', name: 'Mr Wong', cuisine: 'Cantonese', hood: 'CBD', address: '3 Bridge Ln, Sydney NSW 2000', status: 'visited', price: 3, photos: [], tags: [], created_at: '2026-03-07T10:00:00Z' },
    { id: 'sp5', table_id: 't2', created_by: 'me', name: 'Odette', cuisine: 'French', hood: 'Civic District', address: "1 St Andrew's Rd", website: 'https://odetterestaurant.com', status: 'want', price: 4, photos: [], tags: [], created_at: '2026-11-04T10:00:00Z' },
  ];
  db.shared_reviews = [
    { place_id: 'sp1', user_id: 'me', s: S(9), overall: 9, again: true, note: 'Pulled pork sanger', created_at: '2026-11-02T10:00:00Z' },
    { place_id: 'sp1', user_id: 'f1', s: S(8), overall: 8, again: true, created_at: '2026-11-02T11:00:00Z' },
    { place_id: 'sp6', user_id: 'me', s: S(9), overall: 9, again: true, note: 'Pavlova!', spent: 480, people: 2, created_at: '2026-03-10T10:00:00Z' },
    { place_id: 'sp7', user_id: 'me', s: S(8), overall: 8, again: true, created_at: '2026-03-12T10:00:00Z' },
    { place_id: 'sp8', user_id: 'me', s: S(8), overall: 8, again: true, created_at: '2026-04-12T10:00:00Z' },
    { place_id: 'sp9', user_id: 'f1', s: S(7), overall: 7, again: true, created_at: '2026-03-13T10:00:00Z' },
    { place_id: 'sp4', user_id: 'f1', s: S(6), overall: 6, again: false, created_at: '2026-11-03T11:00:00Z' },
  ];
  db.visits = [{ id: 'v2b', owner: 'me', place_id: 'j2b', day: '2026-10-01', slot: 'lunch', s: null, people: [{ name: 'Sam', me: true }], dishes: [], meals: { logged: ['e1'] }, legacy: false, created_at: '2026-10-01T12:00:00Z' }];
  db.intake_entries = [{ id: 'e1', owner: 'me', day: '2026-12-19', slot: 'lunch', name: 'Laksa', qty: 1, base: { kcal: 600 }, n: { kcal: 600 }, place_id: 'j2b', visit_id: 'v2b', created_at: '2026-12-19T12:00:00Z' },
    { id: 'e3', owner: 'me', day: '2026-12-19', slot: 'dinner', name: 'Pulled pork sanger', qty: 1, base: { kcal: 700 }, n: { kcal: 700 }, place_id: 'j1', visit_id: null, place_name: 'Burnt Ends', created_at: '2026-12-19T19:00:00Z' }];
  db.personal_lists = [{ id: 'L1', owner: 'me', name: 'Date spots', is_public: false, created_at: '2026-05-01' }];
  db.personal_list_places = [{ list_id: 'L1', place_id: 'j2b' }];
  db.place_links = []; db.saved_meals = []; db.weights = []; db.products = []; db.shared_favourites = []; db.shared_goal_sets = []; db.shared_supps = [];
  db.intake_settings = [{ owner: 'me', settings: { setup: true } }];
  try { localStorage.setItem('st7-tour-seen', '1'); } catch (e) {}
})();
