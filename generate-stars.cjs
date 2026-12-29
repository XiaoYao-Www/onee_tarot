const fs=require('node:fs');
let seed=8192;
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
const stars=[];
for(let i=0;i<245;i++){
  const x=+(random()*640).toFixed(2),y=+(random()*640).toFixed(2),r=+(random()*1.05+.25).toFixed(2);
  const color=i%5===0?'#e5c07e':'#cbb8e0',opacity=i%5===0?'.7':'.55';
  stars.push('<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+color+'" opacity="'+opacity+'"/>');
  if(i%37===0)stars.push('<path d="M'+(x-4)+' '+y+'h8M'+x+' '+(y-4)+'v8" stroke="#e2c28c" stroke-width=".7" opacity=".55"/>');
}
fs.writeFileSync('table-stars.svg','<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 640 640">'+stars.join('')+'</svg>\n');
