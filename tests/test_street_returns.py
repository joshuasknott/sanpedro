"""Offline street return checks without imagery or cadastral caches."""
from copy import deepcopy
import unittest

from shapely.geometry import LineString, Polygon

from pools import fit, obstacles
from returns import CALLE_7A, fill_returns


def site(seed, points, avoid=Polygon()):
    yard = LineString(points).buffer(10, single_sided=True)
    return [(1, yard, yard, avoid, seed, 1)]


class StreetReturns(unittest.TestCase):
    def test_7a_keeps_entrance_and_separates_hedge_from_deck(self):
        first, last = CALLE_7A
        rows = [
            ("Calle 7A", [-1, 0, -1177.9, 947.71, *first], [1950, 1, 7, 0]),
            ("Calle 7A", [1, 5.5, *last, -1163.51, 933.81, -1158.98, 929.44, -1158.55, 929.02],
             [1950, 1, 3, 40]),
        ]
        original = deepcopy(rows)
        length = fill_returns(rows, site(1950, CALLE_7A))
        wall = LineString(CALLE_7A)
        self.assertAlmostEqual(length, wall.length)
        self.assertEqual(rows[:-1], original)
        self.assertEqual(rows[-1], ("Calle 7A", [-1, 0, *first, *last], [1950, 1, 3, 0]))

        # A narrow synthetic basin fails the usual minimum retained area.
        # Only the fitted 7A return gets the reduced margin.
        basin = wall.buffer(-4.2, single_sided=True)
        town = dict(buildings=[], roads=[], paths=[], parking=[], pitches=[], green=[],
                    fountains=[], coast=[-3600, 2800, 1600, 2800])
        game = dict(fronts=[rows[-1][1]], porches=[], fairways=[], clearings=[], streams=[], rivers=[])
        nearby = [p for p in obstacles(town, town, town, game) if p.distance(basin) < 5]
        self.assertIsNone(fit(basin, [wall.buffer(.7)]))
        _, _, rim = fit(basin, nearby)
        self.assertGreater(rim.distance(wall), .5)

    def test_corner_extends_blank_side_only(self):
        first, last = (-1016.72, 1240.96), (-1018.18, 1239.63)
        rows = [
            ("Calle 5", [1, 15, -1000, 1256, -1007.21, 1249.66, -1011.87, 1245.42, *first],
             [55034, 3, 6, 40]),
            ("Calle 5", [-1, 0, *last, -1021.09, 1236.95], [55034, 3, 4, 0]),
            ("Calle 5", [-1, 0, -1021.09, 1236.95, -1068.2, 1197.68], [43302, 1, 4, 0]),
        ]
        original = deepcopy(rows)
        with self.assertRaises(ValueError):
            fill_returns(rows, site(55034, [first, last], LineString([first, last]).buffer(.3)))
        fill_returns(rows, site(55034, [first, last]))
        self.assertEqual(rows[::2], original[::2])
        self.assertEqual(rows[1][1], [-1, 0, *first, *last, -1021.09, 1236.95])

    def test_9a_stops_at_neighbouring_parcel(self):
        first, last = (-1498.01, 2005.95), (-1492.01, 2001.85)
        rows = [
            ("Calle 9A", [-1, 0, -1502.16, 2008.78, *first], [45659, 1, 7, 0]),
            ("Calle 9A", [-1, 0, *last, -1484.97, 1997.04], [36801, 1, 0, 0]),
        ]
        neighbour = deepcopy(rows[0])
        fill_returns(rows, site(36801, [first, last]))
        self.assertEqual(rows[0], neighbour)
        self.assertEqual(rows[1][1][2:6], [*first, *last])


if __name__ == "__main__":
    unittest.main()
