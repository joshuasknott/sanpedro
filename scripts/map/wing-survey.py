"""Bake anonymous villa hints after baja, frontages and the pool survey are final.

Run from the repository root with scripts/map/requirements.txt installed:
    python scripts/map/wing-survey.py
Requires the ignored Catastro INSPIRE clip and 20 cm IGN PNOA MA tiles used
by baja.py. Only the two JSON maps are shipped. Both use levels.json corner
keys (west and south centimetres of the first ground vertex, comma separated).
approaches.json: key -> preferred ground Side.id (even offset in p, including 0).
wings.json: key -> zero-based indices into levels[key][1] with likely clay roofs.
Missing entries keep the ordinary plan. Gates indicate access, not known doors.
"""
from collections import defaultdict
import json
from pathlib import Path
import subprocess

import numpy as np
from PIL import Image, ImageDraw
import shapely as geo
from shapely.geometry import LineString, Point, Polygon

from baja import SURVEY, ortho_patch, polygon, read
from geometry import ROOT, paths, polygons


def clay(visible):
    # Sample exposed surfaces only. Inset both the eaves and the cutouts to
    # leave room for orthophoto displacement, shadow and survey simplification.
    interior = visible.buffer(-.8, join_style="mitre")
    if interior.area < 10:
        return False
    image, x, z = ortho_patch(visible)
    mask = Image.new("1", image.size)
    draw = ImageDraw.Draw(mask)
    for patch in polygons(interior):
        for i, ring in enumerate([patch.exterior, *patch.interiors]):
            draw.polygon([(round((u-x)*5), round((v-z)*5)) for u, v in ring.coords],
                         fill=int(i == 0))
    pixels = np.asarray(image)[np.asarray(mask)].astype(float)
    if len(pixels) < 250:
        return False
    # Same colour tests as baja.roof_palette, with stronger coverage required
    # to replace a terrace. A few warm tiles in a patio are not sufficient.
    r, g, b = pixels.T
    warm = (r > 96) & (r > g+7) & (g > b+3) & (r > b+18)
    pale = (r > 163) & (g > 158) & (b > 147) & (np.abs(r-b) < 28)
    return warm.mean() >= .5 and warm.sum() > 1.4 * pale.sum()


def tiled_levels(home, footprint):
    if home["tone"] not in (1, 2, 3):
        return
    levels = home.get("tiers", [])
    plates = [Polygon(paths(t["p"])) for t in levels]
    for i, (tier, plate) in enumerate(zip(levels, plates)):
        if tier["lower"]:
            above = geo.union_all([p for t, p in zip(levels, plates) if t["start"] > tier["start"]])
            if clay(plate.intersection(footprint).difference(above)):
                yield i


def approach(home, yard, gate, hard, screens):
    # Turn only after a straight 1.5 m landing. Stop inside the recessed
    # leaf, with room to stand. Test the whole metre-wide route, not samples.
    def route(door):
        x, z, nx, nz = (door[k] for k in ("x", "z", "nx", "nz"))
        dx, dz = gate.x-x, gate.y-z
        length = np.hypot(dx, dz)
        facing = (nx*dx + nz*dz) / max(.01, length)
        walk = LineString([(x+.02*nx, z+.02*nz), (x+1.5*nx, z+1.5*nz), gate.coords[0]])
        return length, facing, walk

    doors = home["doors"]
    current = next((s for s in doors if s["id"] == home["entry"]), None)
    if not current:
        return
    old_length, facing, walk = route(current)
    # Do not move a plausible door for a shorter route or a tree. Require
    # an actual conflict with a footprint, water, the plot or its orientation.
    if facing > 0 and yard.covers(walk) and not hard.query(walk, predicate="intersects").size:
        return
    choices = []
    for door in doors:
        length, facing, walk = route(door)
        if facing < .7 or not 2 <= length <= min(25, old_length-1) or door["drop"] > .6:
            continue
        path = walk.buffer(.5, cap_style="flat")
        if (yard.covers(path) and not hard.query(path, predicate="intersects").size
                and not screens.query(path, predicate="intersects").size):
            choices.append((length - 4*facing, door["id"]))
    if choices:
        return min(choices)[1]


def bake(game, survey, town):
    hard = geo.STRtree([Polygon(paths(row[2:])) for row in town["buildings"]]
                       + [Polygon(ring) for ring in game["decks"]])
    screens = geo.STRtree([LineString(line).buffer(.33) for line in game["walls"]]
                          + [Point(t["x"], t["z"]).buffer(t["r"]) for t in game["trees"]]
                          + [Polygon(p).buffer(.25) for h in game["houses"] for p in h["porches"]])
    # Join by geometry, never by the non-unique wall palette seed.
    gates = geo.STRtree([Point(g["x"], g["z"]) for g in game["gates"]])
    homes = game["houses"]
    shells = [Polygon(paths(h["p"])) for h in homes]
    centres = geo.STRtree([s.representative_point() for s in shells])
    residences = defaultdict(list)
    for row in survey["buildings"]:
        if row["use"] == "1_residential":
            residences[row["lot"]].append(polygon(row))

    approaches, wings = {}, {}
    for row in survey["parcels"]:
        buildings = residences[row["lot"]]
        if row.get("clipped") or not buildings:
            continue
        yard = polygon(row)
        ids = centres.query(yard, predicate="contains")
        access = gates.query(yard, predicate="contains")
        for i in ids:
            shell, home = shells[i], homes[i]
            matches = [b for b in buildings if Polygon(b.exterior).intersection(shell).area > .95*shell.area]
            if len(matches) != 1:
                continue
            # A shared courtyard or a linked row may produce several shells
            # for one source building. Keep their existing treatment.
            if len(centres.query(Polygon(matches[0].exterior), predicate="contains")) != 1:
                continue
            key = home["key"]
            indices = list(tiled_levels(home, matches[0]))
            if indices:
                wings[key] = indices
            if len(ids) == len(buildings) == len(access) == 1 and yard.covers(shell):
                # Require a final surveyed frontage for this plot, even if a
                # legacy procedural gate also happens to lie inside a yard.
                c = yard.centroid
                seed = (round(-c.x*20)*191 + round(c.y*20)) % 65521  # frontages.fit_lines
                if game["gates"][access[0]].get("seed") != seed:
                    continue
                side = approach(home, yard, gates.geometries[access[0]], hard, screens)
                if side is not None:
                    approaches[key] = side
    return approaches, wings


if __name__ == "__main__":
    game = json.loads(subprocess.check_output(["node", "--experimental-strip-types",
                                               "scripts/map/wing-survey.ts"]))
    approaches, wings = bake(game, read(SURVEY), read(ROOT/"town.json"))
    if not approaches or not wings:
        raise ValueError("Check villa survey inputs before replacing empty maps")
    for name, data in [("approaches", approaches), ("wings", wings)]:
        text = "{\n" + ",\n".join(f'  "{k}": {json.dumps(v)}' for k, v in sorted(data.items())) + "\n}\n"
        (Path("src/villas") / f"{name}.json").write_text(text, encoding="utf8", newline="\n")
        print(name, len(data))
