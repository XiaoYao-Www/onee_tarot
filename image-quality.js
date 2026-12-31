// Adaptive, on-demand artwork loading. Original files are never requested here.
(() => {
  'use strict';
  const widths=[96,160,320,640,1800];
  const urlFor=(source,level)=>'optimized/'+source.replace(/\.[^.]+$/,'')+'.q'+level+'.webp';
  const bindings=new WeakMap(), visibility=new WeakMap(), active=new Set(), requests=new Map(), queue=[];
  let running=false,ceiling=1,rate=0,upgradeTimer,lastProbe=0;
  const connection=typeof navigator!=='undefined'?navigator.connection:null;
  const online=()=>typeof navigator==='undefined'||navigator.onLine!==false;
  function networkLimit(){
    if(connection?.saveData||connection?.effectiveType==='slow-2g')return 1;
    if(connection?.effectiveType==='2g')return 2;
    if(connection?.effectiveType==='3g')return 3;
    return 5;
  }
  function measure(url,level){
    if(typeof performance==='undefined'||!document.baseURI)return;
    const entries=performance.getEntriesByName?.(new URL(url,document.baseURI).href);
    const entry=entries?.[entries.length-1];
    // Cached responses provide no useful throughput measurement.
    if(!entry||!entry.transferSize||!entry.encodedBodySize||entry.duration<=0){
      ceiling=Math.min(networkLimit(),3,Math.max(ceiling,level+1));return;
    }
    const seconds=entry.duration/1000;
    const sample=entry.encodedBodySize/Math.max(.05,seconds);
    rate=rate?rate*.65+sample*.35:sample;
    const measured=seconds>2?1:seconds>1?2:rate<80000?2:rate<300000?3:rate<1500000?4:5;
    ceiling=Math.min(networkLimit(),measured,level+2);
    if(ceiling===1&&!lastProbe)lastProbe=Date.now();
  }
  function pump(){
    if(running||!online())return;
    queue.sort((a,b)=>a.priority-b.priority);
    const job=queue.shift();if(!job)return;
    if(!job.needed()){
      requests.delete(job.url);job.reject(new Error('Image no longer needed'));pump();return;
    }
    running=true;
    const image=new Image();
    image.onload=()=>{measure(job.url,job.level);running=false;job.resolve(image);pump();};
    image.onerror=()=>{
      requests.delete(job.url);running=false;job.reject(new Error('Image unavailable'));pump();
    };
    image.src=job.url;
  }
  function request(source,level,priority,needed){
    const url=urlFor(source,level),existing=requests.get(url);
    if(existing){existing.needed.push(needed);return existing.promise;}
    let resolve,reject;
    const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
    const listeners=[needed];
    requests.set(url,{promise,needed:listeners});
    queue.push({url,level,priority,resolve,reject,needed:()=>listeners.some(test=>test())});
    pump();return promise;
  }
  function wanted(binding){
    const rect=binding.img.getBoundingClientRect?.();
    const width=(rect?.width||148)*(typeof devicePixelRatio==='number'?Math.min(devicePixelRatio,3):1);
    const index=widths.findIndex(w=>w>=width);
    return Math.min(binding.max,index<0?5:index+1,networkLimit());
  }
  const desired=binding=>Math.min(wanted(binding),ceiling);
  function alive(binding){
    return bindings.get(binding.img)===binding&&binding.img.isConnected!==false;
  }
  function show(binding,level){
    if(binding.pending||binding.failures>=3||level<=binding.level)return;
    binding.pending=true;
    request(binding.source,level,binding.level?2:0,()=>bindings.get(binding.img)===binding&&binding.visible!==false).then(()=>{
      if(bindings.get(binding.img)!==binding)return;
      binding.img.src=urlFor(binding.source,level);binding.level=level;binding.failures=0;
    }).catch(()=>{
      if(binding.visible!==false)binding.failures++;
    }).finally(()=>{binding.pending=false;schedule();});
  }
  function schedule(){
    clearTimeout(upgradeTimer);
    upgradeTimer=setTimeout(()=>{
      if(!online()||document.hidden)return;
      let probe;
      for(const binding of active){
        if(!alive(binding)){active.delete(binding);continue;}
        if(!binding.level&&binding.failures<3)show(binding,1);
        else if(binding.level)show(binding,desired(binding));
        if(binding.level===1&&wanted(binding)>1&&!binding.pending)probe??=binding;
      }
      // Recheck a previously slow connection with one useful image, at most once a minute.
      if(ceiling===1&&networkLimit()>1&&probe){
        if(!lastProbe||Date.now()-lastProbe>=60000){lastProbe=Date.now();show(probe,2);}
        else {clearTimeout(upgradeTimer);upgradeTimer=setTimeout(schedule,60000-(Date.now()-lastProbe));}
      }
    },1500);
  }
  function bind(img,source,max=5){
    const old=bindings.get(img);
    if(old?.source===source&&old.max===max){
      if(old.paused){old.paused=false;if(old.visible!==false){active.add(old);if(!old.level)show(old,1);schedule();}}
      return;
    }
    if(old)active.delete(old);
    const binding={img,source,max,level:0,pending:false,failures:0,visible:observer?visibility.get(img):true};
    bindings.set(img,binding);
    if(typeof Image==='undefined'){
      img.src=urlFor(source,1);binding.level=1;return;
    }
    if(old){if(img.removeAttribute)img.removeAttribute('src');else img.src='';}
    if(observer)observer.observe(img);
    if(!observer||binding.visible===true){active.add(binding);show(binding,1);}
  }
  const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
    for(const entry of entries){
      const img=entry.target,binding=bindings.get(img);
      visibility.set(img,entry.isIntersecting);
      if(!binding)continue;
      binding.visible=entry.isIntersecting;
      if(entry.isIntersecting&&!binding.paused){
        active.add(binding);if(!binding.level)show(binding,1);else schedule();
      }else active.delete(binding);
    }
  },{rootMargin:'80px'});
  function pause(img){
    const binding=bindings.get(img);
    if(binding){binding.paused=true;active.delete(binding);}
  }
  function exportImage(source){
    const level=Math.max(1,Math.min(ceiling,networkLimit(),4));
    return request(source,level,0,()=>true);
  }
  if(typeof window!=='undefined'){
    window.addEventListener?.('online',()=>{pump();schedule();});
    connection?.addEventListener?.('change',()=>{
      ceiling=Math.min(ceiling,networkLimit());rate=0;lastProbe=0;schedule();
    });
    if(typeof document!=='undefined')document.addEventListener?.('visibilitychange',()=>{if(!document.hidden)schedule();});
    window.TAROT_IMAGES={bind,pause,urlFor,exportImage,refresh:schedule};
  }
})();
