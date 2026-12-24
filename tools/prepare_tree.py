"""Make the web pictures of the trees.

For the Sleeping Stag, reads assets/art/tree/stag/pieces and writes app/public/art/tree/stag. The
phone's tall picture is cut to what a phone shows, the near plants and leaf
clusters are dimmed for their light, and each parchment is baked twice (blue
hour and dawn) with its light, soft shadow and candle glow, so the app never
needs a canvas.

The other five trees are painted whole (assets/art/tree/<tree>). Their phone
scene is the tall painting with its crown carried up by repeats of its own
branches. The harbour's whale and one of the library's books are cut out to move.
Takes a few minutes.

Last come the lantern you carry and, over each scene, his lamp gone dark.

Run from the repository root:  python3 tools/prepare_tree.py
"""

import os
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

SRC = "assets/art/tree/stag/pieces"
OUT = Path("app/public/art/tree/stag")

# The tall picture is drawn 477 wide, 62 off the left of a phone scene 390 wide.
PHONE_CUT = (62 / 477, (62 + 390) / 477)
# How far a baked parchment reaches past its board, as a fraction of the board's width.
PAD = 0.34
# Width the paper itself is baked at, by kind of sheet: about twice the size drawn.
PAPER = {"l": 500, "m": 320, "s": 340}
SHEETS = ["l-1", "l-2", "l-3", "m-1", "m-2", "s-1", "s-2", "s-3"]

# The other five trees. Their paintings, day and night, line up within 2 px, so
# every cut and seam is chosen once and used for both.
PAINTINGS = "assets/art/tree"
LIGHTS = (("night", "night"), ("dawn", "day"))  # what the app calls it, what the file is called
# The phone's crown is built from the 1520 wide painting, 1380 of which is the 390 units a phone shows.
CUT = 1380
OVERLAP = 460
# For each tree: the row the painting is used from at the foot; then what goes on top of it,
# bottom to top, as (from row, to row, mirrored), the last one the painting's own top; and the
# lowest row a repeat may reach, so that no house or hill turns up in the crown.
CROWNS = {
    "stag": (230, [(330, 1640, True), (330, 1640, False), (330, 1640, True), (0, 1140, False)], 1600),
    "turtle": (230, [(230, 1500, True), (330, 1450, False), (520, 1450, True), (230, 1400, False), (0, 1100, False)], 1500),
    "library": (380, [(330, 1400, True), (420, 1450, False), (520, 1450, True), (330, 1400, False), (420, 1450, True), (0, 1100, False)], 1500),
    "waterfall": (300, [(230, 1100, True), (270, 1150, False), (230, 1100, False), (270, 1150, True), (230, 1100, True), (270, 1150, False), (0, 950, False)], 1180),
    "harbour": (430, [(430, 1500, True), (430, 1400, False), (500, 1500, True), (430, 1450, False), (430, 1500, True), (0, 950, False)], 1500),
    "song": (330, [(330, 1400, True), (330, 1400, False), (330, 1400, False), (330, 1400, True), (330, 1400, True), (0, 1100, True)], 1420),
}


def load(name: str) -> Image.Image:
    return Image.open(os.path.join(SRC, name + ".webp"))


def save(im: Image.Image, name: str, quality: int = 80) -> None:
    im.save(os.path.join(OUT, name + ".webp"), "WEBP", quality=quality, alpha_quality=quality, method=6)


def scaled(im: Image.Image, width: int) -> Image.Image:
    return im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)


def cut_phone(im: Image.Image) -> Image.Image:
    return im.crop((round(PHONE_CUT[0] * im.width), 0, round(PHONE_CUT[1] * im.width), im.height))


def dimmed(im: Image.Image, by: float) -> Image.Image:
    im = im.convert("RGBA")
    out = ImageEnhance.Brightness(im.convert("RGB")).enhance(by).convert("RGBA")
    out.putalpha(im.getchannel("A"))
    return out


def scenes() -> None:
    # The stag's phone crown is built from the whole painting, framed as it is shown.
    left = round(PHONE_CUT[0] * 1520)
    cut = round(PHONE_CUT[1] * 1520) - left
    # The runes were painted over an older tall picture, whose foot is the painting itself.
    runes = [
        np.array(load(f"runes-{light}-phone").convert("RGBA").resize((1520, 5667), Image.LANCZOS).crop((0, 5667 - 2688, 1520, 5667)), np.float32)
        for light in ("night", "dawn")
    ]
    tall = crown("stag", ("night", "dawn"), left, cut, tuple(runes))
    rows = round(1778 * cut / 390)  # exactly the height the scene has
    for n, light in enumerate(("night", "dawn")):
        save(load(f"{light}-wide").convert("RGB"), f"scene-{light}-wide", 78)
        picture(tall[n][-rows:], 975, f"scene-{light}-phone", 74)
        save(load(f"runes-{light}-wide").convert("RGBA"), f"runes-{light}-wide", 72)
        glow_ = Image.fromarray(tall[2 + n][-rows:].clip(0, 255).astype(np.uint8), "RGBA")
        save(scaled(glow_, 488), f"runes-{light}-phone", 70)
    for plant in ("fern-left", "fern-right", "branch-right", "clover"):
        save(dimmed(load(f"plant-{plant}"), 0.55), f"plant-{plant}-night", 78)
        save(dimmed(load(f"plant-{plant}-dawn"), 0.86), f"plant-{plant}-dawn", 78)
    for n in (1, 2, 3):
        save(dimmed(load(f"sprig-{n}"), 0.88), f"sprig-{n}-night")
        save(load(f"sprig-{n}-dawn").convert("RGBA"), f"sprig-{n}-dawn")


def stops(t: np.ndarray, at: list[float], colours: list[tuple]) -> np.ndarray:
    """A colour ramp: for each value of t, the colour between the stops."""
    return np.stack([np.interp(t, at, [c[i] for c in colours]) for i in range(len(colours[0]))], axis=-1)


def linear(w: int, h: int, towards: tuple[float, float]) -> np.ndarray:
    """0 on the side the light comes from, 1 on the far side."""
    y, x = np.mgrid[0:h, 0:w].astype(float)
    ax, ay = towards[0] * w * 0.55, towards[1] * h * 0.55
    return np.clip(0.5 - ((x - w / 2) * ax + (y - h / 2) * ay) / (2 * (ax * ax + ay * ay)), 0, 1)


def screen(rgb: np.ndarray, over: np.ndarray) -> np.ndarray:
    a = over[..., 3:4]
    return rgb + a * (1 - rgb) * over[..., :3] / 255


def lit(rgb: np.ndarray, light: str) -> np.ndarray:
    """The mockup's light on the paper. Night is moon from the upper right and a candle within."""
    h, w = rgb.shape[:2]
    if light == "night":
        t = linear(w, h, (0.7, -0.7))
        rgb = rgb * stops(t, [0, 0.5, 1], [(255, 253, 246), (255, 244, 224), (226, 191, 146)]) / 255
        y, x = np.mgrid[0:h, 0:w].astype(float)
        r = np.clip(np.hypot(x - w / 2, y - h * 0.6) / (w * 0.6), 0, 1)
        candle = stops(r, [0, 0.5, 1], [(255, 248, 222, 0.78), (255, 238, 194, 0.36), (140, 84, 30, 0.2)])
        a = candle[..., 3:4]
        rgb = rgb * (1 - a) + candle[..., :3] / 255 * a
        moon = stops(t, [0, 0.2, 1], [(170, 214, 246, 0.2), (170, 214, 246, 0), (170, 214, 246, 0)])
        return screen(rgb, moon)
    t = linear(w, h, (1.0, 0.0))
    rgb = rgb * stops(t, [0, 0.5, 1], [(255, 250, 240), (243, 236, 226), (211, 210, 220)]) / 255
    sun = stops(t, [0, 0.35, 1], [(255, 226, 170, 0.4), (255, 220, 170, 0.08), (255, 220, 170, 0)])
    return screen(rgb, sun)


def glow(size: tuple[int, int], w: int, h: int, pad: int) -> Image.Image:
    """The soft candle light around a board at blue hour."""
    y, x = np.mgrid[0 : size[1], 0 : size[0]].astype(float)
    x, y = x - pad, y - pad
    r = np.clip(np.hypot((x - w * 0.5) / (w * 0.84), (y - h * 0.63) / (h * 0.77)), 0, 1)
    rgba = stops(r, [0, 0.58, 0.8, 1], [(255, 214, 130, 0.62), (250, 196, 104, 0.26), (240, 180, 90, 0.08), (240, 180, 90, 0)])
    rgba[..., 3] *= 255
    return Image.fromarray(rgba.round().astype(np.uint8))


def parchment(sheet: str, light: str) -> Image.Image:
    paper = scaled(load(f"parch-{sheet}").convert("RGBA"), PAPER[sheet[0]])
    w, h = paper.size
    pad = round(PAD * w)
    size = (w + 2 * pad, h + 2 * pad)

    arr = np.array(paper).astype(float)
    arr[..., :3] = np.clip(lit(arr[..., :3] / 255, light), 0, 1) * 255
    paper = Image.fromarray(arr.round().astype(np.uint8))

    # Shadow and blur are measured on a board about 180 wide.
    unit = w / 180
    dx, dy = ((-4.2, 7.1) if light == "night" else (-6, 5))
    shade = Image.new("L", size, 0)
    shade.paste(paper.getchannel("A"), (pad + round(dx * unit), pad + round(dy * unit)))
    shade = shade.filter(ImageFilter.GaussianBlur(4.5 * unit)).point(lambda a: round(a * (0.62 if light == "night" else 0.45)))
    shadow = Image.new("RGBA", size, (3, 14, 24, 0))
    shadow.putalpha(shade)

    out = glow(size, w, h, pad) if light == "night" else Image.new("RGBA", size, (0, 0, 0, 0))
    out.alpha_composite(shadow)
    out.alpha_composite(paper, (pad, pad))
    return out

def blur(a: np.ndarray, radius: float) -> np.ndarray:
    """A wide blur of a difference between two pictures, which may be below zero."""
    half = ((a + 255) / 2).astype(np.uint8)
    bands = [Image.fromarray(half[..., i]).filter(ImageFilter.GaussianBlur(radius)) for i in range(3)]
    return np.stack([np.array(b, dtype=np.float32) for b in bands], -1) * 2 - 255


def cheapest_cut(cost: np.ndarray) -> tuple[np.ndarray, float]:
    """The cheapest way across cost (rows, cols), free to climb: the row for each column, and its price."""
    h, w = cost.shape
    cols = [cost[:, x].tolist() for x in range(w)]
    total = cols[0][:]
    back = [None]
    for x in range(1, w):
        c = cols[x]
        best, came = [0.0] * h, [None] * h
        for i in range(h):
            j = min(range(max(i - 1, 0), min(i + 2, h)), key=total.__getitem__)
            best[i], came[i] = total[j] + c[i], (x - 1, j)
        # A path may also run up or down within a column, to get round a branch.
        for rows, step in ((range(1, h), -1), (range(h - 2, -1, -1), 1)):
            for i in rows:
                if best[i + step] + c[i] < best[i]:
                    best[i], came[i] = best[i + step] + c[i], (x, i + step)
        total = best
        back.append(came)
    x, i = w - 1, int(np.argmin(total))
    price = total[i] / w
    on_path = [[] for _ in range(w)]
    while True:
        on_path[x].append(i)
        if x == 0:
            return np.array([np.mean(r) for r in on_path]), price
        x, i = back[x][i]


def joint(upper: list, lower: list, scale: int, edge: int) -> tuple[np.ndarray, float]:
    """Where to cut between two pieces that overlap, judged on day and night together."""
    apart = np.sqrt((((upper[0] + upper[1] - lower[0] - lower[1]) / 2) ** 2).sum(-1) / 2)
    h, w = apart.shape
    small = np.array(Image.fromarray(apart.astype(np.float32)).resize((w // scale, h // scale), Image.BOX))
    cost = (small / 40) ** 2 + 0.02
    cost[:edge] = cost[-edge:] = 1e6
    return cheapest_cut(cost)


def lay_over(upper: np.ndarray, lower: np.ndarray, mask: np.ndarray) -> np.ndarray:
    """One piece on top of another, cut along the mask, with the sky's tone evened out widely."""
    spread = np.clip(blur(upper[-OVERLAP:] - lower[:OVERLAP], 45), -60, 60)
    step = (spread + spread.mean((0, 1), keepdims=True)) / 2
    fade = 500  # rows over which each piece gives up half the difference
    above = len(upper) - OVERLAP
    below = len(lower) - OVERLAP
    up = np.r_[np.clip(1 - np.arange(above)[::-1] / fade, 0, 1), np.ones(OVERLAP)]
    down = np.r_[np.ones(OVERLAP), np.clip(1 - np.arange(below) / fade, 0, 1)]
    upper = upper - np.concatenate([np.repeat(step[:1], above, 0), step]) * 0.5 * up[:, None, None]
    lower = lower + np.concatenate([step, np.repeat(step[-1:], below, 0)]) * 0.5 * down[:, None, None]
    blend = upper[-OVERLAP:] * (1 - mask) + lower[:OVERLAP] * mask
    return np.concatenate([upper[:-OVERLAP], blend, lower[OVERLAP:]])


def crown(tree: str, names: tuple = ("night", "day"), left: int = 70, cut: int = CUT, extra: tuple = ()) -> list[np.ndarray]:
    """The tall phone painting, night and dawn: the crown carried up with its own branches.

    Each piece is laid over the one below and cut along a path through open sky, after
    trying mirrored and shifted versions of it to find the one that fits best.
    `extra` pictures, registered with the painting, are carried up in the same way.
    """
    base, pieces, limit = CROWNS[tree]
    both = [painting(tree, name, "phone") for name in names] + list(extra)
    out = [a[base:, left : left + cut] for a in both]
    for n, (y0, y1, mirror) in enumerate(pieces):
        last = n == len(pieces) - 1
        tries = []
        for flip in (mirror, not mirror):
            turned = [a[:, ::-1] if flip else a for a in both]
            for dy in [0] if last else range(-200, 201, 25):
                if y0 + dy < 0 or (not last and y1 + dy > limit):
                    continue
                for x0 in range(0, both[0].shape[1] - cut + 1, 12):
                    piece = [a[y0 + dy : y1 + dy, x0 : x0 + cut] for a in turned]
                    apart = sum(np.abs(p[-OVERLAP::6, ::6] - o[:OVERLAP:6, ::6]).sum(-1) for p, o in list(zip(piece, out))[:2])
                    # A first guess: how much of each column offers a clean place to cross.
                    guess = np.sort(apart, axis=0)[:6].mean() + (0 if flip == mirror else 4)
                    tries.append((guess, flip, dy, x0, piece))
        tries.sort(key=lambda t: t[:4])
        lows = [o[:OVERLAP] for o in out]
        piece = min((t[4] for t in tries[:14]), key=lambda p: joint([a[-OVERLAP:] for a in p], lows, 6, 3)[1])
        path, _ = joint([a[-OVERLAP:] for a in piece], lows, 2, 6)
        path = np.interp(np.arange(cut), np.arange(len(path)) * 2 + 0.5, path * 2 + 0.5)
        below_path = (np.arange(OVERLAP)[:, None] > path[None, :]).astype(np.uint8) * 255
        mask = np.array(Image.fromarray(below_path).filter(ImageFilter.GaussianBlur(3)), dtype=np.float32)[..., None] / 255
        out = [lay_over(p, o, mask) for p, o in zip(piece[:2], out)] + [
            np.concatenate([p[:-OVERLAP], p[-OVERLAP:] * (1 - mask) + o[:OVERLAP] * mask, o[OVERLAP:]]) for p, o in zip(piece[2:], out[2:])
        ]
    return [np.clip(a, 0, 255) for a in out]


def painting(tree: str, name: str, shape: str) -> np.ndarray:
    return np.array(Image.open(f"{PAINTINGS}/{tree}/{name}-{shape}.webp").convert("RGB"), dtype=np.float32)


def keyed(night: np.ndarray, box: tuple[int, int, int, int], red: int, green: int) -> np.ndarray:
    """A soft mask, over a box, of what is pale against the night sky."""
    x0, y0, x1, y1 = box
    part = night[y0:y1, x0:x1]
    pale = (part[..., 0] > red) & (part[..., 1] > green)
    mask = Image.fromarray(pale.astype(np.uint8) * 255)
    mask = mask.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.2))
    return np.array(mask, dtype=np.float32) / 255


def sprite(picture: np.ndarray, box: tuple[int, int, int, int], mask: np.ndarray) -> Image.Image:
    x0, y0, x1, y1 = box
    return Image.fromarray(np.dstack([picture[y0:y1, x0:x1], mask * 255]).round().astype(np.uint8))


def drawn(box: tuple[int, int, int, int], outline: str) -> np.ndarray:
    """The inside of a hand-drawn outline (points on a view three times life size, 20 px wider than the box)."""
    mask = Image.new("L", (box[2] - box[0], box[3] - box[1]))
    points = [tuple(int(v) / 3 - 20 for v in p.split(",")) for p in outline.split()]
    ImageDraw.Draw(mask).polygon(points, fill=255)
    return np.array(mask.filter(ImageFilter.MaxFilter(23))) > 0


def lifted(picture: np.ndarray, box: tuple[int, int, int, int], inside: np.ndarray) -> tuple[Image.Image, np.ndarray]:
    """Takes a pale thing out of a smooth sky: its own picture, and the painting without it.

    The sky behind is carried in from all round, and the thing is as solid as it differs from that.
    """
    x0, y0, x1, y1 = box
    here = picture[y0:y1, x0:x1]
    known = (~inside).astype(np.float32)
    sky = None
    for radius in (60, 24, 10):
        weight = np.array(Image.fromarray(known * 255).convert("L").filter(ImageFilter.GaussianBlur(radius)), np.float32) / 255
        spread = Image.fromarray((here * known[..., None]).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius))
        near = np.array(spread, np.float32) / np.maximum(weight, 0.004)[..., None]
        sky = near if sky is None else np.where((weight > 0.06)[..., None], near, sky)
    soft = Image.fromarray(inside.astype(np.uint8) * 255).filter(ImageFilter.GaussianBlur(3))
    soft = np.maximum(np.array(soft, np.float32) / 255, inside)
    differs = np.sqrt(((here - sky) ** 2).sum(-1))
    alpha = np.clip((differs - 14) / 60, 0, 1) * soft
    out = picture.copy()
    out[y0:y1, x0:x1] = here * (1 - soft[..., None]) + np.clip(sky, 0, 255) * soft[..., None]
    cut = np.dstack([np.clip(here, 0, 255), alpha * 255]).round().astype(np.uint8)
    return Image.fromarray(cut), out


def picture(a: np.ndarray, width: int, name: str, quality: int) -> None:
    save(scaled(Image.fromarray(np.clip(a, 0, 255).round().astype(np.uint8)), width), name, quality)


# Where the one flying thing that is moved stands in its painting: (left, top, right, bottom).
WHALE_OUTLINE = {
    "wide": "75,190 150,140 240,120 340,145 365,190 420,215 500,235 700,175 850,140 1000,138 1068,165 1068,195 1000,275 900,345 "
    "850,375 790,445 690,505 675,480 720,430 650,440 600,485 530,497 560,440 430,450 370,490 340,440 250,430 180,485 165,470 "
    "225,415 125,438 130,418 250,390 330,330 340,300 280,225 200,218 85,195",
    "phone": "175,150 230,125 350,125 520,162 700,230 720,180 780,175 775,215 840,190 835,155 900,132 1000,138 1090,178 1142,218 "
    "1000,210 960,235 890,245 870,300 870,330 950,385 1040,390 1112,438 1040,435 995,430 1025,472 955,445 930,418 800,410 "
    "700,412 640,425 697,488 645,482 540,432 495,420 522,487 440,445 370,360 310,335 215,245 172,185",
}
# Per tree: the outline of one clump of leaves on the tall phone picture, and where copies of it go
# (middle, size, mirrored), all in scene units.
COVERS = {
    "harbour": (
        "58,152 68,142 82,136 100,135 118,145 128,156 120,168 104,166 92,172 76,166 62,166",
        [(303, 544, 0.9, False), (114, 671, 0.9, True), (74, 385, 0.8, False), (13, 228, 0.55, True)],
    ),
    "song": (
        "66,338 92,334 112,348 128,356 126,384 112,386 104,370 90,374 80,366 70,358",
        [(47, 290, 0.8, True), (372, 784, 0.85, False)],
    ),
    "waterfall": (
        "326,262 338,250 344,243 356,240 366,236 378,240 382,248 390,252 384,258 388,264 376,268 366,274 354,268 340,274 336,266",
        [(92, 603, 0.85, False)],
    ),
    "library": (
        "10,438 20,434 24,424 36,428 44,420 56,416 62,426 72,428 82,424 98,434 88,440 96,448 82,448 78,458 68,452 62,466 50,458 40,470 32,458 20,464 20,450",
        [(176, 296, 0.7, False)],
    ),
}
WHALE = {"wide": (1905, 75, 2260, 232), "phone": (110, 250, 470, 420)}
BOOK = (855, 725, 1010, 805)


def cover(pictures: list[np.ndarray], tree: str, cut: int = CUT) -> list[np.ndarray]:
    """Grows a clump of the tree's own leaves over each branch end that the joining left chopped."""
    k = cut / 390
    outline, spots = COVERS[tree]
    points = [(x * k, y * k) for x, y in (map(int, p.split(",")) for p in outline.split())]
    left, top = (int(min(p[i] for p in points)) for i in (0, 1))
    right, bottom = (int(max(p[i] for p in points)) for i in (0, 1))
    shape = Image.new("L", (right - left, bottom - top))
    ImageDraw.Draw(shape).polygon([(x - left, y - top) for x, y in points], fill=255)
    night = pictures[0][top:bottom, left:right]
    # What is brighter or warmer than the sky around it is leaf; the rest stays see-through.
    sky = np.percentile(night.reshape(-1, 3), 20, axis=0)
    leaf = Image.fromarray((np.sqrt(((night - sky) ** 2).sum(-1)) > 48).astype(np.uint8) * 255)
    leaf = np.array(leaf.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.MinFilter(5)), np.float32)
    alpha = np.minimum(leaf, np.array(shape.filter(ImageFilter.GaussianBlur(6)), np.float32))
    out = []
    for picture in pictures:
        clump = Image.fromarray(np.dstack([picture[top:bottom, left:right], alpha]).clip(0, 255).astype(np.uint8))
        whole = Image.fromarray(picture.clip(0, 255).astype(np.uint8)).convert("RGBA")
        for x, y, scale, flip in spots:
            piece = clump.transpose(Image.FLIP_LEFT_RIGHT) if flip else clump
            piece = piece.resize((round(piece.width * scale), round(piece.height * scale)), Image.LANCZOS)
            whole.alpha_composite(piece, (round(x * k - piece.width / 2), round(y * k - piece.height / 2)))
        out.append(np.array(whole.convert("RGB"), np.float32))
    return out


def trees() -> None:
    for tree in CROWNS:
        if tree == "stag":
            continue
        os.makedirs(f"{OUT}/../{tree}", exist_ok=True)
        for shape, pictures, width, quality in (
            ("wide", [painting(tree, name, "wide") for _, name in LIGHTS], 2240, 74),
            ("phone", cover(crown(tree), tree) if tree in COVERS else crown(tree), 936, 66),
        ):
            if tree == "harbour":
                box = WHALE[shape]
                inside = drawn(box, WHALE_OUTLINE[shape])
                for i, (light, _) in enumerate(LIGHTS):
                    cut, pictures[i] = lifted(pictures[i], box, inside)
                    save(cut, f"../harbour/whale-{light}-{shape}", 82)
            if tree == "library" and shape == "wide":
                mask = keyed(pictures[0], BOOK, 100, 170)
                for i, (light, _) in enumerate(LIGHTS):
                    save(sprite(pictures[i], BOOK, mask), f"../library/book-{light}", 85)
            for i, (light, _) in enumerate(LIGHTS):
                picture(pictures[i], width, f"../{tree}/scene-{light}-{shape}", quality)


# ---- the lantern he hands over: each lamp dark where he stands, and the one in your hand ----
# `box` is (left, top, side) in scene units. `lamp` and `figure` are outlines in the pixels of
# that box blown up to 900 square. `lens` is (x, y, side, shown) of a closer look inside it, and
# `glass` and `bars` are marked on that look, `shown` pixels wide: the panes, then the frame
# that crosses them.
UNLIT = {
    ("turtle", "wide"): dict(box=(1069, 530, 120), lens=(330, 60, 280, 784),
        lamp=[(455,25),(500,40),(580,135),(550,160),(580,240),(590,330),(500,355),(430,355),(355,335),(375,240),(355,150),(440,70)],
        figure=[[(360,320),(585,320),(560,420),(690,430),(690,500),(770,560),(880,640),(860,680),(780,670),(780,730),(700,740),(620,640),(360,620),(360,520),(385,380)],
                [(130,190),(220,160),(295,200),(285,270),(240,250),(250,330),(345,610),(310,620),(200,340),(140,280)]],
        glass=[(190,275),(575,262),(600,360),(655,530),(590,640),(520,680),(270,680),(215,620),(155,535),(180,380)],
        bars=[([(278,275),(262,420),(250,520),(318,650)], 32), ([(500,268),(520,380),(560,520),(470,660)], 32)]),
    ("library", "wide"): dict(ink=46, box=(1285, 385, 150), lens=(220, 40, 340, 800),
        lamp=[(290,5),(340,40),(520,115),(510,145),(450,310),(280,370),(170,225),(145,200),(240,90)],
        figure=[[(250,350),(450,320),(560,290),(640,220),(640,290),(560,350),(540,420),(520,460),(640,500),(580,580),(520,590),(500,800),(470,900),(330,900),(300,860),(170,820),(210,660),(270,520)]],
        glass=[(100,412),(250,325),(630,215),(688,578),(470,615),(320,690),(200,540)],
        bars=[([(245,320),(290,420),(345,560),(385,650)], 36), ([(415,250),(470,390),(520,530),(550,610)], 32)]),
    ("waterfall", "wide"): dict(box=(910, 500, 200), lens=(320, 90, 300, 784),
        lamp=[(470,15),(545,25),(595,190),(550,200),(525,340),(420,375),(340,335),(335,190),(345,140)],
        figure=[[(270,350),(340,320),(540,340),(560,420),(640,640),(700,720),(600,725),(500,650),(420,650),(380,700),(300,840),(240,900),(90,900),(100,760),(40,730),(50,690),(200,620),(300,420)]],
        glass=[(150,180),(625,215),(585,330),(540,470),(470,600),(330,575),(110,580),(70,450),(110,300)],
        bars=[([(495,185),(450,400),(400,590)], 36), ([(262,140),(205,340)], 28)]),
    ("harbour", "wide"): dict(box=(1228, 560, 190), lens=(330, 90, 240, 784),
        lamp=[(475,50),(520,65),(570,140),(550,170),(555,280),(570,300),(480,325),(390,315),(365,290),(385,270),(385,160),(385,130),(450,80)],
        figure=[[(390,290),(550,290),(700,220),(890,290),(820,380),(660,360),(580,380),(620,720),(560,860),(480,860),(340,850),(340,740),(350,600),(230,470),(230,370),(320,400),(390,350)]],
        glass=[(262,218),(680,218),(705,470),(640,600),(270,600),(205,470)],
        bars=[([(355,215),(340,320),(298,470),(345,600)], 30), ([(578,215),(590,330),(608,470),(570,600)], 30)]),
    ("song", "wide"): dict(box=(310, 540, 160), lens=(200, 140, 280, 784),
        lamp=[(320,60),(380,100),(455,200),(430,215),(440,340),(485,365),(330,395),(255,385),(245,340),(210,235),(280,130),(260,100)],
        figure=[[(200,380),(260,370),(480,370),(450,420),(580,420),(660,360),(660,390),(590,470),(480,530),(520,610),(650,650),(700,780),(690,820),(740,900),(580,900),(480,830),(300,760),(150,750),(130,730),(170,620),(230,450)]],
        glass=[(140,250),(600,205),(625,380),(610,560),(215,585),(170,430)],
        bars=[([(260,230),(290,420),(325,580)], 28), ([(525,205),(545,350),(560,560)], 20)]),
    ("turtle", "phone"): dict(box=(285, 1408, 60), lens=(390, 90, 260, 784),
        lamp=[(520,65),(555,100),(630,185),(600,210),(630,320),(635,370),(540,395),(440,385),(415,360),(425,210),(415,185),(500,100)],
        figure=[[(430,360),(620,360),(640,420),(720,470),(900,300),(900,330),(730,520),(720,540),(800,560),(900,690),(860,710),(820,700),(840,770),(770,780),(660,660),(440,670),(420,600),(440,500)],
                [(180,240),(260,200),(340,250),(330,310),(290,300),(310,380),(400,690),(370,690),(250,400),(190,320)]],
        glass=[(160,320),(645,310),(690,450),(710,640),(620,720),(540,760),(250,760),(130,650),(125,520)],
        bars=[([(290,310),(270,450),(245,590),(330,730)], 34), ([(525,310),(560,450),(590,590),(510,730)], 34)]),
    ("library", "phone"): dict(box=(45, 1350, 80), lens=(230, 40, 320, 800),
        lamp=[(390,0),(440,60),(505,170),(510,190),(460,200),(450,325),(350,335),(265,325),(245,290),(245,190),(255,130),(340,55)],
        figure=[[(270,320),(440,320),(490,430),(460,560),(530,750),(450,770),(430,900),(320,900),(290,800),(190,730),(200,600),(180,420),(110,330),(120,250),(200,320)]],
        glass=[(95,250),(360,245),(620,385),(540,650),(340,605),(95,600)],
        bars=[([(240,250),(180,595)], 30), ([(375,250),(310,600)], 30), ([(530,300),(440,625)], 30)]),
    ("waterfall", "phone"): dict(box=(205, 1325, 90), lens=(330, 80, 280, 784),
        lamp=[(500,45),(550,70),(575,180),(555,200),(545,320),(470,355),(380,345),(350,300),(365,190),(385,140),(460,90)],
        figure=[[(310,340),(370,310),(540,320),(540,380),(600,560),(660,620),(580,640),(480,600),(430,640),(340,860),(280,880),(120,880),(180,740),(170,650),(130,620),(130,600),(210,560),(320,450)]],
        glass=[(170,255),(610,305),(590,470),(500,645),(190,645),(110,520),(120,400)],
        bars=[([(262,260),(215,360),(190,500),(230,640)], 32), ([(492,280),(465,450),(430,645)], 34)]),
    ("harbour", "phone"): dict(box=(280, 1430, 80), lens=(310, 110, 220, 784),
        lamp=[(415,75),(465,130),(505,165),(485,190),(495,290),(505,310),(420,325),(330,315),(315,290),(335,260),(335,180),(335,160),(390,120)],
        figure=[[(330,300),(490,300),(650,230),(760,300),(690,390),(560,360),(490,380),(520,560),(560,660),(480,680),(490,780),(300,790),(310,690),(300,560),(210,460),(210,350),(250,370),(350,380)]],
        glass=[(165,258),(590,258),(612,430),(545,610),(170,610),(122,450)],
        bars=[([(268,250),(245,430),(232,600)], 32), ([(478,250),(490,430),(465,600)], 32)]),
    ("song", "phone"): dict(box=(68, 1488, 66), lens=(160, 110, 300, 784),
        lamp=[(290,25),(355,60),(445,180),(420,195),(430,340),(470,365),(320,390),(230,380),(195,330),(175,210),(260,120),(235,60)],
        figure=[[(170,380),(230,370),(460,370),(440,420),(560,430),(640,360),(670,370),(600,480),(480,550),(520,620),(650,660),(720,830),(640,850),(660,900),(520,900),(480,840),(300,820),(110,800),(100,770),(140,740),(190,520),(200,450)]],
        glass=[(150,240),(670,205),(700,400),(660,610),(230,640),(160,440)],
        bars=[([(275,215),(290,420),(345,625)], 30), ([(580,200),(615,380),(605,600)], 18)]),
}
UNIT = {"wide": 2240 / 1592, "phone": 936 / 390}   # picture pixels to one scene unit
PHONE_TALL = {"turtle": 1625, "library": 1633, "waterfall": 1517, "harbour": 1576, "song": 1709}
INK = 70   # darker than this is one of his outlines (less where the night behind him is dark too)
SEAL = 7
CORE = 24   # how far inside a `figure` outline (900px box) is certainly him
OVER = 4   # outlines are drawn this much larger, then shrunk, so their edges are smooth


def lens_point(spec, p):
    """A point marked on the closer look, in scene units."""
    x, y, side, shown = spec["lens"]
    bx, by, n = spec["box"]
    return (bx + (x + p[0] * side / shown) * n / 900, by + (y + p[1] * side / shown) * n / 900)


def glass_middle(tree, size):
    """The middle of the glass, in scene units: where the lantern is taken from."""
    spec = UNLIT[(tree, size)]
    pts = [lens_point(spec, p) for p in spec["glass"]]
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    return round((min(xs) + max(xs)) / 2), round((min(ys) + max(ys)) / 2)


def ramp(a, lo, hi):
    t = np.clip((a - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def silhouette(a, loose, sure, dark):
    """Him, cut close. The outlines in UNLIT are generous, so background is let in from outside
    them until it meets his ink line; what it cannot reach is him. `sure` is never let go."""
    big = (a.shape[1] * 3, a.shape[0] * 3)
    pic = Image.fromarray(a.astype(np.uint8)).resize(big, Image.BICUBIC)
    lum = np.asarray(pic, np.float32) @ np.array([0.3, 0.55, 0.15], np.float32)
    at = lambda m: np.asarray(Image.fromarray((m * 255).astype(np.uint8)).resize(big, Image.BILINEAR)) > 128
    inside, keep = at(loose), at(sure)
    # his lines are thickened while the background comes in, so it cannot slip through a gap
    ink = Image.fromarray(((lum < dark) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(SEAL))
    free = (np.asarray(ink) < 128) & ~keep
    bg = ~inside
    for _ in range(400):
        grown = bg.copy()
        grown[1:] |= bg[:-1]
        grown[:-1] |= bg[1:]
        grown[:, 1:] |= bg[:, :-1]
        grown[:, :-1] |= bg[:, 1:]
        grown &= free | ~inside
        if (grown == bg).all():
            break
        bg = grown
    him = Image.fromarray((~bg * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(SEAL)).filter(ImageFilter.MaxFilter(3))
    return np.asarray(him.resize((a.shape[1], a.shape[0]), Image.LANCZOS), np.float32) / 255


def put_out(a, spec, size, light, flame):
    """`a` is a window of the scene (floats) starting at flame - half. Returns it with the lamp out."""
    px = UNIT[size]
    H, W = a.shape[:2]
    ox, oy = flame[2], flame[3]   # window's top left, in picture pixels

    def mask(shapes=(), lines=(), soft=0.0):
        m = Image.new("L", (W * OVER, H * OVER), 0)
        d = ImageDraw.Draw(m)
        at = lambda p: ((p[0] * px - ox) * OVER, (p[1] * px - oy) * OVER)
        for poly in shapes:
            d.polygon([at(p) for p in poly], fill=255)
        for pts, width in lines:
            d.line([at(p) for p in pts], fill=0, width=max(1, round(width * px * OVER)), joint="curve")
        m = m.resize((W, H), Image.LANCZOS)
        if soft:
            m = m.filter(ImageFilter.GaussianBlur(soft * px))
        return np.asarray(m, np.float32) / 255

    bx, by, n = spec["box"]
    crop = lambda poly: [(bx + x * n / 900, by + y * n / 900) for x, y in poly]
    lamp_w = crop(spec["lamp"])
    lamp_h = max(p[1] for p in lamp_w) - min(p[1] for p in lamp_w)
    loose = mask([lamp_w] + [crop(f) for f in spec["figure"]])
    # the glass, and the middle of him well inside the outlines, are him whatever the lines say
    deep = Image.fromarray((loose * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(2 * round(CORE * n / 900 * px) + 1))
    # but only in the colours he wears (olive, brown, gold), so no sky is taken in with his coat
    cr, cg, cb = a[..., 0], a[..., 1], a[..., 2]
    worn = ((cg - cb > 14) | (cr - cb > 14)) & (cr * 0.3 + cg * 0.55 + cb * 0.15 < 170)
    sure = np.maximum(mask([[lens_point(spec, p) for p in spec["glass"]]]), np.asarray(deep, np.float32) / 255 * worn)
    body = silhouette(a, loose, sure, spec.get("ink", INK))
    _, _, side, shown = spec["lens"]
    bars = [([lens_point(spec, p) for p in pts], w * side / shown * n / 900) for pts, w in spec["bars"]]
    glass = mask([[lens_point(spec, p) for p in spec["glass"]]], bars, soft=0.25)

    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    r = np.hypot(xx - (flame[0] * px - ox), yy - (flame[1] * px - oy)) / (lamp_h * px)
    lum = a @ np.array([0.3, 0.55, 0.15], np.float32)

    # 1. the halo painted round the lamp: what each ring has over the far ring, taken away
    free = (body < 0.05) & (lum > 80)
    radii = np.arange(0.3, 2.01, 0.1)
    meds = []
    for c in radii:
        ring = free & (np.abs(r - c) < 0.08)
        meds.append(np.median(a[ring], axis=0) if ring.sum() > 20 else (meds[-1] if meds else np.array([200.0, 190, 150])))
    meds = np.array(meds)
    far = meds[(radii > 1.55)].mean(axis=0)
    over = np.maximum(meds - far, 0)
    over = np.maximum.accumulate(over[::-1], axis=0)[::-1]   # only ever falls away from the lamp
    over *= ramp(-radii, -1.9, -1.2)[:, None]
    excess = np.stack([np.interp(r, radii, over[:, i], right=0) for i in range(3)], axis=-1)
    paint = ramp(lum, 60, 150)[..., None]   # ink lines stay ink
    out = a - 0.9 * excess * paint * (1 - body[..., None])

    # the white rim drawn round him, and the warm cast on what is close by
    near = ramp(-r, -1.35, -0.35)[..., None]
    night = light == "night"
    cool = np.array([0.80, 0.88, 1.0] if night else [0.90, 0.94, 1.0], np.float32)
    out *= 1 - near * (1 - cool) * 0.6 * (1 - body[..., None])

    # 2. the light he throws on himself
    dim = np.array([0.56, 0.64, 0.76] if night else [0.70, 0.74, 0.82], np.float32)
    lo = out @ np.array([0.3, 0.55, 0.15], np.float32)
    hot = ramp(lo, 140, 250)[..., None]   # highlights come down furthest
    grey = lo[..., None]
    lit = (out * 0.86 + grey * 0.14) * dim * (1 - 0.22 * hot)
    out = out * (1 - body[..., None]) + lit * body[..., None]

    # 3. the glass: dark, a little of the sky in it, one glint
    gy = np.where(glass > 0.5)
    top, bottom = gy[0].min(), gy[0].max()
    left, right = gy[1].min(), gy[1].max()
    v = np.clip((yy - top) / max(1, bottom - top), 0, 1)[..., None]
    u = np.clip((xx - left) / max(1, right - left), 0, 1)
    a0, a1 = ((46, 62, 76), (20, 27, 35)) if night else ((86, 104, 122), (46, 56, 70))
    pane = np.array(a0, np.float32) * (1 - v) + np.array(a1, np.float32) * v
    pane += (np.exp(-(((u + v[..., 0] * 0.45 - 0.42) / 0.07) ** 2)) * ramp(-v[..., 0], -0.75, -0.2) * 34)[..., None]
    out = out * (1 - glass[..., None]) + pane * glass[..., None]
    return np.clip(out, 0, 255)


def unlit():
    """A patch for each place, size and light, laid over the scene when he has given you his lamp."""
    rects = {}
    for (tree, size), spec in UNLIT.items():
        px = UNIT[size]
        middle = glass_middle(tree, size)
        bx, by, n = spec["box"]
        h = max(y for _, y in spec["lamp"]) - min(y for _, y in spec["lamp"])
        half = max(2.05 * h * n / 900, n * 0.75)
        wide = 1592 if size == "wide" else 390
        tall = 900 if size == "wide" else PHONE_TALL[tree]
        x0 = max(0, int((min(middle[0] - half, bx)) * px))
        y0 = max(0, int((min(middle[1] - half, by)) * px))
        x1 = min(round(wide * px), int(max(middle[0] + half, bx + n) * px))
        y1 = min(int(tall * px), int(max(middle[1] + half, by + n) * px))
        for light in ("night", "dawn"):
            scene = Image.open(OUT.parent / tree / f"scene-{light}-{size}.webp").convert("RGB")
            a = np.asarray(scene.crop((x0, y0, x1, y1)), np.float32)
            out = put_out(a, spec, size, light, (*middle, x0, y0))
            changed = Image.fromarray(((np.abs(out - a).max(axis=-1) > 2.5) * 255).astype(np.uint8))
            changed = changed.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(2))
            alpha = np.asarray(changed, np.float32)
            edge = np.minimum.reduce(np.meshgrid(*(np.minimum(np.arange(s), np.arange(s)[::-1]) for s in (a.shape[1], a.shape[0]))))
            alpha *= np.clip(edge / 3, 0, 1)
            im = Image.fromarray(np.dstack([out, alpha]).astype(np.uint8), "RGBA")
            save(im, f"../{tree}/unlit-{light}-{size}", 84)
        rects[(tree, size)] = [round(x0 / px, 1), round(y0 / px, 1), round((x1 - x0) / px, 1), round((y1 - y0) / px, 1)]

    # the stag's were painted: his lantern gone altogether, placed as the mockup places them
    stag = {"wide": [260 / 2688 * 1592, 850 * 900 / 1520, 580 * 900 / 1520, 580 * 900 / 1520],
            "phone": [-62, 1778 - 843.5 + 2027 * 0.3138, 577 * 0.3138, 580 * 0.3138]}
    for size, (x, y, w, h) in stag.items():
        for light in ("night", "dawn"):
            im = load(f"unlit-{light}-{size}").convert("RGBA")
            im = im.resize((round(w * UNIT[size]), round(h * UNIT[size])), Image.LANCZOS)
            cut = round(max(0, -x) * UNIT[size])
            save(im.crop((cut, 0, im.width, im.height)), f"unlit-{light}-{size}", 80)
        rects[("stag", size)] = [round(max(0, x), 1), round(y, 1), round(w - max(0, -x), 1), round(h, 1)]

    save(load("lantern").convert("RGBA"), "../lantern", 82)
    flame = load("flame-1").convert("RGBA")
    save(flame.resize((84, round(84 * flame.height / flame.width)), Image.LANCZOS), "../lantern-flame", 82)
    for key in sorted(rects):
        print(key, rects[key], "glass", glass_middle(*key) if key in UNLIT else "see stag.ts")


def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    scenes()
    trees()
    for sheet in SHEETS:
        for light in ("night", "dawn"):
            save(parchment(sheet, light), f"parch-{sheet}-{light}", 82)
    unlit()


if __name__ == "__main__":
    # `unlit` alone redoes only the dark lamps and the carried lantern, from the saved scenes.
    unlit() if sys.argv[1:] == ["unlit"] else main()
