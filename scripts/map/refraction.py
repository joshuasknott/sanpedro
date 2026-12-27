"""Bake sunlight refracted through a repeating patch of gently moving pool water."""

from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter


def caustics(size=320):
    """Trace a uniform field of overhead rays through the ripples into a shallow pool."""
    samples = size * 4
    metres = 3.7 / samples
    wave = np.random.default_rng(1635).standard_normal((samples, samples), dtype=np.float32)

    def smooth(field, spread):
        return gaussian_filter(field, spread / metres, mode="wrap")

    # Small wind-driven ripples and slower, crossing waves. Wrapped derivatives
    # and a wrapped histogram let both sides of the projected floor tile meet.
    wave = smooth(wave, .037) + 4.3 * smooth(wave, .081) + 11.2 * smooth(wave, .15)
    slope = np.array([(np.roll(wave, -1, i) - np.roll(wave, 1, i)) * (.5 / metres) for i in range(2)])
    slope *= np.float32(.078 / np.std(slope))
    # Small-angle Snell approximation in metres. Focus the light, then
    # filter to account for the angular extent of the sun and the tile size.
    floor = np.indices(wave.shape, dtype=np.float32) + slope * (1.42 * (1 - 1 / 1.33) / metres)
    y, x = np.floor(floor).astype(np.int32) % samples
    density = np.bincount((x + y * samples).ravel(), minlength=samples**2).reshape(wave.shape)
    pool = smooth(density.astype(np.float32), .0056).reshape(size, 4, size, 4).mean(axis=(1, 3))
    return np.round(255 * np.clip(pool / 4, 0, 1)).astype(np.uint8)


if __name__ == "__main__":
    output = Path(__file__).resolve().parents[2] / "public/art/refraction.webp"
    Image.fromarray(caustics()).save(output, quality=96, method=6)
