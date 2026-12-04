(function(){
'use strict';
var W=12,H=14;
var MAP=[
"############",
"#ffff..M..H#",
"#ffff......#",
"#ff.....B..#",
"~~~~~=~~~~~~",
"#..S....F..#",
"#..........#",
"#.H..C...H.#",
"#..........#",
"#.....T....#",
"#.f.....f..#",
"#..........#",
"#H........H#",
"############"];
var TILE={'#':['🌴',1],'f':['🌾',0],'~':['🌊',1],'=':['🌉',0],'H':['🏠',1],'M':['🕌',1],'S':['🏫',1],'B':['🏪',1],'F':['🥖',1],'C':['☕',1],'T':['🎪',1]};
var BG={'~':'#2b7fd1','=':'#8a5a2b','f':'#5fae48'};
var NPC=[
 {id:'hassan',e:'👳',x:7,y:3,name:'عم حسن البقال'},
 {id:'baker',e:'👨‍🍳',x:7,y:5,name:'الحاج رضا الفران'},
 {id:'kid',e:'🧒',x:4,y:6,name:'محمود (تلميذ)'},
 {id:'saber',e:'🧓',x:5,y:8,name:'عم صابر القهوجي'},
 {id:'imam',e:'👴',x:7,y:2,name:'الشيخ عبد الله'},
 {id:'goat',e:'🐐',x:9,y:11,name:'الماعز'}
];
var HAY={x:2,y:2};
var inv,stage,steps,px,py,name,dlgQ,dlgOpen,hay;
var cv=document.getElementById('c'),ctx=cv.getContext('2d');
var T=28;
function size(){
 var availH=window.innerHeight-250;
 T=Math.max(20,Math.min(Math.floor(Math.min(window.innerWidth-16,440)/W),Math.floor(availH/H)));
 var r=window.devicePixelRatio||1;
 cv.width=W*T*r;cv.height=H*T*r;cv.style.width=W*T+'px';cv.style.height=H*T+'px';
 ctx.setTransform(r,0,0,r,0,0);draw();
}
var GOALS=[
 'اجمع برسيم 🌾 من الغيط (الحتة الخضرا فوق على الشمال)',
 'روح عم حسن البقال 🏪 (فوق، عدّي الكوبري)',
 'خد الشاي لـ الحاج رضا في الفرن 🥖',
 'محمود التلميذ عند المدرسة 🏫 عايز عيش',
 'عم صابر في القهوة ☕ عايز الكورة',
 'روح الشادر 🎪 في نص البلد وافتح الفرحة بالمفتاح',
 'خلصت!'];
var INVICON={hay:'🌾',tea:'🫖',bread:'🥖',ball:'⚽',key:'🔑'};
function tileAt(x,y){return MAP[y].charAt(x)}
function npcAt(x,y){for(var i=0;i<NPC.length;i++)if(NPC[i].x===x&&NPC[i].y===y)return NPC[i];return null}
function blocked(x,y){
 if(x<0||y<0||x>=W||y>=H)return true;
 var t=TILE[tileAt(x,y)];return (t&&t[1])||!!npcAt(x,y);
}
function draw(){
 ctx.clearRect(0,0,W*T,H*T);
 ctx.font=Math.floor(T*0.8)+'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
 ctx.textAlign='center';ctx.textBaseline='middle';
 for(var y=0;y<H;y++)for(var x=0;x<W;x++){
  var c=tileAt(x,y);
  ctx.fillStyle=BG[c]||(((x+y)%2)?'#e3cf9b':'#dcc78f');
  if(c==='#')ctx.fillStyle='#4d9a3a';
  ctx.fillRect(x*T,y*T,T,T);
  var t=TILE[c];
  if(t&&c!=='f')ctx.fillText(t[0],x*T+T/2,y*T+T/2+1);
  else if(c==='f'&&(x+y)%2===0)ctx.fillText('🌾',x*T+T/2,y*T+T/2+1);
 }
 if(!hay){ctx.fillText('✨',HAY.x*T+T/2,HAY.y*T+T/2)}
 NPC.forEach(function(n){ctx.fillText(n.e,n.x*T+T/2,n.y*T+T/2+1)});
 ctx.fillText('🧑',px*T+T/2,py*T+T/2+1);
 ctx.strokeStyle='#f2b705';ctx.lineWidth=2;ctx.strokeRect(px*T+1,py*T+1,T-2,T-2);
}
function ui(){
 document.getElementById('pn').textContent=name;
 document.getElementById('steps').textContent=steps;
 document.getElementById('inv').textContent=inv.map(function(i){return INVICON[i]}).join(' ');
 document.getElementById('goal').textContent='🎯 '+GOALS[stage];
}
var dlg=document.getElementById('dlg');
function say(who,lines,after){
 dlgQ=lines.slice();dlgOpen=true;dlg.style.display='block';
 dlg.querySelector('.who').textContent=who;
 dlg._after=after;next();
}
function next(){
 if(!dlgQ.length){dlgOpen=false;dlg.style.display='none';var a=dlg._after;dlg._after=null;if(a)a();ui();return}
 dlg.querySelector('.txt').textContent=dlgQ.shift();
}
dlg.addEventListener('click',next);
function give(item){inv.push(item)}
function take(item){var i=inv.indexOf(item);if(i>=0)inv.splice(i,1)}
function talk(n){
 var N=n.name,me=name;
 switch(n.id){
 case 'hassan':
  if(stage===0)return say(N,['أهلا يا '+me+'! الشاي خلص عندي، والخروف جعان.','هات لي حزمة برسيم من الغيط وأنا أديك أحلى شاي في بيجام.']);
  if(stage===1){return say(N,['الله ينور! البرسيم جه في وقته.','خد الشاي ده، وسلّم على الحاج رضا في الفرن.'],function(){take('hay');give('tea');stage=2;ui()})}
  return say(N,['كل سنة وانت طيب! الشاي عند الحاج رضا دلوقتي.']);
 case 'baker':
  if(stage<2)return say(N,['العيش لسه سخن، بس مفيش شاي أفطر بيه!','لو معاك شاي هديك عيش.']);
  if(stage===2){return say(N,['شاي عم حسن! الله يكرمه.','خد العيش ده، ومحمود التلميذ كان بيسأل عليه عند المدرسة.'],function(){take('tea');give('bread');stage=3;ui()})}
  return say(N,['الفرن شغال من الفجر، ربنا يبارك.']);
 case 'kid':
  if(stage<3)return say(N,['أنا جعان وماليش نفس ألعب...']);
  if(stage===3){return say(N,['عيش سخن! شكرا يا '+me+'.','خد الكورة بتاعتي، عم صابر في القهوة بيدور عليها لحفيده.'],function(){take('bread');give('ball');stage=4;ui()})}
  return say(N,['هروح أذاكر بقى، عندي امتحان.']);
 case 'saber':
  if(stage<4)return say(N,['القهوة مقفولة عشان الفرحة، والمفتاح معايا.','هات الكورة لحفيدي وهديك المفتاح.']);
  if(stage===4){return say(N,['كورة حفيدي! جزاك الله خير.','ده مفتاح الشادر. روح افتح الفرحة في نص البلد!'],function(){take('ball');give('key');stage=5;ui()})}
  return say(N,['يلا بينا على الفرحة!']);
 case 'imam':
  return say(N,['ربنا يبارك في كل ولاد بيجام.','اللي بيساعد الناس ربنا بيساعده.']);
 case 'goat':
  return say('الماعز',['ميييه! 🐐'].concat(stage===0?['(شكلها عايزة برسيم)']:[]));
 }
}
function interactTent(){
 if(stage===5){stage=6;ui();win();return}
 say('الشادر',['الشادر مقفول. لسه ناقص حاجات، اسأل الناس في البلد.']);
}
function win(){
 localStorage.setItem('bigam_done','1');
 var t='برافو يا '+name+'! جمعت كل الحاجات في '+steps+' خطوة، وفتحت الفرحة. بيجام كلها بتغني!';
 document.getElementById('wt').textContent=t;
 document.getElementById('win').style.display='flex';
}
function move(dx,dy){
 if(dlgOpen){next();return}
 if(stage>=6)return;
 var nx=px+dx,ny=py+dy;
 var n=npcAt(nx,ny);
 if(n){talk(n);return}
 if(tileAt(nx,ny)==='T'){interactTent();return}
 if(blocked(nx,ny))return;
 px=nx;py=ny;steps++;
 if(!hay&&px===HAY.x&&py===HAY.y){hay=true;give('hay');if(stage===0)stage=1;say('انت',['لقيت حزمة برسيم طازة 🌾']);}
 ui();draw();save();
}
function save(){try{localStorage.setItem('bigam_save',JSON.stringify({inv:inv,stage:stage,steps:steps,px:px,py:py,name:name,hay:hay}))}catch(e){}}
function load(){try{var s=JSON.parse(localStorage.getItem('bigam_save'));if(s&&s.stage<6){inv=s.inv;stage=s.stage;steps=s.steps;px=s.px;py=s.py;name=s.name;hay=s.hay;return true}}catch(e){}return false}
function fresh(n){inv=[];stage=0;steps=0;px=6;py=11;name=n||'يا بطل';hay=false;dlgQ=[];dlgOpen=false;dlg.style.display='none'}
var pad=document.querySelectorAll('#pad button');
pad.forEach(function(b){
 var d=b.getAttribute('data-d').split(',').map(Number),timer;
 function fire(e){e.preventDefault();move(d[0],d[1]);clearInterval(timer);timer=setInterval(function(){move(d[0],d[1])},170)}
 function stop(){clearInterval(timer)}
 b.addEventListener('touchstart',fire,{passive:false});b.addEventListener('touchend',stop);b.addEventListener('touchcancel',stop);
 b.addEventListener('mousedown',fire);b.addEventListener('mouseup',stop);b.addEventListener('mouseleave',stop);
});
window.addEventListener('keydown',function(e){
 var m={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
 if(m){e.preventDefault();move(m[0],m[1])}else if(e.key==='Enter'||e.key===' ')if(dlgOpen)next();
});
var sx,sy;
cv.addEventListener('touchstart',function(e){sx=e.touches[0].clientX;sy=e.touches[0].clientY},{passive:true});
cv.addEventListener('touchend',function(e){
 var t=e.changedTouches[0],dx=t.clientX-sx,dy=t.clientY-sy;
 if(Math.max(Math.abs(dx),Math.abs(dy))<20)return;
 if(Math.abs(dx)>Math.abs(dy))move(dx>0?1:-1,0);else move(0,dy>0?1:-1);
});
var intro=document.getElementById('intro');
function start(){intro.style.display='none';size();ui();draw()}
document.getElementById('go').addEventListener('click',function(){
 var v=document.getElementById('nm').value.trim();
 fresh(v);save();start();
 say('الراوي',['صباح الخير يا '+name+' في بيجام 🌴','الناس بتجهز لفرحة في الشادر اللي في نص البلد، بس لسه ناقص حاجات.','لف في البلد وكلم الناس. استخدم الأسهم للمشي، وامشي ناحية أي حد عشان تكلمه.','ابدأ بالغيط اللي فوق على الشمال، فيه حاجة بتلمع ✨']);
});
document.getElementById('again').addEventListener('click',function(){document.getElementById('win').style.display='none';intro.style.display='flex'});
if(load()){document.getElementById('nm').value=name;document.getElementById('go').textContent='كمّل المغامرة';
 document.getElementById('go').onclick=function(){intro.style.display='none';start()};
 var nb=document.createElement('button');nb.textContent='ابدأ من الأول';nb.className='btn';nb.style.fontSize='15px';nb.style.padding='8px 18px';
 nb.onclick=function(){localStorage.removeItem('bigam_save');location.reload()};intro.appendChild(nb)}
else fresh('');
window.addEventListener('resize',size);
var dp;
window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();dp=e;var b=document.getElementById('install');b.style.display='block';b.onclick=function(){dp.prompt()}});
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(function(){});
size();
window.__game={move:move,state:function(){return {stage:stage,inv:inv,px:px,py:py}}};
})();
