"""Synthetic target selection, pre-rendering and cache integrity checks."""
import base64
from contextlib import redirect_stdout
import io
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import Mock

import numpy as np
from PIL import Image

import drills
from case_reports import SIGNS
from curriculum import DEMO
from exam import CASE_IDS


class DrillTest(unittest.TestCase):
    def setUp(self):
        ids = [str(900+i) for i in range(15)]
        self.extension = ids[:12]
        self.reserve = ids[12:14]
        self.excluded = [DEMO, *CASE_IDS, '20', ids[14]]
        reports = {}
        for i, cid in enumerate(ids + self.excluded):
            values = {k:v[i % len(v)] for k,v in drills.OPTIONS.items() if k not in SIGNS}
            values['signs'] = {k:('有' if i%2 else '无') for k in SIGNS}
            if i < 4:
                values['signs']['血管集束'] = '无法判断'
            reports[cid] = dict(referenceAnswers=values, suitability='低' if cid==ids[14] else '中')
        self.course = SimpleNamespace(reports=reports, core={'20':1}, extension=set(self.extension))

    def test_fixed_ten_and_reserve(self):
        bank = drills.select(self.course)
        self.assertEqual(bank, drills.select(self.course))
        self.assertEqual(len(bank), 10)
        for field, questions in bank.items():
            codes = {q['cid'] for q in questions}
            self.assertEqual(len(codes), 10)
            self.assertFalse(codes.intersection(self.excluded))
            self.assertTrue(all(q['answer'] in drills.OPTIONS[field] for q in questions))
            if field == '血管集束':
                self.assertTrue(set(self.reserve) <= codes)
            else:
                self.assertTrue(codes <= set(self.extension))
        del self.course.reports[self.reserve[0]]
        with self.assertRaisesRegex(ValueError,'血管集束'):
            drills.select(self.course)

    def test_offline_images_and_updated_gt(self):
        ct = np.zeros((120,160))
        mask = np.zeros_like(ct)
        mask[24:41,40:70] = 1
        pair = drills.render(ct, mask, dict(flipX=True, flipY=False))
        full = Image.open(io.BytesIO(pair[0]))
        self.assertEqual(full.getpixel((159-32,16)), (99,239,203))
        extract = Mock(return_value=pair)
        with tempfile.TemporaryDirectory() as root, redirect_stdout(io.StringIO()):
            path = Path(root)/drills.BANK
            drills.build(path, self.course, extract)
            data = drills.load_bank(path, self.course)
            self.assertEqual(len(data['images']), 100)
            self.assertLessEqual(extract.call_count, 14)
            for group in data['groups'].values():
                for item in group['items']:
                    self.assertNotIn('cid',item)
                    self.assertEqual(data['images'][item['id']],pair[0])
                    self.assertEqual(base64.b64decode(item['preview']),pair[1])
            q = drills.select(self.course)['boundary'][0]
            self.course.reports[q['cid']]['referenceAnswers']['boundary'] = '无法判断'
            with self.assertRaises(ValueError):
                drills.load_bank(path, self.course)
