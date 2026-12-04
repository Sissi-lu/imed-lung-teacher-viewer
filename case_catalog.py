"""Partition B203 cases by size and build the reproducible practice list."""

from decimal import Decimal, InvalidOperation
from random import Random

from case_reports import FIELDS

DIFFICULTIES = ('easy', 'medium', 'hard')
DIFFICULTY_PERCENTS = (44, 33, 23)
DENSITIES = ('实性', '部分实性', '纯磨玻璃', '软组织')
DISPLAY_WEIGHTS = ((4, 4, 3, 2), (3, 3, 3, 1), (2, 2, 2, 1))
DEFAULT_CASE_LIMIT = sum(map(sum, DISPLAY_WEIGHTS))
CASE_ORDER_SEED = 203
DEMO_CASE_ID = '388'
INCOMPLETE_ANSWERS = {None, '', '无法判断', '无法评估', '无法可靠评估', '资料不足', '资料不足待评估'}


def _size_groups(cases):
    """Fit the size cutoffs to the target percentages without splitting ties."""
    cases.sort()
    size = len(cases)
    cutoffs = [0, *(i for i in range(1, size) if cases[i - 1][0] != cases[i][0]), size]

    def distance(cuts):
        hard, easy_start = cuts
        counts = (size - easy_start, easy_start - hard, hard)
        return sum((100 * n - size * p) ** 2 for n, p in zip(counts, DIFFICULTY_PERCENTS))

    hard_end, easy_start = min(
        ((lower, upper) for lower in cutoffs for upper in cutoffs if lower <= upper),
        key=distance,
    )
    return cases[easy_start:], cases[hard_end:easy_start], cases[:hard_end]


def _allocate(count, weights, capacities, minimums=None):
    """Allocate up to count seats by proportional deficit, with capacity limits."""
    count = min(count, sum(capacities))
    seats = list(minimums) if minimums is not None else [0] * len(weights)
    weight_sum = sum(weights)
    for _ in range(count - sum(seats)):
        index = max(
            (i for i, capacity in enumerate(capacities) if seats[i] < capacity),
            key=lambda i: count * weights[i] - weight_sum * seats[i],
        )
        seats[index] += 1
    return seats


def select_practice_cases(cases, limit=DEFAULT_CASE_LIMIT, *, seed=CASE_ORDER_SEED):
    """Return (case ID, difficulty) pairs in display order.

    cases maps case IDs to B203 reports. The first batch reserves seats for
    every high-suitability case, then fills the quotas from complete answers.
    """
    pools = {density: [] for density in DENSITIES}
    for cid, report in cases.items():
        answers = report['referenceAnswers']
        density, raw_size = answers.get('density'), answers.get('long')
        if density not in pools:
            continue
        try:
            size = Decimal(raw_size)
        except (InvalidOperation, TypeError, ValueError):
            continue
        if size.is_finite() and size > 0:
            pools[density].append((size, cid))

    groups = list(zip(*(_size_groups(pools[density]) for density in DENSITIES)))
    first_batch = limit == DEFAULT_CASE_LIMIT
    if first_batch:
        groups = [
            [[case for case in pool if case[1] == DEMO_CASE_ID or cases[case[1]]['suitability'] in ('高', '中')]
             for pool in group]
            for group in groups
        ]
    required = [
        [sum(cid == DEMO_CASE_ID or (first_batch and cases[cid]['suitability'] == '高')
             for _, cid in pool) if limit else 0 for pool in group]
        for group in groups
    ]
    if sum(map(sum, required)) > limit:
        raise ValueError(f'出题适合度为高的病例超过 {limit} 例，无法全部列入首批')

    def priority(case):
        cid = case[1]
        if not first_batch:
            return cid != DEMO_CASE_ID,
        report = cases[cid]
        missing = sum(report['referenceAnswers'].get(key) in INCOMPLETE_ANSWERS for key in FIELDS)
        return cid != DEMO_CASE_ID, report['suitability'] != '高', missing

    tier_counts = _allocate(limit, DIFFICULTY_PERCENTS,
                            [sum(map(len, group)) for group in groups], list(map(sum, required)))
    rng = Random(seed)
    selected = []
    for difficulty, group, weights, count, minimums in zip(DIFFICULTIES, groups, DISPLAY_WEIGHTS, tier_counts, required):
        quotas = _allocate(count, weights, [len(pool) for pool in group], minimums)
        tier = []
        for pool, quota in zip(group, quotas):
            rng.shuffle(pool)
            pool.sort(key=priority)
            tier.extend((cid, difficulty) for _, cid in pool[:quota])
        rng.shuffle(tier)
        selected.extend(tier)
    for index, (cid, _) in enumerate(selected):
        if cid == DEMO_CASE_ID:
            selected.pop(index)
            selected.insert(0, (cid, 'demo'))
            break
    return selected
