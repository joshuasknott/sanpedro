"""Tileable split granite for the villa court. Run once from the project root."""

from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

size = 768
rng = np.random.default_rng(16028)
z, x = np.indices((size, size), dtype=float)


def field(radius):
    grain = gaussian_filter(rng.normal(size=x.shape), radius, mode="wrap")
    return grain / grain.std()


def drift():
    return field(23) * 1.24 + field(5) * .45 + field(1.25) * .29 + field(.4) * .19


def smooth(a):
    f = np.clip(a, 0, 1)
    return f * f * (3 - 2 * f)


# Twenty-four courses, slightly irregular cuts with rounded split corners.
rows = 24
y = (z + drift()) / (size / rows)
row = np.floor(y).astype(int) % rows
count = rng.integers(20, 24, rows)[row]
u = (x + drift()) * (count / size) + rng.random(rows)[row]
block = row * rows + np.floor(u).astype(int) % count
v = np.abs(y % 1 - .5)
du = np.abs(u % 1 - .5)
corner = rng.uniform(.05, .17, rows**2)[block]
width = rng.uniform(.425, .461, rows**2)[block]
a = du - width + corner
b = v - .456 + corner
face = corner - (np.hypot(np.maximum(a, 0), np.maximum(b, 0)) + np.minimum(0, np.maximum(a, b)))
stone = smooth((face + .035) / .083)
chamfer = smooth((face + .013) / .129)
mica = field(.39)
bloom = field(4) * 4 + field(13) * 4 + field(52) * 2
tint = rng.normal(size=rows**2)[block]
weather = (field(.92) + field(1.67)) * 5 + bloom + mica * 8
mortar = 95 + bloom * .8 + 11 * mica
surface = 101 + 11 * tint + weather + 17 * chamfer
shade = mortar * (1 - stone) + surface * stone - 23 * (1 - chamfer) * stone
warm = rng.normal(size=rows**2)[block] * 2.5 + 6
rgb = np.stack((shade + warm, shade + .37 * warm, shade - warm * .19), axis=-1)
Image.fromarray(np.uint8(np.clip(rgb, 0, 255))).save(Path("public/art/setts.webp"), quality=84, method=6)
