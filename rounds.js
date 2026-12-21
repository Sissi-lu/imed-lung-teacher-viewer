/* Course navigation is enabled only when the authenticated catalog includes a curriculum. */
window.rounds = (() => {
 const provider = window.resultProvider;
 const modes = {learning:'点击定位',application:'多边形',innovation:'AI 分割'};
 const root = document.createElement('section');
 root.id = 'rounds';
 const drill = document.createElement('dialog');
 drill.id = 'rdDrill';
 const mark = (v, max=100) => `<span class="rd-meter"><i style="width:${Math.min(100,100*v/max)}%"></i></span>`;
 const pressed = value => `aria-pressed="${value}"`;
 const {stories,icon,scene,palettes}=window.chapters;
 function activeLevel(){
  const t=provider.training;
  return t.admin?(t.activeLevel||1):!t.demoDone?0:Math.min(3,t.passed+1);
 }
 const mobile=matchMedia('(max-width:820px)');
 let tab='train',level=0,mode='learning',testMode='application';
 let fromHome=false,loading=false,pending=null,drillVersion=0;
 let folded=mobile.matches, width=294, sidebarActions=[];
 const pref=()=>account.cacheKey('rounds:sidebar');
 const fitWidth=n=>Math.max(260, Math.min(390,Number(n)||294));
 function remember(){
  try{localStorage.setItem(pref(),JSON.stringify({width,folded:!mobile.matches&&folded}))}catch{}
 }
 function layout(){
  root.classList.toggle('folded',folded);
  root.style.setProperty('--sidebar',width+'px');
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
  total:'本级五项经验的平均值。至少练完 4 例且达到 90%，或练完 7 例，即可参加进阶考核。示例、考试和专项练习不计经验。',
  skill:'每例每项增加 25% × 正确率²，上限 100%。正确率 80% 时增加 16%。无有效参考的项目不计，重复作答只取每项最好成绩。定位与密度由标注和问答各占一半。'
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
   <div class="rd-brand"><button data-action="toggle" aria-controls="rdProfile">${icon('rail')}</button><strong>能力卡</strong></div>
   <div id="rdProfile">
    <div class="rd-id"><div class="rd-face">${doctorArt}</div>
     <div><h3>${escape(account.user.username)}</h3><span>${t.admin?'管理员':'学员'}</span><b>${rank}</b></div>
    </div>
    <div class="rd-count"><span>已完成病例数</span><strong>${t.completed} <small>/ 21</small></strong></div>
    <div class="rd-abilities"><h4>${icon('chart')} 能力评分</h4>
    ${t.skills.map(s=>`<div class="rd-skill"><div class="rd-row"><span>${s.label}</span><b>${s.score??'—'}</b></div>${mark(s.score||0)}</div>`).join('')}</div>
    <div class="rd-abilities rd-xp"><h4>单项经验 ${info('skill','单项经验')}<small>Lv.${n}</small></h4>
    ${t.skills.map((s,i)=>`<div class="rd-row"><span>${s.label}</span><b>${p.xp[i]}%</b></div>`).join('')}</div>
    <div class="rd-actions"></div>
   </div>
   <div class="rd-resize" role="separator" tabindex="0" aria-label="调整侧栏宽度" aria-orientation="vertical" aria-valuemin="260" aria-valuemax="390"></div>
  </aside><button class="rd-shade" aria-label="收起侧栏" data-action="toggle"></button>`;
 }
 function tools(isTest){
  return `<div class="rd-modes" role="group" aria-label="标注方式">${Object.entries(modes)
    .filter(([id])=>!isTest||id!=='learning')
    .map(([id,name])=>`<button data-mode="${id}" ${pressed(id===(isTest?testMode:mode))}>${name}</button>`).join('')}</div>`;
 }
 function cards(items, results=null){
  return `<div class="rd-cases">${items.map(c=>{
   const score=results?results[c.id]:c.score;
   return `<button class="rd-case ${c.difficulty}" data-case="${c.id}"><strong>${escape(c.label)}</strong><span>${score!=null?'✓ '+score+' 分':c.role==='review'?'考后复习':c.role==='extension'?'Lv.'+c.level:'开始'}${icon('arrow')}</span></button>`;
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
    <ol>${['浏览 CT','标注病灶','回答一题','提交报告'].map((v,i)=>`<li><b>${t.demoDone?'✓':i+1}</b>${v}</li>`).join('')}</ol>
    <div class="rd-row">${t.demoDone?'<button class="rd-main" data-stage="1">进入 Lv.1 →</button>':'<small>提交示例报告后解锁 Lv.1</small>'}</div></div>`;
  const checks=items.filter(c=>c.role==='review');
  return roadmap()+intro+`<div class="rd-panel">
   <div class="rd-row"><h3>综合经验 ${info('total','综合经验')}<em>${p.total}%</em></h3>
   <small>${t.admin?'管理员已解锁':completed?'已通过':ready?'可考核':'练满 '+t.minimum+' 例且经验 ≥ '+t.required+'%，或练满 '+t.maximum+' 例'}</small></div>
   ${mark(p.total)}
   <div class="rd-row rd-sub"><h3>普通练习 ${info('cases','病例难度')}</h3>${tools(false)}</div>
   ${cards(items.filter(c=>c.role==='practice'))}
   ${!completed||t.admin?`<div class="rd-check"><div><h3>${icon('trophy')}进阶考核</h3><small>随机 1 例 · ${t.passScore} 分通过${last==null?'':' · 上次 '+last+' 分'}</small></div>
     ${ready?`<select id="rdExamTool" aria-label="考核标注方式"><option value="application">多边形</option><option value="innovation" ${testMode==='innovation'?'selected':''}>AI 分割</option></select>`:''}
     <button class="rd-main" data-action="draw" ${ready?'':'disabled'}>${t.activeLevel===level?'继续考核':ready?'开始考核':'未解锁'}</button></div>`:''}
   ${checks.length?`<h4 class="rd-sub">${t.admin?'考核题库':'考后复习'}</h4>${cards(checks)}`:''}
  </div>`;
 }
 function examView(){
  const t=provider.training;
  return `<div class="rd-panel"><div class="rd-row"><h3>正式考试</h3>${tools(true)}</div>
   <p>可重复作答，显示最近一次得分。</p>${cards(provider.catalog.filter(c=>c.role==='exam'),t.examScores)}</div>`;
 }
 function render(){
  const t=provider.training;
  root.innerHTML=profile()+`<div class="rd-content">
    <div class="rd-heading"><h1>阅片训练</h1><div class="rd-logos"><img src="assets/lab-emblem.png" alt="cn Med"><img src="assets/ei-logo.png" alt="EI"></div></div>
    <nav class="rd-tabs" aria-label="训练模式">
     <button data-tab="train" ${pressed(tab==='train')}>${icon('demo')}分级训练</button>
     <button data-tab="test" ${pressed(tab==='test')}>${icon('exam')}正式考试</button>
     <button data-tab="more" ${pressed(tab==='more')} ${!t.admin&&t.passed<3?'disabled title="通过 Lv.3 后开放"':''}>${icon(!t.admin&&t.passed<3?'lock':'cases')}扩展练习</button>
    </nav>
    ${tab==='train'?training():tab==='test'?examView():
      `<div class="rd-panel"><div class="rd-row rd-sub"><h3>扩展练习</h3>${tools(false)}</div>${cards(provider.catalog.filter(c=>c.role==='extension'))}</div>`}
    <div class="rd-foot"><button data-action="learn">${icon('book')}基础知识</button>
     <button data-action="drill">${icon('target')}专项提升 ${icon('arrow')}</button></div>
    <output role="status"></output>
   </div>`;
  root.querySelector('.rd-actions').append(...sidebarActions);
  layout();
 }

 async function home(){
  if(busy||account.review||loading)return;
  loading=true;
  try{
   await accountSave(true);
   await refresh();
   if(!provider.training.admin)level=activeLevel();
   if(meta?.check)tab='train';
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
  pending=entry.role==='check'?provider.training.active?.token:entry.role==='exam'?'free':null;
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
  if(d.tip)return showTip(b);
  if(d.action==='toggle'){folded=!folded;layout();remember();return}
  if(b.closest('.rd-actions'))return;
  if(d.stage)level=+d.stage;
  if(d.mode){if(tab==='test')testMode=d.mode;else mode=d.mode}
  if(d.action==='learn'){fromHome=true;launch.hidden=true;return window.imagingLearning.openTopic()}
  if(d.action==='drill')return startDrill();
  if(!d.case&&!['demo','draw'].includes(d.action))return render();
  loading=true;
  b.disabled=true;
  try{
   let id=d.case;
   if(d.action==='demo')id=provider.catalog.find(c=>c.role==='demo')?.id;
   if(d.action==='draw'){
    testMode=$('#rdExamTool').value;
    id=(await account.request('/api/rounds/draw',{level})).id;
    await refresh();
   }
   hideTip();await open(id);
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
  if(!provider.training||account.review||!['practice','demo'].includes(provider.catalog.find(c=>c.id===meta.caseId)?.role))return;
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
   const summary=document.createElement('span');
   summary.textContent=result.demoDone?'示例完成 · Lv.1 已解锁':`Lv.${result.level}　经验 +${result.gain}%　·　${result.total}%`;
   const back=document.createElement('button');
   back.textContent='返回训练 →';
   div.append(summary,back);
   back.onclick=home;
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
  document.body.append(drill,tip);
  sidebarActions=[...document.querySelectorAll('.launch-nav .account-bar button')];
  try{
   const saved=JSON.parse(localStorage.getItem(pref()));
   width=fitWidth(saved?.width);folded=mobile.matches||!!saved?.folded;
  }catch{}
  launch.append(root);
  level=activeLevel();
  $('#backLobby').textContent='← 训练首页';
  $('#backLobby').onclick=home;
  $('#selectCaseWork').hidden=true;
  $('#import small').textContent='选择病例';
  $('#accountUpload').addEventListener('change',()=>{if($('#accountUpload').files.length)enterWorkspace()},{capture:true});
  render();
 });
 return {home, finish, restore, afterReview, startDrill, enterWorkspace,
  get assessment(){return meta?.check?{token:pending}:{}},
  returnFromLearning(){
   if(!fromHome)return false;
   fromHome=false;launch.hidden=false;return true;
  }};
})();
