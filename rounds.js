/* Course navigation is enabled only when the authenticated catalog includes a curriculum. */
window.rounds = (() => {
 const provider = window.resultProvider;
 const modes = {learning:'学习',application:'应用',innovation:'创新'};
 const techniques = {learning:'点击定位',application:'多边形',innovation:'AI 分割'};
 const root = document.createElement('section');
 root.id = 'rounds';
 const mark = (v, max=100) => `<span class="rd-meter"><i style="width:${Math.min(100,100*v/max)}%"></i></span>`;
 const pressed = value => `aria-pressed="${value}"`;
 const {stories,icon,scene,palettes}=window.chapters;
 function activeLevel(){
  const t=provider.training;
  return t.admin?(t.activeLevel||1):!t.demoDone?0:Math.min(3,t.passed+1);
 }
 const mobile=matchMedia('(max-width:820px)');
 let tab='train',level=0;
 const selections = new Map();
 function allowedModes(stage){
  if(stage==='exam')return provider.training.examModes||['application'];
  return provider.training.levelModes[stage==='extension'?0:stage];
 }
 function caseStage(entry){
  return ['exam','extension'].includes(entry.role)?entry.role:entry.level||0;
 }
 function selectedMode(stage){
  const allowed=allowedModes(stage);
  const previous=selections.get(stage);
  return allowed.includes(previous)?previous:allowed[0];
 }
 let reading=false,loading=false,pending=null,nav;
 let folded=mobile.matches, width=294, sidebarActions=[];
 const pref=()=>account.cacheKey('rounds:sidebar');
 const fitWidth=n=>Math.max(260, Math.min(390,Number(n)||294));
 function remember(){
  try{localStorage.setItem(pref(),JSON.stringify({width,folded:!mobile.matches&&folded}))}catch{}
 }
 function layout(){
  root.classList.toggle('folded',folded);
  launch.style.setProperty('--sidebar',width+'px');
  const toggle=root.querySelector('[data-action="toggle"]');
  toggle.setAttribute('aria-expanded',String(!folded));
  toggle.setAttribute('aria-label',folded?'展开能力卡':'收起能力卡');
  root.querySelector('#rdProfile').hidden=folded;
  root.querySelector('.rd-resize').setAttribute('aria-valuenow',width);
  hideTip();
 }
 mobile.addEventListener('change',()=>{if(provider.training){folded=mobile.matches;layout()}});
 root.addEventListener('pointerdown',e=>{
  const bar=e.target.closest('.rd-resize');
  if(!bar)return;
  const x=e.clientX, initial=width;
  bar.setPointerCapture(e.pointerId);
  bar.onpointermove=event=>{width=fitWidth(initial+event.clientX-x);layout()};
  bar.onlostpointercapture=()=>{bar.onpointermove=null;remember()};
 });
 root.addEventListener('keydown',e=>{
  if(e.target.matches('.rd-resize')&&['ArrowLeft','ArrowRight'].includes(e.key)){
   e.preventDefault();
   width=fitWidth(width+(e.key==='ArrowLeft'?-12:12));layout();remember();
  }
 });
 async function refresh(){
  const data=await account.request('/api/cases');
  provider.catalog=data.cases;
  provider.training=data.training;
  provider.caseIds=buildCaseIdMap(data.cases);
 }
 const help={
  cases:'长径 L（mm）的尺寸分为 1.6 × (30 − L)，限制在 0–40 分。边界模糊 +20，不规则形或楔形 +10，含气腔 +10。实性、软组织、纯磨玻璃、部分实性依次加 0、5、15、20 分。总分低于 25 为初级，25 至不足 50 为中级，50 及以上为高级。',
  total:'本级五项经验的平均值。至少练完 4 例且达到 90%，或练完 7 例，即可参加进阶考核。示例、考试和能力训练不计经验。',
  skill:'每例每项增加 25% × 正确率²，上限 100%。正确率 80% 时增加 16%。无有效参考的项目不计，重复作答只取每项最好成绩。定位与定性由标注和问答各占一半。'
 };
 const tip=document.createElement('div');
 tip.id='rdTip';tip.hidden=true;tip.setAttribute('role','tooltip');
 const info=(key,name)=>`<button class="rd-info" data-tip="${key}" aria-label="${name}说明" aria-describedby="rdTip">?</button>`;
 function hideTip(){tip.hidden=true}
 function showTip(b){
  tip.textContent=help[b.dataset.tip];tip.hidden=false;
  const rect=b.getBoundingClientRect();
  tip.style.left=Math.max(10,Math.min(rect.left-15,innerWidth-tip.offsetWidth-12))+'px';
  tip.style.top=(innerHeight-rect.bottom>tip.offsetHeight+16?rect.bottom+9:Math.max(8,rect.top-tip.offsetHeight-9))+'px';
 }
 for(const ev of ['pointerover','focusin'])root.addEventListener(ev,e=>{if(e.target.matches('.rd-info'))showTip(e.target)});
 for(const ev of ['pointerout','focusout'])root.addEventListener(ev,e=>{if(e.target.matches('.rd-info'))hideTip()});
 launch.addEventListener('scroll',hideTip,true);
 window.addEventListener('resize',hideTip);
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('.rd-info'))hideTip()});
 document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||launch.hidden||!provider.training)return;
  if(!tip.hidden)hideTip();
  else if(mobile.matches&&!folded&&!document.querySelector('dialog[open]')){folded=true;layout()}
 });
 function profile(){
  const t=provider.training, n=level||1, p=t.levels[n-1];
  const rank=t.admin?'全等级':!t.demoDone?'见习':t.passed===3?'已通关':'Lv.'+(t.passed+1)+' '+stories[t.passed+1][0];
  return `<aside class="rd-side">
   <div class="rd-brand"><button data-action="toggle" aria-controls="rdProfile">${icon('rail')}</button><strong>能力卡 <small lang="en">Profile</small></strong></div>
   <div id="rdProfile">
    <div class="rd-id"><div class="rd-face">${doctorArt}</div>
     <div><h3>${escape(account.user.username)}</h3><span>${t.admin?'管理员':'学员'}</span><b>${rank}</b></div>
    </div>
    <div class="rd-count"><span>已完成病例数 <small lang="en">Cases</small></span><strong>${t.completed} <small>/ 21</small></strong></div>
    <div class="rd-abilities"><h4>${icon('chart')} 能力评分 <small lang="en">Skills</small></h4>
    ${t.skills.map(s=>`<div class="rd-skill"><div class="rd-row"><span>${s.label}</span><b>${s.score??'—'}</b></div>${mark(s.score||0)}</div>`).join('')}</div>
    <details class="rd-abilities rd-xp"><summary>本级经验 · Lv.${n}</summary><h4>单项经验 ${info('skill','单项经验')}<small>Lv.${n}</small></h4>
    ${t.skills.map((s,i)=>`<div class="rd-row"><span>${s.label}</span><b>${p.xp[i]}%</b></div>`).join('')}</details>
    <div class="rd-actions"></div>
   </div>
   <div class="rd-resize" role="separator" tabindex="0" aria-label="调整侧栏宽度" aria-orientation="vertical" aria-valuemin="260" aria-valuemax="390"></div>
  </aside><button class="rd-shade" aria-label="收起侧栏" data-action="toggle"></button>`;
 }
 function tools(isTest){
  const stage=isTest?'exam':tab==='more'?'extension':level;
  const active=selectedMode(stage);
  return `<div class="rd-modes" role="group" aria-label="标注方式">${Object.entries(modes)
    .filter(([id])=>allowedModes(stage).includes(id))
    .map(([id,name])=>`<button data-mode="${id}" title="${techniques[id]}" ${pressed(id===active)}>${name}</button>`).join('')}</div>`;
 }
 function cards(items, results=null){
  return `<div class="rd-cases">${items.map(c=>{
   const score=results?results[c.id]:c.score;
   return `<button class="rd-case ${c.difficulty}" data-case="${c.id}"><strong>${escape(c.label)}</strong><span>${score!=null?'✓ '+score+' 分':c.role==='review'?'考核重练':c.role==='extension'?'Lv.'+c.level:'开始'}${icon('arrow')}</span></button>`;
  }).join('')}</div>`;
 }
 function roadmap(){
  const t=provider.training;
  return `<nav class="rd-road" aria-label="章节">${stories.map(([name],i)=>{
   const done=i===0?t.demoDone:i<=t.passed;
   const locked=!t.admin&&i>0&&(!t.demoDone||i>t.passed+1);
   const badge=locked?'lock':done?'check':['demo','pine','peak','trophy'][i];
   return `<button data-stage="${i}" ${pressed(level===i)} ${locked?'disabled':''}>
    <span class="rd-medal">${icon(badge)}</span><span><strong>${i?'Lv.'+i+' '+name:name}</strong>
    <small>${locked?'未解锁':done?'已完成':i?t.levels[i-1].count+' / 7 例':'1 例'}</small></span></button>`;
  }).join('')}</nav>`;
 }
 function training(){
  const t=provider.training,p=t.levels[level-1],completed=level>0&&level<=t.passed;
  const ready=t.admin||p?.ready;
  const items=provider.catalog.filter(c=>c.level===level&&c.role!=='extension');
  const last=t.lastChecks[level], demo=provider.catalog.find(c=>c.role==='demo');
  const [name,title,text]=stories[level];
  const intro=`<div class="rd-story" style="--sky:${palettes[level][0]}">
   ${scene(level)}<div class="rd-copy"><b>${level?'第'+['','一','二','三'][level]+'章 · '+name:'序章 · 示例引导'}</b>
    <h2>${title}</h2><p>${text}</p>
    ${level?'':`<button class="rd-main" data-action="demo" ${demo?'':'disabled'}>${!demo?'示例暂不可用':t.demoDone?'重温示例':'开始示例'} ${icon('arrow')}</button>`}
   </div></div>`;
  if(!level)return roadmap()+intro+`<div class="rd-panel rd-demo">
    <div class="rd-row"><h3>示例任务</h3>${tools(false)}</div>
    <p>每次进入示例都从头开始。只保留解锁状态，不保存操作和作答结果。</p>
    <ol>${['浏览 CT','标注病灶','回答一题','提交报告'].map((v,i)=>`<li><b>${i+1}</b>${v}</li>`).join('')}</ol>
    <div class="rd-row">${t.demoDone?'<button class="rd-main" data-stage="1">进入 Lv.1 →</button>':'<small>提交示例报告后解锁 Lv.1</small>'}</div></div>`;
  const checks=items.filter(c=>c.role==='review');
  return roadmap()+intro+`<div class="rd-panel">
   <div class="rd-row"><h3>综合经验 ${info('total','综合经验')}<em>${p.total}%</em></h3>
   <small>${t.admin?'管理员已解锁':completed?'已通过':ready?'可考核':'练满 '+t.minimum+' 例且经验 ≥ '+t.required+'%，或练满 '+t.maximum+' 例'}</small></div>
   ${mark(p.total)}
   <div class="rd-row rd-sub"><h3>普通练习 ${info('cases','病例难度')}</h3>${tools(false)}</div>
   ${cards(items.filter(c=>c.role==='practice'))}
   ${!completed||t.admin?`<div class="rd-check"><div><h3>${icon('trophy')}进阶考核</h3><small>随机 1 例 · ${t.passScore} 分通过${last==null?'':' · 上次 '+last+' 分'}</small></div>
     ${ready&&allowedModes(level).length>1?`<select id="rdExamTool" aria-label="考核标注方式">
      ${allowedModes(level).map(id=>`<option value="${id}" ${id===selectedMode(level)?'selected':''}>${modes[id]}</option>`).join('')}
     </select>`:`<small>${modes[selectedMode(level)]}</small>`}
     <button class="rd-main" data-action="draw" ${ready?'':'disabled'}>${t.activeLevel===level?'继续考核':ready?'开始考核':'未解锁'}</button></div>`:''}
   ${checks.length?`<h4 class="rd-sub">${t.admin?'考核题库':'考核重练'}</h4>${cards(checks)}`:''}
  </div>`;
 }
 function examView(){
  const t=provider.training;
  return `<div class="rd-panel"><div class="rd-row"><h3>正式考试</h3>${tools(true)}</div>
   <p>可重复作答，显示最近一次得分。</p>${cards(provider.catalog.filter(c=>c.role==='exam'),t.examScores)}</div>`;
 }
 function readingView(){
  const t=provider.training;
  return `    <nav class="rd-tabs" aria-label="训练模式">
     <button data-tab="train" ${pressed(tab==='train')}>${icon('demo')}分级训练</button>
     <button data-tab="test" ${pressed(tab==='test')}>${icon('exam')}正式考试</button>
     <button data-tab="more" ${pressed(tab==='more')} ${!t.admin&&t.passed<3?'disabled title="通过 Lv.3 后开放"':''}>${icon(!t.admin&&t.passed<3?'lock':'cases')}扩展练习</button>
    </nav>
    ${tab==='train'?training():tab==='test'?examView():
      `<div class="rd-panel"><div class="rd-row rd-sub"><h3>扩展练习</h3>${tools(false)}</div>${cards(provider.catalog.filter(c=>c.role==='extension'))}</div>`}
    <output role="status"></output>`;
 }
 let studyMode='';
 function renderContent(){
  const main=root.querySelector('.rd-content');
  main.innerHTML=`<div class="rd-heading">
    <div class="rd-logos"><img class="combined-logo" src="assets/imed-ilr.svg?v=ilrfirst2" alt="ILR · iMED — Education Intelligence for Lung Radiology"></div>
    <div class="game-name">EI · 放射科规培生教学游戏<span class="brand-en" lang="en">EI · Training Game for Radiology Residents</span></div>
   </div>
   <div class="rd-title">${reading||studyMode?'<button data-action="hub">← 首页</button>':''}<h1 tabindex="-1">${studyMode==='skills'?'能力训练 <small lang="en">Skills Training</small>':studyMode==='basics'?'基础知识学习 <small lang="en">Fundamentals</small>':reading?'阅片练习 <small lang="en">Imaging Reading</small>':'Imaging'}</h1>
   </div>${studyMode?'':reading?readingView():window.chapters.portal(provider.training,provider.catalog,activeLevel())}`;
 }
 function studyHeader(focused){
  const next=focused?'skills':'basics';
  if(studyMode===next)return;
  studyMode=next;
  renderContent();
  root.querySelector('.rd-title h1').focus({preventScroll:true});
 }
 function render(){
  const scroll=root.querySelector('#rdProfile')?.scrollTop||0;
  root.innerHTML=profile()+'<div class="rd-content" role="main"></div>';
  root.querySelector('.rd-actions').append(...sidebarActions);
  renderContent();
  layout();
  root.querySelector('#rdProfile').scrollTop=scroll;
 }
 function switchView(toReading){
  hideTip();
  reading=toReading;
  renderContent();
  launch.scrollTop=0;
  root.querySelector(reading?'h1':'[data-action=read]').focus({preventScroll:true});
 }
 function study(field){
  hideTip();
  launch.classList.add('rd-studying');
  launch.append($('#imagingLearning'));
  launch.scrollTop=0;
  if(field)return window.imagingLearning.startDrill(field);
  return window.imagingLearning.openTopic();
 }

 function listRoute(){
  return {page:'read',tab,level,scroll:launch.scrollTop};
 }
 function home(){
  if(!loading&&!busy&&!account.review)nav?.backTo('read');
 }
 function trackLesson(lesson, replace=false){
  if(!nav||account.review)return;
  const current=nav.current;
  const source=current.page==='lesson'?current.source:current;
  nav.visit({page:'lesson',source,lesson},replace&&current.page==='lesson');
 }

 async function restoreScreen(route){
  const learn=window.imagingLearning;
  const base=route.page==='lesson'?route.source:route;
  const target=base.page==='case'?base:null;
  const sameCase=target && account.active && meta?.caseId===target.id &&
   window.practiceMode===target.mode && pending===target.scope;
  if(account.review)throw Error('请先退出记录回看');
  hideTip();
  if(account.active&&!sameCase){
   await accountSave(true);
   document.dispatchEvent(new Event('case-loading'));
  }
  const movingWithinLesson=route.page==='lesson' && !$('#imagingLearning').hidden &&
   (sameCase || (!target && launch.classList.contains('rd-studying')));
  if(movingWithinLesson)return learn.restoreView(route.lesson);
  if(!$('#imagingLearning').hidden)learn.closeView();
  if((target&&!sameCase) || base.page==='read'){
   await refresh();
   const list=target?target.list:base;
   tab=list.tab;
   level=list.level;
   if(!provider.training.admin){
    if(level>activeLevel())level=activeLevel();
    if(tab==='more'&&provider.training.passed<3)tab='train';
   }
   reading=true;
   launch.hidden=false;
   $('.app').hidden=true;
   companion.hidden=true;
   render();
   launch.scrollTop=list.scroll;
   window.scrollTo(0,0);
   if(target){
    const entry=provider.catalog.find(c=>c.id===target.id);
    // A completed exam can become a review case. Never reuse the original attempt.
    if(!entry || entry.role!==target.role ||
       (entry.role==='check' && provider.training.active?.token!==target.scope)){
     toast('本次考核已结束或病例暂不可用');
     return listRoute();
    }
    selections.set(caseStage(entry),target.mode);
    try{await open(target.id)}
    catch(error){toast(error.message);return listRoute()}
   }
  }else if(base.page==='hub'){
   launch.hidden=false;
   $('.app').hidden=true;
   companion.hidden=true;
   switchView(false);
  }
  if(route.page==='lesson'){
   if($('#imagingLearning').hidden){
    if(target&&route.lesson.page==='drills')learn.startDrill(route.lesson.drill.field);
    else if(target)await learn.openTopic(route.lesson.topicId);
    else await study();
   }
   learn.restoreView(route.lesson);
  }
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
  window.practiceMode=selectedMode(caseStage(entry));
  provider.caseId=cid;
  pending=entry.role==='check'?provider.training.active?.token:entry.role==='exam'?'free':entry.role==='review'?'retake':null;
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
 root.addEventListener('change',e=>{
  if(e.target.id==='rdExamTool'){
   selections.set(level,e.target.value);
   root.querySelectorAll('.rd-modes button').forEach(button=>
    button.setAttribute('aria-pressed',String(button.dataset.mode===e.target.value)));
  }
 });
 root.onclick=async e=>{
  const b=e.target.closest('button');
  if(!b||b.disabled||loading||busy||nav.restoring)return;
  const d=b.dataset;
  if(d.tab||d.stage){
   if(d.tab===tab||Number(d.stage)===level)return;
   nav.visit(listRoute(),true);
   if(d.tab)tab=d.tab;
   if(d.stage)level=+d.stage;
   render();
   nav.visit(listRoute());
   return;
  }
  if(d.tip)return showTip(b);
  if(d.action==='toggle'){folded=!folded;layout();remember();return}
  if(b.closest('.rd-actions'))return;
  if(d.mode){
   selections.set(tab==='test'?'exam':tab==='more'?'extension':level,d.mode);
  }
  if(d.action==='ability')return study(window.focusDrills.entry(d.skill));
  if(d.action==='learn')return study();
  if(d.action==='hub')return nav.backTo('hub');
  if(d.action==='resume'||d.action==='revisit'){
   const entry=d.id && provider.catalog.find(c=>c.id===d.id);
   level=entry?.level??activeLevel();
   tab='train';
   switchView(true);
   nav.visit(listRoute());
   const nextCase=entry||provider.catalog.find(c=>c.level===level&&c.role==='practice'&&c.score==null);
   const card=[...root.querySelectorAll('[data-case]')].find(b=>b.dataset.case===nextCase?.id);
   const examButton=provider.training.levels[level-1]?.ready&&root.querySelector('[data-action=draw]:enabled');
   const target=!level?root.querySelector('[data-action=demo]'):
    (entry&&card)||examButton||card||root.querySelector('.rd-case');
   if(target && (!level||entry))target.click();
   else if(target){target.scrollIntoView({block:'nearest'});target.focus({preventScroll:true})}
   return;
  }
  if(d.action==='read'){
   switchView(true);
   nav.visit(listRoute());
   return;
  }
  if(!d.case&&!['demo','draw'].includes(d.action))return render();
  const list=listRoute();
  nav.visit(list,true);
  loading=true;
  b.disabled=true;
  try{
   let id=d.case;
   if(d.action==='demo')id=provider.catalog.find(c=>c.role==='demo')?.id;
   if(d.action==='draw'){
    id=(await account.request('/api/rounds/draw',{level})).id;
    await refresh();
   }
   const entry=provider.catalog.find(c=>c.id===id);
   if(!entry)throw Error('病例暂不可用');
   const route={page:'case',id,role:entry.role,list};
   nav.visit(route);
   hideTip();
   try{await open(id)}
   catch(error){nav.backTo('read');throw error}
   route.mode=window.practiceMode;
   route.scope=pending;
  }catch(err){root.querySelector('output').textContent=err.message}
  finally{loading=false;b.disabled=false;nav.resume()}
 };
 function restore(value,cid){
  if(!provider.training)return value;
  const role=provider.catalog.find(c=>c.id===cid)?.role;
  const scope=['exam','check','review'].includes(role)?pending:null;
  if((value?.draft?.roundScope??null)===scope)return value;
  return {draft:{version:1,answers:{},findings:'',diagnosis:'',roundScope:scope}};
 }
 async function finish(draft){
  if(!provider.training||account.review||!['practice','demo'].includes(provider.catalog.find(c=>c.id===meta.caseId)?.role))return;
  const button=$('#submitLesson');
  if(button)button.disabled=true;
  const current=meta;
  try{
   const result=await account.request('/api/rounds/finish',{caseId:meta.caseId,mode:window.practiceMode,
    submissionId:draft.localization.submissionId,demoAnnotation:account.active?.demo?account.active.annotation:undefined,answers:draft.answers,findings:draft.findings,diagnosis:draft.diagnosis});
   if(current!==meta||draft!==getDraft()||!account.active)return false;
   if(result.growth)provider.training.growth=result.growth;
   if(account.active.demo){
    account.active.demoToken=result.demoToken;
    delete result.demoToken;
   }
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
   const summary=document.createElement('span');
   summary.textContent=result.demoDone?'示例完成 · Lv.1 已解锁':`Lv.${result.level}　经验 +${result.gain}%　·　${result.total}%`;
   const back=document.createElement('button');
   back.textContent='返回训练 →';
   div.append(summary,back);
   back.onclick=home;
   $('.blackboard .board-stats').after(div);
  }
  const wrong=draft.evaluation.comparisons.filter(c=>!c.correct);
  const focused=wrong.find(c=>['density','boundary','shape','cavity','lobulation','spiculation','signs','enhance','risk','lobe','segment','count','long','short','height'].includes(c.id));
  if(focused){
   const b=document.createElement('button');
   b.className='lesson-primary';
   const field=['count','long','short','height'].includes(focused.id)?'measure':['lobe','segment'].includes(focused.id)?'location':focused.signChecks?.find(c=>!c.correct)?.name||focused.id;
   const label={measure:'数目与尺寸',location:'肺叶与肺段',risk:'Lu-RADS',enhance:'强化'}[field]||focused.label;
   b.textContent=label+'能力训练 →';
   b.onclick=()=>window.imagingLearning.startDrill(field);
   $('.blackboard').append(b);
  }
 }
 function openFeedback(inbox){
  const dialog=document.createElement('dialog');
  dialog.className='ei-feedback';
  dialog.setAttribute('aria-labelledby','eiFeedbackTitle');
  dialog.innerHTML=`<div class="dialog-head"><h2 id="eiFeedbackTitle">${inbox?'全部反馈':'意见反馈'}</h2>
   <button type="button" data-close aria-label="关闭">×</button></div>
   ${inbox?'<section></section><button data-more>加载更多</button>':
    '<form><label>反馈内容<textarea rows="6" maxlength="2000" required placeholder="遇到了什么问题？你希望我们怎样改进？"></textarea></label><p>管理员可查看你的用户名和反馈内容。请勿填写患者姓名、检查号等隐私信息。</p><button type="submit">提交反馈</button></form>'}
   <p role="status" aria-live="polite"></p>`;
  document.body.append(dialog);
  const status=dialog.querySelector('[role=status]');
  dialog.querySelector('[data-close]').onclick=()=>dialog.close();
  dialog.onclose=()=>dialog.remove();
  dialog.showModal();
  if(!inbox){
   const form=dialog.querySelector('form');
   const input=form.querySelector('textarea');
   const submit=form.querySelector('button');
   input.focus();
   form.onsubmit=async event=>{
    event.preventDefault();
    if(submit.disabled)return;
    const message=input.value.trim();
    if(!message){status.textContent='请先填写反馈内容。';input.focus();return}
    input.readOnly=submit.disabled=true;
    status.textContent='正在提交…';
    try{
     await account.request('/api/feedback',{message});
     form.hidden=true;
     status.textContent='反馈已提交，感谢你的建议！';
     dialog.querySelector('[data-close]').focus();
    }catch(error){
     input.readOnly=submit.disabled=false;
     status.textContent=error.message;
    }
   };
   return;
  }
  const list=dialog.querySelector('section');
  const more=dialog.querySelector('[data-more]');
  let before=0;
  more.onclick=async()=>{
   more.disabled=true;
   status.textContent='正在读取反馈…';
   try{
    const page=await account.request('/api/admin/feedback?before='+before);
    for(const item of page.items){
     const card=document.createElement('article');
     const title=document.createElement('strong');
     title.textContent=item.username+' · '+new Date(item.created*1000).toLocaleString('zh-CN');
     const content=document.createElement('p');
     content.textContent=item.message;
     card.append(title,content);
     list.append(card);
     before=item.id;
    }
    more.hidden=!page.more;
    status.textContent=before?'':'暂无反馈。';
   }catch(error){
    status.textContent=error.message;
    more.textContent='重试';
   }finally{more.disabled=false}
  };
  more.click();
 }
 function feedbackAction(inbox){
  const button=document.createElement('button');
  button.type='button';
  button.textContent=inbox?'查看反馈':'意见反馈';
  button.onclick=()=>openFeedback(inbox);
  return button;
 }
 provider.ready.then(()=>{
  if(!provider.training)return;
  document.body.classList.add('has-rounds');
  document.body.append(tip);
  sidebarActions=[feedbackAction(false)];
  if(account.user.role==='admin')sidebarActions.push(feedbackAction(true));
  sidebarActions.push(...document.querySelectorAll('.launch-nav .account-bar button'));
  try{
   const saved=JSON.parse(localStorage.getItem(pref()));
   width=fitWidth(saved?.width);folded=mobile.matches||!!saved?.folded;
  }catch{}
  nav=trainingHistory(restoreScreen,()=>loading);
  launch.append(root);
  level=activeLevel();
  $('#backLobby').textContent='← 阅片练习';
  $('#backLobby').onclick=home;
  $('#selectCaseWork').hidden=true;
  $('#import small').textContent='选择病例';
  $('#accountUpload').addEventListener('change',()=>{if($('#accountUpload').files.length)enterWorkspace()},{capture:true});
  render();
 });
 return {home, finish, restore, afterReview, enterWorkspace, trackLesson, studyHeader,
  leaveLesson(){
   if(nav?.current.page!=='lesson'||account.review)return false;
   return nav.backTo(nav.current.source.page);
  },
  get assessment(){return meta?.check&&!meta.retake?{token:pending}:{}},
  returnFromLearning(){
   if(!launch.classList.contains('rd-studying'))return false;
   document.body.append($('#imagingLearning'));
   launch.classList.remove('rd-studying');
   const action=studyMode==='skills'?'ability':'learn';
   studyMode='';
   renderContent();
   launch.scrollTop=0;
   root.querySelector('.rd-entries [data-action='+action+']')?.focus({preventScroll:true});
   return true;
  }};
})();
