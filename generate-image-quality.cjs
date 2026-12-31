// Generate local WebP variants without modifying the original artwork.
// Requires FFmpeg with the libwebp encoder on PATH.
const fs=require('node:fs/promises');
const path=require('node:path');
const {spawn}=require('node:child_process');
const vm=require('node:vm');
const levels=[
  {width:96,quality:45},{width:160,quality:52},{width:320,quality:62},
  {width:640,quality:72},{width:1800,quality:85}
];
function convert(source,dest,level){
  return new Promise((resolve,reject)=>{
    const child=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-threads','1',
      '-filter_threads','1','-i',source,'-vf',"scale='min(iw,"+level.width+")':-2",
      '-frames:v','1','-c:v','libwebp','-quality',String(level.quality),dest],{stdio:['ignore','ignore','pipe']});
    let error='';child.stderr.on('data',chunk=>error+=chunk);
    child.on('error',reject);
    child.on('close',code=>code===0?resolve():reject(new Error(source+': '+error)));
  });
}
async function main(){
  const context={window:{}};vm.runInNewContext(await fs.readFile('cards.js','utf8'),context);
  const sources=[...new Set(Object.values(context.window.TAROT_ART).flatMap(art=>
    [...art.faces,art.back,...Object.values(art.backs||{})]))];
  const jobs=sources.flatMap(source=>levels.map((level,i)=>({source,level,
    dest:path.join('optimized',source.replace(/\.[^.]+$/,'')+'.q'+(i+1)+'.webp')})));
  let next=0,done=0;
  await Promise.all(Array.from({length:4},async()=>{
    while(next<jobs.length){
      const {source,dest,level}=jobs[next++];
      const original=await fs.stat(source);
      let existing;try{existing=await fs.stat(dest);}catch{}
      if(!existing||existing.mtimeMs<original.mtimeMs){
        await fs.mkdir(path.dirname(dest),{recursive:true});
        await convert(source,dest,level);
      }
      if(++done%100===0)console.log(done+'/'+jobs.length);
    }
  }));
  const sizes={};
  for(const source of sources){
    sizes[source]=await Promise.all(levels.map(async(_,i)=>(await fs.stat(
      path.join('optimized',source.replace(/\.[^.]+$/,'')+'.q'+(i+1)+'.webp'))).size));
  }
  await fs.writeFile('image-sizes.js','window.TAROT_IMAGE_SIZES = '+JSON.stringify(sizes)+';\n');
  console.log('Generated '+jobs.length+' WebP variants for '+sources.length+' images.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
