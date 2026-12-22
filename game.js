const robotSVG=`<svg viewBox="0 0 180 230" aria-hidden="true"><defs><linearGradient id="shell" x2="0" y2="1"><stop stop-color="#fafffc"/><stop offset="1" stop-color="#a9d9d6"/></linearGradient></defs><ellipse cx="90" cy="218" rx="44" ry="8" fill="#051b33" opacity=".25"/><g class="bot-float"><path d="M90 31V16" stroke="#b2e4df" stroke-width="7"/><circle cx="90" cy="13" r="8" fill="#ffcc7d"/><rect x="25" y="39" width="130" height="95" rx="38" fill="url(#shell)" stroke="#6cacae" stroke-width="3"/><rect x="37" y="54" width="106" height="61" rx="23" fill="#14364c"/><g class="bot-eyes" fill="#75f4de"><rect x="56" y="72" width="12" height="18" rx="6"/><rect x="111" y="72" width="12" height="18" rx="6"/></g><path d="M79 97Q90 106 102 97" fill="none" stroke="#75f4de" stroke-width="3" stroke-linecap="round"/><circle cx="47" cy="97" r="5" fill="#f5a78d" opacity=".6"/><circle cx="133" cy="97" r="5" fill="#f5a78d" opacity=".6"/><rect x="49" y="137" width="82" height="61" rx="23" fill="url(#shell)" stroke="#6cacae" stroke-width="3"/><path d="M85 153Q72 145 68 163Q60 183 84 179ZM95 153Q108 145 112 163Q120 183 96 179Z" fill="#43bba9"/><path d="M90 148V169" stroke="#43bba9" stroke-width="4"/><rect x="55" y="196" width="24" height="15" rx="7" fill="#cdeae5"/><rect x="102" y="196" width="24" height="15" rx="7" fill="#cdeae5"/><path d="M48 151Q23 157 29 180" fill="none" stroke="#c7e6e0" stroke-width="16" stroke-linecap="round"/><g class="bot-wave"><path d="M133 151Q159 141 153 120" fill="none" stroke="#c7e6e0" stroke-width="16" stroke-linecap="round"/><circle cx="151" cy="117" r="10" fill="#ebfff5"/></g></g></svg>`;
const scene=`<svg class="lab-art" viewBox="0 0 900 680" role="img" aria-label="卡通放射科影像实验室，包含扫描仪、肺部显示屏、大脑和医生"><defs><linearGradient id="wall" x2="0" y2="1"><stop stop-color="#42677a"/><stop offset="1" stop-color="#223c54"/></linearGradient><linearGradient id="machine" x2=".8" y2="1"><stop stop-color="#f0fff4"/><stop offset="1" stop-color="#9fc8cc"/></linearGradient><linearGradient id="floor" x2="0" y2="1"><stop stop-color="#34516a"/><stop offset="1" stop-color="#182b43"/></linearGradient></defs><path d="M100 170L540 40L852 220V490L425 665L40 440Z" fill="url(#floor)"/><path d="M100 170L540 40V330L100 490Z" fill="url(#wall)"/><path d="M540 40L852 220V490L540 330Z" fill="#28475c"/><path d="M120 192L510 77M120 211L510 96" stroke="#75e9d4" stroke-width="5" opacity=".7"/><path d="M565 96L824 246" stroke="#83a6ac" stroke-width="5"/><path d="M100 490L540 330L852 490M220 545L655 392M340 603L765 453M310 414L640 577M440 365L765 528" fill="none" stroke="#79969e" opacity=".15" stroke-width="2"/>
<g class="wall-monitor"><path d="M151 240L346 181V331L151 398Z" fill="#102838" stroke="#6ba2a6" stroke-width="7"/><path d="M170 255L327 208V313L170 367Z" fill="#123d47"/><path d="M242 246V284M236 267Q215 249 202 287Q182 343 233 320ZM249 263Q270 231 287 266Q312 304 255 314Z" fill="#64e5ce" fill-opacity=".22" stroke="#80f4d9" stroke-width="3"/><path d="M172 345L325 297" stroke="#64e5ce" opacity=".4" stroke-dasharray="4 8"/></g>

<g class="scene-brain" transform="translate(714 202)" aria-label="大脑"><ellipse cy="58" rx="58" ry="13" fill="#f3b7da" opacity=".18"/><path d="M-9 34L-5 56Q4 65 16 54L12 30" fill="#edb5cc" stroke="#a66e91" stroke-width="3"/><path d="M0-31C-12-48-36-39-38-24C-59-24-64 1-52 12C-60 32-38 47-24 39C-13 50 0 43 0 31C0 46 19 49 29 37C48 42 62 23 53 9C66-8 52-30 36-27C31-44 11-45 0-31Z" fill="#f5c6df" stroke="#fff3ed" stroke-width="4"/><path d="M0-30V31M-36-23Q-18-25-19-10Q-40-11-43 6M-19-10Q-4-6-13 9Q-31 5-32 24M-51 12Q-38 5-31 13M-13 9Q-3 23-22 32M35-25Q18-28 18-12Q40-15 43 2M18-12Q3-4 14 10Q34 5 35 25M53 10Q41 4 33 13M14 10Q3 25 25 32" fill="none" stroke="#af789d" stroke-width="3" stroke-linecap="round"/></g>
<ellipse cx="510" cy="488" rx="161" ry="57" fill="#091e32" opacity=".35"/><path d="M433 255L490 236L579 285V440L518 472L431 419Z" fill="#8eb5bd"/><ellipse cx="469" cy="339" rx="100" ry="128" fill="url(#machine)" stroke="#7cabb5" stroke-width="5"/><ellipse cx="469" cy="339" rx="70" ry="94" fill="#1a3b50"/><ellipse cx="476" cy="339" rx="59" ry="83" fill="#10283c" stroke="#69e8d0" stroke-width="6"/><path d="M440 265Q481 235 514 293" fill="none" stroke="#c8fff0" stroke-width="8" stroke-linecap="round"/><path d="M400 443L460 470L460 493L395 464Z" fill="#a4c8ce"/><path d="M463 382L613 450L613 469L463 404Z" fill="#d6eee8"/><path d="M463 382L497 365L646 431L613 450Z" fill="#f1fff5"/><path d="M612 469V517L645 499V432" fill="#729eae"/><path d="M622 459V502" stroke="#a7d3d2" stroke-width="7"/><text x="434" y="439" fill="#31787f" font-size="13" font-family="monospace" transform="rotate(12 434 439)">LUNG LAB</text><circle cx="397" cy="354" r="5" fill="#ffcf80"/>
<g><path d="M654 285L805 364V386L654 307Z" fill="#a1c6c6"/><path d="M654 307V392L668 398V315M790 380V456L804 449V385" fill="#6c96a7"/><path d="M685 266L747 296V343L685 313Z" fill="#102f43" stroke="#87b8ba" stroke-width="4"/><path d="M697 283L734 301M697 294L726 308M697 305L735 322" stroke="#6fe3ce" stroke-width="3"/><path d="M751 333L781 348L764 358L734 343Z" fill="#d3e6dc"/><path d="M765 293V329L789 342V307Z" fill="#e8b77e"/><path d="M778 305Q755 280 768 260Q789 277 778 305Q797 277 809 284Q805 304 778 305" fill="#77ba9b"/></g>
<path d="M195 422L284 392L324 414L236 448Z" fill="#b1d3d0"/><path d="M195 422V473L236 497V448M236 448L324 414V463L236 497" fill="#6b97a7"/><rect x="225" y="373" width="28" height="42" rx="8" fill="#f4d59c"/><path d="M239 380Q210 355 221 339Q244 346 239 380Q245 344 260 347Q270 369 239 380" fill="#7ad4ac"/>

<g class="scene-doctor" transform="translate(710 422)" aria-label="医生"><ellipse cx="28" cy="155" rx="51" ry="12" fill="#163744" opacity=".25"/><path d="M9 120V148H25V119M36 119V148H52V120" fill="#527b8c" stroke="#375666" stroke-width="3"/><path d="M8 145Q-1 146-3 155H26V146M37 146V155H64Q60 145 49 145" fill="#344e61"/><path d="M-3 51Q-25 54-22 90L-8 99M59 51Q77 57 78 85L62 100" fill="none" stroke="#fff9ed" stroke-width="17" stroke-linecap="round"/><circle cx="-8" cy="98" r="8" fill="#f3c8ac"/><circle cx="63" cy="98" r="8" fill="#f3c8ac"/><path d="M-2 47Q28 30 60 47L66 124Q28 139-8 124Z" fill="#fff9ed" stroke="#8bb6ab" stroke-width="3"/><path d="M17 42L28 67L40 42M28 67V126" fill="#b1e1cc" stroke="#8bb6ab" stroke-width="3"/><path d="M13 49V74Q28 91 44 74V50" fill="none" stroke="#4b7b7d" stroke-width="3"/><circle cx="44" cy="76" r="6" fill="#8bd9c2" stroke="#4b7b7d" stroke-width="3"/><rect x="42" y="94" width="15" height="18" rx="3" fill="#cae6d8"/><path d="M22 24V42Q28 51 35 42V24" fill="#f3c8ac"/><ellipse cx="28" cy="1" rx="29" ry="33" fill="#f3c8ac" stroke="#b88878" stroke-width="2"/><path d="M-1 1Q-9-38 27-38Q65-39 58 4L48-15Q24-6 13-21L5 1Z" fill="#585465"/><g fill="none" stroke="#4e6874" stroke-width="2.5"><circle cx="15" cy="4" r="10"/><circle cx="41" cy="4" r="10"/><path d="M25 3H31"/></g><g fill="#3e5261"><circle cx="15" cy="5" r="2.5"/><circle cx="41" cy="5" r="2.5"/></g><path d="M20 21Q28 28 37 20" fill="none" stroke="#b87678" stroke-width="2.5" stroke-linecap="round"/><circle cx="6" cy="18" r="5" fill="#e9a5a4" opacity=".5"/><circle cx="49" cy="18" r="5" fill="#e9a5a4" opacity=".5"/></g>
<g class="holo"><ellipse cx="586" cy="201" rx="50" ry="13" fill="#75ebdc" opacity=".12"/><path d="M550 199L550 137L622 137V199" fill="#7cf5d7" opacity=".05"/><path d="M580 148Q566 138 561 159Q550 184 580 178ZM591 148Q605 138 611 159Q622 184 592 178Z" fill="#8ffff0" opacity=".65"/><path d="M586 139V165" stroke="#8ffff0" stroke-width="3"/></g></svg>`;
document.body.insertAdjacentHTML('afterbegin',`<section id="launch" class="launch"><div class="launch-stars"></div><nav class="launch-nav"><a class="launch-brand" href="#">◈ <b>LUNG<span>LAB</span></b></a><span>一场关于影像的探索之旅</span><button id="sound" class="round-button" aria-label="开启音效">♫ 音效关</button></nav><div class="launch-main"><div class="launch-copy"><div class="chapter-tag">✦ 肺部探索计划 · 第一章</div><h1>放射科练级记<br><span>今天也来闯关！</span></h1><p>欢迎来到EI · 放射科规培生教学游戏！<br>和小助手「小肺」一起，打开影像档案，<br>探索放射科影像中的细节。</p><div class="launch-actions"><button id="startExplore" class="start-game">开始探索 <span>➜</span></button></div><button id="guideIntro" class="guide-link">ⓘ 第一次来？看看探索指南</button><div class="launch-badges"><span>◉ 真实放射科影像</span><span>✧ 交互式探索</span><span>⌂ 本地工作空间</span></div></div><div class="lab-scene">${scene}<div class="scene-tag">✦ 影像实验室 <span>LAB 030</span></div><div class="hero-robot">${robotSVG}</div><div class="hero-bubble">嗨！我是小肺。<br>今天我们一起探索吧！<span>✦</span></div><div class="scene-floor-label">IMAGING DISCOVERY STATION</div></div></div><div class="launch-bottom"><span>01 / 影像实验室</span><span>示例病例体验 · 分割与报告模型待接入</span><span>准备好出发了吗？ ✧</span></div></section>`);
document.body.insertAdjacentHTML('beforeend',`<div id="companion" class="companion" hidden><div class="companion-bubble"><b>小肺 · 你的探索搭档</b><p id="botMessage">今天的影像档案准备好了，我们先打开看看吧！</p><div><button id="nextHint">带我探索 →</button><button id="dismissHint" aria-label="收起提示">收起</button></div></div><button id="botButton" class="bot-button" aria-label="小肺助手">${robotSVG}</button></div><dialog id="guideDialog" class="guide-dialog"><div class="eyebrow">EXPLORER'S HANDBOOK</div><h2>准备好，开启你的第一次探索！</h2><div class="guide-cards"><div><b>01</b><h3>选择病例</h3><p>点击第01步，在服务器病例列表中选择要探索的CT。</p></div><div><b>02</b><h3>结节定位</h3><p>点击「结节定位」，在CT中找到结节后再进入报告填写。</p></div><div><b>03</b><h3>报告填写</h3><p>跟着林医生完成问答，写下影像所见与诊断意见。</p></div><div><b>04</b><h3>评估与复盘</h3><p>提交报告，到黑板复盘定位与报告得分。</p></div><div><b>05</b><h3>导出训练结果</h3><p>保存你的观察、报告和本次评价。</p></div></div><p class="hint">当前体验加载已有结果。后续将接入肺部分割与报告生成模型。</p><button id="closeGuide" class="start-game">我准备好了 →</button></dialog>`);
const launch=document.querySelector('#launch'),companion=document.querySelector('#companion');
document.querySelector('.app').hidden=true;
let soundOn=false,guideIndex=0;
function chime(){if(!soundOn)return;try{const ac=new (window.AudioContext||window.webkitAudioContext)(),o=ac.createOscillator(),g=ac.createGain();o.connect(g);g.connect(ac.destination);o.frequency.setValueAtTime(660,ac.currentTime);o.frequency.exponentialRampToValueAtTime(880,ac.currentTime+.12);g.gain.setValueAtTime(.035,ac.currentTime);g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+.2);o.start();o.stop(ac.currentTime+.22);o.onended=()=>ac.close()}catch{}}
function enter(){chime();launch.classList.add('leaving');document.querySelector('.app').hidden=false;companion.hidden=false;setTimeout(()=>{launch.hidden=true;launch.classList.remove('leaving')},400)}
document.body.insertAdjacentHTML('beforeend',`<dialog id="exploreRoutes" class="guide-dialog" aria-labelledby="exploreRoutesTitle">
  <form method="dialog" class="route-dismiss"><button aria-label="关闭路线选择">×</button></form>
  <h2 id="exploreRoutesTitle">选择探索路线</h2>
  <p class="route-intro">第一次来？从新手教程开始。</p>
  <div class="route-options">
    <button id="startTutorial" class="route-card route-tutorial" autofocus>
      <span class="route-icon" aria-hidden="true">📖</span>
      <strong>新手教程</strong>
      <small>看图学定位、测量和结节判读。</small>
      <span class="route-link">先学基础 →</span>
    </button>
    <button id="startReading" class="route-card route-reading">
      <span class="route-icon" aria-hidden="true">🩻</span>
      <strong>病例阅片</strong>
      <small>选择病例和难度，开始实战练习。</small>
      <span class="route-link">开始训练 →</span>
    </button>
  </div>
</dialog>`);
const exploreRoutes=document.querySelector('#exploreRoutes');
document.querySelector('#startExplore').onclick=()=>exploreRoutes.showModal();
document.querySelector('#startReading').onclick=()=>{exploreRoutes.close();enter()};
document.querySelector('#startTutorial').onclick=()=>{
  exploreRoutes.close();
  launch.hidden=true;
  document.querySelector('.lb-tutorial-entry').click();
};
document.querySelector('#sound').onclick=e=>{soundOn=!soundOn;e.currentTarget.textContent=soundOn?'♫ 音效开':'♫ 音效关';e.currentTarget.setAttribute('aria-label',soundOn?'关闭音效':'开启音效');chime()};
document.querySelector('#guideIntro').onclick=()=>document.querySelector('#guideDialog').showModal();document.querySelector('#closeGuide').onclick=()=>document.querySelector('#guideDialog').close();
document.querySelector('header').insertAdjacentHTML('beforeend','<button id="backLobby" class="quiet">⌂ 返回探索站</button>');
document.querySelector('#backLobby').onclick=()=>{launch.hidden=false;document.querySelector('.app').hidden=true;companion.hidden=true;window.scrollTo(0,0);chime()};
const hints=[
 ['#import','第一步 · 选择病例：点击黄色框中的第01步，从服务器病例列表选择CT。'],
 ['#segment','第二步 · 结节定位：点击第02步，在CT中试着点一下结节吧！'],
 ['#report','第三步 · 查看报告：点击黄色框中的第02步打开病例档案。'],
 ['#export','第四步 · 导出训练结果：报告已打开，点击黄色框中的第03步保存报告。']
];
let guideStage='ready';
function focusGuideStep(index,automatic=false,message){
 guideIndex=index;
 document.querySelectorAll('.quest-focus').forEach(e=>e.classList.remove('quest-focus'));
 const [selector,text]=hints[index];const target=document.querySelector(selector);target.classList.add('quest-focus');
 target.dataset.guideLabel=guideStage==='scanning'?'扫描中':guideStage==='loading'?'加载中':'点击这里';

 if(!automatic)(document.querySelector('#advance')||target).scrollIntoView({behavior:'smooth',block:'nearest'});
 document.querySelector('#botMessage').textContent=message||text;
 document.querySelector('#nextHint').textContent=guideStage==='scanning'?'等待扫描完成':guideStage==='loading'?'等待影像加载':'查看下一步 →';
 document.querySelector('#nextHint').disabled=guideStage==='scanning'||guideStage==='loading';
}
function resetGuide(){guideStage='ready';focusGuideStep(ct?1:0,true)}
document.addEventListener('case-reset',resetGuide);
document.addEventListener('case-loading',()=>{guideStage='loading';focusGuideStep(0,true,'第一步 · 正在加载所选病例，请等待影像加载完成。')});
document.addEventListener('case-load-failed',()=>{guideStage='ready';focusGuideStep(0,true,'第一步 · 病例加载失败，请点击黄色框中的「选择病例」重新选择。')});
document.querySelector('#nextHint').onclick=()=>{if(guideStage==='done'){document.querySelector('#import').click();return}focusGuideStep(guideIndex);chime()};
document.querySelector('#dismissHint').onclick=()=>companion.classList.add('collapsed');
document.querySelector('#botButton').onclick=()=>{companion.classList.toggle('collapsed');chime()};
document.addEventListener('segmentation-started',()=>{guideStage='ready';focusGuideStep(1,true,'第二步 · 试着点击CT中的结节，找到后就能开始写报告啦！')});
document.addEventListener('segmentation-complete',()=>{guideStage='ready';focusGuideStep(2,true);chime()});
document.addEventListener('report-opened',()=>{guideStage='ready';focusGuideStep(3,true);chime()});
document.addEventListener('report-exported',()=>{guideStage='done';document.querySelectorAll('.quest-focus').forEach(e=>e.classList.remove('quest-focus'));document.querySelector('#botMessage').textContent='四步探索完成！病例报告已经导出，可以继续浏览或选择新的病例。';document.querySelector('#nextHint').disabled=false;document.querySelector('#nextHint').textContent='选择新病例 →'});
document.querySelector('#startReading').addEventListener('click',()=>{if(guideStage==='done')return;focusGuideStep(ct?(reportUnlocked?3:segmented?2:1):0,true)});
document.querySelector('.intro h1').innerHTML='肺部 CT 阅片训练<span class="cyan"> · 030</span>';document.querySelector('.intro p').textContent='完成病例阅片、结节定位与报告填写，提交后查看评估与复盘。';
document.querySelector('.panel-heading span').textContent='训练流程';
// Keep the supplied laboratory emblem unchanged, on a light enamel plaque.
document.querySelectorAll('.launch-brand,.brand').forEach(el=>{
 el.innerHTML='<span class="brand-marks"><span class="mark-imed"><img src="assets/lab-emblem.png" alt="iMED"></span><span class="mark-ilr"><img src="assets/eilr-logo.png" alt="ILR"></span><span class="mark-subtitle" lang="en">Eduaction intelligience of Lung Radiologist</span></span><span class="brand-caption">EI · 放射科规培生教学游戏<span class="brand-en" lang="en">EI · Training Game for Radiology Residents</span></span>';
 el.setAttribute('aria-label','EI · 放射科规培生教学游戏');
});
document.title='EI · 放射科规培生教学游戏';
const particles=document.createElement('div');particles.className='game-particles';particles.setAttribute('aria-hidden','true');
for(let i=0;i<23;i++){const dot=document.createElement('i');dot.style.cssText=`--x:${(i*37+11)%100}%;--delay:${-i*.83}s;--duration:${12+i%7}s;--size:${2+i%3}px`;particles.append(dot)}
launch.prepend(particles);
document.querySelector('.lab-scene').insertAdjacentHTML('beforeend','<div class="lab-orbit" aria-hidden="true"><i></i><i></i><i></i></div><div class="scene-beacon" aria-hidden="true"></div>');
const warp=document.createElement('div');warp.className='warp-screen';warp.setAttribute('aria-hidden','true');warp.innerHTML='<div class="warp-ring"></div><span>正在进入影像实验室</span><small>准备探索档案 · 030</small>';document.body.append(warp);
document.querySelector('#startReading').addEventListener('click',()=>{warp.classList.remove('play');void warp.offsetWidth;warp.classList.add('play');setTimeout(()=>warp.classList.remove('play'),1050)});
document.querySelector('.hero-robot').addEventListener('click',()=>{const bubble=document.querySelector('.hero-bubble');const lines=['准备好了吗？点击「开始探索」出发！','拖动切片，看看影像里藏着什么细节。','我是小肺，今天也很高兴见到你！'];bubble.innerHTML=lines[Math.floor(Math.random()*lines.length)]+'<span>✦</span>';chime()});
document.querySelector('.hero-robot').setAttribute('role','button');document.querySelector('.hero-robot').setAttribute('tabindex','0');document.querySelector('.hero-robot').setAttribute('aria-label','和小肺打招呼');document.querySelector('.hero-robot').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.currentTarget.click()}};
document.querySelectorAll('.start-game,.secondary-game,.step,.bot-button').forEach(button=>button.addEventListener('click',()=>{button.classList.remove('button-pop');void button.offsetWidth;button.classList.add('button-pop');setTimeout(()=>button.classList.remove('button-pop'),480)}));
document.addEventListener('segmentation-complete',()=>{const badge=document.createElement('div');badge.className='quest-complete';badge.innerHTML='<span>✦</span><div>探索进度已更新<small>目标标注已显示</small></div>';document.body.append(badge);setTimeout(()=>badge.remove(),2600)});

