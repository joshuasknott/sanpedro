"""Plan geometry shared by the OSM import and the paved surface compiler."""
from pathlib import Path

from shapely import get_parts, union_all
from shapely.geometry import LineString

ROOT = Path("public/data")


def paths(a):
    return list(zip(a[::2], a[1::2]))


def polygons(geo):
    return (p for p in get_parts(geo) if p.geom_type == "Polygon" and not p.is_empty)


def road_area(lines):
    parts = [LineString(paths(r["p"])).buffer(r["width"] / 2, quad_segs=4) for r in lines]
    return union_all(parts).buffer(1.6, quad_segs=2).buffer(-1.6, quad_segs=2).simplify(0.12)
