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

Run from the repository root:  python3 tools/prepare_tree.py
"""

import os

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

SRC = "assets/art/tree/stag/pieces"
OUT = "app/public/art/tree/stag"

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


def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    scenes()
    trees()
    for sheet in SHEETS:
        for light in ("night", "dawn"):
            save(parchment(sheet, light), f"parch-{sheet}-{light}", 82)


if __name__ == "__main__":
    main()
