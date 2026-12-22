"""Cut sheets into single pieces, and make web-sized day and night versions of the backgrounds."""
import sys, os, numpy as np
from PIL import Image
from scipy import ndimage as nd
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'art')
def clean(p):
    a = np.array(Image.open(p).convert('RGBA')); al = a[..., 3]; al[al >= 240] = 255; al[al <= 8] = 0; return a
def cut(sheet, names, join=9):
    a = clean(f'{A}/{sheet}.png'); solid = a[..., 3] > 20
    lab, n = nd.label(nd.binary_dilation(solid, iterations=join))
    boxes = nd.find_objects(lab); sizes = nd.sum(solid, lab, range(1, n + 1))
    keep = sorted(np.argsort(sizes)[::-1][:len(names)], key=lambda i: (boxes[i][0].stop > a.shape[0] * .62 and len(names) > 5, boxes[i][1].start))
    for name, i in zip(names, keep):
        ys, xs = boxes[i]; piece = a[ys, xs].copy(); piece[..., 3][lab[ys, xs] != i + 1] = 0
        im = Image.fromarray(piece); im = im.crop(im.getchannel('A').getbbox()); im.save(f'{A}/cut/{name}.webp', quality=92); print(name, im.size)
def ground(name):
    im = Image.open(f'{A}/{name}.png').convert('RGB'); im = im.resize((1920, round(im.height * 1920 / im.width)), Image.LANCZOS)
    im.save(f'{A}/cut/{name}-day.webp', quality=88)
    x = np.asarray(im).astype(float) / 255; lum = x @ [.3, .59, .11]
    night = np.stack([.035 + .16 * lum, .045 + .19 * lum, .11 + .33 * lum], -1) * .85 + x * .045
    Image.fromarray((np.clip(night, 0, 1) * 255).astype('uint8')).save(f'{A}/cut/{name}-night.webp', quality=88); print(name)
if __name__ == '__main__':
    for job in sys.argv[1:]:
        if ':' in job: s, n = job.split(':'); cut(s, n.split(','))
        else: ground(job)
