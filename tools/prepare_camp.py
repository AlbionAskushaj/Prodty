"""Build the painted camp: cut the paintings apart, size them for the app, and write down where everything stands.

Reads assets/art/camp/painted. Writes app/public/art/camp/*.webp and app/src/data/camp.json.
The pieces are painted in plain moonlight, so one picture serves both layouts and any place: the app adds the
firelight, the mist and the dark. Everything is placed in scene units, 1440 x 900 wide and 390 x 844 on a phone.

Run from anywhere:  python3 tools/prepare_camp.py   (needs Pillow, numpy and scipy)
"""

import json
import os

import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
ART = os.path.join(ROOT, "assets/art/camp/painted")
OUT = os.path.join(ROOT, "app/public/art/camp")
DATA = os.path.join(ROOT, "app/src/data/camp.json")

# For each place: "bend", the height at which its crown begins, as a share of the picture (below it stands still);
# "sign", where its name hangs; and "slim", for the tall ones, which are drawn a little narrower than their slot.
PLACES = {
    "stag": {"bend": 0.71, "sign": 0.64},
    "turtle": {"bend": 0.6, "sign": 0.7},
    "library": {"bend": 0.58, "sign": 0.67, "slim": True},
    "waterfall": {"bend": 0.52, "sign": 0.67, "slim": True},
    "harbour": {"bend": 0.68, "sign": 0.67, "slim": True},
    "song": {"bend": 0.66, "sign": 0.7},
}

SHEETS = {
    "animals1": (2, ["owl", "badger", "deer", "heron", "fox", "frog", "hedgehog", "rabbit"], 236),
    "animals2": (2, ["mouse", "raccoon", "mole", "squirrel", "otter", "bear", "magpie", "goose"], 200),
    "near": (1, ["near-fern", "near-star", "near-mushroom", "near-broad", "near-grass"], 420),
    "bits": (1, ["flame-0", "flame-1", "flame-2", "flame-small", "leaf", "blossom"], 160),
}
# Painted, and not used in the camp yet.
UNUSED = {"near-star", "near-mushroom", "near-grass"}
# Where their eyes are when one opens them for a moment: [x, y, width], as shares of the picture.
EYES = {
    "owl": [[0.49, 0.175, 0.07], [0.69, 0.18, 0.06]], "badger": [[0.59, 0.245, 0.05]], "deer": [[0.36, 0.265, 0.045]],
    "heron": [[0.53, 0.07, 0.05]], "fox": [], "frog": [[0.52, 0.115, 0.05]], "hedgehog": [[0.84, 0.64, 0.045]],
    "rabbit": [[0.76, 0.245, 0.06]], "mouse": [[0.52, 0.145, 0.05]], "raccoon": [[0.545, 0.22, 0.05]],
    "mole": [[0.55, 0.135, 0.05]], "squirrel": [[0.675, 0.22, 0.05]], "otter": [[0.46, 0.095, 0.05]],
    "bear": [[0.45, 0.4, 0.055]], "magpie": [[0.63, 0.07, 0.045]], "goose": [[0.56, 0.06, 0.045]],
}

# Slots are [middle, foot, width, mist], in planting order: the first tree gets the best one. On a phone, one or two trees
# stand nearer. Animals are [middle, foot, width, mirrored].
LAYOUTS = {
    "wide": {
        "size": [1440, 900], "valley": [1592, 900, -76, 0], "pixels": 2200,
        "ground": [-76, 1516, 900], "focus": [0, 150, 1440, 736], "horizon": 330,
        "fire": [722, 724, 118], "reach": [440, 170], "taper": [222, 730, 440], "leaf": 21, "sign": 20,
        "slots": [[976, 624, 380, 0], [186, 588, 356, 0.05], [1196, 546, 300, 0.12], [566, 532, 238, 0.17], [752, 506, 186, 0.24], [1330, 636, 212, 0.03]],
        "animals": {
            "fox": [826, 750, 94, 0], "deer": [962, 728, 120, 1], "heron": [1262, 730, 54, 1], "frog": [1092, 768, 54, 0],
            "owl": [806, 660, 54, 0], "goose": [880, 660, 56, 0], "mole": [1046, 684, 54, 1], "badger": [1160, 692, 66, 1],
            "bear": [1390, 694, 52, 1], "otter": [1330, 752, 52, 1], "magpie": [1210, 578, 40, 0], "squirrel": [664, 588, 40, 0],
            "mouse": [120, 702, 48, 0], "raccoon": [182, 690, 58, 0], "rabbit": [54, 660, 42, 0], "hedgehog": [388, 780, 56, 0],
        },
        "near": [["fern", -84, 290, 70, 0], ["broad", 1300, 210, 70, 0]],
        # One hut stands clear of six trees. The rest are windows of huts too far off to make out, in the gaps between.
        "windows": [[29, 338, 5, 6], [390, 358, 4, 5], [1368, 366, 4, 5], [452, 392, 4, 5], [1422, 398, 4, 5], [364, 408, 4, 5]],
        "chimneys": [[37, 326]],
    },
    "phone": {
        "size": [390, 844], "valley": [477, 844, -44, 0], "pixels": 1240,
        "ground": [-44, 433, 844], "focus": [0, 150, 390, 690], "horizon": 338,
        "fire": [296, 664, 72], "reach": [185, 105], "taper": [4, 664, 224], "leaf": 15, "sign": 15,
        "slots": [[276, 528, 196, 0], [84, 506, 164, 0.03], [344, 428, 124, 0.12], [176, 412, 112, 0.16], [62, 392, 108, 0.2], [254, 384, 94, 0.22]],
        "few": [[258, 526, 240, 0], [86, 498, 178, 0.05]],
        "animals": {
            "fox": [354, 668, 48, 0], "deer": [348, 606, 62, 1], "heron": [18, 704, 28, 0], "frog": [60, 710, 30, 0],
            "owl": [210, 570, 28, 0], "mole": [248, 588, 32, 0], "badger": [292, 566, 34, 0], "bear": [374, 556, 26, 1],
            "magpie": [74, 524, 24, 0], "raccoon": [104, 704, 34, 0], "goose": [148, 694, 32, 0], "mouse": [186, 708, 28, 0],
            "hedgehog": [226, 695, 34, 0], "rabbit": [270, 694, 26, 1], "otter": [312, 694, 28, 1], "squirrel": [350, 712, 28, 1],
        },
        "near": [["fern", -56, 150, 70, 0], ["broad", 300, 130, 76, 0]],
        "windows": [[5, 393, 5, 7], [6, 354, 3, 4], [174, 420, 3, 4], [383, 438, 3, 4], [193, 448, 3, 4], [156, 458, 3, 4]],
        "chimneys": [[10, 381]],
    },
}


def clean(name: str) -> Image.Image:
    a = np.array(Image.open(os.path.join(ART, name + ".webp")).convert("RGBA"))
    a[..., 3][a[..., 3] >= 240] = 255
    a[..., 3][a[..., 3] <= 8] = 0
    return Image.fromarray(a)


def edges(im: Image.Image):
    return im.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox()


def save(im: Image.Image, name: str, height: int, quality: int = 84) -> float:
    """Trim it, size it, save it. Gives back its height for a width of one."""
    im = im.crop(edges(im))
    if im.height > height:
        im = im.resize((round(im.width * height / im.height), height), Image.LANCZOS)
    im.save(os.path.join(OUT, name + ".webp"), "WEBP", quality=quality, method=6, alpha_quality=90)
    return round(im.height / im.width, 4)


def cut(sheet: str, rows: int, names: list[str], step: int = 4) -> dict[str, Image.Image]:
    """The pieces of a sheet, named along each row in turn."""
    a = np.array(clean(sheet))
    lab, n = nd.label(nd.binary_dilation(a[::step, ::step, 3] > 40, iterations=4))
    size = nd.sum(lab > 0, lab, range(1, n + 1))
    box = nd.find_objects(lab)
    found = []
    for i in np.argsort(-size)[: len(names)]:
        ys, xs = (slice(b.start * step, b.stop * step) for b in box[i])
        piece = a[ys, xs].copy()
        own = np.kron(lab[box[i]] == i + 1, np.ones((step, step), bool))[: piece.shape[0], : piece.shape[1]]
        piece[..., 3][~own] = 0
        found.append((int((ys.start + ys.stop) / 2 / a.shape[0] * rows), xs.start, Image.fromarray(piece)))
    found.sort(key=lambda f: f[:2])
    return dict(zip(names, (f[2] for f in found)))


def leaf_places(im: Image.Image) -> list[list[float]]:
    """Nine places among the leaves of its crown, well apart, always the same ones."""
    im = im.crop(edges(im))
    im = im.resize((round(im.width * 900 / im.height), 900), Image.LANCZOS)
    solid = nd.uniform_filter((np.array(im)[..., 3] > 200).astype(float), 41) > 0.8
    h, w = solid.shape
    ys, xs = np.nonzero(solid[: int(h * 0.52)])
    places: list[list[float]] = []
    for i in np.random.default_rng(4).permutation(len(ys)):
        x, y = xs[i] / w, ys[i] / h
        if y > 0.39:  # A small tree on a phone carries its name from half way down.
            continue
        if all((x - p[0]) ** 2 * (w / h) ** 2 + (y - p[1]) ** 2 > 0.017 for p in places):
            places.append([round(float(x), 3), round(float(y), 3)])
        if len(places) == 9:
            break
    return places


def poses() -> float:
    """His three poses. Only his arms change: the rest of each picture is the resting one, so nothing else flickers."""
    rest = clean("resting")
    box = edges(rest)
    base = np.asarray(rest.crop(box)).astype(np.float32)
    h, w = base.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    near_him = (xx > 0.1 * w) & (xx < 0.76 * w) & (yy > 0.24 * h) & (yy < 0.8 * h)
    for name in ("resting", "speaking", "sipping"):
        im = np.asarray(clean(name).crop(box)).astype(np.float32)
        gap = nd.gaussian_filter(np.abs(im - base).max(-1), 5)
        moved = nd.binary_opening((gap > 26) & near_him, iterations=4)
        lab, n = nd.label(nd.binary_dilation(moved, iterations=14))
        if n:
            big = nd.sum(moved, lab, range(1, n + 1))
            moved = np.isin(lab, 1 + np.nonzero(big > 0.004 * w * h)[0])
        t = nd.gaussian_filter(moved.astype(np.float32), 5)[..., None] if name != "resting" else 0.0
        out = Image.fromarray((base * (1 - t) + im * t).round().astype(np.uint8))
        out.resize((880, round(880 * h / w)), Image.LANCZOS).save(
            os.path.join(OUT, f"taper-{name}.webp"), "WEBP", quality=80, method=6, alpha_quality=90)
    return round(h / w, 4)


def valley(name: str, pixels: int) -> None:
    """The ground at night, and the same ground as the fire lights it, to be laid over it as far as the light reaches."""
    im = Image.open(os.path.join(ART, f"valley-{name}.webp")).convert("RGB")
    im = im.resize((pixels, round(pixels * im.height / im.width)), Image.LANCZOS)
    im.save(os.path.join(OUT, f"valley-{name}.webp"), "WEBP", quality=82, method=6)
    g = np.asarray(im).astype(np.float32) / 255
    lum = g @ np.array([0.3, 0.59, 0.11], np.float32)
    v = np.clip(lum * 2.5 + (lum - nd.gaussian_filter(lum, 24 * pixels / 2688)) * 1.6 + 0.10, 0, 1.15)[..., None]
    lit = v * np.array([0.9, 0.72, 0.36], np.float32) + np.clip(g * 1.5, 0, 1) * np.array([0.3, 0.2, 0.2], np.float32)
    out = Image.fromarray((np.clip(lit, 0, 1) * 255).astype(np.uint8))
    out = out.resize((round(pixels * 0.72), round(pixels * 0.72 * im.height / im.width)), Image.LANCZOS)
    out.save(os.path.join(OUT, f"lit-{name}.webp"), "WEBP", quality=74, method=6)


def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    for old in os.listdir(OUT):
        if old.endswith(".webp"):
            os.remove(os.path.join(OUT, old))
    data: dict = {"places": {}, "animals": {}, "near": {}, "bits": {}}
    for name, plan in PLACES.items():
        im = clean(name)
        data["places"][name] = {"ratio": save(im, f"tree-{name}", 660, 74), **plan, "leaves": leaf_places(im)}
    for sheet, (rows, names, height) in SHEETS.items():
        for name, im in cut(sheet, rows, names).items():
            if name in UNUSED:
                continue
            if sheet == "near":  # right in front of us and away from the light
                im = Image.merge("RGBA", [c.point(lambda v: round(v * 0.62)) for c in im.split()[:3]] + [im.getchannel("A")])
            ratio = save(im, name, height, 86)
            if sheet.startswith("animals"):
                data["animals"][name] = {"ratio": ratio, "eyes": EYES[name]}
            else:
                data["near" if sheet == "near" else "bits"][name.removeprefix("near-")] = {"ratio": ratio}
    data["taper"] = {"ratio": poses(), "flame": [0.4725, 0.205]}
    data["fire"] = {"ratio": save(clean("fire"), "campfire", 400, 86)}
    for name, plan in LAYOUTS.items():
        valley(name, plan["pixels"])
    data["layouts"] = {n: {k: v for k, v in p.items() if k != "pixels"} for n, p in LAYOUTS.items()}
    with open(DATA, "w") as f:
        json.dump(data, f, indent=1)
        f.write("\n")
    sizes = {n: round(os.path.getsize(os.path.join(OUT, n)) / 1000) for n in sorted(os.listdir(OUT))}
    for name in LAYOUTS:
        other = "phone" if name == "wide" else "wide"
        print(name, sum(s for n, s in sizes.items() if other not in n), "KB")
    print(sizes)


if __name__ == "__main__":
    main()
