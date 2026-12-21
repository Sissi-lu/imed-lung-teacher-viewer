/* Exam cases reuse the CT viewer and advanced annotation tools. */
window.exam = (() => {
 let editingCase;

 function active() {
  return meta?.exam === true;
 }

 function submitted() {
  return active() && editingCase !== meta && typeof meta.examScore === 'number';
 }

 function catalogCard(caseInfo) {
  return caseInfo.difficulty === 'exam';
 }

 function lockAnnotation() {
  if (submitted() || practicePending || window.account?.review) return;
  const draft = getDraft();
  const annotation = practiceData();
  const mode = window.practiceMode;
  if (mode !== 'application' && mode !== 'innovation') return;
  if (mode === 'innovation' && (!annotation.groups.length || annotation.groups.some(group=>!group.maskPng))) {
   toast('请为每个病灶添加前景点和背景点，等待 AI 分割完成');
   return;
  }
  if (mode === 'application' && (practiceDrawing.length || !annotation.polygons.length)) {
   toast('请先绘制闭合轮廓');
   return;
  }
  draft.localization = {mode, practicePassed:true};
  annotation.message = '标注已保存，可以填写报告。';
  updateDraft();
  $('#overlay').checked = true;
  $('#import').classList.add('done');
  updatePractice();
  render();
 }

 function syncPractice() {
  const enabled = active();
  document.body.classList.toggle('exam-active', enabled);
  document.body.classList.toggle('exam-submitted', submitted());
  $('#evaluate span').childNodes[0].textContent = enabled ? '提交考试' : '评估与复盘';
  $('#evaluate small').textContent = enabled ? '查看考试得分' : '查看得分与复盘';
  $('#evaluate').setAttribute('aria-label',
   enabled ? '提交考试或查看考试得分' : '评估与复盘：提交报告，查看评分');
  $('#evaluate').title = $('#evaluate').getAttribute('aria-label');
  if (!enabled) return;
  const saved = localizationFinished();
  const annotation = practiceData();
  const ai = window.practiceMode === 'innovation';
  $('.demo-label').textContent = '真实 CT · 考试';
  $('#practiceBadge').textContent = '考试';
  $('#analyze').textContent = submitted() ? '考试已提交' : practicePending
   ? '分割处理中…' : saved ? '标注已保存' : '保存标注 →';
  $('#analyze').disabled = submitted() || practicePending || saved || annotation.sliceIndex === null;
  const instructions = ai ? '选择一帧，为病灶添加前景点和背景点。' : '选择一帧并绘制闭合轮廓，再保存标注。';
  $('#practiceStatus').textContent = submitted() ? '' : saved ? '标注已保存，可以填写报告。'
   : annotation.message || instructions;
  $('#practiceDownloads').hidden = true;
  $('#practiceFeedback').hidden = true;
 }

 function showScore() {
  $('.tabs').hidden = true;
  $('#reportPanel .panel-heading span').textContent = '考试得分';
  $('#reportContent').innerHTML = '<div class="exam-result"><h3>考试得分</h3>'+
   '<p>'+escape(meta.examScore)+' <small>/ 100</small></p>'+
   (meta.check?'<h3>'+(meta.checkPassed?'考核通过':'未通过')+'</h3>':'')+
   (window.account?.review||meta.check?'':'<button id="examRetake" class="lesson-primary">继续作答</button>')+'</div>';
  if(window.resultProvider.training && !window.account?.review){
   const back=document.createElement('button');
   back.className='lesson-primary';
   back.textContent='返回训练';
   back.onclick=window.rounds.home;
   $('.exam-result').append(back);
  }
  const retry = $('#examRetake');
  if (retry) retry.onclick = resume;
 }

 function resume() {
  editingCase = meta;
  reportUnlocked = localizationFinished();
  teachingBoard = false;
  teachingTab = 'structured';
  $('#evaluate').classList.remove('done');
  updatePractice();
  report();
 }

 function openSubmission() {
  if (submitted()) return showScore();
  if (!requireLocalization()) return;
  reportUnlocked = true;
  teachingBoard = false;
  teachingTab = 'diagnosis';
  report();
 }

 async function submit(draft) {
  if (submitted()) return showScore();
  if (window.account?.review) return;
  const button = $('#submitLesson');
  if (!button || button.disabled) return;
  if (!draft.findings.trim() || !draft.diagnosis.trim()) {
   toast('请先完成影像所见和诊断意见');
   return;
  }
  const caseMeta = meta;
  const mode = window.practiceMode;
  const {sliceIndex, polygons, groups} = practiceData();
  button.disabled = true;
  try {
   const annotation = mode === 'innovation' ? {
    groups:groups.map(({points})=>({points})), maskPng:await mergedPracticeMask(groups)
   } : {polygons};
   const result = await account.request('/api/exams/submissions', {
    caseId:caseMeta.caseId, mode, sliceIndex, ...annotation, ...window.rounds?.assessment, answers:draft.answers,
    findings:draft.findings, diagnosis:draft.diagnosis
   });
   if (caseMeta !== meta) return;
   caseMeta.examScore = result.score;
   caseMeta.checkPassed = result.passed;
   editingCase = null;
   draft.submitted = true;
   draft.submittedAt = new Date().toISOString();
   draft.evaluation = {score:result.score};
   saveDraft();
   $('#evaluate').classList.add('done');
   $('#report').classList.add('done');
   syncPractice();
   showScore();
  } catch (error) {
   toast(error.message);
  } finally {
   button.disabled = false;
  }
 }

 return {active, submitted, catalogCard, lockAnnotation, syncPractice, showScore, openSubmission, submit};
})();
