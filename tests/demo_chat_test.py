import unittest
from unittest.mock import Mock, patch
import curriculum
import practice_review as review
from account_store import ApiError


class DemoChatTest(unittest.TestCase):
    def setUp(self):
        self.user = {'id':'demo-test'}
        self.data = dict(caseId=curriculum.DEMO, mode='application',
                         answers={'density':'实性'}, demoAnnotation={})
        self.request = dict(caseId=curriculum.DEMO, mode='application',
                            demoToken=review.begin_demo(self.user, self.data),
                            field='density', question='怎样复核？',
                            history=[['给我提示','先观察']],
                            grades={'comparisons':[{'id':'density','correct':True}]})
        self.load = lambda cid: {'meta':{'referenceAnswers':{'density':'实性'}}}
        self.addCleanup(review._last_call.clear)
        self.addCleanup(review._demo_sessions.clear)

    @patch('practice_review.deepseek_client.chat')
    def test_demo_chat_and_summary_without_saved_progress(self, chat):
        chat.return_value = '提示'
        self.assertEqual(review.ask(self.request,None,self.user,self.load)['answer'],'提示')
        self.assertIn('先观察',chat.call_args.args[0][1]['content'])
        chat.return_value = '{"strengths":"A","improvements":"B"}'
        self.assertEqual(review.generate(self.request,None,self.user,self.load,None)['strengths'],'A')

    def test_demo_isolation(self):
        for user in [{'id':'other'},self.user]:
            if user==self.user:
                review.begin_demo(user,self.data)
            with self.assertRaises(ApiError):
                review.ask(self.request,None,user,self.load)

    def test_practice_still_requires_saved_report(self):
        store=Mock()
        store.get_progress.return_value={'value':None}
        with self.assertRaises(ApiError):
            review._submitted(dict(self.request,caseId=curriculum.PRACTICE[0][0]),store,self.user)
        store.get_progress.assert_called_once()
