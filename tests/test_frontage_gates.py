"""Exercise reviewed entrances without the private parcel or imagery caches."""
import unittest
from unittest.mock import patch

from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon, box

import frontages


def fit(name, line, avoid=Polygon()):
    garden = box(*line.bounds).buffer(25)
    lot = (1, garden, [(name, line)], [{}], garden, avoid)
    paving = (lambda *_: 0, None, None)
    with (
        patch.object(frontages, "compounds", return_value=[lot]),
        patch.object(frontages, "cover", return_value=paving),
        patch("builtins.print"),
    ):
        rows, _ = frontages.fit_lines({"paths": []}, {}, {})
    return [row for _, row, _ in rows]


class ReviewedGates(unittest.TestCase):
    def test_calle_14_split_is_between_splays(self):
        line = LineString([(-1458.45, 1014.25), (-1474.92, 985.06)])
        main, side = fit("Calle 14", line)
        self.assertEqual((main[0], side[:2]), (1, [1, 3.1]))
        self.assertEqual(main[-2:], side[2:4])
        start = line.project(Point(main[-4:-2]))
        join = line.project(Point(main[-2:]))
        end = line.project(Point(side[4:6]))
        self.assertGreater(end - start, 1.1)
        self.assertAlmostEqual(join - start, end - join, delta=.02)

    def test_nearby_unpaired_marks_still_require_normal_spacing(self):
        line = LineString([(0, 20), (0, 0)])
        hints = [(Point(0, z), -1, 0, 3) for z in (6, 13)]
        with patch.object(frontages, "observations", return_value=hints):
            row, = fit("Calle 8", line)
        self.assertEqual(row[0], 1)

    def test_calle_7c_returns_and_obstacle(self):
        line = LineString([(-1226.17, 962.27), (-1222.84, 967.0)])
        row, = fit("Calle 7C", line)
        self.assertEqual(row[:2], [1, 3.1])
        self.assertGreaterEqual(Point(row[2:4]).distance(Point(row[4:6])), .45)
        self.assertGreaterEqual(Point(row[6:8]).distance(Point(row[8:])), .45)
        blocked, = fit("Calle 7C", line, Point(-1223.7, 964.2).buffer(.5))
        self.assertEqual(blocked[0], -1)

    def test_calle_5_bend_reaches_arch_only_on_its_surveyed_boundary(self):
        corner = (-847.862, 1371.228)
        parcel = Polygon([corner, (-867.227, 1384.999), (-837, 1393)])
        roads = STRtree([LineString([(-850.88, 1367.85), (-854, 1363)])])
        (_, line), = frontages.frontage(parcel, roads, [(2, "Calle 5")])
        self.assertEqual(line.coords[-1], (-858.03, 1378.46))
        row, = fit("Calle 5", line)
        self.assertEqual(row[4:8], [-849.78, 1372.59, -854.91, 1376.24])
        (_, other), = frontages.frontage(parcel, roads, [(2, "Calle 8")])
        self.assertLess(other.length, 4)


if __name__ == "__main__":
    unittest.main()
