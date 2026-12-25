"""Synthetic cohort, with no dependencies on clinical files or external services."""
import gzip
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from account_store import ApiError, Store
import curriculum as plan
import exam
from rounds import Course
from case_reports import SIGNS


def report(n=1):
    fields = dict(long=('26','12','5')[n-1], short='4', height='6', count='多发',
                  density='实性', lobe='右上叶', segment='前段', cavity='无', shape='类圆形',
                  boundary='模糊' if n==3 else '清楚', lobulation='无', spiculation='无',
                  risk='不适用', enhance='无法判断', comparison='增大',
                  signs={s:'无' for s in SIGNS})
    return dict(referenceAnswers=fields, suitability='中')


class RoundsTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.store = Store(self.temp.name)
        self.user = dict(id='student', role='user')
        self.other = dict(id='other', role='user')
        reports = {cid:report(n+1) for n in range(3)
                   for cid in plan.PRACTICE[n]+plan.CHECKS[n]}
        reports.update({cid:report() for cid in (plan.DEMO,*exam.CASE_IDS,'900','901')})
        reports['901']['referenceAnswers']['shape']='无法判断'
        self.course = Course(self.store, reports, self.temp.name)

    def test_assessment_mode_access(self):
        user = dict(id='instructor', role='admin')
        for level, allowed in enumerate([['learning'], ['application'], ['application']], 1):
            q = self.course.draw(user, level)
            for mode in ('learning', 'application', 'innovation'):
                if mode in allowed:
                    self.assertEqual(self.course.validate_mode(user, q['id'], mode), 'check')
                else:
                    with self.assertRaises(ApiError):
                        self.course.assess(user, dict(caseId=q['id'],token=q['token'],mode=mode), None)
            with self.assertRaises(ApiError):
                self.course.authorize(user, q['id'], practice=True)

    def test_blind_point_check(self):
        user = dict(id='instructor', role='admin')
        ref = report()['referenceAnswers']
        def load(cid):
            return dict(meta=dict(referenceAnswers=ref, hasMask=True), mask=gzip.compress(bytes([0,1])))
        for point, expected in ((0,75), (1,100)):
            q = self.course.draw(user, 1)
            data = dict(caseId=q['id'], token=q['token'], mode='learning', answers={**ref,'signs':[]},
                        findings='观察', diagnosis='诊断')
            for bad in (None, True, -1, 2, 1.5, '1'):
                with self.assertRaises(ApiError):
                    self.course.assess(user, dict(data,pointIndex=bad), load)
            data['pointIndex'] = point
            with self.assertRaises(ApiError):
                exam.grade(data, load)
            self.assertEqual(self.course.assess(user, data, load), dict(score=expected))
            with self.assertRaises(ApiError):
                self.course.assess(user, data, load)

    def test_formula(self):
        a=report()['referenceAnswers']
        a.update(long='43',shape='不规则形',density='软组织')
        self.assertEqual(plan.difficulty(a),15)
        a['cavity']='有'
        self.assertEqual(plan.difficulty(a),25)
        self.assertEqual(plan.level(25),2)
        self.assertEqual(plan.level(50),3)
        a.update(long='8',density='纯磨玻璃',shape='圆形',cavity='无')
        self.assertEqual(plan.difficulty(a),50.2)
        a.update(density='其他')
        self.assertIsNone(plan.difficulty(a))
        a.update(density='实性',boundary='无法判断')
        self.assertIsNone(plan.difficulty(a))

    def test_uncertain_gt(self):
        ref=report()['referenceAnswers']
        ref.update(signs={s:'无法判断' for s in SIGNS},comparison='资料不足')
        result=plan.competencies({**ref,'signs':[]},ref,25)
        self.assertEqual(result,[100,100,100,None,100])
        self.assertEqual(plan.candidates({'7':dict(referenceAnswers=ref,suitability='高')})[0].extra,1)

    def test_experience(self):
        good=dict(skills=[100]*5)
        weak=dict(skills=[40]*5)
        self.assertFalse(plan.progress([good]*3)['ready'])
        self.assertTrue(plan.progress([good]*4)['ready'])
        self.assertFalse(plan.progress([weak]*6)['ready'])
        self.assertTrue(plan.progress([weak]*7)['ready'])

    def test_level_modes(self):
        user = dict(id='instructor', role='admin')
        expected = (('learning', 'application'), ('learning',),
                    ('application',), ('application',))
        self.assertEqual(self.course.catalog(user)['training']['levelModes'], expected)
        for level, allowed in enumerate(expected):
            ids = [plan.DEMO, '900'] if not level else [plan.PRACTICE[level-1][0], plan.CHECKS[level-1][0]]
            for cid in ids:
                for mode in (*expected[0], 'innovation'):
                    with self.subTest(case=cid, mode=mode):
                        if mode in allowed:
                            self.course.validate_mode(user, cid, mode)
                        else:
                            with self.assertRaisesRegex(ApiError, '不支持此标注方式'):
                                self.course.validate_mode(user, cid, mode)
        self.assertEqual(self.course.catalog(user)['training']['examModes'], ('application',))
        self.course.validate_mode(user, exam.CASE_IDS[0], 'application')
        for mode in ('learning', 'innovation'):
            with self.assertRaises(ApiError):
                self.course.validate_mode(user, exam.CASE_IDS[0], mode)

    def test_growth(self):
        cases = {str(i):dict(skills=[i*10, None, 90, 80, 60]) for i in range(6)}
        self.assertIsNone(self.course.growth({})['skills'][0]['score'])
        self.assertIsNone(self.course.growth(dict(list(cases.items())[:5]))['skills'][0]['change'])
        summary = self.course.growth(cases)
        self.assertEqual(summary['skills'][0]['change'], 30)
        self.assertIsNone(summary['skills'][1]['score'])
        self.assertEqual(summary['skills'][2]['change'], 0)
        cases['0'] = dict(skills=[30, None, 90, 80, 60])
        self.assertEqual(self.course.growth(cases)['skills'][0]['change'], 20)

    def finish(self, cid):
        mode = 'learning' if cid == plan.DEMO or cid in plan.PRACTICE[0] else 'application'
        if cid==plan.DEMO:
            payload=dict(caseId=cid,mode=mode,sliceIndex=0,anonymousSession='test',
                         localization=dict(outcome='hit',clicks=[dict(index=0)]))
            data=dict(caseId=cid,mode=mode,answers={'lobe':'右肺上叶'},findings='练习',diagnosis='练习',demoAnnotation=payload)
            image=dict(meta=dict(dims=[1,1,1],maskVoxels=1),ct=gzip.compress(bytes(2)),mask=gzip.compress(bytes([1])))
            return self.course.finish(self.user,data,lambda cid:image)
        sid='test'+cid
        folder=Path(self.temp.name)/sid
        folder.mkdir(exist_ok=True)
        self.store.own_resource(sid,self.user,'submission')
        (folder/'submission.json').write_text(json.dumps(dict(caseId=cid, mode=mode,
            passed=True, applicable=True, score=25, localization=dict(outcome='hit',clicks=[dict(index=0)]))))
        ref=self.course.reports[cid]['referenceAnswers']
        data=dict(caseId=cid, mode=mode, answers={**ref,'signs':[]},
                  findings='练习',diagnosis='练习', submissionId=sid)
        return self.course.finish(self.user,data,lambda cid:dict(mask=gzip.compress(bytes([1]))))

    @patch('exam.grade',return_value=80)
    def test_three_levels(self, grade):
        c,u=self.course,self.user
        self.finish(plan.DEMO)
        self.assertEqual(len(c.catalog(u)['cases']),14)
        with self.assertRaises(ApiError):
            c.draw(u)
        with self.assertRaises(ApiError):
            c.authorize(u,'900')
        for n in range(3):
            with self.assertRaises(ApiError):
                c.authorize(u,plan.CHECKS[n][0])
            for cid in plan.PRACTICE[n][:4]:
                self.finish(cid)
            again=self.finish(cid)
            recent=c.catalog(u)['training']['recent']
            self.assertEqual(recent, list(plan.PRACTICE[n][1:4])[::-1])
            self.finish(plan.PRACTICE[n][0])
            self.assertEqual(c.catalog(u)['training']['recent'],[plan.PRACTICE[n][0],*recent[:2]])
            self.assertEqual((again['count'],again['gain']),(4,0))
            question=c.draw(u)
            self.assertEqual(c.draw(u),question)
            self.assertIn(question['id'],plan.CHECKS[n])
            with self.assertRaises(ApiError):
                c.authorize(u,question['id'],practice=True)
            with self.assertRaises(ApiError):
                c.authorize(self.other,question['id'])
            grade.return_value=79.9
            data=dict(caseId=question['id'],token=question['token'],mode=('learning','application','application')[n])
            self.assertEqual(c.assess(u,data,None), {'score':79.9})
            retry=c.draw(u)
            self.assertNotEqual(retry['id'],question['id'])
            grade.return_value=80
            with self.assertRaises(ApiError):
                c.assess(u,data,None)
            submitted=dict(caseId=retry['id'],token=retry['token'],mode=data['mode'])
            self.assertEqual(c.assess(u,submitted,None), {'score':80})
            with self.assertRaises(ApiError):
                c.assess(u,submitted,None)
            for cid in plan.CHECKS[n]:
                self.assertEqual(c.authorize(u,cid),'review')
                with self.assertRaises(ApiError):
                    c.authorize(u,cid,practice=True)
                self.assertEqual(c.assess(u,dict(caseId=cid,mode=data['mode']),None), {'score':80})
        self.assertEqual(c.authorize(u,'900'),'extension')
        self.assertEqual(c.catalog(u)['training']['passed'],3)
        self.assertEqual(c.catalog(self.other)['training']['passed'],0)
        with self.assertRaises(ApiError):
            c.authorize(u,'901')

    @patch('exam.grade',side_effect=[61,83])
    def test_repeat_exam(self, grade):
        for score in (61,83):
            self.assertEqual(self.course.assess(self.user,{'caseId':'483'},None),{'score':score})
        status=self.course.catalog(self.user)['training']
        self.assertEqual(status['examScores'],{'483':83})
        self.assertEqual(status['levels'][0]['count'],0)
        with self.assertRaises(ApiError):
            self.course.authorize(self.user,'483',practice=True)

    def test_demo_unlock_and_account_isolation(self):
        c,u=self.course,self.user
        self.assertEqual(len(c.catalog(u)['cases']),7)
        with self.assertRaises(ApiError):
            c.authorize(u,'521')
        with self.assertRaises(ApiError):
            c.finish(u,{'caseId':plan.DEMO,'answers':{},'findings':'观察','diagnosis':'诊断'},None)
        self.assertEqual(self.finish(plan.DEMO),{'demoDone':True})
        self.assertEqual(self.finish(plan.DEMO),{'demoDone':True})
        self.assertIsNone(self.store.get_progress(u,'case:'+plan.DEMO+':learning')['value'])
        self.assertFalse(list(Path(self.temp.name).rglob('submission.json')))
        self.assertEqual(c.authorize(u,'521'),'practice')
        self.assertEqual(c.catalog(u)['training']['completed'],0)
        self.assertFalse(c.catalog(self.other)['training']['demoDone'])
        with self.assertRaises(ApiError):
            c.draw(u,3)

    @patch('exam.grade',return_value=88)
    def test_admin_access_all_levels(self, grade):
        c,u=self.course,dict(id='teacher',role='admin')
        self.assertEqual(c.authorize(u,'900'),'extension')
        for group in plan.PRACTICE:
            c.authorize(u,group[0],practice=True)
        for group in plan.CHECKS:
            with self.assertRaises(ApiError):
                c.authorize(u,group[0],practice=True)
        q=c.draw(u,3)
        self.assertIn(q['id'],plan.CHECKS[2])
        with self.assertRaises(ApiError):
            c.authorize(u,q['id'],practice=True)
        c.assess(u,dict(caseId=q['id'],token=q['token']),None)
        self.assertEqual(c.authorize(u,q['id']),'review')
        self.assertEqual(c.catalog(u)['training']['lastChecks'],{3:88})
        self.assertEqual(c.catalog(u)['training']['passed'],0)

    def test_legacy_state(self):
        with self.course.state(self.user,True) as state:
            del state['examScores'], state['demoDone']
            state.update(exams=dict(pre={'483':60},post={'483':70},free={'81':90}),passed=1)
        t=self.course.catalog(self.user)['training']
        self.assertEqual(t['examScores'],{'483':70,'81':90})
        self.assertFalse(t['demoDone'])
        self.finish(plan.DEMO)
        self.assertEqual(self.course.authorize(self.user,'80'),'practice')
