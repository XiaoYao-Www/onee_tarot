const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const code=fs.readFileSync('image-quality.js','utf8');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function setup(){
  const downloads=[],revoked=[];let serial=0;
  class LocalURL extends URL {
    static createObjectURL(){return 'blob:test/'+(++serial);}
    static revokeObjectURL(url){revoked.push(url);}
  }
  class Image {set src(url){queueMicrotask(()=>this.onload());}}
  const ctx={window:{},URL:LocalURL,Image,Promise,queueMicrotask,Date,location:{protocol:'https:'},
    navigator:{onLine:true},document:{addEventListener(){}},
    async fetch(url){downloads.push(url);return {ok:true,blob:async()=>({size:1000})};},
    setTimeout(){return 1;},clearTimeout(){}};
  vm.runInNewContext(code,ctx);
  return {api:ctx.window.TAROT_IMAGES,downloads,revoked};
}
(async()=>{
  const env=setup(),drawn=['cards/a.jpg','cards/b.jpg'];
  const upcoming=Array.from({length:25},(_,i)=>'cards/n'+i+'.jpg');
  const back='cards/back.jpg';
  env.api.plan(drawn,upcoming,back);await flush();
  const expected=[20,10,5].flatMap((count,i)=>[...drawn,back,...upcoming.slice(0,count)]
    .map(src=>'optimized/'+src.replace('.jpg','')+'.q'+(i+1)+'.webp?v=three1'));
  assert.deepEqual(env.downloads,expected,'each tier prioritizes drawn cards, then deck order');
  const before=env.downloads.length,img={};
  env.api.bind(img,drawn[0]);await flush();
  assert.match(img.src,/^blob:/);assert.equal(env.downloads.length,before,'inspection reuses cached artwork');
  assert.ok(env.revoked.length>0,'lower tiers are released after replacement');
  env.api.plan([...drawn,upcoming[0]],upcoming.slice(1),back);await flush();
  const extra=env.downloads.slice(before);
  assert.ok(extra.every(url=>!/n(?:21|22|23|24)\./.test(url)),'only the requested deck window is prefetched');
  assert.ok(extra.every(url=>!url.includes('n0.q')),'drawn artwork already cached is reused');
  console.log('Image stage checks passed');
})().catch(error=>{console.error(error);process.exitCode=1;});
