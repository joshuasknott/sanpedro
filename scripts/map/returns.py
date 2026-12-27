"""Reviewed street returns, in local metres (Catastro CP and IGN PNOA MA)."""
from shapely.geometry import LineString

# The pool fitter needs a narrower margin on this one stretch.
CALLE_7A = ((-1174.97, 944.88), (-1166.79, 936.98))

# Survey palette key and ordered knots between existing wall ends. Keep the
# original pool exclusions during entrance selection, then fit the decks to
# these walls. On 9A the small circular basin also stranded a 2 m end panel.
POOL_RETURNS = (
    (36801, (-1498.01, 2005.95), (-1492.01, 2001.85)),
    (1950, *CALLE_7A),
    (33461, (-1266.83, 1271.85), (-1262.04, 1269.22)),
    (62579, (-1086.28, 1110.48), (-1093.23, 1107.45)),
    (46353, (-1178.89, 1013.49), (-1175.94, 1016.47)),
    (40304, (-859.05, 1355.15), (-856.72, 1356.49), (-855.26, 1356.85)),
    (13574, (-754.08, 1199.15), (-750.81, 1195.82)),
)

# Short changes of direction face neither street head-on. At the 5B
# junction the separately labelled strip falls below the 2.4 m minimum.
CORNERS = (
    (1610, (-1566.65, 1383.73), (-1564.04, 1384.49)),
    (47009, (-1237.86, 926.74), (-1239.04, 927.55), (-1239.67, 927.87)),
    (46171, (-1111.34, 1343.20), (-1112.51, 1341.48)),
    (46171, (-1104.48, 1335.69), (-1103.56, 1337.06)),
    (55034, (-1016.72, 1240.96), (-1018.18, 1239.63)),
    (47403, (-993.15, 907.29), (-993.43, 905.44)),
    (33990, (-770.09, 1295.32), (-769.36, 1293.64)),
)


def fill_returns(out, dividers):
    """Close reviewed gaps after gate fitting. Return the extra length in metres."""
    starts = {tuple(row[2:4]): (name, row, profile) for name, row, profile in out}
    ends = {tuple(row[-2:]): (row, profile) for _, row, profile in out}
    metres = 0.0
    for repair in POOL_RETURNS + CORNERS:
        seed, *points = repair
        first, last = points[0], points[-1]
        if first not in ends and last not in starts:
            continue  # A partial survey can omit a whole site.
        if first not in ends or last not in starts:
            raise ValueError(f"Missing wall end at {first} or {last}")
        left, before = ends[first]
        name, right, after = starts[last]
        line = LineString(points)
        # Allow the same 16 cm simplification as frontage(), plus rounding.
        # A palette key alone does not uniquely identify a parcel.
        if after[0] != seed or not any(
            yard.boundary.buffer(.17).covers(line)
            and (repair in POOL_RETURNS or not line.dwithin(avoid, .15))
            for _, _, yard, avoid, key, _ in dividers if key == seed
        ):
            raise ValueError(f"Recheck the street return at {first}")

        # Keep the gate rows intact, including the first point used to seed
        # the gate recess. The 9A return starts at the neighbouring plot.
        if repair[1:] == CALLE_7A:
            # Continue the plain gate wall beside the narrow pool terrace.
            # Extending the opposite hedge would put its bed on the coping.
            out.append((name, [-1, 0, *first, *last], [*after[:3], 0]))
        elif before[0] == seed and left[0] < 0:
            left.extend(v for point in points[1:] for v in point)
        elif right[0] < 0:
            right[2:2] = [v for point in points[:-1] for v in point]
        else:
            raise ValueError(f"Missing blank panel at {first}")
        metres += line.length
    return metres
