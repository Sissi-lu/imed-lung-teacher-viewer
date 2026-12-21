"""B203 teaching rubric and the reviewed v1 cohort. Never send the pools to the browser."""
from dataclasses import dataclass
from decimal import Decimal, InvalidOperation
from statistics import mean

import exam
from case_reports import SIGNS

DEMO = '388'
# Stable slots 01–10, 11–20 and 21–30, including the three reserved cases per level.
PRACTICE = (('521','45','406','258','263','401','241'),
            ('80','23','4','12','379','42','30'),
            ('19','319','486','333','439','381','251'))
CHECKS = (('28','488','208'), ('1','74','442'), ('380','246','500'))
DENSITY = {'实性': 0, '软组织': 5, '纯磨玻璃': 15, '部分实性': 20}
QUOTAS = ((8,2,0,0), (5,1,1,3), (3,1,1,5))
GROUPS = (('lobe','segment','density'), ('long','short','height'),
          ('count','shape','boundary','lobulation','spiculation','cavity'),
          SIGNS, ('enhance','comparison','risk'))
LABELS = ('定位与密度', '尺寸', '数目与病灶表现', '邻近征象', '强化、对比与分级')
MIN_PRACTICE, MAX_PRACTICE, REQUIRED, PASS = 4, 7, 90, 80


def difficulty(a):
    try:
        length = Decimal(str(a.get('long')))
    except InvalidOperation:
        return None
    shape = a.get('shape')
    if (not length.is_finite() or length <= 0 or a.get('density') not in DENSITY
            or shape not in ('圆形','类圆形','椭圆形','不规则形','楔形')
            or a.get('boundary') not in ('清楚','模糊') or a.get('cavity') not in ('有','无')):
        return None
    size = min(40, max(0, Decimal('1.6') * (30-length)))
    outline = 20 * (a['boundary']=='模糊') + 10 * (shape in ('不规则形','楔形'))
    return float(size + outline + DENSITY[a['density']] + 10 * (a['cavity']=='有'))


def level(score):
    return None if score is None else 1 + (score >= 25) + (score >= 50)


def valid(value):
    return str(value or '').strip() not in exam.INDETERMINATE


@dataclass(frozen=True)
class Candidate:
    cid: str
    density: str
    score: float
    core: int
    extra: int
    suitability: str

    def rank(self):
        return -self.core, -self.extra, self.suitability != '高', int(self.cid)


def candidates(reports):
    pool = []
    for cid, report in reports.items():
        if cid in (DEMO, *exam.CASE_IDS) or report.get('suitability') not in ('中','高'):
            continue
        a = report['referenceAnswers']
        score = difficulty(a)
        if score is None:
            continue
        values = {**a, **a.get('signs', {})}
        counts = [sum(valid(values.get(key)) for key in group) for group in GROUPS]
        pool.append(Candidate(cid, a['density'], score, sum(counts[:3]), sum(counts[3:]), report['suitability']))
    return sorted(pool, key=lambda x: (level(x.score), x.rank()))


def shortlist(pool):
    """Reproduce selection for audits. Do not silently replace assigned cases on a data edit."""
    return {x.cid for n, quotas in enumerate(QUOTAS, 1)
            for density, count in zip(DENSITY, quotas)
            for x in [c for c in pool if level(c.score)==n and c.density==density][:count]}


def competencies(answers, ref, annotation):
    scores = []
    for group in GROUPS:
        if group is SIGNS:
            selected = answers.get('signs') or []
            checks = [float((k in selected) == (ref['signs'].get(k)=='有'))
                      for k in group if valid(ref.get('signs',{}).get(k))]
        else:
            checks = [exam._matches(k, answers.get(k), ref[k]) for k in group if valid(ref.get(k))]
        scores.append(mean(checks) if checks else None)
    scores[0] = (annotation / 25 + scores[0]) / 2
    return [None if x is None else round(100*x, 2) for x in scores]


def progress(results):
    # One perfect case earns 25% per skill. Square accuracy to reward mastery.
    skills = [[r['skills'][i] for r in results if r['skills'][i] is not None] for i in range(5)]
    xp = [min(100, round(sum(25*(v/100)**2 for v in group), 2)) for group in skills]
    total = round(mean(xp), 2)
    count = len(results)
    return dict(count=count, xp=xp, total=total,
                ready=count>=MAX_PRACTICE or (count>=MIN_PRACTICE and total>=REQUIRED))
