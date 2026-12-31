 // Three-stage, deck-aware artwork loading.
 (() => {
  'use strict';
  const urlFor=(source,level)=>'optimized/'+source.replace(/\.[^.]+$/,'')+'.q'+level+'.webp?v=three1';
  const states=new Map(),bindings=new WeakMap(),queue=[];
  const online=()=>typeof navigator==='undefined'||navigator.onLine!==false;
  const now=()=>typeof performance!=='undefined'?performance.now():Date.now();
  let running=null,planning=false,generation=0,signature='',stages=[],planSources=new Set(),retryTimer;
  const stateFor=source=>{
    if(!states.has(source))states.set(source,{source,level:0,url:'',bytes:0,bindings:new Set(),job:null,failures:0,touched:now()});
    return states.get(source);
  };
  function display(state){
    for(const binding of state.bindings){
      if(binding.img.isConnected===false){state.bindings.delete(binding);continue;}
      if(bindings.get(binding.img)===binding&&binding.img.src!==state.url)binding.img.src=state.url;
    }
  }
  function trim(){
    // Keep compressed blobs for the current plan. Drop old, unused artwork first.
    const cached=[...states.values()].filter(s=>s.url);
    let bytes=cached.reduce((sum,s)=>sum+s.bytes,0);
    if(bytes<=128*1024*1024)return;
    for(const state of cached.sort((a,b)=>a.touched-b.touched)){
      if(bytes<=128*1024*1024)break;
      for(const b of state.bindings)if(b.img.isConnected===false)state.bindings.delete(b);
      if(planSources.has(state.source)||state.bindings.size||state.job)continue;
      if(state.url.startsWith('blob:'))URL.revokeObjectURL(state.url);
      bytes-=state.bytes;state.url='';state.bytes=0;state.level=0;
    }
  }
  function loadElement(url){
    return new Promise((resolve,reject)=>{
      const image=new Image();image.onload=()=>resolve(image);
      image.onerror=()=>reject(new Error('Image unavailable'));image.src=url;
    });
  }
  async function download(state,level,signal){
    const url=urlFor(state.source,level);
    let next=url,bytes=0;
    if(typeof fetch==='function'&&typeof URL.createObjectURL==='function'&&location.protocol!=='file:'){
      const response=await fetch(url,signal?{signal}:undefined);
      if(!response.ok)throw new Error('Image unavailable');
      const blob=await response.blob();bytes=blob.size;next=URL.createObjectURL(blob);
    }else await loadElement(url);
    const old=state.url;
    state.url=next;state.level=level;state.bytes=bytes;state.touched=now();state.failures=0;
    display(state);
    if(old.startsWith('blob:'))URL.revokeObjectURL(old);
    trim();
  }
  function pump(){
    if(running||!online())return;
    queue.sort((a,b)=>a.priority-b.priority);
    const job=queue.shift();if(!job)return;
    if(job.valid&&!job.valid()){
      job.state.job=null;job.reject(new Error('Plan changed'));pump();return;
    }
    running=job;job.started=true;
    if(job.priority===2&&typeof AbortController!=='undefined')job.controller=new AbortController();
    const finish=()=>{job.state.job=null;running=null;};
    download(job.state,job.level,job.controller?.signal).then(()=>{
      finish();job.resolve(job.state);pump();
    },error=>{
      if(error.name!=='AbortError')job.state.failures++;
      finish();job.reject(error);pump();
    });
  }
  function ensure(source,level,priority,valid){
    const state=stateFor(source);
    if(state.level>=level){state.touched=now();return Promise.resolve(state);}
    if(state.job){
      if(!state.job.started&&priority<state.job.priority){
        state.job.priority=priority;state.job.valid=valid;
      }
      return state.job.promise.then(()=>state.level>=level?state:ensure(source,level,priority,valid));
    }
    if(priority===0&&running?.priority===2&&running.level>1&&running.state!==state)running.controller?.abort();
    let resolve,reject;
    const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
    const job={state,level,priority,valid,promise,resolve,reject,started:false};
    state.job=job;queue.push(job);pump();return promise;
  }
  function bind(img,source,max=3){
    const old=bindings.get(img);
    if(old?.source===source&&old.max===max){
      if(old.paused){
        old.paused=false;const state=stateFor(source);state.bindings.add(old);
        if(state.url)img.src=state.url;
        else if(typeof Image!=='undefined')ensure(source,1,0,()=>bindings.get(img)===old).catch(()=>{});
      }
      return;
    }
    if(old)stateFor(old.source).bindings.delete(old);
    const state=stateFor(source),binding={img,source,max,paused:false};
    bindings.set(img,binding);state.bindings.add(binding);
    if(state.url){img.src=state.url;state.touched=now();}
    else if(typeof Image==='undefined'){img.src=urlFor(source,1);}
    else{
      // Only the lowest tier is needed to make an interaction immediately usable.
      ensure(source,1,0,()=>bindings.get(img)===binding).catch(()=>{});
    }
  }
  function pause(img){
    const binding=bindings.get(img);
    if(binding){binding.paused=true;stateFor(binding.source).bindings.delete(binding);}
  }
  function unique(items){return [...new Set(items.filter(Boolean))];}
  function plan(drawn,upcoming,back){
    const next=[20,10,5].map((count,i)=>({level:i+1,sources:unique([...drawn,back,...upcoming.slice(0,count)])}));
    const key=JSON.stringify(next);
    if(key===signature)return;
    signature=key;stages=next;planSources=new Set(next[0].sources);generation++;
    if(running?.priority===2&&(!planSources.has(running.state.source)||
      (running.level>1&&next[0].sources.some(s=>!stateFor(s).level))))running.controller?.abort();
    clearTimeout(retryTimer);runPlan();
  }
  async function runPlan(){
    if(planning||!online()||document.hidden||typeof Image==='undefined')return;
    planning=true;const version=generation;
    try{
      for(const stage of stages){
        for(const source of stage.sources){
          if(version!==generation||!online()||document.hidden)return;
          const state=stateFor(source);
          if(state.level>=stage.level||state.failures>=3)continue;
          try{await ensure(source,stage.level,2,()=>version===generation&&!document.hidden);}
          catch(error){
            if(version!==generation||!online()||document.hidden)return;
            if(error.name==='AbortError')continue;
            retryTimer=setTimeout(runPlan,3000);return;
          }
        }
      }
    }finally{
      planning=false;
      if(version!==generation)runPlan();
    }
  }
  function exportImage(source){
    return ensure(source,3,0).then(state=>loadElement(state.url));
  }
  window.addEventListener?.('online',()=>{
    for(const state of states.values())state.failures=0;
    pump();runPlan();
  });
  document.addEventListener?.('visibilitychange',()=>{
    if(!document.hidden){pump();runPlan();}
    else if(running?.priority===2)running.controller?.abort();
  });
  window.TAROT_IMAGES={bind,pause,plan,urlFor,exportImage,refresh:runPlan};
 })();
