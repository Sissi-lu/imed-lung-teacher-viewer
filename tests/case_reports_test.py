from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from case_reports import B203_WORKBOOK, FIELDS, SIGNS, read_b203_reports


class B203ReportsTest(unittest.TestCase):
    def test_selects_only_the_row_matching_the_actual_seg(self):
        with TemporaryDirectory() as directory:
            data_root = Path(directory)
            workbook = data_root / B203_WORKBOOK
            workbook.parent.mkdir(parents=True)
            workbook.touch()
            seg = data_root / 'Pulm/10/10.seg.nrrd'
            seg.parent.mkdir(parents=True)
            seg.touch()
            wrong_seg = data_root / 'alternate/10.seg.nrrd'
            wrong_seg.parent.mkdir()
            wrong_seg.touch()

            labels = ['病例号', 'SEG标注路径', *FIELDS.values(), *SIGNS]
            labels[labels.index('含气腔')] = '空洞'
            header = {str(i): label for i, label in enumerate(labels)}
            columns = {label: column for column, label in header.items()}

            def row(number, values):
                return str(number), {columns[key]: value for key, value in values.items()}, lambda cell: cell or ''

            rows = [
                ('2', header, lambda cell: cell or ''),
                row(3, {'病例号': '10', '强化': '明显强化'}),
                row(4, {'病例号': '10', 'SEG标注路径': str(wrong_seg), '强化': '轻度强化'}),
                row(5, {'病例号': '10', 'SEG标注路径': str(seg), '强化': '未行增强', '贴邻胸膜': '无',
                        '胸膜牵拉': '无法判断', '空洞': '无'}),
                row(6, {'病例号': '11', 'SEG标注路径': str(seg), '强化': '可见强化'}),
            ]
            with patch('case_reports._sheet_rows', return_value=iter(rows)):
                reports = read_b203_reports(data_root)

        self.assertEqual(list(reports), ['10'])
        report = reports['10']
        self.assertEqual(report['referenceAnswers'], {
            'enhance': '未行增强', 'cavity': '无',
            'signs': {'贴邻胸膜': '无', '胸膜牵拉': '无法判断', '血管集束': '', '空气支气管征': ''},
        })
        self.assertIn('第 5 行', report['structuredSource'])
        fields = {label: value for section in report['sections'] for label, value in section['rows']}
        self.assertEqual(fields, {'强化': '未行增强', '贴邻胸膜': '无', '胸膜牵拉': '无法判断', '含气腔': '无'})
