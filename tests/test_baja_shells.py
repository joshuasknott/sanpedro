"""Regression tests for the old-block assignment step. No WFS inputs required."""
import unittest

from shapely.geometry import box
from baja import select_shells


def roof(*matches):
    return (None, None, 1, matches)


class Replacements(unittest.TestCase):
    blocks = [box(0, 0, 69, 26), box(0, 0, 10, 10)]

    def test_outbuilding_does_not_replace_a_preserved_block(self):
        main, outbuilding = roof((638, 0)), roof((6.14, 0))
        self.assertEqual(select_shells([main, outbuilding], self.blocks, set()), [])
        self.assertEqual(select_shells([main, outbuilding], self.blocks, {0}), [main, outbuilding])

    def test_recompute_after_rejecting_a_linked_roof(self):
        shared, side = roof((8, 0), (71, 1)), roof((9, 1))
        self.assertEqual(select_shells([shared, side], self.blocks, set()), [])

    def test_two_compatible_homes_may_replace_the_same_footprint(self):
        homes = [roof((41, 1)), roof((47, 1))]
        self.assertEqual(select_shells(homes, self.blocks, set()), homes)


if __name__ == "__main__":
    unittest.main()
