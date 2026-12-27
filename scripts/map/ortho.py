"""Check the private IGN PNOA MA aerial tiles for baja.py, fetching only on request."""
import argparse
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path

from PIL import Image

from cadastre import download

CACHE = Path(".cache/corridor")
SIZE = 500
PIXELS = 2500


def tiles():
    for z in range(390, 2390, SIZE):
        for x in range(-2160, -160, SIZE):
            # WMS 1.3.0 EPSG:4326 expects latitude first. Local z increases south.
            bounds = (36.48 - (z + SIZE) / 111100, -4.988 + x / 89610,
                      36.48 - z / 111100, -4.988 + (x + SIZE) / 89610)
            bbox = ",".join(f"{n:.10f}" for n in bounds)
            url = ("https://www.ign.es/wms-inspire/pnoa-ma?SERVICE=WMS&VERSION=1.3.0"
                   "&REQUEST=GetMap&LAYERS=OI.OrthoimageCoverage&STYLES=&CRS=EPSG:4326"
                   f"&BBOX={bbox}&WIDTH={PIXELS}&HEIGHT={PIXELS}&FORMAT=image/jpeg")
            yield f"{x}_{z}_{SIZE}_{PIXELS}", url


def verify(data):
    with Image.open(BytesIO(data), formats=["JPEG"]) as image:
        if image.size != (PIXELS, PIXELS):
            raise ValueError(f"Unexpected PNOA image dimensions {image.size}")
        image.load()  # Also reject truncated JPEGs.


def prepare(root, fetch=False):
    if fetch:
        root.mkdir(parents=True, exist_ok=True)
    missing = []
    for stem, url in tiles():
        image, receipt = root / f"{stem}.jpg", root / f"{stem}.txt"
        if image.exists():
            if receipt.read_text(encoding="utf8").splitlines()[0] != url:
                raise ValueError(f"Wrong request for {image}")
            verify(image.read_bytes())
        elif fetch:
            data = download(url)
            verify(data)
            accessed = datetime.now(timezone.utc).isoformat()
            receipt.write_text(f"{url}\n{accessed}\n", encoding="utf8")
            with image.open("xb") as file:
                file.write(data)
        else:
            missing.append(stem)
    if missing:
        raise FileNotFoundError("Missing IGN tiles: " + ", ".join(missing))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=CACHE)
    parser.add_argument("--fetch", action="store_true", help="request missing imagery")
    args = parser.parse_args()
    prepare(args.cache, args.fetch)
    print("Verified 16 IGN PNOA MA tiles at 5 pixels per metre")
