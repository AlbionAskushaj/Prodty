"""Build the camp's valley: cut the painted sheets apart, grow each tree from its pieces, and light everything.

Reads assets/art/camp and assets/art/stage1. Writes app/public/art/camp/*.webp and app/src/data/camp.json.
There is one light, the campfire, so every picture is baked for the place it stands in, once per layout.

Run from anywhere:  python3 tools/prepare_camp.py
"""

import json
import os

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
CAMP = os.path.join(ROOT, "assets/art/camp")
STAGE1 = os.path.join(ROOT, "assets/art/stage1")
OUT = os.path.join(ROOT, "app/public/art/camp")
DATA = os.path.join(ROOT, "app/src/data/camp.json")

# ---------------------------------------------------------------- the trees, piece by piece
#
# Each sheet is a bare trunk and six clumps, numbered from the largest. A crown is a list of
# (clump, x, y, scale, turn, mirrored), in pixels of the trunk's own picture. "back" hangs behind the wood and
# never moves, so nothing opens up in a gust. The moving groups each turn about the point where they join the bough.
# "leaves" are places for tasks as (x, y, group), best first. "sign" is the bough the name board hangs from.

TREES = {
    "oak": {
        "back": [(1, 500, 170, 1.25, 0, 0), (2, 230, 330, 0.85, -8, 0), (2, 790, 330, 0.85, 8, 1)],
        "groups": [
            {"pivot": (330, 420), "clumps": [(4, 210, 150, 1.0, -10, 0), (3, 90, 330, 0.95, 0, 0), (6, 330, 300, 0.9, 0, 0)]},
            {"pivot": (500, 330), "clumps": [(1, 560, -10, 0.92, 0, 0), (2, 420, 40, 0.8, -4, 1)]},
            {"pivot": (680, 400), "clumps": [(5, 740, 230, 1.0, 4, 0), (3, 930, 320, 0.9, 0, 1), (6, 700, 350, 0.8, 0, 1)]},
        ],
        "leaves": [(300, 480, 0), (760, 500, 2), (30, 590, 0), (560, 330, 1), (1010, 580, 2), (420, 170, 1), (880, 190, 2)],
        "sign": (800, 560),
    },
    "willow": {
        "back": [(1, 470, 430, 1.02, 0, 0), (2, 190, 480, 1.0, 0, 1), (2, 730, 500, 1.0, 0, 0)],
        "groups": [
            {"pivot": (160, 180), "clumps": [(2, 130, 440, 1.0, 0, 0), (4, -10, 700, 0.95, 3, 0)]},
            {"pivot": (480, 20), "clumps": [(1, 460, 250, 0.72, 0, 1), (5, 330, 330, 1.0, 0, 0)]},
            {"pivot": (740, 200), "clumps": [(2, 760, 470, 0.95, 0, 1), (3, 900, 690, 0.95, -3, 0)]},
        ],
        "leaves": [(300, 640, 0), (610, 560, 2), (60, 930, 0), (870, 960, 2), (470, 520, 1), (-60, 560, 0), (960, 520, 2)],
        "sign": (700, 860),
    },
    "birch": {
        "back": [(1, 290, 250, 0.8, 0, 1), (2, 300, 470, 0.9, 0, 0), (2, 260, 60, 0.8, 0, 1)],
        "groups": [
            {"pivot": (250, 520), "clumps": [(5, 120, 270, 0.95, 6, 0), (3, 30, 470, 0.85, 0, 0)]},
            {"pivot": (240, 250), "clumps": [(4, 240, 0, 0.8, 0, 0), (2, 270, 150, 0.8, 0, 1)]},
            {"pivot": (330, 520), "clumps": [(4, 480, 330, 0.85, 8, 1), (3, 560, 560, 0.85, 0, 1), (6, 370, 440, 0.8, 0, 0)]},
        ],
        "leaves": [(180, 640, 0), (480, 740, 2), (400, 250, 1), (-60, 650, 0), (650, 480, 2), (110, 90, 1), (300, 480, 2)],
        "sign": (430, 800),
    },
    "pine": {
        "back": [(4, 350, 320, 0.9, 0, 1), (3, 320, 640, 0.9, 0, 1), (2, 290, 800, 0.85, 0, 1)],
        "groups": [
            {"pivot": (300, 800), "clumps": [(1, 305, 900, 0.86, 0, 0), (2, 310, 720, 0.84, 1, 0)]},
            {"pivot": (320, 480), "clumps": [(3, 325, 545, 0.86, -1, 0), (4, 345, 390, 0.86, 1, 0)]},
            {"pivot": (365, 200), "clumps": [(5, 355, 240, 0.88, -1, 0), (6, 362, 72, 0.98, 0, 0)]},
        ],
        "leaves": [(70, 660, 1), (520, 840, 0), (440, 480, 1), (40, 990, 0), (90, 320, 2), (400, 190, 2), (300, 640, 1)],
        "sign": (560, 960),
    },
    "cherry": {
        "back": [(1, 540, 170, 1.2, 0, 0), (4, 300, 330, 0.85, -6, 1), (2, 820, 330, 0.8, 6, 0)],
        "groups": [
            {"pivot": (330, 380), "clumps": [(3, 110, 340, 0.85, 0, 0), (5, 330, 130, 0.9, -8, 0)]},
            {"pivot": (520, 220), "clumps": [(1, 610, -20, 0.8, 0, 0), (4, 500, 80, 0.75, 0, 1)]},
            {"pivot": (700, 420), "clumps": [(2, 900, 330, 0.8, 4, 0), (5, 790, 210, 0.85, 6, 1), (6, 985, 505, 0.95, 6, 1)]},
        ],
        "leaves": [(330, 470, 0), (640, 430, 2), (0, 620, 0), (880, 580, 2), (480, 270, 1), (1080, 690, 2), (190, 160, 0)],
        "sign": (760, 640),
    },
    "wisteria": {
        "back": [(1, 540, 200, 1.1, 0, 1), (2, 230, 330, 0.8, 0, 1), (3, 850, 360, 0.95, 0, 1)],
        "groups": [
            {"pivot": (300, 250), "clumps": [(2, 200, 270, 0.85, -4, 0), (4, 30, 400, 0.8, -6, 0)]},
            {"pivot": (540, 120), "clumps": [(1, 540, 90, 0.85, 0, 0), (5, 470, 250, 0.8, 0, 0)]},
            {"pivot": (820, 280), "clumps": [(3, 870, 270, 0.95, 4, 0), (4, 1050, 430, 0.8, 6, 1)]},
        ],
        "leaves": [(330, 540, 0), (770, 540, 2), (70, 640, 0), (1010, 690, 2), (560, 420, 1), (-60, 520, 0), (1150, 560, 2)],
        "sign": (840, 620),
    },
}


def clean(path: str) -> Image.Image:
    """Load a cut-out and snap nearly solid and nearly empty alpha to exact values."""
    arr = np.array(Image.open(path).convert("RGBA"))
    alpha = arr[..., 3]
    alpha[alpha >= 240] = 255
    alpha[alpha <= 8] = 0
    return Image.fromarray(arr)


def cut_sheet(path: str, count: int, step: int = 4) -> list[Image.Image]:
    """Cut a sheet into its `count` biggest items, largest first. Loose leaves stay with the clump beside them."""
    im = clean(path)
    arr = np.array(im)
    solid = arr[::step, ::step, 3] > 20
    lab, n = nd.label(nd.binary_dilation(solid, iterations=5 if step == 4 else 2))
    size = nd.sum(solid, lab, range(1, n + 1))
    boxes = nd.find_objects(lab)
    if n < count:
        raise SystemExit(f"expected {count} items on {os.path.basename(path)}, found {n}")
    pieces = []
    for i in np.argsort(-size)[:count]:
        ys, xs = (slice(b.start * step, b.stop * step) for b in boxes[i])
        piece = arr[ys, xs].copy()
        own = np.kron(lab[boxes[i]] == i + 1, np.ones((step, step), bool))[: piece.shape[0], : piece.shape[1]]
        piece[..., 3][~own] = 0
        pieces.append((boxes[i], Image.fromarray(piece)))
    return pieces


def tree_pieces(kind: str) -> list[Image.Image]:
    """The bare trunk first, then the six clumps from the largest down."""
    pieces = cut_sheet(os.path.join(CAMP, f"parts-{kind}.png"), 7)
    trunk = min(range(7), key=lambda i: pieces[i][0][1].start)
    ordered = [pieces[trunk]] + [p for i, p in enumerate(pieces) if i != trunk]
    return [im.crop(im.getchannel("A").getbbox()) for _, im in ordered]


def premultiplied(im: Image.Image) -> np.ndarray:
    a = np.asarray(im.convert("RGBA")).astype(np.float32)
    a[..., :3] *= a[..., 3:] / 255
    return a


def over(below: np.ndarray, above: np.ndarray) -> np.ndarray:
    return above + below * (1 - above[..., 3:] / 255)


class Canvas:
    """A picture a tree is grown in, `k` pixels for each pixel of the trunk's own picture."""

    def __init__(self, box: tuple[float, float, float, float], k: float):
        self.x0, self.y0, x1, y1 = box
        self.k = k
        self.w, self.h = round((x1 - self.x0) * k), round((y1 - self.y0) * k)

    def place(self, im: Image.Image, cx: float, cy: float, scale: float, turn: float, mirrored: int) -> np.ndarray:
        if mirrored:
            im = im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        s = scale * self.k
        im = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
        if turn:
            im = im.rotate(turn, Image.BICUBIC, expand=True)
        layer = Image.new("RGBA", (self.w, self.h))
        layer.paste(im, (round((cx - self.x0) * self.k - im.width / 2), round((cy - self.y0) * self.k - im.height / 2)))
        return premultiplied(layer)


def tree_box(kind: str, pieces: list[Image.Image]) -> tuple[float, float, float, float]:
    """The space a whole tree needs, trunk and crown together."""
    x0, y0, x1, y1 = 0.0, 0.0, float(pieces[0].width), float(pieces[0].height)
    spec = TREES[kind]
    for clump, cx, cy, scale, _, _ in spec["back"] + [c for g in spec["groups"] for c in g["clumps"]]:
        w, h = pieces[clump].width * scale / 2 + 20, pieces[clump].height * scale / 2 + 20
        x0, y0, x1, y1 = min(x0, cx - w), min(y0, cy - h), max(x1, cx + w), max(y1, cy + h)
    return x0 - 12, y0 - 12, x1 + 12, y1 + 30


def grow(kind: str, pieces: list[Image.Image], k: float) -> tuple[Canvas, dict[str, np.ndarray]]:
    """The unlit layers of one tree, all the same size: what hangs behind, the wood, and each moving group."""
    can = Canvas(tree_box(kind, pieces), k)
    empty = np.zeros((can.h, can.w, 4), np.float32)
    spec = TREES[kind]

    def stack(clumps):
        out = empty
        for clump, *where in clumps:
            out = over(out, can.place(pieces[clump], *where))
        return out

    trunk = can.place(pieces[0], pieces[0].width / 2, pieces[0].height / 2, 1, 0, 0)
    return can, {"back": stack(spec["back"]), "wood": trunk, **{f"g{i}": stack(g["clumps"]) for i, g in enumerate(spec["groups"])}}


# ---------------------------------------------------------------- the two layouts
#
# Units are the approved picture's own pixels: 1440x900 on a wide screen, 390x844 on a phone. "world" lays the painted
# valley (1920 wide) into them. Trees are (x, y of the roots, whole height), one fixed place for each kind, and signs
# say where the ropes of its name board are tied. "leaf" is how big a task's leaf is.

LAYOUTS = {
    "wide": {
        "size": (1440, 900), "k": 1.6, "ground_k": 1.5,
        "world": (0.829, -76, 0), "ground": (-76, 1516), "focus": (0, 150, 1440, 726),
        "fire": (812, 712), "reach": 300,
        "campfire": (812, 718, 168), "taper": (622, 716, 262), "lantern": (700, 716, 104),
        "trees": {"oak": (788, 592, 420), "willow": (258, 640, 470), "birch": (988, 604, 452),
                  "pine": (508, 594, 452), "cherry": (1140, 622, 356), "wisteria": (1304, 712, 384)},
        "signs": {"oak": (872, 440), "willow": (352, 516), "birch": (1040, 424), "pine": (520, 392), "cherry": (1152, 508), "wisteria": (1300, 556)},
        "leaf": 34,
    },
    "phone": {
        "size": (390, 844), "k": 2.1, "ground_k": 1.9,
        "world": (0.72, -338, 18), "ground": (-200, 600), "focus": (0, 215, 390, 652),
        "fire": (280, 642), "reach": 165,
        "campfire": (280, 646, 94), "taper": (162, 646, 146), "lantern": (200, 646, 74),
        "trees": {"oak": (186, 530, 218), "willow": (40, 590, 236), "birch": (262, 512, 288),
                  "pine": (62, 486, 262), "cherry": (358, 604, 190), "wisteria": (344, 520, 226)},
        "signs": {"oak": (190, 446), "willow": (50, 520), "birch": (262, 338), "pine": (66, 350), "cherry": (344, 536), "wisteria": (330, 416)},
        "leaf": 23,
    },
}

KINDS = list(TREES)

# Cottage windows as (middle x, middle y, w, h) in scene units, in the order people move back in. On a phone fewer
# cottages are in view, so two of them are far lights down the valley.
WINDOWS = {
    "wide": [(134.5, 167.5, 12, 17), (1194, 246, 8, 11), (75.6, 391, 17, 22), (1310, 199, 10, 12), (1390, 283.5, 14, 17), (107, 181, 6, 9)],
    "phone": [(143.5, 324, 7, 10), (-4.5, 285, 10, 14), (58.5, 381, 7, 9), (179, 326, 2.6, 3.4), (30.5, 374, 7, 8), (196, 319, 2.2, 3)],
}
CHIMNEYS = {"wide": [(94, 82), (1172, 208), (16, 296)], "phone": [(120, 290)]}


def ramp(a: float, b: float, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


LUM = np.array([0.3, 0.59, 0.11], np.float32)


def moonlit(rgb: np.ndarray) -> np.ndarray:
    grey = (rgb @ LUM)[..., None] * 0.5 + rgb * 0.5
    return grey * np.array([0.30, 0.335, 0.52]) + np.array([9, 11, 30])


def firelit(rgb: np.ndarray) -> np.ndarray:
    return np.clip(rgb * np.array([1.10, 0.96, 0.74]) + np.array([10, 4, 0]), 0, 255)


def straight(layer: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    a = layer[..., 3] / 255
    return layer[..., :3] / np.maximum(a, 1e-3)[..., None], a


def relight(layer, origin, k, fire, reach, middle, rim_width=1.3, rim_strength=0.62, dim=None) -> np.ndarray:
    """Light one picture by the fire, in inked steps: warm where it faces the flame, cool night where it does not.

    `origin` is where the picture's top left corner stands in the scene, `k` its pixels to a unit, and `middle` the
    (x, half width, y) of the whole thing it belongs to, so every piece of a tree agrees which side is lit.
    """
    rgb, al = straight(layer)
    h, w = al.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    x, y = origin[0] + xx / k, origin[1] + yy / k
    dx, dy = fire[0] - x, fire[1] - reach * 0.08 - y
    d = np.hypot(dx, dy) + 1e-6
    fall = 1 / (1 + (d / reach) ** 2.2)
    # Rounded form: the outline says which way each edge faces.
    soft = nd.gaussian_filter(al, middle[1] * k * 0.11)
    gy, gx = np.gradient(soft)
    m = np.hypot(gx, gy) + 1e-6
    facing = (-gx / m * dx - gy / m * dy) / d * np.clip(m / m.max() * 2.2, 0, 1)
    lum = rgb @ LUM / 255
    s = middle[1] * k * 0.06
    detail = lum - nd.gaussian_filter(lum * al, s) / (nd.gaussian_filter(al, s) + 1e-3)
    away = fire[0] - middle[0]
    side = np.clip((x - middle[0]) * np.sign(away) / middle[1], -1, 1) * min(1, abs(away) / (reach * 0.5))
    v = fall * (0.78 + 0.5 * facing + 0.34 * side) + detail * 0.42 * fall
    if dim is not None:
        v = v * dim
    steps = 0.30 * ramp(0.13, 0.19, v) + 0.34 * ramp(0.30, 0.36, v) + 0.30 * ramp(0.52, 0.58, v)
    lit = np.clip(steps * 0.72 + np.clip(v, 0, 1) * 0.34, 0, 1)[..., None]
    ux, uy = away, fire[1] - middle[2]
    q = np.hypot(ux, uy) + 1e-6
    ux, uy, r = ux / q, uy / q, rim_width * k
    rim = np.clip(al - nd.shift(al, (-uy * r, -ux * r), order=1), 0, 1) * ramp(0.08, 0.45, fall) * rim_strength
    moon = np.clip(al - nd.shift(al, (0.8 * k, ux * 0.8 * k), order=1), 0, 1) * 0.35 * (1 - ramp(0.1, 0.5, fall))
    out = moonlit(rgb) * (1 - lit) + firelit(rgb) * lit
    if dim is not None:
        out = out * (0.45 + 0.55 * dim[..., None])
    out = out * (1 - rim[..., None]) + np.array([255, 184, 96]) * rim[..., None]
    out = out * (1 - moon[..., None]) + np.array([128, 140, 205]) * moon[..., None]
    return np.dstack([np.clip(out, 0, 255), al * 255])


def save(arr: np.ndarray, name: str, origin, k: float, quality: int = 84) -> dict:
    """Crop to what is drawn, write it, and say where it goes, in scene units."""
    im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    box = im.getchannel("A").point(lambda v: 255 if v > 3 else 0).getbbox()
    im = im.crop(box)
    im.save(os.path.join(OUT, name + ".webp"), "WEBP", quality=quality, method=6, alpha_quality=88)
    return {"src": name, "x": round(origin[0] + box[0] / k, 1), "y": round(origin[1] + box[1] / k, 1),
            "w": round(im.width / k, 1), "h": round(im.height / k, 1)}


def ground_shadow(alpha: np.ndarray, k: float, origin, foot, half: float, fire, slope: float, contact: float):
    """The shape thrown on the grass, away from the fire, and the dark where roots or cloth meet the ground."""
    q = 1.0  # shadows are soft, so one pixel to a unit is plenty
    im = Image.fromarray((alpha * 255).astype(np.uint8)).resize((round(alpha.shape[1] * q / k), round(alpha.shape[0] * q / k)))
    height = foot[1] - origin[1]
    pad = height * 1.1
    x0, y0 = foot[0] - half - pad, foot[1] - pad * 0.6
    w, h = round(2 * (half + pad)), round(pad * 1.3)
    dx, dy = foot[0] - fire[0], foot[1] - fire[1]
    n = np.hypot(dx, dy * 2) + 1e-6
    sx, sy = dx / n * height * slope, dy * 2 / n * height * slope * 0.42
    if abs(sy) < height * 0.13:
        sy = height * 0.13 * (1 if dy >= -30 else -1)
    fx, fy = foot[0] - x0, foot[1] - y0
    m = (1, -sx / sy, foot[0] - origin[0] - fx + fy * sx / sy, 0, -height / sy, height + fy * height / sy)
    thrown = np.asarray(im.transform((w, h), Image.AFFINE, m, Image.BILINEAR)) / 255.0
    yy, xx = np.mgrid[0:h, 0:w]
    thrown = thrown * 0.66 * (1 - 0.75 * np.clip((yy - fy) / sy, 0, 1))
    ring = np.hypot((xx - fx) / (half * 0.98), (yy - fy + contact) / (contact * 1.9))
    dark = nd.gaussian_filter(np.maximum(thrown, 0.72 * (1 - ramp(0.45, 1.1, ring))), 1.3)
    return np.dstack([np.full((h, w), 7), np.full((h, w), 8), np.full((h, w), 24), dark * 255]), (x0, y0)


def tufts(wood: np.ndarray, can: Canvas, rng: np.random.Generator, size: float) -> np.ndarray:
    """Blades of grass standing in front of the roots, so the tree grows out of the ground instead of lying on it."""
    al = wood[..., 3] > 120
    rows = np.where(al.any(0), al.shape[0] - 1 - np.argmax(al[::-1], 0), -1)
    floor = rows.max()
    xs = np.nonzero(rows > floor - 0.17 * al.shape[0])[0]
    im = Image.new("RGBA", (can.w * 2, can.h * 2))
    pen = ImageDraw.Draw(im)
    spread = np.linspace(xs.min(), xs.max(), 11) + rng.uniform(-1, 1, 11) * (xs.max() - xs.min()) / 22
    for n, cx in enumerate(spread):
        cx = float(np.clip(cx, xs.min(), xs.max()))
        base = rows[int(cx)] if rows[int(cx)] > 0 else floor
        base = min(base + size * 0.12, can.h - 3)
        tone = [(128, 118, 42), (176, 138, 46), (98, 100, 40)][n % 3]
        big = rng.uniform(0.6, 1.25)
        for _ in range(int(rng.integers(3, 8))):
            x = cx + rng.uniform(-0.75, 0.75) * size
            tall, lean, wide = size * big * rng.uniform(0.45, 1.3), rng.uniform(-0.55, 0.55) * size, size * 0.11
            pts = [(x - wide, base), (x + lean * 0.35 - wide * 0.6, base - tall * 0.55), (x + lean, base - tall),
                   (x + lean * 0.35 + wide * 0.7, base - tall * 0.5), (x + wide, base)]
            pts = [(px * 2, py * 2) for px, py in pts]
            pen.polygon(pts, fill=(*tone, 255))
            pen.line(pts, fill=(40, 30, 20, 255), width=max(2, round(size * 0.07)), joint="curve")
    return over(wood, premultiplied(im.resize((can.w, can.h), Image.LANCZOS)))


def bake_tree(kind: str, pieces, name: str, plan: dict) -> tuple[dict, dict]:
    """One tree in its own place: a still picture of wood and deep foliage, three crowns that move, and its shadow."""
    x, y, tall = plan["trees"][kind]
    box = tree_box(kind, pieces)
    unit = tall / (box[3] - 30 - box[1])  # scene units to a trunk pixel
    k = plan["k"]
    can, layers = grow(kind, pieces, unit * k)
    foot = (pieces[0].width / 2, pieces[0].height - 24)
    origin = (x + (can.x0 - foot[0]) * unit, y + (can.y0 - foot[1]) * unit)
    spec = TREES[kind]

    def at(px, py):
        return round(x + (px - foot[0]) * unit, 1), round(y + (py - foot[1]) * unit, 1)

    crowns = np.max([layers[f"g{i}"][..., 3] for i in range(3)], axis=0) / 255
    whole = np.maximum(np.maximum(crowns, layers["wood"][..., 3] / 255), layers["back"][..., 3] / 255)
    half = (box[2] - box[0]) * unit / 2
    middle = (origin[0] + half, half, y - tall * 0.5)
    lighting = dict(origin=origin, k=k, fire=plan["fire"], reach=plan["reach"] * 1.3, middle=middle)

    # The crowns throw a hard shadow on the wood and the foliage behind them, away from the fire.
    push = np.sign(x - plan["fire"][0]) * 5 * k * tall / 420
    cast = nd.shift(crowns, (9 * k * tall / 420, push), order=1)
    shade = 1 - 0.55 * ramp(0.3, 0.7, nd.gaussian_filter(cast, 1.2 * k))
    behind = layers["back"].copy()
    behind[..., :3] *= 0.62
    wood = tufts(layers["wood"], can, np.random.default_rng(KINDS.index(kind) + 3), 15 * k * (tall / 420) ** 0.8)
    still = relight(over(behind, wood), dim=shade, **lighting)

    entry = {"x": x, "y": y, "h": tall, "still": save(still, f"{name}-{kind}", origin, k)}
    entry["crowns"] = []
    for i, group in enumerate(spec["groups"]):
        part = save(relight(layers[f"g{i}"], **lighting), f"{name}-{kind}-{i}", origin, k)
        px, py = at(*group["pivot"])
        entry["crowns"].append({**part, "px": px, "py": py})

    entry["sign"] = dict(zip("xy", plan["signs"][kind]))

    dark, corner = ground_shadow(whole, k, origin, (x, y), pieces[0].width * unit * 0.5, plan["fire"], 0.62, tall * 0.045)
    entry["shadow"] = save(dark, f"{name}-{kind}-shadow", corner, 1.0, 70)
    masks = [layers[f"g{i}"][..., 3] > 127 for i in range(3)]
    return entry, {"y": y, "whole": whole > 0.5, "crowns": masks, "origin": origin, "k": k,
                   "wanted": [(*at(px, py), group) for px, py, group in spec["leaves"]]}


def hang_leaves(trees: dict, shapes: dict, plan: dict, blocked: list, most: int = 7) -> None:
    """Find each tree places where a leaf hangs from its foliage and can be seen and counted with all six trees standing."""
    r = plan["leaf"] / 2
    left, _, right, _ = plan["focus"]

    def solid(mask, shape, x, y):
        col, row = round((x - shape["origin"][0]) * shape["k"]), round((y - shape["origin"][1]) * shape["k"])
        return 0 <= row < mask.shape[0] and 0 <= col < mask.shape[1] and bool(mask[row, col])

    for kind, shape in shapes.items():
        nearer = [s for s in shapes.values() if s["y"] > shape["y"]]
        # The chosen places first, then every hanging edge of its crowns, lowest edges first and spread along them.
        wanted = list(shape["wanted"])
        step = plan["leaf"] * 0.5
        edges = []
        for group, mask in enumerate(shape["crowns"]):
            k, (ox, oy) = shape["k"], shape["origin"]
            for n, col in enumerate(range(0, mask.shape[1], max(1, round(step * k)))):
                ends = np.nonzero(np.diff(mask[:, col].astype(np.int8)) < 0)[0]
                for depth, row in enumerate(ends[::-1]):
                    edges.append((depth, (n * 7) % 11, group, (ox + col / k, oy + row / k + 2, group)))
        wanted += [e[3] for e in sorted(edges, key=lambda e: e[:3])]
        places = []
        for x, y, group in wanted:
            top = y
            while y > shape["origin"][1] and not solid(shape["whole"], shape, x, y):
                y -= 1
            if top - y > 4 * r or y <= shape["origin"][1]:
                continue
            y -= r * 0.35  # the stalk starts inside the foliage
            cy = y + r * 1.2
            around = [(x + dx * r * 0.8, cy + dy * r * 0.8) for dx, dy in ((0, 0), (-1, 0), (1, 0), (0, 1), (0, -1))]
            if x < left + r * 1.6 or x > right - r * 1.6:
                continue
            if any(solid(s["whole"], s, *p) for s in nearer for p in around):
                continue
            if any(solid(m, shape, *p) for m in shape["crowns"][group + 1 :] for p in around):
                continue
            if any(x0 - r < x < x1 + r and y0 - r < cy < y1 + r for x0, y0, x1, y1 in blocked):
                continue
            if any(np.hypot(x - q["x"], y - q["y"]) < 2.5 * r for t in trees.values() for q in t.get("leaves", places)):
                continue
            if any(np.hypot(x - q["x"], y - q["y"]) < 2.3 * r for q in places):
                continue
            places.append({"x": round(x, 1), "y": round(y, 1), "crown": group})
            if len(places) == most:
                break
        trees[kind]["leaves"] = places


def bake_thing(im: Image.Image, spot, plan, name: str, rim=2.0, strength=0.9, bright=1.0) -> tuple[dict, np.ndarray, tuple]:
    """A single cut-out standing at (x, y of its foot, height)."""
    x, y, tall = spot
    k = min(plan["k"] * 1.15, im.height / tall)
    w, h = round(im.width * tall / im.height * k), round(tall * k)
    layer = premultiplied(im.resize((w, h), Image.LANCZOS))
    origin = (x - w / k / 2, y - tall)
    lit = relight(layer, origin, k, plan["fire"], plan["reach"] * 1.18, (x, w / k / 2, y - tall / 2),
                  rim * plan["reach"] / 300, strength)
    lit[..., :3] *= bright
    im = Image.fromarray(np.clip(lit, 0, 255).astype(np.uint8))
    im.save(os.path.join(OUT, name + ".webp"), "WEBP", quality=86, method=6)
    return {"src": name, "x": round(origin[0], 1), "y": round(origin[1], 1), "w": round(w / k, 1), "h": tall}, layer[..., 3] / 255, (origin, k)


def bake_ground(name: str, plan: dict) -> dict:
    """The painted valley twice: by moonlight, and by the fire. The app lets the second show as far as the light reaches."""
    day = Image.open(os.path.join(CAMP, "bg-valley.png")).convert("RGB")
    arr = np.asarray(day).astype(np.int16)
    pale = np.abs(arr - np.array([252, 231, 203])).max(-1) < 26
    lab, _ = nd.label(pale)
    solid = Image.fromarray(((1 - nd.gaussian_filter(np.isin(lab, [lab[8, 1260]]).astype(np.float32), 1.0)) * 255).astype(np.uint8))
    s, ox, oy = plan["world"]
    s *= 1920 / day.width
    x0, x1 = plan["ground"]
    k = plan["ground_k"]
    bottom = oy + day.height * s
    size = (round((x1 - x0) * k), round((bottom - oy) * k))

    def view(im):
        return im.transform(size, Image.AFFINE, (1 / s / k, 0, (x0 - ox) / s, 0, 1 / s / k, 0), Image.BICUBIC)

    g, al = np.asarray(view(day)).astype(np.float32), ramp(0.35, 0.95, np.asarray(view(solid)) / 255.0)
    yy, xx = np.mgrid[0:size[1], 0:size[0]] / k
    xx, yy = xx + x0, yy + oy
    fx, fy = plan["fire"]
    reach = plan["reach"] * 1.25
    horizon = 600 * plan["world"][0] + oy
    lum = g @ LUM / 255
    detail = lum - nd.gaussian_filter(lum, 14 * k)
    dist = np.hypot((xx - fx) / (reach * 1.42), np.where(yy > fy, (yy - fy) / (reach * 0.62), (yy - fy) / (reach * 0.78)))
    v = 1 / (1 + dist**2.3) + detail * 0.34 / (1 + dist)
    v = v * np.where(yy < horizon, 0.35 + 0.65 * np.exp(-(horizon - yy) / (reach * 0.55)), 1)
    lit = 0.26 * ramp(0.16, 0.21, v) + 0.26 * ramp(0.33, 0.38, v) + 0.24 * ramp(0.55, 0.6, v)
    lit = np.clip(lit * 0.72 + np.clip(v, 0, 1) * 0.42, 0, 1) * ramp(0.06, 0.16, v)
    edge = 1 - ramp(bottom - (60 if name == "phone" else 44), bottom - 4, yy)  # it sinks into the dark, so there is no edge to see
    x = g / 255
    tone = x @ LUM
    night = np.stack([0.035 + 0.16 * tone, 0.045 + 0.19 * tone, 0.11 + 0.33 * tone], -1) * 0.85 + x * 0.045
    a = save(np.dstack([night * 255, al * edge * 255]), f"{name}-night", (x0, oy), k, 80)
    b = save(np.dstack([firelit(g), al * edge * lit * 255]), f"{name}-lit", (x0, oy), k, 74)
    return {"night": a, "lit": b, "horizon": round(horizon, 1)}


def bake_leaf(im: Image.Image, name: str) -> None:
    """A task's leaf: pale gold, bright in its own light, with a dark edge so it reads against any crown."""
    size, pad = 84, 30
    im = im.crop(im.getchannel("A").getbbox())
    im = im.resize((round(im.width * size / im.height), size), Image.LANCZOS).rotate(180)
    can = Image.new("RGBA", (im.width + 2 * pad, size + 2 * pad))
    can.paste(im, (pad, pad))
    rgb, al = straight(premultiplied(can))
    lum = rgb @ LUM / 255
    low, high = np.percentile(lum[al > 0.9], [8, 60])  # the drawn leaves are different colours; all of these are gold
    tone = ramp(low, high, lum)[..., None]
    gold = np.array([92, 44, 14]) * (1 - tone) + np.array([255, 226, 128]) * tone
    solid = nd.gaussian_filter(al, 0.6)
    ring = np.clip(nd.gaussian_filter(nd.grey_dilation(al, size=(3, 3)), 0.8), 0, 1)
    glow = np.clip(nd.gaussian_filter(nd.grey_dilation(al, size=(9, 9)), 10) * 0.8, 0, 1)
    out = np.dstack([np.full(al.shape, c) for c in (255.0, 184.0, 74.0)] + [glow * 255])
    out[..., :3] *= glow[..., None]
    for colour, a in ((np.array([46, 22, 12.0]) * np.ones((*al.shape, 3)), ring), (gold, solid)):
        out = over(out, np.dstack([colour * a[..., None], a * 255]))
    rgb, a = straight(out)
    Image.fromarray(np.clip(np.dstack([rgb, a * 255]), 0, 255).astype(np.uint8)).save(
        os.path.join(OUT, name + ".webp"), "WEBP", quality=90, method=6)


def crop(im: Image.Image) -> Image.Image:
    return im.crop(im.getchannel("A").getbbox())


def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    for old in os.listdir(OUT):
        if old.endswith(".webp"):
            os.remove(os.path.join(OUT, old))
    data: dict = {"windows": WINDOWS, "chimneys": CHIMNEYS, "layouts": {}}
    trees = {kind: tree_pieces(kind) for kind in KINDS}

    # His poses are swapped in place, so all of them are cut to the first one's box.
    resting = clean(os.path.join(STAGE1, "taper-sitting.png"))
    left, top, right, bottom = resting.getchannel("A").getbbox()
    box = (max(left - 4, 0), max(top - 4, 0), min(right + 4, resting.width), min(bottom + 4, resting.height))
    poses = {p: clean(os.path.join(STAGE1, f"taper-{f}.png")).crop(box)
             for p, f in (("resting", "sitting"), ("sipping", "sipping"), ("speaking", "speaking"))}
    campfire = crop(clean(os.path.join(STAGE1, "campfire.png")))
    lantern = crop(clean(os.path.join(STAGE1, "lantern-unlit.png")))

    for name, plan in LAYOUTS.items():
        out = {"size": plan["size"], "ground": [*plan["ground"], plan["size"][1] + (56 if name == "wide" else 0)], "focus": plan["focus"],
               "fire": plan["fire"], "reach": plan["reach"], "world": plan["world"], **bake_ground(name, plan)}
        baked = {kind: bake_tree(kind, trees[kind], name, plan) for kind in KINDS}
        out["trees"] = {kind: tree for kind, (tree, _) in baked.items()}
        out["leaf"] = plan["leaf"]
        # A name board is about four letters high and nine wide; his head and staff must stay clear too.
        letter = 21 if name == "wide" else 16
        boards = [(x - letter * 2.6, y, x + letter * 2.6, y + letter * 2.2) for x, y in plan["signs"].values()]
        tx, ty, th = plan["taper"]
        hang_leaves(out["trees"], {kind: shape for kind, (_, shape) in baked.items()}, plan,
                    [*boards, (tx - th * 0.5, ty - th, tx + th * 0.3, ty)])
        out["taper"] = {}
        for pose, im in poses.items():
            out["taper"][pose], alpha, (origin, k) = bake_thing(im, plan["taper"], plan, f"{name}-taper-{pose}")
            if pose == "resting":
                x, y, tall = plan["taper"]
                dark, corner = ground_shadow(alpha, k, origin, (x, y - 3), tall * 0.62, plan["fire"], 0.8, tall * 0.05)
                out["taperShadow"] = save(dark, f"{name}-taper-shadow", corner, 1.0, 70)
        out["campfire"], _, _ = bake_thing(campfire, plan["campfire"], plan, f"{name}-campfire", strength=0.5)
        # Nobody has lit it yet, so the lantern has only the moon on it, but enough to be found.
        far = {**plan, "fire": (plan["fire"][0], -4000)}
        out["lantern"], _, _ = bake_thing(lantern, plan["lantern"], far, f"{name}-lantern", bright=1.6)
        data["layouts"][name] = out
        print(name, "done")

    # Dark plants right in front of us, with only an edge of firelight.
    plants = sorted(cut_sheet(os.path.join(CAMP, "foreground.png"), 5, 2), key=lambda p: p[0][1].start)
    for (_, im), plant in zip(plants, ("fern", "grass", "rocks", "curl", "bush")):
        if plant == "rocks":
            continue
        im = crop(im)
        rgb, al = straight(premultiplied(im.resize((im.width * 3 // 2, im.height * 3 // 2), Image.LANCZOS)))
        rim = np.clip(al - nd.shift(al, (3, 0), order=1), 0, 1)[..., None] * 0.62
        dark = moonlit(rgb) * 0.55 * (1 - rim) + np.array([214, 132, 72]) * rim
        im = Image.fromarray(np.dstack([dark, al * 255]).clip(0, 255).astype(np.uint8))
        im.save(os.path.join(OUT, f"near-{plant}.webp"), "WEBP", quality=84, method=6)
        data.setdefault("near", {})[plant] = {"w": im.width, "h": im.height}

    leaves = sorted(cut_sheet(os.path.join(STAGE1, "leaves-sheet.png"), 6, 2), key=lambda p: (p[0][0].start // 80, p[0][1].start))
    for i in range(3):
        bake_leaf(leaves[i][1], f"leaf-{i}")

    with open(DATA, "w") as f:
        json.dump(data, f, indent=1)
        f.write("\n")
    for name in LAYOUTS:
        shared = [n for n in os.listdir(OUT) if n.startswith((name, "near", "leaf"))]
        print(name, round(sum(os.path.getsize(os.path.join(OUT, n)) for n in shared) / 1e6, 2), "MB in", len(shared), "pictures")


if __name__ == "__main__":
    main()
