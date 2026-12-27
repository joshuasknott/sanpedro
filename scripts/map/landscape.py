"""Outer terrain, extending the street scene into the real Costa del Sol.

Sources: IGN MDT25, PNOA Máxima Actualidad. See CREDITS.md. The WMS uses
EPSG:4326 latitude/longitude axis order. The UV bounds in region.ts must
match the request. The conversion step requires ImageMagick with WebP.
"""
from pathlib import Path
from shutil import which
import subprocess

import numpy as np

from world import ROOT, sample


def relief():
    z, x = np.mgrid[-8500:5301:50, -7400:7401:50]
    heights = sample("sierra", 304000, 4060000, 25, x, z, 0.42)
    # Decimetres. Heights in the near field are replaced by the detailed
    # game terrain at runtime so hills behind the player cannot bleed through.
    np.rint(np.maximum(heights, 0) * 10).astype("<u2").tofile(ROOT / "region.bin")


def convert(source, name, size, quality):
    exe = which("magick") or which("convert")
    if not exe:
        raise RuntimeError("Install ImageMagick before generating map textures")
    subprocess.run([exe, ".cache/" + source + ".jpg", "-resize", size, "-quality", str(quality),
                    str(Path("public/art") / (name + ".webp"))], check=True)


if __name__ == "__main__":
    relief()
    convert("wide", "region", "3072x2880", 79)
    convert("cover", "ortho", "2560x2160", 83)
