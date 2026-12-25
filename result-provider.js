// Number the two lists independently in catalog order, before filtering or paging.
function buildCaseIdMap(catalog){
 const idsByLabel={practice:Object.create(null),exam:Object.create(null)};
 const labelsById=Object.create(null);
 const counts={practice:0,exam:0};
 for(const entry of catalog){
  const group=entry.difficulty==='exam'?'exam':'practice';
  const label=entry.label||'CASE '+String(++counts[group]).padStart(3,'0');
  idsByLabel[group][label]=String(entry.id);
  labelsById[entry.id]=label;
 }
 return {idsByLabel,labelsById};
}

// UI loads data through this provider using the original case IDs.
window.resultProvider={
 mode:'example',
 caseIds:buildCaseIdMap([]),
 caseLabel(id){return this.caseIds.labelsById[id]??null},
 isExamCase(id){return this.caseIds.idsByLabel.exam[this.caseLabel(id)]===String(id)},
 capabilities:{lungSegmentation:false,reportGeneration:false},
 async loadExample(){
  await this.ready;
  if(this.mode==='server'){
   const id=this.caseId||'30';
   const read=async kind=>{const r=await fetch('/api/cases/'+id+'/'+kind,window.account?.review?{headers:{'X-Review-Record':account.review.id}}:{});if(!r.ok){const e=await r.json();throw Error(e.error||'病例读取失败')}return r};
   const meta=await (await read('meta')).json();
   const decode=async kind=>new Response((await read(kind)).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
   if(meta.exam){
    const ct=new Int16Array(await decode('ct'));
    return {meta,ct,mask:new Uint8Array(ct.length)};
   }
   const [ct,mask]=await Promise.all([decode('ct'),decode('mask')]);
   return {meta,ct:new Int16Array(ct),mask:new Uint8Array(mask)};
  }
  const read=async path=>{const r=await fetch(path);if(!r.ok)throw Error('读取失败：'+path);return r};
  const decode=async path=>{const r=await read(path);return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()};
  const [meta,ct,mask]=await Promise.all([read('data/case.json').then(r=>r.json()),decode('data/ct.bin.gz'),decode('data/mask.bin.gz')]);
  // Older static bundles contain Word tables in sections.
  if(!meta.referenceAnswers)meta.sections=[];
  return {meta,ct:new Int16Array(ct),mask:new Uint8Array(mask)};
 }
};
window.resultProvider.ready=(async()=>{
 try{
  if(window.account)await account.ready;
  const r=await fetch('/api/cases');
  if(!r.ok)return;
  const data=await r.json();
  if(Array.isArray(data.cases)){
   const provider=window.resultProvider;
   provider.caseIds=buildCaseIdMap(data.cases);
   provider.catalog=data.cases;
   provider.training=data.training;
   provider.samEnabled=data.training?.levelModes?.[0]?.includes('innovation') ?? data.samEnabled===true;
   provider.mode='server';
  }
 }
 catch{/* Local preview retains its bundled example. */}
})();
