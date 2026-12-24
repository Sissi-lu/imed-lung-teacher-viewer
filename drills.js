/* The server supplies one prebuilt sheet of ten previews per field.
   Only a selected question and its neighbour need full-size images. */
window.focusDrills = (() => {
  const sheets = new Map();
  const images = new Map();
  const measurement = {field:'measure',label:'数目与径线测量',count:10};
  async function measurementSheet(){
    const key='learning:drills:measure-v1';
    const progress=await account.request('/api/progress?key='+encodeURIComponent(key));
    const options=['1 枚 · 8 × 4 mm','2 枚 · 8 × 4 mm','2 枚 · 10 × 6 mm','3 枚 · 10 × 6 mm'];
    const items=[1,3,0,2,3,1,2,0,1,3].map((choice,i)=>{
      const count=[1,2,2,3][choice], w=choice<2?8:10, h=w-4;
      const canvas=document.createElement('canvas');
      canvas.width=576; canvas.height=384;
      const ctx=canvas.getContext('2d');
      ctx.scale(2,2);
      ctx.fillStyle='#122838'; ctx.fillRect(0,0,288,192);
      ctx.fillStyle='#99e1d7';
      const points=[[96,80],[216,48],[208,120]];
      if(i%2)points.forEach(p=>p[0]=288-p[0]);
      points.slice(0,count).forEach(([x,y],j)=>{
        ctx.beginPath();
        ctx.ellipse(x,y,j?16:8*w,j?16:8*h,0,0,Math.PI*2);
        ctx.fill();
      });
      ctx.strokeStyle='#527283';
      ctx.beginPath();
      for(let x=0;x<=288;x+=16){ctx.moveTo(x,0);ctx.lineTo(x,160)}
      for(let y=0;y<=160;y+=16){ctx.moveTo(0,y);ctx.lineTo(288,y)}
      ctx.stroke();
      ctx.fillStyle='white';ctx.font='13px sans-serif';
      ctx.fillText('测量示意图 · 每格 1 mm',12,181);
      return {id:'m'+i,preview:canvas.toDataURL('image/jpeg').split(',')[1],lobe:'示意图',
        answer:options[choice],reason:'共 '+count+' 枚，最大病灶横跨 '+w+' 格，纵跨 '+h+' 格。'};
    });
    const {categories}=await sheet('density');
    return {key,progress,items,options,categories};
  }
  const prompts = {
    measure:'图中有几枚病灶？最大病灶的长径和短径是多少？',
    location:'框内病灶位于哪个肺叶、哪个肺段？',
    enhance:'结合三期 CT 值，判断病灶的强化程度。',
    risk:'结合影像与所见，你会选择哪个 Lu-RADS 分级？',
    screening:'按 Lung-RADS v2022，题设结节应归为哪一类？',
    density:'框内病灶属于哪种密度类型？',
    boundary:'框内病灶的边界是否清楚？',
    shape:'框内病灶的形态最符合哪一项？',
    cavity:'框内病灶是否有明显含气腔（包括空洞或囊腔）？',
    lobulation:'框内病灶是否有分叶？',
    spiculation:'框内病灶是否有毛刺？',
    贴邻胸膜:'框内病灶是否贴邻胸膜？',
    胸膜牵拉:'框内病灶是否伴有胸膜牵拉？',
    血管集束:'框内病灶是否伴有血管集束？',
    空气支气管征:'框内病灶是否可见空气支气管征？'
  };
  function sheet(field) {
    const key = account.cacheKey('drills:'+field);
    if (!sheets.has(key)) {
      const pending = (field==='measure'?measurementSheet():account.request('/api/rounds/drill?field='+encodeURIComponent(field)))
        .then(data => ({...data, answers:data.progress.value || {}, saving:Promise.resolve()}))
        .catch(error => { sheets.delete(key); throw error; });
      sheets.set(key, pending);
    }
    return sheets.get(key);
  }

  function image(data, item) {
    if(data.key==='learning:drills:measure-v1'){
      const img=new Image();
      img.src='data:image/jpeg;base64,'+item.preview;
      img.alt='病灶计数与径线测量示意图，每格 1 mm';
      return img;
    }
    const url = '/api/rounds/drill/'+data.version+'/'+item.id+'.png';
    if (!images.has(url)) {
      const img = new Image();
      img.alt = '胸部 CT 轴位切片，绿色框标出目标病灶';
      img.onerror = () => {
        images.delete(url);
        if (img.isConnected) img.alt = '题图加载失败，请返回题库重新打开';
      };
      img.src = url;
      if (images.size >= 4) images.delete(images.keys().next().value);
      images.set(url,img);
    }
    return images.get(url);
  }

  // Load only the current question's adjacent slices. Keep its marked PNG immutable.
  async function addStack(host, data, item) {
    const pane = host.querySelector('.fd-image');
    const target = pane.querySelector('img');
    const bar = host.querySelector('.fd-stack');
    bar.textContent = '加载连续切片…';
    try {
      const frames = await account.request('/api/rounds/drill/'+data.version+'/'+item.id+'.json');
      if (!host.isConnected) return;
      const center = frames.indexOf(null);
      const current = new Image();
      current.alt = '相邻轴位切片';
      bar.innerHTML = '<input type="range" min="0" aria-label="切换切片"><output></output><button class="fd-back">回到病灶</button>';
      const slider = bar.querySelector('input');
      slider.max = frames.length-1;
      function show(n) {
        n = Math.max(0,Math.min(frames.length-1,n));
        slider.value = n;
        bar.querySelector('output').textContent = (n+1)+' / '+frames.length;
        if (n!==center) current.src = 'data:image/jpeg;base64,'+frames[n];
        pane.replaceChildren(n===center ? target : current);
      }
      slider.oninput = ()=>show(slider.valueAsNumber);
      bar.querySelector('button').onclick = ()=>show(center);
      pane.addEventListener('wheel', e=>{
        if (e.ctrlKey || !e.deltaY) return;
        e.preventDefault();
        show(slider.valueAsNumber+Math.sign(e.deltaY));
      }, {passive:false});
      show(center);
    } catch {
      bar.innerHTML = '<button class="fd-back">切片加载失败，点击重试</button>';
      bar.querySelector('button').onclick = ()=>addStack(host,data,item);
    }
  }

  function locationChoices(choices, options, choice, submit) {
    const [leaf,part] = (choice||'').split('|');
    const pairs = options.map(v=>v.split('|'));
    choices.innerHTML = '<select aria-label="肺叶"></select><select aria-label="肺段"></select>';
    const [lobe,segment] = choices.querySelectorAll('select');
    lobe.add(new Option('选择肺叶',''));
    for (const value of new Set(pairs.map(([l])=>l))) lobe.add(new Option(value,value));
    function refresh() {
      segment.replaceChildren(new Option('选择肺段',''));
      for(const [l,s] of pairs) if(l===lobe.value) segment.add(new Option(s,s));
      segment.disabled = !lobe.value || !!choice;
    }
    if (leaf) lobe.value=leaf;
    refresh();
    if (part) segment.value=part;
    if (choice) {
      lobe.disabled=true;
      return;
    }
    const button=document.createElement('button');
    button.disabled=true;
    button.textContent='提交定位';
    choices.append(button);
    lobe.onchange=()=>{refresh();button.disabled=true};
    segment.onchange=()=>{button.disabled=!segment.value};
    button.onclick=()=>submit(lobe.value+'|'+segment.value);
  }

  function save(data) {
    const value = {...data.answers};
    data.saving = data.saving.then(async () => {
      const out = await account.request('/api/progress', {
        key:data.key, revision:data.progress.revision, value
      });
      data.progress.revision = out.revision;
    }).catch(error => toast('训练进度保存失败。'+error.message));
  }

  const number = n => String(n+1).padStart(2,'0');
  const modules = [
    {name:'定位与定性', fields:['density','location'], color:'#318474',
     art:'<path fill="#fff" d="M56 38Q43 19 29 42T20 85Q23 93 49 80Q56 76 56 62ZM64 38Q77 19 91 42T100 85Q97 93 71 80Q64 76 64 62Z"/><path d="M60 20V43L41 59M60 43L79 59"/><circle cx="84" cy="66" r="12" fill="#ffc57e"/><path d="M84 49v8m0 18v8M67 66h8m18 0h8"/>'},
    {name:'数目与尺寸', fields:['measure'], color:'#4274ae',
     art:'<circle cx="42" cy="40" r="18" fill="#fff"/><circle cx="78" cy="29" r="8" fill="#ffc57e"/><g transform="rotate(-24 63 69)"><rect x="17" y="54" width="92" height="29" rx="5" fill="#fff"/><path d="M30 54v14m13-14v8m13-8v14m13-14v8m13-8v14m13-14v8"/></g>'},
    {name:'病灶表型', fields:['shape','boundary','lobulation','spiculation','cavity'], color:'#8764b4',
     art:'<path d="M73 71l22 22" stroke-width="14"/><path d="M73 71l22 22" stroke="#ffc57e" stroke-width="7"/><circle cx="51" cy="47" r="33" fill="#fff"/><path fill="#e2ceff" d="M35 44Q32 30 47 32Q61 23 66 41Q77 53 61 60Q52 73 41 61Q27 61 35 44Z"/><circle cx="53" cy="46" r="5" fill="#fff"/>'},
    {name:'邻近征象', fields:['贴邻胸膜','胸膜牵拉','血管集束','空气支气管征'], color:'#ac6449',
     art:'<path fill="#fff" d="M50 18Q24 20 17 80Q13 99 40 88L87 74Q107 65 96 44Q77 19 50 18Z"/><path d="M60 23L52 52L32 72M52 52L78 64M54 45L76 37M41 63L34 48"/><circle cx="78" cy="64" r="13" fill="#ffcb8b"/>'},
    {name:'病灶分级', fields:['risk','screening','enhance'], color:'#497d94',
     art:'<rect x="24" y="20" width="72" height="76" rx="10" fill="#fff"/><rect x="44" y="12" width="32" height="17" rx="5" fill="#ffc57e"/><path d="M39 47h41M39 60h24M39 73h16"/><circle cx="83" cy="78" r="19" fill="#a8ead7"/><path d="M74 78l6 6 12-13"/>'}
  ];
  function moduleMenu(host,view,navigate){
    host.innerHTML=`<div class="fd-row fd-title"><h1 tabindex="-1">能力训练</h1>
      ${view.fromCase?'':'<button class="fd-back" data-catalog>← 课程目录</button>'}</div>
      <nav class="fd-modules" aria-label="选择训练能力">${modules.map((m,i)=>`
        <button type="button" data-module="${i}" style="--tone:${m.color}">
          <svg viewBox="0 0 120 110" aria-hidden="true" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" fill="none">
            <circle cx="60" cy="55" r="52" fill="white" opacity=".55" stroke="none"/>${m.art}
          </svg>
          <strong>${m.name}</strong><span>进入训练　→</span>
        </button>`).join('')}</nav>`;
    const catalog=host.querySelector('[data-catalog]');
    if(catalog)catalog.onclick=()=>history.back();
    host.querySelectorAll('[data-module]').forEach(b=>b.onclick=()=>
      navigate({...view,field:modules[b.dataset.module].fields[0],viaMenu:true}));
    host.querySelector('h1').focus({preventScroll:true});
  }
  async function mount(host, view, navigate, html) {
    const {field,index} = view;
    const active=modules.find(m=>m.fields.includes(field));
    if(!active)return moduleMenu(host,view,navigate);
    const menu=()=>view.viaMenu?history.back():navigate({...view,field:'modules',index:null},true);
    host.innerHTML = '<p role="status">正在打开能力题库…</p>';
    let data;
    try {
      data = await sheet(field);
    } catch (error) {
      host.innerHTML = `<p role="alert">${html(error.message)}</p><button class="lb-button">重试</button> <button class="fd-back" data-menu>← 全部能力</button>`;
      host.querySelector('[data-menu]').onclick=menu;
      host.querySelector('button').onclick = () => mount(host,view,navigate,html);
      return;
    }
    if (!host.isConnected) return;
    const {items,answers,options} = data;
    const categories=[...data.categories,measurement].filter(c=>active.fields.includes(c.field));
    const label = categories.find(c=>c.field===field).label;
    const total = items.length;
    const completed = items.filter(q=>options.includes(answers[q.id])).length;
    const back = text => `<button class="fd-back" data-back>← ${text}</button>`;
    if (index === null) {
      host.innerHTML = `
        <div class="fd-row fd-title"><h1 tabindex="-1">${active.name}</h1>${back('全部能力')}</div>
        <nav class="fd-fields" aria-label="选择考点">${categories.map(c=>`
          <button data-field="${html(c.field)}" aria-pressed="${field===c.field}">${html(c.label)}<small>${c.count} 题</small></button>
        `).join('')}</nav>
        <div class="fd-row fd-heading"><h2>${html(label)}</h2><span>已完成 ${completed} / ${total}</span></div>
        <div class="fd-cards">${items.map((q,i)=>{
          const done=options.includes(answers[q.id]);
          const right=done && q.answer===answers[q.id];
          return `<button class="fd-card" data-index="${i}">
            <img alt="" width="288" height="192" src="data:image/jpeg;base64,${q.preview}">
            <span class="fd-no">${number(i)}</span>
            <strong>${html(label)}</strong>
            <span class="fd-row"><span>${field==='location'?'连续切片':html(q.lobe)}</span><span class="${done?right?'fd-right':'fd-wrong':''}">${done?right?'✓ 正确':'待复习':'未作答'}</span></span>
          </button>`;
        }).join('')}</div>`;
      host.querySelectorAll('[data-field]').forEach(button=>button.onclick=()=>{
        if (field!==button.dataset.field) navigate({...view,field:button.dataset.field},true);
      });
      host.querySelectorAll('[data-index]').forEach(button=>button.onclick=()=>{
        navigate({...view,index:Number(button.dataset.index)});
      });
    } else {
      const item = items[index];
      const adjacent = step => navigate({...view,index:index+step},true);
      host.innerHTML = `
        <div class="fd-row fd-title">${back('能力题库')}<h1 tabindex="-1">${html(label)}</h1><span>${number(index)} / ${total}</span></div>
        <div class="fd-question">
          <div><div class="fd-image"></div>${field==='location'?'<div class="fd-row fd-stack"></div>':''}</div>
          <section class="fd-panel">
            <h2>${html(prompts[field])}</h2>
             ${item.context?'<p class="fd-facts">'+html(item.context)+'</p>':''}
            ${field==='risk'?'<p class="fd-hint">按原报告核对，包含 4C。与 Lung-RADS v2022 分开练习。</p>':''}
            ${field==='screening'?'<p class="fd-hint">教学设定 · 仅按题设分级，假设无其他影响分级的发现。</p>':''}
            ${field==='enhance'?'<p class="fd-hint">以报告记录的强化程度为参考，图像仅用于定位。</p>':''}
            <div class="fd-choices ${field==='location'?'fd-location':''}"></div>
            <div class="fd-note" role="status"></div>
            <div class="fd-row fd-next">
              <button class="fd-back" data-prev ${index===0?'disabled':''}>← 上一题</button>
              <button class="lb-button" data-next>${index===total-1?'返回题库':'下一题 →'}</button>
            </div>
          </section>
        </div>`;
      host.querySelector('.fd-image').append(image(data,item));
      if(field==='location') addStack(host,data,item);
      if(items[index+1]) image(data,items[index+1]);
      const choices = host.querySelector('.fd-choices');
      const note = host.querySelector('.fd-note');
      function present(choice) {
        const done = options.includes(choice);
        const submit = value=>{
          answers[item.id]=value;
          present(value);
          save(data);
        };
        if (field==='location') {
          locationChoices(choices,options,done?choice:null,submit);
        } else {
          choices.innerHTML = options.map((option,i)=>{
            const right = done && option===item.answer;
            const wrong = done && option===choice && !right;
            return `<button class="${right?'fd-right':wrong?'fd-wrong':''}" ${done?'disabled':''}>
              <b>${String.fromCharCode(65+i)}</b>${html(option)}<span>${right?'✓':wrong?'✕':''}</span>
            </button>`;
          }).join('');
          choices.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>submit(options[i]));
        }
        note.textContent='';
        if (done) {
          if (field==='location') {
            const sameLobe=choice.split('|')[0]===item.answer.split('|')[0];
            note.textContent=choice===item.answer?'100 分 · 肺叶、肺段均正确':
              (sameLobe?'50 分 · 肺叶正确，肺段有误':'0 分 · 肺叶有误')+'。参考定位为'+item.answer.replace('|','')+'。';
          } else {
            note.textContent=(choice===item.answer?'回答正确':'参考答案为“'+item.answer+'”')+(item.reason?'。'+item.reason:'');
          }
          const retry=document.createElement('button');
          retry.className='fd-back';
          retry.textContent='重答';
          retry.onclick=()=>present(null);
          note.append(retry);
        }
      }
      present(answers[item.id]);
      host.querySelector('[data-prev]').onclick=()=>adjacent(-1);
      host.querySelector('[data-next]').onclick=()=>index===total-1?history.back():adjacent(1);
    }
    const previous=host.querySelector('[data-back]');
    if(previous)previous.onclick=index===null?menu:()=>history.back();
    host.querySelector('h1').focus({preventScroll:true});
  }
  return {mount, entry:skill=>modules[skill]?.fields[0] || 'modules'};
})();
