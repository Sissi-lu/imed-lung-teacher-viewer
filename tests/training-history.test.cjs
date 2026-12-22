const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');

(async()=>{
 let pop, delta, busy=false;
 const events=[], pages=[];
 const context=vm.createContext({
  performance:{timeOrigin:123},
  window:{addEventListener(type,fn){assert.equal(type,'popstate');pop=fn}},
  history:{
   replaceState(state){events[events.length?events.length-1:0]=state},
   pushState(state){events.push(state)},
   go(d){delta=d}
  }
 });
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../training-history.js'),'utf8'),context);
 const nav=context.trainingHistory(route=>{pages.push(route.page)},()=>busy);
 const move=async i=>{pop({state:events[i]});await new Promise(r=>setImmediate(r))};
 nav.visit({page:'read',level:1});
 nav.visit({page:'case',id:'demo',scope:'private-token'});
 nav.visit({page:'lesson',source:nav.current});
 assert.equal(events.length,4);
 assert(!JSON.stringify(events).includes('private-token'));
 assert(nav.backTo('case'));
 assert.equal(delta,-1);
 await move(2);
 assert.equal(nav.current.id,'demo');
 await move(1);
 await move(2);
 assert.deepEqual(pages,['case','read','case']);
 busy=true;
 await move(1);
 await move(0);
 assert.equal(pages.length,3);
 busy=false;
 await nav.resume();
 assert.equal(nav.current.page,'hub');
 assert(!nav.backTo('hub'));
 nav.visit({page:'lesson'});
 nav.visit({page:'lesson',chapter:2},true);
 assert.equal(nav.current.chapter,2);
 console.log('PASS: training history, private state, queued navigation and in-page updates');
})().catch(error=>{console.error(error);process.exitCode=1});
