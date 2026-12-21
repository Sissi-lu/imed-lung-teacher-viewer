/* Course navigation is enabled only when the authenticated catalog includes a curriculum. */
window.rounds = (() => {
 const provider = window.resultProvider;
 const names = ['初级','中级','高级'];
 const modes = {learning:'点击定位',application:'多边形',innovation:'AI 分割'};
 const phases = {pre:'前测',post:'后测',free:'自由考试'};
 const root = document.createElement('section');
 root.id = 'rounds';
 const drill = document.createElement('dialog');
 drill.id = 'rdDrill';
 const mark = (v, max=100) => `<span class="rd-meter"><i style="width:${Math.min(100,100*v/max)}%"></i></span>`;
 const pressed = value => `aria-pressed="${value}"`;
 const activeLevel = () => Math.min(3,provider.training.passed+1);
 let tab='train', level=1, phase='pre', mode='learning', testMode='application';
 let fromHome=false, loading=false, pending=null, drillVersion=0;

 async function refresh(){
  const data=await account.request('/api/cases');
  provider.catalog=data.cases;
  provider.training=data.training;
  provider.caseIds=buildCaseIdMap(data.cases);
 }
 function skills(){
  const t=provider.training, p=t.levels[level-1];
  return `<aside class="rd-skills">
   <div class="rd-row"><h3>能力卡</h3><small>主线练习</small></div>
   <div class="rd-row rd-muted"><small>各项平均分</small><small>有效病例</small></div>
   ${t.skills.map(s=>`<div class="rd-skill"><div class="rd-row"><span>${s.label}</span><b>${s.score??'—'} <small> / ${s.n} 例</small></b></div>${mark(s.score||0)}</div>`).join('')}
   <details><summary>Lv.${level} 单项经验</summary>
    ${t.skills.map((s,i)=>`<div class="rd-row"><span>${s.label}</span><b>${p.xp[i]}%</b></div>`).join('')}
    <p>每例按单项正确率的平方 × 25% 累积，各项上限 100%。综合经验取五项平均。重做只计各项最佳表现。</p>
   </details>
   <div class="rd-tools"><button data-action="learn">基础知识 ↗</button><button data-action="drill">专项练习 ↗</button></div>
  </aside>`;
 }
 function tools(isTest){
  return `<div class="rd-modes" role="group" aria-label="标注方式">${Object.entries(modes)
    .filter(([id])=>!isTest||id!=='learning')
    .map(([id,name])=>`<button data-mode="${id}" ${pressed(id===(isTest?testMode:mode))}>${name}</button>`).join('')}</div>`;
 }
 function cards(items, results=null){
  return `<div class="rd-cases">${items.map(c=>{
   const score=results?results[c.id]:c.score;
   return `<button class="rd-case ${c.difficulty}" data-case="${c.id}"><strong>${escape(c.label)}</strong><span>${score!=null?'✓ '+score+' 分':c.role==='review'?'考后复习':c.role==='extension'?'Lv.'+c.level:'开始 →'}</span></button>`;
  }).join('')}</div>`;
 }
 function training(){
  const t=provider.training, p=t.levels[level-1];
  const completed=level<=t.passed;
  const items=provider.catalog.filter(c=>c.level===level&&c.role!=='extension');
  const latest=t.latest?.level===level?t.latest:null;
  const next=p.ready?'可考核':p.count<t.minimum?'至少再练 '+(t.minimum-p.count)+' 例':'再练 '+(t.maximum-p.count)+' 例或积满 '+t.required+'%';
  return `<div class="rd-road">${names.map((name,i)=>{
   const passed=i<t.passed,locked=i>t.passed;
   return `<button data-stage="${i+1}" ${pressed(i+1===level)} ${locked?'disabled':''}><b>Lv.${i+1}　${name}</b><small>${passed?'✓ 已通过':locked?'未解锁':t.levels[i].count+' / 7 例'}</small></button>`;
  }).join('')}</div>
  <div class="rd-panel">
   <div class="rd-row"><h3>综合经验 <em>${p.total}%</em></h3><span>${completed?'已通过':next}</span></div>
   ${mark(p.total)}
   <div class="rd-row rd-sub"><span>普通练习</span>${tools(false)}</div>
   ${cards(items.filter(c=>c.role==='practice'))}
   ${completed?`<h4>考后复习</h4>${cards(items.filter(c=>c.role==='review'))}`:
   `<div class="rd-check"><div><h3>进阶考核</h3><small>随机 1 例 · ${t.passScore} 分通过${latest?' · 上次 '+latest.score+' 分':''}</small></div>
     ${p.ready?`<select id="rdExamTool" aria-label="考核标注方式"><option value="application">多边形</option><option value="innovation" ${testMode==='innovation'?'selected':''}>AI 分割</option></select>`:''}
     <button class="rd-main" data-action="draw" ${p.ready?'':'disabled'}>${t.active?'继续考核':p.ready?'开始考核':'未解锁'}</button></div>
    <small class="rd-rule">练满 ${t.minimum} 例且经验 ≥ ${t.required}%，或练满 ${t.maximum} 例</small>`}
  </div>`;
 }
 function examView(){
  const scores=provider.training.exams;
  const average=stage=>{
   const a=Object.values(scores[stage]);
   return a.length===6?a.reduce((s,v)=>s+v,0)/6:null;
  };
  const pre=average('pre'),post=average('post'),diff=pre===null||post===null?null:post-pre;
  return `<div class="rd-panel">
    <div class="rd-road rd-stats">${['pre','post'].map(k=>`<div>${phases[k]} <strong>${average(k)?.toFixed(1)??Object.keys(scores[k]).length+' / 6 例'}</strong></div>`).join('')}
    <div>变化 <strong>${diff===null?'—':(diff>0?'+':'')+diff.toFixed(1)+' 分'}</strong></div></div>
    <div class="rd-row rd-sub"><div class="rd-modes">${Object.keys(phases).map(k=>`<button data-phase="${k}" ${pressed(phase===k)}>${phases[k]}</button>`).join('')}</div>${tools(true)}</div>
    ${cards(provider.catalog.filter(c=>c.role==='exam'),scores[phase])}
    <p>前后测各取每例首次得分。自由考试可重复作答。</p></div>`;
 }
 function render(){
  const t=provider.training;
  root.innerHTML=`<div class="rd-heading"><h1>阅片训练</h1>
    <button data-action="demo">示例引导 ↗</button></div>
   <div class="rd-grid"><div>
    <div class="rd-tabs"><button data-tab="train" ${pressed(tab==='train')}>分级训练</button>
    <button data-tab="test" ${pressed(tab==='test')}>正式考试</button>
    <button data-tab="more" ${pressed(tab==='more')} ${t.passed<3?'disabled title="完成高级考核后开放"':''}>扩展练习${t.passed<3?' · 未解锁':''}</button></div>
    ${tab==='train'?training():tab==='test'?examView():
      `<div class="rd-panel"><div class="rd-row rd-sub"><h3>扩展练习</h3>${tools(false)}</div>${cards(provider.catalog.filter(c=>c.role==='extension'))}</div>`}
    <div class="rd-foot"><button data-action="upload">导入 CT</button>
     ${tab==='train'&&t.passed===3?'<button data-tab="test" data-phase="post">完成后测 →</button>':
       tab==='train'&&Object.keys(t.exams.pre).length<6?'<button data-tab="test" data-phase="pre">培训前测 →</button>':''}</div>
   </div>${skills()}</div><output role="status"></output>`;
 }
 async function home(){
  if(busy||account.review||loading)return;
  loading=true;
  try{
   await accountSave(true);
   await refresh();
   level=activeLevel();
   if(meta?.check){tab='train';if(provider.training.passed===3)phase='post'}
   launch.hidden=false;
   $('.app').hidden=true;
   companion.hidden=true;
   render();
   launch.scrollTop=0;window.scrollTo(0,0);
  }catch(e){toast(e.message)}
  finally{loading=false}
 }
 function enterWorkspace(){
  launch.hidden=true;
  $('.app').hidden=false;
  companion.hidden=false;
  companion.classList.add('collapsed');
  window.scrollTo(0,0);
 }
 async function open(cid){
  const entry=provider.catalog.find(c=>c.id===cid);
  if(!entry)throw Error('病例暂不可用');
  window.practiceMode=entry.difficulty==='exam'?testMode:mode;
  provider.caseId=cid;
  pending=entry.role==='check'?provider.training.active?.token:entry.role==='exam'?phase:null;
  enterWorkspace();
  if(!await sample()){
   launch.hidden=false;
   $('.app').hidden=true;
   companion.hidden=true;
   throw Error('病例加载失败，请重试');
  }
  currentTab='structured';
  report();
  updateImageInfo();
  if(entry.role==='demo')document.dispatchEvent(new CustomEvent('demo-case-opened',{detail:{caseId:cid,mode:window.practiceMode}}));
 }
 root.onclick=async e=>{
  const b=e.target.closest('button');
  if(!b||b.disabled||loading||busy)return;
  const d=b.dataset;
  if(d.tab)tab=d.tab;
  if(d.phase)phase=d.phase;
  if(d.stage)level=+d.stage;
  if(d.mode){if(tab==='test')testMode=d.mode;else mode=d.mode}
  if(d.action==='learn'){fromHome=true;launch.hidden=true;return window.imagingLearning.openTopic()}
  if(d.action==='drill')return startDrill();
  if(d.action==='upload'){practiceLevel=mode;return $('#accountUpload').click()}
  if(!d.case&&!['demo','draw'].includes(d.action))return render();
  loading=true;
  b.disabled=true;
  try{
   let id=d.case;
   if(d.action==='demo')id=provider.catalog.find(c=>c.role==='demo')?.id;
   if(d.action==='draw'){
    testMode=$('#rdExamTool').value;
    id=(await account.request('/api/rounds/draw',{})).id;
    await refresh();
   }
   await open(id);
  }catch(err){root.querySelector('output').textContent=err.message}
  finally{loading=false;b.disabled=false}
 };
 function startDrill(field='density'){
  const fields={density:'密度',boundary:'边界',shape:'形态',cavity:'含气腔',lobulation:'分叶',spiculation:'毛刺',贴邻胸膜:'贴邻胸膜',胸膜牵拉:'胸膜牵拉',血管集束:'血管集束',空气支气管征:'空气支气管征'};
  drill.innerHTML=`<div class="rd-row"><h3>专项练习</h3><select aria-label="专项">${Object.entries(fields).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select><button aria-label="关闭">×</button></div><div id="rdQuestion" aria-live="polite"></div>`;
  const select=drill.querySelector('select');
  if(Object.hasOwn(fields,field))select.value=field;
  drill.querySelector('button').onclick=()=>drill.close();
  drill.showModal();
  async function next(last=''){
   const version=++drillVersion;
   const q=$('#rdQuestion');
   q.textContent='正在加载切片…';
   try{
    const data=await account.request('/api/rounds/drill?field='+encodeURIComponent(select.value)+'&last='+last);
    if(!drill.open||version!==drillVersion)return;
    q.innerHTML=`<img src="data:image/png;base64,${data.image}" alt="目标病灶位于绿色框内">
     <div class="rd-answers">${data.options.map(a=>`<button>${escape(a)}</button>`).join('')}</div>
     <div class="rd-row"><b></b><button class="rd-main">下一题 →</button></div>`;
    q.querySelectorAll('.rd-answers button').forEach(b=>b.onclick=()=>{
     q.querySelectorAll('.rd-answers button').forEach(o=>{o.disabled=true;o.classList.toggle('right',o.textContent===data.answer)});
     q.querySelector('b').textContent=b.textContent===data.answer?'回答正确':'参考答案 · '+data.answer;
    });
    q.querySelector('.rd-main').onclick=()=>next(data.id);
   }catch(e){if(version===drillVersion)q.textContent=e.message}
  }
  select.onchange=()=>next();
  next();
 }
 function restore(value,cid){
  if(!provider.training)return value;
  const role=provider.catalog.find(c=>c.id===cid)?.role;
  const scope=['exam','check'].includes(role)?pending:null;
  if((value?.draft?.roundScope??null)===scope)return value;
  return {draft:{version:1,answers:{},findings:'',diagnosis:'',roundScope:scope}};
 }
 async function finish(draft){
  if(!provider.training||account.review||provider.catalog.find(c=>c.id===meta.caseId)?.role!=='practice')return;
  const button=$('#submitLesson');
  if(button)button.disabled=true;
  const current=meta;
  try{
   const result=await account.request('/api/rounds/finish',{caseId:meta.caseId,mode:window.practiceMode,
    submissionId:draft.localization.submissionId,answers:draft.answers,findings:draft.findings,diagnosis:draft.diagnosis});
   if(current!==meta||draft!==getDraft()||!account.active)return false;
   draft.roundResult=result;
  }catch(err){toast(err.message);return false}
  finally{if(button)button.disabled=false}
 }
 function afterReview(draft){
  if(!provider.training||account.review)return;
  const result=draft.roundResult;
  if(result){
   const div=document.createElement('div');
   div.className='rd-review';
   div.innerHTML=`<span>Lv.${result.level}　经验 +${result.gain}%　·　${result.total}%</span><button>返回训练 →</button>`;
   div.querySelector('button').onclick=home;
   $('.blackboard .board-stats').after(div);
  }
  const wrong=draft.evaluation.comparisons.filter(c=>!c.correct);
  const focused=wrong.find(c=>['density','boundary','shape','cavity','lobulation','spiculation','signs'].includes(c.id));
  if(focused){
   const b=document.createElement('button');
   b.className='lesson-primary';
   b.textContent=focused.label+'专项练习 →';
   b.onclick=()=>startDrill(focused.signChecks?.find(c=>!c.correct)?.name||focused.id);
   $('.blackboard').append(b);
  }
 }
 provider.ready.then(()=>{
  if(!provider.training)return;
  document.body.classList.add('has-rounds');
  document.body.append(drill);
  launch.append(root);
  level=activeLevel();
  phase=provider.training.passed===3?'post':'pre';
  $('#backLobby').textContent='← 训练首页';
  $('#backLobby').onclick=home;
  $('#selectCaseWork').hidden=true;
  $('#import small').textContent='选择病例';
  $('#accountUpload').addEventListener('change',()=>{if($('#accountUpload').files.length)enterWorkspace()},{capture:true});
  render();
 });
 return {home, finish, restore, afterReview, startDrill, enterWorkspace,
  get assessment(){return meta?.check?{token:pending}:{phase:pending}},
  returnFromLearning(){
   if(!fromHome)return false;
   fromHome=false;launch.hidden=false;return true;
  }};
})();
