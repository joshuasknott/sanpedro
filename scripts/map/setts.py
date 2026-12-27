"""Split granite for the villa court. RGB holds albedo, alpha is linear relief."""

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
    return field(23) * 1.55 + field(5) * .58 + field(1.25) * .35 + field(.4) * .21


def smooth(a):
    f = np.clip(a, 0, 1)
    return f * f * (3 - 2 * f)


# Twenty-four courses, slightly irregular cuts with rounded split corners.
rows = 24
y = (z + drift()) / (size / rows)
row = np.floor(y).astype(int) % rows
count = rng.integers(19, 25, rows)[row]
# Vary the length of individual cuts, sharing one irregular seam between
# adjacent stones. The row wraps after exactly 'count' stones.
u = (x + drift()) * (count / size) + rng.random(rows)[row]
starts = rng.uniform(-.19, .19, (rows, rows))
i = np.floor(u).astype(int)
first = i + starts[row, i % count]
i -= (u < first)
i += u >= i + 1 + starts[row, (i + 1) % count]
first = i + starts[row, i % count]
last = i + 1 + starts[row, (i + 1) % count]
u = i + (u - first) / (last - first)
block = row * rows + np.floor(u).astype(int) % count
v = np.abs(y % 1 - .5)
du = np.abs(u % 1 - .5)
corner = rng.uniform(.04, .14, rows**2)[block]
width = rng.uniform(.447, .474, rows**2)[block]
a = du - width + corner
b = v - .469 + corner
face = corner - (np.hypot(np.maximum(a, 0), np.maximum(b, 0)) + np.minimum(0, np.maximum(a, b)))
stone = smooth((face + .024) / .059)
chamfer = smooth((face + .021) / .106)
mica = field(.39)
bloom = field(4) * 4 + field(13) * 4 + field(52) * 2
tint = rng.normal(size=rows**2)[block]
weather = (field(.92) + field(1.67)) * 5 + bloom + mica * 8
# The pale pointing lies below the darker split face. Keep the height
# separate so bright aggregate never looks like a raised grid in the sun.
mortar = 135 + bloom * 1.35 + 14 * mica
surface = 94 + 9.6 * tint + weather + 10 * chamfer
shade = mortar * (1 - stone) + surface * stone - 29 * (1 - chamfer) * stone
warm = rng.normal(size=rows**2)[block] * 3.7 + 4
tilt = (u % 1 - .5) * rng.normal(size=rows**2)[block] + (y % 1 - .5) * rng.normal(size=rows**2)[block]
relief = 50 + chamfer * (145 + 11 * tilt + 7 * field(2) + 9 * field(6))
# Quantized relief keeps the lossless alpha plane compact.
height = 8 * np.rint(relief / 8.)
rgba = np.stack((shade + warm, shade + .37 * warm, shade - warm * .19, height), axis=-1)
Image.fromarray(np.uint8(np.clip(rgba, 0, 255))).save(Path("public/art/setts.webp"), quality=86, method=6)
