const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('image-quality.js','utf8');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function setup(saveData=false){
  const downloads=[],timers=new Map();let serial=0,observer;
  class Image {
    set src(url){downloads.push(url);queueMicrotask(()=>this.onload());}
  }
  class IntersectionObserver {
    constructor(callback){this.callback=callback;observer=this;}
    observe(){}
  }
  const ctx={window:{},Image,IntersectionObserver,URL,Promise,queueMicrotask,Date,
    navigator:{onLine:true,connection:{saveData}},devicePixelRatio:1,
    document:{baseURI:'https://example.test/',addEventListener(){}},
    performance:{getEntriesByName:()=>[{transferSize:20300,encodedBodySize:20000,duration:100}]},
    setTimeout(fn){const id=++serial;timers.set(id,fn);return id;},clearTimeout(id){timers.delete(id);}};
  vm.runInNewContext(source,ctx);
  return {api:ctx.window.TAROT_IMAGES,downloads,visible:img=>observer.callback([{target:img,isIntersecting:true}]),
    tick(){const pending=[...timers.values()];timers.clear();pending.forEach(fn=>fn());}};
}
(async()=>{
  const env=setup(),img={getBoundingClientRect:()=>({width:280})};
  env.api.bind(img,'cards/example.jpg');
  assert.equal(env.downloads.length,0,'offscreen artwork is not downloaded');
  env.visible(img);await flush();
  assert.match(img.src,/q1\.webp$/);
  env.tick();await flush();
  assert.match(img.src,/q3\.webp$/,'quality increases after a measured connection');
  const saver=setup(true),small={getBoundingClientRect:()=>({width:500})};
  saver.api.bind(small,'cards/example.jpg');saver.visible(small);await flush();
  saver.tick();await flush();
  assert.equal(saver.downloads.length,1,'data saver stays at the lowest quality');
  console.log('Image quality checks passed');
})().catch(error=>{console.error(error);process.exitCode=1;});
