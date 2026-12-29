const fs = require('node:fs');
const major = ['愚者','魔術師','女祭司','皇后','皇帝','教皇','戀人','戰車','力量','隱者','命運之輪','正義','倒吊人','死神','節制','惡魔','高塔','星星','月亮','太陽','審判','世界'];
const suits = {Wands:'權杖',Cups:'聖杯',Swords:'寶劍',Pents:'錢幣'};
const ranks = ['','王牌','二','三','四','五','六','七','八','九','十','侍者','騎士','皇后','國王'];
const cards = [];
for (const file of fs.readdirSync('cards').sort()) {
  const m = file.match(/^(\d\d)_.*\.jpg$/);
  const s = file.match(/^(Wands|Cups|Swords|Pents)(\d\d)\.jpg$/);
  if (m) cards.push({name:major[+m[1]],suit:'major',src:'cards/'+file});
  else if (s) cards.push({name:suits[s[1]]+ranks[+s[2]],suit:s[1],src:'cards/'+file});
}
if (cards.length !== 78) throw new Error('Expected 78 cards, found '+cards.length);
fs.writeFileSync('cards.js','window.TAROT_CARDS = '+JSON.stringify(cards,null,2)+';\n');
