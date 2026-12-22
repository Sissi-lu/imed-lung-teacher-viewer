/* Keep case details in this tab's memory. History only gets a page key and a position. */
function trainingHistory(restore, isBusy) {
 const key = performance.timeOrigin;
 const stack = [{page:'hub'}];
 let index = 0, requested = null, restoring = false;
 const state = () => ({training:key, index});
 history.replaceState(state(), '');
 history.scrollRestoration = 'manual';

 function visit(route, replace=false) {
  if(restoring || requested!==null)return;
  if(!replace){
   index++;
   stack.length=index;
  }
  stack[index]=route;
  if(replace)history.replaceState(state(), '');
  else history.pushState(state(), '');
 }

 function backTo(page) {
  for(let i=index-1;i>=0;i--){
   if(stack[i].page!==page)continue;
   history.go(i-index);
   return true;
  }
  return false;
 }

 // A second Back/Forward during a CT download should settle on the latest destination.
 async function resume() {
  if(restoring || isBusy())return;
  restoring=true;
  try{
   while(requested!==null){
    const target=requested;
    requested=null;
    try{
     const actual=await restore(stack[target]);
     index=target;
     if(actual)stack[index]=actual;
    }catch(error){
     toast(error.message);
     if(requested===null && index!==target)history.go(index-target);
    }
   }
  }finally{restoring=false}
 }

 window.addEventListener('popstate',event=>{
  const entry=event.state;
  if(entry?.training!==key || !stack[entry.index])return;
  requested=entry.index;
  resume();
 });
 return {visit,backTo,resume,get current(){return stack[index]},get restoring(){return restoring}};
}
