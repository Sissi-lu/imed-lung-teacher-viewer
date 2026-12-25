/* Original chapter artwork. Keep narrative and art separate from the access rules. */
window.chapters = (() => {
 const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const stories=[
  ['示例引导','初到影像站','林医生在等你。跟随引导，完成第一份阅片报告。'],
  ['初级','杏林初诊','山脚诊室开诊了。找到病灶，量准三径，写下所见。'],
  ['中级','云雾哨站','山腰送来会诊片。分辨密度，留意含气腔。'],
  ['高级','峰顶会诊','最后一班会诊。勾出模糊的轮廓，核对邻近征象。']
 ];
 const palettes=[
  ['#cfeffd','#88d6ec','#68b4cb','#498ba8','#194e67','#ff8360'],
  ['#d9f3e6','#99ded1','#76bfb6','#438f86','#174e50','#fb985b'],
  ['#fff0cc','#ffd59f','#d28f6e','#986777','#524060','#e46158'],
  ['#e6e7ff','#a6adee','#757ac6','#56549e','#343565','#f68070']
 ];
 const paths={
  demo:'<circle cx="12" cy="12" r="9"/><path d="m16 8-2.6 5.4L8 16l2.6-5.4Z"/>',
  pine:'<path d="m12 2 6 8h-3l5 7H4l5-7H6Z M12 17v5"/>',
  peak:'<path d="m2 19 8-15 5 9 3-5 5 11ZM7 10l3 2 2-3"/>',
  trophy:'<path d="M7 4h10v6a5 5 0 1 1-10 0ZM7 6H3q0 6 5 6m9-6h4q0 6-5 6M12 15v5m-4 0h8"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  check:'<path d="m5 12 5 5L20 7"/>',
  rail:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M10 4v16"/>',
  chart:'<path d="M4 19V9m8 10V4m8 15v-7"/>',
  book:'<path d="M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1ZM12 6v14"/>',
  target:'<circle cx="11" cy="13" r="9"/><circle cx="11" cy="13" r="5"/><path d="m11 13 9-9m-3-2v5h5"/>',
  exam:'<rect x="5" y="5" width="14" height="16" rx="2"/><rect x="9" y="2" width="6" height="5" rx="1" fill="white"/><path d="m9 14 2 2 4-4"/>',
  cases:'<path d="M2 7h20v13H2zM8 7V4h8v3m-4 4v5m-2.5-2.5h5"/>',
  arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>'
 };
 const icon=name=>`<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">${paths[name]}</svg>`;
 function scene(level){
  const [sky,lit,far,mid,near,flag]=palettes[level];
  const trees=(x,y,n,size,color)=>Array.from({length:n},(_,i)=>{
   const h=size*(.45+.55*(1+Math.cos(i*4.75))/2);
   return `<path transform="translate(${x+i*size*.26} ${y+Math.sin(i)*6}) scale(${h/100})" fill="${color}" d="M0-100 -16-60h7l-16 32h9L-32 0H32L16-28h9L9-60h7Z"/>`;
  }).join('');
  const peaks=[620,553,607,346];
  return `<svg class="rd-land" aria-hidden="true" viewBox="0 0 740 238" preserveAspectRatio="xMaxYMid slice">
   <defs><linearGradient id="rdSky" x2="0" y2="1"><stop stop-color="${lit}"/><stop offset=".68" stop-color="${sky}"/></linearGradient>
    <linearGradient id="rdMist"><stop stop-color="${sky}"/><stop offset="1" stop-color="${sky}" stop-opacity="0"/></linearGradient></defs>
   <path fill="url(#rdSky)" d="M0 0H740V238H0Z"/>
   <g fill="#fff6d2"><circle opacity=".3" cx="601" cy="64" r="64"/><circle cx="601" cy="64" r="44"/></g>
   <g fill="#fff" opacity=".68"><path d="M269 54q5-13 22-12 17-33 48-8 20-2 22 12 33-3 42 8Z"/><path d="M530 84q6-11 22-10 23-25 45-2 23-4 29 12Z"/><path d="M651 40q12-9 22-7 17-21 36-6 23 0 30 13Z"/></g>
   <path fill="${far}" d="M0 180 276 91l45 24 62-35 48 27 88-62 54 58 39-13 56-33 72 33v148H0Z"/>
   <path fill="#fff" opacity=".84" d="m469 80 50-35 34 37-27-14-6 9-10-10-19 16 3-9Z"/>
   <path fill="${mid}" d="M0 140Q155 81 327 140L448 102 576 151 740 82V238H0Z"/>
   ${trees(555,157,16,53,mid)}
   <path fill="${far}" d="M0 131Q220 100 361 148T740 131V238H0Z"/>
   <path fill="${near}" opacity=".87" d="M0 164Q311 247 520 173T740 147V238H0Z"/>
   <path d="M218 225Q310 133 392 165T533 153Q546 116 615 121" stroke="#fff5bb" stroke-width="4" fill="none" stroke-dasharray="3 10" stroke-linecap="round"/>
   <g transform="translate(${peaks[level]} ${[132,137,119,160][level]})"><ellipse rx="14" ry="5" fill="${near}"/><path d="M0 0v-59" stroke="#254361" stroke-width="4"/><path fill="${flag}" stroke="white" stroke-width="2" d="M0-58q13-6 39 4l-9 9 8 9Q8-45 0-37Z"/></g>
   <path fill="${near}" d="M0 211Q229 162 378 212T740 174V238H0Z"/>
   ${trees(613,219,8,84,near)}${trees(693,234,3,134,near)}
   <g transform="translate(473 201) rotate(-7)" stroke="#183c51" stroke-width="3.5" stroke-linejoin="round">
    <ellipse cy="18" rx="69" ry="10" fill="#153854" opacity=".2" stroke="none"/>
    <rect x="-46" y="-61" width="91" height="55" rx="15" fill="${flag}"/>
    <rect x="-25" y="-12" width="21" height="26" rx="9" fill="#e6f3f1"/><rect x="9" y="-12" width="21" height="26" rx="9" fill="#e6f3f1"/>
    <rect x="-36" y="-69" width="72" height="66" rx="25" fill="white"/>
    <path d="M-21-29q19 14 45 0v18Q2 5-21-11Z" fill="#adddd5" stroke="none"/>
    <path d="M-10-38h20M0-48v20" stroke="${flag}" stroke-width="7"/>
    <rect x="-51" y="-126" width="103" height="81" rx="34" fill="#f8fffc"/>
    <path fill="#c2e7e5" stroke="none" d="M-47-73Q5-44 48-80 49-49 8-48H-12Q-38-49-47-73"/>
    <rect x="-43" y="-108" width="85" height="50" rx="23" fill="#214b60"/>
    <path d="M-34-87q2-13 15-14" fill="none" stroke="#508095" stroke-linecap="round"/>
    <path d="M-20-85v8M16-85v8" stroke="#83f3de" stroke-width="7" stroke-linecap="round"/>
    <path d="M-7-77q5 7 11 0" stroke="#83f3de" fill="none" stroke-linecap="round"/>
    <path d="M0-126v-13"/><circle cy="-143" r="7" fill="#ffc966"/>
    <rect x="-56" y="-92" width="12" height="24" rx="6" fill="${flag}"/>
    <rect x="43" y="-92" width="12" height="24" rx="6" fill="${flag}"/>
    <g transform="translate(-38 -37) rotate(-37)"><rect x="-18" y="-21" width="23" height="39" rx="11" fill="#fff"/><path d="M-6-6v-41" stroke-width="8"/><circle cx="-6" cy="-52" r="23" fill="#91d9e8" stroke-width="6"/><path d="M-19-55q0-10 12-10" fill="none" stroke="white" stroke-linecap="round"/></g>
    <rect x="27" y="-49" width="22" height="35" rx="11" transform="rotate(-28 38 -32)" fill="#fff"/>
   </g>
   <g fill="white"><path d="M376 75l3 9 9 3-9 3-3 9-3-9-9-3 9-3Z"/><path d="M562 28l2 7 7 2-7 2-2 7-2-7-7-2 7-2Z"/></g>
   <path fill="url(#rdMist)" d="M0 0H344V238H0Z"/>
  </svg>`;
 }
 function illustration(action){
  // Both entrance cards share the same 360 x 226 canvas and stroke weight.
  const subject=action==='ability'?`
   <g stroke="#514778" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
    <g transform="rotate(-7 163 115)">
     <rect x="65" y="32" width="194" height="164" rx="18" fill="#ac97e1"/>
     <rect x="77" y="44" width="170" height="139" rx="10" fill="#fffdf6"/>
     <path fill="#ffe29c" d="M124 55V39Q124 31 133 31H148A14 14 0 0 1 176 31H191Q200 31 200 39V55Z"/>
     <circle cx="162" cy="31" r="4" fill="#fff" stroke-width="2"/>
     <g transform="translate(131 112) scale(1.1)" stroke-width="3">
      <path fill="#ffad9d" d="M-5-14q0-18-11-10-17 11-19 43-1 12 10 7l15-6q5-3 5-12ZM5-14q0-18 11-10 17 11 19 43 1 12-10 7l-15-6Q5 17 5 8Z"/>
      <path d="M0-32v20L-19 4m19-16L19 4" fill="none"/>
     </g>
     <path d="M98 159h66M187 84h40m-40 17h32m-32 17h23" stroke="#b8abdb" stroke-width="6"/>
    </g>
    <path d="M229 159l-14 44 23-9 13 14 10-41 13 38 12-18 22 4-24-43" fill="#9984d7"/>
    <circle cx="255" cy="134" r="51" fill="#ffce72"/>
    <circle cx="255" cy="134" r="40" fill="#fff4d4" stroke-width="3"/>
    <path d="M232 133l16 16 30-33" fill="none" stroke-width="15"/>
    <path d="M232 133l16 16 30-33" fill="none" stroke="#70d9b9" stroke-width="8"/>
   </g>`:action==='read'?`
   <g stroke="#284967" stroke-width="4" stroke-linejoin="round">
    <path d="M156 158h48l3 30 21 4q6 1 6 8H126q0-7 6-8l21-4Z" fill="#abcfec"/>
    <rect x="66" y="38" width="228" height="137" rx="15" fill="#f6fcff"/>
    <rect x="77" y="49" width="206" height="103" rx="7" fill="#1c3952"/>
    <path d="M173 163h14" stroke-linecap="round"/>
    <g transform="translate(175 101)" stroke-width="2">
     <ellipse rx="75" ry="45" fill="#82acca" stroke="#b4d3e9"/>
     <ellipse rx="67" ry="40" fill="#b8d9e8" stroke="none"/>
     <path fill="#264966" d="M-8-23Q-32-43-51-16T-46 25Q-27 35-19 17Q-16 8-6 0ZM8-23Q34-43 51-16T46 25Q27 35 19 17Q16 8 6 0Z"/>
     <path d="M-22 0-38-12m16 12-12 13m69-23L22 0l18 8" stroke="#83b4c9" stroke-linecap="round"/>
     <circle cy="27" r="8" fill="#e5f5ff" stroke="none"/>
    </g>
    <g transform="rotate(-6 240 130)">
     <path d="m257 151 34 40" stroke-width="20" stroke-linecap="round"/>
     <path d="m257 151 34 40" stroke="#ffab60" stroke-width="12" stroke-linecap="round"/>
     <circle cx="233" cy="122" r="40" fill="#ffdb8e"/>
     <circle cx="233" cy="122" r="32" fill="#36617e" stroke-width="3"/>
     <path d="M213 102q-10 9-7 22" fill="none" stroke="#b4e6ff" stroke-linecap="round"/>
     <circle cx="233" cy="122" r="9" fill="#f6fff7" stroke="none"/>
     <circle cx="233" cy="122" r="19" fill="none" stroke="#6df6cf" stroke-width="2" stroke-dasharray="6 4"/>
    </g>
   </g>`:`
   <g stroke="#235957" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
    <path fill="#529788" d="M47 70q69-20 133 3 65-23 133-3l6 119q-63-11-120 6-17 14-38 0-52-17-120-6Z"/>
    <path fill="#fff8e1" d="M52 60q62-22 128 3 66-25 128-3l6 119q-76-9-134 11-57-20-133-11Z"/>
    <path fill="#fffef6" d="M64 45q58-19 116 10 58-29 116-10l7 123q-64-11-123 15-59-26-123-15Z"/>
    <path d="M180 55v128" stroke="#8bbbae"/>
    <path fill="#f99476" d="M91 164v35l14-9 14 9v-34" stroke-width="3"/>
    <g transform="translate(119 96)" stroke-width="3">
     <path fill="#ffa990" d="M-5-14q0-18-11-10-17 11-19 43-1 12 10 7l15-6q5-3 5-12ZM5-14q0-18 11-10 17 11 19 43 1 12-10 7l-15-6Q5 17 5 8Z"/>
     <path d="M0-32v20L-19 4m19-16L19 4" fill="none"/>
    </g>
    <path d="M84 140h46m-46 10h68M207 71h47" stroke="#408d80" stroke-width="6"/>
    <path d="M207 90h60m-60 14h72m-72 14h47m-47 14h63m-63 14h45" stroke="#b1ccc3"/>
    <g transform="rotate(30 266 112)">
     <rect x="256" y="25" width="20" height="116" rx="6" fill="#ffc859"/>
     <path d="M256 41h20v11h-20Z" fill="#ff9e72"/>
     <path d="m256 139 10 21 10-21Z" fill="#ffe3b6"/><path d="m264 154 2 6 2-6Z"/>
    </g>
   </g>`;
  return `<svg class="rd-entry-art" viewBox="0 0 360 226" aria-hidden="true">
   <circle cx="180" cy="114" r="104" fill="white" opacity=".52"/>
   <ellipse cx="179" cy="203" rx="134" ry="9" fill="#245457" opacity=".11"/>
   <g fill="#fff"><path d="M48 14l5 14 14 5-14 5-5 14-5-14-14-5 14-5Z"/><path d="M319 105l4 11 11 4-11 4-4 11-4-11-11-4 11-4Z"/></g>
   <g stroke="#fff" stroke-width="3" fill="none"><circle cx="307" cy="28" r="6"/><circle cx="24" cy="134" r="5"/></g>
   ${subject}
  </svg>`;
 }
 // Reuse the original launch artwork without sharing gradient IDs with the login screen.
 function portal(t,catalog,stage){
  const recent=(t.recent||[]).map(id=>catalog.find(c=>c.id===id)).filter(Boolean);
  const weak=t.skills.filter(s=>Number.isFinite(s.score)&&s.score<100).sort((a,b)=>a.score-b.score)[0];
  const current=t.levels[stage-1];
  const title=!stage?'和EI肺助手一起闯关！':t.passed===3?'已完成全部等级':current.ready?'准备进阶考核':'继续你的阅片挑战';
  const tips=['结合肺裂和相邻层判断位置。','先核对数目，再找最大截面，测完长径再沿垂直方向测短径。','连续浏览相邻层，分别核对形态和边缘。','分开观察胸膜、血管和支气管，再检查有无漏选。','先确认增强和既往检查资料是否齐全，再核对分级。'];
  const recommend=stage && weak;
  const advice=!stage?'跟着EI肺助手浏览切片、标记结节，再完成第一道报告题。':weak?
   `<button class="skill-link" data-action="ability" data-skill="${t.skills.indexOf(weak)}">建议重点练习「${escape(weak.label)}」</button>。`+tips[t.skills.indexOf(weak)]:
   '从阅片到填写报告，提交后可逐题复盘，查看EI肺助手的建议。';
  return `<section class="study-hero" style="--map-sky:${palettes[stage][0]}">
   <div><span class="study-kicker">${stage?'Lv.'+stage+' · '+stories[stage][1]:'序章 · 初到影像站'}${stage?`　·　本级已完成 ${current.count} / 7 例`:""}</span><h2>${title}</h2><p>${advice}</p>
   ${recommend?`<button data-action="ability" data-skill="${t.skills.indexOf(weak)}">建议训练 <span lang="en">Recommended</span> ${icon('arrow')}</button>`:`<button data-action="resume">${!stage?'开始示例':t.passed===3?'回顾训练':current.ready?'查看考核':'建议训练'} <span lang="en">${!stage?'Start':t.passed===3?'Review':current.ready?'Assessment':'Recommended'}</span> ${icon('arrow')}</button>`}</div>
   ${scene(stage)}
   <div class="map-progress" aria-label="关卡进度">${stories.map(([name],i)=>`<span class="${i===stage?'here':i<stage?'passed':''}">${i<stage?'✓':i||'★'}</span>`).join('')}</div>
  </section>
  <h2 class="study-section">学习模块 <small lang="en">Learning Modules</small></h2>
  <nav class="rd-entries" aria-label="选择学习模块">
   ${[['learn','基础知识学习','影像课程 · 随堂练习'],['ability','能力训练','五项能力 · 分项练习'],['read','阅片练习','分级训练 · 考试 · 扩展练习']].map(([action,title,subtitle])=>
    `<button data-action="${action}" aria-label="${title}">
     ${illustration(action)}
     <span class="rd-entry-label"><span><strong>${title}</strong><span lang="en" class="entry-en">${action==='read'?'Imaging Reading':action==='ability'?'Skills Training':'Fundamentals'}</span><small>${subtitle}</small></span>${icon('arrow')}</span>
    </button>`).join('')}
  </nav>
  <section class="study-recent"><h2 class="study-section">最近完成的病例 <small lang="en">Recent Cases</small></h2>
   ${recent.length?`<div class="recent-list">${recent.map(c=>`<button data-action="revisit" data-id="${escape(c.id)}"><span>Lv.${c.level} · ${escape(c.label)}</span><strong>最佳 ${Number(c.score)} 分</strong>${icon('arrow')}</button>`).join('')}</div>`:
    '<p>完成正式训练后，这里会显示最近完成的病例和最佳成绩。</p>'}
  </section>`;
 }

 return {stories,icon,scene,palettes,portal};
})();
