const T=THREE,$=id=>document.getElementById(id);
const {PI,sin,cos,min,max,sqrt,pow,abs,hypot,atan2,exp,floor,round}=Math, TAU=2*PI;
const clamp=(x,a,b)=>max(a,min(b,x)),mix=(a,b,t)=>a+(b-a)*t,smooth=(a,b,t)=>{t=clamp((t-a)/(b-a),0,1);return t*t*(3-2*t)};
let seed=settings.seed;
function rand(a=0,b=1){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return a+(b-a)*(seed/4294967296)}
const pick=a=>a[floor(rand(0,a.length))], V=(...a)=>new T.Vector3(...a),C=c=>new T.Color(c);
const canvas=$('world'),stage=$('stage'),panel=$('panel');
const campDistance=(x,z)=>campOrigin?hypot(x-campOrigin.x,z-campOrigin.z):Infinity;
const campPoint=([x,z])=>[x+campOrigin.x,z+campOrigin.z];
let campRoot;
let world,cam,renderer,sun,hero,room=false,paused=false,mode='menu',time=0,frameN=0,lightFire,home,openChest,interiorLamp;
const animations=[],npcs=[],spots=[],solids=[],occluders=[],obstacles=[],keys=new Set();
const materials=new Map(),assets3={},gold=0xe6b457,brass=0xc38a3f,dark=0x39251d,wood=0x8c5031,oak=0xab6d3e,ivory=0xffe6af,teal=0x106167,iron=0x483e36;
function texture(w,h,draw,wrap=true){
 const s=document.createElement('canvas');s.width=w;s.height=h;
 const ctx=s.getContext('2d');draw(ctx,w,h);
 const tex=new T.CanvasTexture(s);tex.colorSpace=T.SRGBColorSpace;
 if(wrap)tex.wrapS=tex.wrapT=T.RepeatWrapping;
 tex.anisotropy=4;return tex
}
function mat(c){
 if(c?.isMaterial)return c;
 let [color,name]=Array.isArray(c)?c:[c,''];
 if(!materials.has(name+color))materials.set(name+color,new T.MeshLambertMaterial({color,map:assets3[name]||null,side:T.DoubleSide}));
 return materials.get(name+color)
}
const tim=c=>[c,'grain'],cloth=c=>[c,'fabric'],metal=c=>[c,'metal'];
function add(g,o,x=0,y=0,z=0){g.add(o);o.position.set(x,y,z);return o}
function group(g,x,y,z,angle=0){let a=add(g,new T.Group(),x,y,z);a.rotation.y=angle;return a}
function mesh(g,geo,c,x,y,z,shadow=true){
 let a=add(g,new T.Mesh(geo,mat(c)),x,y,z);a.castShadow=shadow;a.receiveShadow=true;return a
}
const cube=new T.BoxGeometry(1,1,1),sphere=new T.SphereGeometry(1,12,9),rough=new T.DodecahedronGeometry(1,0),rocky=new T.IcosahedronGeometry(1,1),plane=new T.PlaneGeometry(1,1);
function shaped(g,geo,c,x,y,z,w,h,d,sh=true){
 const a=mesh(g,geo,c,x,y,z,sh);a.scale.set(w,h,d);return a
}
function box(g,c,x,y,z,w,h,d,sh){return shaped(g,cube,c,x,y,z,w,h,d,sh)}
function ball(g,c,x,y,z,w,h=w,d=w,geo=sphere,sh){return shaped(g,geo,c,x,y,z,w,h,d,sh)}
function rod(g,c,x,y,z,r,h,rt=r,n=10,sh){return mesh(g,new T.CylinderGeometry(rt,r,h,n),c,x,y,z,sh)}
function beam(g,c,a,b,r,rt=r,n=8){
 const p=V(...a),q=V(...b),v=q.clone().sub(p),m=p.add(q).multiplyScalar(.5);
 const obj=n===4?box(g,c,m.x,m.y,m.z,r,v.length(),rt):rod(g,c,m.x,m.y,m.z,r,v.length(),rt,n);
 obj.quaternion.setFromUnitVectors(V(0,1,0),v.normalize());
 return obj
}
function cable(g,c,points,r,n=5){
 let path=new T.CatmullRomCurve3(points.map(x=>V(...x)));
 return mesh(g,new T.TubeGeometry(path,points.length*3,r,n,false),c)
}
function hoop(g,c,x,y,z,r,t,ys=1){
 const m=mesh(g,new T.TorusGeometry(r,t,5,24),c,x,y,z);
 m.scale.y=ys;return m
}
function geo(pos,idx,uv,colors,norm){
 const o=new T.BufferGeometry(),attr=(k,v,size=3)=>o.setAttribute(k,new T.Float32BufferAttribute(v,size));
 attr('position',pos);if(idx)o.setIndex(idx);if(uv)attr('uv',uv,2);if(colors)attr('color',colors);
 if(norm)attr('normal',norm);else o.computeVertexNormals();
 return o
}
function surface(g,c,n,m,fn,sh=true,uvFn=null){
 const a=[],idx=[],uv=[];
 for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
  const u=i/n,v=j/m;a.push(...fn(u,v));uv.push(...(uvFn?uvFn(u,v):[u,1-v]));
  const k=j*(n+1)+i;
  if(i&&j)idx.push(k-n-2,k-n-1,k,k-n-2,k,k-1)
 }
 return mesh(g,geo(a,idx,uv),c,0,0,0,sh)
}
// Elliptical sections, measured from the ground up. Forward is local +Z.
function form(g,c,rings,n=16,flute=0){
 const a=[],uv=[],idx=[];
 for(let j=0;j<rings.length;j++){
  const [y,rx,rz,z=0,x=0]=rings[j];
  for(let i=0;i<=n;i++){
   const k=i+j*(n+1),t=i/n*TAU,f=1+flute*sin(7*t+.44*j);
   a.push(x+rx*sin(t)*f,y,z+rz*cos(t)*f);uv.push(i/n,j/(rings.length-1));
   if(i&&j)idx.push(k-n-2,k-n-1,k,k-n-2,k,k-1)
  }
 }
 for(let i=1,k=(rings.length-1)*(n+1);i<n-1;i++)idx.push(0,i+1,i,k,k+i,k+i+1);
 return mesh(g,geo(a,idx,uv),c)
}
// Pack rigid pieces sharing one texture into a single draw call per material.
const batches=new Map();
function pack(g,casting=true,swatch=null){
 const parts=new Map(),objs=[];
 g.updateWorldMatrix(true,true);
 const inv=g.matrixWorld.clone().invert();
 g.traverse(o=>{
  if(!o.isMesh||o.material.transparent||o.material.vertexColors||!o.material.isMeshLambertMaterial)return;
  const panel=swatch&&o.material.map!==assets3.metal?swatch(o.material):null;
  if(panel!==null)o.userData.swatch=panel;
  const key=(panel!==null?assets3.wardrobe.uuid:o.material.map?.uuid||'flat')+Boolean(casting&&o.castShadow);
  if(!parts.has(key))parts.set(key,[]);
  parts.get(key).push(o);objs.push(o)
 });
 const t=V(),mm=new T.Matrix4(),nm=new T.Matrix3();
 for(const [key,list] of parts){
  const pos=[],idx=[],uv=[],cols=[],norm=[],map=list[0].userData.swatch!==undefined?assets3.wardrobe:list[0].material.map;
  for(const a of list){
   mm.multiplyMatrices(inv,a.matrixWorld);nm.getNormalMatrix(mm);
   const p=a.geometry.attributes,k=pos.length/3,ix=a.geometry.index,c=a.material.color;
   for(let i=0;i<p.position.count;i++){
    t.fromBufferAttribute(p.position,i).applyMatrix4(mm);pos.push(t.x,t.y,t.z);
    t.fromBufferAttribute(p.normal,i).applyNormalMatrix(nm);norm.push(t.x,t.y,t.z);
    cols.push(c.r,c.g,c.b);
    if(map===assets3.wardrobe){
     const n=a.userData.swatch;
     const u=clamp(p.uv?.getX(i)??.5,0,1),v=clamp(p.uv?.getY(i)??.5,0,1);
     uv.push((n%4+.012+.976*u)/4,(1-floor(n/4)+.012+.976*v)/2);
    }else if(map?.userData.metres&&a.geometry===cube){
     // The unit box layout is ±X, ±Y, ±Z. Preserve grain and mortar scale on beams and caps.
     const size=map.userData.metres,{x,y,z}=a.scale;
     const w=i<8?z:x,h=i>=8&&i<16?z:y;
     const u=p.uv.getX(i)*w/size,v=p.uv.getY(i)*h/size;
     if(map.userData.finish==='timber'&&w>h)uv.push(v,u);
     else uv.push(u,v);
    }else if(map)uv.push(p.uv.getX(i),p.uv.getY(i))
   }
   if(ix)for(let i=0;i<ix.count;i++)idx.push(k+ix.getX(i));
   else for(let i=0;i<p.position.count;i++)idx.push(k+i)
  }
  if(!batches.has(key)){
   const finish=new T.MeshPhongMaterial({map,vertexColors:true,side:T.DoubleSide,
    shininess:map===assets3.metal?28:12,specular:map===assets3.metal?0xa9adbe:map===assets3.grain?0x1d1412:0x1d1b19});
   // Reuse the grain and mortar values as relief without extra image assets.
   if(map){
    const relief=map===assets3.bark?.034:map===assets3.grain?.009:
     [assets3.fieldstone,assets3.paving,assets3.pantile,assets3.shakes,assets3.lapboard].includes(map)?.024:0;
    if(relief){finish.bumpMap=map;finish.bumpScale=relief}
   }
   if(map&&[assets3.paving,assets3.pantile,assets3.shakes,assets3.fieldstone].includes(map)){
    finish.onBeforeCompile=s=>{
     s.uniforms.wet=wetness;
     s.fragmentShader='uniform float wet;\n'+s.fragmentShader.replace('#include <normal_fragment_maps>',
      '#include <normal_fragment_maps>\nfloat damp=wet*smoothstep(.15,.83,(vec4(normal,0.)*viewMatrix).y); diffuseColor.rgb*=1.-.24*damp; specularStrength+=2.4*damp;');
    };
   }
   if(map?.userData.finish)applyFinish(finish,map);
   batches.set(key,finish);
  }
  mesh(g,geo(pos,idx,map?uv:null,cols,norm),batches.get(key),0,0,0,casting&&list[0].castShadow)
 }
 for(const o of objs)o.removeFromParent()
}
function shadow(g,x,z,w,d,opacity=.55,y=.018){
 const m=new T.MeshBasicMaterial({map:assets3.ao,color:0x241322,transparent:true,opacity,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
 const a=shaped(g,plane,m,x,y,z,w, d,1,false);a.rotation.x=-PI/2;return a
}
function point(g,x,z){
 g.updateWorldMatrix(true,false);const p=V(x,0,z).applyMatrix4(g.matrixWorld);return [p.x,p.z]
}
function solid(g,x,z,w,d,h=3,blockCam=true){
 const [cx,cz]=point(g,x,z),a=new T.Euler().setFromQuaternion(g.getWorldQuaternion(new T.Quaternion()),'YXZ').y;
 const rec={x:cx,z:cz,w:w*.5,d:d*.5,c:cos(a),s:sin(a),h,base:g.matrixWorld.elements[13]};
 solids.push(rec);if(blockCam)occluders.push(rec);return rec
}
function interact(g,x,z,range,label,action,r=0){
 const [X,Z]=point(g,x,z);const spot={x:X,z:Z,range,label,action,r};spots.push(spot);return spot
}
function makeTextures(){
 assets3.grain=texture(256,512,(c,w,h)=>{
  c.fillStyle='#efe4d5';c.fillRect(0,0,w,h);
  for(let i=0;i<1550;i++){
   c.strokeStyle=rand()<.4?'rgba(255,255,255,.32)':'rgba(82,40,30,'+rand(.025,.24)+')';c.lineWidth=rand(.24,2.8);
   const x=rand(-6,w+6),y=rand(-100,h);c.beginPath();c.moveTo(x,y);
   c.bezierCurveTo(x+rand(-7,7),y+90,x+rand(-3,4),y+120,x+1,y+rand(58,285));c.stroke()
  }
 });
 assets3.fabric=texture(256,256,(c,w,h)=>{
  c.fillStyle='#f6eee7';c.fillRect(0,0,w,h);
  for(let i=0;i<w;i++){
   c.fillStyle='rgba(87,51,30,'+rand(0,.15)+')';c.fillRect(i,0,.8,w);c.fillRect(0,i,w,.8)
  }
  for(let i=0;i<8000;i++){c.fillStyle=rand()<.4?'#471a0714':'#ffffff65';c.fillRect(rand(0,w),rand(0,w),rand(.4,2.2),1)}
 });
 assets3.metal=texture(32,32,c=>{c.fillStyle='#eee';c.fillRect(0,0,32,32)});
 assets3.ao=texture(128,128,c=>{
  const g=c.createRadialGradient(64,64,0,64,64,64);
  for(let [t,a] of [[0,1],[.35,.8],[.68,.29],[1,0]])g.addColorStop(t,'rgba(255,255,255,'+a+')');
  c.fillStyle=g;c.fillRect(0,0,128,128)
 },false);
 assets3.star=texture(512,768,(c,w,h)=>{
  const grad=c.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#062b31');grad.addColorStop(.52,'#126471');grad.addColorStop(1,'#063238');c.fillStyle=grad;c.fillRect(0,0,w,h);
  for(let i=0;i<w;i++){
   c.fillStyle='rgba(0,10,26,'+(.065+.054*sin(i*.074)+rand(0,.12))+')';c.fillRect(i,0,1,h)
  }
  c.strokeStyle='#daa54c';c.fillStyle='#fbe097';
  for(let i of [9,20,37]){c.lineWidth=i===20?7:2;c.strokeRect(i,i,w-2*i,h-2*i)}
  c.translate(w*.5,h*.48);
  for(let r of [109,121,139]){
   c.lineWidth=r===121?7:2;c.beginPath();c.arc(0,0,r,0,TAU);c.stroke()
  }
  for(let i=0;i<8;i++){
   c.rotate(PI/4);c.save();if(i%2===0)c.scale(.6,.65);
   c.beginPath();c.moveTo(0,-195);c.lineTo(24,-23);c.lineTo(0,0);c.lineTo(-24,-23);c.closePath();c.fill();
   c.fillStyle='#bb7431';c.beginPath();c.moveTo(0,-188);c.lineTo(21,-24);c.lineTo(0,0);c.fill();c.restore()
  }
  for(let sign of [-1,1]){c.save();c.scale(1,sign);for(let i=-1;i<=1;i++){c.save();c.translate(i*53,250);c.scale(1,i?.82:2);c.rotate(PI/4);c.fillRect(-10,-10,20,20);c.restore()}c.restore()}
  c.resetTransform();for(let i=0;i<23000;i++){c.fillStyle=rand()<.5?'#ffffff16':'#080a162e';c.fillRect(rand(0,w),rand(0,h),2,2)}
 });
}
// Prepare one example of each material under the real lights and output
// target. Instanced and skinned geometry need different shader programs.
// The temporary group only references the examples, never reparents them.
let shadersPrepared=false;
function paintWorld(r,scene,camera){
 r.render(scene,camera);
 if(shadersPrepared||scene!==world)return;
 shadersPrepared=true;
 if(!r.compileAsync||!r.extensions.has('KHR_parallel_shader_compile'))return;
 const samples=new T.Group(),seen=new Set();
 scene.traverse(o=>{
  if(!o.material||!(o.isMesh||o.isPoints||o.isSprite))return;
  const variant=o.isInstancedMesh?(o.instanceColor?'tinted':'plain'):o.type;
  const tag=o.material.id+' '+variant;
  if(seen.has(tag))return;
  seen.add(tag);samples.children.push(o);
 });
 // A browser driver may reject a warmup. Keep ordinary first-use compilation.
 try{r.compileAsync(samples,camera,scene).catch(error=>diagnostics.failure(error,'shader warmup'))}
 catch(error){diagnostics.failure(error,'shader warmup')}
}
// Reuse a recent shadow map only while the sun and its focus stay close.
// Keep the interval independent of water visibility and reflection quality.
const shadowFocus=V(),shadowLight=V();
let shadowTime=-1,shadowTexture=null;
function drawScene(withWater=false){
 content.prepareView?.(cam);
 const {info,shadowMap}=renderer,reset=info.autoReset,auto=shadowMap.autoUpdate;
 const update=world.matrixWorldAutoUpdate,sunPower=sun.intensity,sunAuto=sun.shadow.autoUpdate;
 // With no shadow map to block direct light, a roof still shades its room.
 sun.intensity*=1-climate.insideLight*(shadowMap.enabled?.12:.78);
 if(reset){info.reset();info.autoReset=false}
 try{
  // Dormant districts and hidden interiors retain their local poses.
  // Refresh a root and all its descendants as soon as it becomes visible.
  // Both cameras can then use the same world transforms for this frame.
  if(update){
   world.updateWorldMatrix(false,false);
   for(const root of world.children)if(root.visible)root.updateMatrixWorld(true);
   world.matrixWorldAutoUpdate=false;
  }
  updateLampLights();
  if(withWater)reflectWater();
  const age=time-shadowTime;
  const reusable=mode==='play'&&!worldTools.moving&&sun.shadow.map&&sun.shadow.map===shadowTexture&&
   age>=0&&age<1/30-.001&&shadowFocus.distanceToSquared(sun.target.position)<.36&&
   shadowLight.distanceToSquared(sun.position)<.49;
  if(shadowMap.enabled&&auto&&reusable){
   if(lampLights[0]?.shadow.needsUpdate)sun.shadow.autoUpdate=false;
   else shadowMap.autoUpdate=false;
  }
  if(content.drawScene)content.drawScene(renderer,world,cam);
  else paintWorld(renderer,world,cam);
  if(shadowMap.enabled&&shadowMap.autoUpdate&&sun.shadow.autoUpdate){
   shadowTime=mode==='play'?time:-1;
   shadowTexture=sun.shadow.map;
   shadowFocus.copy(sun.target.position);shadowLight.copy(sun.position);
  }
 }finally{
  sun.intensity=sunPower;sun.shadow.autoUpdate=sunAuto;
  world.matrixWorldAutoUpdate=update;
  shadowMap.autoUpdate=auto;info.autoReset=reset;
 }
}
// The synchronous entry is also used by simulations and audio tests.
function setup(){for(const stage of setupStages()){}}
function* setupStages(){
 renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
 canvas.addEventListener('webglcontextrestored',()=>{shadowTexture=null;shadersPrepared=false});
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 world=new T.Scene();world.background=C(0x9bdcff);world.fog=atmosphere.createFog();
 cam=new T.PerspectiveCamera(59,1,.055,1500);
 world.add(new T.HemisphereLight(0xe5f1ff,0xffd5bb,1.62));
 sun=add(world,new T.DirectionalLight(0xffedc4,2.78),-25,33,-16);
 sun.castShadow=true;world.add(sun.target);
 const fill=add(world,new T.DirectionalLight(0xfff2d6,.62),12,18,24);
 Object.assign(sun.shadow.camera,{left:-23,right:23,top:23,bottom:-23,near:1,far:83});
 sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0003;sun.shadow.normalBias=.021;
 if(campOrigin)campRoot=group(world,campOrigin.x,0,campOrigin.z);
 yield 'Preparing materials';
 makeTextures();wardrobeTextures();woodlandTextures();sky();
 // Generation order and random draws are part of existing save compatibility.
 yield 'Building the landscape';
 content.buildLandscape();
 distantLandscape();
 yield 'Placing residents';
 content.populate();
 livingWorld();
 initCombat();
 placeResources();
 yield 'Lighting the landmarks';
 content.buildLandmarks();
 prepareLampLights();
 bindHomeBeds();
 if(playerStart.name!==campOrigin?.name){
  // Wait for scenery, carts and collision volumes before choosing the final footing.
  const p=hero.body.position,point=landingPoint(playerStart.x,playerStart.z);
  if(!point)throw Error('No safe start at '+playerStart.name);
  [playerStart.x,playerStart.z]=point;
  p.set(point[0],landingHeight(...point),point[1]);
  travel(p);updateClimate(time,0);
 }
}

// The selected package runs in a nested scope. Shared code can only see its
// exported data and hooks. These arrays are owned by this playthrough.
const campOrigin=settings.camp, mapLimit=settings.limit, waterLevel=settings.waterLevel;
const campSpawn=campOrigin&&{
 x:campOrigin.x+settings.spawn.x,z:campOrigin.z+settings.spawn.z,
 facing:settings.spawn.facing*PI/180
};
// Resolve the front step in the same local axes as the house and its door.
const residence=(()=>{
 if(campOrigin)return {...campSpawn,name:campOrigin.name,marker:campOrigin};
 if(settings.lodging){
  const {name,x,z,facing}=settings.lodging;
  return {name,district:name,x,z,facing:facing*PI/180,marker:{x,z}};
 }
 const spec=settings.realm.home;
 const s=settings.settlements.find(s=>s.saveId===spec.site);
 const lot=s.layout.lots.find(p=>p.playerHome);
 const a=s.angle+lot.a*PI/180,offset=lot.d+1.6;
 const marker={x:s.x+lot.x*cos(s.angle)+lot.z*sin(s.angle),z:s.z-lot.x*sin(s.angle)+lot.z*cos(s.angle)};
 return {name:lot.name,district:s.name,marker,x:marker.x+sin(a)*offset,z:marker.z+cos(a)*offset,facing:a+PI};
})();
// The camp is a destination in its own right. An opening can instead be
// anchored to a district or landmark, in its local frame of reference.
const playerStart=(()=>{
 if(settings.lodging)return {...settings.spawn,facing:settings.spawn.facing*PI/180};
 const start=settings.realm?.start;
 if(!start||start.site==='camp'||start.site==='home')return {...residence,name:residence.district||residence.name};
 const site=[...settings.settlements,...settings.realm.landmarks].find(s=>s.saveId===start.site);
 const a=site.angle||0,{x,z,facing}=start;
 return {name:site.name,x:site.x+x*cos(a)+z*sin(a),z:site.z-x*sin(a)+z*cos(a),facing:a+facing*PI/180};
})();
const shelters=[];
const storageKey=suffix=>settings.legacyStorage?'dawnmere.'+suffix:'dawnmere.world.'+settings.id+'.'+suffix;
let content;
// Worlds with fixed channels supply a local surface, including dry ground
// below the lake level. Other worlds keep a single water plane.
function waterAt(x,z){return content?.terrain.water.height?.(x,z)??waterLevel}
function installWorld(definition){
 if(content)throw Error('Only one world can be loaded per game.');
 const check=(group,methods)=>{
  for(const name of methods.split(' '))if(typeof group?.[name]!=='function')
   throw Error('Missing world function '+settings.id+'.'+name);
 };
 check(definition,'buildLandscape populate buildRoutes dailyWorld encounters placeFinds buildLandmarks tradeRoad nearTradeRoad districtFor faceMeal groundHeight cameraLimit areaName drawChart destinations openingShots talk meal objective onChest');
 if(settings.outposts.length)check(definition,'registerSite');
 check(definition.persistence,'actor building places');
 check(definition.terrain,'shoals placeWildlife relief siteGround gradeLandmarks pathMask forestCover wetland pineBelt riverX roadDistance footpath clearing gardenAt landmarkAt shoreline');
 check(definition.places,'settlementName shelterAt upperWalls');
 if(!definition.terrain.water?.flow)throw Error('Missing water flow for '+settings.id);
 const {sites,landmarks}=definition.places;
 const names=new Set(),ids=new Set();
 for(const place of [...sites,...landmarks]){
  if(!place.saveId||ids.has(place.saveId)||!place.name||names.has(place.name)||!Number.isFinite(place.x)||!Number.isFinite(place.z)||
    max(abs(place.x),abs(place.z))>mapLimit||!(place.r>0)||typeof place.build!=='function')
   throw Error('Invalid or duplicate place in '+settings.id+' — '+place.name);
  if(place.layout&&[campOrigin,...sites,...landmarks].some(b=>b&&b!==place&&hypot(place.x-b.x,place.z-b.z)<place.r+(b.r??23)))
   throw Error('Settlement overlaps another site — '+place.name);
  ids.add(place.saveId);names.add(place.name);
 }
 const {quests,journalEntries}=definition.story;
 if(!quests.length||quests.length!==journalEntries.length||journalEntries.some(entry=>!entry))throw Error('Every quest needs a journal entry.');
 content=Object.freeze(definition);
 registerGoods(content.trade.goods);
}

// Independent deterministic streams keep placement independent of mesh detail and play time.
const generation=settings.generation;
const regions={
 temperate:{grass:0x95ac4c,grove:0x486736,snow:52,trees:48,leaf:1,showers:1,fog:1,light:0xfff0d7},
 northern:{grass:0x92a878,grove:0x395b50,snow:29,trees:39,leaf:.32,showers:1.13,fog:1.22,light:0xe9f2ff},
 dry:{grass:0xc2a75a,grove:0x75692e,snow:78,trees:42,leaf:1.24,showers:.27,fog:.25,light:0xffdfaf}
};
const biome={...regions[generation?.climate||'temperate'],...settings.altitudes};
function streamSeed(label,i=0,j=0){
 let h=settings.seed^0x811c9dc5;
 for(let k=0;k<label.length;k++)h=Math.imul(h^label.charCodeAt(k),16777619);
 h=Math.imul(h^i,0x85ebca6b)^Math.imul(j,0xc2b2ae35);
 h=Math.imul(h^(h>>>16),0x7feb352d);
 return (h^(h>>>15))>>>0;
}
function worldRandom(label,i,j){
 let state=streamSeed(label,i,j);
 return (lo=0,hi=1)=>{
  state=(Math.imul(state,1664525)+1013904223)>>>0;
  return lo+(hi-lo)*state/4294967296;
 };
}
function terrainSummary(){
 return {seed:settings.seed,resourceSeed:settings.resourceSeed,limit:mapLimit,profile:generation,
  dayMinutes:settings.clock.secondsPerHour*.4,
  settlements:content.places.sites.filter(s=>s.generated).map(s=>({id:s.saveId,x:s.x,z:s.z})),
  monsters:monsters.filter(n=>n.generated).length};
}

// Search outward from a dry pad for the nearest safe road connection.
// Authored places and routes have first claim on the land.
function generateSettlements(register){
 const {terrain,places:{sites,landmarks}}=content;
 for(const spec of settings.outposts){
  const random=worldRandom(spec.saveId),{r}=spec,bound=mapLimit-r-6;
  if([...sites,...landmarks].some(s=>s.saveId===spec.saveId||s.name===spec.name))
   throw Error('Duplicate generated site '+spec.saveId);
  let result;
  for(let trial=0;trial<950&&!result;trial++){
   const x=round(random(-bound,bound)),z=round(random(-bound,bound));
   if(campDistance(x,z)<r+90||terrain.shoreline(x,z)<r+14||
      sites.some(s=>hypot(s.x-x,s.z-z)<s.r+r+30)||landmarks.some(s=>hypot(s.x-x,s.z-z)<s.r+r+22))continue;
   const near=terrain.roadDistance(x,z);
   // Some world road queries cap their result at 20 m. Sample the footprint too.
   if(near<18)continue;
   const y=terrain.relief(x,z);
   if(y<waterLevel+2||y>30)continue;
   let clear=true;
   for(let u=-r;u<=r&&clear;u+=6)for(let v=-r;v<=r;v+=6){
    if(u*u+v*v>r*r)continue;
    if(terrain.roadDistance(x+u,z+v)<5||abs(terrain.relief(x+u,z+v)-y)>9){
     clear=false;break;
    }
   }
   if(!clear)continue;
   for(let distance=r+3;distance<=r+35&&!result;distance+=2){
    for(let k=0;k<48;k++){
     const angle=k*TAU/48,dx=-cos(angle),dz=sin(angle);
     const u=x+dx*distance,v=z+dz*distance;
     if(max(abs(u),abs(v))>mapLimit-3||terrain.roadDistance(u,v)>1.45||
        terrain.shoreline(u,v)<9||abs(terrain.relief(u,v)-y)>6||
        sites.some(s=>hypot(u-s.x,v-s.z)<s.r+6)||terrain.landmarkAt(u,v,6))continue;
     let open=true;
     for(let step=spec.layout.end;step<distance;step+=2){
      const a=x+dx*step,b=z+dz*step;
      if(terrain.shoreline(a,b)<5||terrain.landmarkAt(a,b,4)||abs(terrain.relief(a,b)-y)>9){
       open=false;break;
      }
     }
     if(!open)continue;
     result=plannedSite({...spec,x,z,y,angle,generated:true});
     const at=result.pathAt;
     result.approachLength=distance;
     result.pathAt=(a,b)=>{
      const [i,j]=result.local(a,b);
      const spur=hypot(i-clamp(i,-distance,-spec.layout.end),j)-1.5;
      return min(spur,at(a,b));
     };
     break;
    }
   }
  }
  if(result)register(result);
  else console.warn('No safe road approach for '+spec.name);
 }
}

// A fixed roster of hand-placed guardians coexists with optional wilderness lairs.
function generateLairs(){
 const {terrain,places:{sites,landmarks}}=content;
 for(let i=0;i<settings.wildMonsters;i++){
  const random=worldRandom('lair',i),bound=mapLimit-29;
  for(let trial=0;trial<480;trial++){
   const x=round(random(-bound,bound)),z=round(random(-bound,bound)),y=elevation(x,z);
   if(campDistance(x,z)<78||terrain.shoreline(x,z)<28||terrain.roadDistance(x,z)<16||
      sites.some(s=>hypot(x-s.x,z-s.z)<s.r+32)||landmarks.some(s=>hypot(x-s.x,z-s.z)<s.r+25)||
      monsters.some(n=>hypot(x-n.home.x,z-n.home.z)<56)||solids.some(b=>within(b,x,z,6)))continue;
   const obstacles=[];
   for(const tile of tilesNear(x,z,55)){
    if(abs(tile.x-x)>55||abs(tile.z-z)>55)continue;
    for(const b of tile.trunks)if(hypot(b.x-x,b.z-z)<31)
     obstacles.push({x:b.x,z:b.z,w:b.r,d:b.r,s:0,c:1});
   }
   if(obstacles.some(b=>within(b,x,z,2.1)))continue;
   let safe=true;
   for(let u=-5;u<=5&&safe;u+=2)for(let v=-5;v<=5;v+=2)
    if(abs(elevation(x+u,z+v)-y)>2.6||terrain.footpath(x+u,z+v)<4){safe=false;break}
   if(!safe)continue;
   const cold=y>biome.snow-7,kind=cold?'Frost golem':'Cinder spider';
   const n=spawnGuardian({x,z},kind,0,kind+' '+(i+1),!cold&&i%2===1);
   n.saveId='wild-guardian.'+i;n.generated=true;
   Object.assign(n.lair,{obstacles,local:true});monsters.push(n);break;
  }
 }
}

// One visibility model for the live terrain, mirrored view, water and backdrop.
// The coefficients describe optical depth per metre, independent of tile range.
const atmosphere=(()=>{
 const profiles={
  highland:{day:0xb8c9ca,night:0x344961,dawn:0xffbc83,wet:0x91a7b3,
   clear:.00165,dark:.0037,showers:.0056,mist:.014,ceiling:106},
  alpine:{day:0x81b3cc,night:0x334d72,dawn:0xf6b37b,wet:0x879eae,
   clear:.0033,dark:.0046,showers:.0054,mist:.018,ceiling:25},
  pastoral:{day:0xb1b5a2,night:0x506782,dawn:0xffbc75,wet:0x939fa1,
   clear:.0039,dark:.0047,showers:.005,mist:.017,ceiling:22},
  gothic:{day:0x849eae,night:0x547698,dawn:0xcc8876,wet:0x708798,
   clear:.0044,dark:.0049,showers:.0036,mist:.015,ceiling:29},
  tropical:{day:0xc0d6df,night:0x315c78,dawn:0xffab7a,wet:0x729ba6,
   clear:.00245,dark:.004,showers:.00635,mist:.017,ceiling:19}
 };
 const p=profiles[settings.atmosphere];
 const day=C(p.day),dawn=C(p.dawn),wet=C(p.wet),nightRain=C(0x344c66),cloud=C();
 const obscurity={value:0},sunset={value:0};
 function update(c){
  const {day:light,rain,mist,storm}=c;
  const lowSun=c.dusk*light;
  const cloudBank=c.clouds*(1-rain);
  const cover=min(1,rain+.68*mist+.6*cloudBank);
  const warm=lowSun*(1-cover);
  const fog=world.fog;
  fog.density=mix(p.dark,p.clear,light)+.0023*warm+
    .0016*cloudBank+p.showers*rain*(.68+.32*light)+p.mist*mist+.0025*storm;
  cloud.copy(nightRain).lerp(wet,light).multiplyScalar(1-.24*storm);
  fog.color.setHex(p.night).lerp(day,light).lerp(dawn,.74*warm)
    .lerp(cloud,cover).lerp(wet,mist*(.14+.24*(1-light)));
  // Carry the colour of the low sun and night haze through to the skyline.
  const veil=min(1,.86*rain+.98*mist+.14*storm+.39*cloudBank);
  obscurity.value=mix(.22*(1-light)+.56*warm,1,veil);
  sunset.value=warm;
 }
 function createFog(){
  // Each standalone page owns one Three instance. Extend its shared fog chunks
  // once so packed, skinned, instanced and custom materials use the same air.
  // Keep view depth intact for mountains and authored effects. Interpolating
  // ray components (not length) also works on the two enormous lake triangles.
  const parts=T.ShaderChunk;
  const ray='\n#if defined(USE_FOG) && defined(FOG_EXP2)\nvarying vec2 vAirRay;\n#endif\n';
  if(!parts.fog_pars_vertex.includes('vAirRay')){
   parts.fog_pars_vertex+=ray+'#if defined(USE_FOG) && defined(FOG_EXP2)\nuniform float fogDensity;\n#endif\n';
   parts.fog_pars_fragment+=ray;
   parts.fog_vertex+=`
    #if defined(USE_FOG) && defined(FOG_EXP2)
     float yAir=cameraPosition.y+dot(viewMatrix[1].xyz,mvPosition.xyz)-(${waterLevel.toFixed(3)});
     float aboveBank=smoothstep(0.,${p.ceiling.toFixed(1)},yAir);
     float aboveEye=smoothstep(0.,${p.ceiling.toFixed(1)},cameraPosition.y-(${waterLevel.toFixed(3)}));
     float bank=smoothstep(.004,.016,fogDensity);
     float heightFalloff=mix(.3,.76,bank)*(.73*aboveBank+.27*aboveEye);
     vAirRay=vec2(mvPosition.x,1.04+.15*bank-heightFalloff);
    #endif
   `;
   parts.fog_fragment=`
    #ifdef USE_FOG
     #ifdef FOG_EXP2
      vec2 opticalRay=vec2(vAirRay.x,vFogDepth)*(fogDensity*vAirRay.y);
      float fogFactor=1.-exp(-dot(opticalRay,opticalRay));
      ${settings.atmosphere==='tropical'?`
       // Keep the channel clear. Let the outer islands emerge on approach.
       vec2 seaRay=vec2(vAirRay.x,vFogDepth);
       fogFactor=mix(fogFactor,1.,smoothstep(145.*145.,345.*345.,dot(seaRay,seaRay)));
      `:''}
     #else
      float fogFactor=smoothstep(fogNear,fogFar,vFogDepth);
     #endif
     gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,fogFactor);
    #endif
   `;
  }
  return new T.FogExp2(p.day,p.clear);
 }
 return {createFog,update,obscurity,sunset};
})();

const noiseArr=Float32Array.from({length:65536},()=>rand(-1,1));
function noise(x,z){
 const a=floor(x),b=floor(z),u=smooth(0,1,x-a),v=smooth(0,1,z-b),p=(i,j)=>noiseArr[(i&255)+((j&255)<<8)];
 return mix(mix(p(a,b),p(a+1,b),u),mix(p(a,b+1),p(a+1,b+1),u),v)
}
function sky(){
 const clouds=texture(512,512,(c,w,h)=>{
  const raw=c.createImageData(w,h),data=raw.data;
  for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k+=4){
   let a=0;
   for(let f=4;f<=128;f*=2){
    const u=x/w,v=y/h;
    a+=mix(mix(noise(u*f,v*f),noise(u*f-f,v*f),u),mix(noise(u*f,v*f-f),noise(u*f-f,v*f-f),u),v)*pow(4/f,.82)
   }
   data[k]=data[k+1]=data[k+2]=clamp(128+100*a,0,255);data[k+3]=255
  }
  c.putImageData(raw,0,0)
 });
 cloudMap=clouds;clouds.colorSpace=T.NoColorSpace;
 const skyMat=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{...skyState,lightning,clock:{value:0},clouds:{value:clouds},horizon:{value:world.fog.color}},
 vertexShader:`varying vec3 dir;
 void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`uniform float daylight,cloudCover,twilight,lightning,clock;uniform vec3 lightDir;uniform sampler2D clouds;varying vec3 dir;
 uniform vec3 horizon;
 float n(vec2 p){return texture2D(clouds,p).r;}
 void main(){
  vec3 d=normalize(dir);float h=max(d.y,0.);
  vec3 sky=mix(vec3(.59,.86,1.),vec3(.025,.328,.87),smoothstep(.0,.51,pow(h,.76)));
  sky=mix(sky,vec3(.018,.19,.53),smoothstep(.51,1.,h));
  vec2 p=d.xz/(h+.09)*.216+vec2(.135-.0021*clock,.14);
  float a=n(p)+.37*n(2.4*p)+.18*n(6.7*p)+.09*n(13.*p);
  float mask=smoothstep(.89,1.08,a)*smoothstep(.03,.24,h);
  sky=mix(sky,mix(vec3(.74,.831,.91),vec3(1.,.992,.963),smoothstep(.84,1.22,a+.16*n(p+vec2(.009)))),mask);
  vec3 night=mix(vec3(.016,.036,.091),vec3(.002,.006,.029),smoothstep(.0,.56,h));
  vec2 cell=d.xz/(h+.35)*360.;
  float star=fract(sin(dot(floor(cell),vec2(12.9898,78.233)))*43758.545);
  night+=step(.985,star)*(1.-smoothstep(.04,.31,length(fract(cell)-.5)))*smoothstep(.05,.4,h)*(1.-mask);
  sky=mix(night,sky,daylight);
  sky=mix(sky,vec3(1.,.276,.082),twilight*.79*exp(-h*4.));
  float b=max(dot(d,lightDir),0.);float moon=max(dot(d,-lightDir),0.);
  sky+=vec3(.74,.84,1.)*(smoothstep(.99944,.9996,moon)+.16*pow(moon,160.))*(1.-daylight);
  sky+=daylight*vec3(1.,.85,.56)*(.32*pow(b,8.)+.7*pow(b,160.)+2.*pow(b,2200.));
  vec3 grey=mix(vec3(.026,.046,.083),vec3(.32,.4,.47),daylight);
  sky=mix(sky,grey*(.63+.42*a),cloudCover*.94);
  sky=mix(horizon,sky,smoothstep(.0,.125+.08*cloudCover,h));
  gl_FragColor=vec4(sky+lightning*vec3(.29,.34,.41),1.);
  #include <colorspace_fragment>
 }`});
 // Let the land and skyline reject hidden sky pixels before shading clouds.
 const dome=add(world,new T.Mesh(new T.SphereGeometry(1350,40,28),skyMat));
 dome.renderOrder=10;
 if(settings.moonlight)moonlitSky(dome);
 animations.push(t=>{dome.position.copy(cam.position);skyMat.uniforms.clock.value=climate.wind});
 for(let i=0;i<8;i++){
  const g=group(world),left=group(g),right=group(g);
  for(const [wing,s] of [[left,-1],[right,1]])surface(wing,0x263645,4,1,(u,v)=>[u*s*.51,u*(1-u)*.5,-u*u*.21+v*.17*(1-u*u)],false);
  animations.push(t=>{
   g.visible=climate.day>.33&&climate.rain<.56;
   const a=t*.074+.13*i,h=28+i*.5;
   g.position.set(sin(a)*h,10+sin(i*4.3)+sin(t*.6+i)*.33,-cos(a)*h);
   g.rotation.y=PI/2-a;right.rotation.z=-(left.rotation.z=.12+.57*sin(t*5+i)*smooth(0,.6,sin(t*1.3+i)))
  })
 }
}

let cloudMap;
const wetness={value:0},gustStrength={value:1},lightning={value:0,strike:null};
const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
let thunderAt=Infinity,flashAt=-100,nextFlash=0;
function stormFront(t,dt,c){
 c.storm=c.weather==='storm'?1:c.weather==='auto'&&biome.showers>.5&&floor(t/390)%2===0?
  smooth(114,126,t%390)-smooth(150,160,t%390):0;
 wetness.value=mix(wetness.value,c.rain,1-exp(-dt*(c.rain>wetness.value?.64:.047)));
 gustStrength.value=.88+.16*sin(t*.71)+.37*c.rain+.58*c.storm;
 c.wind+=dt*gustStrength.value;
 if(c.storm>.65&&t>=nextFlash){
  flashAt=t;nextFlash=t+9+4*(1+sin(t*.91));
  // Keep the discharge fixed in world space while the traveller moves.
  // The longest sound flight is shorter than the interval between flashes.
  const p=worldTools.viewpoint,a=t*.93+PI*sin(t*.19);
  const range=590+458*sin(t*.47+sin(t*.181)),height=70+.16*range;
  lightning.strike={x:p.x+range*sin(a),y:p.y+height,z:p.z+range*cos(a),distance:hypot(range,height)};
  thunderAt=t+lightning.strike.distance/343;
 }
 if(t>=thunderAt){sound.thunder(lightning.strike);thunderAt=Infinity}
 const age=t-flashAt;
 lightning.value=reducedMotion.matches?0:
  c.storm*smooth(0,.12,age)*(1-smooth(.12,.72,age));
}

// A repeating height field. Store its slope in RG so two drifting samples
// can break the reflection into small facets without extra height lookups.
function rippleTile(){
 const n=128,samples=new Float32Array(n*n),pixels=new Uint8ClampedArray(n*n*4);
 const at=(x,z)=>samples[(x&(n-1))+n*(z&(n-1))];
 for(let z=0;z<n;z++)for(let x=0;x<n;x++){
  let h=0;
  for(let f=4;f<=64;f*=2){
   const u=x*f/n,v=z*f/n,i=floor(u),j=floor(v);
   const a=smooth(0,1,u-i),b=smooth(0,1,v-j);
   const X=(i+1)%f,Z=(j+1)%f;
   const wave=mix(mix(noise(i,j),noise(X,j),a),mix(noise(i,Z),noise(X,Z),a),b);
   h+=wave*pow(4/f,.72);
  }
  samples[x+n*z]=h;
 }
 for(let z=0,k=0;z<n;z++)for(let x=0;x<n;x++,k+=4){
  pixels[k]=128+357*(at(x+1,z)-at(x-1,z));
  pixels[k+1]=128+357*(at(x,z+1)-at(x,z-1));
  pixels[k+2]=128+103*at(x,z);
  pixels[k+3]=128+113*noise(x,z);
 }
 const tile=new T.DataTexture(new Uint8Array(pixels.buffer),n,n);
 tile.wrapS=tile.wrapT=T.RepeatWrapping;
 tile.magFilter=T.LinearFilter;tile.minFilter=T.LinearMipmapLinearFilter;
 tile.generateMipmaps=true;tile.needsUpdate=true;
 return tile;
}

// One low-resolution reflected view near water, with an oblique near plane
// to clip submerged terrain. Project against the last capture between updates.
let reflectWater=()=>{};
function makeWater(){
 const mirror=new T.PerspectiveCamera(),target=new T.WebGLRenderTarget(384,216);
 const projection={value:new T.Matrix4()},strength={value:0};
 const seconds={value:0},wind={value:1},rain={value:0},detail={value:1},tile=rippleTile();
 const lunar={value:settings.moonlight?moonDirection:V()};
 const bed=new Uint8Array(heights.length);
 const sheet=content.terrain.water;
 for(let i=0;i<bed.length;i++){
  const y=sheet.height?sheet.height((i%stride-halfGrid)*cell,(floor(i/stride)-halfGrid)*cell):waterLevel;
  bed[i]=clamp(128+(y-heights[i])*34,0,255);
 }
 const depth=new T.DataTexture(bed,stride,stride,T.RedFormat);
 depth.minFilter=depth.magFilter=T.LinearFilter;depth.needsUpdate=true;
 const water=new T.MeshPhongMaterial({color:0xffffff,specular:0xfff3d9,shininess:85,
  transparent:true,depthWrite:false,side:T.DoubleSide});
 water.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{seconds,rain,detail,lunar,reflection:{value:target.texture},mirrorVP:projection,
   bed:{value:depth},mirrorAmount:strength,windPower:wind,daylight:skyState.daylight,
   solar:skyState.lightDir,twilight:skyState.twilight,overcast:skyState.cloudCover,airTint:{value:world.fog.color},
   waterNoise:{value:tile},bedSpan:{value:stride*cell}});
  s.fragmentShader=`uniform float seconds,mirrorAmount,daylight,windPower,rain,detail,bedSpan,twilight,overcast;
   uniform sampler2D reflection,bed,waterNoise; uniform mat4 mirrorVP;
   uniform vec3 solar,lunar,airTint;
  `+s.fragmentShader.replace('#include <normal_fragment_maps>',`
   vec3 location=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
   vec2 p=location.xz;
   float depthM=(texture2D(bed,p/bedSpan+.5).r*255.-128.)/34.;
   ${content.terrain.water.flow}
   q+=.27*vec2(sin(p.y*1.1+p.x*.47+seconds*.46),cos(p.x*1.32+p.y*.76-seconds*.52));
   vec2 stream=q;
   /*WATER_STREAM*/
   vec4 swell=texture2D(waterNoise,stream*vec2(.21,.35));
   float roughness=.116,shelter=0.;
   /*WATER_NORMAL*/
   vec4 lace=swell;
   if(detail>.5)lace=texture2D(waterNoise,stream*vec2(.47,.82)+vec2(.058*swell.b,.094*seconds));
   float wave=sin(q.x*3.1+sin(q.y*2.)-seconds)+sin(q.y*7.7+q.x*1.6+seconds*.4);
   float fleck=.47*swell.b+.3*lace.b+.23*lace.a;
   vec2 ripple=((swell.rg-.5)+.57*(lace.gr-.5))*roughness*windPower;
   ripple+=vec2(wave,2.*lace.b-1.)*.009*windPower;
   float drops=0.;
   if(rain>.01&&detail>.5&&dot(vViewPosition,vViewPosition)<484.){
    vec2 grid=p*1.85;
    vec3 hash=fract(floor(grid).xyx*vec3(.1031,.103,.0973));
    hash+=dot(hash,hash.yzx+33.33);
    hash=fract((hash.xxy+hash.yzz)*hash.zyx);
    float age=fract(seconds*(1.15+.61*hash.x)+hash.z);
    vec2 radial=fract(grid)-.31-.38*hash.xy;
    float rim=length(radial)-.29*age;
    drops=(1.-smoothstep(.006,.036,abs(rim)))*(1.-age)*rain*(1.-shelter)
      *(1.-smoothstep(8.,22.,length(vViewPosition)));
    ripple+=radial*drops*.54;
   }
   vec3 surfaceNormal=normalize(vec3(ripple.x,1.,ripple.y));
   normal=mat3(viewMatrix)*surfaceNormal;
   float range=length(vViewPosition);
   float facing=clamp(abs(dot(normalize(vViewPosition),normal)),0.,1.);
   float fresnel=pow(1.-facing,3.);
   // Look through a longer column of water at grazing angles. Keep the
   // nearby bed visible and let broken foam run up the shallow margins.
   float column=max(0.,depthM)/max(.29,facing);
   float foam=(1.-smoothstep(.02,.38,depthM+.08*wave))*smoothstep(.41,.66,fleck);
   vec3 tint=mix(vec3(.12,.49,.39),vec3(.013,.16,.207),smoothstep(.12,3.8,column));
   /*WATER_FOAM*/
   tint+=vec3(.17,.24,.31)*drops;
   diffuseColor.rgb=mix(tint,vec3(.84,.94,.87),foam*.86);
   diffuseColor.a=min(1.,mix(.19,.81,smoothstep(3.,28.,range))+.28*smoothstep(.1,3.6,column)+.38*foam);
  `).replace('#include <opaque_fragment>',`
   vec4 reflected=mirrorVP*vec4(location,1.);
   vec2 tc=.5+.5*reflected.xy/max(.01,reflected.w)+(mat3(viewMatrix)*vec3(ripple.x,0.,ripple.y)).xz*vec2(.26,.39);
   float edge=max(abs(tc.x-.5),abs(tc.y-.5));
   float weight=mirrorAmount*(1.-smoothstep(.44,.5,edge))*step(.01,reflected.w);
   // Sky-only reflections follow the same horizon, sunset and overcast.
   vec3 ray=reflect(normalize(location-cameraPosition),surfaceNormal);
   float horizon=1.-smoothstep(.03,.61,ray.y);
   vec3 sky=mix(vec3(.003,.009,.036),vec3(.054,.31,.73),daylight);
   sky=mix(sky,mix(vec3(.019,.046,.09),vec3(.58,.8,.93),daylight),horizon);
   sky=mix(sky,vec3(1.,.276,.082),twilight*.72*horizon);
   sky=mix(sky,mix(vec3(.026,.046,.083),vec3(.32,.4,.47),daylight),overcast*.94);
   sky=mix(airTint,sky,smoothstep(.0,.26,ray.y));
   vec3 image=mix(sky,texture2D(reflection,tc).rgb,weight);
   outgoingLight=mix(outgoingLight,image,(.16+.61*fresnel)*(1.-foam));
   float silver=max(0.,dot(ray,lunar)),gold=max(0.,dot(ray,solar));
   float clearPath=(1.-.91*overcast)*(1.-shelter)*(1.-foam);
   outgoingLight+=vec3(.51,.76,1.)*clearPath*(1.-daylight)*(.071*pow(silver,72.)+1.07*pow(silver,950.));
   outgoingLight+=vec3(1.,.82,.52)*clearPath*daylight*(.13*pow(gold,65.)+.74*pow(gold,730.));
   #include <opaque_fragment>
  `);
  content.terrain.water.finish?.(s);
 };
 const {x,z,width,depth:span}=sheet;
 // A sloping watershed shares one material, depth texture and clock. Only
 // its level basin uses the planar reflection pass.
 const lake=sheet.build?sheet.build(water):shaped(world,plane,water,x,waterLevel,z,width,span,1,false);
 if(!sheet.build)lake.rotation.x=-PI/2;
 // Test the lake against opaque scene depth during its ordinary draw.
 // Poll later, never wait on the GPU. A hidden river still draws its
 // surface so the next visible sample can restart the mirror.
 lake.forceSinglePass=true;
 const gl=renderer.getContext();
 const targetTest=gl.ANY_SAMPLES_PASSED;
 const sampledAt=V(),sampledRotation=new T.Quaternion();
 const capturedAt=V(),capturedRotation=new T.Quaternion();
 let query=gl.createQuery?.(),probing=false,inQuery=false,pending=false,visible=true,lastTest=-100,stamp=-100;
 if(query){
  canvas.addEventListener('webglcontextrestored',()=>{
   query=gl.createQuery();inQuery=pending=false;visible=true;lastTest=stamp=-100;
  });
  lake.onBeforeRender=(renderer,scene,camera)=>{
   if(!query||camera!==cam||pending||!probing||frameN-lastTest<min(4,graphics.settings.reflections))return;
   sampledAt.copy(camera.position);sampledRotation.copy(camera.quaternion);
   gl.beginQuery(targetTest,query);inQuery=true;
  };
  lake.onAfterRender=()=>{
   if(!inQuery)return;
   gl.endQuery(targetTest);inQuery=false;pending=true;lastTest=frameN;
  };
 }
 reflectWater=()=>{
  const still=reducedMotion.matches,interval=graphics.settings.reflections;
  seconds.value=still?12:waterTime.value;
  wind.value=still?1:gustStrength.value;
  rain.value=still?0:climate.rain;
  detail.value=interval&&interval<=4?1:0;
  if(!settings.moonlight)lunar.value.copy(skyState.lightDir.value).negate();
  const distance=(sheet.mirrorDistance??content.terrain.shoreline)(cam.position.x,cam.position.z);
  probing=!!interval&&distance<65&&cam.position.y>waterLevel+.025;
  if(!probing){strength.value=0;stamp=-100;return}
  if(pending&&gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE)){
   visible=!!gl.getQueryParameter(query,gl.QUERY_RESULT);pending=false;
  }
  // Old occlusion results don't apply after a teleport or camera cut.
  if(!visible&&(sampledAt.distanceToSquared(cam.position)>9||abs(sampledRotation.dot(cam.quaternion))<.98))visible=true;
  if(!visible){strength.value=0;stamp=-100;return}
  strength.value=1-smooth(36,65,distance);
  if(frameN-stamp<interval&&capturedAt.distanceToSquared(cam.position)<9&&
    abs(capturedRotation.dot(cam.quaternion))>.98)return;
  stamp=frameN;
  capturedAt.copy(cam.position);capturedRotation.copy(cam.quaternion);
  // Match the view's aspect ratio and leave a margin for wave distortion.
  const side=interval===2?512:interval===4?384:256;
  target.setSize(max(1,round(side*min(1,cam.aspect))),max(1,round(side*min(1,1/cam.aspect))));
  mirror.copy(cam);mirror.zoom*=.9;mirror.updateProjectionMatrix();
  mirror.position.y=2*waterLevel-cam.position.y;
  const dir=cam.getWorldDirection(V());dir.y*=-1;
  mirror.up.set(0,-1,0);mirror.lookAt(dir.add(mirror.position));mirror.updateMatrixWorld();
  const clip=new T.Plane(V(0,1,0),-waterLevel+.025).applyMatrix4(mirror.matrixWorldInverse);
  const c=new T.Vector4(...clip.normal.toArray(),clip.constant),m=mirror.projectionMatrix.elements;
  const corner=new T.Vector4(Math.sign(c.x)/m[0],Math.sign(c.y)/m[5],-1,(1+m[10])/m[14]);
  c.multiplyScalar(2/c.dot(corner));
  m[2]=c.x;m[6]=c.y;m[10]=c.z+1;m[14]=c.w;
  projection.value.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
  const auto=renderer.shadowMap.autoUpdate;
  lake.visible=false;renderer.shadowMap.autoUpdate=false;
  try{renderer.setRenderTarget(target);renderer.render(world,mirror)}
  finally{renderer.setRenderTarget(null);renderer.shadowMap.autoUpdate=auto;lake.visible=true}
 };
}

// Small non-blocking woodland features, recycled by the nearby scatter pass.
function woodlandFloor(g){
 for(let j=0;j<13;j++){
  const a=j*2.4,r=.065*j;
  const leaf=ball(g,[0xaf712d,0xc59749,0x765030][j%3],sin(a)*r,.014,cos(a)*r,.105,.017,.05,smallLeaf);
  leaf.rotation.y=a;
 }
 for(let i=0;i<4;i++){
  const x=.2*sin(i*2),z=.22*cos(i*2),h=.09+i*.043;
  rod(g,0xe2c89d,x,h*.5,z,.026,h,.018,6);
  ball(g,i%2?0xa74223:0xc08045,x,h,z,.089,.059,.089,smallLeaf);
  for(let j=-1;j<2;j++)ball(g,0xedd4a1,x+j*.035,h+.048,z+.015,.012,.008,.012,smallLeaf);
 }
}
function oldWood(g){
 rod(g,0x543b25,0,.135,0,.244,.44,.187,9);
 rod(g,0xb28a5a,0,.356,0,.165,.009,.165,9);
 rod(g,0x886141,0,.363,0,.098,.007,.098,9);
 for(let i=0;i<7;i++){
  const a=i*2.4;
  beam(g,0x563720,[0,.19,0],[.44*sin(a),-.08,.44*cos(a)],.09,.042,5);
  ball(g,0x647433,.19*sin(a),.18+.1*sin(i),.19*cos(a),.107,.11,.086,smallLeaf);
 }
 beam(g,0x694729,[.14,.074,.1],[1.33,.038,-.32],.061,.026,6);
 beam(g,0x694729,[.75,.054,-.11],[1.04,.102,.26],.039,.012,5);
}

// One metre per world unit. The extra terrain beyond the playable square
// keeps the horizon filled even when the camera reaches a corner.
const tileWidth=48,cell=1.5,tileRadius=Math.ceil((mapLimit+220)/tileWidth),halfGrid=tileRadius*32;
const stride = halfGrid * 2 + 1;
const heights = new Float32Array(stride * stride);
const valleyTiles = [], nearbyTrunks = [];
const swimDepth=1.16;
let lastTile = '', waterTime = {value:0};

function elevation(x,z) {
  const u=x/cell+halfGrid,v=z/cell+halfGrid;
  const i=floor(u),j=floor(v),k=i+j*stride;
  const a=u-i,b=v-j;
  // Interpolate on the same diagonal used by the rendered triangles.
  if(a+b<=1)return heights[k]*(1-a-b)+heights[k+1]*a+heights[k+stride]*b;
  return heights[k+stride+1]*(a+b-1)+heights[k+1]*(1-b)+heights[k+stride]*(1-a);
}
function groundColor(x,z,y,road) {
  if(content.terrain.groundColor)return content.terrain.groundColor(x,z,y,road);
  const patch=noise(x/14,z/14),grain=noise(x/4,z/4);
  const shade=.96+patch*.19+grain*.092;
  const color=C(biome.grass).lerp(C(biome.grove),smooth(52,220,-x)*.76);
  color.lerp(C(0xd0b452),smooth(.14,.83,patch)*.63);
  color.lerp(C(0x808179),smooth(24,51,y));
  color.lerp(C(0xecefe7),smooth(biome.snow,biome.snow+12,y+grain*3));
  color.lerp(C(0xcfb07d),1-smooth(-.6,.01,y));
  if(y<waterLevel)color.lerp(C(0x23505a),smooth(0,2.1,waterLevel-y));
  color.lerp(C(0xc59b68),1-smooth(1.05,2.88,road+grain*.5));
  return color.multiplyScalar(shade);
}
function makeGround(material){
  for(const s of content.places.sites)s.y=content.terrain.relief(s.x,s.z);
  layTradeRoad();
  if(settings.outposts.length)generateSettlements(content.registerSite);
  for(let j=0;j<stride;j++)for(let i=0;i<stride;i++){
    const x=(i-halfGrid)*cell,z=(j-halfGrid)*cell;
    heights[i+stride*j]=gradeRoad(x,z,content.terrain.siteGround(x,z,content.terrain.relief(x,z)));
  }
  content.terrain.gradeLandmarks();
  const indices=[];
  for(let j=0;j<32;j++)for(let i=0;i<32;i++){
    const a=j*33+i;
    indices.push(a,a+33,a+1,a+1,a+33,a+34);
  }
  const topology=new Uint16Array(indices);
  for(let j=-tileRadius;j<tileRadius;j++)for(let i=-tileRadius;i<tileRadius;i++)
    valleyTiles.push({i,j,x:(i+.5)*tileWidth,z:(j+.5)*tileWidth,land:null,trunks:[],trees:[],stones:[],scenery:[]});
  buildLand=({i,j})=>{
    const x0=i*tileWidth,z0=j*tileWidth;
    const pos=[],uv=[],colors=[],normals=[],wear=[];
    for(let b=0;b<=32;b++)for(let a=0;a<=32;a++){
      const x=x0+a*cell,z=z0+b*cell;
      const k=halfGrid+x/cell+stride*(halfGrid+z/cell),y=heights[k];
      const normal=V((heights[k-1]??y)-(heights[k+1]??y),2*cell,(heights[k-stride]??y)-(heights[k+stride]??y)).normalize();
      pos.push(x,y,z);uv.push((x-(campOrigin?.x||0))/60+.5,.5-(z-(campOrigin?.z||0))/60);
      normals.push(normal.x,normal.y,normal.z);
      const road=min(content.terrain.roadDistance(x,z),content.terrain.footpath(x,z));
      wear.push(clamp(road,-3,5));
      const color=groundColor(x,z,y,road);
      if(road>2.6&&y>waterAt(x,z)){
        const slope=1-normal.y;
        color.lerp(C(0x788249),content.terrain.wetland(x,z)*.73);
        color.lerp(C(0x486245),content.terrain.pineBelt(x,z)*.48);
        color.lerp(C(0x887f77),smooth(.065,.24,slope));
      }
      content.terrain.tint?.(color,x,z,y,road,normal);
      const f=shadeMap[k]/255;
      colors.push(color.r*(1-f),color.g*(1-.9*f),color.b*(1-.78*f));
    }
    const geometry=geo(pos,new T.BufferAttribute(topology,1),uv,colors,normals);
    geometry.setAttribute("road",new T.Float32BufferAttribute(wear,1));
    return mesh(world,geometry,material,0,0,0,false);
  };
  makeWater();
}
// Use the streaming viewpoint for both cameras. Only batches crossing a
// boundary switch to a fading variant. Keep wind, wet finishes and depth.
const fadeEye={value:new T.Vector2()},treeBlend={value:new T.Vector2()},
 treeEdge={value:new T.Vector2()},siteEdge={value:new T.Vector2()};
const fadeVariants=new WeakMap();
function distanceMaterial(source,pass){
  if(!fadeVariants.has(source))fadeVariants.set(source,{});
  const cache=fadeVariants.get(source);
  if(cache[pass])return cache[pass];
  // Avoid serialising a custom shadow material and its maps during clone.
  const base=Object.create(source);
  base.userData={};
  const m=base.clone();
  const outer=pass==='site'||pass==='edge'||pass==='backdrop';
  if(outer){
    m.transparent=true;
    m.forceSinglePass=true;
  }
  m.customProgramCacheKey=()=>source.customProgramCacheKey()+'-fade-'+pass;
  m.onBeforeCompile=(shader,renderer)=>{
    source.onBeforeCompile(shader,renderer);
    shader.uniforms.fadeEye=fadeEye;
    shader.uniforms.fadeBand=pass==='site'?siteEdge:outer?treeEdge:treeBlend;
    const header='varying float vDistanceMix;\n';
    // Let stems lead or trail their tile by up to 4 m at the detail
    // transition and 8 m at the far edge. Keep these within the CPU bounds.
    const anchor=pass==='site'?'modelMatrix[3].xz':
     `mix((floor(instanceMatrix[3].xz/${tileWidth}.)+.5)*${tileWidth}.,instanceMatrix[3].xz,${outer?'.23':'.11'})`;
    shader.vertexShader=header+'uniform vec2 fadeEye,fadeBand;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vDistanceMix=smoothstep(fadeBand.x,fadeBand.y,distance(fadeEye,${anchor}));
      ${pass==='backdrop'?'vDistanceMix=1.-vDistanceMix; if(vDistanceMix>=1.)transformed=vec3(0.);':''}`);
    // At the outer edge, blend into the actual terrain behind the object.
    // Dithering whole buildings leaves a conspicuous grid against the sky.
    if(outer){
      shader.fragmentShader=header+shader.fragmentShader.replace('#include <opaque_fragment>',`
        #include <opaque_fragment>
        if(vDistanceMix>=1.)discard;
        gl_FragColor.a=1.-vDistanceMix;`);
      return;
    }
    // Complementary masks keep overlapping versions opaque without sorting.
    shader.fragmentShader=header+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
      #include <clipping_planes_fragment>
      float threshold=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      if(threshold${pass==='far'?'>=':'<'}vDistanceMix)discard;`);
  };
  return cache[pass]=m;
}
function instances(geometry,material,items){
  const batch=new T.InstancedMesh(geometry,material,items.length);
  const matrix=new T.Matrix4();
  items.forEach(({x,y,z,angle,w,h,color},i)=>{
    matrix.makeRotationY(angle).scale(V(w,h,w)).setPosition(x,y,z);
    batch.setMatrixAt(i,matrix);
    batch.setColorAt(i,color);
  });
  return batch;
}
function instanceSet(tile,geometry,material,items,lod=0){
  if(!items.length)return;
  const batch=instances(geometry,material,items);
  batch.receiveShadow=true;
  batch.userData.lod=lod;
  batch.userData.base=material;
  if(material.userData.depth)batch.customDepthMaterial=material.userData.depth;
  world.add(batch);
  tile.scenery.push(batch);
}
function plantValley(pines){
  function foliage(map,alphaTest=0){
    const params={map,alphaTest,side:T.DoubleSide};
    const material=new T.MeshLambertMaterial({...params,vertexColors:true});
    const depth=new T.MeshDepthMaterial({...params,depthPacking:T.RGBADepthPacking});
    windMaterial(material,true);windMaterial(depth,true);
    material.userData.depth=depth;
    return material;
  }
  const pineMat=foliage(assets3.needles,.34),leaves=foliage(assets3.crown,.44);
  windMaterial(wildGrass,false);
  const plain=new T.MeshLambertMaterial();
  const wood=map=>new T.MeshPhongMaterial({map,bumpMap:map,bumpScale:.035,specular:0x100f0b});
  const bark=wood(assets3.bark),birch=wood(assets3.birch);
  const trunk=treeStem(false),fork=treeStem(true);
  const saved=seed;
  const crowns=[leafCrown(false,false),leafCrown(true,false)];
  const distant=[false,true].map(narrow=>distantTree(leafCrown(narrow,true)));
  seed=saved;
  const canopy=content.terrain.distantPine;
  const pineDistance=content.terrain.canopy?null:canopy?.material||pineAtlas(pines);
  const farPines=pineDistance&&new Map(pines.map((pine,i)=>[pine,canopy?.geometry||spruceSilhouette(i)]));
  const farMat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  for(const tile of valleyTiles){
    const density=content.terrain.forestCover(tile.x,tile.z);
    const rocks=round(10*(generation?.rockDensity??1)),trees=round(75*(generation?.forestDensity??1));
    for(let i=0;i<rocks+trees;i++){
      if(generation&&(i===0||i===rocks))seed=streamSeed(i===rocks?'canopy':'stone',tile.i,tile.j);
      const x=tile.x+rand(-24,24),z=tile.z+rand(-24,24),y=elevation(x,z);
      const radius=campDistance(x,z);
      if(radius<26||y<-.74||content.terrain.roadDistance(x,z)<3.6||
        content.terrain.water.height&&y<waterAt(x,z)+.35)continue;
      const angle=rand(0,TAU);
      if(i<rocks){
        const w=rand(.26,1.18)*(content.terrain.stoneScale?.(y)??(1+smooth(14,47,y)*1.6));
        const h=w*rand(.52,1.19);
        tile.stones.push({x,y:y-.06,z,w,h,angle,color:C(pick([0x999382,0x73776e,0x736e61]))});
        if(h>.46)tile.trunks.push({x,z,r:w*.76,top:y+h});
      }else if(y<biome.trees&&rand()<.52*(1-smooth(36,80,radius))+density*.91+.034+noise(x/24,z/24)*.22-.48*content.terrain.wetland(x,z)){
        const h=rand(6.6,14.4),w=h*rand(.78,1.22);
        tile.trees.push({x,y:y-.34,z,w,h,angle,color:C(0xffffff).multiplyScalar(rand(.78,1.32))});
        tile.trunks.push({x,z,r:w*.024,top:y+h});
      }
    }
    for(const key of ["stones","trees","trunks"])tile[key]=tile[key].filter(o=>(content.terrain.fallsX==null||hypot(o.x-content.terrain.fallsX,o.z-content.terrain.fallsZ)>10)&&!content.terrain.clearing(o.x,o.z)&&content.terrain.footpath(o.x,o.z)>2.7);
    // Retain original exclusions for deterministic resource placement and older saves.
    tile.originalTrees=tile.trunks;tile.originalStones=tile.stones;
    for(const key of ['stones','trees','trunks'])tile[key]=tile[key].filter(o=>!content.terrain.landmarkAt(o.x,o.z,1.3));
    if(generation)seed=streamSeed('model',tile.i,tile.j);
    tile.pine=pick(pines);
  }
  if(generation)seed=saved;
  buildScenery=tile=>{
    instanceSet(tile,rough,plain,tile.stones);
    if(content.terrain.canopy){content.terrain.canopy(tile);return}
    const pine=tile.pine,birches=noise(tile.x/76,tile.z/76)>.18;
    const narrow=Number(birches),evergreen=[],deciduous=[];
    for(const tree of tile.trees){
      const {x,y,z,angle}=tree;
      // Broadleaf groves favour low ground. Keep the original trunk locations.
      const share=content.terrain.broadleaf?.(x,z,y)??
        biome.leaf*(.43+.32*noise(x/38,z/38))*(1-smooth(12,34,y))*(1-.94*content.terrain.pineBelt(x,z));
      if(angle/TAU<share){
        const tint=content.terrain.leafTint?.(x,z,birches)??(birches?0xa4ba51:noise(x/7,z/7)>.5?0xc99a38:0x769644);
        deciduous.push({...tree,color:tree.color.clone().multiply(C(tint))});
      }else evergreen.push(tree);
    }
    const tinted=(items,tint)=>items.map(t=>({...t,color:t.color.clone().multiply(C(tint))}));
    instanceSet(tile,trunk,bark,tinted(evergreen,0x896044),1);
    instanceSet(tile,fork,birches?birch:bark,tinted(deciduous,birches?0xf6ebdc:0x906445),1);
    instanceSet(tile,pine,pineMat,evergreen,1);
    instanceSet(tile,crowns[narrow],leaves,deciduous,1);
    instanceSet(tile,farPines.get(pine),pineDistance,evergreen,2);
    instanceSet(tile,distant[narrow],farMat,tinted(deciduous,0xbabcaa),2);
  };
  content.terrain.plantings?.();
  shadeMap=rootShade();
  refreshValley(campOrigin||playerStart);
}
function* grassPatch(tile){
  // The job can span many frames. Keep its stream private so unrelated
  // gameplay draws between slices cannot affect this tile or vice versa.
  let state=generation?streamSeed('grass',tile.i,tile.j):(tile.i+18)*31337+(tile.j+19)*6571;
  const rand=(a,b)=>{
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return a+(b-a)*(state/4294967296);
  };
  const pick=list=>list[floor(rand(0,list.length))];
  const vertices=[],colors=[],normals=[];
  const gardens=content.places.sites.some(s=>hypot(tile.x-s.x,tile.z-s.z)<s.r+35);
  const density=generation?.vegetationDensity??1;
  const count=round((gardens?11200:5200)*density);
  for(let i=0;i<count;i++){
    if(i&&i%400===0)yield;
    const x=tile.x+rand(-24,24),z=tile.z+rand(-24,24),y=elevation(x,z);
    if(content.terrain.landmarkAt(x,z)&&(content.terrain.bareLandmarks||content.places.shelterAt({x,z})))continue;
    const town=content.terrain.clearing(x,z);
    if(i>=5200*density&&!town)continue;
    if(content.terrain.water.height&&y<waterAt(x,z))continue;
    if(i<5200*density&&i%3===0&&y>waterAt(x,z)&&min(content.terrain.roadDistance(x,z),content.terrain.footpath(x,z))<1.78&&campDistance(x,z)>22&&
       (!town||content.places.sites.some(s=>s.type==='village'&&hypot(s.x-x,s.z-z)<s.r))&&!content.places.shelterAt({x,z})){
     const size=rand(.018,.073),tint=rand(.46,1.22);
     vertices.push(x-size,y+.017,z,x+size,y+.017,z,x,y+.82*size,z+size);
     for(const f of [.84,.54,1.27]){
      colors.push(.37*tint*f,.24*tint*f,.139*tint*f);normals.push(0,1,0);
     }
    }
    if(content.terrain.footpath(x,z)<1.9||y<-.88||y>biome.trees-2||campDistance(x,z)<23||content.terrain.roadDistance(x,z)<2.33)continue;
    if(town?!content.terrain.gardenAt(x,z,.24):noise(x/6,z/6)<-.48)continue;
    const h=town?rand(.16,.42):rand(.105,.4),grass=C(pick(content.terrain.grassTints?.(x,z)??[0xaabd43,0x83a135,0xc0ba51,0x6a892f]));
    for(let blade=0;blade<4;blade++){
      const a=rand(0,TAU),dx=cos(a),dz=sin(a);
      vertices.push(x-.033*dx,y-.044,z-.033*dz,x+.033*dx,y-.044,z+.033*dz,x+.17*dz,y+h*rand(.55,1.14),z-.17*dx);
      for(const f of [.49,.49,1.24]){
        colors.push(grass.r*f,grass.g*f,grass.b*f);
        normals.push(.2*dx,.96,.2*dz);
      }
    }
    if(i%(town?4:20)===0){
      const flower=C(pick([0xffdb4c,0xffeee1,0x9670ed]));
      if(town)for(let k=0;k<3;k++){
       const u=x+.08*cos(k*2.1),v=z+.08*sin(k*2.1);
       vertices.push(u-.06,y+h*.81,v,u+.06,y+h*.81,v,u,y+h+.036,v+.04);
       for(let j=0;j<3;j++){colors.push(flower.r,flower.g,flower.b);normals.push(0,1,0)}
      }
      vertices.push(x-.06,y+h,z,x+.06,y+h,z,x,y+h+.064,z+.08);
      for(let j=0;j<3;j++){colors.push(flower.r,flower.g,flower.b);normals.push(0,1,0)}
    }
  }
  return mesh(world,geo(vertices,null,null,colors,normals),wildGrass,0,0,0,false)
}
const wildGrass=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
// Tile metadata stays in row order for deterministic placement and save IDs.
// Only the camera's working set owns render buffers.
const residentTiles=new Set();
let buildLand,buildScenery,shadeMap,warmTiles=[],warmGrass=[];
function tilesNear(x,z,r){
  const tiles=[];
  const low=v=>max(-tileRadius,floor((v-r)/tileWidth));
  const high=v=>min(tileRadius-1,floor((v+r)/tileWidth));
  const left=low(x),right=high(x),bottom=high(z);
  for(let j=low(z);j<=bottom;j++)for(let i=left;i<=right;i++)
    tiles.push(valleyTiles[(j+tileRadius)*tileRadius*2+i+tileRadius]);
  return tiles;
}
function loadTile(tile){
  if(tile.land)return;
  tile.land=buildLand(tile);
  buildScenery(tile);
  tile.land.visible=false;
  for(const batch of tile.scenery)batch.visible=false;
  residentTiles.add(tile);
}
function growGrass(tile,deadline){
  const job=tile.grassJob??=grassPatch(tile);
  do{
    const part=job.next();
    if(part.done){
      tile.grass=part.value;tile.grassJob=null;
      return true;
    }
  }while(performance.now()<deadline);
  return false;
}
function releaseGrass(tile){
  tile.grassJob=null;
  if(!tile.grass)return;
  tile.grass.removeFromParent();
  tile.grass.geometry.dispose();
  tile.grass=null;
}
function releaseTile(tile){
  releaseGrass(tile);
  tile.land.removeFromParent();
  tile.land.geometry.dispose();
  tile.land=null;
  // InstancedMesh owns its instance buffers. Geometry, maps and materials
  // are shared by every batch using the same model.
  for(const batch of tile.scenery){
    batch.removeFromParent();
    batch.dispose();
  }
  tile.scenery.length=0;
  residentTiles.delete(tile);
}
const fadingTiles=[];
function showScenery(tile,distance){
  // Include the per-stem offset in the CPU bounds for both bands.
  const near=distance<treeBlend.value.y+4,far=distance>treeBlend.value.x-4;
  const edge=distance>treeEdge.value.x-8,visible=distance<treeEdge.value.y+8;
  for(const batch of tile.scenery){
    const {lod,base}=batch.userData;
    batch.visible=visible&&(!lod||(lod===1?near:far));
    batch.castShadow=batch.visible&&lod!==2&&near;
    if(!batch.visible)continue;
    const pass=edge?'edge':lod&&near&&far?(lod===1?'near':'far'):null;
    batch.material=pass?distanceMaterial(base,pass):base;
  }
}
function refreshValley(p){
  const key=floor(p.x/6)+','+floor(p.z/6);
  const moved=fadeEye.value.x!==p.x||fadeEye.value.y!==p.z;
  const {distance:view,foliage}=graphics.settings;
  const close=content.terrain.distantPine?.range??92,edge=view-26,end=min(220,view-8);
  if(moved||lastTile!==key){
    fadeEye.value.set(p.x,p.z);
    treeBlend.value.set(close-12,close-4);
    treeEdge.value.set(edge-10,edge-2);
    siteEdge.value.set(end-24,end);
    for(const s of content.places.sites)if(s.root)showSite(s,p);
  }
  if(lastTile===key){
    if(moved)for(const t of fadingTiles)showScenery(t,hypot(t.x-p.x,t.z-p.z));
    if(warmGrass.length){
      const tile=warmGrass.at(-1);
      if(growGrass(tile,performance.now()+1.5)){
        tile.grass.visible=false;warmGrass.pop();
      }
    }else if(warmTiles.length)loadTile(warmTiles.pop());
    return;
  }
  lastTile=key;
  if(campRoot)campRoot.visible=campDistance(p.x,p.z)<165;
  for(const s of content.places.landmarks)if(s.root)s.root.visible=hypot(s.x-p.x,s.z-p.z)<145;
  fadingTiles.length=0;
  nearbyTrunks.length=0;
  warmTiles=[];warmGrass=[];
  // Fill the view on jumps. Prefetch the next strip incrementally while
  // walking, with a wider eviction boundary to avoid churn on turns.
  const range=t=>hypot(t.x-p.x,t.z-p.z);
  for(const tile of residentTiles)if(range(tile)>view+tileWidth)releaseTile(tile);
  for(const tile of tilesNear(p.x,p.z,view+24)){
    const d=range(tile);
    if(d<view)loadTile(tile);
    else if(d<view+24&&!tile.land)warmTiles.push(tile);
  }
  warmTiles.sort((a,b)=>range(b)-range(a));
  for(const tile of residentTiles){
    const distance=range(tile);
    tile.land.visible=distance<view;
    showScenery(tile,distance);
    // A six-metre streaming cell permits up to 8.5 m of diagonal travel.
    if(distance>close-26&&distance<close+14||distance>edge-30&&distance<edge+15)fadingTiles.push(tile);
    if(distance<56)nearbyTrunks.push(...tile.trunks);
    if(distance<foliage){
      if(!tile.grass)growGrass(tile,Infinity);
      tile.grass.visible=true;
    }else if(distance>foliage+24)releaseGrass(tile);
    else if(!tile.grass)warmGrass.push(tile);
    else if(distance>foliage+12)tile.grass.visible=false;
  }
  warmGrass.sort((a,b)=>range(b)-range(a));
}
function travel(p){
  refreshValley(worldTools.free?worldTools.viewpoint:p);
  waterTime.value=time;
  const area=content.areaName(p);
  const label=$('area').lastElementChild;
  if(label.textContent!==area)label.textContent=area;
  sun.target.position.copy(worldTools.viewpoint);

  if(max(abs(p.x),abs(p.z))>=mapLimit-.02){
    if(!travel.atEdge)displayMessage(content.boundaryLabel||'Edge of the valley','',1.8);
    travel.atEdge=true;
  }else travel.atEdge=false;
}

function terrain(){
 const map=campOrigin?texture(1536,1536,(c,w,h)=>{
  const raw=c.createImageData(w,h),p=raw.data;
  for(let i=0,y=0;y<h;y++)for(let j=0;j<w;j++,i+=4){
   const x=(j/w-.5)*60,z=(y/w-.5)*60,k=content.terrain.pathMask(x,z),
   l=noise(x*.45,z*.45),f=noise(x*1.7,z*1.7)*11+noise(x*7,z*7)*9+rand(-14,14)+l*14,
   shade=mix(1,.82,smooth(14,26,hypot(x,z)));
   p[i]=(mix(183,109+23*l,k)+f)*shade;p[i+1]=(mix(142,132+8*l,k)+f)*shade;p[i+2]=(mix(99,60,k)+f*.8)*shade;p[i+3]=255
  }
  c.putImageData(raw,0,0);
  for(let i=0;i<44000;i++){c.fillStyle=pick(['#3f2a153a','#c3c27155','#ffdfb658','#39251949']);c.fillRect(rand(0,w),rand(0,h),rand(.5,3),rand(.5,2))}
 }):texture(1,1,()=>{});
 const soil=new T.MeshLambertMaterial({map,side:T.DoubleSide});
 soil.vertexColors=true;
 makeGround(soil);
 const groundTex=texture(512,512,(c,w,h)=>{
  const raw=c.createImageData(w,h),d=raw.data;
  for(let i=0;i<d.length;i+=4)d[i]=d[i+1]=d[i+2]=rand(94,159)+rand(-18,19),d[i+3]=255;
  c.putImageData(raw,0,0);
  for(let i=0;i<2700;i++){
   let x=rand(0,w),y=rand(0,h),r=rand(.3,2.7);c.fillStyle='#322b23aa';
   c.beginPath();c.ellipse(x,y,r*1.3,r,rand(0,PI),0,TAU);c.fill();c.fillStyle='#d5ccad99';c.fillRect(x,y-r*.88,r,r*.75)
  }
 });
 // Green holds fine grass and litter detail, independent of the grit in red.
 const saved=seed;
 const surface=groundTex.image.getContext('2d');
 for(let i=0;i<4500;i++){
  const x=rand(0,512),y=rand(0,512),a=rand(0,TAU),length=rand(2,9);
  surface.strokeStyle=i%2?'#66f47770':'#66156677';
  surface.lineWidth=rand(.7,1.8);
  surface.beginPath();surface.moveTo(x,y);
  surface.lineTo(x+length*sin(a),y+length*cos(a));surface.stroke();
 }
 seed=saved;
 groundTex.colorSpace=T.NoColorSpace;
 const dirt=texture(512,512,c=>{
  c.fillStyle='#ad845c';c.fillRect(0,0,512,512);
  for(let i=0;i<6500;i++){
   c.fillStyle=i%2?'#492c1815':'#e5bf8824';
   c.beginPath();c.ellipse(rand(0,512),rand(0,512),rand(2,18),rand(1,8),rand(0,PI),0,TAU);c.fill();
  }
  for(let i=0;i<3200;i++){
   const x=rand(0,512),y=rand(0,512),r=rand(.41,2.7);
   c.fillStyle='#4b3224a0';c.beginPath();c.ellipse(x,y,r*1.48,r,0,0,TAU);c.fill();
   c.fillStyle=i%3?'#d4b28b':'#9b8c76';c.fillRect(x-r,y-r,r*2,r);
  }
 });
 soil.onBeforeCompile=s=>{
  s.uniforms.dirt={value:dirt};s.uniforms.wet=wetness;s.uniforms.seconds=waterTime;
  s.uniforms.daylight=skyState.daylight;s.uniforms.clouds={value:cloudMap};
  s.vertexShader='attribute float road; varying float roadDist,groundY;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nroadDist=road;groundY=position.y;');
  s.uniforms.sand={value:groundTex};
  // An authored world may replace the road albedo in selected districts
  // without a second mesh, duplicated terrain or overlapping junctions.
  const street=content.terrain.roadShader?.(s);
  if(street)s.fragmentShader=street.uniforms+'\n'+s.fragmentShader;
  s.fragmentShader='uniform sampler2D sand,dirt,clouds;uniform float wet,daylight,seconds; varying float roadDist,groundY;\n'+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
  float radius=${campOrigin?'length(vMapUv-.5)*60.':'60.'};
  diffuseColor.rgb=mix(texture2D(map,vMapUv).rgb,vColor,smoothstep(14.,23.,radius));
  vec2 ground=vMapUv*60.;
  float rut=abs(roadDist-.82+.08*sin(ground.x+ground.y));
  vec3 earth=texture2D(dirt,ground*.22).rgb*(.68+.72*texture2D(sand,ground*.036).r);
  earth*=.76+.24*smoothstep(.04,.31,rut);
  ${street?.color??''}
  float verge=roadDist+.55*(texture2D(sand,ground*.11).r-.5);
  diffuseColor.rgb=mix(diffuseColor.rgb,earth,(1.-smoothstep(1.1,2.64,verge))*smoothstep(15.,23.,radius));
  vec2 grit=texture2D(sand,vMapUv*17.).rg;
  float fine=grit.r;
  float grassDetail=(grit.g-grit.r)*smoothstep(1.3,3.2,roadDist);
  diffuseColor.rgb+=grassDetail*vec3(.11,.087,.032);
  float pitchSlope=1.-abs((vec4(normalize(vNormal),0.)*viewMatrix).y);
  float rock=smoothstep(.04,.2,pitchSlope)*smoothstep(2.,3.,roadDist);
  float band=sin(ground.x*1.6+ground.y*2.7+texture2D(clouds,ground*.15).r*13.);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.31,.29)*(.86+.09*band),rock);
  // Snow gathers above the same snow line as the footstep surface.
  // Leave the steepest exposed rock faces and travelled roads bare.
  float drift=smoothstep(-1.,7.,groundY-${biome.snow.toFixed(1)}+(grit.r-.5)*5.);
  drift*=smoothstep(1.7,2.7,roadDist)*(1.-smoothstep(.2,.52,pitchSlope));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.77,.81,.94)*(.93+.08*grit.g),drift);
  float soilTone=texture2D(sand,ground*.018).r;
  diffuseColor.rgb=max(vec3(.002),diffuseColor.rgb)*(.24+fine*1.52)*(.74+.52*soilTone);`);
  s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
   float poolNoise=texture2D(clouds,ground*.032).r+.12*grit.r+.045*texture2D(clouds,ground*.27).r;
   float pool=smoothstep(.728,.811,poolNoise)*smoothstep(.35,.91,wet)
             *(1.-smoothstep(.002,.021,pitchSlope))*(1.-smoothstep(1.7,2.4,roadDist));
   outgoingLight*=1.-.26*wet;
   if(pool>.001){
    vec2 grid=ground*2.7;
    vec2 drop=fract(grid)-.5;
    float phase=fract(seconds*1.35+fract(sin(dot(floor(grid),vec2(12.32,73.43)))*4253.3));
    float ring=(1.-smoothstep(.008,.066,abs(length(drop)-phase*.42)))*(1.-phase);
    float sheen=1.-abs(dot(normalize(vViewPosition),normalize(vNormal)));
    vec3 gleam=vec3(.14,.20,.25)*(.09+daylight)*(.58+.32*fine+ring*.64);
    outgoingLight=mix(outgoingLight,gleam,pool*(.29+.48*sheen));
   }
   #include <opaque_fragment>
  `);
  // Outside camp the vertex tint is already in the albedo. Applying it
  // twice crushed the shade beneath dense trees and blackened the ground.
  s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',
   'diffuseColor.rgb*=mix(vColor,mix(vec3(.42,.47,.36),vec3(.78,.83,.88),drift),smoothstep(14.,23.,radius));');
 };
}

const smallLeaf=new T.IcosahedronGeometry(1,0);
// Shared, offline woodland textures. Keep decoration independent of world placement.
function woodlandTextures(){
 const saved=seed;
 seed=72363;
 function bark(pale){
  return texture(512,1024,(ctx,w,h)=>{
   const raw=ctx.createImageData(w,h),pixels=raw.data;
   for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k+=4){
    // Sample a periodic noise field so fissures cross the cylinder seam.
    const x=i/w,y=j/h;
    const ripple=(u,v,span)=>mix(noise(u,v),noise(u-span,v),smooth(.65,1,x));
    const bend=noise(x*6,y*6)*sin(PI*x);
    const u=x*64+3*bend;
    const grain=ripple(u,y*10,64),fine=ripple(u*2,y*32,128);
    let value=pale?217+19*grain+8*fine:177+43*grain+27*fine-72*(1-smooth(.015,.19,abs(grain+.22*fine)));
    value+=rand(-13,13);
    const moss=smooth(.56,1,y)*smooth(-.6,.65,ripple(x*15,y*8,15));
    pixels[k]=value*(1-moss*.29);pixels[k+1]=value*(.97+moss*.07);pixels[k+2]=value*(.91-moss*.27);pixels[k+3]=255;
   }
   ctx.putImageData(raw,0,0);
   for(let i=0;i<1450;i++){
    const x=rand(0,w),y=rand(0,h),r=rand(2,26);
    ctx.fillStyle=pick(pale?['#3c32298c','#fff8e278','#422d212c']:['#331d1744','#361f164d','#ffeec747']);
    ctx.beginPath();ctx.ellipse(x,y,r,rand(.4,pale?2.7:1.75),pale?rand(-.08,.08):PI/2+rand(-.17,.17),0,TAU);ctx.fill();
   }
   for(let i=0;i<70;i++){
    const x=rand(0,w),y=rand(0,h);
    for(let n=0;n<12;n++){
     ctx.fillStyle=pale?'#473c32a4':'#c6c99655';
     ctx.beginPath();ctx.arc(x+rand(-9,9),y+rand(-5,5),rand(.5,4),0,TAU);ctx.fill();
    }
   }
  });
 }
 assets3.bark=bark(false);assets3.birch=bark(true);
 // Tiny lit leaf pairs over mottled clusters, reused on shrubs and village trees.
 assets3.leaves=texture(512,512,(c,w,h)=>{
  c.fillStyle='#84946a';c.fillRect(0,0,w,h);
  for(let i=0;i<550;i++){
   const x=rand(0,w),y=rand(0,h),a=rand(0,TAU),l=rand(43,83);
   for(let j=0;j<13;j++){
    const t=a+rand(-1.6,1.6),r=rand(6,13),u=x+rand(-27,27),v=y+rand(-24,24);
    c.fillStyle='hsl(65,18%,'+(l+rand(-18,17))+'%)';
    c.beginPath();c.ellipse(u,v,r,r*.49,t,0,TAU);c.fill();
    c.fillStyle='#fffcc751';c.beginPath();c.ellipse(u,v-1,r*.91,r*.35,t,PI,TAU);c.fill();
   }
  }
 });
 // The left atlas half is continuous foliage, the right is a spray of leaf
 // pairs. One textured draw covers both the canopy and its uneven outline.
 assets3.crown=texture(1024,512,c=>{
  c.drawImage(assets3.leaves.image,0,0);
  c.translate(768,0);
  c.lineCap='round';
  for(let n=0;n<11;n++){
   const x=(n-5)*43,y=rand(45,180)+abs(x)*.32;
   c.strokeStyle='#83744f';c.lineWidth=7;
   c.beginPath();c.moveTo(0,512);c.lineTo(x,y);c.stroke();
   for(let j=0;j<20;j++){
    const t=j/20,u=x*t,v=mix(512,y,t),a=(j%2?1:-1)*rand(.37,1.3)+x/530;
    const r=rand(19,46);
    c.fillStyle='hsl(72,21%,'+rand(46,91)+'%)';
    c.beginPath();c.ellipse(u+r*sin(a),v-r*cos(a),r*.57,r,a,0,TAU);c.fill();
   }
  }
 },false);
 // Each spruce bough uses one UV island with an opaque core and cut-out tips.
 assets3.needles=texture(512,512,c=>{
  const ink=l=>'hsl(79,15%,'+l+'%)';
  function stroke(x,y,u,v,width,color){
   c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
  }
  c.lineCap='round';
  c.fillStyle='#7d805e';c.fillRect(0,0,512,170);
  for(let i=0;i<26;i++){
   const x=(i+.5)*512/26,y=490-abs(x-256)*.48-rand(0,57),lean=rand(-45,45);
   stroke(x-lean,44,x,y,8,'#67694d');
   for(let n=0;n<44;n++){
    const f=n/44,u=x-lean*(1-f),v=mix(65,y,f),side=n%2?1:-1;
    const dx=side*rand(14,48)*(1-f*.78),dy=rand(17,55)*(1-f*.56),light=rand(49,92);
    stroke(u,v,u+dx,v+dy,6,ink(light-18));
    for(let m=0;m<13;m++){
     const a=m/13,b=m%2?1:-1;
     stroke(u+dx*a,v+dy*a,u+dx*a+dx*.31+b*9,v+dy*a+13-b*side*6,rand(1.3,3.8),ink(light+rand(-17,11)));
    }
   }
  }
 },false);
 seed=saved;
}

// Clustered crowns share one instanced mesh per grove. Keep the low branches
// above the walking surface even on the smallest trees.
function leafCrown(slender,far){
 const pos=[],idx=[],uv=[],norm=[],colors=[];
 function cluster(x,y,z,w,h,d,shape=far?smallLeaf:rough){
  const p=shape.attributes;
  const shared=far?new Map():null;
  for(let i=0;i<p.position.count;i++){
   const u=p.position.getX(i),v=p.position.getY(i),t=p.position.getZ(i);
   const shade=(.53+.47*y+.19*v)*rand(.91,1.09);
   // Untextured clusters can share the twelve corners across all faces.
   if(shared){
    const key=u+','+v+','+t;
    if(shared.has(key)){idx.push(shared.get(key));continue}
    shared.set(key,pos.length/3);
   }
   idx.push(pos.length/3);pos.push(x+u*w,y+v*h,z+t*d);
   const n=far?V(u,v+.2,t).normalize():V(u+.45*p.normal.getX(i),v+.45*p.normal.getY(i)+.29,t+.45*p.normal.getZ(i)).normalize();
   norm.push(n.x,n.y,n.z);colors.push(shade,shade,shade);
   uv.push(.02+.46*clamp(p.uv.getX(i),0,1),.02+.96*p.uv.getY(i));
  }
 }
 const radius=slender?.137:.21;
 if(far){
  cluster(0,.73,0,radius,.31,radius);
  // Three eight-face lobes retain the spreading skirt of the full tree.
  // Don't advance the planting stream for these extra silhouettes.
  const saved=seed;
  const lobe=new T.OctahedronGeometry(1);
  for(let i=0;i<3;i++){
   const a=i*TAU/3,r=radius*.68,w=radius;
   cluster(r*sin(a),.54+i*.041,r*cos(a),w,.19,w,lobe);
  }
  seed=saved;
 }
 else{
  cluster(0,.66,0,radius*.79,.28,radius*.8);
  for(let i=0;i<12;i++){
   const a=i*2.4,h=.48+i*.036,r=radius*(.69-.55*smooth(.63,.94,h)),w=radius*rand(.46,.69);
   const x=r*sin(a),z=r*cos(a);
   cluster(x,h,z,w,rand(.099,.157),w);
   for(let j=0;j<7;j++){
    const b=a+rand(-1.9,1.9),s=rand(.044,.075),v=h+rand(-.052,.052);
    const k=pos.length/3,shade=rand(.8,1.33);
    for(const [side,t] of [[-1,0],[1,0],[1,1],[-1,1]]){
     const u=.49*w+1.79*s*t;
     pos.push(x+side*s*cos(b)+u*sin(b),v+(i<6?-1:1)*s*t,z-side*s*sin(b)+u*cos(b));
     norm.push(.82*sin(b),.57,.82*cos(b));colors.push(shade,shade,shade);
     uv.push(.75+side*.24,t);
    }
    idx.push(k,k+1,k+2,k,k+2,k+3);
   }
  }
 }
 return geo(pos,idx,uv,colors,norm);
}

// The pale, narrow trees and spreading oaks fork before the canopy.
function treeStem(forked){
 const g=new T.Group();
 const stem=new T.CylinderGeometry(.009,.026,.57,9,3,true);
 const v=stem.attributes.position;
 for(let i=0;i<v.count;i++){
  const y=v.getY(i)+.285;
  const radius=y<.01?1.52+.32*sin(i*TAU/3):1;
  v.setXYZ(i,v.getX(i)*radius,y<.01?.004:y<.2?.097:y,v.getZ(i)*radius);
 }
 stem.computeVertexNormals();
 mesh(g,stem,[0xffffff,'bark']);
 if(forked)for(let i=0;i<4;i++){
  const a=i*2.4;
  beam(g,[0xffffff,'bark'],[0,.26+i*.04,0],[.094*sin(a),.51+i*.041,.094*cos(a)],.011,.004,4);
 }
 pack(g);
 return g.children[0].geometry;
}

// Bake the four pine variants once from their actual bough heights, widths
// and colours. The outer forest then costs six triangles per tree.
function pineAtlas(pines){
 const random=worldRandom('distant pines');
 const map=texture(512,256,c=>{
  c.lineCap='round';
  function stroke(x,y,u,v,size,color){
   c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.lineWidth=size;c.strokeStyle=color;c.stroke();
  }
  pines.forEach(({attributes:{position,color}},i)=>{
   const x=64+128*i;
   stroke(x,13,x,256,7,'#54392b');
   const green=C().fromBufferAttribute(color,0).multiplyScalar(.39).getStyle();
   stroke(x,4,x,125,9,green);
   for(let j=0;j<10;j++){
    const start=j*45;
    for(const s of [-1,1])for(let b=0;b<6;b++){
     const k=start+6*floor(random(0,7));
     const w=s*min(51,hypot(position.getX(k),position.getZ(k))*random(155,242));
     const y=256*(1-position.getY(k))+random(-9,2),rise=16+abs(w)*.65;
     const shade=C().fromBufferAttribute(color,k).multiplyScalar(random(.32,.68));
     stroke(x,max(6,y-rise),x+w,y,6,shade.getStyle());
     const ink=shade.multiplyScalar(1.34).getStyle();
     for(let q=1;q<=7;q++){
      const u=x+w*q/8,v=max(6,y-rise*(1-q/8));
      stroke(u,v,u+w*.14,v+random(4,11),random(2,5),ink);
     }
    }
   }
  });
 },false);
 return new T.MeshLambertMaterial({map,side:T.DoubleSide,alphaTest:.39});
}
function spruceSilhouette(variant){
 const pos=[],idx=[],uv=[];
 for(let i=0;i<3;i++){
  const a=PI*i/3,k=i*4;
  for(const t of [0,1])for(const s of [-1,1]){
   pos.push(s*.219*cos(a),t,s*.219*sin(a));
   uv.push((variant??i)*.25+(s+1)*.125,t);
  }
  idx.push(k,k+1,k+3,k,k+3,k+2);
 }
 return geo(pos,idx,uv);
}
// Distant trunks need neither branch forks nor texture lookups.
function distantTree(crown){
 const {position,normal}=crown.attributes;
 const pos=Array.from(position.array),norm=Array.from(normal.array);
 const idx=crown.index?Array.from(crown.index.array):Array.from({length:position.count},(_,i)=>i);
 const colors=Array.from(crown.attributes.color.array);
 for(let i=0;i<=5;i++){
  const a=i*TAU/5,k=pos.length/3;
  for(const [r,y] of [[.027,0],[.013,.55]]){
   pos.push(r*sin(a),y,r*cos(a));norm.push(sin(a),0,cos(a));colors.push(.59,.31,.18);
  }
  if(i)idx.push(k-2,k,k+1,k-2,k+1,k-1);
 }
 return geo(pos,idx,null,colors,norm);
}

// Bake broad contact shade into the terrain once, including across tile edges.
// The moving sun shadow remains separate from this diffuse occlusion.
function rootShade(){
 const shade=new Uint8Array(heights.length);
 for(const tile of valleyTiles)for(const {x,z,w} of tile.trees){
  const u=x/cell+halfGrid,v=z/cell+halfGrid,r=w*.32/cell;
  for(let i=floor(u-r);i<=u+r;i++)for(let j=floor(v-r);j<=v+r;j++){
   const k=i+j*stride,d=((i-u)**2+(j-v)**2)/(r*r);
   if(d<1)shade[k]=min(150,shade[k]+125*(1-d)**2);
  }
 }
 return shade;
}

// The shoulder and stifle can swing with the stride. The two links below
// each one keep their lengths, even when the foot is carrying weight.
function horseLeg(model,s,front,coat,mane,mark){
 const A=front?.459:.514,B=front?.415:.449;
 const leg=group(model),knee=group(model),hoof=group(model),muscle=group(model);
 Object.assign(leg,{s,front,A,B,knee,hoof,muscle});
 ball(muscle,coat,0,0,0,front?.175:.187,1,front?.24:.319);
 packFur(muscle);
 ball(leg,coat,0,.03,0,.133,.188,.149);
 beam(leg,coat,[0,0,0],[0,-A,0],.124,.068);
 ball(leg,coat,0,-A,0,.08,.102,.083);
 packFur(leg);
 beam(knee,mane,[0,0,0],[0,-B,0],.072,.053);
 ball(knee,mark||mane,0,-B,0,.07,.081,.078);
 packFur(knee);
 beam(hoof,mark||mane,[0,.212,-.069],[0,.095,-.025],.056,.065);
 rod(hoof,0x342928,0,.067,0,.099,.134,.072,10).scale.z=1.15;
 packFur(hoof);
 return leg;
}

function horseSaddle(body){
 const seat=group(body,0,-1.3,0);
 // Shape the blanket over the barrel, with a bound edge and a leather girth.
 function wrap(color,angle,back,front,r){
  surface(seat,color,32,8,(u,v)=>{
   const a=angle*(u*2-1),z=mix(back,front,v);
   const radius=r-.118*z*z;
   return [radius*sin(a),1.31+(radius+.014)*cos(a)+.21*z*z*abs(a),z];
  });
 }
 wrap(0x1b5459,1.63,-.569,.318,.463);
 wrap(brass,1.614,-.558,-.531,.466);
 wrap(brass,1.614,.282,.309,.466);
 wrap(0x543122,PI,.074,.183,.47);
 for(const s of [-1,1]){
  const trim=group(seat,s*.434,1.432,-.406);
  trim.rotation.z=s*.166;
  box(trim,brass,0,0,0,.017,.106,.106).rotation.x=PI/4;
  box(trim,0x195158,s*.01,0,0,.013,.081,.081).rotation.x=PI/4;
  ball(trim,brass,s*.023,0,0,.018);
 }
 ball(seat,0x572d1c,0,1.733,-.077,.395,.094,.36);
 ball(seat,0x68351e,0,1.784,-.372,.329,.088,.087);
 ball(seat,0x693821,0,1.781,.183,.251,.082,.08);
 for(const s of [-1,1]){
  const flap=ball(seat,0x64341e,s*.373,1.569,-.027,.073,.221,.235);
  flap.rotation.z=s*.51;
  ball(seat,brass,s*.435,1.544,.047,.024);
 }
}

// +Z is forward. From touchdown to breakover the hoof moves backwards
// exactly as far as the horse travels. During recovery the toe rolls over,
// the knee (or hock) folds, then the heel reaches for the next foothold.
function horseStep(h,leg){
 const {s,front,A,B,knee,hoof,muscle}=leg;
 const {phase,pace,trot,gallop,length,air,bound,grade}=h.motion;
 const side=s<0?0:.5;
 // Four evenly spaced beats, then diagonal pairs, then a short interval
 // between the two hind feet followed by the two forefeet and suspension.
 const offset=front?mix(side+mix(.25,.5,trot),s<0?.33:1.19,gallop):
  mix(side,s<0?0:.872,gallop);
 const p=phase-offset-floor(phase-offset);
 const duty=min(.635,(.86+.094*trot+.198*gallop)/length);
 const u=clamp((p-duty)/(1-duty),0,1),swing=sin(PI*u);
 const travel=(1-duty)/duty,taper=1.6+4*travel;
 const reach=p<duty?.5-p/duty:smooth(0,1,u)-.5+
  travel*((1-u)*pow(u,taper)-u*pow(1-u,taper));
 const extension=mix(length*duty*pace*reach,front?.12-.24*bound:-.29-.22*bound,air);
 const height=swing*swing*pace*(.139+.104*trot+.123*gallop)*(1+.22*cos(PI*u));
 const tuck=front?.49+.09*bound:.353-.094*bound;
 const pitch=mix(grade+pace*swing*swing*(.392+.71*cos(PI*u)),front?.94:.65,air);
 const toeZ=(front?.652:-.704)+extension;
 const toeY=mix(height-grade*toeZ,tuck,air);
 const heelY=toeY+.212*cos(pitch)+.069*sin(pitch);
 const heelZ=toeZ+.212*sin(pitch)-.069*cos(pitch);
 // Move the elbow with the shoulder. Prevent overextension on steep
 // grades and during a long reach while keeping the hoof on its mark.
 const {body}=h,angle=body.rotation.x;
 const hip=front?.474:-.481;
 const z=hip*cos(angle)-.24*sin(angle)+.48*extension;
 const dz=heelZ-z;
 const socket=body.position.y-.241*cos(angle)-hip*sin(angle);
 const limit=heelY+sqrt(max(.01,(A+B-.004)**2-dz*dz));
 const y=.5*(socket+limit-hypot(socket-limit,.055));
 const down=y-heelY;
 const bend=(front?1:-1)*Math.acos(clamp((down*down+dz*dz-A*A-B*B)/(2*A*B),-.999,.999));
 const thigh=-atan2(dz,down)-atan2(B*sin(bend),A+B*cos(bend));
 const x=.227*s;
 const root=front?.589:-.684;
 const sy=body.position.y-root*sin(angle),sz=root*cos(angle);
 muscle.position.set(.211*s,mix(sy,y,.47),mix(sz,z,.45));
 muscle.rotation.x=atan2(sz-z,sy-y)*.77;
 muscle.scale.y=(front?.241:.279)+.47*hypot(sy-y,sz-z);
 leg.position.set(x,y,z);
 leg.rotation.x=thigh;
 knee.position.set(x,y-A*cos(thigh),z-A*sin(thigh));
 knee.rotation.x=thigh+bend;
 hoof.position.set(x,toeY,toeZ);
 hoof.rotation.x=pitch;
}

function animateHorse(h,dt,signedDistance,speed,airborne=false,t=time){
 const {body,neck,head,tail,motion:m}=h;
 const moving=abs(signedDistance)>.00001;
 const rate=dt?1-exp(-dt*17):1;
 if(!dt&&!moving){m.phase=m.grade=0;h.shade.position.y=.018}
 m.pace=mix(m.pace,moving?min(1,abs(speed)/.98):0,rate);
 m.air=mix(m.air,airborne?smooth(-6.3,-3,verticalSpeed):0,rate);
 m.bound=airborne?clamp(verticalSpeed/6.5,-1,1):0;
 if(moving||!dt){
  const v=abs(speed),k=m.pace<.27||!dt?1:rate;
  m.trot=mix(m.trot,smooth(1.95,3.54,v),k);
  m.gallop=mix(m.gallop,smooth(6.4,9.82,v),k);
  m.length=mix(m.length,clamp(.847+.423*v,1.396,6.12),k);
 }
 m.phase+=signedDistance/m.length;
 m.phase-=floor(m.phase);
 const {phase,trot,gallop,air,bound}=m;
 const a=phase*TAU,pace=m.pace*(1-air),clock=t*.95+h.index*2.7;
 const idle=1-pace-air;
 const beat=mix(-cos(2*a-1.6),cos(a+1.93),gallop);
 const rise=pace*beat*(.016+.014*trot+.029*gallop);
 const rock=pace*mix(.019*sin(2*a),.067*cos(a-2.67),gallop);
 const sway=pace*(1-gallop)*sin(a);
 body.position.set(.011*sway,1.3+rise+.005*idle*sin(clock*1.89),0);
 body.rotation.set(m.grade+rock-.275*bound*air,0,.017*sway);
 neck.rotation.x=.072+idle*(.119*sin(clock)+.31*pow(max(0,cos(clock*.7)),5))+
  pace*(.062*cos(2*a-.27)*(1-trot)+.054*trot+.096*gallop*sin(a-.55))+.19*air;
 neck.rotation.y=idle*.217*sin(clock*.74)+.031*sway;
 head.rotation.x=.575+.083*idle*sin(clock*1.41)-.039*pace*beat-.13*air;
 tail.rotation.set(.427*pace+.17*gallop*pace+.105*pace*sin(a-.59)+.38*air,0,
  .237*idle*sin(3*clock)*sin(.61*clock)+.165*pace*sin(a-.33));
 for(const leg of h.legs)horseStep(h,leg);
 if(h.tack&&(h!==mount||h.parked))horseTack(h);
}

// Both teams and riding horses use the same flexible reins. Update the
// existing tube between two anchors in the parent's space, with slack.
function horseRein(parent){
 const sides=5,rows=10;
 const rein=surface(parent,0x462518,sides,rows,(u,v)=>[cos(TAU*u),sin(TAU*u),v],false);
 const {position,normal}=rein.geometry.attributes;
 position.setUsage(T.DynamicDrawUsage);normal.setUsage(T.DynamicDrawUsage);
 const bounds=rein.geometry.boundingSphere=new T.Sphere();
 const along=V(),across=V(),up=V(),point=V(),n=V();
 return (start,end,bend,sag)=>{
  bounds.center.lerpVectors(start,end,.5);
  bounds.radius=start.distanceTo(end)*.5+hypot(bend,sag)+.012;
  for(let i=0,k=0;i<=rows;i++){
   const t=i/rows,f=4*t*(1-t),slope=4-8*t;
   point.lerpVectors(start,end,t);
   point.x+=f*bend;point.y-=f*sag;
   along.subVectors(end,start);
   along.x+=bend*slope;along.y-=sag*slope;along.normalize();
   across.set(along.z,0,-along.x).normalize();
   up.crossVectors(along,across);
   for(let j=0;j<=sides;j++,k++){
    const a=TAU*j/sides;
    n.copy(across).multiplyScalar(cos(a)).addScaledVector(up,sin(a));
    normal.setXYZ(k,n.x,n.y,n.z);
    position.setXYZ(k,point.x+.011*n.x,point.y+.011*n.y,point.z+.011*n.z);
   }
  }
  position.needsUpdate=normal.needsUpdate=true;
 };
}

function horseStirrup(model,s){
 const ring=group(model),leather=box(model,0x432318,0,0,0,.03,1,.047);
 box(ring,brass,0,0,0,.204,.022,.053);
 for(const d of [-1,1]){
  beam(ring,brass,[d*.094,0,0],[d*.091,.136,0],.011);
  beam(ring,brass,[d*.091,.136,0],[0,.195,0],.011);
 }
 packFur(ring);
 return {s,ring,leather,rein:horseRein(model),start:V(),end:V()};
}

function horseTack(h,rider,transfer){
 const {model,body,tack,bits}=h;
 for(let i=0;i<2;i++){
  const {s,ring,leather,rein,start,end}=tack[i],arm=rider?.parts[i];
  const anchor=v=>v.applyQuaternion(body.quaternion).add(body.position);
  const shoe=transfer?(s===transfer.side?transfer.near:transfer.far):1;
  const hand=transfer?(s===transfer.side?transfer.front:transfer.back):1;
  anchor(start.set(.515*s,-.122,.094));
  if(arm&&shoe)start.lerp(model.worldToLocal(arm.foot.localToWorld(end.set(0,-.106,.108))),shoe);
  ring.position.copy(start);
  ring.rotation.x=body.rotation.x;
  start.y+=.191*cos(ring.rotation.x);
  start.z+=.191*sin(ring.rotation.x);
  anchor(end.set(s*.434,.276,.037));
  leather.position.lerpVectors(start,end,.5);
  leather.scale.y=end.distanceTo(start);
  leather.quaternion.setFromUnitVectors(leather.up,end.sub(start).normalize());
  anchor(start.set(s*.218,.506,.207));
  if(arm&&hand)start.lerp(model.worldToLocal(arm.lower.localToWorld(end.set(-s*.024,arm.upper.isBone?-.37:-.339,.042))),hand);
  model.worldToLocal(bits[i].getWorldPosition(end));
  rein(start,end,.105*s,arm?mix(.227,.049,hand):.227);
 }
}

// Keep the rider balanced over the stirrups as the horse's back rolls.
// The pelvis follows the seat, knees absorb the bounce and the shoulders
// stay quiet. This pose replaces the underlying on-foot stride entirely.
function horsebackPose(rig,t){
 const {base,chest,head,parts,motion}=rig;
 const {body,motion:m}=mount;
 const {pace,phase,gallop,air}=m,step=phase*TAU;
 const turn=motion.turn*pace,fast=gallop*pace;
 const fold=.078+.058*pace+.092*fast+.251*air;
 const follow=pace*(.016*sin(step*2)*(1-gallop)+.031*sin(step)*gallop);
 const lift=body.position.y-1.3;
 base.position.set(0,.582,-.08).applyQuaternion(body.quaternion).add(body.position);
 base.position.y+=.023*fast+.052*air-.39*lift;
 base.position.z+=.031*fast+.064*air;
 base.rotation.set(.25*body.rotation.x,0,body.rotation.z*.61);
 chest.rotation.set(fold-.045*body.rotation.x+follow+.008*sin(2*t),.091*turn,-.116*turn);
 head.rotation.set(-fold*.79-follow-.14*body.rotation.x,.16*turn+.073*(1-pace)*sin(t*.72),.059*turn);
 for(const a of parts){
  const spread=a.s*.962;
  a.thigh.position.x=a.s*.178;
  a.thigh.rotation.set(-.872-.072*fast-.126*air+.53*lift,0,spread);
  // Undo the thigh's outward rotation at the knee so boots hang vertically.
  const shin=.335+.085*air+follow*.71;
  a.shin.rotation.set(shin-a.thigh.rotation.x,0,-spread,'ZXY');
  a.foot.rotation.set(-shin-.092,0,0);
  a.upper.rotation.set(-.346-fold-.18*air-.42*follow,.041*a.s,.087*a.s);
  a.lower.rotation.set(-1.273+.11*air+.093*fast+.73*follow,0,-.309*a.s);
 }
 horseTack(mount,rig);
}

// Solve in the horse's frame. All lengths come from the rider's rig, including
// an offset elbow or larger hands on a custom traveller rig. The pole picks
// which way the knee or elbow bends as the rider changes sides.
function transferLimb(origin,rotation,upper,lower,tip,target,pole,boot,blend){
 const pivot=upper.position.clone().applyQuaternion(rotation).add(origin);
 const delta=target.sub(pivot),A=lower.position.length(),B=tip.length();
 const reach=clamp(delta.length(),abs(A-B)+.001,A+B-.001);
 const along=(A*A-B*B+reach*reach)/(2*reach);
 delta.normalize();pole.projectOnPlane(delta).normalize();
 const elbow=delta.clone().multiplyScalar(along).addScaledVector(pole,sqrt(max(0,A*A-along*along)));
 const fore=delta.multiplyScalar(reach).sub(elbow);
 // Use a common bend axis for both links to avoid twisting the glove or
 // turning the boot upside down when it rises above the supporting hip.
 const axis=V().crossVectors(elbow,fore).normalize().multiplyScalar(boot?1:-1);
 function align(link,rest){
  const y=link.normalize().negate(),z=V().crossVectors(axis,y);
  const q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(axis,y,z));
  return q.multiply(new T.Quaternion().setFromUnitVectors(rest.clone().normalize(),V(0,-1,0)));
 }
 const first=align(elbow,lower.position),second=align(fore,tip);
 upper.quaternion.slerp(rotation.clone().invert().multiply(first),blend);
 lower.quaternion.slerp(first.invert().multiply(second),blend);
 if(boot)boot.foot.quaternion.slerp(second.invert().multiply(boot.rotation),blend);
}

function poseHorseTransfer(h,actor,side,foot,t,leaving){
 if(t>=1)return;
 const {rig}=actor,{base,chest,head,parts}=rig;
 const start=h.model.worldToLocal(foot.clone()),seat=base.position.clone();
 const ease=(a,b)=>smooth(a,b,t);
 const turn=ease(0,.224)*(1-ease(.36,.71)),plant=ease(.072,.327);
 const rise=ease(.277,.608),sit=ease(.61,.936);
 const load=ease(.114,.228)*(1-ease(.228,.326));
 const push=ease(.313,.527)*(1-ease(.588,.884));
 const over=ease(.387,.644)*(1-ease(.651,.843));
 const ankle=parts[0].upper.isBone?.088:.1,stance=parts[0].upper.isBone?.102:.119;
 const standing=ankle-parts[0].shin.position.y-parts[0].foot.position.y;
 // Turn toward the pommel, compress through the grounded leg and transfer
 // the weight to the near stirrup. On landing the knee takes a deeper bend.
 base.position.set(
  mix(mix(start.x,.836*side,ease(0,.209)),.394*side,ease(.364,.626)),
  mix(start.y+standing-(leaving?.092:.056)*load,seat.y+.189,rise),
  mix(start.z,-.09,ease(.021,.263))+.043*push);
 base.position.x=mix(base.position.x,seat.x,ease(.539,.886));
 base.position.y=mix(base.position.y,seat.y,sit);
 base.position.z=mix(base.position.z,seat.z,sit);
 base.rotation.set(base.rotation.x*sit,-side*1.117*turn,
  -side*.217*over+base.rotation.z*sit);
 const lean=.033+.477*turn+.474*push-.242*ease(.33,.446)*(1-ease(.446,.552));
 chest.rotation.set(mix(lean,chest.rotation.x,sit),-side*.367*turn+chest.rotation.y*sit,
  side*.174*turn+side*.208*over+chest.rotation.z*sit);
 head.rotation.set(mix(-.037-.38*turn-.348*push,head.rotation.x,sit),
  -side*(.351*ease(0,.124)*(1-ease(.176,.397))-.372*ease(.287,.46)*(1-ease(.48,.728)))+head.rotation.y*sit,
  -side*.116*turn+head.rotation.z*sit);
 const torso=base.quaternion.clone().multiply(chest.quaternion);
 const shoulders=chest.position.clone().applyQuaternion(base.quaternion).add(base.position);
 for(const a of parts){
  const {s,thigh,shin,upper,lower}=a,near=s===side;
  const insert=ease(.28,.62);
  thigh.position.x=s*mix(stance,.178,ease(.375,.789));
  const target=V(stance*s,ankle,.035*s).add(start);
  let pole,bootPitch,bootYaw;
  if(near){
   // Lift the toe into the iron first. The heel sinks as the leg straightens.
   target.y=mix(target.y,1.158,plant);
   target.z=mix(target.z,-.009,plant);
   target.x=side*mix(abs(start.x)+stance,.628,ease(.053,.21))-side*.084*rise;
   target.y+=.179*rise;
   target.z+=.084*sin(PI*plant)-.155*ease(.228,.373)*(1-ease(.411,.579));
   pole=V(side*(-.211*turn+.62*rise),.193*plant,1);
   bootPitch=.242*sin(PI*plant)-.092*rise;
   bootYaw=-side*.791*turn;
  }else{
   // Follow a high arc behind the cantle before lowering the outside heel.
   const cross=ease(.51,.815),lowering=ease(.684,.91);
   target.x=mix(mix(target.x,.724*side,ease(.31,.501)),-.599*side,cross);
   target.y=mix(target.y,seat.y+.281,ease(.277,.646));
   target.y=mix(target.y,1.355,lowering);
   target.z=mix(target.z,-.803,ease(.237,.625))+.76*lowering;
   pole=V(side*(.241*insert-1.171*ease(.568,.754)),.663*over,1);
   bootPitch=.946*insert*(1-ease(.674,.918));
   bootYaw=-side*(.421*turn+.73*over);
  }
  const rotation=new T.Quaternion().setFromEuler(new T.Euler(bootPitch,bootYaw,0,'YXZ'));
  transferLimb(base.position,base.quaternion,thigh,shin,a.foot.position,target,pole,
   {foot:a.foot,rotation},1-ease(near?.631:.819,.961));

  // One hand takes the pommel, the other braces on the cantle. The rear
  // hand releases before the trailing leg crosses over the horse.
  const grasp=ease(near?0:.027,near?.191:.235);
  const release=near?ease(.544,.887):ease(.41,.736);
  const reach=V(side*(near?.287:.298),near?1.809:1.829,near?.182:-.35);
  const elbow=V(side*(near?.31:1.26),-.173,-1);
  upper.rotation.set(mix(.137,upper.rotation.x,release),upper.rotation.y*release,
   mix(.147*s,upper.rotation.z,release));
  lower.rotation.set(mix(-.279,lower.rotation.x,release),0,lower.rotation.z*release);
  const palm=V(-s*.024,upper.isBone?-.37:-.339,.042);
  const hand=palm.clone().applyQuaternion(lower.quaternion).add(lower.position)
   .applyQuaternion(upper.quaternion).add(upper.position).applyQuaternion(torso).add(shoulders);
  hand.lerp(reach,grasp*(1-release));
  transferLimb(shoulders,torso,upper,lower,palm,hand,elbow,null,
   smooth(0,.33,grasp)*(1-smooth(.74,1,release)));
 }
 // The seated drape is already on the rig. Let the hem hang down until
 // the hips rise, trail the push and fan across the rump after the boot.
 if(rig.cape&&t<.902){
  const {geometry}=rig.cape,{position,uv}=geometry.attributes;
  const seatCloth=ease(.408,.795),trail=ease(.317,.626)*(1-ease(.694,.902));
  for(let i=0;i<position.count;i++){
   const u=uv.getX(i),v=1-uv.getY(i),edge=2*u-1;
   if(v<.26)continue;
   const drape=(1-seatCloth)*smooth(.26,.545,v);
   const y=.566-(rig.pack?1.18:1.02)*v+.094*edge*edge*v*v;
   const z=-(rig.pack?.239:.199)-.17*v-.044*sin(v*PI)+.086*edge*edge+.031*sin(29*u+v);
   position.setY(i,mix(position.getY(i),y,drape)+v*v*.136*trail);
   position.setZ(i,mix(position.getZ(i),z,drape));
  }
  position.needsUpdate=true;geometry.computeVertexNormals();
 }
 horseTack(h,rig,{side,near:ease(.269,.337),far:ease(.857,.944),front:ease(.167,.25),back:ease(.62,.741)});
}

const campHomes=new Map();
const campFloors=[];
const starMat=()=>new T.MeshLambertMaterial({map:assets3.star,side:T.DoubleSide});
function waveFlag(g,x,y,z,color,w=1.48,h=.5){
 const a=surface(g,cloth(color),14,3,(u,v)=>[u*w,h*(-v*(1-u)-u*.45),0]);
 a.position.set(x,y,z);
 const k=rand(0,6),p=a.geometry.attributes.position;
 animations.push(t=>{
  for(let i=0;i<p.count;i++){
   let u=p.getX(i)/w;p.setZ(i,u*(.22*sin(8*u-4*t+k)+.14*sin(6*t-4*u)))
  }
  p.needsUpdate=true;a.geometry.computeVertexNormals()
 })
}
// The wick lights only the panes. Keep the hot centre and amber edges
// on the solid glass so the metal cage always cuts a clean silhouette.
function lampGlass(color){
 assets3.lampGlass??=texture(8,64,(ctx,w,h)=>{
  const wash=ctx.createLinearGradient(0,0,0,h);
  for(const [stop,tint] of [[0,'#e58132'],[.25,'#ffecbc'],[.61,'#ffffff'],[1,'#e89449']])wash.addColorStop(stop,tint);
  ctx.fillStyle=wash;ctx.fillRect(0,0,w,h);
 },false);
 return new T.MeshBasicMaterial({map:assets3.lampGlass,color});
}

// Reuse two short-range lights for the nearest visible lamps. The source
// can be attached to a moving hand or offset from a batch of hanging glass.
const lampSources=[],lampLights=[];
function lampSpill(anchor,power,reach,offset=V(),color=0xffa245){
 lampSources.push({anchor,power,reach,offset,color,point:V()});
}
function prepareLampLights(){
 for(let i=0;i<min(2,lampSources.length);i++)lampLights.push(add(world,new T.PointLight(0xffa245,0,4,1.35)));
}
// Use one local cube shadow for the closest light. Keep the shader layout
// stable between lamps, and skip the six depth views when the wick is dark.
const lastWick=V();
let lampShadowTime=-1;
function updateLampShadow(light){
 const size=graphics.settings.shadows/8,shadow=light.shadow;
 light.castShadow=!!size;
 shadow.autoUpdate=shadow.needsUpdate=false;
 if(!size||shadow.mapSize.x!==size){
  shadow.map?.dispose();shadow.map=null;
  if(!size)return;
  shadow.mapSize.set(size,size);
  // Start past the lantern's own cage and brass cap.
  shadow.camera.near=.38;
  shadow.normalBias=.019;shadow.bias=-.0025;shadow.radius=2.2;
 }
 if(!light.intensity||!renderer.shadowMap.autoUpdate)return;
 const elapsed=time-lampShadowTime;
 const close=light.position.distanceToSquared(worldTools.viewpoint)<(light.distance+1)**2;
 const interval=close?(size>=256?1/15:1/10):.32;
 // The light can jump from one lamp to another or sway in a hand.
 if(!shadow.map||elapsed<0||elapsed>=interval-.001||
  lastWick.distanceToSquared(light.position)>.0225||!shadowTexture){
  shadow.needsUpdate=true;
  lastWick.copy(light.position);lampShadowTime=time;
 }
}
function updateLampLights(){
 const eye=worldTools.viewpoint;
 let first,second,limit=14*14;
 for(const source of lampSources){
  const {anchor,point,offset}=source;
  point.copy(offset).applyMatrix4(anchor.matrixWorld);
  const d=point.distanceToSquared(eye);
  if(d>=limit)continue;
  let parent=anchor;
  while(parent&&parent.visible&&parent!==world)parent=parent.parent;
  if(parent!==world)continue;
  source.d=d;
  if(!first||d<first.d){
   if(second)limit=second.d;
   second=first;first=source;
  }else if(!second||d<second.d){
   if(second)limit=second.d;
   second=source;
  }else limit=d;
 }
 for(let i=0;i<lampLights.length;i++){
  const light=lampLights[i],source=i?second:first;
  if(!source){light.intensity=0;continue}
  // Fade near the third lamp's distance to soften handoffs along a row.
  const fade=smooth(0,3,limit-source.d)*(1-smooth(81,196,source.d));
  light.position.copy(source.point);light.updateMatrixWorld();
  light.color.setHex(source.color);light.distance=source.reach;
  const power=source.power*fade*(1-climate.day*(1-.48*climate.insideLight));
  light.intensity=power<.01?0:power;
 }
 if(lampLights.length)updateLampShadow(lampLights[0]);
}
function lamp(g,x,y,z,s=1,spill=true){
 const l=group(g,x,y,z);l.scale.setScalar(s);
 const glass=rod(l,lampGlass(0xffdf8d),0,0,0,.104,.255,.112,6,false);
 if(spill)lampSpill(glass,1.65*s,3.8*s);
 for(let a=0;a<6;a++)rod(l,iron,.108*sin(a*PI/3),0,.108*cos(a*PI/3),.009,.28,.009,5);
 rod(l,iron,0,-.139,0,.13,.04,.13,6);rod(l,brass,0,.163,0,.168,.1,.049,6);
 hoop(l,iron,0,.25,0,.048,.009);
}
function glow(g,x,y,z,col,size,opacity){
 const s=add(g,new T.Sprite(new T.SpriteMaterial({map:assets3.ao,color:col,opacity,transparent:true,depthWrite:false,blending:T.AdditiveBlending})),x,y,z);
 s.scale.setScalar(size);return s
}
function crate(g,x,z,s=.76,a=0,y=0){
 const b=group(g,x,y,z,a),m=tim(oak);
 box(b,tim(0x885735),0,s*.49,0,s*.96,s*.96,s*.96);
 for(let side of [-1,1]){
  for(let i of [-.44,.44]){
   box(b,m,i*s,s*.5,side*s*.49,s*.11,s,.08);
   box(b,m,side*s*.49,s*(.5+i),0,.085,s*.11,s);
   box(b,m,0,s*(.5+i),side*s*.49,s,s*.1,.086)
  }
  for(let i of [-.21,0,.21])box(b,dark,s*i,s*.5,side*s*.482,.012,s*.89,.009);
  box(b,m,0,s*.5,side*s*.5,s*.101,s*1.19,.056).rotation.z=side*PI/4;
  box(b,m,side*s*.493,s*.5,0,.065,s*1.2,.11*s).rotation.x=.74
 }
 if(y===0){solid(b,0,0,s,s,s,false);shadow(b,0,0,s*2.2,s*2.2,.74)}
}
function barrel(g,x,z,s=1){
 const b=group(g,x,0,z);b.scale.setScalar(s);
 form(b,tim(0xa06636),[[0,.315,.315],[.18,.36,.36],[.48,.382,.382],[.72,.36,.36],[.945,.317,.317]]);
 for(let [y,r] of [[.078,.344],[.285,.38],[.67,.376],[.878,.34]])rod(b,iron,0,y,0,r,.059,r,16);
 for(let i=0;i<14;i++){
  let a=i*TAU/14;cable(b,0x472e1c,[[.317*sin(a),.02,.317*cos(a)],[.38*sin(a),.48,.38*cos(a)],[.317*sin(a),.94,.317*cos(a)]],.006,3)
 }
 rod(b,tim(wood),0,.937,0,.317,.018,.315,16);shadow(b,0,0,1.65,1.65,.67);
 solid(b,0,0,.71*s,.71*s,.92*s,false)
}
const walnut=tim(0x543329), limestone=0x938878;
function fixture(g,c,x,y,z,w,h,d){
 box(g,c,x,y,z,w,h,d);
 solid(g,x,z,w,d,y+h/2);
}
function notice(g,name,x,y,z){
 const map=texture(512,96,(ctx,w,h)=>{
  ctx.fillStyle='#42271b';ctx.fillRect(0,0,w,h);
  ctx.strokeStyle='#dca751';ctx.lineWidth=5;ctx.strokeRect(6,6,w-12,h-12);
  ctx.font='600 55px Cinzel, Georgia, serif';ctx.textAlign='center';
  ctx.fillStyle='#ffedb9';ctx.fillText(name,w/2,67,w-38)
 },false);
 shaped(g,plane,new T.MeshBasicMaterial({map}),x,y,z,2.7,.51,1,false);
}
function horse(g,x,c,mane,mark,i,draft=false){
 const model=group(g,x,0,.61,rand(-.08,.08));
 const body=group(model,0,1.3,0);
 ball(body,c,0,.01,0,.414,.426,.941);
 ball(body,c,0,.06,-.628,.389,.441,.453);
 ball(body,c,0,-.04,.594,.367,.454,.43);
 const legs=[],bits=[];
 for(const s of [-1,1]){
  legs.push(horseLeg(model,s,false,c,mane,mark),horseLeg(model,s,true,c,mane,mark));
 }
 if(!draft)horseSaddle(body);
 packFur(body);
 const neck=group(body,0,.057,.596);
 form(neck,c,[[-.23,.29,.26],[.019,.319,.4],[.36,.238,.352,.131],[.773,.164,.236,.297],[.889,.12,.17,.398]]);
 // The mane follows the crest, with tapered locks falling to the left.
 for(let j=0;j<15;j++){
  const u=j/14,y=.15+.71*u,z=-.293+.424*u;
  const length=.263+.043*sin(4.34*j)-.053*u;
  const tint=C(mane).multiplyScalar(1.15+.245*sin(7*j)).getHex();
  const x=.287-.091*u;
  form(neck,tint,[
   [y-length,.016,.009,z+.087,-x+.018],[y-.119,.069,.056,z+.099,-x],
   [y-.018,.117,.091,z+.053,-x*.67],[y+.062,.123,.082,z+.031,-.072],
   [y+.101,.056,.052,z+.066,-.036]
  ],10);
 }
 packFur(neck);
 const head=group(neck,0,.77,.431);head.rotation.x=.62;
 ball(head,c,0,0,.136,.172,.208,.252);
 ball(head,c,0,.028,.372,.129,.143,.298);
 ball(head,mane,0,-.002,.579,.122,.11,.115);
 if(mark)ball(head,0xffefd7,0,.166,.313,.039,.028,.214).rotation.x=.14;
 for(let s of [-1,1]){
  rod(head,c,s*.093,.248,-.015,.064,.242,.008,8).rotation.z=-s*.18;
  ball(head,0x1d1410,s*.151,.056,.226,.03,.032,.033);
  ball(head,0xffe3c2,s*.175,.067,.232,.008);
  ball(head,0x1d1919,s*.082,.026,.64,.029,.017,.041);
  beam(head,0x522918,[s*.172,-.04,.086],[s*.121,.018,.49],.018);
  ball(head,brass,s*.153,-.019,.277,.025);
  const bit=group(head,s*.129,-.042,.503);
  hoop(bit,brass,0,0,0,.038,.009).rotation.y=PI/2;
  bits.push(bit);
 }
 ball(head,mane,0,.186,.077,.102,.049,.18).rotation.x=.25;
 for(let [y,z,r] of [[.013,.493,.122],[.004,.113,.2]])hoop(head,0x543322,0,y,z,r,.015,1.05);
 const tail=group(body,0,.259,-.977);
 form(tail,mane,[[-.979,.038,.049,-.129],[-.806,.115,.109,-.14],[-.528,.121,.133,-.142],
  [-.254,.099,.098,-.103],[-.134,.089,.092,-.088],[.018,.059,.044]],12,.063);
 for(let j=0;j<9;j++){
  const a=TAU*j/9,x=.088*sin(a),z=.096*cos(a);
  const tint=C(mane).multiplyScalar(1.16+.31*sin(j*6.96)).getHex();
  beam(tail,tint,[x*.75,-.69,z*.73-.137],[x*.75+.026,-.99+.093*sin(j*3),z*.7-.182],.043,.005);
 }
 const shade=shadow(model,0,0,2.1,3.54,.8);
 packFur(head);packFur(tail);
 const motion={phase:0,pace:0,air:0,grade:0,trot:0,gallop:0,length:1.396};
 const h={model,body,index:i,neck,head,bits,legs,tail,shade,motion};
 if(!draft){
  const gate=point(g,x,2.24);
  h.tack=[horseStirrup(model,-1),horseStirrup(model,1)];
  Object.assign(h,{saveId:content.story.horseIds[i],stall:g,parked:false,gate:{x:gate[0],z:gate[1]}});
  horses.push(h);
  animations.push((t,dt)=>{
   if(h!==mount&&!(boarding?.horse===h&&boarding.stall)&&!h.stepAside&&model.visible)animateHorse(h,dt,0,0,false,t);
  });
 }
 animateHorse(h,0,0,0);
 return h;
}

// Local +Z points toward the team. Only the box, seats and steps ride the
// springs. The running gear follows the road, and the horse has its own frame.
function coachWheel(axle,s,x,r,paint,trim){
 const wheel=group(axle,s*x),hub=.118;
 wheel.userData.radius=r;
 // A wooden felloe, thin iron tyre and painted bead on the sidewall.
 function band(material,inner,outer,width){
  const profile=[[-1,inner],[-1,outer],[1,outer],[1,inner],[-1,inner]];
  surface(wheel,material,36,4,(u,v)=>{
   const [q,d]=profile[round(v*4)];
   return [q*width,cos(u*TAU)*d,sin(u*TAU)*d];
  });
 }
 band(tim(0x99512a),r-.094,r-.021,.056);
 band(metal(0x393136),r-.024,r,.064);
 band(trim,r-.052,r-.04,.058);
 for(let i=0;i<10;i++){
  const a=i*TAU/10,y=cos(a),z=sin(a);
  beam(wheel,tim(i%2?0xa35b2f:0xbd7741),[0,y*.09,z*.09],[0,y*(r-.076),z*(r-.076)],.032,.021,7);
  const d=r-.068;
  ball(wheel,trim,s*.057,d*y,d*z,.009,.012,.012,rough);
 }
 function nave(c,h,r,w){
  rod(wheel,c,h*s,0,0,r,w,r,12).rotation.z=PI/2;
 }
 nave(paint,0,hub,.19);
 nave(trim,.082,hub+.004,.025);
 nave(metal(iron),.116,.081,.05);
 nave(trim,.143,.05,.024);
 box(wheel,metal(iron),s*.153,0,0,.022,.053,.053).rotation.x=.64;
 pack(wheel);
 return wheel;
}

function makeCoach(root,index,freight=false){
 const cart=group(root),wheels=[],deck=group(cart),steer=group(cart,0,.465,.78);
 const gothic=settings.assetLibrary==='gothic';
 const variant=(abs(index)+(settings.camp?0:gothic?2:1)+(freight?1:0))%3;
 const paint=tim([0x15525b,0x913a2e,0x373458][variant]);
 const cushion=cloth([0x8e2c29,0x31535a,0x742332][variant]);
 const trim=metal(gothic?0xc6b49b:0xe9b057),rim=metal(0x413638);
 const leather=0x532c1d,oak=tim(gothic?0x82422d:0xa46033),sides=[-1,1];
 const frame=group(cart),rear=group(frame,0,.62,-.732);
 shadow(cart,0,0,3.54,4.35,.76);
 for(const axle of [rear,steer]){
  beam(axle,rim,[-.975,0,0],[.975,0,0],.068,.068,10);
  box(axle,walnut,0,0,0,1.67,.152,.162);
  for(const s of sides)box(axle,rim,s*.721,0,0,.102,.164,.174);
 }
 for(const s of sides){
  box(frame,walnut,.55*s,.585,-.08,.12,.128,2.1);
  // Nested spring leaves under the long side rails.
  for(let i=0;i<2;i++){
   const h=.563+.026*i,d=.438+.115*i;
   cable(frame,rim,[[-d,0],[-d*.58,-.106],[0,-.139],[d*.58,-.106],[d,0]].map(([z,y])=>[.715*s,h+y,z]),.021);
  }
  for(const z of [-.54,.54])box(frame,rim,.715*s,.61,z,.083,.167,.063);
  box(frame,walnut,.715*s,.66,0,.103,.096,2.1);
 }
 rod(steer,rim,0,.113,0,.346,.092,.331,16);
 box(frame,walnut,0,.655,.78,1.42,.09,.3);
 // A forked drawbar turns with the fore axle. Both shafts swivel on the
 // pins at its ends, so the collar can rise and fall without lifting a wheel.
 for(const s of sides){
  const x=.483*s;
  beam(steer,walnut,[x,0,0],[x,.114,.346],.119,.129,4);
  beam(steer,rim,[x-.077,.114,.346],[x+.077,.114,.346],.058);
 }
 pack(frame);pack(steer);
 for(const s of sides){
  wheels.push(coachWheel(rear,s,.949,.62,paint,trim));
  wheels.push(coachWheel(steer,s,.955,.465,paint,trim));
 }

 // Plank floor and footwell. The open-backed bench leaves room for a cloak
 // to hang down behind either cushion.
 for(let i=0;i<11;i++)box(deck,i%2?oak:tim(0x94502c),0,.734,-1.013+i*.216,1.55,.072,.211);
 box(deck,paint,0,.945,.315,1.48,.346,.459);
 box(deck,walnut,0,1.086,.315,1.626,.091,.532);
 for(const s of sides){
  box(deck,trim,s*.4,1.142,.31,.771,.038,.512);
  box(deck,cushion,s*.4,1.166,.31,.778,.068,.51);
  box(deck,oak,s*.768,.777,.02,.105,.156,2.353);
  box(deck,trim,s*.814,.827,.02,.021,.022,2.367);
  // Painted framing, brass inlays and finials.
  for(let i=0;i<2;i++)box(deck,i?paint:oak,s*.772,.927+i*.151,-.29,.078,.147,1.69);
  for(const z of [-1.086,-.264,.512]){
   box(deck,walnut,s*.777,1.001,z,.103,.432,.083);
   for(const y of [.903,1.109])ball(deck,trim,s*.828,y,z,.015,.022,.022,rough);
  }
  box(deck,walnut,s*.773,1.198,-.29,.108,.086,1.746);
  box(deck,trim,s*.773,1.168,-.29,.114,.021,1.751);
  for(const z of [-.68,.125]){
   const badge=group(deck,.817*s,1.074,z,s*PI/2);
   box(badge,trim,0,0,0,.556,.015,.014);
   for(const k of sides)box(badge,trim,.262*k,0,.006,.046,.046,.017).rotation.z=PI/4;
   box(badge,trim,0,0,.013,.132,.132,.017).rotation.z=PI/4;
   box(badge,paint,0,0,.025,.089,.089,.011).rotation.z=PI/4;
   ball(badge,trim,0,0,.035,.034,.034,.017,rough);
  }
  for(const z of [-.236,.491]){
   rod(deck,oak,s*.781,1.341,z,.043,.249,.031);
   rod(deck,trim,s*.781,1.424,z,.047,.05,.048);
   ball(deck,trim,s*.781,1.478,z,.052,.059,.052,rocky);
  }
  beam(deck,walnut,[s*.781,1.453,-.236],[s*.781,1.453,.491],.039);
  // A tread between the wheels and a short stirrup beside the drawbar.
  // Leave the side of the footwell open for the second boot.
  for(const [x,z,width,depth] of [[.965,.063,.226,.236],[.703,1.276,.218,.168]]){
   for(const k of sides){
    const u=s*(x+k*(width*.5-.035));
    beam(deck,rim,[s*.731,.732,min(z,1.097)],[u,.354,z],.029);
    box(deck,rim,u,.413,z,.029,.012,depth);
   }
   box(deck,oak,s*x,.38,z,width,.054,depth);
   box(deck,trim,s*(x+width*.5),.378,z,.018,.058,depth);
  }
  // A second handhold returns from the dash, clear of the wheel.
  cable(deck,rim,[[.771*s,1.203,1.24],[.771*s,1.383,1.234],[.771*s,1.403,1.117],[.771*s,.827,1.058]],.024);
  beam(deck,walnut,[.771*s,1.406,1.095],[.771*s,1.407,1.212],.033);
  // Rear boarding step between the two lamps.
  beam(deck,rim,[s*.436,.72,-.926],[s*.436,.377,-1.313],.052,.051,4);
  box(deck,paint,s*.532,.941,-1.125,.55,.321,.095);
  box(deck,oak,s*.532,1.119,-1.125,.555,.057,.118);
  const seal=group(deck,s*.5,.949,-1.181);
  box(seal,trim,0,0,0,.127,.127,.015).rotation.z=PI/4;
  box(seal,paint,0,0,-.013,.09,.09,.015).rotation.z=PI/4;
  ball(seal,trim,0,0,-.023,.024,.024,.012,rough);
  for(const x of [.293,.704]){
   box(deck,rim,s*x,.944,-1.173,.066,.354,.024);
   for(const y of [.829,1.056])ball(deck,trim,s*x,y,-1.192,.02,.02,.01,rough);
  }
  rod(deck,rim,s*.713,1.184,-1.087,.077,.139);
  lamp(deck,s*.713,1.397,-1.087,.86,false);
 }
 box(deck,oak,0,.403,-1.249,1.022,.073,.293);
 box(deck,rim,0,.408,-1.389,1.036,.084,.027);
 for(let i=-1;i<=1;i++)box(deck,rim,0,.442,-1.243+i*.061,.949,.014,.025);

 const apron=group(deck,0,.781,1.158);
 apron.rotation.x=.218;
 box(apron,paint,0,.219,0,1.601,.498,.087);
 for(const h of [.035,.432])box(apron,oak,0,h,0,1.65,.074,.117);
 box(apron,trim,0,.371,.038,1.599,.018,.02);
 for(const s of sides){
  box(apron,rim,.71*s,.244,.041,.067,.444,.045);
  const x=-.4+s*.204;
  cable(apron,rim,[[x,.437,0],[x,.538,-.024],[x,.592,-.086]],.019);
  hoop(apron,trim,x,.649,-.086,.064,.013);
 }
 for(const angle of [0,PI/4]){
  const rose=group(apron,0,.221,.063);
  rose.rotation.z=angle;
  for(const s of sides)box(rose,trim,0,0,0,.028,.304,.018).rotation.z=s*PI/4;
 }
 ball(apron,trim,0,.221,.079,.077,.077,.037,rocky);
 if(freight){
  // Dyers carry bound bolts of cloth. Other traders carry a boarded coffer.
  for(const s of sides){
   const load=group(deck,.422*s,.77,-.758);
   if(s===(index%2?-1:1)){
    for(const [x,y,tone] of [[-.147,.147,0xd3af7a],[.147,.147,0x9d4738],[0,.397,0x3e7668]]){
     rod(load,cloth(tone),x,y,0,.151,.621,.151,12).rotation.x=PI/2;
     for(const z of [-.182,.182])rod(load,leather,x,y,z,.155,.042,.155,12).rotation.x=PI/2;
     rod(load,cloth(0xe4cc93),x,y,-.31,.119,.012,.119,12).rotation.x=PI/2;
    }
   }else{
    box(load,oak,0,.235,0,.632,.464,.546);
    box(load,walnut,0,.431,0,.654,.135,.567);
    for(const x of [-.235,.235])box(load,rim,x,.259,0,.058,.512,.579);
    box(load,trim,0,.409,-.29,.123,.131,.035);
    hoop(load,leather,0,.386,-.315,.051,.016);
   }
  }
 }
 pack(deck);
 const shafts=sides.map(s=>{
  const shaft=group(root);
  rod(shaft,oak,0,.5,0,.048,1,.038,8);
  for(const y of [.041,.087,.814,.92,.968])rod(shaft,y===.92?trim:rim,0,y,0,.053,.027,.053,8);
  pack(shaft);
  return shaft;
 });
 const suspension={travel:0,bump:0,pitch:0,roll:0,brake:0,turn:0,velocity:0};
 return {cart,wheels,deck,steer,shafts,suspension,trim};
}

// The harness bobs with the barrel. Brass terrets guide each long rein
// around the quarters, then along the neck to the corresponding bit.
function hitchCoach(w){
 const {draft,trim,cart,deck}=w,leather=0x472319,hide=0x73371e;
 const gear=group(draft.body,0,-1.3,0);
 const saddle=hoop(gear,leather,0,1.31,-.044,.414,.035,1.07);
 saddle.scale.z=1.89;
 const collar=hoop(gear,hide,0,1.442,.683,.39,.069,1.25);
 collar.rotation.x=-.475;
 const binding=hoop(gear,leather,0,1.455,.713,.396,.052,1.25);
 binding.rotation.x=collar.rotation.x;
 const rig=[-1,1].map((s,i)=>{
  const x=.483*s;
  const tug=group(gear,x,1.241,.049);
  hoop(tug,trim,0,0,0,.068,.017);
  cable(gear,leather,[[x,1.26,.051],[.41*s,1.312,.401],[.431*s,1.369,.714]],.038);
  cable(gear,hide,[[x,1.241,.049],[.414*s,1.231,-.538],[.373*s,1.254,-.786],[.258*s,1.274,-.98],[0,1.291,-1.06]],.034);
  const guide=group(gear,.323*s,1.789,-.554);
  hoop(guide,trim,0,0,0,.048,.012);
  cable(gear,leather,[[x,1.241,.049],[.433*s,1.444,-.031],[.321*s,1.663,-.142],[.255*s,1.699,-.56],[.368*s,1.539,-.741],[.389*s,1.246,-.734]],.028);
  beam(gear,trim,[s*.255,1.681,-.552],[s*.323,1.746,-.554],.023);
  for(const [a,b,z] of [[.435,1.36,.71],[.417,1.44,.686],[.403,1.517,.648],[.435,1.34,.005],[.391,1.246,-.731]]){
   ball(gear,trim,s*a,b,z,.028,.04,.04,rocky);
  }
  return {s,tug,guide,shaft:w.shafts[i],bit:draft.bits[i],
   peg:group(w.steer,x,.114,.346),rest:group(deck,-.4+s*.204,1.461,1.217),
   long:horseRein(cart),short:horseRein(cart),anchor:V()};
 });
 pack(gear);
 return rig;
}

function animateCoach(w,dt,distance){
 if(!w.hitch)w.hitch=hitchCoach(w);
 const {cart,wheels,deck,steer,suspension:m,speed}=w;
 const turn=w.turn||0,pace=clamp(abs(speed)/5,0,1),k=1-exp(-dt*9);
 const bend=distance?clamp(turn*dt/distance,-.66,.66):0;
 steer.rotation.y=mix(steer.rotation.y,clamp(atan2(1.512*bend,1),-.133,.133),k);
 for(const wheel of wheels){
  // Outside wheels trace a longer arc, including when backing up.
  const path=distance*(1-wheel.position.x*bend);
  wheel.rotation.x=(wheel.rotation.x+path/wheel.userData.radius)%TAU;
 }

 // The floor pitches under braking and rolls out of a bend. Ruts are
 // distance-based so the vibration eases to a stop even at low frame rates.
 m.travel+=distance;
 const d=m.travel,roughness=reducedMotion.matches?0:pace;
 const roll=cart.rotation.z,pitch=cart.rotation.x;
 const shock=dt?clamp((pitch-(m.grade??pitch))*.039/dt,-.046,.046):0;
 m.grade=pitch;
 const brake=dt?clamp((m.velocity-speed)/dt,-6,9):0;
 m.velocity=speed;
 m.brake=mix(m.brake,brake,k);
 m.turn=mix(m.turn,clamp(turn,-1,1),k);
 m.bump=mix(m.bump,roughness*(.018*sin(d*5.36)+.012*sin(d*8.15+.81))-shock,k);
 m.pitch=mix(m.pitch,.004*m.brake+roughness*.019*sin(d*5.36+1.18)-shock,k);
 m.roll=mix(m.roll,roughness*.019*sin(d*3.47)+.009*m.turn*speed-.12*roll,k);
 // Rotate the box about the sills.
 deck.position.set(.734*m.roll,m.bump,-.734*m.pitch);
 deck.rotation.set(m.pitch,0,m.roll);

 const end=V(),up=V(0,1,0),tip=V(),rest=V();
 for(const a of w.hitch){
  a.peg.getWorldPosition(a.shaft.position);
  a.tug.getWorldPosition(end).sub(a.shaft.position);
  a.shaft.scale.y=end.length();
  a.shaft.quaternion.setFromUnitVectors(up,end.normalize());
  cart.worldToLocal(a.guide.getWorldPosition(a.anchor));
  cart.worldToLocal(a.bit.getWorldPosition(tip));
  cart.worldToLocal(a.rest.getWorldPosition(rest));
  a.short(a.anchor,tip,.216*a.s,.044-.024*pace);
  // Park the lines on the dashboard rings until a driver takes them.
  a.long(rest,a.anchor,0,.063);
 }
}

function seatCoach(w,actor,driver){
 const {body,rig}=actor;
 rig.distant=false;
 w.deck.localToWorld(body.position.set(driver?-.4:.4,1.20,.31));
 body.rotation.set(0,w.cart.rotation.y,0);
}

function poseCoach(w,actor,driver){
 const {body,rig}=actor,{base,chest,head,parts,sh,cape}=rig;
 const {travel,turn,brake,bump}=w.suspension;
 const pace=reducedMotion.matches?0:clamp(abs(w.speed)/5,0,1),clock=time+(driver?0:2.31);
 const sway=sin(3.47*travel-.67)*pace,breath=.012*sin(clock*1.94);
 sh.visible=false;
 rig.motion.pace=rig.motion.run=0;
 // The actor stays in world space. Tilt the pelvis with the seat, sparing
 // the world-facing root so it retains a level heading when stepping down.
 base.quaternion.copy(body.quaternion).invert().multiply(w.deck.getWorldQuaternion(new T.Quaternion()));
 base.position.set(0,.132,0).applyQuaternion(base.quaternion);
 chest.rotation.set((driver?.092:.016)+breath+.008*brake-bump*.77,
  turn*(driver?.15:.07),-turn*.122-.022*sway);
 head.rotation.set(-chest.rotation.x*.56+.015*sin(clock),.094*sin(clock*.81)+.214*turn,-.59*chest.rotation.z);
 for(const a of parts){
  const {s,upper,lower}=a;
  // The skinned traveller wears thinner soles and has longer fingers.
  const ankle=upper.isBone?.088:.1;
  placeBoot(a,.132-.009+.43/body.scale.y-ankle,(driver?.49:.438)+.033*s,.069*s,0);
  const tug=sin(5.36*travel-.67)*pace*.055+.172*turn*s+.021*brake;
  if(driver){
   upper.rotation.set(-.795+breath+tug,0,s*.081);
   lower.rotation.set(-1.064-.46*tug,0,-s*.329);
   const line=w.hitch[s<0?0:1];
   const grip=w.cart.worldToLocal(lower.localToWorld(V(-s*.018,upper.isBone?-.37:-.334,.039)));
   line.long(grip,line.anchor,.017*s,.021+.044*(1-pace)-.017*turn*s);
  }else{
   upper.rotation.set(-.211+breath+.024*sway,0,s*.076);
   lower.rotation.set(-.927+.008*brake,0,-s*.431);
  }
 }
 if(cape?.visible){
  // Drape the lower folds over the cushion edge. The character animation
  // regenerates these positions every frame, also on the first frame on foot.
  const p=cape.geometry.attributes.position;
  for(let i=0;i<p.count;i++){
   const y=p.getY(i),f=smooth(-.093,.082,-y);
   p.setX(i,.341*Math.tanh(p.getX(i)/.341));
   p.setZ(i,mix(p.getZ(i),-.365+.25*(p.getZ(i)+.33),f));
   p.setY(i,max(-.503,y));
  }
  p.needsUpdate=true;
  cape.geometry.computeVertexNormals();
 }
}

// Solve a two-link chain in its parent's coordinates. The bend direction
// selects which way the knee or elbow points. Clamp distant targets at
// full reach so neither a long step nor a banked road stretches a limb.
function coachReach(upper,lower,tip,target,bend,weight){
 const offset=lower.position,first=offset.length(),last=tip.length();
 const dir=upper.parent.worldToLocal(target).sub(upper.position);
 const d=clamp(dir.length(),abs(first-last)+.01,first+last-.001);
 dir.normalize();
 const along=(first*first-last*last+d*d)/(2*d);
 // Carry the pole from the bind direction. Projecting a fixed pole onto
 // the reach plane would flip a raised knee as the boot moves past the hip.
 bend.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0,-1,0),dir));
 const joint=bend.setLength(sqrt(max(0,first*first-along*along))).addScaledVector(dir,along);
 const q=new T.Quaternion().setFromUnitVectors(offset.clone().normalize(),joint.clone().normalize());
 const end=dir.multiplyScalar(d).sub(joint).normalize().applyQuaternion(q.clone().invert());
 upper.quaternion.slerp(q,weight);
 lower.quaternion.slerp(q.setFromUnitVectors(tip.clone().normalize(),end),weight);
}

// The body remains at its logical seat; the pelvis carries the visible pose.
// Use the same contacts in reverse on the way out. Each planted boot stays
// in deck space right up to toe-off, independent of the frame interval.
function poseCoachTransfer(w,actor,side,foot,t,leaving){
 if(t>=1)return;
 const {deck,cart}=w,{body,rig}=actor,{base,chest,head,parts,cape}=rig;
 const toWorld=v=>deck.localToWorld(v),local=v=>deck.worldToLocal(v);
 const front=local(foot.clone()).z>1.4,driver=!w.driver;
 const hip=local(base.getWorldPosition(V())),seat=hip.clone();
 const seatPose=base.quaternion.clone();
 // If the driver has to board from the passenger side, cross the empty
 // bench only once the first foot is securely inside the well.
 const cross=seat.x*side<0?.8*side:0;
 const planted=parts.map(a=>local(a.foot.getWorldPosition(V())));
 const step=front?V(.703*side,.415,1.276):V(.965*side,.415,.063);
 const ease=(a,b)=>smooth(a,b,t),pulse=(a,b,c,d)=>ease(a,b)*(1-ease(c,d));
 const crouch=ease(.01,.293),up=ease(.267,.551),onto=ease(.561,.821),sit=ease(cross?.867:.774,.995);
 const yaw=-side*(front?2.176:.651)*pulse(.01,.284,.45,.805);
 const turn=new T.Quaternion().setFromAxisAngle(V(0,1,0),yaw);
 const height=parts[0].upper.isBone?.907:.912;
 const standing=local(foot.clone().add(V(0,height,0)));
 hip.copy(standing).lerp(V(side*(front?.987:1.212),.813,front?1.579:.324),ease(.015,.39));
 hip.lerp(V(side*(front?.9:.934),1.221,front?1.399:.501),up);
 hip.lerp(V(seat.x+cross+.099*side,1.578,.644),onto);
 hip.x-=cross*ease(.721,.946);
 hip.lerp(seat,sit);
 base.position.copy(body.worldToLocal(toWorld(hip)));
 base.quaternion.identity().slerp(seatPose,crouch).multiply(turn);
 const brace=pulse(0,.255,.545,.825),lowering=pulse(.588,.807,.843,1);
 const look=leaving?-1:1;
 const gather=driver&&!cross?pulse(.725,.831,.856,.964):0;
 chest.rotation.set(mix(.033+.31*brace+.319*lowering+.208*gather,chest.rotation.x,sit),
  mix(-side*.124*brace,chest.rotation.y,sit),mix(-side*.112*brace,chest.rotation.z,sit));
 head.rotation.set(mix(-.023+.162*brace-.089*lowering,head.rotation.x,sit),
  mix(-side*(.21*brace+.148*look*lowering),head.rotation.y,sit),mix(side*.081*brace,head.rotation.z,sit));

 for(const a of parts){
  const {s,thigh,shin,foot:boot,upper,lower}=a,first=s!==side;
  // Match each ankle to its standing position, tread and flat deck.
  const ankle=upper.isBone?.088:.1;
  const floor=planted[s<0?0:1];
  if(cross){
   const stride=first?ease(.702,.906):ease(.769,.965);
   floor.x+=cross*(1-stride);floor.y+=.091*sin(PI*stride);
  }
  const from=foot.clone().add(V(thigh.position.x,ankle,.035*s).applyQuaternion(body.quaternion));
  const target=local(from);
  const plant=step.clone();plant.y+=ankle;
  const swing=first?ease(.593,.855):ease(.263,.615);
  if(first){
   const place=ease(.028,.274);
   target.lerp(plant,place);target.y+=.138*sin(PI*place);
   target.x=mix(target.x,floor.x,ease(front?.616:.657,.834));
   target.z=mix(target.z,floor.z,front?ease(.681,.811):ease(.601,.758));
   target.y=mix(target.y,front?1.428:1.329,ease(front?.548:.588,front?.704:.692));
   target.y=mix(target.y,floor.y,ease(front?.744:.734,.846));
  }else{
   target.x=mix(target.x,floor.x,ease(front?.432:.334,.595));
   target.z=mix(target.z,floor.z,ease(.263,front?.53:.459));
   target.y=mix(target.y,1.117,ease(.267,.457));
   target.y=mix(target.y,floor.y,ease(.514,.608));
  }
  const finish=ease(.928,.996),toe=boot.quaternion.clone();
  // Lead with the knee turned out beside the wheel, then bring it
  // through over the sill once the other boot is inside.
  const knee=first?mix(front?-.308:-1.27,.188,swing)+.675*sin(PI*swing):.464;
  coachReach(thigh,shin,boot.position,toWorld(target),V(s*sin(knee),0,cos(knee)),1-finish);
  // Counter-rotate the ankle so the tread and sole meet flat.
  const point=first?pulse(.014,.261,.589,.817):pulse(.271,.395,.459,.601);
  const shoe=new T.Quaternion().setFromEuler(new T.Euler((first?.081:.272)*sin(PI*swing),-side*.516*point,0,'YXZ'));
  boot.quaternion.copy(thigh.quaternion).multiply(shin.quaternion).invert()
   .multiply(turn.clone().invert()).multiply(shoe).slerp(toe,finish);

  // Transfer the load from the low rail to the dash handhold. Only the
  // driver reaches for the lines, once the boots have cleared the wheel.
  const arm=upper.quaternion.clone(),fore=lower.quaternion.clone();
  const hand=V(-s*.018,upper.isBone?-.37:-.334,.039);
  upper.rotation.set(.113-.49*brace-.521*lowering,0,s*(.127+.629*brace));
  lower.rotation.set(-.262-1.972*brace-.351*lowering,0,-s*.104*brace);
  const rail=first?(front?V(.715*side,1.225,1.256):V(.781*side,1.453,.119)):V(.771*side,1.406,1.146);
  const hold=first?pulse(.003,.229,.493,.675):pulse(.277,.469,.702,.891);
  coachReach(upper,lower,hand,toWorld(rail),V((first?-.47:1)*s,0,first?-1:.12),hold);
  const settle=ease(.765,.992);
  upper.quaternion.slerp(arm,settle);lower.quaternion.slerp(fore,settle);
  if(driver){
   const line=w.hitch[s<0?0:1],take=cross?ease(.924,.99):ease(.808,.878);
   if(gather)coachReach(upper,lower,hand,line.rest.getWorldPosition(V()),V(.622*s,0,-1),gather);
   const grip=cart.worldToLocal(lower.localToWorld(hand));
   const rest=cart.worldToLocal(line.rest.getWorldPosition(V()));
   line.long(rest.lerp(grip,take),line.anchor,.017*s*take,.063);
  }
 }
 if(cape?.visible){
  const p=cape.geometry.attributes.position;
  for(let i=0;i<p.count;i++){
   const loose=smooth(.3,-.48,p.getY(i));
   p.setX(i,p.getX(i)*(1+.29*(1-sit)*loose));
   p.setZ(i,p.getZ(i)-.103*loose*brace);
  }
  p.needsUpdate=true;cape.geometry.computeVertexNormals();
 }
}

// Lookouts use a local +Z approach. The deck is a separate walk surface
// so walking under it never pulls the player up onto the platform.
const ladders=[];
function ladderFloor(x,z,y){
 for(const {top,deck} of ladders){
  if(y>=top.y-.35&&within(deck,x,z))return top.y;
 }
 return null;
}

// Anchor at the climber's boots on the approach. Put the ladder, both
// landings, the rails and the low hitching fence in that same frame.
function ladderLookout(name,x,z,angle,colour,{fenceSide=1,frontFence=false}={}){
 const bottom=V(x,elevation(x,z),z),root=group(world,x,bottom.y,z,angle);
 root.name=name;
 const rungSpacing=.3,count=12,rise=count*rungSpacing,rungs=.46,front=.68,back=3.56,side=1.6;
 const top=root.localToWorld(V(0,rise,rungs+.87)),mid=(front+back)/2;
 const [cx,cz]=point(root,0,mid);
 const deck={x:cx,z:cz,c:cos(angle),s:sin(angle),w:side+.12,d:mid-front+.12};
 const darkTimber=tim(0x68402b),cut=tim(0xb17946),strap=metal(0x463c33),cap=metal(0xc5934e);
 const foot=(x,z)=>elevation(...point(root,x,z))-bottom.y;
 function support(x,z,w,d){
  const y=foot(x,z);
  const post=solid(root,x,z,w,d,rise-y);
  post.base+=y;post.maxFeet=top.y-.35;
 }
 // Only the four piers and the ladder block travel beneath the deck.
 for(const s of [-1,1]){
  const u=s*side;
  for(const v of [front,back]){
   const y=foot(u,v),h=rise+1.12;
   box(root,darkTimber,u,(h+y)/2-.08,v,.21,h-y+.16,.21);
   for(const a of [y+.12,rise-.51,h-.09])box(root,strap,u,a,v,.224,.103,.224);
   rod(root,cap,u,h+.042,v,.165,.097,.04,4).rotation.y=PI/4;
   support(u,v,.23,.23);
   beam(root,cut,[u,rise-1.11,v],[u-s*.71,rise-.21,v],.132,.132,4);
   beam(root,darkTimber,[u,rise-1.11,v],[u,rise-.37,mix(v,mid,.52)],.13,.13,4);
   for(const y of [rise-.23,rise+.47,rise+.97])ball(root,cap,u,y,v+Math.sign(v-mid)*.122,.034,.034,.022,rough);
  }
  box(root,darkTimber,u,rise-.33,mid,.214,.24,back-front+.55);
 }
 for(const v of [front,mid,back])box(root,darkTimber,0,rise-.19,v,3.64,.18,.196);
 for(let i=0;i<13;i++){
  const v=mid+(i-6)*.24;
  box(root,tim([0x9b6946,0xb47c4f,0xa36f4a,0x93603e][i%4]),0,rise-.05,v,3.49,.1,.233);
 }
 // Keep the gap safe when backing up. Only a climb can cross the edge.
 const rail=group(root,0,rise,0);
 function guard(x,z,w,d){solid(rail,x,z,w,d,1.55,false).minFeet=top.y-.35}
 for(const s of [-1,1])guard(s*side,mid,.19,back-front+.2);
 for(const v of [front,back])guard(0,v,side*2+.2,.19);
 for(const h of [.45,.98]){
  const plank=h<.5?darkTimber:cut;
  box(rail,plank,0,h,back,3.2,.124,.108);
  for(const s of [-1,1]){
   box(rail,plank,s*side,h,mid,.107,.124,back-front);
   box(rail,plank,s*1.04,h,front,1.14,.124,.108);
  }
 }
 for(const s of [-1,1]){
  const u=.42*s,y=foot(u,rungs);
  box(root,cut,u,(rise+1.02+y)/2,rungs,.108,rise+1.22-y,.133);
  for(const h of [.11,rise-.16,rise+.94])box(root,strap,u,h,rungs,.117,.086,.143);
  for(const h of [rise-.18,rise+.98])box(root,darkTimber,u,h,(rungs+front)/2,.12,.099,front-rungs+.03);
  for(const h of [rise+.78,rise+.86,rise+1.07])box(root,cap,u,h,rungs,.112,.025,.137);
 }
 for(let i=1;i<=count;i++){
  const y=i*rungSpacing;
  box(root,tim(i%2?0xd39b5e:0xc38d55),0,y-.041,rungs,.98,.082,.095);
  for(const s of [-1,1])ball(root,strap,.42*s,y-.041,rungs-.067,.019,.019,.011,rough);
 }
 support(0,rungs,1,.14);
 // Split pennant and a cage lantern flank the ladder even after dark.
 const flag=group(root,side,rise-.29,front-.18);
 box(flag,strap,0,.03,0,.83,.063,.071);
 const bunting=(u,v)=>[(u-.5)*.695,-v*(1.36-.29*(1-abs(u*2-1))),-.035-.04*sin(u*9+v*1.5)];
 surface(flag,cloth(colour),12,5,bunting);
 for(const v of [.07,.9])surface(flag,cloth(0xe4b55c),12,1,(u,t)=>{
  const p=bunting(u,v+.04*t);p[2]-=.005;return p;
 });
 // A gilt compass star follows the folds of the cloth.
 for(const s of [-1,1])surface(flag,cloth(0xe4b55c),6,4,(u,t)=>{
  const width=1-abs(u*2-1),p=bunting(s>0?.5+(u-.5)*.64:.5+(t-.5)*.17*width,s>0?.46+(t-.5)*.11*width:.22+u*.48);
  p[2]-=.012;return p;
 });
 box(root,strap,-side,rise-.26,front-.18,.065,.063,.52);
 lamp(root,-side,rise-.64,front-.4,1.3);
 // One end of the fence shares a corner post. Sample the free end so
 // the rail follows the grade even when the approach is on a riverbank.
 const v=frontFence?front:back,a=side*fenceSide,b=a+3*fenceSide,ya=foot(a,v),yb=foot(b,v);
 box(root,darkTimber,b,yb+.431,v,.18,1.12,.18);
 box(root,strap,b,yb+.876,v,.191,.087,.191);
 for(const h of [.38,.78])beam(root,cut,[a,ya+h,v],[b,yb+h,v],.132,.112,4);
 const hurdle=solid(root,(a+b)/2,v,3.16,.19,.85,false);
 hurdle.base+=(ya+yb)/2;
 pack(root);
 ladders.push({name,root,angle,bottom,top,rungSpacing,deck,hurdle});
}

// Shared settlement architecture. Local +Z faces the street.
const buildingOverhangs=[];
function buildingKit(g,s){
 const northern=(s.architecture||generation?.architecture)==='northern-timber';
 const sides=[-1,1],post=tim(0x513523),oakBeam=tim(0x735033),shade=0x291e18,
  sill=0xb6a48a,stone=[0xffffff,'fieldstone'],boards=[0xffffff,'lapboard'];
 // Each surface repeats at a fixed real-world size, including on the sloping roofs.
 function finish(name,w,h,paint){
  if(assets3[name])return;
  assets3[name]=texture(w,h,(c)=>{
   paint(c,w,h);
   const img=c.getImageData(0,0,w,h),data=img.data;
   for(let i=0;i<data.length;i+=4){
    const d=rand(-15,15);
    for(let k=0;k<3;k++)data[i+k]+=d;
   }
   c.putImageData(img,0,0);
  });
 }
 function mottling(c,w,h,n){
  for(let i=0;i<n;i++){
   c.fillStyle=i%3?'#3b261517':'#fff2c826';
   c.beginPath();c.ellipse(rand(0,w),rand(0,h),rand(1,11),rand(1,6),rand(0,PI),0,TAU);c.fill();
  }
 }
 function courses(c,w,h,rows,cols,hue,sat,light,tile){
  const dy=h/rows,dx=w/cols;
  c.fillStyle=tile?'#392c23':'#665e51';c.fillRect(0,0,w,h);
  for(let j=0;j<rows;j++){
   let x=-dx*(j%2)*.5;
   for(let i=0;i<cols+j%2;i++){
    const end=(i+1-(j%2)*.5)*dx+(i===cols-1?0:rand(-.18,.18)*dx);
    const y=j*dy+1,l=light+rand(-9,8);
    const grad=c.createLinearGradient(x,y,x,y+dy);
    grad.addColorStop(0,'hsl('+hue+','+sat+'%,'+(l+(tile?-13:9))+'%)');
    grad.addColorStop(.68,'hsl('+hue+','+sat+'%,'+l+'%)');
    grad.addColorStop(1,'hsl('+hue+','+sat+'%,'+(l-7)+'%)');
    c.fillStyle=grad;c.beginPath();c.roundRect(x+1,y,end-x-2,dy-2,tile?[1,1,7,7]:rand(3,10));c.fill();
    if(tile){c.fillStyle='#ffda9429';c.fillRect(x+3,y,3,dy-5)}
    x=end;
   }
  }
  mottling(c,w,h,2500);
 }
 finish('leaded',32,32,(c,w,h)=>{c.fillStyle='#ffefd6';c.fillRect(0,0,w,h)});
 finish('fieldstone',512,512,(c,w,h)=>courses(c,w,h,10,5,34,13,51,false));
 finish('pantile',512,512,(c,w,h)=>courses(c,w,h,10,15,16,51,48,true));
 finish('shakes',512,512,(c,w,h)=>courses(c,w,h,11,17,31,24,44,true));
 finish('limewash',512,512,(c,w,h)=>{
  c.fillStyle='#eadfc9';c.fillRect(0,0,w,h);mottling(c,w,h,9000);
  for(let i=0;i<120;i++){
   let x=rand(0,w),y=rand(0,h);
   for(let j=0;j<18;j++){
    c.fillStyle='#79563c23';c.fillRect(x,y,rand(1,5),rand(2,7));
    x+=rand(-4,4);y+=rand(-3,4);
   }
  }
 });
 // Hairline fractures and exposed undercoat in aging limewash.
 finish('distressed',512,512,(c,w,h)=>{
  c.drawImage(assets3.limewash.image,0,0);
  for(let i=0;i<12;i++){
   let x=rand(0,w),y=rand(0,h);
   for(let j=0;j<21;j++){
    c.strokeStyle=j<12?'#563d2b88':'#5b402844';c.lineWidth=rand(.8,2.4);
    c.beginPath();c.moveTo(x,y);x+=rand(-7,7);y+=rand(1,8);c.lineTo(x,y);c.stroke();
    if(j%5===0){c.lineTo(x+12,y+5);c.stroke()}
   }
  }
 });
 for(const thatch of [false,true])finish(thatch?'reeds':'lapboard',512,512,(c,w,h)=>{
  c.fillStyle=thatch?'#b99051':'#57341f';c.fillRect(0,0,w,h);
  if(!thatch)for(let i=0;i<12;i++){
   c.fillStyle='hsl(30,34%,'+rand(27,42)+'%)';c.fillRect(i*w/12+1,0,w/12-3,h);
   c.fillStyle='#f0cb8e6e';c.fillRect(i*w/12+1,0,2,h);
  }
  for(let i=0;i<4600;i++){
   c.strokeStyle=i%2?'#fce5a94a':'#2d160b47';c.lineWidth=rand(.4,2.1);
   const x=rand(0,w),y=rand(-120,h);
   c.beginPath();c.moveTo(x,y);c.lineTo(x+rand(-3,3),y+rand(6,140));c.stroke();
  }
 });
 function block(b,m,x,y,z,w,h,d,unit=3){
  const geo=new T.BoxGeometry(w,h,d),uv=geo.attributes.uv;
  for(let i=0;i<24;i++)uv.setXY(i,uv.getX(i)*(i<8?d:w)/unit,uv.getY(i)*(i>=8&&i<16?d:h)/unit);
  return mesh(b,geo,m,x,y,z);
 }
 function overhang(b,x,z,w,d,height){
  const [X,Z]=point(b,x,z),a=new T.Euler().setFromQuaternion(b.getWorldQuaternion(new T.Quaternion()),'YXZ').y;
  buildingOverhangs.push({x:X,z:Z,c:cos(a),s:sin(a),w:w/2,d:d/2,base:s.y+height});
 }
 function brace(b,x,y,z,u,v,t=.16){
  beam(b,post,[x,y,z],[u,v,z],t,t,4);
 }
 function frame(b,x,y,z,w,h){
  for(const k of sides){
   box(b,post,x+k*w/2,y,z,.135,h+.21,.16);
   box(b,oakBeam,x,y+k*h/2,z,w+.22,.15,.22);
  }
 }
 function pot(b,x,y,z,r,color){
  const jar=group(b,x,y,z);jar.scale.setScalar(r);
  form(jar,color,[[0,.54,.54],[.22,.81,.81],[1.04,1,1],[1.48,.8,.8],[1.75,.48,.48],[1.9,.54,.54]],10);
  rod(jar,shade,0,1.91,0,.42,.02);
  hoop(jar,color,.8,1.32,0,.41,.09,1.12);
 }
 function planter(b,x,y,z){
  box(b,oakBeam,x,y,z,1.56,.25,.38);
  for(let i=-6;i<=6;i++){
   const h=rand(.14,.31);
   ball(b,0x405829,x+i*.107,y+.18,z,.17,h,.19,rough);
   ball(b,pick([0xa82d30,0xf6c059,0xecc991]),x+i*.107,y+h+.13,z+.06,.076,.085,.09,rough);
  }
 }
 function lattice(b,x,y,z,shutters,flowers){
  const pane=group(b,x,y,z);
  box(pane,shade,0,0,0,1.34,1.66,.08);
  for(const k of sides)for(let j=-1;j<2;j++){
   box(pane,[pick([0x74513a,0x403832,0x997044,0x4d4641]),"leaded"],k*.298,j*.506,.05,.534,.46,.05);
   for(const a of sides)beam(pane,iron,[k*.298-.26,j*.506-.23*a,.086],[k*.298+.26,j*.506+.23*a,.086],.021,.021,4);
  }
  frame(pane,0,0,.06,1.37,1.69);
  box(pane,post,0,0,.1,.082,1.59,.13);
  for(const k of sides)if(shutters){
   const leaf=group(pane,k*1.024,0,.125,-k*.18);
   block(leaf,boards,0,0,0,.52,1.63,.085,1.75);
   for(const v of [-.54,.54])box(leaf,post,0,v,.064,.56,.11,.08);
   brace(leaf,-.2*k,-.49,.065,.2*k,.49,.084);
  }
  if(flowers)planter(pane,0,-.96,.21);
 }
 function vines(b,x,y,z,len){
  for(let a=-2;a<=2;a++){
   const h=len*rand(.55,1);
   for(let j=0;j<h;j+=.155){
    const u=x+a*.12+.095*sin(a+j*4);
    ball(b,pick([0x4a6026,0x354b1f,0x68803a]),u,y-j,z+rand(0,.1),rand(.11,.18),.16,.085,rough);
   }
  }
 }
 function roof(b,w,d,y,rise,material,base,chimney=true){
  const straw=material==='reeds',length=hypot(w,rise),pitch=Math.atan(rise/w);
  // Shallow steps at the eaves cast a shadow between successive courses.
  for(const k of sides){
   const tilt=group(b,k*w/2,y+rise/2,0);
   tilt.rotation.z=-k*pitch;
   const layers=straw?6:10;
   for(let j=0;j<layers;j++){
    const u=j/layers;
    const geo=new T.BoxGeometry(length/layers+.045,straw?.38:.113,2*d);
    const uv=geo.attributes.uv;
    for(let i=8;i<12;i++){
     const v=uv.getX(i);
     uv.setXY(i,uv.getY(i)*2*d/3.5,straw?v:(1-u-(k>0?v:1-v)/layers)*2);
    }
    mesh(tilt,geo,[j%2?0xffffff:0xf1e8d9,material],k*(u+.5/layers-.5)*length,0,0).rotation.z=-k*(straw?.09:.055);
   }
   if(straw){
    for(let i=0;i<64;i++){
     const v=(i/64-.5)*2*d;
     box(tilt,pick([0xa47c42,0xba9452,0xc09760]),k*length*.493,-.065,v,.42+rand(-.14,.2),rand(.18,.37),d/29);
    }
    for(const z of [-d*.72,0,d*.72])box(tilt,walnut,0,.2,z,length+.55,.108,.13);
   }
   box(b,post,k*w,y-.14,0,.22,.29,2*d+.18);
   for(let i=-floor(d);i<=floor(d);i++)box(b,oakBeam,k*(w-.4),y-.27,i,.88,.18,.18);
   const end=group(b,0,0,k*(d-.52),k<0?PI:0);
   mesh(end,geo([-w,y,0,w,y,0,0,y+rise,0],[0,1,2],[0,0,2*w/3,0,w/3,rise/3]),base,0,0,0);
   box(end,post,0,y,.045,2*w,.25,.24);
   for(const a of sides){
    brace(end,0,y+rise,.56,a*(w+.15),y-.16,.25);
    brace(end,0,y+rise,.07,a*w,y,.18);
    brace(end,a*w*.23,y,.09,a*w*.55,y+rise*.43,.14);
    box(end,post,a*w*.22,y+rise*.38,.075,.16,rise*.76,.18);
   }
   if(rise>2.65){
    block(end,boards,0,y+rise*.37,.045,1.22,1.62,.11,1.9);
    frame(end,0,y+rise*.37,.17,1.22,1.62);
    brace(end,-.53,y+rise*.37-.65,.24,.53,y+rise*.37+.65,.12);
    box(end,walnut,0,y+rise*.72,.57,.17,.19,1.43);
    hoop(end,iron,0,y+rise*.72-.24,1.17,.155,.05);
   }
  }
  box(b,straw?oakBeam:post,0,y+rise+.06,0,.34,.25,d*2+.4);
  if(chimney){
   const x=-w*.54,z=-d*.56,h=rise*.77+1.24;
   block(b,stone,x,y+h/2,z,.86,h,.82);
   if(b.userData.heated)chimneyTrail(g,b,x,y+h+.6,z);
   for(const v of [0,.38])box(b,limestone,x,y+h-v,z,1.07,.19,1.06);
   for(const k of sides)rod(b,0x85482d,x+k*.207,y+h+.32,z,.166,.64,.19,8);
  }
 }
 function indoors(b,w,d,kind,tiers){
  block(b,boards,0,.018,0,w*2,.056,d*2);
  if(!tiers)block(b,boards,0,3.54,0,w*2,.18,d*2);
  for(let i=-1;i<=1;i++)box(b,post,tiers?-.91:0,3.35,i*d*.72,w*2-(tiers?1.82:0),.24,.23);
  const inn=kind==='inn',potter=kind==='potter',store=kind==='store';
  box(b,cloth(inn?0x8e3831:0x49584b),0,.06,0,1.85,.024,d*1.94);
  for(const k of sides){
   box(b,cloth(0xb69961),k*.81,.076,0,.063,.01,d*1.93);
   lamp(b,k*(w-.39),2.37,-.63);
   for(const j of sides)box(b,post,k*(w-.18),1.69,j*d*.69,.28,3.38,.26);
  }
  if(inn||kind==='cottage'){
   block(b,stone,0,1.68,-d+.54,2.54,3.4,.84);
   box(b,0x281814,0,.88,-d+.98,1.66,1.66,.08);
   box(b,walnut,0,1.89,-d+.99,2.79,.24,.53);
   solid(b,0,-d+.57,2.71,1.35,3.45);
   const flame=new T.MeshBasicMaterial({color:0xffae38});
   const fire=group(b,0,.18,-d+1.14);
   registerHearth(b,0,.68,-d+1.32);
   const tips=[];
   for(let j=0;j<7;j++){
    const x=(j-3)*.177;
    ball(b,j%2?0xef7621:0xc3481b,x,.24,-d+1.08,.21,.15,.23,rough);
    tips.push(rod(fire,flame,x,.32,.04*sin(j),.13,.66,.012,5));
   }
   const halo=glow(b,0,.68,-d+1.32,0xfa7321,2.3,.52);
   animations.push(t=>{
    if(!g.visible)return;
    for(const [j,tip] of tips.entries()){
     tip.scale.y=.74+.25*sin(8*t+j)+.21*cos(14*t-j*2);
     tip.position.y=.33*tip.scale.y;tip.rotation.z=.24*sin(t*7+j);
    }
    halo.material.opacity=.56+.07*cos(13*t);
   });
   for(const k of sides)pot(b,k*.87,2.02,-d+1,.18,0x984f35);
  }else{
   fixture(b,walnut,0,1.23,-d+.4,5.73,2.46,.38);
   for(let j=0;j<3;j++){
    box(b,oakBeam,0,.43+j*.83,-d+.72,5.81,.12,.58);
    for(let i=-3;i<=3;i++){
     if(potter)pot(b,i*.76,.5+j*.83,-d+.76,.26,pick([0x387472,0xa95136,0xc28847]));
     else box(b,cloth(pick([0x91503e,0x636e52,0xc8ad7b])),i*.76,.73+j*.83,-d+.8,.68,.44,.47);
    }
   }
  }
  for(const k of sides){
   if(tiers&&k===1)continue;
   if(store){
    for(let j=-1;j<2;j++){crate(b,k*(w-.92),j*1.26,1);if(j)crate(b,k*(w-.92),j*1.26,.82,.16,1)}
    continue;
   }
   const t=group(b,k*(w-1.42),0,.18);
   if(kind==='cottage'&&k<0){
    registerBed(t,'cottage',.91,.79);
    fixture(t,walnut,0,.39,0,1.51,.78,2.82);box(t,cloth(0x7d4637),0,.82,0,1.54,.18,2.87);
    box(t,cloth(ivory),0,.99,-.98,1.37,.19,.59);
   }else{
    box(t,oakBeam,0,.94,0,1.2,.15,3.38);solid(t,0,0,1.2,3.38,1.02);
    for(const a of sides)for(const j of sides)box(t,post,.46*a,.47,1.42*j,.14,.94,.14);
    for(let i=-2;i<=2;i++){
     if(inn||kind==='cottage'){
      rod(t,ivory,-k*.24,1.05,i*.64,.232,.05);
      ball(t,i%2?0xa63620:0xc8873e,-k*.24,1.16,i*.64,.135,.109,.148,rough);
      rod(t,brass,k*.33,1.16,i*.64,.075,.28,.114);
     }else pot(t,0,1.02,i*.62,rand(.16,.259),pick([0x9e5734,0x41665b,0x71412c]));
    }
    if(inn&&k<0)interact(t,.69,0,1.6,'Share a meal',content.meal);
   }
  }
 }
 function reedPorch(b,w,d){
  // A low fringe of split reeds over the cottage threshold.
  const eave=group(b,0,3.98,d+.93);
  eave.rotation.x=.52;
  block(eave,[0xf6e4c2,'reeds'],0,0,0,w*2+.24,.29,2.4,2.4);
  for(let i=0;i<94;i++){
   const x=(i/93-.5)*2*w;
   box(eave,pick([0xa7804b,0xb0884c,0xc3a267,0x92703f]),x,-.018,1.12,.117,rand(.26,.39),rand(.29,.57));
  }
  for(const a of [-1,-.44,.44,1]){
   box(eave,oakBeam,w*a,.16,0,.098,.12,2.53);
   beam(b,post,[w*a,2.49,d+.13],[w*a,3.28,d+1.83],.16,.16,4);
  }
  box(b,post,0,3.25,d+1.88,w*2+.3,.2,.17);
  overhang(b,0,d+1.05,w*2,2.2,3.03);
 }
 function laneSign(b,x,d,kind){
  const hanger=group(b,x,0,d);
  box(hanger,walnut,0,3.23,.94,.18,.18,2.06);
  beam(hanger,post,[0,2.62,.08],[0,3.2,.82],.127,.127,4);
  for(const z of [.97,1.57])rod(hanger,iron,0,2.98,z,.025,.59);
  const a=group(hanger,0,2.54,1.27,PI/2);
  rod(a,oakBeam,0,0,0,.518,.123,.518,12).rotation.x=PI/2;
  for(const k of sides){
   const f=group(a,0,0,k*.068,k<0?PI:0);
   rod(f,kind==='potter'?0x335250:0x833a30,0,0,0,.466,.034,.466,12).rotation.x=PI/2;
   hoop(f,brass,0,0,.028,.44,.026);
   if(kind==='potter'){
    ball(f,0xedc47c,0,-.071,.04,.206,.191,.04);
    box(f,0xedc47c,0,.155,.04,.211,.169,.054);
    box(f,0xedc47c,0,.235,.04,.313,.056,.066);
    hoop(f,0xedc47c,.184,.078,.05,.101,.027);
   }else{
    for(let i=-1;i<=1;i++){
     const stem=group(f,0,-.246,.041,-i*.41);
     box(stem,brass,0,.18,0,.022,.42,.056);
     for(const side of sides)for(const y of [.29,.384,.48])
      ball(stem,gold,.038*side,y,0,.028,.065,.028,rough).rotation.z=side*.51;
    }
   }
  }
 }
 function house(x,z,yaw,w,d,kind,name,plaster,material,rise,custom=false){
  const radius=hypot(x,z),farm=s.type==='farm';
  // A village green can push even the closest house beyond 12 metres.
  const bias=s.wealth==='wealthy'?4:s.wealth==='poor'?-4:0;
  const center=bias+(s.type==='city'?16:Math.max(12,s.centralPlot||0));
  const fringe=s.type==='city'?27+bias:Math.max(14+bias,center+2);
  const worn=!farm&&radius>=fringe&&kind!=='tower'&&kind!=='inn';
  const wealthy=!farm&&!worn&&kind!=='cottage'&&(kind==='inn'||kind==='manor'||radius<=center);
  const b=group(g,x,0,z,yaw),inn=wealthy&&w>=5,store=kind==='store',low=farm||kind==='cottage'||(worn&&!store&&kind!=='potter');
  material=farm?'reeds':worn?(kind==='barn'||kind==='hut'||kind==='cottage'?'reeds':'shakes'):
   wealthy?'pantile':material||'shakes';
  if(northern&&!farm&&!worn)material='shakes';
  b.userData.finish={name,material,worn,wealthy};
  if(worn)plaster=0xaf9071;
  const tiers=low?0:wealthy||kind==='tower'?2:1,h=3.68+tiers*2.88,jet=low?0:.61;
  const wall=worn&&kind!=='barn'?[plaster,'distressed']:farm||low||northern?boards:[plaster,'limewash'],skin=store?boards:wall;
  const [cx,cz]=point(b,0,0),heading=yaw+(s.angle||0);
  const shell={x:cx,z:cz,w,d,c:cos(heading),s:sin(heading),name,kind,roof:material};
  shelters.push(shell);
  b.userData.tiers=tiers;
  b.userData.heated=['inn','home','hut','smith','baker','cottage','manor','potter'].includes(kind);
  // Ground floor has an open through-threshold with a 2.4 metre clear span.
  for(const k of sides){
   block(b,stone,k*(w+1.2)/2,1.83,d,w-1.2,3.66,.32);
   solid(b,k*(w+1.2)/2,d,w-1.2,.32,h);
   block(b,stone,k*w,1.83,0,.32,3.66,2*d);
   solid(b,k*w,0,.32,2*d,h);
   const end=group(b,k*w,0,0,k*PI/2);
   for(const j of sides)lattice(end,j*d*.49,1.97,.2,true,false);
   block(b,stone,k*(w+1.2)/2,.3,d,w-1.2,.57,.51);
   box(b,post,k*1.21,1.54,d+.04,.19,3.08,.56);
   for(let j=0;j<6;j++)box(b,j%2?limestone:sill,k*1.39,.24+.48*j,d+.195,.3,.45,.21);
   for(let j=0;j<8;j++)box(b,j%2?sill:limestone,k*w,.225+j*.45,d,j%2?.54:.38,.429,j%2?.38:.54);
   if(kind!=='store'||k!==1)lattice(b,k*(w+1.12)/2,1.97,d+.18,w>=3.9,k<0&&!low);
   else block(b,boards,2.78,1.74,d+.19,2.24,2.47,.16,2);
  }
  block(b,stone,0,1.83,-d,w*2,3.66,.32);solid(b,0,-d,2*w,.32,h);
  block(b,stone,0,3.32,d,2.4,.68,.33);
  for(let i=-5;i<=5;i++){
   const a=i*.265;
   box(b,i%2?sill:limestone,1.386*sin(a),2.83+.58*cos(a),d+.22,.395,.32,.27).rotation.z=-a*.55;
  }
  box(b,walnut,0,2.95,d,2.46,.17,.4);
  const business=['inn','shop','smith','baker','merchant','potter'].includes(kind);
  const door=doubleDoor(b,d,1.2,business,s.doorIds?.get(name)??content.persistence.building(s,name));
  if(business)trades.push({door,kind:content.inns.has(name)?'inn':kind});
  if(tiers)fitStoreys(b,shell,tiers,block,kind,wealthy);
  lamp(b,1.63,2.61,d+.5,1.23);
  if(custom){
   block(b,boards,0,.002,0,2*w,.042,2*d);
   if(!tiers)block(b,boards,0,3.54,0,2*w,.18,2*d);
  }else indoors(b,w,d,kind,tiers);
  if(worn){
   for(const k of sides){
    const cracks=group(b,k*(w-.61),2.69,d+.165);
    for(let i=0;i<6;i++){
     const u=k*.069*(i%2);
     beam(cracks,0x594738,[u,-i*.166,0],[.069*k-u,-(i+1)*.166,0],.017,.017,4);
     if(i===2)beam(cracks,0x594738,[u,-i*.166,0],[k*.224,-.51,0],.013,.013,4);
    }
    const patch=group(b,k*(w+1.12)/2,1.96,d+.51);
    for(let i=0;i<2;i++)
     box(patch,tim(i?0x624936:0x735539),0,(i-.5)*.51,i*.04,1.57,.17,.1).rotation.z=k*(.21-i*.34);
    for(let j=0;j<7;j++)box(b,tim(0x58402d),k*(1.6+j*(w-1.6)/7),.55,d+.236,.16,rand(.51,1.04),.14);
   }
  }
  for(let j=0;j<tiers;j++){
   const bottom=3.66+j*2.88;
   for(const k of sides){
    block(b,skin,k*(w+.086),bottom+1.44,.15,.25,2.88,2*d+2*jet-.3);
    block(b,skin,0,bottom+1.44,.15+k*(d+jet-.27),2*w+.42,2.88,.24);
    box(b,post,0,bottom+.025,k*(d+.15),w*2+.42,.18,.89);
    for(const a of sides)lattice(group(b,0,bottom,k*(d+jet-.4)-(k<0?-.3:0),k>0?PI:0),a*w*.5,1.42,.03,false,false);
   }
   for(const k of sides){
    const face=group(b,0,bottom,k*(d+jet)-(k<0?-.3:0),k>0?0:PI);
    box(face,post,0,.07,0,w*2+.64,.32,.46);
    box(face,oakBeam,0,2.83,0,2*w+.64,.21,.38);
    for(let i=-3;i<=3;i++){
     const u=i*(w+.12)/3;
     box(face,post,u,1.45,.05,.17,2.88,.21);
     if(i===0||w>3.7&&abs(i)===2)lattice(face,u,1.47,.11,!store&&inn,(!j||!i)&&k===1);
    }
    for(const a of sides){
     const u=a*(w+.12)/3;
     brace(face,.37*u,.27,.11,u,2.66);
     brace(face,1.52*u,.25,.11,2.91*u,2.68);
     if(!j){
      for(const q of [1,2,2.86]){
       const f=q*u;
       beam(face,post,[f,-.89,-.64],[f,-.04,.05],.19,.19,4);
       box(face,oakBeam,f,-.095,-.14,.24,.22,1.06);
      }
     }
    }
    const flank=group(b,k*(w+.24),bottom,.15,k*PI/2);
    box(flank,post,0,.06,0,2*d+jet*2,.26,.27);
    for(let i=-2;i<=2;i++)box(flank,post,i*(d+jet-.25)/2,1.47,0,.17,2.9,.18);
    for(const a of sides){
     lattice(flank,a*d*.28,1.49,.07,false,false);
     brace(flank,a*d*.54,.26,.03,a*d,2.59);
     brace(flank,a*d*.54,2.59,.04,a*d,.26);
    }
   }
  }
  if(tiers)overhang(b,0,d+.31,2*w+.6,1.22,3.36);
  roof(b,w+.78,d+jet+.56,h,rise,material,skin);
  if(material==="reeds")reedPorch(b,w,d);
  if(['merchant','smith','baker','inn','shop'].includes(kind))tradeBadge(b,-w+.66,d,kind);
  if(store||kind==='potter')laneSign(b,store?-1.97:1.97,d,kind);
  if(inn){
   block(b,boards,0,3.72,d+1.29,8,.28,1.62);
   overhang(b,0,d+1.29,8,1.62,3.48);
   for(let i=-12;i<=12;i++)box(b,oakBeam,i*.32,4.36,d+2,.093,1.07,.103);
   box(b,post,0,4.9,d+2,8.13,.14,.16);
   for(const i of [-3.6,-1.8,1.8,3.6])beam(b,post,[i,2.44,d+.17],[i,3.58,d+1.97],.18,.18,4);
   notice(b,name,0,4.35,d+2.13);
   for(const k of sides){
    vines(b,k*4.54,6.39,d+.86,3.54);
    for(const a of sides)box(b,post,k*4.81,5.04+a*1.46,d+.73,1.91,.176,.174);
   }
  }else notice(b,name,0,low?2.78:3.15,d+.45);
  if(wealthy&&!inn)for(const k of sides){
   box(b,cloth(kind==='smith'?0x37536a:0x853936),k*(w-.24),5.24,d+.84,.63,2.77,.09);
   box(b,brass,k*(w-.24),5.03,d+.91,.37,.37,.06).rotation.z=PI/4;
  }
  if(!store)vines(b,-w+.37,3.63,d+.43,2.19);
  for(const k of sides){
   shadow(b,k*(w+1.4)/2,d+.37,w*.98,2.12,.89,.074);
   shadow(b,k*w,0,2.21,d*2+.34,.81,.072);
  }
  shadow(b,0,0,2*w+5,2*d+5,.88,.076);
  return b;
 }
 return {house,overhang,block,brace,pot};
}

// The footprint, hinges, furniture and stairs share the house's local axes.
const thresholds=[],dwellings=[];
function roomBox(b,x,z,w,d,y,h){
 const [X,Z]=point(b,x,z),a=new T.Euler().setFromQuaternion(b.getWorldQuaternion(new T.Quaternion()),'YXZ').y;
 return {x:X,z:Z,c:cos(a),s:sin(a),w:w/2,d:d/2,base:b.matrixWorld.elements[13]+y,h};
}
function doubleDoor(b,d,width,open,saveId,finishLeaf){
 const leaves=[],gate=roomBox(b,0,d-.197,width*2,.15,0,2.88);
 const door={saveId,gate,open,progress:+open,passing:false};
 thresholds.push(door);
 for(const side of [-1,1]){
  const pivot=group(b,side*width,0,d-.197);
  for(let i=0;i<6;i++)box(pivot,tim(i%2?0x815130:0x75462c),-side*width*(i+.5)/6,1.45,0,width/6-.009,2.84,.113);
  for(const y of [.34,2.44]){
   box(pivot,iron,-side*width*.47,y,0,width*.93,.124,.15);
   for(let j=0;j<4;j++)ball(pivot,brass,-side*width*(.1+.23*j),y,0,.033,.033,.09,rough);
  }
  for(const v of [-1,1]){
   const x=-side*(width-.19);
   box(pivot,iron,x,1.27,v*.07,.16,.28,.05);
   hoop(pivot,brass,x,1.21,.13*v,.088,.021);
  }
  if(finishLeaf)finishLeaf(pivot,side,width);
  pack(pivot);leaves.push(pivot);
 }
 function pose(){leaves.forEach((p,i)=>p.rotation.y=(i?-1:1)*PI*.92*smooth(0,1,door.progress))}
 door.pose=pose;pose();
 const spot=interact(b,0,d,2.05,()=>door.open||door.passing?'Close doors':'Open doors',()=>{
  if(door.passing||door.open&&within(gate,hero.body.position.x,hero.body.position.z,.47)){
   displayMessage('Doorway occupied','Clear the threshold first.',1.4);return;
  }
  door.open=!door.open;
 });
 spot.door=door;
 animations.push((t,dt)=>{
  if(!b.parent.visible)return;
  door.passing=!door.privateHome&&!door.open&&npcs.some(n=>(n.role||n.visits)&&within(gate,n.body.position.x,n.body.position.z,.94));
  const p=hero.body.position;
  const target=door.open||door.passing||door.progress>.7&&within(gate,p.x,p.z,.48)?1:0;
  if(door.progress!==target){
   if(dt>0&&(door.progress===0||door.progress===1))sound.effect('door',{gate,x:gate.x,y:gate.base+1,z:gate.z},!!target);
   door.progress+=clamp(target-door.progress,-dt*2.7,dt*2.7);pose();
  }
 });
 return door;
}
function localRoom(p){
 return dwellings.find(r=>abs(p.x-r.x)<10&&abs(p.z-r.z)<10&&within(r,p.x,p.z));
}
// A continuous walking surface follows the visible treads. Select the nearest
// flight at the current height so stacked stairs work in both directions.
function stairPosition(r,x,z,y){
 const dx=x-r.x,dz=z-r.z,u=dx*r.c-dz*r.s,v=dx*r.s+dz*r.c;
 const lane=u>r.edge&&abs(v)<r.run;
 const heights=r.heights;
 let height=0,best=Infinity,level=0;
 for(let i=0;i<heights.length-(lane?1:0);i++){
  const h=lane?mix(heights[i],heights[i+1],.5-v/(2*r.run)):heights[i];
  const e=abs(y-r.base-h);
  if(e<best){best=e;height=h;level=i}
 }
 return {height:r.base+height,level,lane,u,v};
}
function walkFloor(r,p,x,z){
 const next=stairPosition(r,x,z,p.y);
 // Guard the ends under the first flight and above the last.
 if(abs(next.height-p.y)>.65)return false;
 p.y=next.height;
 return true;
}
function fitStoreys(b,shell,tiers,block,kind,rich,loft=furnishLoft){
 const {w,d}=shell,edge=w-1.82,run=d-1.42;
 const heights=[.05,3.64,6.52].slice(0,tiers+1);
 const r={...shell,edge,run,heights,base:b.matrixWorld.elements[13],walls:[]};
 dwellings.push(r);
 const boards=[0xffffff,'lapboard'],rail=tim(0x71442b);
 const x=(w+edge)/2;
 solid(b,edge,0,.095,run*2,3.5);
 solid(b,x,-run,w-edge,.1,2.8);
 block(b,boards,x,1.6,-run,w-edge,3.2,.12);
 for(let i=0;i<=tiers;i++){
  const y=heights[i],upper=i>0;
  const walls=[];
  r.walls.push(walls);
  function obstacle(u,v,width,depth,h){walls.push(roomBox(b,u,v,width,depth,y,h))}
  if(upper){
   for(const k of [-1,1]){
    obstacle(k*w,0,.32,2*d,3);
    obstacle(0,k*d,2*w,.32,3);
   }
   obstacle(edge,0,.11,run*2,1.1);
   if(i===1)r.laneWalls=walls.slice();
   block(b,boards,(edge-w)/2,y-.085,0,w+edge,.17,2*d);
   for(const k of [-1,1])block(b,boards,x,y-.085,k*(d+run)/2,w-edge,.17,d-run);
   for(const k of [-1,1])box(b,rail,0,y+2.6,k*(d-.18),2*w,.19,.24);
   for(let j=0;j<=8;j++)box(b,rail,edge,y+.46,run*(j/4-1),.072,.92,.07);
   box(b,rail,edge,y+.94,0,.1,.11,run*2+.12);
   loft(b,w,d,y,kind,rich,i===tiers,obstacle);
  }
  if(i===tiers){
   obstacle(x,run,w-edge,.12,1.1);
   for(let j=0;j<=6;j++)box(b,rail,edge+j*(w-edge)/6,y+.46,run,.07,.92,.07);
   box(b,rail,x,y+.94,run,w-edge,.1,.11);
   block(b,boards,0,y+2.78,0,2*w+.42,.16,2*d+1.22);
   break;
  }
  const rise=heights[i+1]-y,n=Math.ceil(rise/.204);
  for(let j=0;j<n;j++){
   const h=y+rise*(j+1)/n,z=run-2*run*(j+.5)/n;
   box(b,tim(j%2?0x9f7047:0x895737),x,h-.104,z,w-edge,.208,2*run/n+.008);
   box(b,rail,x,h-.025,z+run/n,w-edge,.05,.056);
   if(j%2===0)box(b,rail,edge,h+.41,z,.074,.9,.074);
  }
  beam(b,rail,[edge,y+.95,run],[edge,y+rise+.95,-run],.093,.093,4);
 }
}
function candle(b,x,y,z){
 rod(b,brass,x,y+.024,z,.126,.048);
 rod(b,ivory,x,y+.166,z,.054,.257);
 ball(b,new T.MeshBasicMaterial({color:0xffe68b}),x,y+.348,z,.038,.086,.038,rough,false);
 glow(b,x,y+.35,z,0xffac41,.79,.64);
}
function furnishLoft(b,w,d,y,kind,rich,top,obstacle){
 const room=group(b,0,y,0),oak=tim(rich?0x5d3523:0x795237),accent=rich?0x8e3030:0x35565a;
 const u=-w+1.26;
 box(room,cloth(accent),-.49,.018,0,1.58,.025,d*1.34);
 for(const k of [-1,1])box(room,cloth(0xe5bd73),-.49+.68*k,.036,0,.052,.012,d*1.27);
 for(let j=-2;j<=2;j++)box(room,cloth(0xce9550),-.49,.037,j*.68,.33,.014,.33).rotation.y=PI/4;
 if(top){
  registerBed(group(room,u,0,-.55),'loft',.885,.99,{foot:1.27});
  obstacle(u,-.55,1.88,2.54,.9);
  box(room,oak,u,.32,-.55,1.88,.62,2.54);
  box(room,cloth(ivory),u,.68,-.55,1.86,.22,2.46);
  box(room,cloth(accent),u,.8,-.25,1.92,.17,1.94);
  for(const k of [-1,1]){
   box(room,cloth(0xf6e3c3),u+.43*k,.88,-1.47,.78,.22,.46);
   for(const v of [-1.76,.66]){
    box(room,oak,u+.94*k,rich?1.09:.51,v,.113,rich?2.18:1.02,.113);
    ball(room,brass,u+.94*k,rich?2.2:1.04,v,.097);
   }
  }
  if(rich){
   box(room,cloth(accent),u,2.2,-.55,2.1,.16,2.62);
   box(room,cloth(0xd1a053),u,2.12,-.55,2.13,.052,2.65);
   for(const k of [-1,1])box(room,cloth(accent),u+k*.96,1.46,-1.42,.14,1.38,.69);
  }
 }else{
  obstacle(u,-.6,1.49,2.9,1);
  box(room,oak,u,.92,-.6,1.49,.14,2.9);
  for(const k of [-1,1])for(const j of [-1,1])box(room,oak,u+k*.6,.46,-.6+j*1.24,.12,.92,.12);
  for(let j=0;j<5;j++)box(room,cloth([0x394f37,0x84472d,0xdbc387][j%3]),u,1.04+j*.096,-1.34,.66,.095,.46).rotation.y=.14*j;
  box(room,ivory,u+.27,1,.04,.69,.018,.85).rotation.y=.17;
  candle(room,u-.34,1,.29);
 }
 cupboard(room,u,d-.54,rich,kind);
 obstacle(u,d-.54,1.92,.68,2);
 if(d<3.3){
  box(room,oak,-.37,1.26,-d+.24,1.17,.085,.45);
  candle(room,-.37,1.31,-d+.27);return;
 }
 const desk=group(room,-.93,0,-d+.54);
 obstacle(-.93,-d+.54,1.58,.7,1);
 box(desk,oak,0,.5,0,1.58,1,.7);
 for(let i=0;i<3;i++){
  box(desk,tim(0x92603e),0,.22+i*.28,.36,1.44,.245,.04);
  for(const k of [-1,1])ball(desk,brass,.44*k,.22+i*.28,.4,.043);
 }
 candle(desk,.46,1.01,0);
 hoop(desk,brass,0,1.86,-.29,.49,.038);
 for(let i=0;i<4;i++)box(desk,brass,0,1.86,-.29,.044,.024,.91).rotation.z=i*PI/4;
}
function cupboard(b,x,z,rich,kind){
 const oak=tim(rich?0x673923:0x775137);
 const unit=group(b,x,0,z,z>0?PI:0);
 box(unit,oak,0,1,-.28,1.9,2,.1);
 for(const k of [-1,1])box(unit,oak,k*.92,1,0,.1,2,.65);
 for(const y of [.09,.77,1.38,1.99])box(unit,oak,0,y,0,1.94,.085,.68);
 for(const k of [-1,1]){
  box(unit,tim(0x855532),k*.436,.43,.294,.847,.61,.077);
  ball(unit,brass,k*.13,.47,.36,.043);
 }
 for(let j=0;j<2;j++)for(let i=-2;i<=2;i++){
  const y=.82+j*.61,u=i*.323;
  if(kind==='merchant'||rich&&j){
   box(unit,cloth([0x833630,0x34565c,0x969243][(i+j+2)%3]),u,y+.197,0,.27,.39,.39);
   box(unit,brass,u,y+.291,.2,.26,.02,.018);
  }else if(kind==='baker')ball(unit,0xcc843f,u,y+.1,0,.151,.108,.216,rough);
  else{
   rod(unit,[0x895337,0x416357,0xc08648][(i+2)%3],u,y+.131,0,.135,.262,.111,8);
   rod(unit,brass,u,y+.285,0,.072,.077,.064,8);
  }
 }
}

// Shared glass material is batched once per site. Room light follows the
// occupied floor so each dwelling doesn't need its own live point lights.
function householdLights(){
 const light=add(world,new T.PointLight(0xffc583,0,6.8,1.6));
 const glass=[...batches.values()].filter(m=>m.map===assets3.leaded);
 animations.push((t,dt)=>{
  for(const m of glass)m.emissive.setHex(0xffac49).multiplyScalar(.68*(1-climate.day)+.19*climate.dusk);
  const p=hero.body.position,b=content.places.shelterAt(p);
  const lit=b?.w&&b.w<=8&&thresholds.some(a=>within(b,a.gate.x,a.gate.z,.12));
  // Leave the glow in the room as it fades behind a departing traveller.
  if(lit)light.position.set(b.x,p.y+2.18,b.z);
  const target=lit?8.9+.3*sin(7*t)+.21*cos(13*t):0;
  light.intensity=dt?mix(light.intensity,target,1-exp(-dt*7)):target;
  if(!lit&&light.intensity<.01)light.intensity=0;
 });
}
function chimneyTrail(g,b,x,y,z){
 const origin=b.localToWorld(V(x,y,z)),smoke=group(g);
 const puffs=[];
 for(let i=0;i<6;i++){
  const puff=glow(smoke,0,0,0,0xa9a39b,1,.26);
  puff.material.blending=T.NormalBlending;puffs.push(puff);
 }
 animations.push(t=>{
  if(!g.visible)return;
  const p=hero.body.position;
  smoke.visible=hypot(origin.x-p.x,origin.z-p.z)<74;
  if(!smoke.visible)return;
  puffs.forEach((v,i)=>{
   const u=(i/6+.19*t+abs(origin.x*.41))%1;
   v.position.set(origin.x-g.position.x+u*u*4*gustStrength.value+.17*sin(8*u+t),
    origin.y-g.position.y+u*5,origin.z-g.position.z+u*.72);
   v.scale.setScalar(1.17+2.95*u);
   v.material.opacity=(1-u)*.36;
  });
 });
}
function smallHearth(b,d){
 const g=group(b,0,0,-d+.49);
 solid(g,0,0,1.98,.97,2.4);
 box(g,[0xf1dfce,'fieldstone'],0,2.34,0,1.8,2.3,.51);
 box(g,0x231914,0,.64,0,1.64,1.27,.32);
 for(const k of [-1,1]){
  box(g,[0xd3c2a8,'fieldstone'],k*.79,.66,.16,.34,1.33,.68);
  box(g,tim(0x482519),0,.19,.28,1.21,.19,.15).rotation.z=k*.18;
 }
 box(g,walnut,0,1.33,.13,2.01,.17,.81);
 candle(g,-.69,1.42,.25);
 const flame=new T.MeshBasicMaterial({color:0xff9a32});
 const fire=group(g,0,.15,.32);
 registerHearth(g,0,.46,.54);
 for(let i=-3;i<=3;i++)rod(fire,flame,i*.14,.16+.059*cos(i*2),0,.134,.45+.14*cos(i*2),.016,6);
 const halo=glow(g,0,.46,.54,0xff782b,2.4,.61);
 animations.push(t=>{
  if(!b.parent.visible)return;
  fire.scale.y=.94+.15*sin(t*9)+.16*cos(t*15);
  halo.material.opacity=.61+.13*sin(t*9);
 });
}
function tradeBadge(b,x,d,kind){
 const g=group(b,x,0,d);
 box(g,walnut,0,3.3,.86,.136,.14,1.88);
 for(const z of [.62,1.52])rod(g,iron,0,3,z,.026,.55);
 const sign=group(g,0,2.46,1.07,PI/2);
 box(sign,walnut,0,0,0,1.32,.93,.112);
 for(const side of [-1,1]){
  const face=group(sign,0,0,side*.063,side===1?0:PI);
  box(face,kind==='smith'?0x304350:0x742f2c,0,0,0,1.21,.82,.035);
  if(kind==='smith'){
   box(face,gold,0,.14,.035,.84,.13,.04);
   box(face,gold,0,-.025,.035,.29,.26,.04);
   box(face,gold,0,-.18,.035,.59,.1,.04);
   rod(face,gold,-.481,.14,.035,.09,.19,.003,6).rotation.z=PI/2;
  }else if(kind==='baker'){
   ball(face,0xffc36a,0,0,.04,.45,.232,.054);
   for(const k of [-1,0,1])box(face,0x814722,k*.193,.078,.099,.034,.186,.02).rotation.z=.4;
  }else if(kind==='inn'){
   hoop(face,gold,.19,.01,.05,.143,.038);
   box(face,gold,-.05,-.03,.056,.42,.46,.048);
   box(face,ivory,-.05,.211,.056,.46,.094,.049);
  }else{
   for(let j=-1;j<=1;j++){
    box(face,[0x548680,0xc17a40,0x9f4d43][j+1],j*.25,0,.05,.239,.53,.06);
    box(face,gold,j*.25,.09,.09,.23,.04,.03);
   }
  }
 }
}
// A fenced kitchen yard with an open, walkable gate.
function kitchenYard(root,x,z,a,coop){
 const g=group(root,x,0,z,a);
 function fence(x,z,length,a){
  const f=group(g,x,0,z,a);
  solid(f,0,0,length,.12,1.02);
  for(const y of [.34,.75])box(f,tim(oak),0,y,0,length,.107,.116);
  const n=Math.ceil(length/.33);
  for(let i=0;i<=n;i++)box(f,walnut,length*(i/n-.5),.51,0,.135,1+.12*sin(14*i),.12);
 }
 fence(0,-2.36,6.4,0);
 for(const k of [-1,1]){
  fence(3.2*k,0,4.7,PI/2);fence(2.12*k,2.36,2.16,0);
  if(k===1&&coop)continue;
  const bed=group(g,1.94*k,0,0);
  box(bed,0x503622,0,.105,0,1.6,.19,3.58);
  for(const j of [-1,1]){
   box(bed,tim(oak),.83*j,.14,0,.088,.26,3.69);
   box(bed,tim(oak),0,.14,j*1.8,1.72,.26,.09);
  }
  for(let i=-2;i<=2;i++)for(const j of [-1,1]){
   const plant=group(bed,.38*j,.22,i*.68,i*2.7+j);
   for(let n=0;n<6;n++){
    const leaf=group(plant,0,0,0,n*1.047);
    ball(leaf,n%2?0x72973b:0x447132,.15,.147,0,.104,.23,.14,rough).rotation.z=-.79;
   }
   ball(plant,k===1?0x93aa55:i%2?0xd77523:0x9e4936,0,.25,0,.193,.18,.19,rough);
  }
 }
 if(!coop)return;
 const h=group(g,1.87,0,-.88);
 solid(h,0,0,1.83,1.52,1.92);
 for(const k of [-1,1]){
  for(const v of [-1,1])box(h,walnut,k*.76,.37,.56*v,.13,.74,.13);
  box(h,[0xffffff,'shakes'],k*.49,1.88,0,1.19,.15,1.95).rotation.z=-k*.42;
 }
 box(h,[0xffffff,'lapboard'],0,1.1,0,1.74,1.09,1.47);
 box(h,0x241811,0,.927,.749,.65,.713,.04);
 const ramp=group(h,0,.33,1.31);ramp.rotation.x=.45;
 box(ramp,tim(oak),0,0,0,.68,.069,1.4);
 for(let i=-2;i<=2;i++)box(ramp,walnut,0,.053,.26*i,.66,.071,.061);
 for(let j=0;j<3;j++){
  const f=group(g,j===0?1:2.48,0,.19+j*.74,j*2.4),color=[ivory,0x9d542d,0xc99957][j];
  for(const k of [-1,1])rod(f,gold,k*.065,.096,0,.018,.19);
  ball(f,color,0,.26,0,.175,.187,.246,rough);
  ball(f,color,0,.417,.17,.101,.136,.103);
  ball(f,0xbc3024,0,.552,.16,.044,.061,.092,rough);
  rod(f,gold,0,.425,.292,.05,.126,0,6).rotation.x=PI/2;
  for(const k of [-1,1])ball(f,0x181818,k*.079,.46,.217,.022);
  ball(f,0x633f29,0,.36,-.228,.119,.149,.061,rough).rotation.x=-.52;
 }
}

function cityPlan(lots,lanes,extent){
 const stride=extent*4+1,field=new Float32Array(stride*stride).fill(10);
 const index=(x,z)=>round((x+extent)*2)+stride*round((z+extent)*2);
 function dab(x,z,r){
  const reach=r+1;
  for(let u=max(-extent,floor(x-reach));u<=min(extent,x+reach);u+=.5)
   for(let v=max(-extent,floor(z-reach));v<=min(extent,z+reach);v+=.5){
    const i=index(u,v);
    field[i]=min(field[i],hypot(u-x,v-z)-r);
   }
 }
 function trace(r,points){
  const curve=new T.CatmullRomCurve3(points.map(([x,z])=>V(x,0,z)));
  for(const p of curve.getSpacedPoints(Math.ceil(curve.getLength()*3)))dab(p.x,p.z,r);
 }
 for(const [r,points] of lanes)trace(r,points);
 // Pave a short apron facing out from each doorway, stopping at the street.
 for(const [,x,z,a,,d] of lots){
  const angle=a*PI/180,dx=sin(angle),dz=cos(angle);
  const u=x+d*dx,v=z+d*dz;
  if(field[index(u,v)]<-.55)continue;
  let gap=.35;
  while(gap<4&&field[index(u+dx*gap,v+dz*gap)]>0)gap+=.35;
  trace(1.04,[[u,v],[u+dx*gap,v+dz*gap]]);
 }
 const at=(x,z)=>max(abs(x),abs(z))>extent?10:field[index(x,z)];
 function surfaceMesh(){
  const pos=[],idx=[],uv=[];
  function vertex(x,z){pos.push(x,.016,z);uv.push(x/3.2,z/3.2)}
  function clip(corners){
   const start=pos.length/3;
   let [u,v,b]=corners.at(-1);
   for(const [x,z,a] of corners){
    if((a<0)!==(b<0))vertex(mix(x,u,a/(a-b)),mix(z,v,a/(a-b)));
    if(a<0)vertex(x,z);
    u=x;v=z;b=a;
   }
   for(let i=start+2;i<pos.length/3;i++)idx.push(start,i-1,i);
  }
  for(let x=-extent;x<extent;x+=.5)for(let z=-extent;z<extent;z+=.5){
   const a=at(x,z),b=at(x,z+.5),c=at(x+.5,z+.5),d=at(x+.5,z);
   if(min(a,b,c,d)>=0)continue;
   clip([[x,z,a],[x,z+.5,b],[x+.5,z+.5,c],[x+.5,z,d]]);
  }
  return geo(pos,idx,uv);
 }
 return {at,surfaceMesh};
}
function villageSeat(g,x,z,a,saveId){
 const b=group(g,x,0,z,a);
 for(const k of [-1,1]){
  box(b,walnut,k*.84,.24,0,.17,.48,.52);
  box(b,walnut,k*.84,.72,-.21,.11,.73,.11);
 }
 box(b,tim(oak),0,.45,0,2.12,.15,.54);
 box(b,tim(wood),0,.93,-.235,2.12,.27,.11);
 solid(b,0,0,2.12,.54,1.07,false);
 seatInteraction(b,saveId,{offset:.2,range:1.55});
}
function freightCart(g,x,z,a,moving=false){
 const cart=group(g,x,0,z,a),wheels=[];
 if(!moving)solid(cart,0,.43,1.96,3.45,1.4);
 box(cart,walnut,0,.68,0,1.56,.16,2.25);
 for(const k of [-1,1]){
  box(cart,walnut,k*.51,.58,1.5,.1,.11,1.93);
  for(let j=0;j<3;j++){
   box(cart,tim(oak),k*.74,.87+j*.23,0,.095,.2,2.26);
   box(cart,tim(wood),0,.87+j*.23,k*1.08,1.45,.2,.1);
  }
  const wheel=group(cart,k*.94,.65,0,PI/2);
  hoop(wheel,iron,0,0,0,.62,.06);hoop(wheel,wood,0,0,0,.54,.07);
  for(let i=0;i<5;i++)box(wheel,oak,0,0,0,.075,1.1,.07).rotation.z=i*PI/5;
  rod(wheel,iron,0,0,0,.15,.32).rotation.x=PI/2;
  if(moving){pack(wheel);wheels.push(wheel)}
  if(!moving||k<0)crate(cart,0,k*.46,.82,0,.76);
 }
 shadow(cart,0,0,3.4,4);
 return {cart,wheels};
}
// Block the camera at the hanging fabric without blocking pedestrians.
function awningCamera(g,width,depth,offset){
 const [x,z]=point(g,0,offset);
 occluders.push({x,z,w:width/2,d:depth/2,c:1,s:0,h:3.2,base:g.matrixWorld.elements[13]});
}
function marketBooth(g,x,z,candles){
 const b=group(g,x,0,z),color=candles?0x594872:0x436748;
 awningCamera(b,4.06,2.94,-.38);
 fixture(b,tim(wood),0,.49,0,3.62,.98,1);
 for(const k of [-1,1]){
  box(b,walnut,k*1.77,1.44,0,.12,2.88,.12);
  beam(b,walnut,[k*1.77,1.92,0],[k*1.77,2.57,.96],.09,.09,4);
 }
 for(let i=-4;i<=4;i++){
  const clothColor=cloth(i%2?ivory:color);
  box(b,clothColor,i*.45,2.82,-.38,.46,.085,2.94).rotation.x=.18;
  box(b,clothColor,i*.45,2.4,1.05,.46,.34,.08);
 }
 box(b,cloth(color),0,.69,.52,3.4,.57,.04);
 notice(b,candles?'Beeswax & Tallow':'Orchard Fruit',0,2.17,1.11);
 for(let i=-1;i<=1;i++){
  box(b,walnut,i*1.1,1,0,1.04,.12,.87);
  for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){
   const u=i*1.1+j*.29,v=k*.24;
   if(candles){
    const h=.29+.13*(j+1);
    rod(b,i?ivory:gold,u,1.06+h/2,v,.093,h);
    rod(b,dark,u,1.08+h,v,.012,.06);
   }else ball(b,[0xac3821,0xd99024,0x829838][i+1],u,1.19,v,.14,.15,.14,rough);
  }
 }
 marketHours(b,3.54,.56,1.59);
 if(!candles)interact(b,0,.85,1.26,'Try the fruit',marketMeal);
}

function trestleBench(b,paint){
 const oak=tim(0xa3673c),edge=tim(0xc89152),frame=tim(0x71442d);
 const pins=metal(0x47372b),brass=metal(0xe4b765);
 box(b,frame,0,.24,0,1.82,.11,.095);
 box(b,tim(paint),0,.808,-.275,2.14,.193,.078);
 box(b,edge,0,.912,-.275,2.18,.032,.087);
 for(const s of [-1,1]){
  const u=s*.86;
  box(b,s===1?edge:oak,0,.437,s*.135,2.24,.094,.258);
  box(b,frame,u,.357,0,.14,.088,.59);
  for(const v of [-1,1]){
   box(b,frame,u,.133,.188*v,.122,.52,.112).rotation.x=-v*.14;
   rod(b,pins,u,.486,v*.148,.021,.012,.021,7);
  }
  beam(b,oak,[u,.133,.03],[s*.54,.4,.03],.063,.063,4);
  box(b,frame,u,.636,-.255,.115,.751,.106).rotation.x=-.088;
  box(b,edge,u,.994,-.285,.139,.058,.14);

  box(b,brass,u,.805,-.21,.069,.069,.016).rotation.z=PI/4;
  for(const side of [-1,1])box(b,brass,s*.61,.808,-.275+.043*side,.074,.074,.012).rotation.z=PI/4;
 }
}

// Furnished buildings and freestanding structures. Coordinates are local to the site.
function cottage(root,x,z,angle,name,roof,job,plaster){
 const g=root.userData.kit.house(x,z,angle,4,3.55,job||'home',name,
  plaster??(job==='smith'?0xcac0ad:0xf2deb3),null,3.53,true);
 hearthRoom(g,job==='smith');
 if(job!=='smith')smallHearth(g,3.55);
 candle(g,-2.36,.96,1.22);
 // Keep a clear aisle between the door and back wall.
 fixture(g,tim(oak),-2.57,.48,-.45,1.22,.96,3.9);
 barrel(g,-2.86,2.06);
 if(!g.userData.tiers)crate(g,2.95,2.12);
 if(job==='smith'){
  fixture(g,iron,.91,.66,-2.67,1.86,1.32,1.3);
  registerHearth(g,.91,1.39,-2.67);
  for(let i=0;i<18;i++)ball(g,pick([0xff6922,0xfdb532,0x542726]),.91+rand(-.86,.86),1.34,-2.67+rand(-.5,.5),.18,.15,.15,rough);
  glow(g,.91,1.47,-2.5,0xff6922,2,.75);
  const anvil=group(g,g.userData.tiers?-1.17:0,0,0);
  rod(anvil,walnut,2.45,.38,.28,.46,.76);
  solid(anvil,2.45,.28,.9,.9,1.2);
  box(anvil,iron,2.45,.94,.28,.53,.42,.53);
  box(anvil,iron,2.45,1.18,.28,1.15,.22,.59);
  rod(anvil,iron,1.7,1.18,.28,.22,.45,.02).rotation.z=PI/2;
  for(let i=0;i<4;i++)box(g,iron,-2.5,1.06,i*.57-1.6,.73,.19,.3);
  interact(anvil,2.4,.28,1.75,'Inspect anvil',()=>displayMessage('Ironwork','The anvil is still warm.'));
 }else{
  for(let i=0;i<6;i++)ball(g,i%2?0xa63727:0xd5994b,-2.6+rand(-.3,.3),1.08,-1.8+i*.58,.18,.13,.17,rough);
  interact(g,-2.54,0,1.74,'Share a meal',content.meal);
  if(g.userData.tiers)return;
  for(const offset of [-1.88,.5]){
   registerBed(group(g,2.67,0,offset),offset<0?'cot-left':'cot-right',.775,-.91);
   fixture(g,walnut,2.67,.33,offset,1.75,.66,1.91);
   box(g,cloth(job==='inn'?0x257374:0xa14832),2.67,.69,offset,1.76,.17,1.88);
   box(g,cloth(ivory),2.67,.82,offset-.56,1.48,.15,.51);
  }
 }
}
function hearthRoom(g,smith){
 const accent=smith?0x234663:0x8c3328;
 box(g,cloth(accent),0,.037,.14,2.95,.016,5.36);
 for(const side of [-1,1]){
  box(g,cloth(gold),side*1.35,.049,.14,.045,.009,5.18);
  box(g,cloth(gold),0,.049,.14+side*2.52,2.74,.009,.05);
  box(g,walnut,g.userData.tiers?-.91:0,3.54,side*1.83,g.userData.tiers?6.18:8,.28,.22);
  box(g,walnut,0,3.33,-3.3,8,.21,.21);
 }
 for(let i=0;i<5;i++){
  const a=box(g,cloth(ivory),0,.05,i-1.85,.44,.009,.44);a.rotation.y=PI/4;
  box(g,cloth(accent),0,.057,i-1.85,.29,.008,.29).rotation.y=PI/4;
 }
 if(smith){
 box(g,cloth(accent),0,2.1,-3.28,1.42,2.14,.06);
 hoop(g,brass,0,2.17,-3.2,.46,.046);
 box(g,brass,0,2.17,-3.2,.18,1.6,.07);
 box(g,brass,0,2.17,-3.2,1.24,.15,.07);
 }
 for(let j=0;j<2;j++){
  const y=1.56+j*.72;
  box(g,tim(oak),-2.33,y,-3.04,2.35,.11,.52);
  for(let i=0;i<6;i++){
   const x=-3.27+i*.36,h=rand(.24,.43);
   rod(g,pick([teal,0x96492b,0x39603e]),x,y+h/2+.06,-3,.125,h,.09,7);
   rod(g,brass,x,y+h+.11,-3,.054,.14);
  }
 }
 lamp(g,1.17,2.19,-3.06,1.45);
}

// Half spans are shared by the walls, door, roof and shelter bounds.
function hall(root,x,z,angle,name,w,d,style){
 const bakery=style==='baker',rich=style==='merchant'||style==='manor';
 const g=root.userData.kit.house(x,z,angle,w,d,style,name,bakery?0xf0bd87:0xf3dcad,
  style==='tower'?'shakes':'pantile',Math.min(4.5,w*.8+.6),true);
 if(style==='barn'){
  solid(g,0,-d+.79,4.14,.97,1.88);
  for(let i=0;i<4;i++){
   const tool=group(g,-w+.46,0,.61*i-.81);
   tool.rotation.z=.16;
   rod(tool,tim(oak),0,1,0,.043,2);
   box(tool,iron,0,1.93,0,.09,.11,.44);
   for(let j=-1;j<2;j++)box(tool,iron,0,2.1,j*.18,.044,.33,.041);
  }
  for(let j=0;j<3;j++)for(let i=0;i<3-j;i++){
   box(g,[0xf1d482,'reeds'],i*1.37+j*.68-1.37,.33+j*.63,-d+.79,1.33,.62,.97);
   for(const k of [-1,1])box(g,walnut,i*1.37+j*.68-1.37+k*.39,.33+j*.63,-d+.79,.046,.64,1);
  }
 }else{
  if(g.userData.heated)smallHearth(g,d);
  if(w>=3.55){
   cupboard(g,-w+1.23,-d+.51,rich,style);
   solid(g,-w+1.23,-d+.51,1.92,.68,2);
  }
  if(!g.userData.heated){
   box(g,walnut,0,1.42,-d+.32,1.35,.094,.45);
   candle(g,0,1.47,-d+.32);
  }
 }
 if((bakery||style==='merchant')&&!g.userData.finish.worn){
  const front=group(g,0,0,d+.4);
  for(const k of [-1,1]){
   const u=k*(w+1.12)/2;
   box(front,tim(oak),u,1.03,.22,1.68,.16,.51);
   for(let j=-3;j<=3;j++){
    if(bakery)ball(front,0xdb8d3c,u+j*.21,1.2,.23,.112,.1,.19,rough);
    else box(front,cloth([0x923041,0xe3aa38,0x116663][(j+3)%3]),u+j*.21,1.23,.21,.18,.23,.34);
   }
  }
 }
 if(bakery||style==='merchant'){
  fixture(g,tim(oak),-w+.98,.51,0,1.22,1.02,2*d-2);
  for(let j=0;j<9;j++){
   const v=(j-4)*(d-1.42)/4+.12;
   if(bakery)ball(g,0xe29d4a,-w+.98,1.22,v,.41,.19,.22,rough);
   else box(g,cloth([0x25736e,0x8e3038,0xbd8844][j%3]),-w+1,1.19,v,.98,.3,.49);
  }
 }else{
  if(style==='barn'){barrel(g,-w+.89,.21);crate(g,-w+.81,1.66);return}
  registerBed(group(g,-w+.83,0,-.2),'hall',.76,.66);
  fixture(g,walnut,-w+.83,.31,-.2,1.25,.62,2.33);
  box(g,cloth(rich?teal:0x917455),-w+.83,.68,-.2,1.25,.16,2.32);
  box(g,cloth(ivory),-w+.83,.81,-1,1.12,.17,.48);
 }
 if(g.userData.tiers)return;
 barrel(g,w-.86,-d+1);
 crate(g,w-1,d-1,.85);
}

function villageChurch(root,x,z,a,name,id,seats){
 const g=group(root,x,0,z,a),[cx,cz]=point(g,0,0),slate=[0x899fcc,"shakes"],trim=0xd7c8aa;
 const heading=a+root.rotation.y;
 shelters.push({x:cx,z:cz,c:cos(heading),s:sin(heading),w:4,d:4.7,name,kind:'church',roof:'slate'});
 doubleDoor(g,4.7,1.4,true,id);
 box(g,limestone,0,.014,0,8,.028,9.4);
 fixture(g,[0xffffff,"fieldstone"],0,3,-4.7,8,6,.35);
 box(g,limestone,0,4.6,4.7,8,2.8,.36);
 box(g,cloth(0x832437),0,.04,0,1.81,.024,9.4);
 function glass(parent,u,y){
  for(const k of [-1,1]){
   const face=group(parent,u,y,.19*k,k<0?PI:0);
   box(face,trim,0,0,0,1.44,2.75,.11);
   box(face,trim,0,1.34,0,1,1,.11).rotation.z=PI/4;
   box(face,0x24324c,0,0,.07,1.14,2.48,.06);
   box(face,0x24324c,0,1.22,.07,.8,.8,.06).rotation.z=PI/4;
   for(let i=0;i<3;i++)for(let j=0;j<6;j++)
    box(face,[0xaf3c36,0x367797,0xe29d3d][(i+j)%3],(i-1)*.35,j*.39-.97,.11,.31,.34,.04);
   box(face,gold,0,1.24,.11,.46,.46,.06).rotation.z=PI/4;
  }
 }
 for(const k of [-1,1]){
  fixture(g,[0xffffff,"fieldstone"],k*4,3,0,.36,6,9.4);
  fixture(g,[0xffffff,"fieldstone"],k*2.7,3,4.7,2.6,6,.36);
  const side=group(g,k*4,0,0,k*PI/2);
  for(const u of [-3,0,3])glass(side,u,3);
  glass(group(g,k*2.7,0,4.7),0,3.3);
  for(const u of [-4.5,-1.5,1.5,4.5]){
   fixture(side,limestone,u,2.68,.37,.45,5.36,.62);
   box(side,trim,u,5.4,.37,.61,.18,.79);
   box(side,trim,u,.44,.37,.64,.88,.84);
  }
  for(const [row,v] of [['front',-1.4],['middle',.45],['back',2.3]])villageSeat(g,k*2.23,v,PI,seats+'.'+(k<0?'west.':'east.')+row);
  box(g,brass,k*.84,.059,0,.05,.01,9.4);
  lamp(g,k*1.52,2.33,5.08);
  root.userData.kit.block(g,slate,k*2.18,7.23,0,5.36,.29,10.22).rotation.z=-k*.61;
  for(const v of [-4,0,4]){
   beam(g,walnut,[0,8.52,v],[k*4,5.7,v],.23,.23,4);
   if(k===1)box(g,walnut,0,5.58,v,8,.22,.21);
  }
  for(let i=0;i<13;i++)box(g,limestone,0,6.1+i*.21,k*4.7,8-i*.61,.23,.33);
 }
 // Raised wooden belfry and a bronze bell visible between the posts.
 box(g,limestone,0,7.2,3.43,3.08,4.2,3.08);
 box(g,trim,0,9.31,3.43,3.56,.31,3.56);
 for(const a of [-1,1])for(const b of [-1,1])
  box(g,walnut,a*1.32,10.74,3.43+b*1.32,.27,2.7,.27);
 rod(g,brass,0,10.76,3.43,.79,1.26,.39);
 rod(g,gold,0,10.12,3.43,.92,.16,.8);
 ball(g,iron,0,9.94,3.43,.21);
 box(g,walnut,0,11.65,3.43,.19,.91,.19);
 box(g,trim,0,12,3.43,3.55,.29,3.55);
 rod(g,slate,0,14.58,3.43,2.85,5.08,.04,4).rotation.y=PI/4;
 for(const [y,v,scale] of [[17.9,3.43,1],[3.77,-4.39,1.5]]){
  box(g,gold,0,y,v,.17*scale,2*scale,.18);
  box(g,gold,0,y+.34*scale,v,1.25*scale,.17*scale,.18);
 }
 fixture(g,trim,0,.58,-3.59,3.12,1.16,1.03);
 box(g,cloth(0x893834),0,1.17,-3.59,3.26,.08,1.14);
 for(const k of [-1,1])lamp(g,1.16*k,1.59,-3.58);
 notice(g,name,0,3.47,4.98);
 hoop(g,brass,0,5.65,5.03,.96,.09);
 for(let i=0;i<8;i++){
  const a=i*PI/4;
  box(g,i%2?0xb03328:0x256589,.52*sin(a),5.65+.52*cos(a),5.04,.34,.58,.065).rotation.z=-a;
 }
 ball(g,gold,0,5.65,5.07,.26);
}
function paveStreets(g,plan){
 // A single mesh with continuous UVs avoids overlapping stones at crossroads.
 assets3.paving??=texture(512,512,c=>{
  c.fillStyle='#463c33';c.fillRect(0,0,512,512);
  for(let j=0;j<12;j++)for(let i=-1;i<8;i++){
   const x=64*i+32*(j%2),y=j*512/12;
   c.beginPath();c.roundRect(x+1,y+1,62,40,rand(5,11));
   const l=rand(41,61),gradient=c.createLinearGradient(x,y,x,y+41);
   gradient.addColorStop(0,'hsl(35,12%,'+(l+14)+'%)');
   gradient.addColorStop(.24,'hsl(35,12%,'+l+'%)');
   gradient.addColorStop(1,'hsl(35,14%,'+(l-8)+'%)');
   c.fillStyle=gradient;c.fill();
   c.strokeStyle='#ffedcd66';c.stroke();
  }
  for(let i=0;i<55000;i++){
   c.fillStyle=i%2?'#ffffff12':'#311b0d1d';c.fillRect(rand(0,512),rand(0,512),2,3);
  }
 });
 if(plan)mesh(g,plan.surfaceMesh(),[0xffffff,'paving'],0,0,0,false);
}
function ruins(g,s){
 for(const side of [-1,1]){
  for(let j=-2;j<3;j++){
   const h=j===2?6:rand(1.7,6);
   const p=group(g,side*5,0,j*4);
   fixture(p,limestone,0,.3,0,2,.6,2);
   rod(p,0xb7af97,0,h/2+.6,0,.77,h,.61,9);
   solid(p,0,0,1.45,1.45,h+.6);
   box(p,limestone,0,h+.66,0,1.8,.42,1.8);
   for(let i=0;i<9;i++)ball(p,0x4f7435,rand(-.74,.74),h+.88,rand(-.8,.8),.28,.21,.31,rough);
  }
  for(let i=0;i<8;i++){
   const a=i*PI/16;
   box(g,i%2?limestone:0xa69c87,side*4.9*cos(a),6.6+4.9*sin(a),8,1.44,.95,1.56).rotation.z=side*a;
  }
 }
 box(g,0xdcc89b,0,11.38,8,1.69,1.23,1.82);
 fixture(g,limestone,0,.5,-6,3,1,2);
 const relic=group(g,0,2.2,-6);
 hoop(relic,brass,0,0,0,.94,.085);
 hoop(relic,brass,0,0,0,.78,.045).rotation.y=PI/2;
 ball(relic,teal,0,0,0,.4,.76,.4,rough);
 glow(g,0,2.2,-5.7,0x59ffcd,2,.79);
 pack(relic);animations.push(t=>{if(g.visible)relic.rotation.y=t*.54});
 interact(g,0,-5,2,'Inspect relic',()=>displayMessage(s.name,'The rings turn without a sound.'));
}
function canvasTent(parent,x,z,rot,w,d,h,shade,main,owner,interior,homes){
 const root=group(parent,x,0,z,rot),g=group(root),A=w/2,B=d/2,peak=h+(main?2.12:1.75),stone=tim(wood),pole=tim(0x94582f);
 for(let sign of [-1,1]){
  for(let side of [-1,1]){
   const X=sign*A,Z=side*B;
   rod(g,pole,X,h/2,Z,.089,h+.25,.073);
   ball(g,gold,X,h+.16,Z,.093,.132,.093);
   const p=[X+sign*.99,0,Z+side*.69];beam(g,0xdac18d,[X,h+.15,Z],p,.022,.021);
   beam(g,stone,p,[p[0]+sign*.075,.28,p[2]+side*.12],.06,.051);
   if(!main||side<0)continue;
   rod(g,stone,sign*1.52,h/2,Z,.075,h+.15);
   lamp(g,sign*1.52,1.78,Z+.14)
  }
  // Seam lines, tension folds, and a scalloped valance on every wall.
  const X=sign*A;
  surface(g,cloth(0xe4cc9e),42,11,(u,v)=>[X+sign*(.063*sin(12*PI*u+.7*v)+.074*sin(24*PI*u+v))*sin(v*PI),h*(1-v),mix(-B,B,u)]);
  for(let j=0;j<8;j++){
   const k=j/8;
   surface(g,cloth(shade),8,2,(u,v)=>[X+sign*.095,h+.045-v*(.25+.14*sin(PI*u)),mix(-B,B,k+u/8)])
  }
  box(g,cloth(shade),X,.123,0,.17,.22,d);
  for(let j=0;j<6;j++){
   const i=j/6,roof=(u,v)=>{
    const l=i+u/6,f=sin(PI*v);
    return [sign*(A+.19)*v,peak-(peak-h)*v-.12*f-.123*sin(PI*l)+.064*sin(u*PI)*f,mix(-B-.16,B+.16,l)]
   };
   const col=(j===0||j===5||!main&&j%3===0)?shade:ivory;
   surface(g,cloth(col),6,9,roof);
   surface(g,gold,1,9,(u,v)=>{let p=roof(u*.038,v);p[1]+=.011;return p})
  }
 }
 for(let side of [-1,1]){
  const Z=side*B;
  for(let sign of [-1,1]){
   beam(g,pole,[0,peak+.04,Z+side*.13],[sign*(A+.26),h-.05,Z+side*.13],.084,.065);
   surface(g,cloth(shade),18,6,(u,v)=>[sign*(A+.04)*u,h-.035+(peak-h+.04)*(1-u)*(1-v)-.097*sin(u*PI)*(1-v),Z+side*.043*sin(u*16)*sin(v*PI)]);
   beam(g,gold,[0,peak-.29,Z+side*.107],[sign*A,h-.06,Z+side*.107],.027);
   if((main||owner)&&side===1){
    const flap=(u,v)=>{
     let l=owner?.86+.26*sin(PI*v):1.39+.61*sin(PI*v*.93);
     return [sign*mix(l,A,u),h*(1-v),Z+.069+.067*sin(23*u+3*v)*(.64+.36*cos(TAU*v))]
    };
    surface(g,cloth(0xe7d2ab),24,10,flap);
    surface(g,cloth(owner?shade:teal),6,10,(u,v)=>{let p=flap(u*.16,v);p[2]+=.017;return p});
    const opening=owner?.91:1.46;
    solid(root,sign*(A+opening)/2,Z,A-opening,.16,h)
   }else{
    surface(g,cloth(side===1?shade:0xd9bf93),18,10,(u,v)=>[sign*A*u,h*(1-v),Z+side*(.028+.058*sin(24*u+1.7*v)*sin(PI*v))]);
    if(side===1)beam(g,gold,[sign*.06,0,Z+.107],[sign*.06,h,Z+.107],.027)
   }
  }
  beam(g,pole,[-A-.14,h,Z+side*.092],[A+.14,h,Z+side*.092],.139,.139,4);
  beam(g,pole,[0,h,Z],[0,peak+.68,Z],.079,.058);
  ball(g,gold,0,peak+.69,Z,.095,.135,.095);
  if(side===1){
   waveFlag(root,0,peak+.61,Z,shade);
   const r=main?.72:.51;
   const a=shaped(g,plane,starMat(),0,h+.5,Z+.16,r,r*1.33,1);a.rotation.y=0;
   for(let s of [-1,1])box(g,brass,s*r/2,h+.5,Z+.16,.025,r*1.34,.04)
  }
 }
 beam(g,pole,[0,peak,-B-.3],[0,peak,B+.3],.089,.091);
 shadow(root,0,0,w*1.72,d*1.72,.76);
 if(owner){
  homes?.set(owner,{root,base:point(root,0,-.55),angle:rot});
  solid(root,0,-B,w,.17,h);
  for(const s of [-1,1]){
   solid(root,s*A,0,.18,d,h);
   lamp(g,s*(A-.16),1.66,B+.16,.84);
  }
  box(g,tim(0x714832),0,.017,0,w,.034,d);
  registerBed(group(g,-1.31,0,-.54),'cot',.30,.61);
  box(g,cloth(shade),-1.31,.16,-.54,1.14,.28,2.14);
  box(g,cloth(ivory),-1.31,.34,-1.23,.99,.14,.53);
  solid(root,-1.31,-.54,1.14,2.14,.32,false);
  crate(g,1.32,-1.18,.79);
  notice(g,owner,0,h+.25,B+.24);
 }else if(!main){
  solid(root,0,0,w+.12,d+.12,peak);
  surface(g,0x231e1a,2,2,(u,v)=>[(u-.5)*1.44*v,h*(1-v),B+.126]);
  for(let sign of [-1,1]){
   surface(g,cloth(0xe7cd98),8,10,(u,v)=>[sign*mix(v*.66,1.11+.28*v,u),h*(1-v),B+.17+.05*sin(17*u+v)]);
   lamp(g,sign*(A-.16),1.66,B+.16,.84)
  }
 }else{
  home={root,A,B};solid(root,0,-B,w,.17,h);
  for(let sign of [-1,1])solid(root,sign*A,0,.18,d,h);
  interior(root,A,B,h)
 }
 pack(g);return root
}

// Each keep has its own rotation, camera bounds, royal floor and stair targets.
function castleLayout(crown,court,{pendantLift=0}={}){
const estateCos=cos(crown.angle),estateSin=sin(crown.angle);
function estatePoint(u,v){
 return [crown.x+estateCos*u+estateSin*v,crown.z-estateSin*u+estateCos*v];
}
function estateLocal(x,z){
 const dx=x-crown.x,dz=z-crown.z;
 return [dx*estateCos-dz*estateSin,dx*estateSin+dz*estateCos];
}
function estateGap(x,z){
 if(abs(x-crown.x)>100||abs(z-crown.z)>100)return Infinity;
 const [u,v]=estateLocal(x,z);
 // Keep level foundations under the keep, patrol paths, garden and narrow causeway.
 return min(hypot(max(0,abs(u)-26),max(0,-24-v,v-43)),
            hypot(max(0,abs(u)-5),max(0,40-v,v-54)));
}
// The royal chamber shares the southeast tower's footprint on a separate level.
const spireWalls=[];
function inSpire(p){
 if(!(p.y>crown.y+12))return false;
 const [u,v]=estateLocal(p.x,p.z);
 return abs(u+19)<6&&abs(v-8)<9;
}
function castleCover(p){
 const [u,z]=estateLocal(p.x,p.z),x=abs(u);
 if(inSpire(p))return z<10.5?crown:null;
 if(x<9&&z>-16&&z<6||x<23&&z>-11.5&&z<1.5)return crown;
}
function buildCastle(g,s){
 if(!assets3.paving)paveStreets(g);
 const slate=[0x94a6cc,"shakes"],trim=0xc6b89e,red=cloth(0x932639),sides=[-1,1];
 // Scaled face UVs keep the stone courses aligned on large and small walls.
 assets3.ashlar=texture(512,512,c=>{
  c.fillStyle='#625e58';c.fillRect(0,0,512,512);
  for(let j=0;j<10;j++)for(let i=-1;i<5;i++){
   const x=(i+.5*(j%2))*102.4,y=j*51.2,l=52+rand(-6,7);
   c.fillStyle='hsl(35,12%,'+l+'%)';c.fillRect(x+1,y+1,100,49);
   c.fillStyle='#ffffff35';c.fillRect(x+2,y+2,98,3);
  }
  for(let i=0;i<18000;i++){
   c.fillStyle=i%2?'#ffffff10':'#24170615';c.fillRect(rand(0,512),rand(0,512),3,2);
  }
 });
 function stone(parent,x,y,z,w,h,d,scale=4){
  const geo=new T.BoxGeometry(w,h,d),uv=geo.attributes.uv;
  for(let i=0;i<24;i++)uv.setXY(i,uv.getX(i)*(i<8?d:w)/scale,uv.getY(i)*(i>=8&&i<16?d:h)/scale);
  mesh(parent,geo,[0xffffff,'ashlar'],x,y,z);
 }
 function wall(x,z,w,d,h){
  stone(g,x,h/2,z,w,h,d);solid(g,x,z,w,d,h);
  box(g,trim,x,h-.18,z,w+.22,.36,d+.22);
  box(g,limestone,x,.33,z,w+.18,.66,d+.18);
 }
 function banner(parent,x,y,z){
  box(parent,red,x,y,z,1.56,3.8,.08);
  box(parent,gold,x,y+1.93,z,1.94,.11,.14);
  box(parent,gold,x,y,z+.055,.84,.84,.045).rotation.z=PI/4;
  box(parent,teal,x,y,z+.09,.49,.49,.04).rotation.z=PI/4;
  for(const k of sides)box(parent,brass,x+k*.7,y,z+.05,.06,3.8,.03);
 }
 function lancet(parent,x,y,z){
  box(parent,trim,x,y,z,1.42,2.95,.18);
  box(parent,trim,x,y+1.46,z,1,1,.18).rotation.z=PI/4;
  box(parent,0x263545,x,y,z+.09,1,2.72,.1);
  box(parent,0x263545,x,y+1.36,z+.09,.71,.71,.1).rotation.z=PI/4;
  box(parent,brass,x,y,z+.16,.08,2.8,.06);
  box(parent,brass,x,y+.48,z+.16,1,.07,.06);
  box(parent,trim,x,y-1.48,z,1.77,.2,.58);
 }
 function teeth(parent,w,y,z){
  const n=round(w/1.6);
  for(let i=0;i<n;i++)box(parent,limestone,(i-(n-1)/2)*w/n,y+.53,z,.9,1.06,.82);
 }
 // Great hall, open axial entrance and two cross passages.
 wall(0,-16,18.6,.6,12);
 // The vaulted opening follows the curve of the keystones on both sides.
 stone(g,0,9.58,6,5,4.84,.6);
 const soffit=u=>4.63+sqrt(max(0,2.53**2-(5*u-2.5)**2));
 for(const side of sides)surface(g,[0xf1dfbf,'ashlar'],30,1,(u,v)=>[u*5-2.5,mix(soffit(u),7.16,v),6+.3*side]);
 surface(g,trim,30,1,(u,v)=>[u*5-2.5,soffit(u),5.7+.6*v]);
 box(g,slate,0,12,-5,19,.45,23);
 for(const k of sides){
  wall(5.9*k,6,6.8,.6,12);
  for(const [z,d] of [[-11.5,9],[2.5,7]])wall(9*k,z,.6,d,12);
  stone(g,k*9,8.35,-4,.6,7.3,6);
  wall(16*k,-11.5,14,.6,7);
  wall(16*k,1.5,14,.6,7);
  wall(23*k,-5,.6,13,7);
  box(g,slate,16*k,7,-5,14,.42,13);
  const flank=group(g,23*k,0,-5,k*PI/2);
  teeth(flank,13,7,0);
  for(const x of [-4,0,4])lancet(flank,x,3.86,.31);
  for(const z of [-12,-5,2])lancet(group(g,9*k,0,z,k*PI/2),0,9.3,.31);
  for(const x of [3.1,8.6]){
   stone(g,k*x,5.3,6.52,.88,10.6,1);
   box(g,trim,k*x,10.7,6.52,1.16,.38,1.24);
  }
  banner(g,k*5.9,4.3,6.38);lancet(g,k*5.9,9,6.33);
  for(const z of [-11,0,5]){
   rod(g,trim,k*7.7,5.8,z,.41,11.6,.41,8);solid(g,k*7.7,z,1,1,11.6);
   for(const y of [.5,10.8])rod(g,limestone,k*7.7,y,z,.7,1,.68,8);
  }
  for(const z of [-10,-4,2])beam(g,walnut,[0,11.8,z],[k*8,8.8,z],.3,.3,4);
  for(const x of [3.6,7])banner(g,k*x,4,-15.58);
  lamp(g,k*2.99,2.4,7.12,1.6);
  // Banquet tables and wing workbenches.
  for(const [x,z,len] of [[4,-5,9],[16,-9,6]]){
   const t=group(g,k*x,0,z,x===16?PI/2:0);
   fixture(t,walnut,0,1,0,1.55,.18,len);
   for(const a of sides)for(const b of sides)box(t,walnut,a*.59,.49,b*(len/2-.23),.19,.98,.19);
   box(t,red,0,1.1,0,.62,.04,len);
   for(let i=-2;i<=2;i++){
    rod(t,ivory,.43,1.14,i,.25,.06);ball(t,i%2?0xb43f24:oak,.43,1.24,i,.16,.12,.15);
    rod(t,brass,-.45,1.28,i,.08,.36,.15);
   }
  }
  fixture(g,walnut,k*5.6,.5,-5,.6,1,8);
  for(let i=0;i<4;i++){
   box(g,walnut,k*20,1.45,-6+i*1.6,1,2.9,1.55);
   for(let j=0;j<4;j++)box(g,oak,k*19.46,.57+j*.62,-6+i*1.6,.16,.08,1.5);
  }
  solid(g,k*20,-3.6,1.1,6.4,3);
 }
 teeth(g,18,12,6);
 for(let i=-5;i<=5;i++){
  const a=i*.27;
  box(g,trim,2.56*sin(a),4.63+2.56*cos(a),6.42,.72,.48,.4).rotation.z=-a;
 }
 lancet(g,0,9.45,6.31);
 stone(g,0,-.082,-5,18,.2,22);
 for(const k of sides)box(g,tim(0x805739),k*16,.009,-5,14,.02,13);
 box(g,red,0,.035,-4,3.8,.03,20);
 for(const k of sides)box(g,gold,k*1.77,.056,-4,.07,.012,20);
 fixture(g,walnut,0,.5,-13.7,2,1,1.56);
 box(g,red,0,2,-14.4,2,3.2,.26);
 for(const k of sides){
  box(g,gold,k*.98,2,-14.4,.15,3.8,.29);
  box(g,brass,k*.94,1.22,-13.67,.22,.52,1.58);
 }
 for(const z of [-9,1]){
  const lift=z<0?pendantLift:0;
  rod(g,iron,0,9+lift/2,z,.05,6-lift);
  for(let i=0;i<10;i++){
   const a=i*TAU/10;
   box(g,brass,2*sin(a),6+lift,z+2*cos(a),1.32,.19,.16).rotation.y=a;
   rod(g,ivory,2*sin(a),6.31+lift,z+2*cos(a),.08,.51);
  }
 }
 for(const k of sides)for(const z of [-16,6]){
  const royal=k<0&&z===6,t=group(g,k*19,0,z),h=royal?24:z===6?16:19;
  stone(t,0,0.5*(royal?18:h),0,9,royal?18:h,9);
  solid(t,0,0,9,9,royal?18:h);
  for(const y of [.5,6.8,12.4,h-.36])box(t,limestone,0,y,0,9.54,y===.5?1:.48,9.54);
  for(let i=0;i<4;i++){
   const face=group(t,0,0,0,i*PI/2);
   teeth(face,9,h,4.36);
   for(const y of [3.7,9.4,14.6,20.5]){
    if(y+1.6>h)continue;
    if(royal&&!i&&(y===3.7||y===20.5))continue;
    for(const x of [-2,2])lancet(face,x,y,4.52);
   }
   for(let j=-3;j<=3;j++)box(face,trim,j*1.23,h-.91,4.57,.48,.84,.47);
  }
  rod(t,slate,0,h+4,0,5.6,8,.22,4).rotation.y=PI/4;
  rod(t,brass,0,h+9,0,.082,3.8);
  ball(t,gold,0,h+11,0,.19);
  box(t,red,1.52,h+10,0,3,1.45,.09);
  box(t,gold,1.42,h+10,.06,.65,.65,.06).rotation.z=PI/4;
  if(royal)royalChamber(t);
 }
 function royalChamber(t){
  const u=group(t,0,18,0);
  function barrier(x,z,w,d,h=6){
   const [X,Z]=estatePoint(x-19,z+6);
   spireWalls.push({x:X,z:Z,w:w/2,d:d/2,h,c:estateCos,s:estateSin,base:s.y+18});
  }
  for(const [x,z,w,d] of [[0,-4.25,9,.5],[-4.25,0,.5,9],[4.25,0,.5,9],[-3,4.25,3,.5],[3,4.25,3,.5]]){
   stone(u,x,3,z,w,6,d);barrier(x,z,w,d);
  }
  stone(u,0,5.35,4.25,3,1.3,.5);
  box(u,walnut,0,5.84,0,9,.26,9);
  box(u,red,0,.025,0,5,.05,7);
  registerBed(group(u,0,0,-1.9),'royal',1.19,1.86,{foot:1.78});
  box(u,walnut,0,.44,-1.9,3.62,.82,3.44);
  barrier(0,-1.9,3.62,3.44,1.1);
  box(u,cloth(ivory),0,.92,-1.9,3.56,.32,3.36);
  box(u,red,0,1.12,-1.38,3.61,.14,2.4);
  box(u,gold,0,1.2,-.68,3.62,.04,.16);
  box(u,red,0,3.45,-1.9,3.89,.32,3.78);
  for(const k of sides){
   ball(u,ivory,k*.82,1.22,-3,.82,.22,.46);
   for(const z of [-3.55,-.26]){
    rod(u,walnut,k*1.78,1.77,z,.105,3.54);ball(u,gold,k*1.78,3.7,z,.17);
   }
   banner(u,k*2.88,2.7,-3.9);
   lamp(u,k*3.65,2.1,0,1.25);
   box(u,trim,k*3.6,.68,6.42,.26,1.36,4.42);barrier(k*3.6,6.42,.26,4.42,1.36);
   beam(u,limestone,[k*2.6,-4,4.4],[k*2.6,-.3,8],.48,.48,4);
  }
  stone(u,0,-.24,6.5,7.6,.48,4.45);
  box(u,trim,0,1.27,8.52,7.5,.19,.3);barrier(0,8.52,7.5,.3,1.36);
  for(let i=-8;i<=8;i++)rod(u,limestone,i*.44,.62,8.52,.092,1.28);
  function door(parent,x,z,upper){
   box(parent,walnut,x,1.9,z,2.44,3.8,.16);
   for(const y of [.55,1.95,3.35])box(parent,iron,x,y,z+.12,2.3,.17,.12);
   ball(parent,gold,x+.75,1.63,z+.25,.13);
   notice(parent,upper?'Garden':'Royal Stair',x,3,z+.19);
   const spot=interact(parent,x,z+.25,2.18,upper?'Descend to garden':'Climb to royal chamber',()=>{
    const p=hero.body.position;
    const [X,Z]=estatePoint(-19,upper?12:8.8);
    p.set(X,s.y+(upper?0:18),Z);
    yaw=s.angle+(upper?PI:0);pitch=.12;hero.body.rotation.y=yaw+PI;
    updateAction();follow(0,true);
   });
   spot.upper=upper;spot.stairs=true;
  }
  door(t,0,4.58,false);
  barrier(3.83,1.6,.4,2.7,4);
  door(group(u,0,0,0,-PI/2),1.6,-3.9,true);
 }
 // Formal parterres flank an uninterrupted route from the ring road.
 const pave=(x,z,w,d)=>g.userData.kit.block(g,[0xffffff,'paving'],x,-.072,z,w,.2,d,3.2);
 pave(0,29,4.8,46.6);
 for(const k of sides){
  box(g,trim,2.43*k,.035,29,.19,.12,46);
  pave(k*12,13,19,3);
  for(const z of [20,32]){
   const bed=group(g,k*11,0,z);
   fixture(bed,0x405c2d,0,.53,0,13,1.06,9);
   box(bed,0x577836,0,1.08,0,12.8,.2,8.8);
   box(bed,0x523e29,0,1.19,0,11,.05,7);
   for(let i=0;i<90;i++){
    const x=rand(-5.3,5.3),b=rand(-3.3,3.3);
    ball(bed,0x57702b,x,1.22,b,.54,.35,.55,rough);
    ball(bed,pick([0xc43648,ivory,0xe68c41,0xab659a]),x,1.52,b,.19,.18,.19,rough);
   }
   rod(bed,trim,0,1.93,0,.77,1.7,.48);
   rod(bed,limestone,0,2.82,0,.63,.63,1.16);
   ball(bed,0x356131,0,3.56,0,.94,1.25,.94,rough);
  }
  for(const z of [15,26,38]){
   fixture(g,limestone,k*3.21,.87,z,.86,1.74,.86);
   lamp(g,k*3.21,2.1,z,1.35);
  }
  wall(k*12,39,18,.62,1.62);wall(k*21,27, .62,24,1.62);
  wall(k*3.6,39,1.45,1.45,4.28);
  rod(g,slate,k*3.6,5,39,1.42,1.47,.05,4).rotation.y=PI/4;
  banner(g,k*3.6,2.08,39.77);
 }
 court?.(s);
}
return {estateCos,estateSin,estatePoint,estateLocal,estateGap,spireWalls,inSpire,castleCover,buildCastle};
}

function courtPosts(s,k){
 const south=k<0,posts={
  gate:['Gate watch','guard',[k*2,40.5],[[k*19,41],[k*2,35],[k*2,17]],0,teal],
  wall:['Wall patrol','guard',[k*24,12],[[k*26,0],[k*25,-23],[k*3,-23],[k*24,36]],0,teal],
  hall:['Royal guard','guard',[k*2.3,-13],[[k*2,3],[k*7,3],[k*12,-4]],0,teal],
  garden:['Gardener','farmer',[k*10,26.5],[[k*14,25.5],[k*7,14],[k*19,35]],0,0x627145],
  steward:['Hall steward','shopkeeper',[k*16,-7.64],[[k*13,-6],[k*11,-3],[k*6.6,-3]],PI,0x804d37],
  noble:['Noble','civilian',[k*2.4,-7],[[k*2.35,-1],[k*6,-11],[k*2,-10]],-k*PI/2,south?0x842958:0x304485],
  guest:['Noble','civilian',[k*5,3],[[k*2,1],[k*2.4,-5],[k*6,2]],-k*PI/2,south?0x643684:0x136b59],
 };
 const here=([x,z])=>s.keep.estatePoint(x,z);
 function hire(name,job,role,base,patrol,angle,line,dye,saveId){
  angle+=s.angle;
  const guard=role==='guard',n=character(guard?2:3,...here(base),angle,role,dye,name,job);
  if(job==='Noble'){
   rod(n.rig.head,brass,0,.115,0,.184,.07,.19,12);
   box(n.rig.chest,gold,0,.48,.184,.1,.1,.04).rotation.z=PI/4;
  }
  resident(n,name,job,role,here(base),patrol.map(here),guard?1.52:1.08,angle,line);
  n.area=s;
  if(saveId)n.saveId=saveId;
  if(guard){n.shift={stay:[3,8],stops:[3,5]};n.wait=rand(0,4)}
 }
 return (post,name,line,saveId)=>{
  const [job,role,base,patrol,angle,dye]=posts[post];
  hire(name,job,role,base,patrol,angle,line,dye,saveId);
 };
}

// Shared construction for both custom and planned sites. Isolate decorative RNG.
// Keep the large faces of the actual packed roofs, walls and streets.
// The far mesh shares its source's vertex buffers, UVs and textures.
function distantSite(root){
 const far=group(world,root.position.x,root.position.y,root.position.z,root.rotation.y);
 const a=V(),b=V(),c=V();
 for(const part of root.children){
  if(!part.isMesh||!part.material.vertexColors||!part.geometry.index)continue;
  const src=part.geometry,idx=src.index.array,pos=src.attributes.position,faces=[];
  for(let i=0;i<idx.length;i+=3){
   a.fromBufferAttribute(pos,idx[i]);
   b.fromBufferAttribute(pos,idx[i+1]).sub(a);
   c.fromBufferAttribute(pos,idx[i+2]).sub(a);
   if(b.cross(c).lengthSq()>.04)faces.push(idx[i],idx[i+1],idx[i+2]);
  }
  if(!faces.length)continue;
  const geo=new T.BufferGeometry();
  for(const [name,attr] of Object.entries(src.attributes))geo.setAttribute(name,attr);
  geo.setIndex(faces);
  const model=mesh(far,geo,part.material,0,0,0,false);
  model.userData.base=part.material;
  model.position.copy(part.position);model.quaternion.copy(part.quaternion);model.scale.copy(part.scale);
 }
 far.visible=false;
 return far;
}
function showSite(s,p){
 const distance=hypot(s.x-p.x,s.z-p.z);
 // Switch beyond the outskirts, with hysteresis for camera movement.
 const near=!s.distant||distance<s.r+(s.root.visible?82:72);
 s.root.visible=near&&distance<190;
 if(!s.distant)return;
 const far=s.distant;
 far.visible=!s.root.visible&&distance<siteEdge.value.y;
 const fade=far.visible&&distance>siteEdge.value.x;
 if(fade===far.userData.fading)return;
 far.userData.fading=fade;
 for(const model of far.children){
  const base=model.userData.base;
  model.material=fade?distanceMaterial(base,'site'):base;
 }
}
function buildSite(s){
 const saved=seed;
 try{
  s.root=group(world,s.x,s.y,s.z,s.angle||0);
  s.root.userData.kit=buildingKit(s.root,s);
  const first=solids.length,start=animations.length;
  s.build(s.root,s);
  s.walls=solids.slice(first);
  pack(s.root);
  if(['city','town','village','farm','hamlet','castle'].includes(s.type))s.distant=distantSite(s.root);
  showSite(s,campOrigin||playerStart);
  // Only decorative/dwelling callbacks registered by this builder. Always
  // run once on exit so independent objects like livestock can hide.
  const local=animations.splice(start);
  let active=true;
  if(local.length)animations.push((t,dt)=>{
   if(!active&&!s.root.visible)return;
   active=s.root.visible;
   for(const animate of local)animate(t,dt);
  });
 }finally{seed=saved}
}

function furnishPlot(g,{name,x,z,a,w,d,use,id,plaster,seats}){
 const angle=a*PI/180;
 if(use==='church')villageChurch(g,x,z,angle,name,id,seats||id);
 else if(['home','inn','smith'].includes(use))cottage(g,x,z,angle,name,null,use==='home'?undefined:use,plaster);
 else hall(g,x,z,angle,name,w,d,use);
}

function countryResident(s,name,job,role,base,patrol,angle,line,dye,saveId){
 const here=([x,z])=>s.here?s.here(x,z):[s.x+x,s.z+z];
 angle+=s.angle||0;
 const n=character(role==='guard'?2:3,...here(base),angle,role,dye,name,job);
 resident(n,name,job,role,here(base),patrol.map(here),1.18,angle,line);
 n.area=s;
 if(saveId)n.saveId=saveId;
 return n;
}

// Prepare coordinate transforms and path fields before terrain sampling begins.
function plannedSite(spec){
 const s={...spec,build:buildDistrict},c=cos(s.angle),t=sin(s.angle);
 s.here=(x,z)=>[s.x+c*x+t*z,s.z-t*x+c*z];
 s.local=(x,z)=>[(x-s.x)*c-(z-s.z)*t,(x-s.x)*t+(z-s.z)*c];
 const {lots,lanes,end}=s.layout;
 s.doorIds=new Map(lots.map(p=>[p.name,p.id]));
 if(lanes){
  const paths=cityPlan([],lanes,s.r);
  const {back}=s.layout;
  s.gap=(x,z)=>{
   const [u,v]=s.local(x,z);
   const main=hypot(max(0,abs(u)-end-2),max(0,abs(v)-back-2));
   return s.features.graveyard?min(main,hypot(max(0,abs(u-end-5)-6),max(0,abs(v+6)-10))):main;
  };
  s.paths=paths;
  s.pathAt=(x,z)=>paths.at(...s.local(x,z));
  s.centralPlot=min(...lots.map(p=>hypot(p.x,p.z)));
 }
 if(s.type==='castle')s.keep=castleLayout(s);
 const [x,z]=end?[-end+2,0]:[0,s.keep?47:12];
 s.arrival=[...s.here(x,z),s.angle+(end?PI/2:PI)];
 return s;
}

function districtWall(g,s){
 const {end,back}=s.layout,stone=s.features.walls==='stone';
 const material=stone?[0xffffff,'fieldstone']:tim(0x75472b);
 function curtain(x,z,a,length){
  const section=group(g,x,0,z,a);
  solid(section,0,0,length,.58,3.8);
  g.userData.kit.block(section,material,0,1.56,0,length,3.12,.52);
  const n=Math.ceil(length/(stone?1.5:.65));
  for(let i=0;i<n;i++){
   const u=length*((i+.5)/n-.5);
   if(stone)box(section,limestone,u,3.43,0,.79,.64,.59);
   else{
    rod(section,material,u,1.7,0,.33,3.4,.31,6);
    rod(section,material,u,3.65,0,.31,.5,.015,6);
   }
  }
  if(!stone)for(const y of [.8,2.38])box(section,walnut,0,y,.31,length,.16,.13);
 }
 for(const k of [-1,1]){
  curtain(0,k*back,k<0?0:PI,end*2);
  const gate=group(g,k*end,0,0,k*PI/2);
  for(const j of [-1,1]){
   curtain(k*end,j*(back+3.5)/2,-k*PI/2,back-3.5);
   fixture(gate,material,j*3.5,2.35,0,.78,4.7,.86);
   lamp(gate,j*3.5,2.9,.61,1.4);
   beam(gate,walnut,[j*3.45,3.05,0],[j*2,4.44,0],.19,.24,4);
  }
  box(gate,walnut,0,4.58,0,8.35,.49,.79);
  notice(gate,s.name,0,4.55,.46);
 }
}
function districtFeatures(g,s){
 const {end}=s.layout;
 if(s.features.walls)districtWall(g,s);
 if(s.features.market){
  for(const k of [-1,1]){
   const stall=group(g,0,0,k*4.25,k<0?0:PI);
   marketBooth(stall,0,0,k>0);
   lamp(stall,1.77,2.1,.24,1.15);
   barrel(stall,-2.62,-.48);crate(stall,-2.52,.47,.86);
  }
 }else if(s.type.endsWith('-camp')){
  const fire=group(g,0,0,3.4);
  for(let i=0;i<10;i++)ball(fire,limestone,sin(i*TAU/10),.18,cos(i*TAU/10),.36,.27,.32,rough);
  for(const k of [-1,1])beam(fire,walnut,[-.68,.22,k*.51],[.68,.3,-k*.51],.16,.19,7);
  const flame=rod(fire,0xff8427,0,.69,0,.48,1.07,.04,7);
  glow(fire,0,.9,0,0xff8822,2,.81);solid(fire,0,0,1.9,1.9,.5,false);
  animations.push(t=>{if(g.visible)flame.scale.y=1+.22*sin(t*13)});
 }
 if(s.features.graveyard){
  const yard=group(g,end+6,0,-10);
  for(const x of [-2,0,2])for(const z of [-2,1]){
   const grave=group(yard,x,0,z,rand(-.16,.16));
   fixture(grave,limestone,0,.55,0,.67,1.1,.22);
   box(grave,walnut,0,.74,.12,.08,.56,.05);
   box(grave,walnut,0,.82,.12,.35,.08,.05);
   ball(grave,0x89724b,0,.03,.92,.6,.18,.89,rough);
  }
 }
 if(['city','town','village','hamlet'].includes(s.type)){
  freightCart(g,end-3,6,.24);
  for(const k of [-1,1]){
   const post=group(g,k*(end-4),0,-k*2.85);
   fixture(post,walnut,0,1.49,0,.15,2.98,.15);
   lamp(post,0,3.08,0,1.31);
   waveFlag(post,0,3,0,k<0?teal:0x932c23,1.05,.42);
  }
 }
 if(s.type==='farm'){
  for(const k of [-1,1]){
   const field=group(g,0,0,20*k);
   box(field,0x755239,0,.02,0,18,.04,8);
   for(let i=-8;i<=8;i++)for(let j=-6;j<=6;j++){
    const h=rand(.64,1.02),x=i+rand(-.12,.12),z=j*.55;
    rod(field,0xc3a54b,x,h/2,z,.046,h,.032,4);
    ball(field,0xf2c85a,x,h,z,.13,.29,.12,rough);
   }
  }
 }
 villageSeat(g,-end+4,3.9,PI,s.saveId+'.seat');
 barrel(g,end-3,-3.6);crate(g,end-4,-3.8,.89);
}
function buildDistrict(g,s){
 if(s.keep)s.keep.buildCastle(g,s);
 else if(s.type==='ruins')ruins(g,s);
 else{
  if(s.type==='city')paveStreets(g,s.paths);
  for(const plot of s.layout.lots){
   if(plot.playerHome){playerHouse(g,plot,s);continue}
   if(plot.use!=='tent'){furnishPlot(g,plot);continue}
   const {x,z,a,w,d,name}=plot,angle=a*PI/180;
   canvasTent(g,x,z,angle,2*w,2*d,2.34,s.type==='bandit-camp'?0x813725:teal,false,name);
   const [u,v]=s.here(x,z);
   shelters.push({name,x:u,z:v,w,d,c:cos(s.angle+angle),s:sin(s.angle+angle),roof:'canvas'});
  }
  districtFeatures(g,s);
 }
 populateDistrict(s);
}

function populateDistrict(s){
 const {end}=s.layout,lots=s.layout.lots.filter(p=>!p.playerHome),roles={inn:'Innkeeper',smith:'Smith',merchant:'Cloth merchant',baker:'Baker'};
 const names=settings.realm?.locals||settings.locals;
 const route=end&&[[-end+3,0],[-4,-1],[4,1],[end-3,0]];
 function nextName(){return names[number%names.length]+' of '+s.name+(number>=names.length?' '+(floor(number/names.length)+1):'');
 }
 function addResident(key,job,role,base,angle,line){
  if(number>=s.population)return;
  const n=countryResident(s,nextName(),job,role,base,route,angle,line,[0x377174,0x873936,0x935827,0x406346][number%4],s.saveId+'.'+key);
  number++;return n;
 }
 let number=0;
 if(s.keep){
  const posts=['gate','hall','noble','steward','garden','wall','guest'];
  for(const post of posts)for(const k of [-1,1]){
   if(number>=s.population)return;
   courtPosts(s,k)(post,nextName(),'Welcome to '+s.name+'.',s.saveId+'.'+post+'.'+k);
   number++;
  }
  return;
 }
 if(!lots.length)return;
 for(const p of lots)if(roles[p.use])addResident('trade.'+p.use,roles[p.use],'shopkeeper',[p.x,p.z],p.a*PI/180,'Welcome to my shop.');
 if(s.features.walls)for(const k of [-1,1])addResident('gate.'+k,'Guard','guard',[k*(end-2),k*2.25],k*PI/2,'Keep the road clear.');
 if(s.features.market)for(const k of [-1,1]){
  const vendor=addResident('market.'+k,k<0?'Fruit seller':'Chandler','shopkeeper',[0,k*5.45],k<0?0:PI,'Fresh goods every morning.');
  if(vendor)vendor.homeName=lots[k<0?0:lots.length-1].name;
 }
 const farm=s.type==='farm',soldier=s.type==='military-camp',outlaw=s.type==='bandit-camp';
 for(let i=0;number<s.population;i++){
  const p=lots[i%lots.length],a=p.a*PI/180;
  const offset=floor(i/lots.length)+(roles[p.use]?1:0);
  const base=[p.x+sin(a)*offset*1.35,p.z+cos(a)*offset*1.35];
  if(farm){
   const side=i%2?1:-1;
   const n=addResident('local.'+i,'Farmer','farmer',[(floor(i/2)%9-4)*2,side*(16.9+floor(i/18)*1.8)],side<0?0:PI,'The grain is nearly ready.');
   n.homeName=lots[0].name;continue;
  }
  addResident('local.'+i,soldier?'Guard':outlaw?'Outlaw':'Civilian',soldier?'guard':'civilian',
   base,a,outlaw?'Keep moving.':'Good day, traveller.');
 }
}

const minerCaches=[];
// The passages are part of the continuous terrain. Keep the shelf local
// to the rock mass so the original entrance roads retain their grades.
const caveRooms=[];
function caveGap(x,z){
 return min(hypot(x,z)-17,hypot(max(0,abs(x)-19),max(0,abs(z+18)-13)));
}
function caveChambers(g,s,ice,stone,tint){
 const sign=ice?1:-1,crystal=new T.MeshBasicMaterial({color:tint});
 const floor=[ice?0x80899a:0x956854,'fieldstone'];
 function room(x,z,w,d,name){
  caveRooms.push({x:s.x+x,z:s.z+z,c:1,s:0,w,d,name,site:s});
  g.userData.kit.block(g,floor,x,-.05,z,w*2,.18,d*2,4.2);
  box(g,stone(),x,6.21,z,w*2+1.6,2.1,d*2+1.5);
  for(let i=0;i<2*w*d/3;i++){
   const u=x+rand(-w,w),v=z+rand(-d,d);
   ball(g,stone(),u,6.47,v,rand(1.6,3),rand(1.8,3),rand(1.7,3),rough);
   rod(g,stone(),u,4.7,v,.023,rand(1.2,2.36),rand(.27,.64),6);
  }
  shadow(g,x,z,w*2.7,d*2.7,.67,.052);
  for(let i=0;i<36;i++){
   const u=x+rand(-w,w),v=z+rand(-d,d);
   ball(g,stone(),u,.061,v,rand(.06,.27),rand(.033,.101),rand(.08,.26),rough);
  }
 }
 room(0,-18,8,10,s.chambers[0]);
 room(-12,-19,4,5,s.chambers[1]);
 room(12,-19,4,5,s.chambers[2]);
 function wall(x,z,w,d){
  fixture(g,[ice?0x776f71:0x856046,"fieldstone"],x,2.74,z,w,5.48,d);
  const length=max(w,d);
  for(let j=.6;j<length;j+=1.36){
   const u=x+(w>d?j-w/2:0),v=z+(w>d?0:j-d/2);
   for(const y of [1.32,4.47])ball(g,stone(),u,y,v,w>d?1.67:1.04,rand(1.8,2.9),w>d?1.04:1.67,rough);
  }
 }
 wall(0,-28,17,1.52);
 for(const k of [-1,1]){
  wall(k*8,-12.5,1.25,9);
  wall(k*8,-24.5,1.25,7);
  wall(k*16,-19,1.42,11);
  for(const z of [-14,-24])wall(k*12,z,8,1.45);
  wall(k*6,-8,4,1.36);
  // Timber shores and lanterns frame the two side passages.
  for(const j of [-1,1]){
   fixture(g,walnut,k*8,1.96,-19+j*1.72,.31,3.92,.34);
   beam(g,tim(oak),[k*8,2.89,-19+j*1.7],[k*8,3.79,-19+j*.74],.13,.14,5);
  }
  box(g,tim(oak),k*8,3.87,-19,.47,.35,4.66);
  lamp(g,k*7.68,2.24,-17.25);
  for(let j=0;j<20;j++){
   const z=rand(-26,-10),x=k*rand(6.52,7.61);
   if(abs(z+19)<2.5)continue;
   ball(g,stone(),x,.22,z,.54,.48,.61,rough);
   rod(g,j%4?stone():crystal,x,.56,z,.26,rand(.97,2.22),.012,5).rotation.z=.22*k;
  }
  for(const z of [-13,-23]){
   const x=k*4.74;
   solid(g,x,z,1.74,1.69,5.3);
   for(let j=0;j<6;j++){
    const r=1-.36*sin(j*.64);
    ball(g,stone(),x,.5+j*.89,z,r,.91,r,rocky);
   }
   for(let i=0;i<4;i++)rod(g,i?stone():crystal,x-k*.75,.87,z+i*.27-.39,.18,1.71-i*.22,.012,5).rotation.z=k*.36;
   glow(g,x-k,1,z,tint,3.4,.53);
  }
 }
 function cluster(x,z,size){
  solid(g,x,z,1.7,1.7,2.64);
  for(let j=-4;j<=4;j++){
   const h=size*(1-.14*abs(j));
   rod(g,j%3?crystal:tint,x+j*.19,h/2,z+.32*sin(j*2),.27,h,.014,5).rotation.z=-j*.137;
  }
  glow(g,x,1.36,z,tint,5,.64);
 }
 cluster(0,-26,3.3);cluster(sign*14,-19,2.6);
 for(let i=0;i<47;i++){
  const a=rand(0,TAU),r=rand(1.4,3);
  ball(g,stone(),14*sign+cos(a)*r,.06,-19+sin(a)*r,.18,.13,.23,rough);
 }
 interact(g,sign*13,-19,1.91,'Inspect the seam',()=>displayMessage(ice?'Frostglass':'Emberstone',
  ice?'A blue vein runs through the ice. Cold air rises from below.':'The rock pulses with heat beneath a skin of black glass.'));
 const stash=group(g,-sign*13,0,-19,sign*PI/2);
 fixture(stash,tim(oak),0,.41,0,1.54,.8,.86);
 const lid=group(stash,0,.81,-.43);
 box(lid,walnut,0,.098,.43,1.58,.2,.9);
 for(const k of [-1,1]){
  box(stash,iron,k*.5,.41,0,.1,.83,.9);
  box(lid,iron,k*.5,.11,.43,.115,.22,.93);
 }
 box(stash,brass,0,.72,.46,.22,.26,.061);
 pack(lid);lamp(stash,1.1,1.08,0);crate(stash,1.27,0);
 const cache={coins:28,contents:['relic','bread'],refill:true};
 minerCaches.push({cache,lid,saveId:s.saveId});
 interact(stash,0,.6,1.8,()=>cache.taken?'Inspect empty cache':'Search miner’s cache',()=>{
  if(cache.taken){displayMessage('Empty cache','You already searched here.');return}
  cache.taken=lootCache(cache,'Miner’s cache',stash.getWorldPosition(V()));
 }).pickup=true;
 const lampLight=add(world,new T.PointLight(tint,0,10,1.7));
 animations.push((t,dt)=>{
  if(cache.taken)lid.rotation.x=mix(lid.rotation.x,-1.34,1-exp(-dt*7));
  const p=hero.body.position;
  const inside=caveRooms.some(b=>b.site===s&&within(b,p.x,p.z));
  lampLight.intensity=inside?14+sin(t*3):0;
  if(inside)lampLight.position.set(p.x,p.y+2.42,p.z);
 });
}

function buildMine(g,s,ice){
 const tint=ice?0x59ffff:0xff872c;
 const stone=()=>pick(ice?[0x464854,0x626677,0x62656a]:[0x59433b,0x734e39,0x453731]);
 shelters.push({x:s.x,z:s.z,c:1,s:0,w:4,d:9,name:s.name});
 for(const side of [-1,1]){
  fixture(g,stone(),side*6,2.57,0,4,5.14,18);
  for(let j=-4;j<=4;j++){
   ball(g,stone(),side*6.4,1.66,j*2.08,3.28,rand(4,6),2.71,rough);
   if(j%2&&j!==-3){
    for(let i=0;i<6;i++)rod(g,tint,side*rand(2.62,3.15),.53,j*2+rand(-.55,.55),.24,rand(1,2),.01,5).rotation.z=rand(-.42,.42);
    glow(g,side*2.63,1.2,j*2,tint,3,.69);
    solid(g,side*3.35,j*2,1.5,1.7,1.8);
   }
  }
 }
 caveChambers(g,s,ice,stone,tint);
 box(g,stone(),0,5.66,0,11,2.22,18);
 for(let j=-4;j<=4;j++){
  ball(g,stone(),0,6.6,j*2,rand(6,9),rand(2.6,3.2),3.12,rough);
  for(let i=0;i<6;i++)rod(g,stone(),rand(-3,3),4.12,j*2,.016,rand(.9,1.7),.49,5);
 }
 box(g,0x4c4946,0,.009,0,8,.018,17);
 shadow(g,0,-1,15,23,.95,.03);
 for(let i=-3;i<=3;i++)rod(g,tint,i*.32,.66,-7,.32,rand(1.5,2.4),.02,6);
 glow(g,0,1.5,-6.8,tint,4,.86);
 solid(g,0,-7,2.61,1.2,2.6);
 interact(g,0,-6,2,'Examine crystals',()=>displayMessage(s.name,ice?'Cold mist curls off the crystals.':'The stones give off a faint heat.'));
}


function worldChart(labels,drawSite=()=>[0,-27,23]){
 const {forestCover,roadDistance,footpath}=content.terrain;
 const {places:{sites},destinations}=content;

 const paper=document.createElement('canvas');
 const size=2*mapLimit;
 paper.width=paper.height=size;
 const ctx=paper.getContext('2d');
 const pixels=ctx.createImageData(size,size);
 for(let z=-mapLimit,k=0;z<mapLimit;z++)for(let x=-mapLimit;x<mapLimit;x++,k+=4){
  const height=elevation(x,z);
  const reliefShade=14*(height-elevation(x-3,z-3));
  const fleck=noise(x*.73,z*.73)*8+noise(x/33,z/33)*10;
  const edge=max(abs(x),abs(z));
  const shade=clamp(reliefShade,-45,42)+fleck-44*smooth(mapLimit-105,mapLimit+10,edge);
  const forest=forestCover(x,z);
  let ink=[230,203,149];
  if(forest>.53 && height<43)ink=[178,178,116];
  if(height>min(26,biome.snow))ink=height>biome.snow-2?[238,227,202]:[187,155,119];
  if(roadDistance(x,z)<2.1||generation&&footpath(x,z)<1.9)ink=[127,79,43];
  if(height<waterLevel)ink=[71,142,147];
  for(let channel=0;channel<3;channel++)pixels.data[k+channel]=ink[channel]+shade;
  pixels.data[k+3]=255;
 }
 ctx.putImageData(pixels,0,0);
 ctx.fillStyle='#324c32a6';
 for(const tile of valleyTiles){
  for(let i=0;i<tile.trees.length;i+=6){
   const {x,z}=tile.trees[i];
   ctx.beginPath();ctx.moveTo(x+mapLimit,z+mapLimit-6);ctx.lineTo(x+mapLimit-4,z+mapLimit+3);ctx.lineTo(x+mapLimit+4,z+mapLimit+3);ctx.fill();
  }
 }
 ctx.strokeStyle='#6b472b';ctx.lineWidth=3;
 ctx.strokeRect(12,12,size-24,size-24);ctx.strokeRect(20,20,size-40,size-40);
 ctx.textAlign='center';ctx.lineJoin='round';
 // The generated atlas has extra markers. Reserve the pins before laying out labels.
 const reserved=generation?destinations().map(([,x,z])=>({x:x+mapLimit,y:z+mapLimit,w:23,h:23})):[];
 if(generation)reserved.push({x:mapLimit,y:56,w:26,h:26},{x:111,y:size-83,w:60,h:20});
 function caption(text,x,y,size){
  ctx.font='600 '+size+'px Cinzel, Georgia, serif';
  if(generation&&text!=='N'&&text!=='100 m'){
   const {e,f}=ctx.getTransform(),w=ctx.measureText(text).width/2+6,h=size*.54;
   const mid=clamp(x+e,w+28,mapLimit*2-w-28);
   let best=Infinity,chosen;
   for(const dx of [0,-30,30,-60,60,-90,90])for(const dy of [0,-15,15,-32,32,-55,55,-78,78,-108,108]){
    const u=mid+dx,v=y+f+dy-size*.34;
    const cost=hypot(dx,dy);
    if(cost>=best||u<w+24||u>mapLimit*2-w-24||v<h+25||v>mapLimit*2-h-25)continue;
    if(reserved.some(b=>abs(b.x-u)<w+b.w&&abs(b.y-v)<h+b.h))continue;
    chosen={x:u,y:v,w,h};best=cost;
   }
   if(chosen){
    reserved.push(chosen);x=chosen.x-e;y=chosen.y-f+size*.34;
   }else x=mid-e;
  }
  ctx.strokeStyle='#ecd6a7';ctx.lineWidth=6;ctx.strokeText(text,x,y);
  ctx.fillStyle='#412d23';ctx.fillText(text,x,y);
 }
 labels(ctx,caption);
 for(const s of sites){
  const x=s.x+mapLimit,y=s.z+mapLimit;
  if(s.layout){
   ctx.save();ctx.translate(x,y);ctx.rotate(-s.angle);
   ctx.strokeStyle='#865b39';ctx.lineWidth=1.5;
   for(const [,lane] of s.layout.lanes||[]){
    ctx.beginPath();for(const [u,v] of lane)ctx.lineTo(u,v);ctx.stroke();
   }
   for(const {x:u,z:v,a,w,d} of s.layout.lots){
    ctx.save();ctx.translate(u,v);ctx.rotate(-a*PI/180);
    ctx.fillStyle='#a54c30';ctx.fillRect(-w,-d,2*w,2*d);ctx.restore();
   }
   ctx.restore();
  }
  const [dx,dz,size]=drawSite(s,x,y,ctx);
  ctx.fillStyle='#622d21';ctx.strokeStyle='#ffe5af';ctx.lineWidth=4;
  ctx.beginPath();ctx.moveTo(x,y-13);ctx.lineTo(x+10,y);ctx.lineTo(x,y+13);ctx.lineTo(x-10,y);ctx.closePath();ctx.stroke();ctx.fill();
  caption(s.name,x+dx,y+dz,s.generated?21:size);
 }
 caption('N',mapLimit,67,36);
 ctx.fillRect(61,size-70,100,5);caption('100 m',111,size-82,24);
 ctx.save();ctx.translate(residence.marker.x+mapLimit,residence.marker.z+mapLimit);
 if(campOrigin){
  ctx.beginPath();ctx.moveTo(0,-21);ctx.lineTo(-19,13);ctx.lineTo(19,13);ctx.closePath();ctx.fill();
 }else{
  ctx.strokeStyle='#462912';ctx.lineWidth=3;ctx.fillStyle='#ffdc76';
  ctx.beginPath();ctx.moveTo(0,-14);ctx.lineTo(14,-2);ctx.lineTo(11,-2);ctx.lineTo(11,12);
  ctx.lineTo(-11,12);ctx.lineTo(-11,-2);ctx.lineTo(-14,-2);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.fillStyle='#462912';ctx.fillRect(-3,1,6,11);
 }
 ctx.restore();
 return paper;
}

function realmCamera(keeps,p,ray,target,want){
 // Clear the covered passage, gallery and canvas stalls, including on horseback.
 if(ray.y>0){
  for(const b of buildingOverhangs){
   if(abs(b.x-p.x)>16||abs(b.z-p.z)>16)continue;
   const h=b.base-target.y-.18;
   if(h>0&&segmentHits(b,p.x,p.z,p.x+ray.x*want,p.z+ray.z*want,.2))want=min(want,h/ray.y);
  }
 }
 for(const s of keeps)if(hypot(p.x-s.x,p.z-s.z)<32&&ray.y>0)
  want=min(want,(s.y+(s.keep.inSpire(p)?18:0)+4.35-target.y)/ray.y);
 return want;
}

// Standalone roadside props. Each world supplies its own clues.
function waysideKit(){
const oldOak=tim(0x704126),rusted=metal(0x974927);
function spokeWheel(g,x,y,z){
 const w=group(g,x,y,z);
 hoop(w,oldOak,0,0,0,.68,.082);hoop(w,rusted,0,0,0,.76,.026);
 for(let i=0;i<6;i++)box(w,oldOak,0,0,0,.066,1.35,.073).rotation.z=i*PI/6;
 beam(w,oldOak,[0,0,-.18],[0,0,.18],.16);
 return w;
}
function wreck(g,s,clue){
 const cart=group(g,.5,.342,0,.26);
 cart.rotation.x=.357;
 for(let i=-3;i<=3;i++)box(cart,oldOak,0,.27,i*.225,3.2,.12,.21);
 for(const k of [-1,1]){
  box(cart,walnut,1,.1,k*.59,5.3,.16,.15);
  for(let j=-1;j<2;j++)box(cart,walnut,j*1.45,.77,k*.78,.13,1.26,.14);
  for(let j=0;j<3;j++)box(cart,tim(j===1?0x996039:0x824826),0,.51+j*.29,k*.8,3.19,.25,.09);
 }
 beam(cart,walnut,[0,.1,-1.24],[0,.1,1],.13);
 spokeWheel(cart,0,.1,-1.06);
 spokeWheel(g,-.45,.187,1.85).rotation.x=1.44;
 solid(cart,0,0,3.32,1.94,1.7);
 crate(g,-2,-.68,.78,.28);crate(g,-1.71,-1.55,.55,-.34);
 barrel(g,1.7,-1.97,.94);
 for(let i=0;i<16;i++){
  const x=rand(-2.87,-1.38),z=rand(.08,1.8);
  ball(g,pick([0xa82e17,0xcac44d,0xc65121]),x,.096,z,.098,.1,.1,rough);
  rod(g,walnut,x,.201,z,.009,.071);
 }
 shadow(g,.5,0,5,3);
 clue(-.45,1.85,s.label,s.text);
}
function coldFire(g,s,clue){
 shadow(g,0,0,3.4,3.4,.95);
 rod(g,0x423b36,0,.017,0,.89,.06,.82,18);
 for(let i=0;i<14;i++){
  const a=i*TAU/14;
  ball(g,pick([0x635b55,0x857a66,0x504843]),.93*cos(a),.13,.93*sin(a),.28,.21,.23,rough);
 }
 for(let i=0;i<8;i++){
  const a=i*2.4;
  beam(g,i%2?0x28221e:0x6a645c,[.76*sin(a),.12,.76*cos(a)],[0,.19+.03*i,0],.089,.066);
 }
 for(const k of [-1,1]){
  beam(g,oldOak,[-1.95,.02,k*1.44],[-1.95,2.25,0],.068);
  beam(g,oldOak,[-3,.02,k*1.44],[-3,2.25,0],.068);
  const bed=group(g,1.96,0,1.09*k,k*.45);
  registerBed(bed,k<0?'roll-left':'roll-right',.133,.45);
  box(bed,cloth(k<0?0x506355:0xb78a58),0,.07,0,.8,.125,1.78);
  beam(bed,cloth(0x795335),[-.43,.2,-.67],[.43,.2,-.67],.161);
 }
 beam(g,oldOak,[-3.4,2.11,0],[-1.65,2.11,0],.075);
 surface(g,cloth(0xb28a59),5,12,(u,v)=>[-3.36+1.6*u,2.16-abs(v-.5)*4.2-.17*sin(PI*u),3*v-1.5]);
 solid(g,-2.5,0,1.6,2.75,2);
 rod(g,iron,.34,.2,-1.36,.18,.4,.32);
 hoop(g,iron,.34,.41,-1.36,.31,.033);rod(g,0x241d19,.34,.408,-1.36,.28,.01);
 const key=group(g,.29,.315,.27,.68);
 hoop(key,brass,0,0,0,.077,.016).rotation.x=PI/2;
 box(key,brass,.2,0,0,.28,.036,.034);box(key,brass,.313,0,.04,.055,.036,.081);
 clue(0,0,s.label,s.text);
}
function watchtower(g,s,clue){
 const stone=[0xe4ddca,'fieldstone'];
 for(let i=0;i<16;i++){
  const a=i*TAU/16,wall=group(g,3*sin(a),0,3*cos(a),a);
  const rows=round(11-6*cos(a)+2*sin(3*a));
  for(let j=0;j<rows;j++){
   if((i===0||i===1||i===15)&&j<5||i%4===0&&j>=7&&j<=9)continue;
   box(wall,j%4?stone:[0xb6b9a2,'fieldstone'],0,j*.63+.3,0,1.24,.616,.68);
  }
  if(i>=2&&i<=14){
   solid(wall,0,0,1.22,.72,.63*rows);
   if(i%3)box(wall,limestone,0,rows*.63+.31,0,.82,.62,.74);
  }
 }
 for(let i=0;i<28;i++){
  const a=rand(1,5.31),r=rand(1.46,4.21);
  box(g,stone,r*sin(a),.12,r*cos(a),.63,.43,.48).rotation.set(rand(-.55,.55),a,.23);
 }
 for(let j=-5;j<=5;j++){
  const a=j*PI/11;
  box(g,j%2?0xa2937c:0x857a66,1.58*sin(a),2.16+1.24*cos(a),2.94,.476,.45,.83).rotation.z=-a;
 }
 for(let k of [-1,1])for(let j=0;j<5;j++)
  box(g,limestone,k*1.59,.23+.44*j,2.86,.42,.42,.86);
 beam(g,walnut,[-1,0,-1.54],[.46,9.43,-2.5],.135);
 waveFlag(g,.44,9.23,-2.48,0x912f25,2.23,.83);
 const bell=group(g,.66,.43,.26);bell.rotation.z=-1.24;
 rod(bell,metal(0x957038),0,0,0,.49,.79,.22);hoop(bell,brass,0,.5,0,.13,.04);
 rod(bell,dark,0,-.4,0,.43,.021);
 ball(bell,0x584433,0,-.49,0,.115);box(bell,cloth(0xb72d1e),.21,-.51,0,.39,.04,.093);
 clue(.66,.26,s.label,s.text);
}
return {wreck,coldFire,watchtower};
}

// Reuse the player's working furniture in a tent or a private house.
function furnishBunk(g,A){
 const b=tim(0x855536),v=tim(0xb27948);
 const bed=group(g,-A+.99,.064,-.69);
 for(let s of [-1,1])for(let t of [-1,1]){
  box(bed,b,s*.676,1.06,t*1.19,.137,2.12,.137);
  ball(bed,brass,s*.676,2.13,t*1.19,.086)
 }
 for(let y of [.35,1.49]){
  box(bed,v,0,y,0,1.43,.17,2.51);
  box(bed,cloth(0xe2c895),0,y+.153,0,1.32,.19,2.33);
  box(bed,cloth(0x386971),0,y+.247,.27,1.36,.107,1.76);
  box(bed,cloth(0xa2aea1),0,y+.304,-.54,1.37,.078,.22);
  for(let z of [.85,.93])box(bed,cloth(0xe9a649),0,y+.304,z,1.37,.014,.028);
  ball(bed,cloth(0xffedce),0,y+.323,-.854,.53,.129,.3);
  box(bed,b,0,y+.34,-1.19,1.4,.51,.1);
  box(bed,b,-.67,y+.364,0,.09,.13,2.4)
 }
 for(let s of [-1,1])box(bed,v,.83,.94,.58+s*.273,.089,1.87,.084).rotation.z=.095;
 for(let i=0;i<5;i++)box(bed,b,.895-.033*i,.24+i*.353,.58,.09,.07,.63);
 shadow(bed,0,0,2.6,4,.76,.006);solid(bed,0,0,1.62,2.54,2.12);
 registerBed(bed,'bed',.651,.82);
 registerBed(group(bed),'upper-bunk',1.791,.91,{label:'Sleep on top bunk',along:.94,range:.97});
}
function furnishPlayerRoom(root,g,A,B,house=false,includeBunk=true){
 const b=tim(0x855536),v=tim(0xb27948);
 if(includeBunk)furnishBunk(g,A);
 const tbl=group(g,house&&root.userData.tiers?1.19:A-1,.06,-.53),W=1.35,D=2.44;
 for(let a of [-1,1])for(let b1 of [-1,1])box(tbl,b,a*.52,.42,b1*.99,.129,.86,.129);
 for(let i=-2;i<=2;i++)box(tbl,v,i*.267,.899,0,.263,.145,D);
 shadow(tbl,0,0,2.49,3.8,.66,.005);solid(tbl,0,0,W,D,1.09,false);
 for(let z of [-.5,.51]){
  rod(tbl,0xd7b879,-.095,1,z,.285,.056,.355,22);
  rod(tbl,ivory,-.095,1.036,z,.322,.03,.317,22)
 }
 for(let i=0;i<6;i++){
  let x=-.09+.191*cos(i*2.42),z=.53+.157*sin(i*2.42);
  if(i===5){x=-.1;z=.53}
  let y=1.14+(i===5?.134:0);
  ball(tbl,i===3?0xabbb38:0xc52c18,x,y,z,.097,.097,.095);rod(tbl,dark,x,y+.103,z,.009,.061)
 }
 ball(tbl,0xc17b27,-.11,1.154,-.527,.29,.145,.197);
 for(let i=-1;i<=1;i++)ball(tbl,0xf8c277,-.111+i*.116,1.277-.024*abs(i),-.53,.035,.025,.113).rotation.y=.3;
 rod(tbl,0xffbd3d,-.32,1.04,-.003,.136,.14,.125,7);
 const jug=group(tbl,.396,.97,-.29);
 form(jug,0xa25731,[[0,.085,.085],[.14,.161,.161],[.23,.16,.16],[.32,.073,.073],[.44,.069,.069],[.46,.096,.096]]);
 hoop(jug,0x7d3925,.135,.278,0,.081,.017,1.4);
 rod(jug,0x1f1b16,0,.464,0,.078,.006);
 for(let z of [-.95,.99]){
  rod(tbl,0xab672c,-.39,1.074,z,.071,.21,.091);
  rod(tbl,0x4b180d,-.39,1.18,z,.079,.009)
 }
 lamp(tbl,.32,1.18,.93,1.34);
 interact(tbl,-.65,0,house?1.06:1.64,'Share a meal',content.meal);
 const ch=group(g,0,.06,-B+.74);
 box(ch,tim(0x99512c),0,.34,0,1.58,.63,.88);
 const lid=group(root,0,.735,-B+.302);
 box(lid,tim(0xb27540),0,.097,.438,1.6,.2,.91);
 for(let y of [.074,.587])box(ch,iron,0,y,0,1.63,.085,.922);
 for(let s of [-1,1]){
  box(ch,iron,.599*s,.32,0,.13,.63,.922);
  box(lid,iron,.599*s,.104,.438,.13,.23,.935);
  for(let y of [.142,.525])ball(ch,gold,.599*s,y,.467,.029);
  ball(lid,gold,.599*s,.128,.909,.036)
 }
 box(lid,brass,0,.003,.917,.194,.265,.045);ball(lid,0x26160d,0,0,.95,.034);
 box(ch,0x3e2318,0,.665,0,1.43,.04,.81);
 for(let i=0;i<64;i++)rod(ch,pick([gold,0xffd24b,0xefaf43]),rand(-.66,.66),rand(.69,.748),rand(-.33,.33),.064,.022,.064,10);
 const compass=group(ch,.344,.771,.04,-.41);
 rod(compass,brass,0,0,0,.144,.048,.144,20);
 rod(compass,teal,0,.027,0,.119,.024,.119,20);
 for(let j=0;j<4;j++)box(compass,gold,0,.041,0,.011,.008,j%2?.164:.212).rotation.y=j*PI/4;
 ball(compass,ivory,0,.048,0,.026,.008,.026);
 solid(ch,0,0,1.62,.92,.89,false);shadow(ch,0,0,2.68,1.82,.81,.005);
 openChest=lid;interact(ch,0,.47,1.7,()=>lid.userData.open?'Close chest':'Open chest',chestAction);
 pack(lid);
}

function playerHouse(g,plot,s){
 const {x,z,a,w,d,name}=plot;
 const root=g.userData.kit.house(x,z,a*PI/180,w,d,'home',name,0xf2deb3,null,3.53,true);
 const shell=shelters.at(-1);
 home={root,A:w,B:d,shell,site:s};
 // Reserve the entire plot for the player, including the front threshold.
 home.door=thresholds.at(-1);
 home.door.privateHome=true;
 (s.obstacles??=[]).push(shell);
 hearthRoom(root,false);
 const inside=group(root),first=spots.length;
 furnishPlayerRoom(root,inside,w,d,true);
 for(const spot of spots.slice(first))spot.privateHome=true;
 for(const side of [-1,1]){
  const banner=group(root,side*(w-.58),2.13,d+.55);
  box(banner,cloth(teal),0,0,0,.62,1.67,.04);
  shaped(banner,plane,starMat(),0,0,.04,.57,.99,1);
 }
 shaped(inside,plane,starMat(),0,1.99,-d+.21,1.22,1.85,1);
 lamp(inside,0,2.77,.14,1.58);
 beam(inside,iron,[0,3.02,.14],[0,3.48,.14],.018);
 pack(inside);
}

function pathMask(x,z){
 const r=hypot(x,z),a=atan2(x,z);
 const trail=min(abs(x+.57*sin(z*.58)),abs(x*.79+z*.63),abs(x*.8-z*.6),abs(z-.31*x),abs(x*.74-z*.67-3.1));
 const wobble=.76*noise(x*1.5,z*1.5)+.55*noise(x*.79,z*.79)+.27*noise(x*4.2,z*4.2);
 return smooth(-1.13,.77,min(r-5.3+.68*sin(a*7),trail-1.11+max(0,r-14)*.53)+wobble)
}
function mountains(){
 const n=440,m=24,layers=settings.atmosphere==='alpine'?2:0;
 // Only the two high peaks and their front slopes rise above the woods.
 // Keep the original three random samples per grid point, including omitted
 // rows, so decorative changes never move the next settlement or tree.
 for(let layer=0;layer<layers;layer++){
  const pos=[],idx=[],col=[],scale=layer?1.38:1.16;
  for(let j=0;j<=15;j++)for(let i=0;i<=n;i++){
   const k=j*(n+1)+i,a=TAU*i/n,v=j/m,x=sin(a),z=-cos(a),q=layer*71;
   const dr=noise(x*12+q,z*12+q),big=noise(x*5+q,z*5+q);
   const h=(layer?22:32)+12*big+8*dr+noise(x*47,z*47)*2.8;
   const r=(layer?130:153)+.65*((v-.5)*57+7*dr+5*noise(x*32+v*5,z*32+v*4)+rand(-1,1));
   const y=-6+h*.83*pow(1-abs(2*v-1),1.25)+rand(-1.45,1.45);
   pos.push(x*r,y,z*r);
   const low=C(layer?0x466287:0x627d9f),crags=C(0x9ca9b9);
   low.lerp(crags,clamp((y-6)/38,0,.62)).lerp(C(0xfffcfa),smooth(15,21,y+dr*4+rand(-5,5)+noise(x*55,z*55)*4+layer*2));
   col.push(low.r,low.g,low.b);
   if(i&&j)idx.push(k-n-2,k-n-1,k,k-n-2,k,k-1)
  }
  for(let k=3*(m-15)*(n+1);k>0;k--)rand();
  const gm=geo(pos,idx,null,col).toNonIndexed();gm.computeVertexNormals();
  const mt=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});
  // Aerial views can see below the distant mountain rings. Extend their
  // lowest vertices and blend those slopes into the terrain haze.
  const aerial={value:0};
  mt.onBeforeCompile=s=>{
   s.uniforms.aerial=aerial;
   s.uniforms.veil=atmosphere.obscurity;
   const header='uniform float aerial; varying float ridgeHeight;\n';
   s.vertexShader=header+s.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n ridgeHeight=position.y; transformed.y-=aerial*max(0.,-position.y-2.)*20.;');
   s.fragmentShader='uniform float veil;\n'+header+s.fragmentShader.replace('#include <fog_fragment>',`
    float ridge=smoothstep(-1.,18.,ridgeHeight);
    float fog=.48+.20*smoothstep(565.,980.,length(vec2(vAirRay.x,vFogDepth)))-.12*ridge;
    fog=mix(fog,1.,max(veil,aerial*(1.-smoothstep(-2.,8.,ridgeHeight))));
    gl_FragColor.rgb*=mix(vec3(.59,.79,.94),vec3(.99,.98,1.),ridge);
    gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,fog);`);
  };
  const range=mesh(world,gm,mt,0,0,0,false);
  range.renderOrder=4;
  range.scale.set(6,6*scale,6);
  animations.push(()=>{
   range.position.copy(cam.position);
   // Lower the distant backdrop below the visible terrain on aerial passes.
   aerial.value=mode==='intro'?1:0;
   range.position.y-=aerial.value*max(0,cam.position.y*1.35);
  })
 }
 for(let k=(3-layers)*3*(m+1)*(n+1);k>0;k--)rand();
}
function trees(){
 const pines=[];
 for(let i=0;i<4;i++){
  let pos=[],colors=[],idx=[],norm=[],uv=[];
  function vertex(x,y,z,c,n){pos.push(x,y,z);colors.push(c.r,c.g,c.b);norm.push(...n)}
  const base=C([0x33654b,0x4d713e,0x42765a,0x688544][i]);
  for(let j=0;j<10;j++){
   const h=.31+j*.064+(i%2?.13*(1-j/10):0);
   const R=pow(1-h,i%2?.76:1)*rand(.22,.286),n=14;
   let start=pos.length/3,shift=rand(0,4);
   for(let k=0;k<=n;k++){
    const a=TAU*k/n+shift,r=R*(k%2?rand(.62,.85):rand(.93,1.2)),y=h+(k%2?.054:rand(-.006,.032));
    for(let s=0;s<3;s++){
     const rr=r*[1,.61,.018][s],t=a+s*.13,c=base.clone().multiplyScalar([1.16,1.18,.71][s]*rand(.78,1.26)*(.76+.64*h));
     vertex(rr*sin(t),mix(y,min(1,h+.25),[0,.43,1][s]),rr*cos(t),c,[.85*sin(t),.51,.85*cos(t)]);
     uv.push(k%2,s/2);
     const l=start+k*3+s;
     if(s&&k)idx.push(l-4,l-1,l,l-4,l,l-3)
    }
   }
  }
  pines.push(geo(pos,idx,uv,colors,norm));
 }
 plantValley(pines)
}
function oakTree(x,z,scale){
 const g=group(campRoot,x,elevation(...campPoint([x,z])),z);g.scale.setScalar(scale);
 const bark=[0x865d40,"bark"],palette=pick([[0x649137,0x889f37,0x97a937,0xb9bd43],[0x457336,0x627f34,0x76943b,0x94a637],[0x9e5e1a,0xc28324,0xd39829,0xf5c03a]]);
 beam(g,bark,[0,-.2,0],[.1,4,0],.39,.18);
 for(let i=0;i<6;i++)beam(g,bark,[0,.72,0],[cos(i)*1.13,-.08,sin(i)*1.13],.2,.06);
 for(let j=0;j<10;j++){
  const a=j*2.39,h=rand(3.9,5.6)+(j>6?1.6:0),r=rand(1.7,3.8)*(j>6?.44:1),dx=cos(a)*r,dz=sin(a)*r;
  let m=[dx*.58,h-1.6,dz*.58];beam(g,bark,[.04,h*.47,0],m,.152,.113);
  beam(g,bark,m,[dx,h,dz],.126,.04);
  for(let l=0;l<8;l++){
   let px=dx+rand(-1.14,1.14),y=h+rand(-.16,1.1),pz=dz+rand(-1,1),rad=rand(.79,1.56);
   const c=[palette[l%4],"leaves"];ball(g,c,px,y,pz,rad,rad*.81,rad,rough);
   for(let leaf=0;leaf<(hypot(x,z)<20?7:0);leaf++){
    const th=leaf*2.39+l,py=sin(leaf*4.31+j)*.6,
     u=px+rad*1.04*cos(th),v=pz+rad*.97*sin(th);
    const twig=ball(g,[palette[(leaf+l)%4],"leaves"],u,y+py,v,.2,.11,.24,smallLeaf,false);
    twig.rotation.z=.51*cos(th)
   }
   for(let u=0;u<5;u++){
    const a=rand(0,TAU);ball(g,c,px+rad*.89*cos(a),y+rand(-.47,.56),pz+rad*.89*sin(a),.44,.32,.49,rough,false)
   }
  }
 }
 shadow(g,0,0,3.6,3.6,.6);pack(g);
 solid(g,0,0,.73*scale,.73*scale,5)
}
function landscape(horizon){
 mountains();if(horizon)horizon();trees();
 if(!campOrigin)return;
 for(let [x,z,s] of [[-18.6,-9.6,1.15],[19,-5,1.08],[-12,11,1.23],[14,10,1.26],[4,19,1.39],[-10,-18,.92],[16,-15,.99],[-19,5,1.55],[-23,-15,1.39],[-23,13,1.5],[21,12,1.7],[17,18,1.2],[-12,22,1.15]])oakTree(x,z,s);
 }
function meadow(){
 const hasFloor=(x,z)=>campFloors.some(b=>within(b,x,z,.3));
 const pos=[],idx=[],col=[],norm=[],plants=group(campRoot);
 function blade(x,z,w,h,ang,bend,c){
  const k=pos.length/3,dx=cos(ang)*w, dz=sin(ang)*w,tx=-sin(ang)*bend,tz=cos(ang)*bend,y=elevation(x+campOrigin.x,z+campOrigin.z);
  pos.push(x-dx,y-.012,z-dz,x+dx,y-.012,z+dz,x+tx,y+h,z+tz);
  idx.push(k,k+1,k+2);
  for(let f of [.37,.45,1.31]){
   col.push(c.r*f,c.g*f,c.b*f);norm.push(-.26*sin(ang),.93,.26*cos(ang))
  }
 }
 for(let i=0;i<29800;i++){
  const x=rand(-23,23),z=rand(-23,23),m=pathMask(x,z),r=hypot(x,z);
  if(r>15&&content.terrain.roadDistance(x+campOrigin.x,z+campOrigin.z)<2.1||hasFloor(x,z)||r>25||r<2.8||m<rand(.125,.92)||solids.some(o=>within(o,x+campOrigin.x,z+campOrigin.z,.14)))continue;
  const h=rand(.07,.31)*m*(.85+.43*noise(x,z)),c=C(pick([0x97ac3c,0x899635,0x708731,0xb3b641,0xbed053,0x95ac41,0x526d27]));
  for(let j=0;j<6;j++)blade(x+rand(-.13,.13),z+rand(-.13,.13),rand(.012,.028),h*rand(.55,1.35),rand(0,TAU),rand(.02,.18),c);
  if(r<17.3&&rand()<.029){
   const clr=pick([0xffdb2d,0xfffcdd,0xfff0a7,0x9278ed,0xe65424,0x7981f3]);
   for(let j=0;j<4;j++){
    let px=x+rand(-.17,.17),pz=z+rand(-.17,.17),y=h+rand(.086,.237);
    blade(px,pz,.013,y,rand(0,TAU),.01,C(0x739336));
    ball(plants,clr,px,y,pz,.052,.034,.052,rough,false);
    ball(plants,0xffbb27,px,y+.019,pz,.024,.021,.024,rough,false)
   }
  }
 }
 const m=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
 m.onBeforeCompile=s=>bendFoliage(s,'.16*clamp(position.y,0.,.35)');
 mesh(campRoot,geo(pos,idx,null,col,norm),m,0,0,0,false);
 for(let i=0;i<1530;i++){
  let a=rand(0,TAU),r=rand(1.38,18),x=r*sin(a),z=r*cos(a),s=rand(.018,.089)*(pathMask(x,z)+.48);
  if(hasFloor(x,z)||solids.some(o=>within(o,x+campOrigin.x,z+campOrigin.z,.1)))continue;
  ball(plants,pick([0x746047,0xbb976a,0xceb08a,0xa08c6b,0x706554]),x,.005,z,s,s*.48,s*.78,rough,false).rotation.y=a
 }
 pack(plants,false);
 const seeds=[],verts=[];
 for(let i=0;i<360;i++)seeds.push([rand(-16,16),rand(.5,4),rand(-16,16),rand(0,7)]),verts.push(0,0,0);
 const points=new T.BufferGeometry();points.setAttribute('position',new T.Float32BufferAttribute(verts,3));
 const dust=new T.Points(points,new T.PointsMaterial({color:0xfff1b1,map:assets3.ao,size:.045,transparent:true,opacity:.8,depthWrite:false,blending:T.AdditiveBlending}));
 add(campRoot,dust);dust.frustumCulled=false;
 animations.push(t=>{seeds.forEach(([x,y,z,j],i)=>points.attributes.position.setXYZ(i,x+sin(t*.51+j)*1.3,y+.45*cos(t+j),z+sin(t*.6+i)));points.attributes.position.needsUpdate=true})
}

// A single coarse copy of the real relief fills gaps behind the outer row
// of streamed tiles. It owns no gameplay state, shadows or collision bounds.
function distantGround(islands=false){
 const span=tileRadius*tileWidth,divisions=tileRadius*(islands?16:settings.maxElevation?8:4),step=2*span/divisions;
 const pos=[],rgb=[],idx=[];
 for(let j=0;j<=divisions;j++)for(let i=0;i<=divisions;i++){
  const x=i*step-span,z=j*step-span;
  const y=heights[round((z+span)/cell)*stride+round((x+span)/cell)];
  const shade=groundColor(x,z,y,10).lerp(C(0x375955),settings.maxElevation?.16:.57);
  pos.push(x,y,z);rgb.push(shade.r,shade.g,shade.b);
  const a=i+j*(divisions+1);
  if(!i||!j)continue;
  const b=a-divisions-1;
  if(islands&&max(y,pos[3*(a-1)+1],pos[3*b+1],pos[3*(b-1)+1])<waterLevel)continue;
  idx.push(b-1,a-1,b,a-1,a,b);
 }
 const base=new T.MeshLambertMaterial({vertexColors:true});
 const range={value:graphics.settings.distance};
 base.onBeforeCompile=s=>{
  s.uniforms.viewLimit=range;
  if(islands){
   s.vertexShader='uniform float viewLimit;\n'+s.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    float apron=distance(cameraPosition.xz,position.xz)-viewLimit;
    transformed.y-=1.4+64.*(1.-smoothstep(-76.,-44.,apron));
   `);
   return;
  }
  s.uniforms.veil=atmosphere.obscurity;
  const layer='varying float vFoothill;\n';
  s.vertexShader=layer+'uniform float viewLimit,veil;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   float apron=distance(cameraPosition.xz,position.xz)-viewLimit;
   transformed.y-=1.4+105.*(1.-smoothstep(-89.,-44.,apron));
   vFoothill=smoothstep(-48.,55.,apron)*(1.-veil);
  `);
  s.fragmentShader=layer+s.fragmentShader.replace('#include <fog_fragment>',`
   #include <fog_fragment>
   gl_FragColor.rgb*=mix(vec3(1.),vec3(.58,.68,.72),vFoothill);
  `);
 };
 const hills=add(world,new T.Mesh(geo(pos,idx,null,rgb),base));
 hills.name=islands?'Outer islands':'Distant terrain';
 hills.renderOrder=2;
 hills.onBeforeRender=()=>{range.value=graphics.settings.distance};
}

// The distant skyline is one static, unlit batch. Only its tint and position
// change. The three overlapping ridges use a separate deterministic stream.
function distantLandscape(){
 const type=settings.atmosphere,wood=type==='pastoral',crags=type==='gothic';
 if(type==='tropical')return distantGround(true);
 if(type==='highland')return distantGround();
 const random=worldRandom('horizon'),pos=[],colors=[],indices=[];
 function vertex(a,r,y,c){
  pos.push(sin(a)*r,y,cos(a)*r);colors.push(c.r,c.g,c.b);
  return pos.length/3-1;
 }
 function strip(r,profile,base,top,trees){
  const n=600,step=TAU/n;
  let prev;
  for(let i=0;i<=n;i++){
   const angle=i*step,y=profile(angle);
   const shade=top.clone().lerp(base,.18+.12*sin(27*angle));
   const p=vertex(angle,r,y,shade),q=vertex(angle,r,-112,base);
   if(i)indices.push(prev,prev+1,p,prev+1,q,p);
   prev=p;
   // A few pixels per crown. Leave breaks in the tree line for open slopes.
   const cover=noise(18*sin(angle)+r,18*cos(angle));
   for(let j=0;j<trees;j++){
    const t=angle+random(0,step);
    if(cover<-.52||random()<.08)continue;
    const h=random(3,8)*(1+.37*cover),w=h*(wood?.53:.2)/r;
    const foot=profile(t)-random(.6,2.4);
    const c=top.clone().multiplyScalar(random(.81,1.15));
    const k=vertex(t-w,r,foot,c);
    if(wood){
     vertex(t-w*.74,r,foot+h*.75,c);vertex(t,r,foot+h,c);
     vertex(t+w*.83,r,foot+h*.68,c);vertex(t+w,r,foot,c);
     indices.push(k,k+1,k+2,k,k+2,k+4,k+2,k+3,k+4);
    }else{
     vertex(t,r,foot+h,c);vertex(t+w,r,foot,c);
     indices.push(k,k+1,k+2);
    }
   }
  }
 }
 const palette=wood?[0x657957,0x78896d,0x849488]:crags?[0x304c5b,0x48677c,0x627f94]:[0x366164,0x497084,0x58859c];
 for(let i=0;i<3;i++){
  const r=403+i*88,top=C(palette[i]),base=top.clone().lerp(C(0x8db3ba),.29);
  const profile=t=>{
   const rolls=sin(7*t+i*2.7+1)*10+cos(14*t+i*7)*4+sin(22*t+i*2)*2.1+sin(49*t+i*5)*.8;
   const peaks=noise(25*sin(t),25*cos(t)+i*13);
   if(crags)return 36+i*25+rolls*1.6+peaks*(10+i*8);
   if(wood)return 28+i*22+rolls*1.4+peaks*3;
   return 12+i*17+rolls*1.35+peaks*2;
  };
  strip(r,profile,base,top,wood?2:i===2?2:4);
 }
 const sky=new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true});
 sky.onBeforeCompile=s=>{
  s.uniforms.veil=atmosphere.obscurity;
  s.fragmentShader='uniform float veil;\n'+s.fragmentShader.replace('#include <fog_fragment>',
   'gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,veil);');
 };
 const ridge=add(world,new T.Mesh(geo(pos,indices,null,colors),sky));
 ridge.name='Wooded foothills';
 ridge.renderOrder=3;
 const night=C(crags?0x3f536b:0x475975),golden=C(0xffc187),sunlit=C(0xffffff);
 animations.push(()=>{
  // The near slopes move with the viewer. Retain slight parallax against the
  // remote mountains, and let elevated cameras look down into the valley.
  ridge.position.set(cam.position.x*.94,waterLevel+.24*max(0,cam.position.y),cam.position.z*.94);
  sky.color.copy(night).lerp(sunlit,climate.day).lerp(golden,.63*atmosphere.sunset.value);
 });
 distantGround();
}

function standardTrade(iceMine,fireMine){
const goods={
 apple:['Orchard apple',180,4,'A crisp apple.',5,15],
 bread:['Brown loaf',450,8,'A loaf of rye and barley.',15,25],
 pie:['Honey pie',380,16,'Spiced with wild berries.',30,45],
 berry:['Bilberries',120,7,'Foraged from pine scrub. Bakers prize them.',6,18],
 cap:['Coppercap',150,9,'A woodland mushroom sought by innkeepers.',10,10],
 bloom:['Sunwort',50,8,'A golden meadow flower for the chandler.',12,0],
 reed:['Silver reed',100,10,'From the water’s edge. Used for weaving and wicks.'],
 frostleaf:['Frostleaf',60,16,'A tonic from the northern heights.',20,30],
 ore:['Iron ore',1800,18,'Keep two for the smith or sell the raw ore.'],
 frost:['Frostglass',500,42,'Blue crystal from '+iceMine+'. Used to temper steel.'],
 ember:['Emberstone',650,42,'Fiery crystal from '+fireMine+'. Used to temper steel.'],
 linen:['Dyed linen',400,13,'Innkeepers and castle stewards pay well for dyed cloth.'],
 candle:['Beeswax candle',160,6,'Innkeepers pay extra for these slow-burning tapers.'],
 bowl:['Glazed bowl',650,11,'Take this blue pottery to a fruit seller or an inn.'],
 wood:['Pine boards',1500,10,'Smiths and potters need these seasoned planks.'],
 relic:['Antique brooch',120,38,'A silver find from an old traveller’s coffer.']
};
// Specialists pay more for inputs. Sold equipment stays available to buy back.
const merchantCatalog={
 'Hall steward':[{pie:4,bread:6,candle:5},['bowl','linen','relic','wood']],
 'Fruit seller':[{apple:10,berry:4},['berry','bowl']],
 Chandler:[{candle:8},['bloom','reed','frostleaf']],
 Innkeeper:[{bread:6,pie:3,apple:6},['cap','candle','bowl','linen']],
 Smith:[{ore:2,helm:1,plate:1,sword:1,axe:1,greaves:1,arms:1},['ore','frost','ember','relic','wood']],
 'Cloth merchant':[{linen:6,leather:1},['reed','bloom','relic']],
 Baker:[{bread:8,pie:5},['apple','berry','bloom']],
 Sawyer:[{wood:6,bow:1,axe:1,spear:1},['cap','frostleaf']],
 Potter:[{bowl:5},['wood','ember','frost']],
 Greengrocer:[{apple:8,cap:5,bloom:4},['berry','reed','frostleaf']]
};
const services={
 'Cloth merchant':{name:'Trail satchel',price:85,detail:'Adds 6 slots and 12 kg of capacity',done:()=>carryLimit>40000,
  apply(){backpack.push(...Array(6).fill(null));carryLimit+=12000}},
 Smith:{name:'Temper sword',price:70,detail:'Arming sword +8 damage · 2 iron ore, 1 Frostglass, 1 Emberstone',
  done:()=>items.sword.power>24,
  missing:()=>!quantity('sword')||counts.ore<2||!counts.frost||!counts.ember,
  apply(){removePacked('ore',2);removePacked('frost');removePacked('ember');items.sword.power+=8;items.sword.name='Tempered sword';items.sword.value+=70;syncGear()}}
};
// Out-of-town crafts fetch a profit. Buyers consume these supplies.
const freight=new Set(['bowl','wood','candle','linen']);

return {goods,merchantCatalog,services,freight};
}

// Assign beds, relief guards, shared meals and household routines to local plots.
function assignHouseholds({campArea,homes={},families=[],watch=area=>area,mattress=()=>false,
 innName=()=>null,foodStops=()=>[]}){
 const byName=name=>shelters.find(b=>b.name===name);
 const occupied=[],places=[],lunch=[],guards=new Map();
 for(const a of npcs.filter(n=>n.role)){
  const {area,base}=a;
  a.walkSpeed=a.speed;
  if(a.role==='guard'){
   const key=watch(area,a,base);
   const partner=guards.get(key);
   a.post=base;
   if(partner){a.relief=partner;partner.relief=a;guards.delete(key)}
   else guards.set(key,a);
   continue;
  }
  const peers=npcs.filter(n=>n.area===area&&n.role!=='guard');
  a.slot=peers.indexOf(a);
  a.kin=families.find(pair=>pair.includes(a.name))?.find(name=>name!==a.name);
  const house=byName(a.homeName||homes[a.name])||shelters.find(b=>within(b,...base));
  a.house=house?.name;
  a.bearing=house?atan2(house.s,house.c):a.angle;
  if(mattress(area)&&house){
   // Walk to the aisle, then lay the rig on the mattress beside it.
   a.bed=choosePlace(a,[-1.88,.5].map(z=>insidePlot(house,1.24,z)),occupied,true);
   a.mattress=!!a.bed;
  }else if(area.keep){
   const rooms=[];
   for(const z of [-8,-5,-2,0])for(const u of [18,13,6,3])for(const k of [-1,1])rooms.push(area.keep.estatePoint(k*u,z));
   a.bed=choosePlace(a,rooms,occupied,true);a.bearing=area.angle;
  }else if(house){
   const spots=roomPlaces(house).filter(([x,z])=>!streets(area).walls.some(o=>
    segmentHits(o,x-.72*house.s,z-.72*house.c,x+.72*house.s,z+.72*house.c,.27)));
   a.bed=choosePlace(a,spots,occupied,true);
  }
  a.bed??=base;
  if(a.role==='camp')a.bearing=a.angle;
  const inn=area.layout?byName(area.layout.lots.find(p=>p.use==='inn')?.name):byName(innName(area));
  if(inn){
   // Three groups of guests rotate through each inn, keeping its aisle passable.
   const group=a.slot%3;
   const reserved=places[group]??=npcs.filter(n=>n.job==='Innkeeper').map(n=>n.base);
   if(a.job==='Innkeeper')a.supper=base;
   else a.supper=choosePlace(a,roomPlaces(inn).filter(pt=>hypot(pt[0]-inn.x,pt[1]-inn.z)>.79),reserved);
  }
  const seats=publicSeats.filter(b=>hypot(b.at[0]-area.x,b.at[1]-area.z)<area.r&&
   !b.owner&&!content.places.shelterAt({x:b.at[0],z:b.at[1]}));
  if(seats.length>(area===campArea?1:0)&&a.role!=='shopkeeper'){
   a.seat=seats.find(b=>choosePlace(a,[b.at],lunch));
   if(a.seat)a.seat.owner=a;
  }
  const food=foodStops(area);
  a.lunch=a.seat?.at||choosePlace(a,food,lunch)||a.supper||a.bed;
  if(area===campArea&&!a.seat)a.lunch=a.patrol[0];
  if(a.role!=='camp'&&!a.mattress){
   const roll=group(a.body);
   box(roll,cloth(a.job==='Noble'?0x812d32:0x71503b),0,.072,0,.84,.113,2.01);
   box(roll,cloth(ivory),0,.16,-.71,.69,.1,.38);pack(roll);
   roll.visible=false;a.roll=roll;
  }
 }
}

function wardrobeTextures(){
 const saved=seed;seed=8149;
 assets3.wardrobe=texture(1024,512,(c,w,h)=>{
  const raw=c.createImageData(w,h),p=raw.data;
  for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k+=4){
   const slot=floor(x/256)+4*floor(y/256),u=x%256,v=y%256;
   const fleck=rand(-1,1),grain=noise(x*.19,y*.21);
   let value=255;
   if(slot===1)value=246+6*grain+6*fleck; // skin
   if(slot===2)value=230+14*fleck+18*grain+13*noise(x/26,y/22)-22*abs(sin(v*.065+.7*sin(u*.07))); // hide
   if(slot===3)value=214+27*noise(x*.48+sin(v*.036),y*.026)+20*fleck+19*sin(x*.32+v*.049); // hair
   if(slot===4||slot===5){
    const seam=min(v,255-v);
    value=224+12*fleck+8*sin(x*2)+9*sin(y*2)+13*sin(x*.22+.5*sin(v*.05));
    if(slot===5&&seam<24)value=seam<4||abs(seam-21)<2||abs(seam-12-6*sin(x*PI/16))<2?251:147;
   }
   if(slot===6)value=231+14*fleck+17*noise(x*.4+.8*sin(y*.12),y*.09); // fur
   if(slot===7)value=230+11*fleck+20*grain+10*noise(x*.07,y*.04); // bone
   p[k]=p[k+1]=p[k+2]=value;p[k+3]=255;
  }
  c.putImageData(raw,0,0);
  for(let i=0;i<120;i++){
   c.strokeStyle=i%2?'#4b30243d':'#fff7e680';
   c.beginPath();const x=rand(520,742),y=rand(9,240);
   c.moveTo(x,y);c.lineTo(x+rand(2,18),y+rand(-6,6));c.stroke();
  }
 },false);
 // Brushed steel and a woven, double-stitched border on the player's cloak.
 const steel=assets3.metal.image.getContext('2d');
 for(let i=0;i<350;i++){
  steel.fillStyle=i%2?'#584e4619':'#ffffff65';steel.fillRect(rand(0,32),rand(0,32),rand(2,13),.44);
 }
 const cape=assets3.star.image.getContext('2d');
 for(let x=0;x<512;x+=3){
  cape.fillStyle='#ffedcd12';cape.fillRect(x,0,1,768);
 }
 cape.strokeStyle='#ffde8d';cape.setLineDash([6,5]);cape.lineWidth=2;cape.strokeRect(29,29,454,710);
 seed=saved;
}
function packFur(g){pack(g,true,()=>6)}
function portrait(name){
 let id=2166136261;
 for(const ch of name)id=Math.imul(id^ch.charCodeAt(0),16777619);
 return id>>>0;
}

function face(g,kind,skin,hair,color,id,role,name){
 const eyes=[0x4c3824,0x44615c,0x3a5164,0x664125][id%4],lip=C(skin).lerp(C(0x843d35),.67).getHex();
 const beardStyle=kind?(content.beards.get(name)||0):1;
 g.scale.set(.94+((id>>>7)%13)/100,.98+((id>>>12)%7)/100,1);
 form(g,skin,[[-.128,.054,.064,.043],[-.086,.096,.105,.019],[.005,.117,.127,.006],[.089,.116,.113],[.145,.071,.061]]);
 for(let s of [-1,1]){
  ball(g,skin,.108*s,-.013,.002,.025,.041,.023);
  const x=.047*s;
  ball(g,0x684031,x,.004,.119,.032,.014,.008);
  ball(g,0xffeee0,x,.006,.123,.022,.009,.006);
  ball(g,eyes,x,.006,.128,.009,.009,.004);
  ball(g,0x241d19,x,.006,.131,.005,.006,.002,rough);
  ball(g,0xfff4d8,x-.003,.009,.133,.002,.002,.001,rough);
  ball(g,lip,.121*s,-.013,.011,.008,.024,.01,rough);
  ball(g,skin,s*.014,-.042,.14,.012,.008,.011,rough);
  ball(g,hair,.052*s,.032,.119,.036,.009,.009).rotation.z=.113*s;

 }
 form(g,skin,[[-.05,.019,.016,.131],[-.038,.021,.022,.137],[.034,.009,.009,.122]],8);
 ball(g,lip,0,-.077,.125,.033,.005,.009);
 if(beardStyle){
  const beard=[0,.006,.035,.112][beardStyle];
  form(g,hair,[[-.14-beard,.053,.064,.06+beard*.38],[-.112,.082,.103,.025],[-.084,.092,.111,.011],[-.072,.095,.095,.011]],12);
  for(let s of [-1,1]){
   ball(g,hair,.089*s,-.066,.054,.018,.056,.046).rotation.z=-s*.32;
   ball(g,hair,.025*s,-.066,.13,.027,.01,.012).rotation.z=-s*.24
  }
 }
 if(kind===2){
  ball(g,metal(0x687078),0,.072,0,.147,.124,.153);rod(g,metal(0x545765),0,.044,0,.151,.068,.142,16);
  rod(g,brass,0,.028,0,.153,.017,.155,16);
  box(g,brass,0,-.007,.152,.022,.109,.016);
  for(let s of [-1,1])box(g,metal(0x494457),.119*s,-.056,.022,.036,.146,.11).rotation.z=-s*.13;
  ball(g,brass,0,.201,0,.029,.045,.029)
 }else if(kind===4){
  form(g,cloth(color),[[-.153,.179,.146,-.075],[0,.152,.164,-.056],[.13,.14,.147],[.204,.079,.093,-.055],[.245,.02,.025,-.104]]);
  for(let s of [-1,1])cable(g,cloth(color),[[s*.115,-.154,.095],[s*.125,.009,.099],[s*.097,.106,.129],[0,.134,.168]],.041)
 }else{
  // Keep the hero's hair separate so it can tuck under the helmet.
  if(!kind)g=g.userData.hair=group(g);
  ball(g,hair,0,.092,-.008,.132,.099,.149);
  for(let j=0;j<20;j++){
   let a=j*2.39,y=.058+.063*cos(a)+.008*sin(j*12.165),r=.103+rand(-.009,.008);
   let o=ball(g,C(hair).multiplyScalar(1.05+.28*sin(a*7)).getHex(),r*sin(a),y,.127*cos(a)-.014,.045,.099,.046,rocky);
   o.rotation.set(-.28*cos(a),a,-.34+.49*sin(a*4.2))
  }
  for(let j=0;j<11;j++){
   const a=j*2.397;
   let o=ball(g,j%3?hair:C(hair).multiplyScalar(1.46).getHex(),.086*sin(a),.139+rand(-.007,.024),.08*cos(a),.041,.053,.077,rocky);
   o.rotation.set(rand(-.24,.24),.4+a,.31)
  }
  if(!kind){
   // Locks taper down the nape, all hidden together underneath a helm.
   for(let j=-4;j<=4;j++){
    const a=PI+j*.28;
    const lock=ball(g,hair,.106*sin(a),.018,.113*cos(a)-.023,.033,.098,.039,rocky);
    lock.rotation.set(.16,a,.23*sin(j));
   }
  }
  if(kind===3&&(!role||id%3===0)){
   ball(g,hair,0,.147,-.131,.103,.115,.105);
   rod(g,brass,0,.084,0,.14,.017,.14,18)
  }
  if(kind===3&&role&&id%3===1&&role!=='farmer'&&!name.startsWith('Lord')&&!name.startsWith('Lady')){
   rod(g,cloth(color),0,.153,-.016,.158,.066,.15,18);
   ball(g,cloth(color),-.024,.205,-.033,.183,.068,.174,rocky);
   rod(g,0xbd9252,0,.139,-.016,.16,.012,.159,18);
  }
  if(kind===3&&role&&id%3===2){
   for(const side of [-1,1])for(let i=0;i<5;i++)
    ball(g,hair,side*(.107+.009*sin(i*3)),.023-i*.043,-.043,.038,.058,.052,rocky);
  }
  if(kind===1){
   rod(g,cloth(color),0,.121,0,.341,.036,.305,19);
   form(g,cloth(color),[[.122,.208,.208],[.218,.182,.182],[.414,.108,.107,0,.043],[.548,.067,.067,-.043,.104],[.592,.004,.004,-.11,.191]]);
   rod(g,brass,0,.198,0,.198,.038,.187)
  }
 }
}
// The same clothing can be dry inside an inn and soaked in the street.
// Keep one uniform per wearer, and reuse each batched finish on all their joints.
function dressForWeather(body,rig,player,id,hem,waist){
 const rain={value:0},layers=new Map(),edges=[];
 const cloth=rig.cloth={rain,cross:0,tail:0,flutter:0,tuck:0};
 function dress(g){
  g.traverse(o=>{
   if(!o.isMesh)return;
   const source=o.material,atlas=source.map===assets3.wardrobe;
   if(!atlas&&!['linen','hide'].includes(source.userData.finish))return;
   if(!layers.has(source)){
    const m=source.clone();
    if(atlas)m.onBeforeCompile=shader=>{
     // Only wool, patterned cloth and leather on the wardrobe sheet take water.
     shader.uniforms.coatWet=rain;
     shader.fragmentShader='uniform float coatWet;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`#include <map_fragment>
       vec2 slot=floor(vMapUv*vec2(4.,2.));
       float soak=coatWet*(slot.y<.5 && slot.x<2. ? 1. : slot.y>.5 && slot.x==2. ? .62 : 0.);
       diffuseColor.rgb*=1.-.4*soak;`)
      .replace('#include <specularmap_fragment>','#include <specularmap_fragment>\n specularStrength+=2.5*soak;');
    };
    layers.set(source,m);
   }
   o.material=layers.get(source);
  });
 }
 rig.dress=dress;dress(body);
 const cloak=rig.cape?.material;
 const dye=cloak?.color.clone();
 // Record the loose strip below the belt, including its stitched trim.
 for(const mesh of hem.children){
  if(!mesh.isMesh)continue;
  const attr=mesh.geometry.attributes.position,strip=[];
  for(let i=0;i<attr.count;i++){
   const y=attr.getY(i);
   if(y>=waist)continue;
   strip.push(i,attr.getX(i),y,attr.getZ(i),min(.7,waist-y));
  }
  if(strip.length){
   attr.setUsage(T.DynamicDrawUsage);
   edges.push({attr,strip});
  }
 }
 let checkRoof=0,inside=false;
 return function(t,dt,pace,step,turn){
  if(player)inside=climate.underCover;
  else if((checkRoof-=dt)<=0){
   checkRoof=.38+id%13*.015;
   inside=!!content.places.shelterAt(body.position);
  }
  // Soak quickly in a downpour, then dry gradually after reaching cover.
  const goal=player&&swimming?1:inside?0:climate.rain;
  const wet=rain.value=mix(rain.value,goal,1-exp(-dt*(goal>rain.value?.73:.061)));
  if(cloak)cloak.color.copy(dye).multiplyScalar(1-.42*wet);
  for(const [source,layer] of layers)if(layer.isMeshStandardMaterial){
   layer.color.copy(source.color).multiplyScalar(1-.37*wet);
   layer.roughness=source.roughness*(1-.46*wet);
  }
  const p=body.position,a=body.rotation.y,wind=climate.wind,still=reducedMotion.matches;
  const gust=inside||still?0:gustStrength.value*(1-.53*wet);
  const breeze=gust*(.78+.29*sin(wind*1.6+p.x*.31+p.z*.14));
  // Wind travels along world +X. A soaked hem hangs lower and flaps less.
  cloth.cross=.147*breeze*cos(a)+.082*turn;
  cloth.tail=clamp(-.098*breeze*sin(a),-.065,.21);
  cloth.flutter=.034*gust;
  cloth.tuck=0;
  const shift=cloth.cross*.61+cloth.flutter*sin(wind*2.7+id)+.044*pace*sin(step);
  for(const {attr,strip} of edges){
   for(let j=0;j<strip.length;j+=5){
    const x=strip[j+1],y=strip[j+2],z=strip[j+3],drop=strip[j+4];
    attr.setXYZ(strip[j],x+drop*shift,y+drop*.065*abs(shift),
     z+drop*(pace*(.57*z+1.37*x*cos(step))-cloth.tail));
   }
   attr.needsUpdate=true;
  }
 };
}
// Solve the two rigid links to the ankle. Preserve the boot pitch separately
// so that bending the knee does not tip the boot through the ground.
function placeBoot(a,y,z,side,pitch,w=1){
 const A=-a.shin.position.y,B=-a.foot.position.y;
 const knee=Math.acos(clamp((y*y+z*z+side*side-A*A-B*B)/(2*A*B),-.999,.999));
 const hip=-atan2(z,y)-atan2(B*sin(knee),A+B*cos(knee));
 a.thigh.rotation.set(mix(a.thigh.rotation.x,hip,w),0,mix(a.thigh.rotation.z,side/(A+B),w));
 a.shin.rotation.set(mix(a.shin.rotation.x,knee,w),0,0,'XYZ');
 a.foot.rotation.set(mix(a.foot.rotation.x,pitch-knee-hip,w),0,0);
}
function groundBoot(a,height,shift=0){
 const side=a.side-shift;
 placeBoot(a,height-.009-a.targetY,a.targetZ,side,a.pitch);
 if(abs(side)>.05){
  // Counter the outward roll of the thigh on wide steps so the sole
  // stays flat on the sampled tread instead of riding its outside edge.
  a.foot.quaternion.multiplyQuaternions(a.thigh.quaternion,a.shin.quaternion).invert();
  a.foot.rotateX(a.pitch);
 }
}
// Both the jointed traveller and the skinned market figures use a pelvis
// pivot. Distances are local metres, +Z forward. Travel owns the world root.
function humanMotion(body,rig,player,id,hem,waist,ankle=.1){
 const {base,chest,head,parts}=rig;
 const weather=dressForWeather(body,rig,player,id,hem,waist);
 const stance=parts[1].thigh.position.x,A=-parts[0].shin.position.y,B=-parts[0].foot.position.y;
 const height=A+B+ankle+.009;
 const motion=rig.motion={step:.47*PI,pace:0,run:0,turn:0,brace:0};
 let bearing=body.rotation.y,pivot=0,grade=null;
 const offset=id%113*.31;
 function sample(x,z){
  const p=body.position,c=cos(bearing),s=sin(bearing);
  const h=walkingHeight(p.x+c*x+s*z,p.z-s*x+c*z,p.y)-p.y;
  return abs(h)<.46?h:0; // Do not reach down through a balcony.
 }
 function pose(t,dt,distance,speed){
  const action=player&&maneuver,ground=!action&&player&&!jumping&&!swimming&&!mount&&!aboard&&!resting&&hero?.body===body;
  const target=action?0:clamp(speed/1.49,0,1),k=1-exp(-dt*13);
  const running=clamp((speed-2.57)/2.34,0,1);
  // Match the distance-based footfalls even as the stride length changes.
  if(!action)motion.step=(motion.step+distance*TAU/(1.59+.72*running))%TAU;
  const step=motion.step,pace=motion.pace=mix(motion.pace,target,k);
  const run=motion.run=mix(motion.run,action?0:running,k);
  const delta=body.rotation.y-bearing;
  bearing=body.rotation.y;
  const yawDelta=atan2(sin(delta),cos(delta));
  const turn=motion.turn=mix(motion.turn,dt&&!action?clamp(yawDelta/(dt*5),-1,1):0,k);
  pivot+=abs(yawDelta)*2.8;
  const idle=1-pace,clock=t+offset,breath=sin(clock*2.08+.39*sin(clock*.81));
  const glance=(clock%(6.8+id%5))*.91;
  const look=idle*smooth(.25,.68,glance)*(1-smooth(1.35,2.1,glance))*sin(clock*.39);
  const shift=idle*(.024*sin(clock*.81)+.022*look)+pace*mix(.024,.014,run)*sin(step);
  const lift=pace*run;
  // Bias the running stride uphill. Centre the planted part of the stride
  // under the hips so the reaching boot needn't pull the torso down.
  if(ground&&lift>.001){
   const incline=clamp(sample(0,.5)-sample(0,-.5),-.34,.34);
   grade=mix(grade??incline,incline,k);
  }else grade=null;
  const footLead=lift*(.65*(grade??0)-.046);
  // In combat the torso can face one way while the feet travel another.
  // Keep the side step short enough that the boots never cross.
  const brace=motion.brace=ground?mix(motion.brace,motion.dueling?1:0,k):0;
  const angle=brace&&groundVelocity.lengthSq()>.001?atan2(groundVelocity.x,groundVelocity.z)-bearing:0;
  const forward=mix(1,cos(angle),brace),sideways=sin(angle)*brace;
  base.position.set(shift,0,0);
  base.rotation.set(0,0,0);
  chest.rotation.set(.029+.008*breath+.055*pace+.133*lift,
   mix(.12,.078,run)*pace*cos(step-.1)+.14*turn+.086*look,-shift*.85-turn*(.047+.12*pace));
  head.rotation.set(-.018+.016*sin(clock*1.03)-chest.rotation.x*.52+.061*look,
   .066*idle*sin(clock*.87)+.33*look+.21*turn-chest.rotation.y*.66,-chest.rotation.z*.67);
  let ceiling=Infinity,level=0,support=0;
  for(const a of parts){
   const {s,thigh,upper,lower}=a;
   const phase=(step/TAU+(s<0?.5:0))%1;
   const stanceTime=.49-.172*run,u=clamp((phase-stanceTime)/(1-stanceTime),0,1);
   const swing=sin(PI*u),weight=1-swing;
   // The loaded boot travels backwards at ground speed. Ease through
   // toe-off into a high heel recovery, then reach for the next landing.
   const reach=stanceTime*(1.59+.72*run);
   const stride=phase<stanceTime?.5-phase/stanceTime:
    smooth(0,1,u)-.5-.16*sin(TAU*u);
   const pivotStep=idle*abs(turn)*max(0,s*sin(pivot));
   const z=a.targetZ=pace*reach*stride*forward+footLead+.035*s*idle-.085*turn*s+.112*s*brace;
   const x=.083*s*brace+.44*pace*reach*stride*sideways;
   const side=a.side=x-shift;
   const heel=ground?sample(s*stance+x,z-.045):0,toe=ground?sample(s*stance+x,z+.15):0;
   const tread=abs(heel-toe)>.12;
   const floorY=tread?max(heel,toe):mix(heel,toe,.045/.195);
   const slope=tread?0:-atan2(toe-heel,.195);
   const pitch=a.pitch=slope*weight+pace*forward*(.41*smooth(.64,1,phase/stanceTime)*(1-smooth(.06,.68,u))+
    swing*(.34+.48*run)*cos(PI*u)-.13*cos(phase*TAU));
   // The tangent of the sole changes the ankle height over a slope.
   const toeOff=sin(pitch-slope*weight);
   const clearance=ankle/cos(slope)+max(.173*toeOff,-.065*toeOff);
   const rise=swing*pace*(.111+.197*run)*(.97+.33*cos(PI*u));
   a.targetY=floorY+clearance+rise+.064*pivotStep;
   level+=weight*floorY;support+=weight;
   ceiling=min(ceiling,a.targetY+.009+sqrt(max(.01,(A+B-.001)**2-z*z-side*side)));
   thigh.position.x=s*stance;
   upper.rotation.set(.13+(s*cos(step-.16)*(.4+.27*run)+.16*run)*pace+.08*s*turn,
    0,s*(.133+.023*breath+.087*lift+.06*abs(turn)));
   lower.rotation.set(-.264-.139*pace-.678*lift+.048*cos(clock*2.37+s)-.096*s*sin(step)*pace,0,0);
  }
  // Keep the low point near foot contact. At speed the body follows the
  // continuous walking surface while each boot still finds its own tread.
  const bob=mix(-.045-.035*cos(2*step),-.058-.013*cos(2*step-.75),run);
  base.position.y=min(ceiling,height-.009+(1-lift)*level/support+.005*breath+pace*bob);
  for(const a of parts)groundBoot(a,base.position.y);
  weather(t,dt,pace,step,turn);
  if(!player)return;
  if(rig.cape)rig.cape.visible=!resting;
  rig.sh.visible=!resting&&!mount&&!swimming&&!jumping&&!action;
  if(action)traversalPose(rig,action);
  else if(resting||mount||swimming||jumping)travelPose(rig,t);
 }
 return pose;
}
function travelPose(rig,t){
 if(mount)return horsebackPose(rig,t);
 const {base,chest,head,parts,motion}=rig;
 const sleep=resting?.sleeping;
 base.position.x=0;
 if(resting){
  motion.pace=0;
  base.position.y=sleep?.194:.654;
  base.rotation.x=sleep?-PI/2:0;
  chest.rotation.set(sleep?.025:.095+.013*sin(t*2),0,0);
  head.rotation.set(sleep?.17:-.05,sleep?.18:.14*sin(t*.71),0);
 }else if(swimming){
  base.position.y=1.19;base.rotation.x=1.07;head.rotation.x=-.89;
 }
 for(const a of parts){
  a.thigh.rotation.z=0;
  if(resting){
   a.thigh.rotation.x=sleep?-.045:-1.38;
   a.shin.rotation.x=sleep?.085:1.43;
   a.foot.rotation.x=sleep?.32:-.05;
   a.upper.rotation.z=a.s*(sleep?.13:.18);
   a.upper.rotation.x=sleep?0:-.34;
   a.lower.rotation.x=sleep?-.1:-.83;
  }else if(swimming){
   a.upper.rotation.x=-1.42+a.s*1.52*sin(t*4.7);
   a.upper.rotation.z=a.s*.74;
   a.thigh.rotation.x=.24*a.s*sin(t*7);
   a.shin.rotation.x=.21+.16*a.s*cos(t*7);a.foot.rotation.x=.55;
  }else{
   const takeoff=clamp(verticalSpeed/5.7,-1,1);
   a.thigh.rotation.x=-.49+a.s*.32-.22*takeoff;
   a.shin.rotation.x=.78+.27*takeoff;a.foot.rotation.x=.13;
   a.upper.rotation.z=(.64+.23*takeoff)*a.s;
  }
 }
}
// Blend into the existing stride at either end. The controller supplies
// the vault arc and ladder path, leaving only joint angles and weight here.
function traversalPose({base,chest,head,parts,cloth},action){
 const {kind,progress:p}=action;
 const ladder=kind==='climb',roll=kind==='roll',vault=kind==='vault';
 const edge=ladder?.12:roll?.22:.29;
 const w=smooth(0,edge,p)*(1-smooth(1-edge,1,p));
 const blend=(v,target)=>mix(v,target,w);
 base.position.x*=1-w;
 chest.rotation.y*=1-w;head.rotation.y*=1-w;
 head.rotation.z*=1-w;
 cloth.tuck=w*(roll?1:vault?.44:ladder?.07:.31);
 if(ladder){
  const {bottom,top,rungSpacing:pitch}=action.ladder;
  const rungs=(top.y-bottom.y)/pitch;
  const q=(action.down?1-action.phase:action.phase)*rungs;
  const u=q-floor(q),lead=floor(q)%2?-1:1;
  const rail=smooth(rungs-5,rungs-3,q),palm=top.y+.94-base.parent.position.y;
  const lip=action.down?1-smooth(0,.19,p):smooth(.81,1,p);
  const stepOver=sin(PI*lip);
  base.position.y=blend(base.position.y,.805);
  base.position.x+=w*.038*lead*sin(PI*u);
  chest.rotation.x=blend(chest.rotation.x,.117);
  chest.rotation.z=blend(chest.rotation.z,.05*lead*sin(PI*u));
  head.rotation.x=blend(head.rotation.x,action.down?.29:-.36);
  for(const a of parts){
   // Opposite hand and boot remain on one rung through each transfer.
   const planted=a.s===lead,reach=2*smooth(0,1,u);
   const y=.696-pitch*((planted?1:reach)-u)-.056*stepOver;
   const z=.313-(planted?0:.098*sin(PI*u))+.27*stepOver*a.s;
   placeBoot(a,y,z,.064*a.s,0,w);
   // Above the last rung, take the side rails and push up onto the deck.
   const handY=min(palm,(4+(planted?reach:1)-u)*pitch)-(.805+a.upper.position.y+chest.position.y);
   const handZ=.398-(planted?.079*sin(PI*u):0);
   const elbow=-2*Math.acos(clamp(hypot(handY,handZ)/.628,0,1));
   a.upper.rotation.set(blend(a.upper.rotation.x,-atan2(handZ,-handY)-elbow/2-.117),0,blend(a.upper.rotation.z,(-.063+rail*.31)*a.s));
   a.lower.rotation.x=blend(a.lower.rotation.x,elbow);
  }
  return;
 }
 // Pull the heels back until the pelvis reaches the near edge.
 const gather=vault?1-smooth((action.entry??.35)-.05,action.exit??.57,smooth(0,1,p)):0;
 const dodge=action.kind==='dodge'&&action.angle!=null?action.angle-base.parent.rotation.y:0;
 const side=sin(dodge),forward=cos(dodge);
 if(roll){
  // Rotate about the centre of the tucked body. The pelvis rises over
  // the shoulders, then drops under the pack as the feet come through.
  const a=TAU*smooth(.085,.91,p);
  base.rotation.x=a;
  base.position.z=-w*(.26*cos(a)+.12*sin(a));
  chest.rotation.x=blend(chest.rotation.x,1.22);
  chest.rotation.z=blend(chest.rotation.z,-.16);
  head.rotation.x=blend(head.rotation.x,.78);
 }else{
  base.position.y=blend(base.position.y,vault?.61+.115*gather:.675+.041*sin(PI*p));
  base.position.z=-.25*gather*w;
  chest.rotation.x=blend(chest.rotation.x,vault?.66:.37+.14*forward);
  chest.rotation.z=blend(chest.rotation.z,vault?-.38:-.14*forward-.38*side);
  head.rotation.x=blend(head.rotation.x,-.32);
 }
 for(const a of parts){
  const s=a.s,lead=s*(abs(side)>.45?side:forward)>0,phase=cos(PI*p)*s;
  if(roll||vault){
   const hip=roll?-2.28+.09*s:mix(-1.67+.55*phase-.21*s,-.62-.14*s,gather);
   const knee=roll?2.36:mix(1.64+.29*phase,1.82+.24*s,gather);
   a.thigh.rotation.set(blend(a.thigh.rotation.x,hip),0,s*w*(vault?.45:.15));
   a.shin.rotation.x=blend(a.shin.rotation.x,knee);
   a.foot.rotation.x=blend(a.foot.rotation.x,roll?.5:.13-.37*gather);
  }else{
   const z=(.14+.302*abs(forward))*s+.136*cos(PI*p)*forward;
   placeBoot(a,base.position.y-(lead?.11:.19),z,(.082+.241*abs(side))*s,lead?0:.53,w);
  }
  const arm=roll?-1.18+.24*s:vault?lead?-.34-.93*cos(PI*p):-1.08:lead?.81:-.94;
  a.upper.rotation.set(blend(a.upper.rotation.x,arm),0,blend(a.upper.rotation.z,s*(roll?.15:.37)));
  a.lower.rotation.x=blend(a.lower.rotation.x,roll?-1.56:vault&&lead?-.15:-.88);
 }
 if(!vault)braceBody(base,parts,roll);
}
// A shoulder roll transfers weight from hands to hood, pack, then boots.
// Use the actual worn silhouette for that brief contact. Ignore skinned
// sleeves (their CPU vertices are in the bind pose) and the flexible cloak.
function braceBody(base,parts,roll){
 base.updateWorldMatrix(true,true);
 let low=Infinity;
 function contact(joint,y,z,r){
  const m=joint.matrixWorld.elements;
  low=min(low,m[13]+m[5]*y+m[9]*z-r);
 }
 for(const a of parts){
  contact(a.foot,-.095,-.07,0);contact(a.foot,-.095,.182,0);
  contact(a.lower,-.324,.02,.078);
 }
 if(roll)base.traverseVisible(o=>{
  if(!o.isMesh||o.isSkinnedMesh||o===hero.rig.cape)return;
  const m=o.matrixWorld.elements,v=o.geometry.attributes.position.array;
  for(let i=0;i<v.length;i+=3)low=min(low,m[13]+m[1]*v[i]+m[5]*v[i+1]+m[9]*v[i+2]);
 });
 base.position.y+=base.parent.position.y-low;
}
// Press the loose cloth against the ground without moving the shoulders.
function settleCloak(cape){
 cape.updateWorldMatrix(true,false);
 const m=cape.matrixWorld.elements,v=cape.geometry.attributes.position.array;
 for(let i=0;i<v.length;i+=3){
  const gap=hero.body.position.y+.012-(m[13]+m[1]*v[i]+m[5]*v[i+1]+m[9]*v[i+2]);
  if(gap>0){v[i]+=m[1]*gap;v[i+1]+=m[5]*gap;v[i+2]+=m[9]*gap}
 }
}
function character(kind,x,z,angle,role,dyed,name="",job=""){
 const plain=role&&role!=="guard";
 const [baseColor,trim,complexion,locks,breeches]=[
  [0x0e6272,0xcd893c,0xcc8863,0x4c3021,0x372c2e],
  [0x4f386d,0xcba255,0xdd9b76,0xbeb9ac,0x372e42],
  [0x8c2f26,0xcd9651,0x9a5839,0x301c19,0x37313b],
  [0x497134,0xdea655,0xaf7450,0x692f1b,0x553735],
  [0x414055,0x9da4ac,0xd1936d,0x4b2a1e,0x27232c]
 ][kind];
 const id=portrait(name||[kind,x,z,dyed].join('/')),noble=job==='Noble';
 const skin=role?[0xdd9c76,0xb67550,0x905738,0xc2835d,0xe2ad89,0x814831][(id>>>9)%6]:complexion;
 const hair=role?[0x472517,0x9e582a,0x241d1c,0x74503a,0xb69765,0x968777][(id>>>16)%6]:locks;
 const accent=plain?[0xb88b4a,0xe3c88a,0x9ea398,0xc78642][id%4]:trim;
 const legs=plain?[0x463832,0x393948,0x5c4d39,0x303b36][(id>>>3)%4]:breeches;
 const color=dyed||baseColor,leather=plain?[0x693e26,0x473026,0x834c2c][id%3]:0x683c27;
 const edge=0x965129,glove=0x43281c,steel=kind===2?0x797e88:0x828997;
 const linen=[0xe7ca95,0xb1a78c,0xaca17a,0x9da2a0][(id>>>6)%4];
 const collar=plain&&id%2?linen:color;
 function fabricPanel(m){
  const tone=m.color.getHex();
  if(m.map===assets3.fabric)return tone===color?5:4;
  if(tone===hair)return 3;
  if(tone===skin)return 1;
  if(tone===legs)return 4;
  return [leather,edge,glove,0x3a2116,0x2d1f1b].includes(tone)?2:0;
 }
 function tailor(g){pack(g,true,fabricPanel)}
 const body=group(world,x,0,z,angle),base=group(body,0,.91,0),chest=group(base),torso=group(chest),head=group(chest,0,.777,.021),parts=[];
 if(role)body.scale.set(.91+(id%18)/100,.944+((id>>>18)%13)/100,.96+(id%10)/100);
 const gear={leather:[],plate:[],helm:[],greaves:[],arms:[],sword:[],axe:[],spear:[],bow:[]};
 function wearable(parent,id){
  if(kind)return parent;
  const g=group(parent);gear[id].push(g);return g;
 }
 const sh=shadow(body,0,0,1.23,.965,.72);
 form(torso,cloth(color),[[-.143,.261,.189],[.09,.194,.126],[.251,.204,.149],[.452,.275,.173],[.56,.243,.128],[.592,.122,.092]],20);
 if(!plain)form(wearable(chest,"leather"),leather,[[.13,.204,.146],[.246,.212,.154],[.442,.275,.181],[.506,.261,.162],[.548,.23,.139]]);
 form(torso,edge,[[.101,.209,.154],[.183,.208,.151]]);
 form(torso,0x2d1f1b,[[.057,.222,.16],[.142,.214,.153]]);
 box(torso,accent,0,.105,.163,.134,.073,.018);box(torso,leather,0,.105,.179,.094,.045,.021);
 if(!plain&&kind!==2){
 const strap=group(kind?torso:wearable(chest,'leather'),0,.324,.172);strap.rotation.z=.764;
 box(strap,0x3a2116,0,0,0,.079,.545,.031);box(strap,accent,0,.032,.015,.083,.061,.014);
 for(let i=0;i<5;i++)ball(strap,brass,0,.104+i*.03,.016,.008);
 for(const side of [-1,1])for(let i=0;i<13;i++)
  box(strap,0xcca368,side*.031,-.24+.039*i,.016,.004,.018,.003);
 }else if(plain){
  // Fitted doublets, contrasting front panels and pairs of fasteners.
  form(torso,cloth(noble?color:id%2?color:leather),[[.15,.214,.153],[.32,.236,.163],[.456,.277,.18],[.52,.251,.158]]);
  for(const k of [-1,1]){
   beam(torso,accent,[k*.052,.16,.15],[k*.062,.49,.173],.006,.006,5);
   for(let j=0;j<4;j++)ball(torso,accent,k*.036,.216+j*.076,.165+j*.005,.011,.011,.008,rough);
  }
 }
 if(kind===2||noble){
  const bib=group(torso,0,.339,.203);
  box(bib,cloth(color),0,0,0,.19,.33,.014);
  for(const k of [-1,1])box(bib,accent,k*.087,0,.009,.009,.33,.008);
  box(bib,accent,0,.021,.015,.083,.083,.011).rotation.z=PI/4;
  box(bib,cloth(color),0,.021,.023,.049,.049,.009).rotation.z=PI/4;
  if(kind===2)form(torso,metal(steel),[[.15,.218,.153],[.39,.269,.192],[.52,.258,.167]]);
 }
 rod(torso,skin,0,.61,.006,.083,.18,.082);
 for(let j=0;j<3;j++){
  const h=.533+.045*j,r=.264-.049*j;
  form(torso,cloth(collar),[[h,r,.163-.012*j],[h+.054,r+.029,.19-.017*j,-.015],[h+.092,r-.06,.135-.012*j,-.01]],22,.054).rotation.z=(j%2?1:-1)*.067
 }
 ball(torso,accent,.178,.517,.146,.049,.049,.024);
 ball(torso,0x218a87,.178,.517,.164,.025,.025,.017);
 for(let s of [-1,1]){
  const p=group(torso,.221*s,.065,.037,s*1.14);
  box(p,leather,0,0,0,.156,.17,.073);box(p,edge,0,.041,.038,.159,.079,.027);ball(p,brass,0,.025,.052,.016)
 }
 if(kind===1||kind===4||noble||plain&&role==="civilian"&&id%2){
  const end=kind===1||noble?-.567:-.3;
  // Leave room for the bent knees and the sideways travel of the hem.
  form(torso,cloth(color),[[end,.388,.292,.021],[-.189,.294,.212,.012],[.05,.212,.156]],24,.069);
  form(torso,accent,[[end+.018,.388,.293,.021],[end+.041,.386,.29,.021]],24,.07)
 }
 face(head,kind,skin,hair,color,id,role,name);
 let hat;
 if(role==='farmer'){
  // Only separate an accessory when its owner can take it off.
  if(content.removableHats?.has(name))hat=new T.Group();
  rod(hat||head,0xd4a15b,0,.16,0,.32,.045,.29,15);
  rod(hat||head,cloth(color),0,.195,0,.179,.035,.168,16);
  rod(hat||head,0xb87e39,0,.24,0,.171,.16,.098,15);
 }else if(role==='shopkeeper'){
  const apron=job==='Smith'?leather:cloth(linen);
  form(torso,apron,[[-.202,.278,.208],[-.046,.253,.194],[.098,.224,.165]],20,.026);
  box(torso,apron,0,.304,.191,.29,.37,.026);
  box(torso,apron,0,-.041,.209,.211,.116,.017);
  for(let k of [-1,1])ball(torso,brass,k*.113,.45,.21,.012,.012,.006,rough);
  box(torso,edge,0,.108,.216,.429,.047,.027);
  for(const k of [-1,1]){
   beam(torso,edge,[k*.128,.47,.21],[k*.159,.54,.106],.012,.012,5);
   box(torso,edge,k*.138,.3,.205,.01,.32,.009);
  }
 }
 if(!kind)tailor(head.userData.hair);
 tailor(torso);tailor(head);
 if(hat){tailor(hat);head.add(hat)}
 const capeMat=kind===0?starMat():mat(cloth(color)).clone(),len=[1.019,1.224,.85,.66,.923][kind];
 const cape=surface(chest,capeMat,20,19,(u,v)=>[u,.573-v*len,0]);
 if(plain)cape.visible=false;
 const cp=cape.geometry.attributes.position;
 cp.setUsage(T.DynamicDrawUsage);
 function drape(t,speed,step){
  const {cross,tail,flutter,tuck}=rig.cloth;
  const seated=!kind&&mount;
  if(seated)step=mount.motion.phase*TAU;
  const walk=reducedMotion.matches?0:speed,wind=climate.wind;
  const lean=chest.rotation.x+base.rotation.x-(seated?mount.body.rotation.x:0);
  const c=cos(lean),s=sin(lean);
  for(let j=0,k=0;j<=19;j++){
   const v=j/19,free=v*v,pleat=.23+.151*v+.037*sin(v*PI);
   const sway=free*(cross+.04*walk*sin(step-v)+flutter*sin(wind*2.7-v*3));
   for(let i=0;i<=20;i++,k++){
    const u=i/20,l=u*2-1;
    const wave=flutter*sin(5*u+wind*2.5-v*3);
    const lift=.071*l*l+.44*tuck+.132*speed+.48*wave+.39*abs(tail);
    const flow=wave+speed*(.085*sin(step*2+u)-.32)-tail;
    const y=.566-len*v+free*lift;
    const z=-.199-.177*v-.057*sin(v*PI)+.086*l*l+.029*sin(PI*9*u+1.6*v)+free*flow;
    if(seated){
     const span=smooth(.259,.595,v);
     const h=.046-.115*smooth(.756,1,v)-.194*abs(l)**3+.027*sin(PI*9*u+1.6*v);
     const d=-.298-.949*(v-.341)+.104*l*l+.034*free*walk*sin(step*2+u);
     cp.setXYZ(k,l*(pleat+.054*free)+.3*sway,mix(y,h*c+d*s,span),mix(z,d*c-h*s,span));
    }else cp.setXYZ(k,l*pleat+sway,y,z);
   }
  }
  if(tuck===1)settleCloak(cape);
  cp.needsUpdate=true;cape.geometry.computeVertexNormals()
 }
 for(let s of [-1,1]){
  const thigh=group(base,s*.119,-.009,0),shin=group(thigh,0,-.423,0),foot=group(shin,0,-.38,0);
  const upper=group(chest,.274*s,.492,.002),lower=group(upper,0,-.305,0);
  const t=group(thigh),u=group(upper),l=group(lower),b=group(shin);
  form(t,legs,[[-.451,.074,.076],[-.32,.09,.099],[-.135,.11,.119],[.006,.111,.117]]);
  ball(t,legs,0,-.394,.006,.085,.098,.089);
  form(b,leather,[[-.391,.065,.067],[-.308,.061,.076],[-.143,.091,.092],[-.063,.09,.095],[.003,.075,.079]]);
  rod(b,edge,0,-.112,0,.099,.071,.108);
  rod(b,0x2e1f19,0,-.301,0,.074,.036,.08);
  const knee=kind?b:wearable(shin,'greaves');
  if(!plain&&kind!==1){ball(knee,metal(steel),0,-.019,.067,.081,.101,.038);ball(knee,brass,0,-.018,.101,.023,.024,.01);}
  if(!kind){
   form(knee,metal(steel),[[-.32,.088,.08,.019],[-.139,.106,.114,.021],[-.056,.118,.098,.019]]);
   for(const [h,r] of [[-.307,.091],[-.074,.12]]){
    rod(knee,brass,0,h,.018,r,.013,r,14).scale.z=.93;
    for(const k of [-1,1])ball(knee,brass,r*k*.94,h+.015,.049,.008,.009,.009,rough);
   }
  }
  ball(foot,glove,0,-.021,.053,.08,.079,.152);
  box(foot,0x2e1b14,0,-.073,.056,.15,.043,.251);
  form(u,cloth(plain?linen:legs),[[-.328,.07,.07],[-.229,.083,.086],[-.077,.104,.104],[.017,.09,.09]]);
  if(plain){
   form(u,cloth(color),[[-.19,.114,.114],[-.074,.136,.129],[.029,.109,.115],[.07,.058,.069]],14,.063);
   rod(u,accent,0,-.176,0,.117,.017,.117);
  }
  const shoulder=kind?u:wearable(upper,'arms');
  if(!plain)for(let v=0;v<3;v++){
   let y=-.143+v*.061,r=.124-.008*v;
   let plate=group(shoulder,s*(.033-.007*v),y,0);plate.rotation.z=.235*s;
   form(plate,kind===1||kind===3?leather:metal(steel),[[0,r,.134],[.062,r*.97,.129],[.11,r*.69,.086],[.125,r*.37,.048]],12);
   form(plate,accent,[[0,r+.007,.138],[.02,r+.007,.138]],12);
   ball(plate,gold,s*r,.035,0,.014);
   if(!kind&&v===0){
    const crest=group(plate,s*(r+.003),.061,0,s*PI/2);
    box(crest,brass,0,0,0,.047,.047,.007).rotation.z=PI/4;
    box(crest,color,0,0,.005,.028,.028,.006).rotation.z=PI/4;
   }
   for(let j=0;j<4;j++){
    const t=j*.5+.28;
    ball(plate,accent,s*r*sin(t),.039,-.128*cos(t),.009,.011,.011,rough)
   }
  }
  ball(l,legs,0,-.004,0,.071,.081,.073);
  rod(l,plain?cloth(linen):leather,0,-.142,0,.058,.265,.079);
  for(let y of plain?[-.236]:[-.043,-.119,-.226])
   rod(l,y===-.119?edge:accent,0,y,0,.083+y*.077,.024,.084+y*.077);
  ball(l,plain?skin:glove,0,-.32,.015,.055,.093,.069);
  ball(l,plain?skin:edge,-s*.039,-.307,.06,.029,.056,.034);
  for(let j=0;j<4;j++)ball(l,plain?skin:glove,-s*.035,-.338,.044-j*.026,.025,.041,.016,rough);
  for(let a of [t,b,foot,u,l])tailor(a);
  parts.push({s,thigh,shin,foot,upper,lower})
 }
 if(kind===1){
  const staff=group(parts[1].lower,0,-.33,.092);
  rod(staff,tim(0x73371c),0,.167,0,.032,1.68,.041);
  parts[1].lower.userData.tool=staff;
  hoop(staff,gold,0,1.047,0,.123,.029);
  ball(staff,new T.MeshBasicMaterial({color:0x90f7ff}),0,1.054,0,.072,.118,.072,rough);
  glow(staff,0,1.048,0,0x47dcff,.59,.79);pack(staff);
  animations.push(()=>staff.rotation.x=-(parts[1].upper.rotation.x+parts[1].lower.rotation.x+chest.rotation.x))
 }
 let hoe;
 if(role==='guard'){
  const spear=group(parts[1].lower,0,-.32,.08);
  rod(spear,tim(oak),0,.41,0,.026,2.02,.024,7);
  rod(spear,metal(0xb9c6d0),0,1.57,0,.088,.34,.003,5);
  parts[1].lower.userData.tool=spear;pack(spear);
  animations.push(()=>spear.rotation.x=-(parts[1].upper.rotation.x+parts[1].lower.rotation.x+chest.rotation.x));
 }
 if(role==='farmer'){
  hoe=group(parts[1].lower,0,-.32,.08);
  rod(hoe,tim(oak),0,0,0,.025,1.34,.026,7);
  box(hoe,iron,0,-.64,.077,.21,.038,.19);
  pack(hoe);
 }
 const rig={base,chest,torso,parts,head,hat,cape,sh,tool:hoe||parts[1].lower.userData.tool};
 if(job==='Smith'){
  const hammer=group(parts[1].lower,0,-.32,.08);
  rod(hammer,tim(oak),0,0,.13,.025,.5).rotation.x=PI/2;
  box(hammer,iron,0,0,.37,.11,.235,.12);
  pack(hammer);rig.hammer=hammer;
 }
 if(!kind)makeGear(gear,wearable,rig,tailor);
 // At street-block distances keep the outfit palette and walking silhouette.
 // Create the lightweight rig only for people that actually enter this band.
 function streetModel(){
  const model=group(body),feet=[];
  ball(model,color,0,1.18,0,.346,.465,.215,rough,false);
  ball(model,skin,0,1.67,.02,.169,.207,.174,rough,false);
  ball(model,role==='guard'?steel:hair,0,1.78,-.012,.186,.139,.191,rough,false);
  box(model,leather,0,1,0,.54,.11,.375,false);
  pack(model,false);
  for(const sign of [-1,1]){
   const limb=group(model,sign*.134,.9,0);
   box(limb,legs,0,-.43,0,.182,.86,.206,false);
   feet.push(limb);
  }
  return {model,feet};
 }
 const pose=humanMotion(body,rig,!kind,id,torso,-.035);
 sh.position.y=.021;
 let simple,poseTime=0;
 function animate(t,dt,dist,speed,working=false){
  if(rig.distant){
   if(!simple)simple=streetModel();
   base.visible=false;simple.model.visible=true;
   rig.motion.step+=dist*TAU/1.59;poseTime+=dt;
   if(poseTime>=.1){
    const swing=.45*min(1,speed)*cos(rig.motion.step);
    simple.feet[0].rotation.x=swing;simple.feet[1].rotation.x=-swing;
    poseTime=0;
   }
   return;
  }
  if(simple){simple.model.visible=false;base.visible=true}

  pose(t,dt,dist,speed);
  if(kind===1){parts[1].upper.rotation.x=-.108;parts[1].lower.rotation.x=-.949}
  if(role==='guard'){
   parts[1].upper.rotation.x=-.19;parts[1].lower.rotation.x=-.93;
  }
  if(role==='farmer'){
   const stroke=working?.5+.5*sin(t*3.1):0;
   chest.rotation.x+=stroke*.49;
   parts[1].upper.rotation.x=-.44-stroke*.35;
   parts[1].lower.rotation.x=-.72+stroke*.56;
   hoe.rotation.x=1.52-stroke*.64;
  }
  const {pace,run,step}=rig.motion;
  if(!plain)(rig.drape||drape)(t,pace*(.71+.29*run),step)
 }
 animate(0,0,0,0);return {body,animate,kind,rig,gear}
}

// Reach in a vertical plane with a planted stance. Keep the elbow
// beneath the wrist on pickup, accounting for each worker's proportions.
function reachWithHand(n,arm,forward,height,lean,weight=1){
 const {base}=n.rig,{scale}=n.body;
 const reach=forward/scale.z-.492*sin(lean)-.002*cos(lean);
 const drop=base.position.y+.492*cos(lean)-.002*sin(lean)-height/scale.y;
 const a=.305,b=.32;
 const bend=Math.acos(clamp((drop*drop+reach*reach-a*a-b*b)/(2*a*b),-1,1));
 const shoulder=atan2(reach,drop)-atan2(b*sin(bend),a+b*cos(bend));
 arm.upper.rotation.set(mix(-.27,-lean-shoulder,weight),0,.085*(1-weight));
 arm.lower.rotation.set(mix(-.91,-bend,weight),0,0);
}

// The traveller and the skinned rig have different bind positions. Solve the
// two links from the actual shoulder, elbow and grip, with the elbow out and
// down. Targets use body axes in metres, relative to the moving shoulder.
const {poseDuelist,duelFlash,resetDuelist}=(()=>{
 const wrist=V(),elbow=V(),pole=V(),link=V(),q=new T.Quaternion(),edge=new T.Euler();
 function arm({upper,lower,s},x,y,z,grip,w){
  const a=lower.position.length(),b=grip.length();
  wrist.set(x,y,z);
  const d=clamp(wrist.length(),abs(a-b)+.02,a+b-.002);
  const h=(a*a+d*d-b*b)/(2*d);
  wrist.normalize();
  pole.set(.73*s,-1,-.38);
  pole.addScaledVector(wrist,-pole.dot(wrist)).normalize();
  elbow.copy(wrist).multiplyScalar(h).addScaledVector(pole,sqrt(max(0,a*a-h*h)));
  const chest=upper.parent.quaternion;
  wrist.multiplyScalar(d).sub(elbow).applyQuaternion(q.copy(chest).invert());
  elbow.applyQuaternion(q);
  q.setFromUnitVectors(link.copy(lower.position).normalize(),elbow.normalize());
  upper.quaternion.slerp(q,w);
  wrist.applyQuaternion(q.invert());
  q.setFromUnitVectors(link.copy(grip).normalize(),wrist.normalize());
  lower.quaternion.slerp(q,w);
 }

 // Chest pitch, turn, roll, knee dip | leading and spare hand offsets |
 // weapon bearing, elevation and cutting-edge tilt. +Z is forward.
 const ready=[.09,.24,-.05,.061,   .11,-.32,.37, .1,-.17,.38,     .15,.51,-.47];
 const guard=[.17,.15,-.04,.104,   .04,-.18,.47, .24,-.15,.42,   -1.35,.86,-.42];
 const deflect=[.08,-.28,.07,.07,  .28,-.04,.49, .03,-.21,.34,   -.36,1.04,.47];
 const punch=[.13,.37,-.06,.08,    -.1,.03,.35, .1,.03,.35,       0,0,0];
 const southpaw=punch.slice();
 southpaw[1]*=-1;southpaw[2]*=-1;
 const thrust=[.14,.43,-.03,.076,  .13,-.29,.21, .45,-.27,.41,    -.34,.35,0];
 const brace=[.17,.23,-.04,.103,   .09,-.34,.4, .27,-.11,.45,    -1.37,.49,0];
 const windups={
  fore:[.02,.58,.08,.08,     .36,.12,.19, .12,-.14,.4,       2.13,.72,-.92],
  back:[.13,-.58,-.09,.085, -.5,.03,.33, -.11,-.29,.21,    -1.62,.36,1.23],
  rise:[.18,.54,-.17,.14,    .31,-.34,.12, .09,-.09,.41,     1.87,-.57,-1.92],
  chop:[-.14,.39,.09,.078,    0,.39,.27,  .42,.16,.31,        .24,2.38,-.16],
  counter:[.1,-.12,.06,.076, .21,.04,.4, .04,-.23,.31,       .89,.99,-.75],
  spear:[.11,.65,-.06,.1,    .14,-.27,.01, .37,-.26,.36,    -.21,.08,0],
  jab:[.15,.57,-.04,.094,   .05,-.05,.23, .14,.02,.4,         0,0,0]
 };
 const finish={
  fore:[.25,-.78,-.13,.124, -.46,-.25,.28, -.16,-.28,.13,   -1.18,-.56,-.92],
  back:[.13,.14,.12,.083,    .45,.06,.33, .09,-.22,.21,      1.29,.19,1.23],
  rise:[.11,-.72,.13,.057,  -.43,.16,.31, -.05,-.3,.09,    -1.17,.61,-1.92],
  chop:[.37,-.58,-.08,.157, -.25,-.24,.5, -.11,-.29,.14,   -.39,-.77,-.16],
  counter:[.24,-.7,0,.104,  -.32,-.13,.45, -.23,-.26,.07,   -.72,-.34,-.75],
  spear:[.23,-.62,0,.115,   -.08,-.13,.6, -.24,-.28,-.21,   -.082,-.074,0],
  jab:[.23,-.64,-.08,.108,  -.22,-.03,.54, .08,.01,.27,       0,0,0]
 };
 const impact=[.2,-.54,-.025,.105, -.16,-.09,.6, -.12,-.22,.13, -.072,-.085,0];
 const frame=new Float32Array(ready.length);
 function blend(p,w){for(let i=0;i<frame.length;i++)frame[i]=mix(frame[i],p[i],w)}

 const fist=V(0,-.331,.03);
 let last=-100,stance=0,blocking=0;
 function poseDuelist(move,block,focus){
  updateSparks();
  const {rig,vitals:hp}=hero,{base,chest,head,parts,motion}=rig;
  const id=worn.weapon,weapon=hero.gear[id]?.[0],spear=id==='spear';
  const skip=!battleFooting()||maneuver;
  const dt=max(0,time-last);last=time;
  motion.dueling=!skip&&!!(block||focus||move);
  if(skip||id==='bow'){
   stance=blocking=0;
   if(weapon&&id!=='bow')weapon.rotation.set(spear?.69:1.36,0,-.2);
   endTrail();
   return;
  }
  const elapsed=time-(hp.parryAt??-100);
  const parry=elapsed>=0&&!move?sin(PI*smooth(0,.29,elapsed)):0;
  const hit=time-hp.hitAt;
  const flinch=hit>=0&&hit<.32?sin(PI*hit/.32):0;
  const stun=smooth(0,.15,(hp.stunUntil??-100)-time);
  stance=mix(stance,focus||block?1:0,1-exp(-dt*13));
  blocking=move?0:mix(blocking,block?1:0,1-exp(-dt*28));
  let w=max(stance,blocking,parry,stun),trace=0;
  const lead=!weapon&&move?.combo===2?-1:1;
  const idle=lead<0?southpaw:!weapon?punch:spear?thrust:ready;
  let support=spear?1-parry:0;
  frame.set(idle);
  blend(spear?brace:guard,blocking);
  if(!weapon)frame[5]+=.26*blocking;
  blend(deflect,parry);
  if(move){
   const heavy=move.kind==='heavy',counter=move.kind==='riposte';
   const style=!weapon?'jab':spear?'spear':heavy?'chop':counter?'counter':move.combo===2?'back':move.combo===3?'rise':'fore';
   const {start,impact:contact,end}=move;
   // Accelerate up to the exact damage frame, then coast through it.
   const load=mix(start,contact,counter?.26:heavy?.63:.5);
   const follow=mix(contact,end,spear?.18:.3);
   const gather=smooth(start,load,time),recover=1-smooth(follow,end,time);
   const drive=clamp((time-load)/(contact-load),0,1);
   const through=clamp((time-contact)/(follow-contact),0,1);
   w=max(w,gather*recover);
   blend(windups[style],gather);
   if(heavy&&spear){frame[4]+=.08*gather;frame[6]-=.15*gather}
   if(heavy&&!weapon){frame[4]+=.29*gather;frame[5]+=.16*gather}
   const strike=drive*drive*(2.35-1.35*drive);
   blend(impact,strike);
   frame[12]=mix(frame[12],finish[style][12],strike);
   if(!weapon){frame[5]+=.07*strike;frame[7]+=.23*strike;frame[8]+=.22*strike;frame[9]+=.14*strike}
   if(heavy){frame[0]+=.076*strike;frame[3]+=.035*strike}
   blend(finish[style],1-(1-through)**2);
   const target=move.target||focus;
   if(target){
    const low=target.type==='Cinder spider'?-.65:0;
    const rise=clamp(target.body.position.y-hero.body.position.y+low,-.79,.65)*strike;
    frame[0]-=.12*rise;frame[5]+=.27*rise;
    frame[11]+=.36*rise;
   }
   blend(idle,1-recover);
   if(spear)support=1-smooth(load,contact,time)*recover;
   if(style==='chop')support=gather*(1-smooth(load,contact,time));
   if(weapon&&!spear&&time>=load)trace=1-smooth(follow-.04,follow+.05,time);
  }
  if(w>.001){
   const [pitch,yaw,roll,dip,x,y,z,u,v,r]=frame;
   const shift=.033*lead*yaw*w;
   base.position.y-=dip*w*(1-.64*motion.pace);
   base.position.x+=shift;
   for(const a of parts)groundBoot(a,base.position.y,shift);
   chest.rotation.x+=pitch*w;
   chest.rotation.y=mix(chest.rotation.y,yaw*lead,w);
   chest.rotation.z+=roll*w*lead;
   head.rotation.set(mix(head.rotation.x,-.74*chest.rotation.x,w),
    mix(head.rotation.y,-.89*chest.rotation.y,w),mix(head.rotation.z,-.74*chest.rotation.z,w));
   arm(parts[lead>0?1:0],x*lead,y,z,weapon?.position||fist,w);
   // The spare hand slides off the shaft or pommel as the lead arm extends.
   const spare=parts[lead>0?0:1];
   wrist.set(u*lead,v,r);
   if(support){
    link.subVectors(parts[1].upper.position,spare.upper.position).applyQuaternion(chest.quaternion);
    link.add(elbow.set(x,y,z));
    edge.set(PI/2-frame[11],frame[10],0,'YXZ');
    link.add(elbow.set(0,spear?.43:-.13,0).applyEuler(edge));
    wrist.lerp(link,support);
   }
   arm(spare,wrist.x,wrist.y,wrist.z,fist,w);
  }
  chest.rotation.x-=.21*flinch+.16*stun;
  chest.rotation.z+=.09*flinch-.08*stun;
  if(weapon){
   // Counter-rotate the moving wrist to keep the blade on the authored arc.
   const {upper,lower}=parts[1];
   edge.set(PI/2-mix(spear?.91:-.34,frame[11],w),mix(.33,frame[10],w),0,'YXZ');
   q.copy(chest.quaternion).multiply(upper.quaternion).multiply(lower.quaternion).invert();
   weapon.quaternion.setFromEuler(edge).premultiply(q);
   weapon.rotateY(frame[12]*w);
  }
  if(trace&&hero.body.visible&&!reducedMotion.matches)paintTrail(weapon,move,trace);
  else endTrail();
 }

 // Keep a short history of the cutting edge in world space.
 let trail,stroke;
 const marks=new Float64Array(11),band=[.65,.96,1];
 function endTrail(){
  if(trail)trail.visible=false;
  stroke=null;
 }
 function paintTrail(weapon,move,fade){
  if(!trail){
   const mat=new T.MeshBasicMaterial({transparent:true,vertexColors:true,side:T.DoubleSide,
    depthWrite:false,toneMapped:false,blending:T.AdditiveBlending});
   trail=surface(world,mat,2,marks.length-1,()=>[0,0,0],false);
   trail.geometry.setAttribute('color',new T.BufferAttribute(new Float32Array(marks.length*12),4));
   trail.frustumCulled=false;
  }
  const {position:p,color:c}=trail.geometry.attributes;
  if(stroke!==move){marks.fill(-100);stroke=move}
  if(time>marks[0]){
   marks.copyWithin(1,0);marks[0]=time;
   p.array.copyWithin(9,0);
   weapon.updateWorldMatrix(true,false);
   for(let j=0;j<3;j++){
    link.set(0,items[move.id].extension*band[j],0).applyMatrix4(weapon.matrixWorld);
    p.setXYZ(j,link.x,link.y,link.z);
   }
  }
  let rows=0;
  while(rows<marks.length&&time-marks[rows]<.105){
   const i=3*rows,w=fade*(1-smooth(0,.105,time-marks[rows]))*(move.kind==='heavy'?.57:.41);
   c.setXYZW(i,.86,.46,.12,0);
   c.setXYZW(i+1,1,.75,.42,w*.45);
   c.setXYZW(i+2,1,.95,.79,w);
   rows++;
  }
  p.needsUpdate=c.needsUpdate=true;
  trail.geometry.setDrawRange(0,12*max(0,rows-1));
  trail.visible=rows>1;
 }

 // Reuse a small pool even if several targets take a hit on one frame.
 const bursts=[],spark=new T.Object3D();
 function duelFlash(actor,kind){
  if(reducedMotion.matches)return;
  let m=bursts.find(b=>!b.visible);
  if(!m){
   if(bursts.length===4)m=bursts.reduce((a,b)=>a.userData.at<b.userData.at?a:b);
   else{
    const mat=new T.MeshBasicMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false});
    m=add(world,new T.InstancedMesh(rough,mat,14));
    m.frustumCulled=false;bursts.push(m);
   }
  }
  const parry=kind==='parry',metal=parry||kind==='block';
  const power=parry||kind==='heavy'||kind==='break';
  const p=actor.body.position,facing=actor.body.rotation.y;
  m.position.copy(p);
  m.position.y+=actor.type==='Cinder spider'?.49:metal?1.39:1.13;
  if(actor===hero)m.position.addScaledVector(link.set(sin(facing),0,cos(facing)),metal?.52:.29);
  else m.position.addScaledVector(link.subVectors(hero.body.position,p).setY(0).normalize(),.25);
  m.material.color.setHex(parry?0xb7f8ff:metal?0xffefb8:kind==='break'?0xff7048:0xffae5f);
  m.count=power?14:7;m.userData.at=time;
  m.scale.setScalar(power?1.28:.89);
  m.visible=true;
  updateBurst(m,0);
 }
 function updateBurst(m,t){
  const k=1-t/.24;
  if(k<=0||t<0||reducedMotion.matches){m.visible=false;return}
  m.material.opacity=k*k;
  for(let i=0;i<m.count;i++){
   const a=2.4*i,b=2.9*i,speed=1.6+.64*sin(7*i);
   spark.rotation.set(0,a,b,'YXZ');
   spark.position.set(1,0,0).applyQuaternion(spark.quaternion).multiplyScalar(.049+t*speed);
   spark.position.y+=t*(.74-4.9*t);
   spark.scale.set(.066*k*speed,.014*k,.014*k);
   spark.updateMatrix();m.setMatrixAt(i,spark.matrix);
  }
  m.instanceMatrix.needsUpdate=true;
 }
 function updateSparks(){
  for(const m of bursts)if(m.visible)updateBurst(m,time-m.userData.at);
 }
 function resetDuelist(){
  endTrail();
  for(const m of bursts)m.visible=false;
  stance=blocking=0;last=-100;
  hero.rig.motion.dueling=false;
  hero.rig.motion.brace=0;
 }
 return {poseDuelist,duelFlash,resetDuelist};
})();

const monsters=[];
function spawnGuardian(site,type,offset,name,night=false){
 const spider=type==='Cinder spider',x=site.x,z=site.z+offset;
 const body=group(world,x,elevation(x,z),z),core=group(body);
 const light=new T.MeshBasicMaterial({color:spider?0xff6319:0x8afaff});
 const limbs=[];
 if(spider){
  ball(core,0x231924,0,.51,-.39,.56,.47,.69,rocky);
  ball(core,0x462329,0,.47,.18,.43,.35,.44,rocky);
  for(const k of [-1,1]){
   for(let j=0;j<3;j++){
    ball(core,light,k*(.074+j*.095),.54+.044*j,.593-.041*j,.052,.049,.043,rough);
    ball(core,0xa63619,k*.24,.911-.02*j,-.49+j*.14,.092,.032,.104,rough);
   }
   rod(core,0xf5c29a,k*.167,.305,.598,.009,.29,.085,6).rotation.x=-.3;
   for(let j=0;j<4;j++){
    const leg=group(core,k*.29,.49,.21-j*.165),v=.58-j*.38;
    beam(leg,0x40252b,[0,0,0],[k*.45,.34,v],.082,.065,6);
    ball(leg,0xc25522,k*.45,.34,v,.084,.085,.084,rough);
    beam(leg,0x271928,[k*.45,.34,v],[k*.78,-.48,v*1.36],.067,.014,6);
    pack(leg);limbs.push(leg);
   }
  }
 }else{
  const stone=0x465466;
  ball(core,stone,0,1.31,0,.69,.78,.46,rocky);
  ball(core,0x7193a1,0,2.1,.07,.39,.395,.36,rough);
  ball(core,light,0,1.4,.431,.11,.235,.061,rough);
  for(const k of [-1,1]){
   ball(core,light,k*.131,2.13,.37,.089,.043,.063,rough);
   box(core,stone,k*.154,2.215,.385,.31,.095,.103).rotation.z=k*.26;
   const leg=group(core,k*.297,.81,0),arm=group(core,k*.744,1.76,0);
   ball(leg,stone,0,-.34,0,.27,.5,.31,rough);
   ball(leg,0x354151,0,-.65,.105,.32,.213,.44,rough);
   ball(arm,0x596e7b,0,0,0,.392,.386,.421,rough);
   ball(arm,0x304550,k*.12,-.57,.14,.322,.52,.359,rough);
   ball(arm,stone,k*.12,-.9,.215,.39,.38,.394,rough);
   for(let i=0;i<3;i++)rod(arm,i===0?light:0x83bace,k*(.16+.1*i),.32,0,.135,.82-i*.14,.003,5).rotation.z=-k*(.31+.3*i);
   pack(arm);pack(leg);limbs.push(leg,arm);
  }
 }
 pack(core);
 const rule=damageTypes[type];
 const ring=mesh(world,new T.RingGeometry(rule.range-.085,rule.range,48),new T.MeshBasicMaterial({
  color:0xff8234,side:T.DoubleSide,transparent:true,opacity:.77,depthWrite:false}),x,body.position.y+.084,z,false);
 ring.rotation.x=-PI/2;ring.visible=false;
 // A narrow tapered lane previews the committed leap. It stays behind
 // when the spider moves, so dodging across the lane is readable.
 if(spider){
  const lane=new T.BufferGeometry(),r=rule.leap;
  lane.setAttribute('position',new T.Float32BufferAttribute([-.17,0,.4,.17,0,.4,.38,0,r,-.38,0,r,0,0,r+.52],3));
  lane.setIndex([0,1,2,0,2,3,3,2,4]);ring.geometry.dispose();ring.geometry=lane;
  ring.material.color.setHex(0xffb452);ring.rotation.x=0;
 }
 const n={name,type,monster:true,night,body,ring,
  home:body.position.clone(),lair:{x,z,r:21},state:'idle',path:[],windup:0,repath:0,hand:1,patrol:0};
 let stride=0;
 n.animate=(speed,dt)=>{
  stride+=speed*dt*(spider?6:3);
  const wind=n.windup?smooth(0,rule.delay,time-n.vitals.swingAt):0;
  const impact=smooth(0,.14,time-(n.impact??-10))*(1-smooth(.14,.56,time-(n.impact??-10)));
  core.position.y=.018*sin(time*3)+.042*min(speed,1)*sin(stride*2)-(spider?.19:.12)*wind+(spider?.28:-.24)*impact;
  core.rotation.x=spider?-.22*wind:.4*impact;
  for(const [j,l] of limbs.entries()){
   if(spider)l.rotation.x=(j%2?1:-1)*.25*sin(stride)*min(1,speed);
   else l.rotation.x=j%2?-.18-2.53*wind-1.11*impact:(j?1:-1)*.36*sin(stride)*min(1,speed);
  }
  ring.visible=!!n.windup;
  if(ring.visible){
   ring.material.opacity=spider?.11+.32*wind:.4+.54*wind;
   if(spider)ring.rotation.y=body.rotation.y;
  }
  ring.position.set(body.position.x,body.position.y+.084,body.position.z);
 };
 body.visible=false;
 return n;
}
const leapSpeed=9;
function monsterHit(n,dx,dz,rule,contactAt){
 const p=n.body.position;
 n.impact=time;
 if(rule.leap){
  // Commit to the direction shown during the crouch. No homing after takeoff.
  n.leap=rule.leap;
  return;
 }
 const front=dx*sin(n.body.rotation.y)+dz*cos(n.body.rotation.y);
 if(inReach(n,rule.range)&&(rule.slam||front>=hypot(dx,dz)*(n.heavy?.74:.53))){
  incomingHit(n,n.heavy?round(rule.power*1.75):rule.power,rule.slam?'slam':n.heavy?'heavy':'normal',contactAt);
 }else{
  if(!rule.slam)n.vitals.openUntil=time+.62;
  dodgeOpening(n);
 }
}
function moveMonster(n,dx,dz){
 if(n.practice)return enemySpawner.move(n,dx,dz);
 const p=n.body.position,moved=advance(n.body,dx,dz);
 p.y=n.walkHeight?.(p)??elevation(p.x,p.z);
 return moved;
}
function leapStep(n,rule,dt){
 const step=min(n.leap,dt*leapSpeed),dx=step*sin(n.body.rotation.y),dz=step*cos(n.body.rotation.y);
 const moved=moveMonster(n,dx,dz);
 n.leap-=step;
 if(n.leap<=0||moved<step*.7||inReach(n,handReach)){
  n.leap=0;
  if(inReach(n,handReach))incomingHit(n,rule.power,'leap');
  else n.vitals.openUntil=time+.66;
 }
 n.animate(0,dt);
}

const alertRadius=10,homeRadius=20,punchDelay=.46;
function caveSkeleton(cave,offset=11){
 const x=cave.x,z=cave.z+offset;
 const body=group(world,x,elevation(x,z),z);
 const hips=group(body,0,.91,0),ribcage=group(hips,0,.08,0),head=group(ribcage,0,.705,.099);
 const bone=0xe6d4ad,shade=0xb9a382,black=0x221b1d;
 const eyes=new T.MeshBasicMaterial({color:0xff612a});
 const limbs=[];
 function shaft(g,from,to,r){
  beam(g,bone,from,to,r,r*.87,7);
  for(const p of [from,to])ball(g,shade,...p,r*1.42,r*1.33,r*1.42,rough);
 }
 // Pelvis, vertebrae, open ribs and collarbones.
 for(let i=0;i<10;i++)rod(ribcage,i%2?bone:shade,0,-.076+.073*i,-.058,.061,.064,.053,7);
 shaft(ribcage,[0,.36,.15],[0,.52,.128],.032);
 for(const side of [-1,1]){
  ball(hips,bone,side*.116,.009,0,.107,.116,.103,rough).rotation.z=side*-.42;
  hoop(hips,shade,side*.077,-.044,.051,.056,.021,1.3);
  for(let i=0;i<5;i++){
   const h=.208+.062*i,w=side*(.167+.019*i);
   cable(ribcage,bone,[[0,h+.062,-.06],[w*.67,h+.049,-.129],[w,h-.014,0],
    [w*.78,h-.02,.104],[i<2?w*.51:0,h+.044,.151]],.019,5);
  }
  shaft(ribcage,[0,.534,.093],[side*.282,.509,0],.033);
  const thigh=group(hips,side*.129,-.03,0),shin=group(thigh,0,-.419,.01);
  shaft(thigh,[0,0,0],[0,-.413,.01],.045);
  shaft(shin,[0,0,0],[0,-.397,0],.036);
  beam(shin,shade,[side*.063,-.045,0],[side*.032,-.395,0],.017);
  ball(shin,bone,0,-.404,.049,.071,.044,.133,rough);
  for(let j=-2;j<=2;j++)ball(shin,bone,j*.026,-.417,.157,.014,.025,.048,rough);
  const arm=group(ribcage,side*.288,.497,0),fore=group(arm,0,-.317,0);
  shaft(arm,[0,0,0],[0,-.314,0],.036);
  for(const s of [-1,1])shaft(fore,[s*.027,0,0],[s*.022,-.286,0],.021);
  ball(fore,shade,0,-.33,0,.069,.064,.043,rough);
  for(let j=-2;j<=1;j++){
   const u=(j+.5)*.032;
   beam(fore,bone,[u,-.342,.01],[u,-.41,.03],.015,.013,6);
   beam(fore,bone,[u,-.41,.03],[u,-.423,.072],.013,.011,6);
  }
  beam(fore,bone,[-side*.05,-.321,.01],[-side*.076,-.374,.065],.018);
  for(const g of [shin,thigh,fore,arm])pack(g,true,()=>7);
  limbs.push({side,thigh,shin,arm,fore});
 }
 // A torn sash and corroded cuffs distinguish the silhouette in daylight.
 rod(hips,tim(0x482c23),0,.085,0,.207,.082,.182,12).scale.z=.76;
 box(hips,brass,0,.09,.157,.093,.069,.023);
 for(let i=-2;i<=2;i++){
  const h=.19+.108*cos(i*4);
  box(hips,cloth(i%2?0x72332b:0x9c3d2c),i*.066,.048-h/2,.132,h*.05+.054,h,.03).rotation.z=.081*i;
 }
 ball(head,bone,0,.063,-.012,.173,.166,.169,rocky);
 ball(head,bone,0,-.028,.051,.148,.116,.128,rocky);
 for(const s of [-1,1]){
  ball(head,black,s*.073,.018,.155,.066,.062,.032,rough);
  ball(head,eyes,s*.074,.011,.186,.021,.017,.011,rough);
  ball(head,bone,s*.077,.072,.149,.091,.026,.034,rough).rotation.z=.26*s;
  ball(head,shade,s*.108,-.052,.108,.053,.041,.044,rough);
 }
 rod(head,black,0,-.043,.18,.027,.059,.004,5);
 box(head,black,0,-.118,.116,.181,.074,.061);
 ball(head,shade,0,-.155,.088,.097,.034,.071,rough);
 for(let i=-3;i<=3;i++)box(head,bone,i*.024,-.104,.16-.002*i*i,.019,.036+.009*cos(i),.023);
 for(const g of [head,ribcage,hips])pack(g,true,()=>7);
 shadow(body,0,0,1.08,.88,.72);
 let step=0;
 function animate(speed,dt){
  step+=speed*dt*5.7;
  const walk=min(1,speed),hit=time-skeleton.vitals.hitAt;
  const heavy=skeleton.heavy;
  const phase=(time-skeleton.vitals.swingAt)*(heavy?.58:1);
  const staggered=skeleton.vitals.stunUntil>time;
  const pull=smooth(0,.29,phase)*(1-smooth(.29,punchDelay,phase));
  const thrust=smooth(.28,punchDelay,phase)*(1-smooth(punchDelay,.81,phase));
  hips.position.y=.914+.031*walk*sin(step*2);
  ribcage.rotation.x=.114+.04*sin(time*2.7)+.21*thrust-(hit<.28?.25*sin(PI*hit/.28):0);
  ribcage.rotation.y=skeleton.hand*(pull*(heavy?.73:.38)-thrust*.45);
  if(staggered)ribcage.rotation.x-=.4;
  head.rotation.x=-.077+.064*sin(time*2.5);
  head.rotation.z=.066*sin(time*1.72);
  for(const {side,arm,fore,thigh,shin} of limbs){
   const stride=side*sin(step)*walk,active=side===skeleton.hand;
   thigh.rotation.x=-.16-.58*stride;
   shin.rotation.x=.3+.65*max(0,stride);
   arm.rotation.z=side*.16;
   arm.rotation.x=-.35+.44*stride+(active?(heavy?-2.25:.85)*pull-1.42*thrust:0);
   if(staggered)arm.rotation.z+=side*.63;
   fore.rotation.x=-.72+(active?-.61*pull+.69*thrust:0);
  }
 }
 const lair={x,z,r:23,obstacles:[]};
 for(const tile of tilesNear(x,z,59))for(const b of tile.trunks){
  if(hypot(b.x-x,b.z-z)<35)lair.obstacles.push({x:b.x,z:b.z,w:b.r,d:b.r,s:0,c:1});
 }
 const skeleton={name:cave.name+' Skeleton',type:'Skeleton',monster:true,body,animate,lair,home:body.position.clone(),
  state:'idle',hand:1,path:[],patrol:0,repath:0,windup:0};
 return skeleton;
}
function retreat(n){
 diagnostics.record('retreat',{actor:n.name});
 n.recoil=null;n.provoked=false;n.state='returning';n.path=[];n.repath=0;n.windup=n.leap=0;if(n.ring)n.ring.visible=false;
 n.vitals.current=n.vitals.max;n.vitals.swingAt=-100;
 n.vitals.stunUntil=n.vitals.openUntil=0;
 n.lastSight=null;n.searchUntil=0;n.heavy=false;n.blows=0;
 if(focusEnemy===n)focusEnemy=null;
 if(opponent===n)opponent=null;
}
function updateMonster(n,dt){
 if(n.available&&!n.available()){n.body.visible=false;return}
 const v=n.vitals,rule=damageTypes[v.type],p=n.body.position,player=hero.body.position;
 if(n.loggedState!==n.state){
  if(n.state==='chasing')sound.effect('alert',p,v.type);
  diagnostics.record('monsterState',{actor:n.name,state:n.state,position:p.toArray()},!n.loggedState);
  n.loggedState=n.state;
 }
 const distance=p.distanceTo(player),homeDist=player.distanceTo(n.home);
 const dark=climate.hour>=19||climate.hour<6;
 if(n.night&&!dark){
  if(n.state==='chasing')retreat(n);
  n.body.visible=false;p.copy(n.home);n.dormant=true;return;
 }
 if(n.dormant){
  if(homeDist<9)return;
  n.dormant=false;
  if(!v.downUntil)n.state='idle';
 }
 if(v.downUntil){
  if(time<v.downUntil||homeDist<9){
   n.body.rotation.x=-1.52*smooth(0,.48,time-v.hitAt);
   n.body.visible=time-v.hitAt<1.6;
   return;
  }
  v.downUntil=0;n.body.rotation.x=0;p.copy(n.home);
  retreat(n);n.state='idle';return;
 }
 n.body.visible=distance<80;
 if(!vulnerable(n)&&n.state==='chasing')retreat(n);
 if(n.state==='chasing'&&(distance>(n.provoked?22:rule.alert)||homeDist>(n.provoked?22:rule.bound)))retreat(n);
 // In cover, pursue the most recent sighting. Do not feed the player's
 // hidden position into navigation, even after an arrow provokes a chase.
 const potential=n.state==='chasing'||n.state==='idle'&&distance<=rule.alert&&homeDist<=rule.bound;
 const visible=potential&&vulnerable(n)&&!worldTools.moving&&
  clearPerception(p,player,p.y+(rule.leap?.58:rule.slam?2:1.55),player.y+1.23);
 if(visible){
  if(n.state==='idle'){
   n.state='chasing';n.repath=0;opponent=n;v.ready=time+.32;
  }
  n.lastSight??=V();n.lastSight.copy(player);
  n.searchUntil=time+3.2;
 }else if(n.state==='chasing'&&(!n.lastSight||time>=n.searchUntil)){
  retreat(n);
 }
 // Ease out over 160 ms, using normal collision and terrain handling.
 if(n.recoil){
  const r=n.recoil,next=max(0,r.left-dt/.16);
  const step=.34*(r.left*r.left-next*next);
  moveMonster(n,r.x*step,r.z*step);r.left=next;
  if(!next)n.recoil=null;
  // Recoil moves the attacker, but cannot suspend an attack's clock.
  // Resolve a committed strike from the displaced position on its beat.
  if(!n.windup){n.animate(0,dt);return}
 }
 if(!n.body.visible&&n.state==='idle')return;
 if(v.stunUntil>time){n.animate(0,dt);return}
 let speed=0;
 const chasing=n.state==='chasing';
 const goal=chasing?n.lastSight:n.home;
 if(n.state==='idle'){
  const t=time*.43;
  n.patrol=rule.slam?0:sin(t)*1.6;
 }
 const gx=goal.x+(n.state==='idle'?n.patrol:0),gz=goal.z;
 const dx=gx-p.x,dz=gz-p.z,d=hypot(dx,dz);
 if(chasing&&n.windup&&time>=n.windup){
  const contactAt=max(time-dt,n.windup);
  n.windup=0;
  sound.effect('strike',p,v.type);monsterHit(n,dx,dz,rule,contactAt);
  if(n.state!=='chasing')return;
  if(!n.leap){n.animate(0,dt);return}
 }
 if(n.leap>0){leapStep(n,rule,dt);return}
 if(chasing&&n.windup){n.animate(0,dt);return}
 if(chasing&&visible&&distance<=rule.range&&clearStrike(p,player)){
  turn(n.body,dx,dz,dt);
  const heavy=n.type==='Skeleton'&&n.blows%3===2;
  const delay=heavy?rule.delay/.58:rule.delay;
  if(time>=v.ready&&(rule.slam||dx*sin(n.body.rotation.y)+dz*cos(n.body.rotation.y)>=.95*d)&&canBeginBlow(n,delay)){
   n.heavy=heavy;n.blows=(n.blows||0)+1;
   n.hand*=-1;v.swingAt=time;n.windup=time+delay;v.ready=time+rule.cooldown+delay-rule.delay;
   sound.effect('windup',p,heavy||rule.slam?'heavy':rule.leap?'leap':'normal');
  }else if(rule.leap&&v.ready-time>.67&&v.ready-time<1.46&&d>.1){
   // A spider scuttles across the player's line between leaps.
   const shift=n.hand*dt*1.72/d;
   speed=moveMonster(n,dz*shift,-dx*shift)/dt;
  }
 }else if(!n.windup&&d>.08){
  const area=n.lair;
  if(time>=n.repath){
   n.path=streets(area).path([p.x,p.z],[gx,gz]);
   n.repath=time+.26;
  }
  const [x,z]=n.path[0]||[gx,gz],u=x-p.x,w=z-p.z,len=hypot(u,w);
  if(len>.001){
   const step=min(len,dt*(chasing?rule.speed:n.state==='idle'?.75:1.75));
   turn(n.body,u,w,dt);
   speed=moveMonster(n,u*step/len,w*step/len)/dt;
  }
  if(len<.15)n.path.shift();
 }else if(n.state==='returning'){
  n.state='idle';n.repath=0;n.body.rotation.y=0;
 }
 n.animate(speed,dt);
}

// Lots use full dimensions and local +Z frontage. Obstacles and vehicle
// envelopes use the engine's oriented half-extents (w,d) throughout.
const placement=(()=>{
 function point(p,u,v){
  return {x:p.x+p.c*u+p.s*v,z:p.z-p.s*u+p.c*v};
 }
 function distance(p,x,z){
  const a=x-p.x,b=z-p.z,u=a*p.c-b*p.s,v=a*p.s+b*p.c;
  const gap=hypot(max(0,abs(u)-p.w/2),max(0,abs(v)-p.d/2));
  if(!p.wing)return gap;
  const q=p.wing;
  return min(gap,hypot(max(0,abs(u-q.x)-q.w/2),max(0,abs(v-q.z)-q.d/2)));
 }
 function footprints(lot){
  return (lot.bounds||[[0,0,lot.w,lot.d]]).map(([x,z,w,d])=>
   ({...point(lot,x,z),lot,name:lot.name,c:lot.c,s:lot.s,w:w/2,d:d/2}));
 }
 function overlap(a,b,gap=0){
  const x=a.x-b.x,z=a.z-b.z,r=a.w+a.d+b.w+b.d+gap;
  if(abs(x)>r||abs(z)>r)return false;
  const c=abs(a.c*b.c+a.s*b.s),s=abs(a.s*b.c-a.c*b.s);
  return abs(x*a.c-z*a.s)<a.w+b.w*c+b.d*s+gap&&abs(x*a.s+z*a.c)<a.d+b.d*c+b.w*s+gap&&
   abs(x*b.c-z*b.s)<b.w+a.w*c+a.d*s+gap&&abs(x*b.s+z*b.c)<b.d+a.d*c+a.w*s+gap;
 }
 function clear(b,{feet,lanes,walls},{queue,lane,gap}){
  return !feet.some(([x,z])=>within(b,x,z,queue))&&
   !lanes.some(line=>segmentHits(b,...line,lane))&&!walls.some(o=>overlap(b,o,gap));
 }
 function approach(grid,from,to){
  return !!(grid.path(from,to).length&&grid.path(to,from).length);
 }
 function vehicleObstacle(bounds,y,solids,gap){
  return solids.find(o=>!(y<o.minFeet||y>=o.maxFeet)&&overlap(bounds,o,gap));
 }
 // Test the continuous triangle from an observer to both ends of a
 // facade. A small obstacle may be wholly inside, touching no edge.
 function inView(b,a,c,q,margin){
  const hit=(u,v)=>segmentHits(b,u.x,u.z,v.x,v.z,margin);
  if(hit(a,c)||hit(c,q)||hit(q,a))return true;
  const side=(u,v)=>(v.x-u.x)*(b.z-u.z)-(v.z-u.z)*(b.x-u.x);
  const x=side(a,c),y=side(c,q),z=side(q,a);
  return min(x,y,z)>0||max(x,y,z)<0;
 }
 function obstruction(lot,structures,depth,views=[],margin=0){
  const a=point(lot,-lot.w/2,lot.d/2),c=point(lot,lot.w/2,lot.d/2);
  const apron={...point(lot,0,(lot.d+depth)/2),w:lot.w/2,d:depth/2,c:lot.c,s:lot.s};
  for(const b of structures)if(b.lot!==lot){
   if(overlap(apron,b,margin))return {obstacle:b,view:apron};
   for(const view of views)if(inView(b,a,c,view,margin))return {obstacle:b,view};
  }
 }
 return {point,distance,footprints,overlap,clear,approach,vehicleObstacle,obstruction};
})();

// Group presentation only. Collision, routes and simulation stay registered
// for the entire visit. A cell can use the grid centre or its sites' centroid.
function districtCells(sites,size,{partition=()=>'',extent=()=>0,centroid=false}={}){
 const bins=new Map();
 for(const site of sites){
  const i=floor(site.x/size),j=floor(site.z/size),name=partition(site),key=name+':'+i+','+j;
  if(!bins.has(key))bins.set(key,{name,x:(i+.5)*size,z:(j+.5)*size,sites:[]});
  bins.get(key).sites.push(site);
 }
 const cells=[...bins.values()];
 for(const cell of cells){
  if(centroid)for(const axis of ['x','z'])
   cell[axis]=cell.sites.reduce((v,p)=>v+p[axis],0)/cell.sites.length;
  cell.radius=max(...cell.sites.map(p=>hypot(p.x-cell.x,p.z-cell.z)+extent(p)));
 }
 return cells;
}

// A permanent far model is optional. Build nearest first, with hysteresis
// between prefetch and eviction. Only dispose buffers owned by this batch.
function districtStream(cells,{near,prefetch,release,budget=1,build,owns,animate,active,activation}){
 if(!(near<=prefetch&&prefetch<=release&&Number.isInteger(budget)&&budget>0))
  throw Error('Invalid district ranges or build budget');
 const pending=[];
 function show(cell,d){
  const close=cell.detail&&d<near;
  if(cell.sky)cell.sky.root.visible=!close&&d<cell.range;
  if(cell.detail)cell.detail.root.visible=!!close;
  if(animate&&(close||cell.sky?.root.visible))animate(close?cell.detail:cell.sky,cell);
 }
 function dispose(cell){
  const {root}=cell.detail;
  root.removeFromParent();
  root.traverse(o=>{if(o.isMesh&&owns?.(o,cell))o.geometry.dispose()});
  cell.detail=null;
 }
 function update({x,z}){
  active?.clear();
  pending.length=0;
  for(const cell of cells){
   const d=hypot(x-cell.x,z-cell.z)-cell.radius;
   if(active&&d<activation)active.add(cell.name);
   if(cell.detail&&d>release)dispose(cell);
   if(!cell.detail&&d<prefetch){
    cell.distance=d;
    let i=pending.length;
    while(i&&pending[i-1].distance>d)i--;
    if(i<budget){
     pending.splice(i,0,cell);
     if(pending.length>budget)pending.pop();
    }
   }
   show(cell,d);
  }
  const saved=seed;
  try{
   for(const cell of pending){
    cell.detail=build(cell);
    show(cell,cell.distance);
   }
  }finally{seed=saved}
 }
 update.dispose=dispose;
 return update;
}

// One reusable instance buffer per model, independent of valley size.
function detailBatch(name,capacity,build){
 const model=new T.Group();
 build(model);
 // Keep one group when packed, including the small berry clusters.
 if(build===shrub)model.traverse(o=>{
  if(o.isMesh)o.material=mat([o.material.color.getHex(),'leaves']);
 });
 pack(model,false);
 const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,map:build===shrub?assets3.leaves:null});
 const batch=new T.InstancedMesh(model.children.find(o=>o.isMesh).geometry,material,capacity);
 // Thin only the foliage between the follow camera and the player.
 if(build===shrub||build===reeds||build===fern){
  material.customProgramCacheKey=()=>build===fern?'fern-wind':'brush-wind';
  material.onBeforeCompile=s=>{
   bendFoliage(s,'.092*clamp(position.y,0.,1.4)',true);
   if(build===fern)return;
   s.fragmentShader=s.fragmentShader.replace('#include <clipping_planes_fragment>',`
    #include <clipping_planes_fragment>
    float fade=smoothstep(.55,2.1,vFogDepth);
    if(fade<1.&&fade<=fract(dot(gl_FragCoord.xy,vec2(.75488,.56984))))discard;
   `);
  };
 }
 // Include the colour attribute during warmup, even in a dry starting area.
 batch.setColorAt(0,C(0xffffff));
 batch.name=name;batch.count=0;batch.receiveShadow=true;batch.frustumCulled=false;
 batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
 world.add(batch);
 return batch;
}
function shrub(g){
 ball(g,0x354e21,0,.162,0,.652,.44,.674,rough);
 for(let i=0;i<9;i++){
  const a=i*2.4,r=i*.086,x=sin(a)*r,z=cos(a)*r,y=.64-.59*r;
  ball(g,[0x597733,0x3e622c,0x739133][i%3],x,y,z,.47,.46,.43,smallLeaf);
  ball(g,i%2?0x8ea33d:0x68852c,x,y+.235,z,.322,.292,.315,smallLeaf);
  if(i>2)ball(g,0xb5492a,x*1.58,y+.2,z*1.58,.055,.056,.055,smallLeaf);
 }
}
function fern(g){
 // Each arching frond is a spine with paired, tapered leaflets.
 for(let i=0;i<8;i++){
  const a=i*2.4,length=.55+.23*cos(i*4),height=.41+.28*sin(i*3.1+2);
  const frond=group(g,0,0,0,a);
  const at=t=>[0,height*(2.94*t-2.27*t*t),length*t];
  surface(frond,0x789338,1,6,(u,v)=>[(u-.5)*.021,...at(v).slice(1)],false);
  for(let j=1;j<=7;j++){
   const t=j/9,[,h,z]=at(t);
   for(const s of [-1,1]){
    const width=.183*(1-.73*t);
    mesh(frond,geo([0,h,z, s*width,h+.037,z+.097,0,h+.016,z+.068],null),
     j>5?0x9fbb4a:i%2?0x4d8739:0x70a439,0,0,0,false);
   }
  }
 }
}
function stones(g){
 for(let i=0;i<7;i++){
  const r=.055+i*.024;
  ball(g,[0x968574,0x756d5c,0xafa796][i%3],sin(i*7)*.5,.018,cos(i*4)*.36,r,r*.61,r*.74,smallLeaf);
 }
}
function reeds(g){
 for(let i=0;i<12;i++){
  const h=.68+.54*abs(sin(i*4.4)),x=sin(i*6.9)*.39,z=cos(i*1.55)*.32;
  const stalk=rod(g,i%2?0x8b9b41:0x607a32,x,h*.5,z,.026,h,.009,3);
  stalk.rotation.z=.17*sin(i*3.5);
  if(i%3===0)rod(g,0x764627,x-h*.5*sin(stalk.rotation.z),h,z,.044,.23,.033,5);
 }
}
// Keep the full scatter for collision, inspection and the next camera.
// These six batches receive shadows but never cast them. Compact their
// draw buffers before Three uploads the instances for each scene pass.
function groundDetailViews(scene,batches){
 const frustum=new T.Frustum(),clip=new T.Matrix4(),transform=new T.Matrix4();
 const views=batches.map(batch=>{
  const capacity=batch.instanceMatrix.count,matrices=batch.instanceMatrix.array;
  const drawMatrices=new Float32Array(matrices.length),drawColors=new Float32Array(capacity*3);
  const order=new Int16Array(capacity),bounds=[];
  let colors,total=0;
  batch.geometry.computeBoundingSphere();
  batch.boundingSphere=new T.Sphere();
  function refresh(){
   batch.visible=batch.count>0;
   if(!batch.visible)return;
   colors=batch.instanceColor.setUsage(T.DynamicDrawUsage).array;
   order.fill(-1);
   batch.boundingSphere.makeEmpty();
   for(let i=0;i<batch.count;i++){
    batch.getMatrixAt(i,transform);
    const sphere=bounds[i]??=new T.Sphere();
    sphere.copy(batch.geometry.boundingSphere).applyMatrix4(transform);
    sphere.radius+=.001;
    batch.boundingSphere.union(sphere);
   }
  }
  function draw(){
   if(!batch.visible||!batch.count)return;
   total=batch.count;
   let count=0,changed=false;
   for(let i=0;i<total;i++){
    if(!frustum.intersectsSphere(bounds[i]))continue;
    if(order[count]!==i){
     order[count]=i;changed=true;
     for(let j=0;j<16;j++)drawMatrices[count*16+j]=matrices[i*16+j];
     for(let j=0;j<3;j++)drawColors[count*3+j]=colors[i*3+j];
    }
    count++;
   }
   batch.count=count;batch.visible=count>0;
   batch.instanceMatrix.array=drawMatrices;
   batch.instanceColor.array=drawColors;
   if(changed)for(const attr of [batch.instanceMatrix,batch.instanceColor]){
    attr.clearUpdateRanges();attr.addUpdateRange(0,count*attr.itemSize);
    attr.needsUpdate=true;
   }
  }
  function restore(){
   if(!total)return;
   batch.count=total;total=0;batch.visible=true;
   batch.instanceMatrix.array=matrices;
   batch.instanceColor.array=colors;
  }
  return {refresh,draw,restore};
 });
 // The scene hook runs after the final camera pose, including for the mirror.
 scene.onBeforeRender=(renderer,world,camera)=>{
  frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  for(const view of views)view.draw();
 };
 scene.onAfterRender=()=>{for(const view of views)view.restore()};
 return ()=>{for(const view of views)view.refresh()};
}
const nearbyBushes=[];
function groundDetails(){
 const batches=[detailBatch('Bushes',384,shrub),detailBatch('Ferns',480,fern),
  detailBatch('Pebbles',384,stones),detailBatch('Reeds',348,reeds),
  detailBatch('Leaf litter',140,woodlandFloor),detailBatch('Mossy wood',72,oldWood)];
 const refreshViews=groundDetailViews(world,batches);
 const matrix=new T.Matrix4(),scale=V(),shade=C(0xffffff);
 let lastX=Infinity,lastZ=Infinity;
 function scatter(p){
  if(hypot(p.x-lastX,p.z-lastZ)<4)return;
  lastX=p.x;lastZ=p.z;nearbyBushes.length=0;
  const finds=resources.filter(n=>hypot(n.action.x-p.x,n.action.z-p.z)<54);
  for(const batch of batches)batch.count=0;
  // Stable per-cell placement without advancing the world's random stream.
  const saved=seed;
  for(let i=floor((p.x-51)/12);i<=floor((p.x+51)/12);i++)
   for(let j=floor((p.z-51)/12);j<=floor((p.z+51)/12);j++){
    seed=generation?streamSeed('understory',i,j):Math.imul(i+77,73856093)^Math.imul(j+77,19349663);
    for(let n=0;n<round(22*(generation?.vegetationDensity??1));n++){
     const x=i*12+rand(0,12),z=j*12+rand(0,12),angle=rand(0,TAU),size=rand(.54,1.31),roll=rand();
     const d=hypot(x-p.x,z-p.z);
     if(d>50||content.terrain.footpath(x,z)<2.33||content.terrain.roadDistance(x,z)<2.67)continue;
     const y=elevation(x,z),woods=noise(x/21,z/21)+.36*smooth(0,200,-x);
     const level=waterAt(x,z);
     if(y<level-.34||y>(settings.altitudes?biome.snow+4:56))continue;
     let type=y<level+.65+content.terrain.wetland(x,z)*2?3:y>(settings.altitudes?biome.trees-12:38)||roll<.2?2:roll<.68?1:0;
     const camp=campDistance(x,z)<23;
     if(camp){
      const u=x-campOrigin.x,v=z-campOrigin.z;
      if(content.terrain.pathMask(u,v)<.76||campFloors.some(b=>within(b,u,v,1))||solids.some(b=>within(b,x,z,.8)))continue;
     }
     if(content.terrain.landmarkAt(x,z,-1))continue;
     const town=content.terrain.clearing(x,z);
     if(town?!content.terrain.gardenAt(x,z,type===0?1.15:.57):type<2&&woods<-.19+roll*.21)continue;
     if(!town&&!camp&&y>0&&y<(settings.altitudes?biome.trees:39)&&content.terrain.forestCover(x,z)>.42&&roll<.19){
      type=roll<.05?5:4;
      if(type===5&&abs(elevation(x+sin(angle),z+cos(angle))-y)>.12)continue;
     }
     if(finds.some(n=>abs(n.action.x-x)<1.15&&abs(n.action.z-z)<1.15))continue;
     const batch=batches[type],limit=[48,37,29,44,23,34][type];
     if(batch.count===batch.instanceMatrix.count||d>=limit)continue;
     const k=size*(town?.83:type===1?1.32:type===0?.89:1)*(1-smooth(limit-12,limit,d));
     if(type===0&&d<19)nearbyBushes.push({x,z,r:k*.93});
     const index=batch.count++;
     matrix.makeRotationY(angle).scale(scale.set(k,k*(.85+.36*roll),k)).setPosition(x,y-.025,z);
     batch.setMatrixAt(index,matrix);
     batch.setColorAt(index,shade.setRGB(.82+.24*roll,.78+.28*size,.71+.31*roll));
    }
   }
  seed=saved;
  refreshViews();
 }
 scatter(hero.body.position);animations.push(()=>scatter(worldTools.viewpoint));
}
function trout(g){
 ball(g,0xe6d7a1,0,0,0,.104,.143,.404,rough);
 ball(g,0x4b726d,0,.059,-.012,.11,.122,.39,rough);
 for(const s of [-1,1]){
  ball(g,0xe88951,s*.088,.003,0,.024,.038,.29,smallLeaf);
  ball(g,0x202621,s*.062,.043,.275,.023,.024,.025,smallLeaf);
  mesh(g,geo([0,0,-.28,0,s*.188,-.59,0,0,-.52],null),0xb86233);
  mesh(g,geo([0,0,.14,s*.19,-.09,-.08,0,-.075,-.12],null),0xe08d4f);
 }
 mesh(g,geo([0,.09,.13,0,.26,-.12,0,.09,-.24],null),0x6a6952);
}
function fishSchools(){
 const fish=detailBatch('Trout',160,trout),matrix=new T.Matrix4(),scale=V(),tint=C(0xffffff);
 fish.material.onBeforeCompile=s=>{
  s.uniforms.seconds=waterTime;
  s.vertexShader='uniform float seconds;\n'+s.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\ntransformed.x+=.145*smoothstep(.03,.58,-position.z)*sin(11.*seconds+position.z*5.+instanceMatrix[3].z);');
 };
 const schools=content.terrain.shoals();
 function swim(t){
  const p=hero.body.position;
  fish.count=0;
  for(const [cx,cz,river] of schools){
   if((cx-p.x)**2+(cz-p.z)**2>30*30)continue;
   for(let j=0;j<5;j++){
    const a=cz*.35+cx*.11+t*(river?.43:.32)+j*.34;
    const rx=river?.52+.1*j:2.5+.34*j,rz=2.7+.3*j;
    const z=cz+rz*sin(a),x=(river?content.terrain.riverX(z):cx)+rx*cos(a);
    const level=waterAt(x,z),depth=level-elevation(x,z);
    if(depth<=swimDepth||fish.count>=fish.instanceMatrix.count)continue;
    const dz=rz*cos(a),dx=-rx*sin(a)+(river?(content.terrain.riverX(z+.5)-content.terrain.riverX(z-.5))*dz:0);
    const size=(.78+.32*cos(cx+j*9))*(1-smooth(21,29,hypot(x-p.x,z-p.z)));
    if(size<.01)continue;
    const y=level-.35-.076*j+.072*sin(t*1.5+j);
    matrix.makeRotationY(atan2(dx,dz)).scale(scale.setScalar(size)).setPosition(x,y,z);
    fish.setMatrixAt(fish.count,matrix);
    fish.setColorAt(fish.count++,tint.setHex(j%2?0xffb875:0xd9ffff));
   }
  }
  fish.visible=fish.count>0;
  if(fish.visible){fish.instanceMatrix.needsUpdate=true;fish.instanceColor.needsUpdate=true}
 }
 swim(0);animations.push(swim);
}
function valleyDetails(){
 groundDetails();fishSchools();
}

// Plan routes in half-metre cells, then remove turns wherever a straight
// walk clears the actual rotated walls. Each district shares its grid.
function segmentHits(b,x,z,u,v,margin){
 const a=(x-b.x)*b.c-(z-b.z)*b.s,k=(x-b.x)*b.s+(z-b.z)*b.c;
 const dx=(u-x)*b.c-(v-z)*b.s||1e-10,dz=(u-x)*b.s+(v-z)*b.c||1e-10;
 const w=b.w+margin,d=b.d+margin;
 const l=(-w-a)/dx,r=(w-a)/dx,t=(-d-k)/dz,f=(d-k)/dz;
 return max(0,min(l,r),min(t,f))<=min(1,max(l,r),max(t,f));
}
// Only permanent districts share grids. Detours include moving obstacles
// and are discarded after the request. Routes contain ordinary coordinates.
const districtsInUse=new Map();
let routePrev=new Int32Array(0),routeQueue=new Int32Array(0);
function streets(area){
 const cached=districtsInUse.get(area);
 if(cached){
  districtsInUse.delete(area);districtsInUse.set(area,cached);
  return cached;
 }
 const size=4*area.r+1,count=size*size;
 const index=(x,z)=>round((x-area.x+area.r)*2)+size*round((z-area.z+area.r)*2);
 const coords=i=>[area.x-area.r+(i%size)*.5,area.z-area.r+floor(i/size)*.5];
 const walls=solids.filter(b=>(!area.barrier||area.barrier(b))&&abs(b.x-area.x)<area.r+max(9,b.w+b.d)&&abs(b.z-area.z)<area.r+max(9,b.w+b.d));
 if(area.obstacles)walls.push(...area.obstacles);
 const blocked=new Uint8Array(count);
 for(let i=0;i<size;i++){
  blocked[i]=blocked[count-1-i]=blocked[i*size]=blocked[i*size+size-1]=1;
 }
 if(area.local)for(let i=0;i<count;i++){
  const [x,z]=coords(i);
  if((area.walkHeight||elevation)(x,z)<=waterAt(x,z))blocked[i]=1;
 }
 // Rasterise each rotated footprint only inside its bounding rectangle.
 const n=Math.ceil(area.r*.25),bins=new Array(n*n);
 const bin=u=>clamp(floor(u/16),0,n-1);
 for(const b of walls){
  const u=(b.x-area.x+area.r)*2,v=(b.z-area.z+area.r)*2;
  const w=2*(b.w+.37),d=2*(b.d+.37);
  const rx=w*abs(b.c)+d*abs(b.s),rz=w*abs(b.s)+d*abs(b.c);
  for(let j=bin(v-rz);j<=bin(v+rz);j++)for(let i=bin(u-rx);i<=bin(u+rx);i++)
   (bins[j*n+i]??=[]).push(b);
  const right=min(size-1,u+rx),bottom=min(size-1,v+rz);
  for(let j=max(0,floor(v-rz));j<=bottom;j++)for(let i=max(0,floor(u-rx));i<=right;i++){
   const k=j*size+i;
   if(within(b,...coords(k),.37))blocked[k]=1;
  }
 }
 // Bucket the same .37 m raster bounds in 8 m squares. The narrower
 // .31 m swept segment still uses the exact test at rotated corners.
 // Clamp outsiders to edge bins so starts beyond the grid also collide.
 function clear(a,b){
  const x=a[0],z=a[1],u=b[0],v=b[1];
  const left=bin((min(x,u)-area.x+area.r)*2),right=bin((max(x,u)-area.x+area.r)*2);
  const near=bin((min(z,v)-area.z+area.r)*2),far=bin((max(z,v)-area.z+area.r)*2);
  for(let j=near;j<=far;j++)for(let i=left;i<=right;i++){
   const list=bins[j*n+i];
   if(list)for(const w of list)if(segmentHits(w,x,z,u,v,.31))return false;
  }
  return true;
 }
 function path(start,end,sweep=area.local){
  if(clear(start,end))return [end];
  function nearest(p){
   const i=index(...p);
   for(const j of [i,i+1,i-1,i+size,i-size,i+size+1,i-size-1,i+size-1,i-size+1])
    if(!blocked[j]&&clear(p,coords(j)))return j;
   return -1;
  }
  const first=nearest(start),last=nearest(end);
  if(first<0||last<0)return [];
  // Searches are synchronous and never retain the scratch buffers.
  if(routePrev.length<count){
   routePrev=new Int32Array(count);routeQueue=new Int32Array(count);
  }
  const prev=routePrev.fill(-1,0,count),q=routeQueue;
  let tail=1;q[0]=first;
  prev[first]=first;
  for(let i=0;i<tail&&prev[last]<0;i++){
   const j=q[i];
   for(const next of [j+1,j-1,j+size,j-size]){
    if(blocked[next]||prev[next]!==-1||sweep&&!clear(coords(j),coords(next)))continue;
    prev[next]=j;q[tail++]=next;
   }
  }
  if(prev[last]===-1)return [];
  const route=[end];
  let anchor=end;
  for(let j=last;;j=prev[j]){
   const next=j===first?start:coords(prev[j]);
   if(!clear(anchor,next)){anchor=coords(j);route.push(anchor)}
   if(j===first)break;
  }
  route.reverse();
  // Two clear half-metre cells can straddle the very tip of a rotated
  // wall. Validate the much shorter smoothed route before handing it to
  // a walker. Only pay for a swept search if that ambiguity arose.
  if(!sweep&&route.some((q,i)=>!clear(i?route[i-1]:start,q)))return path(start,end,true);
  return route;
 }
 const grid={path,walls};
 if(!area.local){
  districtsInUse.set(area,grid);
  if(districtsInUse.size>8)districtsInUse.delete(districtsInUse.keys().next().value);
 }
 return grid;
}
const shifts={
 camp:{stay:[7,16],stops:[3,6]},
 shopkeeper:{stay:[42,78],stops:[1,2]},
 guard:{stay:[38,67],stops:[1,2]},
 farmer:{stay:[29,55],stops:[1,2]},
 civilian:{stay:[13,28],stops:[2,4]}
};
function resident(npc,name,job,role,base,patrol,speed,angle=0,line=''){
 const camp=role==='camp',area=content.districtFor(role);
 const shift=shifts[role];
 npc.body.position.y=elevation(npc.body.position.x,npc.body.position.z);
 npcs.push(Object.assign(npc,{name,job,role,base,patrol,speed,angle,line,area,
  state:camp?'roaming':'home',wait:camp?rand(0,3):rand(3,shift.stay[1]),
  stops:camp?floor(rand(1,5)):0,path:[],last:camp?0:-1}));
}
function updateResident(a,dt){
 const p=a.body.position,player=hero.body.position,dist=p.distanceTo(player);
 a.body.visible=dist<73;
 if(a.area.type==='castle'&&dist>100&&!a.plan)return;
 const shift=a.shift||shifts[a.role];
 let moved=0;
 if(dist<1.38&&a.body.visible&&a.wait>0&&!a.path.length&&(!a.awareness||a.awareness.allied)){
  turn(a.body,player.x-p.x,player.z-p.z,dt);
 }else if(a.wait>0){
  a.wait-=dt;
  if(a.state==='home')turn(a.body,sin(a.angle),cos(a.angle),dt);
 }else{
  if(!a.path.length){
   // The two guards at each gate alternate patrols.
   if(a.area.type!=='castle'&&a.role==='guard'&&a.state==='home'&&npcs.some(b=>b!==a&&b.role==='guard'&&b.base[0]===a.base[0]&&b.state!=='home')){
    a.wait=rand(6,12);return;
   }
   if(a.state==='home')a.stops=floor(rand(shift.stops[0],shift.stops[1]+1));
   let target=a.base;
   if(a.stops>0){
    a.state='roaming';a.stops--;
    a.last=(a.last+1+floor(rand(0,a.patrol.length-1)))%a.patrol.length;
    target=a.patrol[a.last];
   }else a.state='returning';
   a.path=streets(a.area).path([p.x,p.z],target);
   if(!a.path.length){diagnostics.path(a,false,'resident route');a.wait=2;return}
  }
  const [x,z]=a.path[0],dx=x-p.x,dz=z-p.z,d=hypot(dx,dz);
  moved=min(a.speed*dt,d);
  if(d>.001){
   turn(a.body,dx,dz,dt);
   p.x+=dx*moved/d;p.z+=dz*moved/d;
   p.y=(a.area.walkHeight||elevation)(p.x,p.z);
  }
  if(d<=moved+.001){
   a.path.shift();
   if(!a.path.length){
    if(a.state==='returning'){
     a.state='home';a.wait=rand(...shift.stay);
    }else a.wait=rand(1.2,4.3);
   }
  }
 }
 if(a.body.visible||worldTools.free&&p.distanceToSquared(worldTools.viewpoint)<70*70)a.animate(time,dt,moved,moved/dt,a.role==='farmer'&&a.task==='work'&&a.state==='home'&&dist>1.38);
 if(a.body.visible&&a.area.type==='castle'&&a.role==='shopkeeper'&&a.state==='home'&&dist>1.38)
  a.rig.parts[1].upper.rotation.x=-.8+.28*sin(time*4);
}

// Activity destinations are ordinary walkable points in the resident's district.
const publicSeats=[],trades=[];
function publicSeat(item,saveId){
 const angle=new T.Euler().setFromQuaternion(item.getWorldQuaternion(new T.Quaternion()),'YXZ').y;
 const seat={item,saveId,angle,at:point(item,0,.79)};
 publicSeats.push(seat);
 return seat;
}
function insidePlot(b,u,v){return [b.x+u*b.c+v*b.s,b.z-u*b.s+v*b.c]}
function choosePlace(a,points,used=[],sleep=false){
 const grid=streets(a.area);
 for(const pt of points){
  if(used.some(q=>hypot(q[0]-pt[0],q[1]-pt[1])<(sleep?1.32:1.04)))continue;
  if(grid.walls.some(b=>within(b,...pt,.37))||!grid.path(a.base,pt).length)continue;
  used.push(pt);return pt;
 }
}
function roomPlaces(b){
 const choices=[];
 for(const z of [-.89,.58,-1.69,1.58])for(const x of [-.76,.78,0,-1.51,1.52])choices.push(insidePlot(b,x,z));
 return choices;
}
function dailyIntent(a){
 const h=climate.hour,night=h>=22||h<6;
 if(a.schedule)return a.schedule(h);
 if(a.role==='guard'){
  const p=a.body.position;
  const threat=monsters.find(n=>n.body.visible&&vulnerable(n)&&!n.vitals.downUntil&&p.distanceTo(n.body.position)<13&&
   !streets(a.area).walls.some(b=>b.h>1.3&&segmentHits(b,p.x,p.z,n.body.position.x,n.body.position.z,0)));
  a.threat=threat;
  if(threat){
   const q=threat.body.position,d=max(0,1-2.2/max(.1,p.distanceTo(q)));
   return ['alarm',[mix(p.x,q.x,d),mix(p.z,q.z,d)]];
  }
  const post=night&&a.relief?a.relief.post:a.post;
  if(a.base!==post){a.base=post;a.handover=time+12}
  if(time<a.handover)return ['watch',post];
  return ['duty'];
 }
 if(night||h<8&&a.role==='shopkeeper')return ['sleep',a.bed];
 if(climate.rain>.28)return ['shelter',a.bed];
 if(h>=12&&h<13&&a.job!=='Innkeeper')return ['meal',a.lunch];
 if(h>=19&&a.job==='Innkeeper')return ['serving',a.base];
 if(h>=19&&floor(h-19)===a.slot%3&&a.supper)return ['supper',a.supper];
 if(h>=17&&a.role==='farmer'||h>=19&&a.role!=='camp')return ['evening',a.bed];
 return ['work'];
}
function scheduleResident(a){
 const [task,goal]=dailyIntent(a),p=a.body.position;
 if(a.verge||a.detour)return;
 const changed=a.task!==task;
 if(!changed&&(!goal||a.plan&&hypot(goal[0]-a.plan[0],goal[1]-a.plan[1])<1.6))return;
 a.task=task;a.plan=goal;a.chat=null;a.sleeping=false;a.seated=false;
 a.speed=task==='alarm'?3.76:task==='shelter'?3.24:a.walkSpeed;
 if(!goal&&!a.started){a.started=true;return}
 a.started=true;
 const dest=goal||a.base;
 a.path=streets(a.area).path([p.x,p.z],dest);
 if(!a.path.length)diagnostics.path(a,false,'daily schedule');
 a.state='returning';a.wait=0;a.stops=0;
}
function atPlan(a){
 const p=a.body.position;
 return a.plan&&!a.verge&&!a.detour&&!a.path.length&&hypot(p.x-a.plan[0],p.z-a.plan[1])<.17;
}
function prepareResident(a){
 scheduleResident(a);
 const reached=atPlan(a);
 a.sleeping=!!reached&&a.task==='sleep';
 a.seated=!!reached&&a.task==='meal'&&!!a.seat&&resting?.item!==a.seat.item&&
  hypot(a.plan[0]-a.seat.at[0],a.plan[1]-a.seat.at[1])<.17;
 if(a.roll)a.roll.visible=a.sleeping;
 if(a.rig.hammer)a.rig.hammer.visible=a.task==='work'&&a.state==='home'&&!a.detour;
 const {base,cape,tool,sh}=a.rig;
 base.rotation.x=0;base.position.x=base.position.z=0;a.rig.chest.rotation.z=0;
 if(tool)tool.visible=!a.sleeping&&!a.seated&&(a.role!=='farmer'||a.task==='work');
 if(a.role==='camp')cape.visible=!a.sleeping&&!a.seated;
 sh.visible=!a.sleeping;
 if(reached)a.wait=2;
 else if(a.plan&&!a.path.length&&!a.detour&&!a.verge&&time>=(a.retryPlan||0)){
  a.retryPlan=time+2;
  const p=a.body.position;
  a.path=streets(a.area).path([p.x,p.z],a.plan);a.wait=0;
 }
}
function dailyPose(a,dt){
 if(a.rig.distant||a.verge||a.detour)return;
 if(!a.body.visible&&(!worldTools.free||a.body.position.distanceToSquared(worldTools.viewpoint)>70*70))return;
 const {base,parts,chest,head}=a.rig,p=a.body.position;
 const t=time+(a.slot||0)*1.77;
 if(a.threat){
  const q=a.threat.body.position;
  turn(a.body,q.x-p.x,q.z-p.z,dt);
  parts[1].upper.rotation.x=-1.05;parts[1].lower.rotation.x=-.37;
  return;
 }
 if(a.path.length){
  // Lean into a turn without twisting the legs away from the walking direction.
  const [x,z]=a.path[0],delta=atan2(x-p.x,z-p.z)-a.body.rotation.y;
  head.rotation.y+=.36*sin(delta);
  chest.rotation.z=-.09*sin(delta);
  return;
 }
 if(a.sleeping||a.seated){
  const sleep=a.sleeping,camp=a.role==='camp';
  a.body.rotation.y=sleep?a.bearing:a.seat.angle;
  const height=camp?.51:a.mattress?.96:.33;
  base.position.set(sleep?(camp?-1.31:a.mattress?1.43:0):0,sleep?height+.008*sin(t*1.8):.65,sleep?0:-.775);
  base.rotation.x=sleep?-PI/2:0;
  chest.rotation.set(sleep?.02:.12,0,0);
  head.rotation.x=sleep?.14:.05;
  for(const arm of parts){
   arm.thigh.rotation.x=sleep?-.04:-1.38;arm.shin.rotation.x=sleep?.08:1.41;
   arm.foot.rotation.x=sleep?.24:-.04;arm.upper.rotation.x=sleep?.03:-.47;
   arm.lower.rotation.x=sleep?-.15:-.88;
  }
  if(a.seated&&a.seat.height!=null)poseBenchRest(a,time);
  return;
 }
 if(a.role==='guard')return;
 if(a.chat&&a.chat.chat===a&&time<a.chatEnd){
  const q=a.chat.body.position;
  turn(a.body,q.x-p.x,q.z-p.z,dt);
  head.rotation.x=.1*sin(time*4);
  parts[0].upper.rotation.x=-.28-.23*sin(t*3);
  parts[0].lower.rotation.x=-1.03+.26*sin(t*4);
  return;
 }
 if(a.wait<=0)return;
 if(a.task==='meal')content.faceMeal(a,dt);
 if(a.job==='Smith'&&a.task==='work')turn(a.body,1.8,1.6,dt);
 if(time>(a.nextChat||0)&&(a.task!=='work'||a.role==='civilian')){
  a.nextChat=time+4;
  const friend=npcs.find(b=>b!==a&&b.area===a.area&&b.role!=='guard'&&!b.sleeping&&!b.seated&&
   b.wait>0&&!b.path.length&&!b.detour&&!b.verge&&!(b.chatEnd>time)&&p.distanceTo(b.body.position)<2.7&&
   !streets(a.area).walls.some(o=>o.h>1.3&&segmentHits(o,p.x,p.z,b.body.position.x,b.body.position.z,.03)));
  if(friend){
   a.chat=friend;friend.chat=a;
   for(const b of [a,friend]){b.chatEnd=time+4;b.nextChat=time+18;b.wait=max(4,b.wait)}
  }
 }
 const work=a.state==='home'&&(a.task==='work'||a.task==='serving');
 const wave=.5+.5*sin(t*(a.job==='Smith'?4.4:2.5));
 if(a.task==='meal'||a.task==='supper'){
  parts[1].upper.rotation.x=-.59;parts[1].lower.rotation.x=-.72-1.42*wave;
 }else if(work&&a.role==='shopkeeper'){
  const strike=a.job==='Smith'||a.job==='Sawyer';
  chest.rotation.x+=wave*(strike?.35:.12);
  for(const arm of parts){
   arm.upper.rotation.x=strike&&arm.s>0?-1.95+1.53*wave:-.48-.24*wave;
   arm.lower.rotation.x=-.68+.34*wave;
   if(a.job==='Potter'||a.job==='Baker')arm.upper.rotation.z=-arm.s*.19;
  }
 }else if(a.role!=='farmer'){
  chest.rotation.y+=.09*sin(t*.9);head.rotation.y+=.24*sin(t*.72);
 }
}
function openTrades(){
 for(const {door} of trades){
  const open=climate.hour>=8&&climate.hour<door.hours;
  if(door.business!==open){door.business=open;door.open=open}
 }
}

// Visit the market and inn between stretches of the road. Use street paths
// inside the gates and only pause at destinations, not at every bend.
function visitingRoute(n,area,stops){
 const route=n.route.slice(0,25),returnPath=route.slice(1,-1).reverse();
 const visits=new Map();
 for(const [point,activity] of [...stops,[route.at(-1),null]]){
  const leg=streets(area).path(route.at(-1),point);
  if(!leg.length)continue;
  route.push(...leg);
  if(activity)visits.set(route.length-1,activity);
 }
 n.route=route.concat(returnPath);n.visits=visits;
}
function visitorStop(a,dt){
 if(!a.visits)return false;
 const p=a.body.position,[x,z]=a.route[a.index],visit=a.visits.get(a.index);
 a.body.visible=p.distanceTo(hero.body.position)<86;
 if(!visit||hypot(p.x-x,p.z)>.17)return false;
 if(visit==='market'&&(climate.hour<8||climate.hour>=19||climate.rain>.3)){
  a.index++;return true;
 }
 if(a.stopTime===undefined)a.stopTime=visit==='inn'?18:9;
 a.stopTime-=dt;
 if(a.stopTime<=0&&!(visit==='inn'&&(climate.rain>.3||climate.hour<6||climate.hour>=22))){
  a.stopTime=undefined;a.index++;return true;
 }
 a.animate(time,dt,0,0);
 turn(a.body,0,-1,dt);
 if(visit==='inn')a.rig.parts[1].lower.rotation.x=-1.24-.83*sin(time*1.7);
 return true;
}
function marketHours(stall,width,z,y){
 const cover=group(stall,0,y,z);
 box(cover,tim(0x75472b),0,0,0,width,1.21,.084);
 for(const k of [-1,1])box(cover,walnut,0,k*.46,.058,width,.1,.09);
 for(let i=-4;i<=4;i++)box(cover,walnut,i*width/10,0,.048,.024,1.21,.029);
 pack(cover);
 animations.push(()=>cover.visible=climate.hour<8||climate.hour>=19);
}
function marketMeal(){
 if(climate.hour<8||climate.hour>=19)displayMessage('Market closed','The stalls open at eight.',3);
 else content.meal();
}

// A world registers the seat once, then assigns a resident by stable ID.
// The player can take a free place even while its regular is on the way.
function seatInteraction(item,id,{offset=.2,range=1.55,height,label='Sit on bench',onSit}={}){
 const seat=publicSeat(item,id);
 seat.height=height;
 const spot=interact(item,0,offset,range,label,()=>{
  beginRest(item,false);
  if(resting?.item===item)onSit?.();
 });
 spot.furniture=true;
 spot.available=()=>!seat.owner?.seated;
 return seat;
}

// Height and offset are in the actor's local space.
function seatRig(n,y,offset=0){
 n.rig.base.position.set(0,y,offset);
 const bend=Math.acos(clamp((y-.47)/.423,-1,1));
 for(const arm of n.rig.parts){
  arm.thigh.rotation.set(-bend,0,.046*arm.s);
  arm.shin.rotation.set(bend,0,0);arm.foot.rotation.x=0;
 }
}

// Keep the collision position on the approach while the hips rest on the board.
function poseBenchRest(n,t){
 const {body,rig,seat}=n,phase=t*.68+(n.slot||0);
 const y=(seat.item.getWorldPosition(V()).y+seat.height-body.position.y)/body.scale.y+.122;
 seatRig(n,y,-.79/body.scale.z);
 rig.head.rotation.set(.04+.045*sin(phase*1.7),.32*sin(phase),0);
 rig.chest.rotation.x=.12+.03*sin(phase*.8);
}

// Timed appointments take precedence over breaks. Worlds supply duties,
// workplaces and optional waypoints. The ordinary street planner does the walking.
function residentRoutine(n,{centre,alertRadius=13,returnRadius=65,wake=6,bedtime=22,
 meal,evening=19,leisure='evening',bench,duty,work,rainLimit=.3}){
 n.walkSpeed??=n.speed;
 if(bench){
  const seat=publicSeats.find(s=>s.saveId===bench.id);
  if(!seat||seat.owner&&seat.owner!==n)throw Error('Missing or assigned seat '+bench.id);
  n.seat=seat;seat.owner=n;
 }
 n.schedule=h=>{
  const p=n.body.position;
  if(centre&&combatants.some(e=>{
   if(!fighting(e)||e.vitals.downUntil)return false;
   const q=e.body.position;
   return p.distanceToSquared(q)<alertRadius**2||
    n.task==='shelter'&&abs(q.y-p.y)<12&&hypot(q.x-centre.x,q.z-centre.z)<returnRadius;
  }))return ['shelter',n.base];
  if(h<wake||h>=bedtime)return ['sleep',n.bed];
  const required=duty?.(h);
  if(required)return required;
  const player=hero.body.position;
  if(meal&&h>=meal.from&&h<meal.to){
   const [x,z]=n.supper;
   const busy=abs(player.y-meal.floor)<1.32&&hypot(player.x-x,player.z-z)<.64;
   return busy?['Waiting for supper',n.base]:['supper',n.supper];
  }
  if(h>=evening)return n.hearth?[leisure,n.hearth]:['evening',n.base];
  if(climate.rain>rainLimit)return ['shelter',n.base];
  if(bench&&bench.hours.some(([from,to])=>h>=from&&h<to)){
   const {item,at}=n.seat;
   if(resting?.item!==item&&(n.seated||hypot(player.x-at[0],player.z-at[1])>.8))
    return bench.approach?.(p)??['meal',at];
  }
  return work?.(h)??['work',n.base];
 };
}

// Two guards share a post. The outgoing guard waits for a physical handover,
// even across a clock jump. Patrol index and task are ordinary saved fields.
function watchRotation(guards,{stations,owner,route,startIndex=0,inside}){
 if(guards.length!==2||stations.length!==2||!route[startIndex])throw Error('Invalid watch rotation');
 guards.forEach((n,i)=>{
  const {post,foot}=stations[i],other=guards[1-i];
  n.walkSpeed??=n.speed;
  n.schedule=h=>{
   const here=inside(n.body.position);
   if(owner(h)===i||here&&!(other.task==='Lookout'&&atPlan(other))){
    if(here||n.task==='Lookout'||n.task==='Relief'&&atPlan(n))return ['Lookout',post];
    return ['Relief',foot];
   }
   if(here||n.task==='Descending'&&!atPlan(n))return ['Descending',foot];
   if(n.task!=='Patrol')n.index=n.task?0:startIndex;
   else if(atPlan(n))n.index=(n.index+1)%route.length;
   return ['Patrol',route[n.index]];
  };
 });
}

// Visiting traders walk the same two turns in reverse when their stall closes.
function marketSeller(n,{opens,closes,arrival=opens,away,bend,cross,post,awayTask='Off duty',rainLimit=.3}){
 n.schedule=h=>{
  // Advance on reaching each turn, even when a detour doubles back.
  const incoming=h>=arrival&&h<closes;
  const task=n.task;
  if(incoming){
   if(task===awayTask||task==='Walking to market'&&!atPlan(n))
    return ['Walking to market',bend];
   if(task==='Walking to market'||task==='Leaving the green'||task==='Taking the lane'&&!atPlan(n))
    return ['Taking the lane',cross];
   return [climate.rain>rainLimit?'Under the awning':'Market stall',post];
  }
  if(task==='Market stall'||task==='Under the awning'||task==='Packing up'&&!atPlan(n))
   return ['Packing up',cross];
  if(task==='Packing up'||task==='Taking the lane'||task==='Leaving the green'&&!atPlan(n))
   return ['Leaving the green',bend];
  return [awayTask,away];
 };
 n.walkSpeed??=n.speed;
 n.openHour=opens;
 Object.defineProperty(n,'closeHour',{get:()=>n.task==='Market stall'&&atPlan(n)?closes:0});
}

// Customer orders are separate from walk-up stock. The world's visual layer
// can use the returned task labels and carried() to show the exchange.
// Road includes the outer approach, ending one leg short of the counter.
function marketVisit(n,{supplier,goods,road,home,counter,start=-1,delay=0,opens,closes,
 tour=[],dwell=()=>15,returnDelay=60,stay,rainLimit=.3}){
 if(!supplier||!road.length||start>road.length||stay&&(!stay.bed||!stay.bar))throw Error('Invalid market visit for '+n.name);
 n.walkSpeed??=n.speed;
 n.handover=delay;
 const coming='Walking to market',choosing='Choosing '+goods,paying='Buying '+goods,packed='Packing '+goods;
 const leaving='Heading home',away='Beyond the fields',lodging=stay?.label??'At the inn',browse='Browsing the green';
 function stop(i){
  if(i>=tour.length)return depart(true);
  const [x,z]=tour[i];
  if(npcs.some(other=>other!==n&&other.task===browse&&other.plan&&
   hypot(other.plan[0]-x,other.plan[1]-z)<1))return stop(i+1);
  n.index=i;
  n.handover=0;
  return [browse,[x,z]];
 }
 // An arrival window can cross midnight or end on the same day.
 function arrivalHours(h){
  if(!stay)return h>=opens-.34&&h<closes-.54&&climate.rain<=rainLimit;
  return stay.arrival>stay.lastArrival?h>=stay.arrival||h<stay.lastArrival:h>=stay.arrival&&h<stay.lastArrival;
 }
 const next=()=>n.index<road.length?[coming,road[n.index]]:[choosing,counter];
 function depart(loaded,from=road.length){
  n.index=from;
  n.handover=loaded?1:0;
  return [leaving,road[n.index-1]||home];
 }
 function finish(loaded){
  if(!stay)return loaded?stop(0):depart(false);
  n.handover=loaded?1:0;
  return [lodging,stay.bar];
 }
 // index, task, handover and the actual path all survive Continue.
 // Never count a detour or a plan assignment as a completed stop.
 n.schedule=h=>{
  const {task}=n,there=atPlan(n),night=stay&&(h>=stay.sleep||h<stay.wake);
  if(n.verge||n.detour)return [task,n.plan];
  if(!task&&start>=0){n.index=start;return next()}
  if(!task||task===away){
   if(!arrivalHours(h)||time<(n.handover||0))return [away,home];
   n.index=0;n.handover=0;
   return next();
  }
  const closed=climate.rain>rainLimit||h>=closes||h<opens-.35;
  if(task===coming){
   if(closed&&!stay)return depart(false,n.index);
   if(there)n.index++;
   if(n.index===road.length)n.handover=time;
   return next();
  }
  if(task===choosing||task===paying){
   if(closed)return finish(false);
   const ready=supplier.task==='Market stall'&&atPlan(supplier)&&canTrade(supplier);
   if(task===choosing){
    if(!there||!ready)return time-(n.handover||0)>40?finish(false):[choosing,counter];
    n.handover=time;
    return [paying,counter];
   }
   if(!there||!ready)return finish(false);
   if(time-n.handover<5.4)return [paying,counter];
   n.handover=time;
   return [packed,counter];
  }
  if(task===packed)return time-n.handover<3.7?[packed,counter]:finish(true);
  if(task===browse){
   if(closed||!there&&!n.path.length)return depart(true);
   if(there&&!n.handover)n.handover=time+dwell(n.index);
   if(n.handover&&time>=n.handover)return stop(n.index+1);
   return [task,n.plan];
  }
  if(stay&&(task===lodging||task==='sleep')){
   if(night)return ['sleep',stay.bed];
   if(task==='sleep'||h<stay.arrival)return depart(n.handover);
   return [lodging,stay.bar];
  }
  if(task===leaving){
   if(there)n.index--;
   if(n.index>=0)return [leaving,road[n.index-1]||home];
   // Unload only beyond the boundary and the actor draw distance.
   n.index=0;n.handover=time+returnDelay;
   return [away,home];
  }
 };
 const carried=()=>n.task===packed||n.task===browse||(n.task===leaving||n.task===lodging||n.task==='sleep')&&!!n.handover;
 return {browse,carried,paying,packed,lodging};
}

// Display the local goods in the customer's hand until they reach the inn.
function marketExchange(n,{carried,paying,packed,lodging},side,angle,makeGoods){
 const {parts,chest,head}=n.rig;
 const hand=parts.find(p=>p.s===side);
 const order=group(hand.lower,0,-.32,.01);
 order.name='Market order';
 const coin=group(hand.lower,0,-.32,.01);
 coin.name='Payment';
 rod(coin,metal(0xffcb43),0,.085,.043,.071,.028,.071,12).rotation.x=.74;
 pack(coin,false);
 makeGoods(order);
 pack(order,false);
 order.visible=coin.visible=false;
 animations.push(t=>{
  const near=n.body.visible&&!n.rig.distant&&!n.sleeping;
  const payingNow=n.task===paying&&atPlan(n),receiving=n.task===packed&&atPlan(n);
  const age=t-n.handover;
  order.visible=near&&carried()&&!(n.task===lodging&&atPlan(n));
  coin.visible=near&&payingNow&&age>1.3&&age<4.2;
  if(!near||!order.visible&&!payingNow)return;
  // Offer the coin, then lift the order from the same corner. Counter
  // stock is for walk-up trade and is never decremented by an order.
  const reach=payingNow?smooth(1.34,3,age):receiving?1-smooth(.2,1.87,age):0;
  if(payingNow||receiving){
   n.body.rotation.y=angle+PI;
   chest.rotation.set(.066+.174*reach,0,0);
   head.rotation.set(.134+.18*sin(age*1.7),side*.335,0);
  }
  reachWithHand(n,hand,.39+.264*reach,1.099+.404*reach,chest.rotation.x);
  order.rotation.x=coin.rotation.x=-chest.rotation.x-hand.upper.rotation.x-hand.lower.rotation.x;
 });
 return order;
}

// Permanent room records, indexed by the world's existing spatial lookup.
// A room uses a roomBox shell, an optional attached wing and a doubleDoor.
// All dimensions here are in metres. A shelter query may omit y for rain.
function roomQueries(nearby,accept=()=>true){
 function shelter({x,z,y}){
  for(const lot of nearby(x,z)){
   const rooms=lot.rooms;
   if(!rooms||!accept(lot))continue;
   for(const {shell,wing} of rooms){
    if(y>(shell.roofTop??shell.base+shell.h))continue;
    if(within(shell,x,z)||wing&&within(wing,x,z))return shell;
   }
  }
 }
 function floorAt(x,z,y,treads=false){
  const shell=shelter({x,z,y});
  if(shell?.room?.flights)return flightFloor(shell.room,{x,y,z},treads);
  if(!shell?.stair)return shell?.base;
  return step(shell.stair,x,z,y).height;
 }
 function camera(p,ray,target,want){
  for(const lot of nearby(p.x,p.z)){
   const rooms=lot.rooms;
   if(rooms)for(const r of rooms)want=roomClearance(r,p,ray,target,want);
  }
  return max(.12,want);
 }
 // Reuse the engine's oriented stair lane and continuous walking surface.
 // An explicit landing threshold keeps a hop on the lower storey.
 function step(stair,x,z,y=stair.base){
  const q=stairPosition(stair,x,z,y);
  if(!q.lane)q.height=stair.base+(y>stair.base+stair.landing?stair.rise:0);
  return q;
 }
 function stairs(shell,{edge,run,rise,landing=rise/2,jump}){
  const {x,z,c,s,base}=shell;
  const stair=shell.stair={x,z,c,s,base,edge,run,rise,landing,heights:[0,rise]};
  if(jump!=null)shell.jumpCeiling=p=>{
   const q=step(stair,p.x,p.z,p.y);
   if(!q.lane)return q.height+jump;
  };
  return stair;
 }
 function furniture(spot,shell,level=0,tolerance=.64){
  const available=spot.available;
  spot.available=q=>shelter(q)===shell&&abs(q.y-shell.base-level)<tolerance&&(!available||available(q));
  spot.furniture=true;
 }
 return {shelter,floorAt,camera,stairs,furniture};
}

function roomEntrance(hinges,shell,{entry=0,width,height,id,finish,label,depth=shell.d,open=false,margin=.51}){
 // Keep the timer's parent live while streamed leaves are out of sight.
 const head=group(group(hinges),entry,0,depth);
 head.scale.y=height/2.88;
 const door=doubleDoor(head,0,width,open,id,finish);
 door.gate.h=height;
 const use=spots.find(a=>a.door===door);
 if(label)use.label=()=>label(door.open||door.passing);
 use.available=q=>abs(q.y-shell.base)<1.17&&abs((q.x-shell.x)*shell.c-(q.z-shell.z)*shell.s-entry)<width+margin;
 return {shell,hinges,door,height,entryX:entry};
}

// Test the actual lens volume against lintels, furniture and the stair void.
// cameraInset is optional local clearance for projecting trim or masonry.
function roomClearance(r,p,ray,target,want){
  const {shell:b,door}=r;
  if(!within(b,p.x,p.z,want+.6)&&!(r.wing&&within(r.wing,p.x,p.z,want+.6)))return want;
  const u=(p.x-b.x)*b.c-(p.z-b.z)*b.s,v=(p.x-b.x)*b.s+(p.z-b.z)*b.c;
  const dx=ray.x*b.c-ray.z*b.s,dz=ray.x*b.s+ray.z*b.c;
  // Test the lintel from both directions, including the gallery overhang.
  const gate=(b.d-v)/dz;
  if(gate>0&&gate<want+.3&&abs(u+gate*dx-(r.entryX||0))<door.gate.w+.2&&target.y+gate*ray.y>b.base+r.height-.21)
   want=min(want,gate-.38);
  if(!within(b,p.x,p.z)&&!(r.wing&&within(r.wing,p.x,p.z)))return want;
  // Once through the entrance, frame the player from the room side.
  // A camera beyond a narrow jamb hides most of a diagonal view.
  if(gate>.73&&gate<want+.47&&abs(u+gate*dx-(r.entryX||0))<door.gate.w+.35)
   want=min(want,gate-.44);
  if(r.screens){
   for(const a of r.screens){
    if(a.minFeet!=null&&a.minFeet===a.maxFeet)continue;
    const up=a.minFeet??a.base;
    if(target.y+max(0,want*ray.y)<up-.08||target.y+min(0,want*ray.y)>a.base+a.h+.48)continue;
    const x=(p.x-a.x)*a.c-(p.z-a.z)*a.s,z=(p.x-a.x)*a.s+(p.z-a.z)*a.c;
    const vx=ray.x*a.c-ray.z*a.s||1e-8,vz=ray.x*a.s+ray.z*a.c||1e-8;
    const margin=a.h>2.2?.27:.2;
    const l=(-a.w-margin-x)/vx,h=(a.w+margin-x)/vx,beg=(-a.d-margin-z)/vz,end=(a.d+margin-z)/vz;
    // A steep view can enter a lintel from below even when the aim
    // point is already between its jambs. Clip all three axes together.
    const vy=ray.y||1e-8,lo=(up-.04-target.y)/vy,hi=(a.base+a.h+.39-target.y)/vy;
    const hit=max(min(l,h),min(beg,end),min(lo,hi));
    if(hit>0&&hit<min(max(l,h),max(beg,end),max(lo,hi)))want=min(want,hit-.22);
   }
   // The knee braces at the eaves project a full metre into the
   // smaller rooms. Shorten the boom before its lens grazes a beam.
   if(!r.wing){
    const reach=target.y+max(0,ray.y*want)-b.base;
    const inset=.534+.503*smooth(b.h-1.42,b.h-.77,reach);
    for(const [a,da,l] of [[u,dx,b.w],[v,dz,b.d]]){
     const t=(l-inset-(da>0?a:-a))/max(.0001,abs(da));
     if(t>0||abs(da)>.38)want=min(want,max(.17,t));
    }
   }
   if(gate>0&&gate<want+.68&&abs(u+gate*dx-(r.entryX||0))<door.gate.w+.57)
    want=min(want,gate-.68);
  }
  if(r.ceiling&&ray.y>0)want=min(want,(b.base+r.ceiling-.46-target.y)/ray.y);
  if(r.flights)return galleryCamera(r,u,v,dx,dz,ray,target,want);
  const stair=b.stair;
  if(!stair)return want;
  // The cut-out follows the whole flight. Keep a shoulder camera off the
  // treads and out of the landing while looking either way up the stairs.
  for(let t=.12;t<want+.15;t+=.1){
   const x=u+dx*t,z=v+dz*t,y=target.y+t*ray.y-b.base;
   const lane=x>stair.edge+.09&&abs(z)<stair.run-.04;
   const extra=r.cameraInset?.(x,y,z,t);
   if(extra){want=min(want,t-extra);break}
   const blocked=lane?y<stair.rise*(.5-z/(2*stair.run))+.21:
    y>stair.rise-.49&&y<stair.rise+.18;
   const partition=y>stair.rise&&r.upperWalls?.some(w=>w.minFeet!==w.maxFeet&&within(w,p.x+ray.x*t,p.z+ray.z*t,.14));
   if(blocked||y>b.h-.47||partition){want=min(want,t-.13);break}
  }
  return want;
}

// Staggered flights can face opposite ways. Tread mode gives a planted
// foot the exact visible step, while ordinary walking stays continuous.
function flightFloor(r,p,treads){
 const b=r.shell;
 const x=(p.x-b.x)*b.c-(p.z-b.z)*b.s,z=(p.x-b.x)*b.s+(p.z-b.z)*b.c;
 for(const f of r.flights){
  if(x<f.left||x>f.right||abs(z)>f.run)continue;
  const t=.5-f.sign*z/(2*f.run);
  return b.base+f.low+f.rise*(treads?Math.ceil(t*f.n)/f.n:t);
 }
 return b.base+r.rise*clamp(Math.round(((p.y??b.base)-b.base)/r.rise),0,r.flights.length);
}
function galleryCamera(r,u,v,dx,dz,ray,target,want){
 for(let d=.09;d<want+.19;d+=.09){
  const x=u+dx*d,z=v+dz*d,y=target.y+ray.y*d-r.shell.base;
  if(y>r.ceiling-.34)return d-.17;
  for(const f of r.flights){
   const lane=x>f.left+.06&&x<f.right-.04&&abs(z)<f.run-.035;
   const h=f.low+f.rise;
   if(lane){
    const step=h-f.rise*(.5+f.sign*z/(2*f.run));
    if(y<step+.19&&y>step-.51)return d-.17;
   }else if(y>h-.43&&y<h+.18)return d-.17;
  }
 }
 return want;
}

// Reuse one light. A nearby threshold competes with other thresholds,
// while an occupied room always wins. Open doors extend the sightline.
function roomLighting(rooms,fill,{hingeRange,signRange,near,open,level,followWing,intensity,rise}){
 const occupied=Array.from(rooms);
 function update(eye,t){
  let room,nearest=Infinity;
  for(const r of occupied){
   const {g,shell,hinges,door}=r;
   const d=hypot(eye.x-shell.x,eye.z-shell.z);
   hinges.visible=d<hingeRange;
   if(r.sign)r.sign.visible=d<signRange;
   const reach=door.open||door.passing||door.progress>0;
   g.visible=d<near(r)||reach&&d<open(r);
   if(!g.visible)continue;
   for(const layer of r.layers||[]){
    const h=eye.y-shell.base;
    layer.root.visible=d<layer.range&&h>(layer.bottom??-Infinity)&&h<(layer.top??Infinity);
   }
   const inside=r.wing&&within(r.wing,eye.x,eye.z,1)||within(shell,eye.x,eye.z);
   const gap=inside?0:hypot(door.gate.x-eye.x,door.gate.z-eye.z);
   if(gap<nearest){nearest=gap;room=r}
  }
  if(room){
   const {shell,wing}=room;
   const h=clamp(eye.y-shell.base,0,rise?.(room)??shell.stair?.rise??0);
   const follow=wing&&followWing&&within(wing,eye.x,eye.z,followWing.margin);
   const at=follow?eye:shell;
   fill.position.set(at.x,shell.base+(follow?followWing.level:level)+h,at.z);
  }
  fill.intensity=room?intensity(t,nearest,room):0;
 }
 animations.push(t=>update(worldTools.viewpoint,t));
 return update;
}

// Isolated rooms use a separate height band, so the existing saved player
// position recovers both the space and the floor without a second room flag.
// Bounds are roomBox records. level is the real altitude shown on the map.
function interiorSpaces(){
 const spaces=[];
 function register(space){
  space.root.visible=false;
  spaces.push(space);
  return space;
 }
 function find(p){
  if(p)for(const d of spaces){
   const b=d.bounds;
   if(p.y>=b.base&&p.y<b.base+b.h&&within(b,p.x,p.z))return d;
  }
 }
 function touch(space,x,z,range,label,action,{root=space?.root,allowed}={}){
  const spot=interact(root,x,z,range,label,()=>{
   // A previous prompt may outlive a transfer or a revoked permission.
   const p=hero.body.position;
   if(!spot.available(p)||hypot(p.x-spot.x,p.z-spot.z)>range)return false;
   action();
   return true;
  });
  if(space)spot.upper=spot.door=true;
  else spot.furniture=true;
  spot.available=p=>find(p)===space&&!jumping&&!swimming&&(!allowed||allowed(p));
  return spot;
 }
 function move(q,angle,{look=.12,effect='door'}={}){
  clearInput();clearCombat();resetTravel();
  hero.body.position.copy(q);hero.body.rotation.y=angle;
  yaw=angle-PI;pitch=look;
  travel(q);updateClimate(time,0);follow(0,true);
  updateAction();updateNavigation();
  if(effect)sound.effect(effect,q,true);
 }
 function view(camera){
  const active=find(camera.position);
  for(const d of spaces)d.root.visible=d===active;
  active?.view?.(camera);
 }
 function camera(p,ray,target,want){
  const d=find(p);
  if(!d)return;
  if(ray.y>0)want=min(want,(d.cover.base+d.ceiling-target.y)/ray.y);
  return max(.14,want);
 }
 function altitude(p){
  const d=find(p);
  if(d)return d.level+p.y-d.cover.base;
 }
 function floor(p){
  const d=find(p);
  if(d)return d.cover.base+(d.height?.(p.x-d.x,p.z-d.z)??0);
 }
 function acoustics(p,place){
  const d=find(p);
  if(!d)return false;
  Object.assign(place,d.acoustics);
  return true;
 }
 function ambient(audio,p,place,t){
  const d=find(p);
  if(!d)return false;
  d.ambient?.(audio,p,place,t);
  return true;
 }
 return {register,find,touch,move,view,camera,altitude,acoustics,ambient,
  walls:p=>find(p)?.walls,shelter:p=>find(p)?.cover,floor};
}

// One register serves the player. NPC stays remain part of marketVisit.
// Use distinct, stable save IDs for the sleep counter and each room.
// A room owns its expiry and ".locked" flag in the saved event counters.
// The player keeps sleeping across expiry but cannot begin another rest.
function playerLodging({rooms,sleepId,hours,ready,available=()=>true}){
 const hour=settings.clock.secondsPerHour*1e6;
 const clock=()=>round(time*1e6)+(questCounts.get(sleepId)||0);
 const left=q=>max(0,(questCounts.get(q.id)||0)-clock())/hour;
 const signed=q=>left(q)>0;
 const closed=q=>signed(q)&&questCounts.has(q.id+'.locked');
 const mayBook=q=>rooms.includes(q)&&!signed(q)&&ready(q)&&available(q)&&crowns>=q.cost;
 const latches=new Map(),ids=new Set([sleepId]);
 for(const q of rooms){
  if(!q.id||ids.has(q.id)||ids.has(q.id+'.locked')||!Number.isSafeInteger(q.cost)||q.cost<0||
     !(round((q.hours??hours)*hour)>0))throw Error('Invalid lodging terms for '+q.id);
  ids.add(q.id);ids.add(q.id+'.locked');
 }
 function refresh(q,dt){
  if(q.hook)q.hook.visible=!signed(q);
  latches.get(q)?.(dt);
 }
 function book(q){
  // Recheck keeper, occupancy, funds and competing claims on commitment.
  if(!mayBook(q))return false;
  const until=round(clock()+(q.hours??hours)*hour);
  if(!Number.isSafeInteger(until))return false;
  crowns-=q.cost;
  questCounts.set(q.id,until);
  questCounts.set(q.id+'.locked',1);
  refresh(q,0);
  return true;
 }
 function tick(t,dt){
  // Ignore lighting previews. Only elapsed play and actual sleep spend time.
  if(dt&&resting?.sleeping&&rooms.some(signed))
   questCounts.set(sleepId,(questCounts.get(sleepId)||0)+round(sleepBonus(dt)*1e6));
  for(const q of rooms)refresh(q,dt);
 }
 animations.push(tick);
 // Attach a floor-specific lock to the world's own leaf mesh and blockers.
 // Its closure state must never follow a passer-by at the same map point.
 function latch(q,{root,x,z,range,gate,label,clear,pose,speed}){
  let progress=0;
  latches.set(q,dt=>{
   const target=+closed(q);
   const next=dt?progress+clamp(target-progress,-speed*dt,speed*dt):target;
   if(dt&&next===progress)return;
   progress=next;
   pose(progress,target);
  });
  const use=interact(root,x,z,range,()=>label(closed(q)),()=>{
   const p=hero.body.position;
   if(!use.available(p)||hypot(p.x-use.x,p.z-use.z)>range)return false;
   const opening=closed(q),id=q.id+'.locked';
   if(opening)questCounts.delete(id);else questCounts.set(id,1);
   sound.effect('door',{x:gate.x,y:gate.base+1,z:gate.z},opening);
   return true;
  });
  use.available=p=>signed(q)&&clear(p,closed(q));
  return use;
 }
 function bed(q,item,height,side,{inside,...options}){
  const level=item.getWorldPosition(V()).y;
  return registerBed(item,q.id,height,side,{...options,
   available:p=>signed(q)&&abs(p.y-level)<.48&&inside(p)});
 }
 return {book,mayBook,left,signed,closed,latch,bed,resume:()=>tick(time,0)};
}

// A tray is either a counted instance batch or an ordered list of models.
// Ask the economy for today's ledger on every visible frame. It owns daily
// replenishment, buybacks, prices and the player's one and only award.
function merchantDisplay({seller,host,closed,trays=[],task,range,rainLimit,anchor=host.position}){
 const serving=()=>seller?.task===task&&atPlan(seller)&&climate.rain<=rainLimit;
 function update(view){
  const nearby=hypot(view.x-anchor.x,view.z-anchor.z)<range;
  host.visible=!!(nearby&&serving());
  if(closed)closed.visible=nearby&&!host.visible;
  if(!host.visible||!trays.length)return;
  const stock=merchantStock(seller);
  for(const {pieces,id,capacity} of trays){
   const count=stock[id]||0;
   if(Array.isArray(pieces)){
    for(let i=0;i<pieces.length;i++)pieces[i].visible=i<count;
   }else pieces.count=min(count,capacity);
  }
 }
 return {serving,update};
}

function sellerGesture(n,t,{angle:a,side,tempo,near,far,halfWidth,offset=n.slot??0},customerPosition=hero.body.position){
 const {chest,head,parts}=n.rig;
 const p=n.body.position,q=customerPosition;
 const along=(q.x-p.x)*cos(a)-(q.z-p.z)*sin(a);
 const ahead=(q.x-p.x)*sin(a)+(q.z-p.z)*cos(a);
 const customer=ahead>near&&ahead<far&&abs(along)<halfWidth;
 // Greet the customer over the trays. Keep both feet planted behind
 // the boards even if another pedestrian stops to talk on the lane.
 const beat=.5+.5*sin(t*tempo+offset);
 const gesture=customer?.42+.28*beat:.57*smooth(.33,.86,beat);
 n.body.rotation.y=a;
 chest.rotation.set(.052+.136*gesture,0,0);
 head.rotation.set(customer?-.144+.043*sin(t*3):.14+.15*gesture,
  customer?clamp(atan2(along,ahead),-.66,.66):.23*sin(.86*t+offset),0);
 for(const arm of parts){
  const active=arm.s===side;
  arm.upper.rotation.set(active?-.33-.64*gesture:-.25-.18*beat,0,.066*arm.s);
  arm.lower.rotation.x=active?-.57-.36*gesture:-.33-.19*beat;
 }
}

// Coalesce purchases made while the shop pauses the clock. Continue and
// replenishment replace the stock object. Neither should replay a handoff.
function parcelHandoff(n,display,{serving,parcel,goods,hand,depth,rail,pickup,leanAtReach,
 raise,extend,withdraw,lowerAt,finish,show,hide}){
 const {base,chest,parts,head}=n.rig,arm=parts[hand];
 const counter=display.getWorldPosition(V());
 const angle=new T.Euler().setFromQuaternion(display.getWorldQuaternion(new T.Quaternion()),'YXZ').y;
 const previous=[];
 let inventory,start;
 return t=>{
  parcel.visible=false;
  if(!serving()||n.rig.distant||!n.body.visible){
   inventory=start=undefined;
   return;
  }
  const stock=merchantStock(n);
  if(stock!==inventory)start=undefined;
  for(let i=0;i<goods.length;i++){
   const count=stock[goods[i]];
   if(stock===inventory&&count<previous[i])start=t;
   previous[i]=count;
  }
  inventory=stock;
  if(start===undefined)return;
  const elapsed=t-start;
  if(elapsed<0||elapsed>=finish){start=undefined;return}
  const lift=smooth(0,raise,elapsed),give=smooth(...extend,elapsed),back=smooth(lowerAt,finish,elapsed);
  const weight=lift*(1-back),extension=give*(1-smooth(...withdraw,elapsed));
  // Solve the wrist just over the seller's rail. Lift the package
  // before extending so the forearm clears the front row of goods.
  const p=n.body.position,lean=mix(chest.rotation.x,leanAtReach,extension);
  const reach=(counter.x-p.x)*sin(angle)+(counter.z-p.z)*cos(angle)+depth;
  const height=counter.y-p.y+rail;
  n.body.rotation.y=angle;
  base.position.x*=1-weight;
  chest.rotation.set(lean,chest.rotation.y*(1-weight),chest.rotation.z*(1-weight));
  head.rotation.x=mix(head.rotation.x,.18-.43*extension,weight);
  const upper=arm.upper.rotation.x,lower=arm.lower.rotation.x,swing=arm.upper.rotation.z;
  reachWithHand(n,arm,mix(pickup,reach,extension),height+.026*(1-extension),lean);
  arm.upper.rotation.x=mix(upper,arm.upper.rotation.x,weight);
  arm.upper.rotation.z=swing*(1-weight);
  arm.lower.rotation.x=mix(lower,arm.lower.rotation.x,weight);
  parcel.rotation.x=-lean-arm.upper.rotation.x-arm.lower.rotation.x;
  parcel.visible=elapsed>=show&&elapsed<hide;
 };
}

// Project one masked batch per streamed cell onto terrain. Origins and
// directions are in world space. The caller owns the mask and finish.
function streetWearBatch(cell,{columns,rows,tint,lift,steps=4,inset=.012,ground=elevation}){
 const positions=[],indices=[],uv=[],colors=[],width=1-2*inset;
 function stain(x,z,c,s,w,d,strength,tile=0){
  for(let j=0;j<=steps;j++)for(let i=0;i<=steps;i++){
   const u=(i/steps-.5)*w,v=(j/steps-.5)*d;
   const a=x+c*u+s*v,b=z-s*u+c*v,n=positions.length/3;
   positions.push(a-cell.x,ground(a,b)+lift,b-cell.z);
   colors.push(strength*tint[0],strength*tint[1],strength*tint[2]);
   uv.push((tile%columns+inset+width*i/steps)/columns,1-(floor(tile/columns)+inset+width*j/steps)/rows);
   if(i&&j)indices.push(n-steps-2,n-steps-1,n,n-steps-2,n,n-1);
  }
 }
 function finish(root,material){
  if(!positions.length)return;
  const marks=mesh(root,geo(positions,indices,uv,colors),material,0,0,0,false);
  marks.receiveShadow=false;
  return marks;
 }
 return {stain,finish};
}

// Re-evaluate the clock and the actual worker at every view, including after
// Continue and fast travel. Hours may cross midnight. During a scheduled
// visit the worker has to reach the line before its contents can change.
function streetEffects({cloths=[],washing,runoff=[],drip,plumes=[],smoke,drops,rainLimit,opacity}){
 const pose=new T.Object3D();
 function inHours(h,from,to,strict=false){
  const started=strict?h>from:h>=from;
  return from>to?started||h<to:started&&h<to;
 }
 function active(a,h,rain){
  if(a.dryOnly&&rain)return false;
  if(a.awake&&a.resident?.task!==a.sleepTask)return true;
  return a.hours.some(([from,to])=>inHours(h,from,to,a.strict))||
   rain&&a.rainHours?.some(([from,to])=>inHours(h,from,to,a.strict));
 }
 function show(o,count){
  if(!o)return;
  o.count=count;o.visible=count>0;
  if(o.visible)o.instanceMatrix.needsUpdate=true;
 }
 return (camera,still=reducedMotion.matches)=>{
  const {x,z}=camera.position,h=climate.hour,t=still?0:time;
  const rain=climate.rain>rainLimit,wet=max(wetness.value,climate.rain);
  let m=0,n=0;
  for(const {pivot,line,resident,hang,gather} of cloths){
   const q=pivot.position;
   pivot.visible=hypot(q.x-x,q.z-z)<washing.range;
   if(!pivot.visible)continue;
   const working=resident&&atPlan(resident);
   const hung=resident&&resident.task===washing.hangTask?working:
    resident&&resident.task===washing.gatherTask?!working:inHours(h,hang,gather);
   line.visible=!!(hung&&!rain);
   line.rotation.x=still?0:washing.angle+gustStrength.value*washing.sway*sin(t*washing.speed+q.x)
    +washing.ripple*sin(t*washing.frequency+q.z);
  }
  pose.quaternion.identity();
  if(drops&&wet>drip.threshold&&t)for(const a of runoff){
   if(hypot(a.x-x,a.z-z)>=drip.range)continue;
   const [count,speed]=rain?drip.rain:drip.damp;
   for(let i=0;i<count&&n<drops.instanceMatrix.count;i++){
    const v=(t*speed+a.phase+i*drip.spacing)%1;
    pose.position.set(a.x,a.base+a.height*(1-v*v),a.z);
    pose.scale.set(drip.width,(drip.length+drip.stretch*v)*wet,drip.width);
    pose.updateMatrix();drops.setMatrixAt(n++,pose.matrix);
   }
  }
  show(drops,n);
  if(!smoke)return;
  pose.quaternion.copy(camera.quaternion||cam.quaternion);
  for(const {sources,range,count,speed,size,rise,drift} of plumes)for(const a of sources){
   if(hypot(a.x-x,a.z-z)>=range||!active(a,h,rain))continue;
   for(let j=0;j<count&&m<smoke.instanceMatrix.count;j++){
    const phase=t*speed+a.x*.23+j/count;
    const u=phase-floor(phase),spread=u*u*gustStrength.value;
    const width=size*(.22+u)*(1-smooth(.64,1,u));
    pose.position.set(a.x+drift[0]*spread+.064*u*sin(t*1.38+j),a.y+rise*u,a.z+spread*drift[1]);
    pose.scale.set(width,width*1.267,1);pose.updateMatrix();smoke.setMatrixAt(m++,pose.matrix);
   }
  }
  smoke.material.opacity=opacity(climate.day);
  show(smoke,m);
 };
}

// Presentation only. A replacement plan (including Continue), interrupted
// approach or change of task must not finish the old movement or play its cue.
function workStation(n,{tasks,clearance}){
 let plan,task;
 return t=>{
  const ready=tasks.includes(n.task)&&atPlan(n)&&!n.rig.distant&&!n.sleeping&&!(n.chatEnd>t)&&
   n.body.position.distanceToSquared(hero.body.position)>clearance*clearance;
  const continuing=plan===n.plan&&task===n.task;
  plan=ready?n.plan:null;task=n.task;
  return !ready?'away':continuing?'working':'start';
 };
}

// Match the bottom of the scaled hammer head to the work surface. The other
// hand steadies a workpiece or tongs. The world owns sparks, heat and sound.
function forgeAction(n,job,{tasks,clearance,face,hand,hammer,parked,forward,height,handle,headDrop,
 grip,gripHeight,lean,durations,peak,impact,recover,rest}){
 const station=workStation(n,{tasks,clearance});
 const {base,chest,head,parts}=n.rig,arm=parts[hand],steady=parts[1-hand];
 const {scale}=n.body;
 let cycle=0,last=-Infinity;
 function pose(lift){
  const upper=.305,lower=hypot(.32,hammer.position.z);
  const reach=forward/scale.z-handle-.492*sin(lean)-.002*cos(lean);
  const drop=base.position.y+.492*cos(lean)-.002*sin(lean)-height/scale.y-headDrop;
  const elbow=Math.acos(clamp((reach*reach+drop*drop-upper*upper-lower*lower)/(2*upper*lower),-1,1));
  const shoulder=atan2(reach,drop)-atan2(lower*sin(elbow),upper+lower*cos(elbow));
  n.body.rotation.y=face;
  base.position.x=0;chest.rotation.set(lean-.241*lift,0,0);
  head.rotation.set(.201+.163*lift,.061,0);
  arm.upper.rotation.set(mix(-shoulder-lean,-1.653,lift),0,0);
  arm.lower.rotation.set(mix(-elbow+atan2(hammer.position.z,.32),-1.056,lift),0,0);
  hammer.rotation.x=-chest.rotation.x-arm.upper.rotation.x-arm.lower.rotation.x-.968*lift;
  reachWithHand(n,steady,grip,gripHeight,chest.rotation.x);
 }
 return (t,dt)=>{
  const state=station(t),ready=state!=='away';
  hammer.visible=ready;parked.visible=!ready;
  if(state!=='working'){
   cycle=0;job.waiting=0;job.pending=false;
   if(state==='start'||last>t)last=-Infinity;
  }
  if(ready){
   const before=cycle;
   cycle+=dt;
   if(before<impact&&cycle>=impact){
    cycle=impact;last=t;job.pending=true;job.when=t;
    job.waiting=durations[job.blows%durations.length];job.blows++;
   }
   pose(cycle<impact?(.34+.66*smooth(0,peak,cycle))*(1-smooth(peak,impact,cycle)):
    .34*smooth(recover,rest,cycle));
   if(job.waiting&&cycle>=job.waiting)cycle=0;
  }
  return t-last;
 };
}

// Tool coordinates are in the kitchen's frame. Move the ladle about its
// handle and solve for the wrist at the new grip on every frame.
function stirAction(n,service,{tasks,clearance,face,hand,tempo,speed,baseY,baseZ,travel,depth,stance}){
 const station=workStation(n,{tasks,clearance});
 const {base,chest,head,parts}=n.rig,{ladle}=service;
 return (t,dt)=>{
  const state=station(t),phase=t*tempo;
  const grip=service.grip=state==='away'?0:min(1,(state==='start'?0:service.grip)+dt*speed);
  const tip=grip*(.041+.029*sin(phase));
  ladle.position.y=baseY+travel*grip+tip;
  ladle.position.z=baseZ-grip*(depth+.041*cos(phase));
  ladle.rotation.set(.932-.4*grip,.03,.337*sin(phase)*grip);
  if(state==='away')return;
  n.body.rotation.y=face;
  const lean=.214+.044*cos(phase);
  base.position.x=0;chest.rotation.set(lean,0,0);
  head.rotation.set(.296+.07*sin(phase),-.083,0);
  reachWithHand(n,parts[hand],stance-ladle.position.z,ladle.position.y,lean,grip);
 };
}

// Lift by the handle, serve or wash, then set down exactly once. An
// interruption parks the vessel silently at its original counter position.
function cupAction(n,service,{modes,clearance,face,hand,stance,handleY,handleZ,tempo,travel,
 begin,pickup,raised,lower,land,end,variation,onSet}){
 const station=workStation(n,{tasks:Object.keys(modes),clearance});
 const {base,chest,head,parts}=n.rig,{cup}=service;
 const {x,y,z}=cup.position;
 let cycle=0,held=false;
 return (t,dt)=>{
  const state=station(t);
  if(state!=='working'){cycle=0;held=false}
  if(state==='away'){cup.position.set(x,y,z);cup.rotation.x=0;return}
  cycle+=dt;
  const reach=smooth(begin,pickup,cycle)*(1-smooth(land,end,cycle));
  const lift=smooth(pickup,raised,cycle)*(1-smooth(lower,land,cycle));
  if(held&&cycle>=land){
   held=false;service.sets++;onSet?.(service);
  }else if(cycle>=pickup&&cycle<land)held=true;
  const mode=modes[n.task],tilt=mode.tilt*sin(t*tempo)*lift;
  cup.rotation.x=tilt;
  cup.position.set(x,y+lift*mode.height,z-lift*travel);
  const lean=.306-.176*lift;
  n.body.rotation.y=face;
  base.position.x=0;chest.rotation.set(.057+(lean-.057)*reach,0,0);
  head.rotation.x=.114+.188*reach;
  reachWithHand(n,parts[hand],cup.position.z-stance-handleZ*cos(tilt)+handleY*sin(tilt),
   cup.position.y+handleY*cos(tilt)+handleZ*sin(tilt),lean,reach);
  if(cycle>mode.duration+variation*sin(service.sets))cycle=0;
 };
}

function eatAction(n,t,{face,seat,tempo,phase,utensil,hand,forward,height}){
 const {chest,head,parts,tool}=n.rig,s=n.body.scale.y;
 if(tool)tool.visible=false;
 n.body.rotation.y=face;
 seatRig(n,seat/s+.122);
 const angle=t*tempo+phase,bite=smooth(.03,.93,.5+.5*sin(angle)),lean=.421-.191*bite;
 chest.rotation.set(lean,0,0);
 head.rotation.set(.102-.26*bite,.31*sin(angle*.31)*(1-bite),0);
 const free=parts[1-hand],arm=parts[hand];
 free.upper.rotation.set(-.324+.081*sin(angle),0,.083*free.s);
 free.lower.rotation.set(-.858,0,0);
 reachWithHand(n,arm,mix(forward,.214,bite),mix(height,seat+.812*s,bite)+.113*sin(PI*bite),lean);
 utensil.visible=true;
 utensil.rotation.x=-lean-arm.upper.rotation.x-arm.lower.rotation.x;
}

function drinkAction(n,t,{face,tempo,hand,cup}){
 const {chest,head,parts}=n.rig,arm=parts[hand];
 n.body.rotation.y=face;
 const sip=smooth(.74,.97,sin(t*tempo));
 chest.rotation.x=.066+.081*sip;head.rotation.x=.098-.182*sip;
 reachWithHand(n,arm,.345-.088*sip,(1.163+.353*sip)*n.body.scale.y,chest.rotation.x);
 arm.upper.rotation.z=-arm.s*.27*sip;
 cup.rotation.x=-chest.rotation.x-arm.upper.rotation.x-arm.lower.rotation.x-.28*sip;
}

// Keep walking goods out of the way once the worker arrives or sleeps.
function carryGoods(n,item,{hand,carrying,upper,lower,rotation}){
 const arm=n.rig.parts[hand];
 return ()=>{
  item.visible=!atPlan(n)&&!n.sleeping&&!n.rig.distant&&carrying();
  if(!item.visible)return;
  arm.upper.rotation.set(...upper);arm.lower.rotation.set(...lower);item.rotation.set(...rotation);
 };
}

// Each track runs from an individual rest point through a shared gate to
// pasture. Stagger crossings by time even when track lengths differ.
function livestockTrack({body,curve,crossing,speed,rest,pose,origin,gateFraction=.5,
 ground=elevation,blend=.66,strideRate=4.68,frequency=1,phaseOffset=0}){
 const length=curve.getLength(),mid=curve.getLengths()[round(curve.arcLengthDivisions*gateFraction)];
 const q=V(),heading=V();
 let previous;
 return (t,elapsed,leaving,near,blocked)=>{
  const distance=clamp(mid+(elapsed-crossing)*speed*(leaving?1:-1),0,length);
  body.visible=near;
  if(!near&&previous===distance)return;
  const stride=distance-previous;
  previous=distance;
  const fraction=distance/length;
  curve.getPointAt(fraction,q);
  const x=origin.x+q.x,z=origin.z+q.z;
  body.position.set(x,ground(x,z)+q.y,z);
  if(!near)return;
  curve.getTangentAt(fraction,heading);
  const pace=smooth(0,blend,min(distance,length-distance));
  const direction=atan2(heading.x,heading.z)+(leaving?0:PI),idle=rest[distance<mid?0:1];
  body.rotation.y=direction+(1-pace)*atan2(sin(idle-direction),cos(idle-direction));
  const phase=(reducedMotion.matches?0:t)*frequency+phaseOffset;
  const step=distance*strideRate;
  if(abs(stride)<.3&&floor(step/PI)!==floor((distance-stride)*strideRate/PI))body.contact=t;
  pose({pace,step,blocked,phase,graze:(1-pace)*(.61+.54*sin(phase*.66))});
 };
}

// The same saved delay drives the gate, attendants and all tracks. Keep
// departures separate so a clock jump cannot delay the opposite crossing.
function livestockDrive({tracks,departures,duration,key,gate,nearby,occupied,waiting,passing,
 onBlocked,onOpen,secondsPerHour=settings.clock.secondsPerHour,counts=questCounts}){
 const legs=departures.map((leg,i)=>({...leg,id:key+'.'+i}));
 function schedule(hour){
  const leg=legs.find(a=>hour<a.until);
  const clock=(hour-leg.hour)*secondsPerHour;
  return {leg,clock,elapsed:clock-(counts.get(leg.id)||0)/1e6};
 }
 let previous;
 function attending(hour){
  const {leg,clock,elapsed}=schedule(hour);
  return clock>=-leg.lead&&elapsed<duration;
 }
 function update(t,dt,hour=climate.hour,advance=climate.fixedHour==='auto'?dt+(resting?.sleeping?sleepBonus(dt):0):0){
  let {leg,clock,elapsed}=schedule(hour);
  const near=nearby(),moving=elapsed>=0&&elapsed<duration;
  const obstruction=moving&&occupied(),blocked=moving&&(obstruction||waiting());
  for(const other of legs)if(other!==leg||clock<0||elapsed>=duration)counts.delete(other.id);
  if(blocked){
   elapsed=max(0,elapsed-advance);
   counts.set(leg.id,round((clock-elapsed)*1e6));
   if(obstruction&&!previous?.obstruction)onBlocked?.();
  }
  const open=moving||passing();
  if(previous&&previous.leg===leg&&clock>=previous.clock&&clock-previous.clock<.6&&dt>0&&
     (moving&&!previous.moving||open&&!previous.open))onOpen?.();
  previous={open,moving,blocked,clock,leg,obstruction,near};
  gate.leaf.rotation.y=mix(gate.leaf.rotation.y,open?gate.open:gate.closed,dt?1-exp(-dt*gate.rate):1);
  for(const track of tracks)track(t,elapsed,leg.leaving,near,blocked);
  return previous;
 }
 return {attending,update};
}

// Ground pets use the pedestrian grid and the ordinary actor save fields.
// The world chooses the stops and response, the rig supplies its own gait.
let pettingAnimal=null;
function roamingPet({name,saveId,area,stops,model,greet,speed=1,wait=2,angle=0,trafficRadius=14}){
 if(stops.length<2)throw Error('Missing pet route for '+name);
 const grid=streets(area),route=[];
 for(let i=0;i<stops.length;i++){
  const path=grid.path(stops[i],stops[(i+1)%stops.length]);
  if(!path.length)throw Error('Unreachable pet stop after '+i+' for '+name);
  route.push(...path);
 }
 const [x,z]=stops[0],body=group(world,x,elevation(x,z),z,angle);
 const pose=model(body),contact=V(),profile=V();
 let stroke=-10;
 const animal={name,saveId,body,route,speed,index:0,wait,blocked:0,pet,animate};
 function animate(t,dt,d,speed){
  const age=t-stroke,lean=age>=0&&age<2?sin(age*PI/2):0;
  const q=body.position;
  q.y=elevation(q.x,q.z);
  pose(t,dt,d,speed,lean,hero.body.position.distanceTo(q));
 }
 function pet(){
  if(time-stroke<1.6)return;
  pettingAnimal=animal;stroke=time;animal.wait=3;contact.copy(hero.body.position);
  // Frame the greeting from the closer side without changing look controls.
  const p=contact,q=body.position;
  profile.set(p.z-q.z,0,q.x-p.x).normalize();
  if(profile.dot(cam.position.clone().sub(p))<0)profile.negate();
  greet?.(animal);
 }
 // Join the pedestrian detour system only when a team approaches.
 animations.push(()=>{
  animal.traveler=!!(animal.verge||animal.detour||
   coach&&aboard===coach&&coach.cart.position.distanceToSquared(body.position)<trafficRadius**2||
   wagons.some(w=>w.cart.position.distanceToSquared(body.position)<trafficRadius**2));
 });
 // Run after combat poses so the hand is empty during the stroke.
 animations.push((t,dt)=>{
  if(pettingAnimal!==animal)return;
  const age=t-stroke,lean=age>=0&&age<2?sin(age*PI/2):0;
  const p=hero.body.position,q=body.position,r=p.distanceTo(q),a=hero.rig;
  if(age<0||contact.distanceToSquared(p)>.16||jumping||mount||boarding||resting||swimming||hero.vitals.swingAt>stroke)stroke=-10;
  if(stroke<0||age>=2||r>2.25){
   pettingAnimal=null;stroke=-10;
   if(a.cape.rotation.x){a.cape.rotation.x=0;a.cape.position.set(0,0,0)}
   return;
  }
  if(!lean)return;
  for(const id of ['sword','axe','spear','bow'])hero.gear[id][0].visible=false;
  // Close the last pace on contact. Stop as soon as the player walks away.
  turn(body,p.x-q.x,p.z-q.z,dt);
  turn(hero.body,q.x-p.x,q.z-p.z,dt);
  if(r>.99)advance(body,(p.x-q.x)*dt*3.1*(r-.99)/r,(p.z-q.z)*dt*3.1*(r-.99)/r);
  const w=smooth(0,.62,lean);
  if(!worldTools.free&&!reducedMotion.matches&&hero.body.visible){
   const f=smooth(0,.83,lean);
   const target=p.clone().lerp(q,.5);target.y+=.75;
   const eye=cam.position.clone().lerp(target.clone().addScaledVector(profile,2.52),f);
   eye.y+=.39*f;
   if(eye.y>elevation(eye.x,eye.z)+.32&&!solids.some(b=>b.h>.53&&segmentHits(b,target.x,target.z,eye.x,eye.z,.21))){
    const look=cam.getWorldDirection(V()).multiplyScalar(distanceNow).add(cam.position);
    cam.position.copy(eye);cam.lookAt(look.lerp(target,f));cam.updateMatrixWorld();
   }
  }
  // Pivot the cloak about the clasp rather than the waist.
  const bend=-.58*w;
  a.cape.rotation.x=bend;
  a.cape.position.set(0,.566*(1-cos(bend))-.2*sin(bend),-.2*(1-cos(bend))-.566*sin(bend));
  a.base.position.y-=.265*w;
  a.chest.rotation.x+=.99*w;
  for(const k of a.parts){
   k.thigh.rotation.x=-.83*w;k.shin.rotation.x=1.64*w;k.foot.rotation.x=-.81*w;
   if(k.s>0){
    k.upper.rotation.x=-w*(1.55+.18*sin(age*12));k.upper.rotation.z=-.42*w;
    k.lower.rotation.x=-.05*w;
   }else{
    k.upper.rotation.x=-.48*w;k.upper.rotation.z=-.2*w;k.lower.rotation.x=-1.05*w;
   }
  }
 });
 npcs.push(animal);
 return animal;
}

// The gait and contact pose belong to this particular small animal rig.
function houseCat(body,{coat=0x302b35,ink=0x201c24,cream=0xffedd7,pink=0xe99185,collar=0x972d26}={}){
 const back=group(body),head=group(body,0,.427,.25),feet=[];
 ball(back,coat,0,.299,0,.153,.149,.303);
 ball(back,ink,0,.283,-.154,.154,.164,.152);
 ball(back,cream,0,.284,.182,.128,.145,.116);
 rod(back,collar,0,.386,.199,.126,.041,.134,14);
 ball(back,brass,0,.343,.315,.036);
 ball(head,coat,0,0,0,.166,.149,.147);
 ball(head,cream,0,-.013,.129,.036,.083,.024);
 for(const side of [-1,1]){
  const ear=group(head,side*.097,.106,-.009,-side*.21);
  ear.rotation.z=-side*.29;
  rod(ear,ink,0,.048,0,.087,.164,.007,4);
  rod(ear,pink,0,.052,.025,.054,.113,.003,4);
  ball(head,cream,side*.042,-.047,.118,.062,.047,.044);
  ball(head,0xeaba48,side*.074,.02,.129,.036,.036,.015);
  ball(head,ink,side*.074,.02,.141,.013,.031,.009);
  ball(head,cream,side*.068,.034,.15,.006);
  for(let j=-1;j<2;j++)beam(head,cream,[side*.065,-.042,.149],[side*.222,j*.036-.049,.129],.0025,.001,4);
  for(const end of [-1,1]){
   const leg=group(body,side*.083,.282,end*.177);
   ball(leg,coat,0,-.056,0,.059,.113,end>0?.048:.081);
   rod(leg,ink,0,-.153,0,.035,.15,.047);
   ball(leg,cream,0,-.238,.01,.042,.065,.044);
   ball(leg,cream,0,-.256,.032,.047,.03,.067);
   packFur(leg);feet.push({leg,phase:(side>0?PI:0)+(end>0?1.08:0)});
  }
 }
 ball(head,pink,0,-.022,.167,.022,.015,.013);
 packFur(back);packFur(head);
 const tail=group(body,0,.315,-.25);
 const arc=new T.CatmullRomCurve3([V(),V(0,.085,-.125),V(-.02,.377,-.18),V(.034,.49,-.133),V(.08,.47,-.065)]);
 for(let i=0;i<11;i++){
  const a=arc.getPoint(i/11),b=arc.getPoint((i+1)/11),color=i>=8?cream:ink;
  beam(tail,color,a.toArray(),b.toArray(),.036,.036,7);
  ball(tail,color,b.x,b.y,b.z,.036);
 }
 packFur(tail);shadow(body,0,0,.68,1,.62);
 let gait=0;
 return function animate(t,dt,d,speed,lean,r){
  gait+=d*12;
  for(const {leg,phase} of feet){
   leg.rotation.x=.59*sin(gait+phase)*min(1,speed);
   leg.position.y=.282+.036*max(0,cos(gait+phase))*min(1,speed);
  }
  tail.rotation.y=.6*sin(t*2.7);tail.rotation.x=.13*sin(t*1.65)-.24*lean;
  head.rotation.x=(r<2?-.37:.04)+.062*sin(t*2.8)-.25*lean;
  head.rotation.z=lean*.36;back.position.y=.009*speed*sin(2*gait)+.036*lean;
 }
}

// Full simulation around the player and detached camera. Distant residents
// still follow their schedule and street route, using elapsed game time.
function residentStep(a,dt,index){
 const p=a.body.position,d=p.distanceToSquared(hero.body.position);
 const view=worldTools.free?p.distanceToSquared(worldTools.viewpoint):d;
 const remote=min(view,d)>90*90&&!a.detour&&!a.verge&&!a.threat;
 const elapsed=dt+(a.pendingTime||0);
 if(remote&&!a.body.visible&&a.task){
  if(elapsed<(a.nextStep??(.04+.035*(index%10)))){
   a.pendingTime=elapsed;return 0;
  }
  a.nextStep=.4;
 }
 a.pendingTime=0;
 return elapsed;
}
function updateCrowd(frameTime){
 openTrades();
 sensePlayer(frameTime);
 updateAwareness(frameTime);
 for(const [index,a] of npcs.entries()){
  if(a.monster||a.carriage)continue;
  if(a.awareness&&a.vitals.downUntil){
   if(a.vitals.downUntil>time){subduedPose(a,frameTime);continue}
   a.vitals.downUntil=0;a.vitals.current=a.vitals.max;
   a.sleeping=false;
  }
  if(a.awareness?.alerted&&a.awareness.rule.power){
   pursueIntruder(a,frameTime);
   continue;
  }
  if(a.awareness?.heard&&!a.sleeping){
   // Pause on the route and look at the source, not at the moving player.
   const [x,z]=a.awareness.heard,p=a.body.position;
   a.body.visible=true;a.rig.distant=false;
   turn(a.body,x-p.x,z-p.z,frameTime*.42);
   a.animate(time,frameTime,0,0);
   continue;
  }
  const dt=a.role?residentStep(a,frameTime,index):frameTime;
  if(!dt)continue;
  if(a.role){
   prepareResident(a);
   const p=a.body.position;
   a.rig.distant=!a.sleeping&&!a.seated&&!a.threat&&p.distanceToSquared(worldTools.viewpoint)>42*42;
  }
  if(a.visits&&!a.verge&&!a.detour&&visitorStop(a,dt))continue;
  if((a.role||a.traveler)&&!a.sleeping&&!a.seated&&pedestrianTraffic(a,dt))continue;
  if(a.role){updateResident(a,dt);dailyPose(a,dt);continue}
  const p=a.body.position,[x,z]=a.route[a.index],d=hypot(x-p.x,z-p.z),near=p.distanceTo(hero.body.position)<(a.pet?1.7:1.25);
  if(a.line){
   a.body.visible=p.distanceTo(hero.body.position)<86;
   if(!a.body.visible){
    if(a.traveler){
     const step=min(d,dt*a.speed);
     if(d<.15)a.index=(a.index+1)%a.route.length;
     else p.set(x+(p.x-x)*(1-step/d),0,z+(p.z-z)*(1-step/d));
     p.y=elevation(p.x,p.z);
    }
    continue;
   }
   p.y=elevation(p.x,p.z);
  }
  let v=0;
  a.wait-=dt;
  if(near&&(a.pet||a.wait>0)){
   const dx=hero.body.position.x-p.x,dz=hero.body.position.z-p.z,r=hypot(dx,dz)||.001;
   turn(a.body,dx,dz,dt);
   const space=a.pet?.61:.91;
   if(mount&&r<space){
    const shift=min(space-r,dt*3.1)/r;
    v=advance(a.body,-dx*shift,-dz*shift)/dt
   }
  }
  else if(d<.145||a.blocked>1.75){a.index=(a.index+1)%a.route.length;a.blocked=0;a.wait=a.visits?0:rand(.31,2.48)}
  else if(a.wait<=0){
   let vx=(x-p.x)/d,vz=(z-p.z)/d;
   for(const other of npcs)if(a!==other){
    const dx=p.x-other.body.position.x,dz=p.z-other.body.position.z,r=hypot(dx,dz);
    if(r>1.17||r<.001)continue;
    const k=clamp(1.42-r*1.21,0,1);
    if(dx*vx+dz*vz<0){vx+=(dx+dz*.73)*k/r;vz+=(dz-dx*.73)*k/r}
    if(r<.77){vx+=dx*(.77-r)*5/r;vz+=dz*(.77-r)*5/r}
   }
   const m=advance(a.body,vx*a.speed*dt,vz*a.speed*dt);
   v=m/dt;if(v<.18)a.blocked=(a.blocked||0)+dt;else a.blocked=0;
   turn(a.body,x-p.x,z-p.z,dt)
  }
  a.animate(time,dt,v*dt,v)
 }
 showAwareness();
}

// Local, temporary routes leave the district's permanent street grid intact.
// Track actual player movement, including strafing and mounted travel.
const lastFootfall=V(),playerMotion=V();
function sensePlayer(dt){
 const p=hero.body.position;
 playerMotion.subVectors(p,lastFootfall);
 if(playerMotion.lengthSq()>4)playerMotion.set(0,0,0);
 else playerMotion.multiplyScalar(1/max(.001,dt)).clampLength(0,7);
 lastFootfall.copy(p);
}
function pedestrianGoal(n){
 return n.role?n.path[0]:n.route[n.index];
}
function walkingBox(p,r){return {x:p.x,z:p.z,w:r,d:r,c:1,s:0}}
function trafficNear(n){
 const p=n.body.position,boxes=[];
 const player=hero.body.position;
 if(boarding&&abs(boarding.foot.y-p.y)<2.1){
  // Reserve the step or stirrup for the full approach, before the rider
  // occupies it. Other pedestrians can still pass a traveller on foot.
  boxes.push(walkingBox(boarding.foot,.44));
  if(boarding.horse)boxes.push(horseBounds(boarding.origin.x,boarding.origin.z,boarding.angle));
 }else if(mount&&abs(player.y-p.y)<2.1)boxes.push(horseBounds(player.x,player.z,hero.body.rotation.y));
 for(const a of npcs){
  const q=a.body.position;
  if(a===n||a.carriage||a.seated||a.sleeping&&(a.mattress||a.role==='camp')||abs(q.y-p.y)>2||abs(q.x-p.x)>8||abs(q.z-p.z)>8)continue;
  boxes.push(walkingBox(q,a.pet?.17:.32));
  const end=a.detour?.at(-1);
  if(end)boxes.push(walkingBox({x:end[0],z:end[1]},.35));
 }
 for(const h of horses)if(h.parked)boxes.push(h.bounds);
 if(coach)boxes.push(coach.bounds);
 for(const w of wagons)boxes.push(w.bounds);
 for(const t of nearbyTrunks)if(abs(t.x-p.x)<7&&abs(t.z-p.z)<7)boxes.push(walkingBox(t,t.r));
 return boxes;
}
// Permit an actor already touching an obstacle to move away from it.
function crossing(o,p,x,z){
 if(!within(o,p.x,p.z,.31))return segmentHits(o,p.x,p.z,x,z,.31);
 const u=(p.x-o.x)*o.c-(p.z-o.z)*o.s,v=(p.x-o.x)*o.s+(p.z-o.z)*o.c;
 const dx=x-p.x,dz=z-p.z;
 return o.w-abs(u)<o.d-abs(v)?u*(dx*o.c-dz*o.s)<0:v*(dx*o.s+dz*o.c)<0;
}
function safeStep(p,x,z,area){
 const y=(area?.walkHeight||elevation)(x,z);
 return y>waterAt(x,z)&&abs(y-p.y)<.45+.48*hypot(x-p.x,z-p.z);
}
// First try an unobstructed walk. Only build a small half-metre grid for
// tight corners, e.g. a pedestrian in a gate with walls on both sides.
function localPath(n,choices,boxes){
 const p=n.body.position,start=[p.x,p.z];
 const walls=solids.filter(o=>(!n.area?.barrier||n.area.barrier(o))&&abs(o.x-p.x)<8+o.w+o.d&&abs(o.z-p.z)<8+o.w+o.d);
 const obstacles=boxes.filter(o=>!within(o,p.x,p.z,.31));
 const candidates=choices.filter(([x,z])=>safeStep(p,x,z,n.area)&&
  !boxes.some(o=>within(o,x,z,.39))&&!walls.some(o=>within(o,x,z,.34)));
 for(const [x,z] of candidates){
  if(!boxes.some(o=>crossing(o,p,x,z))&&!walls.some(o=>segmentHits(o,p.x,p.z,x,z,.31)))return [[x,z]];
 }
 if(!candidates.length)return;
 const grid=streets({x:p.x,z:p.z,r:6,obstacles,local:true,barrier:n.area?.barrier,walkHeight:n.area?.walkHeight});
 for(const end of candidates){
  const path=grid.path(start,end);
  if(path.length&&path.every(([x,z],i)=>{
   const [u,v]=i?path[i-1]:start;
   return safeStep(p,x,z,n.area)&&!boxes.some(o=>crossing(o,{x:u,z:v},x,z));
  }))return path;
 }
}
function rejoin(n){
 n.detour=null;n.stalled=0;
 if(!n.role)return;
 const p=n.body.position,end=n.path.at(-1)||n.resume;
 n.resume=null;
 if(!end)return;
 n.path=streets(n.area).path([p.x,p.z],end);
 // Give the passer time to clear a doorway before reclaiming a post.
 n.wait=n.resumeDelay||0;n.resumeDelay=0;
 if(n.state==='home')n.state='returning';
}
function beginDetour(n,path){
 if(n.role&&!n.path.length&&!n.resume){
  const p=n.body.position;
  n.resume=n.plan||(n.state==='home'?n.base:[p.x,p.z]);
 }
 n.detour=path;n.stalled=0;n.watch=null;
}
function walkDetour(n,dt,speed){
 const p=n.body.position,[x,z]=n.detour[0],dx=x-p.x,dz=z-p.z,d=hypot(dx,dz);
 const step=min(speed*dt,d),k=step/(d||1),u=p.x+dx*k,v=p.z+dz*k;
 if(trafficNear(n).some(o=>crossing(o,p,u,v))||!safeStep(p,u,v,n.area)){
  n.stalled+=dt;
  if(n.stalled>.62){diagnostics.path(n,false,"stalled");n.detour=null;n.stalled=0;if(!n.verge)rejoin(n)}
  n.animate(time,dt,0,0);return;
 }
 n.stalled=0;
 if(d>.001)turn(n.body,dx,dz,dt);
 p.set(u,(n.area?.walkHeight||elevation)(u,v),v);
 if(d<=step+.001){
  n.detour.shift();
  if(!n.detour.length){n.detour=null;if(!n.verge)rejoin(n)}
 }
 n.animate(time,dt,step,step/dt);
}
// Sample the actual curved trade road, including the rear of the wagon.
function cartLane(w,p){
 const b=w.bounds;
 if(abs(b.x-p.x)>13||abs(b.z-p.z)>13)return;
 // A driven carriage has no fixed route. Project a short lane along its
 // heading, including the space behind the rear wheels when backing up.
 if(!w.driver){
  if(w!==coach||w!==aboard||worldTools.moving)return;
  const back=w.speed<-.05||keys.has('KeyS')||keys.has('ArrowDown');
  if(!back&&w.speed<.05&&!keys.has('KeyW')&&!keys.has('ArrowUp'))return;
  const i=clamp((p.x-b.x)*b.s+(p.z-b.z)*b.c,back?-6:-b.d,back?b.d:6+abs(w.speed)*.5);
  const q={x:b.x+i*b.s,z:b.z+i*b.c};
  return {q,d:(p.x-q.x)**2+(p.z-q.z)**2,dir:{x:b.s,z:b.c}};
 }
 const length=tradeRoute.getLength();
 let best;
 for(let i=-2;i<=11;i++){
  const q=tradeRoute.getPointAt(((w.distance+i+length)%length)/length);
  const d=(p.x-q.x)**2+(p.z-q.z)**2;
  if(!best||d<best.d)best={q,d,i};
 }
 const dir=tradeRoute.getTangentAt(((w.distance+best.i+length)%length)/length);
 return {...best,dir};
}
function yieldToCart(n,dt){
 const p=n.body.position;
 if(n.verge){
  const lane=cartLane(n.verge,p);
  if(!lane||lane.d>30){
   n.verge=null;rejoin(n);return false;
  }
  if(n.detour){walkDetour(n,dt,2.1);return true}
  if(lane.d>(n.verge.driver?1.75:1.5)**2){n.animate(time,dt,0,0);return true}
 }
 for(let i=coach&&coach===aboard?-1:0;i<wagons.length;i++){
  const w=i<0?coach:wagons[i];
  const lane=cartLane(w,p);
  if(!lane||lane.d>1.83**2)continue;
  const {q,dir}=lane;
  const side=(p.x-q.x)*dir.z-(p.z-q.z)*dir.x>0?1:-1;
  if(!(n.retry>0)){
   const choices=[];
   for(const ahead of [0,1.3,2.6,-1.3,4,-2.6])for(const offset of (w.driver?[2.28,3.04]:[2.28,3.04,1.525]))for(const sign of [side,-side]){
    const x=q.x+dir.x*ahead+dir.z*offset*sign,z=q.z+dir.z*ahead-dir.x*offset*sign;
    if((!w.driver||tradeDistance(x,z)>1.95)&&hypot(x-p.x,z-p.z)<5.4)choices.push([x,z]);
   }
   const path=localPath(n,choices,trafficNear(n));
   diagnostics.path(n,!!path,'cart');
   if(path){n.verge=w;beginDetour(n,path);walkDetour(n,dt,2.1);return true}
   n.retry=.36;
  }
  n.retry=max(0,n.retry-dt);
  n.animate(time,dt,0,0);return true;
 }
 return false;
}
function pedestrianTraffic(n,dt){
 const p=n.body.position,player=hero.body.position;
 n.body.visible=p.distanceTo(player)<(n.role?73:86);
 if(!n.body.visible){
  if(n.detour||n.verge){n.verge=null;rejoin(n)}
  return false;
 }
 n.cartBlocked=false;
 if(yieldToCart(n,dt)){n.cartBlocked=true;return true}
 if(n.detour){walkDetour(n,dt,1.61);return true}
 const goal=pedestrianGoal(n),boxes=trafficNear(n);
 // A stationary guard or shopkeeper may be the obstacle. Look ahead
 // along the approaching actor's actual route rather than their facing.
 const near=p.distanceTo(player);
 const incoming=mount&&near<3.6&&playerMotion.lengthSq()>.1&&
  segmentHits(walkingBox(p,.32),player.x,player.z,player.x+playerMotion.x*.81,player.z+playerMotion.z*.81,mount?.78:.4);
 const passer=(!goal||n.wait>0)&&npcs.find(other=>{
  if(other===n||other.carriage||other.monster||other.wait>0||other.verge||other.detour||other.body.position.distanceTo(p)>1.65)return false;
  const to=pedestrianGoal(other),q=other.body.position;
  return to&&segmentHits(walkingBox(p,.32),q.x,q.z,...to,.33);
 });
 const moving=goal&&n.wait<=0;
 const source=passer?passer.body.position:player;
 let dx=moving?goal[0]-p.x:source.x-p.x,dz=moving?goal[1]-p.z:source.z-p.z;
 if(abs(dx)+abs(dz)<.001&&!moving){dx=sin(n.angle||0);dz=cos(n.angle||0)}
 const d=hypot(dx,dz)||.001,ux=dx/d,uz=dz/d;
 const x=p.x+ux*min(d,.53),z=p.z+uz*min(d,.53);
 const crowded=incoming||passer||(mount&&near<1.49)||boxes.some(o=>within(o,p.x,p.z,.19));
 // Measure progress toward the same waypoint, not just animation speed.
 if(moving&&n.watch===goal){
  if(d<n.remaining-.08){n.remaining=d;n.delay=0}
  else n.delay+=dt;
 }else{n.watch=moving?goal:null;n.remaining=d;n.delay=0}
 const blocked=moving&&(n.delay>1.3||boxes.some(o=>crossing(o,p,x,z))||(mount&&near<1.38)||
  (n.role?streets(n.area).walls:solids).some(o=>abs(o.x-p.x)<o.w+o.d+1&&abs(o.z-p.z)<o.w+o.d+1&&segmentHits(o,p.x,p.z,x,z,.30)));
 if(!blocked&&!crowded){n.stalled=0;return false}
 n.routeReason=incoming?'Mounted rider':passer?'Yielding to '+passer.name:crowded?'Crowding':n.delay>1.3?'No progress':'Obstacle ahead';
 n.stalled=(n.stalled||0)+dt;
 if(n.stalled>(incoming?.09:crowded?.28:.56)){
  n.stalled=0;
  const choices=[];
  if(moving&&d>.8&&!crowded)choices.push([p.x+ux*min(d,3.4),p.z+uz*min(d,3.4)]);
  for(const ahead of (crowded?[-.85,0,1.1]:[1.2,0,-.8]))for(const width of [1.16,2.12])for(const k of [1,-1]){
   const u=p.x+ux*ahead+uz*width*k,v=p.z+uz*ahead-ux*width*k;
   if(incoming&&segmentHits(walkingBox({x:u,z:v},.42),player.x,player.z,player.x+playerMotion.x,player.z+playerMotion.z,mount?.83:.44))continue;
   if(!mount||hypot(u-player.x,v-player.z)>1.48)choices.push([u,v]);
  }
  const path=localPath(n,choices,boxes);
  diagnostics.path(n,!!path,crowded?'crowded':'blocked');
  if(path){
   if(!moving)n.resumeDelay=1.65;
   beginDetour(n,path);
  }
  else if(moving){
   if(n.role)rejoin(n);
   else n.index=(n.index+1)%n.route.length;
  }
 }
 if(near<1.38)turn(n.body,player.x-p.x,player.z-p.z,dt);
 n.animate(time,dt,0,0);return true;
}

// The same closed route supplies the terrain paint, vegetation exclusion and wheel tracks.
const tradeBins=new Map(),wagons=[];
let tradeRoute;
function layTradeRoad(){
 const knots=content.tradeRoad();
 if(!knots.length)return;
 tradeRoute=new T.CatmullRomCurve3(knots.map(([x,z])=>V(x,0,z)),true);
 tradeRoute.arcLengthDivisions=3500;
 // Smooth the road longitudinally before blending its shoulders into the hills.
 const samples=tradeRoute.getSpacedPoints(1700).slice(0,-1);
 const terrain=samples.map(p=>content.terrain.siteGround(p.x,p.z,content.terrain.relief(p.x,p.z)));
 for(const [index,p] of samples.entries()){
  for(let offset=-23;offset<=23;offset++)
   p.y+=terrain[(index+offset+samples.length)%samples.length]/47;
  for(const s of content.places.sites)if(s.type==='city'||s.type==='village'&&s.onTradeRoad)
   p.y=mix(s.y,p.y,smooth(s.r-5,s.r+19,hypot(p.x-s.x,p.z-s.z)));
  const i=floor(p.x/10),j=floor(p.z/10);
  for(let u=i-1;u<=i+1;u++)for(let v=j-1;v<=j+1;v++){
   const k=u*256+v;
   if(!tradeBins.has(k))tradeBins.set(k,[]);
   tradeBins.get(k).push(p);
  }
 }
}
function gradeRoad(x,z,y){
 const points=tradeBins.get(floor(x/10)*256+floor(z/10));
 if(!points)return y;
 let sum=0,weight=0,distance=100;
 for(const p of points){
  const d=(x-p.x)**2+(z-p.z)**2;
  if(d>=100)continue;
  const w=1/(1+d)**2;
  sum+=p.y*w;weight+=w;distance=min(d,distance);
 }
 return weight?mix(sum/weight,y,smooth(2.5,10,sqrt(distance))):y;
}
function tradeDistance(x,z){
 if(!content.nearTradeRoad(x,z))return 20;
 const points=tradeBins.get(floor(x/10)*256+floor(z/10));
 if(!points)return 20;
 let d=400;
 for(const p of points)d=min(d,(x-p.x)**2+(z-p.z)**2);
 return sqrt(d);
}

// A player may drive their own team or take the spare seat on a trade run.
// Keep the two kinds of carriage on the same chassis and animation clock.
let coach=null,aboard=null;
function coachTeam(index,freight){
 const root=group(world);
 root.name=freight?'Trade carriage':'Your carriage';
 const parts=makeCoach(root,index,freight);
 const draft=horse(root,0,[0x85452b,0xc3a77c,0x523328][index%3],0x352420,ivory,index,true);
 return {root,...parts,draft,bounds:{},speed:0,turn:0,distance:0};
}
function tradeTraffic(service){
 const length=tradeRoute.getLength();
 for(const [i,name] of content.drivers.entries()){
  const w=coachTeam(i,true);
  const driver=character(i%2?4:3,0,0,0,'civilian',[0x246060,0x922f35,0x876325][i%3],name,"Carter");
  w.driver=driver;w.distance=(length*i/content.drivers.length+18)%length;w.speed=3.65;
  if(service){
   w.service=service;
   const departure=service.departures?.[i];
   if(departure){
    driver.saveId=departure.id;
    w.distance=departure.distance;
   }
  }
  wagons.push(w);
  npcs.push(Object.assign(driver,{name,carriage:w,traveler:true,job:'Carter',line:content.carriageLine}));
  drive(w,0);
 }
}
function carriageBounds(x,z,angle){
 const c=cos(angle),s=sin(angle);
 return {x:x+s*1.72,z:z+c*1.72,c,s,w:1.13,d:3.16};
}
function roadHeight(x,z,y){
 return content.groundHeight({x,z,y});
}
function showTeam(w,axle,angle,team,heading,dt,ds){
 const {root,driver,cart,draft}=w;
 const b=w.bounds=carriageBounds(axle.x,axle.z,angle);
 const p=worldTools.viewpoint;
 root.visible=aboard===w||hypot(p.x-axle.x,p.z-axle.z)<105;
 if(driver){
  driver.body.visible=root.visible;
  if(!root.visible)driver.body.position.copy(axle);
 }
 // Keep the simulation and bounds current, even outside the draw radius.
 cart.position.copy(axle);
 cart.rotation.y=angle;
 if(!root.visible)return;
 const left=roadHeight(axle.x-b.c,axle.z+b.s,axle.y);
 const right=roadHeight(axle.x+b.c,axle.z-b.s,axle.y);
 const bank=clamp(atan2(right-left,2),-.38,.38);
 cart.rotation.set(-atan2(team.y-axle.y,3.24),angle,bank,'YXZ');
 draft.model.position.copy(team);
 const dx=sin(heading)*.68,dz=cos(heading)*.68;
 const front=roadHeight(team.x+dx,team.z+dz,team.y);
 const rear=roadHeight(team.x-dx,team.z-dz,team.y);
 draft.model.rotation.set(-atan2(front-rear,1.36),heading,0,'YXZ');
 animateHorse(draft,dt,ds,w.speed);
 animateCoach(w,dt,ds);
 if(driver){
  seatCoach(w,driver,true);
  driver.animate(time,dt,0,0);
  poseCoach(w,driver,true);
 }
}
// A service describes a two-way run on the closed route. The world supplies
// a signed distance along the corridor and the heading on that axis. This
// also works for a curved road with a surveyed distance rather than X or Z.
function serviceLimit(w,dt){
 const {position,heading,lane,layover,stops,exit}=w.service;
 const at=position(w),dir=Math.sign(heading(w)),r=abs(at),outbound=dir*at>0;
 const n=w.driver;
 let limit=Infinity;
 // Give the nearest team the single track, resolving simultaneous arrivals
 // in registration order. A stopped team retains priority through the lane.
 if(lane&&!outbound&&r>=lane.entry&&r<lane.approach&&wagons.some((o,j)=>{
  if(o===w||o.service!==w.service)return false;
  const other=abs(position(o));
  return other<r||other===r&&j<wagons.indexOf(w);
 }))limit=max(0,(r-lane.hold)*1.3);
 // Finish the trip before waiting at the terminus. Keep an authored
 // turnaround out of sight when a passenger or observer follows the team.
 if(layover&&outbound&&r>=layover.from&&r<layover.until){
  const {start,end,at,visibility}=layover,h=climate.hour;
  const closed=start<end?h<start||h>=end:h>=end&&h<start;
  const q=w.cart.position,p=worldTools.viewpoint;
  if(closed||hypot(q.x-p.x,q.z-p.z)<visibility)
   limit=min(limit,r>=at-.05?0:(at-r)*1.4);
 }
 // The driver's saved deadline stays set until the team clears the stop.
 const stop=stops?.find(s=>s.direction===dir&&abs(at-s.at)<s.approach);
 if(stop){
  const distance=(stop.at-at)*dir;
  if(!n.handover&&distance<=.1)n.handover=time+stop.dwell;
  if(!n.handover)limit=min(limit,max(.3,distance*1.45));
  else if(time<n.handover)limit=0;
 }else if(stops)n.handover=0;
 // Retry the normal animated exit at each safe tread. Cap even the final
 // step at the waiting line if a passer or obstacle still blocks both.
 if(exit&&outbound&&r>=exit.from&&aboard===w&&!boarding){
  if(planTransfer(null,w,true)){
   startTransfer(null,w,true);
   if(boarding&&exit.message)displayMessage(n.name,exit.message,3);
  }
  limit=min(limit,max(0,(exit.until-r)/dt));
 }
 return limit;
}
function drive(w,dt){
 const length=tradeRoute.getLength();
 const at=d=>tradeRoute.getPointAt(((w.distance+d+length)%length)/length);
 const player=hero.body.position;
 if(dt){
  const limit=w.service?serviceLimit(w,dt):Infinity;
  const nose=at(4.5),ahead=at(7);
  const blocked=boarding?.coach===w||aboard!==w&&segmentHits({x:player.x,z:player.z,w:.38,d:.38,c:1,s:0},nose.x,nose.z,ahead.x,ahead.z,mount?1.31:.87)||
   coach&&segmentHits(coach.bounds,nose.x,nose.z,ahead.x,ahead.z,1.03)||
   npcs.some(n=>{
    if(n.carriage||!n.body.visible)return false;
    const p=n.body.position;
    return abs(p.x-nose.x)<4&&abs(p.z-nose.z)<4&&
     segmentHits({x:p.x,z:p.z,w:.32,d:.32,c:1,s:0},nose.x,nose.z,ahead.x,ahead.z,.87);
   })||
   horses.some(h=>h.parked&&segmentHits(h.bounds,nose.x,nose.z,ahead.x,ahead.z,.8))||
   wagons.some(other=>other!==w&&(other.distance-w.distance+length)%length<9);
  w.braking=blocked;
  w.speed=min(limit,mix(w.speed,blocked?0:3.65,1-exp(-dt*(blocked?9:2))));
  w.distance=(w.distance+dt*w.speed)%length;
 }
 const axle=at(0),team=at(3.24),ahead=at(4.24);
 const theta=atan2(team.x-axle.x,team.z-axle.z),diff=theta-w.cart.rotation.y;
 w.turn=dt?atan2(sin(diff),cos(diff))/dt:0;
 // A bridge can carry the team above the sampled riverbed.
 const roadFloor=content.tradeDeck||elevation;
 axle.y=roadFloor(axle.x,axle.z);team.y=roadFloor(team.x,team.z);
 showTeam(w,axle,theta,team,atan2(ahead.x-team.x,ahead.z-team.z),dt,w.speed*dt);
}

const coachOverlap=placement.overlap;
function indoorTravelLimit(p){
 return content.places.shelterAt(p)&&!content.places.coveredRoad?.(p);
}
function carriageFits(x,y,z,angle,calling=false){
 const b=carriageBounds(x,z,angle);
 if(abs(b.x)+abs(b.s)*b.d+abs(b.c)*b.w>mapLimit-.15||
    abs(b.z)+abs(b.c)*b.d+abs(b.s)*b.w>mapLimit-.15)return false;
 if(placement.vehicleObstacle(b,y,solids,.045))return false;
 if(thresholds.some(d=>d.progress<.75&&coachOverlap(b,d.gate,.04))||
    wagons.some(w=>coachOverlap(b,w.bounds,.1))||
    horses.some(h=>h.parked&&coachOverlap(b,h.bounds,.1))||
    nearbyTrunks.some(t=>within(b,t.x,t.z,t.r+.06)))return false;
 if(npcs.some(n=>{
  const p=n.body.position;
  if(n.carriage||n.dormant||n.vitals?.downUntil||abs(p.y-y)>=2.5||!within(b,p.x,p.z,.34))return false;
  // A pedestrian approaching a stopped team must not lock it in place.
  const prev=coach?.bounds;
  return calling||!prev||!within(prev,p.x,p.z,.34)||
   (p.x-b.x)**2+(p.z-b.z)**2<=(p.x-prev.x)**2+(p.z-prev.z)**2;
 }))return false;
 if(calling){
  if(nearbyBushes.some(t=>within(b,t.x,t.z,t.r)))return false;
  for(const tile of tilesNear(x,z,10))if(tile.stones.some(t=>within(b,t.x,t.z,t.w)))return false;
 }
 // Reject steep banks and unsupported corners. Use the same decks as the
 // player so the full length can cross a bridge without entering the river.
 let last;
 for(const d of [-1.4,0,1.3,2.4,3.3,4.3,4.88]){
  const u=x+d*b.s,v=z+d*b.c,h=roadHeight(u,v,y);
  if(h<=waterAt(u,v)+.065||abs(h-y)>.18+.46*abs(d)||last!=null&&abs(h-last)>.62||
     indoorTravelLimit({x:u,y:h,z:v}))return false;
  last=h;
  const half=d<2?1.12:.59;
  for(const side of [-half,half]){
   const X=u+side*b.c,Z=v-side*b.s,H=roadHeight(X,Z,h);
   if(H<=waterAt(X,Z)+.04||abs(H-h)>.11+.35*half||calling&&!openCountry(X,Z))return false;
  }
 }
 return true;
}
let personalTeam;
function placeCarriage(x,y,z,angle){
 // Reuse a single vehicle. Summoning it must not change seeded world content.
 if(!personalTeam){
  const before=seed;
  try{personalTeam=coachTeam(0,false)}finally{seed=before}
 }
 coach=personalTeam;
 coach.speed=coach.turn=coach.inputTurn=0;
 coach.cart.position.set(x,y,z);coach.cart.rotation.set(0,angle,0,'YXZ');
 updateCarriage(0,0,0,false,false);
}
function callCarriage(){
 if(content.vessel?.active)return;
 if(!active()||worldTools.moving||boarding||aboard||mount||maneuver||jumping||resting||swimming)return;
 const p=hero.body.position,a=hero.body.rotation.y;
 if(room||onLookout()||!openCountry(p.x,p.z)||content.places.shelterAt(p)||elevation(p.x,p.z)<=waterAt(p.x,p.z)){
  displayMessage('Call carriage','Find a clear stretch of open countryside.');return;
 }
 for(const r of [2.4,3.6,5.4,7.2])for(const offset of [0,.23,-.23,.47,-.47,.76,-.76]){
  const angle=a+offset,x=p.x+r*sin(angle),z=p.z+r*cos(angle),y=elevation(x,z);
  if(!carriageFits(x,y,z,angle,true))continue;
  if(solids.some(b=>!(p.y<b.minFeet||p.y>=b.maxFeet)&&segmentHits(b,p.x,p.z,x,z,.36))||
     nearbyTrunks.some(t=>segmentHits(walkingBox(t,t.r),p.x,p.z,x,z,.33)))continue;
  placeCarriage(x,y,z,angle);
  sound.effect('horse',coach.draft.model.position);
  diagnostics.record('carriage',{action:'call',x,z});
  displayMessage('Your carriage','Approach the rear step or either side to drive.',2.6);
  updateAction();updateNavigation();return;
 }
 displayMessage('No room for a carriage','Face along a wider road or try a flatter clearing.',2.4);
}
function nearbyCarriage(p){
 let best=2.74,result=null;
 function check(w){
  const q=w.cart.position,d=hypot(q.x-p.x,q.z-p.z);
  if(d>best||abs(p.y-q.y)>1.35||!w.root.visible)return;
  if(solids.some(b=>b.h>1.25&&!(p.y<b.minFeet||p.y>=b.maxFeet)&&segmentHits(b,p.x,p.z,q.x,q.z,.08))||
     thresholds.some(o=>o.progress<.75&&segmentHits(o.gate,p.x,p.z,q.x,q.z,.1)))return;
  best=d;result=w;
 }
 if(coach)check(coach);
 for(const w of wagons)check(w);
 return result;
}
function carriageLabel(w){
 return w.driver?'Ride with '+w.driver.name:'Drive carriage';
}
// The shafts and horse are narrower than the wheels. On a walkway bounded
// by parapets, this strip of space lets a driver get down and walk ahead.
function carriageAt(w,x,z,r){
 const b=w.bounds;
 if(!within(b,x,z,r))return false;
 const dx=x-b.x,dz=z-b.z;
 return dx*b.s+dz*b.c<1.38-1.72+r||abs(dx*b.c-dz*b.s)<.58+r;
}
function releaseCarriage(){
 if(aboard===coach&&coach)coach.turn=coach.inputTurn=coach.speed=0;
 aboard=null;
}
function rideAction(p){
 if(aboard)return {label:'Step off',vehicle:aboard,action:()=>startTransfer(null,aboard,true)};
 if(mount)return jumping||onLookout()?null:{label:'Dismount',horse:mount,action:()=>startTransfer(mount,null,true)};
 if(!onFoot()||room)return null;
 const vehicle=nearbyCarriage(p),cart=vehicle?.cart.position;
 // A parked horse and a carriage can both be within reach.
 const horse=readyHorse(cart?hypot(p.x-cart.x,p.z-cart.z):Infinity);
 if(horse)return {label:'Ride '+content.story.horseNames[horse.index],horse,action:()=>startTransfer(horse,null,false)};
 if(vehicle)return {label:carriageLabel(vehicle),vehicle,action:()=>startTransfer(null,vehicle,false)};
 return null;
}

// Advance the axle along a circular arc. Turn radius grows at speed and
// reversing changes the sign of the turn. No pivoting a team in place.
function updateCarriage(dt,steering,throttle,fast,brake){
 const w=coach,axle=w.cart.position.clone();
 let angle=w.cart.rotation.y,ds=0;
 const driving=aboard===coach&&!boarding&&!worldTools.moving;
 if(driving&&dt){
  const goal=brake?0:throttle>0?(fast?8:4):throttle<0?-1.8:0;
  const accel=brake?14:goal*w.speed<0||abs(goal)<abs(w.speed)?6:3.9;
  const start=w.speed;
  w.speed+=clamp(goal-w.speed,-accel*dt,accel*dt);
  w.inputTurn=mix(w.inputTurn,steering,1-exp(-8*dt));
  const dist=(start+w.speed)*.5*dt;
  const steps=Math.ceil(abs(dist)/.14);
  const step=steps?dist/steps:0;
  const curve=-w.inputTurn/(4.55+.33*abs(w.speed));
  for(let i=0;i<steps;i++){
   const da=curve*step;
   const x=axle.x+sin(angle+da*.5)*step,z=axle.z+cos(angle+da*.5)*step;
   const y=roadHeight(x,z,axle.y);
   if(abs(y-axle.y)>.26||!carriageFits(x,y,z,angle+da)){
    w.speed=0;break;
   }
   axle.set(x,y,z);angle+=da;ds+=step;
  }
  w.distance+=ds;
  yaw+=angle-w.cart.rotation.y;
  w.turn=(angle-w.cart.rotation.y)/dt;
  const galloping=fast&&ds>0&&w.speed>4;
  changeStamina(dt*(galloping?-.052:.135));
 }else w.turn=w.speed=w.inputTurn=0;
 const tx=axle.x+3.24*sin(angle),tz=axle.z+3.24*cos(angle);
 const team=V(tx,roadHeight(tx,tz,axle.y),tz);
 const lead=atan2(3.24*w.turn*Math.sign(w.speed),max(1.3,abs(w.speed)));
 showTeam(w,axle,angle,team,angle+lead,dt,ds);
}
function updateTraffic(dt,x,z,fast){
 if(coach)updateCarriage(dt,x,-z,fast,keys.has('Space'));
 for(const w of wagons){
  const prev=w.cart.rotation.y;
  drive(w,dt);
  if(w===aboard&&!boarding&&!worldTools.moving){
   const diff=w.cart.rotation.y-prev;
   yaw+=atan2(sin(diff),cos(diff));
   changeStamina(.135*dt);
  }
 }
 if(aboard&&!boarding)seatCoach(aboard,hero,!aboard.driver);
}
function saveCarriage(){
 const state=coach?{p:coach.cart.position.toArray(),a:coach.cart.rotation.y}:null;
 return {coach:state,aboard:aboard?(aboard.driver?.saveId||'personal'):null};
}
function loadCarriage(s){
 releaseCarriage();
 if(s.coach)placeCarriage(...s.coach.p,s.coach.a);
 else if(coach){coach.root.visible=false;coach=null}
 if(s.aboard){
  aboard=s.aboard==='personal'?coach:wagons.find(w=>w.driver.saveId===s.aboard)||null;
  if(aboard)seatCoach(aboard,hero,!aboard.driver);
 }
}

function updateRidePanel(){
 const panel=$('coachPanel');
 $('callCoach').hidden=$('callHorse').hidden=$('callHorse').hidden||!!(boarding||aboard||focus?.horse||focus?.vehicle);
 const helm=content.vessel?.active&&content.vessel;
 panel.hidden=!!boarding||!(aboard||helm);
 if(!panel.hidden){
  const label=helm?helm.name:aboard.driver?'Riding with '+aboard.driver.name:'Carriage';
  if($('coachName').textContent!==label)$('coachName').textContent=label;
  $('coachHelp').hidden=!!aboard?.driver;
  const speed=helm?helm.knots+' kn':Math.round(abs(aboard.speed)*3.6)+' km/h';
  if($('coachSpeed').textContent!==speed)$('coachSpeed').textContent=speed;
 }
}

// Walk to a mounting point first. Both the approach and the animation use
// the same world-space foot position, including on a sloping bridge.
let boarding=null;
function transferPoint(b,x,z){
 const p=b.origin,u=p.x+x*b.c+z*b.s,v=p.z-x*b.s+z*b.c;
 return V(u,roadHeight(u,v,p.y),v);
}
function clearTransfer(b,p,q,climb=false){
 if(max(abs(q.x),abs(q.z))>mapLimit-.34||q.y<=waterAt(q.x,q.z)+.025||
    abs(q.y-p.y)>.76||indoorTravelLimit(q))return false;
 const hits=(o,r=.32)=>segmentHits(o,p.x,p.z,q.x,q.z,r);
 if(solids.some(o=>!(q.y<o.minFeet||q.y>=o.maxFeet)&&hits(o))||
    thresholds.some(d=>d.progress<.75&&hits(d.gate))||
    nearbyTrunks.some(t=>hits(walkingBox(t,t.r)))||
    wagons.some(w=>w!==b.coach&&hits(w.bounds))||coach&&coach!==b.coach&&hits(coach.bounds)||
    horses.some(h=>h!==b.horse&&h.parked&&hits(h.bounds)))return false;
 // Approaching riders reserve this spot, giving a passer time to yield.
 // Check it again before lifting off the ground. Exits need free space now.
 if(climb)return !b.leaving&&!b.foot||!npcs.some(n=>n!==b.coach?.driver&&abs(n.body.position.y-q.y)<2&&
  hypot(n.body.position.x-q.x,n.body.position.z-q.z)<.63);
 const steps=Math.ceil(p.distanceTo(q)/.4);
 for(let i=1;i<steps;i++){
  const u=i/steps,x=mix(p.x,q.x,u),z=mix(p.z,q.z,u);
  const y=roadHeight(x,z,p.y);
  if(y<=waterAt(x,z)+.025||abs(y-mix(p.y,q.y,u))>.38)return false;
 }
 return true;
}
function approachPath(b,target,side){
 const p=hero.body.position,o=b.origin;
 if(b.stall){
  // Clear the gate before the horse comes out.
  const wait=transferPoint(b,side*1.08,-1.62);
  if(clearTransfer(b,p,wait)&&clearTransfer(b,wait,target))return [wait,target];
  return;
 }
 const box={x:o.x,z:o.z,c:b.c,s:b.s,w:b.horse?.49:1.13,d:b.horse?1.28:1.43};
 const line=(a,q)=>!segmentHits(box,a.x,a.z,q.x,q.z,.27)&&clearTransfer(b,a,q);
 if(line(p,target))return [target];
 // Around the rump or the nose of a horse. A coach has shafts in front,
 // so round its rear wheels instead of cutting through the hitch or bench.
 const fromFront=(p.x-o.x)*b.s+(p.z-o.z)*b.c>0;
 for(const z of b.horse?(fromFront?[1.94,-1.8]:[-1.8,1.94]):[-1.91]){
  const x=side*(box.w+.47),near=transferPoint(b,x,z),far=transferPoint(b,-x,z);
  if(!line(near,target))continue;
  if(line(p,near))return [near,target];
  if(line(p,far)&&line(far,near))return [far,near,target];
 }
}
function planTransfer(horse,vehicle,leaving,berth){
 const model=horse?horse.model:vehicle.cart;
 const stall=horse&&!horse.parked&&!leaving?horse.stall:null;
 const a=berth?berth.angle:stall?stall.rotation.y:model.rotation.y;
 const origin=berth?berth.origin:stall?stall.localToWorld(V(model.position.x,0,4.52)):model.position.clone();
 if(stall)origin.y=roadHeight(origin.x,origin.z,origin.y);
 const b={horse,coach:vehicle,leaving,origin,angle:a,c:cos(a),s:sin(a),stall};
 const p=hero.body.position;
 const side=vehicle?(vehicle.driver?1:-1):leaving?horse.mountSide||1:
  (p.x-origin.x)*b.c-(p.z-origin.z)*b.s>=0?1:-1;
 const options=horse?[[1.08,0],[-1.08,0],[.96,0],[-.96,0]]:
  [[1.56,.24],[.99,1.98],...(!vehicle.driver?[[-1.56,.24],[-.99,1.98]]:[])];
 for(const [x,z] of options){
  const u=side*x,foot=transferPoint(b,u,z);
  if(!clearTransfer(b,origin,foot,true))continue;
  const route=leaving?[]:approachPath(b,foot,Math.sign(u));
  if(!route)continue;
  return Object.assign(b,{foot,side:Math.sign(u),route});
 }
}
function startTransfer(horse,vehicle,leaving){
 if(boarding||worldTools.moving||!active())return;
 const b=planTransfer(horse,vehicle,leaving);
 if(!b){
  displayMessage(leaving?'No safe footing':'No clear approach',
   leaving?'Wait for a gap or move to a wider spot.':'Try the other side or find more space.',2.5);
  return;
 }
 clearInput();
 toastEnd=0;$('toast').hidden=true;
 boarding=b;
 b.anchor=hero.body.position.clone();
 b.shadowOrigin=hero.rig.sh.position.clone();
 b.shadowOpacity=hero.rig.sh.material.opacity;
 b.elapsed=b.clock=b.settle=0;
 b.seated=leaving?1:0;
 b.duration=horse?1.22:1.14;
 b.yaw=yaw;b.pitch=pitch;
 b.transfer=leaving;
 if(vehicle)vehicle.speed=vehicle.turn=0;
 if(horse){
  horse.stepAside=null;horse.runningSpeed=0;
  if(b.stall){
   b.stallPose={p:horse.model.position.toArray(),a:horse.model.rotation.y};
   sound.effect('horse',b.origin);
  }
 }
 updateAction();updateNavigation();
}

// The two halves of the stall door fold back against the partitions.
function leadFromStall(b,dt){
 const h=b.horse,model=h.model;
 const progress=smooth(.3,2.24,b.elapsed);
 const open=smooth(0,.37,b.elapsed)*(1-smooth(1.94,2.35,b.elapsed));
 for(const gate of h.gates)gate.rotation.y=gate.userData.swing*open;
 const prev=model.position.z;
 model.position.z=mix(b.stallPose.p[2],4.52,progress);
 model.rotation.y=b.stallPose.a*(1-progress);
 const d=model.position.z-prev;
 animateHorse(h,dt,d,d/dt);
}
function stopTransfer(){
 const b=boarding;
 if(!b)return;
 if(b.stall){
  for(const gate of b.horse.gates)gate.rotation.y=0;
  if(!b.transfer){
   const model=b.horse.model;
   model.position.fromArray(b.stallPose.p);model.rotation.y=b.stallPose.a;
   animateHorse(b.horse,0,0,0);
  }
 }
 if(b.transfer){
  hero.body.position.copy(b.anchor);
  hero.rig.sh.position.copy(b.shadowOrigin);
  hero.rig.sh.material.opacity=b.shadowOpacity;
 }
 boarding=null;
}
function approachRide(b,dt){
 const {body}=hero,p=body.position;
 if(b.stall)leadFromStall(b,dt);
 if(b.route.length){
  const q=b.route[0],x=q.x-p.x,z=q.z-p.z,d=hypot(x,z);
  const step=min(d,dt*min(3.12,.84+b.elapsed*11));
  if(d>.02)turn(body,x,z,dt);
  if(d<=step+.0001){p.copy(q);b.route.shift()}
  else{
   p.x+=step*x/d;p.z+=step*z/d;
   p.y=roadHeight(p.x,p.z,p.y);
  }
  return step;
 }
 // Turn into the stirrup or footboard and plant both boots before the lift.
 b.settle+=dt;
 turn(body,b.s,b.c,dt);
 if(b.settle<.24||b.stall&&b.elapsed<2.35)return 0;
 if(!clearTransfer(b,b.origin,b.foot,true)){
  if(b.settle<1.24||b.stall&&b.elapsed<3.12)return 0;
  stopTransfer();
  if(b.stall)park(b.horse,b.origin.x,b.origin.z,b.angle,b.origin.y);
  displayMessage('No room to climb on','Wait for the way to clear.',2);return 0;
 }
 body.rotation.y=b.angle;
 if(b.horse){
  const h=mount=lastHorse=b.horse;
  h.lastCheck=h.lastSafe=null;h.mountSide=b.side;
  h.parked=false;
  if(b.stall){
   world.add(h.model);
   h.model.position.copy(b.origin);
   h.model.rotation.y=b.angle;
  }
 }else aboard=b.coach;
 b.transfer=true;
 return 0;
}
function completeTransfer(b){
 const {horse,coach:w,leaving}=b;
 stopTransfer();
 if(leaving){
  if(horse){
   park(horse,b.origin.x,b.origin.z,b.angle,b.origin.y);
   mount=null;
  }else releaseCarriage();
  hero.body.position.copy(b.foot);hero.body.rotation.y=b.angle;
 }else if(horse){
  displayMessage(content.story.horseNames[horse.index],'Hold '+keyLabel('ShiftLeft')+' to gallop.',2);
  recordMount(horse.index);
 }else if(w.driver)displayMessage('Riding with '+w.driver.name,w.driver.line,3.6);
 else displayMessage('Driving your carriage',keyLabel('KeyW')+' to drive · '+keyLabel('KeyS')+' to reverse · '+keyLabel('ShiftLeft')+' for speed',3.3);
 diagnostics.record(horse?'horse':'carriage',{action:leaving?'exit':'board',driver:w?.driver?.name});
}
function stepTransfer(dt){
 const b=boarding;
 b.elapsed+=dt;
 if(!b.transfer){
  const distance=approachRide(b,dt);
  if(!b.transfer)return distance;
 }
 if(b.horse)animateHorse(b.horse,dt,0,0);
 b.clock=min(1,b.clock+dt/b.duration);
 b.seated=b.leaving?1-b.clock:b.clock;
 if(!b.grip&&b.clock>(b.leaving?.15:.31)){
  sound.effect(b.horse||b.leaving?'pack':'rung');b.grip=true;
 }
 if(!b.contact&&b.clock>.73){
  sound.effect(b.leaving?'land':'pack');b.contact=true;
 }
 if(b.coach){
  seatCoach(b.coach,hero,!b.coach.driver);
  b.anchor.copy(hero.body.position);
 }else b.anchor.copy(b.origin);
 hero.body.position.lerpVectors(b.foot,b.anchor,smooth(.12,.86,b.seated));
 if(b.clock>=1){frameTransfer(b);completeTransfer(b)}
 return 0;
}
// Evaluate each pose in the seat's coordinate frame, then restore the
// continuously moving world root for the camera, sound and nearby actors.
function animateTransfer(dt){
 const b=boarding,{body,rig}=hero;
 const here=body.position.clone();
 body.position.copy(b.anchor);
 hero.animate(time,dt,0,0);
 if(b.horse)poseHorseTransfer(b.horse,hero,b.side,b.foot,b.seated,b.leaving);
 else{
  poseCoach(b.coach,hero,!b.coach.driver);
  poseCoachTransfer(b.coach,hero,b.side,b.foot,b.seated,b.leaving);
 }
 const offset=body.worldToLocal(here.clone());
 rig.base.position.sub(offset);
 body.position.copy(here);
 // Let the contact shadow fade at the planted foot as it leaves the ground.
 const shadow=rig.sh;
 shadow.visible=b.seated<.4;
 if(shadow.visible){
  shadow.position.copy(body.worldToLocal(b.foot.clone())).add(b.shadowOrigin);
  shadow.material.opacity=b.shadowOpacity*(1-smooth(.14,.4,b.seated));
 }
}

// Ease around to the working side for the lift and return behind the
// rider. Manual camera input always takes precedence over this framing.
function frameTransfer(b){
 if(b.manual)return;
 const short=a=>atan2(sin(a),cos(a));
 const rear=b.angle-PI,profile=rear-b.side*1.24;
 if(reducedMotion.matches){
  if(!b.leaving)yaw=b.yaw+short(rear-b.yaw)*smooth(0,1.4,b.elapsed);
  return;
 }
 const start=smooth(0,b.leaving?.59:1.1,b.elapsed),finish=smooth(.53,1,b.clock);
 const look=b.yaw+short(profile-b.yaw)*start;
 yaw=look+short((b.leaving?b.yaw:rear)-look)*finish;
 pitch=mix(mix(b.pitch,.155,start),b.leaving?.14:b.coach?.31:.14,finish);
}

// The same oriented footprint can supply rain cover, rideable shelter
// and scenery exclusions. Width and depth are half-extents, as in within().
function stableShelter(roof,angle=0){
 const bounds={...roof,c:cos(angle),s:sin(angle)};
 return (x,z,r=0)=>within(bounds,x,z,r);
}

// A resident animal feeds in place without joining the player's roster.
function stableFeeding(horse,{lower,sway,rate}){
 animations.push((t,dt)=>{
  animateHorse(horse,dt,0,0,false,t);
  horse.neck.rotation.x+=lower+sway*sin(t*rate);
 });
}

// Berth and post are local to the stable. A bay can be a horse's initial
// home or an additional hitch on another road. Parked poses already save.
function hitchBay(g,{horse,berth,post,label,radius,blocked,success,initial=true}){
 const [x,z]=point(g,berth[0],berth[1]);
 const angle=new T.Euler().setFromQuaternion(g.getWorldQuaternion(new T.Quaternion()),'YXZ').y+(berth[2]||0);
 const y=g.matrixWorld.elements[13],bounds=horseBounds(x,z,angle);
 const origin=V(x,roadHeight(x,z,y),z);
 function available(){
  if(!horse.parked||!onFoot())return false;
  const p=horse.model.position,d=hypot(p.x-x,p.z-z);
  return d>.35&&d<radius;
 }
 function clear(){
  const p=hero.body.position;
  if(within(bounds,p.x,p.z,.42)||!horseFits(horse,x,z,angle))return false;
  if(npcs.some(n=>{
   const q=n.body.position;
   return !n.dormant&&abs(q.y-origin.y)<2&&within(bounds,q.x,q.z,.34);
  }))return false;
  // Test the stirrup positions before moving the horse. Mounting and
  // dismounting will check the route and recheck the tread at use time.
  return !!planTransfer(horse,null,true,{origin,angle});
 }
 if(initial){
  if(!clear())throw Error('Blocked stable bay for '+label);
  park(horse,x,z,angle,y);
 }
 const tie=interact(g,...post,label,()=>{
  if(!available())return;
  if(!clear()){displayMessage(...blocked);return}
  park(horse,x,z,angle,y);
  sound.effect('horse',horse.model.position);
  displayMessage(...success);
 });
 tie.available=available;
 return tie;
}

const horses = [];
let mount = null, swimming = false, jumping = false, verticalSpeed = 0;
let stamina = 1, winded = false;
function changeStamina(delta){
 stamina=unlimitedStamina.checked?1:clamp(stamina+delta,0,1);
 if(!stamina)winded=true;
 else if(stamina>.35)winded=false;
}
const discovered = new Set([playerStart.name]);
let lastHorse=null;

function readyHorse(limit=Infinity){
 if(boarding||aboard||maneuver||mount||room||resting||swimming||jumping)return null;
 const p=hero.body.position;
 let closest=null,distance=min(2.2,limit);
 for(const horse of horses){
  if(!horse.parked&&horse.callOnly)continue;
  const pos=horse.parked?horse.model.position:horse.gate;
  if(horse.parked&&abs(p.y-pos.y)>2)continue;
  const d=hypot(p.x-pos.x,p.z-pos.z);
  if(d<distance&&!solids.some(b=>b.h>1.3&&!(p.y<b.minFeet||p.y>=b.maxFeet)&&segmentHits(b,p.x,p.z,pos.x,pos.z,0))){
   closest=horse;distance=d;
  }
 }
 return closest;
}
function openCountry(x,z){
 return campDistance(x,z)>21&&!content.places.sites.some(s=>hypot(x-s.x,z-s.z)<=s.r+3);
}
// Check the whole horse, including its neck and hindquarters, against the
// terrain and static scenery. Include small rocks that don't block walking.
function horseFits(h,x,z,a,calling=false){
 const y=calling?elevation(x,z):roadHeight(x,z,h.model.position.y),dx=sin(a),dz=cos(a);
 if(calling){
  if(solids.some(b=>!(y<b.minFeet||y>=b.maxFeet)&&segmentHits(b,x-dx,z-dz,x+1.23*dx,z+1.23*dz,.57)))return false;
  if(nearbyBushes.some(b=>within(horseBounds(x,z,a),b.x,b.z,b.r)))return false;
 }
 for(const offset of [-.92,-.42,.12,.65,1.18]){
  const u=x+dx*offset,v=z+dz*offset;
  if(max(abs(u),abs(v))>mapLimit-.7||calling&&!openCountry(u,v))return false;
  const ground=roadHeight(u,v,y);
  if(ground<=waterAt(u,v)+.08||abs(ground-y)>.62)return false;
  if(!calling&&solids.some(b=>!(ground<b.minFeet||ground>=b.maxFeet)&&within(b,u,v,.57)))return false;
  if(indoorTravelLimit({x:u,y:ground,z:v}))return false;
  if(coach&&within(coach.bounds,u,v,.65)||wagons.some(w=>within(w.bounds,u,v,.75)))return false;
  if(nearbyTrunks.some(b=>hypot(u-b.x,v-b.z)<b.r+.58))return false;
  if(calling){
   for(const tile of tilesNear(u,v,30)){
    if(abs(tile.x-u)>30||abs(tile.z-v)>30)continue;
    if(tile.stones.some(b=>hypot(u-b.x,v-b.z)<b.w+.62))return false;
   }
   for(const side of [-.55,.55]){
    const X=u+side*dz,Z=v-side*dx,edge=elevation(X,Z);
    if(edge<=waterAt(X,Z)||abs(edge-ground)>.42)return false;
   }
  }
  if(horses.some(other=>other!==h&&other.parked&&within(other.bounds,u,v,.68)))return false;
 }
 return true;
}
function horseBounds(x,z,a){
 return {x,z,c:cos(a),s:sin(a),w:.49,d:1.28};
}
function moveHorse(h,x,z,a,y=h.model.position.y){
 h.model.position.set(x,roadHeight(x,z,y),z);
 h.model.rotation.y=a;
 h.bounds=horseBounds(x,z,a);
}
function park(h,x,z,a,y=h.model.position.y){
 world.add(h.model);h.model.visible=true;
 h.parked=true;h.yieldAt=time+3;h.stepAside=null;
 moveHorse(h,x,z,a,y);
 animateHorse(h,0,0,0);
}
function callHorse(){
 if(content.vessel?.active)return;
 if(!active()||boarding||aboard||maneuver||onLookout())return;
 const p=hero.body.position;
 if(mount||resting||jumping||swimming||room||indoorTravelLimit(p)||!openCountry(p.x,p.z)||elevation(p.x,p.z)<=waterAt(p.x,p.z)){
  displayMessage('Call horse','Stand on dry ground in the open countryside.',2);return;
 }
 const horse=lastHorse||horses[0],a=hero.body.rotation.y;
 for(const distance of [3.4,4.6,6,7.5])for(const offset of [0,.24,-.24,.5,-.5,.75,-.75]){
  const x=p.x+distance*sin(a+offset),z=p.z+distance*cos(a+offset),facing=a+offset+PI;
  if(!horseFits(horse,x,z,facing,true))continue;
  const box=horseBounds(x,z,facing);
  if(npcs.some(n=>within(box,n.body.position.x,n.body.position.z,.8)))continue;
  if(solids.some(b=>!(p.y<b.minFeet||p.y>=b.maxFeet)&&segmentHits(b,p.x,p.z,x,z,.38)))continue;
  if(nearbyTrunks.some(b=>segmentHits({x:b.x,z:b.z,c:1,s:0,w:b.r,d:b.r},p.x,p.z,x,z,.23)))continue;
  park(horse,x,z,facing,elevation(x,z));
  sound.effect('horse',horse.model.position);
  displayMessage(content.story.horseNames[horse.index],'Come closer and press '+keyLabel('KeyE')+' to ride.',2);
  return;
 }
 displayMessage('No clear ground ahead','Turn toward an open space and call again.',2);
}
function dismount(automatic=false){
 if(!mount)return;
 const h=mount,p=hero.body.position,a=hero.body.rotation.y;
 let x=p.x,z=p.z,angle=a;
 if(automatic&&h.lastSafe){
  ({x,z,angle}=h.lastSafe);
 }else if(!horseFits(h,x,z,angle)){
  // At a wall, try parking parallel to it before moving the horse.
  const turn=[PI/2,-PI/2,PI].find(rot=>horseFits(h,x,z,a+rot));
  if(turn)angle=a+turn;
  else{
   // Find the closest usable patch on this side of any wall.
   let found=false;
   search:for(const r of [.65,1.3,1.95,2.6])for(let i=0;i<8;i++){
    const u=p.x+r*sin(i*PI/4),v=p.z+r*cos(i*PI/4);
    if(solids.some(b=>!(p.y<b.minFeet||p.y>=b.maxFeet)&&segmentHits(b,p.x,p.z,u,v,.1)))continue;
    for(const dir of [a,a+PI/2]){
     if(horseFits(h,u,v,dir)){
      x=u;z=v;angle=dir;found=true;break search;
     }
    }
   }
   if(!found&&h.lastSafe)({x,z,angle}=h.lastSafe);
  }
 }
 park(h,x,z,angle);mount=null;
 if(!automatic&&within(h.bounds,p.x,p.z,.34)){
  for(const offset of [1.14,-1.14,.98,-.98]){
   const u=x+offset*cos(angle),v=z-offset*sin(angle);
   const y=roadHeight(u,v,h.model.position.y);
   if(max(abs(u),abs(v))>mapLimit||abs(y-h.model.position.y)>.76||y<=waterAt(u,v)||
      solids.some(b=>!(y<b.minFeet||y>=b.maxFeet)&&segmentHits(b,x,z,u,v,.33))||
      nearbyTrunks.some(b=>hypot(u-b.x,v-b.z)<b.r+.34)||wagons.some(w=>within(w.bounds,u,v,.34))||
      coach&&within(coach.bounds,u,v,.34)||horses.some(other=>other!==h&&other.parked&&within(other.bounds,u,v,.34)))continue;
   p.set(u,y,v);break;
  }
 }
}
function crossesHorse(box,n,look){
 const p=n.body.position;
 if(n.carriage){
  const w=n.carriage,dx=w.bounds.s,dz=w.bounds.c;
  return segmentHits(box,p.x,p.z,p.x+dx*(4+look),p.z+dz*(4+look),.9);
 }
 if(hypot(p.x-box.x,p.z-box.z)>look+2.5)return false;
 if(within(box,p.x,p.z,.45))return true;
 const goal=n.role||n.monster?n.path[0]:n.route?.[n.index];
 if(!goal||n.wait>0)return false;
 const dx=goal[0]-p.x,dz=goal[1]-p.z,k=min(1,look/(hypot(dx,dz)||1));
 return segmentHits(box,p.x,p.z,p.x+dx*k,p.z+dz*k,.45);
}
function yieldHorses(dt){
 for(const h of horses){
  if(boarding?.horse===h||!h.parked||time<h.yieldAt)continue;
  const p=h.model.position,a=h.model.rotation.y;
  if(!h.stepAside){
   h.yieldAt=time+.25;
   if(!npcs.some(n=>crossesHorse(h.bounds,n,2.4)))continue;
   // Prefer a short sideways step, clear of the NPC's next few metres.
   search:for(const r of [1.6,2.35,3.2])for(const dir of [PI/2,-PI/2,0,PI,.78,-.78,2.36,-2.36]){
    const dx=r*sin(a+dir),dz=r*cos(a+dir),x=p.x+dx,z=p.z+dz;
    const dest=horseBounds(x,z,a);
    if(npcs.some(n=>crossesHorse(dest,n,4)))continue;
    for(let i=1;i<=6;i++){
     const u=p.x+dx*i/6,v=p.z+dz*i/6;
     if(!horseFits(h,u,v,a)||within(horseBounds(u,v,a),hero.body.position.x,hero.body.position.z,.33))break;
     if(i===6){h.stepAside={x,z};h.yieldAt=time;break search}
    }
   }
  }
  if(!h.stepAside)continue;
  const dx=h.stepAside.x-p.x,dz=h.stepAside.z-p.z,d=hypot(dx,dz),k=min(1,dt*1.75/(d||1));
  moveHorse(h,p.x+dx*k,p.z+dz*k,a);
  const step=d*k*(dx*sin(a)+dz*cos(a)<0?-1:1);
  animateHorse(h,dt,step,1.75);
  if(k===1){
   h.stepAside=null;h.yieldAt=time+1;
  }
 }
}
function jump(){
 if(content.vessel?.active)return;
 if(resting){getUp();return}
 if(!active()||boarding||aboard||maneuver||playerStrike||hero.vitals.stunUntil>time||room||swimming||jumping||localRoom(hero.body.position)||onLookout())return;
 if(tryVault())return;
 jumping=true;
 verticalSpeed=mount?6.5:5.7;
}
function onLookout(){
 const {x,y,z}=hero.body.position;
 return ladderFloor(x,z,y)!=null;
}
function resetTravel(){
 content.vessel?.release();
 stopTransfer();releaseCarriage();stopManeuver();
 getUp();
 dismount();
 swimming=jumping=winded=false;
 stamina=1;
 verticalSpeed=0;
}
function movementSpeed(sprint){
 if(swimming)return 2.24;
 if(mount)return sprint?12.4:6.1;
 if(room)return sprint?2.89:1.94;
 return sprint?5.17:2.61;
}
function updateTravel(dt,dist,sprint){
 const p=hero.body.position;
 const house=localRoom(p);
 let floorHeight=ladderFloor(p.x,p.z,p.y)??(house?stairPosition(house,p.x,p.z,p.y).height:content.groundHeight(p));
 const surface=waterAt(p.x,p.z),depth=surface-floorHeight;
 if(mount&&(depth>1||room||indoorTravelLimit(p))){
  dismount(true);
  displayMessage('Your horse is waiting outside','',1.8);
 }
 if(room)floorHeight=.083;
 if(campDistance(p.x,p.z)<20 || content.places.settlementName(p)){
  for(const obstacle of solids){
   // Only climb furniture on this floor, matching advance's collision filter.
   if(obstacle.h<1&&!(p.y<obstacle.minFeet||p.y>=obstacle.maxFeet)&&within(obstacle,p.x,p.z,.32))
    floorHeight=max(floorHeight,obstacle.h+obstacle.base);
  }
 }
 if(jumping){
  verticalSpeed-=15*dt;
  // Only a shelter with a low ceiling needs to trim an upward arc.
  const limit=verticalSpeed>0?content.places.shelterAt(p)?.jumpCeiling?.(p):undefined;
  if(limit!=null&&p.y+verticalSpeed*dt>limit){
   p.y=max(p.y,limit);verticalSpeed=0;
  }else p.y+=verticalSpeed*dt;
  if(p.y<=floorHeight && verticalSpeed<0){jumping=false;verticalSpeed=0}
 }
 swimming=depth>swimDepth && (!jumping || p.y<=surface-swimDepth);
 if(swimming){
  jumping=false;verticalSpeed=0;
  p.y=surface-swimDepth+.038*sin(time*3);
 }else if(!jumping)p.y=floorHeight;
 if(mount){
  const angle=hero.body.rotation.y;
  const last=mount.lastCheck;
  if(!jumping&&(!last||hypot(p.x-last.x,p.z-last.z)>.45||abs(last.angle-angle)>.6)){
   mount.lastCheck={x:p.x,z:p.z,angle};
   if(horseFits(mount,p.x,p.z,angle))mount.lastSafe=mount.lastCheck;
  }
  mount.model.position.copy(p);
  mount.model.rotation.y=angle;
  mount.model.visible=true;
  const dx=.72*sin(angle),dz=.72*cos(angle);
  const height=d=>content.groundHeight({x:p.x+d*dx,y:p.y,z:p.z+d*dz});
  const grade=jumping?0:clamp(atan2(height(-1)-height(1),1.44),-.36,.36);
  mount.motion.grade=mix(mount.motion.grade,grade,1-exp(-dt*13));
  animateHorse(mount,dt,dist,dist/(dt||1),jumping);
  mount.shade.position.y=.018-min(1.7,max(0,p.y-floorHeight));
 }
 const exerting=sprint&&dist>.0001&&!swimming;
 changeStamina(dt*(exerting?(mount?-.052:-.075):time<hero.vitals.ready||guardHeld()?0:.135));

}
function updateNavigation(){
 const p=hero.body.position;
 const label=$('area').lastElementChild.textContent;
 if(!room&&!discovered.has(label)){
  discovered.add(label);
  sound.discover(label);
  displayMessage('Discovered',label,2.4,content.sideDiscovery?.(label));
 }
 if(!room&&accepted.size)content.story.visit?.(label);
 const degrees=((round(-yaw*180/PI)%360)+360)%360;
 $('bearing').textContent=['N','NE','E','SE','S','SW','W','NW'][round(degrees/45)%8]+'  '+degrees+'°';
 const compass=$('campNeedle');
 compass.hidden=campOrigin?campDistance(p.x,p.z)<20:hypot(residence.x-p.x,residence.z-p.z)<2.4;
 compass.style.transform='rotate('+(atan2(residence.marker.x-p.x,p.z-residence.marker.z)+yaw)+'rad)';
 if(!$('coordinates').hidden){
  const {x,z,y=p.y}=content.mapCoordinates?.(p)??p;
  $('coordinates').textContent='X '+x.toFixed(1)+'   Y '+y.toFixed(1)+'   Z '+z.toFixed(1)+' m';
 }
 $('callHorse').hidden=!!content.vessel?.active||!!maneuver||onLookout()||!!mount||room||!!(home.shell&&within(home.shell,p.x,p.z))||!!indoorTravelLimit(p)||swimming||jumping||!!resting;
 updateRidePanel();
}
let chart;
function openMap(){
 showPanel('atlas',settings.name);
 drawTeleportPins();
 if(!chart)chart=content.drawChart();
 const sheet=$('mapCanvas');
 if(sheet.width!==chart.width)sheet.width=sheet.height=chart.width;
 const ctx=sheet.getContext('2d');
 ctx.drawImage(chart,0,0);
 const scale=chart.width/(mapLimit*2);
 const marker=value=>(value+mapLimit)*scale;
 for(const s of content.places.landmarks)if(discovered.has(s.name)){
  ctx.save();ctx.translate(marker(s.x),marker(s.z));ctx.rotate(PI/4);
  ctx.strokeStyle='#ffedbc';ctx.fillStyle='#743918';ctx.lineWidth=2;
  ctx.fillRect(-6,-6,12,12);ctx.strokeRect(-6,-6,12,12);ctx.restore();
 }
 const p=hero.body.position;
 ctx.save();
 ctx.translate(clamp(marker(p.x),15,chart.width-15),clamp(marker(p.z),15,chart.height-15));
 // Canvas angles increase clockwise from north. World yaw increases from south toward east.
 ctx.rotate(PI-hero.body.rotation.y);
 ctx.fillStyle='#ad2422';ctx.strokeStyle='#fff5cd';ctx.lineWidth=4;
 ctx.beginPath();ctx.moveTo(0,-23);ctx.lineTo(15,15);ctx.lineTo(0,9);ctx.lineTo(-15,15);ctx.closePath();
 ctx.fill();ctx.stroke();ctx.restore();
}

// Marker positions follow the chart. Arrivals use open approaches or dry banks.
function drawTeleportPins(){
 const pins=$('mapPins');
 pins.replaceChildren();
 const enabled=$('teleportSwitch').checked;
 const homeKey=$('mapHome');
 if(!campOrigin){
  homeKey.replaceChildren();
  const link=document.createElement(enabled?'button':'span');
  link.textContent='⌂ Home · '+residence.district;
  if(enabled){
   link.setAttribute('aria-label','Teleport to Your Home');
   link.onclick=()=>{closeDialog();returnToCamp();sound.pluck('door')};
  }
  homeKey.append(link,'   ◆   ');
 }
 $('pinHint').hidden=!enabled;
 if(!enabled)return;
 $('pinHint').textContent=' · Select a ring to teleport';
 const places=content.destinations();
 for(const [name,x,z,u=x,v=z,facing=PI] of places){
  // A second ring directly over the settlement would mask the town arrival.
  if(!campOrigin&&name===residence.name)continue;
  const button=document.createElement('button');
  button.setAttribute('aria-label','Teleport to '+name);
  button.style.left=(50+50*x/mapLimit)+'%';button.style.top=(50+50*z/mapLimit)+'%';
  button.onclick=()=>{
   if(!panel.open||lastPanel!=='atlas'||!$('teleportSwitch').checked)return;
   const dest=landingPoint(u,v);
   if(!dest){
    $('pinHint').textContent=' · No clear landing at '+name;return;
   }
   closeDialog();relocate(...dest,facing);sound.pluck('door');displayMessage(name,'',1.6);
  };
  pins.append(button);
 }
}
// With stacked crossings, omit the prior foot height to request the deck
// from above. Single-plane worlds keep their established terrain arrivals.
function landingHeight(x,z){
 return content.terrain.water.height?content.groundHeight({x,z}):elevation(x,z);
}
function landingPoint(x,z){
 for(let r=0;r<=10;r++)for(let i=0;i<max(1,r*6);i++){
  const a=i*TAU/max(1,r*6),u=x+r*sin(a),v=z+r*cos(a);
  if(max(abs(u),abs(v))>mapLimit)continue;
  const y=landingHeight(u,v);
  if(y<waterAt(u,v)+.4||content.places.shelterAt({x:u,y,z:v})||
     solids.some(b=>!(y<b.minFeet||y>=b.maxFeet)&&within(b,u,v,.65)))continue;
  if(coach&&within(coach.bounds,u,v,.8)||wagons.some(w=>within(w.bounds,u,v,.8))||horses.some(h=>h.parked&&within(h.bounds,u,v,.7))||
     npcs.some(n=>hypot(n.body.position.x-u,n.body.position.z-v)<1.5))continue;
  if(tilesNear(u,v,32).some(t=>abs(t.x-u)<32&&abs(t.z-v)<32&&
   (t.trunks.some(b=>hypot(u-b.x,v-b.z)<b.r+.7)||t.stones.some(b=>hypot(u-b.x,v-b.z)<b.w+.6))))continue;
  return [u,v];
 }
}

const worldHours=(t=time)=>settings.clock.start+t/settings.clock.secondsPerHour+climate.extraHours;
const climate={extraHours:0,hour:settings.clock.start,day:1,rain:0,mist:0,clouds:0,dusk:0,underCover:false,insideLight:0,wind:0,
 fixedHour:'auto',weather:'auto',direction:V(0,1,0)};
const skyState={daylight:{value:1},cloudCover:{value:0},twilight:{value:0},
 lightDir:{value:V()},gust:{value:0}};
const sleepBonus=dt=>4*dt;
function updateClimate(t,dt){
 const c=climate;
 if(resting?.sleeping)c.extraHours+=sleepBonus(dt)/settings.clock.secondsPerHour;
 c.hour=c.fixedHour==='auto'?worldHours(t)%24:Number(c.fixedHour);
 const angle=(c.hour-6)*PI/12,alt=sin(angle);
 c.day=smooth(-.21,.23,alt);
 c.dusk=1-smooth(.02,.36,abs(alt));
 // Cloud cover precedes the showers and disperses as the rain clears.
 const cycle=t%390;
 const shower=smooth(80,113,cycle)-smooth(161,202,cycle);
 const fog=smooth(218,257,cycle)-smooth(304,360,cycle);
 c.clouds=c.weather==='auto'?(smooth(44,76,cycle)-smooth(183,218,cycle))*min(1,biome.showers):Number(c.weather==='overcast');
 c.rain=c.weather==='auto'?min(1,shower*biome.showers):Number(c.weather==='rain'||c.weather==='storm');
 c.mist=c.weather==='auto'?min(1,fog*biome.fog):Number(c.weather==='mist');
 stormFront(t,dt,c);
 vegetationWind.value=reducedMotion.matches?0:gustStrength.value;
 const p=hero.body.position;
 c.underCover=room||!!content.places.shelterAt(p);
 // Weather and footsteps respond to the threshold immediately. Let the
 // eye adjust more slowly, settling at once on a new game or restored save.
 const eye=worldTools.viewpoint;
 const roof=eye===p?c.underCover:!!content.places.shelterAt(eye);
 c.insideLight=dt?mix(c.insideLight,+roof,1-exp(-dt*(roof?4.6:6.2))):+roof;
 const overcast=max(.64*c.clouds,c.rain+.65*c.mist);
 // The sky bodies cross the horizon independently of the shadow light.
 skyState.lightDir.value.set(cos(angle),alt,-.43).normalize();
 c.direction.set(cos(angle)*(2*c.day-1),max(.15,abs(alt)),-.43).normalize();
 skyState.daylight.value=c.day;skyState.twilight.value=c.dusk;
 skyState.cloudCover.value=overcast;skyState.gust.value=c.wind;
 sun.position.copy(worldTools.viewpoint).addScaledVector(c.direction,45);
 // Low sun warms lit surfaces while the open sky keeps shadows cool.
 const lowSun=(1-smooth(.06,.8,alt))*c.day;
 sun.intensity=mix(.53,3.04,c.day)*(1-.86*overcast)*(1-.49*c.dusk);
 sun.color.setHex(0x9abaff).lerp(C(biome.light),c.day).lerp(C(0xffa05b),lowSun);
 c.ambient.intensity=mix(.73,1.39,c.day)+.22*overcast*c.day-.38*c.storm+.85*lightning.value;
 c.ambient.color.setHex(0x889bdd).lerp(C(0xd0e5ff),c.day).lerp(C(0xe0e7eb),overcast*c.day);
 c.ambient.groundColor.setHex(0x655585).lerp(C(0xdfb792),c.day);
 c.fill.intensity=.1+.26*c.day;
 c.fill.color.setHex(0xc3dbff).lerp(C(0xffecda),c.day*.6);
 atmosphere.update(c);
 if(settings.moonlight)moonlitClimate(c);
 // Sheltered surfaces pick up warm bounce instead of cold skylight.
 // Keep enough fill for faces to read during rain and moonless nights.
 if(c.insideLight>.001){
  const k=c.insideLight;
  c.ambient.color.lerp(C(0xffdfb8),k*(.17+.28*c.day));
  c.ambient.intensity*=1-k*(.09+.18*c.day);
  c.fill.color.lerp(C(0xffc48a),.56*k);
  c.fill.intensity=mix(c.fill.intensity,.24+.04*c.day,k);
 }
}
// Shared world-space gust fronts. Rotate the bend back into the model's
// local axes so differently oriented instances all lean with the wind.
const vegetationWind={value:0};
function bendFoliage(shader,weight,instanced=false){
 shader.uniforms.gust=skyState.gust;
 shader.uniforms.windPower=vegetationWind;
 const anchor=instanced?'instanceMatrix[3].xz':'position.xz+modelMatrix[3].xz';
 const axes=instanced?
  'vec2(dot(instanceMatrix[0].xz,lean),dot(instanceMatrix[2].xz,lean))/max(.05,dot(instanceMatrix[0].xz,instanceMatrix[0].xz))':'lean';
 shader.vertexShader='uniform float gust,windPower;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
  #include <begin_vertex>
  vec2 rootXZ=${anchor};
  float front=gust*1.6+dot(rootXZ,vec2(.31,.14));
  float flutter=sin(gust*2.7+dot(rootXZ,vec2(1.4,1.))+.84*position.y);
  vec2 lean=vec2(.52+.49*sin(front)+.28*flutter,.21*cos(front+.63)+.11*flutter);
  transformed.xz+=windPower*(${weight})*${axes};
 `);
}
function windMaterial(material,tree){
 material.customProgramCacheKey=()=>tree?'sway':'blades';
 material.onBeforeCompile=s=>bendFoliage(s,tree?
  'min(.37,.006*position.y*position.y)':
  '.061*step(1.5,mod(float(gl_VertexID),3.))',tree);
}
function rainCurtain(){
 const count=1050,geo=new T.BufferGeometry(),v=new T.BufferAttribute(new Float32Array(count*6),3);
 geo.setAttribute('position',v);
 const drops=Array.from({length:count},()=>[rand(-14,14),rand(0,16),rand(-14,14)]);
 const rain=add(world,new T.LineSegments(geo,new T.LineBasicMaterial({color:0xc2dcff,transparent:true,depthWrite:false})));
 rain.frustumCulled=false;
 animations.push(t=>{
  const roof=content.terrain.underRoof;
  const p=roof?worldTools.viewpoint:hero.body.position;
  rain.visible=climate.rain>.01&&(roof||!climate.underCover);
  if(!rain.visible)return;
  rain.material.opacity=(.23+.22*climate.day)*climate.rain;
  const wrap=a=>a-28*round(a/28);
  let count=0;
  drops.forEach(([x,y,z])=>{
   const h=(y+16-(t*13)%16)%16;
   const u=wrap(x-p.x-.17*h*gustStrength.value),w=wrap(z-p.z);
   if(roof&&roof(p.x+u,p.z+w))return;
   const i=count++;
   v.setXYZ(i*2,u,h-4,w);v.setXYZ(i*2+1,u-.08*gustStrength.value,h-3.52,w);
  });
  geo.setDrawRange(0,2*count);rain.position.copy(p);v.needsUpdate=true;
 });
}
function insects(){
 const flies=[],lights=[];
 for(let i=0;i<36;i++){
  const g=group(world),wings=[],color=pick([0xffae33,0x4595d7,0xffe6a3]);
  for(const s of [-1,1]){
   const wing=group(g);
   ball(wing,color,s*.058,0,0,.063,.009,.071,rough,false);
   wings.push(wing);
  }
  const lamp=add(world,new T.Sprite(new T.SpriteMaterial({map:assets3.ao,color:0xeaff58,transparent:true,depthWrite:false,blending:T.AdditiveBlending})));
  lights.push(lamp);
  flies.push({g,wings,x:rand(-18,18),z:rand(-18,18)});
 }
 animations.push(t=>{
  const p=hero.body.position;
  flies.forEach(({g,wings,x,z},i)=>{
   const lamp=lights[i],night=climate.day<.4;
   const u=x+36*round((p.x-x)/36)+1.4*sin(t*.6+i),w=z+36*round((p.z-z)/36)+cos(t*.91+i*3);
   const y=elevation(u,w);
   const show=!climate.underCover&&climate.rain<.35&&hypot(u-p.x,w-p.z)<16&&y>waterAt(u,w)&&y<(settings.altitudes?biome.trees:42)&&!content.terrain.clearing(u,w)&&campDistance(u,w)>9;
   lamp.visible=show&&night;g.visible=show&&!night;
   if(!show)return;
   g.position.set(u,y+1.05+.45*sin(t*1.7+i),w);
   if(night){
    lamp.position.copy(g.position);lamp.scale.setScalar(.23+.15*sin(t*2.7+i));
   }else{
    g.rotation.y=i+t*.64;
    wings[0].rotation.z=-(wings[1].rotation.z=.34+.83*sin(t*23+i));
   }
  });
 });
}
function livingWorld(){
 climate.ambient=world.children.find(o=>o.isHemisphereLight);
 climate.fill=world.children.find(o=>o.isDirectionalLight&&o!==sun);
 updateClimate(0,0);
 rainCurtain();insects();wildlife();content.buildRoutes();valleyDetails();content.dailyWorld();
}
function animal(kind){
 const deer=kind==='deer',fox=kind==='fox',rabbit=kind==='rabbit';
 const coat=deer?0xab6034:fox?0xc34a19:0x95816d,cream=0xffe6bc;
 const body=group(world),torso=group(body),legs=[],h=deer?.91:fox?.39:.23;
 const neck=group(body,0,h+.04,deer?.43:fox?.29:.14);
 const head=group(neck,0,deer?.55:fox?.13:.09,deer?.25:.09);
 const tail=group(body,0,h,deer?-.49:fox?-.31:-.2);
 ball(torso,coat,0,h,0,deer?.27:fox?.145:.124,deer?.31:.17,deer?.63:fox?.39:.24,rocky);
 if(deer)beam(neck,coat,[0,0,0],[0,.54,.24],.21,.13);
 const r=deer?.164:fox?.135:.105;
 ball(head,coat,0,0,0,r,r,r*1.22,rocky);
 ball(head,cream,0,-r*.36,r*1.19,r*.7,r*.56,r,rough);
 ball(head,0x231d1b,0,-r*.23,r*2,r*.46,r*.33,r*.27,rough);
 for(const side of [-1,1]){
  ball(head,0x190f0c,side*r*.83,.017,r*.63,.022);
  rod(head,coat,side*r*.69,r*1.34,0,.064,rabbit?.31:.17,rabbit?.025:.006,6).rotation.z=-side*.34;
  if(deer){
   beam(head,0x68432c,[side*.084,.11,0],[side*.31,.53,-.14],.032,.012,6);
   for(let j=0;j<3;j++)beam(head,0xccac79,[side*(.14+.055*j),.21+.1*j,-.036*j],[side*(.15+.055*j),.39+.1*j,.09],.019,.005,5);
   for(let j=0;j<6;j++)ball(torso,cream,side*.206,1.055+.04*sin(j),j*.094-.31,.034,.033,.036,rough);
  }
  for(const end of [-1,1]){
   const leg=group(body,side*r*.87,h*.87,end*(deer?.36:fox?.22:.12));
   const len=h*.87;
   beam(leg,coat,[0,0,0],[0,-len*.52,-.045*end],r*.59,r*.33,6);
   beam(leg,fox?dark:coat,[0,-len*.52,-.045*end],[0,-len+.04,0],r*.32,r*.22,6);
   ball(leg,rabbit?cream:dark,0,-len+.035,.027,r*.38,.044,r*.61,rough);
   packFur(leg);legs.push({leg,sign:side*end});
  }
 }
 if(fox){
  ball(tail,coat,0,0,-.24,.105,.127,.34,rough);
  ball(tail,cream,0,0,-.51,.075,.09,.16,rough);
 }else ball(tail,cream,0,.03,0,.086,.093,.092,rough);
 packFur(torso);packFur(neck);packFur(tail);
 shadow(body,0,0,h*1.6,h*2.7,.76);
 body.visible=false;
 return {body,neck,legs,tail};
}
const herds=[];
function wildlife(){
 // Sites are distributed over the valley. Only nearby animals need meshes.
 const pool={deer:[],rabbit:[],fox:[]};
 function place(kind,x,z,saveId){
  if(elevation(x,z)<0||content.terrain.clearing(x,z)||campDistance(x,z)<26||content.terrain.roadDistance(x,z)<2.6)return;
  herds.push({saveId,kind,x,z,homeX:x,homeZ:z,phase:rand(0,TAU),heading:rand(0,TAU)});
 }
 content.terrain.placeWildlife(place);
 animations.push((t,dt)=>{
  const p=hero.body.position;
  for(const a of herds){
   const dx=a.x-p.x,dz=a.z-p.z,d=dx*dx+dz*dz;
   if(d>56*56){
    if(a.model){a.model.body.visible=false;pool[a.kind].push(a.model);a.model=null}
    continue;
   }
   if(!a.model)a.model=pool[a.kind].pop()||animal(a.kind);
   const {body,neck,legs,tail}=a.model;
   body.visible=true;
   const rabbit=a.kind==='rabbit',flee=d<6*6,phase=t+a.phase;
   const speed=flee?(rabbit?2.45:4.2):sin(phase*.78)>.18?.7:0;
   if(flee)a.heading=atan2(dx,dz);
   else if(hypot(a.x-a.homeX,a.z-a.homeZ)>8)a.heading=atan2(a.homeX-a.x,a.homeZ-a.z);
   else a.heading+=.48*sin(phase)*dt;
   const vx=sin(a.heading),vz=cos(a.heading),x=a.x+vx*speed*dt,z=a.z+vz*speed*dt;
   if(elevation(x,z)>(content.terrain.water.height?waterAt(x,z):-.2)&&campDistance(x,z)>23&&!content.terrain.clearing(x,z)&&(content.terrain.fallsX==null||hypot(x-content.terrain.fallsX,z-content.terrain.fallsZ)>10)&&
      !nearbyTrunks.some(b=>hypot(b.x-x,b.z-z)<b.r+.32)){
    a.x=x;a.z=z;
   }else a.heading+=PI*.6;
   a.stride=(a.stride||0)+dt*(flee?14:7);
   const step=a.stride,bob=speed?(rabbit?.21*abs(sin(step)):.026*sin(step*2)):0;
   body.position.set(a.x,elevation(a.x,a.z)+bob,a.z);turn(body,vx,vz,dt);
   for(const {leg,sign} of legs)leg.rotation.x=sign*(speed?.44*sin(step):0);
   neck.rotation.x=speed?0:.49+.54*sin(phase*1.1);
   tail.rotation.y=.27*sin(phase*4);
  }
 });
}

// Actors travel on a continuous floor. Boots can sample the individual treads.
let maneuver=null;
function walkingHeight(x,z,y){
 const p={x,y,z},deck=ladderFloor(x,z,y);
 if(deck!=null)return deck;
 const r=localRoom(p);
 if(r){
  const step=stairPosition(r,x,z,y);
  if(!step.lane)return step.height;
  const start=r.heights[step.level],rise=r.heights[step.level+1]-start;
  const n=Math.ceil(rise/.204);
  return r.base+start+rise*Math.ceil(n*(.5-step.v/(2*r.run)))/n;
 }
 if(room)return .083;
 return content.treadHeight?.(p)??content.groundHeight(p);
}

// Keep momentum separate from body facing. Blocking, attacking and aiming
// can rotate the model independently of the direction the player travels.
const groundVelocity=V();
function travelAngle(fallback){
 const x=Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
 const z=Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp'));
 return x||z?atan2(x,z)+yaw:fallback;
}
function strideBy(dx,dz){
 const steps=Math.ceil(hypot(dx,dz)/.22);
 let distance=0;
 for(let i=0;i<steps;i++)distance+=advance(hero.body,dx/steps,dz/steps);
 return distance;
}
function movePlayer(dt,x,z,sprint){
 const moving=x||z,v=groundVelocity;
 if(mount){
  // Let the horse build into its gait and follow its nose through a bend.
  // A sharp change of direction shortens the stride before accelerating.
  const body=hero.body,heading=atan2(x,z)+yaw;
  if(moving)turn(body,sin(heading),cos(heading),dt);
  const a=body.rotation.y,alignment=moving?max(0,cos(heading-a)):0;
  const goal=movementSpeed(sprint)*alignment;
  const start=mount.runningSpeed||0,rate=goal>start?8:14,response=1-exp(-dt*rate);
  mount.runningSpeed=mix(start,goal,response);
  if(mount.runningSpeed<.035&&!moving)mount.runningSpeed=0;
  const step=(goal*dt+(start-goal)*response/rate)*playerSpeedMultiplier;
  const dist=step>0?strideBy(sin(a)*step,cos(a)*step):0;
  if(dist<step*.25)mount.runningSpeed=0;
  return dist;
 }
 if(!moving&&v.lengthSq()===0)return 0;
 if(resting)getUp();
 const heading=atan2(x,z)+yaw;
 const pace=hero.vitals.stunUntil>time?0:playerStrike?.16:guarding()?.54:focusEnemy?.86:1;
 const speed=moving?movementSpeed(sprint)*pace:0;
 const u=sin(heading)*speed,w=cos(heading)*speed;
 // Integrate an exponential response over the frame, including the coast
 // after key-up. Keep rapid developer travel precisely steerable.
 const grounded=!swimming&&playerSpeedMultiplier===1;
 const rate=24,blend=grounded?1-exp(-rate*dt):1;
 const tail=grounded?blend/rate:0;
 const dx=u*dt+(v.x-u)*tail,dz=w*dt+(v.z-w)*tail;
 v.x+=blend*(u-v.x);v.z+=blend*(w-v.z);
 if(!grounded||v.lengthSq()<.001)v.set(0,0,0);
 if(moving&&!playerStrike&&!focusEnemy&&!(guarding()&&opponent))turn(hero.body,u,w,dt);
 const dist=strideBy(dx*playerSpeedMultiplier,dz*playerSpeedMultiplier);
 if(dist<.0001)v.set(0,0,0);
 return dist;
}

function stopManeuver(){
 if(maneuver?.to){
  hero.body.position.copy(maneuver.from);
  hero.vitals.ready=time;
 }
 groundVelocity.set(0,0,0);maneuver=null;
}
function onFoot(){
 return active()&&!content.vessel?.active&&!boarding&&!aboard&&!worldTools.moving&&!maneuver&&!resting&&!mount&&!swimming&&!jumping&&!playerStrike;
}
function beginManeuver(kind,angle,duration,cost,data={}){
 if(!onFoot()||time<hero.vitals.ready)return;
 if(stamina+1e-9<cost){displayMessage('Not enough stamina','Catch your breath.',1.1);return}
 const body=hero.body;
 cancelDraw();queuedCut=combatMove=null;guardStart=-100;groundVelocity.set(0,0,0);
 changeStamina(-cost);
 hero.vitals.ready=time+duration+(kind==='climb'?0:.16);
 maneuver={kind,angle,duration,from:body.position.clone(),progress:0,phase:0,...data};
 diagnostics.record('movement',{kind,stamina});
 sound.effect(kind==='climb'?'rung':'pack');
 updateAction();
}
function evade(roll){
 if(onFoot()&&combatMove&&time>=combatMove.cancel&&stamina>=(roll?.22:.12))hero.vitals.ready=min(time,hero.vitals.ready);
 const target=focusEnemy||opponent;
 const bearing=target?combatHeading(target):hero.body.rotation.y;
 const angle=travelAngle(bearing+(roll&&!target?0:PI));
 const was=maneuver;
 // A lateral dodge arcs around a nearby foe. Its heading is committed
 // here, so an enemy cannot pull the player around a corner mid-step.
 const side=sin(bearing-angle);
 const arc=!roll&&target&&abs(side)>.86?side*min(1.08,1.42/max(1,hero.body.position.distanceTo(target.body.position))):0;
 beginManeuver(roll?'roll':'dodge',angle,roll?.66:.34,roll?.22:.12,{
  distance:roll?2.65:1.42,arc,facing:roll?angle:focusEnemy?bearing:hero.body.rotation.y
 });
 if(!was&&maneuver&&roll)combatNoise(hero.body.position,5);
}
function evading(){
 if(!maneuver)return false;
 const {kind,progress}=maneuver;
 return kind==='roll'?progress>=.12&&progress<.73:kind==='dodge'&&progress>=.14&&progress<.68;
}
function blockedLanding(x,z,r){
 return (coach&&within(coach.bounds,x,z,r))||wagons.some(w=>within(w.bounds,x,z,r))||
  horses.some(h=>h.parked&&within(h.bounds,x,z,r))||
  combatants.some(n=>fighting(n)&&hypot(n.body.position.x-x,n.body.position.z-z)<.7);
}
function ladderAction(p){
 if(aboard||mount||swimming||jumping||resting||worldTools.moving)return null;
 for(const ladder of ladders){
  const down=ladderFloor(p.x,p.z,p.y)!=null;
  const entry=down?ladder.top:ladder.bottom;
  if(entry.distanceToSquared(p)>1.24**2)continue;
  const side=(p.x-entry.x)*sin(ladder.angle)+(p.z-entry.z)*cos(ladder.angle);
  if(!down&&side>.18)continue;
  const to=down?ladder.bottom:ladder.top;
  return {label:down?'Climb down':'Climb ladder',ladder,action(){
   if(down&&blockedLanding(to.x,to.z,.35)){displayMessage('Ladder blocked','Wait for the foot of the ladder to clear.');return}
   beginManeuver('climb',ladder.angle,.86+abs(to.y-entry.y)/1.62,0,{ladder,down,to});
  }};
 }
 return null;
}
function climbStep(m,t,previous){
 const {bottom,top,rungSpacing}=m.ladder;
 const p=hero.body.position;
 const steps=(top.y-bottom.y)/(2*rungSpacing);
 // Move an outward-facing camera round the ladder before the deck can
 // obstruct it. Keep side views available, and leave the pitch alone.
 if(m.cameraShift==null){
  const gap=m.angle-PI-yaw;
  m.cameraShift=cos(gap)<0?atan2(sin(gap),cos(gap)):0;
 }
 yaw+=m.cameraShift*(smooth(0,.18,t)-smooth(0,.18,previous));
 // Align with the rungs before lifting the feet. Step over the lip only
 // after reaching deck height, reversing the sequence for the descent.
 const a=m.down?.19:.115,b=m.down?.875:.81;
 const u=clamp((t-a)/(b-a),0,1);
 if(floor(u*steps)>floor(m.phase*steps))sound.effect('rung');
 m.phase=u;
 if(t<a)p.lerpVectors(m.from,bottom,smooth(0,a,t));
 else if(t>b)p.lerpVectors(bottom,m.to,smooth(b,1,t));
 else p.copy(bottom);
 const y=m.down?top.y:bottom.y;
 p.y=t<a?mix(m.from.y,y,smooth(0,a,t)):mix(y,m.to.y,u);
 if(t>b)p.y+=.1*sin(PI*(t-b)/(1-b));
 if(t<a&&m.down)p.y+=.1*sin(PI*t/a);
}

// Intersect the input ray with both local axes of a rotated low barrier.
// The far face determines the landing even on a diagonal approach.
function vaultTarget(p,angle){
 const dx=sin(angle),dz=cos(angle);
 let near=.96,far,barrier;
 for(const b of solids){
  if(b.h<.46||b.h>1.16||p.y<b.minFeet||p.y>=b.maxFeet)continue;
  const x=p.x-b.x,z=p.z-b.z;
  if(abs(x)>b.w+b.d+1||abs(z)>b.w+b.d+1)continue;
  const u=x*b.c-z*b.s,v=x*b.s+z*b.c;
  const a=dx*b.c-dz*b.s||1e-10,c=dx*b.s+dz*b.c||1e-10;
  const left=(-b.w-u)/a,right=(b.w-u)/a,back=(-b.d-v)/c,front=(b.d-v)/c;
  const start=max(min(left,right),min(back,front)),end=min(max(left,right),max(back,front));
  if(start<.18||start>near||end-start<.075||end-start>1.5)continue;
  const rise=b.base+b.h-p.y;
  if(rise<.38||rise>1.24)continue;
  near=start;far=end;barrier=b;
 }
 if(!barrier)return null;
 const length=max(1.46,far+.69);
 const to=V(p.x+length*dx,p.y,p.z+length*dz);
 if(max(abs(to.x),abs(to.z))>mapLimit-.34)return null;
 to.y=content.groundHeight(to);
 if(to.y<waterAt(to.x,to.z)+.025||abs(to.y-p.y)>.48||localRoom(to)||content.places.shelterAt(to))return null;
 const crosses=b=>segmentHits(b,p.x,p.z,to.x,to.z,.31);
 if(solids.some(b=>b!==barrier&&!(p.y<b.minFeet||p.y>=b.maxFeet)&&crosses(b))||
    thresholds.some(d=>d.progress<.75&&crosses(d.gate))||
    coach&&crosses(coach.bounds)||wagons.some(w=>crosses(w.bounds))||horses.some(h=>h.parked&&crosses(h.bounds)))return null;
 for(const trunk of nearbyTrunks){
  const u=trunk.x-p.x,v=trunk.z-p.z,t=clamp(u*dx+v*dz,0,length);
  if(hypot(u-dx*t,v-dz*t)<trunk.r+.32)return null;
 }
 if(blockedLanding(to.x,to.z,.34))return null;
 return {to,crest:barrier.base+barrier.h+.065,entry:near/length,exit:far/length};
}
function tryVault(){
 const b=hero.body,p=b.position;
 if(!onFoot()||room||content.places.upperWalls(p)||content.places.shelterAt(p)||ladderFloor(p.x,p.z,p.y)!=null)return false;
 const angle=travelAngle(b.rotation.y),arc=vaultTarget(p,angle);
 if(!arc)return false;
 beginManeuver('vault',angle,.61+.064*(p.distanceTo(arc.to)-1.5),.08,arc);
 return true;
}
function stepManeuver(dt){
 const m=maneuver,body=hero.body,p=body.position;
 const prev=m.progress,t=m.progress=min(1,prev+dt/m.duration);
 const diff=(m.facing??m.angle)+(m.arc||0)*smooth(0,1,t)-body.rotation.y;
 body.rotation.y+=atan2(sin(diff),cos(diff))*(1-exp(-24*dt));
 if(m.kind==='climb'){
  climbStep(m,t,prev);
 }else if(m.kind==='vault'){
  // Lift before the leading edge and keep the legs tucked until the far edge.
  const k=smooth(0,1,t);
  p.lerpVectors(m.from,m.to,k);
  const height=mix(m.from.y,m.to.y,k);
  const air=smooth(0,m.entry,k)*(1-smooth(m.exit,1,k));
  p.y=mix(height,m.crest,air)+.07*sin(PI*t);
  m.lift=p.y-height;
 }else{
  const a=smooth(0,1,prev),b=smooth(0,1,t),stride=m.distance*(b-a);
  const angle=m.angle+(m.arc||0)*(a+b)*.5;
  strideBy(stride*sin(angle),stride*cos(angle));
  updateTravel(dt,0,false);
  if(swimming)m.progress=1;
 }
 if(m.progress===1){
  if(m.to){
   // A cart or horse can move into the landing during the action.
   if((m.kind==='vault'||m.down)&&blockedLanding(m.to.x,m.to.z,.35)){
    p.copy(m.from);displayMessage('Landing blocked','Wait for the way to clear.');
   }else p.copy(m.to);
  }
  sound.effect(m.kind==='roll'?'roll':'land');
  maneuver=null;
 }
}

// A single pool of impressions, attached to the terrain at boot contact.
// No audio dependency, per-frame geometry rebuilds or saved scene objects.
const tracks=(()=>{
 const capacity=48,vertices=15;
 let marks,cursor=0,previous=0,expiry=0;
 const age={value:0};
 function sole(){
  return texture(64,128,c=>{
   c.fillStyle='#fff';
   c.beginPath();
   c.moveTo(12,75);c.bezierCurveTo(6,54,1,7,30,6);
   c.bezierCurveTo(59,4,60,37,49,68);c.lineTo(44,81);
   c.lineTo(21,83);c.closePath();c.fill();
   c.beginPath();c.moveTo(14,89);c.lineTo(49,88);
   c.bezierCurveTo(56,131,8,131,14,89);c.fill();
   c.globalCompositeOperation='destination-out';c.globalAlpha=.5;
   c.lineWidth=3;c.strokeStyle='#000';
   for(let y=21;y<75;y+=13){
    c.beginPath();c.moveTo(6,y);c.lineTo(31,y+8);c.lineTo(57,y);c.stroke();
   }
   c.fillRect(22,99,21,4);
  },false);
 }
 function create(){
  const geometry=new T.BufferGeometry(),n=vertices*capacity,uv=[],idx=[];
  for(const [name,size] of [['position',3],['color',3],['born',1]]){
   const buffer=new T.BufferAttribute(new Float32Array(n*size),size);
   geometry.setAttribute(name,buffer.setUsage(T.DynamicDrawUsage));
  }
  for(let i=0;i<n;i++){
   const x=i%3,z=floor((i%vertices)/3);
   uv.push(x/2,z/4);
   if(x<2&&z<4)idx.push(i,i+3,i+1,i+1,i+3,i+4);
  }
  geometry.setIndex(idx);
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setDrawRange(0,0);
  const material=new T.MeshBasicMaterial({map:sole(),vertexColors:true,transparent:true,
   opacity:.76,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  material.onBeforeCompile=s=>{
   s.uniforms.clock=age;
   s.vertexShader='uniform float clock;attribute float born;varying float strength;\n'+s.vertexShader
    .replace('#include <begin_vertex>','#include <begin_vertex>\nstrength=1.-smoothstep(12.,32.,clock-born);');
   s.fragmentShader='varying float strength;\n'+s.fragmentShader
    .replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a*=strength;');
  };
  marks=add(world,new T.Mesh(geometry,material));
  marks.name='Boot prints';marks.frustumCulled=false;
 }
 function stamp(leg){
  const {foot,s}=hero.rig.parts[leg];
  foot.updateWorldMatrix(true,false);
  const point=V(0,0,.056).applyMatrix4(foot.matrixWorld);
  const y=elevation(point.x,point.z);
  if(y<=waterAt(point.x,point.z)||abs(hero.body.position.y-y)>.24)return;
  point.y=y;
  const {surface}=soundPlace(point);
  if(surface!=='mud'&&surface!=='snow')return;
  if(!marks)create();
  const g=marks.geometry,{position,color,born}=g.attributes;
  const ink=C(surface==='mud'?0x190e08:0x536178);
  const a=hero.body.rotation.y+.08*s,dx=sin(a),dz=cos(a);
  for(let i=0;i<vertices;i++){
   // Keep the winding upward for both soles. Their cant follows the leg.
   const u=(i%3-1)*.104,v=(floor(i/3)-2)*.097;
   const x=point.x+u*dz+v*dx,z=point.z+v*dz-u*dx;
   const j=cursor*vertices+i;
   position.setXYZ(j,x,elevation(x,z)+.012,z);
   color.setXYZ(j,ink.r,ink.g,ink.b);born.setX(j,age.value);
  }
  position.needsUpdate=color.needsUpdate=born.needsUpdate=true;
  g.setDrawRange(0,max(g.drawRange.count,(cursor+1)*48));
  cursor=(cursor+1)%capacity;
  marks.visible=true;expiry=age.value+32;
 }
 function reset(){
  if(marks){marks.visible=false;marks.geometry.setDrawRange(0,0)}
  cursor=expiry=age.value=0;previous=hero.rig.motion.step;
 }
 function step(dt,dist){
  if(marks?.visible){
   age.value+=dt*(1+climate.rain*1.6);
   if(age.value>=expiry)reset();
  }
  const phase=hero.rig.motion.step,last=previous;
  previous=phase;
  if(!dist||jumping||mount||swimming||resting||room||worldTools.moving||maneuver)return;
  if(phase<last)stamp(1);
  else if(last<PI&&phase>=PI)stamp(0);
 }
 return {step,reset};
})();

let playerSpeedMultiplier = 1;
let yaw=playerStart.facing-PI,pitch=.136,zoom=4.58,distanceNow=4.58,focus=null,drag=null,toastEnd=0,hintEnd=0;
const done=new Set(),met=new Set();let quest=-1;
function within(o,x,z,r=0){
 const X=x-o.x,Z=z-o.z;
 return abs(X*o.c-Z*o.s)<o.w+r&&abs(X*o.s+Z*o.c)<o.d+r
}
function advance(o,dx,dz){
 const p=o.position,ox=p.x,oz=p.z;
 let x=ox+dx,z=oz+dz;
 const house=o===hero?.body&&localRoom(p);
 const floor=house&&stairPosition(house,ox,oz,p.y);
 const upstairs=floor&&(floor.level||floor.lane);
 const walls=floor?.lane?house.laneWalls:upstairs?house.walls[max(1,floor.level)]:(o===hero?.body&&content.places.upperWalls(p))||solids;
 const door=o===hero?.body&&!upstairs&&thresholds.find(a=>a.progress<.75&&within(a.gate,x,z,.33));
 if(door){
  const g=door.gate,shift=dx*g.s+dz*g.c;
  x-=shift*g.s;z-=shift*g.c;
 }
 for(let pass=0;pass<2;pass++){
  if(o===hero?.body&&!mount&&!jumping)for(const enemy of combatants){
   if(!fighting(enemy)||abs(p.y-enemy.body.position.y)>1.4)continue;
   const q=enemy.body.position,r=hypot(x-q.x,z-q.z);
   if(r<.68&&r>.001){
    x=q.x+(x-q.x)*.68/r;z=q.z+(z-q.z)*.68/r;
   }
  }
  for(let b of walls){
   if(!within(b,x,z,.327))continue;
   // Elevated barriers and their supports can share the same horizontal footprint.
   if(p.y<b.minFeet||p.y>=b.maxFeet)continue;
   if(o===hero?.body && b.h<1 && p.y>=b.h+b.base && !room)continue;
   const lx=(x-b.x)*b.c-(z-b.z)*b.s,lz=(x-b.x)*b.s+(z-b.z)*b.c;
   let u=b.w+.327-abs(lx),v=b.d+.327-abs(lz);
   if(u<v){const d=lx>0?u:-u;x+=d*b.c;z-=d*b.s}
   else{const d=lz>0?v:-v;x+=d*b.s;z+=d*b.c}
  }
  if(coach&&abs(coach.cart.position.y-p.y)<3&&carriageAt(coach,x,z,.35)&&!carriageAt(coach,ox,oz,.35)){x=ox;z=oz}
  if(o===hero?.body)for(const w of wagons){
   if(abs(w.cart.position.y-p.y)<3&&carriageAt(w,x,z,.35)&&!carriageAt(w,ox,oz,.35)){x=ox;z=oz}
  }
  for(const trunk of nearbyTrunks){
   const dx=x-trunk.x,dz=z-trunk.z,r=hypot(dx,dz);
   if(r>0&&r<trunk.r+.31){
    x=trunk.x+dx*(trunk.r+.31)/r;
    z=trunk.z+dz*(trunk.r+.31)/r;
   }
  }
  if(o===hero?.body)for(const h of horses){
   if(!h.parked||abs(h.model.position.y-p.y)>3||!within(h.bounds,x,z,.32))continue;
   const b=h.bounds,lx=(x-b.x)*b.c-(z-b.z)*b.s,lz=(x-b.x)*b.s+(z-b.z)*b.c;
   const u=b.w+.32-abs(lx),v=b.d+.32-abs(lz);
   if(u<v){const shift=lx>0?u:-u;x+=shift*b.c;z-=shift*b.s}
   else{const shift=lz>0?v:-v;x+=shift*b.s;z+=shift*b.c}
  }
  x=clamp(x,-mapLimit,mapLimit);
  z=clamp(z,-mapLimit,mapLimit);
 }
 if(house&&!jumping&&!walkFloor(house,p,x,z))return 0;
 if(o===hero?.body&&!house&&content.terrain.canAdvance&&!content.terrain.canAdvance(p,x,z))return 0;
 p.set(x,p.y,z);return hypot(x-ox,z-oz)
}
function turn(o,dx,dz,dt){
 let diff=atan2(dx,dz)-o.rotation.y;
 o.rotation.y+=atan2(sin(diff),cos(diff))*(1-exp(-15*dt))
}
function active(){return mode==='play'&&!paused&&!document.hidden}
function displayMessage(title,body='',seconds=3.5,aside=false){
 diagnostics.record('message',{title,body},true);
 $('toast').classList.toggle('aside',!!aside);
 $('toast').replaceChildren();const b=document.createElement('b');b.textContent=title;
 $('toast').append(b,document.createTextNode(body));$('toast').hidden=false;toastEnd=time+seconds
}
function taskPanel(){
 const t=$('task');t.hidden=quest<0;
 if(quest>=0)t.innerHTML='<b>'+content.story.quests[quest][0]+'</b>'+content.objective(quest);
}
function finish(index){
 if(!accepted.delete(index))return false;
 done.add(index);
 if(quest===index)quest=-1;
 sound.pluck('start');taskPanel();displayMessage('Quest complete',content.story.quests[index][0]+(done.size===content.story.quests.length?'  ·  All favours fulfilled':''),4);
 return true
}
function recordMount(i){
 const {mountsQuest,horseNames}=content.story;
 if(!accepted.has(mountsQuest)||met.has(i))return;
 met.add(i);
 if(met.size===horseNames.length)finish(mountsQuest);
 else taskPanel();
}
function chestAction(){
 openChest.userData.open=!openChest.userData.open;
 sound.effect('chest',openChest.getWorldPosition(V()),openChest.userData.open);
 if(openChest.userData.open){
  const refill=restockPotions();
  if(!content.onChest())displayMessage('Your chest',refill);
 }else displayMessage('Chest closed','',1.45)
}
// A bed's frame defines its sleeping pose. Only the player's own building
// supplies interaction targets, even if another bed is just across a wall.
const beds=new Map();
function registerBed(item,id,height,side,options={}){
 beds.set(item,{id,height,side,...options});
 return item;
}
function isHomeBed(item){
 for(let node=item;node;node=node.parent)if(node===home.root)return beds.has(item);
 return false;
}
function bindHomeBeds(){
 // Houses may be furnished before the player receives the house.
 home.beds=new Map();
 for(const [item,bed] of beds){
  if(!isHomeBed(item))continue;
  if(home.beds.has(bed.id))throw Error('Duplicate home bed '+bed.id);
  home.beds.set(bed.id,item);
  const floor=item.getWorldPosition(V()).y;
  const contact=(x,z,r)=>{
   const spot=interact(item,x,z,r,(bed.label||'Sleep')+' · Time passes 5× faster',()=>beginRest(item,true));
   spot.bed=item;spot.furniture=true;
   // An annex can share the home's root without lying inside its first rectangle.
   spot.privateHome=!campOrigin&&!bed.available;
   spot.available=p=>abs(p.y-floor)<.48&&isHomeBed(item)&&(!bed.available||bed.available(p));
  };
  contact(bed.side,bed.along??0,bed.range??1.65);
  if(bed.foot)contact(0,bed.foot,1.36);
 }
 home.bed=home.beds.get('bed')||home.beds.values().next().value;
}
function lieOnBed(item){
 const body=hero.body;
 const {offset=0,height}=beds.get(item);
 body.position.copy(item.localToWorld(V(offset,height,0)));
 body.rotation.y=new T.Euler().setFromQuaternion(item.getWorldQuaternion(new T.Quaternion()),'YXZ').y;
}
let resting=null;
function beginRest(item,sleeping){
 if(aboard||maneuver||resting||mount||swimming||jumping||sleeping&&!isHomeBed(item))return;
 if(sleeping&&beds.get(item).available&&!beds.get(item).available(hero.body.position))return;
 const seat=!sleeping&&publicSeats.find(s=>s.item===item);
 if(seat?.owner?.seated){displayMessage('Seat taken','Try another bench.');return}
 if(seat&&content.story.canSit?.(seat.saveId)===false)return;
 clearInput();
 const body=hero.body;
 resting={sleeping,item,position:body.position.clone(),angle:body.rotation.y,yaw,pitch,zoom};
 if(sleeping){
  lieOnBed(item);
  yaw=body.rotation.y+atan2(2.42,-.38);
  // Continue from the developer's chosen hour when starting a sleep.
  if(climate.fixedHour!=='auto'){
   climate.extraHours=climate.hour-settings.clock.start-time/settings.clock.secondsPerHour;
   climate.fixedHour='auto';$('dayOverride').value='auto';
  }
 }else{
  body.position.copy(item.localToWorld(V()));
  body.rotation.y=new T.Euler().setFromQuaternion(item.getWorldQuaternion(new T.Quaternion()),'YXZ').y;
  yaw=body.rotation.y+1.04;pitch=.17;zoom=2.94;
  if(seat)content.story.seated?.(seat.saveId);
 }
 updateAction();follow(0,true);
}
function getUp(){
 if(!resting)return;
 hero.body.position.copy(resting.position);
 hero.body.rotation.y=resting.angle;
 ({yaw,pitch,zoom}=resting);
 resting=null;
 updateAction();follow(0,true);
}
function gameClock(){
 const minutes=floor(climate.hour*60);
 return String(floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
}
function wakeLabel(){return 'Wake up · '+gameClock()+' · 5×'}
function nearbyAction(p){
 let best=Infinity,act=null;
 const house=localRoom(p);
 for(let a of spots){
  if(abs(p.x-a.x)>a.range||abs(p.z-a.z)>a.range)continue;
  if(!a.bed&&house&&p.y>house.base+.65||a.door&&jumping)continue;
  if(!!a.upper!==!!content.places.upperWalls(p)||a.stairs&&jumping)continue;
  if(a.furniture&&(jumping||swimming))continue;
  const d=hypot(p.x-a.x,p.z-a.z);
  if(d>a.range||d>best||a.available&&!a.available(p))continue;
  const inside=campOrigin&&home.root.worldToLocal(V(a.x,0,a.z));
  if(campOrigin&&(abs(inside.x)<home.A&&abs(inside.z)<home.B)!==room)continue;
  if(!campOrigin&&a.privateHome&&!within(home.shell,p.x,p.z))continue;
  best=d;act=a
 }
 if(!room)for(let n of npcs){
  if(n.carriage||n.monster||n.sleeping||n.awareness&&!n.awareness.allied&&n.awareness.rule.power)continue;
  const q=n.body.position,d=p.distanceTo(q);
  if(d>=3.25)continue;
  const trading=canTrade(n);
  // A hull or bridge blocker below both speakers cannot obstruct conversation.
  const between=b=>!(min(p.y,q.y)>=b.maxFeet||max(p.y,q.y)<b.minFeet)&&segmentHits(b,p.x,p.z,q.x,q.z,0);
  // A low stall separates the customer from the vendor. Keep the usual
  // conversation distance in open space and never trade through a door.
  const counter=trading&&abs(p.y-q.y)<.8&&solids.some(b=>b.h>=.7&&b.h<=1.3&&between(b));
  const sample=trading&&(act?.action===marketMeal||act?.action===content.meal);
  const range=counter?3.25:n.pet?2.16:1.96;
  if(d>=range||(!sample&&d>=best*(n.pet?1:.73)))continue;
  if(n.role&&solids.some(b=>b.h>1.3&&between(b)))continue;
  if(trading&&thresholds.some(a=>a.progress<.75&&between(a.gate)))continue;
  {
   best=d;
   const extra=sample?act:null;
   act=n.pet?{label:'Pet '+n.name,action:n.pet,pet:true}:{label:(trading?'Trade with ':'Talk to ')+n.name,action:()=>extra?openShop(n,extra):content.talk(n)};
  }
 }
 return act;
}
function currentAction(p){
 if(maneuver||boarding)return null;
 const helm=content.vessel?.action(p);
 if(helm)return helm;
 if(resting)return {label:resting.sleeping?wakeLabel:'Stand up',action:getUp,furniture:true};
 if(mount||aboard)return rideAction(p);
 const ladder=ladderAction(p);
 if(ladder||onLookout())return ladder;
 return rideAction(p)||nearbyAction(p);
}
function updateAction(){
 const act=currentAction(hero.body.position);
 focus=act;
 $('use').hidden=!act||!!act.hidePrompt;
 $('use').classList.toggle('riding',!!(mount||aboard||content.vessel?.active));
 if(act){
  const text=typeof act.label==='function'?act.label():act.label;
  const target=$('use').lastElementChild;if(target.textContent!==text)target.textContent=text
 }
 $('hint').classList.toggle('fade',time>hintEnd||!!act||room||!!boarding||!!aboard);
 if(time>toastEnd)$('toast').hidden=true
}
function interactNow(){
 if(!active()||boarding||maneuver||worldTools.moving)return;
 updateAction();
 diagnostics.record(focus?'interaction':'noInteraction',{label:focus?$('use').lastElementChild.textContent:null,position:hero.body.position.toArray()});
 if(!focus)return;
 if(!focus.horse&&!focus.vehicle&&!focus.ladder&&!focus.pet&&!focus.furniture&&!focus.door&&!focus.pickup&&focus.action!==chestAction)sound.pluck('door');
 focus.action();
}
let closeCombat=0;
function follow(dt,reset=false){
 if(worldTools.moving){worldTools.camera();return}
 const seated=boarding?smooth(.12,.86,boarding.seated):1;
 const detail=boarding&&!boarding.manual&&!reducedMotion.matches?
  smooth(0,boarding.leaving?.48:.78,boarding.elapsed)*(1-smooth(.61,1,boarding.clock)):0;
 const p=aboard?(boarding?boarding.foot.clone().lerp(aboard.cart.position,seated):aboard.cart.position):hero.body.position;
 const local=home.root.worldToLocal(p.clone());
 if(resting?.sleeping){
  // View each mattress from its aisle. Tall frames can choose a wider angle.
  const bed=resting.item,{height,eye,target}=beds.get(bed);
  hero.body.visible=true;
  cam.position.copy(bed.localToWorld(eye?V(...eye):V(2.42,height+.629,-.38)));
  cam.lookAt(bed.localToWorld(target?V(...target):V(0,height+.215,0)));
  cam.updateMatrixWorld();$('enter').hidden=true;
  return;
 }
 // Lift the view as the gap closes without changing the saved look angle.
 const cover=content.places.shelterAt(p);
 const lift=opponent&&battleFooting()&&!room?1-smooth(1.85,5.3,p.distanceTo(opponent.body.position)):0;
 closeCombat=reset?lift:mix(closeCombat,lift,1-exp(-dt*6));
 const entrance=campOrigin&&abs(local.x)<1.86&&abs(local.z-home.B)<1.81;
 const insideMix=room?1-smooth(home.B-1.5,home.B,local.z):0;
 const target=V(p.x,p.y+mix(resting?1.06:1.729+seated*(aboard?.721:mount?.811:0),1.57,insideMix)-.6*closeCombat-.19*detail,p.z);
 const angle=clamp(pitch+(cover?.55:.58)*closeCombat,-.143,room||entrance?.257:1.079);
 if(maneuver){
  if(maneuver.kind==='vault')target.y-=.62*(maneuver.lift||0);
  if(maneuver.kind==='roll')target.y-=.34*sin(PI*maneuver.progress);
 }
 const fov=59+insideMix*7+6*closeCombat;
 if(cam.fov!==fov){cam.fov=fov;cam.updateProjectionMatrix()}
 let want=mix(zoom+seated*(aboard?2.48:mount?1.9:0),min(3.32,zoom),insideMix);
 if(detail)want=mix(want,min(zoom,3.54),detail);
 const house=localRoom(p);
 const deck=house&&stairPosition(house,p.x,p.z,p.y);
 if(deck?.lane)want=.19;
 if(cover)want=min(want,3.35+.63*closeCombat);
 if(cover?.site&&angle>0)want=min(want,(3.18+p.y-target.y)/sin(angle));
 for(const {root} of campHomes.values())if(campDistance(p.x-root.position.x,p.z-root.position.z)<3.5)want=min(want,(2.27-target.y)/max(.001,sin(angle)));
 const ray=V(sin(yaw)*cos(angle),sin(angle),cos(yaw)*cos(angle));
 const threshold=1-smooth(1.55,3.8,hypot(local.x,local.z-home.B));
 // Move the eye farther out than the aim point. In a narrow corridor
 // the same ray tests pull the lens back in before hitting a wall.
 const shoulder=resting?.centered?0:mix(mix(room?.237:.221,.079,threshold),.42,closeCombat)*min(1,cam.aspect/.98);
 const side=V(cos(yaw),0,-sin(yaw)).multiplyScalar(shoulder);
 ray.add(side);
 // Keep the camera below a doorway or cave ceiling while crossing it.
 for(const b of shelters){
  if(within(b,p.x,p.z,1.3)){
   const cap=house?house.base+house.heights[deck.level]+(deck.level?2.45:2.88):elevation(p.x,p.z)+2.88;
   if(!deck?.lane)want=min(want,(cap-target.y)/max(.001,ray.y));
  }
 }
 want=content.cameraLimit(p,ray,target,want);
 const locRay=ray.clone().applyAxisAngle(V(0,1,0),-home.root.rotation.y);
 for(const door of thresholds)if(door.progress<.75&&(!deck||!deck.level)&&segmentHits(door.gate,p.x,p.z,p.x+ray.x*want,p.z+ray.z*want,.12)){
  const g=door.gate,t=((g.x-p.x)*g.s+(g.z-p.z)*g.c)/(ray.x*g.s+ray.z*g.c||1e-8);
  if(t>0)want=min(want,t-.24);
 }
 for(let b of deck?.level?house.walls[deck.level]:content.places.upperWalls(p)||occluders){
  const x=(p.x-b.x)*b.c-(p.z-b.z)*b.s,z=(p.x-b.x)*b.s+(p.z-b.z)*b.c;
  const dx=ray.x*b.c-ray.z*b.s||1e-8,dz=ray.x*b.s+ray.z*b.c||1e-8;
  const t1=(-b.w-x)/dx,t2=(b.w-x)/dx,t3=(-b.d-z)/dz,t4=(b.d-z)/dz;
  const lo=max(min(t1,t2),min(t3,t4)),hi=min(max(t1,t2),max(t3,t4));
  if(lo>0&&lo<hi&&lo<want+.24&&target.y+lo*ray.y<b.h+(b.base||0)+.23)want=min(want,lo-.215)
 }
 if(campOrigin&&hypot(local.x,local.z)<14&&abs(locRay.z)>.0001){
  const t=(home.B-local.z)/locRay.z;
  if(t>0&&t<want+.24&&abs(local.x+locRay.x*t)<home.A+.18&&target.y+t*ray.y>2.42)want=min(want,t-.24)
 }
 if(room||entrance)want=min(want,(2.415-target.y)/max(.001,ray.y));
 for(const trunk of nearbyTrunks){
  const dx=trunk.x-p.x,dz=trunk.z-p.z;
  const t=(dx*ray.x+dz*ray.z)/(ray.x*ray.x+ray.z*ray.z);
  if(t>0&&t<want+trunk.r&&target.y+t*ray.y<trunk.top+.2&&hypot(dx-t*ray.x,dz-t*ray.z)<trunk.r+.16)
   want=min(want,t-trunk.r-.19);
 }
 for(let t=.25;t<want;t+=.25){
  const x=p.x+t*ray.x,z=p.z+t*ray.z,floorY=max(waterAt(x,z),elevation(x,z));
  if(floorY+.24>target.y+t*ray.y){want=t-.24;break}
 }
 want=max(.115,want);
 distanceNow=reset?want:min(want,mix(distanceNow,want,1-exp(-dt*5.7)));
 hero.body.visible=distanceNow>1.17;
 cam.position.copy(target).addScaledVector(ray,distanceNow);
 // Keep tall attackers clear of the HUD without raising the lens through ceilings.
 target.y+=.13*distanceNow*closeCombat;
 cam.lookAt(target.addScaledVector(side,distanceNow*(1-.55*closeCombat)));cam.updateMatrixWorld();
 const label=$('enter'),door=home.root.localToWorld(V(0,3.54,home.B+.12)).project(cam);
 const show=!home.anchorOnly&&!room&&hypot(local.x,local.z)<22&&door.z<1&&door.z>0&&abs(door.x)<.876&&door.y<.76&&door.y>-.51&&local.z>home.B+1&&hypot(local.x,local.z-home.B)>3.52;
 label.hidden=!show;
 if(show){label.style.left=(50+50*door.x)+'%';label.style.top=(50-50*door.y)+'%'}
}
function tick(dt){
 time+=dt;frameN++;
 const k=(...codes)=>codes.some(code=>keys.has(code))?1:0;
 if(boarding&&k('ArrowLeft','ArrowRight'))boarding.manual=true;
 if(worldTools.free||!resting?.sleeping)yaw+=dt*2.08*(k('ArrowLeft')-k('ArrowRight'));
 const x=k('KeyD')-k('KeyA'),z=k('KeyS','ArrowDown')-k('KeyW','ArrowUp');
 const p=hero.body.position;
 controlDuel(dt);
 const sprint=!guarding()&&!playerStrike&&!focusEnemy&&!!k('ShiftLeft','ShiftRight')&&!winded;
 updateTraffic(dt,x,z,sprint);
 const traversing=!!maneuver;
 let dist=0;
 if(worldTools.moving)worldTools.move(dt,x,z);
 else if(boarding)dist=stepTransfer(dt);
 else if(traversing)stepManeuver(dt);
 else if(content.vessel?.active)content.vessel.step(dt,x,z,sprint);
 else if(!aboard)dist=movePlayer(dt,x,z,sprint)+attackStride();
 diagnostics.movement(!content.vessel?.active&&!boarding&&!aboard&&!traversing&&!worldTools.moving&&(x||z)&&dist<.001,dt);
 const local=home.root.worldToLocal(p.clone()),inside=!!campOrigin&&abs(local.x)<home.A&&abs(local.z)<home.B;
 if(inside!==room){
  room=inside;
  $('area').lastElementChild.textContent=inside?'Your Tent':settings.camp.name;
  stage.dataset.scene=inside?'inside':'outside';sound.pluck('door')
 }
 if(!content.vessel?.active&&!boarding&&!aboard&&!traversing&&!resting&&!worldTools.moving)updateTravel(dt,dist,sprint);
 travel(p);updateClimate(time,dt);
 if(dist>0)sound.step(dist,dt);
 if(boarding)frameTransfer(boarding);
 if(boarding?.transfer)animateTransfer(dt);
 else{
  hero.animate(time,dt,min(dist,6*dt),dist/dt);
  if(aboard)poseCoach(aboard,hero,!aboard.driver);
 }
 tracks.step(dt,dist);updateCrowd(dt);
 openChest.rotation.x=mix(openChest.rotation.x,openChest.userData.open?-1.27:0,1-exp(-dt*8));
 yieldHorses(dt);updateCombat(dt);follow(dt);updateAction();updateNavigation();updateVitals();
 if(mount)mount.model.visible=hero.body.visible;
 for(let f of animations)f(time,dt);
 sound.update()
}

// Acceptance and HUD tracking are separate. A favour stays active until fulfilled.
const accepted=new Set(),questCounts=new Map();
function questState(i){
 return done.has(i)?'Completed':quest===i?'Tracked':accepted.has(i)?'Active':'Available';
}
function trackQuest(i){
 if(i>=0&&!accepted.has(i))return;
 quest=i;taskPanel();sound.pluck('menu');
}
function readBoard(){
 const el=$('quests');el.replaceChildren();
 content.story.quests.forEach(([title,text,by],i)=>{
  const b=document.createElement('button');b.className='note';b.disabled=done.has(i);
  b.innerHTML='<span>'+(done.has(i)?'Completed':quest===i?'Tracked':accepted.has(i)?'Track':'Accept')+'</span><strong>'+title+'</strong><small>'+text+'</small>— '+by;
  b.onclick=()=>{
   accepted.add(i);trackQuest(i);closeDialog();displayMessage('Now tracking',title);
  };
  el.append(b);
 });
 const close=document.createElement('button');close.className='bare';close.textContent='Close board';close.onclick=closeDialog;el.append(close);
 showPanel('quests','Quest board');
}

function openJournal(){
 if(!active())return;
 const list=$('questList'),page=$('questPage');
 $('journalTotal').textContent=done.size+' of '+content.story.quests.length+' completed';
 function select(i,focus=false){
  const [title,,by]=content.story.quests[i],entry=content.story.journalEntries[i];
  list.replaceChildren();
  content.story.quests.forEach(([name],index)=>{
   const state=questState(index),button=document.createElement('button');
   button.dataset.state=state;
   button.setAttribute('aria-pressed',String(index===i));
   button.innerHTML='<span>'+(state==='Completed'?'✓ ':state==='Tracked'?'◆ ':'')+state+'</span><strong>'+name+'</strong>';
   button.onclick=()=>select(index,true);
   list.append(button);
  });
  const illustration='<svg aria-hidden="true" viewBox="0 0 120 86" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.3">'+entry.art+'</svg>';
  const tasks=entry.objectives();
  page.innerHTML='<small>'+entry.place+'</small>'+illustration+'<h3>'+title+'</h3><em>From '+by+'</em><p>'+entry.note+'</p><h4>Objectives · '+tasks.filter(t=>t[1]).length+' / '+tasks.length+'</h4><ul>'+
   tasks.map(([name,complete])=>'<li class="'+(complete?'fulfilled':'')+'">'+(complete?'✓':'□')+' &nbsp;'+name+'</li>').join('')+'</ul>';
  if(content.story.journalOffers&&!accepted.has(i)&&!done.has(i)){
   const button=document.createElement('button');button.id='trackQuest';button.textContent='Accept and track';
   button.onclick=()=>{accepted.add(i);trackQuest(i);select(i);$('trackQuest').focus({preventScroll:true})};
   page.append(button);
  }else if(accepted.has(i)){
   const button=document.createElement('button');button.id='trackQuest';
   button.textContent=quest===i?'Stop tracking':'Track quest';
   button.onclick=()=>{trackQuest(quest===i?-1:i);select(i);$('trackQuest').focus({preventScroll:true})};
   page.append(button);
  }else{
   const status=document.createElement('footer');
   status.textContent=done.has(i)?'✓  Favour fulfilled':'Accept at the camp quest board';
   page.append(status);
  }
  if(focus)list.children[i].focus({preventScroll:true});
 }
 select(quest>=0?quest:accepted.values().next().value??0);
 showPanel('journal','Quest journal');
 panel.scrollTop=0;
}

// A wearable has exactly one location. Potions move between slots as stacks.
const slots={weapon:'Primary',secondary:'Secondary',head:'Head',chest:'Chest',arms:'Arms',legs:'Legs',potion:'Potion'};
const items={
 bow:{slot:'weapon',ranged:true,name:'Yew bow',power:21,cost:16,delay:1.04,extension:21.1,info:'Hold right mouse to aim. Left-click to shoot. Or hold and release your attack key. Unlimited arrows.'},
 helm:{slot:'head',name:'Iron helm',armor:8,info:'A domed helm with a brass nasal guard.'},
 leather:{slot:'chest',name:'Scout’s vest',armor:10,info:'An oiled leather vest over your traveling tunic.'},
 plate:{slot:'chest',name:'Steel cuirass',armor:20,info:'A fitted breastplate with reinforced ribs.'},
 arms:{slot:'arms',name:'Steel pauldrons',armor:8,info:'Overlapping shoulder plates edged in brass.'},
 greaves:{slot:'legs',name:'Iron greaves',armor:9,info:'Hinged knee plates and iron shin guards.'},
 spear:{slot:'weapon',name:'Ash spear',power:18,cost:18,delay:.9,extension:1.85,info:'A long iron-tipped thrust. Left-click or press X to strike.'},
 sword:{slot:'weapon',name:'Arming sword',power:24,cost:14,delay:.65,extension:1.08,info:'A quick, double-edged blade. Left-click or press X to strike.'},
 axe:{slot:'weapon',name:'Woodland axe',power:34,cost:24,delay:1,extension:.77,info:'A heavy swing with a longer recovery. Left-click or press X to strike.'},
 red:{slot:'potion',name:'Health potion',info:'Restores all missing health. Refill at your supply chest.'},
 green:{slot:'potion',name:'Stamina potion',info:'Fully restores stamina and clears exhaustion. Refill at your supply chest.'}
};
const worn={weapon:'sword',secondary:'bow',head:null,chest:'leather',arms:'arms',legs:'greaves',potion:'red'};
const backpack=['helm','plate','axe','green','spear',...Array(7).fill(null)];
const potions={red:3,green:3};
function protection(){
 return Object.values(worn).reduce((sum,id)=>sum+(items[id]?.armor||0),0);
}
// Reach is measured between actors. Bare-hand contact plus the distance
// from the grip to the weapon tip gives the maximum strike distance.
const handReach=.90;
function reach(item){return handReach+(item?.extension||0)}
function weaponStats(){
 return items[worn.weapon]||{power:8,cost:0,delay:.6,extension:0};
}
function gearChanged(previous){
 syncGear();
 if(previous!==worn.weapon){
  queuedCut=combatMove=playerStrike=counterEnemy=null;guardStart=-100;
  mouseBlock=false;cancelDraw();
 }
 if(previous!==worn.weapon)sound.effect('weapon',null,previous,worn.weapon);
 else sound.effect('pack');
}
function swapWeapons(){
 if(!active()||playerStrike||time<hero.vitals.ready)return;
 cancelDraw();
 [worn.weapon,worn.secondary]=[worn.secondary,worn.weapon];
 gearChanged(worn.secondary);
 displayMessage(items[worn.weapon]?.name||'Unarmed','Active weapon',1.25);
}
function moveItem(id,slot=items[id].slot){
 if(!slots[slot]||items[id].slot!==(slot==='secondary'?'weapon':slot))return false;
 const previous=worn.weapon,remove=worn[slot]===id;
 if(!remove&&items[id].slot==='weapon'&&(worn.weapon===id||worn.secondary===id)){
  [worn.weapon,worn.secondary]=[worn.secondary,worn.weapon];
  gearChanged(previous);return true;
 }
 const index=backpack.indexOf(remove?null:id);
 if(index<0)return false;
 backpack[index]=remove?id:worn[slot];
 worn[slot]=remove?null:id;
 gearChanged(previous);return true;
}
function restockPotions(){
 for(const id of ['red','green'])while(potions[id]<3&&receive(id)){}
 syncGear();
 return potions.red===3&&potions.green===3?'Health and stamina potions replenished.':'Make room for the remaining potions.';
}
function drink(id){
 if(!id||!potions[id])return 'Equip a potion in your inventory.';
 if(id==='red'){
  const hp=hero.vitals;
  if(hp.current>=hp.max)return 'Health is already full.';
  hp.current=hp.max;
 }else{
  if(stamina>=1)return 'Stamina is already full.';
  stamina=1;winded=false;
 }
 if(--potions[id]===0){
  if(worn.potion===id)worn.potion=null;
  else backpack[backpack.indexOf(id)]=null;
 }
 syncGear();updateVitals();sound.effect('drink');
 return id==='red'?'Health fully restored.':'Stamina fully restored.';
}
function quickDrink(){
 if(active())displayMessage('Potion',drink(worn.potion),1.6);
}
function makeGear(gear,wearable,{chest,head,parts},tailor){
 const steel=metal(0x99a9b5);
 const helm=wearable(head,'helm');
 ball(helm,steel,0,.104,-.009,.174,.167,.172);
 rod(helm,steel,0,.084,0,.179,.088,.166,16);
 rod(helm,brass,0,.044,0,.182,.023,.18,16);
 box(helm,brass,0,-.013,.177,.03,.127,.019);
 for(const s of [-1,1])box(helm,steel,.144*s,-.053,.066,.044,.18,.087).rotation.z=-s*.12;
 hoop(helm,brass,0,.114,0,.165,.011).rotation.y=PI/2;
 const plate=wearable(chest,'plate');
 form(plate,steel,[[.13,.231,.177],[.26,.237,.182],[.414,.304,.224],[.498,.276,.202],[.565,.203,.146]],20);
 for(const y of [.144,.197,.26])rod(plate,brass,0,y,0,.245,.016,.245,20).scale.z=.76;
 box(plate,brass,0,.402,.221,.106,.106,.022).rotation.z=PI/4;
 for(const id of ['sword','axe','spear']){
  const weapon=wearable(parts[1].lower,id);
  weapon.position.set(0,-.314,.045);
  weapon.rotation.x=1.36;
  weapon.rotation.z=-.2;
  if(id==='spear'){
   const tip=items.spear.extension;
   rod(weapon,tim(0x885735),0,.53,0,.026,2.1,.022,10);
   rod(weapon,iron,0,-.47,0,.033,.15,.033,8);
   for(let j=0;j<6;j++)rod(weapon,brass,0,1.36+.037*j,0,.031,.019,.031,8);
   form(weapon,steel,[[1.54,.031,.031],[1.61,.086,.026],[tip,.001,.001]],4);
   box(weapon,cloth(0x95302b),0,1.34,.09,.015,.082,.211).rotation.x=.25;
  }else if(id==='sword'){
   rod(weapon,tim(dark),0,0,0,.024,.31,.024,7);
   ball(weapon,brass,0,-.153,0,.042);
   box(weapon,brass,0,.144,0,.3,.042,.058);
   form(weapon,steel,[[.164,.058,.017],[.88,.041,.013],[items.sword.extension,.001,.001]],4);
  }else{
   rod(weapon,tim(oak),0,.248,0,.029,.955,.033,8);
   box(weapon,iron,0,.663,0,.112,.129,.094);
   form(weapon,steel,[[.53,.014,.017,.19],[.62,.043,.114,.11],[.72,.042,.13,.105],[.769,.015,.039,.19]],8);
  }
 }
 const bow=wearable(parts[0].lower,'bow');
 bow.position.set(0,-.32,.055);
 for(const side of [-1,1]){
  let last=[0,0,0];
  for(let i=1;i<=9;i++){
   const k=i/9,next=[0,side*.764*k,-.255*k*k];
   beam(bow,i<3?tim(0x5b301c):tim(0xb27939),last,next,.028-.014*k,.026-.014*k,7);
   last=next;
  }
  rod(bow,brass,0,.113*side,0,.032,.044);
 }
 beam(bow,ivory,[0,-.764,-.255],[0,.764,-.255],.005,.005,4);
 for(const groups of Object.values(gear))for(const g of groups)tailor(g);
}
function syncGear(){
 diagnostics.record('equipment',{worn:{...worn},potions:{...potions}});
 hero.rig.head.userData.hair.visible=!worn.head;
 for(const [id,groups] of Object.entries(hero.gear)){
  for(const g of groups)g.visible=worn[items[id].slot]===id;
 }
 $('spareArt').innerHTML=itemArt(worn.secondary||'sword');
 $('swapWeapon').classList.toggle('empty',!worn.secondary);
 $('swapWeapon').title='Swap to '+(items[worn.secondary]?.name||'unarmed')+' ('+keyLabel('KeyZ')+')';
 const id=worn.potion;
 $('flask').innerHTML=itemArt(id||'red');
 $('quickDrink').classList.toggle('empty',!id);
 $('quickDrink').title=id?items[id].name+' ('+keyLabel('KeyQ')+')':'No potion equipped';
 $('dose').textContent=id?potions[id]:'–';
}

// Original, self-contained item art. The same icons serve the HUD and pack.
const itemPaths={
 bow:'<path stroke="#eee1c3" d="M9 10L64 68"/><path d="M9 10Q18 19 34 15Q52 10 54 28Q73 31 66 49Q60 60 64 68Q55 60 60 45Q64 34 48 32Q46 18 34 21Q18 24 9 10" fill="url(#bronze)"/><path stroke="#d7a65a" stroke-width="3" d="M10 69L64 14"/><path fill="url(#steel)" d="M54 15L70 8L64 25L60 18Z"/>',
 helm:`<path fill="url(#steel)" d="M15 47Q12 11 40 7Q68 11 65 47L60 66L47 73L48 50L60 40L42 45L40 61L37 45L20 40L32 51L33 73L20 66Z"/>
 <path fill="url(#bronze)" d="M36 8L44 8L43 34L66 32L66 40L44 42L42 62L38 62L36 42L14 40L14 32L37 34Z"/>
 <path fill="none" stroke="#f4ead1" d="M21 27Q25 16 32 14M50 14Q57 20 57 27M23 51L25 63L30 66M56 51L54 63L50 66"/>
 <circle cx="40" cy="37" r="4" fill="#287878"/> `,
 leather:`<path fill="url(#hide)" d="M8 16L26 7Q40 24 54 7L72 16L61 32L58 65L40 74L22 65L19 32Z"/>
 <path fill="#422716" d="M15 20L24 25L27 57L20 54ZM66 20L56 25L53 57L60 54Z"/>
 <path fill="none" stroke="#deb26c" d="M20 33L40 41L60 33M21 43L40 51L59 43M27 11Q40 32 53 11"/>
 <path fill="#42271c" d="M14 15L19 10L63 47L57 53ZM20 55H60V63H20Z"/><rect x="34" y="53" width="13" height="12" rx="2" fill="url(#bronze)"/> `,
 plate:`<path fill="url(#steel)" d="M7 17L25 6L40 14L55 6L73 17L61 35L58 62L40 76L22 62L19 35Z"/>
 <path fill="#263643" d="M25 6L40 12L55 6L51 18L40 24L29 18Z"/>
 <path fill="url(#bronze)" d="M39 22L42 22L44 48L59 41L59 46L40 56L21 46L21 41L37 48Z"/>
 <path fill="none" stroke="#fce4a9" stroke-width="2.5" d="M13 18L21 33M67 18L59 33M23 52L40 62L57 52M23 59L40 69L57 59"/>
 <path fill="#21706d" d="M40 27L47 36L40 45L33 36Z"/> `,
 arms:`<g transform="rotate(-16 40 40)"><path fill="url(#hide)" d="M15 30L15 63L32 72L40 36L49 72L67 63L65 30Z"/>
 <path fill="url(#steel)" d="M7 47L11 21Q14 5 31 11L43 25L37 51L24 60ZM46 51L51 22Q58 13 70 23L76 54L60 64Z"/>
 <path stroke="url(#bronze)" stroke-width="4" fill="none" d="M11 28L24 35L40 30M10 38L24 46L38 40M9 48L24 57L37 50M51 34L61 39L72 35M49 45L60 50L74 45M47 54L60 62L75 54"/></g>`,
 greaves:[-15,15].map(x=>`<g transform="translate(${x} 0)"><path fill="url(#hide)" d="M28 16H52L47 56L54 66L48 72H27L30 62Z"/>
 <path fill="url(#steel)" d="M27 12L40 6L53 12L49 34L47 55L40 61L31 54L29 34Z"/>
 <path fill="url(#bronze)" d="M40 10L50 19L40 29L30 19Z"/><path stroke="#fff1ba" fill="none" d="M40 33V53M31 49L40 55L48 49"/></g>`).join(''),
 sword:`<g transform="rotate(36 40 40)"><path fill="url(#steel)" d="M40 -3L46 10L44 55H36L34 10Z"/>
 <path fill="#eaf4ee" d="M40 0L45 11L43 52H40Z" stroke="none"/>
 <rect x="36" y="54" width="8" height="21" fill="url(#hide)"/><path fill="url(#bronze)" d="M22 51L36 54L40 50L44 54L58 51L59 58L43 60H37L21 58Z"/>
 <circle cx="40" cy="76" r="5" fill="url(#bronze)"/><circle cx="40" cy="56" r="3" fill="#376561"/></g>`,
 spear:`<g transform="rotate(36 40 40)"><path fill="url(#hide)" d="M37 18H43V85H37Z"/>
 <path fill="url(#steel)" d="M40 -6L49 14L42 21H38L31 14Z"/><path stroke="#fff4d2" d="M40 -3V17"/>
 <path fill="#ba3831" d="M41 23L61 29L54 32L59 41L41 31Z"/><path stroke="#edb761" stroke-width="3" d="M35 21H45M35 26H45M35 31H45M36 80H44"/></g>`,
 axe:`<g transform="rotate(32 40 40)"><rect x="35" y="7" width="9" height="70" rx="3" fill="url(#hide)"/>
 <path fill="url(#steel)" d="M24 13H46L60 4Q75 18 67 40Q56 38 46 27H24Z"/><path fill="#e9e9dc" d="M56 8L60 4Q75 18 67 40L61 38Q67 21 56 8Z"/>
 <path stroke="#cc984e" stroke-width="3" d="M35 54L44 58M35 60L44 64M35 66L44 70"/></g>`,
 bag:`<path fill="none" stroke="#daa864" stroke-width="6" d="M28 24V14Q40 4 52 14V24"/>
 <rect x="10" y="20" width="60" height="50" rx="10" fill="url(#hide)" stroke="#d7a862" stroke-width="3"/><path fill="#a46d39" d="M10 26Q40 15 70 26V43L40 52L10 43Z"/>
 <path fill="url(#bronze)" d="M34 38H46V59H34Z"/><circle cx="40" cy="49" r="3" fill="#4a2818"/>`
};
function itemArt(id){
 const potion=id==='green'||id==='red';
 const path=potion?`<rect x="31" y="5" width="18" height="13" rx="2" fill="url(#hide)"/>
 <path fill="#a5d6cd55" stroke="#d5ddc8" d="M30 19H50V31C79 44 66 73 40 73C14 73 1 44 30 31Z"/>
 <path fill="url(#${id}Tonic)" d="M18 45Q28 40 39 44T62 45C72 73 9 81 18 45Z"/>
 <path fill="url(#bronze)" d="M26 14H54V21H26ZM28 26H52V31H28Z"/>
 <path stroke="#fff8d5" stroke-width="4" stroke-linecap="round" fill="none" d="M30 38Q20 44 23 54"/>
 <path transform="translate(43 53)" fill="#fff3bc" d="${id==='red'?'M-3 -8H3V-3H8V3H3V8H-3V3H-8V-3H-3Z':'M1 -10L-7 1H-1L-3 10L7 -2H2L5 -10Z'}"/>`:itemPaths[id];
 return '<svg viewBox="0 0 80 80" aria-hidden="true" fill="none" stroke="#251c18" stroke-linejoin="round" stroke-width="1.5">'+path+'</svg>';
}
let selectedItem='helm';
const emptyIcon={secondary:'bow',head:'helm',chest:'plate',arms:'arms',legs:'greaves',weapon:'sword',potion:'red'};
function itemButton(id,slot,index){
 const b=document.createElement('button');
 b.type='button';b.className='cell'+(id?'':' vacant')+(id===selectedItem?' chosen':'');
 if(slot)b.dataset.slot=slot;
 const name=id?items[id].name:'Empty',count=id&&(content.trade.goods[id]||id in potions)?quantity(id):0;
 b.title=(slot?slots[slot]+' · ':'')+name;
 b.setAttribute('aria-label',b.title+(count?' × '+count:''));
 b.disabled=!id&&!slot;
 b.innerHTML=(id||slot?itemArt(id||emptyIcon[slot]):'')+(slot?'<span>'+slots[slot]+'</span>':'')+
  (count?'<b>×'+count+'</b>':'');
 if(id)b.setAttribute('aria-pressed',String(id===selectedItem));
 b.onclick=()=>{
  const choice=id||backpack.find(i=>items[i]?.slot===(slot==='secondary'?'weapon':slot));
  if(!choice){$('kitNote').textContent='No matching item in your backpack.';return}
  selectedItem=choice;refreshInventory();
  $(slot?'worn':'packGrid').children[index].focus({preventScroll:true});
 };
 return b;
}
function refreshInventory(message=''){
 const hp=hero.vitals;
 $('funds').textContent=wallet();
 $('statLife').textContent='Health '+hp.current+' / '+hp.max;
 $('statEnergy').textContent='Stamina '+round(stamina*100)+'%';
 $('statArmor').textContent='Armor '+protection()+'%';
 $('statPower').textContent='Damage '+weaponStats().power+' · '+reach(weaponStats()).toFixed(2)+' m';
 if(!Object.values(worn).includes(selectedItem)&&!backpack.includes(selectedItem))
  selectedItem=backpack.find(Boolean)||Object.values(worn).find(Boolean);
 $('worn').replaceChildren(...Object.entries(worn).map(([slot,id],i)=>itemButton(id,slot,i)));
 $('packGrid').replaceChildren(...backpack.map((id,i)=>itemButton(id,null,i)));
 $('capacity').textContent=backpack.filter(Boolean).length+' / '+backpack.length;
 const item=items[selectedItem];
 $('inspectItem').hidden=!item;
 if(!item)return;
 $('discardOne').hidden=!content.trade.goods[selectedItem];
 const secondary=worn.secondary===selectedItem,equipped=worn[item.slot]===selectedItem||secondary;
 $('largeIcon').innerHTML=itemArt(selectedItem);
 $('itemType').textContent=(slots[secondary?'secondary':item.slot]||(item.hp?'Food & herbs':'Trade goods'))+(equipped?' · Equipped':' · Backpack');
 $('itemName').textContent=item.name;
 $('itemInfo').textContent=item.info.replace('press X','press '+keyLabel('KeyX')).replace('Press X','Press '+keyLabel('KeyX'));
 $('itemEffect').textContent=item.armor?item.armor+'% damage reduction':item.power?item.power+' damage · '+reach(item).toFixed(2)+' m reach · '+item.cost+'% stamina':content.trade.goods[selectedItem]?quantity(selectedItem)+' carried':potions[selectedItem]+(potions[selectedItem]===1?' dose remaining':' doses remaining');
 $('itemWorth').textContent=kg(item.grams)+' · '+item.value+' crowns each';
 $('equipItem').hidden=!!content.trade.goods[selectedItem];
 $('equipItem').textContent=equipped?'Unequip':worn[item.slot]?'Swap':'Equip';
 $('otherWeapon').hidden=item.slot!=='weapon';
 if(item.slot==='weapon'){
  $('equipItem').textContent=equipped?'Unequip':'Primary';
  $('otherWeapon').textContent=secondary?'Make primary':equipped?'Make secondary':'Secondary';
 }
 $('useItem').hidden=item.slot!=='potion'&&!item.hp;
 $('useItem').textContent=item.hp?'Eat':'Drink';
 $('kitNote').textContent=message;
}
function openInventory(){
 if(!active())return;
 const clock=$('inventoryClock');
 clock.textContent=gameClock();
 clock.setAttribute('aria-label','In-game time '+clock.textContent);
 refreshInventory();showPanel('inventory','Inventory');sound.effect('pack');
}
function bindInventory(){
 const defs=document.createElementNS('http://www.w3.org/2000/svg','svg');
 defs.setAttribute('style','position:absolute;width:0;height:0');
 defs.innerHTML=`<defs>
 <linearGradient id="steel" x2="95%" y2="30%"><stop stop-color="#324356"/><stop offset=".36" stop-color="#a7bac5"/><stop offset=".5" stop-color="#eef1de"/><stop offset=".57" stop-color="#748894"/><stop offset="1" stop-color="#374250"/></linearGradient>
 <linearGradient id="bronze" x2="85%" y2="100%"><stop stop-color="#ffebae"/><stop offset=".49" stop-color="#b67a31"/><stop offset=".7" stop-color="#ffdb8b"/><stop offset="1" stop-color="#815026"/></linearGradient>
 <linearGradient id="hide" x2="75%" y2="100%"><stop stop-color="#d3964d"/><stop offset=".5" stop-color="#804324"/><stop offset="1" stop-color="#372014"/></linearGradient>
 <radialGradient id="redTonic"><stop stop-color="#ff7c54"/><stop offset=".65" stop-color="#ec2638"/><stop offset="1" stop-color="#891129"/></radialGradient>
 <radialGradient id="greenTonic"><stop stop-color="#b6ff5e"/><stop offset=".65" stop-color="#45c942"/><stop offset="1" stop-color="#157630"/></radialGradient>
 </defs>`;
 document.body.prepend(defs);
 $('bagArt').innerHTML=itemArt('bag');
 $('openInventory').onclick=openInventory;
 $('quickDrink').onclick=quickDrink;
 $('swapWeapon').onclick=swapWeapons;
 const strike=$('strike');
 strike.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary||!items[worn.weapon]?.ranged)return;
  strike.setPointerCapture(e.pointerId);attack(e.pointerId);
 };
 strike.onpointerup=e=>releaseDraw(e.pointerId);
 strike.onlostpointercapture=strike.onpointercancel=e=>{if(drawState?.source===e.pointerId)cancelDraw()};
 strike.onclick=()=>{if(!items[worn.weapon]?.ranged)attack()};
 $('equipItem').onclick=()=>{
  const moved=moveItem(selectedItem,worn.secondary===selectedItem?'secondary':items[selectedItem].slot);refreshInventory(moved?'':'Backpack full. Sell or use an item first.');
 };
 $('otherWeapon').onclick=()=>{
  moveItem(selectedItem,worn.secondary===selectedItem?'weapon':'secondary');refreshInventory();
 };
 $('discardOne').onclick=()=>{
  const id=selectedItem;
  if(!content.trade.goods[id]||!quantity(id))return;
  removePacked(id);sound.effect('pickup');refreshInventory('Discarded one '+items[id].name+'.');
 };
 $('useItem').onclick=()=>refreshInventory(items[selectedItem].hp?eat(selectedItem):drink(selectedItem));
}

function registerGoods(catalog){
 for(const [id,[name,grams,value,info,hp,energy]] of Object.entries(catalog)){
  items[id]={slot:hp?'food':'goods',name,grams,value,hp,energy,info:hp?info+' Restores '+hp+' health'+(energy?' and '+energy+'% stamina':'')+'.':info};
  counts[id]=0;
 }
}
// Prices in whole crowns, mass in grams. Worn gear counts towards the load.
let crowns=50,carryLimit=40000;
const counts={};
for(const [id,[grams,value]] of Object.entries({
 bow:[900,55],helm:[1900,36],leather:[2800,38],plate:[8400,105],arms:[2200,42],
 greaves:[3100,48],spear:[2100,40],sword:[1400,65],axe:[2300,49],red:[250,14],green:[250,12]
}))Object.assign(items[id],{grams,value});
function quantity(id){
 return counts[id]??potions[id]??Number(!!id&&(backpack.includes(id)||Object.values(worn).includes(id)));
}
const loadGrams=()=>Object.keys(items).reduce((n,id)=>n+quantity(id)*items[id].grams,0);
const kg=g=>Number((g/1000).toFixed(3))+' kg';
const wallet=()=>crowns+' crowns   ·   '+kg(loadGrams())+' / '+kg(carryLimit);
function roomFor(id){
 if(quantity(id)&&!content.trade.goods[id]&&!(id in potions))return 'Already owned';
 if(!quantity(id)&&!backpack.includes(null)&&!(id in potions&&!worn.potion))return 'Backpack full';
 if(loadGrams()+items[id].grams>carryLimit)return 'Too heavy';
 return '';
}
function receive(id){
 if(roomFor(id))return false;
 if(!quantity(id)){
  if(id in potions&&!worn.potion)worn.potion=id;
  else backpack[backpack.indexOf(null)]=id;
 }
 if(content.trade.goods[id])counts[id]++;
 if(id in potions)potions[id]++;
 return true;
}
function removePacked(id,n=1){
 if(content.trade.goods[id]&&(counts[id]-=n)>0)return;
 backpack[backpack.indexOf(id)]=null;
}
function eat(id){
 const hp=hero.vitals,item=items[id];
 if(hp.current>=hp.max&&(!item.energy||stamina>=1))return 'Already full.';
 hp.current=min(hp.max,hp.current+item.hp);
 stamina=min(1,stamina+item.energy/100);
 if(stamina>=1)winded=false;
 removePacked(id);updateVitals();sound.pluck('menu');
 return 'Consumed '+item.name+'.';
}

function canTrade(n){
 return n.role==='shopkeeper'&&content.trade.merchantCatalog[n.job]&&!n.sleeping&&!n.threat&&climate.hour>=(n.openHour??8)&&climate.hour<(n.closeHour??(n.job==='Innkeeper'?22:19));
}
function merchantStock(n){
 const day=floor(worldHours()/24);
 if(n.stockDay!==day){
  n.stockDay=day;
  n.stock={...content.trade.merchantCatalog[n.job][0],...n.buyback};
 }
 return n.stock;
}
const wanted=(n,id)=>content.trade.merchantCatalog[n.job][1].includes(id);
function quote(n,id,buy){
 const value=items[id].value;
 if(buy)return value;
 const rate=wanted(n,id)?(content.trade.freight.has(id)?1.4:.9):.55;
 return max(1,floor(value*rate));
}
function tradeIssue(n,id,buy){
 if(!canTrade(n))return 'Closed';
 if(!buy)return backpack.includes(id)&&!(id in potions)?'':'Unavailable';
 if(!merchantStock(n)[id])return 'Sold out';
 if(crowns<quote(n,id,true))return 'Short of crowns';
 return roomFor(id);
}
function transact(n,id,buy){
 const issue=tradeIssue(n,id,buy);
 if(issue){diagnostics.record('tradeFailed',{merchant:n.name,id,buy,issue});return issue}
 const amount=quote(n,id,buy),stock=merchantStock(n);
 if(buy){
  receive(id);stock[id]--;crowns-=amount;
  if(n.buyback)delete n.buyback[id];
 }else{
  removePacked(id);crowns+=amount;
  if(!content.trade.goods[id]){
   stock[id]=1;(n.buyback??={})[id]=1;
  }else if(id in content.trade.merchantCatalog[n.job][0]&&amount<=items[id].value)stock[id]++;
 }
 sound.effect('coins');
 if(!buy)content.story.progress?.('sell',id);
 diagnostics.record(buy?'purchase':'sale',{merchant:n.name,id,amount,crowns});
 return (buy?'Bought ':'Sold ')+items[id].name+' for '+amount+' crowns.';
}
function orderService(n){
 const s=content.trade.services[n.job];
 if(!s||!canTrade(n)||s.done())return 'Unavailable';
 if(s.missing?.())return 'Bring your sword, two iron ore and one crystal from each mine.';
 if(crowns<s.price)return 'You need '+(s.price-crowns)+' more crowns.';
 crowns-=s.price;s.apply();sound.effect('coins');return s.name+' complete.';
}
function openShop(n,extra=null){
 $('shopExtra').hidden=!extra;
 $('shopExtra').textContent=extra?.label||'';
 $('shopExtra').onclick=extra?()=>{closeDialog();extra.action()}:null;
 let buying=true;
 function render(note=''){
  $('purse').textContent=wallet();
  $('shopBuy').setAttribute('aria-pressed',buying);
  $('shopSell').setAttribute('aria-pressed',!buying);
  $('tradeNote').textContent=note;
  $('demand').textContent='Pays extra for '+content.trade.merchantCatalog[n.job][1].map(id=>items[id].name).join(', ');
  const stock=merchantStock(n),list=$('stock'),offset=list.scrollTop;
  list.replaceChildren();
  function row(id,icon,name,detail,price,issue,action){
   const el=document.createElement('div');el.className='offer';
   el.innerHTML=itemArt(icon)+'<div><strong>'+name+'</strong><small>'+detail+'</small></div>';
   const b=document.createElement('button');b.dataset.offer=id;
   b.textContent=(buying?'Buy ':'Sell ')+price+' cr';
   if(issue){b.setAttribute('aria-disabled','true');const why=document.createElement('small');why.textContent=issue;b.append(why)}
   b.onclick=()=>{
    const result=action();
    if(id==='service')diagnostics.record('upgrade',{merchant:n.name,result,crowns});
    render(result);
   };el.append(b);list.append(el);
  }
  const s=content.trade.services[n.job];
  if(buying&&s&&!s.done())row('service',n.job==='Smith'?'sword':'bag',s.name,s.detail,s.price,'',()=>orderService(n));
  const ids=buying?Object.keys(stock):backpack.filter(id=>id&&!(id in potions));
  for(const id of ids){
   if(buying&&!content.trade.goods[id]&&quantity(id))continue;
   const it=items[id],premium=!buying&&wanted(n,id);
   row(id,id,it.name+' × '+(buying?stock[id]:quantity(id))+(premium?' ◆':''),kg(it.grams)+' each · '+(buying?it.info:'Value '+it.value+' cr'+(premium?' · Preferred content.trade.goods':'')),quote(n,id,buying),tradeIssue(n,id,buying),()=>transact(n,id,buying));
  }
  if(!list.children.length)list.textContent=buying?'Nothing in stock.':'No goods to sell.';
  list.scrollTop=offset;
  $('tradeHint').textContent=buying?'Prices per item in crowns · Stock refreshes daily':'Unequip gear before selling · Refillable potions cannot be sold';
 }
 $('shopBuy').onclick=()=>{buying=true;render()};
 $('shopSell').onclick=()=>{buying=false;render()};
 $('trader').textContent=n.job+' · '+gameClock();
 render(n.line);showPanel('exchange',n.name);
}

// Small heraldic illustrations share the equipment palette and gradients.
Object.assign(itemPaths,{
 apple:'<path fill="#d64f36" d="M40 23C3 4 8 67 31 70L40 67Q61 79 68 44Q70 12 40 23Z"/><path stroke="#dfaf74" stroke-width="5" d="M40 29L34 7"/><path fill="#98bf54" d="M40 20Q46 1 66 8Q56 24 40 20Z"/><path stroke="#ffb28d" stroke-width="4" d="M23 32L20 42"/>',
 bread:'<g transform="rotate(-34 40 40)"><ellipse cx="40" cy="40" rx="36" ry="21" fill="url(#bronze)"/><path stroke="#7d4625" stroke-width="5" d="M21 27L30 42M36 24L45 40M52 25L60 39"/></g>',
 pie:'<path fill="#ac6034" d="M8 36H72L63 57Q42 73 17 57Z"/><ellipse cx="40" cy="36" rx="33" ry="19" fill="url(#bronze)"/><path stroke="#984227" stroke-width="4" d="M18 29L47 50M34 22L61 43M57 25L27 48M41 23L17 41"/>',
 cap:'<path fill="#f3deaa" d="M35 32Q39 53 24 65Q39 77 51 64L43 32Z"/><path fill="#cf5d2d" d="M7 39Q37 -23 73 39Q47 52 7 39Z"/><path stroke="#ffce78" stroke-width="4" d="M24 28L36 19M45 25L49 29"/>',
 ore:'<path fill="url(#steel)" d="M6 48L19 20L47 11L70 36L64 58L36 69L15 63Z"/><path fill="#934627" d="M19 20L38 38L6 48L32 46L15 63L42 49L64 58L48 39L47 11L38 32Z"/>',
 candle:'<path fill="#ffa932" d="M40 4Q15 34 41 34Q61 32 40 4Z"/><path fill="#ffe5ab" d="M29 34H51V68H29Z"/><path fill="url(#bronze)" d="M13 60H67L55 72H25Z"/>',
 bowl:'<path fill="#54899d" d="M6 30Q15 68 40 65Q64 68 74 30Z"/><ellipse fill="#173c4a" stroke="#fcdc8a" stroke-width="4" cx="40" cy="30" rx="33" ry="10"/><path stroke="#fcdc8a" stroke-width="3" d="M20 46Q40 57 60 46"/>',
 linen:'<path fill="#4a759d" d="M8 45L33 13L72 25V41L48 69L8 59Z"/><path stroke="#f3d9a8" stroke-width="3" d="M9 45L46 55L71 25M18 36L55 46M21 32L58 42"/>',
 wood:[0,14,28].map(y=>'<path transform="translate(0 '+y+')" fill="url(#hide)" d="M6 30L55 7L74 13V22L23 45L6 39Z"/>').join(''),
 relic:'<circle cx="40" cy="40" r="30" fill="url(#steel)"/><path fill="url(#bronze)" d="M40 4L50 30L76 40L50 50L40 76L30 50L4 40L30 30Z"/><circle cx="40" cy="40" r="12" fill="#148585"/>'
});
for(const id of ['frost','ember']){
 itemPaths[id]='<path fill="'+(id==='frost'?'#53cff6':'#ff633a')+'" d="M40 4L55 25L45 71L23 58L20 30Z"/><path fill="#fff8d688" d="M40 4L35 29L45 71L23 58L20 30Z"/><path d="M20 30L35 29L55 25"/>';
}
for(const [id,color] of Object.entries({berry:'#8270d4',bloom:'#ffc238',reed:'#ffe4b2',frostleaf:'#99e6fa'})){
 itemPaths[id]='<path stroke="#abc060" stroke-width="4" d="M30 71L48 15M36 57L17 29M38 52L64 36"/><path fill="#83a14c" d="M35 55Q10 51 12 22Q31 25 35 55M39 49Q57 22 71 29Q66 49 39 49"/>'+
 [0,1,2,3,4].map(i=>'<ellipse transform="rotate('+(id==='reed'?17:i*72)+' 44 26)" cx="'+(id==='reed'?26+8*i:44)+'" cy="16" rx="'+(id==='reed'?3:7)+'" ry="'+(id==='berry'?7:12)+'" fill="'+color+'"/>').join('');
}

// The same cache survives partial looting. Coins and each item transfer once.
function lootCache(cache,name,pos){
 sound.effect('chest',pos,true);
 const found=[];
 if(cache.coins){crowns+=cache.coins;found.push(cache.coins+' crowns');cache.coins=0}
 for(const id of cache.contents.slice())if(receive(id)){
  cache.contents.splice(cache.contents.indexOf(id),1);
  found.push(items[id].name);
 }
 if(cache.refill){found.push(restockPotions());cache.refill=false}
 if(found.length)sound.effect('pickup');
 const remaining=cache.contents.length?' · '+roomFor(cache.contents[0])+', loot remains':'';
 diagnostics.record('loot',{name,found,remaining:cache.contents.slice()});
 displayMessage(name,(found.join(' · ')||'Nothing taken')+remaining,3.8);
 return !cache.contents.length;
}
const resources=[];
function resourceModel(id){
 const g=new T.Group();
 if(['ore','ember','frost'].includes(id)){
  const ore=id==='ore',color=ore?0xda8648:id==='ember'?0xff6330:0x42c8fa;
  ball(g,0x443b3c,0,.12,0,.57,.29,.45,rough);
  for(let i=0;i<7;i++){
   const a=i*2.4,x=.33*cos(a),z=.28*sin(a);
   if(ore){
    ball(g,i%2?0xa64626:0x83716b,x,.25,z,.22,.24,.21,rough);
    ball(g,color,x,.43,z,.14,.065,.09,rough);
   }else{
    const h=.68+.3*sin(i),tip=[x,h,z];
    beam(g,color,[x*.4,.14,z*.4],tip,.125,.11,5);
    beam(g,i%2?0xffefbd:0xc2ffff,tip,[x*1.14,h+.16,z*1.14],.11,.005,5);
   }
  }
  pack(g);glow(g,0,.57,0,color,1.9,.75);
  return g;
 }
 for(let i=0;i<8;i++){
  const a=i*2.4,x=.3*cos(a),z=.27*sin(a),h=.5+.16*sin(i*7);
  const leaf=ball(g,id==='frostleaf'?0x74beb0:i%2?0x608634:0x888f35,x*.61,.18,z*.61,.09,.33,.06,rough);
  leaf.rotation.order='YXZ';leaf.rotation.y=-a;leaf.rotation.z=-.81;
  if(id==='cap'){
   if(i%2)continue;
   rod(g,ivory,x,h*.3,z,.06,h*.6,.046,7);
   rod(g,0xd95623,x,h*.6,z,.17,.14,.04,9);
   ball(g,0xffd686,x,h*.6+.06,z,.067,.028,.065,rough);
  }else if(id==='berry'){
   ball(g,i%2?0x35623e:0x4d772e,x,h*.68,z,.21,.23,.22,rough);
   for(let j=0;j<4;j++)ball(g,j%2?0x7948bc:0x5652ac,x+.071*cos(j*2),h*.68+.21,z+.07*sin(j*2),.055,.058,.055,rough);
  }else if(id==='reed'){
   beam(g,0x829153,[x*.4,0,z*.4],[x,h*1.6,z],.024,.012);
   ball(g,0xffeac0,x,h*1.63,z,.043,.19,.04,rough);
  }else{
   beam(g,0x547729,[0,0,0],[x,h,z],.018,.012);
   for(let j=0;j<5;j++)ball(g,id==='bloom'?0xffc329:0xabedff,x+.067*cos(j*1.257),h,z+.067*sin(j*1.257),.062,.043,.061,rough);
   ball(g,id==='bloom'?0xa8400d:0x4267bd,x,h+.035,z,.057,.05,.058,rough);
  }
 }
 pack(g,false);return g;
}
let glintModel;
function glint(g,h){
 if(glintModel)return add(g,glintModel.clone(),0,h,0);
 const star=glintModel=group(g,0,h,0),shine=new T.MeshBasicMaterial({color:0xffe79a});
 for(const a of [0,PI/2])ball(star,shine,0,0,0,.024,a?.099:.143,.024,rough,false).rotation.z=a;
 glow(star,0,0,0,0xffcb50,.89,.92);return star;
}
function placeResources(){
 const saved=seed,models={};
 seed=settings.resourceSeed;
 function addNode(saveId,id,x,z,underground=false){
  const g=add(world,(models[id]??=resourceModel(id)).clone(),x,elevation(x,z)+(underground?.05:0),z);
  const node={saveId,id,g,star:glint(g,underground||id==='reed'?1.42:1.04),ready:0};
  const action=interact(g,0,0,2,(underground?'Mine ':'Gather ')+items[id].name,()=>{
   if(!action.available(hero.body.position))return;
   if(!receive(id)){diagnostics.record('gatherFailed',{id,reason:roomFor(id)});displayMessage(roomFor(id),'Sell or use something to make room.');return}
   sound.effect(underground?'mine':'pickup',g.position);
   diagnostics.record('gather',{id,position:g.position.toArray()});
   node.ready=worldHours()+(underground?48:24);g.visible=false;
   displayMessage(items[id].name+' +1',quantity(id)+' carried · '+wallet(),2.3);
   content.story.progress?.('gather',id);
   updateAction();
  });
  action.available=p=>!mount&&!swimming&&!jumping&&worldHours()>=node.ready&&abs(p.y-g.position.y)<1.45&&clearStrike(p,g.position);
  action.pickup=true;node.action=action;resources.push(node);
 }
 function coffer(saveId,x,z,coins,contents){
  const g=group(world,x,elevation(x,z),z),lid=group(g,0,.57,-.34);
  const cache={coins,contents},node={saveId:'coffer.'+saveId,id:'coffer',g,lid,cache,star:glint(g,1.3)};
  for(let i=0;i<4;i++)box(g,tim(i%2?oak:wood),0,.05+i*.148,0,1.14,.143,.68);
  box(lid,tim(wood),0,.094,.34,1.17,.19,.7);
  for(const k of [-1,1]){
   box(g,metal(iron),k*.4,.27,0,.095,.64,.72);
   box(lid,metal(iron),k*.4,.09,.34,.104,.23,.75);
   for(const y of [.1,.45])ball(g,brass,k*.4,y,.37,.036);
  }
  box(g,brass,0,.5,.38,.2,.21,.05);box(g,dark,0,.51,.41,.054,.096,.014);
  pack(lid);pack(g);
  solid(g,0,0,1.18,.74,.77,false);
  const spot=interact(g,0,0,2,'Search traveller’s coffer',()=>{
   if(spot.available(hero.body.position)){node.empty=lootCache(cache,'Traveller’s coffer',g.position);updateAction()}
  });
  spot.available=p=>!node.empty&&!mount&&!swimming&&!jumping&&clearStrike(p,g.position);
  spot.pickup=true;node.action=spot;resources.push(node);
 }
 // Test the footprint and a walkable approach before placing outdoor finds.
 function safe(x,z,r){
  if(r>1&&content.terrain.landmarkAt(x,z))return false;
  if(campDistance(x,z)<25||content.terrain.clearing(x,z)||content.terrain.roadDistance(x,z)<3.5||content.terrain.footpath(x,z)<2.9)return false;
  const y=elevation(x,z);
  if(y<waterAt(x,z)+.22||resources.some(n=>hypot(n.g.position.x-x,n.g.position.z-z)<6))return false;
  for(const [u,v] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const h=elevation(x+u,z+v);
   if(h<waterAt(x+u,z+v)+.05||abs(h-y)>(r>1?.21:.58))return false;
  }
  for(const t of tilesNear(x,z,30)){
   if(abs(t.x-x)>30||abs(t.z-z)>30)continue;
   if(t.originalTrees.some(b=>hypot(x-b.x,z-b.z)<b.r+r)||t.originalStones.some(b=>hypot(x-b.x,z-b.z)<b.w+r))return false;
  }
  return !solids.some(b=>within(b,x,z,r));
 }
 content.placeFinds({coffer,addNode,safe});
 seed=saved;
 animations.push((t,dt)=>{
  const p=worldTools.viewpoint,now=worldHours();
  for(const n of resources){
   const {g,star}=n,x=g.position.x-p.x,z=g.position.z-p.z,d=x*x+z*z;
   g.visible=d<54*54&&(!n.ready||now>=n.ready);
   if(!g.visible)continue;
   if(n.empty)n.lid.rotation.x=mix(n.lid.rotation.x,-1.47,1-exp(-dt*8));
   star.visible=!n.empty&&d<26*26;
   if(star.visible){star.quaternion.copy(cam.quaternion);star.scale.setScalar(.91+.3*sin(t*3+g.position.x))}
  }
 });
}

// NPCs opt in by type. Unlisted types are protected by default.
const damageTypes={
 Skeleton:{max:90,enabled:true,power:5,range:handReach,delay:punchDelay,cooldown:1.93,speed:2.16,alert:alertRadius,bound:homeRadius,respawn:30,warning:'Punch incoming'},
 'Frost golem':{max:144,enabled:true,power:12,range:2.55,delay:1.19,cooldown:3.34,speed:1.32,alert:10,bound:15,respawn:90,slam:true,warning:'Slam · leave the ring'},
 'Cinder spider':{max:56,enabled:true,power:7,range:3.76,delay:.72,cooldown:2.71,speed:2.65,alert:11,bound:15,respawn:60,leap:3.2,warning:'Lunge · sidestep'},
 Knight:{max:120},Guard:{max:110},Warlock:{max:85},Ranger:{max:95},Rogue:{max:90},
 Shopkeeper:{max:75},Farmer:{max:80},Civilian:{max:70},Traveler:{max:85},Cat:{max:30}
};
function actorType(n){
 if(n.monster)return n.type||'Skeleton';
 if(n.pet)return 'Cat';
 if(n.traveler)return 'Traveler';
 if(n.role==='camp')return n.job;
 return n.role?n.role[0].toUpperCase()+n.role.slice(1):n.job;
}
function vitals(type,max){
 return {type,max,current:max,downUntil:0,hitAt:-100,swingAt:-100,parryAt:-100,ready:0,stunUntil:0,openUntil:0};
}
let opponent=null,nextBurn=0,playerStrike=null;
function initCombat(){
 content.encounters();
 if(settings.wildMonsters)generateLairs();
 npcs.push(...monsters);
 hero.vitals=vitals('Player',100);
 for(const n of npcs){
  const type=actorType(n);
  n.vitals=vitals(type,damageTypes[type]?.max||100);
  registerObserver(n);
  if(n.monster||n.awareness?.rule.power)combatants.push(n);
 }
 syncGear();updateVitals();
}
function vulnerable(n){
 if(n===hero)return true;
 if(n.monster)return !!damageTypes[n.vitals.type]?.enabled;
 return !!n.awareness?.rule.duel&&fighting(n);
}
function bindDamageOptions(){
 for(const [type,rule] of Object.entries(damageTypes)){
  if(!rule.range)continue;
  const label=document.createElement('label'),input=document.createElement('input');
  input.type='checkbox';input.checked=false;input.autocomplete='off';
  input.onchange=()=>{
   rule.enabled=!input.checked;
   if(!rule.enabled)enemySpawner.clear(type);
   enemySpawner.status();
   if(!rule.enabled)for(const n of monsters)if(actorType(n)===type&&!n.vitals.downUntil)retreat(n);
  };
  label.append(input,type);$('damageTypes').append(label);
 }
}
function clearCombat(){
 enemySpawner.clear();resetObservers();
 removeShot();opponent=null;nextBurn=time+1;
 resetDuel();
 hero.vitals.stunUntil=hero.vitals.ready=0;hero.vitals.parryAt=-100;
 for(const n of monsters)if(n.state==='chasing')retreat(n);
}
function clearStrike(a,b,walls=solids){
 return !walls.some(o=>o.h>1.3&&max(a.y,b.y)>=(o.minFeet??-Infinity)&&min(a.y,b.y)<(o.maxFeet??Infinity)&&segmentHits(o,a.x,a.z,b.x,b.z,0))&&
  !thresholds.some(t=>t.progress<.75&&segmentHits(t.gate,a.x,a.z,b.x,b.z,0))&&
  !nearbyTrunks.some(t=>t.top>min(a.y,b.y)+.8&&segmentHits({x:t.x,z:t.z,c:1,s:0,w:t.r,d:t.r},a.x,a.z,b.x,b.z,0));
}
function inReach(n,radius){
 const a=hero.body.position,b=n.body.position;
 return a.distanceTo(b)<=radius&&clearStrike(a,b);
}
function damage(actor,amount,direction=null){
 const hp=actor.vitals;
 if(actor===hero&&worldTools.moving)return 0;
 if(!vulnerable(actor)||hp.downUntil>time||!Number.isFinite(amount)||amount<=0)return 0;
 const armor=actor===hero?protection():0;
 // Keep hit reactions and combat feedback available during health testing.
 const lost=actor===hero&&unlimitedHealth.checked?0:min(hp.current,max(1,round(amount*(100-armor)/100)));
 hp.current-=lost;hp.hitAt=time;
 diagnostics.record('damage',{actor:actor.name||hp.type,lost,hp:hp.current,position:actor.body.position.toArray()});
 if(actor===hero)sound.clash();
 else{
  opponent=actor;
  const heavy=damageTypes[hp.type]?.slam;
  sound.impact(hp.type,actor.body.position);
  actor.recoil=null;
  if(actor.monster&&!heavy&&hp.current>0){
   const delta=direction||actor.body.position.clone().sub(hero.body.position);
   const length=hypot(delta.x,delta.z)||1;
   actor.recoil={x:delta.x/length,z:delta.z/length,left:1};
   diagnostics.record('knockback',{actor:actor.name,...actor.recoil});
   actor.path=[];actor.repath=0;actor.leap=0;
  }
 }
 if(hp.current===0){
  if(actor===hero){
   hp.current=hp.max;hp.hitAt=-100;
   const {x,z,facing,name}=playerStart;
   const safe=name===campOrigin?.name?null:landingPoint(x,z);
   relocate(...(safe||[x,z]),facing);
   displayMessage('Back at '+name,'You recovered with your gear intact.',3);
  }else{
   if(actor===focusEnemy)focusEnemy=null;
   if(!actor.monster){
    opponent=null;subdueGuard(actor);
    if(!actor.practice)displayMessage(actor.name+' subdued','The watch will recover.',2.3);
    return lost;
   }
   hp.downUntil=time+damageTypes[hp.type].respawn;actor.windup=actor.leap=0;if(actor.ring)actor.ring.visible=false;actor.state='defeated';opponent=null;
   if(actor.practice)return lost;
   displayMessage(actor.name+' defeated','The way is clear.',2.5);
   content.story.progress?.('defeat',actor.saveId);
  }
 }
 return lost;
}
let drawState=null;
function mouseAiming(){return drawState?.source==='mouse'}
function cancelDraw(){
 if(!drawState)return;
 drawState=null;canvas.classList.remove('aiming');$('bowSight').setAttribute('hidden','');
}
function releaseDraw(source){
 if(!drawState||drawState.source!==source)return;
 cancelDraw();
 if(items[worn.weapon]?.ranged)attack(source,true);
}
function attack(source='keyboard',release=false,heavy=keys.has('ShiftLeft')||keys.has('ShiftRight')){
 if(!active()||!battleFooting()||maneuver||hero.vitals.stunUntil>time)return;
 const weapon=weaponStats(),hp=hero.vitals;
 if(!weapon.ranged){
  if(guardHeld()&&(heavy||!canCounter()))return;
  if(time<hp.ready){
   // Accept one follow-up during late recovery. Never buffer a click
   // through a menu, a weapon change or another action.
   if(combatMove&&hp.ready-time<=.22&&!queuedCut)
    queuedCut={heavy,id:worn.weapon,expires:hp.ready+.14};
   return;
  }
  commitBlow(weapon,heavy);return;
 }
 if(guardHeld())return;
 const aimOnly=source==='mouse'&&!release;
 if(!aimOnly){
  if(time<hp.ready)return;
  if(stamina+1e-9<weapon.cost/100){battleNotice('Need '+weapon.cost+' stamina','steel');return}
 }
 if(!release){
  if(!drawState){
   drawState={source,start:time};
   canvas.classList.toggle('aiming',mouseAiming());
   sound.effect('drawBow');
  }
  return;
 }
 if(source==='mouse'){
  if(mouseAiming())drawState.start=time;
  else if(drawState)cancelDraw();
  hero.body.rotation.y=yaw+PI;
 }
 changeStamina(-weapon.cost/100);
 sound.swing(true);combatNoise(hero.body.position,5);
 const target=closestTarget();
 diagnostics.record('attack',{weapon:worn.weapon,target:target?.name,stamina});
 hp.ready=time+weapon.delay;hp.swingAt=time;
 looseArrow(target);
}
function playerSwing(){
 const onFootNow=battleFooting()&&!maneuver;
 if(playerStrike&&time>=playerStrike.impact){
  const hit=playerStrike;playerStrike=null;
  if(onFootNow)resolveBlow(hit);
 }
 for(const id of ['sword','axe','spear'])hero.gear[id][0].visible=worn.weapon===id&&onFootNow;
 poseDuelist(onFootNow&&combatMove?.end>time?combatMove:null,guarding(),onFootNow?focusEnemy||opponent:null);
}
function updateCombat(dt){
 const hp=hero.vitals,p=hero.body.position;
 // Only standing in the coals burns the player. The benches are safe.
 if(!resting&&!jumping&&campDistance(p.x,p.z)<1.17&&time>=nextBurn){
  nextBurn=time+.9;
  const lost=damage(hero,16);
  if(hp.current<hp.max)displayMessage('Campfire','−'+lost+' health · Step away from the coals.',1);
 }
 if(drawState){
  if(!items[worn.weapon]?.ranged||aboard||mount||jumping||swimming||resting||keys.has('KeyB'))cancelDraw();
  else hero.body.rotation.y=yaw+PI;
 }
 playerSwing();combatPose();flyArrow(dt);
 for(const n of monsters)updateMonster(n,dt);
 enemySpawner.update(dt);
}
function updateVitals(){
 const v=hero.vitals;
 if($('hpBar').value!==v.current){
  $('hpBar').value=v.current;$('hpText').textContent=v.current+' / '+v.max;
 }
 $('hurt').hidden=time-v.hitAt>.35;
 $('endurance').value=stamina;
 const nearby=closestTarget(),counter=canCounter();
 updateThreats(nearby);
 if(opponent)$('hint').classList.add("fade");
 const strike=$('strike');
 if(drawState)drawState.target=nearby;
 const ranged=items[worn.weapon]?.ranged;
 strike.hidden=!battleFooting()||!nearby&&!counter&&!drawState&&!ranged;
 if(!strike.hidden){
  const mouse=mouseAiming(),key=mouse?'LMB':keyLabel('KeyX');
  if(strike.firstElementChild.textContent!==key)strike.firstElementChild.textContent=key;
  const alternate=$('mouseStrike'),button=ranged?'RMB':'LMB';
  alternate.hidden=!!drawState;
  if(alternate.lastElementChild.textContent!==button)alternate.lastElementChild.textContent=button;
  const label=mouse?'Shoot':drawState?'Release to shoot':ranged?'Hold to aim':counter?'Riposte':keys.has('ShiftLeft')||keys.has('ShiftRight')?'Heavy strike':'Quick strike';
  if(strike.lastElementChild.textContent!==label)strike.lastElementChild.textContent=label;
  strike.disabled=!!maneuver||guarding()&&!counter||time<v.ready-(ranged?0:.22);
  $('hint').classList.add('fade');
 }
 drawCombatHUD();
}
let shot=null;
function removeShot(){
 if(!shot)return;
 shot.model.visible=false;shot=null;
}
function looseArrow(target){
 if(!looseArrow.model){
  const arrow=group(world);
  beam(arrow,tim(oak),[0,0,-.69],[0,0,0],.017,.017,6);
  rod(arrow,metal(0xbcc9da),0,0,.045,.048,.155,.002,6).rotation.x=PI/2;
  for(const k of [-1,1])box(arrow,ivory,0,k*.035,-.61,.017,.058,.14);
  pack(arrow);looseArrow.model=arrow;
 }
 const model=looseArrow.model;
 model.visible=true;shot=arrowPath(target,model.position);shot.model=model;
}
function arrowPath(target,p){
 p.copy(hero.body.position);p.y+=1.38;
 const aim=target?target.body.position.clone():cam.position.clone().addScaledVector(cam.getWorldDirection(V()),22+cam.position.distanceTo(p));
 if(target)aim.y+=target.type==='Cinder spider'?.49:1.16;
 // Solve the vertical launch speed for the flight time to the aimed point.
 const dir=aim.sub(p),distance=max(.01,dir.length());
 dir.divideScalar(distance);
 const speed=21,gravity=9.81;
 dir.y+=gravity*distance/(2*speed*speed);
 return {p,dir,speed,gravity,remaining:reach(items.bow)};
}
// The prediction and the live projectile use the same gravity and collision checks.
function traceArrow(path,dt){
 const {p,dir,gravity,speed}=path;
 let travel=min(path.remaining,dt*speed);
 const walls=solids.filter(o=>abs(o.x-p.x)<o.w+o.d+travel+.2&&abs(o.z-p.z)<o.w+o.d+travel+.2);
 while(travel>.001){
  const step=min(.18,travel),fall=gravity*step/(speed*speed);
  const to=p.clone().addScaledVector(dir,step);
  to.y-=.5*fall*step;
  dir.y-=fall;
  if(!clearStrike(p,to,walls)||to.y<elevation(to.x,to.z)+.05||
   walls.some(o=>o.h<=1.3&&o.base+o.h>=to.y&&within(o,to.x,to.z))){p.copy(to);return true}
  p.copy(to);travel-=step;path.remaining-=step;
  for(const n of combatants){
   if(!availableEnemy(n))continue;
   const q=n.body.position;
   if(hypot(q.x-p.x,q.z-p.z)>(n.type==='Skeleton'?.52:.68)||p.y<q.y||p.y>q.y+(n.type==='Cinder spider'?1.09:2.33))continue;
   return n;
  }
 }
 return path.remaining<.002;
}
function previewArrow(target){
 const point=V();
 traceArrow(arrowPath(target,point),2);
 point.project(cam);
 const sight=$('bowSight');
 sight.removeAttribute('hidden');
 sight.style.left=(50+50*point.x)+'%';
 sight.style.top=(50-50*point.y)+'%';
}
function flyArrow(dt){
 if(!shot)return;
 const hit=traceArrow(shot,dt);
 if(hit){
  if(hit!==true){
   if(hit.monster){
    if(hit.state!=='chasing'){hit.state='chasing';hit.repath=0;hit.vitals.ready=time+.3}
    hit.provoked=true;
   }
   const lost=damage(hit,items.bow.power,shot.dir);
   if(lost){battleNotice('Arrow  ·  '+lost,'steel');duelFlash(hit,'hit')}
  }else if(shot.remaining>.002)sound.effect('arrow',shot.p);
  removeShot();return;
 }
 shot.model.quaternion.setFromUnitVectors(V(0,0,1),shot.dir.clone().normalize());
}
function combatPose(){
 const {parts}=hero.rig,bow=hero.gear.bow[0],block=guarding();
 $('blockState').hidden=!block;
 bow.visible=worn.weapon==='bow'&&battleFooting()&&!maneuver;
 if(block&&bow.visible){
  for(const arm of parts){
   arm.upper.rotation.x=-.83;arm.upper.rotation.z=-arm.s*.19;arm.lower.rotation.x=-1.24;
  }
  bow.rotation.x=2.07;
 }else if(bow.visible){
  const age=time-hero.vitals.swingAt,draw=drawState?smooth(0,.29,time-drawState.start):1-smooth(0,.28,age);
  parts[0].upper.rotation.x=-.71-.8*draw;parts[0].lower.rotation.x=-.43+.37*draw;
  bow.rotation.x=1.14+.43*draw;
  parts[1].upper.rotation.x=-.79+.61*draw;
  parts[1].lower.rotation.x=-.64-1.62*draw;
  hero.rig.chest.rotation.y=.35*draw;
 }
}

// Shared encounter rules. Only AI with an attack participates in the threat
// list. Damage to a resident separately requires an explicit duel rule.
const combatants=[];
let focusEnemy=null,combatMove=null,queuedCut=null,counterEnemy=null;
let mouseBlock=false,guardStart=-100,nextParry=0,lastContact=-100;
function fighting(n){
 return n.monster?n.state==='chasing'&&vulnerable(n):
  !!(n.awareness?.alerted&&n.awareness.rule.power&&!n.awareness.allied&&!n.vitals.downUntil);
}
function availableEnemy(n){
 return n&&n.body.visible&&!n.vitals.downUntil&&vulnerable(n);
}
function battleFooting(){
 return !boarding&&!aboard&&!mount&&!content.vessel?.active&&!worldTools.moving&&!resting&&!swimming&&!jumping;
}
function combatHeading(n){
 const p=hero.body.position,q=n.body.position;
 return atan2(q.x-p.x,q.z-p.z);
}
function clearBattleInput(){
 mouseBlock=false;guardStart=-100;queuedCut=focusEnemy=counterEnemy=null;
}
function resetDuel(){
 clearBattleInput();
 nextParry=0;lastContact=-100;
 combatMove=playerStrike=opponent=null;
 resetDuelist();clearCombatHUD();
}
function guardHeld(){return mouseBlock||keys.has('KeyB')}
function guarding(){
 return guardHeld()&&battleFooting()&&!maneuver&&!playerStrike&&time>=hero.vitals.ready;
}
function raiseGuard(mouse){
 const first=!guardHeld();
 if(mouse)mouseBlock=true;
 else keys.add('KeyB');
 if(!first||!battleFooting())return;
 queuedCut=null;
 if(!mouse)cancelDraw();
 // Setting a second input or holding guard through recovery cannot re-arm a parry.
 guardStart=-100;
 if(!maneuver&&combatMove&&time>=combatMove.cancel&&!playerStrike)hero.vitals.ready=min(time,hero.vitals.ready);
 if(!guarding())return;
 combatMove=null;
 if(time>=nextParry&&!items[worn.weapon]?.ranged){
  guardStart=time;nextParry=time+.43;
 }
}
// The spider needs travel time after the crouch. Warnings and the group
// scheduler use the same estimate, updated as the target moves.
function impactLead(n,delay){
 if(!n.monster)return delay??n.awareness.windup;
 if(!delay&&!n.windup&&!n.leap)return 0;
 const wind=delay??max(0,n.windup-time),range=n.leap||damageTypes[n.vitals.type].leap;
 if(!range)return wind;
 const gap=hero.body.position.distanceTo(n.body.position)-handReach;
 return max(.001,wind+clamp(gap,0,range)/leapSpeed);
}
function canBeginBlow(n,delay){
 // Reserve the contact beat, not the whole windup. A slow blow can be
 // winding up while another foe recovers, but both cannot land together.
 const lead=impactLead(n,delay);
 if(time+lead-lastContact<.54)return false;
 return !combatants.some(other=>{
  if(other===n||!fighting(other))return false;
  const left=impactLead(other);
  return left>0&&abs(left-lead)<.57;
 });
}
function stagger(n,seconds,opening=0){
 const hp=n.vitals;
 hp.stunUntil=max(hp.stunUntil||0,time+seconds);
 hp.ready=max(hp.ready,hp.stunUntil+.12);
 hp.swingAt=-100;
 if(opening)hp.openUntil=time+opening;
 if(n.monster){
  n.windup=n.leap=0;
  if(n.ring)n.ring.visible=false;
 }else{
  n.awareness.windup=0;n.awareness.braced=false;
 }
}
function breakPlayer(seconds){
 const hp=hero.vitals;
 hp.stunUntil=time+seconds;hp.ready=max(hp.ready,hp.stunUntil);
 guardStart=-100;
 queuedCut=combatMove=playerStrike=counterEnemy=null;cancelDraw();
}
function dodgeOpening(enemy){
 if(maneuver?.kind!=='dodge'||!evading()||enemy===hero||!fighting(enemy))return;
 enemy.vitals.openUntil=max(enemy.vitals.openUntil||0,time+.85);
 // Let a well-timed slip return directly to offense once the foot lands.
 hero.vitals.ready=min(hero.vitals.ready,time+maneuver.duration*(1-maneuver.progress));
 battleNotice('Perfect dodge','gold');
}
const parryWindow=.205;
function canFaceBlow(n){return cos(combatHeading(n)-hero.body.rotation.y)>=.42}
function incomingHit(enemy,power,kind='normal',contactAt=time){
 if(worldTools.moving)return;
 lastContact=time;
 // A ground shock passes under a sidestep. Clear the circle or roll.
 if(evading()&&(kind!=='slam'||maneuver.kind==='roll')){
  diagnostics.record('evaded',{enemy:enemy.name,move:maneuver.kind});
  dodgeOpening(enemy);
  return;
 }
 const heavy=kind==='heavy'||kind==='slam';
 if(!heavy&&guarding()&&canFaceBlow(enemy)){
  // Resolve against the telegraphed beat, even if a frame ends after the window.
  const parry=contactAt>=guardStart&&contactAt-guardStart<=parryWindow+1e-8&&stamina>=.06&&!items[worn.weapon]?.ranged;
  if(parry){
   guardStart=-100;hero.vitals.parryAt=time;
   changeStamina(-.06);
   stagger(enemy,.96,1.14);counterEnemy=enemy;
   sound.clash(true,'parry');duelFlash(enemy,'parry');combatNoise(hero.body.position,10);
   diagnostics.record('parry',{enemy:enemy.name});
   battleNotice('Parry  ·  Counter now','gold',.9);
   return;
  }
  if(stamina+1e-8>=.16){
   changeStamina(-.16);
   sound.clash(true);duelFlash(hero,'block');
   diagnostics.record('blocked',{enemy:enemy.name});
   battleNotice('Blocked','steel');
   return;
  }
  changeStamina(-stamina);
  breakPlayer(.65);sound.clash(true,'break');duelFlash(hero,'break');
  battleNotice('Guard broken','danger');
 }else if(heavy){
  breakPlayer(.5);
  battleNotice('Crushing blow','danger');
 }
 const lost=damage(hero,power);
 if(hero.vitals.hitAt===time){
  duelFlash(hero,'hit');
  diagnostics.record('struck',{enemy:enemy.name,kind,lost});
 }
}
function chooseFocus(next=false){
 if(!battleFooting()||maneuver)return;
 if(focusEnemy&&!next){focusEnemy=null;return}
 const p=hero.body.position;
 const candidates=combatants.filter(n=>availableEnemy(n)&&inReach(n,18));
 if(!candidates.length){
  focusEnemy=null;battleNotice('No enemy in sight','steel');return;
 }
 const score=n=>p.distanceTo(n.body.position)+6*(1-cos(combatHeading(n)-yaw-PI));
 // A fixed angular order visits every foe even as the camera turns.
 if(next&&focusEnemy)candidates.sort((a,b)=>combatHeading(b)-combatHeading(a));
 else candidates.sort((a,b)=>score(a)-score(b));
 focusEnemy=candidates[(candidates.indexOf(focusEnemy)+1)%candidates.length];
}
// Use a locked foe when possible, otherwise favour the line of the blade.
// A later change of target never redirects a committed strike.
function selectTarget(range,ranged,angle=hero.body.rotation.y){
 let best=null,score=Infinity;
 for(const n of combatants){
  if(!availableEnemy(n))continue;
  const distance=hero.body.position.distanceTo(n.body.position);
  if(distance>range)continue;
  const dot=cos(combatHeading(n)-angle);
  const minDot=ranged?.89:n===focusEnemy?-1:.28;
  if(dot<minDot)continue;
  if(!clearStrike(hero.body.position,n.body.position))continue;
  if(n===focusEnemy)return n;
  const rank=distance+(1-dot)*(ranged?32:1.55);
  if(rank<score){score=rank;best=n}
 }
 return best;
}
function closestTarget(){
 if(!battleFooting()||maneuver)return null;
 const weapon=weaponStats();
 return selectTarget(reach(weapon),!!weapon.ranged);
}
function canCounter(){
 return counterEnemy&&counterEnemy.vitals.openUntil>time&&availableEnemy(counterEnemy)&&
  inReach(counterEnemy,reach(weaponStats())+.8)&&!items[worn.weapon]?.ranged;
}
function controlDuel(dt){
 if(!battleFooting()){
  focusEnemy=combatMove=queuedCut=playerStrike=counterEnemy=null;
  return;
 }
 if(counterEnemy&&(counterEnemy.vitals.openUntil<=time||!availableEnemy(counterEnemy)))counterEnemy=null;
 if(focusEnemy&&(!availableEnemy(focusEnemy)||!inReach(focusEnemy,20)))focusEnemy=null;
 if(focusEnemy&&!drawState){
  const diff=combatHeading(focusEnemy)-PI-yaw;
  yaw+=atan2(sin(diff),cos(diff))*(1-exp(-8*dt));
 }
 if(queuedCut&&time>=hero.vitals.ready){
  const q=queuedCut;queuedCut=null;
  if(time<q.expires&&q.id===worn.weapon&&!guardHeld())attack('queue',false,q.heavy);
 }
 if(maneuver)return;
 const body=hero.body;
 if(combatMove&&(time>combatMove.end+.35||guarding()))combatMove=null;
 const face=focusEnemy||guarding()&&opponent;
 if(playerStrike)body.rotation.y=playerStrike.angle;
 else if(face&&!drawState&&(focusEnemy||cos(combatHeading(face)-body.rotation.y)>0)){
  const q=face.body.position;
  turn(body,q.x-body.position.x,q.z-body.position.z,dt);
 }
}
function commitBlow(weapon,heavy){
 const body=hero.body,hp=hero.vitals,id=worn.weapon||'fists';
 const riposte=!heavy&&canCounter();
 const kind=riposte?'riposte':heavy?'heavy':'quick';
 const cost=riposte?.08:heavy?max(.15,weapon.cost*.016):weapon.cost/100;
 if(stamina+1e-8<cost){
  battleNotice('Need '+round(cost*100)+' stamina','steel');
  return;
 }
 const step=riposte?.8:heavy?.38:.23;
 const target=riposte?counterEnemy:selectTarget(reach(weapon)+step,false);
 const last=combatMove;
 const chain=last&&last.kind==='quick'&&last.id===id&&last.landed&&last.combo<3&&time<=last.end+.35;
 const combo=kind==='quick'&&chain?last.combo+1:1;
 const wind=riposte?.155:heavy?(id==='axe'?.6:.47):id==='axe'?.24:id==='fists'?.155:.2;
 const delay=riposte?.55:heavy?weapon.delay*1.41:combo===2?weapon.delay*.82:weapon.delay;
 const angle=target?combatHeading(target):body.rotation.y;
 const gap=target?body.position.distanceTo(target.body.position):0;
 const stride=clamp(gap-reach(weapon)*.85,0,step);
 const power=round(weapon.power*(riposte?1.95:heavy?1.68:combo===3?1.42:combo===2?1.1:1));
 if(riposte)counterEnemy=null;
 combatMove={id,kind,combo,start:time,impact:time+wind,end:time+delay,angle,
  target,power,stride,travel:0,range:reach(weapon),cancel:time+wind+(heavy?.28:.12)};
 // A miss still plays a full swing and costs stamina.
 playerStrike=target?combatMove:null;
 body.rotation.y=angle;
 hp.ready=combatMove.end;hp.swingAt=time;
 changeStamina(-cost);
 guardStart=-100;
 sound.swing(false,kind);combatNoise(body.position,heavy?11:7);
 diagnostics.record('attack',{weapon:id,kind,combo,target:target?.name,stamina});
}
function attackStride(){
 const m=playerStrike;
 if(!m||!m.stride)return 0;
 const distance=m.stride*smooth(m.start,m.impact,time);
 const part=distance-m.travel;m.travel=distance;
 return strideBy(sin(m.angle)*part,cos(m.angle)*part);
}
function resolveBlow(m){
 const n=m.target,heavy=m.kind==='heavy',riposte=m.kind==='riposte';
 if(!availableEnemy(n)||m.id!==(worn.weapon||'fists')||!inReach(n,m.range)||
    cos(combatHeading(n)-m.angle)<(m.id==='spear'?.82:.4))return;
 const w=n.awareness,hp=n.vitals;
 const open=hp.openUntil>time;
 const facing=cos(combatHeading(n)+PI-n.body.rotation.y)>.32;
 if(!open&&w&&facing&&!(hp.stunUntil>time)){
  if(w.evadeUntil>time){battleNotice('Evaded','steel');return}
  if(w.braced&&!heavy){
   const deflect=w.parryUntil>time;
   if(deflect)breakPlayer(.39);
   sound.clash(true,deflect?'parry':'block');duelFlash(n,deflect?'parry':'block');
   battleNotice(deflect?'Parried':'Guarded  ·  Use a heavy strike',deflect?'danger':'steel');
   return;
  }
 }
 const shatter=heavy&&facing&&w?.braced;
 const lost=damage(n,round(m.power*(open&&!riposte?1.25:1)));
 if(!lost)return;
 m.landed=true;hp.openUntil=0;
 if(w)combatNoise(hero.body.position,4);
 if(n===counterEnemy)counterEnemy=null;
 if(hp.current&&!damageTypes[hp.type]?.slam&&(heavy||riposte||m.combo===3)){
  stagger(n,shatter?.92:.46,shatter?.99:0);
 }
 const title=shatter?'Guard broken':riposte?'Riposte':heavy?'Heavy':m.combo>1?'Chain ×'+m.combo:open?'Opening':'Hit';
 battleNotice(title+'  ·  '+lost,heavy||riposte||open?'gold':'steel');
 if(shatter)sound.clash(true,'break');
 duelFlash(n,shatter?'break':heavy||riposte?'heavy':'hit');
}

// Separate the selected foe from the most urgent threat. Never move a lock
// just because a second attacker is telegraphing from behind the player.
let imminent=null,noticeUntil=0;
function battleNotice(message,tone,duration=.72){
 const tag=$('combatNotice');
 tag.textContent=message;tag.dataset.tone=tone;tag.hidden=false;
 noticeUntil=time+duration;
}
function clearCombatHUD(){
 imminent=null;noticeUntil=0;
 for(const id of ['combatNotice','targetHealth','attackCue','threatAngle','lockMark','blockState'])$(id).hidden=true;
}
function updateThreats(nearby){
 let danger=Infinity,rank=Infinity,nearest=null;
 imminent=null;
 if(worldTools.moving){opponent=null;return}
 for(const n of combatants){
  if(!fighting(n)||!n.body.visible)continue;
  const left=impactLead(n);
  if(left>0&&left<danger){imminent=n;danger=left}
  if(!n.monster&&!n.awareness.visible)continue;
  const d=hero.body.position.distanceTo(n.body.position);
  const score=d+(n===opponent?-.65:0);
  if(score<rank&&d<22&&clearStrike(hero.body.position,n.body.position)){rank=score;nearest=n}
 }
 opponent=focusEnemy||(nearby&&fighting(nearby)?nearby:null)||nearest||imminent;
}
function drawCombatHUD(){
 const tag=$('combatNotice'),target=$('targetHealth'),mark=$('lockMark');
 const cue=$('attackCue'),angle=$('threatAngle');
 if(time>=noticeUntil&&!tag.hidden)tag.hidden=true;
 target.hidden=!opponent;
 if(opponent){
  const n=opponent,hp=n.vitals,w=n.awareness;
  const state=hp.openUntil>time?'Exposed':hp.stunUntil>time?'Staggered':w?.braced?'Guarding':w?.evadeUntil>time?'Dodging':'';
  const label=(focusEnemy?'◆  ':'')+n.name+'  ·  '+(state||hp.current+' / '+hp.max);
  if(target.firstElementChild.textContent!==label)target.firstElementChild.textContent=label;
  target.lastElementChild.value=hp.current/hp.max;
  target.classList.toggle('warning',!!imminent);
 }
 mark.hidden=true;
 if(focusEnemy&&!drawState){
  const point=focusEnemy.body.position.clone();
  point.y+=focusEnemy.type==='Cinder spider'?1.16:focusEnemy.type==='Frost golem'?3.26:2.32;
  point.project(cam);
  if(point.z<1&&abs(point.x)<.97&&abs(point.y)<.96){
   mark.hidden=false;mark.style.left=(50+50*point.x)+'%';mark.style.top=(50-50*point.y)+'%';
  }
 }
 cue.hidden=angle.hidden=!imminent;
 if(!imminent)return;
 const n=imminent,w=n.awareness,rule=w?.rule||damageTypes[n.vitals.type];
 const heavy=n.heavy||w?.heavy||rule.slam;
 const left=impactLead(n);
 const span=max(.01,time-n.vitals.swingAt+left);
 const front=canFaceBlow(n);
 const parry=!heavy&&front&&left<=parryWindow&&!items[worn.weapon]?.ranged&&!guardHeld()&&time>=nextParry&&stamina>=.06&&time>=hero.vitals.ready&&battleFooting()&&!maneuver;
 const guard=keyLabel('KeyB'),dodge=keyLabel('KeyG');
 const text=heavy?(rule.slam?'Slam  ·  '+keyLabel('KeyT')+'  Roll':'Heavy  ·  '+dodge+'  Dodge'):
  !front?'Flank  ·  '+dodge+'  Dodge':
  parry?guard+'  Parry now':rule.leap?'Lunge  ·  '+dodge+'  Sidestep':
  (w?'Thrust':n.type==='Skeleton'?'Punch':rule.warning)+'  ·  '+guard+'  Guard';
 const label=n===opponent?text:n.name+'  ·  '+text;
 if(cue.firstElementChild.textContent!==label)cue.firstElementChild.textContent=label;
 cue.lastElementChild.style.transform='scaleX('+clamp(1-left/span,0,1)+')';
 const tone=heavy||!front?'danger':parry?'gold':'steel';
 cue.dataset.tone=angle.dataset.tone=tone;
 angle.style.transform='rotate('+(yaw+PI-combatHeading(n))+'rad)';
}

// NPC perception is opt-in per actor type, independent of vulnerability.
// Worlds can listen for detection without granting the observer an attack.
const observers=[];
function registerObserver(n,config=settings.awareness?.[n.vitals.type]){
 if(n.monster||!config?.enabled)return;
 const rule={sight:14,field:105,detect:3,decay:2,forget:5,power:0,speed:3.35,delay:.55,cooldown:1.75,...config};
 // Only residents with a district and walking rig can break their route
 // to fight. Travellers, cart drivers and pets can still be witnesses.
 if(!n.role)rule.power=0;
 rule.duel=rule.duel===true&&rule.power>0;
 rule.cone=cos(rule.field*PI/360);
 if(!n.practice)observers.push(n);
 n.awareness={rule};
 restoreAwareness(n);
}
function restoreAwareness(n,saved){
 const rule=n.awareness.rule,allied=!n.practice&&!!content.awareness?.allied?.(n);
 n.awareness={rule,allied,visible:false,level:0,lost:0,windup:0,lastSeen:null,alerted:false,
  blows:0,heavy:false,braced:false,parryUntil:0,evadeUntil:0};
 if(n.vitals.downUntil>time){
  if(saved)subduedPose(n,0);
  return;
 }
 if(saved&&!allied){
  const {level,lost,windup,lastSeen,alerted}=saved;
  Object.assign(n.awareness,{level,lost,windup,lastSeen,alerted});
  if(rule.duel){
   for(const key of duelFields)if(saved[key]!=null)n.awareness[key]=saved[key];
  }
 }
}
// Keep the attack sequence and the direction of a step across Continue.
// The heading of a committed thrust is already saved with the body.
const duelFields=['blows','heavy','braced','parryUntil','evadeUntil','stepX','stepZ','heard','listenUntil'];
function saveAwareness(w){
 const {level,lost,windup,lastSeen,alerted}=w;
 const saved={level,lost,windup,lastSeen,alerted};
 if(w.rule.duel)for(const key of duelFields)saved[key]=w[key];
 return saved;
}
function standDown(n){
 if(n.awareness.alerted&&n.awareness.rule.power)stopPursuit(n);
 restoreAwareness(n);
}
function resetObservers(){
 for(const n of observers)standDown(n);
 $('awareness').hidden=true;
}
// A segment at eye-to-chest height. Clip to the vertical extent first so a
// bridge railing, low furniture or a wall on a different floor can't hide a player.
function blocksSight(b,p,q,eye,target){
 const base=b.base??0,top=base+b.h;
 if(base>max(eye,target)||top<min(eye,target))return false;
 if(base<=min(eye,target)&&top>=max(eye,target))return segmentHits(b,p.x,p.z,q.x,q.z,0);
 const a=(base-eye)/(target-eye),c=(top-eye)/(target-eye);
 const start=max(0,min(a,c)),end=min(1,max(a,c));
 return segmentHits(b,mix(p.x,q.x,start),mix(p.z,q.z,start),mix(p.x,q.x,end),mix(p.z,q.z,end),0);
}
function seesPlayer(n){
 if(n.sleeping||n.vitals.downUntil||worldTools.moving)return false;
 const p=n.body.position,q=hero.body.position,{rule}=n.awareness;
 if(p.distanceToSquared(q)>rule.sight**2)return false;
 const dx=q.x-p.x,dz=q.z-p.z,d=hypot(dx,dz),a=n.body.rotation.y;
 if(dx*sin(a)+dz*cos(a)<d*rule.cone)return false;
 const eye=p.y+(n.pet?.38:n.seated?1.26:1.58),target=q.y+(mount?2.16:swimming?.46:resting?.86:1.24);
 return clearPerception(p,q,eye,target);
}
function clearPerception(p,q,eye,target){
 const dx=q.x-p.x,dz=q.z-p.z,d=hypot(dx,dz);
 if(abs(target-eye)>1.95+d*.66)return false;
 for(const b of solids){
  if(abs(p.x-b.x)>d+b.w+b.d||abs(p.z-b.z)>d+b.w+b.d)continue;
  if(blocksSight(b,p,q,eye,target))return false;
 }
 for(const door of thresholds)if(door.progress<.75&&blocksSight(door.gate,p,q,eye,target))return false;
 for(const t of nearbyTrunks)if(t.top>min(eye,target)&&segmentHits(walkingBox(t,t.r),p.x,p.z,q.x,q.z,0))return false;
 for(let s=1;s<d;s+=1.2)if(elevation(p.x+dx*s/d,p.z+dz*s/d)>mix(eye,target,s/d))return false;
 return true;
}
// A noise gives a direction, never suspicion, extra search time or a live
// target. Use the same walls, closed doors and terrain as sight, in any arc.
function combatNoise(pos,meters,watch=false){
 if(worldTools.moving)return;
 for(const n of observers){
  const w=n.awareness,p=n.body.position;
  if(!w.rule.duel||w.allied||watch&&w.alerted||n.sleeping||n.seated||n.vitals.downUntil||
   p===pos||p.distanceToSquared(pos)>meters*meters||!clearPerception(p,pos,p.y+1.58,pos.y+1.24))continue;
  w.heard=[pos.x,pos.z];w.listenUntil=time+w.rule.detect+.75;
 }
}
function updateAwareness(dt){
 if(!observers.length)return;
 let alert=false;
 for(const n of observers){
  const w=n.awareness,{rule}=w;
  if(w.allied||n.vitals.downUntil)continue;
  if(w.heard&&time>=w.listenUntil)w.heard=null;
  w.visible=seesPlayer(n);
  if(w.visible){
   w.lost=0;
   w.level=min(1,w.level+dt/rule.detect);
   if(w.level>=1-1e-8){
    const p=hero.body.position;
    w.level=1;
    w.heard=null;
    w.lastSeen??=[0,0];
    w.lastSeen[0]=p.x;w.lastSeen[1]=p.z;
    if(!w.alerted){
     w.alerted=true;
     if(rule.power)sound.effect('alert',n.body.position,n.vitals.type);
     if(rule.duel)combatNoise(n.body.position,10,true);
     diagnostics.record('spotted',{actor:n.name,at:w.lastSeen.slice()});
     content.awareness?.spotted?.(n);
    }
   }
  }else if(w.alerted){
   if(w.heard){w.lastSeen=w.heard;w.heard=null;w.repath=0}
   w.lost+=dt;
   if(w.lost+1e-8>=rule.forget){
    standDown(n);
    continue;
   }
  }else w.level=max(0,w.level-dt/rule.decay);
  alert||=w.alerted;
 }
 if(!alert)content.awareness?.clear?.();
}
function awarenessLabel(w){
 if(w.windup>0)return w.heavy?'Heavy thrust · Dodge':'Attacking';
 if(w.evadeUntil>time)return 'Sidestepping';
 if(w.braced)return w.parryUntil>time?'Parrying':'Guarding';
 if(w.alerted)return w.visible?'Alerted':'Searching';
 return w.visible?'Suspicious':'Losing sight';
}
// Keep the most urgent warning readable when several sight lines cross.
function showAwareness(){
 if(!observers.length)return;
 let top=0,who;
 for(const n of observers){
  const w=n.awareness;
  if(!w.level)continue;
  const priority=w.windup>0?4:w.alerted?(w.visible?3:2):w.level;
  if(priority>top){top=priority;who=n}
 }
 const panel=$('awareness');
 if(!who){if(!panel.hidden)panel.hidden=true;return}
 if(panel.hidden)panel.hidden=false;
 const w=who.awareness;
 const label=who.name+' · '+awarenessLabel(w);
 const text=panel.querySelector('span');
 if(text.textContent!==label)text.textContent=label;
 panel.classList.toggle('danger',w.alerted);
 const bar=panel.lastElementChild,value=w.alerted?max(0,1-w.lost/w.rule.forget):w.level;
 if(bar.value!==value)bar.value=value;
}

// Pursuit temporarily owns the resident's route. Use the same hand-to-tip
// measurement as player attacks, independent of the player's current gear.
function pursuitWeapon(rule){
 const weapon=items[rule.weapon];
 return weapon?.slot==='weapon'&&!weapon.ranged?weapon:null;
}
function beginPursuit(a){
 const s=a.awareness,{base,chest,parts,tool,hammer,sh}=a.rig;
 s.pursuing=true;s.repath=0;
 a.task='pursuit';a.path=[];a.wait=a.stalled=a.resumeDelay=0;
 a.plan=a.chat=a.threat=a.detour=a.verge=a.resume=a.watch=null;
 a.sleeping=a.seated=a.cartBlocked=a.rig.distant=false;
 base.rotation.x=base.position.x=base.position.z=chest.rotation.z=0;
 sh.visible=true;
 if(a.roll)a.roll.visible=false;
 if(hammer)hammer.visible=false;
 // The walking rig keeps its spear upright every frame. Share the configured
 // weapon's meshes, with a separate grip so the arm can aim the tip.
 if(tool)tool.visible=false;
 if(pursuitWeapon(s.rule)){
  const id=s.rule.weapon;
  if(!a.gear[id].length){
   const grip=hero.gear[id][0].clone();
   parts[1].lower.add(grip);a.gear[id].push(grip);
  }
  a.rig.drawn=a.gear[id][0];a.rig.drawn.visible=true;
 }
}
function stopPursuit(a){
 const s=a.awareness;
 if(!s)return;
 s.windup=0;
 if(!s.pursuing&&a.task!=='pursuit')return;
 s.pursuing=false;s.repath=0;
 if(a.rig.drawn){a.rig.drawn.visible=false;a.rig.drawn=null}
 if(a.rig.tool)a.rig.tool.visible=true;
 a.vitals.swingAt=-100;
 // Invalidate the interrupted plan, even if the current shift is unchanged.
 // prepareResident will route from here to today's post on its next tick.
 a.task=a.plan=null;a.started=true;a.path=[];a.wait=a.stops=0;
}
const subduedSeconds=20;
function subdueGuard(a){
 const v=a.vitals;
 v.downUntil=time+subduedSeconds;
 v.stunUntil=v.openUntil=v.ready=0;v.swingAt=-100;
 a.recoil=null;
 standDown(a);
 subduedPose(a,0);
}
function subduedPose(a,dt){
 // Sleeping also suspends talks, lanterns and ambient footsteps. The
 // district position stays fixed, so the guard can walk home on waking.
 a.sleeping=true;
 a.body.visible=a.body.position.distanceToSquared(hero.body.position)<73**2;
 if(!a.body.visible)return;
 const {base,chest,head,parts,tool,sh}=a.rig,left=a.vitals.downUntil-time;
 a.rig.distant=false;
 if(tool)tool.visible=false;
 sh.visible=false;
 a.animate(time,dt,0,0);
 const fallen=smooth(0,.37,subduedSeconds-left)*smooth(0,.7,left);
 base.rotation.x=-PI*.5*fallen;
 base.position.set(0,mix(base.position.y,.204,fallen),0);
 chest.rotation.set(.08*fallen,.13*fallen,0);
 head.rotation.set(.17*fallen,-.45*fallen,0);
 for(const b of parts){
  b.thigh.rotation.set(-.18*fallen,0,b.s*.14*fallen);
  b.shin.rotation.x=.22*fallen;b.foot.rotation.x=.18*fallen;
  b.upper.rotation.set(-.07*fallen,0,b.s*(.16+.2*fallen));
  b.lower.rotation.x=b.s>0?-.22:-.62;
 }
}
function pursuitRoute(a,goal,boxes){
 const p=a.body.position,{area}=a;
 // Stay inside the district navigation grid, including its half-cell border.
 const r=area.r-.5;
 const x=clamp(goal[0],area.x-r,area.x+r),z=clamp(goal[1],area.z-r,area.z+r);
 const grid=streets(area),path=grid.path([p.x,p.z],[x,z]);
 while(path.length&&hypot(path[0][0]-p.x,path[0][1]-p.z)<.001)path.shift();
 if(!path.length)return path;
 const dx=path[0][0]-p.x,dz=path[0][1]-p.z,d=hypot(dx,dz)||.001;
 const u=dx/d,v=dz/d,look=min(d,2.4);
 const blocked=b=>crossing(b,p,p.x+u*look,p.z+v*look);
 if(!boxes.some(blocked)&&!grid.walls.some(blocked))return path;
 // The district grid can clip a rotated corner between cells. Local routes
 // test every segment, and include moving traffic without changing the grid.
 const choices=[[p.x+u*look,p.z+v*look]];
 for(const k of [-1,1])choices.push([p.x+u*look+v*k,p.z+v*look-u*k]);
 return localPath(a,choices,boxes)||path;
}
function pursuitStep(a,goal,dt){
 const s=a.awareness,p=a.body.position,boxes=trafficNear(a);
 if(time>=s.repath||s.routeVisible!==s.visible){
  a.path=pursuitRoute(a,goal,boxes);
  s.repath=time+.24;s.routeVisible=s.visible;
 }
 if(!a.path.length)return 0;
 const [x,z]=a.path[0],dx=x-p.x,dz=z-p.z,d=hypot(dx,dz);
 if(d>.001)turn(a.body,dx,dz,dt);
 const step=min(d,dt*s.rule.speed),k=step/(d||1);
 if(!guardStep(a,dx*k,dz*k,boxes))return 0;
 if(d<=step+.001){a.path.shift();s.repath=0}
 return step;
}
// Pursuit, flanks and defensive steps share the same collision checks.
function guardStep(a,dx,dz,boxes){
 const p=a.body.position,u=p.x+dx,v=p.z+dz;
 const {area}=a;
 if(a.practice&&(max(abs(u),abs(v))>mapLimit||enemySpawner.crowded(a,u,v)))return false;
 if(max(abs(u-area.x),abs(v-area.z))>area.r-.5||!safeStep(p,u,v,area)||
  streets(area).walls.some(b=>crossing(b,p,u,v))||boxes.some(b=>crossing(b,p,u,v))||
  thresholds.some(t=>t.progress<.75&&crossing(t.gate,p,u,v)))return false;
 // A district can have a level walking plane beside stairs or a drop. Only
 // stand where the actual floor supports that plane and the return route.
 const y=content.groundHeight({x:u,y:p.y,z:v});
 if(abs((area.walkHeight||elevation)(u,v)-y)>.08)return false;
 p.set(u,y,v);
 return true;
}
// Do not thrust through a fellow guard in a doorway, even if there's no
// space to pass. In the open, only the rear pursuer needs to move aside.
function guardInLane(a,p,q){
 return (a.practice?enemySpawner.guards:observers).some(other=>{
  if(a===other||!other.awareness.rule.duel||other.vitals.downUntil)return false;
  const b=other.body.position;
  return abs(p.y-b.y)<1.5&&segmentHits(walkingBox(b,.32),p.x,p.z,q.x,q.z,0);
 });
}
function flankStep(a,dx,dz,d,dt){
 if(d<.1||d>4.5)return 0;
 const p=a.body.position,q=hero.body.position;
 const group=a.practice?enemySpawner.guards:observers;
 for(const other of group){
  if(a===other||!other.awareness.rule.duel||!other.awareness.alerted||!other.awareness.visible)continue;
  const b=other.body.position,x=q.x-b.x,z=q.z-b.z,r=hypot(x,z);
  if(r>d||r===d&&group.indexOf(other)>group.indexOf(a)||dx*x+dz*z<.58*d*r||abs(p.y-b.y)>1.5)continue;
  const offset=(dz*x-dx*z)/d,side=offset>=0?1:-1,step=dt*1.94;
  const boxes=trafficNear(a),stride=sign=>guardStep(a,sign*dz*step/d,-sign*dx*step/d,boxes);
  // When lined up in a narrow arch, either shoulder can be blocked.
  // Once committed to a flank, do not oscillate against the jamb.
  if(stride(side)||abs(offset)<.25&&stride(-side)){
   a.path=[];a.awareness.repath=0;
   return step;
  }
 }
 return 0;
}
// Defend on a rhythm after the thrust. No knowledge of player input,
// current attack or intended target. A blocked step grants no evasion.
function guardDefense(a,dx,dz,d,dt){
 const s=a.awareness,left=a.vitals.ready-time;
 if(s.blows%2&&left<=.7&&left>.14){
  s.braced=true;s.parryUntil=a.vitals.ready-.54;
 }else if(s.blows%4===2&&left<=.7&&left>.45&&d>.1){
  if(!s.evadeUntil){
   const side=(a.practice?enemySpawner.guards:observers).indexOf(a)%2?-1:1;
   s.stepX=side*dz/d;s.stepZ=-side*dx/d;
   s.evadeUntil=a.vitals.ready-.45;
  }
  const step=min(dt,left-.45)*3.6;
  if(s.evadeUntil>time&&guardStep(a,step*s.stepX,step*s.stepZ,trafficNear(a)))return step;
  s.evadeUntil=time;
 }
 return 0;
}
function thrustDelay(rule,heavy){return rule.delay*(heavy?1.6:1)}
function pursuitPose(a){
 const {base,parts,chest,drawn}=a.rig,arm=parts[1],s=a.awareness,v=a.vitals;
 const delay=thrustDelay(s.rule,s.heavy),phase=time-v.swingAt-delay,release=min(.16,delay*.4);
 const prep=smooth(-delay,-release,phase)*(1-smooth(-release,0,phase));
 const strike=smooth(-release,0,phase)*(1-smooth(.03,s.heavy?.54:.34,phase));
 const draw=s.heavy?prep:0,brace=s.braced?1:0,step=s.evadeUntil>time?1:0;
 const flinch=v.stunUntil>time?.72:.42*(1-smooth(0,.27,time-v.hitAt));
 chest.rotation.y+=.21*prep+.23*draw-.17*strike-.31*brace;
 chest.rotation.x+=.12*strike-.16*draw+.19*step-.34*flinch;
 chest.rotation.z+=.24*flinch;
 if(step){
  const side=s.stepX*cos(a.body.rotation.y)-s.stepZ*sin(a.body.rotation.y);
  const shift=sin(PI*clamp((s.evadeUntil-time)/.25,0,1));
  chest.rotation.z-=.21*side*shift;
  for(const leg of parts){
   const lead=side*leg.s>0;
   placeBoot(leg,base.position.y-.109-(lead?.11:.044)*shift,.09*leg.s,
    leg.s*(lead?.27:.16)*shift,0,shift);
  }
 }
 arm.upper.rotation.x=-.44+.56*prep+.49*draw-1.23*strike-.39*brace+.52*flinch;
 arm.lower.rotation.x=-1.05-.57*prep-.54*draw+.99*strike-.23*brace;
 arm.upper.rotation.z=.12-.09*strike+.25*draw-.24*brace+.39*flinch;
 if(drawn){
  const pitch=.48+(s.rule.weapon==='spear'?.57:-.69)*prep+1.09*strike-.68*draw+.65*flinch;
  drawn.rotation.set(pitch-arm.upper.rotation.x-arm.lower.rotation.x-chest.rotation.x,0,brace*.94);
 }
}
function pursueIntruder(a,dt){
 const s=a.awareness,{rule,visible,lastSeen}=s,p=a.body.position,v=a.vitals;
 if(!s.pursuing)beginPursuit(a);
 a.body.visible=true;
 const player=hero.body.position,dx=player.x-p.x,dz=player.z-p.z,d=hypot(dx,dz);
 const contact=visible&&inReach(a,reach(pursuitWeapon(rule)))&&(!rule.duel||!guardInLane(a,p,player));
 const facing=cone=>dx*sin(a.body.rotation.y)+dz*cos(a.body.rotation.y)>=cone*d;
 const stunned=v.stunUntil>time,open=v.openUntil>time;
 let moved=0,hit=false;
 s.braced=false;s.parryUntil=0;
 if(stunned||open||!visible)s.evadeUntil=0;
 if(s.windup&&(!visible||stunned)){
  s.windup=0;v.swingAt=-100;
  if(rule.duel)v.openUntil=max(v.openUntil||0,time+.38);
 }else if(s.windup){
  // Commit to the direction shown by the windup. A sidestep, step back
  // or closed door before contact can still make the attack miss.
  const contactAt=time-dt+s.windup;
  s.windup=s.windup>dt+1e-8?s.windup-dt:0;
  if(!s.windup){
   sound.effect('strike',p,v.type);
   if(contact&&facing(rule.duel?(s.heavy?.95:.92):.62))hit=contactAt;
   if(rule.duel){
    v.openUntil=time+(s.heavy?.94:.48);
    if(!hit)dodgeOpening(a);
    if(!a.practice)combatNoise(p,s.heavy?10:7,true);
   }
  }
 }else if(!stunned&&!open){
  if(contact||s.evadeUntil>time){
   a.path=[];s.repath=0;
   turn(a.body,dx,dz,dt);
   if(rule.duel)moved=guardDefense(a,dx,dz,d,dt);
   if(rule.duel&&!moved&&!s.braced)moved=flankStep(a,dx,dz,d,dt);
   if(contact&&!moved&&time+1e-8>=v.ready&&facing(.98)){
    const heavy=rule.duel&&s.blows%4===3,delay=thrustDelay(rule,heavy);
    if(canBeginBlow(a,delay)){
     s.heavy=heavy;s.blows++;s.windup=delay;s.evadeUntil=0;
     v.swingAt=time;v.ready=time+rule.cooldown+(heavy?.72:0);
     sound.effect('windup',p,heavy?'heavy':'normal');
    }
   }
  }else if(lastSeen){
   if(rule.duel&&visible)moved=flankStep(a,dx,dz,d,dt);
   if(moved)turn(a.body,dx,dz,dt);
   else moved=pursuitStep(a,lastSeen,dt);
  }
 }
 a.animate(time,dt,moved,dt?moved/dt:0);
 pursuitPose(a);
 if(hit)incomingHit(a,s.heavy?round(rule.power*1.6):rule.power,s.heavy?'heavy':'normal',hit);
}

// Coordinates are in metres. The listener stays at the traveller's ears even
// when the follow camera backs into a wall. Only its orientation follows the view.
function acousticBarriers(){
 const cells=new Map(),cell=x=>floor(x/16),key=(i,j)=>i*65536+j;
 let indexed=0,doors=0,houses=0,pass=0;
 function addBox(b,door){
  const dx=abs(b.w*b.c)+abs(b.d*b.s),dz=abs(b.w*b.s)+abs(b.d*b.c);
  const rec={b,door,last:0};
  for(let i=cell(b.x-dx);i<=cell(b.x+dx);i++)for(let j=cell(b.z-dz);j<=cell(b.z+dz);j++){
   const k=key(i,j);
   if(!cells.has(k))cells.set(k,[]);
   cells.get(k).push(rec);
  }
 }
 // Clip the whole ray against a rotated box, including its vertical span.
 // The small endpoint allowance leaves sources on a wall audible on that side.
 function crosses(b,p,q){
  const x=p.x-b.x,z=p.z-b.z,dx=q.x-p.x,dz=q.z-p.z,dy=q.y-p.y||1e-9;
  const u=x*b.c-z*b.s,v=x*b.s+z*b.c,du=dx*b.c-dz*b.s||1e-9,dv=dx*b.s+dz*b.c||1e-9;
  const l=(-b.w-u)/du,r=(b.w-u)/du,f=(-b.d-v)/dv,k=(b.d-v)/dv;
  const lo=(max(b.base,b.minFeet??-Infinity)-p.y)/dy,hi=(min(b.base+b.h,b.maxFeet??Infinity)-p.y)/dy;
  return max(.012,min(l,r),min(f,k),min(lo,hi))<min(.988,max(l,r),max(f,k),max(lo,hi));
 }
 return (p,q)=>{
  // Solids and hinges are registered as sites are built. Never scan a
  // kilometre of town walls when a sound only crosses one room.
  while(indexed<solids.length){
   const b=solids[indexed++];if(b.h>=1.38)addBox(b);
  }
  // Match the broad timber slab beside the stairs. Sound can still travel
  // through the opening, and no collision shapes are added to the world.
  while(houses<dwellings.length){
   const r=dwellings[houses++],offset=(r.edge-r.w)/2;
   for(const y of r.heights.slice(1))addBox({
    x:r.x+offset*r.c,z:r.z-offset*r.s,c:r.c,s:r.s,
    base:r.base+y-.17,w:(r.w+r.edge)/2,d:r.d,h:.17
   });
  }
  while(doors<thresholds.length){const d=thresholds[doors++];addBox(d.gate,d)}
  pass++;
  const dx=q.x-p.x,dz=q.z-p.z,steps=max(1,Math.ceil(max(abs(dx),abs(dz))/12));
  let amount=0;
  for(let n=0;n<steps;n++){
   const x=p.x+n*dx/steps,z=p.z+n*dz/steps;
   for(let i=cell(min(x,x+dx/steps));i<=cell(max(x,x+dx/steps));i++)
    for(let j=cell(min(z,z+dz/steps));j<=cell(max(z,z+dz/steps));j++){
     const list=cells.get(key(i,j));if(!list)continue;
     for(const rec of list){
      if(rec.last===pass)continue;
      rec.last=pass;
      if(rec.door&&rec.door.gate===q.gate)continue;
      const weight=rec.door?1-smooth(.03,.78,rec.door.progress):1;
      if(weight&&crosses(rec.b,p,q)){
       amount+=weight;
       if(amount>=2)return 2;
      }
     }
    }
  }
  return amount;
 }
}

function createSpatialAudio(ac,channels,noiseBuffer,bank){
 const ears=V(),rotation=new T.Quaternion(),ray=V(),obstruction=acousticBarriers();
 const slots=[],loops=new Map(),samples=new Map();
 let frame=0,now=0,dropped=0,culled=0;
 // Decode each small embedded clip once. A missing decoder or a slow first
 // decode leaves the procedural sound in place. No file:// requests.
 for(const [name,clips] of Object.entries(bank)){
  const set={buffers:[],previous:-1};samples.set(name,set);
  for(const clip of clips){
   const bytes=Uint8Array.from(atob(clip),c=>c.charCodeAt(0));
   ac.decodeAudioData(bytes.buffer).then(b=>set.buffers.push(b)).catch(()=>{});
  }
 }
 // A single stereo room return serves all voices. Early reflections carry
 // the rhythm of a step. An independent diffuse tail spreads out behind it.
 const send=ac.createGain(),early=ac.createDelay(.3),echo=ac.createGain(),room=ac.createConvolver();
 const ir=ac.createBuffer(2,round(1.86*ac.sampleRate),ac.sampleRate);
 for(let c=0;c<2;c++){
  const data=ir.getChannelData(c);
  let dark=0;
  for(let i=0;i<data.length;i++){
   const t=i/ac.sampleRate;
   dark=.71*dark+.29*(2*Math.random()-1);
   data[i]=dark*smooth(.018,.056,t)*exp(-3.9*t);
  }
 }
 room.buffer=ir;
 send.gain.value=echo.gain.value=0;
 early.delayTime.value=.146;
 for(const id of ['steps','actors','gear','combat','cat','chimes','ambience','fire'])channels[id].connect(send);
 send.connect(room);room.connect(channels.master);
 send.connect(early);early.connect(echo);echo.connect(channels.master);
 const ramp=(param,value,time=.045)=>param.setTargetAtTime(value,now,time);
 function roomLevel(wet){
  ramp(send.gain,.83*wet,.24);ramp(echo.gain,.34*wet,.24);
 }
 function slot(channel,pos,loop){
  // Global sounds bypass HRTF. Keep reusable routes for both kinds, with a
  // dedicated budget for wind/water so crowds cannot evict the landscape.
  let s=slots.find(v=>v.end<=now&&v.loop===loop&&!!v.pan===!!pos);
  if(!s){
   const same=slots.filter(v=>v.loop===loop&&!!v.pan===!!pos).length;
   if(same>=(loop?7:pos?16:10)){dropped++;return null}
   const input=ac.createGain(),output=ac.createGain(),pan=pos?ac.createPanner():null;
   const filter=ac.createBiquadFilter();filter.type='lowpass';filter.Q.value=-.5;
   input.connect(filter);
   if(pan){
    pan.panningModel='HRTF';pan.rolloffFactor=0;
    filter.connect(pan);pan.connect(output);
   }else filter.connect(output);
   s={input,output,filter,pan,loop,sources:[]};slots.push(s);
  }else{
   s.output.disconnect();s.sources.length=0;
  }
  s.output.connect(channels[channel]);s.channel=channel;
  s.end=Infinity;s.retired=false;s.fresh=true;s.gain=0;s.occlusion=0;
  return s;
 }
 function position(s,pos,radius,volume){
  s.pos=pos;s.radius=radius;s.volume=volume;
  let gain=volume,loss=0;
  if(pos){
   const origin=pos.y==null?{x:pos.x,y:ears.y,z:pos.z}:pos;
   ray.subVectors(origin,ears);
   const d=ray.length();
   gain*=1-smooth(radius*.08,radius,d);
   if(gain>0&&d>.45)loss=obstruction(ears,origin);
   gain*=pow(.37,loss);
   ray.applyQuaternion(rotation);
   // Web Audio looks along -Z. Work in camera space so listener roll and
   // elevation also work during the intro and free flight.
   const a=s.pan;
   if(d<.05)ray.set(0,0,-.05);
   const move=(param,x)=>s.fresh?param.setValueAtTime(x,now):ramp(param,x,.029);
   if(a.positionX){move(a.positionX,ray.x);move(a.positionY,ray.y);move(a.positionZ,ray.z)}
   else a.setPosition(ray.x,ray.y,ray.z);
  }
  const freq=min(18000,ac.sampleRate*.48)*pow(.052,min(loss,1))*pow(.5,max(0,loss-1));
  if(s.fresh){
   s.filter.frequency.setValueAtTime(freq,now);
   s.output.gain.setValueAtTime(s.loop?0:gain,now);
  }else ramp(s.filter.frequency,freq);
  if(s.loop||!s.fresh)ramp(s.output.gain,gain,s.loop?.135:.04);
  s.gain=gain;s.occlusion=loss;s.fresh=false;
 }
 function audible(pos,radius){
  if(!pos)return true;
  if(hypot(pos.x-ears.x,(pos.y??ears.y)-ears.y,pos.z-ears.z)<radius)return true;
  culled++;return false;
 }
 function loop(key,channel,pos,radius,volume,filterType,freq,rate=1,label=key){
  if(volume<.00005||!audible(pos,radius))return;
  let s=loops.get(key);
  if(!s){
   s=slot(channel,pos,true);if(!s)return;
   const n=ac.createBufferSource(),f=ac.createBiquadFilter();
   n.buffer=noiseBuffer;n.loop=true;f.type=filterType;
   f.frequency.value=freq;n.playbackRate.value=rate;
   n.connect(f);f.connect(s.input);n.start(now,Math.random()*2.9);
   s.sources.push(n);s.band=f;s.source=n;
   loops.set(key,s);
  }
  s.frame=frame;s.label=label;
  ramp(s.band.frequency,freq,.17);ramp(s.source.playbackRate,rate,.17);
  position(s,pos,radius,volume);
 }
 function retire(s){
  // Stop future scheduled partials as well as sounds currently playing.
  if(s.retired)return;
  s.retired=true;
  ramp(s.output.gain,0,.026);
  for(const n of s.sources)n.stop(now+.16);
  s.end=now+.19;s.pos=null;
 }
 function begin(p,place,eye){
  frame++;now=ac.currentTime;
  ears.copy(p);if(!eye)ears.y+=1.46;
  rotation.copy(cam.quaternion).invert();
  roomLevel(place.reverb);
  for(const s of slots)if(!s.loop&&s.pos&&s.end>now)position(s,s.pos,s.radius,s.volume);
 }
 function finish(){
  for(const [key,s] of loops)if(s.frame!==frame){retire(s);loops.delete(key)}
 }
 function quiet(all=false){
  now=ac.currentTime;
  for(const s of slots)if(s.end>now&&(all||s.loop||s.pos))retire(s);
  loops.clear();roomLevel(0);
 }
 function voice(channel,pos,radius,volume,duration,label=channel){
  now=ac.currentTime;
  if(!volume||!audible(pos,radius))return null;
  const s=slot(channel,pos,false);if(!s)return null;
  s.label=label;position(s,pos,radius,volume);s.end=now+duration+.055;
  const start=now;
  function play(n,at,len,level,filter,offset=0,hold=0){
   const env=ac.createGain(),end=at+len;
   if(filter){n.connect(filter);filter.connect(env)}else n.connect(env);
   env.connect(s.input);
   env.gain.setValueAtTime(.000001,at);
   const clip=n.buffer&&n.buffer!==noiseBuffer;
   if(clip){
    env.gain.linearRampToValueAtTime(level,at+.001);
    env.gain.setValueAtTime(level,max(at+.001,end-.015));
    env.gain.linearRampToValueAtTime(0,end);
   }else{
    const attack=min(len*.16,n.buffer?.006:.022);
    env.gain.linearRampToValueAtTime(level,at+attack);
    if(hold>0)env.gain.setValueAtTime(level,at+max(attack,len*hold));
    env.gain.exponentialRampToValueAtTime(max(.000001,level*.0004),end);
   }
   if(n.buffer)n.start(at,offset);else n.start(at);
   n.stop(end+.008);s.sources.push(n);s.end=max(s.end,end+.05);
  }
  return {
   tone(delay,hz,endHz,length,level,type='sine',hold=0){
    const o=ac.createOscillator(),t=start+delay;
    o.type=type;o.frequency.setValueAtTime(hz,t);
    o.frequency.exponentialRampToValueAtTime(max(1,endHz),t+length*.85);
    play(o,t,length,level,null,0,hold);
   },
   noise(delay,hz,length,level,type='bandpass',hold=0){
    const n=ac.createBufferSource(),f=ac.createBiquadFilter();
    n.buffer=noiseBuffer;n.loop=true;f.type=type;f.frequency.value=hz;
    play(n,start+delay,length,level,f,Math.random()*2.9,hold);
   },
   sample(name,delay,level,rate=1){
    const set=samples.get(name),size=set?.buffers.length;
    if(!size)return false;
    const i=size===1?0:(set.previous+1+floor(Math.random()*(size-1)))%size;
    const n=ac.createBufferSource();set.previous=i;
    n.buffer=set.buffers[i];n.playbackRate.value=rate;
    play(n,start+delay,n.buffer.duration/rate,level);
    return true;
   }
  };
 }
 // Give custom voices like the cat's formant filters the same routing and lifetime.
 function outlet(channel,pos,radius,length,source){
  now=ac.currentTime;
  if(!audible(pos,radius))return null;
  const s=slot(channel,pos,false);if(!s)return null;
  s.label='Meow';position(s,pos,radius,1);s.sources.push(source);s.end=now+length+.06;return s.input;
 }
 // Copy only scalar data. Pausing freezes positions rather than keeping live
 // references to travellers, hinges or nodes in a bug report.
 function inspect(){
  const time=ac.currentTime,active=[];
  for(const s of slots){
   if(s.retired||s.end<=time)continue;
   const p=s.pos,position=p&&{x:p.x,y:p.y??ears.y,z:p.z};
   active.push({channel:s.channel,label:s.label,loop:s.loop,position,radius:s.radius,
    distance:p?ears.distanceTo(position):0,gain:s.gain,loss:s.occlusion});
  }
  return {active,capacity:40,allocated:slots.length,dropped,culled,
   clips:[...samples.values()].reduce((a,s)=>a+s.buffers.length,0)};
 }
 return {voice,loop,begin,finish,quiet,outlet,inspect};
}

// Match the finishes used by the building kits. A diffuse wash carries the
// smaller drops. Larger drops excite the covering at a few points overhead.
const rainRoofs={
 reeds:  {label:'Rain on thatch',  wash:670, level:.034,tap:1340,ring:0,   decay:.082},
 shakes: {label:'Rain on shingles',wash:940, level:.039,tap:2030,ring:418, decay:.103},
 pantile:{label:'Rain on tile',    wash:1640,level:.032,tap:3640,ring:1190,decay:.107},
 slate:  {label:'Rain on slate',   wash:2140,level:.026,tap:4750,ring:2020,decay:.061},
 canvas: {label:'Rain on canvas',  wash:520, level:.058,tap:1850,ring:163, decay:.153}
};
function roofDrops(voice,roof,start,count){
 for(let i=0;i<count;i++){
  const at=start+.09*i+.069*Math.random(),pitch=.84+.33*Math.random(),power=.5+.85*Math.random();
  voice.noise(at,roof.tap*pitch,roof.decay*.7,power,'bandpass',.12);
  if(roof.ring){
   const hz=roof.ring*pitch;
   voice.tone(at,hz,hz*.87,roof.decay,.22*power);
  }
 }
}
function previewRoofRain(audio,material){
 const roof=rainRoofs[material];
 if(!roof)return;
 const v=audio.voice('rain',null,0,roof.level,1.6,roof.label);
 if(!v)return;
 v.noise(0,roof.wash,1.6,1,'bandpass',.78);
 roofDrops(v,roof,0,15);
}

// stormFront delivers the strike after its flight time. Keep the attack,
// return strokes and softer rolling echoes on the same directional route.
function playThunder(audio,strike,preview=false){
 const {distance}=strike,near=1-smooth(160,1130,distance);
 const shelter=preview?0:soundPlace(worldTools.viewpoint).shelter;
 const v=audio.voice('rain',preview?null:strike,2050,(.59+.41*near)*(1-.45*shelter),4.8,'Thunder');
 if(!v)return;
 const delay=.13+.22*(1-near)+.06*sin(distance);
 if(near>.1){
  v.noise(0,530+1640*near,.19,.25*near,'bandpass',.05);
  v.noise(.035,350+190*near,.62,.49*near);
  v.noise(delay,750,.31,.21*near);
 }
 v.noise(0,146+98*near,1.75,.72,'lowpass',.13);
 v.tone(.02,67+11*near,33,1.7,.054,'sine',.09);
 v.noise(delay*2,121,2.4,.51,'bandpass',.18);
 v.noise(.86+delay,92,3.55,.44,'lowpass',.2);
 v.tone(1+delay,48,29,2.9,.021,'sine',.1);
}

const updateWeatherAudio=(()=>{
 let nextDrop=0;
 function rainOnRoof(audio,p,place,t){
  const roof=rainRoofs[place.roof],rain=climate.rain;
  if(!roof||rain<=.01)return;
  // The wash loses brightness through upper storeys. The spatial mixer
  // also checks the actual floor slabs between each tap and the listener.
  const clear=1-smooth(3.6,11,place.ceiling-p.y);
  const level=roof.level*rain*(.38+.62*clear)*(1+.18*climate.storm);
  audio.loop('roof','rain',null,0,level,'bandpass',roof.wash*(.55+.45*clear),.91,roof.label);
  if(t<nextDrop)return;
  nextDrop=t+(.31+.37*Math.random())/max(.18,rain);
  const a=TAU*Math.random(),r=.68+1.55*Math.random();
  const spot={x:p.x+r*sin(a),y:place.ceiling,z:p.z+r*cos(a)};
  const v=audio.voice('rain',spot,14,level*1.35,.49,roof.label);
  if(v)roofDrops(v,roof,0,climate.storm>.5?4:3);
 }
 function wind(audio,p,place,t){
  const {zone,shelter,canopy}=place,gust=gustStrength.value;
  // Wind follows altitude above the world datum, even far from a channel.
  const high=smooth(7,42,p.y-waterLevel);
  const leaves=canopy*(1-smooth(5,14,p.y-elevation(p.x,p.z)));
  const open=zone==='bridge'?1:1-.63*leaves;
  const exposure=open*(1-.88*shelter);
  const level=(.041+.029*gust+.054*high)*exposure;
  audio.loop('wind','wind',null,0,level,'lowpass',mix(412+245*open+210*high,222,shelter),.79+.065*gust,'Wind');
  const gale=max(high,zone==='bridge'?.78:0,climate.storm*.68)*exposure;
  if(gale>.05){
   audio.loop('gale','wind',null,0,.033*gale*gust,'bandpass',338+90*gust+67*sin(t*.53),.72,'Gusts');
  }
  if(zone==='forest'||zone==='meadow'||zone==='graveyard'){
   audio.loop('canopy','ambience',null,0,.027*leaves*gust*(.74+.26*sin(t*1.14)),'bandpass',1740+220*sin(t*.71),.76,'Leaves');
  }
 }
 function waterfall(audio,p,t){
  const {fallsX:x,fallsZ:z}=content.terrain;
  if(x==null||z==null)return;
  // The low roar carries across the valley. Resolve the falling sheet and
  // finally the bright spray at water level on the walk down to the pool.
  const d=hypot(x-p.x,z-p.z);
  if(d>=155)return;
  const close=1-smooth(12,132,d),surface=waterAt(x,z);
  audio.loop('falls','water',{x,y:surface+3,z},155,.156,'lowpass',246+326*close,.67,'Distant falls');
  if(d<58)audio.loop('cascade','water',{x,y:surface+2,z},58,.095,'bandpass',916+88*sin(t*.78),1.08,'Waterfall');
  if(d<23)audio.loop('spray','water',{x,y:surface+.2,z},23,.052,'bandpass',3270+230*sin(t*1.32),1.23,'Spray');
 }
 return function(audio,p,place,t){
  wind(audio,p,place,t);
  if(climate.rain>0){
   const level=climate.rain*(.062+.017*climate.storm)*(1-.84*place.shelter);
   audio.loop('rain','rain',null,0,level,'bandpass',mix(3520,540,place.shelter),1.11,'Rain');
   rainOnRoof(audio,p,place,t);
  }
  waterfall(audio,p,t);
 };
})();

// Sample the same metre-scale footprints, paths, snow line and wetness as
// the renderer and movement code. This also runs for nearby actors' feet.
const hearths=campOrigin?[{x:campOrigin.x,y:.64,z:campOrigin.z,radius:12,power:1,key:'campfire'}]:[];
function registerHearth(parent,x,y,z,radius=8,power=1){
 const p=parent.localToWorld(V(x,y,z));
 hearths.push({x:p.x,y:p.y,z:p.z,radius,power,key:'hearth'+hearths.length});
}
function soundPlace(p){
 const {x,z}=p,land=content.terrain,y=p.y??elevation(x,z);
 const cover=content.places.shelterAt(p),camp=campDistance(x,z)<21;
 const site=content.places.sites.find(s=>abs(x-s.x)<s.r&&abs(z-s.z)<s.r&&(x-s.x)**2+(z-s.z)**2<s.r*s.r);
 const bank=land.shoreline(x,z),canopy=land.forestCover(x,z);
 const trail=camp?land.pathMask(x-campOrigin.x,z-campOrigin.z)<.55:
  min(land.roadDistance(x,z),land.footpath(x,z))<1.88;
 const damp=wetness.value>.34||climate.rain>.48||bank<1;
 let zone=camp?'camp':site?.type|| (y>max(25,biome.trees-.5)?'mountain':canopy>.4?'forest':'meadow');
 let shelter=0,reverb=.035,roof='',ceiling;
 let surface=y<waterAt(x,z)?'water':trail?(zone==='city'?'stone':damp?'mud':'dirt'):
  y>biome.snow+4?'snow':bank<.75?'mud':'grass';
 if(cover?.site?.chambers||site?.chambers&&cover){
  zone='cave';surface='stone';shelter=1;reverb=.94;
 }else if(site?.keep||cover?.keep){
  const keep=(cover?.keep||site.keep),[u,v]=keep.estateLocal(x,z);
  if(cover||keep.inSpire(p)||abs(u)<2.6&&v>5||abs(v-13)<1.55&&abs(u)<22)surface='stone';
  if(cover){
   zone='castle';shelter=.96;reverb=.81;roof='slate';
   ceiling=cover.y+(keep.inSpire(p)?24:abs(u)<9?12:7);
  }
 }else if(cover&&cover.name){
  zone=cover.kind==='inn'||content.inns.has(cover.name)?'inn':cover.kind==='church'?'church':'house';
  surface=zone==='church'?'stone':'wood';
  shelter=.94;roof=cover.roof||'';reverb=zone==='church'?.71:zone==='inn'?.32:.22;
  // Weather comes in through open doors. Upstairs, the floor cuts it off.
  const gate=thresholds.find(d=>abs(d.gate.x-x)<3&&abs(d.gate.z-z)<3&&within(d.gate,x,z,2.4));
  if(gate&&y<gate.gate.base+3)shelter-=.5*gate.progress*(1-smooth(.2,2.6,hypot(x-gate.gate.x,z-gate.gate.z)));
 }else if(camp){
  const floor=campFloors.find(b=>within(b,x-campOrigin.x,z-campOrigin.z));
  if(floor){surface='wood';shelter=.66;reverb=.075;roof=floor.roof}
 }
 const fires=hearths.filter(f=>abs(f.x-x)<f.radius&&abs(f.z-z)<f.radius&&
  (f.x-x)**2+(f.z-z)**2+(f.y-y)**2<f.radius**2);
 const place={zone,surface,shelter,reverb,site,cover,bank,canopy,fires,roof,ceiling};
 content.acoustics?.(p,place);
 if(ladderFloor(x,z,y)!=null)place.surface='wood';
 // Free cameras can fly above the same footprints. A room only colours the
 // mix up to its roof, including the uppermost storey in a stepped house.
 if(place.shelter){
  const base=cover?.base??elevation(x,z);
  const height=cover?.h??({castle:24,cave:5.4,camp:3.5,church:6})[place.zone]??
   (localRoom(p)?.heights.at(-1)??0)+3.6;
  place.ceiling??=base+height;
  if(y>place.ceiling){
   Object.assign(place,{zone:'sky',cover:null,shelter:0,reverb:.02,feast:null,roof:'',ceiling:undefined});
  }
 }
 return place;
}

// Position the moving shoreline source toward the water, even on bends
// and lakes. In the water use the river centre or the local patch of lake.
function nearestWater(p,bank){
 const {shoreline,riverX}=content.terrain,{x,z}=p;
 if(bank<=0){
  const center=riverX(z),u=abs(x-center)<10?center:x;
  return {x:u,y:waterAt(u,z),z};
 }
 const u=shoreline(x-.5,z)-shoreline(x+.5,z),v=shoreline(x,z-.5)-shoreline(x,z+.5);
 const scale=(bank+1.4)/max(.2,hypot(u,v));
 const X=x+u*scale,Z=z+v*scale;
 return {x:X,y:waterAt(X,Z),z:Z};
}

// Separate schedules for foreground and distant sounds. Never use the
// gameplay random stream, even on a silent or culled cue.
const updateSoundscape=(()=>{
 const next=new Map(),sample=(a,b)=>a+(b-a)*Math.random();
 function due(key,t,a,b){
  if(!next.has(key))next.set(key,t+sample(.1,a*.55));
  if(t<next.get(key))return false;
  next.set(key,t+sample(a,b));return true;
 }
 function nearby(p,r,y=1){
  const a=sample(0,TAU);
  return {x:p.x+r*sin(a),y:p.y+y,z:p.z+r*cos(a)};
 }
 function flock(audio,p,place,t){
  const {zone,shelter}=place,{day,dusk,rain}=climate;
  if(shelter>.6||zone==='mountain'||zone==='bridge'||zone==='castle')return;
  const graves=zone==='graveyard';
  if(due('wildlife',t,3.8,11-3*dusk)){
   const source=nearby(p,sample(6,14),graves?3:6),strength=(1-shelter)*(1-.88*rain);
   if(graves){
    // Double caw with an uneven, noisy lower register.
    const bird=audio.voice('birds',source,26,.016*strength,1.3,'Crow');
    if(!bird)return;
    const pitch=sample(485,594);
    for(const i of [0,.49]){
     bird.noise(i,1100,.29,.88,'bandpass',.44);
     bird.tone(i,pitch,pitch*.68,.32,.54,'sawtooth',.52);
     bird.tone(i,pitch*2.08,pitch*1.35,.24,.31);
    }
   }else if(day<.35){
    const insects=audio.voice('insects',source,25,.006*strength,1.4,'Crickets');
    if(!insects)return;
    const hz=sample(3550,4320);
    for(let i=0;i<6;i++)insects.tone(i*.14,hz,1.06*hz,.078,1);
   }else{
    const bird=audio.voice('birds',source,25,.018*strength,1.4,'Songbird');
    if(!bird)return;
    const f=sample(1700,3200);
    bird.tone(0,f*.86,f*1.14,.29,1,'sine',.28);bird.tone(.18,f*1.05,f*.83,.23,.64);
    for(let i=0;i<3;i++)bird.tone(.51+i*.12,f*1.18,f*.86,.167,.52);
   }
  }
  if(zone==='forest'&&due('branch',t,7,18)){
   const tree=audio.voice('ambience',nearby(p,sample(4,9),4),21,.043,2.1,'Creaking branch');
   if(tree&&!tree.sample('creak',0,.72,sample(.5,.8))){
    tree.noise(0,621,.73,.85);
    tree.tone(.03,196,139,.56,.27,'triangle');tree.tone(.29,278,215,.48,.12);
   }
  }
 }
 function stone(audio,p,place,t){
  const {zone,shelter}=place;
  if(zone==='cave'&&due('drop',t,1.3,4.4)){
   const v=audio.voice('ambience',nearby(p,sample(1,5),.2),11,.044,.82,'Cave drip');
   if(!v)return;
   const f=sample(385,849);
   v.noise(0,2180,.09,.38);v.tone(.009,f,f*2.46,.133,.76);
   v.tone(.13,f*1.6,f*1.92,.17,.19);
  }
  if((zone==='cave'||zone==='mountain')&&due('scree',t,10,26)){
   const v=audio.voice('ambience',nearby(p,sample(4,10),2),19,.10,1.65,'Loose stones');
   v?.noise(0,148,1.4,.84);
   for(const at of [.17,.39,.5,.74])v?.noise(at,sample(590,1250),.18,sample(.13,.5));
  }
  if(zone==='castle'&&shelter>.5&&due('iron',t,6,16)){
   const v=audio.voice('ambience',nearby(p,4,3.8),17,.024,1.79,'Clanking iron');
   if(!v)return;
   for(const d of [0,.094,.36,.55]){
    v.noise(d,1790,.11,.73);v.tone(d,sample(1110,1190),1036,.51,.28);
    v.tone(d,2421,2386,.37,.11);
   }
  }
 }
 function neighbours(audio,p,place,t){
  const {zone,cover,herd}=place;
  if(herd?.length&&due('herd',t,10,24)){
   const cow=herd[floor(sample(0,herd.length))].position;
   const v=audio.voice('ambience',{x:cow.x,y:cow.y+1.4,z:cow.z},32,.044,2.3,'Cattle');
   if(v)for(const [n,g] of [[1,1],[2,.45],[3,.22],[5,.13]]){
    v.tone(0,99*n,154*n,.68,g,'triangle',.38);
    v.tone(.26,154*n,102*n,1.88,g,'triangle',.57);
   }
  }
  const tavern=zone==='inn'||place.feast;
  if(!tavern&&!['village','hamlet','town','city','camp','farm'].includes(zone))return;
  if(climate.hour<7||!tavern&&climate.hour>=21)return;
  if(due('voices',t,3.4,8)){
   // Murmurs follow people actually present in a busy street or common room.
   const people=npcs.filter(n=>!n.pet&&!n.monster&&!n.sleeping&&n.body.visible&&n.body.position.distanceToSquared(p)<14**2);
   if(people.length>(tavern?0:1)){
    const q=people[floor(sample(0,people.length))].body.position;
    const v=audio.voice('ambience',{x:q.x,y:q.y+1.57,z:q.z},18,.018,1.64,'Conversation');
    const f=sample(106,202);
    if(v)for(const d of [0,.16,.37,.86,1.08]){
     const hz=f*sample(.86,1.12);
     v.tone(d,hz,hz*sample(.78,1.19),.25,.36,'triangle',.38);
     v.noise(d,3.5*hz,.24,.94,'bandpass',.39);v.noise(d,8*hz,.16,.4,'bandpass',.32);
    }
   }
  }
  if(!tavern)return;
  const table=place.feast||(cover?.name?{x:cover.x-1.6*cover.c,y:elevation(cover.x,cover.z)+1,z:cover.z+1.6*cover.s}:p);
  if(due('cups',t,3.8,8.3)){
   const v=audio.voice('ambience',table,12,.06,1.2,'Clinking cups');
   if(v&&!v.sample('glass',0,.75,sample(.85,1.08))){
    v.tone(0,1968,1956,.54,.35);v.tone(.12,2581,2577,.7,.21);
   }
  }
 }

 return function(audio,p,place,t,intro){
  const {zone,bank,fires}=place;
  updateWeatherAudio(audio,p,place,t);
  if(zone==='cave'){
   audio.loop('cavern','ambience',null,0,.066+.024*sin(t*.72),'bandpass',115+15*sin(t*.58),.68,'Cave air');
  }
  if(bank<35){
   const water=nearestWater(p,bank);
   audio.loop('bank','water',water,35,.036+.009*climate.rain+.004*sin(t*1.81),'bandpass',1050+120*sin(t*.9),1,'Shoreline');
  }
  // One campfire, a hearth or the two nearest braziers. Keys stay attached
  // to the flames so that crossing between baskets never swaps the stereo.
  if(fires.length){
   const distance=f=>(f.x-p.x)**2+(f.z-p.z)**2;
   fires.sort((a,b)=>distance(a)-distance(b));
   for(const f of fires.slice(0,2)){
    audio.loop(f.key,'fire',f,f.radius,f.power*(.043+.014*sin(t*9)),'bandpass',890,.93,'Fire');
   }
   if(due('log',t,.24,1.15)){
    const f=fires[fires.length>1&&Math.random()<.3?1:0];
    audio.voice('fire',f,f.radius,f.power*sample(.05,.13),.24,'Crackling log')?.noise(0,sample(840,3010),.15,1);
   }
  }
  if(intro)return;
  content.ambient?.(audio,p,place,t);
  flock(audio,p,place,t);
  stone(audio,p,place,t);
  neighbours(audio,p,place,t);
 };
})();

// All timing and variation here is local to the mixer. Actor sound state
// stays out of saves, the animation rigs and the deterministic world seed.
function createFoley(audio){
 const varied=(v,spread=.08)=>v*(1+(Math.random()*2-1)*spread);
 const state=new WeakMap();
 let stride=.47,nextBreath=0;
 function foot(pos,surface,volume,guard=false){
  const v=audio.voice(pos?'actors':'steps',pos,13,volume,.4,(guard?'Guard':'Step')+' · '+surface);
  if(!v)return;
  const rate=varied(1);
  if(!v.sample(surface,0,pos?.19:.25,rate)){
   // A quiet synthetic contact also covers the first few frames of decoding.
   const hz=({grass:1600,dirt:730,mud:420,stone:2150,wood:880,snow:2850,water:1240})[surface]||730;
   v.noise(0,hz*rate,.17,.13);
   v.tone(0,(surface==='wood'?160:106)*rate,53,.13,.035);
  }
  if(guard)v.tone(.05,1470*rate,1280*rate,.114,.009);
 }
 function hoof(pos,surface,volume,fast){
  const v=audio.voice(pos?'actors':'steps',pos,19,volume,.36,'Hooves · '+surface);
  if(!v)return;
  const hard=surface==='stone'||surface==='wood';
  const hz=varied(hard?295:184);
  for(const d of [0,fast?.054:.091]){
   v.tone(d,hz,81,.104,hard?.068:.044);
   v.noise(d,hard?1430:530,.085,.141);
  }
  v.sample(surface,0,.097,1.08);
 }
 function rustle(v,at,level){
  if(!v.sample('cloth',at,level,varied(1)))v.noise(at,1840,.23,level);
 }
 function step(dist,dt){
  if(dist==null){foot(null,'stone',1);return}
  // Use the animation stride on foot. Hooves land in diagonal pairs and
  // swim strokes have their own cadence. Teleporting never enters this path.
  const speed=dist/dt,run=clamp((speed-2.57)/2.34,0,1);
  const length=mount?mount.motion.length*.5:swimming?1.5:.795+.36*run;
  stride+=min(dist,dt*(mount?12.4:6))/length;
  if(stride<1)return;
  stride%=1;
  if(jumping||resting||worldTools.moving)return;
  const surface=swimming?'water':soundPlace(hero.body.position).surface;
  if(mount){hoof(null,surface,1,speed>8);return}
  foot(null,surface,.85+.25*run);
  if(swimming)return;
  const v=audio.voice('gear',null,0,1,.38,'Clothing');
  if(!v)return;
  rustle(v,.035,.029+.012*run);
  const metal=Number(!!worn.legs)+Number(!!worn.arms)+Number(!!worn.head)+2*Number(worn.chest==='plate');
  if(metal&&Math.random()<.22+metal*.12){
   const f=varied(1620,.23);
   v.noise(.045,f,.074,.022+.006*metal);
   v.tone(.079,f,f*.95,.086,.002+.001*metal);
  }
 }
 function swing(bow,kind){
  const heavy=kind==='heavy',fast=kind==='riposte';
  const v=audio.voice('combat',null,0,1,heavy?.65:.36,bow?'Bow release':heavy?'Heavy cut':fast?'Riposte':'Swing');
  if(!v)return;
  const hz=bow?2050:({axe:380,spear:570,sword:850})[worn.weapon]||490;
  if(heavy){
   v.noise(0,290,.18,.094);v.noise(.26,hz*.57,.32,.21);v.noise(.37,hz*1.48,.21,.17);
   return;
  }
  v.noise(0,varied(fast?hz*1.74:hz),bow?.105:.21,.128);
  if(bow)v.tone(0,390,162,.15,.043);
  else v.noise(.052,hz*.57,.17,.084);
 }
 function impact(type,pos){
  const v=audio.voice('combat',pos,29,1,.47,type+' hit');
  if(!v)return;
  const stone=type==='Frost golem',bone=type==='Skeleton';
  v.noise(0,varied(stone?410:bone?1680:890),.18,.28);
  v.tone(0,stone?116:185,48,.21,.115);
  if(stone||bone)v.tone(.025,stone?780:540,stone?620:270,.13,.057);
  else v.noise(.043,2390,.21,.12);
 }
 function clash(blocked,kind){
  const v=audio.voice('combat',null,0,1,.64,kind==='parry'?'Parry':kind==='break'?'Guard break':blocked?'Block':'Hit');
  if(!v)return;
  v.noise(0,740,.17,.12);
  v.tone(0,172,78,.15,.059);
  if(kind==='parry'){
   v.noise(.01,4300,.084,.19);
   for(const [hz,g] of [[1520,.052],[2240,.029],[3130,.017]])v.tone(.014,hz*1.02,hz,.6,g);
  }else if(kind==='break'){
   v.noise(.022,440,.34,.26);v.tone(.025,162,52,.35,.08);v.noise(.104,1390,.18,.16);
  }else if(blocked){
   v.tone(.01,1240,1210,.42,.036);
   v.tone(.026,2130,2120,.31,.015);
  }
 }
 function monster(name,pos,type){
  const alert=name==='alert',attack=name==='strike';
  const v=audio.voice('combat',pos,alert?28:18,name==='stalk'?.52:1,attack||alert?.85:.32,type+' · '+name);
  if(!v)return;
  if(type==='Guard'){
   if(alert){
    // A clipped two-note watch call, spatialised at the alarmed sentry.
    for(const [at,hz] of [[0,312],[.19,416]])v.tone(at,hz*.97,hz,.32,.073,'triangle');
   }else if(attack){
    v.noise(0,670,.23,.17);
    v.tone(.012,680,284,.16,.03);
   }
  }else if(type==='Frost golem'){
   // An ice fissure at alert, then heavy ground tremors as it approaches.
   v.noise(0,alert?890:180,attack?.78:.39,.22);
   v.tone(0,alert?148:87,37,attack?.78:.45,attack?.132:.082);
   if(alert)v.tone(.1,570,384,.69,.031);
  }else if(type==='Cinder spider'){
   for(const at of [0,.054,.106])v.noise(at,varied(3250),.067,.084);
   if(alert||attack)v.noise(0,attack?1800:3100,attack?.36:.75,.115);
  }else{
   for(const at of [0,.04,.113]){
    v.tone(at,varied(612,.3),273,.064,.043);
    v.noise(at,1820,.062,.105);
   }
   if(alert)v.tone(.06,186,96,.49,.038,'triangle');
   if(attack)v.noise(0,530,.27,.15);
  }
 }
 function effect(name,pos,detail,after){
  if(name==='windup'){
   const heavy=detail==='heavy',v=audio.voice('combat',pos,16,.85,.58,heavy?'Heavy windup':'Windup');
   if(!v)return;
   v.noise(0,heavy?360:detail==='leap'?3020:1480,heavy?.48:.23,.095);
   if(heavy)v.tone(.02,70,165,.49,.065,'triangle');
   else v.tone(.018,372,656,.16,.026);
   return;
  }
  if(name==='alert'||name==='strike'||name==='stalk')return monster(name,pos,detail);
  const actor=['horse','wagon','smith','hoe','dishes','paper'].includes(name);
  const channel=actor?'actors':name==='door'||name==='chest'?'chimes':name==='drawBow'||name==='arrow'?'combat':'gear';
  const v=audio.voice(channel,pos,name==='arrow'?28:15,1,.46,name);
  if(!v)return;
  switch(name){
   case 'horse':
    for(const at of [0,.098,.165])v.noise(at,varied(385),.17,.094);
    v.noise(.14,705,.69,.117);
    v.tone(.05,varied(127),71,.42,.032,'triangle');
    break;
   case 'wagon':
    if(!v.sample('creak',0,.088,varied(1)))v.tone(0,340,170,.34,.018);
    v.noise(.07,280,.32,.115);
    break;
   case 'smith':
   case 'mine':
    v.noise(0,1530,.15,.088);
    v.tone(0,971,957,.52,.028);
    v.tone(.007,1930,1925,.34,.013);
    break;
   case 'hoe':
    v.noise(0,460,.27,.12);
    v.sample('dirt',0,.08,.92);
    break;
   case 'dishes':
    if(!v.sample('glass',0,.114,varied(.91)))v.tone(0,1480,1480,.21,.021);
    v.tone(.18,1844,1842,.33,.014);
    break;
   case 'paper':rustle(v,0,.057);break;
   case 'door':
   case 'chest':{
    const open=detail,door=name==='door',rate=varied(door?.91:1.28);
    if(!v.sample(door&&open?'door':'creak',0,door?.19:.134,rate))v.tone(0,open?143:218,open?218:143,.32,.028,'triangle');
    const at=open?0:.32;
    if(!(door&&open)&&!v.sample('latch',at,.107,rate))v.noise(at,1630,.096,.073);
    if(!open)v.tone(at,door?122:187,56,.19,.068);
    break;
   }
   case 'weapon':
    // Stow the old weapon first. Wooden shafts and bows use a leather sling.
    if(detail){
     v.noise(0,detail==='sword'?1820:780,.18,.072);
     v.tone(.091,detail==='sword'?568:263,138,.092,.028);
     v.sample('latch',.078,.071,detail==='sword'?1:.71);
    }
    if(after){
     const at=detail?.14:0;
     if(after==='sword'){
      if(!v.sample('draw',at,.158,1))v.noise(at,1890,.35,.095);
      v.tone(at+.094,1230,1255,.36,.011);
     }else if(!v.sample('leather',at,.138,1))rustle(v,at,.121);
    }
    break;
   case 'drawBow':
    if(!v.sample('creak',0,.085,1.2))v.noise(0,820,.35,.08);
    break;
   case 'arrow':v.noise(0,715,.11,.14);v.tone(0,275,108,.14,.064);break;
   case 'coins':
    if(!v.sample('coins',0,.145,1))for(const d of [0,.09,.13])v.tone(d,varied(1770,.18),1640,.21,.019);
    break;
   case 'drink':
    v.sample('glass',0,.093,.88);
    for(const d of [0,.147,.289])v.tone(d,173,357,.115,.045);
    break;
   case 'rung':
    if(!v.sample('wood',0,.116,varied(.84)))v.tone(0,232,114,.107,.04);
    rustle(v,.018,.042);break;
   case 'roll':
   case 'land':
    if(name==='roll')rustle(v,0,.127);
    foot(null,soundPlace(hero.body.position).surface,.91);break;
   case 'pack':
    if(!v.sample('leather',0,.168,varied(1)))rustle(v,0,.16);
    break;
   case 'pickup':
    rustle(v,0,.118);
    v.tone(.071,312,167,.082,.022);
    break;
  }
 }
 // Only moving bodies accumulate a stride. A fresh snapshot after a pause,
 // teleport, visibility change or respawn never plays the missed footsteps.
 function motion(actor,q,t,length){
  let a=state.get(actor);
  if(!a||t-a.t>.5){
   a={x:q.x,z:q.z,t,stride:0,next:t+varied(2,.7)};
   state.set(actor,a);
  }
  const d=hypot(q.x-a.x,q.z-a.z);
  a.x=q.x;a.z=q.z;a.t=t;
  a.moving=d>.018&&d<1.6;
  if(a.moving)a.stride+=d/length;
  a.contact=a.stride>=1;
  if(a.contact)a.stride%=1;
  return a;
 }
 function work(n,q,a,t){
  if(t<a.next||n.detour||n.verge)return;
  if(n.task==='meal'||n.task==='supper')effect('dishes',q);
  else if(n.state!=='home')return;
  else if(n.task==='work'||n.task==='serving'){
   // Time tool contacts near the low point of the visible arm stroke.
   if(n.job==='Smith'){
    if(sin((time+(n.slot||0)*1.77)*4.4)<.93)return;
    effect('smith',q);
   }else if(n.role==='farmer'){
    if(sin(time*3.1)<.93)return;
    effect('hoe',q);
   }else if(n.job==='Innkeeper')effect('dishes',q);
   else if(n.role==='shopkeeper')effect('paper',q);
   else return;
  }else return;
  a.next=t+varied(n.job==='Smith'?2.86:n.role==='farmer'?4.05:8,.24);
 }
 function carriage(w,t){
  const team=w.draft.model.position;
  const a=motion(w,team,t,w.draft.motion.length*.5);
  if(a.contact)hoof(team,soundPlace(team).surface,.68,abs(w.speed)>6);
  if(a.moving&&t>=a.next){
   effect('wagon',w.cart.position);a.next=t+varied(1.48,.2);
  }
 }
 function update(p,place,t){
  if(!worldTools.moving&&t>=nextBreath&&stamina<.27&&!aboard&&!mount&&!swimming&&!resting){
   nextBreath=t+varied(winded?1.13:1.75);
   const v=audio.voice('gear',null,0,1,.95,'Breathing');
   v?.noise(0,875,.353,.054);v?.noise(.365,520,.52,.082);
  }
  if(coach?.root.visible&&coach.cart.position.distanceToSquared(p)<19*19)carriage(coach,t);
  let steps=0;
  for(const n of npcs){
   const q=n.body.position;
   if(!n.body.visible||n.sleeping||n.pet||n.vitals?.downUntil||q.distanceToSquared(p)>19*19)continue;
   if(n.carriage){carriage(n.carriage,t);continue}
   const a=motion(n,q,t,n.type==='Cinder spider'?.64:n.type==='Frost golem'?1.1:.795);
   if(a.contact){
    if(n.monster)effect('stalk',q,n.vitals.type);
    else if(steps<3&&q.distanceToSquared(p)<13*13){
     foot(q,soundPlace(q).surface,.58,n.role==='guard');steps++;
    }
   }else if(!n.monster&&!a.moving)work(n,q,a,t);
  }
  for(const h of horses){
   if(h.callOnly&&!h.parked&&mount!==h)continue;
   const q=h.model.parent===world?h.model.position:h.model.getWorldPosition(V());
   if(q.distanceToSquared(p)>15*15)continue;
   const a=motion(h,q,t,h.motion.length*.5);
   if((h.stepAside||boarding?.horse===h&&boarding.stall&&!boarding.transfer)&&a.contact)hoof(q,soundPlace(q).surface,.72,false);
   if(t>=a.next){
    effect('horse',{x:q.x,y:q.y+1.9,z:q.z});
    a.next=t+varied(h===mount&&a.moving?5:13,.38);
   }
  }
 }
 return {update,step,effect,impact,swing,clash,previewStep:surface=>foot(null,surface,1)};
}

// A score belongs to the mixer, never to the simulation or a save. Everything
// runs off the audio clock, including notes between the mixer's 10 Hz ticks.
function createMusic(ac,outputGain){
 const styles={
  pastoral:{tonic:50,scale:[0,2,4,5,7,9,11],pluck:'harp',lead:'flute',pace:1},
  frontier:{tonic:52,scale:[0,1,4,5,7,8,10],pluck:'lute',lead:'flute',pace:.95},
  gothic:{tonic:45,scale:[0,2,3,5,7,8,10],pluck:'bell',lead:'viol',pace:1.08}
 };
 const style=Object.hasOwn(styles,settings.music)?settings.music:Object.keys(styles)[(settings.seed>>>0)%3];
 const world=styles[style];
 let state=(settings.seed^0x75b3a17d)||1;
 function variation(){
  state^=state<<13;state^=state>>>17;state^=state<<5;
  return (state>>>0)/4294967296;
 }

 // Original melodies. Each digit is one scale degree (1 = upper tonic,
 // 0 = leading note, a = tenth). A dash ties the note, a dot is a rest.
 // Each bar has a signed bass offset from the lower tonic in scale steps.
 function song(pulse,rest,bass,melody){
  return {pulse:pulse*world.pace,rest,bass,lines:melody.split(' ')};
 }
 const journeys={
  pastoral:song(.493,27,[0,-3,-2,3,1,-2,3,-3, 0,2,3,-2,1,-3,3,0],
   '5--32- 2--.3- 6--53- 4----- .2-465 3--21- 2-1... ...... .3-56- 7-5-3- 4--.1- 3--5.. .2-43- 2--0-- 1-24-- 3-21--'),
  frontier:song(.389,25,[0,1,0,-1,-2,3,1,0, 3,-1,1,0,-2,-1,1,0],
   '5--4321- 2--.4-2- 3----... ...4-20- 1--.6--5 4-3-41-- 2----.12 1------- .46-8--- 7--4-.2- 6---4-21 3---5-.. ...6531- 0---2-4- 2--1-32- 1-------'),
  gothic:song(.508,31,[0,-2,-4,-3,0,2,-2,-3, -4,0,-2,2,-4,-2,-3,0],
   '5---6-5- 3----... .1--4--- 2------- ....3-2- 3---5-7- 6--.3--- 2---.... .4-5-68- 5----.3- 1---0-1- 3---.... .1-4-53- 3--.1--- 2---0--- 1-------')
 };
 const scores={
  exploration:journeys[style],
  settlement:song(.355,19,[0,3,0,-3,-2,3,1,-3, 0,-2,3,0,1,-3,3,0],
   '3-5.3- 4--1-- .23-5- 2---.. 6-536- 4--.1- 2-43-- 2--... 5--.78 6--35- 4-31-- .35... 2-46-- 5--2-0 1--4-2 1-----'),
  tavern:song(.262,10,[0,3,0,-3,0,3,-3,0, 3,0,1,-3,-2,3,-3,0],
   '1-3353 4-61-4 5-3210 2--5-- 3-5.78 6-4431 2-3020 1--... 6-8864 5-3353 4-2264 5--.35 6-5368 6-4143 2-3020 1-----'),
  castle:song(.487,23,[0,-3,-2,3,0,-4,-3,0, 2,-2,3,0,-4,-2,-3,0],
   '1---5--- 7--5-2-- 3---6--- 4-----.. 5--.8-7- 6---4--- 5-4-2--- 1------- 3----5-7 8------- 6---4--- 5---3-2- 1---4-6- 8---6--- 5---2--- 1-------'),
  graveyard:song(.585,34,[0,0,-2,-2,-4,0,-3,0, -2,2,-4,0,-2,-4,-3,0],
   '5----.6- 5---.... ....3-1- 1------- .4---3-2 3---.... ..2---0- 1------- 3--.6--- 5----... 4-3-1--- ........ .1-3---- 4---6--- 5---2--- 1-------'),
  cave:song(.653,37,[0,0,1,0,-4,-2,-3,0, 0,-2,-4,-3,1,1,0,0],
   '1------- .....5-. ..2---.. ........ 4----... ...3---- .2-0---- ........ 5---.... ...6--.. ....1--- 2----... .....4-. 2---.... .1------ ........'),
  combat:song(.232,0,[0,0,-2,-3,0,-4,-3,0, -2,-4,0,0,-2,-4,-3,0],
   '1--.15-- ....3-2- 3--.6--- 5--.2--- .1-3-.5- 4--.6--. 5-4-2--0 1---.... 6--.3--- 4--.1--- 5---3-21 ..3-.5-- 6--.8--6 4--.6--- 5-4-2--- 1-------')
 };

 // Strike models are rendered once, lazily. Each mode has its own pitch
 // ratio, amplitude and decay time. The higher modes die out first.
 const strikes={
  harp:[330,3.8,[[1,.64,.69],[2.001,.23,.49],[3.005,.13,.36],[4.01,.07,.19],[6.02,.04,.12]]],
  lute:[220,2.1,[[1,.58,.35],[1.006,.17,.22],[2.001,.28,.21],[3.01,.15,.13],[5.01,.12,.08],[7.04,.07,.04]]],
  bell:[330,5,[[.5,.16,.9],[1,.55,.88],[2.003,.24,.62],[2.405,.08,.28],[3.017,.1,.42],[4.171,.04,.23]]],
  drum:[88,.75,[[1,.72,.127],[1.49,.31,.077],[2.08,.24,.052],[3.04,.18,.033],[5.33,.11,.015]]]
 };
 const buffers={};
 function strike(name){
  if(buffers[name])return buffers[name];
  const [hz,length,modes]=strikes[name],rate=24000;
  const buffer=ac.createBuffer(1,length*rate,rate),data=buffer.getChannelData(0);
  for(const [ratio,volume,decay] of modes){
   const angle=2*Math.PI*hz*ratio/rate,damp=Math.exp(-1/(rate*decay));
   const a=2*damp*Math.cos(angle),b=damp*damp;
   let x=0,y=-volume*Math.sin(angle);
   for(let i=0;i<data.length;i++){
    data[i]+=x;
    const next=a*x-b*y;y=x;x=next;
   }
  }
  // Fingertip or beater contact.
  for(let i=0;i<800;i++)data[i]+=(variation()-.5)*(name==='drum'?.32:.07)*Math.exp(-i/180);
  return buffers[name]=buffer;
 }
 // Harmonic colour, attack, vibrato depth and seat in the ensemble.
 const instruments={
  viol:[[0,1,.45,.32,.27,.11,.14,.08,.04,.02,.012],.27,8,-.25],
  flute:[[0,1,.14,.12,.027,.014],.086,11,.16],
  horn:[[0,1,.55,.24,.12,.06,.02],.14,4,-.14],
  organ:[[0,1,.36,.19,.075,.025,.02],.36,0,.24]
 };
 const waves={},seats={harp:-.36,lute:.29,bell:.38,drum:0};
 for(const [name,[harmonics,,,pan]] of Object.entries(instruments)){
  waves[name]=ac.createPeriodicWave(new Float32Array(harmonics.length),new Float32Array(harmonics));
  seats[name]=pan;
 }

 // One dark, diffuse stereo return for the whole ensemble. Keep the score
 // on its own slider, independent of the listener's spatial effects.
 let room,wet;
 const sounding=new Set();
 function hall(){
  if(room)return;
  room=ac.createConvolver();wet=ac.createGain();wet.gain.value=.29;
  const impulse=ac.createBuffer(2,Math.floor(ac.sampleRate*2.15),ac.sampleRate);
  for(let side=0;side<2;side++){
   const data=impulse.getChannelData(side);
   let air=0;
   for(let i=0;i<data.length;i++){
    const t=i/ac.sampleRate;
    air=.8*air+.2*(variation()-.5);
    data[i]=air*Math.min(1,Math.max(0,(t-.024)*32))*Math.exp(-3.3*t);
   }
  }
  room.buffer=impulse;room.connect(wet);wet.connect(outputGain);
 }
 function group(theme,start,fade){
  hall();wet.gain.setTargetAtTime(.29,start,.11);
  const gain=ac.createGain();
  gain.gain.setValueAtTime(fade?.12:1,start);
  if(fade)gain.gain.linearRampToValueAtTime(1,start+fade);
  gain.connect(outputGain);gain.connect(room);
  const minor=['combat','graveyard','cave'].includes(theme)&&style==='pastoral';
  return {theme,gain,scale:minor?styles.gothic.scale:world.scale,pans:{},voices:new Set(),end:Infinity};
 }
 function release(cue,fade){
  if(!cue)return;
  const t=ac.currentTime,param=cue.gain.gain;
  const level=param.value;
  param.cancelScheduledValues(t);param.setValueAtTime(level,t);
  param.setTargetAtTime(0,t,fade/5);
  for(const {sources,at,end} of cue.voices){
   if(at>t||end>t+fade)for(const source of sources)source.stop(at>t?t:t+fade);
  }
 }
 function note(cue,name,degree,at,duration,level){
  at+=variation()*.017;
  if(at>=cue.end)return;
  const midi=world.tonic+12*Math.floor(degree/7)+cue.scale[(degree%7+7)%7];
  const hz=440*2**((midi-69)/12),levelNode=ac.createGain(),env=levelNode.gain;
  const end=Math.min(at+duration,cue.end),len=end-at;
  const pan=seats[name];
  if(!cue.pans[name]){
   const seat=cue.pans[name]=ac.createStereoPanner();
   seat.pan.value=pan;seat.connect(cue.gain);
  }
  levelNode.connect(cue.pans[name]);
  level*=.91+.14*variation();
  if(cue.theme==='combat')level*=1.14;
  env.setValueAtTime(0,at);
  let source,layer;
  if(strikes[name]){
   source=ac.createBufferSource();source.buffer=strike(name);
   source.playbackRate.value=hz/strikes[name][0]*(.998+.004*variation());
   env.linearRampToValueAtTime(level,at+Math.min(.004,len*.12));
   env.setValueAtTime(level,end-Math.min(.56,len*.42));
  }else{
   const [,attack,vibrato]=instruments[name];
   source=ac.createOscillator();source.setPeriodicWave(waves[name]);source.frequency.value=hz;
   const rate=4.5+variation(),drift=variation()*6-3;
   const curve=Float32Array.from({length:Math.ceil(len*32)+1},(_,i)=>{
    const t=i/32;
    return drift+vibrato*(Math.sin(t*rate*2*Math.PI)*Math.min(1,t*1.6)-1.4*Math.exp(-t*23));
   });
   source.detune.setValueCurveAtTime(curve,at,len);
   // A second bow drifts behind long string tones. A narrow, quiet band
   // of air around the flute's third harmonic moves with its register.
   if(name==='viol'&&len>.8){
    layer=ac.createOscillator();layer.setPeriodicWave(waves.viol);
    layer.frequency.value=hz;layer.detune.value=drift+4+variation()*3;
    const blend=ac.createGain();blend.gain.value=.29;
    layer.connect(blend);blend.connect(levelNode);
   }else if(name==='flute'){
    if(!buffers.breath){
     buffers.breath=ac.createBuffer(1,24000,24000);
     const data=buffers.breath.getChannelData(0);
     for(let i=0;i<data.length;i++)data[i]=.14*(variation()-.5);
    }
    layer=ac.createBufferSource();layer.buffer=buffers.breath;layer.loop=true;
    layer.playbackRate.value=.9+.2*variation();
    const air=ac.createBiquadFilter();air.type='bandpass';air.frequency.value=hz*3;
    layer.connect(air);air.connect(levelNode);
   }
   env.linearRampToValueAtTime(level,at+Math.min(attack,len*.24));
   env.linearRampToValueAtTime(level*.76,at+len*.53);
   env.linearRampToValueAtTime(level*.86,end-Math.min(.46,len*.35));
  }
  env.linearRampToValueAtTime(0,end);
  source.connect(levelNode);
  const voice={sources:layer?[source,layer]:[source],at,end};
  cue.voices.add(voice);sounding.add(cue);
  source.onended=()=>{
   cue.voices.delete(voice);
   if(!cue.voices.size)sounding.delete(cue);
  };
  for(const part of voice.sources){part.start(at);part.stop(end)}
 }

 function bar(cue,index,at){
  const {theme,verse}=cue,part=scores[theme],i=index%16,line=part.lines[i];
  const slow=theme!=='combat'&&theme!=='tavern';
  const step=part.pulse*(slow?1+.017*Math.sin(index*1.4):1),length=step*line.length;
  // The flattened second of the frontier mode makes V diminished. Answer
  // with the chord one step below the tonic in that mode.
  let root=part.bass[i];
  if(style==='frontier'&&root===-3)root=-1;
  cue.root=root;
  const alt=(Math.floor(index/4)+verse)%2,ending=i===15;
  function play(name,beat,degree,seconds,level){
   note(cue,name,degree,at+step*beat,seconds,level);
  }
  let lead=world.lead,level=.039;
  if(theme==='exploration'){
   // An open bass and a broken answer, with air between the phrases.
   play('viol',0,root,length+.35,.046);
   if(i%4!==3)play(style==='gothic'?'organ':'viol',.35,root+4,length,.022);
   play(world.pluck,0,root+7,2.4,.045);
   if(!ending&&i%4!==3){
    play(world.pluck,alt?3:2,root+(alt?9:4),2.35,.034);
    if(variation()>.43)play(world.pluck,line.length-1,root+11,1.96,.023);
   }
   if(style==='frontier'&&i%4!==3){
    play('drum',0,-5,.61,.038);
    play('drum',3,0,.37,.018);
    if(alt)play('drum',6,-5,.53,.024);
   }
   if(alt&&i%4!==0)lead=style==='gothic'?'harp':world.pluck;
  }else if(theme==='tavern'||theme==='settlement'){
   // Two groups of three. Pass the tune between the table and the pipe.
   const dance=theme==='tavern',strings=dance||style==='frontier'?'lute':'harp';
   lead=alt?strings:world.lead;
   level=alt?.063:.038;
   play('viol',0,root,length*(dance?.48:1.04),.038);
   play(strings,0,root,1.6,.062);
   if(!ending){
    play(strings,alt?1:2,root+4,1.1,.042);
    play(strings,3,root+7,1.4,.046);
    play(strings,3.09,root+9,1.34,.038);
    if(i%4!==3)play(strings,5,root+(alt?4:11),1.2,.034);
    if(dance){
     play('drum',0,-5,.53,.046);
     play('drum',3,0,.34,.026);
     if(alt)play('drum',5,1,.28,.018);
    }
   }
  }else if(theme==='combat'){
   // Accents move against the low string ostinato on the second phrase.
   lead=alt?'viol':'horn';level=.042;
   for(const beat of alt?[0,2,4,7]:[0,3,6]){
    play('drum',beat,beat%3?-1:-5,.48,beat?.051:.082);
    play('viol',beat,root,.42,.067);
   }
   for(const beat of [1,3,5,7])play('lute',beat,root+(beat===5?7:4),.37,.043);
   if(i%4===3)play('horn',0,root+4,length,.035);
  }else if(theme==='castle'){
   lead=alt?'viol':'horn';
   play('organ',0,root,length+.45,.047);
   play('organ',.12,root+4,length+.32,.028);
   play('viol',.23,root+9,length,.024);
   if(i%4===0)play('bell',0,root+7,4.7,.068);
   if(alt&&i%2)play('harp',4,root+11,2.8,.032);
  }else if(theme==='graveyard'){
   lead=alt?'viol':'organ';level=.031;
   if(i%4!==3)play('viol',0,root,length+.68,.036);
   if(i%2===0)play('bell',0,root+7,5.1,.047);
   if(i%4===1)play('organ',1,root+4,length,.025);
  }else{
   lead='bell';level=.041;
   if(i%4!==3)play('organ',0,root-7,length+.54,.05);
   if(i%2===0)play('viol',.56,root+4,length,.023);
   if(i%4===2)play('drum',4,-7,.88,.036);
  }
  // Alternate a soloist's sung line with a plucked, lingering response.
  for(let j=0;j<line.length;j++){
   if(line[j]==='.'||line[j]==='-')continue;
   let beats=1;
   while(line[j+beats]==='-')beats++;
   const degree=6+Number.parseInt(line[j],11);
   const length=strikes[lead]?Math.min(3.9,.86+step*beats):step*beats*1.07;
   play(lead,j,degree,length,level*(j?1:1.12));
  }
  return at+length;
 }

 function flourish(cue,root,at,variant){
  const figure=variant?[4,7,9,11,14]:[0,4,7,11,9];
  figure.forEach((offset,i)=>note(cue,i===4?'bell':'harp',root+offset,at+[0,.14,.31,.61,1.02][i],2.42,.066));
  note(cue,'viol',root+4,at,2.67,.029);
 }
 let track,accent,candidate,changeAt,combatUntil=0,discoveryAt=0;
 const visits={};
 function discover(label){
  const t=ac.currentTime;
  if(t<discoveryAt||track?.preview||track?.theme==='combat')return;
  discoveryAt=t+8;
  accent=group(track?.theme||'exploration',t,0);
  flourish(accent,track?.root||0,t+.02,String(label).length%2);
 }
 function quiet(){
  // Include any outgoing ensemble still fading behind a location change.
  for(const cue of sounding)release(cue,.046);
  sounding.clear();
  wet?.gain.cancelScheduledValues(ac.currentTime);
  wet?.gain.setTargetAtTime(0,ac.currentTime,.017);
  track=accent=candidate=null;combatUntil=0;
 }
 function preview(theme='exploration'){
  quiet();
  if(!Object.hasOwn(scores,theme)&&theme!=='discovery')theme='exploration';
  const start=ac.currentTime+.03;
  track=group(theme,start,0);track.preview=true;track.verse=0;
  track.end=start+4.3;
  track.gain.gain.setTargetAtTime(0,start+3.52,.146);
  if(theme==='discovery')flourish(track,0,start,0);
  else{
   let next=start;
   for(let i=0;next<start+3.52;i++)next=bar(track,i,next);
  }
 }
 function region({zone}){
  if(zone==='inn')return 'tavern';
  if(zone==='graveyard')return zone;
  if(zone==='mine'||zone==='cave')return 'cave';
  if(zone==='castle'||zone==='church')return 'castle';
  if(['house','village','hamlet','city','town','farm'].includes(zone))return 'settlement';
  return 'exploration';
 }
 function begin(theme,t){
  const combat=theme==='combat';
  release(track,combat?.36:1.44);
  if(combat){release(accent,.34);accent=null}
  const start=t+.034;
  track=group(theme,start,combat?.15:.85);
  track.next=start;
  track.verse=visits[theme]||0;
  visits[theme]=track.verse+1;
  track.index=[0,8,4,0][track.verse%4];
 }
 function update(p,place,t,inCombat){
  if(track?.preview){
   if(t<track.end)return;
   track=null;
  }
  if(inCombat)combatUntil=t+4;
  const want=t<combatUntil?'combat':region(place);
  // A brief trip over a threshold mustn't restart a tune. Combat takes
  // priority immediately, then hangs on through a short break in pursuit.
  if(candidate!==want){candidate=want;changeAt=t+.83}
  if(!track||track.theme!==want&&(want==='combat'||track.theme==='combat'||t>=changeAt))begin(want,t);
  if(track.next>t+.32)return;
  if(track.resting)begin(track.theme,t);
  // Never replay missed bars or depend on timers in a throttled tab.
  track.next=bar(track,track.index++,Math.max(t+.02,track.next));
  const rest=scores[track.theme].rest;
  if(rest&&track.index===16){
   track.resting=true;
   track.next+=rest*(.86+.74*variation());
  }
 }
 function status(){
  const current=track&&ac.currentTime<track.end?track:null;
  const voices=(current?.voices.size||0)+(accent?.voices.size||0);
  return {style,theme:current?.theme||'silent',voices,preview:!!current?.preview,resting:!!current?.resting&&!voices};
 }
 return {update,discover,quiet,preview,status};
}

// One mixer per game. Sound options, gameplay and previews share the same
// channel gains. Only an explicit user gesture can create the AudioContext.
const sound=(()=>{
 let ac,bus,introGain,spatial,foley,music,muted=false,playing=false,nextUpdate=0;
 let solo='',audition='',lastMix=null,lastPlace=null,mixCost=0;
 const defaultLevel=id=>id==='music'?65:100;
 const labels={master:'Master volume',steps:'Footsteps',gear:'Clothing & gear',combat:'Combat',actors:'People & horses',
  cat:(settings.pet||'Cat')+'’s meow',chimes:'Interactions',wind:'Wind',rain:'Rain',water:'Rivers & falls',
  fire:'Fires',birds:'Birdsong',insects:'Night insects',ambience:'Local ambience',music:'Music'};
 const storageKey='dawnmere.audio.v1',channels={},levels={};
 let saved;
 try{saved=JSON.parse(localStorage.getItem(storageKey))}catch{}
 for(const id of Object.keys(labels)){
  const value=saved?.[id];
  levels[id]=Number.isInteger(value)&&value>=0&&value<=100?value:defaultLevel(id);
 }
 function volume(id){
  const level=levels[id]/100;
  if(id==='master')return muted?0:level*.65;
  const target=audition||solo;
  return !target||id===target?level:0;
 }
 function route(){
  if(!ac)return;
  for(const id of Object.keys(labels))if(id!=='master')channels[id].gain.setTargetAtTime(volume(id),ac.currentTime,.009);
 }
 function isolate(id){
  solo=id;route();
 }
 function apply(id,value){
  levels[id]=value;
  if(ac)channels[id].gain.setTargetAtTime(volume(id),ac.currentTime,.012);
  $('level-'+id).value=value;
  $('level-'+id).setAttribute('aria-valuetext',value+'%');
  $('percent-'+id).textContent=value+'%';
 }
 function save(){
  try{localStorage.setItem(storageKey,JSON.stringify(levels))}catch{}
 }
 function init(){
  if(!ac){
   try{
    ac=new (window.AudioContext||window.webkitAudioContext)();
    bus=channels.master=ac.createGain();bus.gain.value=volume('master');bus.connect(ac.destination);
    for(const id of Object.keys(labels)){
     if(id==='master')continue;
     const channel=channels[id]=ac.createGain();
     channel.gain.value=volume(id);channel.connect(bus);
    }
    const noise=ac.createBuffer(1,ac.sampleRate*3,ac.sampleRate);
    const v=noise.getChannelData(0);for(let i=0;i<v.length;i++)v[i]=Math.random()*2-1;
    spatial=createSpatialAudio(ac,channels,noise,fieldClips);
    foley=createFoley(spatial);
    music=createMusic(ac,channels.music);
   }catch(error){
    diagnostics.failure(error,'audio');ac?.close().catch(()=>{});ac=null;return;
   }
  }
  if(ac.state==='suspended')ac.resume().catch(()=>{})
 }
 function tone(channel,time,freq,end,len,vol){
  const o=ac.createOscillator(),gain=ac.createGain();
  o.type='sine';o.frequency.setValueAtTime(freq,time);o.frequency.exponentialRampToValueAtTime(end,time+len*.85);
  gain.gain.setValueAtTime(.00001,time);gain.gain.exponentialRampToValueAtTime(vol,time+min(len/4,.025));
  gain.gain.exponentialRampToValueAtTime(.00001,time+len);
  o.connect(gain);gain.connect(channel==='music'?introGain:channels[channel]);o.start(time);o.stop(time+len+.05)
 }
 function phrase(i){
  if(!ac||muted||!levels.music)return;
  if(!introGain){introGain=ac.createGain();introGain.connect(channels.music)}
  const root=[146.83,110,130.81,98,110,146.83][i%6];
  const now=ac.currentTime;
  tone('music',now,root,root,3.8,.047);
  for(const [j,ratio] of [2,3,4,i===4?4.5:5,3].entries()){
   const at=now+j*.35,hz=root*ratio;
   tone('music',at,hz,hz,2.1,.022);
   tone('music',at,hz*2.003,hz*2,.94,.006);
  }
 }
 function endPhrase(){
  if(!introGain)return;
  introGain.gain.setTargetAtTime(0,ac.currentTime,.065);
  introGain=null;
 }
 function pluck(type){
  if(!ac||muted)return;
  const notes=type==='start'?[220,329.63,440,554.37,659.26]:type==='door'?[329.63,493.88]:[659.26,987.77];
  notes.forEach((f,i)=>{
   const when=ac.currentTime+i*(type==='start'?.15:.086),vol=type==='start'?.081:.036;
   tone('chimes',when,f,f,1.8,vol);tone('chimes',when,f*2.002,f*2,.74,vol*.34);tone('chimes',when,f*3.01,f*3,.37,vol*.15)
  })
 }
 function thunder(strike){
  if(ac&&!muted&&levels.master&&mode==='play')playThunder(spatial,strike);
 }
 function discover(label){
  if(ac&&!muted&&levels.master&&levels.music&&active())music.discover(label);
 }
 function snapshot(){
  if(!ac)return {unavailable:true,active:[],solo};
  const silent=!volume('master');
  if(!playing&&lastMix&&!silent)return {...lastMix,solo};
  const mix=spatial.inspect();
  for(const s of mix.active)s.enabled=!!(volume('master')&&volume(s.channel));
  const place=lastPlace;
  return {...mix,solo,muted:silent,rate:ac.sampleRate,latency:ac.baseLatency,mixCost,music:music.status(),
   zone:place?.zone,surface:place?.surface,roof:place?.roof,shelter:place?.shelter,reverb:place?.reverb};
 }
 function update(){
  if(!ac)return;
  const intro=mode==='intro';
  if(muted||!levels.master||(!active()&&!intro)){
   if(playing){
    lastMix=muted||!levels.master?null:snapshot();spatial.quiet();music.quiet();endPhrase();
   }
   playing=false;nextUpdate=0;return;
  }
  const t=ac.currentTime;
  if(t<nextUpdate)return;
  const start=performance.now();
  playing=true;nextUpdate=t+.09;
  const eye=intro||worldTools.free,p=eye?cam.position:hero.body.position;
  lastPlace=soundPlace(p);
  spatial.begin(p,lastPlace,eye);
  updateSoundscape(spatial,p,lastPlace,t,intro);
  if(!intro){
   foley.update(p,lastPlace,t);
   if(levels.music)music.update(p,lastPlace,t,combatants.some(fighting));
  }
  spatial.finish();
  mixCost=mix(mixCost,performance.now()-start,.15);
 }
 function toggle(){
  muted=!muted;init();
  if(ac){bus.gain.setTargetAtTime(volume('master'),ac.currentTime,.025);if(!muted)pluck('menu');else update()}
  $('muteMix').textContent=muted?'Unmute':'Mute';
  option('sound',muted?'Unmute sound':'Mute sound',muted?'audioOff':'audioOn','V')
 }
 // Play a short sample through the same gain as the in-world sound.
 function meow(pos){
  if(!ac||muted)return;
  // A rising nasal call opens into a vowel and trails off in pitch.
  const t=ac.currentTime,voice=ac.createOscillator(),envelope=ac.createGain();
  const dest=spatial.outlet('cat',pos,9,.8,voice);if(!dest)return;
  const pitch=.96+Math.random()*.08;
  voice.setPeriodicWave(ac.createPeriodicWave(new Float32Array(10),
   new Float32Array([0,1,.61,.41,.32,.23,.17,.13,.08,.04])));
  for(const [at,hz,level] of [[0,395,0],[.09,527,.043],[.2,741,.09],[.32,707,.094],
   [.39,719,.086],[.48,664,.074],[.64,478,.054],[.79,355,0]]){
   voice.frequency.linearRampToValueAtTime(hz*pitch,t+at);
   envelope.gain.linearRampToValueAtTime(level,t+at);
  }
  for(const [start,open,end] of [[790,1240,630],[2480,1950,1130]]){
   const filter=ac.createBiquadFilter();filter.type='bandpass';filter.Q.value=2;
   filter.frequency.setValueAtTime(start,t);
   filter.frequency.linearRampToValueAtTime(open,t+.26);
   filter.frequency.linearRampToValueAtTime(end,t+.76);
   voice.connect(filter);filter.connect(envelope);
  }
  envelope.connect(dest);voice.start(t);voice.stop(t+.8);
 }
 function preview(id){
  if(muted||!levels.master||!levels[id])return;
  init();if(!ac)return;
  const t=ac.currentTime;
  if(id==='chimes'||id==='master')tone(id,t,523,659,.46,.046);
  else if(id==='music')music.preview('exploration');
  else if(id==='combat')foley.impact('Skeleton');
  else if(id==='cat')meow();
  else if(id==='gear')foley.effect('pack');
  else if(id==='actors')foley.effect('horse');
  else if(id==='steps')foley.step();
  else if(id==='birds')tone(id,t,1850,2510,.3,.017);
  else if(id==='insects')for(let i=0;i<3;i++)tone(id,t+.14*i,3780,4020,.077,.005);
  else if(id==='ambience'){
   const v=spatial.voice(id,null,0,1,.78);
   if(v&&!v.sample('glass',0,.1))v.tone(0,1180,1170,.65,.023);
  }else{
   const [filter,freq,peak]={wind:['lowpass',640,.09],rain:['highpass',2100,.069],
    water:['bandpass',1180,.10],fire:['bandpass',1550,.09]}[id];
   spatial.voice(id,null,0,1,.7)?.noise(0,freq,.65,peak,filter,.4);
  }
 }
 // Audition through the actual channel, independent of the gameplay solo.
 // Never write temporary monitor choices into a player's sound preferences.
 function stopPreview(){
  if(!ac)return;
  music.quiet();
  if(audition){
   spatial.quiet(true);
   audition='';route();
  }
 }
 function auditionCue(key){
  stopPreview();
  const [id,kind]=key.split(':');
  if(muted||!levels.master||!levels[id])return false;
  init();if(!ac)return false;
  audition=id;route();
  if(id==='steps')foley.previewStep(kind);
  else if(id==='music')music.preview(kind);
  else if(id==='rain'&&kind==='thunder')playThunder(spatial,{distance:230},true);
  else if(id==='rain'&&kind!=='rain')previewRoofRain(spatial,kind);
  else if(id==='combat'){
   if(kind==='swing'||kind==='bow')foley.swing(kind==='bow');
   else if(kind==='block')foley.clash(true);
   else foley.effect('alert',null,kind);
  }else if(['actors','gear','chimes'].includes(id))foley.effect(kind,null,true);
  else if(id==='cat')meow();
  else if(id==='birds')spatial.voice(id,null,0,1,.6)?.tone(0,1850,2510,.3,.017);
  else if(id==='insects'){
   const v=spatial.voice(id,null,0,1,.95);
   for(let i=0;i<6;i++)v?.tone(i*.14,3780,4020,.077,.005);
  }else preview(id);
  return true;
 }
 function bindOptions(){
  for(const [id,title] of Object.entries(labels)){
   const row=document.createElement('div');
   if(!campOrigin&&id==='cat')row.hidden=true;
   row.className='levelRow';
   row.innerHTML='<label for="level-'+id+'"></label><input type="range" min="0" max="100" step="1" id="level-'+id+'"><span aria-hidden="true" id="percent-'+id+'"></span>';
   row.firstChild.textContent=title;
   if(id==='master')$('mixLevels').prepend(row);
   else $(['wind','rain','water','fire','birds','insects','ambience'].includes(id)?'mixWorld':'mixAction').append(row);
   apply(id,levels[id]);
   const slider=$('level-'+id);
   slider.oninput=()=>{apply(id,slider.valueAsNumber);save()};
   slider.onchange=()=>preview(id);
  }
  $('muteMix').onclick=toggle;
  $('resetMix').onclick=()=>{
   for(const id of Object.keys(labels))apply(id,defaultLevel(id));
   save();
   if(muted)toggle();else preview('master');
  };
 }
 function silence(){
  if(!ac)return;
  if(playing)lastMix=snapshot();
  endPhrase();stopPreview();spatial.quiet(true);playing=false;nextUpdate=0;
  ac.suspend().catch(()=>{});
 }
 const cue=method=>(...args)=>{if(ac&&!muted&&levels.master)foley[method](...args)};
 return {bindOptions,phrase,endPhrase,init,thunder,discover,labels,isolate,snapshot,auditionCue,stopPreview,meow,pluck,update,toggle,silence,
  clash:cue('clash'),impact:cue('impact'),swing:cue('swing'),step:cue('step'),effect:cue('effect')};
})();

// Developer-only session state. Inspect the same physical sources the player
// hears, including moving actors, without adding meshes to the scene.
const audioTools=(()=>{
 const layer=$('audioView'),monitor=$('audioMonitor'),select=$('audioSolo'),cue=$('audioCue');
 const roofNames={reeds:'Thatch',shakes:'Wood shingles',pantile:'Clay tiles',slate:'Slate',canvas:'Canvas'};
 const colours={water:'#76caff',fire:'#ff975d',actors:'#e1b5ff',steps:'#eed780',gear:'#bad1e3',
  combat:'#ff796e',birds:'#a6e981',rain:'#81d5fd',chimes:'#f6ce83',music:'#f9c4e0'};
 const title=s=>s?s[0].toUpperCase()+s.slice(1):'';
 const percent=n=>round(100*n)+'%';
 let timer,refresh=0,labels=[],metrics;
 function tint(s){return !s.enabled?'#93a29d':s.loss>.25?'#ffc974':colours[s.channel]||'#7adbc7'}
 function name(s){
  if(/^hearth\d+$/.test(s.label))return 'Hearth';
  return title(s.label||sound.labels[s.channel]);
 }
 function sync(){
  layer.hidden=!$('audioSources').checked;
  monitor.hidden=!$('audioStats').checked;
  $('audioSoloHint').hidden=!select.value||!monitor.hidden;
  $('audioSoloHint').textContent=select.value?'Solo · '+sound.labels[select.value]:'';
  refresh=0;metrics=null;
 }
 function stop(){
  clearTimeout(timer);
  sound.stopPreview();
  $('audioStop').disabled=true;
  $('audioHint').textContent='Previews use the volume set in Sound.';
 }
 function play(){
  stop();
  if(!sound.auditionCue(cue.value)){
   $('audioHint').textContent='Check mute, channel volume and browser audio.';return;
  }
  $('audioStop').disabled=false;
  $('audioHint').textContent='Playing · '+cue.selectedOptions[0].textContent;
  timer=setTimeout(stop,cue.value.startsWith('music:')||cue.value==='rain:thunder'?5000:cue.value.startsWith('rain:')?1900:1200);
 }
 function back(){
  stop();showPanel('developer','Developer tools');$('openAudioTools').focus();
 }
 function bind(){
  for(const [id,label] of Object.entries(sound.labels)){
   if(id!=='master'&&(campOrigin||id!=='cat'))select.add(new Option(label,id));
  }
  function add(label,id,values){
   const group=document.createElement('optgroup');group.label=label;
   for(const [key,text] of Object.entries(values))group.append(new Option(text,id+':'+key));
   cue.append(group);
  }
  add('Steps','steps',{stone:'Stone',wood:'Wood',grass:'Grass',mud:'Mud',dirt:'Dirt',snow:'Snow',water:'Water'});
  add('Weather','rain',{...Object.fromEntries(Object.entries(roofNames).map(([id,name])=>[id,'Rain on '+name.toLowerCase()])),thunder:'Thunder'});
  add('Music','music',{exploration:'Exploration',settlement:'Settlement',tavern:'Tavern',castle:'Castle',graveyard:'Graveyard',cave:'Cave',combat:'Battle',discovery:'Discovery'});
  add('Combat','combat',{swing:'Weapon swing',block:'Block',bow:'Arrow release',Skeleton:'Skeleton alert','Cinder spider':'Spider alert','Frost golem':'Golem alert'});
  add('Interactions','chimes',{door:'Door',chest:'Chest'});
  add('Inventory','gear',{pack:'Pack',coins:'Coins',drink:'Potion'});
  add('People & horses','actors',{horse:'Horse',wagon:'Wagon',smith:'Hammer',hoe:'Hoe',dishes:'Crockery'});
  if(campOrigin)add('Animals','cat',{meow:sound.labels.cat});
  for(const id of ['birds','insects','fire','rain','wind','water','ambience'])cue.add(new Option(sound.labels[id],id+':'+id));
  $('openAudioTools').onclick=()=>{
   showPanel('audioTools','Audio tools');panel.scrollTop=0;
   renderReadings(sound.snapshot(),false);
  };
  $('audioSources').onchange=$('audioStats').onchange=sync;
  select.onchange=()=>{stop();sound.isolate(select.value);sync()};
  cue.onchange=stop;
  $('audioPlay').onclick=play;$('audioStop').onclick=stop;
  $('audioReset').onclick=()=>{
   $('audioSources').checked=$('audioStats').checked=false;
   select.value='';cue.selectedIndex=0;select.onchange();
  };
  $('fromAudioTools').onclick=back;
  $('audioResume').onclick=()=>{stop();lastPanel='';closeDialog()};
  $('audioReset').onclick();
 }
 function line(s){
  const row=document.createElement('div'),dot=document.createElement('i'),detail=document.createElement('span');
  row.className='audioLine';dot.style.background=tint(s);
  detail.textContent=!s.enabled?'Muted':s.position?s.distance.toFixed(1)+' m / '+round(s.radius)+' m':s.loop?'Loop':'Centred';
  if(s.enabled&&s.loss>.25)detail.textContent='↓ '+detail.textContent;
  row.append(dot,document.createTextNode(name(s)),detail);
  return row;
 }
 function renderReadings(m,live){
  const scene=live?document.createElement('strong'):$('audioScene');
  const list=live?document.createElement('div'):$('audioList');
  const info=live?document.createElement('small'):$('audioLoad');
  if(m.unavailable){(live?monitor:scene).textContent='Browser audio unavailable';return}
  const music=m.music;
  const sorted=m.active.slice().sort((a,b)=>Number(b.enabled)-Number(a.enabled)||Number(!!b.position)-Number(!!a.position)||b.gain-a.gain);
  const channel=m.muted?'Muted':m.solo?'Solo · '+sound.labels[m.solo]:'';
  const place=[title(m.zone),roofNames[m.roof]||title(m.surface),channel].filter(Boolean).join(' · ');
  scene.textContent=place||'Listening';
  const subtitle=document.createElement('small');
  subtitle.textContent=title(music.style)+' · '+(music.resting?'Rest':title(music.theme))+' · '+music.voices+' notes';
  scene.append(subtitle);
  list.replaceChildren(...(live?sorted.slice(0,6):sorted).map(line));
  if(!sorted.length)list.textContent='No active effects';
  if(!live){
   list.scrollTop=0;
   $('audioLegend').textContent='Distance / range · ↓ damped by obstacles'+(sorted.length>7?' · Scroll for more':'');
  }
  info.textContent=m.active.length+' active · '+m.allocated+'/'+m.capacity+' slots · '+m.mixCost.toFixed(2)+' ms per update';
  const details=document.createElement('small');
  details.textContent='Range skips '+m.culled+' · Pool misses '+m.dropped;
  info.append(details);
  if(!live){
   const room=document.createElement('small');
   room.textContent='Shelter '+percent(m.shelter||0)+' · Reverb '+percent(m.reverb||0)+' · '+m.clips+' clips · '+m.rate/1000+' kHz';
   info.append(room);
  }
  if(live)monitor.replaceChildren(scene,list,info);
 }
 // Project horizontal range circles at the emitter elevation. Split them
 // at the near plane so they don't draw a line across the screen behind us.
 const v=V(),dir=V();
 function draw(){
  if(layer.hidden&&monitor.hidden)return;
  const now=performance.now();
  if(!metrics||now>refresh){
   metrics=sound.snapshot();refresh=now+100;
   if(!monitor.hidden)renderReadings(metrics,true);
  }
  if(layer.hidden)return;
  const w=innerWidth,h=innerHeight,ratio=min(devicePixelRatio,1.5);
  if(layer.width!==round(w*ratio)||layer.height!==round(h*ratio)){
   layer.width=round(w*ratio);layer.height=round(h*ratio);
  }
  const ctx=layer.getContext('2d');
  ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);
  if(metrics.muted)return;
  const sources=metrics.active.filter(s=>s.position&&s.enabled&&s.gain>0).sort((a,b)=>a.distance-b.distance);
  const font=clamp(round(w/112),11,14);
  ctx.font='600 '+font+'px system-ui';ctx.textBaseline='middle';ctx.lineWidth=1.5;
  labels.length=0;
  let rings=0;
  for(const s of sources){
   const {x,y,z}=s.position,r=s.radius,color=tint(s);
   if(labels.some(b=>b.channel===s.channel&&b.position.distanceTo(s.position)<.5))continue;
   if(rings++<10){
    let gap=true;
    ctx.globalAlpha=.72;ctx.strokeStyle=color;ctx.setLineDash([6,6]);ctx.beginPath();
    for(let i=0;i<=80;i++){
     const a=TAU*i/80;
     v.set(x+r*sin(a),y,z+r*cos(a)).project(cam);
     if(v.z< -1||v.z>1){gap=true;continue}
     const u=(1+v.x)*w/2,k=(1-v.y)*h/2;
     if(gap)ctx.moveTo(u,k);else ctx.lineTo(u,k);
     gap=false;
    }
    ctx.stroke();ctx.setLineDash([]);ctx.globalAlpha=1;
   }
   v.set(x,y,z).project(cam);
   const visible=v.z>=-1&&v.z<=1&&abs(v.x)<.97&&abs(v.y)<.8;
   let u=(1+v.x)*w/2,k=(1-v.y)*h/2;
   if(!visible){
    dir.set(x,y,z).applyMatrix4(cam.matrixWorldInverse);
    const a=atan2(dir.x,-dir.z);
    u=w*(.5+.47*sin(a));k=h*(.5-.36*cos(a));
   }
   const text=name(s)+'  '+s.distance.toFixed(1)+' / '+round(r)+' m'+(s.loss>.25?' · damped':'');
   const width=min(w*.5,ctx.measureText(text).width+18),height=font+13;
   let left=clamp(u-width/2,10,w-width-10),top=clamp(k-height-22,h*.12,h*.84);
   if(!monitor.hidden&&left+width>w-monitor.offsetWidth-w*.03&&top<h*.67)
    left=max(8,w-monitor.offsetWidth-w*.04-width);
   while(labels.some(l=>abs(top-l.top)<height+4&&left<l.left+l.width+4&&left+width+4>l.left))top-=height+5;
   if(top<h*.09||abs(k-top)>height*5)continue;
   labels.push({left,top,width,channel:s.channel,position:V(x,y,z)});
   ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(u,k);ctx.lineTo(left+width/2,top+height);ctx.stroke();
   ctx.fillStyle='#06181bef';ctx.beginPath();ctx.arc(u,k,6,0,TAU);ctx.fill();ctx.stroke();
   ctx.beginPath();
   if(visible)ctx.arc(u,k,2.4,0,TAU);
   else{
    // Edge indicators give a bearing even when the source is behind us.
    const a=atan2(dir.x,-dir.z);
    for(const angle of [a,a+2.35,a-2.35])ctx.lineTo(u+5*sin(angle),k-5*cos(angle));
   }
   ctx.fillStyle=color;ctx.fill();
   ctx.fillStyle='#06181bf2';ctx.fillRect(left,top,width,height);
   ctx.fillStyle=color;ctx.fillRect(left,top,3,height);ctx.fillText(text,left+9,top+height/2,width-15);
   if(labels.length>=8)break;
  }
 }
 return {bind,draw,stop,back};
})();

// The original codes are stable action IDs. Physical keys can change.
const actions={
 KeyX:'Strike / hold to aim',KeyB:'Block / timed parry',KeyZ:'Swap weapons',KeyE:'Interact / ride / get off',
 KeyW:'Forward',KeyS:'Back',KeyA:'Step left',KeyD:'Step right',
 KeyL:'Lock / release target',KeyN:'Next target',KeyG:'Dodge',KeyT:'Roll',ShiftLeft:'Run / heavy modifier',Space:'Jump / vault / brake',ArrowLeft:'Turn left',ArrowRight:'Turn right',
 ArrowUp:'Forward (alt)',ArrowDown:'Back (alt)',ShiftRight:'Run (alt)',KeyR:'Center camera',
 KeyI:'Inventory',KeyQ:'Drink potion',KeyM:'Map',KeyJ:'Journal',
 KeyC:'Call horse',KeyK:'Call carriage',KeyV:'Sound',KeyF:'Full screen',Escape:'Pause / resume'
};
const actionIds=Object.keys(actions),defaults=()=>Object.fromEntries(actionIds.map(id=>[id,id]));
let bindings=defaults(),listening=null;
const controlsStore='dawnmere.keys.v1';
function permittedKey(code){
 return /^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|Arrow(Up|Down|Left|Right)|Shift(Left|Right)|Space|Enter|Backspace|Tab|Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Comma|Period|Slash|Backquote|Home|End|PageUp|PageDown|Insert|Delete)$/.test(code);
}
function keyLabel(id){
 const code=bindings[id];
 return ({ShiftLeft:'L Shift',ShiftRight:'R Shift',ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓',Escape:'Esc',Minus:'−',Equal:'=',Comma:',',Period:'.',Slash:'/',Semicolon:';',BracketLeft:'[',BracketRight:']'})[code]||code.replace(/^(Key|Digit)/,'');
}
function actionOf(code){return actionIds.find(id=>bindings[id]===code)}
function drawKeys(){
 const list=$('bindingList');
 list.replaceChildren();
 for(const id of actionIds){
  const button=document.createElement('button');
  button.type='button';button.dataset.action=id;
  button.textContent=keyLabel(id);button.setAttribute('aria-label',actions[id]+' · '+keyLabel(id));
  button.onclick=()=>{
   cancelBinding();listening=id;button.textContent='…';button.classList.add('pending');
   $('keyNote').textContent='Press a key for '+actions[id]+'. Esc cancels.';
  };
  const row=document.createElement('div');row.append(actions[id],button);list.append(row);
 }
 for(const k of document.querySelectorAll('kbd[data-action]'))k.textContent=keyLabel(k.dataset.action);
 for(const id of ['openJournal','openInventory','quickDrink','swapWeapon','navigation','sound','full']){
  const b=$(id),code=({openJournal:'KeyJ',openInventory:'KeyI',quickDrink:'KeyQ',swapWeapon:'KeyZ',navigation:'KeyM',sound:'KeyV',full:'KeyF'})[id];
  b.title=b.title.replace(/\([^)]*\)/,'('+keyLabel(code)+')');
  if(id==='openInventory')b.setAttribute('aria-label',b.title);
 }
 $('mapKey').textContent=keyLabel('KeyM');
 document.querySelector('.kitFoot').textContent=['KeyI','KeyQ','KeyX','KeyZ'].map((k,i)=>keyLabel(k)+' · '+['Close','Drink','Attack','Swap'][i]).join('  ◆  ');
}
function cancelBinding(){
 if(listening){
  const b=$('bindingList').querySelector('[data-action="'+listening+'"]');
  b.textContent=keyLabel(listening);b.classList.remove('pending');listening=null;
 }
 $('keyNote').textContent='Select a key to change it. Assigned keys swap places.';
}
function saveKeys(note){
 listening=null;drawKeys();
 try{localStorage.setItem(controlsStore,JSON.stringify(bindings))}
 catch{note+=' Changes last for this session only.'}
 $('keyNote').textContent=note;
}
function captureBinding(e){
 e.preventDefault();
 if(e.repeat)return;
 const code=e.code;
 if(code==='Escape'){cancelBinding();return}
 if(!permittedKey(code)||e.ctrlKey||e.altKey||e.metaKey){
  $('keyNote').textContent='Choose a single letter, number, Shift, arrow or navigation key.';return;
 }
 const current=listening,other=actionOf(code);
 if(other&&bindings[current]==='Escape'&&other!==current){
  $('keyNote').textContent='Choose an unused key. Esc always closes menus.';return;
 }
 if(other)bindings[other]=bindings[current];
 bindings[current]=code;
 saveKeys(actions[current]+' · '+keyLabel(current)+(other&&other!==current?'   /   '+actions[other]+' · '+keyLabel(other):''));
}
function bindKeys(){
 try{
  const saved=JSON.parse(localStorage.getItem(controlsStore));
  // Assign newly added actions an unused key without losing custom controls.
  if(saved)for(const id of actionIds)if(!(id in saved)){
   const used=new Set(Object.values(saved));
   saved[id]=[id,...'KGTYPLNUO'.split('').map(k=>'Key'+k)].find(k=>!used.has(k));
  }
  if(saved&&actionIds.every(id=>permittedKey(saved[id])||id==='Escape'&&saved[id]==='Escape')&&
    new Set(actionIds.map(id=>saved[id])).size===actionIds.length)bindings=saved;
 }catch{}
 for(const k of document.querySelectorAll('kbd')){
  const id='Key'+k.textContent.trim();
  if(actions[id])k.dataset.action=id;
 }
 $('resetKeys').onclick=()=>{bindings=defaults();saveKeys('Default keys restored.')};
 drawKeys();cancelBinding();
}

// Session memory only. The logging switch opts in to recording.
const diagnostics=(()=>{
 const build=releaseId,limit=2000;
 let enabled=false,verbose=false,events=[],cursor=0,overwritten=0,started;
 let retries=new WeakMap(),nextSample=0,nextDrop=0,blocked=0,slowest=0;
 let peakTick=0,peakDraw=0,peakCalls=0,peakTriangles=0;
 function resetPeaks(){slowest=peakTick=peakDraw=peakCalls=peakTriangles=0}
 const position=p=>p&&({x:p.x,y:p.y,z:p.z});
 const clock=()=>new Date().toISOString();
 const recent=()=>events.slice(cursor).concat(events.slice(0,cursor));
 function record(event,data={},detail=false){
  if(!enabled||detail&&!verbose)return;
  const entry={at:clock(),seconds:+time.toFixed(3),event,location:$('area')?.lastElementChild?.textContent,player:position(hero?.body.position),...data};
  if(events.length<limit)events.push(entry);
  else{events[cursor]=entry;cursor=(cursor+1)%limit;overwritten++}
 }
 function clear(){
  events=[];cursor=overwritten=blocked=nextSample=nextDrop=0;resetPeaks();
  retries=new WeakMap();started=clock();
 }
 function nearby(p){
  const close=q=>q&&hypot(q.x-p.x,q.z-p.z)<=25;
  return {
   radiusMetres:25,
   actors:npcs.concat(enemySpawner.active).filter(n=>close(n.body.position)).map(n=>({
    name:n.name,role:n.role,job:n.job,position:position(n.body.position),visible:n.body.visible,
    state:n.state,task:n.task,behaviour:npcView.describe(n).action,reason:npcView.describe(n).reason,sleeping:n.sleeping,waiting:n.wait,health:n.vitals?.current,
    combat:(n.monster||n.awareness?.rule.power)?{impactIn:impactLead(n),heavy:!!(n.heavy||n.awareness?.heavy||damageTypes[n.vitals.type]?.slam),
     stunned:max(0,n.vitals.stunUntil-time),exposed:max(0,n.vitals.openUntil-time),guarding:!!n.awareness?.braced}:undefined,
    awareness:n.awareness&&{...saveAwareness(n.awareness),visible:n.awareness.visible,allied:n.awareness.allied},
    goal:n.detour?.[0]||n.path?.[0]||n.route?.[n.index],stalled:n.stalled,yielding:!!n.verge
   })),
   horses:horses.map(h=>({name:content.story.horseNames[h.index],position:position(h.model.getWorldPosition(V())),parked:h.parked,ridden:h===mount})).filter(h=>close(h.position)),
   carts:(coach?[coach,...wagons]:wagons).filter(w=>close(w.bounds)).map(w=>({position:position(w.bounds),speed:w.speed})),
   finds:resources.filter(n=>close(n.action)).map(n=>({id:n.id,x:n.action.x,z:n.action.z,empty:n.empty,ready:!n.empty&&(!n.ready||n.ready<=worldHours())})),
   interactions:spots.filter(a=>close(a)&&!a.available).map(a=>({x:a.x,z:a.z,label:typeof a.label==='string'?a.label:'dynamic',open:a.door?.open})),
   obstacles:solids.filter(close).map(({x,z,w,d,h,base,s,c})=>({x,z,w,d,h,base,s,c}))
  };
 }
 function state(full=false){
  const p=hero?.body.position;
  if(!p||!cam)return {mode};
  const snapshot={worldId:settings.id,mode,location:$('area').lastElementChild.textContent,clock:gameClock(),
   weather:{override:climate.weather,clouds:skyState.cloudCover.value,rain:climate.rain,mist:climate.mist,daylight:climate.day},
   player:{...position(p),facing:hero.body.rotation.y,hp:hero.vitals?.current,stamina,mounted:!!mount,boarding:boarding&&{leaving:boarding.leaving,side:boarding.side,vehicle:boarding.horse?'horse':'carriage',seated:boarding.seated},carriage:aboard?.driver?.name||(aboard?'driving':null),swimming,jumping,resting:!!resting,speed:playerSpeedMultiplier},
   camera:{position:position(cam.position),direction:position(cam.getWorldDirection(V())),yaw,pitch,zoom},
   fps:$('fps').textContent,frame:frameN,quality,weapon:worn.weapon};
  if(full){
   snapshot.combat={target:opponent?.name,lock:focusEnemy?.name,incoming:imminent?.name,guarding:guarding(),
    unlimitedHealth:unlimitedHealth.checked,unlimitedStamina:unlimitedStamina.checked,
    counter:canCounter()?counterEnemy.name:null,maneuver:maneuver?.kind,action:combatMove?.kind,chain:combatMove?.combo,
    recovery:max(0,hero.vitals.ready-time),stunned:max(0,hero.vitals.stunUntil-time)};
   snapshot.generation=terrainSummary();
   snapshot.audio=sound.snapshot();
   worldTools.withView(()=>{snapshot.nearby=nearby(worldTools.viewpoint)});
   snapshot.worldTools={freeCamera:worldTools.free,flying:worldTools.moving&&!worldTools.free,inspection:worldTools.describe()};
   snapshot.inventory={crowns,worn:{...worn},pack:backpack.slice(),counts:{...counts},potions:{...potions},grams:loadGrams(),carryLimit};
   snapshot.render={tiles:residentTiles.size,totalTiles:valleyTiles.length,routeGrids:districtsInUse.size,settings:{...graphics.settings},width:canvas.width,height:canvas.height,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles};
  }
  return snapshot;
 }
 function failure(error,source){
  if(!enabled)return;
  try{
   const clean=s=>String(s).replace(/file:\/\/\/[^\n)]*?\.html/gi,'game.html').slice(0,3200);
   record('error',{source,message:clean(error?.message??error),stack:clean(error?.stack||''),state:state()});
  }catch{record('error',{source,message:'Unable to capture error state'})}
 }
 // Independent maxima over the FPS sample. Draw time measures CPU
 // submission, without a synchronous GPU wait in the gameplay loop.
 function frame(ms,tickMs,drawMs){
  if(!enabled)return;
  slowest=max(slowest,ms);
  peakTick=max(peakTick,tickMs);peakDraw=max(peakDraw,drawMs);
  peakCalls=max(peakCalls,renderer.info.render.calls);
  peakTriangles=max(peakTriangles,renderer.info.render.triangles);
 }
 function sample(fps){
  if(!enabled)return;
  const peakMs=round(slowest);
  const drop=fps<30||peakMs>100;
  if(drop?time<nextDrop:!verbose||time<nextSample){resetPeaks();return}
  const peaks={tickMs:round(peakTick*10)/10,drawCpuMs:round(peakDraw*10)/10,calls:peakCalls,triangles:peakTriangles,programs:renderer.info.programs.length};
  resetPeaks();
  if(drop)nextDrop=time+5;
  nextSample=time+10;
  const p=hero.body.position,close=q=>abs(q.x-p.x)<25&&abs(q.z-p.z)<25;
  record(drop?'fpsDrop':'performance',{fps,peakMs,peaks,quality,actors:npcs.concat(enemySpawner.active).filter(n=>close(n.body.position)).length,objects:solids.filter(close).length,state:state()});
 }
 function path(n,success,reason){
  if(!enabled)return;
  const last=retries.get(n),attempts=last&&time-last.at<5?last.attempts+1:1;
  retries.set(n,{at:time,attempts});
  if(attempts>3&&attempts%10!==0)return;
  record(attempts>=3?'repeatedDetour':success?'detour':'pathFailed',{name:n.name,reason,attempts,success,position:position(n.body.position)},success&&attempts<3);
 }
 function movement(stuck,dt){
  if(!enabled)return;
  blocked=stuck?blocked+dt:0;
  if(blocked>1){record('movementBlocked',{state:state()});blocked=-4}
 }
 function report(){
  return {game:settings.name,engine:settings.engine,build,started,exported:clock(),enabled,verbose,overwritten,state:state(true),events:recent()};
 }
 function status(message=''){
  $('logStatus').textContent=message||((enabled?'Recording':'Logging off')+' · '+events.length+' / '+limit+' events');
 }
 function download(bug){
  try{
   const data=report();
   if(bug){
    // Redraw while paused, before WebGL discards the drawing buffer.
    try{
     worldTools.withView(()=>drawScene());
     data.screenshot=canvas.toDataURL('image/jpeg',.86);
     if(!data.screenshot.startsWith('data:image/'))throw Error('Missing image');
    }catch{data.screenshot=null}
   }
   const link=document.createElement('a');
   link.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
   link.download=settings.name+' - '+settings.engine+'-'+(bug?'bug':'logs')+'-'+data.exported.replace(/[:.]/g,'-')+'.json';
   document.body.append(link);link.click();link.remove();
   setTimeout(()=>URL.revokeObjectURL(link.href),30000);
   status(bug&&!data.screenshot?'Screenshot unavailable. Exported diagnostics only.':'Download requested · '+link.download);
  }catch(e){failure(e,'export');status('Export failed. Try Copy diagnostics.')}
 }
 async function copy(){
  const text=JSON.stringify({build,state:state(),recent:recent().slice(-6).map(e=>[e.at,e.event,e.message?.slice(0,180)])},null,2);
  try{await navigator.clipboard.writeText(text);status('Diagnostics copied.')}
  catch{
   const box=$('copyFallback');box.value=text;box.hidden=false;box.select();
   status('Press ⌘C or Ctrl+C to copy the selected report.');
  }
 }
 function bind(){
  clear();enabled=$('logSwitch').checked=false;verbose=$('verboseSwitch').checked=false;
  window.addEventListener('error',e=>failure(e.error||e.message,'window '+e.lineno+':'+e.colno));
  window.addEventListener('unhandledrejection',e=>failure(e.reason,'promise'));
  $('logSwitch').onchange=e=>{enabled=e.target.checked;blocked=0;resetPeaks();retries=new WeakMap();if(enabled)record('session',{build,environment});status()};
  $('verboseSwitch').onchange=e=>{verbose=e.target.checked;status()};
  $('bugReport').onclick=()=>download(true);
  $('exportLogs').onclick=()=>download(false);
  $('copyLogs').onclick=copy;
  $('clearLogs').onclick=()=>{clear();$('copyFallback').hidden=true;$('copyFallback').value='';status()};
  status();
 }
 return {bind,record,failure,status,path,frame,sample,movement,get enabled(){return enabled}};
})();

// Observe the decisions already made this tick. Never rerun AI to draw a label.
const npcView=(()=>{
 const layer=$('npcView'),toggle=$('npcViewSwitch');
 const tasks={work:'Work',duty:'Guard duty',alarm:'Alarm',sleep:'Night rest',meal:'Lunch',supper:'Supper',evening:'Off duty',shelter:'Rain shelter',watch:'Shift change',serving:'Inn service'};
 const colors={routine:'#ffdb91',travel:'#83e7ff',social:'#a5edb3',traffic:'#ffab63',danger:'#ff8981',rest:'#cfbaff'};
 const seconds=t=>Math.ceil(max(0,t))+'s';
 function describe(n){
  const task=n.role==='camp'&&n.task==='work'?'Camp routine':tasks[n.task]||n.task||'';
  const info=(action,reason,tone='routine',path=[])=>({action,reason,tone,path});
  if(n.carriage){
   const w=n.carriage;
   return info(w.braking?'Braking':'Driving',w.braking?'Traffic ahead':w.speed.toFixed(1)+' m/s',w.braking?'traffic':'travel');
  }
  if(n.vitals?.downUntil>time&&!n.monster)return info('Subdued',seconds(n.vitals.downUntil-time),'rest');
  if(n.vitals?.stunUntil>time)return info('Staggered',seconds(n.vitals.stunUntil-time),'danger');
  if(n.monster){
   const rule=damageTypes[n.vitals.type];
   if(n.vitals.downUntil)return info('Defeated','Respawn delay','rest');
   if(n.recoil)return info('Knockback','Hit by player','danger');
   if(n.leap>0)return info('Lunging','Player','danger');
   if(n.windup)return info('Attacking',rule.warning,'danger');
   if(n.state==='chasing'&&n.searchUntil<time+3.15)return info('Searching','Last sighting','danger',n.path);
   if(n.state==='chasing')return info('Engaged',n.provoked?'Provoked by arrow':'Player in territory','danger',n.path);
   if(n.state==='returning')return info('Returning','Lost target','travel',n.path);
   return info('Idle','Territory watch','routine',n.path);
  }
  if(n.awareness?.level){
   const w=n.awareness;
   const reason=w.windup?'Strike in '+w.windup.toFixed(1)+'s':w.alerted?(w.visible?'Player':'Last sighting'):round(w.level*100)+'%';
   return info(awarenessLabel(w),reason,'danger',n.path);
  }
  if(n.sleeping)return info('Sleeping','Night rest','rest');
  if(n.seated)return info('Seated',task,'social');
  if(n.verge)return info(n.detour?'Clearing road':'Waiting off road','Cart · '+n.verge.driver.name,'traffic',n.detour||[]);
  if(n.cartBlocked)return info('Finding exit','Cart in lane','traffic');
  if(n.detour||n.stalled>0)return info(n.stalled>0?'Blocked':'Detour',n.routeReason||'Obstacle ahead','traffic',n.detour||[]);
  if(n.stopTime!==undefined)return info('Visiting '+n.visits.get(n.index),n.stopTime>0?seconds(n.stopTime):'Waiting for opening or dry weather','social');
  if(n.threat)return info('Responding',n.threat.name,'danger',n.path);
  if(n.chat?.chat===n&&time<n.chatEnd)return info('Chatting',n.chat.name+' · '+seconds(n.chatEnd-time),'social');
  if(n.plan){
   if(atPlan(n))return info(task,n.task==='shelter'?'Waiting for clear skies':n.task==='watch'?seconds(n.handover-time):'At destination','rest');
   if(!n.path.length)return info('Awaiting route',task,'traffic');
   if(n.task==='shelter')return info('Seeking shelter','Rain','travel',n.path);
   return info('Heading to '+task.toLowerCase(),'Daily schedule','travel',n.path);
  }
  if(n.wait>0){
   const role=n.job==='Smith'?'At forge':n.role==='guard'?'On post':n.job==='Innkeeper'?'At inn':n.job==='Hall steward'?'In hall':n.role==='shopkeeper'?'At shop':n.role==='farmer'?'In field':'At base';
   return info(n.state==='home'?role:'Waiting',(task?task+' · ':'')+seconds(n.wait),'routine');
  }
  if(n.route)return info(n.pet?'Wandering':'Travelling','Next waypoint','travel',[n.route[n.index]]);
  return info(n.state==='returning'?'Returning to base':n.role==='guard'?'Patrolling':'Roaming',task,'travel',n.path);
 }
 function bind(){
  toggle.onchange=()=>{
   layer.hidden=!toggle.checked;
   if(layer.hidden)layer.width=0;
   diagnostics.record('npcOverlay',{enabled:toggle.checked});
  };
  toggle.checked=false;toggle.onchange();
 }
 const v=V();
 function draw(){
  if(layer.hidden)return;
  const w=innerWidth,h=innerHeight,ratio=min(devicePixelRatio,1.5);
  if(layer.width!==round(w*ratio)||layer.height!==round(h*ratio)){
   layer.width=round(w*ratio);layer.height=round(h*ratio);
  }
  const ctx=layer.getContext('2d');
  ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);
  const player=worldTools.viewpoint,labels=[];
  function project(x,y,z){
   v.set(x,y,z).project(cam);
   if(v.z< -1||v.z>1)return null;
   return [(1+v.x)*w/2,(1-v.y)*h/2];
  }
  const font=clamp(round(w/112),11,14),height=font*2+17;
  const nearby=npcs.concat(enemySpawner.active).filter(n=>n.body.visible&&player.distanceToSquared(n.body.position)<18*18);
  nearby.sort((a,b)=>a.body.position.distanceToSquared(player)-b.body.position.distanceToSquared(player));
  for(const n of nearby){
   const p=n.body.position;
   const lift=n.pet?.54:n.sleeping?.9:n.seated?1.52:n.monster?(n.type==='Cinder spider'?1.1:n.type==='Skeleton'?2.12:3.1):2.13;
   const anchor=project(p.x,p.y+lift,p.z);
   if(!anchor||anchor[0]<0||anchor[0]>w||anchor[1]<0||anchor[1]>h*.89)continue;
   const state=describe(n),color=colors[state.tone];
   const title=[n.name||n.type,n.job,n.awareness?.allied?'Ally':''].filter(Boolean).join(' · ');
   const detail=[state.action,state.reason].filter(Boolean).join(' · ');
   ctx.font='600 '+font+'px system-ui';
   const width=min(w-24,20+Math.ceil(max(ctx.measureText(title).width,ctx.measureText(detail).width)));
   const x=clamp(anchor[0]-width/2,10,w-width-10);
   let y=max(65,anchor[1]-height-9);
   while(labels.some(l=>abs(y-l.y)<height+5&&x<l.x+l.width+5&&x+width+5>l.x))y-=height+5;
   if(y<60||anchor[1]-y>height*3.5)continue;
   labels.push({anchor,x,y,width,title,detail,color});
   ctx.strokeStyle=color;ctx.lineWidth=2;ctx.setLineDash([6,5]);
   let last=project(p.x,p.y+.12,p.z);
   for(const node of state.path.slice(0,5)){
    if(!node||!last)break;
    const [u,z]=node,point=project(u,elevation(u,z)+.12,z);
    if(!point)break;
    ctx.beginPath();ctx.moveTo(...last);ctx.lineTo(...point);ctx.stroke();
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(...point,3,0,TAU);ctx.fill();
    last=point;
   }
   ctx.setLineDash([]);
   if(labels.length>=6)break;
  }
  for(const {anchor,x,y,width,title,detail,color} of labels){
   ctx.strokeStyle=color;ctx.lineWidth=1;
   ctx.beginPath();ctx.moveTo(...anchor);ctx.lineTo(x+width/2,y+height);ctx.stroke();
   ctx.fillStyle='rgba(6,19,23,.91)';ctx.fillRect(x,y,width,height);
   ctx.fillStyle=color;ctx.fillRect(x,y,3,height);
   ctx.fillText(detail,x+10,y+height-7,width-18);
   ctx.fillStyle='#fffaed';ctx.fillText(title,x+10,y+font+4,width-18);
  }
 }
 return {bind,draw,describe};
})();

// Practice actors share targeting, movement and hit resolution. Keep them out of
// the authored populations used by saves, quest triggers and town schedules.
const enemySpawner=(()=>{
 const active=[],guards=[],pool=new Map();
 const kinds={
  skeleton:{type:'Skeleton',create:(x,z)=>caveSkeleton({x,z,name:'Practice'},0)},
  spider:{type:'Cinder spider',radius:.83},
  golem:{type:'Frost golem',radius:1.04},
  guard:{type:'Guard',label:'Spear guard',create:(x,z,name)=>character(2,x,z,0,'guard',0x813a32,name,'Guard')}
 };
 const count=$('enemyCount'),type=$('enemyType'),limit=Number(count.max);
 const selected=()=>kinds[type.value];
 const radius=kind=>kind.radius||.55;
 function bind(){
  Object.assign(kinds,content.practiceEnemies);
  for(const [key,kind] of Object.entries(kinds))type.add(new Option(kind.label||kind.type,key));
  type.value='skeleton';count.value=1;
  $('enemyLess').onclick=()=>{count.stepDown();status()};
  $('enemyMore').onclick=()=>{count.stepUp();status()};
  type.onchange=count.oninput=()=>status();
  $('spawnEnemies').onclick=spawn;
  $('clearEnemies').onclick=()=>{clear();updateVitals();render();status('Practice enemies cleared.')};
  status();
 }
 function status(message,error=false){
  const n=active.length,amount=count.valueAsNumber,kind=selected();
  const valid=Number.isInteger(amount)&&amount>0&&amount<=limit;
  const disabled=damageTypes[kind.type].enabled===false;
  $('enemyTally').textContent=n+' / '+limit+' active';
  $('clearEnemies').disabled=!n;
  $('enemyLess').disabled=amount<=1;
  $('enemyMore').disabled=amount>=limit;
  $('spawnEnemies').disabled=!valid||disabled||n>=limit;
  const issue=!valid?'Choose a whole number from 1 to '+limit+'.':
   disabled?'Re-enable this type under Disable monster combat.':
   n>=limit?'Group full. Clear the group or defeat enemies to make room.':'';
  const label=$('spawnStatus');
  label.toggleAttribute('data-error',error||!message&&!!issue);
  label.textContent=message||issue||'Face open ground. Practice enemies are never saved.';
 }
 // Fan out from the character, not the orbit camera. Try the central lane
 // first, then wider arcs and alternate distances in confined places.
 function formation(kind,amount){
  const p=hero.body.position,angle=hero.body.rotation.y,r=radius(kind),points=[];
  const stones=tilesNear(p.x,p.z,36).flatMap(t=>t.stones);
  const traffic=trafficNear(hero);
  const walls=solids.filter(o=>abs(o.x-p.x)<11+o.w+o.d&&abs(o.z-p.z)<11+o.w+o.d);
  for(const door of thresholds)if(door.progress<.75)walls.push(door.gate);
  const occupied=active.map(n=>({q:n.body.position,r:radius(kinds[n.practiceKind])}));
  for(const d of [4.6,7.15,5.9,8.35,3.3,2.4]){
   for(let i=0;i<19;i++){
    const a=angle+(i%2?1:-1)*Math.ceil(i/2)*.12;
    const x=p.x+sin(a)*d,z=p.z+cos(a)*d;
    if(max(abs(x),abs(z))+r>mapLimit)continue;
    if(occupied.some(b=>hypot(b.q.x-x,b.q.z-z)<r+b.r+.32))continue;
    if(traffic.some(b=>within(b,x,z,r))||stones.some(b=>hypot(b.x-x,b.z-z)<b.w+r))continue;
    const y=roadHeight(x,z,p.y),q=V(x,y,z);
    if(y<waterAt(x,z)+.08||abs(y-elevation(x,z))>.4||abs(y-p.y)>d*.48)continue;
    if(walls.some(b=>!(y<b.minFeet||y>=b.maxFeet)&&(within(b,x,z,r)||crossing(b,p,x,z))))continue;
    if(!clearStrike(p,q,walls)||!clearPerception(p,q,p.y+1.24,y+1.24))continue;
    // Leave room under both feet. Reject a ledge or water between the
    // opponent and the player even if they can see across it.
    if([[r,0],[-r,0],[0,r],[0,-r]].some(([u,v])=>{
     const h=roadHeight(x+u,z+v,y);
     return h<=waterAt(x+u,z+v)||abs(h-y)>.45;
    }))continue;
    let last=p.y,ok=true;
    for(let t=.5;t<d;t+=.5){
     const u=p.x+t*sin(a),v=p.z+t*cos(a),h=roadHeight(u,v,last);
     if(h<=waterAt(u,v)||abs(last-h)>.42||abs(h-elevation(u,v))>.4){ok=false;break}
     last=h;
    }
    if(!ok||abs(last-y)>.42)continue;
    occupied.push({q,r});points.push(q);
    if(points.length===amount)return points;
   }
  }
  return points;
 }
 function spawn(){
  if(!battleFooting()||maneuver){
   status('Stand on foot and turn off flight or free camera before spawning.',true);return;
  }
  const kind=selected(),amount=count.valueAsNumber;
  if($('spawnEnemies').disabled||!count.checkValidity()||!Number.isInteger(amount))return status();
  const points=formation(kind,min(amount,limit-active.length));
  if(!points.length)return status('No clear ground ahead. Face an open area and try again.',true);
  const {x,y,z}=hero.body.position;
  const obstacles=nearbyTrunks.filter(b=>abs(b.x-x)<23&&abs(b.z-z)<23).map(b=>walkingBox(b,b.r));
  const area={x,z,r:21,obstacles,walkHeight:(u,v)=>roadHeight(u,v,y)};
  for(const q of points)addEnemy(type.value,kind,q,area);
  diagnostics.record('practiceSpawn',{type:kind.type,requested:amount,spawned:points.length});
  updateVitals();render();
  const size=points.length;
  status('Spawned '+size+(size<amount?' of '+amount:'')+' × '+(kind.label||kind.type)+'. '+
   (active.length===limit?'Group full. Resume to fight.':size===amount?'Add another type or resume.':'Limited clear space ahead.'));
 }
 // Reuse a bounded number of articulated rigs. Disposing individual meshes
 // would also dispose materials and geometry shared with ordinary residents.
 function addEnemy(key,kind,q,area){
  let index=1;
  while(active.some(a=>a.practiceKind===key&&a.number===index))index++;
  const name=(kind.label||kind.type)+' '+index;
  const cached=pool.get(key)?.pop();
  const n=cached||(kind.create?kind.create(q.x,q.z,name):spawnGuardian(q,kind.type,0,name));
  const p=hero.body.position;
  if(cached){world.add(n.body);if(n.ring)world.add(n.ring)}
  n.body.visible=true;n.body.position.copy(q);
  n.body.rotation.set(0,atan2(p.x-q.x,p.z-q.z),0);
  Object.assign(n,{practice:true,practiceKind:key,name,number:index,type:kind.type,
   vitals:vitals(kind.type,damageTypes[kind.type].max),path:[],area,recoil:null,space:radius(kind)*.76});
  n.vitals.ready=time+.55;
  if(n.monster){
   Object.assign(n,{home:q.clone(),lair:area,state:'chasing',lastSight:p.clone(),searchUntil:time+3.2,
    repath:0,hand:1,windup:0,leap:0,patrol:0,provoked:false,heavy:false,blows:0,impact:-100,loggedState:null});
   n.animate(0,0);
  }else{
   n.role='guard';n.job='Practice';
   registerObserver(n,{enabled:true,duel:true,power:9,weapon:'spear'});
   Object.assign(n.awareness,{alerted:true,visible:true,level:1,lastSeen:[p.x,p.z]});
   guards.push(n);beginPursuit(n);n.animate(time,0,0,0);pursuitPose(n);
  }
  active.push(n);combatants.push(n);
 }
 // Multiple test packs can converge on the same spot. Give each fighter
 // room and let a blocked chaser take the nearest open lateral step.
 function crowded(n,x,z){
  return active.some(other=>{
   if(n===other||other.vitals.downUntil)return false;
   const q=other.body.position;
   return hypot(q.x-x,q.z-z)<n.space+other.space;
  });
 }
 function move(n,dx,dz){
  const boxes=trafficNear(n),step=hypot(dx,dz);
  if(guardStep(n,dx,dz,boxes))return step;
  if(n.leap||n.recoil)return 0;
  const side=n.number%2?1:-1;
  for(const angle of [.58,-.58,1.14,-1.14,1.56,-1.56]){
   const s=sin(angle)*side,c=cos(angle);
   if(guardStep(n,c*dx+s*dz,c*dz-s*dx,boxes))return step;
  }
  return 0;
 }
 function remove(n){
  if(focusEnemy===n)focusEnemy=null;
  if(counterEnemy===n)counterEnemy=null;
  if(opponent===n)opponent=null;
  if(imminent===n)imminent=null;
  if(combatMove?.target===n)combatMove=playerStrike=queuedCut=null;
  if(!n.monster){stopPursuit(n);guards.splice(guards.indexOf(n),1)}
  active.splice(active.indexOf(n),1);
  combatants.splice(combatants.indexOf(n),1);
  if(!active.some(other=>other.area===n.area))districtsInUse.delete(n.area);
  n.area=n.lair=null;
  n.body.visible=false;world.remove(n.body);
  if(n.ring){n.ring.visible=false;world.remove(n.ring)}
  if(!pool.has(n.practiceKind))pool.set(n.practiceKind,[]);
  pool.get(n.practiceKind).push(n);
 }
 function clear(type){
  for(const n of active.slice())if(!type||n.type===type)remove(n);
 }
 function update(dt){
  for(let i=active.length-1;i>=0;i--){
   const n=active[i],v=n.vitals,p=hero.body.position;
   if(v.downUntil){
    if(time-v.hitAt>=1.5)remove(n);
    else if(n.monster)updateMonster(n,dt);
    else subduedPose(n,dt);
    continue;
   }
   if(n.monster){
    updateMonster(n,dt);
    if(n.state==='returning')remove(n);
   }else{
    const w=n.awareness;
    w.visible=seesPlayer(n);
    if(w.visible){w.lastSeen=[p.x,p.z];w.lost=0}
    else if((w.lost+=dt)>=w.rule.forget){remove(n);continue}
    pursueIntruder(n,dt);
   }
   // A lethal hit relocates the player and clears the entire group mid-tick.
   if(!active.length)return;
  }
 }
 return {active,guards,bind,status,update,clear,move,crowded};
})();

// Dev-only navigation and inspection. No extra scene objects until enabled.
const worldTools=(()=>{
 let mode='',saved,origin,lines,selection,inspect=false,collisions=false;
 const eye=V(),radius=32,ceiling=max(260,(settings.maxElevation??0)+100);
 const xyz=p=>[p.x,p.y,p.z].map(v=>v.toFixed(2)).join('  ');
 const held=id=>Number(keys.has(id));
 function bind(){
  for(const id of ['freeCamera','flight','collisions','inspectObjects']){
   const input=$(id);input.checked=false;
   input.onchange=()=>{
    if(id==='flight'||id==='freeCamera')change(input.checked?id:'');
    else if(id==='collisions')collisions=input.checked;
    else{inspect=input.checked;selection=null}
    diagnostics.record('worldTool',{id,enabled:input.checked});
    draw();
   };
  }
 }
 function landing(){
  const p=hero.body.position;
  refreshValley(p);
  for(let r=0;r<=8;r+=.5)for(let i=0;i<(r?16:1);i++){
   const x=p.x+r*cos(i*PI/8),z=p.z+r*sin(i*PI/8),y=landingHeight(x,z);
   if(max(abs(x),abs(z))>mapLimit-.5||y<waterAt(x,z)+.1||campDistance(x,z)<1.4)continue;
   if(solids.some(b=>!(y<b.minFeet||y>=b.maxFeet)&&within(b,x,z,.39))||thresholds.some(a=>within(a.gate,x,z,.4))||
    nearbyTrunks.some(b=>hypot(x-b.x,z-b.z)<b.r+.38)||
    horses.some(h=>h.parked&&within(h.bounds,x,z,.42))||coach&&within(coach.bounds,x,z,.42)||wagons.some(w=>within(w.bounds,x,z,.42)))continue;
   p.set(x,y,z);return;
  }
  p.copy(origin);
  displayMessage('No safe landing','Returned to the takeoff point.');
 }
 function change(next){
  clearInput();stopTransfer();stopManeuver();
  if(mode==='freeCamera'){yaw=saved.yaw;pitch=saved.pitch}
  if(mode==='flight')landing();
  mode='';
  pitch=clamp(pitch,-.143,1.079);
  const p=hero.body.position;
  travel(p);follow(0,true);
  if(next==='freeCamera'){
   saved={yaw,pitch};eye.copy(cam.position);
   const dir=cam.getWorldDirection(V());
   yaw=atan2(-dir.x,-dir.z);pitch=-Math.asin(clamp(dir.y,-1,1));
  }else if(next==='flight'){
   getUp();dismount();releaseCarriage();origin=p.clone();
   swimming=jumping=false;verticalSpeed=0;p.y+=1.2;
  }
  mode=next;
  $('flight').checked=mode==='flight';$('freeCamera').checked=mode==='freeCamera';
  $('gameUI').classList.toggle('devMoving',!!mode);
 }
 function move(dt,x,z){
  const free=mode==='freeCamera',p=free?eye:hero.body.position;
  const up=held('Space')-held('KeyB'),speed=(held('ShiftLeft')||held('ShiftRight')?24:7)*dt*playerSpeedMultiplier;
  const step=speed/max(1,hypot(x,z,up)),forward=z*(free?cos(pitch):1);
  p.x=clamp(p.x+step*(x*cos(yaw)+forward*sin(yaw)),-mapLimit,mapLimit);
  p.z=clamp(p.z+step*(forward*cos(yaw)-x*sin(yaw)),-mapLimit,mapLimit);
  const floorY=free?-25:max(landingHeight(p.x,p.z),waterAt(p.x,p.z))+.22;
  p.y=clamp(p.y+step*(up+(free?z*sin(pitch):0)),floorY,ceiling);
  if(!free&&(x||z))turn(hero.body,sin(atan2(x,z)+yaw),cos(atan2(x,z)+yaw),dt);
 }
 function camera(){
  const free=mode==='freeCamera';
  if(free)cam.position.copy(eye);
  else cam.position.copy(hero.body.position).add(V(0,1.6,0)).addScaledVector(V(sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch)),zoom);
  cam.rotation.set(-pitch,yaw,0,'YXZ');cam.updateMatrixWorld();
  hero.body.visible=true;$('enter').hidden=true;
 }
 // Use the same oriented footprints as movement. Trees use circular bounds.
 function nearby(p){
  const boxes=[];
  function box(b,kind,color,height=b.h,base=b.base){
   if(hypot(b.x-p.x,b.z-p.z)>radius+b.w+b.d)return;
   boxes.push({x:b.x,z:b.z,w:b.w,d:b.d,c:b.c,s:b.s,h:height,base:base??elevation(b.x,b.z),kind,color});
  }
  const house=localRoom(p),floor=house&&stairPosition(house,p.x,p.z,p.y);
  const walls=floor?.lane?house.laneWalls:floor?.level?house.walls[floor.level]:content.places.upperWalls(p)||solids;
  for(const b of walls)box(b,'Solid',0xffb94a);
  for(const a of thresholds)if(a.progress<.75)box(a.gate,'Closed door',0xff6470);
  for(const h of horses)if(h.parked)box(h.bounds,'Horse',0xff6470,2);
  if(coach)box(coach.bounds,'Carriage',0xf3bd59,2.1);
  for(const w of wagons)box(w.bounds,'Cart',0xff6470,2.1);
  for(const t of nearbyTrunks){
   const base=elevation(t.x,t.z);
   box({...t,w:t.r,d:t.r,c:1,s:0},'Tree / rock',0x66edaa,max(.2,t.top-base),base);
  }
  for(const n of combatants)if(fighting(n)){
   const q=n.body.position;
   box({x:q.x,z:q.z,w:.68,d:.68,c:1,s:0},'Enemy separation',0xff6470,1.8,q.y);
  }
  return boxes;
 }
 function wireframe(){
  if(lines)lines.visible=collisions;
  if(!collisions)return;
  if(!lines){
   lines=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.76,depthWrite:false,depthTest:false}));
   lines.frustumCulled=false;lines.renderOrder=900;world.add(lines);
  }
  const positions=[],colors=[];
  for(const b of nearby(mode==='freeCamera'?eye:hero.body.position)){
   const circle=b.kind==='Tree / rock'||b.kind==='Enemy separation',count=circle?12:4;
   const color=C(b.color);
   function pointAt(i){
    const u=b.w*(circle?cos(TAU*i/count):i%4<2?-1:1);
    const v=b.d*(circle?sin(TAU*i/count):i===1||i===2?1:-1);
    return [b.x+u*b.c+v*b.s,b.z+v*b.c-u*b.s];
   }
   for(let i=0;i<count;i++){
    const [x,z]=pointAt(i),[u,v]=pointAt(i+1),y=b.base,top=y+b.h;
    positions.push(x,y,z,u,y,v,x,top,z,u,top,v,x,y,z,x,top,z);
    for(let k=0;k<6;k++)colors.push(color.r,color.g,color.b);
   }
  }
  const geo=lines.geometry;
  if(!geo.attributes.position||geo.attributes.position.array.length<positions.length){
   geo.dispose();
   for(const name of ['position','color'])geo.setAttribute(name,new T.BufferAttribute(new Float32Array(max(300,positions.length*2)),3).setUsage(T.DynamicDrawUsage));
  }
  for(const [name,data] of [['position',positions],['color',colors]]){
   const attr=geo.attributes[name];attr.array.set(data);attr.needsUpdate=true;
  }
  geo.setDrawRange(0,positions.length/3);
 }
 // Visibility also affects AI and traffic. Reveal distant actors for the
 // detached view only, then restore their simulation visibility.
 function withView(fn){
  if(mode!=='freeCamera')return fn();
  const added=[];
  function reveal(o){if(!o.visible){added.push(o);o.visible=true}}
  for(const n of npcs){
   if(n.dormant||n.vitals?.downUntil||n.body.position.distanceToSquared(eye)>70*70)continue;
   reveal(n.body);
   if(n.carriage)reveal(n.carriage.root);
  }
  try{return fn()}finally{for(const o of added)o.visible=false}
 }
 function pickAt(e){
  const rect=canvas.getBoundingClientRect(),ray=new T.Raycaster();
  ray.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},cam);
  ray.far=120;
  const hits=[];
  withView(()=>world.traverseVisible(o=>{
   if(!o.isMesh||o.material?.transparent||o.material===wildGrass)return;
   o.raycast(ray,hits);
  }));
  const hit=hits.sort((a,b)=>a.distance-b.distance)[0];
  if(!hit){selection=null;return}
  const chain=[];
  for(let o=hit.object;o;o=o.parent)chain.push(o);
  const actor=[hero,...npcs,...enemySpawner.active].find(n=>chain.includes(n.body));
  const resource=resources.find(n=>chain.includes(n.g)),site=content.places.sites.find(s=>chain.includes(s.root));
  const horse=horses.find(h=>chain.includes(h.model)),p=hit.point;
  const box=nearby(p).find(b=>within(b,p.x,p.z,.11)&&p.y>=b.base-.12&&p.y<=b.base+b.h+.15);
  const hotspot=spots.find(a=>typeof a.label==='string'&&hypot(a.x-p.x,a.z-p.z)<1.1);
  const name=actor===hero?'Player':actor?.name||items[resource?.id]?.name||resource?.id||
    (horse&&content.story.horseNames[horse.index])||hotspot?.label||site?.name||(campRoot&&chain.includes(campRoot)?campOrigin.name:Array.from(residentTiles).some(t=>t.land===hit.object)?'Terrain':hit.object.isInstancedMesh?'Scenery':'World mesh');
  selection={name,point:p,actor,resource,box,id:hit.object.id,instance:hit.instanceId,geometry:hit.object.geometry.type,material:hit.object.material.type};
  diagnostics.record('inspect',{name,id:selection.id,position:p.toArray()});
 }
 function describe(){
  if(!selection)return '';
  const {name,actor,resource,point,box,id,instance,geometry,material}=selection;
  const pos=actor?.body.position||resource?.g.position||point;
  const rows=[name+'  #'+id+(instance!=null?' / '+instance:''),(actor||resource?'Position':'Hit XYZ')+'  '+xyz(pos)];
  if(actor){
   if(actor!==hero){
    const state=npcView.describe(actor);rows.push([actor.job,state.action,state.reason].filter(Boolean).join(' · '));
   }
   if(actor.vitals)rows.push('HP '+actor.vitals.current+' / '+actor.vitals.max);
  }else if(resource)rows.push(resource.empty?'Empty':resource.ready>worldHours()?'Depleted':'Available');
  else rows.push(geometry+' · '+material.replace('Mesh','').replace('Material',''));
  if(box)rows.push(box.kind+'  '+[box.w*2,box.h,box.d*2].map(n=>n.toFixed(2)).join(' × ')+' m');
  return rows.join('\n');
 }
 function draw(){
  if(!mode&&!inspect&&!collisions&&!lines?.visible&&!$('worldReadout').textContent)return;
  const marker=$('inspectPoint');
  marker.hidden=true;
  if(selection){
   const {actor,point}=selection;
   const projected=actor?actor.body.position.clone().add(V(0,actor.pet?.35:1,0)):point.clone();
   projected.project(cam);
   if(abs(projected.x)<1&&abs(projected.y)<1&&abs(projected.z)<1){
    marker.hidden=false;
    marker.style.left=(projected.x+1)*50+'%';
    marker.style.top=(1-projected.y)*50+'%';
   }
  }
  wireframe();
  const hints=[];
  if(mode)hints.push((mode==='flight'?'Flight':'Camera  '+xyz(eye))+'  ·  '+keyLabel('Space')+' up  /  '+keyLabel('KeyB')+' down  /  '+keyLabel('ShiftLeft')+' fast');
  if(collisions)hints.push('Gold · solids    Green · trees / rocks    Red · doors / traffic / enemies');
  if(inspect)hints.push('Right-click to inspect'+(selection?'  ·  Right-click sky to clear\n'+describe():''));
  const text=hints.join('\n'),panel=$('worldReadout');
  if(panel.textContent!==text)panel.textContent=text;
  panel.hidden=!text;
 }
 return {bind,draw,move,camera,pickAt,describe,withView,get moving(){return !!mode},get viewpoint(){return stage.dataset.scene==='intro'?cam.position:mode==='freeCamera'?eye:hero.body.position},get free(){return mode==='freeCamera'},get inspecting(){return inspect},stop(){if(mode)change('')}};
})();

// Resolution scales the capped WebGL drawing buffer, never the HUD.
const graphics=(()=>{
 const key='dawnmere.graphics.v1';
 const presets={
  Performance:{scale:80,adaptive:true,cap:60,shadows:0,reflections:0,distance:208,foliage:34},
  Balanced:{scale:100,adaptive:true,cap:60,shadows:2048,reflections:4,distance:272,foliage:63},
  Quality:{scale:120,adaptive:false,cap:60,shadows:2048,reflections:2,distance:340,foliage:82}
 };
 const defaults={...presets.Balanced,fps:true},settings={...defaults};
 const options={
  cap:[[30,'30 FPS'],[60,'60 FPS'],[0,'Display rate']],
  shadows:[[0,'Off'],[1024,'Medium'],[2048,'High']],
  reflections:[[0,'Sky only'],[8,'Low'],[4,'Medium'],[2,'High']],
  distance:[[208,'Near'],[272,'Standard'],[340,'Far']],
  foliage:[[34,'Reduced'],[63,'Standard'],[82,'Extended']]
 };
 try{
  const saved=JSON.parse(localStorage.getItem(key));
  for(const name in defaults){
   const value=saved?.[name];
   if(options[name]?options[name].some(([n])=>n===value):
    name==='scale'?Number.isInteger(value)&&value>=60&&value<=120&&value%10===0:typeof value==='boolean')settings[name]=value;
  }
 }catch{}
 function pixelRatio(){
  return min(devicePixelRatio,1.66,sqrt(2350000/(innerWidth*innerHeight)))*settings.scale/100*quality;
 }
 let due=0;
 function ready(now){
  if(!settings.cap)return true;
  if(now<due-1)return false;
  const period=1000/settings.cap;
  due=(now-due>period*.5?now:due)+period;
  return true;
 }
 function shadows(){
  const size=settings.shadows;
  shadowTexture=null;
  sun.castShadow=renderer.shadowMap.enabled=!!size;
  if(sun.shadow.mapSize.x!==size){
   sun.shadow.map?.dispose();sun.shadow.map=null;
   sun.shadow.mapSize.set(size||1024,size||1024);
  }
 }
 function update(){
  const selected=Object.keys(presets).find(p=>Object.entries(presets[p]).every(([k,v])=>v===settings[k]));
  for(const b of $('graphicsPresets').children)b.setAttribute('aria-pressed',String(b.textContent===selected));
  for(const name in defaults){
   const input=$('gfx-'+name);
   if(input.type==='checkbox')input.checked=settings[name];
   else input.value=settings[name];
  }
  $('gfxScale').textContent=settings.scale+'%';
  $('fps').hidden=!settings.fps;
  const ratio=pixelRatio();
  $('graphicsStatus').textContent=(selected||'Custom')+'   ·   '+floor(innerWidth*ratio)+' × '+floor(innerHeight*ratio)+' px'+(settings.adaptive?'   ·   Adaptive':'');
 }
 function apply(changes){
  Object.assign(settings,changes);
  if('scale' in changes||'adaptive' in changes||'cap' in changes){
   quality=1;avg=.017;lastResize=time;due=0;
  }
  if(renderer){
   shadows();resize();
   if('distance' in changes||'foliage' in changes){
    lastTile='';refreshValley(worldTools.viewpoint);
   }
   if(mode==='play')render();
  }
  update();
  try{localStorage.setItem(key,JSON.stringify(settings))}
  catch{$('graphicsStatus').textContent+=' · Session only'}
 }
 function bind(){
  for(const [name,values] of Object.entries(options)){
   for(const [value,title] of values)$('gfx-'+name).add(new Option(title,value));
  }
  for(const name in defaults){
   const input=$('gfx-'+name);
   input.onchange=()=>apply({[name]:input.type==='checkbox'?input.checked:Number(input.value)});
  }
  $('gfx-scale').oninput=e=>$('gfxScale').textContent=e.target.value+'%';
  for(const [name,values] of Object.entries(presets)){
   const button=document.createElement('button');button.textContent=name;
   button.onclick=()=>apply(values);$('graphicsPresets').append(button);
  }
  $('resetGraphics').onclick=()=>apply(defaults);
  $('fromGraphics').onclick=closeDialog;
  $('showGraphics').onclick=$('pauseGraphics').onclick=()=>{
   update();showPanel('graphics','Graphics & performance');panel.scrollTop=0;
  };
  update();
  addEventListener('resize',()=>{if(lastPanel==='graphics')update()});
 }
 return {settings,bind,ready,shadows,pixelRatio};
})();

// The camera tours the real valley. Animation time is independent of play time.
const opening=(()=>{
 const key=storageKey('opening.seen.v1');
 let seen=false,shots,elapsed=0,last=0,index=-1,exiting=false;
 try{seen=localStorage.getItem(key)==='yes'}catch{}
 function bind(){
  $('skipIntro').onclick=skip;
  $('watchIntro').hidden=!seen;
  $('watchIntro').onclick=()=>start(true);
 }
 function begin(){
  shots=content.openingShots();elapsed=last=0;index=-1;exiting=false;
  clearInput();mode='intro';stage.dataset.scene='intro';
  $('mainMenu').hidden=$('watchIntro').hidden=true;
  $('cinema').hidden=false;$('loading').textContent='';
  $('veil').classList.remove('cover');
  requestAnimationFrame(advanceShot);
 }
 // Use a few residents as extras without changing their normal routes.
 const walkers=[];
 function market(shot,t,dt){
  if(!walkers.length){
   for(const [name,x,z,endX,endZ] of shot.walkers){
    const n=npcs.find(a=>a.name===name);
    if(n)walkers.push({n,x,z,dx:endX-x,dz:endZ-z,home:n.body.position.clone(),angle:n.body.rotation.y});
   }
  }
  for(const {n,x,z,dx,dz} of walkers){
   const u=t/shot.seconds,speed=hypot(dx,dz)/shot.seconds;
   n.body.position.set(x+u*dx,elevation(x+u*dx,z+u*dz),z+u*dz);
   n.body.rotation.y=atan2(dx,dz);
   n.animate(elapsed,dt,speed*dt,speed);
  }
 }
 function restoreResidents(){
  for(const {n,home,angle} of walkers){
   n.body.position.copy(home);n.body.rotation.y=angle;n.animate(0,1,0,0);
  }
  walkers.length=0;
 }
 function draw(shot,i,t,dt){
  const u=t/shot.seconds,portrait=i===shots.length-1;
  // Decelerate into the final portrait. Other shots travel at an even pace.
  const fraction=portrait?1-(1-u)**2:u;
  cam.position.copy(shot.path.getPointAt(fraction));
  const look=shot.look.getPointAt(fraction);
  if(generation&&!portrait){
   // Scenic flyovers clear changed elevations. Keep the low urban and lake passes.
   const p=cam.position;
   const lift=max(0,elevation(p.x,p.z)+(shot.clearance??16)-p.y);
   p.y+=lift;look.y+=lift;
  }
  cam.lookAt(look);
  cam.fov=shot.fov;cam.updateProjectionMatrix();cam.updateMatrixWorld();
  refreshValley(cam.position);
  sun.target.position.copy(cam.position);
  sun.position.copy(cam.position).addScaledVector(climate.direction,45);
  waterTime.value=elapsed;climate.wind+=dt;
  hero.animate(elapsed,dt,0,0);
  if(portrait){
   hero.rig.head.rotation.y*=1-smooth(.2,.8,u);
   hero.rig.head.rotation.x-=.055*smooth(.2,.8,u);
  }
  for(const n of npcs)if(n.role&&!walkers.some(w=>w.n===n)&&n.body.position.distanceToSquared(cam.position)<45*45)n.animate(elapsed,dt,0,0);
  if(shot.walkers)market(shot,t,dt);
  for(const animate of animations)animate(elapsed,0);
  frameN++;drawScene(true);sound.update();
  const length=portrait?1.05:.33;
  $('introFade').style.opacity=String(1-min(smooth(0,i===0?.85:.34,t),smooth(0,length,shot.seconds-t)));
  $('introPlace').style.opacity=String(smooth(.35,1,t)*(1-smooth(2.8,3.9,t)));
 }
 function advanceShot(now){
  if(mode!=='intro'||exiting)return;
  if(document.hidden){last=0;requestAnimationFrame(advanceShot);return}
  if(!graphics.ready(now)){requestAnimationFrame(advanceShot);return}
  const dt=last?min(.125,(now-last)/1000):0;
  last=now;elapsed+=dt;
  let t=elapsed,i=0;
  while(i<shots.length&&t>=shots[i].seconds)t-=shots[i++].seconds;
  if(i===shots.length){finish();return}
  try{
   if(i!==index){
    index=i;$('introPlace').textContent=shots[i].name;
    sound.phrase(i);
   }
   draw(shots[i],i,t,dt);requestAnimationFrame(advanceShot);
  }catch(e){diagnostics.failure(e,'opening');finish()}
 }
 function finish(){
  if(exiting)return;
  exiting=true;sound.endPhrase();restoreResidents();
  $('cinema').hidden=true;$('veil').classList.add('cover');
  seen=true;
  try{localStorage.setItem(key,'yes')}catch{}
  // Hold a black frame while restoring the normal camera and starting area.
  setTimeout(enterPlay,390);
 }
 function skip(){if(mode==='intro')finish()}
 return {bind,begin,skip,get seen(){return seen}};
})();

// The simulation uses fast array references. Only permanent IDs cross the save boundary.
const worldState=(()=>{
 const version=2,collections=['actors','doors','nodes','caches','horses','carts','wildlife'];
 const incompatible='This save belongs to a different world version.';
 const id=k=>typeof k==='string'&&/^[a-z0-9][a-z0-9._-]{0,119}$/.test(k)&&!Object.hasOwn(Object.prototype,k)&&k!=='prototype';
 const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 function check(ok,reason='Invalid save data.'){if(!ok)throw Error(reason)}
 function order(){
  const keys=list=>list.map(o=>o.saveId);
  const ids={
   actors:keys(npcs),doors:keys(thresholds),nodes:keys(resources),caches:keys(minerCaches),
   horses:keys(horses),carts:wagons.map(w=>w.driver.saveId),wildlife:keys(herds),seats:keys(publicSeats),
   quests:content.story.quests.map(q=>q[3]),metIds:content.story.horseIds
  };
  const places=Object.fromEntries(content.persistence.places());
  for(const [name,list] of Object.entries({...ids,places:Object.values(places)}))
   check(list.every(id)&&new Set(list).size===list.length,'Missing or duplicate save ID in '+name);
  return {...ids,places};
 }
 function init(){
  for(const n of npcs){
   n.saveId??=content.persistence.actor(n);
   n.saveOrigin=n.body.position.toArray();
  }
 }
 function encode(raw,ids){
  const s={...raw,version,worldId:settings.id};
  for(const key of collections){
   const values=raw[key];
   check(Array.isArray(values)&&values.length===ids[key].length,incompatible);
   s[key]=Object.fromEntries(ids[key].map((k,i)=>[k,values[i]]));
  }
  s.quest=ids.quests[raw.quest]??null;
  for(const key of ['accepted','done'])s[key]=raw[key].map(i=>ids.quests[i]);
  s.met=raw.met.map(i=>(ids.metIds||ids.horses)[i]);
  s.discovered=raw.discovered.map(label=>ids.places[label]).filter(id);
  for(const key of ['mount','lastHorse'])s[key]=ids.horses[raw[key]]??null;
  if(raw.rest)s.rest={...raw.rest,item:raw.rest.sleeping?raw.rest.item:ids.seats[raw.rest.item]};
  return s;
 }
 function upgrade(s){
  check(record(s));
  const legacy=s.version===undefined||s.version===1;
  check(s.worldId===settings.id||(legacy&&s.worldId===undefined&&settings.legacyStorage),'This save belongs to another world.');
  if(legacy){
   const ids=content.persistence.legacyOrder;
   check(ids&&Array.isArray(s.actors)&&s.actors.every((a,i)=>a.name===ids.names[i]),incompatible);
   content.persistence.upgradeLegacy?.(s);
   s=encode(s,ids);
  }
  check(s.version===version,incompatible);
  validate(s);
  return s;
 }
 // Validate before touching browser storage or any live scene objects.
 function validate(s){
  const num=Number.isFinite,integer=n=>Number.isSafeInteger(n)&&n>=0;
  const tuple=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(num);
  const pose=o=>record(o)&&tuple(o.p,3)&&num(o.a);
  const bool=x=>typeof x==='boolean';
  const string=x=>typeof x==='string'&&x.length<=200;
  const item=k=>typeof k==='string'&&Object.hasOwn(items,k);
  const table=t=>record(t)&&Object.entries(t).every(([k,n])=>item(k)&&integer(n));
  const loot=c=>record(c)&&(c.taken==null||bool(c.taken))&&(c.refill==null||bool(c.refill))&&integer(c.coins)&&Array.isArray(c.contents)&&c.contents.every(item);
  const health=v=>record(v)&&string(v.type)&&v.max>0&&[v.max,v.current,v.downUntil,v.hitAt,v.swingAt,v.ready].every(num)&&
   [v.parryAt,v.stunUntil,v.openUntil].every(t=>t==null||num(t));
  check(integer(s.date)&&s.date<=8640000000000000&&string(s.area)&&string(s.clock)&&pose(s.player)&&health(s.hp));
  check([s.time,s.seed,s.extra,s.wind,s.wet,s.yaw,s.pitch,s.zoom,s.stamina,s.verticalSpeed].every(num));
  check([s.winded,s.room,s.jumping,s.swimming,s.chest,s.tempered].every(bool));
  check(integer(s.crowns)&&integer(s.carryLimit)&&table(s.counts)&&table(s.potions)&&integer(s.potions.red)&&integer(s.potions.green));
  check(record(s.worn)&&Object.keys(s.worn).length===Object.keys(slots).length&&Object.keys(slots).every(k=>
   s.worn[k]===null||item(s.worn[k])&&items[s.worn[k]].slot===(k==='secondary'?'weapon':k)));
  check(Array.isArray(s.backpack)&&s.backpack.length<=256&&s.backpack.every(k=>k===null||item(k)));
  if(s.questCounts!==undefined)check(record(s.questCounts)&&Object.entries(s.questCounts).every(([key,count])=>id(key)&&integer(count)));
  for(const k of ['accepted','done','met','discovered'])check(Array.isArray(s[k])&&s[k].every(id));
  for(const k of ['quest','mount','lastHorse'])check(s[k]===null||id(s[k]));
  if(s.coach!=null)check(pose(s.coach)&&abs(s.coach.p[0])<mapLimit&&abs(s.coach.p[2])<mapLimit);
  if(s.aboard!=null){
   check(!s.mount&&!s.rest&&!s.jumping&&!s.swimming&&!s.room);
   check(s.aboard==='personal'?!!s.coach:id(s.aboard)&&record(s.carts)&&Object.hasOwn(s.carts,s.aboard));
  }
  if(content.vessel){
   check(content.vessel.valid(s.vessel));
   if(s.vessel.active)check(!s.mount&&!s.rest&&!s.aboard&&!s.jumping&&!s.swimming&&!s.room);
  }
  const r=s.rest;
  check(r===null||record(r)&&id(r.item)&&bool(r.sleeping)&&tuple(r.position,3)&&[r.angle,r.yaw,r.pitch,r.zoom].every(num));
  for(const k of collections)check(record(s[k])&&Object.keys(s[k]).every(id),incompatible);
  for(const d of Object.values(s.doors))check(Array.isArray(d)&&bool(d[0])&&num(d[1])&&(d[2]==null||bool(d[2])));
  for(const c of Object.values(s.caches))check(loot(c));
  for(const [k,n] of Object.entries(s.nodes))check(k.startsWith('coffer.')?loot(n):num(n));
  for(const h of Object.values(s.horses))check(pose(h)&&bool(h.parked));
  for(const w of Object.values(s.carts))check(tuple(w,2)&&w[0]>=0);
  for(const a of Object.values(s.wildlife))check(record(a)&&[a.x,a.z,a.heading].every(num)&&(a.stride==null||num(a.stride)));
  for(const a of Object.values(s.actors)){
   check(pose(a)&&health(a.vitals)&&(a.origin==null||tuple(a.origin,3)));
   if(a.pursuit!=null){
    const s=a.pursuit;
    check(record(s)&&tuple(s.point,3)&&[s.until,s.windup,s.leap,s.hand].every(num)&&integer(s.blows)&&bool(s.heavy));
   }
   if(a.awareness!=null){
    const w=a.awareness;
    check(record(w)&&bool(w.alerted)&&[w.level,w.lost,w.windup].every(v=>num(v)&&v>=0)&&w.level<=1);
    check(w.alerted?w.level===1&&tuple(w.lastSeen,2):!w.windup&&w.lastSeen==null);
    check((w.heard==null||tuple(w.heard,2))&&(w.blows==null||integer(w.blows)));
    check([w.heavy,w.braced].every(v=>v==null||bool(v)));
    check([w.parryUntil,w.evadeUntil,w.stepX,w.stepZ,w.listenUntil].every(v=>v==null||num(v)));
   }
   check(a.stock==null||table(a.stock));check(a.buyback==null||table(a.buyback));
   check(a.stockDay==null||a.stock!=null);
   check(a.path==null||Array.isArray(a.path)&&a.path.every(p=>tuple(p,2)));
   check(a.plan==null||tuple(a.plan,2));
   for(const k of ['task','state'])check(a[k]==null||string(a[k]));
   check(a.index==null||integer(a.index));
   for(const k of ['patrol','last','stops','wait','speed','stockDay','stopTime','handover','retryPlan','nextChat','chatEnd'])
    check(a[k]==null||num(a[k]));
  }
 }
 function decode(input,defaults){
  const saved=upgrade(input),ids=order(),s={...saved};
  for(const key of collections){
   s[key]=ids[key].map(k=>{
    const base=defaults[key][k],v=saved[key][k]??base;
    if(key==='nodes')check(typeof v===typeof base,incompatible);
    if(key!=='actors')return v;
    if(v.vitals.type!==base.vitals.type)return base;
    // Keep progress, but discard a route if the designer moved its starting point.
    if(v.origin&&v.origin.some((x,i)=>Math.abs(x-base.origin[i])>.01))
     return {...base,stock:v.stock,stockDay:v.stockDay,buyback:v.buyback,vitals:v.vitals};
    return {...base,...v,path:v.path??base.path,index:v.index??base.index,patrol:v.patrol??base.patrol};
   });
  }
  npcs.forEach((n,i)=>{
   const a=s.actors[i];
   if(n.route&&a.index>=n.route.length)a.index=0;
   if(n.role&&(!Number.isInteger(a.last)||a.last< -1||a.last>=n.patrol.length))a.last=-1;
  });
  const indices=(list,keys)=>list.map(k=>keys.indexOf(k)).filter(i=>i>=0);
  s.quest=ids.quests.indexOf(saved.quest);
  for(const key of ['accepted','done'])s[key]=indices(saved[key],ids.quests);
  s.met=indices(saved.met,ids.metIds);
  const labels=new Map(Object.entries(ids.places).map(([name,key])=>[key,name]));
  s.discovered=saved.discovered.map(key=>labels.get(key)).filter(Boolean);
  for(const key of ['mount','lastHorse'])s[key]=ids.horses.indexOf(saved[key]);
  if(s.rest){
   const item=s.rest.sleeping?s.rest.item:ids.seats.indexOf(s.rest.item);
   if(s.rest.sleeping?!home.beds.has(item):item<0){
    const {position,angle,yaw,pitch,zoom}=s.rest;
    Object.assign(s,{rest:null,player:{p:position,a:angle},yaw,pitch,zoom});
   }else s.rest={...s.rest,item};
  }
  s.counts={...defaults.counts,...saved.counts};
  if(s.mount>=0)check(!s.horses[s.mount].parked&&!s.rest);
  return s;
 }
 return {version,init,upgrade,capture:raw=>encode(raw,order()),decode};
})();

// Persist only simulation data. Scene nodes, materials and input belong to this page.
const saves=(()=>{
 const fields='state task started wait speed path plan stops last index stockDay stock buyback sleeping seated stopTime provoked dormant handover retryPlan nextChat chatEnd vitals'.split(' ');
 const names=['Autosave','Slot 1','Slot 2','Slot 3'];
 const key=(i,v=worldState.version)=>storageKey('save.v'+v+'.'+i);
 let initial,next=30,failed=false;
 function pose(o){return {p:o.position.toArray(),a:o.rotation.y}}
 function place(o,s){o.position.fromArray(s.p);o.rotation.y=s.a}
 function snapshot(){
  return worldState.capture({
   worldId:settings.id,date:Date.now(),area:$('area').lastElementChild.textContent,clock:gameClock(),
   time,seed,extra:climate.extraHours,wind:climate.wind,wet:wetness.value,
   // A saved climb or vault resumes at its last safe footing.
   player:maneuver?.to?{p:maneuver.from.toArray(),a:hero.body.rotation.y}:
    boarding?.transfer?{p:boarding.anchor.toArray(),a:boarding.angle}:pose(hero.body),
   hp:maneuver?.to?{...hero.vitals,ready:time}:hero.vitals,yaw,pitch,zoom,stamina,winded,room,jumping,verticalSpeed,swimming,
   rest:resting&&{...resting,item:resting.sleeping?beds.get(resting.item).id:publicSeats.findIndex(b=>b.item===resting.item),position:resting.position.toArray()},
   worn,backpack,potions,counts,crowns,carryLimit,tempered:items.sword.power>24,
   quest,questCounts:Object.fromEntries(questCounts),accepted:[...accepted],done:[...done],met:[...met],discovered:[...discovered],
   chest:!!openChest.userData.open,doors:thresholds.map(d=>[d.open,d.progress,d.business]),
   caches:minerCaches.map(m=>m.cache),
   nodes:resources.map(n=>n.cache?n.cache:n.ready),
   ...(content.vessel?{vessel:content.vessel.capture()}:{}),
   ...saveCarriage(),mount:horses.indexOf(mount),lastHorse:horses.indexOf(lastHorse),
   horses:horses.map(h=>({...((boarding?.horse===h&&!boarding.transfer&&boarding.stallPose)||pose(h.model)),parked:h.parked})),
   actors:npcs.map(n=>{
    const a={...pose(n.body),name:n.name,origin:n.saveOrigin};
    for(const k of fields)a[k]=n[k];
    if(n.monster){
     a.patrol=n.patrol;
     if(n.lastSight&&n.state==='chasing')a.pursuit={point:n.lastSight.toArray(),until:n.searchUntil,blows:n.blows||0,
      heavy:!!n.heavy,windup:n.windup,leap:n.leap||0,hand:n.hand};
    }
    if(n.awareness)a.awareness=saveAwareness(n.awareness);
    return a;
   }),
   carts:wagons.map(w=>[w.distance,w.speed]),
   wildlife:herds.map(({x,z,heading,stride})=>({x,z,heading,stride}))
  });
 }
 function restore(s){
  // Actors keep mutable paths, inventories and health. Playing after a
  // restore must never edit the snapshot held by the slot picker.
  s=worldState.decode(structuredClone(s),JSON.parse(initial));
  worldTools.stop();clearInput();stopTransfer();stopManeuver();releaseCarriage();tracks.reset();
  ({time,seed,yaw,pitch,zoom,stamina,winded,room,jumping,verticalSpeed,swimming,quest,crowns,carryLimit}=s);
  next=time+30;lastResize=time;clearCombat();hintEnd=toastEnd=0;$('toast').hidden=true;
  climate.extraHours=s.extra;climate.wind=s.wind;wetness.value=s.wet;
  nextFlash=0;flashAt=-100;thunderAt=Infinity;
  place(hero.body,s.player);Object.assign(hero.vitals,s.hp);applyDevVitals();
  resting=s.rest&&{...s.rest,item:s.rest.sleeping?home.beds.get(s.rest.item):publicSeats[s.rest.item].item,position:V().fromArray(s.rest.position)};
  if(resting?.sleeping)lieOnBed(resting.item);
  for(const k of Object.keys(counts))delete counts[k];
  Object.assign(counts,s.counts);Object.assign(worn,s.worn);Object.assign(potions,s.potions);
  backpack.splice(0,backpack.length,...s.backpack);
  Object.assign(items.sword,s.tempered?{name:'Tempered sword',power:32,value:135}:{name:'Arming sword',power:24,value:65});
  for(const [k,set] of Object.entries({accepted,done,met,discovered})){
   set.clear();for(const id of s[k])set.add(id);
  }
  questCounts.clear();
  for(const [id,count] of Object.entries(s.questCounts||{}))questCounts.set(id,count);
  openChest.userData.open=s.chest;openChest.rotation.x=s.chest?-1.27:0;
  thresholds.forEach((d,i)=>{[d.open,d.progress,d.business]=s.doors[i];d.business??=undefined;d.passing=false;d.pose()});
  minerCaches.forEach(({cache,lid},i)=>{
   Object.assign(cache,{taken:false},s.caches[i]);lid.rotation.x=cache.taken?-1.34:0;
  });
  resources.forEach((n,i)=>{
   if(!n.cache){n.ready=s.nodes[i];return}
   Object.assign(n.cache,s.nodes[i]);n.empty=!n.cache.contents.length;n.lid.rotation.x=n.empty?-1.47:0;
  });
  mount=horses[s.mount]||null;lastHorse=horses[s.lastHorse]||null;
  horses.forEach((h,i)=>{
   const data=s.horses[i];
   h.stepAside=h.lastSafe=h.lastCheck=null;h.runningSpeed=0;
   if(data.parked){park(h,data.p[0],data.p[2],data.a,data.p[1]);return}
   h.parked=false;h.model.visible=true;
   (h===mount?world:h.stall).add(h.model);place(h.model,data);
   animateHorse(h,0,0,0);
  });
  npcs.forEach((n,i)=>{
   const a=s.actors[i];place(n.body,a);
   for(const k of fields)n[k]=a[k];
   n.chat=n.detour=n.verge=n.threat=n.recoil=n.resume=null;
   n.pendingTime=0;n.nextStep=null;
   if(n.awareness)restoreAwareness(n,a.awareness);
   n.delay=n.repath=n.windup=n.leap=n.stalled=n.blocked=0;
   if(n.monster){
    n.patrol=a.patrol;n.body.rotation.x=0;if(n.ring)n.ring.visible=false;
    const chase=a.pursuit;
    n.lastSight=chase?V(...chase.point):null;n.searchUntil=chase?.until||0;
    n.blows=chase?.blows||0;n.heavy=!!chase?.heavy;
    n.windup=chase?.windup||0;n.leap=chase?.leap||0;n.hand=chase?.hand||1;
   }
  });
  wagons.forEach((w,i)=>{[w.distance,w.speed]=s.carts[i];drive(w,0)});
  loadCarriage(s);
  content.vessel?.restore(s.vessel);
  herds.forEach((a,i)=>{
   const {x,z,heading,stride}=s.wildlife[i];
   Object.assign(a,{x,z,heading,stride});
  });
  stage.dataset.scene=room?'inside':'outside';
  content.story.resume?.();
  showAwareness();
  travel(hero.body.position);updateClimate(time,0);syncGear();taskPanel();updateVitals();
  if(aboard||mount){
   hero.animate(time,0,0,0);
   if(aboard)poseCoach(aboard,hero,!aboard.driver);
   playerSwing();combatPose();
  }
  follow(0,true);updateAction();updateNavigation();
 }
 // Each slot is a single atomic storage write. Check integrity before using its data.
 function checksum(str){
  let h=2166136261;
  for(let i=0;i<str.length;i++)h=Math.imul(h^str.charCodeAt(i),16777619);
  return h;
 }
 function packSave(save){
  const data=JSON.stringify(save);
  return JSON.stringify({data,hash:checksum(data)});
 }
 function unpack(raw){
  const {data,hash}=JSON.parse(raw);
  if(typeof data!=='string'||checksum(data)!==hash)throw Error('The save file is damaged.');
  return worldState.upgrade(JSON.parse(data,(k,v)=>{
   if(['__proto__','constructor','prototype'].includes(k))throw Error('Invalid save data.');
   return v;
  }));
 }
 function read(i){
  try{
   // Keep the original v1 slot as a fallback until the first v2 write.
   const raw=localStorage.getItem(key(i))??localStorage.getItem(key(i,1));
   return raw===null?null:unpack(raw);
  }catch{return {error:true}}
 }
 function latest(){
  return names.map((_,i)=>read(i)).filter(s=>s&&!s.error).sort((a,b)=>b.date-a.date)[0];
 }
 function write(i){
  try{
   const raw=packSave(snapshot());
   unpack(raw);
   localStorage.setItem(key(i),raw);
   failed=false;return true;
  }catch(e){diagnostics.failure(e,'save');return false}
 }
 const unavailable='Could not save. Check browser storage and free space.';
 function auto(){
  if(mode!=='play'||worldTools.moving)return;
  next=time+30;
  if(!write(0)&&!failed){failed=true;displayMessage('Autosave failed',unavailable,5)}
 }
 function load(s){
  if(mode==='menu'){
   if(world&&!confirm('Load this game and replace your current autosave?'))return;
   closeDialog();start(false,s);return
  }
  try{
   restore(s);lastPanel='';closeDialog();auto();
  }catch(e){$('saveStatus').textContent=e.message;diagnostics.failure(e,'load')}
 }
 function exportSlot(i,s){
  const a=document.createElement('a');
  a.download=settings.name+' - '+settings.engine+'-'+names[i].replace(' ','-')+'-'+new Date(s.date).toISOString().replaceAll(':','-')+'.json';
  a.href=URL.createObjectURL(new Blob([packSave(s)],{type:'application/json'}));
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 }
 function importSlot(i){
  const input=document.createElement('input');
  input.type='file';input.accept='.json,application/json';
  input.onchange=async()=>{
   const file=input.files[0];
   if(!file)return;
   try{
    if(file.size>2*1024*1024)throw Error('File exceeds 2 MB.');
    const save=unpack(await file.text());
    if($('saves').hidden||!panel.open)return;
    const label=names[i];
    if(read(i)&&!confirm('Replace '+label+' with the backup from '+save.area+'?'))return;
    try{localStorage.setItem(key(i),packSave(save))}catch{throw Error(unavailable)}
    $('start').querySelector('span').textContent='Continue';
    show('Imported into '+label+'. Select Load to play this save.');
   }catch(e){$('saveStatus').textContent='Import failed. '+(e instanceof SyntaxError?'Choose a JSON save for this world.':e.message)}
  };
  input.click();
 }
 function show(message){
  const playing=mode==='play',rows=$('saveRows');
  rows.replaceChildren();
  names.forEach((name,i)=>{
   const s=read(i),row=document.createElement('div'),label=document.createElement('div'),info=document.createElement('small');
   label.textContent=name;info.textContent=!s?'Empty':s.error?'Unavailable':s.area+' · '+s.clock+' · '+new Date(s.date).toLocaleString();
   label.append(info);row.append(label);rows.append(row);
   function button(text,action){
    const b=document.createElement('button');b.textContent=text;b.onclick=action;
    b.setAttribute('aria-label',text+' '+name);row.append(b);
   }
   if(i&&playing&&!worldTools.moving)button('Save',()=>{
    if(!s||confirm('Overwrite '+name+'?'))show(write(i)?'Saved to '+name+'.':unavailable);
   });
   if(s&&!s.error)button('Load',()=>{
    if(!playing||confirm('Load '+name+'? Unsaved progress will be lost and autosave will resume here.'))load(s);
   });
   if(s&&!s.error)button('Export',()=>exportSlot(i,s));
   if(i)button('Import',()=>importSlot(i));
  });
  $('newJourney').hidden=playing;
  $('saveStatus').textContent=message||(worldTools.moving?'Exit flight or free camera to save.':'Autosaves in this browser every 30 seconds and when you leave. Export a file to keep a backup.');
  showPanel('saves',playing?'Save & load':'Load game');
 }
 function bind(){
  if(latest())$('start').querySelector('span').textContent='Continue';
  $('manageSaves').onclick=$('pauseSaves').onclick=()=>show();
  $('fromSaves').onclick=closeDialog;
  $('newJourney').onclick=()=>{
   if(!confirm('Start a new game? This replaces your autosave. Manual saves are kept.'))return;
   closeDialog();start(false,initial?JSON.parse(initial):null);
  };
  addEventListener('pagehide',auto);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)auto()});
 }
 return {init(){worldState.init();initial=JSON.stringify(snapshot())},bind,latest,restore,auto,show,tick(){if(time>=next)auto()}};
})();

const buildEnvironment = "production";
const localLaunch = location.protocol === 'file:' ||
  ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const environment = localLaunch && buildEnvironment !== 'production' ? 'development' : 'production';

// These switches live only for this page, independently of the save slots.
const unlimitedHealth=$('unlimitedHealth'),unlimitedStamina=$('unlimitedStamina');
function applyDevVitals(){
 if(unlimitedHealth.checked)hero.vitals.current=hero.vitals.max;
 if(unlimitedStamina.checked){stamina=1;winded=false}
}
function bindDeveloperTools(){
 diagnostics.bind();npcView.bind();worldTools.bind();
 $('openDev').hidden = false;
 for(const id of ['campSwitch','coordinateSwitch','teleportSwitch'])$(id).checked=false;
 $('returnCamp').hidden=true;
 $('coordinates').hidden=true;
 for(const input of [unlimitedHealth,unlimitedStamina]){
  input.checked=false;
  input.onchange=()=>{
   applyDevVitals();updateVitals();
   diagnostics.record('worldTool',{id:input.id,enabled:input.checked});
  };
 }
 bindDamageOptions();enemySpawner.bind();
 $('dayOverride').onchange=e=>climate.fixedHour=e.target.value;
 $('weatherOverride').onchange=e=>climate.weather=e.target.value;
 $('openDev').onclick = () => {
  diagnostics.status();enemySpawner.status();
  const info=terrainSummary(),g=info.profile,size=info.limit*2;
  const lines=[settings.name+' · '+size+' × '+size+' m',
   'World seed '+info.seed+' · Resource seed '+info.resourceSeed,
   (g?.climate||'temperate')+' · '+(g?.architecture||'medieval')+' · '+Number(info.dayMinutes.toFixed(2))+' min per day'];
  if(!campOrigin)lines.push('Your home · '+residence.district);
  if(settings.realm?.layout)lines.push('Start · '+playerStart.name+'   Roads · '+settings.realm.layout+'   Quests · '+settings.realm.questSet);
  if(g)lines.push('Mountains '+g.mountains+' · Forests '+g.forestDensity+'× · Rocks '+g.rockDensity+'×',
   'Generated '+info.settlements.length+' of '+settings.outposts.length+' settlements and '+info.monsters+' of '+settings.wildMonsters+' lairs');
  lines.push('Terrain '+residentTiles.size+' / '+valleyTiles.length+' tiles in memory · '+districtsInUse.size+' route grids');
  $('worldSummary').textContent=lines.join('\n');
  showPanel('developer','Developer tools');panel.scrollTop=0;
 };
 $('fromDev').onclick = closeDialog;
 $('resumeFight').onclick = resumeGameplay;
 for(const group of $('developer').querySelectorAll('details')){
  group.addEventListener('toggle',()=>{
   if(group.open && !$('developer').hidden)group.scrollIntoView({block:'nearest'});
  });
 }
 $('speedOptions').onchange = event => {
  playerSpeedMultiplier = Number(event.target.value);
 };
 $('coordinateSwitch').onchange = event => {
  $('coordinates').hidden = !event.target.checked;
  updateNavigation();
 };
 $('campSwitch').onchange = () => {
  $('returnCamp').hidden = !$('campSwitch').checked;
 };
 $('returnCamp').onclick = () => {
  if(!active() || !$('campSwitch').checked) return;
  $('returnCamp').blur();
  returnToCamp();
  sound.pluck('door');
  displayMessage(residence.name,'',1.6);
 };
}
function returnToCamp(){
 const {x,z,facing}=residence;
 const safe=campOrigin?null:landingPoint(x,z);
 relocate(...(safe||[x,z]),facing);
}
function relocate(x,z,facing){
  worldTools.stop();
  clearInput();
  diagnostics.record('teleport',{from:hero.body.position.toArray(),x,z,facing});
  clearCombat();
  resetTravel();
  hero.body.position.set(x,landingHeight(x,z),z);
  hero.body.rotation.y = facing;
  yaw = facing-PI;
  pitch = .136;
  zoom = 4.58;
  room = false;
  stage.dataset.scene = 'outside';
  travel(hero.body.position);
  follow(0,true);
  updateAction();
  updateVitals();
}

let prev=0,lastPanel='',quality=1,avg=.017,lastResize=0;
function resize(){
 if(!renderer)return;
 cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();
 const pixel=graphics.pixelRatio();
 renderer.setPixelRatio(pixel);renderer.setSize(innerWidth,innerHeight,false)
}
function render(){
 worldTools.draw();
 worldTools.withView(()=>{drawScene(true);audioTools.draw();npcView.draw()});
 // Some worlds adjust the projection immediately before their main draw.
 if(drawState)previewArrow(drawState.target);
}
let fpsStart=0,framesRendered=0;
function frame(now){
 if(mode!=='play')return;
 if(active()){
  if(!graphics.ready(now)){requestAnimationFrame(frame);return}
  let dt=clamp((now-prev)/1000,.001,.085);
  if(now-prev>125)dt=.025;
  const log=diagnostics.enabled,start=log&&performance.now();
  tick(dt);
  const updated=log&&performance.now();
  render();
  if(log)diagnostics.frame(now-prev,updated-start,performance.now()-updated);
  saves.tick();
  if(!fpsStart)fpsStart=now;
  else framesRendered++;
  if(now-fpsStart>=500){
   const fps=round(framesRendered*1000/(now-fpsStart));
   $('fps').textContent=fps+' FPS';diagnostics.sample(fps);
   framesRendered=0;fpsStart=now;
  }
  avg=avg*.969+dt*.031;
  if(graphics.settings.adaptive&&frameN>120&&time-lastResize>7){
   const target=graphics.settings.cap===30?1/30:1/60;
   if(avg>target*1.85&&quality>.7){quality=max(.69,quality-.15);resize();lastResize=time}
   else if(avg<target*1.1&&quality<1){quality=min(1,quality+.1);resize();lastResize=time}
  }
 }
 prev=now;requestAnimationFrame(frame)
}
function option(id,title,icon,key){
 const b=$(id);b.title=title+' ('+keyLabel('Key'+key)+')';b.setAttribute('aria-label',title);b.querySelector('use').setAttribute('href','#'+icon)
}
function endLook(){
 const id=drag?.id;
 drag=null;
 if(id!=null&&canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
 if(mouseAiming())cancelDraw();
}
// Pointer lock supplies relative motion even at the edge of the screen.
// In fullscreen without lock, listen to mouse motion over the world instead.
const browserFull=matchMedia('(display-mode: fullscreen)'),finePointer=matchMedia('(any-pointer: fine)');
let mouseLook=false,cursorHeld=false,hadLock=false,needsGesture=false;
function captureMouse(){
 needsGesture=false;
 if(!mouseLook||document.pointerLockElement||!canvas.requestPointerLock)return;
 // A browser may restore a previous lock without a fresh gesture. If the
 // intro outlasted the Start click, retry on the next gameplay input.
 needsGesture=navigator.userActivation?.isActive===false;
 try{canvas.requestPointerLock()?.catch(()=>{})}catch{}
}
function syncMouseLook(entering=false){
 const full=entering||document.fullscreenElement||document.webkitFullscreenElement||browserFull.matches;
 const on=!!full&&active()&&finePointer.matches&&!cursorHeld&&!worldTools.inspecting;
 if(on===mouseLook)return;
 endLook();
 mouseLook=on;
 stage.classList.toggle('mouseLook',on);
 document.querySelector('.lookHint').textContent=on?'Move mouse to look':'Drag to look';
 if(on)captureMouse();
 else{
  hadLock=needsGesture=false;
  if(document.pointerLockElement===canvas)document.exitPointerLock();
 }
}
function orbitCamera(dx,dy){
 if(boarding&&(dx||dy))boarding.manual=true;
 yaw-=dx*.0063;pitch=clamp(pitch+dy*.0042,worldTools.moving?-1.54:-.143,worldTools.moving?1.54:1.079);
}
function bindWorldPointer(){
 document.addEventListener('pointerlockchange',()=>{
  if(document.pointerLockElement===canvas){
   if(mouseLook){hadLock=true;needsGesture=false}
   else document.exitPointerLock(); // A menu opened while capture was pending.
  }else if(hadLock){
   hadLock=false;
   pause(); // The browser may consume Escape itself.
  }
 });
 document.addEventListener('mousemove',e=>{
  if(!mouseLook||!active()||resting?.sleeping&&!worldTools.free)return;
  if(document.pointerLockElement===canvas||e.target===canvas)orbitCamera(e.movementX,e.movementY);
 });
 canvas.addEventListener('pointerdown',e=>{
  if(!active()||!e.isPrimary||drag)return;
  if(e.pointerType==='mouse'&&(mouseLook||cursorHeld)){
   if(needsGesture)captureMouse();
   return; // setPointerCapture is invalid while the pointer is locked.
  }
  if(e.pointerType!=='mouse')e.preventDefault(); // Don't synthesize a mouse attack from touch.
  if(e.button===2&&worldTools.inspecting){worldTools.pickAt(e);return}
  if(resting?.sleeping&&!worldTools.free)return;
  canvas.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY};
 });
 // Mouse buttons can overlap. Pointer events alone only give us the
 // first press and last release, missing clicks while aiming.
 canvas.addEventListener('mousedown',e=>{
  if(!active()||(!mouseLook&&!drag)||cursorHeld||resting?.sleeping)return;
  e.preventDefault();
  if(worldTools.moving||e.ctrlKey||e.metaKey)return;
  if(e.button===0)attack('mouse',true);
  if(e.button===2&&!worldTools.inspecting){
   if(items[worn.weapon]?.ranged)attack('mouse');
   else raiseGuard(true);
  }
 });
 addEventListener('mouseup',e=>{
  if(e.button===2){mouseBlock=false;if(mouseAiming())cancelDraw()}
 });
 canvas.addEventListener('pointermove',e=>{
  if(drag?.id!==e.pointerId||!active())return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  drag.x=e.clientX;drag.y=e.clientY;
  // Right and middle drag orbit. Dev cameras and touch also accept primary drag.
  if(e.pointerType==='mouse'&&!worldTools.moving&&!(e.buttons&(2|4)))return;
  orbitCamera(dx,dy);
 });
 for(const type of ['pointercancel','lostpointercapture'])canvas.addEventListener(type,e=>{
  if(type==='pointercancel')mouseBlock=false;
  if(drag?.id===e.pointerId)endLook();
 });
}
function clearInput(){clearBattleInput();endLook();cancelDraw();keys.clear();groundVelocity.set(0,0,0);if(mount)mount.runningSpeed=0}
function showPanel(view,title){
 clearInput();paused=true;syncMouseLook();lastPanel=view;fpsStart=framesRendered=0;
 $('heading').textContent=title;
 for(const id of ['how','options','graphics','saves','paused','quests','journal','developer','audioTools','atlas','inventory','exchange'])$(id).hidden=id!==view;
 if(!panel.open)panel.showModal();
 (view==='paused'?$('resume'):view==='how'?$('fromHelp'):$('closePanel')).focus({preventScroll:true});
 sound.update()
}
function pause(){if(active())showPanel('paused','Paused')}
function closeDialog(){
 cancelBinding();
 if(lastPanel==='audioTools'){audioTools.back();return}
 if(lastPanel==='options')sound.stopPreview();
 if((['how','options','graphics','saves','developer'].includes(lastPanel))&&mode==='play'){showPanel('paused','Paused');return}
 resumeGameplay();
}
function resumeGameplay(){
 panel.close();paused=false;lastPanel='';prev=performance.now();document.activeElement?.blur();syncMouseLook()
}
function goHome(){
 worldTools.stop();enemySpawner.clear();saves.auto();
 mode='menu';closeDialog();clearInput();sound.update();stage.dataset.scene='menu';$('mainMenu').hidden=false;
 $('gameUI').hidden=$('pause').hidden=true;$('start').querySelector('span').textContent='Continue'
}
function enterPlay(){
 const fromIntro=mode==='intro';
 mode='loading';clearInput();document.activeElement?.blur();
 if(fromIntro){
  stage.dataset.scene='outside';
  cam.fov=59;cam.updateProjectionMatrix();frameN=0;
  travel(hero.body.position);updateClimate(time,0);
 }
 resize();follow(0,true);updateAction();
 if(fromIntro){
  hero.animate(time,0,0,0);
  for(const animate of animations)animate(time,0);
 }
 stage.dataset.scene=room?'inside':'outside';$('mainMenu').hidden=true;$('gameUI').hidden=$('pause').hidden=false;
 render();
 requestAnimationFrame(()=>{
  mode='play';syncMouseLook();saves.auto();prev=performance.now();$('veil').classList.remove('cover');requestAnimationFrame(frame)
 })
}
function start(replay=false,save=world||replay?null:saves.latest()){
 if(mode!=='menu'||panel.open)return;
 if(replay&&saves.latest()&&!confirm('Start over with the intro? This replaces your autosave. Manual saves are kept.'))return;
 mode='loading';document.activeElement?.blur();sound.init();sound.pluck('start');
 const progress=$('worldProgress');
 const phase=label=>{$('loadPhase').textContent=label;progress.value++};
 $('loading').textContent=save?save.area:playerStart.name;
 $('loadPhase').textContent=world?'Returning to the world':'Starting the renderer';
 progress.value=0;progress.max=world?1:6;$('veil').classList.add('cover');
 setTimeout(async()=>{
  try{
   if(!world){
    for(const label of setupStages()){
     phase(label);
     // Paint actual milestones between CPU-heavy generation steps.
     await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
    }
    phase('Preparing the camera');
    graphics.shadows();hintEnd=10;resize();
    saves.init();
    if(!save&&(replay||!opening.seen)){phase('Ready');opening.begin();return}
   }
   if(save){
    try{saves.restore(save)}
    catch(e){
     diagnostics.failure(e,'load');
     mode='menu';stage.dataset.scene='menu';$('veil').classList.remove('cover');
     $('watchIntro').hidden=true;saves.show('Unable to load. '+e.message+' Choose another slot or start a new game.');
     return;
    }
   }
   $('watchIntro').hidden=true;
   phase('Ready');enterPlay();
  }catch(e){
   diagnostics.failure(e,'startup');console.error(e);
   $('loading').textContent='Unable to open '+settings.name;
   $('loadPhase').textContent='Check that WebGL and graphics acceleration are enabled, then reload.';
   progress.hidden=true;
   $('reloadWorld').hidden=false;$('reloadWorld').onclick=()=>location.reload();$('reloadWorld').focus();
  }
 },352)
}
async function toggleFull(){
 try{
  if(document.fullscreenElement)await document.exitFullscreen();
  else if(document.webkitFullscreenElement)document.webkitExitFullscreen();
  else{
   const root=document.documentElement,request=root.requestFullscreen||root.webkitRequestFullscreen;
   if(!request)return;
   // Fullscreen consumes the key/click activation needed for pointer lock.
   syncMouseLook(true);
   await request.call(root);
  }
 }catch{syncMouseLook();$('full').title='Use the browser full screen button'}
}
function fullscreenChanged(){
 syncMouseLook();
 const big=document.fullscreenElement||document.webkitFullscreenElement;
 option('full',big?'Exit full screen':'Full screen',big?'shrink':'expand','F');
 resize()
}
function bind(){
 if(content.story.journalOffers){
  $('area').lastElementChild.textContent=playerStart.name;
  document.querySelector('#journal section small').textContent=settings.name;
  $('hint').insertAdjacentHTML('beforeend',' <i>◆</i> <kbd data-action="KeyJ">J</kbd> Accept quests');
 }
 graphics.bind();opening.bind();saves.bind();bindDeveloperTools();
 sound.bindOptions();audioTools.bind();
 bindInventory();bindKeys();
 for(let i=0;i<38;i++){
  const el=document.createElement('b');
  el.style.cssText='left:'+rand(1,95)+'%;top:'+rand(52,111)+'%;animation-delay:-'+rand(0,12)+'s;animation-duration:'+rand(5,11)+'s';$('sparks').append(el)
 }
 addEventListener('resize',()=>{resize();if(paused&&mode==='play')render()});
 document.addEventListener('fullscreenchange',fullscreenChanged);document.addEventListener('webkitfullscreenchange',fullscreenChanged);
 document.addEventListener('webkitfullscreenerror',()=>syncMouseLook());
 browserFull.addEventListener('change',fullscreenChanged);
 finePointer.addEventListener('change',()=>syncMouseLook());
 const openOptions=()=>showPanel('options','Sound options');
 const buttons={openJournal,showOptions:openOptions,pauseOptions:openOptions,fromOptions:closeDialog,navigation:openMap,callHorse,callCoach:callCarriage,start,showControls:()=>showPanel('how','Controls'),pauseHelp:()=>showPanel('how','Controls'),full:toggleFull,sound:sound.toggle,pause,resume:closeDialog,home:goHome,fromHelp:closeDialog,closePanel:closeDialog,use:interactNow};
 for(const [id,f] of Object.entries(buttons))$(id).onclick=()=>{$(id).blur();f()};
 panel.addEventListener('cancel',e=>{e.preventDefault();closeDialog()});
 panel.addEventListener('click',e=>{if(e.target===panel)closeDialog()});
 document.addEventListener('keydown',e=>{
  if(mode==='intro'){
   if(['Escape','Space','Enter'].includes(e.code)){e.preventDefault();if(!e.repeat)opening.skip()}
   if(!e.repeat&&actionOf(e.code)==='KeyV')sound.toggle();
   return;
  }
  if(listening){captureBinding(e);return}
  if(mouseLook&&(e.code==='AltLeft'||e.code==='AltRight')){
   e.preventDefault();cursorHeld=true;syncMouseLook();return;
  }
  if(e.ctrlKey||e.altKey||e.metaKey||mode==='loading')return;
  const k=e.code==='Escape'?'Escape':actionOf(e.code);
  if(mode==='menu'&&!panel.open&&e.code==='Enter'&&document.activeElement.tagName!=='BUTTON'&&!e.repeat){start();return}
  if(!k)return;
  if(!panel.open&&mode==='play')e.preventDefault();
  if(k==='Escape'){e.preventDefault();if(e.repeat)return;if(panel.open)closeDialog();else pause();return}
  if(e.repeat)return;
  if(panel.open){if((k==='KeyI'&&lastPanel==='inventory')||(k==='KeyJ'&&['quests','journal'].includes(lastPanel))||(k==='KeyM'&&lastPanel==='atlas'))closeDialog();return}
  if(needsGesture&&k!=='KeyF')captureMouse();
  if(k==='KeyV'){sound.toggle();return}
  if(k==='KeyF'){toggleFull();return}
  if(mode==='menu')return;
  if(worldTools.moving&&!['KeyM','KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftRight','ShiftLeft'].includes(k)){
   if(k==='Space'||k==='KeyB')keys.add(k);
   return;
  }
  if(k==='KeyI'){openInventory();return}
  if(k==='KeyQ'){quickDrink();return}
  if(k==='KeyB'){raiseGuard(false);return}
  if(k==='KeyL'||k==='KeyN'){chooseFocus(k==='KeyN');return}
  if(k==='KeyZ'){swapWeapons();return}
  if(k==='KeyX'){attack(e.code);return}
  if(k==='KeyM'){openMap();return}
  if(k==='KeyC'){callHorse();return}
  if(k==='KeyK'){callCarriage();return}
  if(k==='Space'&&(aboard||content.vessel?.active)){keys.add(k);return}
  if(k==='Space'){e.preventDefault();jump();return}
  if(k==='KeyJ'){openJournal();return}
  if(k==='KeyE'){interactNow();return}
  if(k==='KeyG'||k==='KeyT'){evade(k==='KeyT');return}
  if(k==='KeyR'&&!boarding&&!resting?.sleeping){yaw=hero.body.rotation.y-PI;pitch=aboard?.31:.136;zoom=4.58;return}
  if(['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftRight','ShiftLeft'].includes(k)){
   e.preventDefault();keys.add(k)
  }
 });
 addEventListener('keyup',e=>{
  if(cursorHeld&&!e.altKey){cursorHeld=false;syncMouseLook()}
  keys.delete(actionOf(e.code));releaseDraw(e.code)
 });
 addEventListener('blur',()=>{
  if(mouseLook||cursorHeld)pause();
  cursorHeld=false;clearInput();
 });
 document.addEventListener('visibilitychange',()=>{
  clearInput();
  if(document.hidden){if(lastPanel==='audioTools')audioTools.stop();sound.silence();if(mode==='play'&&!panel.open)showPanel('paused','Paused')}
  else if(mode==='play'||mode==='intro'||mode==='loading')sound.init()
 });
 bindWorldPointer();
 canvas.addEventListener('contextmenu',e=>e.preventDefault());
 canvas.addEventListener('wheel',e=>{
  if(active()){e.preventDefault();zoom=clamp(zoom+e.deltaY*.0048,2.52,7.23)}
 },{passive:false});
 stage.classList.add('ready');$('start').disabled=false
}
