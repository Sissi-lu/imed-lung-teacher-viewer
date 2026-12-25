"""Per-account training, protected assessment attempts and repeatable exams."""
import gzip
import json
import secrets
from contextlib import contextmanager
import math
from pathlib import Path
from statistics import mean

import exam
import curriculum as plan
from account_store import ApiError
from case_reports import FIELDS

KEY = 'rounds:v1'
# Demo, Lv.1, Lv.2, Lv.3. The first choice is the default.
# Historical IDs: application = manual polygon, innovation = SAM.
SAM_ENABLED = False
SAM_MODES = ('innovation',) if SAM_ENABLED else ()
EXAM_MODES = ('application',) + SAM_MODES
LEVEL_MODES = (('learning', 'application') + SAM_MODES, ('learning',),
               ('application',), ('application',) + SAM_MODES)



class Course:
    def __init__(self, store, reports, output):
        self.store, self.reports, self.output = store, reports, Path(output)
        pool = plan.candidates(reports)
        self.core = {}
        for i, (practice, checks) in enumerate(zip(plan.PRACTICE, plan.CHECKS)):
            for j, cid in enumerate(practice + checks):
                self.core[cid] = (i+1, 10*i+j+1, cid in checks)
        self.extension = {c.cid: (plan.level(c.score), j)
                          for j,c in enumerate((x for x in pool if x.cid not in self.core), 1)}
        self.available = {x.cid for x in pool if x.core==12 and x.cid in self.core
                          and self.core[x.cid][0]==plan.level(x.score)}
        missing = set(self.core)-self.available | ({plan.DEMO,*exam.CASE_IDS}-reports.keys())
        if missing:
            print('请复核训练题库，缺失或分级变化的病例', sorted(missing), flush=True)

    @contextmanager
    def state(self, user, write=False):
        with self.store.db() as db:
            if write:
                db.execute('BEGIN IMMEDIATE')
            row = db.execute('SELECT value,revision FROM progress WHERE user_id=? AND key=?',
                             (user['id'],KEY)).fetchone()
            state = json.loads(row['value']) if row else dict(
                passed=0, results={}, active=None, last=None, history=[],
                demoDone=False, examScores={})
            # Existing exam records remain intact. Prefer the latest free attempt.
            if 'examScores' not in state:
                previous = state.get('exams', {})
                state['examScores'] = {cid:score for phase in ('pre','post','free')
                                       for cid,score in previous.get(phase,{}).items()}
            state.setdefault('demoDone',False)
            yield state
            if write:
                self.store.put_progress(db,user,KEY,state,row['revision'] if row else 0)

    def role(self, state, cid, user):
        if cid not in self.reports:
            return None
        if cid == plan.DEMO:
            return 'demo'
        if cid in exam.CASE_IDS:
            return 'exam'
        admin = user.get('role') == 'admin'
        if not admin and not state['demoDone']:
            return None
        if cid in self.extension and (admin or state['passed']==3):
            return 'extension'
        if cid in self.available:
            lv, _, reserved = self.core[cid]
            if admin:
                if (state['active'] or {}).get('id') == cid:
                    return 'check'
                return 'review' if reserved else 'practice'
            if lv <= state['passed']:
                return 'review' if reserved else 'practice'
            if lv == state['passed']+1:
                if not reserved:
                    return 'practice'
                if (state['active'] or {}).get('id') == cid:
                    return 'check'
        return None

    def authorize(self, user, cid, practice=False):
        if cid.startswith('upload_'):
            return 'upload'
        with self.state(user) as state:
            role = self.role(state,cid,user)
        if not role or (practice and role in ('exam','check','review')):
            raise ApiError('此病例尚未开放',403)
        return role

    def validate_mode(self, user, cid, mode, *, practice=False):
        role = self.authorize(user, cid, practice=practice)
        if role in ('practice', 'review', 'check'):
            allowed = LEVEL_MODES[self.core[cid][0]]
        elif role == 'exam':
            allowed = EXAM_MODES
        else:
            allowed = LEVEL_MODES[0]
        if mode not in allowed:
            raise ApiError('该病例不支持此标注方式，请返回阅片练习重新选择', 403)
        return role

    @staticmethod
    def growth(results):
        # Results keep first-completion order. Retries update that case in place.
        cases = list(results.values())
        skills = []
        for i, label in enumerate(plan.LABELS):
            def scores(group):
                return [case['skills'][i] for case in group if case['skills'][i] is not None]
            values = scores(cases)
            recent, prior = scores(cases[-3:]), scores(cases[-6:-3])
            skills.append(dict(label=label, count=len(values),
                               score=round(mean(values), 1) if values else None,
                               change=round(mean(recent)-mean(prior), 1)
                               if len(recent)==len(prior)==3 else None))
        return dict(count=len(cases), skills=skills)

    def describe(self, state):
        results = state['results']
        levels = [plan.progress([results[c] for c in group if c in results])
                  for group in plan.PRACTICE]
        skills = []
        for i, label in enumerate(plan.LABELS):
            values = [r['skills'][i] for r in results.values() if r['skills'][i] is not None]
            skills.append(dict(label=label,score=round(mean(values),1) if values else None))
        return dict(passed=state['passed'], levels=levels, levelModes=LEVEL_MODES, examModes=EXAM_MODES, skills=skills, active=state['active'],
                    demoDone=state['demoDone'], completed=len(results), examScores=state['examScores'],
                    lastChecks={item['level']:item['score'] for item in state['history']},
                    minimum=plan.MIN_PRACTICE, maximum=plan.MAX_PRACTICE,
                    required=plan.REQUIRED, passScore=plan.PASS)

    def catalog(self, user):
        with self.state(user) as state:
            cases = []
            for cid in (plan.DEMO,*self.core,*exam.CASE_IDS,*self.extension):
                role = self.role(state,cid,user)
                if not role:
                    continue
                entry = dict(id=cid, role=role)
                if role=='check':
                    entry['level'] = self.core[cid][0]
                if role in ('exam','check'):
                    entry.update(difficulty='exam',label=('进阶考核' if role=='check' else
                                 'CASE %03d' % (exam.CASE_IDS.index(cid)+1)))
                elif role=='demo':
                    entry.update(difficulty='demo',label='示例')
                else:
                    lv, slot = self.extension[cid] if role=='extension' else self.core[cid][:2]
                    entry.update(level=lv,difficulty=('easy','medium','hard')[lv-1],
                                 label=('EX %03d' if role=='extension' else 'CASE %03d') % slot,
                                 score=state['results'].get(cid,{}).get('score'))
                cases.append(entry)
            training=self.describe(state)
            training['recent'] = state.get('recent', list(state['results'])[-3:][::-1])
            training['growth']=self.growth(state['results'])
            training['admin']=user.get('role')=='admin'
            if state['active']:
                training['activeLevel']=self.core[state['active']['id']][0]
            return dict(cases=cases,training=training)

    def draw(self, user, level=None):
        with self.state(user,True) as state:
            admin = user.get('role') == 'admin'
            if level is None:
                level = 1 if admin else state['passed']+1
            if type(level) is not int or level not in (1,2,3):
                raise ApiError('无效考核等级',403)
            i = level-1
            if not admin and (not state['demoDone'] or i!=state['passed']
                              or not self.describe(state)['levels'][i]['ready']):
                raise ApiError('尚未达到考核条件',403)
            if not state['active'] or state['active']['id'] not in plan.CHECKS[i]:
                choices = [c for c in plan.CHECKS[i] if c in self.available and c!=state['last']]
                if not choices:
                    raise ApiError('考核题暂不可用',503)
                state['active'] = dict(id=secrets.choice(choices), token=secrets.token_hex(12))
            return state['active']

    def assess(self, user, data, load):
        cid = str(data.get('caseId',''))
        role = self.validate_mode(user, cid, data.get('mode', 'application'))
        if role not in ('check','exam','review'):
            raise ApiError('无效考试',403)
        if role=='check':
            with self.state(user) as state:
                if state['active'] != dict(id=cid,token=data.get('token')):
                    raise ApiError('考核已结束，请返回训练页',409)
        if role=='review' and data.get('token') is not None:
            raise ApiError('考核已结束，请返回训练页',409)
        score = exam.grade(data, load, point_check=role!='exam' and self.core[cid][0]==1)
        if role=='review':
            # Reopening a reserved case never changes progression or exposes its GT.
            return dict(score=score)
        with self.state(user,True) as state:
            if role=='check':
                if (not state['active'] or state['active']['id']!=cid
                        or state['active']['token']!=data.get('token')):
                    raise ApiError('考核已结束，请返回训练页',409)
                passed = score>=plan.PASS
                level=self.core[cid][0]
                state['history'].append(dict(level=level,score=score,passed=passed))
                state.update(active=None,last=cid)
                if passed and level==state['passed']+1:
                    state['passed']=level
                return dict(score=score)
            state['examScores'][cid]=score
            return dict(score=score)

    def finish(self, user, data, load):
        cid = str(data.get('caseId',''))
        role = self.validate_mode(user, cid, data.get('mode'), practice=True)
        if role not in ('practice','demo'):
            raise ApiError('该病例不计经验')
        answers = data.get('answers')
        if (not isinstance(answers,dict) or not isinstance(answers.get('signs',[]),list)
                or (role=='practice' and any(not exam._text(answers.get(k)) for k in FIELDS))
                or not all(exam._text(data.get(k)) for k in ('findings','diagnosis'))):
            raise ApiError('请完成结构化问答及报告')
        if role=='demo' and not (any(exam._text(answers.get(k)) for k in FIELDS)
                                 or any(exam._text(v) for v in answers.get('signs',[]))):
            raise ApiError('请至少完成一道示例题')
        if role=='demo':
            # Regrade the current in-memory attempt. No submission files or account records.
            from practice_api import submit
            payload=data.get('demoAnnotation')
            if not isinstance(payload,dict) or payload.get('caseId')!=cid or payload.get('mode')!=data.get('mode'):
                raise ApiError('请先完成本次示例标注')
            saved={**payload,**submit(payload,load)}
        else:
            sid = data.get('submissionId')
            if not isinstance(sid,str) or Path(sid).name!=sid:
                raise ApiError('请先提交标注')
            owner = self.store.resource(sid,user,'submission')
            if owner['user_id']!=user['id']:
                raise ApiError('标注不属于当前账号',403)
            saved = json.loads((self.output/sid/'submission.json').read_text())
        if (str(saved['caseId'])!=cid or saved['mode']!=data.get('mode')
                or not saved['passed'] or not saved['applicable']):
            raise ApiError('请重新提交本病例标注')
        annotation = saved['score']
        if saved['mode']=='learning':
            loc = saved['localization']
            if loc['outcome']=='hit':
                clicks = loc.get('clicks') or []
                mask = gzip.decompress(load(cid)['mask'])
                if not clicks or not all(isinstance(c,dict) and type(c.get('index')) is int
                                         and 0<=c['index']<len(mask) for c in clicks) or not mask[clicks[-1]['index']]:
                    raise ApiError('请重新定位病灶')
                annotation = max(0,25-2.5*(len(clicks)-1))
            else:
                annotation = 0
        if role=='demo':
            with self.state(user,True) as state:
                state['demoDone']=True
            return {'demoDone':True}
        ref = self.reports[cid]['referenceAnswers']
        skills = plan.competencies(answers,ref,annotation)
        score = math.floor((exam.report_score(answers,ref)+annotation)*10+.5)/10
        with self.state(user,True) as state:
            lv = self.core[cid][0]
            results = state['results']
            before = self.describe(state)['levels'][lv-1]
            # One contribution per case and skill, even across annotation modes.
            previous = results.get(cid)
            if previous:
                skills = [max(x,y) if x is not None and y is not None else (x if y is None else y)
                          for x,y in zip(previous['skills'],skills)]
                score = max(score, previous['score'])
            # Track revisits separately so growth still uses first-completion order.
            recent = state.get('recent', list(results)[-3:][::-1])
            state['recent'] = [cid] + [other for other in recent if other != cid][:2]
            results[cid] = dict(score=score,skills=skills)
            after = self.describe(state)['levels'][lv-1]
            return dict(level=lv,growth=self.growth(results),gain=round(after['total']-before['total'],2), **after)
