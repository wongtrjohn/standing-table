---
name: add-product-comprehensively
description: Add a packaged food or drink to The Standing Table's built-in catalogue, or a supplement or medicine to the user's private Supplements list, from photos of the pack. Use when the user sends a photo of a product or its label and wants it added, or says "do the same for this", "add this product" or "add product comprehensively".
---

# Add product comprehensively

Photos of a pack in; a checked item out, with every number on the label. **Food and drink** become a built-in item, live. **Supplements and medicines** go to the user's private Supplements list and never into the repository, which is public.

## Rules from the user

1. **The photo wins.** Take every number from the photo. Where a website differs, keep the photo's number and say so, in the item's `note` and in the reply.
2. **Name it from an internet search**: the maker's or a shop's name for exactly that product and version. If it isn't sold online, use the name on the pack and say that.
3. **The full serving on the label is the default**: `serving` is what the label's column is for ("4 capsules"), and `n` is for all of it.
4. **Food and drink are catalogue items**: an entry in `PRODUCT_SAMPLES` with `core: true` (no "sample" tag), not a logged food.
5. **Add everything on the label.** A nutrient the app doesn't track yet becomes a new one.
6. **Check official guidance for every new nutrient**, and explain the recommendation in the app like the others.
7. **Singapore's limits are the ones to use.** Compare with the Health Sciences Authority (HSA) maximums in `HSA_MAX`. Mention US or European limits only where HSA has none, or when they are much stricter and say why it matters.
8. **Push it live** when the tests pass, unless something looks risky.

## Supplements and medicines

Private: `settings.supps`, shown above Breakfast in Intake. They count in the user's own totals, goals and Daily summary, and are left out of shared summaries, goals and meals. The user can share products with people they pick, in Intake → Social → Share (a `shared_supps` row with product details only, and the ids in `intake_viewers.supps`). Never share for them. A friend's shared one can be saved to the list without taking it (a plan with `every: 'none'`). Never put a product's name, or that the user takes it, in code, tests, notes, commits, branch names or pull requests.

1. Read and check the pack as in steps 1–3. A new nutrient still goes into the app (step 4), tested with an invented product.
2. Crop each photo to the nutrition label, or to the drug name and strength. Look at the crop: no patient name, number or date.
3. Write a `.json` file in the scratchpad: `[{ name, brand, serving, n, note, med, url, img }]`. `n` is for one serving. A medicine has `med: true` and no `n`; `url` is its page on www.healthhub.sg; `img` is the crop as a `data:image/jpeg;base64,` address, at most 1080 px and 400 KB.
4. Open it in the built app to check it, then send it to the user in the chat only. They add it with Supplements → Add from a file, and fill in how often and how many servings. Don't fill those in for them. Without pictures, `supp-link.cjs` makes a link that does the same.
5. In the reply, for supplements: totals with the rest of their list against HSA's limits. For medicines: what HealthHub says to avoid. Suggest asking the doctor or pharmacist; never advise on dose or stopping.

## Steps

1. **Read the label.** List every line: name, amount, unit. Zoom into the photo (crop and enlarge) and check each line a second time. If a number can't be read, leave it out and ask for another photo; never guess.
2. **Search** for the product's name and its published numbers. Note differences and similar products or older versions.
3. **Convert units** only where `NUT[k].u` differs, and write each conversion in `note`:
   - Vitamin D: IU ÷ 40 = µg.
   - Vitamin A: retinol, and beta-carotene *in a supplement*, IU × 0.3 = µg. The Ensure pack's separate beta-carotene line uses × 0.1 (RE).
   - Vitamin E: natural (d-) IU × 0.67 = mg, synthetic (dl-) × 0.45. If the label doesn't say which, leave it blank.
   - Folate in µg DFE and niacin in mg NE, as printed.
   - "<1 g": count 1 g only if the label's % daily value rounds to it, otherwise 0 for tiny amounts; say which.
   - Not on the label means blank, never 0. Fluid is only what's drunk.
   - For a blend or extract, record the named ingredient inside it, and put the blend's weight in `note`.
4. **For each new nutrient**, in `index.html`:
   - `NUTS`: in the `more: true` list, so forms stay short.
   - `LABEL_TAIL`: its place in the FDA's order; supplement extras after the minerals, before fluid.
   - `nutRec`: the US value by sex and age. If Singapore's HPB lists one, add that too, and the key to `SG_REC_KEYS`.
   - `HSA_MAX`: Singapore's daily maximum for supplements, in the nutrient's own unit, with `HSA_NOTE` if it's for one form only. The app shows it first by itself. Source: HSA's Health Supplements Guidelines, tables 4 and 5 (https://file.go.gov.sg/hsa-hs-guidelines.pdf); check for a newer revision. If HSA has none, leave it out.
   - `NUT_INFO`: `why` in plain words (amount, other countries' limits with the country named, who should ask a doctor) and `src` links.
   - No official amount? Add it to `NO_REC`, so the app never calls the starting goal recommended, and say in `why` where that number comes from.
   - `LABEL_SYN`: words that find it on a pasted label. Check it doesn't catch another nutrient's line.
   - A long name needs a break in `NUT_BREAK`.
   - Official sources: HSA for limits, NIH ODS health professional fact sheets, EFSA's upper-level summary, HealthHub's RDA page. If a page is blocked, search with `allowed_domains`.
5. **Other built-ins**: if their checked labels (`tests/e2e/24-labels.cjs`) list the new nutrient, fill it in there too.
6. **Test**: check the item's numbers, the label text pasted in, and logging one serving (`tests/e2e/33-supplements.cjs` shows how). Look at a screenshot. Then run every test.
7. **Go live** with a pull request, merged once its checks pass.
8. **Reply** with the numbers added, what differed online, anything left blank or converted, and any supplement nutrient over Singapore's HSA limit, on its own or together with the others in their list, for the daily dose on the pack. HSA's limits are for supplements only, so don't add food. State the limit and suggest asking their doctor or pharmacist; don't tell them to stop.

## Privacy

Packs from a clinic or pharmacy can show a patient's name, number or date. Never copy these into code, notes, tests, commits or the reply, and never add such a photo to the app or the repository. Only a crop without them can go in the user's own file.
