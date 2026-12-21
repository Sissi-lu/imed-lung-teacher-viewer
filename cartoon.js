const cartoonSkins=[
 {id:'mint',name:'薄荷小诊所',icon:'🌿',description:'清新薄荷 · 奶油绿',wash:'#e6f5e9',edge:'#86b6a1',candy:'#a5ddbd'},
 {id:'peach',name:'桃桃布丁屋',icon:'🍑',description:'蜜桃奶油 · 暖杏色',wash:'#fff0e4',edge:'#d5a48d',candy:'#ffc5a8'},
 {id:'sunshine',name:'向日葵课堂',icon:'🌻',description:'阳光鹅黄 · 小花园',wash:'#fff6d6',edge:'#d5bd70',candy:'#f5d880'},
 {id:'lavender',name:'芋泥云朵岛',icon:'☁️',description:'柔软香芋 · 云朵紫',wash:'#f0eafa',edge:'#b3a0cc',candy:'#d4c2ef'},
 {id:'ocean',name:'海盐泡泡湾',icon:'🐳',description:'清透天蓝 · 小鲸鱼',wash:'#e4f3fc',edge:'#90b8cf',candy:'#b5dcf0'},
 {id:'forest',name:'森林蘑菇屋',icon:'🍄',description:'抹茶草绿 · 森林系',wash:'#eff4db',edge:'#a6bb7e',candy:'#cee2a7'},
 {id:'sakura',name:'樱花棉花糖',icon:'🌸',description:'柔粉樱花 · 棉花糖',wash:'#fce9ef',edge:'#d6a5b8',candy:'#f3bfd3'},
 {id:'night',name:'晚安星星站',icon:'🌙',description:'深蓝星空 · 夜间款',wash:'#22233f',edge:'#8b8db7',candy:'#737ab0'}
];
const cloud=`<svg class="cartoon-cloud" viewBox="0 0 180 100" aria-hidden="true"><path d="M35 82C4 82 4 43 34 40C35 13 71 5 85 30C107 1 143 19 142 44C177 40 186 82 152 84Z"/><g class="cloud-face"><path d="M72 57v4M106 57v4M83 66q6 7 12 0"/></g></svg>`;
document.querySelector('#launch').insertAdjacentHTML('afterbegin',`<div class="cartoon-clouds" aria-hidden="true">${cloud.repeat(3)}<span class="cartoon-spark one">✦</span><span class="cartoon-spark two">✿</span></div>`);
document.body.insertAdjacentHTML('beforeend',`<dialog id="skinGallery" class="skin-gallery"><button class="skin-gallery-close" id="closeSkinGallery" aria-label="关闭风格选择">✕</button><h2>界面风格</h2><p>切换风格不影响 CT 显示和测量。</p><div class="skin-gallery-grid">${cartoonSkins.map(s=>`<button class="skin-card" data-skin-choice="${s.id}" aria-pressed="false" style="--preview-wash:${s.wash};--preview-edge:${s.edge};--preview-candy:${s.candy}"><span class="skin-preview">${s.icon}</span><strong>${s.name}</strong><small>${s.description}</small></button>`).join('')}</div></dialog>`);

/* One persistent control for login, the training hub, lessons and the viewer. */
(() => {
 const gallery=document.getElementById('skinGallery');
 const button=document.createElement('button');
 button.id='skinPicker';
 button.className='skin-house';
 button.setAttribute('aria-haspopup','dialog');
 button.setAttribute('aria-controls',gallery.id);
 button.innerHTML=`<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
  <path d="M12 2a10 10 0 1 0 0 20c2 0 2.8-1.6 1.5-3.3C12 16.8 13 15 15.1 15H18c6 0 5.5-13-6-13Z"/>
  <g fill="currentColor" stroke="none"><circle cx="6.6" cy="12" r="1.5"/><circle cx="10" cy="7.6" r="1.5"/><circle cx="15.6" cy="8" r="1.5"/></g>
 </svg><span>风格</span>`;
 document.body.append(button);
 const choices=gallery.querySelectorAll('[data-skin-choice]');
 function applySkin(id){
  const skin=cartoonSkins.find(s=>s.id===id)||cartoonSkins[0];
  document.body.dataset.skin=skin.id;
  button.title='界面风格 · '+skin.name;
  button.setAttribute('aria-label',button.title);
  choices.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.skinChoice===skin.id)));
 }
 // A native modal makes controls outside it inert. Keep the same control
 // available during drills and record browsing, including keyboard use.
 document.addEventListener('DOMContentLoaded',()=>{
  const panels=[...document.querySelectorAll('#rdDrill, #recordsDialog')];
  const observer=new MutationObserver(()=>{
   const host=panels.find(d=>d.open)||document.body;
   if(button.parentElement!==host)host.append(button);
  });
  for(const panel of panels)observer.observe(panel,{attributes:true,attributeFilter:['open']});
 });
 button.onclick=()=>gallery.showModal();
 document.getElementById('closeSkinGallery').onclick=()=>gallery.close();
 choices.forEach(b=>b.onclick=()=>{
  applySkin(b.dataset.skinChoice);
  try{localStorage.setItem('lung-skin',document.body.dataset.skin)}catch{}
  gallery.close();
  chime();
 });
 let initial='mint';
 try{initial=localStorage.getItem('lung-skin')}catch{}
 applySkin(initial);
})();
