# The Standing Table

A food journal and intake tracker: one page (`index.html`), Supabase for data, hosted on Vercel.

## Editing

`index.html` is the source. It runs as-is in a browser: React's development build, with the
JSX compiled in the page by Babel. That's handy for trying a change, but slow to load on a phone.

## Building

```bash
npm install
npm run build
```

`build.mjs` writes `dist/`. It compiles all the JSX once, with the same Babel version and options
the browser uses, then minifies it into `dist/app.<hash>.js`. It also switches to React's
production build and leaves Babel out. Vercel runs the build on every deploy (see `vercel.json`)
and serves `dist/`.

## Database

The SQL files in `supabase/` are run by hand in the Supabase SQL editor.

`links.sql` (run after `intake.sql`) turns on linked places: a place in your journal and the same
place on your shared lists stay in step (verdicts, "We went", visits, missing details), and meals keep
their restaurant when a visit or place is deleted. Without it, copies stay one-time snapshots.

`food_shares.sql` (run after `intake.sql`) turns on share links for the food log: Intake → Daily
summary → Sharing → Links. Each link covers the days you pick (all days, a range, or keeps adding new days),
can be turned off and on, and opens at `/f/<code>` without signing in. Viewers get only the foods on
those days and your goals, never weight, places or reviews.

`meal_shares.sql` (run after `intake.sql`) turns on sharing with people, under Intake → Social.
You pick someone on a shared list with you, and they see it in their Intake under Social → Shared with You
while it's on. It goes one way, and stops if you no longer share a list.

`social.sql` (run after `meal_shares.sql`) lets Social → Share share either your **Daily summary**
(what you eat each day and how your goals went, from all days or a day you pick) or your
**Nutrition goals**, each until you stop it, for a week, a month or until a day you pick. The person
sharing with you opens to their Daily summary, with a picture of each food that has one (its photo or its
product’s picture; a food icon otherwise; tap a picture to see it big and swipe through the day; tap a food to read its nutrition, which only they can change), or their nutrition goals, says how long each is shared, and
offers to share yours back. A notification that someone shared opens Intake with Social open on them.
Without it, Share shares the Daily summary until you stop, as before.

In a Daily summary, yours or one shared with you (in the app or by link), tap a goal to see which foods added to it, the
most first, just as tapping a metric under the ring does.

Staying up to date: closed and opened again, the app loads everything fresh, and as it opens it reads `version.json`
(written by the build): if an older saved copy was what loaded, it loads itself again at once. Only minimised, it never
reloads, so your place is kept: coming back quietly fetches a friend's latest summary, tries again any food picture that
didn't load, and shows a Refresh button if there's a new version. Account → Refresh the app does it by hand and shows the version.

Pictures: the one you see on a food, from its saved item or its visit, is kept on the logged food (`auto` in its photos),
so people you share your Daily summary with see it too. Someone you add to a visit gets each dish's photo and numbers, and
their own copy of the photos when they add it.

`summary_places.sql` (run after `social.sql`) lets someone who shares their Daily summary also show
the places they ate at: name, cuisine, area, address, price, website and hours, each opening a card
with **Add to wishlist**. It's a switch per person, off for everyone already shared with. Scores,
notes and spending are never sent, and share links never carry places. Without it, a friend's
summary shows no places; your own always does.

`rename_clear_whey.sql` (one-off) renames food logged as "Clear Whey Isolate (Peach Tea)" to
"MyProtein Clear Whey (Peach Tea)" everywhere it's stored: logged items, saved meals, your copies of the
product and hidden one-tap suggestions.

`fix_ensure_resource.sql` (one-off) puts the pack labels' numbers on every stored Ensure Plus (vanilla)
and Resource 2.0 (vanilla): logged food past and present (totals follow how many you logged), saved
meals, visit dishes and your own copies of the items. A logged food keeps the numbers it had when
logged, so ones logged before the labels were added (18 Dec 2026) had the website panels' numbers
(Ensure: no vitamin A, sodium, potassium, vitamin K, iron or phosphorus). Both were checked line by
line against photos of the packs on 21 Dec 2026; the file lists every value and each conversion
(Ensure's vitamin A and D from IU, copper and manganese from µg). Your copy of a built-in item also
fills any value it's missing from the label. Pasting a label now adds both vitamin A lines (retinol and
beta-carotene, each at its own IU rate) and keeps 3 decimals. Under the box it lists what it didn't use and why: lines left out because
their numbers don't fit the table's columns (named, so you can type them in), "less than" values it read as
that number, and nutrients the app doesn't track. The table's column count is the one most lines agree
on, so one jumbled line no longer throws out the rest.

`meal_photos.sql` then `item_photos.sql` (run after `intake.sql`) turn on food photos. A photo belongs
to what you ate: each item in Intake can have its own (add one while logging, or from the item's sheet),
and on a visit each dish can, with a tick for "Include in review?" (only those show in the review).
An item logged from a visit also shows its dish's photos. `item_photos.sql` moves any photos added to a
whole meal before this onto that meal's first item.
The phone shrinks every photo before upload, whatever its size: a full photo of at most 1080 px and
110 KB plus a 300 px thumbnail of at most 16 KB, as WebP (JPEG where WebP isn't available), with location
and camera details removed. The SQL also makes the `photos` bucket refuse anything over 300 KB or not
WebP/JPEG, and lets you upload and delete in your own folder. Deleting a photo, item, visit or place deletes
its files once nothing else shows them (a saved meal or product can share the same file).
At about 120 KB a photo, Supabase's free 1 GB holds roughly 8,000 photos.
Photos stored before this (older place photos, some straight from Google) are checked once on each
phone a few seconds after the app opens, and any over budget are shrunk and saved back under the same
name, so every link to them keeps working. Account → Photo storage → Check photo sizes runs the same
check on demand and reports the space used. `photo_sizes.sql` is a read-only report of the whole
bucket (total, largest, any over budget) to run in the SQL editor.

`product_photos.sql` (run after `item_photos.sql`) gives products a picture: on the products table if you
have run `products.sql` (it skips that part if not; products kept in your settings need no change). Add one in the product's
editor; every item of that product then shows it, and logging the product, or a saved meal with photos,
points to the same file, so nothing is uploaded again. "Save as a meal" and "Save as a product" sit side
by side on a visit (after logging it) and "Save as a product" on any logged item's sheet; each starts
from that food's photo. The first time the app opens after this SQL, the latest photo you took of Ensure
Plus or MyProtein Clear Whey becomes that product's picture (on your own copy of it).

**Search results and your versions.** A search result (hawker list, USDA, Open Food Facts) is a template: it has
no picture and nothing changes it. A photo or changed numbers on a food logged from one, or on a visit's dish, become your own
version under Items, told apart by place, photo and numbers, so two stalls' sliced fish porridge are two items. Foods from
before this are sorted once, the next time Intake opens, and listed there to look over; nothing logged changes.

In Today's meals, an open meal with two or more foods has a small Reorder button: drag a food by its
handle, or tap ↑ to move it to the top. The highest food with a photo gives the meal its photo. The
order is kept per day and meal in your Intake settings (`itemOrder`, the latest 150), so no SQL is needed.

On screen, saved products are called **Items** and kept apart from **Meals**: an item is one food (a
drink, a bar, a scoop, a dish) logged by the serving, olive with a box icon; a meal is a few foods saved
together, peach with a bookmark. Log food's tabs are Meals and Items, each with a line saying which is
which, and "Save as a meal" / "Save as an item" use the same colours. Foods logged as "Product" before
read "Item"; nothing in the database changed. On a visit, "Add from my saved items" (under What you ate)
puts any of your items down as dishes, with their numbers and picture.

Each dish on a visit shows its calories, protein, carbs and fat (for the whole dish; an item's for one
serving). "Nutrition" opens every number to read and change (All nutrients for the rest), with Look up
beside it to swap in a match's numbers; changed numbers are marked as yours. Each person's meal lists
what each food comes to for them.

A place's Photos looks for photos that look the same: the same file listed twice, or the same picture
saved more than once (on the place, on a dish, on another visit). Each photo is shrunk to a tiny grey
grid in the browser and compared by two fingerprints and its shape, so nothing is sent anywhere. A note
then offers "Photos that look the same": keep one copy of each set and the others come off the place and
their visits (files go once nothing else shows them), or say they're different to stop asking.

A place's page shows every photo it has, its own and every visit's, before any review is opened.
Tap one to see it big (swipe or use the arrows for the rest), then "Make display photo": the
display photo is the place's first photo, so it's what lists, the map and the top of the page show.
A visit photo chosen this way stays with its visit and keeps its files even if it later leaves
the visit. "Add" puts new photos on the place itself (up to six). A visit has "Other Photos" at the
bottom for anything that isn't one dish. Any photo thumbnail opens big when tapped.

Adding a place, to your journal or a shared list, puts it on the wishlist; both use the same form. In the journal the button reads "Add to wishlist", and the last step asks "Add to a list?": tick any of your lists, copy it to a shared list's wishlist, or "Not now". Ticking waits for the place to finish saving first.
The visit (the day and meal, who came, what you ate, the bill, your verdict) comes with "I went — log
the visit" or, on a shared list, "We went", which opens the same visit form. That form goes in numbered
steps; an answered step (the meal, the bill) folds to one line, with "Change" to open it again.

`notifications.sql` turns on notifications: a bell on Home with a count, a banner when a new one comes
in while the app is open, and an inbox. You can only notify someone you share a list with, and at most
100 a day. They come from:
- **A visit.** Add someone to "Who came" from the suggestions (people on a list with you) and save: they
  get "Did you eat at … with …?". It opens your review and the dishes they had, with their share ticked,
  to add to their food log. Then "Yes — add to my reviews" puts the place under Visited with that visit,
  the food filled in and no score yet, or "No". Each person is notified once per visit.
- **A list.** A shared list's Invite lists the people you share other lists with: Invite sends them the list,
  and Join adds them in one tap. The invite link still works for anyone else.
- **Food.** Sharing your meals with someone (Intake → Sharing → People), and publishing nutrition goals
  to your lists (the first time), notifies them.
The app checks for new ones every minute and when it comes back to the front (instantly where Supabase
Realtime is on). The inbox can also ask for browser alerts while the app is in the background; alerts on a
phone with the app closed would need web push, which isn't set up. Without the SQL there is no bell and
Invite copies the link as before.

## Hawker dishes

The Hawker tab and food search use `sg-foods.json`: about 1,700 dishes, snacks, desserts and drinks from the
Health Promotion Board's SG FoodID (Singapore Food Insights Database), each for HPB's default serving.
The app loads it the first time it's needed. To refresh it from HPB:

```bash
python3 tools/sg-foodid.py fetch /tmp/sgfoodid
python3 tools/sg-foodid.py build /tmp/sgfoodid sg-foods.json
```

The fetch takes about 40 minutes (it pauses between requests). The few dishes SG FoodID doesn't list,
and the order dishes appear in, are in `index.html` (`SG_DISHES_OTHER`, `SG_POPULAR`).

## Testing

```bash
npm run build
npm run test:e2e
```

`tests/e2e/` runs the built app in headless Chromium (Playwright), signed in, against an in-memory
stand-in for Supabase (`fake.js`, seeded by `seed.js`). It covers adding places to lists, the
journal ↔ shared-list sync, merging duplicates, meals, the Daily summary, food log share links and sharing with people,
hawker dishes, food photos (a 12 MP photo must upload small, photos per item and per dish, the review choice, product pictures, a place's photos and display photo, the photo viewer, who came), notifications (visit, list and food; joining; adding a visit someone tagged you in), Social sharing (what, who, how long; a friend's summary and goals; sharing back; opening, ticking and copying a friend's goal sets; where food was eaten and its place cards), the place and visit forms, adding saved items to a visit, Meals vs Items, a dish's numbers, duplicate photos, the list prompt after adding a place, reordering a meal's foods, shrinking older stored photos, and the app before `links.sql`, the photo SQL, `notifications.sql`, `social.sql` and `summary_places.sql` have run.
The page's clock is set to 19 Dec 2026, the seed's day, so tests don't drift with the real date.
Screenshots land in `tests/e2e/shots/`. Playwright isn't a project dependency: install it with
Chromium where you run the tests.
