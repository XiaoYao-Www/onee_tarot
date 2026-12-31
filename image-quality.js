 // Adaptive artwork cache. Each source retains only its highest decoded version.
(() => {
  'use strict';
  const urlFor=(source,level)=>'optimized/'+source.replace(/\.[^.]+$/,'')+'.q'+level+'.webp';
  const sizes=window.TAROT_IMAGE_SIZES||{};
  const states=new Map(),bindings=new WeakMap(),visibility=new WeakMap(),queue=[];
  const connection=typeof navigator!=='undefined'?navigator.connection:null;
  const online=()=>typeof navigator==='undefined'||navigator.onLine!==false;
  const now=()=>typeof performance!=='undefined'?performance.now():Date.now();
  const budget=192*1024*1024;
  let rate=initialRate(),latency=initialLatency(),running=false,timer,used=0;
  function initialRate(){
    if(connection?.downlink>0)return connection.downlink*125000;
    return connection?.effectiveType==='slow-2g'?12000:connection?.effectiveType==='2g'?35000:
      connection?.effectiveType==='3g'?180000:350000;
  }
  function initialLatency(){return Math.max(.08,(connection?.rtt||250)/1000);}
  function limit(){
    return connection?.saveData?2:connection?.effectiveType==='slow-2g'?1:5;
  }
  function stateFor(source){
    if(!states.has(source))states.set(source,{source,level:0,url:'',image:null,bytes:0,
      bindings:new Set(),job:null,touched:now(),failures:0});
    return states.get(source);
  }
  function estimate(state,level){
    const bytes=sizes[state.source]?.[level-1]||[4500,12000,45000,170000,900000][level-1];
    return latency+bytes/Math.max(1000,rate);
  }
  function choose(state,seconds){
    for(let level=limit();level>1;level--)if(estimate(state,level)<=seconds)return level;
    return 1;
  }
  function initialLevel(state){
    // A slightly longer first download can avoid fetching a second version altogether.
    if(limit()===5&&rate>=150000&&estimate(state,5)<=4)return 5;
    return choose(state,1.25);
  }
  function visible(binding){return !binding.paused&&binding.visible!==false;}
  function needed(state){return [...state.bindings].some(visible);}
  function touch(state){state.touched=now();}
  function display(state){
    for(const binding of state.bindings){
      if(bindings.get(binding.img)===binding&&binding.img.src!==state.url)binding.img.src=state.url;
    }
  }
  function release(state){
    if(!state.image)return;
    for(const binding of state.bindings){
      if(binding.img.removeAttribute)binding.img.removeAttribute('src');
      else binding.img.src='';
    }
    if(state.url.startsWith('blob:'))URL.revokeObjectURL(state.url);
    used-=state.bytes;state.image=null;state.url='';state.level=0;state.bytes=0;
  }
  function trim(){
    const loaded=[...states.values()].filter(s=>s.image).sort((a,b)=>a.touched-b.touched);
    let count=loaded.length;
    for(const state of loaded){
      if(used<=budget&&count<=64)break;
      if(!needed(state)&&!state.job&&!(state.holdUntil>now())){release(state);count--;}
    }
  }
  function fitLevel(state,level){
    const gothic=state.source.includes('哥特');
    const widths=[96,160,320,640,gothic?1664:720];
    function decodedBytes(l){
      const width=widths[l-1];
      return Math.ceil(width*width*(gothic?1.5:1.72)*4);
    }
    const spare=[...states.values()].filter(s=>s!==state&&s.image&&!needed(s)&&!s.job&&!(s.holdUntil>now()))
      .sort((a,b)=>a.touched-b.touched);
    while(level>state.level&&used-state.bytes+decodedBytes(level)>budget&&spare.length)release(spare.shift());
    while(level>Math.max(1,state.level)&&used-state.bytes+decodedBytes(level)>budget)level--;
    return level;
  }
  async function download(state,level,signal){
    const url=urlFor(state.source,level);
    let displayUrl=url,blobUrl=false;
    try{
      if(typeof fetch==='function'&&typeof URL.createObjectURL==='function'&&location.protocol!=='file:'){
        const start=now(),response=await fetch(url,signal?{signal}:undefined);
        if(!response.ok)throw new Error('Image unavailable');
        const headers=now(),blob=await response.blob(),end=now();
        const entry=typeof performance!=='undefined'&&document.baseURI?
          performance.getEntriesByName?.(new URL(url,document.baseURI).href)?.at(-1):null;
        if(!entry||entry.transferSize>0){
          const sampleLatency=Math.max(.05,Math.min(3,(headers-start)/1000));
          latency=latency*.6+sampleLatency*.4;
          if(blob.size>=12000){
            const sample=blob.size/Math.max(.05,(end-headers)/1000);
            rate=Math.max(1000,Math.min(100000000,rate*.35+sample*.65));
          }
        }
        displayUrl=URL.createObjectURL(blob);blobUrl=true;
      }
      const image=await new Promise((resolve,reject)=>{
        const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('Image decode failed'));
        img.src=displayUrl;
      });
      const oldUrl=state.url,oldBytes=state.bytes;
      state.image=image;state.url=displayUrl;state.level=level;
      state.bytes=(image.naturalWidth||image.width||1)*(image.naturalHeight||image.height||1)*4;
      used+=state.bytes-oldBytes;state.failures=0;touch(state);display(state);
      if(oldUrl.startsWith('blob:'))URL.revokeObjectURL(oldUrl);
      trim();
    }catch(error){
      if(blobUrl)URL.revokeObjectURL(displayUrl);
      throw error;
    }
  }
  async function pump(){
    if(running||!online())return;
    queue.sort((a,b)=>a.priority-b.priority);
    const job=queue.shift();if(!job)return;
    const state=job.state;
    if(!job.force&&!needed(state)){
      state.job=null;job.reject(new Error('Image no longer visible'));pump();return;
    }
    running=true;job.started=true;
    if(job.priority===2&&typeof AbortController!=='undefined')job.controller=new AbortController();
    try{await download(state,job.level,job.controller?.signal);job.resolve(state.image);}
    catch(error){if(error.name!=='AbortError')state.failures++;job.reject(error);}
    finally{state.job=null;running=false;pump();schedule();}
  }
  function ensure(state,level,priority,force=false){
    if(state.level>=level){touch(state);return Promise.resolve(state.image);}
    if(state.job){
      if(!state.job.started){
        state.job.level=Math.max(state.job.level,level);
        state.job.priority=Math.min(state.job.priority,priority);
        state.job.force||=force;
      }
      return state.job.promise.then(()=>state.level>=level?state.image:ensure(state,level,priority,force));
    }
    let resolve,reject;
    const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
    const job={state,level,priority,force,promise,resolve,reject,started:false};
    state.job=job;queue.push(job);pump();return promise;
  }
  function activate(binding){
    const state=binding.state;
    if(!visible(binding))return;
    touch(state);
    if(state.level){display(state);schedule();return;}
    if(typeof Image==='undefined'){
      binding.img.src=urlFor(state.source,1);return;
    }
    if(state.failures>=3)return;
    const level=fitLevel(state,Math.min(binding.max,initialLevel(state)));
    ensure(state,level,1).catch(()=>{});
  }
  function bind(img,source,max=5){
    const old=bindings.get(img);
    if(old?.state.source===source&&old.max===max){
      if(old.paused){old.paused=false;activate(old);}
      return;
    }
    if(old)old.state.bindings.delete(old);
    const state=stateFor(source);
    const binding={img,state,max,paused:false,since:now(),visible:observer?visibility.get(img):true};
    bindings.set(img,binding);state.bindings.add(binding);
    if(state.level){img.src=state.url;touch(state);}
    else if(old){if(img.removeAttribute)img.removeAttribute('src');else img.src='';}
    if(observer)observer.observe(img);else activate(binding);
  }
  const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
    for(const entry of entries){
      const img=entry.target,binding=bindings.get(img);
      visibility.set(img,entry.isIntersecting);
      if(!binding)continue;
      if(entry.isIntersecting&&binding.visible!==true)binding.since=now();
      binding.visible=entry.isIntersecting;
      if(entry.isIntersecting)activate(binding);
      else if(!needed(binding.state)&&binding.state.job?.priority===2)binding.state.job.controller?.abort();
    }
    trim();
  },{rootMargin:'80px'});
  function pause(img){
    const binding=bindings.get(img);if(!binding)return;
    binding.paused=true;
    if(!needed(binding.state)&&binding.state.job?.priority===2)binding.state.job.controller?.abort();
  }
  function schedule(){
    if(typeof Image==='undefined')return;
    clearTimeout(timer);
    timer=setTimeout(()=>{
      if(!online()||document.hidden)return;
      // Discard detached nodes and upgrade one visible source directly to its best useful level.
      const candidates=[];let waiting=false;
      for(const state of states.values()){
        for(const binding of state.bindings){
          if(binding.img.isConnected===false){state.bindings.delete(binding);observer?.unobserve?.(binding.img);}
        }
        if(!needed(state)||state.job||state.failures>=3)continue;
        if(!state.level){
          const max=Math.max(...[...state.bindings].filter(visible).map(b=>b.max));
          candidates.push({state,level:Math.min(max,initialLevel(state)),priority:1});
        }else{
          const max=Math.max(...[...state.bindings].filter(visible).map(b=>b.max));
          const dwell=Math.max(...[...state.bindings].filter(visible).map(b=>now()-b.since));
          let target=Math.min(max,choose(state,15));
          // Skip intermediate versions when the maximum can be loaded during a longer dwell.
          if(max===5&&limit()===5&&target<5){
            if(dwell>=10000)target=5;
            else {target=state.level;waiting=true;}
          }
          const level=fitLevel(state,target);
          if(level>state.level)candidates.push({state,level,priority:2});
        }
      }
      candidates.sort((a,b)=>a.priority-b.priority||b.level-a.level);
      if(candidates.length){
        const {state,level,priority}=candidates[0];
        ensure(state,level,priority).catch(()=>{});
      }
      else if(waiting)timer=setTimeout(schedule,3000);
      trim();
    },2500);
  }
  function exportImage(source){
    const state=stateFor(source);
    return state.image?Promise.resolve(state.image):ensure(state,choose(state,2),0,true);
  }
  function prepare(source){
    const state=stateFor(source);
    state.holdUntil=now()+10000;
    if(state.image)return Promise.resolve(state.image);
    if(typeof Image==='undefined')return Promise.resolve();
    return ensure(state,fitLevel(state,initialLevel(state)),0,true);
  }
  window.addEventListener?.('online',()=>{pump();schedule();});
  connection?.addEventListener?.('change',()=>{
    rate=initialRate();latency=initialLatency();schedule();
  });
  document.addEventListener?.('visibilitychange',()=>{
    if(!document.hidden)schedule();
    else for(const state of states.values())if(state.job?.priority===2)state.job.controller?.abort();
  });
  window.TAROT_IMAGES={bind,pause,prepare,urlFor,exportImage,refresh:schedule};
})();
