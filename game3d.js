import * as THREE from 'three';
import {GLTFLoader} from './GLTFLoader.js';
import * as SkeletonUtils from './SkeletonUtils.js';

const $=id=>document.getElementById(id);
const S=9;                 // grid cell size (m)
const HALF=4;              // cells each side
const LIM=HALF*S+S/2-1.5;  // world limit
const ROAD_ROT=0;          // road-straight runs along: set in tuning
const QS=new URLSearchParams(location.search);

// ---------- renderer / scene ----------
const canvas=$('gl');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
let pr=Math.min(window.devicePixelRatio||1,2);
renderer.setPixelRatio(pr);
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
const scene=new THREE.Scene();
const SKY=0xa9d3ee;
scene.background=new THREE.Color(SKY);scene.fog=new THREE.Fog(SKY,60,150);
const camera=new THREE.PerspectiveCamera(50,1,0.5,300);
scene.add(new THREE.HemisphereLight(0xdfefff,0x7a8a5a,1.1));
const sun=new THREE.DirectionalLight(0xfff1d6,2.4);
sun.position.set(30,50,20);sun.castShadow=true;
sun.shadow.mapSize.set(1024,1024);
const sc=sun.shadow.camera;sc.left=-32;sc.right=32;sc.top=32;sc.bottom=-32;sc.near=1;sc.far=140;sun.shadow.bias=-0.0005;
scene.add(sun);scene.add(sun.target);
function resize(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=w/h<0.8?62:48;camera.updateProjectionMatrix()}
addEventListener('resize',resize);resize();

const ground=new THREE.Mesh(new THREE.PlaneGeometry(400,400),new THREE.MeshStandardMaterial({color:0x7aa75a,roughness:1}));
ground.rotation.x=-Math.PI/2;ground.position.y=-0.03;ground.receiveShadow=true;scene.add(ground);

// ---------- loading ----------
const mkLoader=tex=>{const m=new THREE.LoadingManager();m.setURLModifier(u=>/Textures\/colormap\.png$/.test(u)?tex:u);return new GLTFLoader(m)};
const loaderCity=mkLoader('colormap-city.png'),loaderRace=mkLoader('colormap-race.png'),loaderPlain=new GLTFLoader();
const pickLoader=p=>/^(building|road|grass|pavement)/.test(p)?loaderCity:/^vehicle/.test(p)?loaderRace:loaderPlain;
let loaded=0,total=0;
function load(path){total++;return pickLoader(path).loadAsync(path).then(g=>{loaded++;$('bar').firstChild.style.width=(loaded/total*100)+'%';return g})}
function shadowize(o){o.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true;if(m.material&&m.material.map)m.material.map.anisotropy=4}})}

// ---------- helpers ----------
function textTex(text,w,h,font,bg,fg){
 const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');
 if(bg){x.fillStyle=bg;x.fillRect(0,0,w,h)}
 x.fillStyle=fg||'#fff';x.font=font;x.textAlign='center';x.textBaseline='middle';x.direction='rtl';
 x.fillText(text,w/2,h/2+2);
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;
}
function label(text,color){
 const t=textTex(text,512,96,'bold 52px Tahoma,Arial','rgba(10,40,25,0.78)',color||'#fff');
 const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,depthTest:false,transparent:true}));
 s.scale.set(2.4,0.45,1);s.renderOrder=10;return s;
}
function sign(text,bg){
 const t=textTex(text,512,128,'bold 64px Tahoma,Arial',bg,'#fff');
 const m=new THREE.Mesh(new THREE.PlaneGeometry(5.2,1.3),new THREE.MeshBasicMaterial({map:t}));return m;
}
const wrapNorm=(src,height)=>{ // returns {scale, yOff}
 const probe=SkeletonUtils.clone(src.scene);const g=new THREE.Group();g.add(probe);
 const mixer=new THREE.AnimationMixer(probe);if(src.animations[0]){mixer.clipAction(src.animations[0]).play();mixer.update(0)}
 g.updateMatrixWorld(true);const b=new THREE.Box3().setFromObject(probe,true);const sz=b.getSize(new THREE.Vector3());
 const s=height/Math.max(sz.y,0.0001);return {scale:s,yOff:-b.min.y*s};
};

// ---------- state ----------
let name='',stage=0,steps=0,hay=false,inv=[];
const player={pos:new THREE.Vector3(-3.9,0,22),vel:new THREE.Vector3(),yaw:0,knock:0};
const INVICON={hay:'🌾',tea:'🫖',bread:'🥖',ball:'⚽',key:'🔑'};
const GOALS=['اجمع برسيم 🌾 من الغيط (في الركن الشمالي الغربي، فيه نور أصفر)','روح عم حسن البقال 🏪 وهات منه الشاي','خد الشاي لـ الحاج رضا في الفرن 🥖','محمود التلميذ عند المدرسة 🏫 عايز عيش','عم صابر في القهوة ☕ عايز الكورة','روح الشادر 🎪 في آخر الشارع وافتح الفرحة بالمفتاح','خلصت!'];

// ---------- world ----------
const colliders=[]; // {x0,x1,z0,z1}
const npcs=[];      // {id,name,pos,obj,label,near}
const walkers=[];
const cars=[];
const mixers=[];
const cellPos=(i,j)=>new THREE.Vector3(i*S,0,j*S);
const SHOPS={ '1,-1':['بقالة عم حسن','b','hassan','#b5532a'],'1,1':['فرن الحاج رضا','a','baker','#c98a1a'],'-1,1':['مدرسة بيجام','c','kid','#2a6fb5'],'-1,-1':['قهوة عم صابر','d','saber','#6a3d2a'],
 '2,-1':['صيدلية الشفاء','a',null,'#1f8f5f'],'-2,-1':['موبايلات النور','b',null,'#7a2fb0'],'2,1':['ملحمة السلام','d',null,'#a8281f'],'-2,1':['سوبر ماركت بيجام','a',null,'#1e7f9f'],
 '1,-2':['مسجد بيجام','c','imam','#1b6b3a'],'-1,2':['مخبز العيلة','b',null,'#b0701f'],'1,2':['محل ملابس الأمل','d',null,'#a02f6a'],'-1,-2':['مكتبة النور','a',null,'#3a4fa8']};
const TYPEMAP={a:'building-small-a',b:'building-small-b',c:'building-small-c',d:'building-small-d',g:'building-garage'};
const DIR_TO_ROAD=(i,j)=>{ // facing direction (dx,dz) toward nearest road
 if(Math.abs(i)===1) return [-Math.sign(i),0];
 if(Math.abs(j)===1) return [0,-Math.sign(j)];
 return null;
};

const models={};
const humans={};
function buildHuman(key,{tint,clipName,height}={}){
 const src=humans[key];const n=src.norm;
 const obj=SkeletonUtils.clone(src.gltf.scene);
 if(tint!==undefined){obj.traverse(m=>{if(m.isMesh){m.material=m.material.clone();m.material.color.setHex(tint)}})}
 const wrap=new THREE.Group();obj.scale.multiplyScalar(n.scale*(height?height/1.75:1));obj.position.y=n.yOff*(height?height/1.75:1);wrap.add(obj);
 const mixer=new THREE.AnimationMixer(obj);mixers.push(mixer);
 const acts={};
 const clips=(key==='michelle')?[...src.gltf.animations,...humans.soldier.gltf.animations.filter(a=>['Idle','Walk','Run'].includes(a.name)).map(a=>{const c=a.clone();c.tracks=c.tracks.filter(t=>!/\.position$/.test(t.name));return c})]:src.gltf.animations;
 clips.forEach(a=>{acts[a.name]=mixer.clipAction(a)});
 shadowize(obj);
 return {root:wrap,mixer,acts};
}

async function init(){
 const L=p=>load(p);
 const [sold,mich,milk,ba,bb,bc,bd,bg,road,roadX,trees,treesT,vg,vp,vr,vy,vm]=await Promise.all([
  L('Soldier.glb'),L('Michelle.glb'),L('CesiumMilkTruck.glb'),
  L('building-small-a.glb'),L('building-small-b.glb'),L('building-small-c.glb'),L('building-small-d.glb'),L('building-garage.glb'),
  L('road-straight.glb'),L('road-intersection.glb'),L('grass-trees.glb'),L('grass-trees-tall.glb'),
  L('vehicle-truck-green.glb'),L('vehicle-truck-purple.glb'),L('vehicle-truck-red.glb'),L('vehicle-truck-yellow.glb'),L('vehicle-motorcycle.glb')]);
 models.bld={a:ba,b:bb,c:bc,d:bd,g:bg};
 humans.soldier={gltf:sold};humans.michelle={gltf:mich};
 humans.soldier.norm=wrapNorm(sold,1.75);humans.michelle.norm=wrapNorm(mich,1.68);
 buildWorld({road,roadX,trees,treesT});
 buildCars({milk,vg,vp,vr,vy,vm});
 buildPeople();
 buildTentAndField();
}

function place(gltf,pos,rotY,scale,fixed){
 const o=SkeletonUtils.clone(gltf.scene);o.position.copy(pos);o.rotation.y=rotY||0;o.scale.setScalar(scale);shadowize(o);scene.add(o);return o;
}

function buildWorld(m){
 // roads
 for(let k=-HALF;k<=HALF;k++){
  if(k!==0){
   place(m.road,cellPos(k,0),Math.PI/2+ROAD_ROT,S);   // horizontal
   place(m.road,cellPos(0,k),ROAD_ROT,S);             // vertical
  }
 }
 place(m.roadX,cellPos(0,0),0,S);
 // lane markings: dashed lines
 const dashMat=new THREE.MeshBasicMaterial({color:0xf2f2f2});
 for(let t=-LIM;t<=LIM;t+=3){
  if(Math.abs(t)<5)continue;
  const d1=new THREE.Mesh(new THREE.PlaneGeometry(1.4,0.18),dashMat);d1.rotation.x=-Math.PI/2;d1.position.set(t,0.06,0);scene.add(d1);
  const d2=new THREE.Mesh(new THREE.PlaneGeometry(0.18,1.4),dashMat);d2.rotation.x=-Math.PI/2;d2.position.set(0,0.06,t);scene.add(d2);
 }
 // blocks
 const kinds=['a','b','c','d','g'];let r=7;const rnd=()=>{r=(r*9301+49297)%233280;return r/233280};
 for(let i=-HALF;i<=HALF;i++)for(let j=-HALF;j<=HALF;j++){
  if(i===0||j===0)continue;
  const key=i+','+j,shop=SHOPS[key],face=DIR_TO_ROAD(i,j),c=cellPos(i,j);
  if(i===-3&&j===-3)continue; // field
  if(shop||face){
   const kind=shop?shop[1]:kinds[Math.floor(rnd()*kinds.length)];
   const f=face||[-Math.sign(i),0];
   const rot=Math.atan2(f[0],f[1]);
   const g=models.bld[kind];
   const sc=S*0.98;
   place(g,c,rot,sc);
   colliders.push({x0:c.x-S*0.46,x1:c.x+S*0.46,z0:c.z-S*0.46,z1:c.z+S*0.46});
   if(shop){
    const sg=sign(shop[0],shop[3]);
    const hgt=g.scene?3.3:3.3;
    sg.position.set(c.x+f[0]*(S*0.5+0.05),hgt,c.z+f[1]*(S*0.5+0.05));sg.rotation.y=rot;scene.add(sg);
    if(shop[2]){npcs.push({id:shop[2],pos:new THREE.Vector3(c.x+f[0]*5.1,0,c.z+f[1]*5.1+(f[0]!==0?1.6:0)),face:rot})}
   }
  } else {
   const t=(i+j)%2?m.trees:m.treesT;
   place(t,c,Math.floor(rnd()*4)*Math.PI/2,S);
  }
 }
}

function buildCars(m){
 const defs=[
  {g:m.vr,sc:1.7,yaw:0},{g:m.vg,sc:1.7,yaw:0},{g:m.vp,sc:1.7,yaw:0},{g:m.vy,sc:1.7,yaw:0},{g:m.milk,sc:0.9,yaw:0,anim:true},{g:m.vm,sc:1.5,yaw:0}];
 // lanes: [axis, fixed coord, direction]
 const lanes=[['x',2.3,1],['x',-2.3,-1],['z',-2.3,1],['z',2.3,-1]];
 let idx=0;
 lanes.forEach((ln,li)=>{
  for(let k=0;k<2;k++){
   const d=defs[(idx++)%defs.length];
   const o=SkeletonUtils.clone(d.g.scene);o.scale.setScalar(d.sc);shadowize(o);
   const holder=new THREE.Group();holder.add(o);scene.add(holder);
   if(d.anim){const mx=new THREE.AnimationMixer(o);d.g.animations.forEach(a=>mx.clipAction(a).play());mixers.push(mx)}
   const car={holder,inner:o,axis:ln[0],fixed:ln[1],dir:ln[2],t:(k?1:-1)*(10+li*7)+(k*15),speed:7+Math.random()*4,base:0,yawOff:d.yaw};
   car.base=car.speed;cars.push(car);
  }
 });
}

function buildPeople(){
 // player
 const p=buildHuman('soldier');
 p.acts.Idle.play();
 player.model=p;scene.add(p.root);
 const ring=new THREE.Mesh(new THREE.RingGeometry(0.7,0.95,32),new THREE.MeshBasicMaterial({color:0xf2b705,side:THREE.DoubleSide,transparent:true,opacity:.9}));
 ring.rotation.x=-Math.PI/2;ring.position.y=0.07;p.root.add(ring);
 // NPCs (idle soldiers with different tints)
 const tints={hassan:0xd9b38c,baker:0xffffff,kid:0x9ec3e8,saber:0xcfae7a,imam:0xe8e8e8};
 const names={hassan:'عم حسن البقال',baker:'الحاج رضا الفران',kid:'محمود (تلميذ)',saber:'عم صابر القهوجي',imam:'الشيخ عبد الله'};
 npcs.forEach(n=>{
  const h=buildHuman('soldier',{tint:tints[n.id],height:n.id==='kid'?1.45:1.75});
  h.acts.Idle.play();h.root.position.copy(n.pos);h.root.rotation.y=n.face||0;scene.add(h.root);
  const lb=label(names[n.id]);lb.position.set(n.pos.x,2.6,n.pos.z);scene.add(lb);
  n.name=names[n.id];n.obj=h;n.label=lb;
  if(n.id==='kid'){h.root.scale.setScalar(1)}
 });
 // pedestrians
 const routes=[];
 for(const x of [-4.1,4.1])routes.push({ax:'z',f:x,a:-34,b:34});
 for(const z of [-4.1,4.1])routes.push({ax:'x',f:z,a:-34,b:34});
 const kinds=[['michelle',null],['soldier',0xc7a98a],['michelle',0xffe0d0],['soldier',0xa7b5c9],['michelle',0xd9c0b0],['soldier',0xd8c1a0]];
 let n=0;
 routes.forEach((rt,ri)=>{
  for(let k=0;k<3;k++){
   const kd=kinds[(n++)%kinds.length];
   const h=buildHuman(kd[0],{tint:kd[1]===null?undefined:kd[1]});
   const act=h.acts.Walk;act.play();act.time=Math.random()*act.getClip().duration;
   scene.add(h.root);
   walkers.push({h,rt,t:rt.a+Math.random()*(rt.b-rt.a),dir:k%2?1:-1,speed:1.2+Math.random()*0.6,kind:kd[0]});
  }
 });
}

let tent,field,pickup,tentPos=new THREE.Vector3(0,0,34);
function buildTentAndField(){
 // tent
 tent=new THREE.Group();
 const cv=document.createElement('canvas');cv.width=256;cv.height=64;const x=cv.getContext('2d');
 for(let i=0;i<8;i++){x.fillStyle=i%2?'#e8412c':'#f6f0e0';x.fillRect(i*32,0,32,64)}
 const tex=new THREE.CanvasTexture(cv);tex.wrapS=THREE.RepeatWrapping;tex.colorSpace=THREE.SRGBColorSpace;
 const roof=new THREE.Mesh(new THREE.ConeGeometry(7,3.5,16,1,true),new THREE.MeshStandardMaterial({map:tex,side:THREE.DoubleSide}));roof.position.y=5.5;
 const wall=new THREE.Mesh(new THREE.CylinderGeometry(7,7,3.8,16,1,true),new THREE.MeshStandardMaterial({map:tex,side:THREE.DoubleSide}));wall.position.y=1.9;
 tent.add(roof,wall);
 const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.12,0.12,8,8),new THREE.MeshStandardMaterial({color:0x8a6a3a}));pole.position.y=4;tent.add(pole);
 // string lights
 for(let i=0;i<24;i++){const a=i/24*Math.PI*2;const l=new THREE.Mesh(new THREE.SphereGeometry(0.15,8,8),new THREE.MeshBasicMaterial({color:[0xffd34d,0xff6b6b,0x7bdcff][i%3]}));l.position.set(Math.cos(a)*7,3.9,Math.sin(a)*7);tent.add(l)}
 tent.position.copy(tentPos);shadowize(tent);scene.add(tent);
 colliders.push({x0:tentPos.x-5,x1:tentPos.x+5,z0:tentPos.z-0.5,z1:tentPos.z+5});
 // dancers
 for(let k=0;k<3;k++){
  const h=buildHuman('michelle',k===1?{tint:0xffd0d0}:{});
  const a=h.acts.SambaDance;a.play();a.time=k*5;
  h.root.position.set(-4+k*4,0,tentPos.z-7);h.root.rotation.y=Math.PI;scene.add(h.root);
  dancers.push(h);
 }
 // field
 const fc=cellPos(-3,-3);
 const fm=new THREE.MeshStandardMaterial({color:0xb9b04a,roughness:1});
 for(let r=-3;r<=3;r++){const row=new THREE.Mesh(new THREE.BoxGeometry(7.6,0.5,0.8),fm);row.position.set(fc.x,0.25,fc.z+r*1.1);row.receiveShadow=true;scene.add(row)}
 for(let r=-3;r<=3;r++)for(let c=-3;c<=3;c++){const s=new THREE.Mesh(new THREE.ConeGeometry(0.22,0.9,5),new THREE.MeshStandardMaterial({color:0xd8c85a}));s.position.set(fc.x+c*1.1,0.85,fc.z+r*1.1);scene.add(s)}
 pickup=new THREE.Mesh(new THREE.CylinderGeometry(1.2,1.2,12,16,1,true),new THREE.MeshBasicMaterial({color:0xffe14d,transparent:true,opacity:.35,side:THREE.DoubleSide,depthWrite:false}));
 pickup.position.set(fc.x,6,fc.z);scene.add(pickup);
 const hb=label('برسيم 🌾','#ffe14d');hb.position.set(fc.x,2.8,fc.z);scene.add(hb);pickup.userData.lb=hb;
 // beacon for current target
 beacon=new THREE.Mesh(new THREE.CylinderGeometry(0.9,0.9,14,16,1,true),new THREE.MeshBasicMaterial({color:0xffe14d,transparent:true,opacity:.35,side:THREE.DoubleSide,depthWrite:false}));
 scene.add(beacon);
}
const dancers=[];let beacon;
const targetPos=()=>{
 if(stage===0)return pickup.position;
 const id=['','hassan','baker','kid','saber'][stage];
 if(stage>=1&&stage<=4){const n=npcs.find(n=>n.id===id);return n.pos}
 if(stage===5)return tentPos;return tentPos;
};

// ---------- dialog / quest ----------
const dlg=$('dlg');let dlgQ=[],dlgOpen=false,dlgAfter=null;
function say(who,lines,after){dlgQ=lines.slice();dlgOpen=true;dlg.style.display='block';dlg.querySelector('.who').textContent=who;dlgAfter=after||null;nextLine()}
function nextLine(){if(!dlgQ.length){dlgOpen=false;dlg.style.display='none';const a=dlgAfter;dlgAfter=null;if(a)a();ui();return}dlg.querySelector('.txt').textContent=dlgQ.shift()}
dlg.addEventListener('click',nextLine);dlg.addEventListener('touchend',e=>{e.preventDefault();nextLine()},{passive:false});
const give=i=>{inv.push(i)},take=i=>{const k=inv.indexOf(i);if(k>=0)inv.splice(k,1)};
function talk(n){
 const N=n.name,me=name;
 switch(n.id){
 case 'hassan':
  if(stage===0)return say(N,['أهلا يا '+me+'! الشاي خلص عندي، والخروف جعان.','هات لي حزمة برسيم من الغيط وأنا أديك أحلى شاي في بيجام.']);
  if(stage===1)return say(N,['الله ينور! البرسيم جه في وقته.','خد الشاي ده، وسلّم على الحاج رضا في الفرن.'],()=>{take('hay');give('tea');stage=2});
  return say(N,['كل سنة وانت طيب! الشاي عند الحاج رضا دلوقتي.']);
 case 'baker':
  if(stage<2)return say(N,['العيش لسه سخن، بس مفيش شاي أفطر بيه!','لو معاك شاي هديك عيش.']);
  if(stage===2)return say(N,['شاي عم حسن! الله يكرمه.','خد العيش ده، ومحمود التلميذ كان بيسأل عليه عند المدرسة.'],()=>{take('tea');give('bread');stage=3});
  return say(N,['الفرن شغال من الفجر، ربنا يبارك.']);
 case 'kid':
  if(stage<3)return say(N,['أنا جعان وماليش نفس ألعب...']);
  if(stage===3)return say(N,['عيش سخن! شكرا يا '+me+'.','خد الكورة بتاعتي، عم صابر في القهوة بيدور عليها لحفيده.'],()=>{take('bread');give('ball');stage=4});
  return say(N,['هروح أذاكر بقى، عندي امتحان.']);
 case 'saber':
  if(stage<4)return say(N,['القهوة مقفولة عشان الفرحة، والمفتاح معايا.','هات الكورة لحفيدي وهديك المفتاح.']);
  if(stage===4)return say(N,['كورة حفيدي! جزاك الله خير.','ده مفتاح الشادر. روح افتح الفرحة في آخر الشارع!'],()=>{take('ball');give('key');stage=5});
  return say(N,['يلا بينا على الفرحة!']);
 case 'imam':
  return say(N,['ربنا يبارك في كل ولاد بيجام.','اللي بيساعد الناس ربنا بيساعده.']);
 }
}
function win(){
 stage=6;ui();try{localStorage.removeItem('bigam3d_save')}catch(e){}
 $('wt').textContent='برافو يا '+name+'! جمعت كل الحاجات في '+steps+' خطوة، وفتحت الفرحة. بيجام كلها بترقص!';
 $('win').style.display='flex';
}
function ui(){
 $('pn').textContent=name;$('steps').textContent=steps;
 $('inv').textContent=inv.map(i=>INVICON[i]).join(' ');
 $('gtxt').textContent=GOALS[stage];
}
function save(){try{localStorage.setItem('bigam3d_save',JSON.stringify({name,stage,steps,hay,inv,x:player.pos.x,z:player.pos.z}))}catch(e){}}

// ---------- input ----------
const joy={x:0,y:0};const keys={};
const sw=$('stickwrap'),kn=$('knob');let joyId=null;
function joyMove(e){const r=sw.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;let dx=e.clientX-cx,dy=e.clientY-cy;const m=Math.hypot(dx,dy),R=r.width/2;if(m>R){dx=dx/m*R;dy=dy/m*R}joy.x=dx/R;joy.y=dy/R;kn.style.transform=`translate(${dx}px,${dy}px)`}
sw.addEventListener('pointerdown',e=>{joyId=e.pointerId;sw.setPointerCapture(e.pointerId);joyMove(e);e.preventDefault()});
sw.addEventListener('pointermove',e=>{if(e.pointerId===joyId)joyMove(e)});
const joyEnd=e=>{if(e.pointerId===joyId){joyId=null;joy.x=joy.y=0;kn.style.transform='translate(0,0)'}};
sw.addEventListener('pointerup',joyEnd);sw.addEventListener('pointercancel',joyEnd);
addEventListener('keydown',e=>{keys[e.key.toLowerCase()]=true;if((e.key==='Enter'||e.key===' ')&&dlgOpen)nextLine()});
addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=false});
function inputVec(){
 let x=joy.x,y=joy.y;
 if(keys['arrowleft']||keys['a'])x-=1;if(keys['arrowright']||keys['d'])x+=1;
 if(keys['arrowup']||keys['w'])y-=1;if(keys['arrowdown']||keys['s'])y+=1;
 const m=Math.hypot(x,y);if(m>1){x/=m;y/=m}return [x,y,Math.min(m,1)];
}

// ---------- loop ----------
const clock=new THREE.Clock();
let started=false,curAct='Idle',flashT=0,accStep=0,slowT=0,fpsAcc=0,fpsN=0,quality=2,camInit=false;
function setAct(n){if(curAct===n)return;const a=player.model.acts;const to=a[n],from=a[curAct];to.reset().play();from&&to.crossFadeFrom(from,0.2,false);curAct=n}
function collide(p){
 for(const c of colliders){
  const cx=Math.max(c.x0,Math.min(p.x,c.x1)),cz=Math.max(c.z0,Math.min(p.z,c.z1));
  const dx=p.x-cx,dz=p.z-cz,d=Math.hypot(dx,dz),R=0.5;
  if(d<R){if(d>0.0001){p.x=cx+dx/d*R;p.z=cz+dz/d*R}else{p.x=c.x0-R}}
 }
}
function update(dt){
 // player
 if(started&&!dlgOpen&&stage<6){
  const [ix,iy,mag]=inputVec();
  if(player.knock>0){player.knock-=dt;player.pos.addScaledVector(player.vel,dt);player.vel.multiplyScalar(0.9)}
  else if(mag>0.08){
   const sp=mag>0.75?6.5:3.2*(mag/0.75)+0.8;
   const nx=player.pos.x+ix*sp*dt,nz=player.pos.z+iy*sp*dt;
   accStep+=sp*dt;if(accStep>0.8){steps++;accStep=0;$('steps').textContent=steps}
   player.pos.x=nx;player.pos.z=nz;
   const ty=Math.atan2(ix,iy);let d=ty-player.yaw;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;player.yaw+=d*Math.min(1,dt*12);
   setAct(mag>0.75?'Run':'Walk');
  } else setAct('Idle');
  collide(player.pos);
  player.pos.x=Math.max(-LIM,Math.min(LIM,player.pos.x));player.pos.z=Math.max(-LIM,Math.min(LIM,player.pos.z));
 } else if(started){setAct('Idle')}
 player.model.root.position.copy(player.pos);player.model.root.rotation.y=player.yaw;
 // NPC proximity
 if(started&&!dlgOpen&&stage<6){
  for(const n of npcs){
   const d=Math.hypot(n.pos.x-player.pos.x,n.pos.z-player.pos.z);
   if(d<3.2){if(!n.near){n.near=true;// face player
     n.obj.root.rotation.y=Math.atan2(player.pos.x-n.pos.x,player.pos.z-n.pos.z);talk(n)}}
   else if(d>6)n.near=false;
  }
  if(stage===0&&Math.hypot(pickup.position.x-player.pos.x,pickup.position.z-player.pos.z)<3.2&&!hay){hay=true;give('hay');stage=1;pickup.visible=false;pickup.userData.lb.visible=false;say('انت',['لقيت حزمة برسيم طازة 🌾','دلوقتي روح لعم حسن البقال في البلد.'])}
  const dt2=Math.hypot(tentPos.x-player.pos.x,tentPos.z-1.5-player.pos.z);
  if(dt2<7){if(!tentNear){tentNear=true;if(stage===5)win();else say('الشادر',['الشادر مقفول. لسه ناقص حاجات، اسأل الناس في البلد.'])}}else if(dt2>10)tentNear=false;
 }
 // cars
 for(const c of cars){
  // slow down if car ahead in same lane
  let sp=c.base;
  for(const o of cars){if(o===c||o.axis!==c.axis||o.fixed!==c.fixed)continue;let gap=(o.t-c.t)*c.dir;if(gap<0)gap+=LIM*2+10;if(gap<9)sp=Math.min(sp,Math.max(2,o.speed-1))}
  c.speed+=(sp-c.speed)*Math.min(1,dt*2);
  c.t+=c.dir*c.speed*dt;if(c.t>LIM+6)c.t=-LIM-6;if(c.t<-LIM-6)c.t=LIM+6;
  const h=c.holder;
  if(c.axis==='x'){h.position.set(c.t,0,c.fixed);h.rotation.y=(c.dir>0?Math.PI/2:-Math.PI/2)+c.yawOff}
  else{h.position.set(c.fixed,0,c.t);h.rotation.y=(c.dir>0?0:Math.PI)+c.yawOff}
  // hit player
  const dx=player.pos.x-h.position.x,dz=player.pos.z-h.position.z;
  const lx=c.axis==='x'?Math.abs(dx):Math.abs(dz),lz=c.axis==='x'?Math.abs(dz):Math.abs(dx);
  if(started&&player.knock<=0&&lx<2.6&&lz<1.6){
   player.knock=0.5;const m=Math.hypot(dx,dz)||1;player.vel.set(dx/m*9,0,dz/m*9);flashT=1;$('flash').style.opacity=1;
  }
 }
 if(flashT>0){flashT-=dt;if(flashT<=0)$('flash').style.opacity=0}
 // pedestrians
 for(const w of walkers){
  w.t+=w.dir*w.speed*dt;if(w.t>w.rt.b){w.t=w.rt.b;w.dir=-1}if(w.t<w.rt.a){w.t=w.rt.a;w.dir=1}
  const r=w.h.root;
  if(w.rt.ax==='z'){r.position.set(w.rt.f,0,w.t);r.rotation.y=w.dir>0?0:Math.PI}else{r.position.set(w.t,0,w.rt.f);r.rotation.y=w.dir>0?Math.PI/2:-Math.PI/2}
  
 }
 for(const n of npcs){n.label.visible=Math.hypot(n.pos.x-player.pos.x,n.pos.z-player.pos.z)<14}
 // beacon & markers
 if(beacon){
  const tp=targetPos();if(stage<6){beacon.visible=true;beacon.position.set(tp.x,7,tp.z)}else beacon.visible=false;
  const t=performance.now()/1000;beacon.material.opacity=0.25+0.12*Math.sin(t*3);
  if(pickup&&pickup.visible)pickup.material.opacity=0.3+0.12*Math.sin(t*3);
  if(stage===0)beacon.visible=false;
  // arrow
  const dx=tp.x-player.pos.x,dz=tp.z-player.pos.z;$('arrow').style.transform=`rotate(${Math.atan2(dx,-dz)}rad)`;
 }
 for(const m of mixers)m.update(dt);
 // camera
 const tx=player.pos.x,tz=player.pos.z;
 const por=innerWidth/innerHeight<0.8;const off=new THREE.Vector3(0,+(QS.get('h')||(por?17:14)),+(QS.get('b')||(por?10:8)));
 const goal=new THREE.Vector3(tx,0,tz).add(off);
 if(!camInit){camera.position.copy(goal);camInit=true}else camera.position.lerp(goal,Math.min(1,dt*5));
 camera.lookAt(camera.position.x,1.5,camera.position.z-off.z);
 sun.position.set(tx+30,50,tz+20);sun.target.position.set(tx,0,tz);
}
let tentNear=false;
function frame(){
 requestAnimationFrame(frame);
 const dt=Math.min(clock.getDelta(),0.05);
 if(!player.model)return;
 update(dt);
 renderer.render(scene,camera);
 // adaptive quality
 fpsAcc+=dt;fpsN++;
 if(fpsAcc>2){const fps=fpsN/fpsAcc;fpsAcc=0;fpsN=0;
  if(started&&fps<28){
   if(quality===2){quality=1;renderer.shadowMap.enabled=false;scene.traverse(o=>{if(o.material)o.material.needsUpdate=true})}
   else if(quality===1&&pr>1){quality=0;pr=1;renderer.setPixelRatio(1);resize()}
  }
 }
}

// ---------- boot ----------
function startGame(fresh){
 $('intro').style.display='none';started=true;ui();
 if(fresh){say('الراوي',['صباح الخير يا '+name+' في بيجام 🌴','الناس بتجهز لفرحة في الشادر اللي في آخر الشارع، بس لسه ناقص حاجات.','الجويستيك على الشمال للمشي، وامشي ناحية أي حد عشان تكلمه. خلي بالك من العربيات!','ابدأ بالغيط اللي في الركن الشمالي الغربي، فيه نور أصفر ✨'])}
 save();
}
init().then(()=>{
 let saved=null;try{saved=JSON.parse(localStorage.getItem('bigam3d_save'))}catch(e){}
 const go=$('go');go.disabled=false;go.textContent='ابدأ المغامرة';
 if(saved&&saved.stage<6){
  $('nm').value=saved.name;go.textContent='كمّل المغامرة';
  go.onclick=()=>{name=saved.name;stage=saved.stage;steps=saved.steps;hay=saved.hay;inv=saved.inv;player.pos.set(saved.x,0,saved.z);if(hay){pickup.visible=false;pickup.userData.lb.visible=false}startGame(false)};
  const nb=document.createElement('button');nb.textContent='ابدأ من الأول';nb.className='btn';nb.style.cssText='font-size:15px;padding:8px 18px';nb.onclick=()=>{localStorage.removeItem('bigam3d_save');location.reload()};$('intro').insertBefore(nb,$('install'));
 } else go.onclick=()=>{name=$('nm').value.trim()||'يا بطل';startGame(true)};
 if(QS.get('auto')){name='ياسين';startGame(!QS.get('nodlg'))}
 frame();
 setInterval(()=>{if(started&&stage<6)save()},4000);
}).catch(e=>{$('go').textContent='حصل خطأ في التحميل: '+e.message});
$('again').onclick=()=>{$('win').style.display='none';location.reload()};
let dp;addEventListener('beforeinstallprompt',e=>{e.preventDefault();dp=e;const b=$('install');b.style.display='block';b.onclick=()=>dp.prompt()});
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
window.__g={player,cars,walkers,npcs,get stage(){return stage},set stage(v){stage=v},camera,scene,THREE,teleport:(x,z)=>player.pos.set(x,0,z),setHay(){hay=true}};
