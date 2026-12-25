"""Exercise the production HTTP handler without starting its clinical-data loader."""
import ast
import http.client
import json
from pathlib import Path
import re
import tempfile
import threading
from types import SimpleNamespace
import unittest
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from case_reports import B203_GRADING_POLICY
import exam
import rounds
from account_store import ApiError
from case_catalog import DEFAULT_CASE_LIMIT, select_grouped_practice_cases, select_practice_cases


class LearningApiTest(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.data = Path(self.temporary.name)
        bank = self.data / 'imaging-basics-v3'
        (bank / 'images').mkdir(parents=True)
        (bank / 'answers').mkdir()
        self.document = b'{"version":"api-fixture","questions":[]}'
        (bank / 'questions.json').write_bytes(self.document)
        (bank / 'images/N13.png').write_bytes(b'question-image')
        (bank / 'answers/N13.png').write_bytes(b'answer-image')
        (bank / 'review-record.json').write_text('private-review', encoding='utf-8')
        project = Path(__file__).resolve().parents[1]
        source = ast.parse((project / 'remote_server.py').read_text(encoding='utf-8'))
        handler = next(node for node in source.body if isinstance(node, ast.ClassDef) and node.name == 'BaseHandler')
        self.b203_reports = {}
        namespace = {
            'SimpleHTTPRequestHandler': SimpleHTTPRequestHandler,
            'ROOT': project, 'DATA': self.data, 're': re, 'json': json,
            'ROWS': {}, 'B203_REPORTS': self.b203_reports, 'B203_GRADING_POLICY': B203_GRADING_POLICY,
            'exam': exam, 'rounds': rounds, 'ApiError': ApiError, 'DEFAULT_CASE_LIMIT': DEFAULT_CASE_LIMIT,
            'select_grouped_practice_cases': select_grouped_practice_cases,
            'select_practice_cases': select_practice_cases, 'args': SimpleNamespace(case_limit=30),
            'load': lambda case_id: {'meta': {'caseId': case_id}, 'ct': b'ct', 'mask': b'mask'},
        }
        exec(compile(ast.Module(body=[handler], type_ignores=[]), 'remote_server.py', 'exec'), namespace)
        namespace['Handler']=namespace['BaseHandler']
        namespace['Handler'].load_case=staticmethod(namespace['load'])
        namespace['Handler'].log_message = lambda *args: None
        self.server = ThreadingHTTPServer(('127.0.0.1', 0), namespace['Handler'])
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def test_sam_disabled_for_new_and_existing_sessions(self):
        for path in ('/api/sam/sessions', '/api/sam/sessions/' + 'a'*32 + '/predict',
                     '/api/practice/submissions', '/api/exams/submissions'):
            with self.subTest(path=path):
                status, _, _ = self.request(path, {'mode': 'innovation'})
                self.assertEqual(status, 403)

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join()
        self.temporary.cleanup()

    def request(self, path, data=None):
        connection = http.client.HTTPConnection(*self.server.server_address, timeout=5)
        try:
            if data is None:
                connection.request('GET', path)
            else:
                connection.request('POST', path, json.dumps(data))
            response = connection.getresponse()
            return response.status, response.getheader('Content-Type'), response.read()
        finally:
            connection.close()

    def test_reads_selected_data_root_and_images(self):
        status, mime, body = self.request('/api/learning/imaging-basics-v3/questions.json?fresh=1')
        self.assertEqual((status, mime, body), (200, 'application/json; charset=utf-8', self.document))
        for folder, content in [('images', b'question-image'), ('answers', b'answer-image')]:
            with self.subTest(folder=folder):
                self.assertEqual(self.request(f'/api/learning/imaging-basics-v3/{folder}/N13.png'),
                                 (200, 'image/png', content))

    def test_blocks_other_files_and_traversal(self):
        for suffix in ['review-record.json', '../questions.json', 'images/../questions.json',
                       'images/%2e%2e/questions.json', 'images/N13.nii.gz', 'images/N99.png', '']:
            with self.subTest(suffix=suffix):
                self.assertEqual(self.request('/api/learning/imaging-basics-v3/' + suffix)[0], 404)
        self.assertEqual(self.request('/data/imaging-basics-v3/questions.json')[0], 404)

    def test_missing_bank_has_no_project_directory_fallback(self):
        (self.data / 'imaging-basics-v3/questions.json').unlink()
        status, _, body = self.request('/api/learning/imaging-basics-v3/questions.json')
        self.assertEqual(status, 404)
        self.assertIn('error', json.loads(body))
        self.assertNotIn(str(self.data), body.decode('utf-8'))

    def test_existing_case_endpoints(self):
        for kind, content in [('meta', b'{"caseId": "30"}'), ('ct', b'ct'), ('mask', b'mask')]:
            with self.subTest(kind=kind):
                status, _, body = self.request('/api/cases/30/' + kind)
                self.assertEqual((status, body), (200, content))

    def test_grading_policy_is_served_from_the_data_root(self):
        path = '/data/teaching-grading-policy.js'
        self.assertEqual(self.request(path)[0], 404)
        policy = self.data / B203_GRADING_POLICY
        policy.parent.mkdir(parents=True)
        policy.write_bytes(b'const teachingGradingPolicy={};')
        self.assertEqual(self.request(path), (200, 'application/javascript; charset=utf-8', policy.read_bytes()))

    def test_catalog_includes_only_b203_cases_with_ct_and_seg(self):
        self.b203_reports.update({
            cid: {'suitability': '中', 'referenceAnswers': {'density': '实性', 'long': size}}
            for cid, size in [('10', '20'), ('4', '10'), ('30', '15'), ('50', '25')]
        })
        for cid, suffixes in {
            '10': ['.nii.gz', '.seg.nrrd'],
            '4': ['.nii.gz', '.seg.nrrd'],
            '30': ['.nii.gz'],
            '50': ['.seg.nrrd'],
            '99': ['.nii.gz', '.seg.nrrd'],
        }.items():
            case = self.data / 'Pulm' / cid
            case.mkdir(parents=True)
            for suffix in suffixes:
                (case / (cid + suffix)).touch()

        status, _, body = self.request('/api/cases')
        self.assertEqual(status, 200)
        self.assertEqual([(row['id'], row['difficulty'], row['practiceMode']) for row in json.loads(body)['cases']],
                         [('10', 'easy', 'learning'), ('4', 'medium', 'learning')])

        self.b203_reports.clear()
        status, _, body = self.request('/api/cases')
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(body)['cases'], [])


if __name__ == '__main__':
    unittest.main()
