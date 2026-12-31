// Lightweight interaction checks using a minimal DOM stand-in.
const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
class Element {
  constructor(id=''){this.id=id;this.style={setProperty(k,v){this[k]=v}};this.dataset={};this.children=[];this.events={};
    this.classList={add(){},remove(){},toggle(){}};}
  append(...els){this.children.push(...els);els.forEach(e=>e.parent=this);}
  replaceChildren(...els){this.children=[];this.append(...els);}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(e=>e!==this);}
  get firstElementChild(){return this.children[0];}
  setAttribute(k,v){this[k]=v;}
  getAttribute(k){return this[k];}
  addEventListener(k,f){(this.events[k]??=[]).push(f);}
  emit(k,e){(this.events[k]||[]).forEach(f=>f(e));}
  closest(s){if(s==='.table-card'&&this.className==='table-card')return this;
    if(s==='.table-marker'&&this.className?.startsWith('table-marker'))return this;
    if(s==='#'+this.id)return this;return this.parent?.closest(s)||null;}
  querySelector(s){const i=Number(s.match(/\d+/)?.[0]);return this.children.find(e=>Number(e.dataset.card)===i);}
  setPointerCapture(){}
  focus(){}
  getContext(){return {beginPath(){},arc(){},fill(){},moveTo(){},lineTo(){},stroke(){}};}
  toDataURL(){return 'data:image/png;base64,';}
}
const elements=new Map(), get=id=>{if(!elements.has(id))elements.set(id,new Element(id));return elements.get(id);};
const documentEvents={};
const document={getElementById:get,querySelector:()=>get('floating'),createElement:()=>new Element(),createElementNS:()=>new Element(),
  addEventListener(k,f){(documentEvents[k]??=[]).push(f);}};
let href='http://localhost:8000/';
const location={get href(){return href;}}, history={replaceState(a,b,url){href=String(url);}};
const ctx={window:{addEventListener(){}},document,location,history,URL,Math,Date,Map,Set,Number,JSON,
  btoa,atob,setTimeout,clearTimeout,innerWidth:1200,innerHeight:800,matchMedia:()=>({matches:true})};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('cards.js','utf8'),ctx);
vm.runInContext(fs.readFileSync('image-quality.js','utf8'),ctx);
vm.runInContext(fs.readFileSync('app.js','utf8'),ctx);
function pointer(type,target,x,y,id=1){
  get('viewport').emit(type,{target,clientX:x,clientY:y,pointerId:id,button:0,preventDefault(){}});
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  pointer('pointerdown',get('deck'),600,400);pointer('pointerup',get('deck'),600,400);
  assert.equal(get('cards').children.length,1,'draw one');
  let card=get('cards').children[0];
  const backImage=card.firstElementChild;
  pointer('pointerdown',card,605,405);pointer('pointerup',card,605,405);
  assert.notEqual(card.firstElementChild,backImage,'flipping swaps image elements to avoid stale artwork');
  assert.match(card.firstElementChild.src,/cards\//,'flip starts immediately');
  await sleep(350);
  assert.match(card.firstElementChild.src,/cards\//,'flip face up');
  pointer('pointerdown',card,605,405);pointer('pointerup',card,605,405);
  pointer('pointerdown',card,605,405);pointer('pointerup',card,605,405);
  assert.equal(get('inspection').hidden,false,'double tap opens inspection');
  assert.equal(get('viewport').inert,true,'inspection blocks table input');
  get('inspection').emit('wheel',{deltaY:-200,preventDefault(){}});
  assert.match(get('inspectCard').style.transform,/scale\(0\.6/,'wheel zooms inspection');
  const inspectEvent={target:get('inspectCard'),pointerId:3,button:1,clientX:600,clientY:400,preventDefault(){}};
  get('inspection').emit('pointerdown',inspectEvent);
  get('inspection').emit('pointermove',{...inspectEvent,clientX:640,clientY:370});
  assert.match(get('inspectCard').style.transform,/translate\(40px,-30px\)/,'zoomed inspection pans');
  get('inspection').emit('pointerup',inspectEvent);
  const rotateEvent={...inspectEvent,button:0};
  get('inspection').emit('pointerdown',rotateEvent);
  get('inspection').emit('pointermove',{...rotateEvent,clientX:630,clientY:420});
  assert.match(get('inspectCard').style.transform,/rotateY\(25.5deg\)/,'left drag rotates');
  get('inspection').emit('pointerup',rotateEvent);
  await sleep(1300);
  assert.match(get('inspectCard').style.transform,/translate\(0px,0px\) scale\(0\.5\)/,'idle recenters and resets zoom');
  assert.equal(get('inspectCard').style.width,'200%','inspection retains a high-detail backing layout');
  documentEvents.keydown.forEach(f=>f({key:'Escape'}));
  assert.equal(get('inspection').hidden,true,'escape closes inspection');
  get('shuffle').onclick();
  assert.equal(get('cards').children.length,0,'shuffle returns cards');
  pointer('pointerdown',get('deck'),600,400);pointer('pointerup',get('deck'),600,400);
  card=get('cards').children[0];
  pointer('pointerdown',card,605,405);
  pointer('pointermove',card,705,455);pointer('pointerup',card,705,455);
  await sleep(300);
  const key=new URL(href).searchParams.get('key');
  assert.ok(key,'share state saved');
  const state=JSON.parse(Buffer.from(key,'base64url').toString());
  assert.equal(state[2][0],'rw','deck type saved');
  assert.equal(typeof state[2][1],'number','shuffle seed replaces full deck');
  assert.equal(state[3].length,1,'only placed items are saved');
  assert.equal(state[3][0][1],284,'dragged center x saved without waiting');
  assert.equal(state[3][0][2],50,'dragged center y saved without waiting');
  pointer('pointerdown',get('viewport'),1000,650);pointer('pointerup',get('viewport'),1000,650);
  pointer('pointerdown',get('deck'),600,400);pointer('pointerup',get('deck'),600,400);
  const dealt=get('cards').children[1];
  assert.equal(dealt.style.left,'326px','card center aligns with last table click');
  assert.equal(dealt.style.top,'122.5px','deck click does not change placement');
  pointer('pointerdown',get('viewport'),800,300);pointer('pointerup',get('viewport'),800,300);
  pointer('pointerdown',get('viewport'),800,300);pointer('pointerup',get('viewport'),800,300);
  assert.equal(get('markerMenu').hidden,false,'double click opens marker menu');
  get('markerOptions').children[1].onclick();
  const marker=get('markers').children[0];
  assert.ok(marker,'marker created');
  pointer('pointerdown',marker,800,300);pointer('pointermove',marker,850,320);pointer('pointerup',marker,850,320);
  await sleep(300);
  const withMarker=JSON.parse(Buffer.from(new URL(href).searchParams.get('key'),'base64url').toString());
  const savedUrl=href;
  assert.deepEqual(withMarker[3].find(item=>item[0]==='n1'),['n1',250,-80,0],'marker position saved in URL');
  pointer('pointerdown',marker,850,320);pointer('pointerup',marker,850,320);
  pointer('pointerdown',marker,850,320);pointer('pointerup',marker,850,320);
  await sleep(300);
  const removed=JSON.parse(Buffer.from(new URL(href).searchParams.get('key'),'base64url').toString());
  assert.equal(removed[3].filter(item=>typeof item[0]==='string').length,0,'removed marker is absent from URL');
  href=savedUrl;elements.clear();
  vm.runInContext(fs.readFileSync('app.js','utf8'),ctx);
  assert.equal(get('cards').children.length,2,'ordered cards restored');
  assert.equal(get('markers').children.length,1,'marker restored');
  get('clearMarkers').onclick();await sleep(300);
  const cleared=JSON.parse(Buffer.from(new URL(href).searchParams.get('key'),'base64url').toString());
  assert.equal(cleared[3].filter(item=>typeof item[0]==='string').length,0,'clear all removes saved markers');
  assert.equal(cleared[3].filter(item=>typeof item[0]==='number').length,2,'clear all preserves cards');
  pointer('pointerdown',get('viewport'),1100,700);pointer('pointerup',get('viewport'),1100,700);
  pointer('pointerdown',get('deck'),600,400);pointer('pointerup',get('deck'),600,400);
  pointer('pointerdown',get('deck'),600,400);pointer('pointerup',get('deck'),600,400);
  const lastTwo=get('cards').children.slice(-2);
  assert.equal(parseFloat(lastTwo[1].style.left)-parseFloat(lastTwo[0].style.left),36,'stack offset is 1.5 times the original');
  const exportState=JSON.parse(Buffer.from(new URL(savedUrl).searchParams.get('key'),'base64url').toString());
  const cardId=exportState[3].find(item=>typeof item[0]==='number')[0];
  exportState[3]=[[cardId,1500,1200,1]];
  const exportUrl=new URL(savedUrl);exportUrl.searchParams.set('key',Buffer.from(JSON.stringify(exportState)).toString('base64url'));
  href=String(exportUrl);elements.clear();
  const source=fs.readFileSync('app.js','utf8').replace('  if(!restore())','  window.testExportLayout=exportLayout;\n  if(!restore())');
  vm.runInContext(source,ctx);
  const layout=ctx.window.testExportLayout();
  assert.equal(layout.includeDeck,false,'distant deck omitted from export');
  assert.ok(layout.minX>1000&&layout.maxX<2000,'export bounds follow placed cards');
  get('chooseArt').onclick();
  assert.equal(get('artPicker').hidden,false,'art picker opens');
  get('artOptions').children[1].onclick();await sleep(300);
  const artState=JSON.parse(Buffer.from(new URL(href).searchParams.get('key'),'base64url').toString());
  assert.equal(artState[4],'gothic','art choice saved separately from deck type');
  assert.equal(get('world').style['--cw'],'170px','gothic cards retain their original 2:3 ratio');
  assert.equal(get('inspection').style['--card-ratio'],'170/255','inspection uses the same ratio');
  assert.match(get('deckBack').src,/哥特手繪羊皮/,'deck back changes');
  assert.match(get('cards').children[0].firstElementChild.src,/哥特手繪羊皮/,'placed face changes');
  const artUrl=href;elements.clear();href=artUrl;
  vm.runInContext(fs.readFileSync('app.js','utf8'),ctx);
  assert.match(get('deckBack').src,/哥特手繪羊皮/,'art choice restored from URL');
  assert.equal(get('world').style['--cw'],'170px','restored art restores card width');
  get('chooseArt').onclick();get('artOptions').children[2].onclick();await sleep(300);
  const blackState=JSON.parse(Buffer.from(new URL(href).searchParams.get('key'),'base64url').toString());
  assert.equal(blackState[4],'gothic');assert.equal(blackState[5],'black','black back saved separately');
  assert.match(get('deckBack').src,/79_卡背黑/,'black back applied');
  elements.clear();vm.runInContext(fs.readFileSync('app.js','utf8'),ctx);
  assert.match(get('deckBack').src,/79_卡背黑/,'black back restored');
  get('viewport').emit('wheel',{deltaY:-200,clientX:600,clientY:400,preventDefault(){}});
  await sleep(250);
  assert.equal(get('world').style['--scene-scale'],1.5,'table and deck detail update after zoom settles');
  await sleep(300);
  const beforePhysics=href;
  assert.equal(get('realisticPhysics').getAttribute('aria-checked'),'false','physics defaults off');
  get('realisticPhysics').onclick();
  assert.equal(get('realisticPhysics').getAttribute('aria-checked'),'true','physics can be enabled');
  get('viewport').emit('pointermove',{clientX:900,clientY:600});
  await sleep(300);
  assert.equal(href,beforePhysics,'physics preference is absent from the share URL');
  elements.clear();vm.runInContext(fs.readFileSync('app.js','utf8'),ctx);
  assert.equal(get('realisticPhysics').getAttribute('aria-checked'),'false','physics resets on reload');
  console.log('Interaction checks passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
