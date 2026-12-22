---
name: add-product-comprehensively
description: Add a packaged food, drink or supplement to The Standing Table's built-in catalogue from photos of its pack. Use when the user sends a photo of a product or its label and wants it added, or says "do the same for this", "add this product" or "add product comprehensively".
---

# Add product comprehensively

Photos of a pack in; a checked built-in item out, with every number on the label, live.

## Rules from the user

1. **The photo wins.** Take every number from the photo. Where a website differs, keep the photo's number and say so, in the item's `note` and in the reply.
2. **Name it from an internet search**: the maker's or a shop's name for exactly that product and version. If it isn't sold online, use the name on the pack and say that.
3. **The full serving on the label is the default**: `serving` is what the label's column is for ("4 capsules"), and `n` is for all of it.
4. **It's a catalogue item**: an entry in `PRODUCT_SAMPLES` with `core: true` (no "sample" tag), not a logged food.
5. **Add everything on the label.** A nutrient the app doesn't track yet becomes a new one.
6. **Check official guidance for every new nutrient**, and explain the recommendation in the app like the others.
7. **Push it live** when the tests pass, unless something looks risky.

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
   - `NUT_INFO`: `why` in plain words (amount, upper limits in the US and Europe, who should ask a doctor) and `src` links.
   - No official amount? Add it to `NO_REC`, so the app never calls the starting goal recommended, and say in `why` where that number comes from.
   - `LABEL_SYN`: words that find it on a pasted label. Check it doesn't catch another nutrient's line.
   - A long name needs a break in `NUT_BREAK`.
   - Official sources: NIH ODS health professional fact sheets, EFSA's upper-level summary, HealthHub's RDA page. If a page is blocked, search with `allowed_domains`.
5. **Other built-ins**: if their checked labels (`tests/e2e/24-labels.cjs`) list the new nutrient, fill it in there too.
6. **Test**: extend `tests/e2e/33-supplements.cjs` with the item's numbers, the label text pasted in, and logging one serving. Look at a screenshot. Then run every test.
7. **Go live** with a pull request, merged once its checks pass.
8. **Reply** with the numbers added, what differed online, anything left blank or converted, and any nutrient over an official upper limit, on its own or together with the other built-in items. State the limit and suggest asking their doctor or pharmacist; don't tell them to stop.

## Privacy

Packs from a clinic or pharmacy can show a patient's name, number or date. Never copy these into code, notes, tests, commits or the reply, and never add such a photo to the app or the repository. Built-in items have no picture; the user can add their own in the app.
