"""Localise les tenues des Sims (Alex #5b8cff, Tom #c77dff) dans un PNG.
Sortie JSON : { "blue": [fx, fy], "purple": [fx, fy] | null, "counts": {...} }"""
import sys, json
from PIL import Image

path = sys.argv[1]
img = Image.open(path).convert('RGB')
W, H = img.size
px = img.load()

# Région scène : hors barre haute (~12%), hors fiche basse (~22%), hors bords
Y0, Y1 = int(0.14 * H), int(0.76 * H)
X0, X1 = int(0.04 * W), int(0.96 * W)

def near(c, ref, tol):
    return all(abs(c[i] - ref[i]) <= tol[i] for i in range(3))

# Couleurs relevées SUR LE RENDU éclairé (mesure _loc.png, pas le hex brut) :
BLUE = (58, 100, 184)     # t-shirt Alex sous éclairage
PURPLE = (139, 74, 172)   # t-shirt Tom sous éclairage
TB = (22, 25, 30)
TP = (26, 26, 26)

bx = by = bn = 0
pxs = pys = pn = 0
for y in range(Y0, Y1, 2):
    for x in range(X0, X1, 2):
        c = px[x, y]
        if near(c, BLUE, TB):
            bx += x; by += y; bn += 1
        elif near(c, PURPLE, TP):
            pxs += x; pys += y; pn += 1

out = {
    'blue': [bx / bn / W, by / bn / H] if bn > 60 else None,
    'purple': [pxs / pn / W, pys / pn / H] if pn > 60 else None,
    'counts': {'blue': bn, 'purple': pn},
    'size': [W, H],
}
print(json.dumps(out))
