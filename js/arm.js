import * as T from "./three.module.min.js";

const host = document.querySelector(".machine");
const canvas = host.querySelector("canvas");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const toggle = host.querySelector("button");
const scene = new T.Scene();
const camera = new T.OrthographicCamera(-3.3, 3.3, 2.85, -2.85, .1, 60);
camera.position.set(3, 4.8, 12);
camera.lookAt(-.2, 1.95, 0);
const renderer = new T.WebGLRenderer({ canvas, antialias:true, alpha:true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const metal = (color, metalness=.36) => new T.MeshStandardMaterial({color, metalness, roughness:.34});
const shell = metal(0xe6e4ff), base = metal(0x282343), rubber = metal(0x100f20,.12);
const violet = metal(0x8147ef), steel = metal(0xabb5e3,.6);
const led = new T.MeshBasicMaterial({color:0x53ffff});
function attach(parent,object,x,y,z) {
  parent.add(object);
  object.position.set(x,y,z);
  return object;
}
const group = (parent,x=0,y=0,z=0) => attach(parent,new T.Group(),x,y,z);
const mesh = (parent,geom,mat,x,y,z) => attach(parent,new T.Mesh(geom,mat),x,y,z);
const block = (p,m,x,y,z,w,h,d) => mesh(p,new T.BoxGeometry(w,h,d),m,x,y,z);
function drum(p,m,x,y,z,r,h,side=false,top=r) {
  const part = mesh(p,new T.CylinderGeometry(top,r,h,48),m,x,y,z);
  if (side) part.rotation.x = Math.PI/2;
  return part;
}
scene.add(new T.HemisphereLight(0xfffaff,0x897de8,1.7));
function light(c,i,x,y,z) { attach(scene,new T.DirectionalLight(c,i),x,y,z); }
light(0xfff7ff,2.6,4,8,5);
light(0x9360ff,5,-4,3,-3);
light(0x68ecff,2.2,5,2,-3);
const floor = group(scene,0,0,0);
for (const r of [1.5,2.14,2.22,2.8]) {
  const ring = mesh(floor,new T.RingGeometry(r,r+.009,128),new T.MeshBasicMaterial({
    side:T.DoubleSide,color:0x9b84ff,transparent:true,opacity:.45
  }),0,0,0);
  ring.rotation.x = -Math.PI/2;
}
for(let i=0;i<64;i++){
  const tick=group(floor);
  tick.rotation.y=i*Math.PI/32;
  block(tick,i%8?base:violet,0,0,2.32,.014,.012,i%8?.06:.16);
}
const robot=group(scene,-.95,0,0);
for(const [m,y,r,h,t] of [[rubber,.08,.98,.16],[steel,.19,.91,.09],[base,.28,.8,.14],[led,.36,.76,.028],[violet,.46,.76,.17,.65],[shell,.69,.65,.32,.49],[rubber,.89,.48,.1]]) drum(robot,m,0,y,0,r,h,false,t);
function joint(p,r){
  drum(p,rubber,0,0,0,r,r*1.85,true);
  for(const side of [-1,1]){
    const z = v => side*r*v;
    for(const [m,d,a,h] of [[shell,.92,1.02,.3],[base,1.1,.85,.15],[violet,1.21,.66,.1],[steel,1.29,.5,.08],[rubber,1.36,.39,.08],[led,1.41,.21,.025]]){
      drum(p,m,0,0,z(d),r*a,r*h,true);
    }
    for(let i=0;i<8;i++)drum(p,steel,.75*r*Math.cos(i*Math.PI/4),.75*r*Math.sin(i*Math.PI/4),z(1.19),.042*r,.05*r,true);
  }
}
function link(p,len,r){
  drum(p,shell,0,len/2,0,r,len,false,r*.76);
  for(const [h,m,size] of [[.19,base,.13],[.23,violet,.025],[.78,steel,.2],[.84,rubber,.09]]){
    drum(p,m,0,len*h,0,r*(1.08-h*.24),size);
  }
  for(const side of [-1,1]){
    const plate=block(p,base,0,len*.49,side*r*.88,r*.97,len*.44,.07);
    plate.rotation.x=-side*Math.atan(.24*r/len);
    for(let i=0;i<5;i++)block(p,i===4?led:steel,0,len*(.37+i*.04),side*(r*(.92-i*.01)+.04),r*.51,.033,.03);
  }
  const path = new T.CatmullRomCurve3([[0,.12,0],[-r*1.53,.5,0],[-r*1.42,len-.48,0],[0,len-.1,0]].map(v=>new T.Vector3(...v)));
  mesh(p,new T.TubeGeometry(path,36,.055,10,false),rubber,0,0,0);
}
const shoulder=group(robot,0,1.1);
joint(shoulder,.5);link(shoulder,2.48,.38);
const elbow=group(shoulder,0,2.48);
joint(elbow,.405);link(elbow,2.85,.31);
const wrist=group(elbow,0,2.85);
joint(wrist,.3);
drum(wrist,steel,0,-.37,0,.16,.4);
drum(wrist,base,0,-.58,0,.28,.17);
drum(wrist,led,0,-.67,0,.24,.03);
block(wrist,violet,0,-.76,0,.89,.16,.33);
for(const side of [-1,1]){
  block(wrist,steel,side*.39,-1,0,.1,.43,.25);
  block(wrist,rubber,side*.34,-1.18,0,.12,.21,.24);
}
const payload=block(wrist,violet,0,-1.17,0,.56,.56,.56);
payload.add(new T.LineSegments(new T.EdgesGeometry(payload.geometry),new T.LineBasicMaterial({color:0x96fbff})));
attach(wrist,new T.PointLight(0x734fff,1.7,2),0,-1.54,.5);

let yaw=0, drag=null, playing=!reduced.matches, visible=false, frame=0, time=0, last=0;
function draw(){
  robot.rotation.y=yaw+.17*Math.sin(time*.74);
  shoulder.rotation.z=.34+.16*Math.cos(time*.85);
  elbow.rotation.z=-shoulder.rotation.z-1.73+.16*Math.sin(time*.85);
  wrist.rotation.z=-shoulder.rotation.z-elbow.rotation.z;
  renderer.render(scene,camera);
}
function loop(now){
  frame=0;
  time+=Math.min(.05,(now-last)/1000);
  last=now;
  draw();
  frame=requestAnimationFrame(loop);
}
function sync(){
  toggle.textContent=playing?"Ⅱ  Pause":"▶  Play";
  if(visible && playing && !document.hidden && drag===null){
    if(!frame)frame=requestAnimationFrame(loop);
  } else {cancelAnimationFrame(frame);frame=0;}
}
new ResizeObserver(()=>{
  renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);
  draw();
}).observe(canvas);
new IntersectionObserver(([e])=>{visible=e.isIntersecting;sync()}).observe(host);
document.addEventListener("visibilitychange",sync);
toggle.onclick=()=>{playing=!playing;sync()};
canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId);
  drag=e.clientX;sync();
};
canvas.onpointermove=e=>{
  if(drag===null)return;
  yaw=T.MathUtils.clamp(yaw+(e.clientX-drag)*.011,-1.26,1.26);
  drag=e.clientX;draw();
};
canvas.onlostpointercapture=()=>{drag=null;sync()};
canvas.onkeydown=e=>{
  if(!["ArrowLeft","ArrowRight","Home"].includes(e.key))return;
  e.preventDefault();
  yaw=e.key==="Home"?0:T.MathUtils.clamp(yaw+(e.key==="ArrowLeft"?-.15:.15),-1.26,1.26);
  draw();
};
reduced.onchange=()=>{playing=!reduced.matches;sync()};
draw();
host.classList.add("ready");
