// The standard player camp is one reusable asset, with its own local patrols.
// The selected world supplies the roster, notice board and signposts.
function expeditionCamp({people,notices,authors,signs}){
function pavilion(x,z,rot,w,d,h,shade,main=false,owner=''){
 campFloors.push({x,z,c:cos(rot),s:sin(rot),w:w/2,d:d/2,roof:'canvas'});
 return canvasTent(campRoot,x,z,rot,w,d,h,shade,main,owner,interior,campHomes);
}
function interior(root,A,B,h){
 const g=group(root),b=tim(0x855536);
 box(g,cloth(0x9d703c),0,.018,0,A*2,.034,B*2);
 for(let j=0;j<27;j++){
  const x=-A+(j+.5)*2*A/27;
  box(g,tim(pick([0xa67042,0x986237,0xb27b4f,0x956039])),x,.036,0,2*A/27-.009,.042,B*2)
 }
 box(g,cloth(0x872d2c),0,.066,.32,3.55,.025,4.1);
 for(let s of [-1,1])for(let i of [0,.084]){
  box(g,gold,s*(1.68-i),.08,.32,.034,.008,3.96-2*i);
  box(g,gold,0,.08,.32+s*(1.97-i),3.36-2*i,.008,.032)
 }
 shaped(g,plane,starMat(),0,.086,.32,1.94,2.69,1).rotation.x=-PI/2;
 for(let s of [-1,1]){
  box(g,b,0,h,-B+.04,A*2,.14,.13);box(g,b,A*s,h,0,.13,.18,B*2);
  rod(g,b,A*s,h/2,0,.078,h);
  box(g,b,s*1.8,h/2,-B+.09,.15,h,.15);
  shaped(g,plane,starMat(),s*1.88,1.57,-B+.21,.78,1.73,1);
 }
 furnishPlayerRoom(root,g,A,B);
 pack(g);
 interiorLamp=add(root,new T.PointLight(0xffb75f,9,6,1.5),.31,2.31,-.62);
 lamp(root,0,2.58,-.61,1.7,false);
 beam(root,iron,[0,2.96,-.61],[0,h+1.81,-.61],.011)
}
function stable(){
 campFloors.push({x:8.52,z:-6.84,c:cos(-.64),s:sin(-.64),w:4,d:2.6,roof:'shakes'});
 const root=group(campRoot,8.52,0,-6.84,-.64),g=group(root),log=tim(0x875431);
 for(let x of [-3.75,-1.25,1.25,3.75]){
  for(let s of [-1,1]){
   box(g,log,x,1.65,s*2.01,.229,3.3,.235);
   for(let j of [-1,1])if(abs(x+j)<4.4)beam(g,log,[x,2.47,s*2.01],[x+j*.83,3.22,2.01*s],.132,.152,4);
   beam(g,log,[x,3.1,s*2.59],[x,4.35,0],.184,.174,4);
   box(g,iron,x,.22,s*2.01,.27,.25,.27)
  }
  for(let y of [.53,.96,1.33])box(g,log,x,y,0,.128,.16,4.05);
  box(g,log,x,3.22,0,.166,.195,4.83)
 }
 for(let s of [-1,1]){
  box(g,log,0,3.22,s*2.08,8.37,.234,.195);
  const a=group(g,0,4.32,0);a.rotation.x=s*.429;
  box(a,tim(0x412c25),0,0,s*1.49,8.64,.144,3.14);
  for(let j=0;j<7;j++)for(let i=-10;i<=10;i++){
   let c=pick([0x894637,0x71352b,0x8e4734,0x9f4e33,0x7d4230,0xb15639]);
   box(a,tim(c),(i+(j%2)*.36)*.405,.126,s*(.29+j*.411+rand(-.025,.025)),.396,.112,.59).rotation.x=s*.15
  }
  for(let x of [-3.75,3.75])beam(g,log,[x,3.06,2.55*s],[x,4.46,0],.187,.216,4)
 }
 box(g,tim(0x663223),0,4.518,0,8.93,.19,.3);
 for(let i=0;i<24;i++)box(g,tim(i%2?oak:wood),-3.63+i*.315,1.38,-2.14,.309,2.76,.104);
 const gates=[];
 for(let x of [-2.5,0,2.5]){
  gates.push([-1,1].map(s=>{
   const gate=group(root,x+1.15*s,0,2.026);
   gate.userData.swing=-s*1.52;
   for(let y of [.4,.82,1.1])box(gate,log,-s*.568,y,0,1.136,.152,.135);
   beam(gate,log,[0,.32,.021],[-s*1.09,1.09,.021],.104,.092,4);
   pack(gate);
   return gate;
  }));
  solid(root,x,2.04,2.42,.22,1.28);
  shadow(root,x,0,3.91,6,.83)
 }
 for(let s of [-1,1]){solid(root,3.75*s,0,.2,4.31,3);lamp(g,3.75*s,2.42,2.24,1.22)}
 solid(root,0,-2.11,7.58,.22,3.23);
 // Keep the camera outside the stable roof without blocking the gates.
 occluders.push({x:root.position.x+campOrigin.x,z:root.position.z+campOrigin.z,w:4.32,d:3.05,c:cos(root.rotation.y),s:sin(root.rotation.y),h:4.42});
 horse(root,-2.5,0x9e4827,0x3e241e,0xffebcc,0);
 horse(root,0,0xe3d3b6,0x675549,0xfffbea,1);
 horse(root,2.5,0x482b25,0x241d1c,null,2);
 for(let i=0;i<4;i++){
  const a=group(g,4.16+i%2*.9,.297+(i>1?.63:0),1.83-(i>1?.26:0),-.08);
  box(a,cloth(0xe4b84e),0,0,0,.897,.61,1.27);
  for(let i=0;i<206;i++){
   const k=i*1.771,s=i%2?1:-1;
   let straw=box(a,[0xffd776,0xf7b03c,0xa46d27,0xd19325][i%4],.37*sin(k),.291*cos(i*.381),s*.64,.112,.008,.006,false);
   straw.rotation.z=.54*cos(i*.482);
   if(i%3===0)box(a,0xd89a30,.42*cos(k),.31,.53*sin(k*2),.069,.012,.014,false).rotation.y=.34
  }
  for(let x of [-.24,.24])box(a,0x9d7033,x,0,0,.053,.631,1.285)
 }
 solid(root,4.56,1.67,1.81,1.61,1.3);
 for(const h of horses)h.gates=gates[h.index];
 pack(g)
}
function board(){
 const g=group(campRoot,6.58,0,3.55,-.65);
 for(let sign of [-1,1]){
  box(g,tim(wood),1.123*sign,1.34,0,.183,2.68,.22);
  box(g,iron,1.123*sign,.168,0,.213,.25,.248);
  lamp(g,1.136*sign,2.06,.213)
 }
 for(let j=0;j<6;j++)box(g,tim(j%2?0x814328:0x93552d),0,.863+j*.249,0,2.154,.244,.115);
 for(let s of [-1,1])box(g,tim(0x70381d),0,2.61,.21*s,2.83,.148,.625).rotation.x=.38*s;
 box(g,tim(0x4c2b21),0,2.72,0,2.95,.13,.142);
 // The five paper slots also fix the number of decorative random draws.
 const stamp=[...notices.slice(0,3),notices[3]||'Notice',settings.name];
 const papers=stamp.map((title,i)=>texture(256,320,(c,w,h)=>{
  c.fillStyle=['#ffe9b6','#ffdb93','#f4e4cb','#f3c488','#ffe5bb'][i];c.fillRect(0,0,w,h);c.lineWidth=4;c.strokeStyle='#b98143';c.strokeRect(9,9,238,302);
  c.fillStyle='#57351d';c.font='bold 31px Georgia';c.textAlign='center';c.fillText(title,128,64,222);
  for(let i=0;i<11;i++)c.fillRect(31,82+15*i,rand(96,198),rand(2,5));
  c.fillStyle='#ae2724';c.beginPath();c.arc(181,262,24,0,TAU);c.fill();
  c.strokeStyle='#f0a548';c.beginPath();c.arc(181,262,18,0,TAU);c.stroke();
  c.font='italic 22px Georgia';c.fillText(authors[i],74,271,124)
 }));
 for(let [x,y,a,s] of [[-.637,1.738,-.1,.5],[.016,1.51,.114,.61],[.64,1.819,.14,.466],[-.655,1.119,.081,.368],[.65,1.146,-.154,.422]]){
  shaped(g,plane,new T.MeshLambertMaterial({map:papers.shift(),side:T.DoubleSide}),x,y,.081,s,s*1.25,1).rotation.z=a;
  ball(g,0x923521,x,y+s*.51,.099,.037)
 }
 shadow(g,0,0,3.6,1.42,.58);solid(g,0,0,2.56,.36,2.69);
 interact(g,0,.29,2.53,'Read quest board',readBoard);pack(g);
 const token=group(campRoot,6.58,3.18,3.55);
 let bright=new T.MeshBasicMaterial({color:0xffe59c});
 const diamond=box(token,bright,0,0,0,.239,.239,.05);diamond.rotation.z=.785;
 const back=box(token,0x81491a,0,0,-.015,.284,.284,.047);back.rotation.z=.785;
 box(token,0x583016,0,.032,.03,.031,.12,.012);ball(token,dark,0,-.065,.033,.019);
 animations.push(t=>{token.position.y=3.12+.071*sin(t*2.1);token.quaternion.copy(cam.quaternion);token.visible=!room&&done.size<content.story.quests.length})
}
function campfire(){
 const g=group(campRoot);
 shadow(g,0,0,4.28,4.28,.75);
 rod(g,0x362a25,0,.019,0,1.049,.032,1.04,21,false);
 for(let j=0;j<17;j++){
  const a=j*TAU/17;
  const r=rand(.954,1.023);
  const o=ball(g,pick([0x787272,0x766251,0x8e806e,0x817966]),sin(a)*r,.154,cos(a)*r,.252,rand(.153,.265),rand(.18,.286),rough);
  o.rotation.y=a;o.rotation.z=rand(-.26,.26)
 }
 for(let j=0;j<9;j++){
  const a=TAU*j/9;
  beam(g,tim(j%2?dark:0x503225),[.859*sin(a),.143,.859*cos(a)],[.18*sin(a+.31),.749,.18*cos(a+.31)],.112,.079)
 }
 for(let i=0;i<42;i++){
  let a=rand(0,TAU),r=rand(.13,.74);
  ball(g,pick([0xff6419,0xc7310e,0xffaa24]),r*cos(a),.097,r*sin(a),rand(.028,.097),.053,.066,rough,false)
 }
 solid(g,0,0,2.22,2.22,.84,false);
 pack(g);
 const flames=group(campRoot);
 for(let i=0;i<24;i++){
  let a=rand(0,TAU),r=rand(.005,.62),x=cos(a)*r,z=sin(a)*r,h=rand(.83,1.528)*(1-r*.69);
  const flame=group(flames,x,.114,z);
  for(let k=0;k<2;k++){
   let c=new T.MeshBasicMaterial({color:k?0xffd05a:i%3===0?0xff5d05:0xff990b,transparent:true,opacity:k?.61:.75,depthWrite:false,side:T.DoubleSide,blending:T.NormalBlending});
   const f=form(flame,c,[[0,.079,.084],[.22,.177,.153],[.49,.112,.094,.049],[.74,.061,.055,.029,.039],[1,.004,.004,.08,-.028]],7);
   f.castShadow=false;f.scale.setScalar(k?.78:1);f.renderOrder=k+2
  }
  animations.push(t=>{
   const d=(t*(1.031+.24*sin(i))+i*.381)%1,k=sin(d*PI);
   flame.position.y=.127+.318*d;flame.scale.set(k,h*(.18+.941*k),k);flame.rotation.z=.18*sin(i+6*t)-.102;flame.rotation.y=t*4.32+i
  })
 }
 const fireGlow=glow(flames,0,.665,0,0xff770c,3.6,.59);
 const embers=[],colors=[],pts=new T.BufferGeometry();
 for(let i=0;i<63;i++)embers.push(0,0,0),colors.push(1,rand(.16,.76),.05);
 pts.setAttribute('position',new T.Float32BufferAttribute(embers,3));pts.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 const ps=add(campRoot,new T.Points(pts,new T.PointsMaterial({vertexColors:true,size:.029,transparent:true,blending:T.AdditiveBlending,depthWrite:false})));
 ps.frustumCulled=false;
 lightFire=add(campRoot,new T.PointLight(0xff6314,5,5,1.4),0,1,0);
 animations.push(t=>{
  const f=.88+.093*sin(17*t)+.087*sin(7*t);
  fireGlow.material.opacity=.7*f;lightFire.intensity=6*f;
  for(let i=0;i<63;i++){
   let k=(i*.462+t*(.56+.245*sin(i*7)))%1;
   pts.attributes.position.setXYZ(i,.47*cos(i*27)+.2*sin(8*k+i)+k*k*.72,k*(2.5+sin(28*i))+.15,sin(i*22)*.469+.14*cos(i+8*k))
  }
  pts.attributes.position.needsUpdate=true
 });
 for(let i=0;i<12;i++){
  const puff=glow(campRoot,0,0,0,0x524c48,1,.23);puff.material.blending=T.NormalBlending;
  animations.push(t=>{const k=(i/12+t*.245)%1;puff.position.set(.13*sin(8*k+i)+2.73*k*k*gustStrength.value,.97+k*5,.25*cos(i+6*k));puff.scale.setScalar(1.15+1.57*k);puff.material.opacity=.21*(1-k)*smooth(0,.15,k)})
 }
 for(let [id,x,z,a] of [['west',-2.95,.45,1.41],['east',2.12,-2.6,.61],['north',-1.16,-3.22,-.32]]){
  let b=group(campRoot,x,0,z,a);
  for(let s of [-1,1])beam(b,tim(dark),[.749*s,.161,-.339],[.749*s,.161,.339],.165);
  box(b,tim(oak),0,.419,0,2.27,.217,.437);
  publicSeat(b,'camp.'+id);interact(b,0,0,1.75,"Sit on bench",()=>beginRest(b,false)).furniture=true;
  shadow(b,0,0,3.44,1.39,.59);solid(b,0,0,2.27,.467,.54,false);pack(b)
 }
}
function camp(){
 pavilion(-7.35,-5.98,.668,7.14,6.32,2.69,teal,true);
 stable();board();campfire();
 const owners=[0,2,3,1].map(i=>people[i][0]);
 for(let t of [[-11.6,3,1.92,4.56,4.32,2,0x982e27],[11.3,3.41,-1.9,4.62,4.39,1.99,0xb87c2b],[-2.08,-12.63,.163,4.69,4.28,2.07,0x983933],[-7.41,11.27,2.65,4.39,4.58,2,0x385457],[7.28,11.01,-2.56,4.41,4.69,1.93,0x843130]]){
  const owner=owners.shift();
  if(owner)t[5]=2.4;
  pavilion(...t,false,owner);
 }
 const stuff=group(campRoot);
 for(let [x,z] of [[-7,1],[-8.37,5.97],[5.78,-10.67],[9.2,5.6],[-4.3,12.5],[3.58,-10.45]]){
  barrel(stuff,x,z,rand(.83,1.16));crate(stuff,x+.95,z+.25,.79,.16);crate(stuff,x+.967,z+.26,.565,-.11,.8)
 }
 for(let [x,z,r] of [[-7.6,2.14,.69],[2.62,-7.31,-.23],[-10.5,7.61,1.44],[8.65,6.9,-1.69]]){
  const stand=group(campRoot,x,0,z,r);
  rod(stand,tim(wood),0,2.21,0,.075,4.42,.064);
  ball(stand,gold,0,4.44,0,.102,.178,.102);
  beam(stand,tim(oak),[-.31,4.01,0],[1.33,4.01,0],.054);
  const flag=surface(campRoot,starMat(),10,16,(u,v)=>[u*1.06+.093,-v*(2.12+.32*(1-abs(u*2-1))),.02]);
  flag.position.set(x,3.98,z);flag.rotation.y=r;
  animations.push(t=>{
   const p=flag.geometry.attributes.position;
   for(let i=0;i<p.count;i++){let y=-p.getY(i);p.setZ(i,.085+y*.084*gustStrength.value*sin(4*climate.wind+4*p.getX(i)-y*3+x)+.13*y)}
   p.needsUpdate=true;flag.geometry.computeVertexNormals()
  });
  animations.push(()=>{stand.visible=flag.visible=campDistance(cam.position.x-x,cam.position.z-z)>1.16});
  pack(stand);solid(stand,0,0,.21,.21,4,false)
 }
 const gates = new Map(settings.camp.gates||signs);
 for(let j=0;j<44;j++){
  let a=TAU*j/44,b=TAU*(j+1)/44;
  const p=t=>[17.45*sin(t),17.45*cos(t)],[x,z]=p(a),[u,v]=p(b);
  if(gates.has(j)){
   gateSign(x,z,a,gates.get(j));
   continue
  }
  rod(stuff,tim(wood),x,.633,z,.134,1.26,.107,7);rod(stuff,tim(oak),x,1.387,z,.108,.26,.009,7);
  if(gates.has((j+1)%44))continue;
  const rail=group(campRoot,(x+u)/2,0,(z+v)/2,(a+b)/2);
  solid(rail,0,0,hypot(x-u,z-v),.14,1.05,false);
  for(let h of [.48,.91])beam(stuff,tim(wood),[x,h,z],[u,h+rand(-.06,.06),v],.132,.135,4)
 }
 pack(stuff)
}

function population(){
 campCat();
 hero=character(0,playerStart.x,playerStart.z,playerStart.facing);
 const paths=[
  [...people[0],.929,[[-4.12,-1.34],[-3.61,-2.16],[-2.63,-4.47],[.54,-4.97],[3.75,-3.23],[4.02,-.86],[2.67,1.16],[.61,3.54],[-2.49,3.26],[-4.34,2.77]]],
  [...people[1],1.18,[[2.71,1.68],[1.07,3.41],[-3.23,3.44],[-5.34,5.63],[-3.43,7.63],[.11,7.35],[3.62,5.74],[4.43,4.14]]],
  [...people[2],1.04,[[4.68,-2.74],[3.21,-.57],[5.41,.84],[7.57,.14],[6.79,-2.71],[4.41,-4.14]]],
  [...people[3],.989,[[-.12,-5.24],[-3.36,-4.49],[-3.56,-2.58],[-1.53,-1.79],[2.62,-1.31],[.76,-4.69],[2.02,-6.27],[.71,-8.16],[-1.27,-7.41]]]
 ];
 paths.forEach(([name,job,speed,route],i)=>{
  route=route.map(campPoint);
  let npc=character(i+1,...route[0],atan2(route[1][0]-route[0][0],route[1][1]-route[0][1]),null,null,name,job);npc.body.scale.setScalar([1.019,1.039,.952,.977][i]);
  const tent=campHomes.get(name);
  resident(npc,name,job,'camp',tent.base,route,speed,tent.angle);
 })
}
// The camp pet shares the camp patrol and collision logic with the other residents.
function campCat(){
 const route=[[.47,8.48],[3.4,6.6],[4.3,3.8],[3.9,.45],[3.2,-2.8],
  [.55,-4.95],[-2.65,-4.45],[-4.5,-1.3],[-4.95,2.4],[-3.4,5.7],[-2.2,7.6]].map(campPoint);
 const body=group(world,route[0][0],0,route[0][1],-.8);
 const coat=0xd77b32,stripe=0x8d4023,white=0xffedd2,pink=0xe39684;
 const fur=group(body),head=group(body,0,.43,.239),legs=[];
 ball(fur,coat,0,.29,0,.133,.145,.298);
 ball(fur,white,0,.295,.185,.115,.149,.106);
 for(let i=-2;i<=2;i++)ball(fur,stripe,0,.332,i*.076,.13,.109,.024);
 rod(fur,teal,0,.386,.2,.125,.047,.124,16);
 ball(fur,gold,0,.352,.328,.032);
 ball(head,coat,0,0,0,.16,.141,.137);
 for(const side of [-1,1]){
  const ear=rod(head,coat,side*.098,.136,-.016,.076,.166,.004,4);
  ear.rotation.z=-side*.22;
  rod(head,pink,side*.103,.139,.01,.051,.123,.002,4).rotation.z=-side*.22;
  ball(head,white,side*.039,-.049,.109,.061,.05,.042);
  ball(head,0x95c24b,side*.066,.017,.12,.034,.037,.016);
  ball(head,0x231817,side*.066,.017,.134,.013,.031,.007);
  ball(head,white,side*.066+.006,.03,.141,.006);
  for(let i=-1;i<=1;i++)beam(head,white,[side*.056,-.05,.146],[side*.208,-.054+i*.034,.14],.0025,.001,4);
  for(const end of [-1,1]){
   const leg=group(body,side*.084,.287,end*.169);
   rod(leg,coat,0,-.116,0,.032,.221,end<0?.069:.049);
   ball(leg,white,0,-.245,.013,.043,.049,.062);
   packFur(leg);legs.push({leg,sign:end*side});
  }
 }
 for(let i=-1;i<=1;i++)ball(head,stripe,.043*i,.089,.092,.012,.05,.018);
 ball(head,0xa75250,0,-.024,.151,.023,.014,.013);
 packFur(head);packFur(fur);
 const mouth=ball(head,0x431d22,0,-.076,.139,.033,.005,.009);
 const tail=group(body,0,.297,-.236);
 const curve=new T.CatmullRomCurve3([V(),V(0,.085,-.157),V(.03,.34,-.21),V(.06,.45,-.155),V(.075,.433,-.095)]);
 for(let i=0;i<10;i++){
  const a=curve.getPointAt(i/10),b=curve.getPointAt((i+1)/10),color=i>=8?white:i%2?coat:stripe;
  beam(tail,color,a.toArray(),b.toArray(),.034,.034,7);
  ball(tail,color,b.x,b.y,b.z,.034,.034,.034,rough);
 }
 packFur(tail);
 shadow(body,0,0,.69,1.04,.7);
 let stride=0,reply=-10;
 const cat={body,route,name:settings.pet,speed:.88,index:1,wait:4,blocked:0,pet,animate};
 function pet(){
  if(time-reply<.85)return;
  reply=time;cat.wait=2.3;
  sound.meow(body.position);displayMessage(settings.pet,'Meow!',1.8);
 }
 function animate(t,dt,dist,speed,working=false){
  const age=t-reply,p=hero.body.position,near=body.position.distanceTo(p)<2.16;
  if(age<1.8&&near)turn(body,p.x-body.position.x,p.z-body.position.z,dt);
  stride+=dist*12;
  for(const {leg,sign} of legs)leg.rotation.x=sign*.51*sin(stride)*min(1,speed*2);
  tail.rotation.y=.57*sin(t*2.7);tail.rotation.x=.14*sin(t*1.7);
  head.rotation.x=(near?-.4:.045)+.058*sin(t*2.4)-.21*max(0,sin(min(1,age)*PI));
  head.rotation.z=age<1.8?.21*sin(age*PI/1.8):0;
  mouth.scale.y=.005+.027*sin(min(1,age/.73)*PI);
  fur.position.y=.008*speed*sin(2*stride);
 }
 npcs.push(cat);
}

function gateSign(x,z,angle,destination){
  const gate=group(campRoot,x,0,z,angle+PI);
  const post=tim(0x875531);
  for(const side of [-1,1]){
    const offset=side*2.39;
    box(gate,post,offset,1.63,0,.2,3.26,.2);
    box(gate,iron,offset,.28,0,.22,.21,.22);
    rod(gate,brass,offset,3.35,0,.19,.32,.018,6);
    lamp(gate,offset,2.1,.24,1.23);
    beam(gate,post,[offset,2.27,0],[side*1.69,3.01,0],.13,.14,4);
    solid(gate,offset,0,.2,.2,3.26);
  }
  box(gate,post,0,3.08,0,5.48,.21,.23);
  box(gate,tim(0x42281b),0,2.87,0,3.22,.55,.18);
  for(const side of [-1,1]){
    const lettering=texture(1024,160,(ctx,w,h)=>{
      ctx.fillStyle='#32221a';ctx.fillRect(0,0,w,h);
      ctx.strokeStyle='#d5a659';ctx.lineWidth=5;ctx.strokeRect(8,8,w-16,h-16);
      ctx.fillStyle='#ffecb6';ctx.font='600 74px Cinzel, Georgia, serif';
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(side>0?destination:settings.camp.name,w/2,h/2+4,w-62);
    },false);
    const sign=shaped(gate,plane,new T.MeshBasicMaterial({map:lettering}),0,2.87,side*.13,3.16,.5,1,false);
    if(side<0)sign.rotation.y=PI;
  }
  pack(gate)
}

return {camp,population};
}

// Half a metre of ambient occlusion reconstructed from the visible depth.
// Drop the extra pass on the performance preset. A single target serves
// all other display sizes, including resizing and full screen changes.
function daylightPass({saturation=.89,exposure=1.19}={}){
 let film;
 return function render(r,scene,camera){
 if(!r.capabilities.isWebGL2||r.capabilities.maxSamples<2||!graphics.settings.shadows){
  if(film){
   film.rt.dispose();film.quad.geometry.dispose();film.quad.material.dispose();film=null;
  }
  paintWorld(r,scene,camera);return
 }
 const {width:w,height:h}=canvas;
 if(!film){
  const depthTexture=new T.DepthTexture(w,h);
  const rt=new T.WebGLRenderTarget(w,h,{depthTexture,samples:2,colorSpace:T.SRGBColorSpace});
  const screen=new T.Scene(),eye=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const uniforms={saturation:{value:saturation},exposure:{value:exposure},image:{value:rt.texture},depth:{value:depthTexture},pixel:{value:new T.Vector2()},unproject:{value:camera.projectionMatrixInverse}};
  const m=new T.ShaderMaterial({depthWrite:false,depthTest:false,uniforms,
   vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
   fragmentShader:`
    varying vec2 v;
    uniform sampler2D image,depth;
    uniform float saturation,exposure;
    uniform vec2 pixel;
    uniform mat4 unproject;
    vec3 surface(vec2 p){
     vec4 h=unproject*vec4(p*2.-1.,texture2D(depth,p).x*2.-1.,1.);
     return h.xyz/h.w;
    }
    void main(){
     vec3 p=surface(v);
     vec3 c=texture2D(image,v).rgb;
     if(-p.z<48.){
      vec3 l=surface(v-vec2(pixel.x,0.)),r=surface(v+vec2(pixel.x,0.));
      vec3 b=surface(v-vec2(0.,pixel.y)),t=surface(v+vec2(0.,pixel.y));
      vec3 n=normalize(cross(abs(l.z-p.z)<abs(r.z-p.z)?p-l:r-p,abs(b.z-p.z)<abs(t.z-p.z)?p-b:t-p));
      float a=0.;
      vec2 dir=vec2(.8,.6);
      float radius=clamp(.51/(-p.z*pixel.y),9.,72.);
      for(int i=0;i<12;i++){
       float k=(float(i)+1.)/12.;
       dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
       vec3 d=surface(v+dir*pixel*(1.1+k*k*radius))-p;
       float h=length(d);
       a+=max(dot(n,d)/max(.001,h)-.103,0.)*(1.-smoothstep(.032,.72,h));
      }
      c*=1.-min(.563,a*.192)*(1.-smoothstep(36.,48.,-p.z));
     }
     float luma=dot(c,vec3(.2126,.7152,.0722));
     c=mix(vec3(luma),c,saturation);
     c*=mix(vec3(.81,.985,1.085),vec3(1.11,1.073,.953),smoothstep(.015,.39,luma));
     c*=exposure;
     gl_FragColor=vec4(c,1.);
     #include <colorspace_fragment>
    }`
  });
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),m);
  screen.add(quad);film={rt,uniforms,screen,eye,quad};
 }
 const {rt,uniforms,screen,eye}=film;
 if(rt.width!==w||rt.height!==h)rt.setSize(w,h);
 uniforms.pixel.value.set(1/w,1/h);
 uniforms.unproject.value=camera.projectionMatrixInverse;
 const reset=r.info.autoReset;
 try{
  r.setRenderTarget(rt);paintWorld(r,scene,camera);
  r.info.autoReset=false;r.setRenderTarget(null);r.render(screen,eye);
 }finally{r.info.autoReset=reset;r.setRenderTarget(null)}
 };
}

{
const highvale=campOrigin;
// Continuous biome weights keep changes in canopy and ground cover gradual.
function pineBelt(x,z){
 return smooth(110,285,-z+43*noise(x/51,z/63))*(1-smooth(350,478,-z));
}
function forestCover(x,z){
 const western=smooth(40,245,-x),pine=pineBelt(x,z);
 const grove=noise(x/93,z/93);
 return max(pine*.86,.74*smooth(72,136,-x)*(1-smooth(285,410,-z)),smooth(-.21,.68,grove+.62*western-.23*smooth(0,170,x)));
}
function wetland(x,z){
 return (1-smooth(1,17,shoreline(x,z)))*smooth(-.34,.4,noise(x/41,z/37));
}
function weatheredSlope(x,z,y,north,bank){
 // Cut narrow gullies and ledges well away from routes and foundations.
 if(bank<14||y<3||campDistance(x,z)<44)return y;
 const wild=smooth(5,18,roadDistance(x,z))*smooth(14,32,bank);
 if(!wild)return y;
 const seam=noise(x/32+4,z/39)+.14*noise(x/9,z/8);
 const gully=1-smooth(0,.27,abs(seam));
 const ledge=smooth(.08,.27,seam)*smooth(.04,.44,noise(x/54,z/50));
 return y+wild*((1+5*north)*ledge-(.56+2.7*north)*gully);
}

// Keep the waterfall, city approach and lake outlet anchored to the authored shore.
// The CPU channel, fish and water shader all use the same seeded offsets.
const riverRandom=worldRandom('channel'),bendA=riverRandom(0,TAU),bendB=riverRandom(0,TAU);
const variation=generation?.riverVariation||0;
function riverX(z) {
  const x=170 + 30*sin(z/70) + 12*sin(z/33);
  if(!variation)return x;
  const mask=smooth(12,56,abs(z+112))*max(smooth(225,315,z),smooth(5,85,-z));
  return x+variation*mask*(13*sin(z/87+bendA)+6*sin(z/26+bendB));
}
function shoreline(x,z) {
  const river = abs(x-riverX(z)) - 6 - 1.7*cos(z/19);
  const lake = hypot((x-233)*.83,z-155) - 81 + 4*sin(x/14) + 3*cos(z/11);
  return min(river,lake);
}
function eastRoad(x) {
  const path=smooth(24,80,abs(x))*(16*sin(x/59)+6*sin(x/32));
  return mix(16,path,smooth(41,58,abs(x-100)));
}
function northRoad(z) {
  return 5*smooth(0,12,-z) + smooth(24,90,abs(z))*(23*sin(z/65)+9*sin(z/26));
}
function roadDistance(x,z) {
  if(abs(x-100)<40&&abs(z-16)<44)return cityStreet(x-100,z-16)?0:20;
  let ring=hypot(x*.94,z)-321-23*sin(x/56)-16*cos(z/41);
  // Join the northeast causeway, easing back to the original road at either end.
  if(abs(x-crown.x)<200&&abs(z-crown.z)<200){
   const [u,v]=estateLocal(x,z);
   ring=mix(52-v+2*sin(u/14),ring,smooth(30,120,max(abs(u),abs(v)-38)));
  }
  return min(abs(z-eastRoad(x)),abs(x-northRoad(z)),abs(ring),tradeDistance(x,z));
}
function relief(x,z) {
  const radius = campDistance(x,z);
  if(radius<22)return 0;
  const north = generation?.mountains==='scattered'?smooth(-.28,.68,noise(x/157+13,z/174-4))*smooth(62,140,radius):
   generation?.mountains==='lowlands'?0:smooth(125,450,-z);
  const hills = 8*noise(x/80,z/80)+3*noise(x/37,z/37);
  const ridge = 1-abs(noise(x/81+21,z/73));
  const roughness = noise(x/14,z/14)+.32*noise(x/6,z/6);
  const uplands = north*(17+ridge*ridge*46+8*noise(x/24,z/29))*(generation?.mountainHeight??1);
  const meadow = 7 + hills + 2.4*sin(x/25)*cos(z/37) + roughness;
  const foothills=generation?mix(.12,1,smooth(4,38,roadDistance(x,z))):1;
  const height = max(.1,meadow + uplands*foothills)*smooth(22,102,radius);
  const bank = shoreline(x,z);
  const edge=bank+1.32*noise(x/7,z/7)+.42*noise(x/2.7,z/2.7);
  const bed=waterLevel+clamp(edge*(.34-.14*wetland(x,z)),-3.3,2.1);
  return mix(bed,weatheredSlope(x,z,height,north,bank),smooth(2,59+60*north,bank));
}
const fallsZ=-112,fallsX=riverX(fallsZ)+5;
function waterfall(){
 const g=group(world,fallsX,waterLevel,fallsZ,-PI/2);
 const cliff=group(g);
 for(let i=-4;i<=4;i++){
  const h=7.4-abs(i)*.8;
  const rock=pick([0x595c5c,0x77766b,0x6a695e]);
  if(abs(i)<2){
   ball(cliff,rock,i*1.61,h*.32,-8.2,2.6,h*.74,2.66,rough);
   ball(cliff,rock,i*1.61,6.03,-3.61,2.48,1.94,3.65,rough);
  }else ball(cliff,rock,i*1.61+Math.sign(i)*1.21,h*.32,-3,2.31,h*.72,3.54,rough);
  if(abs(i)>1)ball(cliff,0x676863,i*1.86,.42,.19,1.48,2.2,1.61,rough);
 }
 for(const k of [-1,1])solid(g,k*5,-3.1,5.8,7.36,8);
 solid(g,0,-8,6,5.4,8);
 pack(cliff);
 const water=new T.MeshPhongMaterial({color:0x83d2e0,transparent:true,opacity:.8,side:T.DoubleSide});
 surface(g,water,16,24,(u,v)=>[(u-.5)*(3+v),8.07-8.3*v*v+.09*sin(u*39),-2.22+4.25*v+.09*cos(u*21)]);
 const flow=riverGarden(g,water);
 const spray=group(g);
 for(let i=0;i<34;i++)ball(spray,0xc8f3fa,rand(-2.2,2.2),.08,rand(1.69,2.57),.48,.29,.45,rough);
 pack(spray,false);
 const drops=new T.InstancedMesh(rough,mat(0xc3ebee),125),matrix=new T.Matrix4();
 g.add(drops);drops.frustumCulled=false;
 animations.push(t=>{
  const p=hero.body.position;
  g.visible=hypot(p.x-fallsX,p.z-fallsZ)<170;
  if(!g.visible)return;
  water.opacity=.8-.69*smooth(-1.6,.6,p.x-fallsX)*(1-smooth(1.6,2.9,abs(p.z-fallsZ)));
  flow(t);
  drops.visible=water.opacity>.25;
  spray.position.y=sin(t*6)*.058;
  for(let i=0;i<drops.count;i++){
   const v=(t*.82+i*.618)%1;
   matrix.makeScale(.049,.04+.32*v,.08).setPosition(sin(i*42)*(1.55+v*.49),8.14-8.25*v*v,-2.07+4.25*v);
   drops.setMatrixAt(i,matrix);
  }
  drops.instanceMatrix.needsUpdate=true;
 });
}

 // Surface flow follows the same river and lake as the terrain.
const water={x:208,z:0,width:350,depth:tileRadius*tileWidth*2,flow:`
   float river=170.+30.*sin(p.y/70.)+12.*sin(p.y/33.);
   float mask=smoothstep(12.,56.,abs(p.y+112.))*max(smoothstep(225.,315.,p.y),smoothstep(5.,85.,-p.y));
   river+=${variation.toFixed(7)}*mask*(13.*sin(p.y/87.+${bendA.toFixed(9)})+6.*sin(p.y/26.+${bendB.toFixed(9)}));
   float current=(1.-smoothstep(6.,13.,abs(p.x-river)))*(1.-smoothstep(70.,91.,p.y)+smoothstep(224.,245.,p.y));
   vec2 q=vec2(p.x-current*(river-170.),p.y-seconds*(.13+current*1.03));
`};
function shoals(){
 const schools=[];
 // River shoals follow the channel. The lake also has open-water schools.
 for(let z=-mapLimit;z<=mapLimit;z+=9)schools.push([riverX(z),z,true]);
 for(let z=77;z<=234;z+=11)for(let x=138;x<329;x+=11)
  if(waterLevel-elevation(x,z)>swimDepth+.34&&abs(x-riverX(z))>6)schools.push([x,z,false]);
 return schools;
}
function placeWildlife(place){
 for(const [id,kind,x,z] of [['stag','deer',6,40],['doe','deer',9,42],['warren','rabbit',-5,32],['den','fox',-42,6],['field','rabbit',35,11]])place(kind,x,z,id);
 const edge=465+60*floor((mapLimit-490)/60);
 for(let z=-edge;z<=edge;z+=60)for(let x=-edge;x<=edge;x+=60){
  if(generation)seed=streamSeed('wildlife',x,z);
  place(pick(['fox','rabbit','rabbit','deer']),x+rand(-21,21),z+rand(-21,21),'wild.'+x+'.'+z);
 }
}

const {camp,population}=expeditionCamp({
 people:[['Orin','Warlock'],['Bryn','Knight'],['Elowen','Ranger'],['Neris','Rogue']],
 notices:['At the stable','Keepsake','By the fire','The Still Meridian'],authors:['Tova','Venn','Orin','Lady Maud','Bryn'],
 signs:[[0,'South Ridge'],[11,'Highvale Meadows'],[20,'Briar Glen'],[33,'Whispering Woods']]
});

function castle(){
 let g=group(world,19,17,-638,.08),stone=0xc6b79f,roof=0x304463;
 g.scale.setScalar(5.1);for(let i=0;i<26;i++){
  const a=rand(0,TAU),r=rand(0,11);
  ball(g,pick([0x686967,0x807970,0x767471]),r*cos(a),1,r*sin(a),rand(4,8),rand(7,12),rand(4,7),rough,false)
 }
 function tower(x,z,y,r){
  rod(g,stone,x,y/2,z,r*.95,y,r*.79,10,false);
  rod(g,0xebd4ab,x,y-.22,z,r*.91,.72,r,10,false);
  rod(g,roof,x,y+1.95*r,z,r*1.16,4*r,.035,10,false);
  rod(g,gold,x,y+4.19*r,z,.076,.95*r,.025,6,false);
  for(let i=0;i<8;i++){
   const t=i*PI/4;
   box(g,0x373345,x+r*.808*sin(t),y-1.7,z+r*.808*cos(t),r*.21,1.24,.08,false).rotation.y=t
  }
 }
 for(const v of [[0,0,24,2.4],[-3,1,18,1.8],[3.5,-2,20,1.8],[5.3,1,16,1.45],[-6,0,15,1.7],[-2,4,16,1.4],[2,4,17,1.37],[7,-2,14,1.6],[0,2,20,.96],[-4,-3,21,1.24],[3,-5,18,1]])tower(...v);
 box(g,stone,0,12,1,11,6,6,false);
 for(let i=0;i<11;i++){
  let x=-11-i*4;
  box(g,stone,x,3,0,.94,11,1.8,false);
  hoop(g,stone,x-2,7.3,0,1.93,.48).scale.z=1.6;
  box(g,stone,x-2,9.54,0,4,.86,1.73,false)
 }
 pack(g,false);
 g.traverse(o=>{
   if(!o.isMesh)return;
   o.material=o.material.clone();
   o.material.onBeforeCompile=s=>{
    s.uniforms.veil=atmosphere.obscurity;
    s.fragmentShader='uniform float veil;\n'+s.fragmentShader.replace('#include <fog_fragment>',
     'gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,mix(.55,1.,veil));');
   };
 })
}

function areaName(p){
  const radius=campDistance(p.x,p.z);
  const area=settlementName(p) || (room?'Your Tent':radius<20?settings.camp.name:shoreline(p.x,p.z)<8?
    (hypot(p.x-233,p.z-155)<109?'Silverwater Lake':'Silverwater River'):
    p.z< -164?'Northern Heights':p.x< -95?'Whispering Woods':'Highvale Meadows');
  return area;
}

// Centred clearings with blended banks, in map metres. Local +Z faces the entrance.
const crown={saveId:'rosewatch-castle',name:'Rosewatch Castle',x:-272.5,z:241.4,r:56,angle:3*PI/4,type:'castle',build:(g,s)=>buildCastle(g,s)};
const reedhaven={saveId:'reedhaven',name:'Reedhaven',x:278,z:49,r:24,type:'village',build:buildReedhaven};
const additions=settings.settlements.map(plannedSite);
const sites=[
 {saveId:'alderwick-city',name:'Alderwick City',type:'city',x:100,z:16,r:48,build:city},
 {saveId:'sunfield-farm',name:'Sunfield Farm',x:30,z:180,r:26,type:'farm',build:farm},
 {saveId:'ivyfall-ruins',name:'Ivyfall Ruins',x:-180,z:-14,r:19,build:ruins},
 {saveId:'frostvein',name:'Frostvein',chambers:['Rime Vault','Miner’s Refuge','Frozen Gallery'],x:-23,z:-220,r:17,build:cavern},
 {saveId:'ember-hollow',name:'Ember Hollow',chambers:['Cinder Vault','Ash Gallery','Miner’s Refuge'],x:-320,z:-38,r:17,build:cavern},crown,
 {saveId:'pineford',name:'Pineford',x:-110,z:-118,r:29,type:'village',onTradeRoad:true,build:hamlet},
 {saveId:'briar-glen',name:'Briar Glen',x:-102,z:126,r:29,type:'village',onTradeRoad:true,build:hamlet},
 {saveId:'clover-dairy',name:'Clover Dairy',x:-216,z:-83,r:25,type:'farm',build:dairy},
 {saveId:'orchard-farm',name:'Orchard Farm',x:-202,z:160,r:25,type:'farm',build:orchard},reedhaven,...additions
];

const keeps=[crown,...additions.filter(s=>s.keep)];
function towerAt(p){return keeps.find(s=>s.keep.inSpire(p))}
function siteGround(x,z,y){
 for(const s of sites){
  const dx=x-s.x,dz=z-s.z;
  if(s.build===cavern){
   if(abs(dx)>37||abs(dz+13)>39)continue;
   const gap=caveGap(dx,dz);
   if(gap<14)return mix(s.y,y,smooth(0,14,gap));
   continue;
  }
  if(s===reedhaven){
   // A narrow shelf follows the buildings, leaving the natural lakeshore intact.
   if(abs(dx)>32||abs(dz)>38)continue;
   const gap=hypot(max(0,abs(dx)-17),max(0,abs(dz)-21));
   return mix(s.y,y,smooth(0,dz>0?12:16,gap));
  }
  if(s.keep){
   if(abs(dx)>100||abs(dz)>100)continue;
   const gap=s.keep.estateGap(x,z);
   // Feather into the original hills at varying distances beyond the masonry.
   // The estate's search bounds overlap Orchard Farm. Let later sites
   // grade their own foundations on top of the blended hillside.
   y=mix(s.y,y,smooth(0,39+10*noise(x/33,z/33),gap));
   continue;
  }
  if(abs(dx)>s.r+16||abs(dz)>s.r+16)continue;
  if(s.gap){
   const gap=s.gap(x,z);
   if(gap<16)y=mix(s.y,y,smooth(0,16,gap));
   continue;
  }
  return mix(s.y,y,smooth(s.r,s.r+16,hypot(dx,dz)));
 }
 return y;
}
function clearing(x,z){
 return sites.some(s=>s.build===cavern?caveGap(x-s.x,z-s.z)<1:s.keep?s.keep.estateGap(x,z)<2:s.gap?abs(x-s.x)<s.r&&abs(z-s.z)<s.r&&s.gap(x,z)<1:(x-s.x)**2+(z-s.z)**2<s.r*s.r);
}
// A building clearing excludes trees, but low plants still grow on open verges.
function gardenAt(x,z,margin){
 const town=sites.find(s=>s.keep?s.keep.estateGap(x,z)<2:hypot(x-s.x,z-s.z)<s.r);
 if(town?.build===cavern||!town?.walls||shelters.some(b=>{
  if(within(b,x,z,margin))return true;
  const dx=x-b.x,dz=z-b.z,forward=dx*b.s+dz*b.c-b.d;
  return forward>=0&&forward<2.1+margin&&abs(dx*b.c-dz*b.s)<1.25+margin;
 }))return false;
 if(town.walls.some(b=>within(b,x,z,margin)))return false;
 const u=x-town.x,v=z-town.z;
 if(town.keep){
  const [a,b]=town.keep.estateLocal(x,z);
  if(town.keep.castleCover({x,z})||abs(a)<2.6+margin&&b>5||abs(b-13)<1.5+margin&&abs(a)<22)return false;
 }
 if(town.build===farm&&abs(u)<14+margin&&abs(u)>2-margin&&abs(v-7)<8+margin)return false;
 if(town.build===dairy&&abs(u)<16&&v>-14&&v<2&&margin>.3)return false;
 if(town.build===ruins&&abs(u)<4&&abs(v)<10&&margin>.3)return false;
 if(town.layout){
  if(town.pathAt&&town.pathAt(x,z)<margin)return false;
  if(town.type==='farm'){
   const [a,b]=town.local(x,z);
   if(abs(a)<9+margin&&abs(abs(b)-20)<4+margin)return false;
  }
  return true;
 }
 if(town.type==='city'&&[[-1,0],[1,0],[0,1],[0,-1]].some(([i,j])=>cityStreet(u+i*margin,v+j*margin)))return false;
 return true;
}
function settlementName(p){
 const scene=landmarkAt(p.x,p.z);
 if(scene&&(scene.build!==shrine||inGrotto(p)))return scene.name;
 return caveRooms.find(b=>within(b,p.x,p.z))?.name||sites.find(s=>hypot(p.x-s.x,p.z-s.z)<s.r+3)?.name;
}
function shelterAt(p){
 return keeps.find(s=>s.keep.castleCover(p))||caveRooms.find(b=>within(b,p.x,p.z))||shelters.find(b=>within(b,p.x,p.z));
}
function settlements(){
 residents();
 for(const s of sites)buildSite(s);
 householdLights();
}
function city(g){
 fortify(g);
 expandAlderwick(g);
 for(const side of [-1,1]){
  const stall=group(g,side*3,0,4.7,PI);
  fixture(stall,tim(oak),0,.46,0,3.8,.92,1.4);
  awningCamera(stall,4.3,2.24,0);
  for(const a of [-1,1])for(const b of [-1,1])box(stall,walnut,a*1.78,1.33,b*.61,.1,2.66,.1);
  for(let i=-5;i<=5;i++){
   const c=cloth(i%2?ivory:side>0?teal:0xb43929);
   box(stall,c,i*.39,2.6,0,.4,.09,2.24).rotation.x=.17;
   ball(stall,c,i*.39,2.41,1.08,.199,.23,.06,rough);
  }
  for(let i=0;i<60;i++)ball(stall,pick([0xde4323,0xe3aa36,0x75943e]),rand(-1.6,1.6),1.04,rand(-.54,.54),.13,.14,.13,rough);
  marketHours(stall,3.59,.77,1.53);
  interact(stall,0,.9,1.5,'Try the produce',marketMeal);
 }
 const well=group(g,0,0,-4);
 for(let i=0;i<16;i++){
  const a=i*TAU/16;
  box(well,pick([limestone,0x766e62]),1.2*sin(a),.53,1.2*cos(a),.47,1.06,.36).rotation.y=a
 }
 rod(well,0x25616b,0,.66,0,1.08,.1);
 solid(well,0,0,2.66,2.66,1.1);
 for(const a of [-1,1])box(well,walnut,a*1.18,1.55,0,.2,3.1,.2);
 box(well,walnut,0,3.01,0,3.1,.21,.23);
 rod(well,oak,0,2,0,.03,2);
 interact(well,0,0,2.55,'Draw water',()=>displayMessage('Market well','You drink the cool water.'));
}
function farm(g){
 kitchenYard(g,-13.21,-11,0,true);
 cottage(g,-5,-11,0,'Sunfield Farm',0x9a4f31);
 // Continuous furrows run under the crops. Keep the original seed sequence
 // for the grain and gourds, including their spacing and lean.
 const soil=new T.MeshLambertMaterial({side:T.DoubleSide,map:texture(256,256,c=>{
  c.fillStyle='#70412b';c.fillRect(0,0,256,256);
  for(let i=0;i<5000;i++){
   c.fillStyle=i%2?'#42271688':'#e9bd7a59';
   c.fillRect(128+128*cos(i*67),128+128*sin(i*31),1+i%3,2+i%4);
  }
 })});
 const blade=geo([0,0,0,.16,.19,0,.08,.2,0,.27,.325,0],[0,1,2,1,3,2]);
 for(const side of [-1,1]){
  const field=group(g,side*8,0,7);
  surface(field,soil,72,24,(u,v)=>[
   12*(u-.5),(.054+.037*cos(24*PI*u))*sin(PI*min(.5,u*12,(1-u)*12,v*24,(1-v)*24)),16*(v-.5)
  ],false,(u,v)=>[u*6,v*8]);
  for(let i=-5;i<=5;i++)for(let j=-13;j<=13;j++){
   const x=i+rand(-.21,.21),z=j*.55;
   if(side<0){
    const y=rand(.72,1.07);
    rod(field,0xc3a54b,x,y*.5,z,.042,y,.036,4);
    ball(field,pick([0xe5a839,0xffcf56]),x,y,z,.114,.31,.14,rough).rotation.z=rand(-.34,.34);
    for(let k=0;k<3;k++)mesh(field,blade,k%2?0xa38a31:0xc2a642,x,y*.26+k*.117,z,false).rotation.y=(j+i)*2.1+k*2.39;
   }else{
    ball(field,0x588337,x,.16,z,.47,.23,.33,rough);
    if(j%2){
     const vine=group(field,x,.34,z,sin(i*j));
     form(vine,[0xe77624,0xd39829,0xc35720][abs(i+j)%3],
      [[-.22,.18,.18],[-.086,.306,.311],[.119,.294,.29],[.22,.19,.19],[.217,.067,.067]],16,.087);
     rod(vine,0x736233,0,.241,0,.041,.19,.032,5).rotation.z=.39;
     mesh(vine,blade,0x4e692b,0,.156,0,false).rotation.z=-.66;
    }
   }
  }
  for(let j=-8;j<=8;j+=2)box(field,walnut,side*6,.62,j,.18,1.24,.18);
  for(const y of [.42,.91])box(field,tim(oak),side*6,y,0,.12,.14,16);
  solid(field,side*6,0,.18,16,1.2);
 }
 const mill=group(g,10,0,-10);
 rod(mill,[0xffe6c6,"fieldstone"],0,4.5,0,3.17,9,2.21,12);
 rod(mill,[0xffeaba,"reeds"],0,10.52,0,2.83,3.14,.2,12);
 solid(mill,0,0,5.6,5.6,12);
 box(mill,walnut,0,1.29,3.04,1.64,2.6,.16);
 const sails=group(mill,0,7.44,3.58);
 for(let i=0;i<4;i++){
  const arm=group(sails);arm.rotation.z=i*PI/2;
  box(arm,walnut,0,3,0,.22,6,.22);
  // Canvas bellies slightly between each pair of battens.
  for(let j=2;j<6;j++){
   surface(arm,cloth(j===5?0x9b3b22:ivory),4,5,(u,v)=>[
    .094+u*1.31,j+v,.038+.131*sin(v*PI)*sin(u*PI)
   ]);
  }
  for(const u of [.141,1.33])box(arm,tim(0xa3673b),u,3.98,.075,.069,4.27,.086);
  for(const v of [2.148,4.872])box(arm,cloth(0xb1382b),.73,v,.146,1.309,.119,.047);
  for(let j=0;j<3;j++)box(arm,gold,.321+.424*j,5.49,.192,.197,.197,.048).rotation.z=PI/4;
  for(let j=2;j<=6;j++)box(arm,tim(oak),.71,j,.09,1.55,.09,.13);
 }
 ball(sails,brass,0,0,0,.47);
 pack(sails);
 animations.push(t=>{if(g.visible)sails.rotation.z=-t*.32});
}
function cavern(g,s){buildMine(g,s,s.x>-100)}

// Short spurs from the roads to the entrances.
function reedLane(v){return 5*smooth(20,54,-v)*sin((v+20)*.076)}
function footpath(x,z){
 for(const s of additions)if(s.pathAt&&abs(x-s.x)<(s.approachLength||s.r)+2&&abs(z-s.z)<(s.approachLength||s.r)+2){
  const gap=s.pathAt(x,z);
  if(gap<4)return gap+1.85;
 }
 if(abs(x-reedhaven.x)<26&&z>=eastRoad(x)-1&&z<reedhaven.z+30){
  const v=z-reedhaven.z,u=x-reedhaven.x;
  if(v< -10)return abs(u-reedLane(v))-(v< -20?.35:.5);
  return reedPaths.at(u,v)+1.85;
 }
 for(const s of sites){
  if(s.build!==hamlet||abs(x-s.x)>26||abs(z-s.z)>26)continue;
  return (s.z<0?pinePlan:briarPlan).paths.at(x-s.x,z-s.z)+1.85;
 }
 if(x<-160&&x>-245){
  if(z>=-120&&z<=-83)return abs(x+216);
  if(z>=124&&z<=160)return abs(x+202);
 }
 if(x>9&&x<42&&z>169&&z<202)
  return min(abs(z-175),abs(x-30),z<175?abs(x-25):10);
 if(abs(x+180)<6&&z>=-20&&z<2)return abs(x+180)-.6;
 if(x>=-23&&x<=northRoad(z)&&abs(z+207)<4)return abs(z+207);
 if(abs(x+320)<3&&z>=-30&&z<eastRoad(x))return abs(x+320);
 return 20;
}
// Join each curtain section to both gate towers.
function fortify(g){
 for(const chain of alderWalls){
  for(let i=1;i<chain.length;i++){
   const [x,z]=chain[i-1],[u,v]=chain[i];
   const length=hypot(u-x,v-z);
   const wall=group(g,(x+u)/2,0,(z+v)/2,-atan2(v-z,u-x));
   solid(wall,0,0,length+.18,.67,4.35);
   g.userData.kit.block(wall,[0xffffff,'fieldstone'],0,2.14,0,length+.18,4.28,.68);
   box(wall,limestone,0,4.23,0,length+.26,.25,.96);
   box(wall,0x60584e,0,.36,0,length+.2,.72,.88);
   const merlons=round(length/1.49);
   for(let j=0;j<merlons;j++)box(wall,limestone,length*((j+.5)/merlons-.5),4.72,0,.84,.83,.76);
  }
 }
 for(const s of [-1,1]){
  const gate=group(g,s*40,0,0,s*PI/2);
  for(const side of [-1,1]){
   const tower=group(gate,side*4.86,0,0);
   solid(tower,0,0,3.38,3.96,8.35);
   g.userData.kit.block(tower,[0xffffff,"fieldstone"],0,2.95,0,3.27,6.1,3.92);
   for(const face of [-1,1]){
    for(let row=0;row<12;row++){
     for(let j=0;j<4;j++){
      const c=[0x96897a,0x8c8275,0xa99d8b,0x8c8479][(row*3+j)%4];
      box(tower,c,(j-1.5)*.81,.25+.49*row,face*1.98,.792,.46,.13);
     }
    }
    box(tower,0x29251f,0,4.66,face*2.06,.22,1.12,.08);
    box(tower,cloth(0x852b31),0,2.64,face*2.11,1.09,2.51,.06);
    box(tower,brass,0,2.67,face*2.16,.52,.52,.069).rotation.z=PI/4;
    lamp(tower,-side*1.42,2.69,face*2.24,1.64);
   }
   box(tower,limestone,0,5.92,0,3.73,.46,4.46);
   rod(tower,[0x8496b3,"shakes"],0,7.37,0,3.42,2.54,.13,4).rotation.y=PI/4;
   rod(tower,brass,0,8.71,0,.155,.61,.007,7);
  }
  box(gate,walnut,0,5.16,0,6.68,1.76,3.31);
  for(const face of [-1,1]){
   const panel=group(gate,0,0,0,face===1?0:PI);
   for(const side of [-1,1])beam(panel,tim(oak),[side*3.23,3.14,1.47],[side*1.92,4.39,1.47],.28,.26,4);
   for(const y of [4.39,5.84])box(panel,tim(oak),0,y,1.69,6.68,.22,.21);
   for(let i=-1;i<=1;i++)box(panel,tim(oak),i*2.39,5.09,1.69,.2,1.43,.2);
   notice(panel,face===1?'Alderwick City':s<0?'Pineford':'Briar Glen',0,5.09,1.85);
  }
 }
}

// Local metres around the market. Each lot faces its own street or court.
// [name, x, z, bearing in degrees from +Z, half width, half depth, use]
const alderLots=[
 ['The Copper Hart',-8,-10,10,4,3.55,'inn'],
 ['The Forge',7.65,-11.3,-15,4,3.55,'smith'],
 ['Westwatch',-19.8,-7.2,22,3.3,3.2,'tower'],
 ['The Wayfarer',-32,-8.7,55,4,3.55,'merchant'],
 ['Bellfounder’s House',-32,-19,76,3.5,3.2,'hut'],
 ['Church of the Dawn',-17,-23,34,4,4.7,'church'],
 ['North Row',-20,-34,17,3.5,2.95,'hut'],
 ['Candle End',-10,-35,-16,3.6,3,'hut'],
 ['Alder Hall',1,-24.4,-9,6.1,3.9,'manor'],
 ['The Counting House',14,-32,-33,3.9,3.8,'merchant'],
 ['The Tannery',24,-26,-55,3.76,3.55,'hut'],
 ['Lantern House',33.6,-17.5,-66,4,3.55,'home'],
 ['The Gilded Loom',21.3,-12.4,-25,4.65,3.45,'merchant'],
 ['Quill Court',33,-6.8,-37,3,2.7,'hut'],
 ['Rose Cottage',-10,11,156,4,3.55,'home'],
 ['Oak Cottage',8.6,10.8,201,4,3.55,'home'],
 ['Reed End',-21.4,10,131,2.85,2.7,'hut'],
 ['Ivy House',-33,9,154,4,3.55,'home'],
 ['Spinner’s End',-31,21,65,3.87,3.52,'barn'],
 ['Willow Lodge',-16,23,168,3.8,3.4,'hut'],
 ['Dyer’s Row',-16,33.6,163,3.85,3.16,'hut'],
 ['Old Byre',-5,34,187,3.45,3.9,'barn'],
 ['Piper’s Rest',6,35,206,3.75,3.16,'hut'],
 ['The Malt House',0.5,22.25,123,3.65,3.4,'barn'],
 ['Mill Lane Bakery',20.7,8.6,199,4.1,3.4,'baker'],
 ['Cooper’s Yard',32.6,12.5,241,3.65,3.6,'barn'],
 ['The Ropery',25,24,234,3.87,3.52,'barn'],
 ['Aster Yard',2,-36.6,6,3.55,2.85,'hut'],
 ['Pear Tree Close',13,24.5,196,3.2,3,'hut']
];
const alderWalls=[
 [[-40,-3.3],[-40,-15],[-37,-28],[-22,-40],[-6,-43],[16,-39],[32,-31],[40,-22],[40,-3.3]],
 [[-40,3.3],[-40,17],[-37,27],[-22,39],[-8,41],[12,43],[26,36],[38,25],[40,11],[40,3.3]]
];
const alderHighStreet=[[-40,0],[-34,0],[-24,2.9],[-15,2],[-7,0],[0,0],[8,0],[19,-2.8],[26,-2.3],[34,0],[40,0]];
// Half-width and control points. Branches meet at shared junctions.
const alderLanes=[
 [2.65,alderHighStreet],
 [5.4,[[-3,-.25],[2,.45],[4,0]]],
 [2.65,[[-15,-16],[-12,-17]]],
 [2.4,[[8,18],[10,19]]],
 [1.65,[[-24,2.9],[-25,-5],[-25,-13],[-22,-15.4],[-18,-14.5],[-13,-16],[-7,-18.3],[0,-17.7],[9,-19],[16,-23],[24,-19.3],[28.48,-13.6],[26,-2.3]]],
 [1.3,[[-25,-13],[-26,-22],[-24,-28],[-15,-30],[-7,-27],[-7,-18.3]]],
 [1.25,[[0,-17.7],[.5,-12],[0,-8],[-3,-6],[-8,-5],[-10,1]]],
 [1.3,[[-13,-16],[-14,-9],[-13.65,-5],[-15,2]]],
 [1.2,[[9,-19],[13.8,-15],[14,-9],[10,-5],[8,0]]],
 [1.15,[[16,-23],[10,-26],[7,-31.6],[0,-31.3],[-5.6,-30.5],[-7,-27]]],
 [1.6,[[-24,2.9],[-27,8],[-26,15],[-21,17],[-12,17],[-5,20],[1.2,14.3],[5.7,17.1],[9,19.5],[17,16],[25,17],[27,10],[26,-2.3]]],
 [1.3,[[-26,15],[-24,24],[-20,28],[-10,28],[-5,26.8],[0,29.3],[4,29],[12,30],[18,27],[19,20],[17,16]]],
 [1.25,[[-15,2],[-16,9],[-21,17]]],
 [1.45,[[0,0],[0,7],[-2,13],[-5,20],[-5,26.8]]],
 [1.35,[[19,-2.8],[15,4],[14,11],[17,16]]],
 [1.2,[[14,-9],[19,-6],[26,-2.3]]],
 [1.3,[[0,-8],[6,-5],[10,-5]]],
 [1.1,[[9,19.5],[7,23],[4,29]]]
];

// Rasterize once. The same signed distance field trims the paving mesh and
// keeps grass off the lanes. Taking the union avoids seams at forks.
const alderPlan=cityPlan(alderLots,alderLanes,44);
function cityStreet(x,z){return alderPlan.at(x,z)<0}

function expandAlderwick(g){
 paveStreets(g,alderPlan);
 for(const [name,x,z,bearing,w,d,use] of alderLots){
  furnishPlot(g,{name,x,z,a:bearing,w,d,use,id:'church-of-the-dawn',seats:'chapel',
   plaster:name==='Rose Cottage'?0xf1af90:undefined});
 }
 // Guild pennants stretch between the actual upper floors.
 for(const [x,z,u,v] of [[-9,-8,-11,9],[9,-8,8,10]]){
  const span=hypot(u-x,v-z),rope=group(g,x,7.44,z,atan2(u-x,v-z));
  const points=[];
  for(let i=0;i<=18;i++){
   const y=-1.42*sin(i*PI/18);
   points.push([0,y,span*i/18]);
   if(i===18)continue;
   const panel=group(rope,0,-1.42*sin((i+.5)*PI/18),span*(i+.5)/18,PI/2);
   panel.rotation.z=.25*cos((i+.5)*PI/18);
   mesh(panel,geo([-.44,0,0,.44,0,0,0,-1,.094],[0,1,2],[0,1,1,1,.5,0]),cloth(i%2?0xa13d28:0xd9a747));
  }
  cable(rope,walnut,points,.033);
 }
 for(const k of [-1,1]){
  marketBooth(g,k*5,-3.3,k===1);
  villageSeat(g,k*10,3.65,PI,k<0?'market.west':'market.east');
 }
 villageSeat(g,-9,-14.75,PI-.42,'north-court');
 villageSeat(g,-22,19.4,PI-.16,'south-court');
 freightCart(g,12.6,36,0);
 freightCart(g,22,1.5,-1.46);
 for(const [x,z,a] of [[-18,-1,.34],[30,4,-.24],[-23,-24,.64],[20,31,-.5]]){
  const stack=group(g,x,0,z,a);
  crate(stack,0,0,.94);crate(stack,1.03,0,.93);crate(stack,.43,0,.76,.14,.94);
  barrel(stack,-1,0);
 }
 for(const [x,z] of [[-29,-1.8],[-13.65,5.25],[-8,-20.3],[-24,19.5],[12.95,15.7],[11,-16.8],[28,-4],[1.45,10]]){
  const post=group(g,x,0,z);
  fixture(post,walnut,0,1.51,0,.2,3.02,.2);
  box(post,walnut,0,2.91,0,.21,.17,1.51);
  lamp(post,0,2.42,.61,1.45);lamp(post,0,2.42,-.61,1.45);
  rod(post,limestone,0,.26,0,.34,.52,.24);
 }
}

// Paths and plots in village metres. The carters follow the same bends.
function villagePlan(pine){
 const plots=pine?
  [[-15,-11,32],[.8,-15,-19],[14,-9,-41],[-14,12,134],[15,13,219],[.7,18,191]]:
  [[-14,-13,37],[-1,-10,11],[14.5,-14,-27],[-15,11,156],[14,10,235],[-2,18,164]];
 const road=[[-20,0],[-15,0],[-8,pine?2.45:-2.3],[0,0],[9,pine?-1.85:2.1],[16,0],[20,0]];
 const lanes=pine?[
  [[-15,0],[-11,-5],[-5,-7],[-1,-10],[5,-8],[10,-4],[16,0]],
  [[-15,0],[-10,3],[-9,8],[-4,12],[2,11],[10,8],[9,-1.85]],
  [[0,0],[1,5],[-1,11]]
 ]:[
  [[-15,0],[-10,-8],[-5,-6],[2,-5],[9,-8],[13,-6],[16,0]],
  [[-15,0],[-10,4],[-8,10],[0,12],[6,9],[10,7],[9,2.1]],
  [[0,0],[-.65,6],[0,12]]
 ];
 const lots=plots.map(([x,z,a],i)=>['',x,z,a,0,[3.8,3.55,3.36,3.55,3.1,3.55][i]]);
 return {plots,road,paths:cityPlan(lots,lanes.map(p=>[1.65,p]),27)};
}
const pinePlan=villagePlan(true),briarPlan=villagePlan(false);
const reedPaths=cityPlan([],[
 [2.1,[[0,-11],[.35,-7],[-1.9,-2],[-1,4],[-2,8],[.5,12]]],
 [1.65,[[-8,4],[-4,3],[-1,4],[4,6],[8,3]]],
 [1.5,[[0,-6],[4,-3],[6,1],[8,3]]],
 [1.55,[[-2,8],[-7,10],[-9,15],[-7.6,22],[-10,28]]],
 [1.6,[[4,6],[8,9],[7.8,14],[10,20],[8,28]]],
 [1.9,[[-3,-3],[0,-2],[2,0]]]
],30);

const dairyHerd=[];
function hamlet(g,s){
 const pine=s.z<0,sides=[-1,1],color=pine?0x28504b:0x822e41;
 kitchenYard(g,pine?-7.7:6.7,pine?-16:-16.6,0,false);
 const {plots}=pine?pinePlan:briarPlan;
 s.centralPlot=min(...plots.map(([x,z])=>hypot(x,z)));
 const [inn,home,shop,lodge]=plots.map(([x,z,a])=>[x,z,a*PI/180]);
 const buildings=[
  [pine?'The Pine Marten':'The Fox & Rose',4.4,3.8,'merchant'],
  [pine?'Pitch House':'Briar House',4,3.55,'home'],
  [pine?'Sawyer’s Shed':'The Honey Oven',3.65,3.36,pine?'barn':'baker'],
  [pine?'Cedar Lodge':'Weaver’s Cottage',4,3.55,'home'],
  [pine?'Northwatch':'Honeycomb House',3.15,3.1,pine?'tower':'hut'],
  [pine?'Timber Hall':'Glen Hall',4.85,3.55,pine?'barn':'manor']
 ];
 buildings.forEach(([name,w,d,use],i)=>{
  const [x,z,a]=plots[i];
  furnishPlot(g,{name,x,z,a,w,d,use});
 });
 for(const k of sides){
  const gate=group(g,k*20,0,0,k*PI/2);
  for(const a of sides){
   fixture(gate,walnut,a*3.88,2.52,0,.48,5.04,.55);
   box(gate,limestone,a*3.88,.5,0,.72,1,.76);
   lamp(gate,a*3.88,2.86,.52,1.35);
   beam(gate,walnut,[a*3.8,3.21,0],[a*2.35,4.87,0],.22,.22,4);
   box(gate,cloth(color),a*3.54,3.42,.34,.69,2.12,.08);
   box(gate,gold,a*3.54,3.26,.41,.35,.35,.04).rotation.z=PI/4;
  }
  box(gate,walnut,0,5.02,0,8.52,.68,.67);
  notice(gate,s.name,0,5,.36);
  for(const a of sides)box(gate,tim(0x483331),0,5.48,a*.41,8.97,.18,1.06).rotation.x=.46*a;
  for(const z of [-5,5]){
   const post=group(g,k*6,0,z);
   fixture(post,walnut,0,1.27,0,.14,2.54,.14);
   lamp(post,0,2.61,0,1.28);
  }
  barrel(g,19*k,5);crate(g,19*k,6.2,.89);
  if(pine){
   const pile=group(g,k*4,0,7);
   solid(pile,0,0,3.6,1.7,1.43);
   for(let j=0;j<3;j++)for(let i=0;i<3-j;i++){
    const y=.27+j*.46,z=(i-1+j*.5)*.54;
    beam(pile,tim(0x644226),[-1.69,y,z],[1.69,y,z],.27,.27,9);
    for(const a of sides)rod(pile,0xc8955b,a*1.7,y,z,.218,.04).rotation.z=PI/2;
   }
  }else marketBooth(group(g,4*k,0,6.3,PI+k*.19),0,0,k>0);
 }
 const route=[[-14,-3.6],[-4,-3.7],[4,-3.7],[14,3.6]];
 countryResident(s,pine?'Idris':'Mariel','Guard','guard',[-18,3],[[17,3.5],[7,-3.6],[-12,-3.6]],-PI/2,'Keep the middle of the road clear for the carters.',color);
 countryResident(s,pine?'Joss':'Elin','Guard','guard',[18,-3],[[-17,-3.5],[-7,3.6],[12,3.6]],PI/2,'I take the other gate after dark.',color);
 countryResident(s,pine?'Hollis':'Fern','Innkeeper','shopkeeper',inn.slice(0,2),route,inn[2],'The next cart goes all the way around the valley.',0x8e4632);
 countryResident(s,pine?'Edric':'Vera',pine?'Sawyer':'Baker','shopkeeper',shop.slice(0,2),route,shop[2],pine?'The pine logs go to Alderwick.':'We bake with apples from Orchard Farm.',0x855322);
 countryResident(s,pine?'Kit':'Elsie','Civilian','civilian',lodge.slice(0,2),route,lodge[2],'The road brings news from the other villages.',0x476761);
 countryResident(s,pine?'Mae':'Ronan','Civilian','civilian',home.slice(0,2),route,home[2],'You can follow the carts back to Alderwick.',0x594a81);
}
function farmstead(g,s){
 kitchenYard(g,-16.81,10,PI,s.build===dairy);
 cottage(g,-9,10,PI,s.name,0x96422a);
 hall(g,10,11,PI,'Hay Barn',4.2,3.64,'barn');
 crate(g,4,9);barrel(g,4,10.2);
 notice(g,s.name,2.72,1.84,-15);
 fixture(g,walnut,2.72,1,-15.08,.14,2,.14);
 for(const side of [-1,1]){
  const pen=group(g,side*9,0,-6);
  for(const z of [-8,8]){
    const length=z<0?14:10;
    const x=z<0?0:side*2;
    solid(pen,x,z,length,.16,1.16);
    for(const y of [.44,.94])box(pen,tim(oak),x,y,z,length,.14,.12);
    for(let i=0;i<=length;i+=2)box(pen,walnut,x-length/2+i,.6,z,.17,1.2,.17);
  }
  for(const k of [-1,1]){
   for(const y of [.44,.94])box(pen,tim(oak),7*k,y,0,.13,.14,16);
   solid(pen,7*k,0,.16,16,1.16);
   for(let i=-6;i<=8;i+=2)box(pen,walnut,k*7,.6,i,.17,1.2,.17);
  }
  countryResident(s,s.build===dairy?(side<0?'Bess':'Tomas'):(side<0?'Mara':'Silas'),'Farmer','farmer',
   [side*4,0],[[side*4,4],[side*9,5],[0,-9]],PI,
   s.build===dairy?'We send fresh milk to Pineford each morning.':'The red apples are ripe for picking.',side<0?0x76452f:0x487244);
 }
}
function orchard(g,s){
 farmstead(g,s);
 for(const k of [-1,1])for(const x of [6,12])for(const z of [-11,-6,-1]){
  const tree=group(g,k*x,0,z);
  solid(tree,0,0,.59,.59,3.5);
  rod(tree,[0x986937,"bark"],0,1.31,0,.29,2.62,.16);
  for(const j of [-1,1]){
   beam(tree,[0x79502c,"bark"],[0,1.46,0],[j,2.92,0],.17,.08);
   ball(tree,[j<0?0x799a46:0x537e41,"leaves"],j*.87,3.18,0,1.54,1.39,1.78,rough);
  }
  ball(tree,[0x8aac52,"leaves"],0,4.07,0,1.78,1.39,1.6,rough);
  for(let i=0;i<24;i++){
   const a=i*TAU/24;
   ball(tree,i%3?0xaa2525:0xe9a235,1.96*sin(a),2.93+.47*cos(3*a),1.48*cos(a),.16,.17,.16,rough);
  }
  shadow(tree,0,0,6.6,5.4,.7);
 }
 for(let i=0;i<4;i++){
  const x=-5-i;
  crate(g,x,4.28,.88);
  for(let j=0;j<9;j++)ball(g,0xb73d24,x+(j%3-1)*.24,.92,4.28+(floor(j/3)-1)*.24,.14,.15,.14,rough);
 }
}
function dairy(g,s){
 farmstead(g,s);
 for(const side of [-1,1]){
  fixture(g,tim(wood),side*11,.38,.45,4,.76,.85);
  box(g,0x4e848d,side*11,.77,.45,3.74,.05,.67);
  for(let i=0;i<3;i++)milkCow(s,side*(7+i*2.7),-9+(i%2)*5,side*1.15+i*1.8);
 }
}
function milkCow(s,x,z,phase){
 const cow=group(world,s.x+x,s.y,s.z+z),body=group(cow),legs=[];
 const hide=phase>2?0x78442a:0x302a25,cream=0xeee2c9;
 ball(body,cream,0,1.15,0,.47,.51,1.06);
 ball(body,hide,0,1.19,-.68,.46,.49,.5);
 ball(body,0xe29d88,0,.75,-.51,.27,.25,.34);
 for(const k of [-1,1]){
  ball(body,hide,k*.329,1.28,.32,.14,.31,.36);
  ball(body,hide,k*.29,1.47,-.15,.12,.17,.26);
  for(const j of [-1,1]){
   const l=group(cow,k*.25,1.02,j*.69);
   rod(l,cream,0,-.52,0,.088,.88,.14);
   ball(l,hide,0,-.98,.035,.12,.1,.152);packFur(l);legs.push([l,k*j]);
  }
 }
 const neck=group(cow,0,1.25,.67);
 ball(neck,hide,0,.11,.43,.33,.32,.51);
 ball(neck,cream,0,.14,.78,.28,.36,.34);
 ball(neck,0xd39883,0,-.048,1.04,.26,.18,.18);
 for(const k of [-1,1]){
  ball(neck,hide,k*.29,.32,.72,.21,.093,.11).rotation.z=k*.22;
  beam(neck,ivory,[k*.17,.39,.69],[k*.31,.59,.72],.085,.012);
  ball(neck,0x231e19,k*.212,.21,.96,.045);
  ball(neck,hide,k*.096,-.034,1.19,.04);
 }
 const tail=group(cow,0,1.51,-1.04);
 rod(tail,cream,0,-.4,0,.026,.81);ball(tail,hide,0,-.84,0,.067,.17,.066);
 packFur(body);packFur(neck);packFur(tail);shadow(cow,0,0,2.38,3.7);
 dairyHerd.push(cow);
 animations.push(t=>{
  cow.visible=s.root.visible&&hero.body.position.distanceTo(cow.position)<100;
  if(!cow.visible)return;
  const a=t*.22+phase,pace=smooth(.03,.65,1+sin(a));
  cow.position.x=s.x+x+1.12*sin(a);cow.position.z=s.z+z+1.65*cos(a);
  cow.rotation.y=atan2(1.12*cos(a),-1.65*sin(a));
  neck.rotation.x=.16+.96*max(0,sin(t*.58+phase));tail.rotation.z=.42*sin(2*t+phase);
  for(const [leg,k] of legs)leg.rotation.x=k*.19*pace*sin(4*t+phase);
 });
}

function buildReedhaven(g,s){
 const saved=seed;
 seed=81243;
 const sides=[-1,1],post=tim(0x513523),oakBeam=tim(0x735033),shade=0x291e18,
  sill=0xb6a48a,stone=[0xffffff,'fieldstone'],boards=[0xffffff,'lapboard'];
 const {house,overhang,block,brace,pot}=g.userData.kit;
 function atShore(x,z,size){
  const tree=group(g,x,0,z);
  tree.scale.setScalar(size);
  solid(tree,0,0,.61*size,.61*size,4);
  beam(tree,[0x88593a,"bark"],[0,-.3,0],[.4,4.35,.26],.35,.16);
  for(let i=0;i<9;i++){
   const a=i*2.39,y=rand(3.2,4.9),u=2.1*sin(a),v=2.1*cos(a);
   beam(tree,[0x785334,"bark"],[.23,y*.57,.17],[u,y,v],.136,.069);
   for(let j=0;j<5;j++)ball(tree,[pick([0x637d41,0x94a840,0x6a8637,0xa3b755]),"leaves"],
     u+rand(-.81,.81),y+rand(-.57,.82),v+rand(-.83,.83),1.25,1.09,1.17,rough);
  }
  ball(tree,[0x829643,"leaves"],.28,5.63,.18,1.88,1.7,1.98,rough);
  shadow(g,x,z,7,6,.68);
 }
 function gardens(){
  for(const k of sides){
   atShore(13.65*k,14.3,1.25);
   atShore(14.25*k,-11.6,.95);
   atShore(9.39*k,-18.54,1.12);
   const rail=group(g,k*6.66,0,-17.2);
   for(let i=-3;i<=3;i++)box(rail,oakBeam,i*.67,.49,0,.57,rand(.81,1.2),.098);
   box(rail,post,0,.65,-.12,4.8,.12,.12);
   solid(rail,0,0,4.75,.24,1.13);
   for(let i=0;i<16;i++){
    const x=rand(-2.39,2.39);
    ball(rail,i%2?0x657638:0x495c27,x,.27,-.55,.45,.39,.45,rough);
    ball(rail,i%3?0xd4a551:0xad5944,x,.64,-.6,.104,.09,.11,rough);
   }
   for(let i=0;i<4;i++){
    const x=k*(3.74+.54*i);
    ball(g,i%2?0x586428:0x435636,x,.23,8.01,.44,.32,.38,rough);
   }
   for(let i=0;i<6;i++)pot(g,k*(3.15+i*.39),.057,9.78,.144+.036*cos(i*4),i%2?0xa6693e:0x7d432b);
  }
 }
 function passage(){
  const span=group(g,0,0,-15.15);
  block(span,boards,0,4.59,0,7.36,.3,2.77);
  overhang(span,0,0,7.5,3.1,4.35);
  for(const k of sides){
   const face=group(span,0,0,1.31*k,k>0?0:PI);
   block(face,boards,0,5.22,0,7.28,1.29,.21);
   for(const y of [4.57,5.79,6.96])box(face,post,0,y,0,7.38,.22,.33);
   for(let i=-2;i<=2;i++)box(face,oakBeam,i*1.29,5.73,.11,.21,2.66,.25);
   for(let i=-2;i<2;i++)brace(face,i*1.29,4.65,.21,(i+1)*1.29,5.71,.12);
   for(const a of sides){
    beam(face,post,[a*3.59,3.05,0],[a*1.8,4.5,0],.28,.27,4);
    beam(face,oakBeam,[a*3.59,3.71,0],[a*.94,4.51,0],.18,.19,4);
    box(face,post,a*3.52,2.35,0,.26,4.7,.32);
    solid(face,a*3.52,0,.26,.32,4.7);
   }
   const slope=group(span,0,7.53,k*.88);slope.rotation.x=k*.54;
   block(slope,[0xe6dbcd,'shakes'],0,0,0,7.59,.23,2.17);
  }
  lamp(span,0,3.96,-.95,1.45);
 }
 function well(){
  const b=group(g,2.19,0,3.09);
  rod(b,stone,0,.132,0,1.59,.24,1.59,16);
  rod(b,limestone,0,.599,0,1.08,.75,1.08,16);
  for(let j=0;j<4;j++)for(let i=0;i<15;i++){
   const a=(i+j*.5)*TAU/15,r=j===0?1.56:1.04;
   box(b,pick([0x8b8276,0xb1a086,0x796f63,0xa99c85]),r*sin(a),.16+j*.252,r*cos(a),
    r*.404,.238,j===0?.73:j===3?.43:.34).rotation.y=a;
  }
  solid(b,0,0,2.57,2.57,1.12);
  rod(b,0x346673,0,.62,0,.94,.06,.94,18);
  for(const a of sides){
   box(b,post,a*1.1,1.58,0,.19,3.17,.23);
   brace(b,a*1.12,2.41,0,a*.6,3.04);
  }
  box(b,oakBeam,0,3.13,0,2.77,.25,.3);
  beam(b,tim(0x916842),[-1.3,2.07,0],[1.51,2.07,0],.13);
  for(let i=-6;i<=6;i++)hoop(b,0xb1925e,i*.05,2.07,0,.148,.029).rotation.y=PI/2;
  rod(b,0x9f8050,0,1.46,-.14,.026,1.24);
  rod(b,tim(wood),.51,1.28,-.91,.158,.46,.227);
  hoop(b,iron,.51,1.52,-.91,.21,.019);
  shadow(b,0,0,5.4,5.4,.74,.07);
  interact(b,0,0,2.45,'Draw water',()=>displayMessage('Reedhaven well','The water is cool and clear.'));
 }
 function stall(b,x,d,color,produce){
  const shop=group(b,x,0,d);
  surface(shop,cloth(color),14,9,(u,v)=>[(u-.5)*3.95,3.33-.58*v-.31*sin(v*PI)-.12*sin(u*PI),.15+v*2.7]);
  surface(shop,cloth(color),32,1,(u,v)=>[(u-.5)*3.95,2.75-.12*sin(u*PI)-v*(.17+.052*sin(u*TAU*8)),2.84+.04*v]);
  overhang(shop,0,1.5,4,2.86,2.37);
  for(const k of sides){
   box(shop,oakBeam,k*1.78,1.42,2.64,.105,2.86,.105);
   solid(shop,k*1.78,2.64,.13,.13,2.87,false);
   beam(shop,walnut,[k*1.78,2.15,2.64],[k*1.78,2.73,1.82],.08,.08,4);
  }
  box(shop,oakBeam,0,2.65,2.64,3.98,.12,.13);
  block(shop,boards,0,.527,2.16,3.16,1.06,1.07);
  solid(shop,0,2.16,3.16,1.07,1.06);
  box(shop,oakBeam,0,1.07,2.16,3.34,.12,1.22);
  box(shop,cloth(produce?0x8d3c31:0x3e615b),0,.835,2.81,2.47,.62,.034);
  for(let i=-2;i<=2;i++){
   if(produce){
    box(shop,walnut,i*.6,1.17,2.16,.56,.14,.95);
    for(let j=0;j<12;j++)ball(shop,[0xc08b2c,0x8d9d38,0x9e2c1f,0x5d7934,0xb04320][i+2],
     i*.6+(j%3-1)*.177,1.31+rand(0,.046),1.83+floor(j/3)*.214,.1,.115,.104,rough);
   }else pot(shop,.6*i,1.13,2.24,rand(.19,.28),pick([0x2d645f,0xa45536,0xcf9945]));
  }
  shadow(shop,0,1.73,5.21,3.57,.82,.078);
  interact(shop,0,2.89,1.46,produce?'Try the apples':'Inspect the pottery',produce?meal:
   ()=>displayMessage('Slipware','The potter paints reeds in white clay before firing the glaze.'));
 }
 function line(z,w,y,linen){
  const sag=u=>y-.9*sin(PI*u);
  cable(g,walnut,[[-w,y,z],[-.5*w,sag(.25),z],[0,sag(.5),z],[.5*w,sag(.75),z],[w,y,z]],.026);
  for(let i=1;i<16;i++){
   const u=i/16,x=(u*2-1)*w;
   if(linen){
    if(i%3!==0||i===15)continue;
    const fabric=new T.MeshPhongMaterial({map:assets3.fabric,color:i===6?0x975145:0xe2d6bb,side:T.DoubleSide});
    const sheet=surface(g,fabric,8,4,(a,v)=>[x+a-.5,sag(u+(a-.5)/(2*w))-v*(1.02+.26*cos(i)),z]);
    const pos=sheet.geometry.attributes.position;
    animations.push(t=>{
     if(!g.visible)return;
     for(let j=0;j<pos.count;j++){
      const v=floor(j/9)/4;
      pos.setZ(j,z+v*(.17+.08*sin(j%9*2.15+i)+.14*sin(2*t+i+v)));
     }
     pos.needsUpdate=true;sheet.geometry.computeVertexNormals();
    });
   }else{
    const c=cloth([0x984231,0xc88e3f,0x305b57,0xe1cc98][i%4]);
    const v=sag(u);
    mesh(g,geo([x-.31,v,z,x+.31,v,z,x+.04,v-.78,z+.09],[0,1,2],[0,1,1,1,.5,0]),c);
   }
  }
 }

 house(-7.65,-11.8,PI/2,4.65,4,'potter','Clay & Kiln',0xf3d194,'pantile',3.65);
 house(7.95,-11.8,-PI/2,4.2,4.25,'store','The Granary',0xe8c999,'shakes',3.1);
 const shop=house(-11.65,3.9,1.74,4.5,4,'shop','The Pear Tree',0xebddbe,'shakes',4.24);
 house(11.9,2.33,-1.26,4.54,4,'cottage','Reed Cottage',0xf4ddae,'reeds',3.59);
 house(-.3,15.95,PI-.15,5.75,4.15,'inn','The Copper Gull',0xffe6c1,'pantile',4.6);
 passage();well();gardens();
 stall(shop,2.68,4,0xc9b58e,true);
 // The potter sets out wares on the square-facing end of the shop.
 const booth=group(g,-7.37,0,-3.24,PI/2);
 block(booth,boards,0,1.44,0,3.83,2.88,.16);
 solid(booth,0,0,3.83,.16,2.89);
 stall(booth,0,0,0xbdb9a2,false);
 line(-7.85,3.52,6.12,true);line(1.47,8.48,6.67,false);
 for(const k of sides){
  const row=group(g,k*13,0,9.8);
  for(let i=-3;i<=3;i++)box(row,tim(0x705038),i*.78, .7,0,.71,1.46+rand(-.18,.15),.14);
  for(const y of [.31,1.13])box(row,post,0,y,0,5.62,.12,.15);
  solid(row,0,0,5.45,.16,1.51);
  barrel(g,k*5.79,6);crate(g,k*5.93,7.07,.87,k*.21);
  barrel(g,k*2.77,-10.31);crate(g,k*2.74,-9.21,.82,k*.12);
  shadow(g,k*2.67,-9.8,2.43,3.78,.74,.081);
  for(let i=0;i<10;i++){
   const x=k*rand(10.4,15.46);
   ball(g,0x536732,x,.31,9.4,.56,.52,.45,rough);
   for(const a of sides)ball(g,a===1?0xd4a136:0x982e30,x+.21*a,.72,9.22,.104,.13,.131,rough);
  }
 }
 const square=[[-2,5],[0,.5],[1,-7],[-2.8,7.8]];
 countryResident(s,'Elswyth','Potter','shopkeeper',[-6.36,-3.22],square,0,'The pale clay comes from the banks of Silverwater.',0x87523b);
 countryResident(s,'Merek','Innkeeper','shopkeeper',[-1.41,13],square,PI,'Come in. There is a place by the hearth.',0x2b5356);
 countryResident(s,'Hester','Greengrocer','shopkeeper',[-7.1,.52],square,PI/2,'Apples and pears, just in from Orchard Farm.',0x864238);
 countryResident(s,'Piers','Fisher','civilian',[11.9,2.33],square,-PI/2,'The lane past the inn leads down to the lake.',0x425469);
 countryResident(s,'Nia','Mill hand','civilian',[7,-11.8],square,-PI/2,'The granary doors open before sunrise.',0xa67330);
 countryResident(s,'Rowe','Watchman','guard',[2.45,-17.65],[[0,-5],[-2,6],[1.85,-16.8]],PI,'We change the watch at ten.',0x624b38);
 countryResident(s,'Ansel','Watchman','guard',[-2.45,-17.65],[[0,-5],[-2,6],[1.85,-16.8]],PI,'Welcome to Reedhaven. The market is just through the arch.',0x31534e);
 seed=saved;
}

const {estateCos,estateSin,estatePoint,estateLocal,estateGap,spireWalls,inSpire,castleCover,buildCastle}=crown.keep=castleLayout(crown,castleCourt,{pendantLift:2.55});
function castleCourt(s){
 for(const k of [-1,1]){
  const south=k<0,place=courtPosts(s,k);
  place('gate',south?'Osric':'Tamsin','The royal stair is in the tall southeastern tower.');
  place('wall',south?'Hugh':'Rolf','All quiet along the walls.');
  place('hall',south?'Lyra':'Beric','Welcome to Rosewatch.');
  place('garden',south?'Nell':'Edwin','These roses bloom until the first frost.');
  place('steward',south?'Bryn':'Edith','We are setting the tables for supper.');
  place('noble',south?'Lady Maud':'Lord Perrin','The court gathers here each evening.');
  place('guest',south?'Lord Aldren':'Lady Sybil','The gardens are best seen from the royal balcony.');
 }
}

const {wreck,coldFire,watchtower}=waysideKit();
// Small encounters are separate from settlements and quest state. X, Z, clearing,
// level pad, approach relative to centre, builder. Only the falls share a map pin.
const landmarks=[
 ['broken-axle','Broken Axle',27,82,5,3.8,[-6,0],wreck,'Examine the axle','The axle was sawn halfway through. The rest splintered under the load.'],
 ['cold-embers','Cold Embers',-70,314,6,4,[0,6],coldFire,'Sift the ashes','Two bedrolls, one set of boot prints. A brass key lies fused into the ashes.'],
 ['splitwatch','Splitwatch',3,-368,7,4.6,[0,8],watchtower,'Inspect the bell','The bell rope was cut from below. A strip of red cloth is knotted around the clapper.'],
 ['pineford-graves','Pineford Graves',-110,-166,9,7,[0,9],graveyard],
 ['hunters-rest','Hunter’s Rest',-347,101,8,6.6,[0,10],hunterLodge],
 ['the-last-cast','The Last Cast',330,155,8,0,[10,0],jetty],
 ['field-of-shields','Field of Shields',33,340,13,0,[0,11],battlefield],
 ['veiled-shrine','Veiled Shrine',fallsX+2,fallsZ,3,0,null,shrine]
].map(([saveId,name,x,z,r,pad,approach,build,label,text])=>({saveId,name,x,z,r,pad,approach,build,label,text}));
function landmarkAt(x,z,margin=0){
 return landmarks.find(s=>abs(x-s.x)<s.r+margin&&abs(z-s.z)<s.r+margin&&hypot(x-s.x,z-s.z)<s.r+margin);
}
function gradeLandmarks(){
 for(const s of landmarks){
  if(!s.pad)continue;
  const level=elevation(s.x,s.z);
  for(let i=round(s.x/cell)-10;i<=round(s.x/cell)+10;i++)
   for(let j=round(s.z/cell)-10;j<=round(s.z/cell)+10;j++){
    const d=hypot(i*cell-s.x,j*cell-s.z),k=halfGrid+i+stride*(halfGrid+j);
    if(d<s.pad+6)heights[k]=mix(level,heights[k],smooth(s.pad,s.pad+6,d));
   }
 }
}
function inGrotto(p){
 return p.x>fallsX-1&&p.x<fallsX+5.25&&abs(p.z-fallsZ)<2.05;
}
function landmarkFloor(p,h){
 if(abs(p.z-155)<1.17&&p.x>322&&p.x<336.4)return max(h,waterLevel+.65);
 if(abs(p.z-fallsZ)<2.06&&p.x>fallsX-2.5&&p.x<fallsX+5.4)
  return max(h,waterLevel+.23*clamp((p.x-fallsX+2.5)/2,0,1));
 return h;
}
function buildLandmarks(){
 const saved=seed;
 for(const s of landmarks){
  const g=s.root=group(world,s.x,elevation(s.x,s.z),s.z);
  function clue(x,z,label,text){
   s.clue=interact(g,x,z,2.1,label,()=>displayMessage(s.name,text,6));
   if(s.build===shrine)s.clue.available=p=>inGrotto(p);
  }
  s.build(g,s,clue);pack(g);g.visible=false;
 }
 seed=saved;
}
const oldOak=tim(0x704126),rusted=metal(0x974927);
function graveyard(g,s,clue){
 for(let side of [-1,1]){
  const rail=group(g,side*4.74,0,0);
  for(let i=-2;i<=2;i++)box(rail,oldOak,0,.54,i*2,.18,1.26,.19);
  for(const h of [.48,.93])box(rail,walnut,0,h,0,.12,.12,8.48);
  solid(rail,0,0,.2,8.44,1.21,false);
  for(let row=-1;row<=1;row++)for(let col=0;col<2;col++){
   const x=side*(1.36+col*1.86),z=row*2.88-1;
   const plot=group(g,x,0,z,rand(-.15,.15)),marker=group(plot);
   marker.rotation.z=rand(-.14,.14);
   ball(plot,0x645132,0,.019,.88,.62,.18,1.13,rough);
   if(row===col){
    box(marker,walnut,0,.64,0,.14,1.39,.14);box(marker,oldOak,0,.92,0,.76,.14,.12);
   }else{
    const granite=pick([0x89887d,0xaaa79a,0x74756d]);
    box(marker,granite,0,.46,0,.86,1,.28);
    ball(marker,granite,0,.94,0,.429,.38,.14);
    for(let i=0;i<3;i++)box(marker,0x55544b,0,.63-i*.1,.146,.5-i*.084,.024,.012);
    box(marker,0x55544b,0,.93,.153,.21,.21,.019).rotation.z=PI/4;
   }
   solid(plot,0,0,.87,.31,1.25,false);
  }
 }
 for(let i=0;i<13;i++){
  const x=-1.42+rand(-.26,.26),z=2.6+rand(-.31,.31),y=rand(.27,.58);
  beam(g,0x4c5c28,[-1.42,.15,2.52],[x,y,z],.013);
  ball(g,i%2?0xf9eaca:0x8968aa,x,y,z,.082,.067,.082,rough);
 }
 clue(-1.42,2.6,'Read the headstone','The name has weathered away. Someone still brings fresh violets.');
}
function hunterLodge(g,s,clue){
 const cabin=buildingKit(g,s).house(0,0,0,3.8,3.38,'cottage',s.name,0xc0ad87,'shakes',2.62);
 for(const k of [-1,1]){
  const rack=group(cabin,k*2.62,0,4.14);
  for(let j=0;j<3;j++)for(let i=0;i<5-j;i++){
   const x=.28*(i-2+j*.5);
   beam(rack,oldOak,[x,.14+j*.245,-.4],[x,.14+j*.245,.4],.135,.132);
   beam(rack,0xcfa26d,[x,.14+j*.245,.4],[x,.14+j*.245,.411],.105);
  }
  solid(rack,0,0,1.48,.84,.84,false);
  const horn=group(cabin,0,3.54,3.89);
  cable(horn,ivory,[[0,0,0],[.57*k,.22,0],[.86*k,.65,0],[.95*k,1.08,0]],.05);
  for(let j=1;j<=3;j++)beam(horn,ivory,[k*.26*j,.125*j,0],[k*(.26*j-.1),.57+.14*j,0],.05,.006);
 }
 for(let i=0;i<3;i++){
  const x=-.42+i*.42;
  box(cabin,cloth(0xb4452b),x,2.28,-2.36,.16,.41,.035).rotation.z=i*.22;
 }
 clue(0,-2.12,'Inspect the ribbons','Three trail ribbons hang above the hearth. The newest is still wet.');
}
function jetty(g,s,clue){
 g.position.y=waterLevel+.65;
 for(let i=0;i<40;i++){
  const x=-7.82+i*.36;
  box(g,tim(pick([0x8e623f,0x795335,0x98704c])),x,-.087,0,.346,.17,rand(2.32,2.47));
  for(const k of [-1,1])rod(g,iron,x,.004,k*.83,.026,.015);
 }
 for(const k of [-1,1]){
  box(g,walnut,-.8,-.25,k*.83,14.4,.24,.21);
  for(let i=0;i<6;i++){
   const x=-7.73+i*2.7;
   rod(g,oldOak,x,-1.7,k*1.12,.148,4.48,.136);
   for(let j=0;j<4;j++)rod(g,0xbda270,x,.29+j*.041,k*1.12,.15,.035);
   solid(g,x,k*1.12,.27,.27,1,false);
  }
 }
 barrel(g,-4.47,-.67,.88);
 for(let i=0;i<6;i++)hoop(g,0xbd9866,-5.56,.04+i*.04,-.61,.39-i*.018,.028).rotation.x=PI/2;
 beam(g,oldOak,[-6.77,.03,.69],[-10.31,1.46,1.6],.049,.011);
 cable(g,0xcebf98,[[-10.31,1.46,1.6],[-10.39,.64,1.63],[-10.38,-.64,1.68]],.008);
 const float=ball(g,0xed4724,-10.38,-.62,1.68,.083,.15,.083);
 float.material=new T.MeshBasicMaterial({color:0xd94525});
 animations.push(t=>{if(g.visible)float.position.y=-.63+.055*sin(t*3)-.14*pow(max(0,sin(t*.9)),16)});
 clue(-6.77,.69,'Check the line','The float dips twice. The knot on the reel is tied with a strand of silver hair.');
}
function battlefield(g,s,clue){
 for(let i=0;i<29;i++){
  const a=i*2.4,r=i?sqrt(i)*2:0,x=r*sin(a),z=r*cos(a);
  const b=group(g,x,elevation(s.x+x,s.z+z)-g.position.y,z,i?rand(-PI,PI):0);
  const blade=group(b);blade.rotation.z=i%4===2?1.32:rand(-.59,.59);
  shadow(b,0,0,1.65,1.45,.48);
  for(let j=0;j<4;j++)ball(b,0x655535,rand(-.41,.4),.011,rand(-.36,.36),.26,.072,.16,rough);
  if(i%3){
   rod(blade,oldOak,0,.87,0,.043,2.41);
   rod(blade,rusted,0,2.31,0,.105,.51,.002,5);
   if(i%5===1)box(blade,cloth(i%2?0x90372b:0x34595f),.31,1.79,0,.65,.36,.027).rotation.z=-.12;
  }else{
   box(blade,rusted,0,.29,0,.132,1.16,.045);
   box(blade,metal(0x66402e),0,.87,0,.51,.084,.085);
   rod(blade,walnut,0,1.045,0,.054,.31);
   ball(blade,brass,0,1.23,0,.086);
  }
  if(i%2===0){
   const shield=group(b,.37,.325,.31);shield.rotation.x=-.8;
   rod(shield,cloth(i%4?0x365660:0x8e3926),0,0,0,.51,.09,.51,14).rotation.x=PI/2;
   hoop(shield,rusted,0,0,0,.51,.046);
   box(shield,0xc4a16a,0,0,.053,.5,.5,.02).rotation.z=PI/4;
   ball(shield,iron,0,0,.065,.146,.146,.13);
   for(let j=0;j<10;j++)ball(shield,rusted,.439*sin(j*TAU/10),.439*cos(j*TAU/10),.056,.025);
   for(let j=0;j<5;j++)box(shield,0x482818,rand(-.26,.26),rand(-.23,.23),.069,.016,rand(.09,.31),.015).rotation.z=.62;
  }
 }
 clue(.37,.31,'Study the shields','Beneath the red and blue paint, both sides carried the same gold diamond.');
}
function shrine(g,s,clue){
 g.position.y=waterLevel+.23;
 box(g,[0xafada0,'fieldstone'],.54,-.27,0,5.72,.54,4.13);
 for(let k of [-1,1]){
  box(g,[0x777e70,'fieldstone'],.96,1.89,k*2.35,5.1,4.6,.59);
  for(let i=0;i<6;i++)ball(g,0x4e6148,rand(-1.5,2.9),.09,k*1.93,.44,.28,.37,rough);
 }
 box(g,[0x777e70,'fieldstone'],3.54,1.82,0,.54,4.7,4.42);
 const altar=group(g,2,0,0,-PI/2);
 for(let i=0;i<3;i++)box(altar,[0xaba899,'fieldstone'],0,.17+i*.34,0,2.8-.37*i,.34,1.28-.16*i);
 solid(altar,0,0,2.65,1.26,1.15);
 hoop(altar,brass,0,2.1,0,1.11,.075);
 for(let i=0;i<12;i++){
  const a=i*TAU/12;
  box(altar,brass,1.24*sin(a),2.1+1.24*cos(a),0,.17,.17,.075).rotation.z=PI/4-a;
 }
 const jewel=group(altar,0,2.1,0);
 const crystal=new T.MeshBasicMaterial({color:0x79ffee});
 for(let k of [-1,1])rod(jewel,crystal,0,.36*k,0,.36,.72,.001,5).rotation.x=k<0?PI:0;
 glow(jewel,0,0,.15,0x50ecda,3,.78);
 for(let k of [-1,1])for(let i=0;i<3;i++){
  const x=k*(.57+i*.17),h=.32-i*.058;
  rod(altar,ivory,x,1.02+h/2,.32,.067,h);
  glow(altar,x,1.08+h,.32,0xffbd5a,.42,.87);
  ball(altar,new T.MeshBasicMaterial({color:0xffdd89}),x,1.08+h,.32,.036,.088,.036);
 }
 
 animations.push(t=>{if(g.visible){jewel.rotation.y=t*.66;jewel.position.y=2.1+.097*sin(t*1.8)}});
 clue(1,0,'Read the inscription','“Leave a light for those still crossing.” The stone is dry beneath the candles.');
}

function drawChart(){
 return worldChart((ctx,caption)=>{
 ctx.save();ctx.translate(mapLimit-500,mapLimit-500);
 caption('Northern Heights',500,generation?95:184,generation?33:39);
 caption('Whispering Woods',175,304,27);
 caption('Highvale Meadows',generation?675:492,852,generation?30:35);
 caption('Silverwater Lake',756,671,28);
 caption('Silverwater River',generation?riverX(-140)+585:767,360,25);
 caption(settings.camp.name,500+highvale.x,460+highvale.z,27);
 ctx.fillStyle='#175165';
 ctx.beginPath();ctx.arc(fallsX+500,fallsZ+500,8,0,TAU);ctx.fill();
 caption('Falls',fallsX+548,fallsZ+509,24);
 ctx.restore();
 },(s,x,y,ctx)=>{
  if(s.build===city){
   ctx.save();ctx.translate(x,y);
   ctx.strokeStyle='#553829';ctx.lineWidth=1.6;
   for(const chain of alderWalls){
    ctx.beginPath();
    for(const [u,v] of chain)ctx.lineTo(u,v);
    ctx.stroke();
   }
   for(const [,u,v,a,w,d] of alderLots){
    ctx.save();ctx.translate(u,v);ctx.rotate(-a*PI/180);
    ctx.fillStyle='#a54c30';ctx.fillRect(-w,-d,2*w,2*d);
    ctx.restore();
   }
   ctx.restore();
  }
  return s.build===dairy?[-72,-22,21]:s.build===orchard?[-84,36,21]:
   s.build===hamlet?[15,-24,22]:s===crown?[0,43,23]:
   s.build===ruins?[20,42,22]:[0,s.type==='city'?62:s.build===farm?44:-24,s.type==='city'?28:25];
 });
}
function destinations(){
 return [
  [settings.camp.name,highvale.x,highvale.z,campSpawn.x,campSpawn.z],
  ...sites.map(s=>{
   if(s.arrival)return [s.name,s.x,s.z,...s.arrival];
   if(s===reedhaven)return [s.name,s.x,s.z,s.x,s.z-19,0];
   if(s.type==='city'||s.build===hamlet)return [s.name,s.x,s.z,s.x-(s.type==='city'?34:16),s.z+1.85,PI/2];
   if(s.build===dairy||s.build===orchard)return [s.name,s.x,s.z,s.x,s.z-16,0];
   if(s===crown)return [s.name,s.x,s.z,...estatePoint(0,47),s.angle+PI];
   const offset=s.build===cavern?15:s.build===ruins?12:17;
   return [s.name,s.x,s.z,s.x,s.z+offset];
  }),
  ...landmarks.filter(s=>s.approach).map(({name,x,z,approach:[u,v]})=>[name,x,z,x+u,z+v,atan2(-u,-v)]),
  ['Northern Heights',-26,-332,0,-345],['Whispering Woods',-280,-160],['Highvale Meadows',0,310],
  ['Silverwater Lake',233,135,233,245],
  ['Silverwater River',riverX(-198),-198,riverX(-198)+12,-198,-PI/2],
  ['Falls',fallsX,fallsZ,fallsX-22,fallsZ,PI/2]
 ];
}

const districts={
 camp:{...highvale,r:16},village:{x:100,z:16,r:46},farm:{x:30,z:180,r:20}
};
// Facial hair is a deliberate part of each named portrait.
const beards=new Map([
 ['Orin',3],['Vale',3],['Bryn',2],['Dain',1],['Alden',1],['Neris',1],
 ['Brother Ellis',3],['Garrick',2],['Tobin',2],['Perrin',1],['Bran',2],
 ['Edric',1],['Hollis',2],['Merek',2],['Piers',1],['Ansel',2],['Silas',1],
 ['Hugh',2],['Osric',1],['Lord Perrin',1],['Lord Aldren',2],['Giles',2]
]);
function residents(){
 const market=[[95,17],[101,15],[104,17],[98,23]];
 const west=[[76,19],[85,18],[90,16],[93,15]];
 const east=[[119,13],[114,14],[110,15],[107,18]];
 // Resident homes follow their plot, including offsets inside shops.
 function address(title,u=0,v=0){
  const [,x,z,bearing]=alderLots.find(([name])=>name===title);
  const a=bearing*PI/180;
  return [100+x+u*cos(a)+v*sin(a),16+z-u*sin(a)+v*cos(a)];
 }
 const locals=[
  ['Jory','Fruit seller','shopkeeper',[95,11.4],[[92,13],[89,16],[96,16]],0,'Try a pear from the western orchards.',0x3e7753],
  ['Anwen','Chandler','shopkeeper',[105,11.4],[[108,13],[111,16],[104,16]],0,'The church buys my beeswax candles.',0x895237],
  ['Brother Ellis','Church keeper','civilian',address('Church of the Dawn',0,-2.4),[[87,0],[86,7],[89,16]],0,'There is always a place to rest in the pews.',0x513228],
  ['Mira','Innkeeper','shopkeeper',address('The Copper Hart',-.75,-1.58),[[92,12],...market],0,'The Copper Hart has fresh bread on the table.',0x923934],
  ['Garrick','Smith','shopkeeper',address('The Forge',-.55,-1.48),east,0,'Listen for the hammer near the slate roof.',0x344953],
  ['Sela','Cloth merchant','shopkeeper',address('The Gilded Loom',-1.7,0),east,0,'The blue wool is dyed with woad.',0x523d87],
  ['Oren','Baker','shopkeeper',address('Mill Lane Bakery',-2,0),east,PI,'The ovens are hot before first light.',0xc68236],
  ['Dain','Guard','guard',[57,13.7],west,-PI/2,'I keep watch on the road to Highvale.',0x842730],
  ['Edda','Guard','guard',[143,13.7],east,PI/2,'The river is east of here.',0x842730],
  ['Tobin','Guard','guard',[57,18.3],west,-PI/2,'This is the west gate of Alderwick.',0x842730],
  ['Rhea','Guard','guard',[143,18.3],east,PI/2,'The road east follows the riverbank.',0x842730],
  ['Ada','Civilian','civilian',address('Rose Cottage'),west,PI,'Rose Cottage is just across the square.',0xa04253],
  ['Hale','Civilian','civilian',address('Oak Cottage'),market,PI,'I live at Oak Cottage.',0x557c67],
  ['Perrin','Civilian','civilian',address('Reed End'),west,PI,'Reed End could use some fresh thatch.',0x77523e],
  ['Wren','Civilian','civilian',address('Alder Hall'),market,0,'You can see both roads from the hall.',0x453783],
  ['Linn','Farmer','farmer',[23,184],[[25,175],[29,177],[30,186]],0,'The wheat is nearly ready to cut.',0x567035],
  ['Bran','Farmer','farmer',[38,189],[[30,181],[36,176],[30,193]],PI,'The pumpkins need good sunlight.',0x91502b]
 ];
 for(const [name,job,role,base,patrol,angle,line,color] of locals){
  const kind=role==='guard'?2:role==='civilian'&&name!=='Wren'?4:3;
  const npc=character(kind,...base,angle,role,color,name,job);
  resident(npc,name,job,role,base,patrol,1.14,angle,line);
 }
}
function setHouseholds(){
 const homes={Jory:'Rose Cottage',Anwen:'Oak Cottage',Hester:'Reed Cottage',Elswyth:'Clay & Kiln',
  Linn:'Sunfield Farm',Bran:'Sunfield Farm',Bess:'Clover Dairy',Tomas:'Clover Dairy',Mara:'Orchard Farm',Silas:'Orchard Farm',
  Hollis:'Pitch House',Fern:'Briar House',Edric:'Cedar Lodge',Vera:'Weaver’s Cottage'};
 const families=[['Linn','Bran'],['Mara','Silas'],['Bess','Tomas'],['Ada','Jory'],['Hale','Anwen']];
 assignHouseholds({campArea:districts.camp,homes,families,
  watch:(area,a,base)=>area===districts.village?base[0]:area===crown?a.job:area,
  mattress:area=>area===districts.farm||area.build===orchard||area.build===dairy,
  innName:area=>area===districts.village?'The Copper Hart':area===reedhaven?'The Copper Gull':
   area.build===hamlet?(area.z<0?'The Pine Marten':'The Fox & Rose'):'',
  foodStops:area=>area===districts.village?[[93.7,13.75],[96.3,13.75],[103.7,13.75],[106.3,13.75],[97,19.5],[103,19.5]]:
   area===reedhaven?[[-5,2],[-5,4],[-5,6]]:area.build===hamlet?[[-4,4],[4,4],[-2,4],[2,4]].map(([x,z])=>[x+area.x,z+area.z]):[]
 });
}
function dailyWorld(){
 setHouseholds();
 const fen=npcs.find(n=>n.name==='Fen');
 visitingRoute(fen,districts.village,[[[96.2,14.18],'market'],[[92.54,6.83],'inn']]);
 const route=Array.from({length:25},(_,j)=>[150-j*.8,16]);
 const guest=character(3,...route[0],-PI/2,'civilian',0x783c31,'Sian','Traveler');
 guest.body.position.y=elevation(...route[0]);
 const sian=Object.assign(guest,{name:'Sian',job:'Traveler',line:'A hot meal at the Copper Hart makes the long walk worth it.',route,index:1,wait:0,speed:1.28,traveler:true});
 visitingRoute(sian,districts.village,[[[104,14.22],'market'],[[91.27,7.12],'inn']]);
 npcs.push(sian);
 for(const {door,kind} of trades)door.hours=kind==='inn'?22:19;
}
function travelers(){
 // Short, reversible routes avoid the unbridged river and the village square.
 for(const [name,kind,start,end,axis,line] of [
  ['Fen',3,29,79,'x','Alderwick City lies just ahead on the eastern road.'],
  ['Tara',4,-35,-166,'x','Beyond the woods, look for the old stone arch.'],
  ['Alden',2,36,149,'z','Follow the windmill south to Sunfield Farm.'],
  ['Vale',1,-42,-197,'z','The northern trail runs close to Frostvein.']
 ]){
  const route=[];
  for(let i=0;i<=24;i++){
   const v=mix(start,end,i/24);
   route.push(axis==='x'?[v,eastRoad(v)]:[northRoad(v),v]);
  }
  route.push(...route.slice(1,-1).reverse());
  const n=character(kind,...route[0],0,null,null,name,"Traveler");
  n.body.position.y=elevation(...route[0]);
  npcs.push(Object.assign(n,{name,job:'Traveler',line,route,index:1,wait:0,speed:1.32,traveler:true}));
 }
}

function tradeRoad(){
 return [[50,16],...alderHighStreet.map(([x,z])=>[100+x,16+z]),[150,18],[155,36],[141,67],[94,82],[40,114],[-35,126],
  [-70,126],...briarPlan.road.slice().reverse().map(([x,z])=>[x-102,126+z]),[-140,126],[-205,126],[-256,107],[-267,43],[-251,-17],[-267,-83],
  [-238,-118],[-205,-118],[-150,-118],...pinePlan.road.map(([x,z])=>[x-110,z-118]),[-70,-118],[-15,-108],[32,-72],[39,-16]];
}
const drivers=['Bram','Lena','Giles','Nora','Alec','Maeve'];
const carriageLine='Alderwick, Briar Glen and Pineford. I carry goods between all three.';

const {goods,merchantCatalog,services,freight}=standardTrade('Frostvein','Ember Hollow');

function placeFinds({coffer,addNode,safe}){
 coffer('ivyfall',-182.65,-22,35,['relic','candle']);
 for(const [key,u,v,id] of [['highvale',campOrigin.x+2,campOrigin.z-34,'bread'],['woods',-280,-160,'relic'],['heights',0,-345,'frostleaf'],['meadows',0,310,'pie'],['lake',233,245,'bowl'],['falls',fallsX-22,fallsZ,'relic'],['river',riverX(-198)+13,-198,'linen'],['east',380,335,'relic'],['west',-418,122,'relic'],['ridge',348,-328,'relic']]){
  for(let i=0;i<250;i++){
   const a=i*2.4,d=4+i*.095,x=u+d*cos(a),z=v+d*sin(a);
   if(safe(x,z,1.65)){coffer(key,x,z,floor(rand(14,32)),[id,'apple']);break}
  }
 }
 function flora(x,z){
  if(shoreline(x,z)<12)return 'reed';
  if(z< -295)return 'frostleaf';
  if(pineBelt(x,z)>.42)return 'berry';
  return forestCover(x,z)>.54?'cap':'bloom';
 }
 const start=-475-40*floor((mapLimit-492)/40);
 for(let z=start;z<=mapLimit-17;z+=40){
  for(let x=start;x<=mapLimit-17;x+=40){
   if(generation)seed=streamSeed('flora',x,z)^settings.resourceSeed;
   for(let i=0;i<5;i++){
    const u=x+rand(-16,16),v=z+rand(-16,16);
    if(safe(u,v,.96)){addNode('patch.'+x+'.'+z,flora(u,v),u,v);break}
   }
  }
  for(const side of [-1,1]){
   if(generation)seed=streamSeed('bank',side,z)^settings.resourceSeed;
   // The wider grotto covers the old east reed. Keep its slot on the same bank.
   const bank=riverX(z)+side*rand(10,15);
   if(side===1&&abs(z-fallsZ)<6){
    for(let i=0;i<36;i++){
     const x=fallsX+10+i%4,v=z-1-floor(i/4);
     if(safe(x,v,.96)&&shoreline(x,v)<12){addNode('bank.'+side+'.'+z,'reed',x,v);break}
    }
   }else if(safe(bank,z,.96))addNode('bank.'+side+'.'+z,'reed',bank,z);
  }
 }
 for(const s of sites.filter(s=>s.build===cavern)){
  const ice=s.name==='Frostvein';
  for(const k of [-1,1]){
   addNode(s.saveId+'.entry.'+k,'ore',s.x+k*5.7,s.z-15.35,true);
   addNode(s.saveId+'.deep.'+k,'ore',s.x+k*5.6,s.z-25.3,true);
   addNode(s.saveId+'.crystal.'+k,ice?'frost':'ember',s.x+(ice?11:-11),s.z-19+k*2.8,true);
  }
 }
}

let skeleton;
function encounters(){
 const site=name=>sites.find(s=>s.name===name);
 skeleton=caveSkeleton(site('Frostvein'));
 monsters.push(skeleton,spawnGuardian(site('Frostvein'),'Frost golem',-17,'Frostbound Golem'),
  spawnGuardian(site('Ember Hollow'),'Cinder spider',-16,'Cinder Spider'),spawnGuardian(site('Ivyfall Ruins'),'Cinder spider',2,'Ivyfall Spider',true));
}

// The ruined observatory, glacial vault and iron workings share the
// existing passage widths. All of this detail lives on solids or overhead.
function oldHighvale(){
 const random=worldRandom('old-highvale');
 const basalt=[0x697175,'fieldstone'],marble=[0xe9dbb9,'fieldstone'],verdigris=metal(0x35615a);
 const ruin=sites.find(s=>s.saveId==='ivyfall-ruins'),stone=group(ruin.root);
 const sparks=group(ruin.root),green=0x9dffbc,silk=new T.MeshBasicMaterial({color:green});
 const ivy=[0x274633,0x557c3b,0x719340,0x284f37],stonework=0xd4bf8d;
 function vine(g,x,y,z,len){
  const n=Math.ceil(len/.14);
  for(let i=0;i<n;i++){
   const k=i%2?1:-1;
   const a=ball(g,ivy[floor(random(0,4))],x+.1*k+.077*sin(i*.46),y-i*.14,z+.051*sin(i),random(.108,.203),.154,.093,rough,false);
   a.rotation.z=k*.61;
   if(i%11===1)ball(g,0xb7a3e6,a.position.x,a.position.y-.097,z+.112,.071,.15,.062,rough,false);
  }
 }
 for(const sign of [-1,1]){
  for(let j=-2;j<=2;j++){
   const x=5*sign,z=j*4;
   // Read the original random shaft height directly from its collision post.
   const [wx,wz]=point(stone,x,z);
   const pillar=solids.find(o=>abs(o.x-wx)<.02&&abs(o.z-wz)<.02&&o.h>2);
   if(!pillar)continue;
   const h=pillar.h;
   for(let i=0;i<14;i++){
    const a=TAU*i/14,r=.727;
    rod(stone,0xbeb08e,x+r*sin(a),.28+h*.5,z+r*cos(a),.094,h-.6,.062,6);
   }
   for(const y of [.64,.83,h-.22,h-.07]){
    rod(stone,y===.83||y===h-.22?verdigris:stonework,x,y,z,.949,.153,.924,16);
   }
   for(let i=0;i<6;i++)vine(stone,x+random(-.79,.79),h+.34,z+.93,random(.6,h*.68));
   for(let i=0;i<4;i++){
    const a=group(stone,x,.34,z,i*PI/2);
    box(a,verdigris,0,0,1.022,1.83,.24,.05);
    for(let b=-3;b<=3;b++)box(a,brass,b*.25,0,1.064,.132,.132,.036).rotation.z=PI/4;
   }
  }
  for(let i=0;i<12;i++){
   const a=(i+.5)*PI/24,block=group(stone,sign*4.9*cos(a),6.6+4.9*sin(a),8.83);
   block.rotation.z=sign*a;
   box(block,marble,0,0,0,.91,.625,.166);
   box(block,verdigris,.13,0,.105,.27,.68,.132);
   box(block,gold,.17,0,.19,.215,.215,.071).rotation.z=PI/4;
   vine(stone,sign*5.26*cos(a),6.6+5.23*sin(a),9.07,random(.33,1.85));
  }
  // Narrow fragments of a second arc have survived around the relic.
  for(let j=0;j<5;j++){
   const a=PI*j/17,b=group(stone,sign*2.15*cos(a),2.95+2.15*sin(a),-7.52);
   b.rotation.z=sign*a;box(b,marble,0,0,0,.51,.4,.61);
   box(b,verdigris,0,0,.33,.32,.28,.09);
  }
  for(let j=0;j<5;j++)box(stone,marble,sign*2.15,.297+.594*j,-7.52,.62,.56,.7);
  for(const z of [-8,-4,0,4,8]){
   const x=sign*5;
   for(let n=0;n<12;n++){
    const a=TAU*n/12;
    const tuft=group(stone,x+1.23*sin(a),.1,z+1.23*cos(a),a);
    for(const dir of [-1,1])beam(tuft,0x49602e,[0,-.19,0],[.22*dir,.58,.21],.12,.014,3);
    if(n%2)ball(tuft,n%4===1?0x9976ce:0xe4c3f1,0,.46,0,.083,.32,.091,rough,false);
   }
  }
 }
 for(const y of [.12,.76,.98]){
  box(stone,verdigris,0,y,-6,3.21,.096,2.126);
  box(stone,gold,0,y+.067,-6,3.16,.042,2.129);
 }
 for(let i=-5;i<=5;i++)box(stone,brass,i*.239,.455,-4.984,.171,.171,.062).rotation.z=PI/4;
 const crest=group(stone,0,11.38,8.94);
 hoop(crest,verdigris,0,0,.09,.79,.11);
 for(let i=0;i<8;i++){
  const p=group(crest);p.rotation.z=i*PI/4;
  beam(p,brass,[0,0,.19],[0,.66,.19],.147,.01,6);
 }
 ball(crest,silk,0,0,.242,.199,.199,.087,rocky,false);
 const relic=spots.find(a=>abs(a.x-ruin.x)<.01&&abs(a.z-ruin.z+5)<.01);
 let start=-Infinity;
 if(relic)relic.action=()=>{
  start=time;sound.pluck('start');
  displayMessage('The heart of Ivyfall','Light rises from the flowers and traces the old arch.',5);
 };
 const dust=new T.InstancedMesh(rough,silk,88),m=new T.Matrix4();dust.frustumCulled=false;sparks.add(dust);
 const glowLight=add(sparks,new T.PointLight(0x73ffd3,5,11,1.4),0,2.2,-5.27);
 pack(stone);
 animations.push(t=>{
  if(!ruin.root.visible)return;
  const age=time-start;
  const power=smooth(0,1,age)*(1-smooth(8,12,age));
  const d=worldTools.viewpoint.distanceToSquared(ruin.root.position);
  sparks.visible=d<60**2;stone.visible=d<114**2;
  if(!sparks.visible)return;
  glowLight.intensity=3.5+power*14+.72*sin(2*t);dust.visible=power>.01;
  if(!dust.visible)return;
  for(let i=0;i<dust.count;i++){
   const f=(t*.134+i*.618)%1,side=i%2?1:-1;
   const a=pow(f,2)*PI*.5,r=.043*power*(1+.5*sin(i+t*2));
   m.makeScale(r,r*1.54,r).setPosition(side*(4.56*cos(a)+.21*sin(i+t)),.55+f*10.51+.6*sin(i),8-13*pow(1-f,3)+.49*cos(i+t*2));
   dust.setMatrixAt(i,m);
  }
  dust.instanceMatrix.needsUpdate=true;
 });
 for(const s of sites.filter(s=>s.build===cavern))mine(s,s.saveId==='frostvein');
 function mine(s,ice){
  const g=group(s.root),hall=group(s.root),bracket=ice?basalt:tim(0x593321),band=ice?metal(0x80999c):metal(0x3c3128);
  const frost=0x9eeaff,ember=0xff8024,colour=ice?frost:ember;
  const glowstone=new T.MeshBasicMaterial({color:colour});
  const base=ice?[0xaabbd6,'fieldstone']:[0x987052,'fieldstone'];
  // Cut the entrance out of a layered bluff. Rime settles on exposed ridges.
  for(const k of [-1,1]){
   for(let j=0;j<32;j++){
    const x=random(3.92,10.36),z=random(6.11,9.52),y=max(.1,9.7-.41*x-.72*(z-7)+random(-2,1.1));
    const r=random(.73,1.61),h=random(1.11,2.07);
    ball(g,j%3?base:ice?basalt:0x735041,x*k,y,z,r,h,1.76,rough).rotation.set(.08,random(-1,1),.23*k);
    if(ice)ball(g,0xe6edf2,x*k,y+h*.78,z,r*.82,h*.39,1.5,rough,false);
   }
   for(let j=0;j<7;j++){
    const b=group(g,k*(3.46+.38*j),0,9.3-.173*j);
    const h=4.8+.64*sin(j*.95);
    rod(b,bracket,0,h/2,0,.48,h,.31,ice?6:8);
    if(ice)rod(b,0x93d1de,0,h+.89,0,.44,2.26,.04,5).rotation.z=-k*.18;
   }
   for(const z of [9.47,5.99,2,-2]){
    const x=3.48*k;
    box(g,bracket,x,2.06,z,.55,4.27,.68);
    for(const y of [.28,.59,2.87,3.74])box(g,band,x,y,z,.594,.14,.72);
    beam(g,bracket,[x,2.62,z],[k*1.98,4.29,z],.41,.4,4);
    if(z===9.47||z===2){
     rod(g,band,x,2.23,z+.48,.24,.71,.22,6);
     rod(g,glowstone,x,2.31,z+.51,.251,.47,.23,6);
     lampSpill(g,2.4,4,V(x,2.33,z+.62),colour);
    }
    if(k===1)box(g,bracket,0,4.31,z,7.66,.52,.62);
   }
   for(const z of [-13,-23]){
    const x=k*4.74;
    for(const y of [.31,2.51,4.21]){
     rod(hall,band,x,y,z,1.01,.22,1.01,10);
     rod(hall,glowstone,x,y+.157,z,1.005,.047,1.005,10);
    }
    for(let j=0;j<10;j++){
     const a=TAU*j/10;
     const m=group(hall,x,1.1,z,a);
     if(ice)rod(m,0x78b9d1,0,1.32,.88,.13,2.31,.026,5).rotation.x=.12;
     else beam(m,tim(0x674433),[0,-1,.91],[0,3.33,.81],.154,.17,4);
    }
   }
  }
  // A continuous apron of scree conceals the joins between the terrain
  // and the mine walls. Break up both shoulders and the brow of the opening.
  const rock=ice?[0x56606d,0x697b88,0x838794,0x495868]:[0x5d4033,0x886047,0x6a483d,0x965736];
  const sediment=()=>[rock[floor(random(0,4))],'fieldstone'];
  function slab(x,y,z,rx,ry,rz,c=sediment()){
   const a=ball(g,c,x,y,z,rx,ry,rz,rough);
   a.rotation.set(random(-.21,.21),random(-.27,.27),random(-.35,.35));
   if(ice&&y>5.3)ball(g,0xe5f2fd,x,y+.77*ry,z,rx*.83,ry*.41,rz*.94,rough,false);
  }
  for(const k of [-1,1]){
   for(let j=0;j<7;j++){
    const x=4.18+j*1.04,z=10.63-.23*j;
    for(let i=0;i<5;i++){
     const y=i*1.33+.36-.15*j;
     slab(x*k,y,z-.12*i,min(x-3.68,random(1.02,1.51)),random(.95,1.6),random(1.04,1.61));
    }
    for(let n=0;n<6;n++)slab(k*(x+random(-.37,.5)),.09,z+random(.16,1.91),random(.4,.96),random(.22,.91),.71);
   }
   for(let j=0;j<17;j++){
    const z=random(-6,8),x=3.59+random(-.26,.36);
    slab(k*x,random(.03,1.29),z,.55,random(.52,1.06),random(.72,1.21));
    slab(k*x,random(2.42,3.8),z,.63,random(.61,1.22),1.31);
   }
   if(!ice){
    for(let j=0;j<3;j++){
     const x=4.46+j*1.58;
     box(g,tim(0x563325),k*x,2.77,11.86,.42,5.74-j*.54,.47);
     for(const y of [.42,3.17,4.96-.47*j])box(g,band,k*x,y,11.86,.49,.33,.54);
     for(let i=0;i<6;i++)box(g,tim(i%2?0x804729:0x693722),k*x,1.46+i*.41,11.51,1.67,.37,.31);
    }
    box(g,bracket,k*5.45,4.76,11.9,5.12,.34,.49).rotation.z=-k*.136;
    beam(g,bracket,[k*4.46,1.62,12.12],[k*7.42,4.14,12.12],.285,.33,4);
    lamp(g,k*4.46,2.55,12.22,1.51);
    crate(g,k*4.72,12.56,.96,k*.19);
    barrel(g,k*5.88,12.56,1.11);
   }
  }
  for(let i=0;i<3;i++)for(let j=-5;j<=5;j++){
   const h=6.2+1.62*i+random(-.33,.79)-abs(j)*.34;
   slab(j*1.26,h+(abs(j)<=2?.53:0),10.36-i*.55,random(1.17,1.7),1.41,random(1.04,1.54));
  }
  for(let i=0;i<19;i++)slab(random(-5.4,5.4),8.35,random(-5,7.8),2.13,random(1.86,3.8),2.14);
  if(ice){
   for(let j=-5;j<=5;j++){
    const x=j*1.26;
    rod(g,j%2?0xb2d9ed:0x96a6b0,x,8,7.96,.79,random(4.2,8.35),.017,5).rotation.z=-x*.09;
   }
  }
  for(let j=0;j<8;j++){
   const x=(j-3.5)*.88;
   box(g,bracket,x,5.48,10.02,.92,1.73,.46);
  }
  for(let j=0;j<29;j++)for(let k of [-1,1]){
   const x=k*random(1.08,3.98),z=random(7.76,13.07);
   ball(g,sediment(),x,.027,z,.36,.069,.28,rough,false);
  }
  for(let j=0;j<9;j++)for(let i=-1;i<=1;i++){
   const a=group(g,2.06*i,.041,-7.4+1.87*j);
   box(a,i%2?base:sediment(),0,-.071,0,2.037,.147,1.85);
  }
  for(let j=0;j<4;j++)for(let i=-1;i<=1;i++){
   const b=group(g,1.82*i,0,9.12+j*1.16);
   box(b,base,0,-.027,0,1.79,.084,1.13);
  }
  // Soften the luminous seams so the individual crystal points stay visible.
  s.root.traverse(o=>{
   if(o.isSprite&&o.material.color.getHex()=== (ice?0x59ffff:0xff872c))o.material.opacity*=.51;
  });
  if(ice){
   for(let i=0;i<42;i++){
    const x=random(-3.48,3.48),h=random(.23,1.42);
    rod(g,i%2?0xa0d4e5:0xc2ecf6,x,5.08-h*.5,random(10.24,10.32),.008,h,.121,5);
   }
   for(let i=-3;i<=3;i++){
    const jewel=group(g,i*.71,4.94,10.36);
    box(jewel,band,0,0,0,.57,.57,.09).rotation.z=PI/4;
    box(jewel,glowstone,0,0,.067,.32,.32,.066).rotation.z=PI/4;
   }
   for(let j=0;j<31;j++){
    const x=random(-4,4);
    ball(g,0xe8f5fb,x,5.53,10.05,.71,.51,.58,rough,false);
   }
  }else{
   // Pair of iron rails turn toward the workings before the blocked seam.
   for(let k of [-1,1])for(let i=0;i<25;i++){
    const p=f=>[min(2.16,max(0,2-f)*.61)+k*.57,.087,f];
    beam(g,band,p(11-i*.64),p(11-(i+1)*.64),.074,.095,4);
    if(k===1)box(g,tim(0x835032),p(11-i*.64)[0]-.57,.052,11-i*.64,2.04,.08,.23);
   }
   for(let i=-4;i<=4;i++)box(g,bracket,i*.83,4.96,10.18,.83,.94,.46);
   const pulley=group(g,0,4.84,10.52);
   hoop(pulley,band,0,0,0,.84,.12);hoop(pulley,brass,0,0,0,.659,.046);
   for(let i=0;i<8;i++){
    const spoke=group(pulley);spoke.rotation.z=i*PI/4;
    box(spoke,tim(0x9b5932),0,.41,0,.112,.87,.19);
   }
   rod(pulley,brass,0,0,0,.18,.61).rotation.x=PI/2;
   for(let k of [-1,1])cable(g,0xc09865,[[0,5.69,10.62],[k*2,5.14,10.55],[k*3.43,2.75,10.47]],.048);
  }
  // Keep the bright crystal slivers in one separate, unlit batch.
  const gleam=group(s.root),facets=[];
  s.root.updateWorldMatrix(true,true);
  g.traverse(o=>{if(o.material===glowstone)facets.push(o)});
  hall.traverse(o=>{if(o.material===glowstone)facets.push(o)});
  for(const f of facets){gleam.attach(f);f.material=mat(0xffffff)}
  pack(gleam,false);gleam.traverse(o=>{if(o.isMesh)o.material=glowstone});
  pack(g);pack(hall);
  const rim=add(hall,new T.PointLight(colour,8,17,1.38),0,2.86,-17);
  const seamLight=add(hall,new T.PointLight(colour,5,11,1.22),0,2.14,-4);
  animations.push(t=>{
   if(!s.root.visible)return;
   const d=s.root.position.distanceToSquared(worldTools.viewpoint);
   g.visible=gleam.visible=d<114**2;hall.visible=d<52**2;
   if(hall.visible){rim.intensity=13+1.6*sin(t*2.4);seamLight.intensity=8+.67*cos(t*3)}
  });
 }
}

// Silverwater's shallow-draught trading boats have lapstrake hulls, a
// loose-footed spritsail and a smaller jib. Detail rides with the hull.
function silverwater(){
 const boats=[],birds=[],strand=0xd2ac76,paint=0x203841;
 function cutter(x,z,yaw,size,colour,heraldry){
  const anchorage=group(world,x,waterLevel,z,yaw),boat=group(anchorage);
  anchorage.name='Silverwater cutter';boat.scale.setScalar(size);
  const close=group(boat),mulberry=tim(0x5c3025),oakum=tim(0x975637);
  // Narrow the waterline toward the keel and sweep both gunwales up at the stem.
  function hull(u,v,k){
   const a=2*u-1,w=(1-.93*pow(abs(a),1.85))*(.62+.69*v-.15*v*v);
   return [a*(3.74+.58*v),-.6+1.53*v+.62*a*a,k*w];
  }
  for(const k of [-1,1]){
   for(let i=0;i<7;i++){
    const c=i===6?colour:i===5?gold:i===4?paint:i%2?mulberry:oakum;
    surface(boat,c,14,1,(u,v)=>hull(u,(i+v)/7,k),true,(u,v)=>[v,u*3]);
   }
   for(const v of [.61,.99]){
    const edge=Array.from({length:12},(_,i)=>hull(i/11,v,k));
    cable(boat,v===.99?oakum:gold,edge,v===.99?.085:.029);
   }
   for(let i=1;i<12;i++){
    const a=hull(i/12,.05,k),b=hull(i/12,.984,k);
    a[2]*=.93;b[2]*=.95;beam(close,mulberry,a,b,.059);
   }
   const end=k*4.29;
   beam(boat,oakum,[k*3.79,.02,0],[k*4.48,1.98,0],.159,.088);
   ball(close,gold,k*4.5,2,0,.112,.166,.11,rough);
   cable(boat,strand,[[end,1.57,0],[end*.62,3.54,.02],[.2,7.71,0]],.02);
   cable(boat,strand,[[.05,.96,1.1*k],[.06,3.76,.66*k],[.2,7.72,0]],.019);
   for(let i=0;i<6;i++)beam(close,strand,[.05,1.34+.42*i,1.05*k-.066*k*i],[.51,1.34+.42*i,1.05*k-.066*k*i],.022);
   beam(close,strand,[.56,.95,k*1.1],[.2,7.72,0],.02);
  }
  surface(boat,oakum,14,1,(u,v)=>{
   const [x,,z]=hull(u,.81,2*v-1);return [x,.62,z];
  });
  for(let i=-3;i<=3;i++)box(close,mulberry,i,.812,0,.34,.087,2.1-.122*i*i);
  // Segmented cloth with deep seams, coloured hems and a stitched wind rose.
  beam(boat,oakum,[.2,.26,0],[.2,8.35,0],.104,.068);
  beam(boat,mulberry,[.2,2.54,0],[-3.61,1.94,.04],.078);
  beam(boat,oakum,[.22,2.87,-.08],[-2.63,6.48,-.08],.054);
  for(const k of [-1,1]){
   const sail=(u,v)=>{
    const a=k===1?4.16*(1-v):mix(3.69,2.79,v);
    const y=k===1?1.86+v*5.56:mix(2.62-.57*u,7.35-1.17*u,v);
    return [.2+k*(.08+u*a),y,.75*sin(PI*u)*(.4+.6*sin(PI*v))*(k===1?1-v:1)];
   };
   for(let j=0;j<10;j++){
    const dye=j===0||j===9||j===2&&k<0?colour:j===1||j===8?0xe8c684:0xfff0cc;
    surface(boat,cloth(dye),3,8,(u,v)=>sail((j+u)/10,v));
    if(j)cable(close,0xd3ad7e,[.01,.32,.5,.68,.99].map(v=>sail(j/10,v)),.009,3);
   }
   for(const v of [0,1])cable(close,strand,[0,.25,.5,.75,1].map(u=>sail(u,v)),.024);
   if(k<0){
    const woven=new T.MeshLambertMaterial({map:heraldry,side:T.DoubleSide});
    surface(boat,woven,12,10,(u,v)=>{
     const p=sail(.55+(u-.5)*.51,.5+(v-.5)*.39);p[2]+=.014;return p;
    });
   }
  }
  beam(close,oakum,[-4.18,-.34,0],[-4.49,1.57,0],.19,.28,4);
  pack(close);pack(boat);
  waveFlag(boat,.2,8.23,0,colour,2.1,.66);
  lamp(close,-4.26,1.51,.04,1.15);
  for(let i=-1;i<=1;i++)solid(anchorage,i*2.7*size,0,2.72*size,(i?1.26:2.1)*size,1.62*size,true);
  boats.push({anchorage,boat,close});
 }
 const rose=texture(256,256,(c,w,h)=>{
  c.fillStyle='#ffedc8';c.fillRect(0,0,w,h);c.translate(128,128);
  c.beginPath();c.arc(0,0,88,0,TAU);c.strokeStyle='#c3863c';c.lineWidth=7;c.stroke();
  for(let i=0;i<8;i++){
   c.beginPath();c.moveTo(-26,0);c.lineTo(0,i%2?-77:-124);c.lineTo(26,0);
   c.fillStyle=i%2?'#aa572b':'#1a4b51';c.fill();c.rotate(PI/4);
  }
  c.beginPath();c.arc(0,0,22,0,TAU);c.fillStyle='#e7a544';c.fill();
 },false);
 for(const args of [[317,150,1.19,.84,0x12626c],[280,166,-1.23,1.14,0xa0402f],[246,122,.86,1,0x1d5264],[225,186,-.93,.84,0x87602e],[243,224,.55,.72,0x862f37]])cutter(...args,rose);
 // Mooring rope and a pair of swaying shore lanterns frame the view down the jetty.
 const pier=landmarks.find(s=>s.build===jetty).root,posts=group(pier);
 cable(posts,strand,[[-7.73,.41,-1.12],[-9.12,-.15,-1.53],[-10.86,-.18,-1.51],[-14.28,.65,-1.64]],.042);
 for(const k of [-1,1]){
  const x=-2.33;
  rod(posts,tim(0x774832),x,1.36,k*1.1,.122,2.72,.092);
  rod(posts,brass,x,2.67,k*1.1,.176,.116,.127);
  beam(posts,oak,[x,2.55,k*1.1],[x-.71,2.55,k*1.1],.095,.108,4);
  beam(posts,oak,[x,2.12,k*1.1],[x-.42,2.52,k*1.1],.087,.087,4);
  lamp(posts,x-.57,2.16,k*1.1,1.31);
 }
 pack(posts);
 // Banking gulls use small jointed wings, with a slow gliding phase.
 const flight=group(world,289,0,154);
 for(let i=0;i<8;i++){
  const bird=group(flight),wings=[],body=0xf3eee3;
  ball(bird,body,0,0,0,.094,.1,.31,rough,false);
  ball(bird,body,0,.058,.224,.098,.101,.117,rough,false);
  beam(bird,gold,[0,.035,.28],[0,.03,.454],.052,.008,5);
  pack(bird,false);
  for(const side of [-1,1]){
   const wing=group(bird);
   for(let j=0;j<2;j++)surface(wing,j?0x495265:body,4,1,(u,v)=>{
    const f=j?.74+.26*u:.74*u;
    return [side*.83*f,.233*sin(PI*f)-.135*f,.075*sin(f*PI)-.164*f+(v-.5)*.32*(1-f*f)];
   });
   pack(wing,false);wings.push(wing);
  }
  birds.push({bird,wings});
 }
 animations.push(t=>{
  const p=worldTools.viewpoint;
  for(const {anchorage,boat,close} of boats){
   const d=p.distanceToSquared(anchorage.position);
   anchorage.visible=d<202**2;
   if(!anchorage.visible)continue;
   close.visible=d<46**2;
   const a=t*1.21+anchorage.position.x;
   boat.rotation.x=reducedMotion.matches?0:.036*sin(a);
   boat.position.y=reducedMotion.matches?0:.062*sin(a*1.28);
  }
  flight.visible=climate.day>.26&&p.distanceToSquared(flight.position)<166**2;
  if(flight.visible)birds.forEach(({bird,wings},i)=>{
   const a=t*.14+i*.234+3.1*floor(i/5),r=20+i*1.67;
   bird.position.set(r*cos(a),6+1.52*sin(a*3+i)+.5*i,r*sin(a));
   bird.rotation.set(.084*cos(3*a+i),-a,.18,'YXZ');
   const flap=reducedMotion.matches?0:sin(t*7+i)*.51*smooth(-.6,.4,sin(t*.9+i));
   wings[0].rotation.z=-flap;wings[1].rotation.z=flap;
  });
 });
}
// Rooted on the same ledges as the entrance to the Veiled Shrine.
// Leave the middle of the pool open all the way to the altar.
function riverGarden(g,water){
 const random=worldRandom('veil'),banks=group(g);
 const stratum=[[0x6d7978,'fieldstone'],[0x657277,'fieldstone'],[0x79796a,'fieldstone'],[0x57616a,'fieldstone']];
 for(const k of [-1,1]){
  for(let i=0;i<35;i++){
   const x=random(3.2,9.3),z=random(-4.3,1.98),h=max(.5,8.52-x*.72-.6*z+random(-1.3,1.12));
   const b=group(banks,x*k,0,z,random(-.9,.9)),w=min(x-2.11,random(.72,1.84));
   for(let j=0;j<4;j++){
    const m=ball(b,stratum[(i+j)%4],0,h*(.235*j+.067),0,w*(1-.07*j),.34*h,.98*w,rough);
    m.rotation.set(.036*j,.06*j,.11*k);
   }
   for(let j=0;j<4;j++){
    const moss=ball(b,j%2?0x435f30:0x70863e,w*random(-.4,.4),h*1.038,w*random(-.43,.5),w*.54,.131*h,w*.58,rough,false);
    moss.rotation.z=random(-.34,.29);
   }
   if(i%3)for(let j=0;j<6;j++){
    const t=group(b,random(-.6,.6),h*1.08,random(-.6,.6),random(0,TAU));
    for(let n=0;n<4;n++)beam(t,n%2?0x3e6036:0x83a347,[0,-.17,0],[.17*sin(n*1.7),random(.2,.72),.16*cos(n*1.7)],.064,.006,3);
   }
  }
  for(let i=0;i<25;i++){
   const x=random(2.64,8.4),y=random(.24,.94),z=random(1,4.35)-y;
   ball(banks,stratum[i%4],k*x,-.23,z,min(.85,x-2),y,.89,rocky,false);
   if(i%3===0)ball(banks,0x546a2d,k*x,y-.28,z,.49,.136,.48,rough,false);
  }
  for(let i=0;i<19;i++){
   const x=k*random(2.46,7.23),length=random(.69,3.8),top=7.6-abs(x)*.54;
   for(let j=0;j<length/.16;j++){
    const f=j*.16;
    ball(banks,j%2?0x557536:0x2d5534,x+.1*sin(j*.7),top-f,2.1-.44*exp(-f),.18,.19,.26,rough,false);
   }
  }
 }
 pack(banks);
 // A seamless painted foam map accelerates naturally down the curved mesh.
 water.map=texture(512,512,c=>{
  c.fillStyle='#73bfd3';c.fillRect(0,0,512,512);
  for(let i=0;i<1700;i++){
   const x=random(0,512),y=random(0,512),h=random(35,345);
   c.fillStyle=i%6?'rgba(234,255,255,.2)':'rgba(24,128,169,.33)';
   for(const shift of [0,-512])c.fillRect(x,y+shift,random(1,4),h);
  }
 });
 water.color.setHex(0xf0ffff);
 const haze=texture(128,128,c=>{
  const grad=c.createRadialGradient(64,64,0,64,64,64);
  grad.addColorStop(0,'#e1fcff');grad.addColorStop(1,'#b3def100');
  c.fillStyle=grad;c.fillRect(0,0,128,128);
 },false);
 const mist=new T.SpriteMaterial({map:haze,opacity:.39,depthWrite:false}),wisps=[];
 for(let i=0;i<12;i++){
  const a=add(g,new T.Sprite(mist),sin(i*2.44)*2.1,0,2.67);
  a.scale.set(2.95,1.5,1);wisps.push(a);
 }
 return t=>{
  water.map.offset.y=t*.84%1;
  mist.opacity=.48*water.opacity;
  for(let i=0;i<wisps.length;i++){
   const p=wisps[i].position;
   p.y=.39+.46*sin(i+t*2.23);p.z=2.69+.38*cos(i+t);
  }
 };
}
function splitwatchRuins(){
 const root=landmarks.find(s=>s.build===watchtower).root;
 const g=group(root),random=worldRandom('splitwatch'),wall=[0xafa298,'fieldstone'];
 for(const k of [-1,1]){
  for(let j=0;j<5;j++){
   const x=k*(1.9+.38*j),z=2.86-j*.43,h=4.21-j*.44;
   const stone=group(g,x,0,z,atan2(x,z));
   for(let y=0;y<h/1.26;y++)box(stone,wall,0,.62+y*1.26,0,.62,1.22,.93);
   box(stone,0x948677,0,h,.04,.74,.3,1.05).rotation.x=.22;
   for(let i=0;i<9;i++){
    const x=random(-.32,.32),z=random(.43,.64);
    for(let n=0;n<random(2,14);n++){
     ball(stone,n%2?0x455b35:0x758843,x+.049*sin(n),h+.22-.18*n,z,.22,.21,.23,rough,false);
    }
   }
  }
  for(let i=0;i<9;i++){
   const a=k*(i*.24+.75),wall=group(g,3.27*sin(a),0,3.27*cos(a),a);
   for(const y of [.51,3.15])box(wall,0x88775e,0,y,0,1.13,.14,.45);
  }
  const pier=group(g,k*1.6,0,3.32);
  box(pier,walnut,0,1.64,.15,.117,.24,.46);
  lamp(pier,0,1.99,.28,1.52);
  // Timber ends left in the wall and a broken lookout over the old arch.
  for(let i=0;i<4;i++)beam(g,walnut,[k*(.51+i*.51),4.09,-2.62],[k*(.51+i*.51),3.7,random(-.25,1.33)],.19,.25,4);
  const peg=group(g,k*1.95,0,2.65);
  box(peg,tim(0x553321),0,4.23,0,.26,.33,1.68);
  for(let i=0;i<7;i++){
   const h=random(.21,1.43)+.58*(1-abs(i-3)/3);
   const length=i===3?1.84:h;
   box(peg,i===0||i===6?cloth(0xe4b96e):cloth(0x93262a),.098*(i-3),4.31-length*.5,.92,.097,length,.034).rotation.x=.022*i;
  }
 }
 for(let i=-5;i<=5;i++)box(g,tim(i%2?0x503225:0x804d2b),i*.394,4.38,2.71,.38,.16,1.49);
 for(let i=0;i<24;i++){
  const a=random(0,TAU),r=random(3.6,6),x=sin(a)*r;
  if(abs(x)<1.36)continue;
  ball(g,wall,x,.08,cos(a)*r,random(.23,.66),random(.2,.45),.51,rough);
 }
 pack(g);
}

// The glassworkers of Rosewatch mark everything with the eight-point wind rose.
// Reuse the same woven border from the gatehouse to the royal stair.
function dressRosewatch(){
 const stone=0xe0cda9,bronze=metal(0x9f682c),leaf=metal(0xffcd6b),ironwork=metal(0x342c2b);
 const red=cloth(0x792035),midnight=cloth(0x183246),lime=[0xf1dfbf,'ashlar'];
 const shell=group(crown.root);shell.name='The House of Hours';
 const gardens=group(shell),hall=group(shell),spires=group(shell);
 const random=worldRandom('roses');
 const glass=new T.MeshBasicMaterial({color:0xffdd85});
 // Mortar, mica, dust and soft grime below each stone course.
 const wall=assets3.ashlar.image,ctx=wall.getContext('2d');
 for(let row=0;row<10;row++)for(let i=-1;i<=5;i++){
  const x=(i+.5*(row%2))*102.4,y=row*51.2;
  const shade=ctx.createLinearGradient(x,y,x+12,y+52);
  shade.addColorStop(0,'#fff2cd42');shade.addColorStop(.35,'#c4b39114');shade.addColorStop(.9,'#4329212d');shade.addColorStop(1,'#2d1f198c');
  ctx.fillStyle=shade;ctx.fillRect(x+1,y+1,100,49.5);
  for(let n=0;n<45;n++){
   ctx.fillStyle=n%4?'#32210f0c':'#fef9dd20';
   ctx.fillRect(x+random(2,94),y+random(0,49),random(2,10),random(.6,3));
  }
 }
 assets3.ashlar.needsUpdate=true;
 function flower(c,x,y,r){
  c.save();c.translate(x,y);
  c.fillStyle='#ffca6c';c.strokeStyle='#863832';c.lineWidth=r*.04;
  for(let i=0;i<8;i++){
   c.rotate(PI/4);c.beginPath();c.moveTo(0,-r);c.lineTo(.18*r,-.23*r);c.lineTo(0,0);c.lineTo(-.18*r,-.23*r);c.closePath();c.fill();c.stroke();
  }
  c.beginPath();c.arc(0,0,r*.18,0,TAU);c.fillStyle='#8de4c0';c.fill();c.stroke();c.restore();
 }
 const tapestry=new T.MeshLambertMaterial({side:T.DoubleSide,map:texture(384,896,(c,w,h)=>{
  c.fillStyle='#761d2a';c.fillRect(0,0,w,h);
  c.lineWidth=7;c.strokeStyle='#dca660';c.fillStyle='#223c47';
  for(let x of [9,40,w-9,w-40])c.fillRect(x-9,0,18,h);
  c.strokeRect(17,11,w-34,h-22);c.strokeRect(32,26,w-64,h-52);
  for(let s of [-1,1])for(let i=0;i<=12;i++){
   const x=w/2+132*s,y=73+i*62;
   c.beginPath();c.ellipse(x,y,9,23,s*(i%2?.54:-.54),0,TAU);c.fill();c.stroke();
  }
  c.beginPath();c.moveTo(192,102);c.lineTo(295,448);c.lineTo(192,794);c.lineTo(89,448);c.closePath();c.fill();c.stroke();
  for(let j=0;j<3;j++){c.beginPath();c.arc(192,448,115-j*12,0,TAU);c.fill();c.stroke()}
  flower(c,192,448,94);for(let y of [114,249,647,782])flower(c,192,y,35);
  for(let i=0;i<w;i++){c.fillStyle=i%2?'#ffcd9914':'#260b151c';c.fillRect(i,0,1,h)}
  for(let i=0;i<26000;i++){c.fillStyle=i%2?'#1e060f33':'#ffce8c25';c.fillRect(random(0,w),random(0,h),2,2)}
 })});
 function banner(g,x,y,z,w,h){
  shaped(g,plane,tapestry,x,y,z,w,h,1,false);
  for(let k of [-1,1])ball(g,leaf,x+k*w*.55,y+h/2,z,.088,.12,.088,rough);
  for(let j=-5;j<=5;j++)rod(g,leaf,x+w*.09*j,y-h/2-.078,z,.009,.156,.036,5);
 }
 for(let k of [-1,1]){
  banner(gardens,k*3.6,2.1,39.89,1.64,3.83);
  banner(hall,k*5.9,4.3,6.51,1.63,3.87);
  for(const x of [3.6,7])banner(hall,k*x,4,-15.44,1.66,3.86);
  banner(hall,-19+k*2.88,20.7,2.25,1.65,3.87);
  // Cut stone moldings, gilded dormers and narrow sunlit windows.
  for(const z of [-16,6]){
   const h=z<0?19:k<0?24:16,t=group(spires,19*k,0,z);
   for(let j=0;j<4;j++){
    const face=group(t,0,0,0,j*PI/2);
    for(const v of [1.2,6.52,12.11,h-1.42])box(face,stone,0,v,4.56,9.34,.116,.23);
    for(const y of [3.7,9.4,14.6,20.5]){
     if(y+1.6>h||k<0&&z>0&&!j&&(y===3.7||y===20.5))continue;
     for(const x of [-2,2]){
      box(face,glass,x,y,4.677,.78,2.43,.04,false);
      for(const b of [-1,1])box(face,bronze,x+b*.22,y,4.712,.035,2.48,.055);
      for(const d of [-.89,0,.89])box(face,bronze,x,y+d,4.713,.92,.043,.052);
     }
    }
    const foot=group(face,4.03,h-.3,4.03);
    rod(foot,stone,0,.78,0,.72,1.78,.74,8);
    rod(foot,bronze,0,1.76,0,.85,.26,.88,8);
    rod(foot,[0x485673,'shakes'],0,3.32,0,.98,2.96,.048,8);
    ball(foot,leaf,0,4.86,0,.113,.22,.113,rough);
    beam(face,bronze,[4.04,h-.06,4.04],[0,h+8.08,0],.088,.065,5);
    for(let i=0;i<3;i++){
     const y=i*2.37,span=4.02-.47*y;
     box(face,bronze,0,h+y,span,span*2,.124,.14);
    }
   }
  }
 }
 // Ridge roof and projecting corbel courses along the central hall.
 for(let k of [-1,1]){
  surface(spires,[0x667a9a,'shakes'],1,1,(u,v)=>[k*9.68*u,16.9-4.78*u,-16.9+23.55*v],true,(u,v)=>[3*u,6*v]);
  for(let z of [-16.95,-11.2,-5,.9,6.76])beam(spires,bronze,[0,16.95,z],[k*9.67,12.17,z],.16,.19,4);
  const side=k===1?6.29:-16.29;
  surface(spires,lime,1,1,(u,v)=>[(u-.5)*19.5*(1-v),11.96+v*5,side],true,(u,v)=>[4.4*u,1.25*v]);
  for(let x of [3.1,8.6]){
   const pillar=group(spires,k*x,0,6.66);
   for(let y of [1,4.6,8.6,10.2])box(pillar,stone,0,y,0,1.14,.19,1.12);
   box(pillar,stone,0,11.44,0,.89,1.4,.85);
   rod(pillar,bronze,0,13,0,.74,2,.09,4).rotation.y=PI/4;
   ball(pillar,gold,0,14.14,0,.154);
  }
  for(const z of [-11,0,5]){
   const p=group(hall,k*7.7,0,z);
   for(const y of [.35,1.1,3.26,7.88,9.14,10.18])rod(p,y===.35?stone:bronze,0,y,0,.59,.19,.59,12);
   for(let j=0;j<8;j++)rod(p,stone,.42*sin(j*PI/4),5.24,.42*cos(j*PI/4),.072,9.56,.072,6);
  }
 }
 beam(spires,bronze,[0,17,-16.9],[0,17,6.76],.2);
 for(let i=-9;i<=9;i++)if(abs(i)>2)box(spires,stone,.94*i,11.5,6.36,.41,.83,.68).rotation.x=.26;
 // Climbing roses and vaulted garden walks. Supports stand on the existing lamp plinths.
 function rose(g,x,y,z,sz){
  for(let n=0;n<4;n++){
   const a=n*2.40+x+z;
   ball(g,n%2?0x36592d:0x567838,x+sz*.6*sin(a),y+sz*.27*n,z+sz*.65*cos(a),sz*.69,sz*.34,sz,rough,false).rotation.y=-a;
  }
  const tone=pick([0xf25766,0xe03142,0xffd0b1,0xc62049,0xff8694]);
  for(let n=0;n<3;n++)ball(g,tone,x+sz*.39*sin(n*2.09),y+sz*(1.12+.18*n),z+sz*.39*cos(n*2.09),sz*.57,sz*.64,sz*.58,rough,false);
  ball(g,0xffb357,x,y+sz*1.67,z,sz*.33,sz*.31,sz*.33,rough,false);
 }
 for(const z of [15,26,38]){
  for(let k of [-1,1]){
   for(let j of [-1,1]){
    const x=k*3.23;
    box(gardens,ironwork,x,2.77,z+.26*j,.092,2.12,.11);
    for(let i=0;i<10;i++){
     const a=i*PI/20,b=(i+1)*PI/20;
     beam(gardens,ironwork,[x*cos(a),3.7+2.32*sin(a),z+.26*j],[x*cos(b),3.7+2.32*sin(b),z+.26*j],.09,.09,6);
     if(j===1)beam(gardens,bronze,[x*cos(a),3.7+2.32*sin(a),z-.26],[x*cos(a),3.7+2.32*sin(a),z+.26],.044);
    }
   }
   for(let i=0;i<32;i++){
    const a=1.58*i/32;
    rose(gardens,k*(3.25+random(-.15,.15))*cos(a),3.56+2.36*sin(a)+random(-.13,.14),z+random(-.32,.32),random(.11,.23));
   }
   for(let i=0;i<9;i++)rose(gardens,k*3.22+random(-.24,.24),2.29+.17*i,z+.24,.17);
  }
  hoop(gardens,leaf,0,5.48,z,.34,.037);
  beam(gardens,bronze,[0,6,z],[0,5.62,z],.025);
  ball(gardens,glass,0,5.42,z,.096,.2,.09,rocky,false);
 }
 for(let k of [-1,1])for(let z of [20,32]){
  for(let i=-6;i<=6;i++){
   const corner=group(gardens,k*(11+i),0,z+4.49);
   box(corner,oldOak,0,.56,0,.12,1.26,.14);
   rose(corner,0,1.13,0,.21);
  }
  for(let i=0;i<42;i++)rose(gardens,k*4.54+random(-.15,.27),random(.9,1.21),z+random(-4,4),random(.14,.28));
  for(let h of [.3,.91])box(gardens,oldOak,k*4.47,h,z,.09,.11,9.01);
 }
 // The rose over the dais shares a dial with the outer clock.
 const dial=texture(768,768,(c,w,h)=>{
  c.translate(w*.5,h*.5);
  function circle(x,y,r,colour,stroke=4){
   c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle=colour;c.fill();
   c.strokeStyle='#ebb66b';c.lineWidth=stroke;c.stroke();
  }
  circle(0,0,377,'#140f16',12);circle(0,0,345,'#462331');circle(0,0,302,'#112335');
  c.font='bold 30px Georgia';c.textAlign='center';c.textBaseline='middle';
  for(let i=0;i<60;i++){
   c.fillStyle='#ffde8a';
   c.fillRect(-2,-369,4,i%5?11:21);
   if(i%5===0){
    c.fillText(['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'][i/5],0,-324);
    circle(0,-201,70,'#357e87',7);
    flower(c,0,-201,56);
    c.beginPath();c.ellipse(0,-164,29,111,0,0,TAU);c.fillStyle='#d85a37';c.fill();c.stroke();
   }
   c.rotate(PI/30);
  }
  circle(0,0,105,'#922b3d',9);flower(c,0,0,92);
  for(let i=0;i<31000;i++){
   const x=random(-370,370),y=random(-370,370);
   if(x*x+y*y<355**2){
    c.fillStyle=i%2?'#18031455':'#f9d79c33';c.fillRect(x,y,random(1,6),random(1,6));
   }
  }
 },false);
 const windowMat=new T.MeshBasicMaterial({map:dial,transparent:true,alphaTest:.5});
 const clocks=[];
 for(const [y,z,r] of [[10.31,6.65,2.52],[7.38,-15.58,3.54]]){
  const face=group(hall,0,y,z);
  for(let j=0;j<3;j++)hoop(face,j===1?bronze:stone,0,0,j*.06,r*(1.096-j*.049),r*.039);
  for(let i=0;i<48;i++){
   const a=TAU*i/48,at=group(face,0,0,0);at.rotation.z=a;
   box(at,leaf,0,r*1.082,.1,.064,r*(i%4?.1:.295),.15);
   if(!(i%4))ball(at,gold,0,r*1.21,.1,.096,.14,.08,rough);
  }
  shaped(face,plane,windowMat,0,0,.115,2*r,2*r,1,false);
  const hands=[];
  for(const [l,w,d] of [[.62,.054,.21],[.9,.031,.29]]){
   const hand=group(face,0,0,d);hand.name='Rosewatch pointer';
   const shaft=group(hand);
   box(shaft,ironwork,0,r*l*.38,0,w*r*1.5,r*l*1.08,.06);
   box(shaft,leaf,0,r*l*.38,.04,w*r*.7,r*l*1.08,.025);
   box(shaft,leaf,0,r*l,.03,w*r*2.7,w*r*2.7,.06).rotation.z=PI/4;
   ball(shaft,ironwork,0,-.17*r,0,.093*r,.093*r,.043,rocky);
   pack(hand,false);hands.push(hand);
  }
  clocks.push(hands);
  ball(face,leaf,0,0,.42,.13*r,.13*r,.11);
 }
 // A patterned runner, carved oak ribs, pendant lamps, library and feast cloths.
 const rug=shaped(hall,plane,tapestry,0,.066,-4,3.65,20,1,false);rug.rotation.x=-PI/2;
 for(let z of [-14,-9,-4,1,5]){
  for(let k of [-1,1]){
   const truss=group(hall,0,0,z);
   for(let j=0;j<7;j++){
    const a=PI*j/14,b=a+PI/14;
    const at=v=>[k*8.46*cos(v),6.49+5*sin(v),0];
    beam(truss,walnut,at(a),at(b),.26,.35,4);
    beam(truss,bronze,at(a),at(b),.058);
    const [x,y]=at(a);box(truss,walnut,x,(y+11.85)/2,0,.126,11.86-y,.2);
   }
  }
 }
 for(const z of [-9,1]){
  const pendant=group(hall,0,z<0?2.55:0,0);
  for(const y of [5.8,6.16])hoop(pendant,bronze,0,y,z,2.06,.08).rotation.x=PI/2;
  for(let i=0;i<10;i++){
   const a=TAU*i/10,x=2*sin(a),d=z+2*cos(a);
   if(!(i%2))beam(pendant,ironwork,[x,6.1,d],[0,9.17,z],.032);
   rod(pendant,leaf,x,6.17,d,.12,.113,.155);
   ball(pendant,glass,x,6.646,d,.052,.12,.052,rough,false);
   ball(pendant,bronze,x,5.75,d,.077,.22,.077,rough);
  }
  lampSpill(hall,3.5,5.5,V(0,pendant.position.y+6.24,z));
 }
 for(let k of [-1,1]){
  for(let i=0;i<5;i++){
   const x=k*4;
   for(let sign of [-1,1]){
    const z=-5+sign*(2.5+.36*i);
    rod(hall,ivory,x+.46,1.135,z,.18,.044,.21);
    ball(hall,sign===1?0x9d2936:0xd08b4f,x+.46,1.245,z,.124,.088,.115,rough);
   }
   const z=-9+2*i;
   for(let j=-1;j<=1;j++){
    const h=.55-abs(j)*.16;
    rod(hall,leaf,x+j*.19,1.1+h*.5,z,.042,h,.025);
    rod(hall,ivory,x+j*.19,1.25+h,z,.052,.32);
    ball(hall,glass,x+j*.19,1.47+h,z,.04,.113,.04,rough,false);
   }
   lampSpill(hall,.72,2.25,V(x,1.91,z));
  }
  for(let j=0;j<4;j++)for(let n=0;n<45;n++){
   const y=.607+j*.62,h=random(.29,.535),z=-6.66+n*.134;
   box(hall,pick([red,midnight,0x71442d,0x384838,0xb88541]),k*19.39,y+h/2,z,.33,h,.112);
   box(hall,gold,k*19.22,y+h*.8,z,.023,.023,.114);
  }
  for(const x of [3.6,7]){
   box(hall,walnut,x*k,1.07,-15.57,3.31,2,.29);
   box(hall,bronze,x*k,2.11,-15.48,3.35,.2,.39);
  }
  for(let j=0;j<4;j++){
   const y=2.2+j*1.6;
   box(hall,stone,k*8.64,y,3,.18,.077,5.88);
  }
  for(let x of [1.32,6.88]){
   rod(hall,bronze,x*k,.8,-14,.19,1.55,.085);
   rod(hall,bronze,x*k,1.63,-14,.113,.25,.36);
   rod(hall,glass,x*k,1.8,-14,.297,.12,.274,10,false);
   lampSpill(hall,2.4,3.6,V(x*k,1.95,-14));
  }
  // Silk curtains, bed valance and bedside reading shelf.
  for(let dir of [-1,1]){
   const x=-19+k*1.78,z=4.1+dir*1.65;
   surface(hall,red,16,5,(u,v)=>[x+(u-.5)*(.96-.51*sin(v*PI)),18.33+3.12*v,z+.094*sin(u*TAU*4)]);
   hoop(hall,leaf,x,19.86,z,.238,.048,.52).rotation.x=PI/2;
  }
  box(hall,walnut,-19+k*2.67,18.55,3.45,1.12,1.1,.8);
  lamp(hall,-19+k*2.67,19.33,3.45,1.5);
 }
 // Batch the window panes and candle flames independently so they can glow
 // at dusk without each window costing an extra draw.
 const lights=group(shell),shapes=[];
 shell.updateWorldMatrix(true,true);
 shell.traverse(o=>{if(o.material===glass)shapes.push(o)});
 for(const o of shapes){lights.attach(o);o.material=mat(0xffffff)}
 pack(lights,false);lights.traverse(o=>{if(o.isMesh)o.material=glass});
 pack(gardens);pack(spires);pack(hall);
 const roseLight=add(shell,new T.PointLight(0xffad5b,2.4,14,1.4),0,4.1,-11);
 const firelight=add(shell,new T.PointLight(0xffb468,2.8,11,1.36),0,4.4,-1);
 const aura=glow(hall,0,7.38,-15.08,0xffb356,13,.28);
 animations.push(t=>{
  const p=worldTools.viewpoint;
  const withinRange=p.distanceToSquared(crown.root.position)<90**2;
  roseLight.visible=firelight.visible=withinRange;
  if(!crown.root.visible)return;
  const [u,z]=estateLocal(p.x,p.z);
  gardens.visible=z>-39&&z<128;
  spires.visible=!(abs(u)<8&&z<4&&z>-15&&p.y-crown.root.position.y<10);
  const running=meridianFixed(),hour=running?climate.hour:7.7;
  for(const [short,long] of clocks){
   short.rotation.z=-hour*TAU/12;long.rotation.z=-hour*TAU;
  }
  windowMat.color.setScalar(running?1.62:.77+.14*climate.day);
  glass.color.setHex(0xffd982).multiplyScalar(.52+.55*(1-climate.day));
  aura.material.opacity=running?.43+.072*sin(t*2):.14;
  roseLight.intensity=running?12:5;
 });
}

// Either observation may come first. Store a bit for each mark in the journal.
const meridianFixed=()=>done.has(questIndex('meridian'));
const meridianMarks=()=>meridianFixed()?3:questCounts.get('meridian')||0;
const meridianEntry={
 place:'Rosewatch Castle',
 note:'Both clocks stopped when we lost the keeper’s chart. Read the brass marks on the fishing reel at Silverwater’s east jetty and the fallen bell in the northern hills. Set the dial at the throne for 35 crowns.',
 objectives:()=>[['The Last Cast · tide mark',!!(meridianMarks()&1)],['Splitwatch · sun mark',!!(meridianMarks()&2)],['Set the dial at Rosewatch',meridianFixed()]],
 art:'<circle cx="60" cy="43" r="36"/><circle cx="60" cy="43" r="29"/><path d="M60 7 V17 M60 69 V79 M24 43 H34 M86 43 H96 M60 22 L65 37 L82 43 L65 48 L60 64 L55 48 L38 43 L55 37Z M36 19 L84 67 M84 19 L36 67"/><circle cx="60" cy="43" r="3"/>'
};
function meridianGoal(){
 return ['Find both marks · J for directions','Read the bell at Splitwatch','Visit The Last Cast','Set the dial · Rosewatch throne'][meridianMarks()];
}
let chimeAt=-Infinity,previousChimeHour,nextGulls=0;
function dressMeridian(){
 const index=questIndex('meridian');
 // Each instrument uses the same etched compass as the clockwork in the hall.
 function compass(parent,x,y,z,r,tilt){
  const g=group(parent,x,y,z);g.rotation.x=tilt;
  rod(g,metal(0xe4ae51),0,0,0,r,.12,r,24);
  rod(g,0x114255,0,.07,0,r*.91,.026,r*.91,24);
  for(let i=0;i<8;i++){
   const h=group(g,0,0,0,i*PI/4);
   beam(h,brass,[0,.09,0],[0,.09,-r*(i%2?.54:.89)],r*.125,.004,4);
  }
  ball(g,0xea693c,0,.115,0,r*.17,.05,r*.17);
  pack(g,false);
 }
 for(const [id,bit,label,words] of [
  ['the-last-cast',1,'Read the tide mark','A sliver of moon on the reel marks the seventh hour.'],
  ['splitwatch',2,'Read the sun mark','A sunburst cut into the bell marks the forty-second minute.']
 ]){
  const site=landmarks.find(s=>s.saveId===id),spot=site.clue;
  if(bit===1)compass(site.root,-6.88,.21,.69,.21,1.26);
  else compass(site.root,.65,.82,.39,.2,.6);
  const old=spot.action,original=spot.label,needed=()=>accepted.has(index)&&!(meridianMarks()&bit);
  spot.label=()=>needed()?label:original;
  spot.action=()=>{
   if(!needed())return old();
   questCounts.set('meridian',meridianMarks()|bit);
   sound.pluck('menu');taskPanel();displayMessage(site.name,words+' '+meridianGoal()+'.',6);
  };
 }
 compass(crown.root,0,.64,-12.87,.52,1.29);
 const dial=interact(crown.root,0,-12.68,2.4,
  ()=>meridianFixed()?'Read the royal clock':meridianMarks()===3?'Set the dial to 7:42':'Examine the stopped clock',()=>{
   if(meridianFixed())return displayMessage('The House of Hours',gameClock()+' · Both clocks keep time together.');
   if(meridianMarks()!==3||!finish(index)){
    displayMessage('The Still Meridian',accepted.has(index)?meridianGoal():'Lady Maud seeks a new clock keeper. Open the journal for her request.',5);return;
   }
   crowns+=35;chimeAt=time;questCounts.delete('meridian');
   displayMessage('The Still Meridian · Complete','The hands begin to turn. Lady Maud awards you 35 crowns.',6);
  });
 dial.furniture=true;dial.available=p=>estateLocal(p.x,p.z)[1]>-13.35;
}
function highvaleSound(audio,p,place,now){
 const hour=floor(climate.hour),start=time>=chimeAt&&time-chimeAt<.6;
 if(meridianFixed()&&(start||previousChimeHour!==undefined&&hour!==previousChimeHour)){
  const bell=audio.voice('chimes',{x:crown.x,y:crown.root.position.y+9,z:crown.z},172,start?.092:.046,6,'Rosewatch bells');
  if(bell)for(const [delay,pitch] of [[0,392],[.44,494],[.88,587],[1.45,294]]){
   for(const [ratio,level,duration] of [[1,.8,3.8],[.5,.32,4.4],[2.012,.23,1.8],[3.17,.085,.88]])
    bell.tone(delay,pitch*ratio,pitch*ratio,duration,level);
  }
 }
 previousChimeHour=hour;chimeAt=-Infinity;
 if(now>nextGulls&&climate.day>.56&&hypot(p.x-265,p.z-155)<115){
  nextGulls=now+11+sin(time*.61)*5;
  const call=audio.voice('birds',{x:290+27*sin(.12*time),y:8,z:154},110,.023,2,'Silverwater gulls');
  if(call)for(const delay of [0,.45,1.1]){
   call.tone(delay,1020,1450,.11,.73);call.tone(delay+.09,1450,790,.255,.77,'sine',.22);
  }
 }
}

const mounts=[['rowan','Rowan'],['pearl','Pearl'],['flint','Flint']];
const horseNames=mounts.map(m=>m[1]),horseIds=mounts.map(m=>m[0]);
const quests=[
 ['The quiet stable','Ride all three stable horses.','Stablehand Tova','quiet-stable'],
 ['An old keepsake','Open the chest in your teal tent.','Quartermaster Venn','keepsake'],
 ['A seat by the fire','Speak with Orin, the warlock in purple.','Orin','fireside'],
 ['The Still Meridian','Restore the clocks of Rosewatch.','Lady Maud','meridian']
];
const questIndex=id=>quests.findIndex(q=>q[3]===id);
const entriesById={
 meridian:meridianEntry,
 'quiet-stable':{place:'The stables',note:'Tova wants me to ride each of the three horses at '+settings.camp.name+' before I set out.',
  objectives:()=>horseNames.map((name,i)=>['Ride '+name,met.has(i)]),
  art:'<path d="M37 18 Q24 49 40 65 Q60 85 80 65 Q96 49 83 18 L72 21 Q84 52 68 60 Q60 65 52 60 Q36 52 48 21 Z M34 17 L49 21 M71 21 L86 17"/><path stroke-width="4" stroke-dasharray="1 9" d="M39 32 Q31 70 60 70 Q89 70 81 32"/><path d="M60 14 L63 25 L72 28 L63 31 L60 42 L57 31 L48 28 L57 25 Z"/>'},
 keepsake:{place:'Your tent',note:'Venn left a keepsake among my supplies. I’ll find the chest inside my tent, beneath the teal compass banner.',
  objectives:()=>[['Open your supply chest',done.has(questIndex('keepsake'))]],
  art:'<path d="M22 39 Q20 25 33 23 L84 15 Q98 15 98 31 L98 61 L44 74 L22 64 Z M22 39 L44 47 L98 36 M44 74 V47 Q44 29 28 26 M54 27 L56 70 M85 20 L86 64 M22 58 L44 67 L97 55 M64 41 L75 39 L75 51 L64 53Z"/><circle cx="69" cy="46" r="2"/>'},
 fireside:{place:settings.camp.name,note:'Orin, the warlock in purple, wanders between the tents and the fire. I should speak to him while he’s awake.',
  objectives:()=>[['Speak to Orin',done.has(questIndex('fireside'))]],
  art:'<path d="M29 70 L91 56 L95 62 L32 77 Z M30 56 L92 71 L88 77 L26 62 Z M47 56 Q27 48 44 26 Q43 39 52 35 Q65 21 55 9 Q78 19 72 39 L81 29 Q90 47 72 56 Q77 45 63 36 Q66 47 56 50 L51 43 Z M33 28 L30 22 M82 15 L86 10 M95 38 L99 35"/>'}
};
const journalEntries=quests.map(q=>entriesById[q[3]]);
function objective(index){
 return {meridian:meridianGoal(),'quiet-stable':'Ride the horses · '+met.size+' / '+horseNames.length,keepsake:'Open your chest',fireside:'Find Orin in purple'}[quests[index][3]];
}
function meal(){displayMessage('Bread, cheese and apples','You take a break for a bite to eat.')}
function talk(n){
 if(n.role==='camp'&&n.name==='Orin'&&finish(questIndex('fireside')))return;
 if(canTrade(n)){openShop(n);return}
 if(n.threat){displayMessage(n.name,'Stay behind me. Something is coming.',3);return}
 if(n.kin&&['meal','shelter','evening'].includes(n.task)){
  displayMessage(n.name+' · '+n.job,'My sibling '+n.kin+' and I share a home at '+n.house+'.',4);return
 }
 if(n.chat&&time<n.chatEnd&&n.chat.chat===n){displayMessage(n.name,'I was just catching up with '+n.chat.name+'.',3);return}
 if(n.line){displayMessage(n.name+' · '+n.job,n.line,4);return}
 displayMessage(n.name+'  ·  '+n.job,[
  '“That compass on your cloak? It points to the first star of winter.”',
  '“Look for the gold diamond. There’s always work on the board.”',
  '“Pearl likes apples. She’ll take them right out of your pocket.”',
  '“See that teal banner? Your bunk is just inside.”'
 ][n.kind-1],4)
}

function cameraLimit(p,ray,target,want){
 // Keep an elevated chase camera below the gate lintel as it passes through.
 for(const x of [60,140]){
  const t=(x-p.x)/(ray.x||1e-8);
  if(abs(p.x-x)<2.1||t>0&&t<want+2){
   if(abs(p.z+ray.z*clamp(t,0,want)-16)<3.5&&ray.y>0)
    want=min(want,max(.2,(sites[0].y+4.06-target.y)/ray.y));
  }
 }
 return realmCamera(keeps,p,ray,target,want);
}

 function openingShots(){
  const path=points=>new T.CatmullRomCurve3(points.map(p=>V(...p)));
  const shot=(name,seconds,fov,points,look,walkers)=>({name,seconds,fov,walkers,clearance:walkers?2.45:name==='Silverwater Lake'?2:16,path:path(points),look:path(look)});
  const {x,z}=campSpawn,h=elevation(x,z);
  return [
   shot('Northern Heights',4.6,55,
    [[-60,69,-359],[-44,68,-343],[-28,66,-326],[-12,54,-309],[5,46,-288]],
    [[-12,54,-310],[7,49,-287],[35,34,-246],[57,27,-216]]),
   shot('Whispering Woods',4.2,58,
    [[-300,26,-144],[-280,23,-141],[-259,21,-144],[-237,20,-154]],
    [[-266,12,-135],[-245,13,-144],[-213,10,-166]]),
   shot('Silverwater Lake',4.8,56,
    [[204,7,194],[211,2,171],[232,.7,145],[253,3.8,117],[264,9,92]],
    [[224,0,131],[255,1,104],[281,5,71],[276,5,49]]),
   shot('Highvale Meadows',4.4,53,
    [[16,32,234],[17,31,220],[20,27,206],[26,17,192]],
    [[34,13,181],[38,13,171],[42,14,170]]),
   shot('Alderwick',7.9,65,
    [[46,3.3,16],[59,2.7,16],[66,2.65,16.3],[76,3.15,18.9],[85,3.4,18],[94,2.85,16.9],[101,2.6,16.2],[109,3.45,14.7],[118,6.6,13.3]],
    [[62,2.65,16],[71,2.8,17.4],[83,3,18.3],[96,3,16],[102,2.85,15.2],[112,3.1,14.3],[126,5.1,13.8],[140,8,16]],[
    ['Ada',90,17.5,98,18],['Hale',102,15,94,15],
    ['Perrin',84,19.5,76,20],['Wren',110,16.9,104,17.2]
   ]),
   shot('',4.8,40,
    [[x-2.27,h+1.23,z-4.14],[x-1.08,h+1.37,z-2.96],[x-.36,h+1.64,z-1.68],[x+.035,h+1.72,z-1.04]],
    [[x,h+1.13,z],[x,h+1.4,z],[x,h+1.59,z],[x,h+1.635,z]])
  ];
 }

// Historical v1 slots used these exact array positions. Never regenerate from live content.
const legacyOrder={
 actors:(
  'luzia orin camp.bryn elowen neris jory anwen brother-ellis mira'+
  ' garrick sela oren dain edda tobin rhea ada hale'+
  ' perrin wren linn bran osric hugh lyra nell rosewatch.bryn'+
  ' lady-maud lord-aldren tamsin rolf beric edwin edith lord-perrin lady-sybil'+
  ' idris joss hollis edric kit mae mariel elin fern'+
  ' vera elsie ronan bess tomas mara silas elswyth merek'+
  ' hester piers nia rowe ansel fen tara alden vale'+
  ' bram lena giles nora alec maeve sian frostvein-skeleton frostbound-golem'+
  ' cinder-spider ivyfall-spider'
 ).split(' '),
 seats:(
  'camp.west camp.east camp.north chapel.west.front chapel.west.middle chapel.west.back chapel.east.front chapel.east.middle chapel.east.back'+
  ' market.west market.east north-court south-court'
 ).split(' '),
 doors:(
  'the-copper-hart the-forge westwatch the-wayfarer bellfounders-house church-of-the-dawn north-row candle-end alder-hall'+
  ' the-counting-house the-tannery lantern-house the-gilded-loom quill-court rose-cottage oak-cottage reed-end ivy-house'+
  ' spinners-end willow-lodge dyers-row old-byre pipers-rest the-malt-house mill-lane-bakery coopers-yard the-ropery'+
  ' aster-yard pear-tree-close sunfield-farm the-pine-marten pitch-house sawyers-shed cedar-lodge northwatch timber-hall'+
  ' the-fox-rose briar-house the-honey-oven weavers-cottage honeycomb-house glen-hall clover-dairy clover-dairy.barn orchard-farm'+
  ' orchard-farm.barn clay-kiln the-granary the-pear-tree reed-cottage the-copper-gull hunters-rest'
 ).split(' '),
 horses:(
  'rowan pearl flint'
 ).split(' '),
 caches:(
  'frostvein ember-hollow'
 ).split(' '),
 carts:(
  'bram lena giles nora alec maeve'
 ).split(' '),
 nodes:(
  'coffer.ivyfall coffer.highvale coffer.woods coffer.heights coffer.meadows coffer.lake coffer.falls coffer.river coffer.east'+
  ' coffer.west coffer.ridge patch.-355.-475 patch.-315.-475 patch.-275.-475 patch.-235.-475 patch.-195.-475 patch.-155.-475 patch.-115.-475'+
  ' patch.-35.-475 patch.5.-475 patch.45.-475 patch.85.-475 patch.125.-475 patch.165.-475 patch.205.-475 patch.285.-475 patch.325.-475'+
  ' patch.365.-475 patch.445.-475 bank.-1.-475 bank.1.-475 patch.-475.-435 patch.-435.-435 patch.-395.-435 patch.-355.-435 patch.-315.-435'+
  ' patch.-275.-435 patch.-235.-435 patch.-195.-435 patch.-155.-435 patch.-115.-435 patch.-75.-435 patch.-35.-435 patch.5.-435 patch.45.-435'+
  ' patch.85.-435 patch.125.-435 patch.165.-435 patch.205.-435 patch.245.-435 patch.325.-435 patch.405.-435 bank.1.-435 patch.-355.-395'+
  ' patch.-315.-395 patch.-275.-395 patch.-115.-395 patch.-75.-395 patch.-35.-395 patch.5.-395 patch.45.-395 patch.85.-395 patch.125.-395'+
  ' patch.165.-395 patch.205.-395 patch.405.-395 bank.-1.-395 bank.1.-395 patch.-475.-355 patch.-435.-355 patch.-395.-355 patch.-315.-355'+
  ' patch.-275.-355 patch.-235.-355 patch.-195.-355 patch.-155.-355 patch.-115.-355 patch.45.-355 patch.85.-355 patch.125.-355 patch.165.-355'+
  ' patch.205.-355 patch.245.-355 patch.285.-355 patch.325.-355 patch.365.-355 patch.405.-355 patch.445.-355 bank.-1.-355 bank.1.-355'+
  ' patch.-475.-315 patch.-435.-315 patch.-395.-315 patch.-355.-315 patch.-315.-315 patch.-275.-315 patch.-235.-315 patch.-195.-315 patch.-155.-315'+
  ' patch.-115.-315 patch.-75.-315 patch.5.-315 patch.85.-315 patch.125.-315 patch.165.-315 patch.205.-315 patch.245.-315 patch.285.-315'+
  ' patch.325.-315 patch.365.-315 bank.-1.-315 bank.1.-315 patch.-475.-275 patch.-435.-275 patch.-395.-275 patch.-355.-275 patch.-315.-275'+
  ' patch.-275.-275 patch.-235.-275 patch.-195.-275 patch.-155.-275 patch.-115.-275 patch.-75.-275 patch.-35.-275 patch.5.-275 patch.45.-275'+
  ' patch.85.-275 patch.125.-275 patch.165.-275 patch.205.-275 patch.245.-275 patch.285.-275 patch.325.-275 patch.365.-275 patch.405.-275'+
  ' patch.445.-275 patch.-475.-235 patch.-435.-235 patch.-395.-235 patch.-355.-235 patch.-315.-235 patch.-275.-235 patch.-235.-235 patch.-195.-235'+
  ' patch.-155.-235 patch.-115.-235 patch.-75.-235 patch.-35.-235 patch.5.-235 patch.45.-235 patch.85.-235 patch.125.-235 patch.165.-235'+
  ' patch.205.-235 patch.245.-235 patch.285.-235 patch.325.-235 patch.365.-235 patch.405.-235 patch.445.-235 bank.-1.-235 bank.1.-235'+
  ' patch.-475.-195 patch.-435.-195 patch.-395.-195 patch.-355.-195 patch.-315.-195 patch.-275.-195 patch.-235.-195 patch.-195.-195 patch.-155.-195'+
  ' patch.-115.-195 patch.-75.-195 patch.-35.-195 patch.5.-195 patch.45.-195 patch.85.-195 patch.125.-195 patch.165.-195 patch.205.-195'+
  ' patch.245.-195 patch.285.-195 patch.325.-195 patch.365.-195 patch.405.-195 patch.445.-195 bank.-1.-195 bank.1.-195 patch.-475.-155'+
  ' patch.-435.-155 patch.-395.-155 patch.-355.-155 patch.-315.-155 patch.-275.-155 patch.-235.-155 patch.-195.-155 patch.-155.-155 patch.-115.-155'+
  ' patch.-75.-155 patch.-35.-155 patch.5.-155 patch.45.-155 patch.85.-155 patch.125.-155 patch.165.-155 patch.205.-155 patch.245.-155'+
  ' patch.285.-155 patch.325.-155 patch.365.-155 patch.405.-155 patch.445.-155 bank.-1.-155 bank.1.-155 patch.-475.-115 patch.-435.-115'+
  ' patch.-395.-115 patch.-355.-115 patch.-315.-115 patch.-275.-115 patch.-235.-115 patch.-195.-115 patch.-155.-115 patch.-75.-115 patch.-35.-115'+
  ' patch.5.-115 patch.45.-115 patch.85.-115 patch.125.-115 patch.165.-115 patch.205.-115 patch.245.-115 patch.285.-115 patch.325.-115'+
  ' patch.365.-115 patch.405.-115 patch.445.-115 bank.-1.-115 bank.1.-115 patch.-475.-75 patch.-435.-75 patch.-395.-75 patch.-355.-75'+
  ' patch.-315.-75 patch.-275.-75 patch.-235.-75 patch.-195.-75 patch.-155.-75 patch.-115.-75 patch.-75.-75 patch.-35.-75 patch.5.-75'+
  ' patch.45.-75 patch.85.-75 patch.125.-75 patch.165.-75 patch.205.-75 patch.245.-75 patch.285.-75 patch.325.-75 patch.365.-75'+
  ' patch.405.-75 patch.445.-75 bank.-1.-75 bank.1.-75 patch.-475.-35 patch.-435.-35 patch.-395.-35 patch.-355.-35 patch.-275.-35'+
  ' patch.-235.-35 patch.-195.-35 patch.-155.-35 patch.-115.-35 patch.-75.-35 patch.-35.-35 patch.5.-35 patch.45.-35 patch.85.-35'+
  ' patch.125.-35 patch.165.-35 patch.205.-35 patch.245.-35 patch.285.-35 patch.325.-35 patch.365.-35 patch.405.-35 patch.445.-35'+
  ' bank.-1.-35 bank.1.-35 patch.-475.5 patch.-435.5 patch.-395.5 patch.-355.5 patch.-315.5 patch.-275.5 patch.-235.5'+
  ' patch.-195.5 patch.-155.5 patch.-115.5 patch.-75.5 patch.-35.5 patch.5.5 patch.45.5 patch.165.5 patch.205.5'+
  ' patch.245.5 patch.285.5 patch.325.5 patch.365.5 patch.405.5 patch.445.5 bank.-1.5 bank.1.5 patch.-475.45'+
  ' patch.-435.45 patch.-395.45 patch.-355.45 patch.-315.45 patch.-275.45 patch.-235.45 patch.-195.45 patch.-155.45 patch.-115.45'+
  ' patch.-75.45 patch.-35.45 patch.5.45 patch.45.45 patch.125.45 patch.165.45 patch.205.45 patch.245.45 patch.325.45'+
  ' patch.365.45 patch.405.45 patch.445.45 bank.1.45 patch.-475.85 patch.-435.85 patch.-395.85 patch.-355.85 patch.-315.85'+
  ' patch.-275.85 patch.-235.85 patch.-195.85 patch.-155.85 patch.-115.85 patch.-75.85 patch.-35.85 patch.5.85 patch.45.85'+
  ' patch.85.85 patch.125.85 patch.165.85 patch.245.85 patch.285.85 patch.325.85 patch.365.85 patch.405.85 patch.445.85'+
  ' patch.-475.125 patch.-435.125 patch.-395.125 patch.-355.125 patch.-315.125 patch.-275.125 patch.-235.125 patch.-195.125 patch.-155.125'+
  ' patch.-115.125 patch.-75.125 patch.-35.125 patch.5.125 patch.45.125 patch.85.125 patch.125.125 patch.325.125 patch.365.125'+
  ' patch.405.125 patch.445.125 patch.-475.165 patch.-435.165 patch.-395.165 patch.-355.165 patch.-315.165 patch.-275.165 patch.-235.165'+
  ' patch.-155.165 patch.-115.165 patch.-75.165 patch.-35.165 patch.5.165 patch.45.165 patch.85.165 patch.125.165 patch.325.165'+
  ' patch.365.165 patch.405.165 patch.445.165 patch.-475.205 patch.-435.205 patch.-395.205 patch.-355.205 patch.-315.205 patch.-275.205'+
  ' patch.-235.205 patch.-195.205 patch.-155.205 patch.-115.205 patch.-75.205 patch.-35.205 patch.5.205 patch.45.205 patch.85.205'+
  ' patch.125.205 patch.165.205 patch.285.205 patch.325.205 patch.365.205 patch.405.205 patch.445.205 patch.-475.245 patch.-435.245'+
  ' patch.-395.245 patch.-355.245 patch.-315.245 patch.-235.245 patch.-195.245 patch.-155.245 patch.-115.245 patch.-75.245 patch.-35.245'+
  ' patch.5.245 patch.45.245 patch.85.245 patch.125.245 patch.165.245 patch.205.245 patch.245.245 patch.285.245 patch.325.245'+
  ' patch.365.245 patch.405.245 patch.445.245 bank.-1.245 bank.1.245 patch.-475.285 patch.-435.285 patch.-395.285 patch.-355.285'+
  ' patch.-315.285 patch.-275.285 patch.-235.285 patch.-195.285 patch.-155.285 patch.-115.285 patch.-75.285 patch.-35.285 patch.5.285'+
  ' patch.45.285 patch.85.285 patch.125.285 patch.165.285 patch.205.285 patch.245.285 patch.285.285 patch.325.285 patch.365.285'+
  ' patch.405.285 patch.445.285 bank.-1.285 bank.1.285 patch.-475.325 patch.-435.325 patch.-395.325 patch.-355.325 patch.-315.325'+
  ' patch.-275.325 patch.-235.325 patch.-195.325 patch.-155.325 patch.-115.325 patch.-75.325 patch.-35.325 patch.5.325 patch.45.325'+
  ' patch.85.325 patch.125.325 patch.165.325 patch.205.325 patch.245.325 patch.285.325 patch.325.325 patch.365.325 patch.405.325'+
  ' patch.445.325 bank.-1.325 bank.1.325 patch.-475.365 patch.-435.365 patch.-395.365 patch.-355.365 patch.-315.365 patch.-275.365'+
  ' patch.-235.365 patch.-195.365 patch.-155.365 patch.-115.365 patch.-75.365 patch.-35.365 patch.5.365 patch.45.365 patch.85.365'+
  ' patch.125.365 patch.165.365 patch.205.365 patch.245.365 patch.285.365 patch.325.365 patch.365.365 patch.405.365 patch.445.365'+
  ' bank.1.365 patch.-475.405 patch.-435.405 patch.-395.405 patch.-355.405 patch.-315.405 patch.-275.405 patch.-235.405 patch.-195.405'+
  ' patch.-155.405 patch.-115.405 patch.-75.405 patch.-35.405 patch.5.405 patch.45.405 patch.85.405 patch.125.405 patch.165.405'+
  ' patch.205.405 patch.245.405 patch.285.405 patch.325.405 patch.365.405 patch.405.405 patch.445.405 bank.-1.405 bank.1.405'+
  ' patch.-475.445 patch.-435.445 patch.-395.445 patch.-355.445 patch.-315.445 patch.-275.445 patch.-235.445 patch.-195.445 patch.-155.445'+
  ' patch.-115.445 patch.-75.445 patch.-35.445 patch.5.445 patch.45.445 patch.85.445 patch.125.445 patch.165.445 patch.205.445'+
  ' patch.245.445 patch.285.445 patch.325.445 patch.365.445 patch.405.445 patch.445.445 bank.-1.445 bank.1.445 frostvein.entry.-1'+
  ' frostvein.deep.-1 frostvein.crystal.-1 frostvein.entry.1 frostvein.deep.1 frostvein.crystal.1 ember-hollow.entry.-1 ember-hollow.deep.-1 ember-hollow.crystal.-1 ember-hollow.entry.1'+
  ' ember-hollow.deep.1 ember-hollow.crystal.1'
 ).split(' '),
 wildlife:(
  'stag doe warren den field wild.-465.-465 wild.-405.-465 wild.-345.-465 wild.-285.-465'+
  ' wild.-225.-465 wild.-165.-465 wild.-105.-465 wild.-45.-465 wild.15.-465 wild.75.-465 wild.135.-465 wild.195.-465 wild.255.-465'+
  ' wild.315.-465 wild.375.-465 wild.435.-465 wild.-465.-405 wild.-405.-405 wild.-345.-405 wild.-285.-405 wild.-225.-405 wild.-165.-405'+
  ' wild.-105.-405 wild.-45.-405 wild.15.-405 wild.75.-405 wild.135.-405 wild.195.-405 wild.255.-405 wild.315.-405 wild.375.-405'+
  ' wild.435.-405 wild.-465.-345 wild.-405.-345 wild.-345.-345 wild.-285.-345 wild.-225.-345 wild.-165.-345 wild.-105.-345 wild.-45.-345'+
  ' wild.15.-345 wild.75.-345 wild.135.-345 wild.255.-345 wild.315.-345 wild.375.-345 wild.435.-345 wild.-465.-285 wild.-405.-285'+
  ' wild.-345.-285 wild.-285.-285 wild.-225.-285 wild.-165.-285 wild.-45.-285 wild.15.-285 wild.75.-285 wild.135.-285 wild.195.-285'+
  ' wild.255.-285 wild.315.-285 wild.375.-285 wild.435.-285 wild.-465.-225 wild.-405.-225 wild.-345.-225 wild.-285.-225 wild.-225.-225'+
  ' wild.-165.-225 wild.-105.-225 wild.15.-225 wild.75.-225 wild.135.-225 wild.255.-225 wild.315.-225 wild.375.-225 wild.435.-225'+
  ' wild.-465.-165 wild.-405.-165 wild.-345.-165 wild.-285.-165 wild.-225.-165 wild.-165.-165 wild.-105.-165 wild.-45.-165 wild.15.-165'+
  ' wild.75.-165 wild.135.-165 wild.195.-165 wild.315.-165 wild.375.-165 wild.435.-165 wild.-465.-105 wild.-405.-105 wild.-345.-105'+
  ' wild.-285.-105 wild.-165.-105 wild.-105.-105 wild.15.-105 wild.75.-105 wild.195.-105 wild.255.-105 wild.315.-105 wild.375.-105'+
  ' wild.435.-105 wild.-465.-45 wild.-405.-45 wild.-285.-45 wild.-225.-45 wild.-165.-45 wild.-105.-45 wild.-45.-45 wild.15.-45'+
  ' wild.195.-45 wild.255.-45 wild.315.-45 wild.375.-45 wild.435.-45 wild.-465.15 wild.-405.15 wild.-345.15 wild.-285.15'+
  ' wild.-225.15 wild.-165.15 wild.-105.15 wild.-45.15 wild.15.15 wild.315.15 wild.375.15 wild.435.15 wild.-465.75'+
  ' wild.-405.75 wild.-345.75 wild.-285.75 wild.-225.75 wild.-165.75 wild.-105.75 wild.-45.75 wild.15.75 wild.315.75'+
  ' wild.375.75 wild.435.75 wild.-465.135 wild.-405.135 wild.-345.135 wild.-285.135 wild.-225.135 wild.-45.135 wild.15.135'+
  ' wild.75.135 wild.375.135 wild.435.135 wild.-465.195 wild.-405.195 wild.-345.195 wild.-285.195 wild.-225.195 wild.-165.195'+
  ' wild.-105.195 wild.-45.195 wild.15.195 wild.75.195 wild.135.195 wild.315.195 wild.375.195 wild.435.195 wild.-465.255'+
  ' wild.-405.255 wild.-345.255 wild.-225.255 wild.-165.255 wild.-105.255 wild.-45.255 wild.15.255 wild.75.255 wild.135.255'+
  ' wild.195.255 wild.255.255 wild.315.255 wild.375.255 wild.435.255 wild.-465.315 wild.-405.315 wild.-345.315 wild.-285.315'+
  ' wild.-225.315 wild.-165.315 wild.-105.315 wild.-45.315 wild.15.315 wild.75.315 wild.195.315 wild.255.315 wild.315.315'+
  ' wild.375.315 wild.435.315 wild.-465.375 wild.-405.375 wild.-345.375 wild.-285.375 wild.-225.375 wild.-165.375 wild.-105.375'+
  ' wild.-45.375 wild.15.375 wild.75.375 wild.195.375 wild.255.375 wild.315.375 wild.375.375 wild.435.375 wild.-465.435'+
  ' wild.-405.435 wild.-345.435 wild.-285.435 wild.-225.435 wild.-165.435 wild.-105.435 wild.-45.435 wild.15.435 wild.75.435'+
  ' wild.135.435 wild.195.435 wild.255.435 wild.315.435 wild.375.435 wild.435.435'
 ).split(' '),
 quests:(
  'quiet-stable keepsake fireside'
 ).split(' '),
 names:["Luzia", "Orin", "Bryn", "Elowen", "Neris", "Jory", "Anwen", "Brother Ellis", "Mira", "Garrick", "Sela", "Oren", "Dain", "Edda", "Tobin", "Rhea", "Ada", "Hale", "Perrin", "Wren", "Linn", "Bran", "Osric", "Hugh", "Lyra", "Nell", "Bryn", "Lady Maud", "Lord Aldren", "Tamsin", "Rolf", "Beric", "Edwin", "Edith", "Lord Perrin", "Lady Sybil", "Idris", "Joss", "Hollis", "Edric", "Kit", "Mae", "Mariel", "Elin", "Fern", "Vera", "Elsie", "Ronan", "Bess", "Tomas", "Mara", "Silas", "Elswyth", "Merek", "Hester", "Piers", "Nia", "Rowe", "Ansel", "Fen", "Tara", "Alden", "Vale", "Bram", "Lena", "Giles", "Nora", "Alec", "Maeve", "Sian", "Frostvein Skeleton", "Frostbound Golem", "Cinder Spider", "Ivyfall Spider"],
 places:{"Highvale Camp": "camp", "Alderwick City": "alderwick-city", "Sunfield Farm": "sunfield-farm", "Ivyfall Ruins": "ivyfall-ruins", "Frostvein": "frostvein", "Ember Hollow": "ember-hollow", "Rosewatch Castle": "rosewatch-castle", "Pineford": "pineford", "Briar Glen": "briar-glen", "Clover Dairy": "clover-dairy", "Orchard Farm": "orchard-farm", "Reedhaven": "reedhaven", "Broken Axle": "broken-axle", "Cold Embers": "cold-embers", "Splitwatch": "splitwatch", "Pineford Graves": "pineford-graves", "Hunter’s Rest": "hunters-rest", "The Last Cast": "the-last-cast", "Field of Shields": "field-of-shields", "Veiled Shrine": "veiled-shrine", "Northern Heights": "northern-heights", "Whispering Woods": "whispering-woods", "Highvale Meadows": "highvale-meadows", "Silverwater Lake": "silverwater-lake", "Silverwater River": "silverwater-river", "Rime Vault": "rime-vault", "Miner’s Refuge": "miners-refuge", "Frozen Gallery": "frozen-gallery", "Cinder Vault": "cinder-vault", "Ash Gallery": "ash-gallery"},
};

// Edit the label on the left when renaming an existing character or building.
// Keep the ID on the right. Reused names must be qualified by their site.
const actorIds={
 "Luzia":'luzia',"Orin":'orin',"Elowen":'elowen',"Neris":'neris',
 "Jory":'jory',"Anwen":'anwen',"Brother Ellis":'brother-ellis',"Mira":'mira',
 "Garrick":'garrick',"Sela":'sela',"Oren":'oren',"Dain":'dain',
 "Edda":'edda',"Tobin":'tobin',"Rhea":'rhea',"Ada":'ada',
 "Hale":'hale',"Perrin":'perrin',"Wren":'wren',"Linn":'linn',
 "Bran":'bran',"Osric":'osric',"Hugh":'hugh',"Lyra":'lyra',
 "Nell":'nell',"Lady Maud":'lady-maud',"Lord Aldren":'lord-aldren',"Tamsin":'tamsin',
 "Rolf":'rolf',"Beric":'beric',"Edwin":'edwin',"Edith":'edith',
 "Lord Perrin":'lord-perrin',"Lady Sybil":'lady-sybil',"Idris":'idris',"Joss":'joss',
 "Hollis":'hollis',"Edric":'edric',"Kit":'kit',"Mae":'mae',
 "Mariel":'mariel',"Elin":'elin',"Fern":'fern',"Vera":'vera',
 "Elsie":'elsie',"Ronan":'ronan',"Bess":'bess',"Tomas":'tomas',
 "Mara":'mara',"Silas":'silas',"Elswyth":'elswyth',"Merek":'merek',
 "Hester":'hester',"Piers":'piers',"Nia":'nia',"Rowe":'rowe',
 "Ansel":'ansel',"Fen":'fen',"Tara":'tara',"Alden":'alden',
 "Vale":'vale',"Bram":'bram',"Lena":'lena',"Giles":'giles',
 "Nora":'nora',"Alec":'alec',"Maeve":'maeve',"Sian":'sian',
 "Frostvein Skeleton":'frostvein-skeleton',"Frostbound Golem":'frostbound-golem',"Cinder Spider":'cinder-spider',"Ivyfall Spider":'ivyfall-spider',
};
const buildingIds={
 "The Copper Hart":'the-copper-hart',"The Forge":'the-forge',"Westwatch":'westwatch',"The Wayfarer":'the-wayfarer',
 "Bellfounder’s House":'bellfounders-house',"Church of the Dawn":'church-of-the-dawn',"North Row":'north-row',"Candle End":'candle-end',
 "Alder Hall":'alder-hall',"The Counting House":'the-counting-house',"The Tannery":'the-tannery',"Lantern House":'lantern-house',
 "The Gilded Loom":'the-gilded-loom',"Quill Court":'quill-court',"Rose Cottage":'rose-cottage',"Oak Cottage":'oak-cottage',
 "Reed End":'reed-end',"Ivy House":'ivy-house',"Spinner’s End":'spinners-end',"Willow Lodge":'willow-lodge',
 "Dyer’s Row":'dyers-row',"Old Byre":'old-byre',"Piper’s Rest":'pipers-rest',"The Malt House":'the-malt-house',
 "Mill Lane Bakery":'mill-lane-bakery',"Cooper’s Yard":'coopers-yard',"The Ropery":'the-ropery',"Aster Yard":'aster-yard',
 "Pear Tree Close":'pear-tree-close',"Sunfield Farm":'sunfield-farm',"The Pine Marten":'the-pine-marten',"Pitch House":'pitch-house',
 "Sawyer’s Shed":'sawyers-shed',"Cedar Lodge":'cedar-lodge',"Northwatch":'northwatch',"Timber Hall":'timber-hall',
 "The Fox & Rose":'the-fox-rose',"Briar House":'briar-house',"The Honey Oven":'the-honey-oven',"Weaver’s Cottage":'weavers-cottage',
 "Honeycomb House":'honeycomb-house',"Glen Hall":'glen-hall',"Clover Dairy":'clover-dairy',"Orchard Farm":'orchard-farm',
 "Clay & Kiln":'clay-kiln',"The Granary":'the-granary',"The Pear Tree":'the-pear-tree',"Reed Cottage":'reed-cottage',
 "The Copper Gull":'the-copper-gull',"Hunter’s Rest":'hunters-rest',
};
const regionIds={
 "Northern Heights":'northern-heights',"Whispering Woods":'whispering-woods',"Highvale Meadows":'highvale-meadows',"Silverwater Lake":'silverwater-lake',
 "Silverwater River":'silverwater-river',"Rime Vault":'rime-vault',"Miner’s Refuge":'miners-refuge',"Frozen Gallery":'frozen-gallery',
 "Cinder Vault":'cinder-vault',"Ash Gallery":'ash-gallery',
};
const persistence={
 legacyOrder,
 upgradeLegacy(s){
  // The hunter's cabin appended one door to the original 51.
  if(Array.isArray(s.doors)&&s.doors.length===51)s.doors.push([false,0]);
 },
 building(site,name){
  return name==='Hay Barn'?site.saveId+'.barn':buildingIds[name];
 },
 actor(n){
  if(n.name==='Bryn')return n.area===crown?'rosewatch.bryn':'camp.bryn';
  return actorIds[n.name];
 },
 places(){
  const labels=new Map([[settings.camp.name,'camp']]);
  for(const s of [...sites,...landmarks])labels.set(s.name,s.saveId);
  for(const [name,id] of Object.entries(regionIds))labels.set(name,id);
  return labels;
 }
};

// Highvale's local crafts. Draw the heraldry once, then cut the cloth to fit the
// existing lots. Coordinates are local to the same sites as the walking routes.
function dressHighvale(){
 const sides=[-1,1],wine=0x862b35,sea=0x196068,honey=0xd59639,cream=0xffe6af,
  bark=tim(0x653d28),heart=tim(0x9b6239),cord=0xc39c5d,slate=0x384051;
 const device={
  hart:['#733124','M-12 11L-28 1L-14 3L-9 -4L-30 -17L-34 -36L-25 -26L-25 -46L-20 -17L-14 -14L-12 -32L-5 -7L0 -4L5 -7L12 -32L14 -14L20 -17L25 -46L25 -26L34 -36L30 -17L9 -4L14 3L28 1L12 11L5 35H-5Z'],
  smith:['#223e59','M-36 -14H-20V-20H37Q36 -1 9 2L8 16L26 21V27H-25V21L-10 14L-12 2Q-30 4 -36 -14M-23 -37L-7 -30L-11 -22L-27 -29Z'],
  loom:['#186065','M-8 -37H8V-30H-8ZM-12 -28H12Q5 -15 12 1H-12Q-5 -15 -12 -28M-14 3H14V9H-14ZM-3 10H3V36H-3ZM-28 -21Q-17 1 -28 28Q-36 1 -28 -21M28 -21Q17 1 28 28Q36 1 28 -21'],
  fir:['#174942','M0 -41L19 -14H11L26 4H15L33 24H4V37H-4V24H-33L-15 4H-26L-11 -14H-19Z'],
  gull:['#2c6275','M-40 -24Q-17 -25 0 -7Q19 -25 40 -24Q12 -14 0 7Q-12 -14 -40 -24M-34 18Q-19 8 -4 17T30 15Q16 32 -1 24Q-18 17 -34 26Z'],
  grain:['#9b4626','M-1 35V-10Q-13 -21 0 -38Q13 -21 1 -10V35ZM-3 -8Q-21 -10 -21 -25Q-4 -21 -3 -8M3 -8Q21 -10 21 -25Q4 -21 3 -8M-3 8Q-26 6 -26 -12Q-5 -6 -3 8M3 8Q26 6 26 -12Q5 -6 3 8M-3 25Q-28 25 -31 5Q-4 9 -3 25M3 25Q28 25 31 5Q4 9 3 25'],
  apple:['#35633d','M0 -11Q27 -25 28 1Q25 37 0 31Q-25 37 -28 1Q-26 -24 -2 -12L-9 -33L-3 -35ZM3 -15Q4 -34 27 -32Q22 -14 3 -15'],
  bees:['#633952','M-7 -10L-15 -28L-4 -17H4L15 -28L7 -10ZM-12 -8Q-31 -31 -35 -10Q-35 6 -12 1ZM12 -8Q31 -31 35 -10Q35 6 12 1ZM-9 -7H9V-1H-9ZM-10 4H10V10H-10ZM-8 15H8L0 29Z'],
  roses:['#8e2b3c',5],dawn:['#1b435c',12],clover:['#384e29',4],camp:['#0e454f',8],
  bow:['#43603d','M-36 -1Q0 -47 36 -1H2V25L7 35L0 31L-7 35L-2 25V-1ZM0 -37L7 -23H-7Z'],
  moon:['#4c3467','M16 -29A34 34 0 1 0 16 29A30 30 0 0 1 16 -29M13 -14L17 -3L30 0L17 4L13 16L9 4L-1 0L9 -3Z'],
  shield:['#852f2d','M-26 -24L0 -33L26 -24V3Q24 24 0 36Q-24 24 -26 3ZM-3 -23V-11H-17V-4H-3V21H3V-4H17V-11H3V-23Z'],
  key:['#7c4321','M-25 -18A15 15 0 1 1 5 -18Q4 -6 -5 -4L14 24L22 19L27 26L12 35L-11 -3Q-23 -5 -25 -18M-17 -18A7 7 0 1 0 -3 -18A7 7 0 1 0 -17 -18']
 };
 const ids=Object.keys(device);
 const brocade=new T.MeshLambertMaterial({side:T.DoubleSide,map:texture(1024,1024,c=>{
  for(const [i,[base,mark]] of Object.values(device).entries()){
   c.save();c.translate(i%4*256+128,floor(i/4)*256+128);
   c.fillStyle=base;c.fillRect(-128,-128,256,256);
   c.lineWidth=3;c.strokeStyle='#e2ae58';c.strokeRect(-119,-119,238,238);
   c.lineWidth=1;c.strokeRect(-112,-112,224,224);
   for(let j=0;j<4;j++){
    c.rotate(PI/2);c.fillStyle='#be8044';
    for(let n=-4;n<=4;n++){
     c.save();c.translate(n*23,-99);c.rotate(PI/4);
     c.fillRect(-4,-4,8,8);c.restore();
    }
   }
   c.scale(2,2);
   for(const r of [41,44]){
    c.beginPath();c.arc(0,0,r,0,TAU);c.stroke();
   }
   c.fillStyle='#ffe29a';
   if(typeof mark==='number'){
    for(let j=0;j<mark;j++){
     c.rotate(TAU/mark);c.fillStyle=j%2?'#f0a844':'#ffe6a4';
     if(mark>5)c.fill(new Path2D('M0 -40L7 -12L0 -4L-7 -12Z'));
     else{c.beginPath();c.ellipse(0,-22,14,15,0,0,TAU);c.fill()}
    }
    for(const [color,r] of [[base,14],['#efa337',11],['#ffefb9',6]]){
     c.fillStyle=color;c.beginPath();c.arc(0,0,r,0,TAU);c.fill();
    }
   }else c.fill(new Path2D(mark),'evenodd');
   c.restore();
  }
  for(let i=0;i<1024;i+=3){
   c.fillStyle='#05092722';c.fillRect(0,i,1024,1);
   c.fillStyle='#fff4c812';c.fillRect(i,0,1,1024);
  }
 },false)});
 function icon(g,id,x,y,z,w,h=w){
  const i=ids.indexOf(id);
  const a=surface(g,brocade,1,1,(u,v)=>[x+w*(u-.5),y+h*(.5-v),z],false,
   (u,v)=>[(i%4+.012+.976*u)/4,1-(floor(i/4)+.012+.976*v)/4]);
  return a;
 }
 // Smaller work is packed in separate street sections. Invisible roots use
 // the parent site's existing far silhouette and skip all moving details.
 const sections=[];
 function section(parent,name,x=0,z=0,a=0,range=60){
  const root=group(parent,x,0,z,a),g=group(root);
  root.name='Highvale / '+name;
  sections.push({root,g,range,at:root.getWorldPosition(V()),motions:[]});
  return g;
 }
 function motion(fn){sections.at(-1).motions.push(fn)}
 function dynamic(){return group(sections.at(-1).root)}
 function disk(g,c,x,y,z,r,h=.04,n=12){
  rod(g,c,x,y,z,r,h,r,n).rotation.x=PI/2;
 }
 function link(g,c,x,y,z,r,t=.025){
  return mesh(g,new T.TorusGeometry(r,t,4,14),c,x,y,z);
 }
 function wire(g,c,a,b,r=.017){return beam(g,c,a,b,r,r,5)}
 function line(g,c,points,r=.014){
  for(let i=1;i<points.length;i++)wire(g,c,points[i-1],points[i],r);
 }
 const petals=new T.IcosahedronGeometry(1,0);
 function flower(g,x,y,z,r,col){
  for(let i=0;i<5;i++){
   const angle=i*TAU/5;
   ball(g,col,x+r*.57*sin(angle),y+r*.57*cos(angle),z,r*.56,r*.56,r*.44,petals);
  }
  ball(g,honey,x,y,z+r*.4,r*.38,r*.38,r*.3,petals);
 }
 function garden(g,x,y,z,w,clr=0xbd3941){
  const b=group(g,x,y,z);
  for(let i=0;i<=w*5;i++){
   const u=i*.2-w/2,h=.11+.09*cos(i*3);
   ball(b,i%3?0x405829:0x70863c,u,h,0,.24,.21,.23,petals);
   if(i%2===0)flower(b,u,h+.13,.19,.139,i%6?clr:cream);
   if(i%5===1)for(let j=0;j<3;j++)
    ball(b,j%2?0x597533:0x435f30,u+.07*cos(j*4),-.14*j,.18,.1,.18,.08,petals).rotation.z=.39*cos(j*4);
  }
 }
 // Lamps share the glass material of the entire string. The little brass
 // cages and links hang straight even where the rope climbs sharply.
 function festoon(g,start,end,dip,count,colors){
  const at=t=>start.map((v,i)=>mix(v,end[i],t)-(i===1?dip*4*t*(1-t):0));
  line(g,walnut,Array.from({length:19},(_,i)=>at(i/18)),.024);
  const globes=group(g);
  for(let i=0;i<count;i++){
   const t=(i+.5)/count,[x,y,z]=at(t),l=group(g,x,y,z),k=colors[i%colors.length];
   lampSpill(globes,.95,3.6,V(x,y-.31,z));
   wire(l,iron,[0,0,0],[0,-.16,0],.014);
   rod(l,brass,0,-.18,0,.17,.1,.065,6);
   rod(l,iron,0,-.448,0,.064,.1,.165,6);
   rod(globes,k,x,y-.31,z,.139,.23,.145,6);
   for(let j=0;j<3;j++)box(l,iron,.144*sin(j*TAU/3),-.31,.144*cos(j*TAU/3),.015,.24,.015);
   ball(l,gold,0,-.52,0,.036,.055,.036,rough);
  }
  pack(globes,false);
  const lampGlass=globes.children[0].material=new T.MeshBasicMaterial({vertexColors:true});
  motion(t=>{
   const flicker=.14*cos(2*t+dip);
   lampGlass.color.setScalar(1.09+flicker+.72*(1-climate.day));
  });
 }
 function silk(g,x,y,z,id,w,h){
  const b=group(g,x,y,z),color=parseInt(device[id][0].slice(1),16);
  box(b,heart,0,.04,0,w+.28,.08,.08);
  const drop=(h-w)*.5;
  box(b,cloth(color),0,-h/2,0,w,h,.03);
  icon(b,id,0,-h/2,.024,w*.96);
  for(const k of sides){
   box(b,gold,k*w*.45,-h/2,.022,.025,h,.015);
   ball(b,gold,k*(w/2+.14),.04,0,.065,.065,.065,rough);
  }
  for(const v of [.085,h-.085])box(b,cord,0,-v,.022,w,.033,.016);
  for(let j=-1;j<=1;j++){
   const u=w*j*.32;
   box(b,cord,u,-drop*.54,.024,.094,.094,.02).rotation.z=.785;
   rod(b,honey,u,-h-.083,0,.052,.17,.01,5);
  }
 }
 function crest(g,id,x,y,z,r){
  const b=group(g,x,y,z);
  disk(b,walnut,0,0,0,r,.12,16);link(b,brass,0,0,.07,r*.94,.034);
  const i=ids.indexOf(id),p=new T.CircleGeometry(r*.88,24),uv=p.attributes.uv;
  for(let j=0;j<uv.count;j++)uv.setXY(j,(i%4+.15+.7*uv.getX(j))/4,(3-floor(i/4)+.15+.7*uv.getY(j))/4);
  mesh(b,p,brocade,0,0,.073,false);
 }
 function tileCap(g,x,y,z,width,slope,color){
  for(const k of sides){
   const b=group(g,x,y,z);b.rotation.x=k*.49;
   box(b,color,0,0,k*slope/2,width,.13,slope);
   box(b,bark,0,-.098,k*(slope-.04),width+.08,.14,.14);
   for(let j=-3;j<=3;j++)box(b,heart,j*(width-.22)/6,.062,k*slope*.5,.07,.07,slope);
  }
  box(g,brass,x,y+.056,z,width+.18,.135,.16);
 }

 function campCraft(){
  const g=section(campRoot,'Expedition'),tent=group(g,-7.35,0,-5.98,.668);
  const amber=[0xffbf55,0xffcf6e,0xff8a35];
  // Front ridge to front ridge. Preserve the mountain view above the fire.
  festoon(g,[-5.39,5.25,-3.5],[5.06,4.55,-9.41],1.22,8,amber);
  festoon(g,[-9.57,4.6,2.26],[-5.39,5.25,-3.5],.98,5,amber);
  festoon(g,[11.97,4.55,-4.27],[9.22,4.6,2.7],.97,5,amber);
  for(const k of sides){
   // Gilt sun rays on the sea-green gable. The scallops follow each flap.
   const wing=group(tent,0,2.69,3.35);
   for(let i=0;i<5;i++){
    const x=.53+i*.48,h=1.48-.24*i;
    line(wing,cord,[[k*x,.14,0],[k*(x+.205),h*.76,0],[k*(x+.41),.14,0]],.02);
    box(wing,gold,k*(x+.205),h*.34,.006,.109,.109,.04).rotation.z=PI/4;
   }
   for(let j=0;j<5;j++){
    const x=k*(1.59+.42*j);
    surface(wing,cloth(j%2?teal:0x15404a),8,2,(u,v)=>[x+(u-.5)*.42,-v*(.18+.115*sin(PI*u)),.03+.048*v]);
    rod(wing,gold,x,-.325,.091,.045,.089,.009,5);
   }
   for(let i=0;i<6;i++)box(wing,brass,k*3.47,-.42-i*.4,.031,.105,.105,.035).rotation.z=.785;
   silk(tent,2.72*k,2.14,3.34,k>0?'camp':'dawn',.72,1.56);
  }
  // An ink chart, rolled on oak battens. Follow the actual river and roads.
  const chart=texture(512,512,c=>{
   c.fillStyle='#edcd91';c.fillRect(0,0,512,512);
   c.translate(256,256);c.scale(.48,.48);
   c.strokeStyle='#724625';c.lineWidth=4;c.strokeRect(-510,-510,1020,1020);
   c.strokeRect(-499,-499,998,998);
   for(let i=0;i<180;i++){
    const x=385*sin(i*52),z=i*5-455;
    c.fillStyle=i<32?'#b18c60':'#8c8749';
    if(i>31&&forestCover(x,z)<.47)continue;
    const r=i<32?48:13;
    c.beginPath();c.moveTo(x-r,z);c.lineTo(x,z-r*1.6);c.lineTo(x+r,z);c.fill();
   }
   c.lineWidth=16;c.strokeStyle='#388289';c.fillStyle=c.strokeStyle;
   c.beginPath();for(let z=-495;z<=495;z+=9)c.lineTo(riverX(z),z);c.stroke();
   c.beginPath();c.ellipse(233,155,94,83,0,0,TAU);c.fill();
   c.lineWidth=4;c.strokeStyle='#8c4c2b';c.setLineDash([12,7]);
   for(const fn of [x=>[x,eastRoad(x)],z=>[northRoad(z),z]]){
    c.beginPath();for(let j=-489;j<=489;j+=6)c.lineTo(...fn(j));c.stroke();
   }
   c.textAlign='center';c.font='bold 34px Georgia';c.fillStyle='#64351f';
   c.fillText('H I G H V A L E',-260,-430);
   for(const s of [...sites.filter(s=>s===crown||s.build===hamlet||s===reedhaven||s.build===city),highvale]){
    c.fillStyle='#982e21';c.beginPath();c.arc(s.x,s.z,15,0,TAU);c.fill();
    c.font='bold 28px Georgia';c.fillStyle='#462516';c.fillText(s.name,s.x,s.z-23);
   }
  },false);
  shaped(tent,plane,new T.MeshLambertMaterial({map:chart}),0,1.975,-2.974,1.17,1.17,1,false);
  for(const y of [1.38,2.56])wire(tent,heart,[-.69,y,-2.96],[.69,y,-2.96],.052);
  for(const k of sides){
   wire(tent,cord,[k*.58,2.56,-2.94],[k*.46,2.7,-3.11]);
   // Strapped bedrolls and brass-capped chart tubes against the sidewalls.
   const bundle=group(tent,k*2.7,.26,2.943);
   for(let i=0;i<2;i++){
    const roll=group(bundle,.14*i,.385*i,0);
    beam(roll,cloth(i?0x93382d:0x255460),[-.47,0,0],[.47,0,0],.204,.204,9);
    for(const j of sides)wire(roll,walnut,[j*.24,0,0],[j*.33,0,0],.212);
   }
   for(let j=0;j<3;j++){
    const b=group(bundle,.58*k,.14,-.34+j*.14);
    b.rotation.z=k*(-.2+.22*j);
    rod(b,heart,0,.24,0,.075,1.11);rod(b,gold,0,.78,0,.084,.085);
   }
  }
  for(const [i,t] of Array.from(campHomes.values()).entries()){
   const b=group(g,t.root.position.x,0,t.root.position.z,t.angle);
   const id=['moon','bow','key','shield'][i];
   crest(b,id,0,3.34,2.43,.32);
   const shelf=group(b,1.3,.79,-1.18);
   for(let j=0;j<3;j++){
    box(shelf,cloth([0x923726,0x443e70,0x576636][j]),0,.045+j*.092,0,.46,.085,.33).rotation.y=.12*j;
    box(shelf,cream,-.015,.045+j*.092,.016,.43,.048,.329).rotation.y=.12*j;
   }
   const rack=group(b,1.57,.96,-1.78);
   box(rack,bark,0,.52,0,.88,.13,.16);
   if(i===1){
    line(rack,heart,[[-.28,-.45,.12],[.04,-.05,.14],[.16,.47,.14],[.04,.95,.14],[-.28,1.3,.14]],.04);
    wire(rack,cream,[-.28,-.45,.12],[-.28,1.3,.14],.01);
   }else if(i===3)crest(rack,id,0,.45,.16,.51);
   else if(i===0){
    link(rack,gold,0,.45,.16,.32);ball(rack,0xb468dc,0,.46,.18,.214,.245,.21,rocky);
    glow(rack,0,.46,.32,0xc96aff,1.12,.5);
   }else for(let j=-1;j<=1;j++){
    const knife=group(rack,j*.21,.46,.15);
    rod(knife,bark,0,.24,0,.038,.29);box(knife,gold,0,.09,0,.17,.045,.056);
    rod(knife,0xb0bec5,0,-.17,0,.004,.52,.056,5);
   }
  }
  const st=group(g,8.52,0,-6.84,-.64);
  for(let i=0;i<3;i++){
   const x=(i-1)*2.5;
   for(const k of sides){
    const u=x+k*.56;
    wire(st,iron,[u,3.28,2.23],[u,2.91,2.23]);
    disk(st,brass,u,2.92,2.3,.05,.05,7);
   }
   box(st,bark,x,2.96,2.22,1.36,.355,.11);
   const plaque=group(st,x,2.96,2.285);
   plaque.scale.set(.46,.61,1);notice(plaque,horseNames[i],0,0,0);
   for(const u of [-.84,.84]){
    const shoe=[];
    for(let j=0;j<=10;j++)shoe.push([x+u+.14*sin(j*.44-2.2),3.12-.165*cos(j*.44-2.2),2.25]);
    line(st,brass,shoe,.033);
   }
   box(st,cloth(i===1?sea:wine),x,.881,2.205,.83,.705,.052);
   icon(st,['grain','camp','shield'][i],x,.88,2.239,.65);
   link(st,cord,x+1.04,1.14,2.24,.148).scale.y=1.61;
   link(st,walnut,x+1.05,1.14,2.29,.155).scale.y=1.93;
  }
  for(let j=-5;j<=5;j++)rod(st,brass,j*.8,4.61,0,j?.07:.15,j?.22:.48,.01,6);
  // Iron pot with a copper rim, suspended above coals on the east edge.
  const rack=group(g,.62,0,-.03);
  for(let i=0;i<3;i++)wire(rack,bark,[.55*sin(i*TAU/3),.12,.6*cos(i*TAU/3)],[0,1.82,0],.046);
  wire(rack,iron,[0,1.8,0],[0,1.31,0],.016);
  link(rack,iron,0,1.09,0,.245,.019);
  form(rack,slate,[[.68,.17,.17],[.8,.32,.32],[.97,.31,.31],[1.06,.27,.27]],12);
  rod(rack,brass,0,1.05,0,.294,.07);rod(rack,0x672c17,0,1.09,0,.25,.012);
  for(let i=0;i<6;i++)ball(rack,i%2?honey:0xb54327,.16*cos(i*2),1.103,.14*sin(i*2),.048,.023,.046,rough);
  const steam=group(dynamic(),.62,1.14,-.03);
  const wisps=Array.from({length:3},()=>glow(steam,0,0,0,0xffddb5,.68,.14));
  motion(t=>wisps.forEach((v,i)=>{
   const u=(i/3+t*.53)%1;
   v.position.set(.13*cos(i+u*5)+.46*u*u*gustStrength.value,u*.91,.114*sin(i*3+u*6));
   v.scale.setScalar(.36+.77*u);v.material.opacity=.19*sin(u*PI);
  }));
  const board=group(g,6.58,0,3.55,-.65);
  for(const k of sides){
   crest(board,k<0?'camp':'roses',k*1.12,.65,.16,.21);
   for(const y of [.29,1.25,2.4])box(board,brass,k*1.12,y,0,.204,.062,.243);
  }
  box(board,heart,0,.784,.185,2.21,.074,.292);
  rod(board,0x305559,.87,.93,.21,.091,.22,.059);
  wire(board,cream,[.87,1.02,.21],[.72,1.33,.22],.014);
  ball(board,ivory,.721,1.34,.22,.046,.16,.01,rough).rotation.z=.52;
 }

 // The Church of the Dawn. Each lancet carries the same sunrise over
 // alternating amber hills and blue water, composed as individual leaded panes.
 function churchCraft(site){
  const [,x,z,a]=alderLots.find(p=>p[6]==='church');
  const g=section(site,'Church of the Dawn',x,z,a*PI/180,46),sand=0xd5bea0;
  const glass=texture(256,640,c=>{
   const lapis=['#315b95','#257da1','#1c376d','#57bccc','#364d86'];
   c.fillStyle='#172033';c.fillRect(0,0,256,640);
   c.strokeStyle='#202238';c.lineJoin='round';c.lineWidth=5;
   function pane(color,p){
    c.fillStyle=color;c.beginPath();for(const [x,y] of p)c.lineTo(x,y);
    c.closePath();c.fill();c.stroke();
   }
   for(let j=0;j<12;j++)for(let i=0;i<5;i++){
    const u=i*64,v=j*64;
    pane(lapis[(i*3+j*2)%5],[[u,v-32],[u+32,v],[u,v+32],[u-32,v]]);
    pane(lapis[(i+j*3)%5],[[u,v+32],[u+32,v],[u+64,v+32],[u+32,v+64]]);
   }
   c.save();c.translate(128,286);
   for(let i=0;i<16;i++){
    c.rotate(PI/8);
    pane(i%2?'#e35239':'#e78d25',[[0,0],[-20,62],[0,i%2?100:156],[20,62]]);
   }
   for(const [color,r] of [['#f6bf37',71],['#fff5b3',47]]){
    c.fillStyle=color;c.beginPath();c.arc(0,0,r,0,TAU);c.fill();c.stroke();
   }
   c.restore();
   for(let j=0;j<6;j++){
    const y=380+j*39;
    pane(['#eab943','#bd5b38','#a12e38','#744269','#438f99','#276383'][j],
     [[10,y-49*sin(j)],[112,33+y],[240,y+39*cos(j)],[240,637],[10,637]]);
   }
   for(const k of sides){
    const u=128+k*111;
    for(let i=2;i<16;i++)pane(i%2?'#ffcd54':'#b42d38',[[u-11,40*i],[u+11,40*i],[u+11,40*i+40],[u-11,40*i+40]]);
   }
   for(let i=0;i<12000;i++){
    c.fillStyle=i%2?'#fffbd83a':'#18053328';c.fillRect((i*111)%256,320+320*cos(i*27),2,3);
   }
  },false);
  const glazing=group(g),pane=new T.MeshLambertMaterial({map:glass,side:T.DoubleSide});
  const lancet=geo([-.58,-1.25,0,.58,-1.25,0,.58,1.25,0,0,1.81,0,-.58,1.25,0],
   [0,1,2,0,2,4,4,2,3],[0,0,1,0,1,.819,.5,1,0,.819]);
  function windowAt(x,y,z,a){
   for(const k of sides){
    const yaw=a+(k<0?PI:0),b=group(g,x,y,z,yaw);
    mesh(group(glazing,x,y,z,yaw),lancet,pane,0,0,.336,false);
    box(b,sand,0,-1.414,.31,1.7,.16,.28);
    for(const s of sides){
     box(b,limestone,s*.696,.046,.314,.11,2.77,.146);
     beam(b,sand,[s*.684,1.36,.326],[0,2.05,.326],.146,.146,4);
    }
    box(b,brass,0,1.929,.401,.151,.151,.065).rotation.z=PI/4;
   }
  }
  for(const k of sides){
   for(const u of [-3,0,3])windowAt(k*4,3,u,k*PI/2);
   windowAt(2.7*k,3.3,4.7,0);
   for(const u of [-1.5,1.5]){
    const b=group(g,k*3.69,0,u);
    rod(b,sand,0,2.57,0,.145,5.14,.145,8);
    rod(b,limestone,0,.41,0,.209,.82,.194,8);
    for(const y of [.72,4.35,4.64])rod(b,brass,0,y,0,.187,.067);
    beam(b,sand,[0,4.66,0],[-k*1.03,5.6,0],.22,.22,4);
    beam(b,heart,[-k*1.03,5.6,0],[-k*3.69,6.21,0],.2,.2,4);
    beam(b,heart,[0,5.1,0],[-k*3.69,8.52,0],.21,.21,4);
   }
   // Sanctuary curtains and altar frontals leave the aisle open.
   silk(g,k*2.39,5.24,-4.32,'dawn',1.23,3.41);
   for(const u of [-1,1])box(g,sand,k*2.39+u*.777,2.83,-4.268,.13,5.32,.19);
   for(const u of [-1.44,.41,2.29]){
    const rail=group(g,k*1.15,.42,u+.17);
    box(rail,bark,0,.12,0,.105,.48,.41);disk(rail,brass,0,.29,.232,.08,.04,8);
   }
   box(g,brass,k*.715,.06,0,.025,.009,9.28);
   for(let j=-7;j<8;j++)box(g,cord,k*.646,.061,j*.58,.091,.012,.091).rotation.y=.785;
   for(let i=-1;i<=1;i++){
    const y=1.445+(i+1)*.092,u=k*(.57+i*.179);
    rod(g,gold,u,1.29,-3.69,.105,.15,.058);
    rod(g,cream,u,(1.351+y)/2,-3.69,.047,y-1.351);
    ball(g,honey,u,y+.059,-3.69,.04,.083,.04,rough);
   }
   for(let j=0;j<5;j++)box(g,j%2?sand:limestone,k*3.828,.603+j*1.11,4.905,.353,1.06,.22);
  }
  for(const y of [.32,.55,5.35])box(g,limestone,0,y,-4.38,7.88,.124,.28);
  pack(glazing,false);
  const lit=glazing.children.find(o=>o.isMesh);
  lit.material=lit.material.clone();lit.material.emissiveMap=glass;
  motion(()=>lit.material.emissive.setScalar(.54+.29*(1-climate.day)));
  // Three light pools follow the sun across the aisle, fading on overcast days.
  const pools=new T.MeshBasicMaterial({map:glass,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide});
  const shapes=new T.BufferGeometry(),verts=[],uv=[],faces=[];
  for(const x of [-2.84,0,2.84]){
   const j=verts.length/3;
   verts.push(x-.596,0,-1.778,x+.596,0,-1.778,x+.596,0,1.13,x,0,1.789,x-.596,0,1.13);
   uv.push(0,0,1,0,1,.819,.5,1,0,.819);
   faces.push(j,j+1,j+2,j,j+2,j+4,j+4,j+2,j+3);
  }
  shapes.setAttribute('position',new T.Float32BufferAttribute(verts,3));shapes.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  shapes.setIndex(faces);
  const light=mesh(g,shapes,pools,0,.067,0,false);
  motion(()=>{
   const u=climate.direction.x*cos(a*PI/180)-climate.direction.z*sin(a*PI/180);
   light.visible=climate.day>.1&&abs(u)>.18;
   light.rotation.y=u>0?-PI/2:PI/2;
   light.position.x=Math.sign(u)*mix(1.68,-1.52,abs(u));
   pools.opacity=(1-climate.rain*.89)*climate.day*.224*smooth(.18,.36,abs(u));
  });
  // A gilded corona behind the existing cross.
  const apse=group(g,0,4.263,-4.482);
  disk(apse,0x243b55,0,0,0,1.012,.03,32);
  link(apse,gold,0,0,.04,.991,.043);
  for(let i=0;i<24;i++){
   const ray=group(apse);ray.rotation.z=i*PI/12;
   box(ray,i%2?0xa94435:0x276778,0,.701,.041,.14,.53,.027);
   rod(ray,brass,0,1.197,.038,.058,i%2?.328:.522,.002,5);
   ball(ray,cream,0,.849,.076,.044,.045,.045,rough);
  }
  icon(g,'dawn',0,.675,-3.044,.736);
  const canopy=group(g,0,4.57,0);
  link(canopy,brass,0,0,0,1.02,.067).rotation.x=PI/2;
  for(let i=0;i<8;i++){
   const b=group(canopy,0,0,0,i*PI/4);
   if(i%2===0)wire(b,iron,[0,0,1.02],[0,1,0],.022);
   rod(b,brass,0,.086,1.02,.074,.17,.126,7);
   rod(b,cream,0,.248,1.02,.056,.186);
   ball(b,gold,0,.417,1.02,.061,.118,.061,rough);
   rod(b,gold,0,-.158,1.02,.009,.247,.086,5);
  }
  for(const k of sides){
   box(g,sand,k*1.637,5.983,4.938,3.16,.192,.22);
   for(let i=0;i<6;i++)box(g,sand,k*1.628,6.25+i*.49,4.988,.201,.433,.148);
  }
  // An astronomical clock on the bell tower reads the world's hour.
  const dial=group(g,0,7.843,5.09);
  disk(dial,0x213a50,0,0,0,1.188,.109,32);
  for(const r of [.69,1.1])link(dial,brass,0,0,.08,r,.047);
  for(let j=0;j<12;j++){
   const b=group(dial);b.rotation.z=TAU*j/12;
   box(b,gold,0,.9,.072,.062,.28,.05);
   box(b,cream,0,.542,.084,.093,.092,.026).rotation.z=PI/4;
  }
  const hands=dynamic();hands.position.copy(dial.position);
  box(hands,gold,0,.38,.158,.09,1.123,.059);disk(hands,cream,0,0,.205,.135);
  motion(()=>hands.rotation.z=-climate.hour*PI/6);
  for(const k of sides){
   silk(g,k*1.323,11.882,4.95,'dawn',.55,1.58);
   beam(g,bark,[k*1.34,11.12,4.76],[k*.622,11.89,4.76],.124,.124,4);
   for(const u of [-1,1])wire(g,brass,[k*1.985,12.153,3.43+u*1.985],[0,17.1,3.43],.052);
  }
 }

 // Strip-cut canvas hangs from a batten, with the fabric pulling taut
 // immediately over the two outriggers.
 function canopy(g,x,y,z,w,d,color,n=7){
  const b=group(g,x,y,z);
  for(let i=0;i<n;i++){
   const k=i%2?cream:color;
   const point=(u,v)=>[w*((u+i)/n-.5),-.416*v-.121*sin(PI*v)+.024*sin(u*PI),v*d];
   surface(b,cloth(k),4,5,point);
   surface(b,cloth(k),6,1,(u,v)=>{
    const [x,y,z]=point(u,1);
    return [x,y-.142*v-.097*v*sin(PI*u),z+.035*v];
   });
  }
  for(const k of sides){
   const u=k*(w/2-.121);
   beam(b,bark,[u,-.979,0],[u,-.451,d],.084,.084,4);
   beam(b,heart,[u,0,0],[u,-.434,d+.149],.075,.075,4);
  }
  box(b,heart,0,-.461,d-.049,w+.21,.068,.071);
 }
 function trimBooth(g,id,depth=.5,w=3.62){
  const b=group(g,0,0,depth+.079);
  for(const x of [-w/2+.065,w/2-.065]){
   box(b,bark,x,.479,-depth,.124,.946,2*depth+.068);
   for(const y of [.22,.77])box(b,heart,x,y,-depth,.157,.088,2*depth+.157);
   for(const k of sides)box(b,heart,x,.435,-depth+k*depth,.163,.88,.124);
  }
  for(const y of [.135,.324,.877])box(b,heart,0,y,0,w,.078,.054);
  for(let i=-2;i<=2;i++){
   const x=i*.646;
   if(i%2===0)icon(b,id,x,.616,.036,.476);
   else for(const k of sides)box(b,gold,x+k*.102,.613,.036,.137,.137,.038).rotation.z=PI/4;
  }
 }
 function guildWell(g){
  const b=group(g,0,0,-4),stone=[0x8e8073,0xafa491,0x89796a,0x988b7e];
  for(let j=0;j<4;j++)for(let i=0;i<16;i++){
   const s=group(b,0,0,0,(i+.5*(j%2))*TAU/16);
   box(s,stone[(i+j*3)%4],0,.198+j*.264,1.304,.556,.252,.289);
   if(j===3)box(s,0xdbc8a7,0,1.135,1.186,.524,.122,.548);
  }
  for(const k of sides){
   const x=k*1.18;
   beam(b,bark,[x,2.4,0],[x*.45,3.051,0],.148,.148,4);
   for(const y of [1.32,1.57,2.66])box(b,brass,x,y,0,.226,.083,.234);
   for(const j of sides)beam(b,heart,[x,2.41,0],[x,3,j*.825],.125,.125,4);
  }
  tileCap(b,0,3.761,0,3.58,1.55,[0x97b5bc,'shakes']);
  for(const k of sides){
   const end=group(b,k*1.62,0,0,k*PI/2);
   for(const j of sides)beam(end,bark,[0,3.75,0],[j*1.41,2.95,0],.15,.152,4);
   box(end,bark,0,2.956,0,2.85,.153,.168);
   crest(end,'dawn',0,3.2,.108,.307);
   rod(end,brass,0,3.979,0,.104,.517,.01,6);
  }
  wire(b,bark,[-1.37,2.16,0],[1.51,2.16,0],.112);
  for(let i=-4;i<=4;i++)wire(b,cord,[i*.069-.03,2.16,0],[i*.069+.03,2.16,0],.148);
  wire(b,iron,[1.459,2.16,0],[1.459,1.793,0],.049);wire(b,heart,[1.46,1.796,0],[1.72,1.796,0],.065);
  const pail=group(b,.549,1.175,1.053);
  rod(pail,heart,0,.211,0,.169,.418,.233);
  for(const y of [.087,.408])rod(pail,iron,0,y,0,.195+y*.103,.04);
  rod(pail,0x256579,0,.429,0,.213,.015);link(pail,iron,0,.443,0,.212,.018);
  for(const k of sides)garden(b,0,2.976,k*1.18,2.735,0xf1ad47);
 }
 function gatehouse(site,side){
  const g=section(site,'Alderwick '+(side<0?'west':'east')+' gate',side*40,0,side*PI/2,80);
  tileCap(g,0,7.194,0,6.678,2.49,[0x95acba,'shakes']);
  for(const k of sides){
   const x=k*4.86;
   rod(g,brass,x,9.338,0,.067,2.29,.047,7);
   ball(g,gold,x,10.48,0,.129,.19,.129,rough);
   for(const j of sides){
    const u=x+j*1.398;
    for(let i=0;i<7;i++)box(g,i%2?0xb7ac94:limestone,u,.737+i*.768,0,.417,.752,4.118);
   }
   for(const y of [.419,3.986,5.51])box(g,limestone,x,y,0,3.489,.229,4.228);
   const vane=group(dynamic(),x,10.231,0);
   const flag=surface(vane,cloth(wine),12,2,(u,v)=>[u*2.7,-v*.786-.25*u+v*u*.541+.065*sin(u*PI),0]);
   const p=flag.geometry.attributes.position;
   motion(()=>{
    for(let j=0;j<p.count;j++){
     const x=p.getX(j);
     p.setZ(j,x*.113*sin(2.89*x-4*climate.wind+side));
    }
    p.needsUpdate=true;flag.geometry.computeVertexNormals();
   });
  }
  for(const j of sides){
   const face=group(g,0,0,0,j<0?PI:0);
   for(const k of sides){
    silk(face,k*4.86,3.916,2.228,'roses',1.18,2.659);
    crest(face,'dawn',k*1.962,5.125,1.864,.424);
    for(const v of [.17,.52,.86])box(face,brass,k*(1.935+v*1.269),4.377,1.828,.114,.117,.075).rotation.z=PI/4;
    for(const dx of [-.271,.271])box(face,0xc0ad8e,k*4.86+dx,4.717,2.09,.164,1.016,.138);
    for(const y of [4.166,5.287])box(face,0xd1bb93,k*4.86,y,2.103,.837,.114,.181);
   }
   garden(face,0,5.924,1.997,6.047);
  }
 }
 function workWindow(g,x,y,z,id){
  const shelf=group(g,x,y,z);
  box(shelf,heart,0,0,0,1.902,.098,.53);
  for(const k of sides)beam(shelf,bark,[k*.667,-.518,-.215],[k*.667,.02,.211],.095,.095,4);
  if(id==='smith'){
   for(let j=-1;j<=1;j++){
    const u=j*.536;
    const steel=group(shelf,u,.061,0);steel.rotation.z=-.131;
    box(steel,0xabb9c6,0,.46,0,.115,.842,.043);
    box(steel,0x606774,0,.46,.022,.031,.832,.01);
    box(steel,brass,0,.862,0,.4,.081,.099);
    rod(steel,bark,0,1.038,0,.046,.276);
    ball(steel,gold,0,1.189,0,.081,.084,.093,rough);
   }
   box(shelf,bark,0,.201,.19,1.91,.158,.085);
   for(const k of sides)box(shelf,brass,k*.772,.211,.242,.067,.067,.051);
  }else if(id==='loom'){
   for(let i=-2;i<=2;i++){
    const roll=group(shelf,i*.307,0,0);
    const h=.68+.123*cos(i*4);
    rod(roll,cloth([0x247582,wine,0xc39831,0x526533,0x823967][i+2]),0,h/2,0,.144,h);
    for(const y of [.163,h-.087])rod(roll,cord,0,y,0,.153,.038);
    rod(roll,heart,0,h,0,.039,.127);
   }
  }else{
   for(let i=-2;i<=2;i++){
    const u=i*.335;
    rod(shelf,heart,u,.214,0,.114,.34,.144);
    rod(shelf,ivory,u,.391,0,.136,.047);
    link(shelf,brass,u+.125,.249,0,.078,.022);
   }
  }
 }
 function marketCraft(site){
  const g=section(site,'Guild market',0,0,0,53);
  guildWell(g);
  for(const k of sides){
   trimBooth(group(g,k*5,0,-3.3),k===1?'bees':'apple');
   trimBooth(group(g,k*3,0,4.7,PI),k===1?'apple':'grain',.7,3.8);
   // Lower lamp strings meet the two old ropes at the corners of the square.
   const colors=[0xffb042,0xff7840,0xffde86];
   festoon(g,k>0?[10.25,6.857,-8]:[-8,6.86,-8],k>0?[9.96,6.713,9]:[-10,6.711,9],1.614,12,colors);
   festoon(g,[-8.26,6.33,k*7.9],[8.49,6.59,k*7.9],1.525,11,colors);
   const stall=group(g,k*5,0,-3.3);
   for(const j of sides){
    const pack=group(stall,j*1.65,2.276,.768);
    wire(pack,cord,[0,.318,0],[0,-.054,0],.024);
    for(let i=0;i<6;i++)ball(pack,i%2?honey:0xac4732,.11*sin(i*1.9),-.11*i,.088*cos(i*2),.107,.11,.087,rough);
   }
  }
  for(const [name,x,z,a,w,d,use] of alderLots){
   const id=use==='smith'?'smith':use==='inn'?'hart':name==='The Gilded Loom'?'loom':use==='baker'?'grain':
    name==='Alder Hall'?'dawn':name==='Bellfounder’s House'?'smith':name==='The Ropery'?'gull':
    name==='Dyer’s Row'?'loom':name==='Rose Cottage'?'roses':name==='Pear Tree Close'?'apple':null;
   if(!id)continue;
   const b=group(g,x,0,z,a*PI/180);
   const house=site.children.find(o=>o.userData.finish?.name===name);
   const y=3.68+house.userData.tiers*2.88,front=house.userData.tiers?d+.61:d;
   crest(b,id,0,y+1.178,front+.468,.75);
   if(name==='Alder Hall'){
    for(const k of sides)silk(b,k*4.98,6.643,d+1.021,'dawn',1.325,2.79);
    continue;
   }
   if(id==='smith'||id==='hart'||id==='loom'||id==='grain'){
    for(const k of sides){
     const x=k*(w+1.12)/2;
     if(house.userData.finish.wealthy)silk(b,k*(w-.24),6.689,d+.987,id,.729,2.913);
     if(id!=='smith'||k>0)canopy(b,x,3.042,d+.443,2.21,1.031,parseInt(device[id][0].slice(1),16),5);
     if(id==='smith'||id==='hart')workWindow(b,x,.864,d+.537,id);
     if(id==='loom'){
      silk(b,k*(w-1.68),6.623,d+1.254,k>0?'loom':'roses',1.237,2.769);
      workWindow(b,k*3.637,1.121,d+.666,'loom');
     }
    }
   }else if(id==='roses'){
    for(const k of sides)garden(b,k*2.53,.879,d+.544,1.72);
   }
  }
 }

 function villages(){
  for(const s of sites.filter(s=>s.build===hamlet)){
   const pine=s.z<0,g=section(s.root,pine?'Pineford':'Briar Glen');
   const {plots}=pine?pinePlan:briarPlan;
   const plot=i=>group(g,plots[i][0],0,plots[i][1],plots[i][2]*PI/180);
   const id=pine?'fir':'roses';
   const lodge=plot(0),trade=plot(2),hall=plot(5);
   for(const k of sides){
    const gate=group(g,k*20,0,0,k*PI/2);
    for(const j of sides){
     const u=j*3.88;
     for(const y of [1.32,2.24,4.589])box(gate,pine?iron:brass,u,y,0,.54,.124,.63);
     for(const v of sides){
      const face=group(gate,0,0,0,v<0?PI:0);
      silk(face,j*3.442,4.565,.462,id,.753,2.31);
      if(pine){
       for(let i=0;i<3;i++)disk(face,heart,j*(3.92-.36*i),4.97,.384,.139,.135,9);
       beam(face,heart,[u,3.535,.32],[j*2.18,4.823,.32],.15,.137,4);
       const b=group(face,j*3.92,5.451,0);
       for(let i=0;i<3;i++)rod(b,0x325746,0,.42+i*.377,0,.48-i*.084,.68,.01,7);
      }else{
       garden(face,j*2.78,5.489,.761,2.635);
       for(let i=0;i<9;i++){
        const p=j*(4.08+.132*sin(i*2.46));
        ball(face,0x466327,p,4.996-.336*i,.27,.25,.3,.22,rough);
        if(i%2===0)flower(face,p,5-.336*i,.51,.168,i%4?0xdb444f:0xf29274);
       }
      }
     }
    }
    if(pine){
     const crown=group(gate,0,6.369,0);
     for(const j of sides){
      beam(crown,bark,[j*1.68,-.819,0],[0,.32,0],.192,.234,4);
      beam(crown,heart,[j*1.79,-.738,0],[0,.489,0],.122,.336,4);
      crest(group(crown,0,0,0,j<0?PI:0),id,0,-.191,.185,.585);
     }
    }else{
     // A row of lights hangs inside the market arch.
     festoon(gate,[-3.73,5.016,-.36],[3.73,5.016,-.36],.743,6,[0xffb95a,0xff7553]);
    }
    // A companion sign is readable on the way out.
    notice(group(gate,0,0,0,PI),k>0?'Alderwick City':pine?'Clover Dairy':'Orchard Farm',0,5,.36);
    silk(lodge,k*3.68,3.583,4.441,id,.82,1.759);
    workWindow(lodge,k*2.757,.843,4.332,'inn');
   }
   if(pine){
    // Rope-cinched timber, exposed end-grain and a two-man crosscut saw.
    for(const k of sides){
     const b=group(g,k*4,0,7);
     for(const j of sides){
      const face=group(b,j*1.74,0,0,j*PI/2);
      for(let v=0;v<=2;v++)for(let u=0;u<=2-v;u++){
       const x=(u-1+v/2)*.54,y=.27+v*.46;
       for(const r of [.081,.169])link(face,0x895432,x+.021,y,.002,r,.012);
       disk(face,bark,x,y,.005,.033,.02,6);
      }
      for(const dx of [-.045,.044]){
       const u=j*1.241+dx;
       line(b,cord,[[u,.046,-.754],[u,.39,-.839],[u,1.43,-.188],[u,1.47,.174],[u,.347,.815],[u,.063,.76]],.038);
      }
     }
     const axe=group(b,k*.54,1.413,0);
     axe.rotation.z=k*.34;
     rod(axe,heart,0,.395,0,.046,.967);
     box(axe,slate,0,.04,0,.315,.174,.123);
     box(axe,0xa5aaa0,-k*.224,.04,0,.188,.276,.071);
     for(let i=0;i<16;i++)box(b,i%2?0xa6874d:0xc9a461,1.43*cos(i*3),.041+.01*sin(i),k*(.84+.13*sin(i*7)),.113,.039,.045).rotation.y=i*2;
    }
    const saw=group(trade,0,4.166,4.843);
    box(saw,slate,0,0,0,4.217,.313,.08);
    for(let i=-16;i<=16;i++)box(saw,0x9ea8aa,i*.12,-.169,.015,.089,.089,.061).rotation.z=PI/4;
    for(const k of sides){
     const u=k*2.119;
     box(saw,heart,u,0,0,.143,.776,.154);
     wire(saw,iron,[u,.334,0],[u,1.372,-.592],.028);
     silk(trade,k*3.27,6.43,4.26,id,.827,2.38);
    }
    crest(saw,id,0,-.013,.11,.463);
    for(const k of sides){
     const rack=group(trade,k*2.419,0,3.898);
     for(let i=0;i<6;i++)box(rack,i%2?heart:bark,0,.198+i*.139,0,1.814+.096*sin(i),.124,.589).rotation.y=.04*sin(i*4);
     for(const j of sides)box(rack,bark,j*.631,.495,.326,.122,.982,.12);
    }
    for(const k of sides)silk(hall,k*3.731,3.433,4.24,id,.912,1.77);
   }else{
    for(const k of sides){
     const b=group(g,4*k,0,6.3,PI+k*.19);
     trimBooth(b,k>0?'bees':'apple');
     garden(b,0,2.667,.856,3.54,k>0?0xf9aa35:0xb7334b);
     const rack=group(trade,k*2.365,.734,3.985);
     box(rack,heart,0,0,0,1.768,.114,.638);
     for(const j of sides)beam(rack,bark,[j*.644,-.471,-.22],[j*.644,0,.172],.096,.096,4);
     if(k===1)for(const j of sides)skep(rack,j*.409,.053,0);
     else for(let j=-2;j<=2;j++){
      const p=group(rack,j*.304,.227,0);
      rod(p,0xc57826,0,0,0,.116,.293,.154,8);
      rod(p,cream,0,.157,0,.18,.079,.123,7);
     }
     garden(hall,k*3.289,1.017,4.233,1.34);
     silk(hall,k*1.65,5.233,4.434,'roses',.85,1.844);
    }
    const weaver=plot(3);
    for(const k of sides){
     const d=group(weaver,k*2.59,2.936,4.286);
     box(d,bark,0,0,0,1.817,.115,.134);
     for(let j=-1;j<=1;j++){
      const h=1.966-.412*abs(j);
      box(d,cloth([0x954956,0x2d6872,0xd99029][j+1]),j*.506,-h/2,0,.474,h,.106);
      for(const v of [.097,.199,.35])box(d,gold,j*.506,-h+v,.065,.467,.026,.014);
      icon(d,['bees','roses','loom'][j+1],j*.506,-.83,.069,.439);
     }
    }
    crest(hall,'roses',0,5.251,4.607,.764);
    festoon(g,[-6,6.3,-5],[-6,6.3,5],.817,5,[0xffbd66,0xff815e]);
    // Keep the cart lane entirely free below the raised cross-street line.
    for(const k of sides){
     rod(g,bark,-6,4.62,k*5,.068,3.52,.045,7);
     ball(g,gold,-6,6.4,k*5,.108,.174,.108,rough);
    }
    beeFlight([4,1.95,6.214],4);
   }
  }
 }
 function skep(g,x,y,z){
  const hive=group(g,x,y,z);
  for(let i=0;i<8;i++){
   const r=.356*sqrt(1-(i/8)**2);
   rod(hive,i%2?0xd89a37:0xb7782e,0,.061+i*.095,0,r,.097,r*.982,11);
  }
  rod(hive,bark,0,.791,0,.151,.093,.028,8);
  box(hive,dark,0,.174,.344,.157,.128,.04);
 }
 function beeFlight([x,y,z],count){
  const bees=[],origin=sections.at(-1).at;
  for(let i=0;i<count;i++){
   const b=group(dynamic(),x,y,z);
   ball(b,honey,0,0,0,.044,.04,.067,rough);
   rod(b,slate,0,0,0,.046,.021,.046,7).rotation.x=PI/2;
   for(const k of sides)ball(b,cream,k*.036,.039,0,.044,.027,.02,rough);
   pack(b,false);bees.push(b);
  }
  motion(t=>{
   const dist=worldTools.viewpoint.distanceTo(origin);
   bees.forEach((b,i)=>{
    const a=2.86*t+i*2.34;
    b.visible=dist<28&&climate.day>.7&&climate.rain<.6;
    b.position.set(x+.67*cos(a+i),y+.21*sin(a*3.16),z+.342*sin(a*1.87));b.rotation.y=a;
   });
  });
 }

 function reedhavenCraft(){
  const g=section(reedhaven.root,'Reedhaven');
  const inn=group(g,-.3,0,15.95,PI-.15);
  for(const k of sides){
   // Harbour nets, floats and rope coils on the inn's rails.
   const net=group(inn,k*2.7,4.914,6.392);
   for(let i=0;i<5;i++){
    const u=i*.568-1.133;
    ball(net,i%2?0xa8492b:cord,u,.046,0,.116,.127,.121,rough);
   }
   for(let j=0;j<=4;j++)for(let i=-5;i<=5;i++){
    const u=i*.194+(j%2?.1:0),y=-j*.193-.1*cos(u*1.35);
    for(const k of sides)wire(net,cord,[u,y,0],[u+k*.101,y-.196,-.016],.015);
   }
   for(let i=0;i<3;i++)link(net,0xe2c588,k*.93,-.688,.07+i*.041,.298-i*.04,.025);
   silk(inn,k*3.47,6.927,5.34,'gull',1.112,1.885);
   canopy(inn,k*2.854,3.319,4.649,2.211,1.309,0x346878);
   workWindow(inn,k*2.854,.892,4.716,'inn');
   const gateway=group(g,0,0,-15.15,k>0?0:PI);
   crest(gateway,'gull',0,5.69,1.724,.788);
   silk(gateway,k*2.34,6.981,1.714,'gull',1.153,2.239);
   silk(gateway,-k*2.34,6.981,1.714,'gull',1.153,2.239);
   const tether=group(g,k*3.524,0,-15.15);
   for(let j=0;j<7;j++)box(tether,j%2?heart:cord,0,1.564+j*.066,-1.31,.312,.067,.382);
  }
  crest(inn,'gull',0,11.169,5.388,1.168);
  // A potter's display. White slip stripes pick out the basket of upright reeds.
  const booth=group(g,-7.37,0,-3.24,PI/2);
  for(let i=-2;i<=2;i++){
   const x=i*.49;
   if(i%2===0)icon(booth,'gull',x,.856,2.841,.531);
   else for(const j of sides)box(booth,gold,x+j*.069,.86,2.857,.08,.08,.031).rotation.z=PI/4;
  }
  const rack=group(booth,0,1.779,.262);
  box(rack,heart,0,0,0,3.271,.08,.432);
  for(let i=-3;i<=3;i++){
   const x=i*.44,r=.158+.046*sin(i*1.59),jar=group(rack,x,.045,0);
   jar.scale.setScalar(r);
   form(jar,[0x296978,0xbb5c34,0xbc8b43,0x1e554e][(i+3)%4],[[0,.54,.54],[.6,1,1],[1.35,.93,.93],[1.65,.404,.404],[2,.45,.45]],12);
   rod(jar,cream,0,1.935,0,.478,.128,.488,12);
   for(const y of [.551,1.36])rod(jar,cream,0,y,0,y>.6?.958:1,.089,y>.6?.958:1,12);
   for(let j=-1;j<=1;j++)wire(jar,cream,[j*.205,.551,.99],[j*.557,1.338,.974-.176*abs(j)],.048);
  }
  for(const k of sides){
   beam(rack,bark,[k*1.41,-.487,-.112],[k*1.41,0,.201],.068,.068,4);
   for(let i=0;i<5;i++)rod(booth,cord,k*1.782,1.976+i*.078,2.64,.089,.059);
  }
  const fishery=group(g,11.9,0,2.33,-1.26);
  for(const k of sides){
   const b=group(fishery,k*2.943,2.883,4.717);
   box(b,bark,0,0,0,2.036,.159,.124);
   for(const j of sides)beam(b,bark,[j*.78,.15,-.569],[j*.78,0,.132],.124,.124,4);
   for(let i=-2;i<=2;i++){
    const fish=group(b,i*.364,-.45-.114*sin(i*4),0);
    wire(b,cord,[i*.364,0,0],[i*.364,fish.position.y+.138,0]);
    fish.rotation.z=.174*cos(i*4);
    ball(fish,0x68979e,0,0,0,.094,.36,.076,rough);
    rod(fish,0x396777,0,-.249,0,.152,.211,.019,5);
    ball(fish,cream,.014,.21,.057,.032,.031,.023,rough);
   }
  }
  const port=group(g,0,0,-15.15);
  const nameplate=group(port,0,0,0,PI);
  box(nameplate,bark,0,4.629,1.623,2.788,.574,.219);
  notice(nameplate,'Reedhaven',0,4.629,1.742);
  festoon(port,[-3.38,4.603,-1.49],[3.38,4.603,-1.49],.417,6,[0xffd26e,0x69c9ae]);
  // Copper weather vane of a gull lifting from the waves.
  rod(port,brass,0,8.205,0,.059,1.69);
  const gull=group(dynamic(),0,8.926,-15.15);
  ball(gull,0xbc6336,0,0,0,.614,.17,.157,rough);
  ball(gull,0xda8b51,.495,.16,0,.176,.186,.157,rough);
  wire(gull,gold,[.591,.155,0],[.862,.109,0],.059);
  for(const k of sides){
   const wing=geo([.186,.066,0,-.152,-.036,0,-.243,.29,k*.534,.12,.559,k*.55,-.56,.63,k*1.05],
    [0,1,2,0,2,3,3,2,4]);
   mesh(gull,wing,0xb96e3e);
  }
  pack(gull);motion(t=>gull.rotation.y=.71*sin(t*.71)-.342*cos(climate.wind*.64));
 }

 function farmCraft(){
  const g=section(sites.find(s=>s.build===farm).root,'Sunfield windmill',0,0,0,86);
  const mill=group(g,10,0,-10);
  // One gallery, pitched braces and split shutters around the existing mill.
  for(const [y,r,d] of [[.28,3.239,.548],[3.47,3.264,.185],[8.733,2.411,.38]]){
   rod(mill,y===.28?limestone:bark,0,y,0,r,d,r,12);
  }
  for(let i=0;i<12;i++){
   const b=group(mill,0,0,0,(i+.5)*PI/6);
   beam(b,bark,[-.62,2.627,2.753],[-.62,3.39,3.11],.11,.12,4);
   box(b,heart,-.803,3.958,3.054,.116,.881,.143);
   box(b,bark,0,4.379,3.054,1.724,.132,.131);
   box(b,cord,0,4.109,3.054,1.705,.055,.064);
   beam(b,0x714527,[-.827,3.588,3.04],[.842,4.345,3.04],.067,.07,4);
   box(b,heart,0,8.428,2.242,.224,.762,.222);
   if(i%2!==0)continue;
   const pane=group(b,0,5.84,2.524);pane.rotation.x=-.105;
   box(pane,bark,0,0,0,1.029,1.585,.189);
   box(pane,0x304656,0,0,.112,.733,1.277,.082);
   for(const k of sides){
    box(pane,heart,0,k*.207,.17,.796,.064,.053);
    box(pane,cloth(wine),k*.683,0,.039,.334,1.346,.081);
    box(pane,bark,k*.686,0,.093,.076,1.277,.066).rotation.z=k*.22;
   }
   box(pane,heart,0,0,.178,.073,1.302,.069);
  }
  for(let j=0;j<7;j++)box(mill,heart,(j-3)*.214,1.317,3.141,.196,2.54,.136);
  for(const k of sides){
   box(mill,bark,k*.822,1.319,3.165,.146,2.638,.197);
   box(mill,bark,0,1.287+k*.809,3.229,1.586,.162,.09);
   for(let j=0;j<5;j++)disk(mill,brass,(j-2)*.314,1.287+k*.809,3.284,.034,.045,7);
  }
  crest(mill,'grain',0,2.742,3.124,.578);
  link(mill,iron,.46,1.137,3.274,.112);
  rod(mill,brass,0,12.493,0,.06,1.172,.043);
  ball(mill,gold,0,13.164,0,.127,.218,.14,rough);
  rod(mill,heart,0,7.44,2.99,.313,1.223,.313,10).rotation.x=PI/2;
  for(const k of sides){
   // Tied sheaves on the fence. A scarecrow sits on the existing end post.
   for(let i=-1;i<=1;i++){
    const b=group(g,k*13.932,0,i*3.963+7);
    for(let j=-2;j<=2;j++){
     const stem=group(b,0,0,j*.118);
     stem.rotation.x=j*.061;
     rod(stem,0xd3a049,0,.668,0,.036,1.32,.049,5);
     ball(stem,honey,0,1.344,.026,.097,.319,.126,rough);
    }
    box(b,cord,0,.821,0,.259,.102,.946);
   }
  }
  const jack=group(g,-14,0,9,.527);
  rod(jack,heart,0,1.227,0,.086,2.451);
  box(jack,bark,0,1.946,0,2.183,.101,.091);
  form(jack,cloth(sea),[[1.043,.394,.218],[1.68,.236,.206],[1.956,.452,.279],[2.116,.132,.124]],9);
  ball(jack,0xe7b471,0,2.348,0,.292,.345,.289,rough);
  rod(jack,0xcc8637,0,2.612,0,.581,.067,.577);
  rod(jack,0xd99743,0,2.81,0,.324,.366,.217);
  rod(jack,wine,0,2.709,0,.299,.127,.29);
  for(const k of sides){
   disk(jack,dark,k*.122,2.377,.243,.047,.05,7);
   beam(jack,cloth(sea),[k*.357,1.967,0],[k*.846,1.911,0],.14,.229,7);
   for(let j=-2;j<=2;j++)wire(jack,honey,[k*.833,1.929,.011*j],[k*1.217,1.897+j*.103,j*.069],.032);
  }
  box(jack,wine,0,2.083,.165,.543,.115,.246);
  icon(jack,'grain',0,1.762,.287,.286);
  const scarf=surface(dynamic(),cloth(wine),10,1,(u,v)=>[u,-.158*v,0]);
  scarf.position.copy(jack.position).add(V(.162,2.126,.04));
  motion(()=>{
   const p=scarf.geometry.attributes.position;
   for(let i=0;i<p.count;i++){
    const u=p.getX(i);
    p.setY(i,-.147*floor(i/11)-u*.269+u*.124*sin(8*u-4*climate.wind));
   }
   p.needsUpdate=true;scarf.geometry.computeVertexNormals();
  });
  const farmhouse=group(g,-5,0,-11);
  crest(farmhouse,'grain',0,4.968,4.028,.718);
  for(const k of sides)garden(farmhouse,k*2.569,.843,4.004,1.584,0xf5c245);
 }
 function husbandry(){
  for(const s of sites.filter(s=>s.build===dairy||s.build===orchard)){
   const cows=s.build===dairy,id=cows?'clover':'apple',g=section(s.root,s.name);
   const house=group(g,-9,0,10,PI),barn=group(g,10,0,11,PI);
   crest(house,id,0,5.014,4.009,.751);
   for(const k of sides){
    silk(barn,k*3.378,3.136,4.367,id,.842,1.819);
   }
   const post=group(g,-2,0,-14,PI);
   box(post,bark,0,1.559,0,.148,2.693,.157);
   box(post,heart,0,2.578,0,1.199,.136,.162);
   crest(post,id,0,2.042,.149,.562);
   if(cows){
    for(const k of sides){
     const shelf=group(house,k*2.515,.84,4.113);
     box(shelf,heart,0,0,0,1.74,.146,.724);
     for(const j of sides)beam(shelf,bark,[j*.652,-.491,-.24],[j*.652,-.04,.302],.111,.111,4);
     for(let i=-1;i<=1;i++){
      const b=group(shelf,i*.551,.072,0);
      if(k<0){
       form(b,0x789499,[[0,.184,.184],[.076,.206,.206],[.447,.214,.214],[.548,.122,.122],[.638,.122,.122]],10);
       for(const y of [.086,.413])rod(b,slate,0,y,0,.219,.044,.219,10);
       rod(b,brass,0,.65,0,.153,.083,.086,8);
       for(const j of sides)link(b,slate,j*.21,.473,0,.077,.022);
      }else for(let j=0;j<2+(i===0);j++){
       rod(b,j%2?honey:0xedba59,0,.103+j*.184,0,.259,.184,.254,12);
       rod(b,0x994b28,0,.099+j*.184,0,.267,.043,.266,12);
      }
     }
    }
    const rack=group(g,4,.77,9,PI*.633);
    const churn=group(rack);
    rod(churn,heart,0,.414,0,.284,.85,.19,11);
    for(const y of [.105,.412,.759])rod(churn,iron,0,y,0,.298-.1*y,.052,.291-.1*y,11);
    rod(churn,heart,0,.892,0,.204,.062);
    rod(churn,bark,0,1.183,0,.036,.69);box(churn,bark,0,1.512,0,.324,.072,.077);
    for(const k of sides){
     const b=group(g,k*11,0,.453,PI);
     for(let i=-2;i<=2;i++)box(b,bark,i*.964,.441,.437,.128,.868,.079);
     for(const y of [.23,.706])box(b,heart,0,y,.477,4.22,.171,.12);
     icon(b,'clover',0,.47,.548,.49);
    }
   }else{
    // A seasonal fruit press sits on the end crate, next to the picker’s ladder.
    const b=group(g,-8,1.01,4.287,PI);
    box(b,heart,0,.055,0,.974,.176,.869);
    rod(b,bark,0,.402,0,.333,.573,.342,13);
    for(let i=0;i<13;i++){
     const stave=group(b,0,0,0,i*TAU/13);
     box(stave,heart,0,.399,.333,.144,.579,.062);
    }
    for(const y of [.232,.555])rod(b,iron,0,y,0,.385,.066,.384,14);
    for(const k of sides)box(b,bark,k*.426,.677,0,.103,1.191,.125);
    box(b,heart,0,1.244,0,1.047,.119,.162);
    rod(b,heart,0,.704,0,.334,.125);
    rod(b,iron,0,1.148,0,.063,.862);
    for(let j=0;j<7;j++)rod(b,0x7d6956,0,.809+.066*j,0,.079,.031,.081,8);
    box(b,heart,0,1.495,0,.841,.084,.093).rotation.y=.262;
    for(const k of sides){
     const t=group(g,k*6,0,-6,PI*k/2);
     for(const j of sides)beam(t,heart,[j*.35,.063,1.294],[j*.294,3.478,.074],.078,.078,4);
     for(let i=1;i<10;i++)box(t,heart,0,.34*i,1.309-.12*i,.796,.079,.107);
     for(const z of [-11,-6,-1])for(let i=0;i<9;i++){
      const a=i*2.36,r=1.818+.393*cos(i*4);
      ball(g,i%2?0xa42e1e:0xd19c32,k*6+r*sin(a),.108,z+r*cos(a),.135,.124,.144,rough);
     }
    }
    for(const k of sides)skep(house,k*2.615,.94,4.069);
    for(const k of sides)box(house,heart,k*2.615,.87,4.057,1.097,.151,.748);
    beeFlight([-11.53,1.556,5.813],3);
   }
  }
 }

 campCraft();villages();reedhavenCraft();farmCraft();husbandry();
 const alder=sites.find(s=>s.build===city).root;
 churchCraft(alder);marketCraft(alder);
 for(const side of sides)gatehouse(alder,side);
 for(const {root,g} of sections){
  pack(g);
  // Drop now-empty construction groups, leaving just the packed surfaces.
  function prune(node){
   for(const child of [...node.children])if(child.isGroup){
    prune(child);if(!child.children.length)child.removeFromParent();
   }
  }
  prune(g);root.visible=false;
 }
 animations.push(t=>{
  const p=worldTools.viewpoint;
  for(const {root,at,range,motions} of sections){
   root.visible=root.parent.visible&&abs(at.x-p.x)<range&&abs(at.z-p.z)<range;
   if(root.visible)for(const step of motions)step(t);
  }
 });
}


// These callbacks use Highvale's private layouts. The engine owns execution order.
installWorld({
 terrain:{water,shoals,placeWildlife,relief,siteGround,gradeLandmarks,pathMask,forestCover,wetland,pineBelt,
  riverX,roadDistance,footpath,clearing,gardenAt,landmarkAt,shoreline,fallsX,fallsZ},
 places:{sites,landmarks,settlementName,shelterAt,upperWalls:p=>towerAt(p)?.keep.spireWalls},
 acoustics(p,place){
  const scene=landmarkAt(p.x,p.z);
  if(scene?.build===graveyard)place.zone='graveyard';
  if(scene?.build===jetty&&Number.isFinite(landmarkFloor(p,-Infinity)))place.surface='wood';
  if(inGrotto(p))Object.assign(place,{zone:'cave',surface:'stone',shelter:.75,reverb:.64});
  if(place.site?.build===dairy)place.herd=dairyHerd;
 },
 persistence,
 drawScene:daylightPass({saturation:.95,exposure:1.10}),
 ambient:highvaleSound,
 story:{journalOffers:true,mountsQuest:questIndex('quiet-stable'),horseNames,horseIds,quests,journalEntries},
 trade:{goods,merchantCatalog,freight,services},
 beards,inns:new Set(['The Pine Marten','The Fox & Rose']),
 drivers,carriageLine,tradeRoad,
 nearTradeRoad:(x,z)=>x>=-285&&x<=170&&z>=-138&&z<=145,
 districtFor:role=>role==='camp'?districts.camp:role==='farmer'?districts.farm:districts.village,
 faceMeal(a,dt){
  if(a.area===districts.village)turn(a.body,0,a.body.position.z<16?-1:1,dt);
 },
 buildLandscape(){terrain();landscape(castle);camp();meadow()},
 registerSite(s){sites.push(s);additions.push(s)},
 populate(){population();settlements()},
 buildRoutes(){travelers();tradeTraffic();waterfall()},
 dailyWorld,encounters,placeFinds,
 buildLandmarks(){
  buildLandmarks();
  const initial=seed;
  dressHighvale();
  dressRosewatch();dressMeridian();
  silverwater();splitwatchRuins();oldHighvale();
  ladderLookout('South Ridge watch',-92.15,476.33,.65,0x12646a,{fenceSide:-1});
  seed=initial;
 },
 groundHeight(p){const tower=towerAt(p);return landmarkFloor(p,tower?tower.y+18:elevation(p.x,p.z))},
 cameraLimit,areaName,drawChart,destinations,openingShots,
 talk,meal,objective,onChest:()=>finish(questIndex('keepsake'))
});

if(!content)throw Error("World did not register");
bind();
}