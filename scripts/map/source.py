"""Fetch public survey layers used to build the compact, offline game world.

Run from the repository root. These large, unfiltered sources stay in .cache.
See CREDITS.md for the separate data licences.
"""
from pathlib import Path
from urllib.request import Request, urlopen
import csv
import shutil
import warnings

import duckdb

CACHE = Path(".cache")
CACHE.mkdir(exist_ok=True)
RELEASE = "2026-12-16.0"
BOUNDS = (-5.025, 36.451, -4.974, 36.497)
IGN = "https://servicios.idee.es/wcs-inspire/mdt?service=WCS&version=2.0.1&request=GetCoverage"


def fetch(url, path):
    out = CACHE / path
    if not out.exists():
        request = Request(url, headers={"User-Agent": "SanPedroGame/1.0 (https://github.com/joshuasknott/sanpedro)"})
        with urlopen(request, timeout=120) as response, out.with_suffix(".part").open("wb") as handle:
            shutil.copyfileobj(response, handle)
        out.with_suffix(".part").replace(out)


def buildings():
    # Read the geographic index first. Querying all worldwide building shards is unnecessary.
    fetch(f"https://stac.overturemaps.org/{RELEASE}/collections.parquet", "stac.parquet")
    west, south, east, north = BOUNDS
    intersects = f"bbox.xmin < {east} and bbox.xmax > {west} and bbox.ymin < {north} and bbox.ymax > {south}"
    with duckdb.connect(config={"threads": 2, "memory_limit": "384MB"}) as db:
        db.execute("install httpfs; load httpfs; set http_timeout=90;")
        shards = db.execute(f"""
            select assets.aws.alternate.s3.href from read_parquet('.cache/stac.parquet')
            where collection='building' and type='Feature' and {intersects}
        """).fetchall()
        urls = [row[0].replace("s3://overturemaps-us-west-2/", "https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/") for row in shards]
        prefix = f"https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/release/{RELEASE}/"
        if not urls or not all(url.startswith(prefix) for url in urls):
            raise RuntimeError(f"Expected building shards for {RELEASE}. Move .cache/stac.parquet aside and retry.")
        files = db.read_parquet(urls)
        db.execute(f"""
            copy (select to_hex(geometry::blob) as wkb, height, num_floors, subtype, class, to_json(sources) as provenance
                  from files where {intersects}) to '.cache/all.csv' (header)
        """)


if __name__ == "__main__":
    for ref, query in [("map", "-5.005,36.466,-4.974,36.497"), ("west", "-5.026,36.441,-4.999,36.495"), ("south", "-5.003,36.46,-4.992,36.469")]:
        fetch("https://api.openstreetmap.org/api/0.6/map.json?bbox=" + query, ref + ".json")
    fetch(IGN + "&coverageId=Elevacion25830_5&format=image/tiff&SUBSET=x(318000,324000)&SUBSET=y(4035500,4041200)", "dem-all.tif")
    fetch(IGN + "&coverageId=Elevacion25830_25&format=image/tiff&SUBSET=x(304000,340000)&SUBSET=y(4030000,4060000)", "sierra.tif")
    pnoa = ("https://www.ign.es/wms-inspire/pnoa-ma?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap"
            "&LAYERS=OI.OrthoimageCoverage&STYLES=&CRS=EPSG:4326&FORMAT=image/jpeg&")
    fetch(pnoa + "BBOX=36.433,-5.07,36.556,-4.906&WIDTH=4096&HEIGHT=3840", "wide.jpg")
    fetch(pnoa + "BBOX=36.457,-5.027,36.496,-4.97&WIDTH=4096&HEIGHT=3456", "cover.jpg")
    buildings_csv = CACHE / "all.csv"
    if not buildings_csv.exists():
        buildings()
    else:
        with buildings_csv.open(newline="", encoding="utf-8") as handle:
            if "provenance" not in next(csv.reader(handle), []):
                warnings.warn("Reusing .cache/all.csv without provenance. See docs/map.md for a fresh Overture export.")
