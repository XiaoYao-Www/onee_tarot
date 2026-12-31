const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('image-quality.js','utf8');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function setup(downlink=2.8,saveData=false){
  const downloads=[],revoked=[],timers=new Map();let serial=0,observer,change;
  const connection={downlink,saveData,addEventListener(_,fn){change=fn;}};
  const sizes=[3000,8000,30000,90000,600000];
  class Image {
    naturalWidth=1664;naturalHeight=2496;
    set src(url){queueMicrotask(()=>this.onload());}
  }
  class IntersectionObserver {
    constructor(callback){this.callback=callback;observer=this;}
    observe(){}
    unobserve(){}
  }
  class LocalURL extends URL {
    static createObjectURL(blob){return 'blob:local/'+(++serial);}
    static revokeObjectURL(url){revoked.push(url);}
  }
  const ctx={window:{TAROT_IMAGE_SIZES:{'cards/example.jpg':sizes}},Image,IntersectionObserver,
    URL:LocalURL,Promise,queueMicrotask,Date,location:{protocol:'https:'},
    navigator:{onLine:true,connection},document:{baseURI:'https://example.test/',addEventListener(){}},
    performance:{now:()=>Date.now(),getEntriesByName:()=>[]},
    async fetch(url){downloads.push(url);const level=Number(url.match(/q(\d)/)[1]);
      return {ok:true,blob:async()=>({size:sizes[level-1]})};},
    setTimeout(fn){const id=++serial;timers.set(id,fn);return id;},clearTimeout(id){timers.delete(id);}};
  vm.runInNewContext(source,ctx);
  return {api:ctx.window.TAROT_IMAGES,downloads,revoked,connection,
    change:()=>change(),visible:img=>observer.callback([{target:img,isIntersecting:true}]),
    tick(){const pending=[...timers.values()];timers.clear();pending.forEach(fn=>fn());}};
}
(async()=>{
  const env=setup(.4),table={},inspect={};
  env.api.bind(table,'cards/example.jpg');
  assert.equal(env.downloads.length,0,'offscreen artwork is not downloaded');
  env.visible(table);await flush();
  assert.match(env.downloads[0],/q3\.webp$/,'initial quality skips unnecessary lower levels');
  const old=table.src;
  env.api.bind(inspect,'cards/example.jpg');env.visible(inspect);await flush();
  assert.equal(inspect.src,old,'inspection immediately reuses the cached image');
  assert.equal(env.downloads.length,1,'inspection does not download again');
  env.connection.downlink=20;env.change();env.tick();await flush();
  assert.match(env.downloads.at(-1),/q5\.webp$/,'fast connection jumps directly to maximum quality');
  assert.equal(table.src,inspect.src,'all views use the highest cached image');
  assert.ok(env.revoked.includes(old),'superseded object URL is released');
  const again={};env.api.bind(again,'cards/example.jpg');env.visible(again);await flush();
  assert.equal(again.src,table.src);assert.equal(env.downloads.length,2,'reopening reuses the high-quality image');
  const saver=setup(20,true),small={};
  saver.api.bind(small,'cards/example.jpg');saver.visible(small);await flush();saver.tick();await flush();
  assert.ok(saver.downloads.every(url=>/q[12]\.webp$/.test(url)),'data saver limits quality');
  console.log('Image quality checks passed');
})().catch(error=>{console.error(error);process.exitCode=1;});
