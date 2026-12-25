/* Reuse the workbench with an isolated temporary draft during administrator review. */
let accountTimer,accountSeconds=0,accountLast=performance.now(),accountCounting=false,accountQueue=Promise.resolve(),accountConflict=false;
const personalDraft=getDraft,personalSave=saveDraft,personalSample=sample;
getDraft=function(){return account.review?account.review.draft:personalDraft()};
function accountValue(){return{draft:JSON.parse(JSON.stringify(!account.review&&account.active?.key?teachingDrafts.get(account.active.key)||getDraft():getDraft())),view:{slice:+$('#slice').value,window:$('#window').value,zoom,panX,panY,reportUnlocked,teachingTab,teachingQuestion,teachingBoard}}}
function accountTick(){const now=performance.now();if(accountCounting)accountSeconds+=(now-accountLast)/1000;accountLast=now;accountCounting=!!(account.active&&!account.review&&!document.hidden&&!$('.app').hidden&&$('#imagingLearning').hidden)}
function accountMessage(text,error=false){document.querySelectorAll('.account-save').forEach(el=>{el.textContent=text;el.classList.toggle('account-error',error)})}
function accountSave(ended=false,heartbeat=false){if(!heartbeat)clearTimeout(accountTimer);accountTick();const active=account.active;
 if(active?.demo){
  if(ended){teachingDrafts.delete(active.key);account.active=null;accountCounting=false;accountMessage('')}
  return accountQueue;
 }
 if(!active||account.review||accountConflict)return accountQueue;const value=heartbeat?undefined:accountValue(),seconds=accountSeconds;accountMessage('正在保存…');
 accountQueue=accountQueue.catch(()=>{}).then(async()=>{if(active!==account.active)return;try{const out=await account.request('/api/play-records/'+active.id,{...(value?{value}:{}),revision:active.revision,seconds,ended});if(value)active.revision=out.revision;accountMessage('已保存');if(ended)account.active=null}catch(e){accountMessage('保存失败：'+e.message,true);if(e.status===409)accountConflict=true;else if(!ended)accountTimer=setTimeout(()=>accountSave(),3000);throw e}});accountQueue.catch(()=>{});return accountQueue}
saveDraft=function(){if(account.review||account.active?.demo||(example&&meta&&isGuidedDemo(meta.caseId)))return;personalSave();clearTimeout(accountTimer);accountTimer=setTimeout(()=>accountSave(),500)};
function restoreAccountView(value){const v=value?.view;if(!v)return;$('#slice').value=Math.min(dims[2]-1,v.slice||0);$('#window').value=v.window||'lung';zoom=v.zoom||1;panX=v.panX||0;panY=v.panY||0;reportUnlocked=!!v.reportUnlocked;teachingTab=v.teachingTab||'structured';teachingQuestion=v.teachingQuestion||0;teachingBoard=!!v.teachingBoard;render();report()}
function isGuidedDemo(cid){
 const provider=window.resultProvider;
 return !!provider.training && provider.catalog.some(c=>c.role==='demo'&&String(c.id)===String(cid));
}
sample=async function(){if(account.review)return personalSample();if(busy)return false;try{if(account.active)await accountSave(true);const cid=String(window.resultProvider.caseId||'30'),mode=window.practiceMode;const demo=isGuidedDemo(cid);
 const progress=demo?{value:null}:await account.request('/api/progress?key='+encodeURIComponent('case:'+cid+':'+mode));const key='case:'+cid+(mode==='learning'?'':':'+mode);teachingDrafts.delete(key);if(window.rounds)progress.value=rounds.restore(progress.value,cid);if(demo){
  teachingDrafts.set(key,{version:1,answers:{},findings:'',diagnosis:'',confirmed:false,submitted:false});
  $('#window').value='lung';
 }else if(progress.value?.draft)teachingDrafts.set(key,progress.value.draft);
 if(!await personalSample())return false;
 if(demo){
  account.active={demo:true,key};
  accountConflict=false;
  accountMessage('示例不保存进度');
  return true;
 }
 const active=await account.request('/api/play-records',{caseId:cid,mode});active.key=key;account.active=active;accountSeconds=0;accountLast=performance.now();accountCounting=!document.hidden&&!$('.app').hidden&&$('#imagingLearning').hidden;accountConflict=false;if(window.rounds)active.value=rounds.restore(active.value,cid);if(active.value?.draft){teachingDrafts.set(key,active.value.draft);configure();restoreAccountView(active.value)}await accountSave();return true}catch(e){toast(e.message);return false}};
practiceRequest=function(path,data,method='POST'){if(account.active?.demo&&!account.review&&path==='/api/practice/submissions'){
 const visit=account.active;
 const payload=JSON.parse(JSON.stringify(data));
 return account.request(path,payload).then(result=>{
  if(visit===account.active)visit.annotation=result.passed?payload:null;
  return result;
 });
}
if(account.review&&path==='/api/practice/submissions')return account.request('/api/admin/play-records/'+account.review.id+'/preview-grade',data);return account.request(path,data,{method})};
const normalRequired=requireLocalization;requireLocalization=function(){return account.review?true:normalRequired()};
const normalReport=report;report=function(){if(account.review){const done=localizationFinished;localizationFinished=()=>true;try{return normalReport()}finally{localizationFinished=done}}return normalReport()};
let recordsPage=0,recordsTotal=0,recordsScroll=0,recordsRequest=0,personalContext;
document.body.insertAdjacentHTML('beforeend',`<dialog id="recordsDialog"><div class="dialog-head"><div><img class="ei-course-logo" src="assets/imed-ilr.svg?v=ilrfirst2" alt="ILR · iMED — Education Intelligence for Lung Radiology"><div class="game-name">EI · 放射科规培生教学游戏<span class="brand-en" lang="en">EI · Training Game for Radiology Residents</span></div><h2>用户游玩记录</h2></div><button id="closeRecords">关闭</button></div><input id="recordsSearch" class="records-search" placeholder="搜索用户名或病例"><div id="recordsList"></div><p id="recordsError" role="alert"></p><button id="recordsPrevious">上一页</button><span id="recordsPage"></span><button id="recordsNext">下一页</button></dialog><div id="reviewBanner" hidden><span id="reviewLabel"></span><button id="reviewReference">查看参考报告</button><button id="returnRecords">返回游玩记录</button></div>`);
$('.app').prepend($('#reviewBanner'));
async function drawRecords(){const request=++recordsRequest;try{const out=await account.request('/api/admin/play-records?q='+encodeURIComponent($('#recordsSearch').value)+'&page='+recordsPage);if(request!==recordsRequest)return;recordsTotal=out.total;$('#recordsList').replaceChildren();for(const r of out.records){const b=document.createElement('button');b.className='record-row';b.innerHTML=`<span>${escape(r.username)}</span><span>${escape(window.resultProvider.caseLabel(r.case_id)||r.name)}<small>${escape(window.resultProvider.isExamCase(r.case_id)?'考试':practiceNames[r.mode])}</small></span><span>${Math.floor(r.seconds/60)}分${Math.floor(r.seconds%60)}秒<small>${r.score==null?'未完成':escape(r.score)+' 分'}</small></span><span>${new Date(r.started*1000).toLocaleString('zh-CN')}</span>`;b.onclick=()=>openRecord(r.id);$('#recordsList').append(b)}if(!out.records.length)$('#recordsList').textContent='暂无游玩记录';$('#recordsPage').textContent=` ${recordsPage+1} / ${Math.max(1,Math.ceil(out.total/25))} `;$('#recordsPrevious').disabled=!recordsPage;$('#recordsNext').disabled=(recordsPage+1)*25>=out.total;$('#recordsError').textContent=''}catch(e){$('#recordsError').textContent=e.message}}
async function showRecords(){try{if(account.active)await accountSave(true);await drawRecords();$('#recordsDialog').showModal();$('#recordsDialog').scrollTop=recordsScroll}catch(e){toast(e.message)}}
async function openRecord(id){try{const r=await account.request('/api/admin/play-records/'+id);recordsScroll=$('#recordsDialog').scrollTop;personalContext=personalContext||{caseId:window.resultProvider.caseId,mode:window.practiceMode,value:ct?accountValue():null};account.review={id,draft:JSON.parse(JSON.stringify(r.snapshot?.draft||{version:1,answers:{},findings:'',diagnosis:'',localization:{attempts:0,outcome:'pending'}}))};releasePractice();window.practiceMode=r.mode;window.resultProvider.caseId=r.case_id;$('#recordsDialog').close();launch.hidden=true;$('.app').hidden=false;document.body.classList.add('reviewing');$('#reviewBanner').hidden=false;$('#reviewLabel').textContent=r.username+' · '+(window.resultProvider.caseLabel(r.case_id)||r.name)+' · 临时调整，不保存';if(!await personalSample())throw Error('病例加载失败，请返回游玩记录');restoreAccountView(r.snapshot);reportUnlocked=true;report();}catch(e){toast(e.message)}}
$('#returnRecords').onclick=async()=>{releasePractice();account.review=null;document.body.classList.remove('reviewing');$('#reviewBanner').hidden=true;$('.app').hidden=true;launch.hidden=false;ct=null;meta=null;window.resultProvider.caseId=personalContext?.caseId;window.practiceMode=personalContext?.mode||'learning';await showRecords()};
$('#closeRecords').onclick=async()=>{$('#recordsDialog').close();if(personalContext?.value){window.resultProvider.caseId=personalContext.caseId;window.practiceMode=personalContext.mode;await sample();restoreAccountView(personalContext.value)}else if(ct&&!$('.app').hidden&&!account.active)await sample();personalContext=null};
$('#recordsPrevious').onclick=()=>{recordsPage--;drawRecords()};$('#recordsNext').onclick=()=>{recordsPage++;drawRecords()};$('#recordsSearch').oninput=()=>{recordsPage=0;drawRecords()};
$('#reviewReference').onclick=()=>{const dialog=document.createElement('dialog');dialog.innerHTML='<h2>参考报告</h2><button>关闭</button><div>'+ (meta.sections||[]).map(s=>'<h3>'+escape(s.title)+'</h3>'+s.rows.map(row=>'<p>'+escape(row.join('：'))+'</p>').join('')).join('')+'<h3>影像所见</h3><p>'+escape(meta.findings||'无参考报告')+'</p><h3>诊断意见</h3><p>'+escape(meta.diagnosis||'无参考报告')+'</p></div>';document.body.append(dialog);dialog.querySelector('button').onclick=()=>{dialog.close();dialog.remove()};dialog.showModal()};
const backLobby=$('#backLobby').onclick;$('#backLobby').onclick=async()=>{try{await accountSave(true);backLobby()}catch(e){toast(e.message)}};
$('#startReading').addEventListener('click',()=>{if(ct&&!account.active&&!account.review)sample()});
$('#file').onchange=async e=>{const file=e.target.files[0];if(!file||account.review)return;try{if(account.active)await accountSave(true);status('正在上传并校验影像…');const out=await account.request('/api/uploads',file,{headers:{'X-Filename':encodeURIComponent(file.name)}});window.resultProvider.caseId=out.id;window.practiceMode=caseLevel(false);$('#importDialog').close();if($('#caseDialog').open)$('#caseDialog').close();await sample()}catch(ex){toast(ex.message)}finally{e.target.value=''}};
$('#caseDialog p').insertAdjacentHTML('afterend','<label class="quiet">导入我的 CT（上传保存）<input id="accountUpload" type="file" accept=".nii,.nii.gz"></label>');$('#accountUpload').onchange=e=>$('#file').onchange(e);
account.ready.then(()=>{for(const target of ['.launch-nav','header']){const bar=document.createElement('div');bar.className='account-bar';const name=document.createElement('span');name.textContent=account.user.username+(account.user.role==='admin'?' · 管理员':'');bar.append(name);if(account.user.role==='admin'){const b=document.createElement('button');b.textContent='用户游玩记录';b.dataset.recordsEntry='true';b.onclick=showRecords;bar.append(b)}const logout=document.createElement('button');logout.textContent='退出登录';logout.onclick=async()=>{logout.disabled=true;try{try{if(account.flushLearning)await account.flushLearning();if(!account.review)await accountSave(true)}catch(e){accountMessage('进度未保存：'+e.message,true)}releasePractice();try{await account.request('/api/auth/logout',{})}catch(e){if(e.status!==401)throw e}clearTimeout(accountTimer);account.active=null;account.user=null;account.csrf='';document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());document.body.classList.remove('authenticated');location.replace('/')}catch(e){toast(e.message)}finally{logout.disabled=false}};bar.append(logout);const state=document.createElement('span');state.className='account-save';bar.append(state);document.querySelector(target).append(bar)}});
setInterval(()=>{accountTick();if(account.active&&!account.review)accountSave(false,true)},15000);
document.addEventListener('visibilitychange',()=>{accountTick();if(account.active)accountSave().catch(()=>{})});
window.addEventListener('pagehide',()=>{accountTick();if(account.active&&!account.active.demo&&!account.review)account.request('/api/play-records/'+account.active.id,{seconds:accountSeconds},{keepalive:true}).catch(()=>{})});
for(const id of ['slice','window','zoomIn','zoomOut','homeView'])$('#'+id).addEventListener('change',()=>{if(account.active)saveDraft()});

document.addEventListener('click',()=>queueMicrotask(accountTick));
$('#slice').addEventListener('input',()=>{if(account.active)saveDraft()});
for(const id of ['zoomIn','zoomOut','homeView'])$('#'+id).addEventListener('click',()=>{if(account.active)saveDraft()});
for(const event of ['wheel','pointerup'])$('#viewport').addEventListener(event,()=>{if(account.active)saveDraft()});
