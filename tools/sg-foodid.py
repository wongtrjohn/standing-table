#!/usr/bin/env python3
"""Builds sg-foods.json from HPB's SG FoodID (Singapore Food Insights Database).

  python3 tools/sg-foodid.py fetch  <dir>   # list + details from the SG FoodID API, into <dir>
  python3 tools/sg-foodid.py build  <dir>   # writes sg-foods.json from <dir>/details.json

Only foods and drinks sold ready to eat are kept: cooked dishes, set meals,
breads, local snacks and kueh, pastries, desserts and drinks. Raw ingredients,
sauces, cooking oils, biscuits, cakes, alcohol and plain water are left out.
Values are HPB's "per serving" column (the default serving, edible and
non-edible parts). "Trace" counts as 0; nutrients HPB has no data for stay blank.
"""
import json, os, re, sys, time, urllib.parse, urllib.request

API = 'https://pphtpc.hpb.gov.sg/bff/v1/food-portal'
HEAD = {'User-Agent': 'Mozilla/5.0', 'Referer': 'https://pphtpc.hpb.gov.sg/web/sgfoodid/tools/food-search'}

SKIP_SUB = {'Flour', 'Rice', 'Noodles and pasta', 'Other grains', 'Beef', 'Mutton', 'Processed meats', 'Pork', 'Other meats',
  'Alternative meats', 'Processed poultry', 'Other poultry', 'Chicken', 'Duck', 'Fish', 'Processed fish and seafood', 'Seafood',
  'Yogurt', 'Eggs', 'Other dairy products', 'Dairy alternatives', 'Cheese', 'Dairy milk', 'Legumes', 'Nuts and seeds',
  'Soy and soy products', 'Starchy vegetables', 'Non-leafy vegetables', 'Mushrooms and fungi', 'Leafy vegetables',
  'Processed vegetables', 'Fresh fruit', 'Processed fruit', 'Cooking oils', 'Bread spreads', 'Dressings', 'Sauces',
  'Seasonings and condiments', 'Biscuits, cookies and crackers', 'Vegetable/Fruit snacks', 'Sugar substitutes', 'Confectionery',
  'Sugars and syrups', 'Baking ingredients', 'Others', 'Wine', '0% Alcohol drinks', 'Beer and cider', 'Other alcoholic drinks',
  'Spirits and liquors', 'Water', 'Flavoured water', 'Cakes'}

# the app's sections, by SG FoodID subgroup
CAT = {
  'Rice-based dishes': 'rice', 'Noodle/Pasta-based dishes': 'noodles',
  'Breads and flatbreads': 'bread', 'Bread-based dishes': 'bread', 'Batter-based dishes': 'bread', 'Grain-based dishes': 'bread',
  'Customisable mixed dishes': 'mixed', 'Set meals': 'mixed',
  'Local ethnic snacks': 'snacks', 'Pancakes, waffles and dough-based snacks': 'snacks', 'Pies and pastries': 'snacks', 'Seasonal items': 'snacks',
  'Soup desserts': 'desserts', 'Jellies and puddings': 'desserts', 'Other desserts': 'desserts', 'Ice confections': 'desserts', 'Fruit-based dishes': 'desserts',
}
def cat_of(d):
    if d.get('category') == 'Drink' or d.get('_grp') in DRINK_GROUPS: return 'drinks'
    return CAT.get(d['_sub'], 'sides')
DRINK_GROUPS = {'Alcoholic drinks', 'Dairy, soy and cultured milks', 'Juices and cordials', 'Malted, chocolate and cereal drinks',
  'Miscellaneous drinks', 'Soft drinks and flavoured water', 'Special dietary beverages', 'Speciality drinks', 'Tea and coffee'}

# SG FoodID nutrient -> the app's key, and a factor for the unit
KEYS = [('kcal', 'energy', 1), ('protein', 'protein', 1), ('fat', 'fat', 1), ('satfat', 'saturatedFat', 1), ('carbs', 'carbohydrate', 1),
  ('sugar', 'sugar', 1), ('fiber', 'dietaryFibre', 1), ('sodium', 'sodium', 1), ('potassium', 'potassium', 1), ('calcium', 'calcium', 1),
  ('iron', 'iron', 1), ('vitc', 'vitC', 1), ('vita', 'vitA', 1), ('vitd', 'vitD', 1 / 40), ('vitk', 'vitK', 1), ('b6', 'vitB6', 1),
  ('b12', 'vitB12', 1), ('phosphorus', 'phosphorus', 1), ('zinc', 'zinc', 1)]
SRC = {'Lab Analysis': 'L', 'Derived': 'D', 'Borrowed': 'B', 'NIP': 'N'}

def get(path, params=None):
    u = API + path + ('?' + urllib.parse.urlencode(params) if params else '')
    for i in range(4):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(u, headers=HEAD), timeout=40))
        except Exception as e: print('retry', u, e, flush=True); time.sleep(3 * (i + 1))
    raise SystemExit('failed ' + u)

def fetch(d):
    os.makedirs(d, exist_ok=True)
    groups, allf = get('/foods/groups'), {}
    for g in groups:
        for sub in g['l2Categories']:
            p = 1
            while True:
                params = {'pageNumber': p, 'type': 'Drink', 'foodSubGroupId': sub['id']} if g['type'] == 'Drink' else {'pageNumber': p, 'foodGroupId': g['id'], 'foodSubGroupId': sub['id']}
                r = get('/foods', params); time.sleep(0.25)
                for x in r: x['_sub'], x['_grp'] = sub['name'], g['name']; allf[x['crId']] = x
                if len(r) < 25: break
                p += 1
    json.dump(list(allf.values()), open(d + '/all_list.json', 'w'))
    want = [x for x in allf.values() if x['_sub'] not in SKIP_SUB and not x.get('isDeactivated')]
    out = d + '/details.json'; done = json.load(open(out)) if os.path.exists(out) else {}
    for i, x in enumerate(want):
        if x['crId'] in done: continue
        r = get('/foods/details/' + x['crId']); r['_sub'], r['_grp'] = x['_sub'], x['_grp']; done[x['crId']] = r
        time.sleep(0.25)
        if i % 100 == 0: json.dump(done, open(out, 'w'))
    json.dump(done, open(out, 'w')); print('details', len(done))

def portion(d):
    """'1 plate(s) = 363g' -> ('1 plate', 'g'); '1 medium cup (250ml) = 250ml' -> ('1 medium cup', 'ml')"""
    m = re.match(r'\s*([\d.]+)\s+([^=]+?)\s*=\s*[\d.]+\s*(g|ml)\b', d.get('defaultPortion') or '')
    if not m: return '', ''
    n, unit = m.group(1), m.group(2)
    unit = re.sub(r'\s*\([\d.]+\s*ml\)', '', unit)   # '1 cup (200ml)': the ml shows anyway
    unit = re.sub(r'\(s\)', '' if float(n) == 1 else 's', unit)
    return (n[:-2] if n.endswith('.0') else n) + ' ' + unit.strip(), m.group(3)

def build(d, out):
    D = json.load(open(d + '/details.json'))
    items = []
    for c, x in sorted(D.items(), key=lambda kv: kv[1]['name'].lower()):
        if x['_sub'] in SKIP_SUB: continue
        nut = x.get('calculatedFoodNutrients') or {}
        g = x.get('defaultWeight')
        if not g or nut.get('energy') in (None, -1): continue
        vals = []
        for k, src, f in KEYS:
            v = nut.get(src)
            if v is None: vals.append(None); continue
            v = 0 if v == -1 else v * f   # -1 is HPB's "Trace"
            vals.append(round(v) if k in ('kcal', 'sodium', 'potassium', 'calcium', 'phosphorus') else round(v, 2))
        while vals and vals[-1] is None: vals.pop()
        cat = cat_of(x)
        label, unit = portion(x)
        fluid = round(g) if cat == 'drinks' and unit == 'ml' else None   # a drink measured in ml counts as fluid
        items.append([c, x['name'].strip(), cat, round(g), label, SRC.get(x.get('sourceOfData'), ''), x.get('yearOfData') or 0, fluid, vals])
    doc = {'about': 'Health Promotion Board, SG FoodID (Singapore Food Insights Database). Per default serving. Built by tools/sg-foodid.py.',
           'keys': [k for k, _, _ in KEYS], 'items': items}
    s = json.dumps(doc, ensure_ascii=False, separators=(',', ':'))
    open(out, 'w').write(s)
    print(out, len(items), 'items', len(s), 'bytes')

if __name__ == '__main__':
    cmd, d = sys.argv[1], sys.argv[2]
    if cmd == 'fetch': fetch(d)
    elif cmd == 'build': build(d, sys.argv[3] if len(sys.argv) > 3 else 'sg-foods.json')
