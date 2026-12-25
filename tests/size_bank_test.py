import random
import unittest
from importlib.util import find_spec

import numpy as np
import size_bank


class SizeQuestions(unittest.TestCase):
    @unittest.skipUnless(find_spec('skimage') and find_spec('scipy'), 'offline dependencies')
    def test_physical_axes(self):
        y, x = np.mgrid[-25:26, -25:26]
        lengths, ends, _ = size_bank.axes(x*x + y*y <= 100, [1, .5])
        np.testing.assert_allclose(lengths, [21, 10.5], atol=.01)
        a, b = (ends[:, 1] - ends[:, 0]) * [1, .5]
        self.assertAlmostEqual(a @ b, 0)

    def test_height_margin(self):
        for slot in range(4):
            q = dict(kind='height', values=[15], report=[17])
            choices, answer = size_bank.choices(q, random.Random(slot), slot)
            self.assertEqual(choices[slot], '17 mm')
            self.assertEqual(len(set(choices)), 4)
            for option in choices:
                if option != answer:
                    self.assertGreater(abs(float(option.split()[0])-15), 2.5)

    def test_distinct_cases(self):
        pool = [dict(cid=i, error=.05 if i < 10 else .15) for i in range(12)]
        chosen = size_bank.choose(dict(axial=pool, height=pool))
        self.assertEqual({q['cid'] for q in chosen}, set(range(10)))
