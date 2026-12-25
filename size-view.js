/* Measurements are stored in native image pixels, independent of the view transform. */
window.sizeView = function(pane, item, data) {
  const original=pane.querySelector('img');
  const ruler=item.kind==='axial';
  original.alt=ruler?'绿色框内为待测病灶':'连续病灶切片，末尾黑格为空';
  const tools=document.createElement('div');
  tools.className='fd-size-tools';
  tools.innerHTML='<button data-ruler aria-pressed="false">📏 测量</button><button data-minus aria-label="缩小">−</button><button data-plus aria-label="放大">＋</button><button data-reset>复位</button><button data-clear>清除</button><output>拖动平移 · 滚轮缩放</output>';
  const overlay=document.createElement('canvas');
  const answer=new Image();
  answer.alt=ruler?'标准长短径测量图':'切片编号及病灶轮廓';
  const legend=document.createElement('div');
  legend.className='fd-key';
  legend.textContent=ruler?'标准测量图　黄线 · 长径 '+item.answer.split(' × ')[0]+' mm　蓝线 · 短径 '+item.answer.split(' × ')[1]:'切片编号与病灶轮廓';
  pane.after(tools,legend);
  pane.classList.add('fd-size');
  const get=name=>tools.querySelector('[data-'+name+']');
  const output=tools.querySelector('output');
  let zoom=1,x=0,y=0,drag=null,measure=false,lines=[];
  const clamp=(v,m)=>Math.min(m,Math.max(-m,v));
  function draw(){
    const w=pane.clientWidth,h=pane.clientHeight;
    if(!w||!h)return;
    const scale=Math.min(w/original.naturalWidth,h/original.naturalHeight)*zoom;
    x=clamp(x,w*(zoom-1)/2);
    y=clamp(y,h*(zoom-1)/2);
    original.style.transform='translate('+x+'px,'+y+'px) scale('+zoom+')';
    overlay.width=w*devicePixelRatio;
    overlay.height=h*devicePixelRatio;
    const ctx=overlay.getContext('2d');
    ctx.scale(devicePixelRatio,devicePixelRatio);
    ctx.font='bold 14px sans-serif';
    for(const [a,b] of lines){
      const X=w/2+x+a.x*scale,Y=h/2+y+a.y*scale;
      const endX=w/2+x+b.x*scale,endY=h/2+y+b.y*scale;
      const label=measurementLength(a,b,item.spacing).toFixed(1)+' mm';
      ctx.strokeStyle='#ffda52';ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(X,Y);ctx.lineTo(endX,endY);ctx.stroke();
      ctx.fillStyle='#ffda52';
      for(const [px,py] of [[X,Y],[endX,endY]]){
        ctx.beginPath();ctx.arc(px,py,3,0,Math.PI*2);ctx.fill();
      }
      const tx=Math.max(3,Math.min(w-77,endX+6)),ty=Math.max(19,Math.min(h-6,endY-8));
      ctx.fillStyle='#102331';ctx.fillRect(tx-2,ty-16,74,21);
      ctx.fillStyle='white';ctx.fillText(label,tx+2,ty);
    }
    output.textContent=lines.map(([a,b])=>measurementLength(a,b,item.spacing).toFixed(1)+' mm').join(' · ')||
      (measure?'拖动测量 · 关闭尺子可平移':'拖动平移 · 滚轮缩放');
  }
  function local(e){
    const r=pane.getBoundingClientRect();
    return {x:e.clientX-r.left-r.width/2,y:e.clientY-r.top-r.height/2};
  }
  function pixel(p){
    const scale=Math.min(pane.clientWidth/original.naturalWidth,pane.clientHeight/original.naturalHeight)*zoom;
    return {x:clamp((p.x-x)/scale,original.naturalWidth/2),y:clamp((p.y-y)/scale,original.naturalHeight/2)};
  }
  function change(f,p={x:0,y:0}){
    if(drag)return;
    const next=Math.min(16,Math.max(1,zoom*f));
    x=p.x+(x-p.x)*next/zoom;y=p.y+(y-p.y)*next/zoom;
    zoom=next;draw();
  }
  overlay.onwheel=e=>{
    if(e.ctrlKey)return;
    e.preventDefault();change(e.deltaY<0?1.2:1/1.2,local(e));
  };
  overlay.onpointerdown=e=>{
    if(drag||e.button!==0||!original.naturalWidth)return;
    overlay.setPointerCapture(e.pointerId);
    const p=local(e);
    drag={id:e.pointerId,p,x,y,measure};
    if(measure)lines.push([pixel(p),pixel(p)]);
  };
  overlay.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const p=local(e);
    if(drag.measure)lines.at(-1)[1]=pixel(p);
    else{x=drag.x+p.x-drag.p.x;y=drag.y+p.y-drag.p.y}
    draw();
  };
  overlay.onpointerup=overlay.onpointercancel=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    overlay.onpointermove(e);
    if(drag.measure&&(e.type==='pointercancel'||measurementLength(...lines.at(-1),item.spacing)<.05))lines.pop();
    drag=null;draw();
  };
  get('ruler').onclick=()=>{
    measure=!measure;get('ruler').setAttribute('aria-pressed',measure);
    overlay.style.cursor=measure?'crosshair':'grab';draw();
  };
  get('plus').onclick=()=>change(1.5);
  get('minus').onclick=()=>change(1/1.5);
  get('reset').onclick=()=>change(1/zoom);
  get('clear').onclick=()=>{lines=[];drag=null;draw()};
  const observer=new ResizeObserver(draw);
  return done=>{
    observer.disconnect();
    legend.hidden=!done;
    tools.hidden=done||!ruler;
    if(done){
      answer.src='/api/rounds/drill/'+data.version+'/'+item.solution+'.png';
      pane.replaceChildren(answer);
    }else{
      pane.replaceChildren(original);
      if(ruler){
        pane.append(overlay);observer.observe(pane);draw();
      }
    }
  };
};
