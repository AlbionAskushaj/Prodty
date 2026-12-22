"""Bake the strange nights: a bank of mist behind the valley, Taper's shadow thrown on it, and whoever sits beside his.

Reads assets/art/camp (bg-mist, bg-valley, apprentice), Taper's sitting poses in assets/art/stage1, and the scene's
units from app/src/data/camp.json. Writes app/public/art/night/*.webp and app/src/data/night.json.

Run from anywhere, after prepare_camp.py if the valley has moved:  python3 tools/prepare_night.py
"""

import json
import os

import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
CAMP = os.path.join(ROOT, "assets/art/camp")
STAGE1 = os.path.join(ROOT, "assets/art/stage1")
OUT = os.path.join(ROOT, "app/public/art/night")
DATA = os.path.join(ROOT, "app/src/data/night.json")

# Scene units, as in prepare_camp.py. "giant" is (middle of his lantern, its top, units to a pixel of his picture) and
# "visitor" is (middle, top, height). Both heads stand in open sky: above the big oak, and clear of the brass buttons.
# Taper's fire is on his right, so his shadow is thrown up and to the left.
LAYOUTS = {
    "wide": {"giant": (470, 62, 0.64), "visitor": (1118, 66, 455), "mist_k": 0.8, "k": 1.0, "soft": 2.6},
    "phone": {"giant": (146, 80, 0.37), "visitor": (294, 100, 222), "mist_k": 1.3, "k": 1.7, "soft": 1.4},
}
DRIFT = 24  # spare mist at each side, for it to move into

LUM = np.array([0.3, 0.59, 0.11])
# In his sitting picture: the lantern's middle, the middle of its glass, and where the log starts to take over.
LANTERN_X, GLASS_Y, LOG_TOP = 512, 172, 600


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
    return {"src": save(np.array([17, 14, 42]), a, name, 70), "x": round(origin[0] - pad / k, 1),
            "y": round(origin[1] - pad / k, 1), "w": round(a.shape[1] / k, 1), "h": round(a.shape[0] / k, 1)}


def his_poses() -> dict[str, np.ndarray]:
    """His outline in each pose, without the log, its cup and the ground: only him and the staff."""
    out = {}
    for pose, f in (("resting", "sitting"), ("sipping", "sipping"), ("speaking", "speaking")):
        a = np.asarray(Image.open(os.path.join(STAGE1, f"taper-{f}.png")).convert("RGBA"))[..., 3] / 255.0
        a = a[: LOG_TOP + 40].copy()
        yy, xx = np.mgrid[0 : a.shape[0], 0 : a.shape[1]]
        a[(xx > 745) & (yy > 480)] = 0  # the cup and the stub of the log
        a *= 1 - ramp(LOG_TOP - 70, LOG_TOP + 30, yy)
        out[pose] = a
    return out


def the_cup_holder() -> np.ndarray:
    im = Image.open(os.path.join(CAMP, "apprentice.png")).convert("RGBA")
    a = np.asarray(im.crop(im.getchannel("A").getbbox()))[..., 3] / 255.0
    return a * (1 - 0.9 * ramp(0.68, 0.98, np.linspace(0, 1, a.shape[0])))[:, None]


def behind_the_hills() -> np.ndarray:
    """Where the mist shows on the painted valley: the open sky, and less strongly over the far mountains."""
    rgb = np.asarray(Image.open(os.path.join(CAMP, "bg-valley.png")).convert("RGB")).astype(np.int16)
    h, w = rgb.shape[:2]
    pale = np.abs(rgb - np.array([252, 231, 203])).max(-1) < 26
    lab, _ = nd.label(pale)
    sky = lab == lab[8, 1260 * w // 2688]
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    hazy = (r > 165) & (g > 105) & (r - g > 18) & (g - b < 48)
    yy, xx = np.mgrid[0:h, 0:w]
    hazy &= (xx > 0.26 * w) & (xx < 0.74 * w) & (yy > 0.25 * h) & (yy < 0.52 * h)
    joined, _ = nd.label(sky | nd.binary_opening(hazy, iterations=2))
    far = (joined == joined[8, 1260 * w // 2688]) & ~sky
    far = nd.binary_closing(far, iterations=3) & ~sky
    return np.clip(nd.gaussian_filter(sky + 0.8 * far, 1.2), 0, 1)


def cloud_bank() -> tuple[np.ndarray, np.ndarray]:
    """The painted clouds by themselves, cut from their night sky: how light each part is, and how solid."""
    im = np.asarray(Image.open(os.path.join(CAMP, "bg-mist.png")).convert("RGB")) / 255.0
    h = im.shape[0]
    im = im[int(h * 0.28) : int(h * 0.69)]
    lum = im @ LUM
    solid = ramp(0.28, 0.46, nd.gaussian_filter(lum, 2))
    return ramp(0.4, 0.95, lum), solid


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
    alpha = np.maximum(back * 0.78, front * 0.9)
    # Thin air between the bumps, so the whole sky behind his head is pale enough to take a shadow.
    throw = np.exp(-(((xx - warm_at[0]) / reach[0]) ** 2 + ((yy - warm_at[1]) / reach[1]) ** 2))
    alpha = np.maximum(alpha, 0.66 * ramp(0.0, 0.55, throw))
    # A little paler where someone else might sit, or a smaller shadow is lost against the blue.
    pale = np.exp(-(((xx - beside[0]) / beside[2]) ** 2 + ((yy - beside[1]) / beside[2]) ** 2))
    alpha = np.maximum(alpha, 0.6 * ramp(0.0, 0.6, pale))
    alpha = alpha * ramp(horizon * 0.02, horizon * 0.24, yy)
    cool = np.array([48, 47, 96]) + light[..., None] * np.array([66, 62, 78])
    warm = np.array([150, 92, 112]) + light[..., None] * np.array([88, 70, 34])
    t = ramp(0.05, 0.95, throw)[..., None]
    rgb = cool * (1 - t) + warm * t
    rgb = rgb + (pale * 0.8)[..., None] * np.array([44, 30, 24])
    piece = {"src": save(rgb, alpha, f"{name}-mist", 72), "x": x0, "y": box[1], "w": wide, "h": box[3]}
    return piece


def bake(name: str, plan: dict, camp: dict, poses, visitor, land, clouds) -> dict:
    scene = camp["layouts"][name]
    horizon = scene["horizon"]
    x0, x1 = scene["ground"][:2]
    box = (x0, 0, x1 - x0, round(horizon + 30))
    k = plan["mist_k"]

    # The painted valley laid into the scene exactly as prepare_camp.py lays it, then turned inside out.
    s, ox, oy = scene["world"]
    s *= 1920 / land.shape[1]
    size = (round(box[2] * k), round(box[3] * k))
    open_air = np.asarray(Image.fromarray((land * 255).astype(np.uint8)).transform(
        size, Image.AFFINE, (1 / s / k, 0, (x0 - ox) / s, 0, 1 / s / k, -oy / s), Image.BILINEAR, fillcolor=0)) / 255.0
    above = (np.mgrid[0 : size[1], 0 : size[0]][0] / k) < oy + 4
    open_air = np.where(above, 1.0, open_air)

    cx, top, unit = plan["giant"]
    vx, vtop, vh = plan["visitor"]
    vw = vh * visitor.shape[1] / visitor.shape[0]
    ph, pw = poses["resting"].shape
    tall = 1.08  # thrown from below, a shadow stands a little taller than who makes it
    giant = {pose: shadow(a, (pw * unit, ph * unit * tall), plan["k"], plan["soft"], 0.86, f"{name}-taper-{pose}",
                          (cx - LANTERN_X * unit, top)) for pose, a in poses.items()}
    out = {
        "box": dict(zip("xywh", box)),
        "mask": save(np.array([255, 255, 255]), open_air, f"{name}-mask", 60),
        "mist": bake_mist(name, box, horizon, (cx, top + 250 * unit), (560 * unit, 470 * unit),
                          (vx - vw * 0.12, vtop + vh * 0.34, vh * 0.42), k, clouds),
        "giant": giant,
        "visitor": shadow(visitor, (vw, vh), plan["k"], plan["soft"] * 0.65, 0.85, f"{name}-visitor", (vx - vw / 2, vtop)),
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
    poses, visitor, land, clouds = his_poses(), the_cup_holder(), behind_the_hills(), cloud_bank()
    data = {name: bake(name, plan, camp, poses, visitor, land, clouds) for name, plan in LAYOUTS.items()}
    with open(DATA, "w") as f:
        json.dump(data, f, indent=1)
        f.write("\n")
    for name in LAYOUTS:
        files = [n for n in os.listdir(OUT) if n.startswith(name)]
        sizes = {n: round(os.path.getsize(os.path.join(OUT, n)) / 1000) for n in sorted(files)}
        print(name, sum(sizes.values()), "KB", sizes)


if __name__ == "__main__":
    main()
