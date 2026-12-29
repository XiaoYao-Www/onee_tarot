const fs=require('node:fs');
const path=require('node:path');
const classic='cards/偉特經典彩色';
const gothic='cards/哥特手繪羊皮';
const major=['愚者','魔術師','女祭司','皇后','皇帝','教皇','戀人','戰車','力量','隱者','命運之輪','正義','倒吊人','死神','節制','惡魔','高塔','星星','月亮','太陽','審判','世界'];
const suits={Wands:'權杖',Cups:'聖杯',Swords:'寶劍',Pents:'錢幣'};
const ranks=['','王牌','二','三','四','五','六','七','八','九','十','侍者','騎士','皇后','國王'];
const suitStart={Wands:22,Cups:36,Swords:50,Pents:64};
const gothicFiles=new Map(fs.readdirSync(gothic).map(file=>[Number(file.split('_')[0]),file]));
const cards=[],gothicFaces=[];
for(const file of fs.readdirSync(classic).sort()){
  const m=file.match(/^(\d\d)_.*\.jpg$/),s=file.match(/^(Wands|Cups|Swords|Pents)(\d\d)\.jpg$/);
  let name,suit,index;
  if(m){index=+m[1];name=major[index];suit='major';}
  else if(s){suit=s[1];index=suitStart[suit]+Number(s[2])-1;name=suits[suit]+ranks[+s[2]];}
  else continue;
  const gothicFile=gothicFiles.get(index);
  if(!gothicFile)throw new Error('Missing gothic card '+index);
  cards.push({name,suit,src:classic+'/'+file});
  gothicFaces.push(gothic+'/'+gothicFile);
}
if(cards.length!==78||!gothicFiles.has(78))throw new Error('Expected two complete 78-card decks');
for(const file of [classic+'/back.jpg',gothic+'/'+gothicFiles.get(78),gothic+'/'+gothicFiles.get(79)]){
  if(!fs.existsSync(file))throw new Error('Missing back '+file);
}
const art={
  classic:{name:'偉特經典彩色',back:classic+'/back.jpg',faces:cards.map(c=>c.src)},
  gothic:{name:'哥特手繪羊皮',back:gothic+'/'+gothicFiles.get(78),
    backs:{black:gothic+'/'+gothicFiles.get(79)},faces:gothicFaces}
};
fs.writeFileSync('cards.js','window.TAROT_CARDS = '+JSON.stringify(cards,null,2)+';\nwindow.TAROT_ART = '+JSON.stringify(art,null,2)+';\n');
