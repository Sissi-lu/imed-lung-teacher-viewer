"""Read case report workbooks and associate B203 targets with deployed SEG files."""

from pathlib import Path
import posixpath
import re
import xml.etree.ElementTree as ET
from zipfile import ZipFile


DEFAULT_DATA_ROOT = Path('/data5/zhangzhixuan/Med3DVLM/data')
ORIGINAL_WORKBOOK = '0512勾画影像检查报告.xlsx'
B203_WORKBOOK = Path('derived/lung_form_v4/B203_结节与出题适合度.xlsx')
B203_GRADING_POLICY = B203_WORKBOOK.with_name('teaching-grading-policy.js')
SHEET = '病灶清单'
FIELDS = {
    'count': '结节数目', 'lobe': '肺叶', 'segment': '肺段', 'density': '密度类型',
    'long': '长径', 'short': '短径', 'height': '上下径', 'shape': '形态',
    'boundary': '边界', 'lobulation': '分叶', 'spiculation': '毛刺',
    'enhance': '强化', 'comparison': '既往对比', 'risk': 'Lu-RADS', 'cavity': '含气腔',
}
SIGNS = ('贴邻胸膜', '胸膜牵拉', '血管集束', '空气支气管征')
REPORT_GROUPS = {
    '数目、定位与密度': ('结节数目', '肺叶', '肺段', '密度类型'),
    '尺寸（mm）': ('长径', '短径', '上下径'),
    '病灶表现': ('含气腔', '形态', '边界', '分叶', '毛刺'),
    '邻近征象': SIGNS,
    '强化、对比与分级': ('强化', '既往对比', 'Lu-RADS'),
}


def _sheet_rows(path, sheet_name):
    with ZipFile(path) as book:
        sheets = ET.fromstring(book.read('xl/workbook.xml')).findall('.//{*}sheet')
        sheet = next((element for element in sheets if element.get('name') == sheet_name), None)
        if sheet is None:
            raise ValueError(f'{path.name} 缺少「{sheet_name}」工作表')
        relation_id = next(value for name, value in sheet.attrib.items() if name.endswith('}id'))
        relations = ET.fromstring(book.read('xl/_rels/workbook.xml.rels'))
        target = next(item.attrib['Target'] for item in relations if item.get('Id') == relation_id)
        worksheet = target.lstrip('/') if target.startswith('/') else posixpath.normpath('xl/' + target)

        def cell_text(node):
            return ''.join(t.text or '' for t in node.iterfind('.//{*}t'))

        shared = []
        if 'xl/sharedStrings.xml' in book.namelist():
            shared = [cell_text(item) for item in ET.fromstring(book.read('xl/sharedStrings.xml'))]

        def read_cell(cell):
            if cell is None:
                return ''
            value = cell.findtext('{*}v', '')
            if cell.get('t') == 'inlineStr':
                value = cell_text(cell)
            elif cell.get('t') == 's':
                value = shared[int(value)]
            return value

        for row in ET.fromstring(book.read(worksheet)).iterfind('.//{*}sheetData/{*}row'):
            cells = {re.sub(r'\d', '', cell.attrib['r']): cell for cell in row.findall('{*}c')}
            yield row.attrib['r'], cells, read_cell


def read_original_reports(data_root):
    reports = {}
    for row_number, cells, read_cell in _sheet_rows(data_root / ORIGINAL_WORKBOOK, 'Sheet3'):
        cid = read_cell(cells.get('L')).strip()
        if cid.isdigit():
            reports[str(int(cid))] = {
                **{column: read_cell(cell) for column, cell in cells.items()},
                'row': row_number,
            }
    return reports


def read_b203_reports(data_root):
    path = data_root / B203_WORKBOOK
    if not path.is_file():
        return {}

    rows = _sheet_rows(path, SHEET)
    required = {'病例号', 'SEG标注路径', *FIELDS.values(), *SIGNS}
    for _, cells, read_cell in rows:
        columns = {read_cell(cell).strip(): column for column, cell in cells.items()}
        # The original B203 header describes both cavities and cystic airspaces.
        if '空洞' in columns:
            columns.setdefault('含气腔', columns['空洞'])
        if required <= columns.keys():
            break
    else:
        raise ValueError('B203 出题表缺少所需表头')

    reports = {}
    for row_number, cells, read_cell in rows:
        cid = read_cell(cells.get(columns['病例号'])).strip()
        seg = read_cell(cells.get(columns['SEG标注路径'])).strip()
        if not re.fullmatch(r'[0-9]+', cid) or not seg:
            continue

        actual_seg = data_root / 'Pulm' / cid / (cid + '.seg.nrrd')
        sheet_seg = Path(seg)
        if not sheet_seg.is_absolute() or not actual_seg.is_file() or sheet_seg.resolve() != actual_seg.resolve():
            continue
        if cid in reports:
            raise ValueError(f'B203 出题表中病例 {cid} 有多个匹配实际 SEG 的目标行')

        labels = required - {'病例号', 'SEG标注路径'}
        values = {label: read_cell(cells.get(columns[label])).strip() for label in labels}
        answers = {key: values[label] for key, label in FIELDS.items() if values[label]}
        answers['signs'] = {label: values[label] for label in SIGNS}
        sections = []
        for title, labels in REPORT_GROUPS.items():
            fields = [[label, values[label]] for label in labels if values[label]]
            if fields:
                sections.append({'title': title, 'rows': fields})

        reports[cid] = {
            'sections': sections,
            'structuredSource': f'{path.name} · {SHEET}第 {row_number} 行',
            'referenceAnswers': answers,
            'suitability': read_cell(cells.get(columns.get('出题适合度'))).strip(),
        }
    return reports
