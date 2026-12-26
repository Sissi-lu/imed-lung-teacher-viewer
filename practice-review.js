/* One asynchronous narrative per submitted evaluation. Rule feedback is always available. */
window.practiceReview = (() => {
 const states = new WeakMap();

 function hasBothParts(review) {
  return ['strengths', 'improvements'].every(key =>
   typeof review?.[key] === 'string' && review[key].trim());
 }

 function reviewRequest(draft) {
  const request={caseId:meta?.caseId,mode:window.practiceMode,submittedAt:draft.submittedAt};
  if(account.active?.demo){
   const e=draft.evaluation;
   request.demoToken=account.active.demoToken;
   request.grades={
    comparisons:e.comparisons.map(({id,correct})=>({id,correct:!!correct})),
    score:e.score,reportScore:e.reportScore,reportMax:e.reportMax,
    localizationScore:e.localizationScore,complete:e.complete,matched:e.matched
   };
  }
  return request;
 }

 function eligible(draft) {
  return window.account?.active && !account.review && !exam.active() &&
   window.resultProvider.mode === 'server' && /^\d+$/.test(meta?.caseId) &&
   draft.submitted && draft.evaluation && draft.submittedAt;
 }

 function render(draft) {
  const e = draft.evaluation;
  const board = document.querySelector('#reportContent .blackboard');
  if (!board || exam.active()) return;
  let section = document.querySelector('#reportPanel .coach-page .practice-narrative') || board.querySelector('.practice-narrative');
  if (!section) {
   section = document.createElement('section');
   section.className = 'practice-narrative';
   section.setAttribute('aria-live', 'polite');
   board.querySelector('.board-stats').after(section);
  }
  section.replaceChildren();
  const text = document.createElement('p');
  const review = e.aiReview;
  if (hasBothParts(review)) {
   const title = document.createElement('h3');
   title.textContent = '老师小结';
   section.append(title);
   for (const [label, body] of [['下一次怎么做', review.improvements], ['做得好的地方', review.strengths]]) {
    const heading = document.createElement('strong');
    heading.textContent = label;
    const paragraph = document.createElement('p');
    paragraph.textContent = body;
    section.append(heading, paragraph);
   }
  } else {
   const fallback = document.createElement('p');
   fallback.textContent = e.feedback?.summary?.join(' ') || '可先回看原题，比较你的作答和参考依据。';
   section.append(fallback);
   if (!eligible(draft)) return;
   const state = states.get(e);
   if (state === 'pending') {
    text.textContent = '正在整理老师小结，可先开始练习。';
   } else {
    if (state === 'failed') {
     text.textContent = 'AI 小结暂不可用，以下是本次评分反馈。';
     const retry = document.createElement('button');
     retry.className = 'quiet';
     retry.textContent = '重试复盘';
     retry.onclick = () => generate(draft);
     section.append(retry);
    } else {
     text.textContent = '正在整理老师小结，可先开始练习。';
     queueMicrotask(() => generate(draft));
    }
   }
   if (text.textContent) section.prepend(text);
  }
 }

 async function generate(draft) {
  const e = draft.evaluation;
  if (!eligible(draft) || e.aiReview || states.get(e) === 'pending') return;
  const visit = account.active;
  const request = reviewRequest(draft);
  const current = () => account.active === visit && !account.review && !busy &&
   meta?.caseId === request.caseId && getDraft() === draft && draft.evaluation === e && draft.submitted;
  states.set(e, 'pending');
  render(draft);
  try {
   if(!visit.demo)await accountSave();
   if (!current()) return;
   const result = await account.request('/api/practice/review', request, {signal:AbortSignal.timeout(40000)});
   if (!current()) return;
   if (!hasBothParts(result)) throw Error('incomplete review');
   e.aiReview = result;
   saveDraft();
  } catch {
   states.set(e, 'failed');
  } finally {
   if (states.get(e) === 'pending') states.delete(e);
   if (current() && teachingBoard) render(draft);
  }
 }
 return {render, generate, reviewRequest};
})();

 const observationCues = {
  count:'先浏览整组切片，留意相邻层上连续出现的同一个病灶。',
  lobe:'先核对方向标记，再沿相邻层追踪肺裂。',segment:'先确认肺叶，再沿支气管分支回看相邻层。',
  long:'回到最大截面，比较不同方向的跨度。',short:'先找到长径，再检查短径与长径是否垂直。',
  height:'回看标注起层和末层，核对层间距与单位。',density:'对照相邻层，观察结节内部的血管轮廓。',
  shape:'连续滚动几层，比较整体轮廓。',boundary:'沿结节边缘看一圈，找出它与周围肺组织的交界。',
  lobulation:'沿外轮廓找弧形隆起和凹陷，再对照相邻层。',spiculation:'在相邻层追踪边缘的细线，注意与经过的血管区分。',
  cavity:'先看病灶内部，再逐层追踪含气区域。',signs:'分别核对胸膜、血管和支气管，看看有无漏选或多选。',
  enhance:'先确认有没有增强资料。',comparison:'先确认是否提供既往检查。',risk:'回到课程标准，核对本例已有的尺寸和密度信息。'
 };

// Before submission only show observation strategies, never the reference answers.
window.mountStudyGuide = function() {
 const guide=document.createElement('aside');
 guide.className='coach-page study-guide';
 guide.innerHTML=`<div class="coach-face">${$('#botButton').innerHTML}<div><b>EI肺助手</b><div class="coach-intro"></div></div></div>
  <div class="coach-scroll"><div class="coach-notes">
  <div><b>观察提示</b><span></span></div></div><p class="study-count"></p></div>`;
 $('#reportPanel').append(guide);
 let previous='';
 return message=>{
  if(teachingBoard || !guide.isConnected)return;
  const writing=ct && reportUnlocked && localizationFinished();
  const field=writing && teachingTab==='structured' ? teachingFields[teachingQuestion] : null;
  const title=field?field.label:writing?(teachingTab==='findings'?'影像所见':'诊断意见'):ct?'阅片练习':'准备阅片';
  const hint=exam.active()?'考试时请独立作答。':field?observationCues[field.id]:
   writing?(teachingTab==='findings'?'按位置、大小、密度、形态的顺序核对。确认描述与测量单位一致。':'核对诊断意见和影像所见是否一致，提交前检查是否漏填。'):
   ct?'可以拖动切片滑块或使用滚轮。先连续浏览，再停在目标附近逐层核对。':'选好病例后，影像会在左侧打开。完成阅片练习后再逐题填写报告。';
  const progress=writing?'已填写 '+completedFields(getDraft(),referenceAnswers())+' / '+teachingFields.length+' 项':'';
  const key=[title,message,hint,progress].join('|');
  if(key===previous)return;
  previous=key;
  guide.querySelector('.coach-intro').textContent=title;
  guide.querySelector('.coach-notes span').textContent=hint;
  guide.querySelector('.study-count').textContent=progress;
 };
};

window.mountReviewDeck = function(draft) {
 const deck = $('#reviewDeck');
 const board = deck.closest('.blackboard');
 const rows = [...board.querySelectorAll('.review-row')];
 const items = teachingFields.map(field => {
  const row = rows.find(r => r.dataset.field === field.id);
  const grade = draft.evaluation.comparisons.find(c => c.id === field.id || c.label === field.label);
  const mark = !grade ? '—' : grade.correct ? '✓' : grade.signMatches ? '◐' : '×';
  return {field,row,grade,mark};
 }).filter(item => item.row);
 if (!items.length) return;
 const request = window.practiceReview.reviewRequest(draft);
 const annotated = draft.practice?.sliceIndex;
 const valid = z => Number.isInteger(z) && z >= 0 && z < dims[2];
 const target = meta?.hasMask && valid(meta.target) ? meta.target : null;
 const frame = z => displayGeometry.reverseZ ? dims[2]-1-z : z;
 function jump(z) {
  if (!valid(z)) return;
  $('#slice').value = frame(z);
  zoom=1; panX=panY=0;
  render();
  if (matchMedia('(max-width:1050px)').matches) $('.viewer').scrollIntoView({block:'center'});
 }
 deck.innerHTML = `<div class="deck-filter"><button aria-pressed="true">全部题目</button><button aria-pressed="false">只看错题</button></div><div class="deck-grid"></div>
  <div class="deck-nav"><button type="button">← 上一题</button><strong></strong><button type="button">下一题 →</button></div>
  <h2></h2><div class="deck-slices"></div><div class="deck-card"></div>`;
 const nav = deck.querySelectorAll('.deck-nav button');
 let current = 0;
 const content = $('#reportContent');
 $('#reportPanel .panel-heading span').textContent='黑板复盘课堂';
 const coach = document.createElement('section');
 coach.className = 'coach-page';
 coach.innerHTML = `<div class="coach-face">${$('#botButton').innerHTML}<div><b>EI肺助手</b><div class="coach-intro"></div></div></div>
  <div class="coach-switch"><button>本题点评</button><button>本次总结</button><button>成长</button></div>
  <div class="coach-scroll">
   <div class="coach-notes" aria-live="polite"></div>
   <div class="coach-action"><button class="start-focus">再答一次</button><button class="coach-jump">回看切片</button></div>
   <div class="coach-task"></div>
   <section class="coach-summary" hidden><div class="case-overview"></div><section class="practice-narrative" aria-live="polite"></section></section>
   <section class="growth" hidden></section>
   <div class="coach-log" aria-live="polite"></div>
  </div>
  <button class="chat-toggle" aria-expanded="false">和EI肺助手聊聊 ↗</button>`;
 const scroll=coach.querySelector('.coach-scroll');
 const notes=coach.querySelector('.coach-notes');
 const summary=coach.querySelector('.coach-summary');
 const chat=coach.querySelector('.chat-toggle');
 board.querySelector('.practice-narrative')?.remove();
 board.querySelector('.board-title').textContent='逐题复盘';
 const counted=items.filter(i=>i.grade);
 const correct=counted.filter(i=>i.grade.correct).length;
 const partial=counted.filter(i=>!i.grade.correct && i.grade.signMatches).length;
 const stats=board.querySelector('.board-stats');
 stats.replaceChildren();
 for(const label of [`共 ${items.length} 题`,`✓ 正确 ${correct}`,`◐ 部分正确 ${partial}`,`× 待复核 ${counted.length-correct-partial}`,`— 仅计完成度 ${items.length-counted.length}`]){
  const chip=document.createElement('span');
  chip.textContent=label;
  stats.append(chip);
 }
 const form = document.createElement('form');
 form.className = 'coach-entry';
 form.innerHTML = `<section class="ask-options"><button type="button">给我提示</button><button type="button">怎样复核？</button></section><div><textarea rows="1" required maxlength="300" aria-label="向EI肺助手提问"></textarea><button type="submit">发送 ↑</button></div>
 <small>发送后，DeepSeek 会收到本题答案、问题及最近两轮对话。请勿填写个人信息。AI 未读取原图。</small>`;
 form.hidden=true;
 coach.append(form);
 content.after(coach);
 const watcher = new MutationObserver(()=>{
  if (!deck.isConnected) {coach.remove();watcher.disconnect()}
 });
 watcher.observe(content,{childList:true});
 chat.onclick=()=>{
  form.hidden=!form.hidden;
  chat.setAttribute('aria-expanded',String(!form.hidden));
  chat.textContent=form.hidden?'和EI肺助手聊聊 ↗':'收起对话 ↓';
  log.hidden=form.hidden;
  if (!form.hidden) input.focus();
  else scroll.scrollTop=0;
 };
 const input = form.querySelector('textarea');
 const log = coach.querySelector('.coach-log');
 const send = form.querySelector('button[type=submit]');
 const quick = [...form.querySelectorAll('.ask-options button')];
 quick.forEach((button,i)=>button.onclick=()=>{
  const topic=items[current].field.label;
  input.value=i?'我想复核「'+topic+'」，能按步骤告诉我怎么观察吗？':'请针对「'+topic+'」给我一条提示，先不要揭晓答案。';
  input.focus();
 });
 const task = coach.querySelector('.coach-task');
 log.hidden=true;
 const start = coach.querySelector('.start-focus');
 const wrong = items.filter(i=>i.grade && !i.grade.correct);
 const intro = coach.querySelector('.coach-intro');
 const growth=coach.querySelector('.growth');
 const switches=[...coach.querySelectorAll('.coach-switch button')];
 const overview=coach.querySelector('.case-overview');
 function line(parent,text,tag='p'){
  const el=document.createElement(tag);
  el.textContent=text;
  parent.append(el);
  return el;
 }
 const strengths=items.filter(i=>i.grade?.correct).map(i=>i.field.label);
 line(overview,'本次训练 · '+draft.evaluation.score+' 分','b');
 line(overview,strengths.length?'判断准确的项目包括'+strengths.slice(0,3).join('、')+'。':'本次没有完全匹配的可评分项。');
 line(overview,wrong.length?'优先回看以下项目，点击可跳到原题。':'本次没有需要纠正的可评分项。');
 for(const item of wrong){
  const button=line(overview,item.field.label,'button');
  button.onclick=()=>select(items.indexOf(item));
 }
 const data=window.account?.review?null:(window.resultProvider?.training?.growth || draft.roundResult?.growth);
 if(!data?.count){
  line(growth,window.account?.review?'回看他人记录时不显示个人成长。':'完成正式训练病例后，这里会显示五项能力的累计表现。示例和考试不计入。');
 }else{
  line(growth,'累计 '+data.count+' 个训练病例','b');
  line(growth,'各病例每项取历史最佳分，再按有效病例求平均。');
  const ranked=data.skills.filter(x=>x.score!=null).sort((a,b)=>a.score-b.score);
  if(ranked.length && ranked[0].score<100){
   const weakest=ranked[0];
   const steps=['练习定位后，逐层核对肺叶与密度。','重测长径，再核对垂直短径和上下径。','先数病灶，再逐项核对轮廓和内部表现。','分开检查胸膜、血管和支气管，核对漏选项。','先确认增强和既往资料是否齐全，再复核分级。'];
   line(growth,'建议优先练习「'+weakest.label+'」。'+steps[data.skills.indexOf(weakest)]);
  }
  for(const skill of data.skills){
   const row=line(growth,skill.label+' · '+(skill.score==null?'暂无数据':skill.score+' 分（'+skill.count+' 例）'));
   if(skill.score!=null){
    const meter=document.createElement('progress');
    meter.max=100;meter.value=skill.score;meter.setAttribute('aria-label',skill.label);
    row.append(meter);
   }
   if(skill.change!=null) line(row,(skill.change>0?'+':'')+skill.change+' 分','b');
  }
  line(growth,data.count<6?'完成 6 个正式病例后，可比较两组表现。':'变化值按首次完成顺序比较最近 3 例与此前 3 例。缺少有效数据的项目不比较。','small');
 }
 function panel(n){
  switches.forEach((b,i)=>b.setAttribute('aria-pressed',String(n===i)));
  notes.hidden=task.hidden=coach.querySelector('.coach-action').hidden=n!==0;
  summary.hidden=n!==1;
  growth.hidden=n!==2;
  intro.textContent=n===0?'第 '+(current+1)+' 题 · '+items[current].field.label:n===1?'本次病例':'跨病例成长';
  chat.hidden=n!==0;
  log.hidden=form.hidden=n!==0||chat.getAttribute('aria-expanded')!=='true';
  scroll.scrollTop=0;
 }
 switches.forEach((b,i)=>b.onclick=()=>panel(i));
 const cues=observationCues;
 let practicing=false;
 function comment(label,text) {
  const part=document.createElement('div');
  const title=document.createElement('b');
  title.textContent=label;
  part.append(title,document.createTextNode(text));
  notes.append(part);
 }
 function addLine(item,who,text) {
  (item.messages ||= []).push({who,text});
  if (item===items[current]) refreshChat(true);
 }
 function refreshChat(toEnd=false) {
  const item = items[current];
  input.placeholder = '问EI肺助手 · '+item.field.label+'…';
  send.disabled=!!item.pending;
  send.textContent=item.pending?'回答中…':'发送 ↑';
  quick.forEach(b=>b.disabled=!!item.pending);
  log.replaceChildren();
  for (const m of item.messages||[]) {
   const line=document.createElement('div');
   line.className=m.who==='你'?'from-user':'from-coach';
   const label=document.createElement('b');
   label.textContent=m.who;
   line.append(label,document.createTextNode(m.text));
   log.append(line);
  }
  coach.classList.toggle('answering',!!item.pending);
  if (toEnd && !form.hidden) scroll.scrollTop=scroll.scrollHeight;
 }
 function lesson() {
  const item=items[current], {field,grade}=item;
  intro.textContent='第 '+(current+1)+' 题 · '+field.label;
  notes.replaceChildren();
  const original=draft.answers[field.id];
  const filled=String(original??'').trim()!=='';
  const unit=field.unit?' '+field.unit:'';
  const feedback=draft.evaluation.feedback?.fields?.find(f=>f.id===field.id)?.text;
  if (!grade) {
   comment('仅计完成度',filled?'已记录你的判断「'+String(original)+'」。本题没有可靠参考，无法判断对错。':'本题尚未填写，也没有可靠参考，不能判为错误。');
  } else if (grade.signChecks) {
   const matched=grade.signChecks.filter(c=>c.correct).map(c=>c.name);
   const missed=grade.signChecks.filter(c=>!c.correct && c.value==='有').map(c=>c.name);
   const extra=grade.signChecks.filter(c=>!c.correct && c.value!=='有').map(c=>c.name);
   if(matched.length) comment('判断准确',matched.join('、')+'的判断与参考一致。');
   if(missed.length||extra.length) comment('需要纠正',[missed.length?'漏选了'+missed.join('、'):'',extra.length?'多选了'+extra.join('、'):''].filter(Boolean).join('。')+'。');
  } else if (!filled) {
   comment('还没作答','你跳过了「'+field.label+'」。可以先回看片子，再尝试独立作答。');
  } else if (grade.correct) {
   comment('做得好的地方',field.kind==='number'?
    '你测得 '+grade.answer+' mm，与参考相差 '+Number(Math.abs(Number(grade.answer)-Number(grade.reference)).toFixed(2))+' mm，在允许的 0.5 mm 范围内。':
    '你对「'+field.label+'」的判断是「'+grade.answer+'」，与本题参考一致。');
  } else {
   comment('需要纠正',feedback || '你填写了「'+grade.answer+unit+'」，参考为「'+grade.reference+unit+'」。');
  }
  comment(grade?.correct?'巩固一下':'下一步怎么做',cues[field.id]);
  start.hidden=!grade;
  start.textContent=practicing?'收起练习':'再答一次';
  task.replaceChildren();
  if (!practicing) return;
  const title=document.createElement('h3');
  title.textContent=field.title;
  const cue=document.createElement('p');
  cue.textContent=cues[field.id]||'请结合相邻切片重新观察。';
  task.append(title,cue);
  const answer=document.createElement('form');
  const result=document.createElement('p');
  result.setAttribute('role','status');
  if (grade) {
   if (field.kind==='number') {
    answer.innerHTML='<label><input type="number" min="0" step="any" name="retry" required> mm</label>';
   } else {
    for (const option of field.options) {
     const label=document.createElement('label'), control=document.createElement('input');
     control.type=grade.signChecks?'checkbox':'radio';
     control.name='retry';control.value=option;
     control.onchange=()=>{
      if(control.checked && grade.signChecks) for(const other of answer.querySelectorAll('input')){
       if(other!==control && (option===noSigns || other.value===noSigns)) other.checked=false;
      }
     };
     label.append(control,document.createTextNode(option));
     answer.append(label);
    }
   }
   const check=document.createElement('button');
   check.textContent='核对答案';
   answer.append(check);
   answer.onsubmit=event=>{
    event.preventDefault();
    const picks=new FormData(answer).getAll('retry');
    if (!picks.length) {result.textContent='请先选择一个答案。';return}
    const ok=grade.signChecks ? grade.signChecks.every(c=>picks.includes(c.name)===(c.value===(gradingPolicy?.positiveSignReference??'有'))) :
      field.kind==='number' ? Math.abs(Number(picks[0])-Number(grade.reference))<=0.5 : picks[0]===String(grade.reference);
    buttons[current].classList.toggle('mastered',ok);
    if(ok)buttons[current].setAttribute('aria-label',buttons[current].title+'，已重答正确');
    result.textContent=ok?'★ 重答正确！题号上的星星记录这次进步，原成绩不变。':'再想一想。'+cue.textContent+' 也可以查看原题解析。';
   };
   task.append(answer,result);
   const note=document.createElement('small');
   note.textContent='练习不改变原成绩。';
   task.append(note);
  }
  const explain=document.createElement('button');
  explain.textContent='查看原题解析 →';
  explain.onclick=()=>{item.row.scrollIntoView({block:'nearest'})};
  task.append(explain);
  if (wrong.length>1) {
   const another=document.createElement('button');
   another.textContent='下一道错题 →';
   another.onclick=()=>{select(items.indexOf(wrong[(wrong.indexOf(item)+1)%wrong.length]));};
   task.append(another);
  }
 }
 start.onclick=()=>{practicing=!practicing;lesson();if(practicing)task.scrollIntoView({block:"nearest"});else scroll.scrollTop=0};
 const jumpButton=coach.querySelector('.coach-jump');
 jumpButton.hidden=!valid(target)&&!valid(annotated);
 jumpButton.onclick=()=>jump(valid(target)?target:annotated);
 input.onfocus=()=>{if(log.childElementCount)scroll.scrollTop=scroll.scrollHeight};
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();form.requestSubmit()}};
 form.onsubmit=async event=>{
  event.preventDefault();
  const item=items[current],question=input.value.trim();
  if(!question||item.pending)return;
  item.pending=true;
  input.value='';
  addLine(item,'你',question);
  addLine(item,'EI肺助手','正在思考…');
  const line=item.messages.at(-1);
  try {
   const history=(item.history||[]).slice(-2);
   const result=await account.request('/api/practice/ask',{...request,field:item.field.id,question,history},{signal:AbortSignal.timeout(40000)});
   line.text=result.answer;
   (item.history ||= []).push([question,result.answer]);
  } catch(err) {
   line.text='暂时没能回答。'+err.message+' 可先试试上方的观察练习。';
   if(item===items[current]&&!input.value)input.value=question;
  } finally {
   item.pending=false;
   if(item===items[current])refreshChat(true);
  }
 };
 const buttons = items.map(({field,mark,row,grade},i)=>{
  const b = document.createElement('button');
  b.className = !grade?'neutral':grade.correct?'match':grade.signMatches?'partial':'retry';
  b.textContent = (i+1)+' '+mark;
  b.title = field.title+' '+row.querySelector('h3').textContent;
  b.setAttribute('aria-label',b.title);
  b.onclick = ()=>select(i);
  deck.querySelector('.deck-grid').append(b);
  if (grade?.signChecks) {
   const checks = document.createElement('p');
   checks.textContent = grade.signChecks.map(c=>(c.correct?'✓ ':'× ')+c.name).join('　');
   row.append(checks);
  }
  return b;
 });
 const filters=[...deck.querySelectorAll('.deck-filter button')];
 let mistakesOnly=false;
 const sequence=()=>mistakesOnly?wrong:items;
 filters[1].textContent='待复核 '+wrong.length;
 filters[1].disabled=!wrong.length;
 function filterQuestions(only) {
  mistakesOnly=only;
  filters.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===Number(only))));
  buttons.forEach((b,i)=>b.hidden=only&&!wrong.includes(items[i]));
 }
 filters.forEach((b,n)=>b.onclick=()=>{
  filterQuestions(!!n);
  select(items.indexOf(sequence().includes(items[current])?items[current]:sequence()[0]));
 });
 function select(i) {
  if (!items[i]) return;
  if (!sequence().includes(items[i])) filterQuestions(false);
  items[current].draft = input.value;
  current = i;
  practicing=false;
  panel(0);
  scroll.scrollTop=0;
  const item = items[i];
  input.value = item.draft || '';
  buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
  const position=sequence().indexOf(item);
  nav[0].disabled=position===0;
  nav[1].disabled=position===sequence().length-1;
  deck.querySelector('strong').textContent = '第 '+(i+1)+' / '+items.length+' 题';
  showSlices(item.field);
  deck.querySelector('h2').textContent = item.field.title;
  deck.querySelector('.deck-card').replaceChildren(item.row);
  lesson();
  refreshChat();
 }
 nav.forEach((b,i)=>b.onclick=()=>{
  const list=sequence();
  select(items.indexOf(list[list.indexOf(items[current])+(i?1:-1)]));
 });
 const slices = deck.querySelector('.deck-slices');
 const edges = [];
 if (valid(target) && mask?.length && meta.labelCount === 1) {
  const area = dims[0]*dims[1];
  const occupied = z => valid(z) && mask.subarray(z*area,(z+1)*area).some(Boolean);
  let first=target, last=target;
  while (occupied(first-1)) first--;
  while (occupied(last+1)) last++;
  if (first !== last) {
   const ordered = [first,last].sort((a,b)=>frame(a)-frame(b));
   edges.push(['标注起层',ordered[0]],['标注末层',ordered[1]]);
  }
 }
 function showSlices(field) {
 slices.replaceChildren();
 const range = field.id==='height' ? edges : [];
 for (const [label,z] of [['目标最大截面',target],['我的标注',annotated],...range]) {
  if (!valid(z)) continue;
  const b = document.createElement('button');
  b.textContent = '⌖ '+label+' · 第 '+(frame(z)+1)+' 层';
  b.onclick = ()=>jump(z);
  slices.append(b);
 }
 if (!slices.childElementCount) slices.textContent = '本病例没有可定位的标注层';
 else slices.append('同一病例共用定位层，可滚动查看相邻切片。');
 }
 rows.forEach(row=>row.remove());
 select(0);

};
