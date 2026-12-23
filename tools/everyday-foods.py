#!/usr/bin/env python3
"""Everyday foods (fruit, vegetables, meat, eggs, milk, rice, nuts) for sg-foods.json.

  python3 tools/everyday-foods.py <ABBREV.txt> sg-foods.json

ABBREV.txt is the abbreviated file of the USDA National Nutrient Database for Standard
Reference, release 28 (public domain; the same lab values FoodData Central lists as
"SR Legacy", and what a Google search shows for a plain food). One copy is in the npm
package fda-nutrient-database, under data/. The foods, their portions and their USDA
numbers are in tools/everyday-foods.txt.

Every value is USDA's per 100 g x the portion's grams of edible part. A nutrient USDA has
no value for stays blank, except that plants have no vitamin B12 and (mushrooms apart) no
vitamin D, which count as 0.
"""
import json, os, re, sys

# the app's key -> column in ABBREV.txt, and a factor for the unit
COLS = {'kcal': (3, 1), 'protein': (4, 1), 'fat': (5, 1), 'satfat': (44, 1), 'carbs': (7, 1), 'sugar': (9, 1), 'fiber': (8, 1),
  'sodium': (15, 1), 'potassium': (14, 1), 'calcium': (10, 1), 'iron': (11, 1), 'magnesium': (12, 1), 'phosphorus': (13, 1),
  'zinc': (16, 1), 'copper': (17, 1), 'manganese': (18, 1), 'selenium': (19, 1), 'vitc': (20, 1), 'b1': (21, 1), 'b2': (22, 1),
  'niacin': (23, 1), 'panto': (24, 1), 'b6': (25, 1), 'folate': (26, 1), 'b12': (31, 1), 'vita': (33, 1), 'vite': (40, 1),
  'vitd': (41, 1), 'vitk': (43, 1), 'lycopene': (38, 1 / 1000)}
WHOLE = {'kcal', 'sodium', 'potassium', 'calcium', 'phosphorus'}
FLUID = {'Milk, full cream', 'Milk, low fat', 'Milk, skimmed'}
PLANT_NDB = re.compile(r'^(09|11|12|16|20|08)')

def rnd(k, v):
    if k in WHOLE: return round(v)
    return round(v, 3 if k == 'copper' else 2)

def usda(path):
    out = {}
    for line in open(path, encoding='latin1').read().splitlines():
        f = [x.strip('~') for x in line.split('^')]
        out[f[0]] = {k: float(f[c]) * u for k, (c, u) in COLS.items() if f[c] != ''}
    return out

def foods(ab):
    U, out, seen = usda(ab), [], set()
    for line in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'everyday-foods.txt'), encoding='utf8'):
        if line.startswith('#') or not line.strip(): continue
        cat, name, words, portion, g, ndb = line.rstrip('\n').split('|')
        per, g = dict(U[ndb]), float(g)
        if PLANT_NDB.match(ndb):
            per.setdefault('b12', 0)
            if 'ushroom' not in name: per.setdefault('vitd', 0)
        if per.get('lycopene') == 0: del per['lycopene']
        i = 'U-' + re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')
        assert i not in seen, i
        seen.add(i)
        out.append((i, name, cat, g, portion, {k: rnd(k, v * g / 100) for k, v in per.items()}, words, round(g / 1.03) if name in FLUID else None))
    return out

def main(ab, path):
    doc = json.load(open(path, encoding='utf8'))
    keys = doc['keys'] + [k for k in COLS if k not in doc['keys']]
    items = [x for x in doc['items'] if x[5] != 'U']
    for i, name, cat, g, portion, n, words, fluid in foods(ab):
        vals = [n.get(k) for k in keys]
        while vals and vals[-1] is None: vals.pop()
        items.append([i, name, cat, round(g, 1) if g % 1 else int(g), portion, 'U', 2015, fluid, vals, words])
    doc['keys'], doc['items'] = keys, items
    s = json.dumps(doc, ensure_ascii=False, separators=(',', ':'))
    open(path, 'w', encoding='utf8').write(s)
    print(path, sum(x[5] == 'U' for x in items), 'everyday foods of', len(items), len(s), 'bytes')

if __name__ == '__main__': main(sys.argv[1], sys.argv[2])
