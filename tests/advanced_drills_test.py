"""Checks for evidence selection, independent grading schemes and CT orientation."""
import base64
import io
import json
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import numpy as np
from PIL import Image

import advanced_drills as drills


class AdvancedDrillTest(unittest.TestCase):
    def test_quoted_category_requires_exact_evidence(self):
        ref = dict(risk='4C', density='实性', long='12', short='10', shape='类圆形', spiculation='无法判断')
        source = dict(source='报告', evidence='原文：4C')
        prompt = drills.report_prompt(ref, source)
        self.assertIn('12 × 10', prompt)
        self.assertNotIn('无法判断', prompt)
        self.assertNotIn('4C', prompt)
        self.assertIsNone(drills.report_prompt(ref, dict(source,evidence='原文：4')))
        self.assertIsNone(drills.report_prompt(ref, dict(source,source='项目约定')))
        self.assertNotIn('4C',drills.OPTIONS['screening'])

    def test_screening_thresholds(self):
        for density, measurements in [
            ('实性', [(5.9,None,'2'),(6,None,'3'),(8,None,'4A'),(15,None,'4B')]),
            ('纯磨玻璃', [(29.9,None,'2'),(30,None,'3')]),
            ('部分实性', [(5,3,'2'),(6,4,'3'),(10,6,'4A'),(10,8,'4B')])
        ]:
            for total,solid,grade in measurements:
                self.assertEqual(drills.baseline(density,total,solid)[0],grade)

    def test_stack_preserves_target_and_orientation(self):
        def read(i):
            return np.full((32,32),i*300-1100)
        geometry = dict(verified=True,flipX=True,flipY=True,reverseZ=True)
        frames = json.loads(drills.stack(read,1,4,geometry))
        self.assertEqual(frames.index(None),2)
        def gray(i):
            return Image.open(io.BytesIO(base64.b64decode(frames[i]))).getpixel((0,0))
        self.assertGreater(gray(0),gray(-1))
        with self.assertRaises(ValueError):
            drills.stack(read,1,4,dict(geometry,verified=False))

    def test_bank_hides_lobe_and_rejects_stale_answers(self):
        course = SimpleNamespace(reports={'101':{'referenceAnswers':{'lobe':'右上叶'}}})
        groups = {k:[dict(cid='101',answer=v[0])] for k,v in drills.OPTIONS.items()}
        def extract(cid,stack):
            return b'png',b'jpg',b'[null]' if stack else None
        with tempfile.TemporaryDirectory() as root, patch.object(drills,'select',return_value=groups):
            root = Path(root)
            drills.build(root,course,extract)
            bank = drills.load(root,course)
            item = bank['groups']['location']['items'][0]
            self.assertEqual(item['lobe'],'')
            self.assertNotIn('cid',item)
            self.assertEqual(drills.read_stack(bank,item['id']),b'[null]')
            groups['risk'][0]['answer']='4C'
            with self.assertRaises(ValueError):
                drills.load(root,course)
