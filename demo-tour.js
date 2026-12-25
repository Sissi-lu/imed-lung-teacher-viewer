(() => {
 const steps = [
  ['browse', ['.slice-control','#viewport'], '浏览 CT 切片', '拖动切片滑块，或把鼠标放在影像上滚动。结合相邻切片观察目标病灶。'],
  ['practice', ['.viewer','#ctStep'], '完成阅片练习', {
   learning: '找到病灶后，在对应切片上点击病灶位置。需要帮助时，可以使用阅片区的提示。',
   application: '浏览到目标切片，点击「选择此帧」和「新增病灶」，沿边缘点出轮廓，再提交标注。',
   innovation: '浏览到目标切片，选择该帧，在病灶内外分别标记前景点和背景点，再提交分割。'
  }],
  ['report', ['#advance','#reportPanel'], '打开病例报告', '点击「下一步 · 填写报告」，打开医生问答课堂。'],
  ['answer', ['.viewer','#reportPanel'], '完成一道报告题', '查看左侧 CT，在「结构化报告」中作答。填写任意一道题后即可继续。'],
  ['review', ['#reportPanel'], '查看评估与复盘', '先完成影像所见和诊断意见，再提交报告。复盘会显示得分、参考答案和需要复核的项目。'],
  ['export', ['#advance'], '导出训练结果', '完成复盘后，可以导出本次作答。也可以回到训练首页选择下一个病例。']
 ];

 document.querySelector('.viewer-head').insertAdjacentHTML('beforeend',
  '<button id="openDemoTour" class="quiet" type="button" hidden>查看示例引导</button>');
 document.body.insertAdjacentHTML('beforeend', `
  <svg id="demoTourMask" aria-hidden="true" hidden>
   <mask id="demoTourCutouts"><rect width="100%" height="100%" fill="white"></rect><g id="demoTourHoles"></g></mask>
   <rect width="100%" height="100%" fill="#101b24b8" mask="url(#demoTourCutouts)"></rect>
   <g id="demoTourOutlines" fill="none" stroke="#f7fffe" stroke-width="2"></g>
  </svg>
  <section id="demoTour" role="dialog" aria-labelledby="demoTourTitle" aria-describedby="demoTourText" hidden>
   <header class="demo-tour-heading"><span id="demoTourProgress"></span><button id="closeDemoTour" type="button" aria-label="关闭引导">×</button></header>
   <h2 id="demoTourTitle" tabindex="-1"></h2><p id="demoTourText"></p>
   <p id="demoTourStatus" aria-live="polite"></p>
   <footer class="demo-tour-controls"><button id="skipDemoTour" type="button">跳过</button><button id="prevDemoTour" type="button">上一步</button><button id="nextDemoTour" type="button"></button></footer>
  </section>`);

 const tour = document.querySelector('#demoTour');
 const mask = document.querySelector('#demoTourMask');
 const holes = document.querySelector('#demoTourHoles');
 const outlines = document.querySelector('#demoTourOutlines');
 const actionStatus = document.querySelector('#demoTourStatus');
 const replay = document.querySelector('#openDemoTour');
 const title = document.querySelector('#demoTourTitle');
 const previous = document.querySelector('#prevDemoTour');
 const next = document.querySelector('#nextDemoTour');
 const locked = new Set(), completed = new Set(), answered = new Set();
 let current = 0, targets = [], caseId = '', mode = 'learning', seenThisPage = false;
 const storageKey = () => 'lung-demo-tour:v1:' + caseId + ':' + (window.account?.user?.id ?? 'local');

 function unlockBackground() {
  for (const element of locked) element.inert = false;
  locked.clear();
 }

 function lockBackground(element) {
  if (targets.includes(element) || element === tour || element === mask) return;
  if (targets.some(target => element.contains(target)) || element.contains(tour) || element.contains(mask)) {
   for (const child of element.children) lockBackground(child);
  } else if (!element.inert) {
   element.inert = true;
   locked.add(element);
  }
 }

 function cutout(rect, fill) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  const left = Math.max(0, rect.left), top = Math.max(0, rect.top);
  element.setAttribute('x', left);
  element.setAttribute('y', top);
  element.setAttribute('width', Math.min(innerWidth, rect.right) - left);
  element.setAttribute('height', Math.min(innerHeight, rect.bottom) - top);
  element.setAttribute('rx', '6');
  if (fill) element.setAttribute('fill', fill);
  return element;
 }

 function position() {
  if (tour.hidden) return;
  const visible = targets.map(el => el.getBoundingClientRect()).filter(rect =>
   rect.width && rect.height && rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth);
  holes.replaceChildren(...visible.map(rect => cutout(rect, 'black')));
  outlines.replaceChildren(...visible.map(rect => cutout(rect)));

  const rect = visible[0];
  const width = tour.offsetWidth, height = tour.offsetHeight, margin = 12;
  const clamp = (value, max) => Math.max(margin, Math.min(value, max - margin));
  let left = (innerWidth - width) / 2, top = innerHeight - height - margin;
  if (rect) {
   const hasLeftSpace = rect.left >= width + 2 * margin;
   if (hasLeftSpace && tour.dataset.step === 'answer') {
    left = rect.left - width - margin;
    top = rect.top;
   } else if (rect.right + width + 2 * margin <= innerWidth) {
    left = rect.right + margin;
    top = rect.top;
   } else if (hasLeftSpace) {
    left = rect.left - width - margin;
    top = rect.top;
   } else {
    left = rect.left;
    top = rect.top >= height + 2 * margin ? rect.top - height - margin : rect.bottom + margin;
   }
  }
  tour.style.left = clamp(left, innerWidth - width) + 'px';
  tour.style.top = clamp(top, innerHeight - height) + 'px';
 }

 function updateGate() {
  const step = steps[current][0];
  next.disabled = step === 'answer' ? answered.size === 0 : !completed.has(step);
  actionStatus.textContent = next.disabled ? '完成高亮区域中的操作后继续。' : '操作已完成，可以继续。';
 }

 function complete(step) {
  if (tour.hidden || steps[current][0] !== step) return;
  completed.add(step);
  updateGate();
  position();
 }

 function show(index) {
  current = index;
  const [id, selectors, heading, description] = steps[index];
  tour.dataset.step = id;
  unlockBackground();
  targets = selectors.map(selector => document.querySelector(selector)).filter(Boolean);
  lockBackground(document.body);
  title.textContent = heading;
  document.querySelector('#demoTourProgress').textContent = `${window.resultProvider.training?"示例":"示例 "+(window.resultProvider.caseLabel(caseId)||"病例")} · ${index + 1}/${steps.length}`;
  document.querySelector('#demoTourText').textContent = typeof description === 'string' ? description : description[mode];
  previous.hidden = index === 0;
  next.textContent = index === steps.length - 1 ? '完成引导' : '下一步';
  targets[0]?.scrollIntoView({block:'nearest', inline:'nearest'});
  tour.hidden = false;
  mask.removeAttribute('hidden');
  updateGate();
  position();
  title.focus({preventScroll:true});
 }

 function close(markSeen = false) {
  if (tour.hidden) return;
  tour.hidden = true;
  mask.setAttribute('hidden', '');
  unlockBackground();
  if (markSeen) {
   if (!window.account?.active?.demo) {
    seenThisPage = true;
   try { localStorage.setItem(storageKey(), '1'); } catch {}
   }
   replay.focus({preventScroll:true});
  }
 }

 function start() {
  completed.clear();
  answered.clear();
  show(0);
 }

 document.querySelector('#slice').addEventListener('input', () => complete('browse'));
 document.querySelector('#viewport').addEventListener('wheel', () => complete('browse'), {passive:true});
 document.addEventListener('segmentation-complete', () => complete('practice'));
 document.querySelector('#viewport').addEventListener('click', () => {
  if (!tour.hidden && tour.dataset.step === 'practice' && localizationFinished()) complete('practice');
 });
 document.addEventListener('report-opened', () => complete('report'));
 document.addEventListener('report-answer-changed', ({detail}) => {
  if (tour.hidden) return;
  if (!detail.answered) answered.delete(detail.questionId);
  if (tour.dataset.step !== 'answer') return;
  if (detail.answered) answered.add(detail.questionId);
  updateGate();
  position();
 });
 document.addEventListener('click', event => {
  if (!tour.hidden && tour.dataset.step === 'review' && event.target.closest('#evaluate, #submitLesson')) {
   if (document.querySelector('#reportContent .blackboard')) complete('review');
  }
 });
 document.addEventListener('review-opened', () => complete('review'));
 document.addEventListener('report-exported', () => complete('export'));

 document.addEventListener('demo-case-opened', event => {
  if (caseId !== event.detail.caseId) seenThisPage = false;
  caseId = event.detail.caseId;
  mode = event.detail.mode;
  replay.hidden = false;
  replay.textContent=window.account?.active?.demo?'从头重做示例':'查看示例引导';
  if(window.account?.active?.demo)return start();
  let seen = seenThisPage;
  try { seen ||= localStorage.getItem(storageKey()) === '1'; } catch {}
  if (!seen) start();
 });
 document.addEventListener('case-loading', () => {
  close();
  replay.hidden = true;
 });
 document.querySelector('#backLobby').addEventListener('click', () => close());
 replay.addEventListener('click',async()=>{
  if(!window.account?.active?.demo)return start();
  replay.disabled=true;
  try{
   if(await sample())document.dispatchEvent(new CustomEvent('demo-case-opened',{detail:{caseId,mode}}));
  }finally{replay.disabled=false}
 });
 previous.addEventListener('click', () => show(current - 1));
 next.addEventListener('click', () => current + 1 === steps.length ? close(true) : show(current + 1));
 for (const selector of ['#skipDemoTour','#closeDemoTour']) {
  document.querySelector(selector).addEventListener('click', () => close(true));
 }
 document.addEventListener('keydown', event => {
  if (!tour.hidden && event.key === 'Escape') {
   event.preventDefault();
   close(true);
  }
 }, true);
 window.addEventListener('resize', position);
 window.addEventListener('scroll', position, true);
})();
