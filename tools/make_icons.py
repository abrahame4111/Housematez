"""Cut the HouseMatez app-icon artwork into every asset the app needs.

Usage: python tools/make_icons.py path/to/icon-source.webp
Needs Pillow and numpy. Writes into android/app/src/main/res, web/ and assets/.

The source is the icon on a darker green canvas. We lift the cream house + gold heart out as a
transparent layer (alpha from the red channel, since the green background is dark in red), then
rebuild the background as a clean emerald gradient. That gives:
  - adaptive icon foreground (house only, kept inside the safe zone) and a monochrome version
    (house with the heart cut out) for Android 13+ themed icons,
  - a full-bleed 512 px store icon, and a rounded in-app logo (web/icon.png).
"""
import os
import sys
import numpy as np
from PIL import Image, ImageDraw

SRC = sys.argv[1]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, 'android', 'app', 'src', 'main', 'res')

TOP, BOTTOM = np.array([33, 141, 96]), np.array([26, 119, 78])   # emerald gradient sampled from the icon
BG_SAMPLE = np.array([28, 135, 92])                                # typical green behind the house
HOUSE_BOX = (536, 560, 1464, 1413)                                 # house bounding box in the 2000 px source
SQ_CENTER = (1000, 1000)
SQ_SIZE = 1286                                                     # the rounded square, in source pixels

im = np.asarray(Image.open(SRC).convert('RGB')).astype(float)

# ---- lift the house out: alpha from red, colour un-mixed from the green behind it ----
x0, y0, x1, y1 = HOUSE_BOX
pad = 12
crop = im[y0 - pad:y1 + pad, x0 - pad:x1 + pad]
R_BG, R_HOUSE = BG_SAMPLE[0], 255.0
alpha = np.clip((crop[..., 0] - R_BG) / (R_HOUSE - R_BG), 0, 1)
alpha[alpha < 0.03] = 0
safe_a = np.maximum(alpha, 1e-3)[..., None]
color = np.clip((crop - BG_SAMPLE * (1 - alpha[..., None])) / safe_a, 0, 255)
# heart = low blue (gold) inside the house; used to cut it out of the monochrome layer
heart = 1 - np.clip((color[..., 2] - 60) / 90, 0, 1)
rgba = np.dstack([color, alpha * 255]).astype(np.uint8)
house = Image.fromarray(rgba, 'RGBA')
mono_alpha = (alpha * (1 - heart) * 255).astype(np.uint8)
mono = Image.fromarray(np.dstack([np.full_like(mono_alpha, 255)] * 3 + [mono_alpha]), 'RGBA')

# farthest opaque pixel from the house's centre decides how big it may be inside the adaptive safe zone
ys, xs = np.where(alpha > 0.5)
cy, cx = (ys.min() + ys.max()) / 2, (xs.min() + xs.max()) / 2
r_max = np.sqrt((ys - cy) ** 2 + (xs - cx) ** 2).max()
print(f'house layer {house.size}, farthest pixel {r_max:.0f}px from centre')


def place(layer, canvas, scale_r):
    """Centre `layer` on a transparent square canvas so its farthest pixel sits at scale_r * canvas."""
    s = (scale_r * canvas) / r_max
    w, h = round(layer.width * s), round(layer.height * s)
    out = Image.new('RGBA', (canvas, canvas), (0, 0, 0, 0))
    resized = layer.resize((w, h), Image.LANCZOS)
    out.paste(resized, (round(canvas / 2 - cx * s), round(canvas / 2 - cy * s)), resized)
    return out


def gradient(size):
    t = np.linspace(0, 1, size)[:, None, None]
    col = TOP * (1 - t) + BOTTOM * t
    return Image.fromarray(np.broadcast_to(col, (size, size, 3)).astype(np.uint8), 'RGB').convert('RGBA')


def save(img, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path)
    print('wrote', os.path.relpath(path, ROOT))


# ---- 1. Android adaptive icon layers (108 dp canvas; keep the art inside the 66 dp safe circle) ----
DENS = {'mdpi': 1.0, 'hdpi': 1.5, 'xhdpi': 2.0, 'xxhdpi': 3.0, 'xxxhdpi': 4.0}
SAFE = 0.5 * 66 / 108 * 0.98          # radius as a fraction of the canvas, with a hair of margin
for d, k in DENS.items():
    px = round(108 * k)
    save(place(house, px, SAFE), os.path.join(RES, f'mipmap-{d}', 'ic_launcher_foreground.png'))
    save(place(mono, px, SAFE), os.path.join(RES, f'mipmap-{d}', 'ic_launcher_monochrome.png'))

# ---- 2. full-bleed store icon (original proportions) and the rounded in-app logo ----
def composite(size):
    base = gradient(size)
    scale = size / SQ_SIZE
    w, h = round(house.width * scale), round(house.height * scale)
    hx = (x0 - pad - (SQ_CENTER[0] - SQ_SIZE / 2)) * scale
    hy = (y0 - pad - (SQ_CENTER[1] - SQ_SIZE / 2)) * scale
    layer = house.resize((w, h), Image.LANCZOS)
    base.paste(layer, (round(hx), round(hy)), layer)
    return base

store = composite(512)
save(store, os.path.join(ROOT, 'assets', 'store-icon-512.png'))

def rounded(img, radius_frac=0.22):
    s = img.width * 4                                    # supersample the mask for smooth corners
    mask = Image.new('L', (s, s), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, s - 1, s - 1), radius=int(s * radius_frac), fill=255)
    out = img.copy(); out.putalpha(mask.resize(img.size, Image.LANCZOS))
    return out

logo = rounded(composite(512))
save(logo, os.path.join(ROOT, 'web', 'icon.png'))
save(logo.resize((192, 192), Image.LANCZOS), os.path.join(ROOT, 'web', 'icon-192.png'))
print('done')
