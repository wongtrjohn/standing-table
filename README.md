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

`day_plans.sql` (run after `links.sql` and `notifications.sql`) turns on **Plan my day** (see
[Social and Plan my day](#social-and-plan-my-day)). Until it has run, Social says so under Plan my day, places don't
offer "Add to a Day", and everything else works. If you set the app up before Plan my day existed, run just this file.

`photo_reading.sql` and the `read-photo` function turn on photo reading, and `photo_memory.sql` lets it learn (see [Photo reading](#photo-reading)).
Without them the app shows nothing of it.

`food_shares.sql` (run after `intake.sql`) turns on share links for the food log: Intake → Daily
summary → Sharing → Links. Each link covers the days you pick (all days, a range, or keeps adding new days),
can be turned off and on, and opens at `/f/<code>` without signing in. Viewers get only the foods on
those days and your goals, never weight, places or reviews.

`meal_shares.sql` (run after `intake.sql`) turns on sharing with people, under Social → Food and goals.
You pick someone on a shared list with you, and they see it in their own Social, under Food and goals,
while it's on. It goes one way, and stops if you no longer share a list.

`social.sql` (run after `meal_shares.sql`) lets Social → Share share either your **Daily summary**
(what you eat each day and how your goals went, from all days or a day you pick) or your
**Nutrition goals**, each until you stop it, for a week, a month or until a day you pick. The person
sharing with you opens to their Daily summary, with a picture of each food that has one (its photo or its
product’s picture; a food icon otherwise; tap a picture to see it big and swipe through the day; tap a food to read its nutrition, which only they can change), or their nutrition goals, says how long each is shared, and
offers to share yours back. A notification that someone shared opens Social on them.
Without it, Share shares the Daily summary until you stop, as before.

In a Daily summary, yours or one shared with you (in the app or by link), tap a goal to see which foods added to it, the
most first, just as tapping one of the goals on Intake does.

In both styles Intake has, from the top: **Add a meal**, the day so far, the metrics you display, **Daily Summary**,
**Summary at a glance**, **Weight insights**, then the meals (supplements, breakfast, lunch, snack and dinner) in
**Your meals** (**By Meals** in Classic). The meals start closed, and food added while they're closed makes the line glow.
In Still Life, Daily Summary is a page of its own, with every goal, **Edit set**, what's worth a look, what you ate,
supplements, places and Share. Its count includes your main goal. Tap a goal there and its foods open right under it.
In Classic, it's the dark green box right under the ring and opens in place.

Numbers are written without a thousands comma (1830, not 1,830) everywhere, in both styles: in Still Life's big figures
the comma read as a decimal point. `fmtInt` does it.

Home layout (the grid button on Home) picks what Home leads with and where the app opens: **Food reviews** opens at
Home, **Your nutrition** opens at Intake each time. Only minimised, or refreshed by the app itself, you stay where
you were; an invite or goal set link still opens what it's for. The choice follows your account (`prefs.homeMode`).

The same button changes the **style** of the whole app: **Classic** (what everyone starts on) or **Still Life**. It's one app:
where the two look different, both are written out as `isStill ? … : …`, and a part that differs all through has two versions
(`GoalTileStill`, `GoalTileClassic`). The style is settled by a small script at the top of `index.html`, before anything is
drawn, so changing it loads the app again where you were. It's kept on the phone (`st7-style`) and follows your account
(`prefs.style`): another phone changes over as it's next opened. To start everyone on Still Life instead, change `'classic'`
at `ST_STYLE_DEFAULT`; people who have picked one keep it.

News about the app for everyone (`APP_NEWS`) comes with the app, not the notifications table: a banner once, then in the
inbox until it's deleted, between two dates. "New style available - Still Life" leads to the layout button, which glows.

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

In By Meals, an open meal with two or more foods has a small Reorder button: drag a food by its
handle, or tap ↑ to move it to the top. The highest food with a photo gives the meal its photo. The
order is kept per day and meal in your Intake settings (`itemOrder`, the latest 150), so no SQL is needed.

**Your Food**, at the bottom of Intake, starts closed. It has three tabs, five of each: **Saved Items** (the last you had
or saved first), **Most Eaten Items** (single foods logged two times or more in the days loaded, about the last 45) and
**Saved Meals**. A tap adds one serving to the meal it is now. The arrow beside its name opens the full lists on a page
of their own, where you pick the meal, and make, change or remove items. Items sort by **Recent** or **A to Z** there, in
Log and on a visit; the choice follows your account (`prefs.itemSort`). A list keeps its order while you tap foods in it.

On screen, saved products are called **Items** and kept apart from **Meals**: an item is one food (a
drink, a bar, a scoop, a dish) logged by the serving, olive with a box icon; a meal is a few foods saved
together, peach with a bookmark. Log food's tabs include Meals and Items, each with a line saying which is
which, and "Save as a meal" / "Save as an item" use the same colours. Foods logged as "Product" before
read "Item"; nothing in the database changed. On a visit, "Add from my saved items" (under What you ate)
puts any of your items down as dishes, with their numbers and picture.

Each dish on a visit shows your share of its calories. Tap it for how much came, who had some, its photos and
its numbers: every one can be read and changed (All nutrients for the rest), with Look up beside them to swap
in a match's numbers; changed numbers are marked as yours. "Who had what" lists what each person's comes to.

A place's Photos looks for photos that look the same: the same file listed twice, or the same picture
saved more than once (on the place, on a dish, on another visit). Each photo is shrunk to a tiny grey
grid in the browser and compared by two fingerprints and its shape, so nothing is sent anywhere. A note
then offers "Photos that look the same": keep one copy of each set and the others come off the place and
their visits (files go once nothing else shows them), or say they're different to stop asking.

A place's page shows every photo it has, its own and every visit's, before any review is opened.
Your own photo of a food goes on the visit it's linked to, whenever it's added, and comes off with it unless it's in your review or
is the display photo; one you take off the visit stays off. "What you've had here" shows each dish as Intake does: with its photo, else its item's.
Tap one to see it big (swipe or use the arrows for the rest), then "Make display photo": the
display photo is the place's first photo, so it's what lists, the map and the top of the page show.
A visit photo chosen this way stays with its visit and keeps its files even if it later leaves
the visit. "Add" puts new photos on the place itself (up to six). A visit has "Other Photos" at the
bottom for anything that isn't one dish. Any photo thumbnail opens big when tapped.

Adding a place, to your journal or a shared list, puts it on the wishlist; both use the same form. In the journal the button reads "Add to wishlist", and the last step asks "Add to a list?": tick any of your lists, copy it to a shared list's wishlist, or "Not now". Ticking waits for the place to finish saving first.
The visit (the day and meal, who came, what you ate, the bill, your verdict) comes with "I went. Log
the visit" or, on a shared list, "We went", which opens the same visit form (see Logging food and visits).

`notifications.sql` turns on notifications: a bell on Home and Social with a count of those you haven't seen (one you've seen
but not answered keeps a red border in the inbox), a banner when a new one comes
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
- **A Day.** The people you share your Days with hear about each new Day once, and you hear when one of them adds a
  place to yours. The notification opens the Day.
The app checks for new ones every minute and when it comes back to the front (instantly where Supabase
Realtime is on). The inbox can also ask for browser alerts while the app is in the background; alerts on a
phone with the app closed would need web push, which isn't set up. Without the SQL there is no bell and
Invite copies the link as before.

## Photo reading

A photo of your food, and an AI names the dishes; a photo of a label, and it copies the numbers into the form.
You check everything before it's added. For a photo of food, each dish the AI saw has up to 7 suggestions, and you tick as many
as are there. Then each ticked food has its own page, one after the other, with how much and its nutrition,
where any number can be changed (it's then marked as yours). The numbers for a dish come from the Health Promotion Board's list
or your own items wherever there's a match. Supplements have no photo button.

**Setting it up** (once, in the Supabase dashboard):

1. Get a free key at [aistudio.google.com](https://aistudio.google.com), in a new project **without billing**: over
   the limit then gives an error, never a bill.
2. Edge Functions → Secrets: add it as `GEMINI_API_KEY`. Never put it in the app, in GitHub or in a chat.
3. SQL editor: paste `supabase/photo_reading.sql`, put your email where it says `PUT-YOUR-EMAIL-HERE` (there only,
   not in the copy on GitHub), and run it. That account is the owner.
4. Edge Functions → Deploy a new function → Via Editor: name it `read-photo`, paste
   `supabase/functions/read-photo/index.ts`, Deploy.
5. SQL editor: paste and run `supabase/photo_memory.sql` (nothing to fill in), so it learns. After a change to the
   function, paste the newest one over the old and Deploy again; the check in step 6 says if either is missing.
6. In the app: your account → Photo reading → **Check it's working**. If it says Supabase turned the request
   away, switch off “Verify JWT” in the function's Details; the function checks who's asking by itself.

**Who can use it:** the owner, and the friends the owner switches on under your account → Photo reading. A friend is
someone on a shared list with the owner; off all of them, it stops for them. Everyone agrees to a notice before their
first photo, and again if its words (`PHOTO_WORDS` in `index.html`) or the AI change.

**How it learns:** the AI itself can't be trained on Google's free plan, so the app remembers for it. When you add food
from a photo, `photo_ai_memory` keeps a small copy, the names you settled on, what the AI had said, and the photo's
“look”: 768 numbers from Google's `gemini-embedding-2`, close for photos that look alike. With your next photo the function
finds up to 4 of your most alike ones and shows them to the AI with their right names, along with the names you've had
to correct. A corrected name is also offered as a choice the next time the AI gives the wrong one. Each person's memory is
separate, holds the 10 newest photos of each dish and 300 in all (the oldest go first), and can be seen and deleted in your account. The owner
switching a friend off deletes theirs. Claude has no “look”, so it gets the corrected names but not the photos.

**What goes with a photo of food:** every dish name on the app's list, the meal, and the 50 foods you logged most in the last
90 days, leaving out any that match your supplements or medicines.

**Limits**, set in the `photo_ai` table: 15 photos a day each, 450 a day and 12 a minute for everyone together, which
is a little under what Google's free plan gives. The day starts again when Google's does: 4 pm in Singapore, 3 pm from
mid-March to early November. A photo the AI couldn't take isn't counted.

**How long it takes:** the function gives the AI 40 seconds in all. For a photo of food, if Google hasn't answered after 20, it's
asked again to look more quickly. The app stops waiting after 55 seconds and offers Try again; it tries again by itself only
when the AI said at once that it was busy.

**Changing the AI:** the same page switches between Google (free) and Claude (paid; needs `ANTHROPIC_API_KEY` in the
same Secrets). `photo_ai.model` names another model of the same company, for when one is retired.

**What's kept:** counts for today and yesterday, who's switched on and who agreed. The photo is made small on the phone,
which also drops where it was taken, and isn't kept by the function. If it learns, a smaller copy of a food photo is
kept in the database as above, once you've added the food. The photo of a meal stays with the food you log,
as any meal photo does; the photo of a label is thrown away. A logged food says where it came from: “HPB, named by AI”,
“AI estimate” (the AI's own guess, when nothing on the lists matches) or “Label, read by AI”.

## Social and Plan my day

**Social** has a tab of its own, with everything between you and other people: your Days and theirs, shared lists,
invites to join one, and what people share with you of their food, goals and supplements (and **Share yours**).
"Did you eat at …?" isn't there: it waits in the bell. Your own lists are on Home, under **Your lists**.

A **Day** is a date, a name if you like ("Katong crawl"), and up to 40 places in order. Each place can have a time and a
short note. Start one from Home or Social, or choose **Add to a Day** on a place's page, its map card, the Add to a list page or
several selected places. Drag a place by its handle to reorder (or use the arrow keys on it). It says when a place is
closed that day, or not open at the time you set. A Day runs until 4 am the next morning, then moves to **Closed**.

**Who sees your Days.** Social → Plan my day → **Who sees my Days** has one switch per person on a shared list with you.
Switched on, they see every Day dated from then on, until you switch them off or you no longer share a list. Each person can
either see, or see and add places. They get the places, times and notes, and your scores, reviews and spending at the places
*you* added. A note counts as your review once you've scored the place, and never when it's someone else's words copied from a
shared list. They never see who you ate with, or anything that isn't in the Day. A place a friend added shows their note and
name, not their scores. **Keep this Day to myself**, when you make a Day or later under Share, hides one Day and takes back
the notification about it. They hear about a Day once, when you leave it (or 20 seconds after your last change).

**A link for one Day** (`/d/<code>`) is under that Day's Share, off until you switch it on. Anyone with it can look without
signing in, and signs in to save the places. It shows places and their photos, times and notes, and leaves out your scores,
reviews and spending unless you switch those on for that link; switching the link off switches them off too. Switched on again,
the same link works again. **Make a new link** stops the old one for good.

**Add to list?** on a friend's Day copies the places you tick into your own places, your lists, a new list or shared lists. They're
your own copies, on your wishlist, without your friend's score or notes. One you already have is used as it is.

**Close** puts a Day away. A friend's Close is theirs alone, and they can open it again. Yours finishes it for everyone;
friends can still look at it for about a month, and the places they saved stay. **Plan it again** copies a Day to another date.

## Logging food and visits

**Log**, in the middle of the bottom bar, asks one question: what did you eat? One search looks through
the hawker list, your items and meals, and your places. A tap on a food of yours (an item, a meal, a usual,
something you've logged) puts it in your day at once, with Undo; the pencil beside it opens it to change first.

A food that isn't yours yet (a search or barcode result, or **New food**) opens its own page: name, picture,
servings, **Paste the label** (it fills the numbers as you paste) and every nutrient. **Add** then asks
whether to save it as an item too, so next time it's one tap, or just add it this once (one with no numbers goes straight in). The same food with the same
numbers stays one item, and Undo takes back both the food and an item it made.

How much you had: tap the number between − and + and type any amount from 0.05 to 50 servings (0.8, 1.25, 1/3), on a
food's own page before it's added, on the check page after a photo, and beside a food just added.

**Add a meal** is at the top of Intake, and of Home when its layout is "Your nutrition": breakfast, lunch, dinner
and snack, each with what's in it so far. It starts closed: tap it for the meals, then a meal for its one-tap foods (the same as
yesterday while the meal is empty, your usuals, then what you save), search, a barcode, and a new food.

If a save fails, the food stays on the screen with Try again. Below the search are two headings that open
with a tap. **Your usual dinners** (or whichever meal is picked) has foods to add in one tap. **Eating out?** has
slips you haven't finished, then the places you've been to lately; tapping one opens its slip.

A visit is **one slip**: the meal, who came, the dishes, the score, a line to remember it by, and the bill,
photos and shares folded at the end. Dishes match the Health Promotion Board's list as you type, and you
pick the match. One Save keeps the review and puts your share in your day; "Count it in my day" is on
unless you switch it off, and one Undo takes back both. Changing the visit later changes your day with it.
With others there, a dish you add is your own portion. **Share all equally**, above the dishes, splits every one between
everyone who came (tap it again to put them back); tap a dish to choose who had some of just that one.
If a dish is already in that meal, it asks whether it's the same plate. The meal is never guessed, and a
dish without numbers shows "—", never 0.

The slip is kept on the phone as you go (`localStorage`, `st-draft:…`, for 30 days), so it's there again
if you close it, the app reloads or a save fails. Finish it from the place or from Log.

You can save without a score. Intake asks about the latest unscored visit for two weeks ("How was …?"), and
"Don't ask about this one" stops it. Parts you score are kept (`meals.part`), and the visit gets an overall
score, and counts in the place's average, once all four are in. None of this needs new SQL.

Someone you add to a visit sees the dishes and your overall score, not your note, the four parts or the bill.

**Food you've already logged** can be given its place: "Add the place you ate at" is on each meal in Intake, in Log
right after adding, and on a food's own page. Only the food you came from is ticked (never the whole meal): tick any
others you had there and tap the place (yours, or a new one). If you've visits there, it asks: a new visit, or one of
those, the nearest in time first. It's saved at once with its photos: a new visit gets that day and meal and no score yet,
so a wishlist place moves to Visited and a scored one stays under Reviewed; a visit you had keeps its own day and meal.
The food is linked, not added again, and Undo takes it all back. "Not from here" on a food's page takes it off its visit
and keeps it in your day (removing the dish on the visit itself takes it out of your day too). No new SQL.

In Classic, **Intake** shows the day as a round table (`DayTable`): the rim fills towards your goal, what you've eaten sits on
its wooden top, and a meal with nothing yet is an empty seat to tap. In Still Life, it shows the day as fruit on a table (`StillLife`): one for each meal, sized by how much of your main goal it is,
and a dashed outline for what's left. Past the goal, the panel turns pink and the part of the fruit that's over is cut
off in red, with "▲ kcal over" above it. A target you're within 5% of stays green. Goals are citrus wheels (`Wheel`) that
fill as you near them, and turn red with ▲ in the middle when they're over. Your account is behind your picture at the
top right of each main page.

**Summary at a glance** (on Intake, under Daily Summary) shows your main metric and the ones you display, up to four,
over a week, a month or a year: a graph, then what's worth a look, today so far, and patterns. In Classic the
answer comes first, in words ("Sodium is running high, calcium low."); Still Life has no headline. It starts with your main metric; the buttons under it add the others or take them off. Worth a look always checks all of them, on the graph or not (a button shows ▲ or ▼ when flagged).
- With two or more, each line is a share of that metric's own goal, since kcal, g and mg can't share a scale. One on its own
  is in its own units: a week is a bunch of grapes a day (`GlGrapes`, the ones past your goal in red), a month is a
  fruit a day (`GlFruits`: red over, green on target, small and yellow light). Tap or drag along the graph for one day. A line's colour is the nutrient's own unless it's too
  close to another on the graph; `GL_CLASH` lists the pairs that can't be told apart, with colour blindness or without.
- A metric is flagged when it's over (or under) its goal on more than half the days logged, by more than 5% on those days,
  whatever the average: one light day doesn't hide four high ones. It takes 4 days logged in a week, 7 in a month, or 3
  months in a year (`glRead`). Low, but most of the food has no number for it: flagged as "May be low", and says so.
- Missed on at least 1 day in 5 (and more than once), or often but only just: one line each under "Now and then" (`glSome`).
- Which days: tap a flagged metric, a "now and then" one, or a metric's line under the graph (`GlDays`).
- **Today so far**, under Worth a look, has today against each goal: the same totals as Intake, whichever metrics are on the
  graph and however far back you look (`GlToday`). It's on the graph too, at the end of this week (and of this month, with one metric):
  lighter, or a dotted line to an open dot. It isn't in any average, flag or headline until it's over.
- Averages use only days with food logged, your supplements count, and today joins in once it's over.
- Suggestions are only foods you've had at least twice in the last 45 days, never one of the top sources of what's too high:
  a swap has at least 40% less of it for about the same calories, at a meal you have it at. One tap adds it to today.
- `useIntake().loadHistory(days)` loads older days a page at a time (the database gives at most 1,000 rows per answer).
  No new SQL.

## Style

- Text is 14 px or more, and boxes you type in are 16 px (an iPhone zooms in on anything smaller).
- Anything you tap is at least 44 px. Sheets take focus, close on Escape or Back, and give focus back.

In Classic:

- Cormorant is for headings of 26 px or more; Hanken Grotesk is for everything else.
- Terracotta is for actions. On Intake, green is a goal met, dark red is over, orange is on the way, and the
  panel turns blue when fluid is the main goal. A tick or "!" and words always say the same as the colour.

In Still Life:

- Bodoni Moda is for headings and big numbers of 17 px or more; Figtree is for everything else.
  It's asked for at one optical size (`opsz` 14). Left on auto, its fine strokes get thinner as it gets bigger, and phones drop them.
- White, dark green and aubergine, with square corners; circles, pills and switches are round.
- Red is for over a goal, or something wrong, and nothing else. Green is met, teal is on the way. ▲ and words always say
  the same as the colour. The ▲ is `OverMark`, on every goal that's over, the main one included.

In both:

- Numbers from the Health Promotion Board are marked "HPB", yours "Your numbers", saved ones "Saved item"
  (`srcShort`). The stored source names haven't changed.

## Food numbers

The Hawker tab and food search use `sg-foods.json`, loaded the first time it's needed:

- **About 1,700 dishes, snacks, desserts and drinks** (and a dozen local fruits) from the Health Promotion Board's
  SG FoodID (Singapore Food Insights Database), each for HPB's default serving.
- **183 everyday foods** (fruit, vegetables, meat, eggs, milk, rice, nuts) from USDA's Standard Reference, for a usual
  portion without peel or bones. They're listed in `tools/everyday-foods.txt`.

HPB often has no value for minerals and B vitamins. `tools/fill-micros.py` works those out from the dish's ingredients
(`tools/dish-ingredients.txt`), and the app marks each one "≈". A value HPB measured is kept, except a few that can't be
right (`BAD` there and `FIX` in `sg-foodid.py`, with the reasons) and
recipe totals where HPB counted a missing ingredient as none (`partial`). Vitamins A, C, D, E, K and B12 aren't worked out: checked against
known values, they came out wrong too often. They show "—" where HPB has none.

How far off the estimates are, from hiding a known value and working it out:

| | Middle miss | Within a factor of 2 |
| --- | --- | --- |
| Potassium, calcium, iron (against HPB's lab values) | 22%, 31%, 29% | 95%, 80%, 87% |
| Magnesium, phosphorus, zinc, copper, manganese, selenium, niacin (against 190 cooked dishes in USDA's tables) | 18–23% | 83–99% |
| B1, B2, B5, B6, folate (same) | 28–32% | 78–85% |

To rebuild it (`ABBREV.txt` is USDA SR28's abbreviated file; `everyday-foods.py` says where to get it):

```bash
python3 tools/sg-foodid.py fetch /tmp/sgfoodid
python3 tools/sg-foodid.py build /tmp/sgfoodid sg-foods.json
python3 tools/fill-micros.py build /tmp/sgfoodid ABBREV.txt sg-foods.json   # needs numpy, scipy, scikit-learn
python3 tools/everyday-foods.py ABBREV.txt sg-foods.json
```

The fetch takes about 40 minutes. It asks for one record at a time with pauses; HPB's server refuses faster ones.
`fill-micros.py check` measures all of this again. The few dishes SG FoodID doesn't list, and the order
dishes appear in, are in `index.html` (`SG_DISHES_OTHER`, `SG_POPULAR`).

Foods already logged or saved keep the numbers they were saved with. Intake offers to fill their blanks
(`FillGaps`) when the name and main numbers match a food in the list, and an item's page offers USDA's numbers
for a plain food (`FoodFacts`). Neither changes anything until it's tapped.

## Testing

```bash
npm run build
npm run test:e2e
```

`tests/e2e/` runs the built app in headless Chromium (Playwright), signed in, against an in-memory
stand-in for Supabase (`fake.js`, seeded by `seed.js`). It covers adding places to lists, the
journal ↔ shared-list sync, merging duplicates, meals, the Daily summary, food log share links and sharing with people,
hawker dishes, food photos (a 12 MP photo must upload small, photos per item and per dish, the review choice, product pictures, a place's photos and display photo, the photo viewer, who came), Plan my day (making, ordering, sharing, the link, a friend's copy and Close), the Social tab, notifications (visit, list and food; joining; adding a visit someone tagged you in), Social sharing (what, who, how long; a friend's summary and goals; sharing back; opening, ticking and copying a friend's goal sets; where food was eaten and its place cards), the place and visit forms, adding saved items to a visit, Meals vs Items, a dish's numbers, duplicate photos, the list prompt after adding a place, reordering a meal's foods, shrinking older stored photos, the one slip (drafts, failed saves, Undo, the same plate twice), the Log screen, Add a meal and a new food's page, everyday foods' vitamins and minerals (search, filling blanks, estimates marked), scoring later, where the app opens, giving a logged meal its place, Your Food and sorting items, the mark for a goal that's over, and ease of use at 320 px (text and tap sizes, focus, Escape, Back, arrow keys), and the app before `links.sql`, the photo SQL, `notifications.sql`, `social.sql` and `summary_places.sql` have run.
Every file runs in both styles; one that differs has a second version in `tests/e2e/classic/`. `npm run test:e2e -- classic 8 51`
runs just those files in one style.
The page's clock is set to 19 Dec 2026, the seed's day, so tests don't drift with the real date.
Screenshots land in `tests/e2e/shots/`. Playwright isn't a project dependency: install it with
Chromium where you run the tests.
