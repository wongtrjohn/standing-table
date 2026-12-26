// in-memory stand-in for the parts of supabase-js the app uses
(function () {
  const db = window.__db = {};
  const tbl = (n) => (db[n] = db[n] || []);
  let n = 0; const uuid = () => 'id' + (++n);
  window.crypto.randomUUID = uuid;
  const PK = { place_links: ['owner', 'shared_place_id'], shared_reviews: ['place_id', 'user_id'], personal_list_places: ['list_id', 'place_id'], shared_favourites: ['place_id', 'user_id'], intake_viewers: ['owner', 'viewer'], day_viewers: ['owner', 'viewer'], day_closed: ['plan_id', 'user_id'] };
  const DAY_TABLES = ['day_plans', 'day_stops', 'day_viewers', 'day_closed']; // supabase/day_plans.sql; window.__noDays: it hasn't run
  function Q(name) {
    this.name = name; this.filters = []; this.op = 'select'; this.payload = null; this.opts = {}; this.one = false; this.maybe = false; this.wantRows = false;
  }
  Q.prototype.select = function (cols) { if (this.op !== 'select') this.wantRows = true; else this.cols = cols || ''; return this; };
  Q.prototype.eq = function (k, v) { this.filters.push(r => r[k] === v); return this; };
  Q.prototype.neq = function (k, v) { this.filters.push(r => r[k] !== v); return this; };
  Q.prototype.in = function (k, v) { this.filters.push(r => v.includes(r[k])); return this; };
  Q.prototype.gte = function (k, v) { this.filters.push(r => r[k] >= v); return this; };
  Q.prototype.lt = function (k, v) { this.filters.push(r => r[k] < v); return this; };
  // jsonb containment (@>), as Postgres: every part of v is somewhere in the value
  const within = (a, b) => Array.isArray(b) ? Array.isArray(a) && b.every(x => a.some(y => within(y, x)))
    : b && typeof b === 'object' ? !!a && typeof a === 'object' && !Array.isArray(a) && Object.keys(b).every(k => within(a[k], b[k])) : a === b;
  Q.prototype.contains = function (k, v) { this.filters.push(r => within(r[k], v)); return this; };
  Q.prototype.order = function () { return this; };
  Q.prototype.limit = function () { return this; };
  Q.prototype.range = function (a, b) { this.from = a; this.to = b; return this; };
  Q.prototype.maybeSingle = function () { this.one = true; this.maybe = true; return this; };
  Q.prototype.single = function () { this.one = true; return this; };
  Q.prototype.insert = function (rows) { this.op = 'insert'; this.payload = rows; return this; };
  Q.prototype.upsert = function (rows, o) { this.op = 'upsert'; this.payload = rows; this.opts = o || {}; return this; };
  Q.prototype.update = function (p) { this.op = 'update'; this.payload = p; return this; };
  Q.prototype.delete = function () { this.op = 'delete'; return this; };
  Q.prototype.run = function () {
    const t = tbl(this.name); const match = r => this.filters.every(f => f(r));
    let out = [];
    const fill = r => ({ id: r.id || uuid(), created_at: r.created_at || new Date(Date.now() + n).toISOString(), ...(this.name === 'intake_shares' ? { token: 'tok' + uuid() + 'x'.repeat(40) } : {}),
      ...(this.name === 'day_plans' ? { name: null, private: false, closed_at: null, token: 'day' + uuid() + 'y'.repeat(40), link_on: false, link_full: false, told: [] } : {}),
      ...(this.name === 'day_stops' ? { added_by: 'me', pos: 0, at_time: null, note: null, place_id: null, shared_place_id: null } : {}),
      ...(this.name === 'personal_lists' ? { owner: 'me', is_public: false } : {}),
      ...(this.name === 'day_viewers' ? { told: false } : {}), ...r });
    if (this.op === 'select') {
      out = t.filter(match).slice(this.from || 0, (this.to == null ? Infinity : this.to) + 1).slice(0, 1000); // 1,000 rows at most per answer, as Supabase
      if (/personal_list_places\(/.test(this.cols || '')) out = out.map(l => ({ ...l, personal_list_places: tbl('personal_list_places').filter(x => x.list_id === l.id).map(x => ({ place_id: x.place_id })) }));
    }
    if (window.__noSocial && this.name === 'intake_viewers' && /summary/.test(this.cols || '')) return { data: null, error: { message: 'column intake_viewers.summary does not exist' } };
    if ((window.__noSocial || window.__noSummaryPlaces) && this.name === 'intake_viewers' && /places/.test(this.cols || '')) return { data: null, error: { message: 'column intake_viewers.places does not exist' } };
    if (window.__noDays && DAY_TABLES.includes(this.name)) return { data: null, error: { code: '42P01', message: 'relation "public.' + this.name + '" does not exist' } };
    if (window.__noNotifications && this.name === 'notifications') return { data: null, error: { message: 'relation "public.notifications" does not exist' } };
    if (window.__noLinks && this.name === 'place_links') return { data: null, error: { message: 'relation "place_links" does not exist' } };
    if (window.__noSuppSocial && this.name === 'intake_viewers' && /supps/.test(this.cols || '')) return { data: null, error: { message: 'column intake_viewers.supps does not exist' } };
    if (window.__noSharedSupps && this.name === 'shared_supps') return { data: null, error: { message: 'relation "public.shared_supps" does not exist' } };
    if (window.__noProductsTable && this.name === 'products') return { data: null, error: { message: 'relation "public.products" does not exist' } };
    if ((window.__noPhotos || window.__noProductPhotos) && this.name === 'products' && /photo/.test(this.cols || '')) return { data: null, error: { message: 'column "photo" does not exist' } };
    if (window.__noPhotos && (this.name === 'visits' || this.name === 'intake_entries') && /photos/.test(this.cols || '')) return { data: null, error: { message: 'column "photos" does not exist' } };
    (window.__calls = window.__calls || []).push(this.op + ' ' + this.name);
    // several rows at once: a column only some of them have is null in the rest, as Supabase, and photos can't be null
    if (this.op === 'insert' && Array.isArray(this.payload) && this.name === 'intake_entries') {
      const cols = Array.from(new Set(this.payload.flatMap(r => Object.keys(r))));
      if (cols.includes('photos') && this.payload.some(r => r.photos == null)) return { data: null, error: { code: '23502', message: 'null value in column "photos" of relation "intake_entries" violates not-null constraint' } };
    }
    if (this.op === 'insert') { out = [].concat(this.payload).map(fill); out.forEach(r => t.push(r)); }
    if (this.op === 'upsert') {
      const keys = (this.opts.onConflict || 'id').split(',');
      out = [].concat(this.payload).map(r => {
        const ex = t.find(x => keys.every(k => x[k] === r[k]));
        if (ex) { if (!this.opts.ignoreDuplicates) Object.assign(ex, r); return ex; }
        const nr = fill(r); t.push(nr); return nr;
      });
    }
    if (this.op === 'update') { out = t.filter(match); out.forEach(r => Object.assign(r, this.payload)); }
    if (this.op === 'delete') {
      out = t.filter(match);
      db[this.name] = t.filter(r => !match(r));
      // cascades the schema declares
      if (this.name === 'places') out.forEach(p => {
        tbl('intake_entries').filter(e => e.place_id === p.id).forEach(e => {
          e.place_name = e.place_name || p.name;
          const l = tbl('place_links').find(l => l.place_id === p.id); e.shared_place_id = e.shared_place_id || (l ? l.shared_place_id : null);
          e.place_id = null;
        });
        db.place_links = tbl('place_links').filter(l => l.place_id !== p.id);
        db.visits = tbl('visits').filter(v => v.place_id !== p.id);
        db.personal_list_places = tbl('personal_list_places').filter(v => v.place_id !== p.id);
        tbl('day_stops').forEach(x => { if (x.place_id === p.id) x.place_id = null; });
      });
      if (this.name === 'day_plans') out.forEach(d => { db.day_stops = tbl('day_stops').filter(x => x.plan_id !== d.id); db.day_closed = tbl('day_closed').filter(x => x.plan_id !== d.id); });
      if (this.name === 'visits') out.forEach(v => tbl('intake_entries').forEach(e => { if (e.visit_id === v.id) e.visit_id = null; }));
    }
    const data = JSON.parse(JSON.stringify(out));
    if (this.one) return { data: data[0] || null, error: (!data[0] && !this.maybe) ? { message: 'no rows' } : null };
    return { data: (this.op === 'select' || this.wantRows) ? data : null, error: null };
  };
  // window.__delay: every answer takes this many ms, like a slow connection
  const wait = () => window.__delay ? new Promise(r => setTimeout(r, window.__delay)) : Promise.resolve();
  // window.__down: no connection at all; window.__failRead: reading that one table fails
  Q.prototype.then = function (res, rej) { return wait().then(() => { if (window.__down || (window.__failRead === this.name && this.op === 'select')) return { data: null, error: { message: 'Failed to fetch' } }; if (window.__failOnce && this.op === 'insert' && this.name === window.__failOnce) { window.__failOnce = null; return { data: null, error: { message: 'No connection' } }; } if (window.__failDelete && this.op === 'delete' && this.name === window.__failDelete) { window.__failDelete = null; return { data: null, error: { message: 'No connection' } }; } if (window.__failUpdate && this.op === 'update' && this.name === window.__failUpdate) { window.__failUpdate = null; return { data: null, error: { message: 'No connection' } }; } return this.run(); }).then(res, rej); };
  const client = {
    from: (name) => new Q(name),
    // stored files: window.__files [{ path, size, type }] (what list() sees), every upload in window.__uploads
    storage: { from: () => ({ ...(window.__noStorageCopy ? {} : { copy: async (from, to) => { await wait(); (window.__copies = window.__copies || []).push([from, to]); return { data: { path: to }, error: null }; } }), upload: async (path, blob, o) => {
      (window.__uploads = window.__uploads || []).push({ path, size: blob && blob.size, type: blob && blob.type, contentType: o && o.contentType, cacheControl: o && o.cacheControl, upsert: !!(o && o.upsert) });
      const fs = (window.__files = window.__files || []), i = fs.findIndex(f => f.path === path);
      if (i >= 0 && !(o && o.upsert)) return { error: { message: 'The resource already exists' } };
      const f = { path, size: blob ? blob.size : 0, type: (o && o.contentType) || (blob && blob.type) || '' };
      if (i >= 0) fs[i] = f; else fs.push(f);
      return { error: null };
    },
    list: async (dir) => ({ data: (window.__files || []).filter(f => f.path.slice(0, f.path.lastIndexOf('/')) === dir)
      .map(f => ({ id: 'id-' + f.path, name: f.path.slice(f.path.lastIndexOf('/') + 1), metadata: { size: f.size, mimetype: f.type } })), error: null }), remove: async (p) => { (window.__removed = window.__removed || []).push(...p); return { error: null }; } }) },
    auth: { getSession: async () => ({ data: { session: { user: { id: 'me', email: 'sam@example.com' } } } }), getUser: async () => ({ data: { user: { id: 'me', email: 'sam@example.com' } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), signOut: async () => {} },
    rpc: async (fn, args) => {
      if (window.__down) return { data: null, error: { message: 'Failed to fetch' } };
      // photo reading (supabase/photo_reading.sql): window.__photoAi is what the database holds. Without it, it isn't set up.
      if (/^photo_ai_/.test(fn)) {
        (window.__photoCalls = window.__photoCalls || []).push([fn, args || null]);
        const s = window.__photoAi, a = args || {};
        if (!s) return { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.' + fn } };
        if (window.__photoFail === fn) return { data: null, error: { message: 'No connection' } };
        const me = () => !s.allowed || (!s.running && !s.owner) ? { allowed: false } : { allowed: true, owner: s.owner, running: s.running, engine: s.engine, agreed: s.agreedTo === s.engine ? s.words : null, off: s.agreedTo != null && s.words == null, per_person: s.per_person, left: s.left, resets: s.resets };
        const admin = () => (s.owner ? { people: s.people.slice(), running: s.running, engine: s.engine, model: null, per_person: s.per_person, per_day: 450, used: s.used } : null);
        await wait();
        if (fn === 'photo_ai_me') return { data: me(), error: null };
        if (fn === 'photo_ai_admin') return { data: admin(), error: null };
        if (fn === 'photo_ai_agree') { if (a.p_words == null || a.p_engine === s.engine) { s.words = a.p_words; s.agreedTo = a.p_engine; } return { data: me(), error: null }; }
        // what it remembers (supabase/photo_memory.sql): window.__photoAi.kept. Without it, that file hasn't been run.
        if (/^photo_ai_(kept|forget|remember|recall)$/.test(fn)) {
          if (!s.kept) return { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.' + fn } };
          if (fn === 'photo_ai_remember') { s.kept.unshift({ id: 'k' + Date.now(), at: new Date().toISOString(), image: a.p_photo, dishes: a.p_dishes, wrong: a.p_wrong, look: a.p_look }); return { data: true, error: null }; }
          if (fn === 'photo_ai_forget') { s.kept = a.p_id ? s.kept.filter(x => x.id !== a.p_id) : []; return { data: s.kept.length, error: null }; }
          const l = s.kept.filter(x => !a.p_before || x.at < a.p_before); return { data: { total: s.kept.length, most: 300, each: 10, photos: l.slice(0, 12) }, error: null };
        }
        if (!s.owner) return { data: null, error: { message: 'Only the owner can change photo reading.' } };
        if (fn === 'photo_ai_let') { s.people = s.people.filter(x => x !== a.p_person).concat(a.p_on ? [a.p_person] : []); return { data: admin(), error: null }; }
        if (fn === 'photo_ai_change') { if (a.p_running != null) s.running = a.p_running; if (a.p_engine != null) s.engine = a.p_engine; return { data: admin(), error: null }; }
      }
      // the share-link lookup in supabase/food_shares.sql
      if (fn === 'shared_food_log') {
        const sh = tbl('intake_shares').find(x => x.token === (args || {}).p_token && x.active);
        if (!sh) return { data: null, error: null };
        const me = tbl('profiles').find(p => p.id === sh.owner);
        const entries = tbl('intake_entries').filter(e => e.owner === sh.owner && (!sh.from_day || e.day >= sh.from_day) && (!sh.to_day || e.day <= sh.to_day))
          .map(e => ({ day: e.day, slot: e.slot, name: e.name, qty: e.qty, n: e.n }));
        return { data: JSON.parse(JSON.stringify({ name: me ? me.name : null, label: sh.label, from: sh.from_day, to: sh.to_day, goals: sh.goals, entries })), error: null };
      }
      // the in-app meal share lookup in supabase/meal_shares.sql (the fake skips the shared-list check)
      if (fn === 'shared_meals') {
        const a = args || {};
        const add = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); const t = new Date(y, m - 1, d + n); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); };
        const today = add(new Date().toISOString().slice(0, 10), 0);
        // social.sql: only a shared Daily summary, until its last day
        const g = tbl('intake_viewers').find(x => x.owner === a.p_owner && x.viewer === 'me' && x.active && (window.__noSocial || (x.summary !== false && (!x.until_day || x.until_day >= today))));
        if (!g) return { data: null, error: null };
        const hi = !window.__noSocial && g.until_day && a.p_until > g.until_day ? g.until_day : a.p_until;
        let lo = add(hi, -a.p_days);
        if (g.from_day && lo < add(g.from_day, -1)) lo = add(g.from_day, -1);
        const mine = tbl('intake_entries').filter(e => e.owner === a.p_owner);
        const me = tbl('profiles').find(p => p.id === a.p_owner);
        // summary_places.sql: each food's place, only when the person sharing shows places
        const seen = mine.filter(e => e.day > lo && e.day <= hi), spots = {};
        const keyOf = (e) => !g.places || window.__noSummaryPlaces ? null : e.place_id ? 'p:' + e.place_id : e.shared_place_id ? 's:' + e.shared_place_id : e.place_name ? 'n:' + e.place_name : null;
        seen.forEach(e => { const k = keyOf(e); if (!k) return; const p = e.place_id ? tbl('places').find(x => x.id === e.place_id && x.owner === a.p_owner) : e.shared_place_id ? tbl('shared_places').find(x => x.id === e.shared_place_id) : { name: e.place_name };
          if (p) spots[k] = Object.fromEntries(['name', 'cuisine', 'hood', 'address', 'price', 'lat', 'lng', 'website', 'hours'].filter(f => p[f] != null).map(f => [f, p[f]])); });
        return { data: JSON.parse(JSON.stringify({ ...(window.__noSummaryPlaces ? {} : { places: spots }), name: me ? me.name : null, from: g.from_day, until: g.until_day || null, goals: g.goals, since: add(lo, 1),
          more: mine.some(e => e.day <= lo && (!g.from_day || e.day >= g.from_day)),
          entries: seen.map(e => ({ ...(keyOf(e) ? { place: keyOf(e) } : {}), day: e.day, slot: e.slot, name: e.name, qty: e.qty, n: e.n, ...(window.__noSocial ? {} : { photo: (e.photos && e.photos[0] && e.photos[0].t) || null }) })) })), error: null };
      }
      // Plan my day (supabase/day_plans.sql). window.__as: who is asking ('me' unless a test looks as a friend)
      if (fn === 'shared_days' || fn === 'day_by_link') {
        await wait();
        if (window.__noDays) return { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.' + fn } };
        if (window.__failDays) return { data: null, error: { message: 'No connection' } };
        const me = window.__as || 'me', nameOf = (id) => (tbl('profiles').find(p => p.id === id) || {}).name || null, has = (v) => v != null && v !== '';
        const pick = (o, ks) => Object.fromEntries(ks.filter(k => o && has(o[k])).map(k => [k, o[k]]));
        const stops = (d, full, names) => tbl('day_stops').filter(x => x.plan_id === d.id).sort((a, b) => a.pos - b.pos).map(x => {
          const p = x.added_by === d.owner ? tbl('places').find(q => q.id === x.place_id && q.owner === x.added_by) : null, r = tbl('shared_reviews').find(q => q.place_id === x.shared_place_id && q.user_id === x.added_by);
          const v = pick(p && (has(p.overall) || !r) ? p : r, ['s', 'overall', 'again', 'dish', 'note', 'spent', 'people']); if (!has(v.overall)) { delete v.note; delete v.dish; }
          return { id: x.id, pos: x.pos, time: x.at_time, note: x.note, place: { ...x.place, ...pick(p, ['name', 'cuisine', 'hood', 'address', 'price', 'lat', 'lng', 'website', 'hours', 'photos']) },
            ...(names ? { mine: x.added_by === me, by: x.added_by === d.owner ? null : nameOf(x.added_by) } : {}), ...(full && x.added_by === d.owner && Object.keys(v).length ? { verdict: v } : {}) };
        });
        if (fn === 'day_by_link') {
          const d = tbl('day_plans').find(x => x.token === (args || {}).p_token && x.link_on);
          return { data: d ? JSON.parse(JSON.stringify({ id: d.id, by: nameOf(d.owner), day: d.day, name: d.name, closed: !!d.closed_at, full: d.link_full, stops: stops(d, d.link_full, false) })) : null, error: null };
        }
        const lists = (id) => tbl('shared_table_members').filter(m => m.user_id === id).map(m => m.table_id), mine = lists(me);
        const who = tbl('day_viewers').filter(v => v.viewer === me && v.active && lists(v.owner).some(t => mine.includes(t)));
        const days = [];
        who.forEach(w => tbl('day_plans').filter(d => d.owner === w.owner && !d.private && d.day >= w.since).forEach(d => {
          const st = stops(d, true, true); if (!st.length && !w.can_add) return;
          days.push({ id: d.id, owner: d.owner, by: nameOf(d.owner), day: d.day, name: d.name, closed: !!d.closed_at, can_add: w.can_add, done: tbl('day_closed').some(c => c.plan_id === d.id && c.user_id === me), stops: st });
        }));
        return { data: JSON.parse(JSON.stringify({ people: who.map(w => ({ owner: w.owner, name: nameOf(w.owner), can_add: w.can_add })), days })), error: null };
      }
      // joining a shared list with its code (the database function the app calls)
      if (fn === 'join_table_by_code') {
        const t = tbl('shared_tables').find(x => x.code === String((args || {}).p_code || '').toUpperCase());
        if (!t) return { data: { error: 'No list with that code.' }, error: null };
        if (!tbl('shared_table_members').some(m => m.table_id === t.id && m.user_id === 'me')) tbl('shared_table_members').push({ table_id: t.id, user_id: 'me' });
        return { data: { id: t.id, name: t.name }, error: null };
      }
      return { data: null, error: null };
    },
    // the read-photo function: window.__photoSent has what was sent, window.__photoReply(body) answers
    functions: { invoke: async (name, o) => {
      const b = (o && o.body) || {}; (window.__photoSent = window.__photoSent || []).push({ name, ...b });
      const r = await (window.__photoReply ? window.__photoReply(b, window.__photoSent.length) : { ok: false, why: 'failed' });
      return r && r.error ? { data: null, error: r.error } : { data: r, error: null };
    } },
    channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {},
  };
  window.supabase = { createClient: () => client };
})();
