#!/usr/bin/env python3
"""Fills minerals and B vitamins SG FoodID has no value for, in sg-foods.json.

  python3 tools/fill-micros.py build <dir> <ABBREV.txt> sg-foods.json   # after sg-foodid.py build
  python3 tools/fill-micros.py check <dir> <ABBREV.txt> <FOOD_DES.txt>  # how far off the estimates are (FOOD_DES.txt: USDA's food names, beside ABBREV.txt)
  python3 tools/fill-micros.py dish  <dir> <ABBREV.txt> '[{…}]'         # dishes SG FoodID doesn't have (see dish())

<dir>/details.json is from sg-foodid.py fetch; ABBREV.txt is described in everyday-foods.py.
Needs numpy, scipy and scikit-learn.

How: the dish's name and HPB's description say what's in it (dish-ingredients.txt). Amounts of
those ingredients are solved for so that together they have the weight, calories, protein, fat,
carbohydrate, sugar, fibre and whatever else HPB did measure; the rest is read off USDA's values
for the ingredients. Potassium, calcium and iron are then corrected by a model trained on the
dishes where HPB measured them.

A value HPB measured is never replaced, except the ones in BAD, and potassium, calcium or iron
given as "trace" or 0 (for "trace" iron see trace_iron). HPB's "Derived" records add up a recipe, and where
an ingredient had no value it counted as none: bread and butter comes to 3 mg of potassium, all of it the
butter's. Those totals (see partial) are replaced by the estimate, or left blank. Everything filled in is listed per dish as an estimate, and the app marks it "≈".

What's left blank, because it came out wrong too often when checked against lab values: vitamins
A, C, D, E, K and B12. So are packaged products and drinks with added vitamins (their label decides).
"""
import collections, importlib, json, math, os, re, sys, warnings
import numpy as np
from scipy.optimize import nnls
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
SG, EF = importlib.import_module('sg-foodid'), importlib.import_module('everyday-foods')

CALIBRATED = {'potassium': 30, 'calcium': 15, 'iron': .3}   # and the least per serving worth scoring
FROM_INGREDIENTS = ['magnesium', 'phosphorus', 'zinc', 'copper', 'manganese', 'selenium', 'b1', 'b2', 'niacin', 'panto', 'b6', 'folate']
FILLED = list(CALIBRATED) + FROM_INGREDIENTS
# added vitamins or minerals: nothing about the ingredients says how much
FORTIFIED_SUB = {'Meal replacement and health beverages', 'Medical supplement beverages', 'Sport and protein beverages', 'Electrolyte/Energy drinks',
  'Malted and chocolate drinks', 'Cereal drinks', 'Special dietary foods', 'Soy milk', 'Cultured milks'}
FORTIFIED = re.compile(r'cereal|fortified|high calcium|hi-?cal|enriched|milo|horlicks|ovaltine|isotonic|protein shake|vitamin', re.I)
# SG FoodID values no food of the kind could have (per 100 g), left out and estimated instead
BAD = {
  'F06100036': ['calcium'],            # pork rib and cabbage soup: 1,512 mg
  'F11040009': ['calcium'],            # roast duck: 512 mg (bone in the sample?)
  'F08020043': ['calcium', 'iron'], 'F08020014': ['calcium', 'iron'], 'F08020032': ['calcium', 'iron'],   # chops with beans, worked out from beans with the two swapped
  'F14080037': ['satfat'],             # stir-fried bok choy: 177 g, of 4.9 g fat
  'D09020054': ['iron'],               # unsweetened black tea: 490 mg
  'D04020005': ['iron'], 'D09020005': ['iron'],   # chocolate drink 28 mg, ginger tea 18 mg: per 100 g of powder
  'F05050021': ['b12', 'potassium'], 'F05050034': ['b12', 'potassium'],   # wholegrain cereal: 112 ug of B12, and 24 mg of potassium (with milk, less than the milk)
  'D05020007': ['vitc'],               # isotonic drink: 136 mg
  'D04020024': ['fiber'],              # packaged iced milo: 37 g
}

SHARE = {'staple': .45, 'flour': .3, 'protein': .2, 'veg': .12, 'pulse': .12, 'egg': .08, 'drink': .35, 'coco': .08, 'fruit': .25, 'small': .04,
  'tiny': .008, 'spice': .006, 'fat': .03, 'sugar': .03, 'brew': .6, 'salt': .005, 'water': .5}
# nutrients a Derived total can miss, and the amount per 100 g that's worth noticing
PARTIAL = {'potassium': 60, 'calcium': 40, 'iron': .8, 'phosphorus': 40, 'zinc': .4, 'selenium': 5, 'b1': .05, 'b2': .06, 'b6': .06, 'folate': 10,
  'vita': 15, 'vitc': 3, 'vitd': .2, 'vite': .3, 'vitk': 3, 'b12': .1}
# how closely each measured value must be met, and the amount below which a miss doesn't matter
WEIGHT = {'kcal': 1, 'protein': 1, 'fat': 1, 'satfat': .5, 'carbs': 1, 'sugar': .6, 'fiber': .5, 'potassium': .6, 'calcium': .4, 'iron': .25, 'phosphorus': .6, 'zinc': .4, 'vitc': .3, 'vita': .3, 'water': 1}
FLOOR = {'kcal': 15, 'protein': 1, 'fat': .8, 'satfat': .5, 'carbs': 2, 'sugar': 1.2, 'fiber': .7, 'water': 8, 'potassium': 40, 'calcium': 20, 'iron': .5, 'phosphorus': 30, 'zinc': .4, 'vitc': 4, 'vita': 25}

def table():
    always, found = [], []
    for line in open(os.path.join(HERE, 'dish-ingredients.txt'), encoding='utf8'):
        if line.startswith('#') or not line.strip(): continue
        n, a, k, rx = line.rstrip('\n').split('\t')
        if rx == '*': always.append((n, a, k))
        else: found.append((n, a, k, re.compile(rx)))
    return found, always

class Estimator:
    def __init__(self, abbrev):
        self.U = EF.usda(abbrev)
        self.water = {l.split('^')[0].strip('~'): float(l.split('^')[2] or 0) for l in open(abbrev, encoding='latin1')}
        self.ING, self.ALWAYS = table()
        self.names = [x[0] for x in self.ING]
        self.models = {}
    def partial(self, r):
        """the nutrients of a Derived record that are far under what its ingredients must have"""
        if r.get('sourceOfData') != 'Derived': return set()
        H, w = self.measured(r), r['defaultWeight'] / 100
        e, _, miss, known = self.solve(r, hide=PARTIAL)
        if not known or miss > .35: return set()
        q = {k: H[k] / e[k] for k, fl in PARTIAL.items() if k in H and e[k] / w >= fl}
        low = {k for k, x in q.items() if k in FILLED and x < .25}
        if low: low |= {k for k, x in q.items() if k in FILLED and x < .5}
        return low | {k for k in q if k not in FILLED and H[k] == 0}
    def screen(self, R):
        for r in R: r['_part'] = self.partial(r)
        return R
    def measured(self, r):
        n, out = r.get('calculatedFoodNutrients') or {}, {}
        for k, h, f in SG.KEYS:
            v = n.get(h)
            if v is not None and not (k in CALIBRATED and v in (-1, 0)) and k not in BAD.get(r['crId'], ()) and k not in r.get('_part', ()): out[k] = 0. if v == -1 else float(v) * f
        return out
    def ingredients(self, r):
        name = r['name'].lower(); text = name + ' | ' + (r.get('description') or '').lower()
        return [(n, a, k, 2. if rx.search(name) else 1.) for n, a, k, rx in self.ING if rx.search(text)]
    def solve(self, r, hide=()):
        """-> nutrients of the best-fitting mix, its grams, how badly it misses the main numbers, ingredients known"""
        H = {k: v for k, v in self.measured(r).items() if k not in hide and k in WEIGHT}
        W, L = float(r['defaultWeight']), self.ingredients(r)
        known = sum(x[0] != 'sugar' for x in L)
        if SG.cat_of(r) != 'drinks': L = L + [(n, a, k, 1.) for n, a, k in self.ALWAYS]
        ks = [k for k in WEIGHT]
        A = np.array([[(self.water[a] if k == 'water' else self.U[a].get(k, 0)) / 100 for _, a, _, _ in L] + [1. if k == 'water' else 0.] for k in ks])
        share = np.array([SHARE[k] * m for _, _, k, m in L] + [SHARE['water']]); prior = share / share.sum() * W
        H['water'] = max(0, W * .992 - sum(H.get(k, 0) for k in ('protein', 'fat', 'carbs')) - H.get('sodium', self.measured(r).get('sodium', 0)) * 2.54 / 1000)
        rows, rhs, size = [], [], min(1, W / 150)
        for i, k in enumerate(ks):
            if k not in H: continue
            s = WEIGHT[k] / max(FLOOR[k] * size, .06 * H[k] + FLOOR[k] * .5 * size); rows.append(A[i] * s); rhs.append(H[k] * s)
        for j in range(len(prior)):   # a light pull to the usual share, so nothing runs away
            e = np.zeros(len(prior)); s = .12 / (prior[j] if j < len(L) else W * 3); e[j] = s; rows.append(e); rhs.append(prior[j] * s)
        g, _ = nnls(np.array(rows), np.array(rhs))
        est = {k: sum(g[j] * self.U[L[j][1]].get(k, 0) / 100 for j in range(len(L))) for k in EF.COLS}
        least = {'kcal': 40, 'protein': 4, 'fat': 3, 'carbs': 6}
        miss = max(abs(est[k] - H.get(k, 0)) / max(H.get(k, 0), least[k]) for k in least)
        return est, {L[j][0]: g[j] for j in range(len(L))}, miss, known
    def features(self, r, k):
        H, w = self.measured(r), r['defaultWeight'] / 100
        est, g, _, _ = self.solve(r, hide=(k,)); cat, seen = SG.cat_of(r), {x[0] for x in self.ingredients(r)}
        return ([math.log(est[k] / w + .05)] + [H.get(x, 0) / w for x in ('kcal', 'protein', 'fat', 'satfat', 'carbs', 'sugar', 'fiber', 'sodium')]
          + [H[x] / w if x in H else -1 for x in ('potassium', 'calcium', 'iron', 'vitc', 'vita') if x != k] + [g.get(n, 0) / w for n in self.names]
          + [cat == c for c in ('rice', 'noodles', 'bread', 'sides', 'mixed', 'snacks', 'desserts', 'drinks')])
    def training(self, R, k):
        rows = [r for r in R if k in self.measured(r) and SG.SRC.get(r.get('sourceOfData')) != 'N' and not fortified(r)]
        X = np.array([self.features(r, k) for r in rows], float); y = np.array([self.measured(r)[k] / (r['defaultWeight'] / 100) for r in rows])
        return rows, X, y
    def model(self):
        from sklearn.ensemble import ExtraTreesRegressor
        return ExtraTreesRegressor(400, min_samples_leaf=2, max_features=.4, random_state=1, n_jobs=-1)
    def train(self, R):
        for k, fl in CALIBRATED.items():
            _, X, y = self.training(R, k); self.models[k] = self.model().fit(X, np.log(y + fl / 3))
    def calibrated(self, rows, k):
        return np.maximum(0, np.exp(self.models[k].predict(np.array([self.features(r, k) for r in rows], float))) - CALIBRATED[k] / 3) * np.array([r['defaultWeight'] / 100 for r in rows])

def fortified(r): return r['_sub'] in FORTIFIED_SUB or bool(FORTIFIED.search(r['name']))
def load(d):
    R = [r for r in json.load(open(d + '/details.json')).values() if r['_sub'] not in SG.SKIP_SUB and not r.get('_off') and r.get('defaultWeight') and (r.get('calculatedFoodNutrients') or {}).get('energy') not in (None, -1)]
    return sorted(map(SG.fixed, R), key=lambda r: r['crId'])
def trace_iron(R):
    """HPB's "trace" iron is under that year's reporting limit, not none: the limit is taken as the least iron reported that year, per 100 g"""
    lim = {}
    for r in R:
        v = (r.get('baseFoodNutrients') or {}).get('iron')
        if v and v > 0 and r.get('sourceOfData') == 'Lab Analysis': lim[r['yearOfData']] = min(lim.get(r['yearOfData'], 9), v)
    return lim

def two(k, v):
    """two figures: it isn't known closer"""
    v = EF.rnd(k, float('%.2g' % v)); return int(v) if v == int(v) else v

def build(d, abbrev, path):
    E = Estimator(abbrev); R = E.screen(load(d)); E.train(R)
    doc = json.load(open(path, encoding='utf8')); keys = doc['keys'] = doc['keys'] + [k for k in EF.COLS if k not in doc['keys']]
    ix, by, lim = {k: i for i, k in enumerate(keys)}, {r['crId']: r for r in R}, trace_iron(R)
    ok, sol = [], {}
    for it in doc['items']:
        r = by.get(it[0])
        if not r or it[5] == 'N' or fortified(r): continue
        s = E.solve(r)
        if s[3] and s[2] <= .35: ok.append((it, r)); sol[r['crId']] = s
    cal = {k: E.calibrated([r for _, r in ok], k) for k in CALIBRATED}
    count = collections.Counter()
    for n, (it, r) in enumerate(ok):
        have, vals, est = E.measured(r), it[8] + [None] * (len(keys) - len(it[8])), []
        for k in FILLED:
            if k in have: continue
            v = cal[k][n] if k in cal else sol[r['crId']][0][k]
            if k == 'iron' and (r['baseFoodNutrients'] or {}).get('iron') == -1: v = min(v, lim.get(r['yearOfData'], .1) * r['defaultWeight'] / 100)
            vals[ix[k]] = two(k, v); est.append(ix[k]); count[k] += 1
        while vals and vals[-1] is None: vals.pop()
        it[8:] = [vals, '', est]
    for it in doc['items']:
        for k in set(BAD.get(it[0], ())) | by.get(it[0], {}).get('_part', set()):
            if ix[k] not in (it[10] if len(it) > 10 else []) and ix[k] < len(it[8]): it[8][ix[k]] = None
    s = json.dumps(doc, ensure_ascii=False, separators=(',', ':')); open(path, 'w', encoding='utf8').write(s)
    print(path, len(ok), 'of', len(doc['items']), 'dishes filled,', len(s), 'bytes', dict(count))
    print('part-totals dropped', dict(collections.Counter(k for r in R for k in r['_part'])))

def check(d, abbrev):
    """each value HPB measured, guessed without it: versions of one dish are held out together, and only lab-measured dishes are scored"""
    from sklearn.model_selection import GroupKFold
    E = Estimator(abbrev); R = E.screen(load(d))
    for k, fl in CALIBRATED.items():
        rows, X, y = E.training(R, k); names = sorted({r['name'].split('(')[0].strip().lower() for r in rows})
        grp = [names.index(r['name'].split('(')[0].strip().lower()) for r in rows]; p = np.zeros(len(y))
        for tr, te in GroupKFold(8).split(X, y, grp): p[te] = np.maximum(0, np.exp(E.model().fit(X[tr], np.log(y[tr] + fl / 3)).predict(X[te])) - fl / 3)
        big = (y * [r['defaultWeight'] / 100 for r in rows] >= fl) & np.array([r['sourceOfData'] == 'Lab Analysis' for r in rows]); q = (p[big] + 1e-6) / y[big]
        print(f"{k:10} {big.sum()} dishes: middle miss {100 * np.median(abs(q - 1)):.0f}%, within 30% {100 * np.mean(abs(q - 1) < .3):.0f}%, within 2x {100 * np.mean(abs(np.log(q)) < math.log(2)):.0f}%")

US_ENRICHED = {'20481': '20081', '20421': '20121', '20410': '20110', '20445': '20045'}   # flour, pasta, noodles, rice: vitamins are added there, not here
def check_usda(abbrev, names):
    """the rest, against cooked dishes in USDA's own tables (restaurant and ready meals), read the same way"""
    E = Estimator(abbrev); E.ING = [(n, US_ENRICHED.get(a, a), k, rx) for n, a, k, rx in E.ING]; used = {x[1] for x in E.ING}
    out = collections.defaultdict(list); n = 0
    for line in open(names, encoding='latin1'):
        f = [x.strip('~') for x in line.split('^')]; u = E.U.get(f[0])
        if not u or f[0] in used or not re.match(r"Restaurant,|Fast foods?, |Pizza|Egg rolls|Chicken pot pie|Burrito|Lasagna|Macaroni and cheese|Rice bowl|Beef stew|Potato salad|DENNY|OLIVE GARDEN|CRACKER BARREL|APPLEBEE|T\.G\.I|ON THE BORDER|CARRABBA", f[2]) or re.search('sauce only|dressing|syrup|beverage|shake|cream', f[2], re.I): continue
        r = {'crId': '', 'name': f[2], 'description': '', 'defaultWeight': 250, '_sub': '', '_grp': '', 'calculatedFoodNutrients': {h: u[k] * 2.5 / f1 for k, h, f1 in SG.KEYS if k in u}}
        e, _, miss, known = E.solve(r, hide=[k for k in EF.COLS if k not in ('kcal', 'protein', 'fat', 'satfat', 'carbs', 'sugar', 'fiber', 'sodium', 'potassium')])
        if miss > .35 or not known: continue
        n += 1
        for k in FROM_INGREDIENTS + ['vita', 'vitc', 'vitd', 'vite', 'vitk', 'b12']:
            if u.get(k): out[k].append((u[k] * 2.5, e[k]))
    print(n, 'USDA dishes')
    for k, v in out.items():
        a = np.array(v); a = a[a[:, 0] >= np.median(a[:, 0]) * .2]; q = (a[:, 1] + 1e-6) / a[:, 0]   # traces aside
        print(f"{k:10} {len(a)} dishes: middle miss {100 * np.median(abs(q - 1)):.0f}%, within 30% {100 * np.mean(abs(q - 1) < .3):.0f}%, within 2x {100 * np.mean(abs(np.log(q)) < math.log(2)):.0f}%{'' if k in FILLED else '   (left blank)'}")

def dish(d, abbrev, spec):
    """one dish SG FoodID doesn't have: '{"name":…,"description":…,"g":…,"sub":"Noodle/Pasta-based dishes","n":{"kcal":…}}'"""
    E = Estimator(abbrev); R = E.screen(load(d)); E.train(R)
    for x in json.loads(spec):
        r = {'crId': '', 'name': x['name'], 'description': x['description'], 'defaultWeight': x['g'], '_sub': x.get('sub', ''), '_grp': x.get('grp', ''),
          'calculatedFoodNutrients': {h: x['n'][k] / f for k, h, f in SG.KEYS if k in x['n']}}
        e, _, miss, known = E.solve(r); e.update({k: E.calibrated([r], k)[0] for k in CALIBRATED})
        print(x['name'], 'miss %.2f' % miss, 'known', known, json.dumps({k: two(k, e[k]) for k in FILLED}))

if __name__ == '__main__':
    warnings.filterwarnings('ignore')
    if sys.argv[1] == 'build': build(*sys.argv[2:5])
    elif sys.argv[1] == 'check':
        check(*sys.argv[2:4])
        if len(sys.argv) > 4: check_usda(sys.argv[3], sys.argv[4])
    elif sys.argv[1] == 'dish': dish(*sys.argv[2:5])
