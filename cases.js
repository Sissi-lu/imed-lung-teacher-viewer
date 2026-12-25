window.practiceMode='learning';
const caseDifficultyLabels={easy:'简单',medium:'中等',hard:'困难',demo:'示例',exam:'考试'};
let showExamCases=false;
let practiceLevel=null,examLevel='application';
function caseLevel(isExam){return isExam?examLevel:(practiceLevel||'learning')}
function updateCaseLevels(){
 const all=document.querySelector('#allPracticeCases');
 all.hidden=showExamCases;
 all.setAttribute('aria-pressed',String(practiceLevel===null));
 document.querySelectorAll('[data-level]').forEach(button=>{
  button.hidden=(showExamCases&&button.dataset.level==='learning') ||
   (button.dataset.level==='innovation'&&!window.resultProvider.samEnabled);
  button.setAttribute('aria-pressed',String(button.dataset.level===(showExamCases?examLevel:practiceLevel)));
 });
}
document.body.insertAdjacentHTML('beforeend',`<dialog id="caseDialog" class="case-dialog"><div class="dialog-head"><div><div class="eyebrow">70 SERVER · PULM</div><h2>选择病例与练习难度</h2></div><button id="closeCases" class="quiet">✕ 关闭</button></div><p>选择 Pulm 病例，关联原图、分割标签和对应报告。</p><div class="practice-levels" role="group" aria-label="练习难度"><button data-level="learning" aria-pressed="false">🌿 学习<small>点击定位</small></button><button data-level="application" aria-pressed="false">✏ 应用<small>多边形标注</small></button><button data-level="innovation" hidden aria-pressed="false">✦ 创新<small>AI交互分割</small></button></div><input id="caseSearch" type="search" placeholder="搜索病例编号或检查号" aria-label="搜索病例"><button type="button" id="allPracticeCases" class="quiet" aria-pressed="true">全部练习</button><button type="button" id="examCasesFilter" class="quiet" aria-pressed="false" hidden>考试</button><div id="caseCount"></div><div id="caseList"></div><p id="caseError" role="status"></p></dialog>`);
async function showCases(){await window.resultProvider.ready;if(window.resultProvider.training)return window.rounds.home();if(window.resultProvider.mode!=='server'){toast('当前为本地预览，请在70服务器页面选择全部病例');return}drawCases();document.querySelector('#caseDialog').showModal()}
function drawCases(){
 updateCaseLevels();
 const query=document.querySelector('#caseSearch').value.trim().toLowerCase();
 const provider=window.resultProvider;
 const catalog=provider.catalog;
 const examCount=catalog.filter(exam.catalogCard).length;
 const filter=document.querySelector('#examCasesFilter');
 filter.hidden=examCount===0;
 filter.textContent='考试（'+examCount+'）';
 filter.setAttribute('aria-pressed',String(showExamCases));
 const list=catalog.filter(c=>exam.catalogCard(c)===showExamCases &&
  (showExamCases||!practiceLevel||!c.practiceMode||c.practiceMode===practiceLevel) &&
  [provider.caseLabel(c.id),c.examId].some(value=>String(value??'').toLowerCase().includes(query)));
 document.querySelector('#caseCount').textContent=list.length+
  (showExamCases?' 个考试病例':' 个可用病例 · 支持按病例号或检查号查找');
 const root=document.querySelector('#caseList');
 root.replaceChildren();
 for(const c of list){
  const b=document.createElement('button');
  const isExam=exam.catalogCard(c);
  b.className='case-option';
  const difficulty=Object.hasOwn(caseDifficultyLabels,c.difficulty)?c.difficulty:null;
  if(difficulty)b.dataset.difficulty=difficulty;
  const label=difficulty?'<span class="case-difficulty">'+caseDifficultyLabels[difficulty]+'</span>':'';
  const mode=c.practiceMode?escape(practiceNames[c.practiceMode])+' · ':'';
  const description=isExam?'<small>独立阅片与报告填写</small>':
   '<span>'+escape(c.examId)+'</span><small>'+
   mode+(c.hasMask?'● 分割':'○ 无分割')+' · '+(c.hasReport?'● 原报告':'○ 无原报告')+' · '+
   (c.hasStructuredReport?'● B203 结构化报告':'○ 无 B203 结构化报告')+'</small>';
  b.innerHTML='<strong>'+escape(provider.caseLabel(c.id)||c.name||'CASE '+c.id)+label+'</strong>'+description;
  b.onclick=async()=>{
   if(busy)return;
   window.practiceMode=c.practiceMode||caseLevel(isExam);
   window.resultProvider.caseId=c.id;
   document.querySelector('#caseDialog').close();
   if(!await sample())return;
   currentTab='structured';
   report();
   updateImageInfo();
   if(meta.warning)toast(meta.warning);
   if(difficulty==='demo')document.dispatchEvent(new CustomEvent('demo-case-opened',{detail:{caseId:c.id,mode:window.practiceMode}}));
  };
  root.append(b);
 }
}
document.querySelector('#allPracticeCases').onclick=()=>{
 practiceLevel=null;
 drawCases();
};
document.querySelector('#examCasesFilter').onclick=()=>{
 showExamCases=!showExamCases;
 drawCases();
};
document.querySelector('#caseSearch').oninput=drawCases;document.querySelector('#closeCases').onclick=()=>document.querySelector('#caseDialog').close();
document.querySelector('header').insertAdjacentHTML('beforeend','<button id="selectCaseWork" class="quiet">▦ 切换病例</button>');document.querySelector('#selectCaseWork').onclick=showCases;
window.resultProvider.ready.then(()=>{if(window.resultProvider.mode==='server'){document.querySelector('.launch-bottom span:nth-child(2)').textContent='70服务器 · Pulm 病例库 · 阅片挑战';document.querySelector('.demo-label').textContent='服务器已有结果 · 非模型推理';document.querySelector('.mission-note .local-tag').textContent='● 70服务器数据源';document.querySelector('.launch-badges').lastElementChild.textContent='⌂ 70服务器病例库';document.querySelector('#importDialog .hint').textContent='可从服务器病例库选择完整数据；本地导入目前仅阅片，尚未接入模型。'}});

document.querySelector('#import').onclick=async()=>{await window.resultProvider.ready;if(busy)return;guideStage='ready';focusGuideStep(0,true);if(window.resultProvider.mode==='server')await showCases();else document.querySelector('#importDialog').showModal()};

window.resultProvider.ready.then(()=>{if(window.resultProvider.mode==='server'&&!ct){document.querySelector('#caseNo').textContent='—';document.querySelector('#exam').textContent='请选择病例';document.querySelector('.intro h1').textContent='肺部 CT 阅片训练 · 待选择病例';document.querySelector('#patientLabel').textContent='尚未选择病例';document.querySelector('#scanInfo').textContent='点击第01步，从服务器选择影像';document.querySelector('#sliceLabel').textContent='SLICE — / —'}});

document.querySelectorAll('[data-level]').forEach(button=>button.onclick=()=>{
 if(button.hidden)return;
 if(showExamCases)examLevel=button.dataset.level;
 else practiceLevel=button.dataset.level;
 drawCases();
});
