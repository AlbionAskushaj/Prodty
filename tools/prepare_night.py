"""Bake the strange nights: a bank of mist behind the valley, the wizard's shadow thrown on it, and whoever sits beside his.

Reads assets/art/camp (bg-mist, apprentice), his painted poses in assets/art/camp/painted, and the scene's units from
app/src/data/camp.json. Writes app/public/art/night/*.webp and app/src/data/night.json.

Run from anywhere, after prepare_camp.py if the valley has moved:  python3 tools/prepare_night.py
"""

import json
import os

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
CAMP = os.path.join(ROOT, "assets/art/camp")
OUT = os.path.join(ROOT, "app/public/art/night")
DATA = os.path.join(ROOT, "app/src/data/night.json")

# Scene units, as in prepare_camp.py. "giant" is (middle of his lantern, its top, units to a pixel of his picture) and
# "visitor" is (middle, top, height). Both heads stand in open sky, above the trees and clear of the buttons.
# "ridge" is the line of the far hills in the painting: the mist and the shadows stand behind it.
LAYOUTS = {
    "wide": {"giant": (560, 34, 0.68), "visitor": (930, 72, 270), "mist_k": 0.8, "k": 1.0, "soft": 2.2,
             "ridge": [(-76, 275), (60, 255), (150, 285), (230, 275), (310, 267), (380, 275), (470, 298), (540, 296), (620, 319), (700, 331),
                       (800, 327), (900, 342), (1000, 322), (1060, 315), (1150, 320), (1250, 335), (1320, 308), (1400, 300), (1516, 272)]},
    "phone": {"giant": (138, 76, 0.56), "visitor": (300, 118, 226), "mist_k": 1.3, "k": 1.7, "soft": 1.4,
              "ridge": [(-44, 325), (20, 333), (70, 322), (110, 326), (165, 345), (220, 334), (265, 345), (310, 335), (360, 342), (433, 330)]},
}
DRIFT = 24  # spare mist at each side, for it to move into

LUM = np.array([0.3, 0.59, 0.11])
# In his sitting picture, a thousand pixels wide: the lantern's middle, the middle of its glass, and where the log takes over.
LANTERN_X, GLASS_Y, LOG_TOP = 472, 136, 372


def ramp(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def save(rgb, alpha, name, quality=82) -> str:
    rgb = np.broadcast_to(rgb, (*alpha.shape, 3))
    arr = np.dstack([rgb, alpha * 255]).clip(0, 255).round().astype(np.uint8)
    Image.fromarray(arr).save(os.path.join(OUT, name + ".webp"), "WEBP", quality=quality, method=6, alpha_quality=80)
    return name


def shadow(alpha: np.ndarray, size, k: float, soft: float, strength: float, name: str, origin) -> dict:
    """A silhouette as a shadow on mist: soft at the edge, with a fainter second edge round it, thinner near the ground."""
    pad = round(soft * 9 * k)
    w, h = round(size[0] * k), round(size[1] * k)
    a = np.asarray(Image.fromarray((alpha * 255).astype(np.uint8)).resize((w, h), Image.LANCZOS)) / 255.0
    a = np.pad(a, pad)
    core = nd.gaussian_filter(a, soft * k)
    a = np.maximum(core, 0.42 * nd.gaussian_filter(a, soft * 4 * k))
    a = a * strength * (1 - 0.28 * ramp(0.45, 1.0, np.linspace(0, 1, a.shape[0])))[:, None]
    return {"src": save(np.array([2, 20, 32]), a, name, 70), "x": round(origin[0] - pad / k, 1),
            "y": round(origin[1] - pad / k, 1), "w": round(a.shape[1] / k, 1), "h": round(a.shape[0] / k, 1)}


def his_poses() -> dict[str, np.ndarray]:
    """His outline in each pose, without the log, its cup and the ground: only him and the staff."""
    out = {}
    box = None
    for pose in ("resting", "sipping", "speaking"):
        im = Image.open(os.path.join(CAMP, "painted", f"{pose}.webp")).convert("RGBA").getchannel("A")
        box = box or im.point(lambda v: 255 if v > 24 else 0).getbbox()
        im = im.crop(box)
        a = np.asarray(im.resize((1000, round(1000 * im.height / im.width)), Image.LANCZOS)) / 255.0
        a = a[: LOG_TOP + 60].copy()
        yy, xx = np.mgrid[0 : a.shape[0], 0 : a.shape[1]]
        a[(xx > 712) & (yy > 280)] = 0  # the cup and the end of the log
        a[(xx < 305) & (yy > 285)] = 0  # the ferns on the other end
        a *= 1 - ramp(LOG_TOP - 30, LOG_TOP + 55, yy)
        out[pose] = a
    return out


def the_cup_holder() -> np.ndarray:
    im = Image.open(os.path.join(CAMP, "apprentice.png")).convert("RGBA")
    a = np.asarray(im.crop(im.getchannel("A").getbbox()))[..., 3] / 255.0
    return a * (1 - 0.9 * ramp(0.68, 0.98, np.linspace(0, 1, a.shape[0])))[:, None]


def behind_the_hills(ridge, box, k: float) -> np.ndarray:
    """Where the mist shows on the painted valley: the open sky, down to the line of the far hills."""
    x0, y0, w, h = box
    im = Image.new("L", (round(w * k), round(h * k)), 0)
    line = [((x - x0) * k, (y - y0) * k) for x, y in ridge]
    ImageDraw.Draw(im).polygon([(0, 0), *line, (im.width, 0)], fill=255)
    return nd.gaussian_filter(np.asarray(im) / 255.0, 1.6 * k)


def cloud_bank() -> tuple[np.ndarray, np.ndarray]:
    """The painted clouds by themselves, cut from their night sky: how light each part is, and how solid."""
    im = np.asarray(Image.open(os.path.join(CAMP, "bg-mist.png")).convert("RGB")) / 255.0
    h = im.shape[0]
    im = im[int(h * 0.28) : int(h * 0.69)]
    lum = im @ LUM
    solid = ramp(0.28, 0.46, nd.gaussian_filter(lum, 2))
    # The shapes of the clouds, but none of their edges: this is mist.
    return nd.gaussian_filter(ramp(0.4, 0.95, lum), (26, 60)), nd.gaussian_filter(solid, (20, 46))


def bake_mist(name: str, box, horizon: float, warm_at, reach, beside, k: float, clouds) -> dict:
    """Two banks of cloud, one behind the other, paler and warmer where the fire throws its light on them."""
    x0, wide = box[0] - DRIFT, box[2] + 2 * DRIFT
    size = (round(wide * k), round(box[3] * k))
    yy, xx = np.mgrid[0 : size[1], 0 : size[0]] / k
    xx = xx + x0

    def bank(top, bottom, across, mirrored):
        out = []
        for layer in clouds:
            im = Image.fromarray((layer * 255).astype(np.uint8))
            if mirrored:
                im = im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
            tall = bottom - top
            im = im.resize((round(across * k), round(tall * k)), Image.LANCZOS)
            can = Image.new("L", size)
            can.paste(im, (round((wide - across) / 2 * k), round(top * k)))
            out.append(np.asarray(can) / 255.0)
        return out

    across = max(wide, horizon * 2.6)
    back_light, back = bank(-horizon * 0.14, horizon * 0.86, across, True)
    front_light, front = bank(horizon * 0.2, horizon + 70, across, False)
    light = back_light * 0.7 * (1 - front) + front_light * front
    alpha = np.maximum(back * 0.6, front * 0.74)
    # Thin air between the bumps, so the whole sky behind his head is pale enough to take a shadow.
    throw = np.exp(-(((xx - warm_at[0]) / reach[0]) ** 2 + ((yy - warm_at[1]) / reach[1]) ** 2))
    alpha = np.maximum(alpha, 0.66 * ramp(0.0, 0.55, throw))
    # A little paler where someone else might sit, or a smaller shadow is lost against the blue.
    pale = np.exp(-(((xx - beside[0]) / beside[2]) ** 2 + ((yy - beside[1]) / beside[2]) ** 2))
    alpha = np.maximum(alpha, 0.6 * ramp(0.0, 0.6, pale))
    alpha = alpha * ramp(0, horizon * 0.42, yy)
    cool = np.array([16, 58, 80]) + light[..., None] * np.array([40, 66, 72])
    warm = np.array([62, 104, 108]) + light[..., None] * np.array([84, 70, 36])
    t = ramp(0.05, 0.95, throw)[..., None]
    rgb = cool * (1 - t) + warm * t
    rgb = rgb + (pale * 0.8)[..., None] * np.array([34, 40, 30])
    piece = {"src": save(rgb, alpha, f"{name}-mist", 72), "x": x0, "y": box[1], "w": wide, "h": box[3]}
    return piece


def bake(name: str, plan: dict, camp: dict, poses, visitor, clouds) -> dict:
    scene = camp["layouts"][name]
    horizon = scene["horizon"]
    x0, x1 = scene["ground"][:2]
    box = (x0, 0, x1 - x0, round(horizon + 30))
    k = plan["mist_k"]

    open_air = behind_the_hills(plan["ridge"], box, k)

    cx, top, unit = plan["giant"]
    vx, vtop, vh = plan["visitor"]
    vw = vh * visitor.shape[1] / visitor.shape[0]
    ph, pw = poses["resting"].shape
    tall = 1.08  # thrown from below, a shadow stands a little taller than who makes it
    giant = {pose: shadow(a, (pw * unit, ph * unit * tall), plan["k"], plan["soft"], 0.72, f"{name}-taper-{pose}",
                          (cx - LANTERN_X * unit, top)) for pose, a in poses.items()}
    out = {
        "box": dict(zip("xywh", box)),
        "mask": save(np.array([255, 255, 255]), open_air, f"{name}-mask", 60),
        "mist": bake_mist(name, box, horizon, (cx, top + 250 * unit), (560 * unit, 470 * unit),
                          (vx - vw * 0.12, vtop + vh * 0.34, vh * 0.42), k, clouds),
        "giant": giant,
        "visitor": shadow(visitor, (vw, vh), plan["k"], plan["soft"] * 0.8, 0.7, f"{name}-visitor", (vx - vw / 2, vtop)),
        "flame": {"x": round(cx, 1), "y": round(top + GLASS_Y * unit * tall, 1), "r": round(190 * unit, 1)},
        "foot": {"x": cx, "y": horizon},
    }
    return out


def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    for old in os.listdir(OUT):
        if old.endswith(".webp"):
            os.remove(os.path.join(OUT, old))
    with open(os.path.join(ROOT, "app/src/data/camp.json")) as f:
        camp = json.load(f)
    poses, visitor, clouds = his_poses(), the_cup_holder(), cloud_bank()
    data = {name: bake(name, plan, camp, poses, visitor, clouds) for name, plan in LAYOUTS.items()}
    with open(DATA, "w") as f:
        json.dump(data, f, indent=1)
        f.write("\n")
    for name in LAYOUTS:
        files = [n for n in os.listdir(OUT) if n.startswith(name)]
        sizes = {n: round(os.path.getsize(os.path.join(OUT, n)) / 1000) for n in sorted(files)}
        print(name, sum(sizes.values()), "KB", sizes)


if __name__ == "__main__":
    main()
