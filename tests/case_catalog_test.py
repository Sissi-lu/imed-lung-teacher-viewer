from collections import Counter
import unittest

from case_catalog import (DENSITIES, DIFFICULTIES, DISPLAY_WEIGHTS,
                          select_grouped_practice_cases, select_practice_cases)


def case(density, size, suitability='中', **answers):
    return {'suitability': suitability, 'referenceAnswers': {'density': density, 'long': size, **answers}}


class CaseCatalogTest(unittest.TestCase):
    def setUp(self):
        self.cases = {
            str(1000 + group * 100 + size): case(density, str(size))
            for group, density in enumerate(DENSITIES)
            for size in range(1, 41)
        }

    def test_default_and_scaled_quotas_are_reproducible_in_tier_order(self):
        for limit, scale in [(30, 1), (60, 2)]:
            with self.subTest(limit=limit):
                selected = select_practice_cases(self.cases, limit)
                self.assertEqual(selected, select_practice_cases(dict(reversed(tuple(self.cases.items()))), limit))
                levels = [level for _, level in selected]
                self.assertEqual(levels, sorted(levels, key=DIFFICULTIES.index))
                self.assertEqual(len({cid for cid, _ in selected}), limit)
                counts = Counter((level, self.cases[cid]['referenceAnswers']['density']) for cid, level in selected)
                for level, weights in zip(DIFFICULTIES, DISPLAY_WEIGHTS):
                    self.assertEqual([counts[level, density] for density in DENSITIES],
                                     [scale * weight for weight in weights])

    def test_sizes_keep_ties_and_order_within_density(self):
        self.cases['999'] = case('实性', '10')
        selected = dict(select_practice_cases(self.cases, 200))
        self.assertEqual(selected['999'], selected['1010'])
        levels = [DIFFICULTIES.index(selected[str(1000 + size)]) for size in range(1, 41)]
        self.assertEqual(levels, sorted(levels, reverse=True))

    def test_small_pools_and_missing_size(self):
        cases = {'1': case('实性', '14'), '2': case('实性', None),
                 '3': case('其他', '24'), '4': case('软组织', 'NaN')}
        self.assertEqual(select_practice_cases(cases, 30), [('1', 'easy')])
        self.assertEqual(select_practice_cases(cases, 0), [])

    def test_first_batch_reserves_high_suitability_and_prefers_more_complete_answers(self):
        high = {'1001', '1002', '1003'}
        for cid in high:
            self.cases[cid]['suitability'] = '高'
        self.cases['1039'] = case('实性', '39', '低', shape='圆形', risk='不适用')
        self.cases['1040'] = case('实性', '40', shape='圆形', risk='不适用')
        selected = dict(select_practice_cases(self.cases))
        self.assertEqual(len(selected), 30)
        self.assertTrue(high <= selected.keys())
        self.assertIn('1040', selected)
        self.assertNotIn('1039', selected)

        self.cases['1040']['referenceAnswers']['signs'] = {'贴邻胸膜': '无法判断'}
        self.assertEqual(list(selected.items()), select_practice_cases(self.cases))

    def test_demo_is_first_and_counts_toward_the_limit(self):
        self.cases['388'] = case('纯磨玻璃', '15', '高')
        for limit in (1, 30, 60):
            with self.subTest(limit=limit):
                selected = select_practice_cases(self.cases, limit)
                self.assertEqual(selected[0], ('388', 'demo'))
                self.assertEqual(len(selected), limit)
                self.assertEqual(sum(cid == '388' for cid, _ in selected), 1)


    def test_grouped_practice_has_one_shared_demo_and_balanced_unique_modes(self):
        self.cases['388'] = case('纯磨玻璃', '15', '高')
        selected = select_grouped_practice_cases(self.cases)
        self.assertEqual(selected[0], ('388', 'demo', None))
        self.assertEqual(len(selected), 30)
        self.assertEqual(len({cid for cid, _, _ in selected}), 30)
        counts = Counter((mode, difficulty) for _, difficulty, mode in selected[1:])
        self.assertEqual([counts['learning', level] for level in DIFFICULTIES], [3, 3, 3])
        self.assertEqual([counts['application', level] for level in DIFFICULTIES], [3, 4, 3])
        self.assertEqual([counts['innovation', level] for level in DIFFICULTIES], [3, 3, 4])
        reversed_cases = dict(reversed(tuple(self.cases.items())))
        self.assertEqual(selected, select_grouped_practice_cases(reversed_cases))

    def test_grouped_practice_distributes_shortages_without_relabeling(self):
        cases = {str(n): case('实性', '14') for n in range(1, 4)}
        cases['4'] = case('实性', '14', '低')
        selected = select_grouped_practice_cases(cases)
        self.assertEqual({cid for cid, _, _ in selected}, {'1', '2', '3'})
        self.assertEqual([(level, mode) for _, level, mode in selected],
                         [('easy', 'learning'), ('easy', 'application'), ('easy', 'innovation')])
