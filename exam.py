"""Private case catalog and score-only submissions for the exam."""

import gzip
import math

from account_store import ApiError
from case_reports import FIELDS, SIGNS
from practice_api import submit as grade_annotation

CASE_IDS = ('483', '81', '397', '310', '283', '431')
INDETERMINATE = {'', '无法判断', '无法评估', '无法可靠评估', '资料不足', '资料不足待评估'}
MEASUREMENTS = {'long', 'short', 'height'}
PUBLIC_FIELDS = ('caseId', 'dims', 'spacing', 'displayGeometry', 'orientationVerified',
                 'patientAge', 'patientSex')


def is_exam_case(case_id):
    return str(case_id).lstrip('0') in CASE_IDS


def catalog(eligible):
    return [{'id': cid, 'examId': '', 'difficulty': 'exam'}
            for cid in CASE_IDS if cid in eligible]


def open_store(store):
    with store.db() as db:
        db.execute('''CREATE TABLE IF NOT EXISTS exam_scores (
            user_id TEXT NOT NULL, case_id TEXT NOT NULL, score REAL NOT NULL,
            PRIMARY KEY (user_id, case_id)
        )''')


def existing_score(store, user, case_id):
    with store.db() as db:
        row = db.execute('SELECT score FROM exam_scores WHERE user_id=? AND case_id=?',
                         (user['id'], case_id)).fetchone()
    return row['score'] if row else None


def public_metadata(meta, store, user, case_id):
    return {**{field: meta[field] for field in PUBLIC_FIELDS if field in meta},
            'examId': '考试病例', 'exam': True,
            'examScore': existing_score(store, user, case_id)}


def practice_only(case_id):
    if is_exam_case(case_id):
        raise ApiError('考试病例不提供练习评估或参考标注', 403)


def preview_practice(data, load):
    practice_only(data.get('caseId'))
    return grade_annotation(data, load)


def _text(value):
    return str(value).strip() if type(value) in (str, int, float) else ''


def _matches(field, answer, reference):
    if field not in MEASUREMENTS:
        return float(_text(answer) == reference)
    try:
        value = float(_text(answer))
        return float(math.isfinite(value) and abs(value - float(reference)) <= 0.5)
    except ValueError:
        return 0.0


def report_score(answers, reference, maximum=75):
    """Use the practice report rubric without creating feedback or comparisons."""
    completed = sum(bool(_text(answers.get(field))) for field in FIELDS)
    matches = []
    for field in FIELDS:
        expected = _text(reference.get(field))
        if expected not in INDETERMINATE:
            matches.append(_matches(field, answers.get(field), expected))
    signs = reference.get('signs')
    selected = answers.get('signs')
    selected = selected if isinstance(selected, list) else []
    if signs or selected:
        completed += 1
    if signs:
        matches.append(sum((sign in selected) == (signs.get(sign) == '有')
                           for sign in SIGNS) / len(SIGNS))
    completeness = completed / (len(FIELDS) + 1)
    if not matches:
        return maximum * completeness
    return maximum / 2 * (completeness + sum(matches) / len(matches))


def grade(data, load, *, point_check=False):
    case_id = str(data.get('caseId',''))
    mode = data.get('mode', 'application')
    if point_check:
        if mode != 'learning':
            raise ApiError('初级考核仅支持学习模式')
    elif mode not in ('application', 'innovation'):
        raise ApiError('请使用考试页面提供的标注方式')
    answers = data.get('answers')
    if not isinstance(answers, dict) or not all(
        isinstance(data.get(field), str) and data[field].strip()
        for field in ('findings', 'diagnosis')
    ):
        raise ApiError('请完成结构化问答、影像所见和诊断意见')
    result = load(case_id)
    reference = result['meta'].get('referenceAnswers')
    if not reference or not result['meta'].get('hasMask'):
        raise ApiError('考试病例暂不可用', 503)
    if point_check:
        # Only the final native voxel is scored. Never return per-click feedback.
        index = data.get('pointIndex')
        mask = gzip.decompress(result['mask'])
        if type(index) is not int or not 0 <= index < len(mask):
            raise ApiError('请在影像内选择一个定位点')
        annotation = 25 if mask[index] else 0
    else:
        grading = grade_annotation(
            {'caseId': case_id, 'mode': mode, 'anonymousSession': 'exam',
             'sliceIndex': data.get('sliceIndex'), 'polygons': data.get('polygons'),
             'groups': data.get('groups'), 'maskPng': data.get('maskPng')},
            lambda _: result,
        )
        annotation = grading['dice'] * 25
    total = math.floor((report_score(answers, reference) + annotation) * 10 + .5) / 10
    return total


def submit(data, load, store, user):
    case_id = str(data.get('caseId', ''))
    if case_id not in CASE_IDS:
        raise ApiError('考试病例不存在', 404)
    total = grade(data, load)
    with store.db() as db:
        db.execute('''INSERT INTO exam_scores VALUES (?, ?, ?)
                      ON CONFLICT(user_id, case_id) DO UPDATE SET score=excluded.score''',
                   (user['id'], case_id, total))
    return {'score': total}
