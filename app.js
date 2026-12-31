(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const viewport=$('viewport'), world=$('world'), cardRoot=$('cards');
  let W=148;
  const H=255, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  // This rendering preference is deliberately local to the current page session.
  let realistic=false,lightFrame,lightPoint;
  $('realisticPhysics').setAttribute('aria-checked','false');
  function paintTableLight() {
    lightFrame=undefined;
    if(!realistic||!lightPoint)return;
    const x=clamp(lightPoint.x/innerWidth,0,1),y=clamp(lightPoint.y/innerHeight,0,1);
    world.style.setProperty('--light-x',(15+x*70)+'%');
    world.style.setProperty('--light-y',(12+y*65)+'%');
    world.style.setProperty('--shadow-x',((.5-x)*5)+'px');
    world.style.setProperty('--shadow-y',(3+(.5-y)*3)+'px');
  }
  function tableLight(e) {
    if(!realistic)return;
    lightPoint={x:e.clientX,y:e.clientY};
    if(lightFrame===undefined){
      if(window.requestAnimationFrame)lightFrame=window.requestAnimationFrame(paintTableLight);
      else paintTableLight();
    }
  }
  $('realisticPhysics').onclick=()=>{
    realistic=!realistic;
    $('realisticPhysics').setAttribute('aria-checked',String(realistic));
    world.classList.toggle('realistic',realistic);
    $('inspection').classList.toggle('realistic',realistic);
    if(realistic){lightPoint={x:innerWidth*.3,y:innerHeight*.25};paintTableLight();}
    else {
      if(lightFrame!==undefined&&window.cancelAnimationFrame)window.cancelAnimationFrame(lightFrame);
      lightFrame=undefined;lightPoint=null;
    }
  };
  viewport.addEventListener('pointermove',tableLight,{passive:true});
  viewport.addEventListener('pointerdown',tableLight,{passive:true});
  const catalog=window.TAROT_CARDS;
  const artLibrary=window.TAROT_ART;
  let artId='classic',backId='standard',artOpen=false;
  function applyCardSize(preserveCenters=false) {
    const width=Math.round(H*(artLibrary[artId].ratio||148/255));
    if(preserveCenters&&width!==W)cards.forEach(c=>{c.x+=(W-width)/2;});
    W=width;
    world.style.setProperty('--cw',W+'px');
    $('inspection').style.setProperty('--card-ratio',W+'/'+H);
  }
  const faceSrc=id=>artLibrary[artId].faces[id];
  const backSrc=()=>artLibrary[artId].backs?.[backId]||artLibrary[artId].back;
  const images=window.TAROT_IMAGES;
  let deck=[], deckSeed=null, cards=[], nextZ=3, camera={x:0,y:0,zoom:1};
  let sceneScale=1,sceneScaleTimer;
  function detailScale(zoom){return clamp(Math.ceil(zoom*2)/2,1,3.5);}
  function applySceneScale() {
    clearTimeout(sceneScaleTimer);
    const next=detailScale(camera.zoom);
    if(next===sceneScale)return;
    sceneScale=next;world.style.setProperty('--scene-scale',sceneScale);
    cameraPaint();
  }
  function deferSceneScale() {
    clearTimeout(sceneScaleTimer);sceneScaleTimer=setTimeout(()=>{applySceneScale();images.refresh();},200);
  }
  const defaultPlace=()=>({x:W+36,y:0});
  let lastPlace=defaultPlace();
  const markers=new Map(),markerChoices={card:['1','2','3','4','5','6'],group:['I','II','III','IV','V','VI']};
  let markerSerial=0,markerAnchor=null,surfaceTap=null;
  let menuOpen=false, toastTimer, saveTimer, clickTimer, pendingClick=null;
  function makeDeck(seed) {
    const a=catalog.map((_,i)=>i);
    let s=seed>>>0;
    function random(){s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;}
    for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}
    return a;
  }
  function shuffled(){deckSeed=Math.floor(Math.random()*4294967296)>>>0;return makeDeck(deckSeed);}
  function toast(message) {
    $('toast').textContent=message; $('toast').classList.add('show');
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2200);
  }
  function cameraPaint() {
    const x=innerWidth/2-camera.x*camera.zoom, y=innerHeight/2-camera.y*camera.zoom;
    world.style.transform='translate('+x+'px,'+y+'px) scale('+(camera.zoom/sceneScale)+')';
    viewport.style.backgroundPosition=x+'px '+y+'px';
    viewport.style.setProperty('--star-x',x+'px');
    viewport.style.setProperty('--star-y',y+'px');
    viewport.style.setProperty('--star-size',640*camera.zoom+'px');
  }
  function point(x,y) {
    return {x:(x-innerWidth/2)/camera.zoom+camera.x,y:(y-innerHeight/2)/camera.zoom+camera.y};
  }
  function zoomAt(x,y,zoom) {
    const p=point(x,y);
    camera.zoom=clamp(zoom,.25,3.5);
    camera.x=p.x-(x-innerWidth/2)/camera.zoom;
    camera.y=p.y-(y-innerHeight/2)/camera.zoom;
    cameraPaint();deferSceneScale();
  }
  let centerRun=0;
  function centerView() {
    const run=++centerRun,fromX=camera.x,fromY=camera.y;
    if(!window.requestAnimationFrame||matchMedia('(prefers-reduced-motion: reduce)').matches||
      (fromX===0&&fromY===0)){
      camera.x=0;camera.y=0;cameraPaint();saveSoon();return;
    }
    let start;
    function frame(time) {
      if(run!==centerRun)return;
      if(start===undefined)start=time;
      const t=clamp((time-start)/480,0,1),ease=1-Math.pow(1-t,3);
      camera.x=fromX*(1-ease);camera.y=fromY*(1-ease);cameraPaint();
      if(t<1)window.requestAnimationFrame(frame);
      else saveSoon();
    }
    window.requestAnimationFrame(frame);
  }
  function addMist(el,phase) {
    (el._motes||[]).forEach(m=>m.remove());
    el._motes=[];
    for(let i=0;i<28;i++){
      const mote=document.createElement('span');mote.className='mist-mote';
      const a=i*Math.PI*2/28+Math.random()*.2,r=22+Math.random()*36,turn=.55+Math.random()*.6;
      mote.style.setProperty('--dx',Math.cos(a)*r+'px');
      mote.style.setProperty('--dy',Math.sin(a)*r+'px');
      mote.style.setProperty('--mx',Math.cos(a+turn)*r*.42+'px');
      mote.style.setProperty('--my',Math.sin(a+turn)*r*.42+'px');
      mote.style.setProperty('--size',(9+Math.random()*21)+'px');
      mote.style.setProperty('--alpha',(.35+Math.random()*.45).toFixed(2));
      mote.style.setProperty('--delay',Math.random()*120+'ms');
      mote.style.setProperty('--mist-rgb',i%3===0?'211 174 243':'235 199 137');
      el.append(mote);el._motes.push(mote);
    }
    el.classList.add(phase);
    if(phase==='appearing'){
      const motes=el._motes;
      setTimeout(()=>{
        if(el._motes!==motes)return;
        motes.forEach(m=>m.remove());el._motes=[];el.classList.remove('appearing');
      },950);
    }
  }
  const glyphContext=document.createElement('canvas').getContext('2d');
  function glyphOffset(ctx,label,size) {
    ctx.font='600 '+size+'px Georgia, serif';ctx.textAlign='center';ctx.textBaseline='alphabetic';
    const m=ctx.measureText?.(label);
    if(!m||![m.actualBoundingBoxLeft,m.actualBoundingBoxRight,m.actualBoundingBoxAscent,m.actualBoundingBoxDescent].every(Number.isFinite))
      return {x:0,y:size*.34};
    return {x:(m.actualBoundingBoxLeft-m.actualBoundingBoxRight)/2,
      y:(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2};
  }
  function makeGlyph(label,type,frame=false) {
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 48 48');svg.setAttribute('aria-hidden','true');
    if(frame){
      const shape=(inset,fill,stroke,width)=>{
        const el=document.createElementNS(ns,type==='group'?'rect':'circle');
        if(type==='group'){
          el.setAttribute('x',String(inset));el.setAttribute('y',String(inset));
          el.setAttribute('width',String(48-2*inset));el.setAttribute('height',String(48-2*inset));
          el.setAttribute('rx',String(Math.max(2,9-inset*.3)));
        }else{
          el.setAttribute('cx','24');el.setAttribute('cy','24');el.setAttribute('r',String(24-inset));
        }
        el.setAttribute('fill',fill);el.setAttribute('stroke',stroke);el.setAttribute('stroke-width',String(width));svg.append(el);
      };
      shape(1,type==='group'?'url(#markerFill)':'url(#numberFill)','#d6b476',1.5);
      shape(4,'none','#30213e',2);shape(6,'none','#a18555',.8);
    }
    const text=document.createElementNS(ns,'text');
    const size=type==='group'?20:24,offset=glyphOffset(glyphContext,label,size);
    text.setAttribute('x',String(24+offset.x));text.setAttribute('y',String(24+offset.y));
    text.setAttribute('text-anchor','middle');text.setAttribute('dominant-baseline','alphabetic');
    text.setAttribute('font-family','Georgia, serif');text.setAttribute('font-weight','600');
    text.setAttribute('font-size',String(size));text.setAttribute('fill','currentColor');
    text.textContent=label;svg.append(text);return svg;
  }
  function addMarker(type,label,x,y,animate=true,z=nextZ++) {
    if(!Object.hasOwn(markerChoices,type)||!markerChoices[type].includes(label)||!Number.isFinite(x)||!Number.isFinite(y))return;
    const id=++markerSerial,el=document.createElement('div');
    el.className='table-marker '+type;el.dataset.marker=id;
    el.setAttribute('aria-label',(type==='group'?'牌組 ':'牌序 ')+label);
    const symbol=document.createElement('span');symbol.className='marker-symbol';symbol.append(makeGlyph(label,type,true));el.append(symbol);
    el.style.left=x+'px';el.style.top=y+'px';el.style.zIndex=z;
    const marker={id,type,label,x,y,z,el};markers.set(id,marker);$('markers').append(el);
    if(animate)addMist(el,'appearing');
    return marker;
  }
  function removeMarker(id,save=true) {
    const m=markers.get(id);if(!m)return;
    markers.delete(id);m.el.classList.remove('appearing');addMist(m.el,'dissolving');
    setTimeout(()=>m.el.remove(),950);if(save)saveSoon();
  }
  $('clearMarkers').onclick=()=>{
    const ids=[...markers.keys()];ids.forEach(id=>removeMarker(id,false));
    setMenu(false);if(ids.length)saveSoon();
  };
  function closeMarkerMenu() {$('markerMenu').hidden=true;markerAnchor=null;}
  function openMarkerMenu(x,y) {
    clearClick();markerAnchor=point(x,y);
    const menu=$('markerMenu');menu.hidden=false;
    const width=242,height=menu.offsetHeight||174,left=clamp(x-width/2,8,Math.max(8,innerWidth-width-8));
    const below=y<height+18,top=below?Math.min(y+14,Math.max(8,innerHeight-height-8)):y-height-14;
    menu.style.left=left+'px';menu.style.top=Math.max(8,top)+'px';
    menu.style.setProperty('--bubble-tip',clamp(x-left,14,width-14)+'px');
    menu.classList.toggle('below',below);
  }
  for(const [type,labels] of Object.entries(markerChoices)){
    const title=document.createElement('div');title.className='marker-option-title';
    title.textContent=type==='card'?'牌序':'牌組';$('markerOptions').append(title);
    for(const label of labels){
      const b=document.createElement('button');b.className=type;b.append(makeGlyph(label,type));
      b.setAttribute('aria-label',(type==='card'?'牌序 ':'牌組 ')+label);
      b.onclick=()=>{
        if(!markerAnchor)return;
        addMarker(type,label,markerAnchor.x,markerAnchor.y);closeMarkerMenu();saveSoon();
      };
      $('markerOptions').append(b);
    }
  }
  function cardPlaceholder(c) {
    const title=c.up?catalog[c.id].name:'ONEE TAROT';
    const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 148 255">'+
      '<rect width="148" height="255" rx="9" fill="#261b36"/>'+
      '<g fill="none" stroke="#b9945d" opacity=".7"><rect x="7" y="7" width="134" height="241" rx="6"/>'+
      '<circle cx="74" cy="108" r="28"/><path d="M74 76l5 27 27 5-27 5-5 27-5-27-27-5 27-5Z"/></g>'+
      '<text x="74" y="172" text-anchor="middle" fill="#ddbd7e" font-family="serif" font-size="15">'+title+'</text></svg>';
    return 'data:image/svg+xml,'+encodeURIComponent(svg);
  }
  function paintCard(el,c) {
    el.style.left=c.x+'px';el.style.top=c.y+'px';el.style.zIndex=c.z;
    el.classList.toggle('reversed',c.up&&c.rev);
    const src=c.up?faceSrc(c.id):backSrc();
    if(el._artSource!==src){
      const previous=el.firstElementChild;
      if(previous)images.pause(previous);
      const img=document.createElement('img');img.alt='';img.draggable=false;
      img.src=cardPlaceholder(c);
      images.bind(img,src,5,true);
      el.replaceChildren(img);el._artSource=src;
    }
    el.setAttribute('aria-label',c.up?catalog[c.id].name+(c.rev?'，逆位':''):'未翻開牌卡');
  }
  function appendCard(c,i) {
      const el=document.createElement('div');
      el.className='table-card';el.dataset.card=i;el.tabIndex=0;el.setAttribute('role','button');
      const img=document.createElement('img');img.alt='';img.draggable=false;el.append(img);
      paintCard(el,c);cardRoot.append(el);
      el.addEventListener('keydown',e=>{
        if(e.key==='Enter'){e.preventDefault();inspect(i);}
        if(e.key===' '){e.preventDefault();flip(i);}
      });
  }
  function updateDeck() {
    images.plan(cards.map(c=>faceSrc(c.id)),deck.slice(-20).reverse().map(faceSrc),backSrc());
    images.bind($('deckBack'),backSrc());
    $('deck').hidden=deck.length===0;
    $('deckLabel').hidden=deck.length===0;
    $('remaining').textContent=deck.length+' CARDS';
    const thickness=$('deckThickness');
    thickness.replaceChildren();
    // The visible edges thin one at a time over the final twelve cards.
    const edges=Math.min(11,Math.max(0,deck.length-1));
    const top=11-edges;
    $('deck').style.setProperty('--deck-top','translate('+(top*1.35)+'px,'+(top*1.45)+'px)');
    for(let i=edges;i>=1;i--){
      const edge=document.createElement('div');
      edge.className='deck-layer deck-edge';
      const level=top+i;
      edge.style.transform='translate('+(level*1.35)+'px,'+(level*1.45)+'px) rotate('+(level*.14)+'deg)';
      thickness.append(edge);
    }
  }
  function renderCards() {
    cardRoot.replaceChildren();cards.forEach(appendCard);updateDeck();
  }
  function elementFor(i){return cardRoot.querySelector('[data-card="'+i+'"]');}
  function raise(i) {
    const c=cards[i];if(!c)return;
    c.z=nextZ++;paintCard(elementFor(i),c);
  }
  function settleFlip(i) {
    const el=elementFor(i);
    if(!el||!cards[i])return;
    el._flipToken=null;el._flipAnim?.cancel();
    el._flipAnim=null;el.classList.remove('flipping');paintCard(el,cards[i]);
    el.firstElementChild.style.visibility='';
  }
  function flip(i) {
    if(!cards[i])return;
    settleFlip(i);
    const el=elementFor(i),card=cards[i],wasUp=card.up;
    card.up=!wasUp;card.z=nextZ++;el.style.zIndex=card.z;saveSoon();
    if(!el?.firstElementChild?.animate||!motionOK()){paintCard(el,card);return;}
    // Animate the image independently of the deal animation on the card.
    // Each half keeps its own orientation, including reversed faces.
    const img=el.firstElementChild,token={};el._flipToken=token;el.classList.add('flipping');
    const pose=(angle,up)=>'perspective(900px) rotateY('+angle+'deg) rotateZ('+(up&&card.rev?180:0)+'deg)';
    (async()=>{
      const first=img.animate([{transform:pose(0,wasUp)},{transform:pose(90,wasUp)}],
        {duration:180,easing:'ease-in',fill:'forwards'});
      el._flipAnim=first;
      try{await first.finished;}catch{return;}
      if(el._flipToken!==token)return;
      paintCard(el,card);first.cancel();
      const next=el.firstElementChild;
      const second=next.animate([{transform:pose(-90,card.up)},{transform:pose(0,card.up)}],
        {duration:200,easing:'ease-out'});
      el._flipAnim=second;
      try{await second.finished;}catch{return;}
      if(el._flipToken===token){el._flipAnim=null;el._flipToken=null;el.classList.remove('flipping');}
    })();
  }
  function drawAt() {
    if(!deck.length)return;
    const p=lastPlace;
    let x=p.x-W/2,y=p.y-H/2;
    if(cards.some(c=>p.x>=c.x&&p.x<=c.x+W&&p.y>=c.y&&p.y<=c.y+H)){
      x+=36;
      while(cards.some(c=>Math.abs(c.x-x)<18&&Math.abs(c.y-y)<24))x+=36;
    }
    const c={id:deck.pop(),x,y,
      up:false,rev:Math.random()<.3,z:nextZ++};
    cards.push(c);appendCard(c,cards.length-1);updateDeck();saveSoon();
    const el=elementFor(cards.length-1);
    if(el?.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
      const sourceLevel=11-Math.min(11,deck.length);
      el.animate([
        {transform:'translate('+(-W/2+sourceLevel*1.35-c.x)+'px,'+(-H/2+sourceLevel*1.45-c.y)+'px) rotate(-8deg) scale(.92)',opacity:.65},
        {transform:'translate(0,0) rotate(0deg) scale(1)',opacity:1}],
        {duration:480,easing:'cubic-bezier(.18,.8,.25,1)'});
    }
  }
  function setMenu(open) {
    menuOpen=open;$('menu').hidden=!open;
    $('toggleMenu').setAttribute('aria-expanded',String(open));
    $('toggleMenu').setAttribute('aria-label',open?'收攏牌桌工具':'展開牌桌工具');
  }
  $('toggleMenu').onclick=()=>setMenu(!menuOpen);
  function closeArtPicker() {
    artOpen=false;$('artPicker').hidden=true;viewport.inert=false;
    document.querySelector('.floating').inert=false;$('toggleMenu').focus();
  }
  function selectArt(id,back='standard') {
    if(!Object.hasOwn(artLibrary,id))return;
    artId=id;backId=back==='standard'||Object.hasOwn(artLibrary[id].backs||{},back)?back:'standard';
    applyCardSize(true);
    cards.forEach((c,i)=>settleFlip(i));
    updateDeck();saveSoon();closeArtPicker();
  }
  function openArtPicker() {
    setMenu(false);closeMarkerMenu();artOpen=true;
    const options=$('artOptions');options.replaceChildren();
    for(const [id,art] of Object.entries(artLibrary))for(const [back,backSrc] of Object.entries({standard:art.back,...art.backs})){
      const button=document.createElement('button');button.className='art-option';
      button.setAttribute('aria-pressed',String(id===artId&&back===backId));
      const preview=document.createElement('span');preview.className='art-preview';
      preview.style.aspectRatio=String(art.ratio||148/255);
      const turn=document.createElement('span');turn.className='art-turn';
      for(const src of [art.faces[0],backSrc]){
        const img=document.createElement('img');img.alt='';img.draggable=false;images.bind(img,src,1);turn.append(img);
      }
      preview.append(turn);
      const label=document.createElement('span');label.textContent=art.name+(back==='black'?' · 黑卡背':'');
      button.append(preview,label);button.onclick=()=>selectArt(id,back);options.append(button);
    }
    $('artPicker').hidden=false;viewport.inert=true;document.querySelector('.floating').inert=true;
    $('closeArt').focus();
  }
  $('chooseArt').onclick=openArtPicker;
  $('closeArt').onclick=closeArtPicker;
  $('artPicker').addEventListener('click',e=>{if(e.target===$('artPicker'))closeArtPicker();});
  $('center').onclick=()=>{setMenu(false);centerView();};
  let shuffling=false;
  const motionOK=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches;
  async function finishAnimation(animation) {
    try{await animation.finished;}catch{/* An interrupted animation can be safely discarded. */}
  }
  $('shuffle').onclick=async()=>{
    if(shuffling)return;
    shuffling=true;clearClick();setMenu(false);
    viewport.inert=true;document.querySelector('.floating').inert=true;
    try{
      const entries=cards.map((c,i)=>({c,el:elementFor(i)}));
      if(motionOK()&&entries.length&&entries[0].el?.animate){
        // Turn visible faces over before any card travels back to the deck.
        await Promise.all(entries.map(async({c,el})=>{
          el._flipToken=null;el._flipAnim?.cancel();paintCard(el,c);
          if(!c.up)return;
          const turn=el.animate([{transform:'perspective(900px) rotateY(0deg)'},
            {transform:'perspective(900px) rotateY(90deg)'}],{duration:170,fill:'forwards',easing:'ease-in'});
          await finishAnimation(turn);
          c.up=false;paintCard(el,c);turn.cancel();
          await finishAnimation(el.animate([{transform:'perspective(900px) rotateY(-90deg)'},
            {transform:'perspective(900px) rotateY(0deg)'}],{duration:190,easing:'ease-out'}));
        }));
        $('deck').hidden=false;
        await Promise.all(entries.sort((a,b)=>a.c.z-b.c.z).map(async({c,el},i)=>{
          el.style.zIndex=nextZ+i;
          const dx=-W/2-c.x,dy=-H/2-c.y;
          await finishAnimation(el.animate([
            {transform:'translate(0,0) rotate(0deg) scale(1)',opacity:1},
            {transform:'translate('+dx+'px,'+dy+'px) rotate('+((i%3)-1)*2+'deg) scale(.98)',opacity:1}],
            {duration:520,delay:Math.min(480,i*30),fill:'forwards',easing:'cubic-bezier(.45,0,.2,1)'}));
        }));
      }
    }finally{
      deck=shuffled();cards=[];nextZ=Math.max(3,...[...markers.values()].map(m=>m.z+1));lastPlace=defaultPlace();renderCards();
      viewport.inert=false;document.querySelector('.floating').inert=false;shuffling=false;
      centerView();saveSoon();
    }
  };
  $('share').onclick=async()=>{
    saveNow();
    try{await navigator.clipboard.writeText(location.href);toast('分享網址已複製');}
    catch{toast('請從網址列複製分享網址');}
    setMenu(false);
  };
  function encode() {
    // Items are stored from bottom to top. Their array order is the stack order.
    const items=[
      ...cards.map(c=>({z:c.z,value:[c.id,Math.round(c.x+W/2),Math.round(c.y+H/2),+c.up+2*(+c.rev)]})),
      ...[...markers.values()].map(m=>({z:m.z,value:[(m.type==='card'?'n':'g')+m.label,Math.round(m.x),Math.round(m.y),0]}))
    ].sort((a,b)=>a.z-b.z).map(o=>o.value);
    const data=[+camera.zoom.toFixed(3),[Math.round(camera.x),Math.round(camera.y)],
      ['rw',deckSeed===null?deck:deckSeed],items,artId];
    if(backId!=='standard')data.push(backId);
    return btoa(JSON.stringify(data)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  }
  function saveNow() {
    clearTimeout(saveTimer);
    try{
      const url=new URL(location.href);url.searchParams.set('key',encode());
      history.replaceState(null,'',url);
    }catch{ /* Some file viewers do not allow address changes. */ }
  }
  function saveSoon(){clearTimeout(saveTimer);saveTimer=setTimeout(saveNow,250);}
  function restore() {
    try{
      const key=new URL(location.href).searchParams.get('key');if(!key)return false;
      const raw=key.replace(/-/g,'+').replace(/_/g,'/');
      const data=JSON.parse(atob(raw));
      if(Array.isArray(data)&&Array.isArray(data[2])&&data[2][0]==='rw')return restoreOrdered(data);
      const [version,d,cs,cam,place,savedMarkers]=data;
      if(version!==1||!Array.isArray(d)||!Array.isArray(cs)||!Array.isArray(cam))return false;
      const ids=[...d,...cs.map(c=>c[0])];
      if(ids.length!==78||new Set(ids).size!==78||ids.some(i=>!Number.isInteger(i)||i<0||i>=78))return false;
      if(cs.some(c=>!Array.isArray(c)||c.length!==6||![c[1],c[2],c[5]].every(Number.isFinite)))return false;
      deck=d;deckSeed=null;cards=cs.map(c=>({id:c[0],x:c[1],y:c[2],up:!!c[3],rev:!!c[4],z:Math.max(3,Math.floor(c[5]))}));
      nextZ=Math.max(3,...cards.map(c=>c.z+1));
      if(cam.length===3&&cam.every(Number.isFinite))camera={x:cam[0],y:cam[1],zoom:clamp(cam[2],.25,3.5)};
      if(Array.isArray(place)&&place.length===2&&place.every(Number.isFinite))lastPlace={x:place[0],y:place[1]};
      if(Array.isArray(savedMarkers))savedMarkers.forEach(m=>{
        if(Array.isArray(m)&&m.length===4)addMarker(m[0],m[1],m[2],m[3],false);
      });
      return true;
    }catch{return false;}
  }
  function restoreOrdered(data) {
    const [zoom,cam,descriptor,items,savedArt,savedBack]=data;
    if(!Number.isFinite(zoom)||!Array.isArray(cam)||cam.length!==2||!cam.every(Number.isFinite)||
      !Array.isArray(items)||!Array.isArray(descriptor))return false;
    const order=descriptor[1];
    const seeded=Number.isInteger(order)&&order>=0&&order<=4294967295;
    if(!seeded&&(!Array.isArray(order)||order.some(id=>!Number.isInteger(id)||id<0||id>=78)))return false;
    const placed=new Set(),parsed=[];
    for(const item of items){
      if(!Array.isArray(item)||item.length!==4||!Number.isFinite(item[1])||!Number.isFinite(item[2])||
        !Number.isInteger(item[3])||item[3]<0||item[3]>3)return false;
      const [id,x,y,state]=item;
      if(Number.isInteger(id)&&id>=0&&id<78){
        if(placed.has(id))return false;
        placed.add(id);parsed.push({id,x,y,state});
      }else if(typeof id==='string'){
        const type=id[0]==='n'?'card':id[0]==='g'?'group':null,label=id.slice(1);
        if(!type||!markerChoices[type].includes(label))return false;
        parsed.push({type,label,x,y});
      }else return false;
    }
    const remaining=seeded?makeDeck(order).filter(id=>!placed.has(id)):order;
    if(new Set([...remaining,...placed]).size!==78||remaining.length+placed.size!==78)return false;
    artId=typeof savedArt==='string'&&Object.hasOwn(artLibrary,savedArt)?savedArt:'classic';
    applyCardSize();
    backId=typeof savedBack==='string'&&Object.hasOwn(artLibrary[artId].backs||{},savedBack)?savedBack:'standard';
    deck=remaining;deckSeed=seeded?order:null;cards=[];
    parsed.forEach((item,index)=>{
      const z=index+3;
      if(item.type)addMarker(item.type,item.label,item.x,item.y,false,z);
      else cards.push({id:item.id,x:item.x-W/2,y:item.y-H/2,up:!!(item.state&1),rev:!!(item.state&2),z});
    });
    nextZ=parsed.length+3;camera={x:cam[0],y:cam[1],zoom:clamp(zoom,.25,3.5)};
    return true;
  }
  function clearClick(){clearTimeout(clickTimer);pendingClick=null;}
  function cardTap(i,x,y) {
    const now=Date.now();
    if(pendingClick&&pendingClick.i===i&&now-pendingClick.time<320){
      const previous=pendingClick;clearClick();
      cards[i].up=previous.up;cards[i].z=previous.z;settleFlip(i);saveSoon();
      inspect(i);return;
    }
    clearClick();
    pendingClick={i,time:now,up:cards[i].up,z:cards[i].z};
    flip(i);
    clickTimer=setTimeout(()=>{pendingClick=null;},320);
  }
  const pointers=new Map();
  let gesture=null, pinch=null;
  function pinchInfo(map) {
    const [a,b]=[...map.values()];
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,dist:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
  }
  viewport.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    closeMarkerMenu();
    centerRun++;
    e.preventDefault();
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    viewport.setPointerCapture(e.pointerId);
    if(pointers.size===2){
      clearClick();surfaceTap=null;
      if(gesture?.moved&&gesture.type==='card'){
        elementFor(gesture.i)?.classList.remove('held');raise(gesture.i);saveSoon();
      }
      gesture=null;pinch=pinchInfo(pointers);return;
    }
    if(pointers.size!==1)return;
    const cardEl=e.target.closest('.table-card');
    const markerEl=e.target.closest('.table-marker');
    const marker=markerEl?markers.get(Number(markerEl.dataset.marker)):null;
    const i=cardEl?Number(cardEl.dataset.card):-1;
    const type=marker?'marker':cardEl?'card':e.target.closest('#deck')?'deck':'table';
    const p=point(e.clientX,e.clientY);
    gesture={id:e.pointerId,type,i,x:e.clientX,y:e.clientY,cx:camera.x,cy:camera.y,
      marker,ox:marker?marker.x:i>=0?cards[i].x:0,oy:marker?marker.y:i>=0?cards[i].y:0,moved:false,p};
  });
  viewport.addEventListener('pointermove',e=>{
    if(!pointers.has(e.pointerId))return;
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pinch&&pointers.size>=2){
      const n=pinchInfo(pointers);
      zoomAt(pinch.x,pinch.y,camera.zoom*n.dist/pinch.dist);
      camera.x-=(n.x-pinch.x)/camera.zoom;camera.y-=(n.y-pinch.y)/camera.zoom;
      pinch=n;cameraPaint();return;
    }
    if(!gesture||gesture.id!==e.pointerId)return;
    const g=gesture,dx=e.clientX-g.x,dy=e.clientY-g.y;
    if(!g.moved){
      if(Math.hypot(dx,dy)<4)return;
      g.moved=true;clearClick();surfaceTap=null;
      if(g.type==='card'){settleFlip(g.i);raise(g.i);elementFor(g.i).classList.add('held');}
      if(g.type==='marker'){g.marker.z=nextZ++;g.marker.el.style.zIndex=g.marker.z;}
    }
    if(g.type==='marker'){
      const m=g.marker;m.x=g.ox+dx/camera.zoom;m.y=g.oy+dy/camera.zoom;
      m.el.style.left=m.x+'px';m.el.style.top=m.y+'px';
    } else if(g.type==='card'){
      const c=cards[g.i];c.x=g.ox+dx/camera.zoom;c.y=g.oy+dy/camera.zoom;
      paintCard(elementFor(g.i),c);
    } else if(g.type==='table'){
      camera.x=g.cx-dx/camera.zoom;camera.y=g.cy-dy/camera.zoom;cameraPaint();
    }
  });
  function pointerEnd(e) {
    if(!pointers.has(e.pointerId))return;
    pointers.delete(e.pointerId);
    if(pinch){if(pointers.size<2){pinch=null;gesture=null;saveSoon();}return;}
    const g=gesture;if(!g||g.id!==e.pointerId)return;
    gesture=null;
    if(g.moved){
      if(g.type==='card'){elementFor(g.i)?.classList.remove('held');raise(g.i);}
      if(g.type!=='deck'&&e.type!=='pointercancel')lastPlace=point(e.clientX,e.clientY);
      saveSoon();return;
    }
    if(e.type==='pointercancel')return;
    if(g.type==='marker'||g.type==='table'){
      const now=Date.now(),id=g.type==='marker'?g.marker.id:0;
      if(surfaceTap&&surfaceTap.type===g.type&&surfaceTap.id===id&&now-surfaceTap.time<320&&
        Math.hypot(e.clientX-surfaceTap.x,e.clientY-surfaceTap.y)<20){
        surfaceTap=null;clearClick();
        if(g.type==='marker')removeMarker(id);else openMarkerMenu(e.clientX,e.clientY);
        return;
      }
      surfaceTap={type:g.type,id,time:now,x:e.clientX,y:e.clientY};
      if(g.type==='marker')return;
    }else surfaceTap=null;
    if(g.type==='deck')drawAt();
    else {
      lastPlace=point(e.clientX,e.clientY);saveSoon();
      if(g.type==='card')cardTap(g.i,e.clientX,e.clientY);
      else {clearClick();if(menuOpen)setMenu(false);}
    }
  }
  viewport.addEventListener('pointerup',pointerEnd);
  viewport.addEventListener('pointercancel',pointerEnd);
  viewport.addEventListener('wheel',e=>{
    e.preventDefault();clearClick();closeMarkerMenu();surfaceTap=null;centerRun++;
    zoomAt(e.clientX,e.clientY,camera.zoom*Math.exp(-e.deltaY*.0015));saveSoon();
  },{passive:false});
  $('deck').addEventListener('keydown',e=>{
    if(e.key==='Enter'||e.key===' '){e.preventDefault();drawAt();}
  });
  const inspectDetail=zoom=>clamp(Math.ceil(zoom*2)/2,2,3.5);
  let inspectionId=-1, rx=0, ry=0, inspectZoom=1, inspectRaster=2, inspectRasterTimer, panX=0, panY=0, idleTimer, returnFrame, inspectTapTime=0;
  const inspectPointers=new Map();
  function inspect(i) {
    if(!cards[i])return;
    clearClick();settleFlip(i);setMenu(false);inspectionId=i;rx=0;ry=0;inspectZoom=1;panX=0;panY=0;inspectTapTime=0;
    setInspectRaster(2);
    const c=cards[i], front=c.up?faceSrc(c.id):backSrc(), rear=c.up?backSrc():faceSrc(c.id);
    const makeFace=(src,back,rev)=>{
      const face=document.createElement('div');face.className='inspect-face'+(back?' back':'');
      const img=document.createElement('img');img.alt='';img.draggable=false;
      if(rev)img.className='reversed';face.append(img);return face;
    };
    const frontFace=makeFace(front,false,c.up&&c.rev),rearFace=makeFace(rear,true,!c.up&&c.rev);
    const inspectCard=$('inspectCard');
    inspectCard.replaceChildren(frontFace,rearFace);
    inspectCard._faces=[{img:frontFace.firstElementChild,src:front},{img:rearFace.firstElementChild,src:rear}];
    $('inspection').hidden=false;
    viewport.inert=true;document.querySelector('.floating').inert=true;
    $('inspection').setAttribute('aria-label',c.up?catalog[c.id].name+' 檢視':'牌背檢視');
    $('inspectCard').style.transition='none';inspectPaint();
    if(inspection.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
      inspection.animate([{opacity:0},{opacity:1}],{duration:230,easing:'ease-out'});
      $('inspectStage').animate([{transform:'translateY(16px) scale(.86)'},{transform:'translateY(0) scale(1)'}],
        {duration:340,easing:'cubic-bezier(.18,.8,.25,1)'});
    }
    $('inspection').focus();
  }
  function inspectPaint() {
    const el=$('inspectCard');
    const back=Math.cos(rx*Math.PI/180)*Math.cos(ry*Math.PI/180)<0;
    el.classList.toggle('show-back',back);
    if(el._faces){
      const visible=el._faces[back?1:0],hidden=el._faces[back?0:1];
      images.pause(hidden.img);images.bind(visible.img,visible.src);
    }
    if(realistic){
      const sx=Math.sin(ry*Math.PI/90),sy=Math.sin(rx*Math.PI/90);
      el.style.setProperty('--inspect-light-x',(50+sx*48)+'%');
      el.style.setProperty('--inspect-light-y',(50-sy*48)+'%');
      el.style.setProperty('--inspect-shadow-x',(-sx*10)+'px');
      el.style.setProperty('--inspect-shadow-y',(15+sy*6)+'px');
      el.style.setProperty('--inspect-gloss',(.12+Math.min(1,Math.abs(sx)+Math.abs(sy))*.22).toFixed(3));
    }
    el.style.transform='translate('+panX+'px,'+panY+'px) scale('+(inspectZoom/inspectRaster)+') rotateX('+rx+'deg) rotateY('+ry+'deg)';
  }
  function setInspectRaster(scale) {
    clearTimeout(inspectRasterTimer);inspectRaster=scale;
    const el=$('inspectCard'),size=scale*100,offset=(1-scale)*50;
    el.style.width=size+'%';el.style.height=size+'%';el.style.left=offset+'%';el.style.top=offset+'%';
  }
  function inspectZoomAt(x,y,zoom) {
    const rect=$('inspectStage').getBoundingClientRect?.();
    const cx=rect?rect.left+rect.width/2:innerWidth/2;
    const cy=rect?rect.top+rect.height/2:innerHeight/2;
    const next=clamp(zoom,.5,3.5),ratio=next/inspectZoom;
    panX=x-cx-(x-cx-panX)*ratio;
    panY=y-cy-(y-cy-panY)*ratio;
    inspectZoom=next;
    clearTimeout(inspectRasterTimer);
    inspectRasterTimer=setTimeout(()=>{
      if(inspectionId<0)return;
      setInspectRaster(inspectDetail(inspectZoom));inspectPaint();images.refresh();
    },200);
  }
  function stopInspectReturn() {
    clearTimeout(idleTimer);
    if(returnFrame!==undefined&&window.cancelAnimationFrame)window.cancelAnimationFrame(returnFrame);
    returnFrame=undefined;
  }
  function returnIdle() {
    stopInspectReturn();
    idleTimer=setTimeout(()=>{
      if(inspectPointers.size||inspectionId<0)return;
      const from={rx,ry,panX,panY,zoom:inspectZoom};
      const targetX=Math.round(rx/360)*360,targetY=Math.round(ry/360)*360;
      const finish=()=>{rx=targetX;ry=targetY;panX=0;panY=0;inspectZoom=1;setInspectRaster(2);inspectPaint();};
      $('inspectCard').style.transition='none';
      if(!window.requestAnimationFrame||!motionOK()){finish();return;}
      let start;
      function frame(time) {
        if(inspectionId<0||inspectPointers.size)return;
        if(start===undefined)start=time;
        const t=clamp((time-start)/1400,0,1),remaining=Math.pow(1-t,3);
        rx=targetX+(from.rx-targetX)*remaining;ry=targetY+(from.ry-targetY)*remaining;
        panX=from.panX*remaining;panY=from.panY*remaining;
        inspectZoom=1+(from.zoom-1)*remaining;inspectPaint();
        if(t<1)returnFrame=window.requestAnimationFrame(frame);
        else {returnFrame=undefined;finish();}
      }
      returnFrame=window.requestAnimationFrame(frame);
    },1200);
  }
  function closeInspect() {
    if(inspectionId<0)return;
    const i=inspectionId;inspectionId=-1;stopInspectReturn();clearTimeout(inspectRasterTimer);inspectPointers.clear();
    const finish=()=>{
      $('inspection').hidden=true;viewport.inert=false;document.querySelector('.floating').inert=false;
      elementFor(i)?.focus({preventScroll:true});
    };
    if(inspection.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
      const animation=inspection.animate([{opacity:1},{opacity:0}],{duration:180,easing:'ease-in'});
      animation.onfinish=finish;
    }else finish();
  }
  const inspection=$('inspection');
  inspection.tabIndex=-1;
  inspection.addEventListener('pointerdown',e=>{
    if(inspectionId<0)return;
    if(e.button!==0&&e.button!==1)return;
    const onCard=!!e.target.closest('#inspectCard');
    if(!onCard&&inspectPointers.size===0&&inspectZoom<=1)return;
    e.preventDefault();stopInspectReturn();
    inspectPointers.set(e.pointerId,{x:e.clientX,y:e.clientY,onCard,button:e.button,pan:e.button===1});
    inspection.setPointerCapture(e.pointerId);
    $('inspectCard').style.transition='none';
    if(inspectPointers.size>1)inspectTapTime=0;
  });
  let inspectMoved=false;
  inspection.addEventListener('pointermove',e=>{
    const old=inspectPointers.get(e.pointerId);if(!old)return;
    const before=inspectPointers.size>=2?pinchInfo(inspectPointers):null;
    const dx=e.clientX-old.x,dy=e.clientY-old.y;
    inspectPointers.set(e.pointerId,{...old,x:e.clientX,y:e.clientY});
    if(Math.hypot(dx,dy)>1)inspectMoved=true;
    if(before){
      const after=pinchInfo(inspectPointers);
      inspectZoomAt(before.x,before.y,inspectZoom*after.dist/before.dist);
      panX+=after.x-before.x;panY+=after.y-before.y;
    } else if(old.pan){panX+=dx;panY+=dy;}
    else {ry+=dx*.85;rx-=dy*.85;}
    inspectPaint();
  });
  inspection.addEventListener('wheel',e=>{
    if(inspectionId<0)return;
    e.preventDefault();stopInspectReturn();
    inspectZoomAt(e.clientX??innerWidth/2,e.clientY??innerHeight/2,inspectZoom*Math.exp(-e.deltaY*.0015));
    $('inspectCard').style.transition='none';inspectPaint();returnIdle();
  },{passive:false});
  inspection.addEventListener('auxclick',e=>{if(e.button===1)e.preventDefault();});
  function inspectEnd(e) {
    if(!inspectPointers.has(e.pointerId))return;
    const pointer=inspectPointers.get(e.pointerId);inspectPointers.delete(e.pointerId);
    if(!inspectPointers.size){
      const now=Date.now();
      if(!inspectMoved&&pointer.onCard&&pointer.button===0&&e.type!=='pointercancel'){
        if(now-inspectTapTime<320){closeInspect();inspectMoved=false;return;}
        inspectTapTime=now;
      }else inspectTapTime=0;
      inspectMoved=false;returnIdle();
    }
  }
  inspection.addEventListener('pointerup',inspectEnd);
  inspection.addEventListener('pointercancel',inspectEnd);
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){if(artOpen)closeArtPicker();else if(inspectionId>=0)closeInspect();else if(!$('markerMenu').hidden)closeMarkerMenu();else if(menuOpen)setMenu(false);}
  });
  document.addEventListener('pointerdown',e=>{
    if(menuOpen&&!e.target.closest('.floating'))setMenu(false);
    if(!e.target.closest('#markerMenu')&& !$('markerMenu').hidden)closeMarkerMenu();
  });
  // The tabletop and export share the same resolution-independent star artwork.
  const starsUrl='table-stars.svg';
  const ticks=$('ticks');
  for(let i=0;i<72;i++){
    const line=document.createElementNS('http://www.w3.org/2000/svg','line');
    line.setAttribute('x1','300');line.setAttribute('y1','17');line.setAttribute('x2','300');
    line.setAttribute('y2',i%3===0?'28':'22');line.setAttribute('stroke','currentColor');
    line.setAttribute('transform','rotate('+i*5+' 300 300)');ticks.append(line);
  }
  function exportLayout() {
    const rects=[
      ...cards.map(c=>({left:c.x,top:c.y,right:c.x+W,bottom:c.y+H})),
      ...[...markers.values()].map(m=>({left:m.x-24,top:m.y-24,right:m.x+24,bottom:m.y+24}))
    ];
    const deckRect={left:-W/2,top:-H/2,right:W/2+16,bottom:H/2+16};
    const bounds=list=>({left:Math.min(...list.map(r=>r.left)),top:Math.min(...list.map(r=>r.top)),
      right:Math.max(...list.map(r=>r.right)),bottom:Math.max(...list.map(r=>r.bottom))});
    const area=r=>Math.max(1,r.right-r.left)*Math.max(1,r.bottom-r.top);
    let includeDeck=deck.length>0;
    if(includeDeck&&rects.length){
      const content=bounds(rects),combined=bounds([...rects,deckRect]);
      const dx=Math.max(0,content.left-deckRect.right,deckRect.left-content.right);
      const dy=Math.max(0,content.top-deckRect.bottom,deckRect.top-content.bottom);
      // A distant or disproportionately large deck should not dominate the composition.
      includeDeck=area(combined)/area(content)<=1.6&&Math.hypot(dx,dy)<=W*.8;
    }
    if(includeDeck)rects.push({...deckRect,bottom:Math.max(deckRect.bottom,205)});
    const b=rects.length?bounds(rects):{left:-160,top:-120,right:160,bottom:120};
    const cx=(b.left+b.right)/2,cy=(b.top+b.bottom)/2;
    const width=Math.max(320,b.right-b.left+64),height=Math.max(240,b.bottom-b.top+64);
    return {includeDeck,minX:cx-width/2,minY:cy-height/2-76,maxX:cx+width/2,maxY:cy+height/2};
  }
  function drawCardImage(ctx,img,x,y,rev=false) {
    ctx.save();ctx.beginPath();ctx.roundRect(x,y,W,H,9);ctx.clip();
    if(rev){ctx.translate(x+W/2,y+H/2);ctx.rotate(Math.PI);ctx.drawImage(img,-W/2,-H/2,W,H);}
    else ctx.drawImage(img,x,y,W,H);
    ctx.restore();
  }
  function drawMarker(ctx,m) {
    ctx.save();ctx.translate(m.x,m.y);
    ctx.beginPath();ctx.roundRect(-24,-24,48,48,m.type==='group'?9:24);
    const fill=ctx.createRadialGradient(0,0,2,0,0,30);
    fill.addColorStop(0,m.type==='group'?'#573b69':'#49335c');fill.addColorStop(1,'#21182e');
    ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle='#d6b476';ctx.lineWidth=1.5;ctx.stroke();
    ctx.beginPath();ctx.roundRect(-19,-19,38,38,m.type==='group'?6:19);
    ctx.strokeStyle='#a18555';ctx.lineWidth=.8;ctx.stroke();
    ctx.fillStyle='#f4d79a';
    const offset=glyphOffset(ctx,m.label,m.type==='group'?20:24);
    ctx.fillText(m.label,offset.x,offset.y);ctx.restore();
  }
  $('export').onclick=async()=>{
    setMenu(false);toast('正在繪製牌桌圖片');
    try{
      const {includeDeck,minX,minY,maxX,maxY}=exportLayout();
      const back=includeDeck||cards.some(c=>!c.up)?await images.exportImage(backSrc()):null;
      const stars=await loadImage(starsUrl);
      const fronts=new Map();
      for(const c of cards.filter(c=>c.up))fronts.set(c.id,await images.exportImage(faceSrc(c.id)));
      const width=maxX-minX,height=maxY-minY,scale=Math.min(2,4096/width,4096/height);
      const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.ceil(width*scale));canvas.height=Math.max(1,Math.ceil(height*scale));
      const ctx=canvas.getContext('2d');ctx.scale(scale,scale);ctx.translate(-minX,-minY);
      const cx=(minX+maxX)/2,cy=(minY+maxY)/2;
      const gradient=ctx.createRadialGradient(cx,cy,0,cx,cy,Math.max(width,height)*.75);
      gradient.addColorStop(0,'#322245');gradient.addColorStop(.5,'#20172f');gradient.addColorStop(1,'#100d20');
      ctx.fillStyle=gradient;ctx.fillRect(minX,minY,width,height);
      ctx.fillStyle=ctx.createPattern(stars,'repeat');ctx.fillRect(minX,minY,width,height);
      ctx.textAlign='left';ctx.fillStyle='#ddbd7e';ctx.font='500 22px Georgia, serif';
      ctx.fillText('ONEE TAROT',minX+24,minY+32);
      ctx.fillStyle='#b6a1bc';ctx.font='13px Georgia, serif';
      ctx.fillText('Rider–Waite Tarot',minX+24,minY+52);
      if(includeDeck){
        const edges=Math.min(11,Math.max(0,deck.length-1));
        const top=11-edges;
        for(let i=edges;i>=1;i--){
          const level=top+i;
          ctx.save();ctx.translate(level*1.35,level*1.45);ctx.rotate(level*.14*Math.PI/180);
          ctx.beginPath();ctx.roundRect(-W/2,-H/2,W,H,9);
          ctx.fillStyle='#806b54';ctx.fill();ctx.strokeStyle='#8c7455';ctx.lineWidth=1;ctx.stroke();ctx.restore();
        }
        drawCardImage(ctx,back,-W/2+top*1.35,-H/2+top*1.45);
        ctx.fillStyle='#d8b77a';ctx.textAlign='center';ctx.font='19px Georgia, serif';ctx.fillText('RIDER–WAITE',0,180);
        ctx.font='11px Georgia, serif';ctx.fillText(deck.length+' CARDS',0,199);
      }
      [...cards.map(c=>({z:c.z,draw:()=>drawCardImage(ctx,c.up?fronts.get(c.id):back,c.x,c.y,c.up&&c.rev)})),
        ...[...markers.values()].map(m=>({z:m.z,draw:()=>drawMarker(ctx,m)}))]
        .sort((a,b)=>a.z-b.z).forEach(item=>item.draw());
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(!blob)throw new Error('Image export unavailable');
      const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='onee-tarot.png';link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),1000);toast('牌桌圖片已匯出');
    }catch{toast('無法匯出圖片，請透過本機網頁伺服器開啟');}
  };
  if(!restore()){deck=shuffled();cards=[];}
  applyCardSize();renderCards();applySceneScale();cameraPaint();saveSoon();
  window.addEventListener('resize',cameraPaint);
  window.addEventListener('pagehide',saveNow);
})();
