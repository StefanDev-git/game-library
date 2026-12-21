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

// Bake the lunar seas, highlands and ray craters once in disc coordinates.
// This uses a private random stream so it never changes the map or its inhabitants.
function lunarRelief(){
 const random=worldRandom('lunar relief');
 const relief=texture(256,256,(c,w,h)=>{
  const raw=c.createImageData(w,h),pixels=raw.data;
  const seas=[[-.29,.34,.36],[-.62,.12,.27],[-.51,-.14,.21],[-.32,-.28,.17],
   [.17,.3,.2],[.35,.09,.21],[.59,-.06,.14],[.68,.23,.105],[.32,-.17,.095]];
  for(let i=0,k=0;i<h;i++)for(let j=0;j<w;j++,k+=4){
   const x=j*2/w-1,y=1-i*2/h,r=x*x+y*y;
   const stone=noise(x*11,y*11)+.69*noise(x*32,y*32)+.5*noise(x*89,y*89);
   let basin=-1;
   for(const [u,v,s] of seas)basin=max(basin,s-sqrt((x-u)**2+(y-v)**2));
   const sea=smooth(-.065,.047,basin+.094*stone+.1*noise(x*5,y*6));
   pixels[k]=pixels[k+1]=pixels[k+2]=216+22*stone-91*sea-21*r*r+47*smooth(.85,.98,r)+random(-13,13);
   pixels[k+3]=255;
  }
  c.putImageData(raw,0,0);
  for(let i=0;i<320;i++){
   const [x,y,r]=i===0?[109,210,4]:i===1?[88,112,4]:[random(0,w),random(0,h),random(.6,3)];
   if(i<2){
    c.strokeStyle='#ffffff3a';
    for(let j=0;j<52;j++){
     const a=random(0,TAU),length=random(16,87);
     c.beginPath();c.moveTo(x,y);c.lineTo(x+length*cos(a),y+length*sin(a));c.stroke();
    }
   }
   c.fillStyle='#44445544';c.strokeStyle='#ffffff85';c.lineWidth=r*.38;
   c.beginPath();c.arc(x,y,r,0,TAU);c.fill();c.stroke();
  }
 },false);
 relief.colorSpace=T.NoColorSpace;
 return relief;
}

const moonDirection=V(...settings.moonlight).normalize();
function moonlitSky(dome){
 dome.renderOrder=10; // Depth-test against buildings and terrain before shading the sky.
 const material=dome.material,u=material.uniforms;
 u.relief={value:lunarRelief()};
 u.moon={value:moonDirection};
 u.horizon={value:world.fog.color};
 material.fragmentShader=`
  uniform float daylight,cloudCover,twilight,lightning,clock;
  uniform vec3 lightDir,horizon,moon;
  uniform sampler2D clouds,relief;
  varying vec3 dir;

  float field(vec2 p){return texture2D(clouds,p).r-.5;}
  float stars(vec3 d){
   vec2 p=d.xz/(1.+d.y)*94.;
   vec3 s=fract(floor(p).xyx*vec3(.1031,.1030,.0973));
   s+=dot(s,s.yzx+33.33);
   s=fract((s.xxy+s.yzz)*s.zyx);
   vec2 delta=fract(p)-.15-.7*s.xy;
   return smoothstep(.91,1.,s.z)*exp(-dot(delta,delta)*240.);
  }

  void main(){
   vec3 d=normalize(dir);
   float h=max(d.y,0.);
   vec3 sky=horizon;
   if(h>0.){

    float r=length(d-moon),limb=max(0.,r-.054);
    float glow=1./(1.+r*r*22.);
    vec3 silver=vec3(.43,.74,1.1);
    vec3 night=mix(vec3(.018,.04,.087),vec3(.004,.012,.033),smoothstep(.0,.68,h));
    night+=silver*(.078*glow*glow+.35*exp(-limb*23.)+.4*exp(-limb*120.));
    night+=vec3(.12,.19,.27)*stars(d)*smoothstep(.11,.38,r);
    if(r<.06&&daylight<1.){
     vec3 east=normalize(cross(moon,vec3(0.,1.,0.)));
     vec2 uv=vec2(dot(d,east),dot(d,cross(east,moon)))/.108+.5;
     float rock=texture2D(relief,uv).r;
     vec3 disc=vec3(.73,.92,1.16)*(.04+rock)+vec3(0.,.03,.10);
     night=mix(night,disc,1.-smoothstep(.053,.055,r));
    }

    float sun=max(dot(d,lightDir),0.);
    vec3 day=mix(vec3(.51,.68,.85),vec3(.067,.18,.41),smoothstep(.02,.78,h));
    day+=vec3(1.,.88,.64)*(.55*pow(sun,60.)+1.9*pow(sun,1700.));
    sky=mix(night,day,daylight);

    // Tilt and shear two wind layers. The higher, softer one also bends the
    // lower cloud fronts, which stretch into bands towards the horizon.
    vec2 plane=d.xz/(h+.35);
    vec2 p=plane*vec2(.34,.255)+vec2(.0,-.055)-vec2(clock*.0016,clock*.00023);
    vec2 q=mat2(.85,.53,-.53,.85)*p+vec2(.21,.62);
    float veil=field(q*1.52+vec2(clock*.0009,.0));
    p+=.068*vec2(veil,field(q*1.8));
    float body=.49*field(p)+.54*field(q*2.7)+.41*field(p*6.7);
    float detail=.23*field(q*14.1)+.12*field(p*32.)+.06*field(q*63.);
    float wet=clamp(cloudCover,0.,1.);
    float opening=(1.-smoothstep(.026,.083,r+.15*detail))*(1.-daylight);
    float depth=body+detail+.13+.12*wet-.28*opening-${(content.fairSky??0).toFixed(3)}*daylight*(1.-wet);
    float cover=smoothstep(-.1,.10,depth)*(1.-.94*opening);
    float edge=1.-smoothstep(-.052,.19,depth);
    float scatter=glow*(.11+.89*glow);
    vec2 shift=normalize(moon.xz/(moon.y+.35)-plane+vec2(.0001))*.005;
    float light=.41*(field(p*6.7)-field((p+shift)*6.7))+
                .12*(field(p*32.)-field((p+shift*.5)*32.));
    float tops=smoothstep(.02,.153,light+.23*detail);

    vec3 shade=mix(vec3(.044,.082,.139),vec3(.006,.014,.032),smoothstep(-.04,.32,depth));
    shade+=silver*scatter*(.022+edge*.32+tops*.33)*(.64+veil*.4);
    shade+=silver*.064*tops*(.25+.75*edge);
    shade+=silver*exp(-limb*34.)*(.06+.56*edge+.25*tops);
    vec3 lit=mix(vec3(.76,.83,.94),vec3(.105,.15,.22),smoothstep(-.16,.5,depth));
    lit+=vec3(1.,.86,.68)*pow(sun,8.)*(.12+.46*edge);
    sky=mix(sky,mix(shade,lit,daylight),cover);

    // Low scud catches the light as it crosses the limb of the moon.
    float wisp=field(p*4.4-vec2(clock*.003,0.))+.55*field(q*10.4)-1.8*detail;
    float scud=smoothstep(.09,.4,wisp)*smoothstep(.021,.055,r)*glow;
    sky=mix(sky,vec3(.09,.16,.24),scud*.68*(1.-daylight));
    sky=mix(sky,mix(vec3(.026,.05,.1),vec3(.28,.39,.5),daylight),wet*.37);
    sky=mix(sky,vec3(.69,.31,.23),twilight*.54*exp(-h*4.));
    sky+=lightning*vec3(.29,.34,.41)*(.5+cover);
    sky=mix(horizon,sky,smoothstep(.0,.178,h));
   }
   gl_FragColor=vec4(sky,1.);
   #include <colorspace_fragment>
  }
 `;
 material.needsUpdate=true;
}
function moonlitClimate(c){
 const night=1-c.day,clouds=c.rain+.54*c.mist,flash=lightning.value;
 if(!night)return;
 c.direction.lerp(moonDirection,night).normalize();
 sun.position.copy(worldTools.viewpoint).addScaledVector(c.direction,45);
 sun.color.lerp(C(0xa6cfff),night);
 sun.intensity=mix(sun.intensity,1.75*(1-.63*clouds)+flash*1.4,night);
 c.ambient.color.lerp(C(0x91b3da),night);
 c.ambient.groundColor.lerp(C(0x5c536b),night);
 c.ambient.intensity=mix(c.ambient.intensity,.89-.23*c.storm+.68*flash,night);
 c.fill.color.lerp(C(0xaac6e8),night);
 c.fill.intensity=mix(c.fill.intensity,.26,night);
 world.fog.color.lerp(C(0x617f9f).lerp(C(0x8eabc0),.67*c.mist).lerp(C(0x425974),c.rain),night);
 world.fog.density=mix(world.fog.density,.0044+.0021*c.rain+.013*c.mist,night);
}

// A soft veil of drifting mist. One small alpha map and one instanced draw,
// with each vertical plane facing the viewer and fading at close range.
function groundMist(banks){
 const material=new T.ShaderMaterial({
  transparent:true,depthWrite:false,side:T.DoubleSide,
  uniforms:{clouds:{value:cloudMap},wind:skyState.gust,light:skyState.daylight,
   vapour:skyState.cloudCover,tint:{value:world.fog.color}},
  vertexShader:`
   varying vec2 v;varying float distanceToEye,offset;
   void main(){
    vec4 centre=instanceMatrix*vec4(0.,0.,0.,1.);
    vec4 p=modelViewMatrix*centre;
    p.xy+=position.xy*vec2(instanceMatrix[0][0],instanceMatrix[1][1]);
    v=uv;distanceToEye=length(p.xyz);offset=centre.z*.17;
    gl_Position=projectionMatrix*p;
   }`,
  fragmentShader:`
   uniform sampler2D clouds;
   uniform float wind,light,vapour;
   uniform vec3 tint;
   varying vec2 v;varying float distanceToEye,offset;
   void main(){
    vec2 p=v*vec2(.65,.17)+vec2(offset-.008*wind,offset*.57);
    float n=texture2D(clouds,p).r+.36*texture2D(clouds,p*3.1+wind*.002).r;
    vec2 q=2.*v-1.;q.y+=.58*(n-.69);
    float a=pow(max(0.,1.-dot(q,q)),2.)*smoothstep(.42,.91,n)*smoothstep(5.,17.,distanceToEye);
    gl_FragColor=vec4(tint*1.64,a*(.55+.18*vapour-.23*light));
    #include <colorspace_fragment>
   }`
 });
 const fog=new T.InstancedMesh(plane,material,banks.length);
 banks.forEach(([x,y,z,w,h],i)=>fog.setMatrixAt(i,new T.Matrix4().makeScale(w,h,1).setPosition(x,y,z)));
 fog.frustumCulled=false;fog.name='Ground mist';world.add(fog);
}
function emberLight(g,x,y,z,intensity,reach){
 const light=add(g,new T.PointLight(0xff963b,intensity,reach,1.67),x,y,z);
 const phase=x*3+z*.17;
 animations.push(t=>{
  const flicker=reducedMotion.matches?0:.049*sin(9*t+phase)+.031*sin(17*t+phase*2);
  light.intensity=intensity*(1-.69*climate.day+flicker);
 });
 return light;
}


{
// Harthwick • local material workshop. Colour and relief are drawn together
// so the mortar, iron pits, saw marks and leather pores catch the same light.
const H=worldRandom('Harthwick'),choice=a=>a[floor(H(0,a.length))];
const finishMaps={}, swatches=new Map();
function makeFinish(name,size,metres,roughness,metalness,depth,paint){
 const data=new Uint8ClampedArray(size*size*4),relief=new Float32Array(size*size),normal=new Uint8Array(data.length);
 const mask=size-1;
 const die=worldRandom('pigment-'+name);
 const table=Float32Array.from({length:65536},()=>die(-1,1));
 function n(x,y,w,h=w){
  const u=x*w,v=y*h,i=floor(u),j=floor(v),a=smooth(0,1,u-i),b=smooth(0,1,v-j);
  const x0=i&(w-1),x1=(i+1)&(w-1),y0=(j&(h-1))*256,y1=((j+1)&(h-1))*256;
  return mix(mix(table[y0+x0],table[y0+x1],a),mix(table[y1+x0],table[y1+x1],a),b)
 }
 let index=0;
 function put(r,g,b,z){
  const k=index*4;data[k]=r;data[k+1]=g;data[k+2]=b;data[k+3]=255;relief[index++]=z
 }
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=x/size,v=y/size;
  const grain=die(-1,1),base=n(u,v,4)+n(u,v,8)*.55+n(u,v,16)*.31;
  const chips=n(u,v,32)+n(u,v,64)*.72+n(u,v,128)*.51+grain*.25;
  paint(u,v,base,chips,grain,n,put)
 }
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const i=y*size+x,k=i*4;
  const dx=(relief[y*size+((x-1)&mask)]-relief[y*size+((x+1)&mask)])*depth;
  const dy=(relief[((y-1)&mask)*size+x]-relief[((y+1)&mask)*size+x])*depth;
  const norm=127/sqrt(dx*dx+dy*dy+1);
  normal[k]=128+dx*norm;normal[k+1]=128+dy*norm;normal[k+2]=128+norm;normal[k+3]=255;
 }
 function make(pixels,color){
  const tex=new T.DataTexture(pixels,size,size);
  if(color)tex.colorSpace=T.SRGBColorSpace;
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.generateMipmaps=true;
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.anisotropy=4;tex.needsUpdate=true;
  return tex;
 }
 finishMaps[name]={map:make(new Uint8Array(data.buffer),true),normalMap:make(normal,false),roughness,metalness,metres};
}
function dye(name,color=0xffffff){
 const id=name+color;
 if(!swatches.has(id)){
  const {metres,...maps}=finishMaps[name];
  const m=new T.MeshStandardMaterial({...maps,color,side:T.DoubleSide});
  m.userData.finish=name;m.userData.metres=metres;
  swatches.set(id,m);
 }
 return swatches.get(id);
}
function makeSurfaces(){
 const hash=(i,j)=>{let a=Math.imul(i+72,23693)^Math.imul(j+39,218913);a=Math.imul(a^(a>>>13),1125177);return ((a^(a>>>16))>>>0)/4294967296};
 for(const paving of [true,false]){
  const rows=paving?13:10,cols=paving?11:5;
  const edges=Array.from({length:rows},(_,j)=>Array.from({length:cols+1},(_,i)=>i+(i&&i<cols?hash(i,j)*.56-.28:0)));
  makeFinish(paving?'cobble':'masonry',1024,paving?4.7:3.35,.86,0,2.1,(u,v,p,c,g,n,put)=>{
   let yy=v*rows+n(u,v,8)*.091+c*.022,xx=u*cols+n(u,v,16)*.092+c*.023;
   const j=(floor(yy)+rows)%rows;
   xx=(xx+cols+.51*(j%2)+.18*hash(j,3))%cols;
   const row=edges[j];let i=0;while(xx>row[i+1])i++;
   const r=hash(i,j),b=hash(j*30,i+22),x=min(xx-row[i],row[i+1]-xx),y=abs(yy-floor(yy)-.5);
   const rad=paving?.159+r*.183:.039+r*.055;
   const a=rad-x,d=y-.5+rad;
   const q=-(min(0,max(a,d))+hypot(max(0,a),max(0,d)))+.012*g;
   const joint=smooth(-.024,.048,q),lip=smooth(.02,.155,q);
   const lichen=smooth(.27,.96,n(u,v,8)+c*.27-.66*lip);
   const grain=n(u,v,256)*7;
   const tone=mix(91+12*p+19*c,143+31*(r-.5)+22*p+18*c+grain,joint)*(.872+.128*lip)+g*17;
   const ochre=(b-.5)*23+lichen*8;
   put(tone+ochre-13*lichen,tone-1+ochre*.32-8*lichen,tone-6-ochre*.46-21*lichen,joint*.25+lip*.17+q*.095+c*.05+g*.022+g*grain*.001)
  });
 }
 makeFinish('timber',512,1.58,.78,0,1.15,(u,v,p,c,g,n,put)=>{
  const x=u+.009*n(u,v,4,8)+.004*n(u,v,16,4)+.003*p;
  const line=n(x,v,128,4),grain=n(x,v,256,16),wave=sin(349*x+.71*line+2.2*n(x,v,32,8));
  const split=smooth(.49,.86,line+grain*.24)*smooth(-.8,.21,c+p*.5);
  const a=144+28*p+17*grain+17*line+13*c+13*wave+g*14-55*split;
  put(a*1.044,a*.926+5*p,a*.81+9*p,c*.056+line*.06+grain*.037+wave*.054-.19*split+g*.016)
 });
 makeFinish('shake',512,2.46,.86,0,2,(u,v,p,c,g,n,put)=>{
  const yy=v*9+n(u,v,8)*.033,j=(floor(yy)+9)%9,xx=u*13+.51*(j%2)+c*.025;
  const k=(floor(xx)+13)%13,x=xx-floor(xx)-.5;
  const low=.07+hash(k,j)*.08+.12*x*x*4;
  const z=yy-floor(yy),y=z<low?1+z-low:z-low,w=z<low?j-1:j;
  const delta=z<low?.5-abs(x):abs(x);
  const seam=smooth(.499,.43,delta),edge=1-smooth(.91,1,y),r=hash(k,(w+9)%9);
  const curl=.86+.14*cos(delta*6),streak=n(u,v,256,16);
  const a=(161+24*p+15*c+36*(r-.5)+10*g+12*streak)*(.48+.52*seam*edge)*curl*(1-.18*y);
  put(a,a*.856,a*.605+4*p,.24*seam+.22*edge+.41*(1-y)+streak*.046+c*.02)
 });
 for(const [id,m,rough,metal] of [['sand',2.4,.94,0],['stone',1.22,.84,0],['iron',.59,.43,.58],['hide',.41,.7,0],['linen',.62,.92,0],['locks',.21,.78,0],['skin',.29,.74,0]]){
  makeFinish(id,256,m,rough,metal,.82,(u,v,p,c,g,n,put)=>{
   const fiber=id==='locks'?n(u,v,128,4)*38+n(u,v,16,2)*19:id==='linen'?(sin(597*u)+sin(597*v))*11:0;
   const pit=smooth(.58,1.16,c+.38*p);
   const a=id==='skin'?211+13*p+11*c+7*g:id==='sand'?127+20*p+16*c+g*23:182+23*p+19*c+g*18+fiber-24*pit;
   const factor=id==='skin'?.16:id==='sand'?1.5:1;
   put(a,a*.982,a*.942,(fiber*.003+c*.058+g*.034-.11*pit)*factor)
  })
 }
}

// Batch rigid geometry in the local frame of each building or moving joint.
// Box UVs run along the grain. Colour variation stays in vertex colours.
const timber=c=>dye('timber',c),stone=c=>dye('stone',c),steel=c=>dye('iron',c),skin=c=>dye('skin',c);
let beamWood,sunWood,blackOak,rock,cutStone,capStone,planks,shingle,silver,forged,gilt;
function workshop(){
 makeSurfaces();
 beamWood=timber(0x958477);sunWood=timber(0xc9ad89);blackOak=timber(0x635b57);
 rock=dye('masonry',0xbbb9b6);cutStone=stone(0xbab9b5);capStone=stone(0xdfd7c7);
 planks=timber(0xccbeb2);shingle=dye('shake',0xd4c59f);
 silver=steel(0xd7d5cb);forged=steel(0x645c54);gilt=steel(0xffb955);
}
const joinedSurfaces=new Map();
function join(g,shadows=true,cell=0){
 g.updateWorldMatrix(true,true);
 const inv=g.matrixWorld.clone().invert(),parts=new Map(),tmp=V(),mm=new T.Matrix4(),nm=new T.Matrix3(),clear=[];
 g.traverse(o=>{
  const m=o.material;
  if(!o.isMesh||!m?.userData.finish||m.vertexColors)return;
  // Split widely scattered props into local batches, leaving buildings intact.
  let id=m.userData.finish;
  const wood=id==='timber',size=m.userData.metres;
  mm.multiplyMatrices(inv,o.matrixWorld);
  if(cell)id+='.'+floor(mm.elements[12]/cell)+'.'+floor(mm.elements[14]/cell);
  if(!parts.has(id))parts.set(id,{m,pos:[],uv:[],normal:[],colors:[],ix:[]});
  const {pos,uv,normal,colors,ix}=parts.get(id),geo=o.geometry,att=geo.attributes,start=pos.length/3;
  nm.getNormalMatrix(mm);
  for(let i=0;i<att.position.count;i++){
   tmp.fromBufferAttribute(att.position,i).applyMatrix4(mm);
   pos.push(tmp.x,tmp.y,tmp.z);
   const v=o.userData.ground?mix(.38,1,smooth(-.04,.86,tmp.y)):1;
   colors.push(m.color.r*v,m.color.g*v,m.color.b*v);
   tmp.fromBufferAttribute(att.normal,i).applyNormalMatrix(nm);normal.push(tmp.x,tmp.y,tmp.z);
   const a=att.uv?.getX(i)??0,b=att.uv?.getY(i)??0;
   if(geo===cube){
    const {x,y,z}=o.scale,w=i<8?z:x,h=i>=8&&i<16?z:y;
    const turn=wood&&w>h;
    uv.push((turn?b*h:a*w)/size+ (o.userData.seed||0),(turn?a*w:b*h)/size);
   }else uv.push(a,b);
  }
  if(geo.index)for(const j of geo.index.array)ix.push(start+j);
  else for(let j=0;j<att.position.count;j++)ix.push(start+j);
  clear.push(o);
 });
 for(const o of clear)o.removeFromParent();
 for(const {m,pos,uv,normal,colors,ix} of parts.values()){
  // Tint is baked into the vertices. Reuse an identical surface across
  // buildings, except the cobbles which have their own road shader.
  const finish=m.userData.finish,inside=finish==='amber'&&g.userData.interior;
  const key=inside?'skylight':finish;
  let material=joinedSurfaces.get(key);
  if(!material){
   material=m.clone();material.color.setHex(0xffffff);material.vertexColors=true;
   if(finish!=='cobble')joinedSurfaces.set(key,material);
   if(inside){
    material.emissive.setHex(0xc9dcdf);
    animations.push(()=>material.emissiveIntensity=.041+.821*climate.day*(1-.64*climate.rain));
   }else if(finish==='amber')animations.push(()=>material.emissiveIntensity=.59*(1-climate.day)+.09*climate.rain);
  }
  const piece=mesh(g,geo(pos,ix,uv,colors,normal),material,0,0,0,shadows);
  piece.name=g.name+' · '+m.userData.finish;
 }
 return g;
}
function block(g,m,x,y,z,w,h,d){
 const o=box(g,m,x,y,z,w,h,d);
 o.userData.seed=m.userData.finish==='timber'?H():0;
 o.userData.ground=y-h/2<.1&&h>.8;
 return o;
}
function strut(g,m,a,b,w,d=w){
 const mid=V(...a).lerp(V(...b),.5),v=V(...b).sub(V(...a));
 const o=block(g,m,mid.x,mid.y,mid.z,w,v.length(),d);
 o.quaternion.setFromUnitVectors(V(0,1,0),v.normalize());
 return o;
}
function patch(g,m,points,us=1,vs=1){
 return mesh(g,geo(points.flat(),[0,1,2,0,2,3],[0,0,us,0,us,vs,0,vs]),m);
}
const pair=[-1,1];
function lowWall(g,x,z,width,depth,top){
 block(g,rock,x,top/2-.06,z,width,top+.12,depth);
 block(g,cutStone,x,top,z,width+.15,.14,depth+.13);
 solid(g,x,z,width,depth,top+.07);
}
const contactMap=()=>texture(128,128,(c,w,h)=>{
 const shade=c.createRadialGradient(64,64,0,64,64,64);
 for(const [k,a] of [[0,.96],[.44,.75],[.69,.32],[.88,.069],[1,0]])shade.addColorStop(k,'rgba(255,255,255,'+a+')');
 c.fillStyle=shade;c.fillRect(0,0,w,h)
},false);
let darkMap;
function contact(g,x,z,w,d,a=.58,y=.013){
 darkMap??=contactMap();
 const m=new T.MeshBasicMaterial({map:darkMap,color:0x120e0a,transparent:true,opacity:a,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
 const o=shaped(g,plane,m,x,y,z,w,d,1,false);o.rotation.x=-PI/2;return o;
}
function facet(g,m,x,y,z,w,h,d,level=rough){
 const o=ball(g,m,x,y,z,w,h,d,level);
 o.rotation.set(H(-.2,.2),H(-PI,PI),H(-.14,.14));return o
}
function boss(g,m,x,y,z,r){
 return ball(g,m,x,y,z,r,r,r*.49,rough)
}
function braid(g,x,y,z,len,w,m){
 // Twinned, crossing ribbons recessed into the oak lintels.
 for(const s of pair){
  let a;
  const ends=round(len/(w*1.6))*6;
  for(let i=0;i<=ends;i++){
   const k=i*PI/3,b=[x-len/2+len*i/ends,y+s*w*.32*sin(k),z+s*w*.068*cos(k)];
   if(i)strut(g,m,a,b,w*.116,w*.105);a=b;
  }
 }
}

// Sawn planks, pegged knee braces and projecting gables. Local +Z faces the street.
function joist(g,x,y,z,h,w=.246){
 block(g,beamWood,x,y+h/2,z,w,h,w);
 for(const end of [y+.09,y+h-.09]){
  block(g,blackOak,x,end,z,w+.096,.205,w+.084);
  block(g,sunWood,x,end+.02,z,w+.109,.052,w+.091);
 }
}
// Keep the glowing panes in one batch per building, separate from the
// unlit leadwork. The glass remains dark at midday and warms at dusk.
let amberWindow;
function lattice(g,x,y,z,w,h,lit=false){
 const pane=group(g,x,y,z);
 block(pane,blackOak,0,0,0,w+.18,h+.2,.14);
 if(!amberWindow){
  amberWindow=dye('iron',0xb87939).clone();
  amberWindow.userData.finish='amber';
  amberWindow.emissive.setHex(0xff8e2c);
  amberWindow.emissiveIntensity=0;
 }
 const glass=lit?amberWindow:steel(0x515557);
 block(pane,glass,0,0,.076,w,h,.032);
 for(const k of pair){
  block(pane,beamWood,k*w/2,0,.112,.089,h+.22,.118);
  block(pane,sunWood,0,k*h/2,.137,w+.32,.1,.23);
  for(let b=-h/2-w/2+.24;b<h/2+w/2;b+=.23){
   const a=max(-w/2,-h/2-b),e=min(w/2,h/2-b);
   if(a<e)strut(pane,forged,[a*k,a+b,.112],[e*k,e+b,.112],.018,.016);
  }
  block(pane,blackOak,k*w*.255,0,.14,.044,h,.088);
 }
 block(pane,beamWood,0,0,.146,.069,h,.094);
 block(pane,beamWood,0,.12,.146,w,.061,.092);
}
const stairRun=.353;
function stairs(g,w,n,x,z,step=.167){
 // Each walking surface belongs to the paving alone. Recess the riser
 // under the nosing, with a shallow bed visible in the joints.
 const slab=.086,lip=.027,bottom=-.06;
 for(let i=0;i<n;i++){
  const y=(n-i)*step,front=z+(i+1)*stairRun;
  const bed=y-slab+.008;
  block(g,rock,x,(bed+bottom)/2,front-stairRun/2-lip,w-.036,bed-bottom,stairRun);
  for(let j=0;j<4;j++){
   const finish=stone(choice([0xd7d1c7,0xbfbeba,0xcac5be]));
   block(g,finish,x+(j-1.5)*w/4,y-slab/2,front-(stairRun+lip)/2,w/4-.014,slab,stairRun+lip);
  }
 }
}
function gable(g,x,z,base,span,rise,back,rich){
 const f=group(g,x,base,z),r=span/2,over=.28;
 const l=hypot(r,rise);
 const tim=rich?sunWood:beamWood;
 // Dark backing is visible in the vertical joints.
 mesh(f,geo([-r,0,0,r,0,0,0,rise,0],[0,1,2],[0,0,span/2,0,r/2,rise/2]),blackOak);
 const count=round(r/.18);
 for(let i=-count+1;i<count;i++){
  const w=r/count,h=rise*(1-(abs(i)+.35)/count);
  block(f,timber(choice([0xa79983,0x94897c,0xa99074,0x847c71])),i*w,h/2,.036,w*.957,h,.078);
 }
 for(const s of pair){
  const k=s*(r+over),b=-rise*over/r;
  patch(f,shingle,[[k,b,.47],[k,b,-back],[0,rise,-back],[0,rise,.47]],(back+.47)/2.46,(l+.38)/2.46);
  strut(f,blackOak,[k,b,.44],[0,rise,.44],.31,.27);
  strut(f,tim,[k,b,.59],[0,rise,.59],.176,.106);
  strut(f,beamWood,[k,b,-back],[k,b,.61],.15,.167);
  strut(f,beamWood,[k,b,.1],[0,rise,.1],.21,.22);
  strut(f,tim,[s*r*.88,.04,.131],[s*r*.12,rise*.46,.131],.12,.135);
  if(rich){
   strut(f,tim,[-s*.16,rise-.25,.518],[s*.38,rise+.48,.518],.16,.19);
   const p=[s*.38,rise+.46,.518];
   beam(f,tim,p,[s*.604,rise+.49,.518],.114,.044,6);
   boss(f,gilt,s*.37,rise+.45,.619,.049);
   for(let j=0;j<7;j++)boss(f,forged,s*r*(j+.65)/7,rise*(1-(j+.65)/7),.658,.035);
  }
 }
 block(f,blackOak,0,rise,(.54-back)/2,.208,.208,back+.67);
 block(f,beamWood,0,0,.157,span+.27,.211,.342);
 block(f,tim,0,rise*.48,.139,.174,rise*.97,.187);
 if(!rich&&r<1.6){
  strut(f,blackOak,[-.62,.24,.252],[.62,.24,.252],.111,.094);
  for(const k of pair)strut(f,sunWood,[0,.24,.204],[k*r*.427,rise*.55,.204],.099,.071)
 }
 if(rich){
  lattice(f,0,rise*.416,.208,max(.54,r*.52),rise*.45);
  for(const s of pair)block(f,beamWood,s*r*.5,rise*.231,.192,.15,rise*.49,.14);
  block(f,blackOak,0,.043,.363,span,.226,.069);
  braid(f,0,.044,.409,span*.96,.185,sunWood);
 }
}
function hall(x,z,angle,w,d,h,style,y=0){
 const g=group(world,x,y,z,angle);g.name=style;
 const chief=style==='Guildhall',base=chief?.88:.51,r=w/2,rise=d*(chief?.418:.514);
 const wall=choice([0xbeb9a3,0xd8c6a9,0xc3b89e,0xd3c5a7]);
 block(g,rock,0,base/2-.12,-d/2,w+.18,base+.14,d+.28);
 block(g,cutStone,0,base-.09,-d/2,w+.26,.164,d+.29);
 if(chief)guildShell(g,w,d,h,base,stone(wall));
 else townShell(g,w,d,h,base,stone(wall),style);
 const eave=h-.196;
 for(const s of pair){
  const a=-d/2+s*(d/2+.56);
  patch(g,shingle,[[-r-.4,eave,a],[r+.4,eave,a],[r+.4,h+rise,-d/2],[-r-.4,h+rise,-d/2]],(w+.8)/2.46,hypot(rise+.196,d/2+.56)/2.46);
  block(g,blackOak,0,eave-.071,a,w+1,.191,.21);
  const end=group(g,s*r,0,-d/2,s*PI/2);
  gable(end,0,0,h,d,rise,.12,false);
  for(const j of [-1,0,1])joist(end,d*.473*j,base,.084,h-base);
  for(const k of pair){
   lattice(end,k*d*.23,base+1.52,.042,.98,1.27,k<0);
   strut(end,beamWood,[k*d*.488,base,.069],[k*d*.24,h-.19,.069],.174,.154);
  }
  block(end,beamWood,0,h-.097,.081,d,.317,.18);
 }
 block(g,blackOak,0,h+rise,-d/2,w+1.2,.254,.258);
 for(const face of [0,1]){
  const front=group(g,0,0,-d*face,face*PI);
  const bays=max(3,round(w/5)*2+1),bay=w/bays;
  const gate=chief&&!face?bays-2:floor(bays/2);
  for(let i=0;i<=bays;i++){
   const u=i*bay-r;
   joist(front,u,base,.093,h-base-.096);
   for(const s of pair)if(i+(s-1)/2>=0&&i+(s-1)/2<bays){
    if(face||i+(s-1)/2!==gate)strut(front,beamWood,[u,base+.45,.089],[u+s*bay*.42,h-.21,.089],.16,.15);
    strut(front,beamWood,[u,h-.96,.19],[u+s*.49,h-.24,.19],.13,.14);
   }
   if(i===bays)continue;
   const a=u+bay*.5;
   if(i===gate&&!face){
    const port=group(front,a,0,.05);
    block(port,rock,0,base/2,.5,bay+.44,base,.946);
    block(port,capStone,0,base-.035,.5,bay+.5,.115,1.02);
    if(chief){
     for(const k of pair)joist(port,k*1.135,base,.17,2.52,.194);
     block(port,blackOak,0,base+2.55,.18,2.44,.227,.28);
     braid(port,0,base+2.55,.34,2.3,.174,sunWood);
    }
    const steps=chief?5:3;
    stairs(port,bay+.6,steps,0,1,base/steps);
    const [ex,ez]=point(port,0,0);
    stoops.push({x:ex,z:ez,c:cos(angle),s:sin(angle),half:(bay+.6)/2,n:steps,height:base,y});
    if(chief)gable(front,a,.94,h-.29,5.42,rise+.643,4.929,true);
    else if(w>7)gable(front,a,.53,h-.27,3.33,rise*.89,3.32,true);
   }else{
    lattice(front,a,base+1.47,.182,bay*.495,1.335,i%3===0);
    if(chief&&!face&&i<gate-1&&i>0)gable(front,a,.5,h-.05,bay*.75,rise*.559,d*.329,false);
   }
  }
  for(const y of [base+.195,h-.331,h-.09]){
   if(!face&&y<base+.3){
    for(const k of pair){
     const x=(gate+.5)*bay-r+k*1.04,end=k*(r+.15);
     block(front,beamWood,(x+end)/2,y,.102,abs(end-x),.184,.236);
    }
   }else block(front,beamWood,0,y,.102,w+.31,.184,.236);
  }
  for(let i=0;i<w*1.52;i++){
   const a=i/1.52-r;
   strut(front,blackOak,[a,h-.49,.11],[a,h-.244,.64],.126,.124);
  }
 }
 const stack=group(g,-r*.68,h+rise-.9,-d*.59);
 block(stack,rock,0,0,0,.91,3.38,.97);
 for(const y of [1.32,1.65])block(stack,cutStone,0,y,0,1.11,.16,1.15);
 for(const s of pair)rod(stack,stone(0x684d41),s*.222,1.83,0,.159,.39,.166,9);
 if(chief||style==='Highbank Mill'||style==='The Cider House')chimneyTrail(world,g,-r*.68,h+rise+1.12,-d*.59);
 contact(g,0,-.7,w*1.64,4.8,.72);
 join(g);
 return g;
}

// The guildhall shares its footprint and front stair with the market.
// The public chart is printed from the same relief canvas the player opens.
let guildRoom;
function guildShelter(p){
 return guildRoom&&within(guildRoom,p.x,p.z)&&p.y<7?guildRoom:null;
}
function guildShell(g,w,d,h,y,plaster){
 const bay=w/7,gate=2*bay,r=w/2;
 guildRoom=Object.assign(roomBox(g,0,-d/2,w,d+.14,y,h-y),{name:'Guildhall',roof:'shakes',gate,root:g});
 shelters.push(guildRoom);
 function wall(x,z,width,depth){
  block(g,plaster,x,(h+y)/2,z,width,h-y,depth);
  solid(g,x,z,width,depth,h);
 }
 wall(0,-d+.106,w,.31);
 for(const k of pair){
  wall(k*(r-.112),-d/2,.32,d+.18);
  const a=gate+k*1.04,b=k*r;
  wall((a+b)/2,-.083,abs(a-b),.247);
 }
 block(g,plaster,gate,h-.292,0,2.1,.585,.242);
}
function fitChartHouse(){
 const {root,gate,w:r,d,base}=guildRoom;
 const g=group(root,0,base,0);g.name='Hall of charts';
 const hinges=group(root,gate,base,.38);hinges.scale.y=.842;
 const doors=doubleDoor(hinges,0,1.016,true,'guildhall.front');
 const blue=dye('linen',0x225167),rust=dye('linen',0x8e3231);
 const paper=stone(0xffedb5),palette=[blue,rust,blackOak,beamWood,dye('linen',0x5e7951)];
 const rand=worldRandom('guild-archive');
 for(let i=0;i<32;i++)block(g,i%3?beamWood:sunWood,(i-15.5)*(2*r/32),-.03,-d,2*r/32-.006,.072,d*2);
 for(let i=-3;i<=3;i++){
  const x=i*r/3.5;
  for(const z of [-.307,-2*d+.35]){
   joist(g,x,0,z,2.94,.18);
   strut(g,beamWood,[x,2.26,z],[x,3.54,z+Math.sign(-d-z)*1.78],.15,.165);
  }
  block(g,blackOak,x,2.95,-d,.214,.201,2*d);
  for(const k of pair)strut(g,beamWood,[x,2.97,-d+k*d],[x,6.1,-d],.194,.153);
  block(g,sunWood,x,4.52,-d,.119,3.14,.122);
 }
 // Window seats and a lamp-lit aisle around the map table.
 for(const k of pair){
  const wall=group(g,k*(r-.29),0,-d,-k*PI/2);
  for(const z of [-1.77,1.77])lattice(wall,z,1.61,.062,1.23,1.62,true);
  villageSeat(g,k*(r-.87),-d,-k*PI/2,'guildhall.'+(k<0?'west':'east'));
  for(const a of [-2.49,.1,2.49])block(wall,blackOak,a,1.46,0,.151,2.92,.166);
  const lamp=group(g,k*3.1,0,-d);
  rod(lamp,forged,0,4.16,0,.024,3.58);
  hoop(lamp,gilt,0,2.46,0,.59,.049).rotation.x=PI/2;
  for(let i=0;i<6;i++){
   const x=.59*sin(i*PI/3),z=.59*cos(i*PI/3);
   if(i%2)beam(lamp,forged,[x,2.46,z],[0,3.7,0],.021);
   candle(lamp,x,2.475,z);
  }
  indoorLamp(lamp,new T.PointLight(0xffc079,8,7.36,1.5),0,2.39,0);
 }
 spindleRunner(g,gate,.014,-3.85,11);
 // The stove and atlas of bound surveys occupy the north wall.
 spindleHearth(group(g,-3,0,-3.63));
 const cases=group(g,0,0,-7.21);
 for(const x of [-2.79,-.67,1.45]){
  block(cases,blackOak,x,1.34,-.13,2.11,2.62,.26);
  for(let j=0;j<=5;j++){
   const y=.18+.478*j;
   block(cases,beamWood,x,y,0,2.12,.071,.51);
   if(j===5)continue;
   for(let i=0;i<16;i++){
    const u=x-.89+i*.118,h=rand(.262,.413),cover=palette[floor(rand(0,palette.length))];
    block(cases,cover,u,y+.036+h/2,.089,.111,h,.26);
    for(const dy of [.09,h-.021])block(cases,gilt,u,y+dy,.221,.111,.023,.013);
   }
  }
  for(const k of pair)block(cases,sunWood,x+k*1.031,1.31,0,.085,2.66,.47);
 }
 solid(cases,-.67,0,6.44,.58,2.7,false);
 // A brass armillary above the cardinal rose turns once a day.
 const sky=group(g,gate,1.61,-7.25);
 block(sky,blackOak,0,0,-.17,3.11,2.84,.12);
 block(sky,blue,0,0,-.079,2.84,2.64,.08);
 for(let i=0;i<24;i++){
  const hour=group(sky);hour.rotation.z=i*PI/12;
  block(hour,gilt,0,1.054,.02,.055,i%3?.12:.29,.062);
 }
 for(let r of [.88,1.215])hoop(sky,gilt,0,0,.02,r,.036);
 const skyWheel=group(sky,0,0,.075);
 hoop(skyWheel,silver,0,0,0,.829,.024,.44).rotation.z=.62;
 hoop(skyWheel,gilt,0,0,0,.829,.024,.55).rotation.z=-.62;
 boss(skyWheel,gilt,0,.83,.046,.183);boss(skyWheel,silver,0,-.83,.043,.115);
 boss(skyWheel,sunWood,0,0,.073,.289);
 for(let k of pair)block(skyWheel,gilt,0,.411*k,0,.038,.861,.056);
 join(skyWheel);
 interact(sky,0,.74,1.78,'Read the guild clock',()=>displayMessage('Hall of charts',gameClock()+' · The gold sun marks the hour.')).furniture=true;
 const table=group(g,.31,0,-3.87);
 block(table,beamWood,0,.855,0,3.81,.171,2.67);
 solid(table,0,0,3.81,2.67,1.04,false);
 for(const k of pair){
  for(const j of pair)joist(table,1.61*j,0,1.06*k,.8,.143);
  block(table,gilt,k*1.87,.944,0,.044,.032,2.68);
  block(table,gilt,0,.944,k*1.294,3.74,.032,.044);
  candle(table,k*1.68,.939,1.04);
  for(let j=0;j<4;j++)rod(table,paper,k*1.453,1.002,-.95+j*.164,.076,.6,.076,9).rotation.z=1.56;
  for(let j=0;j<3;j++)block(table,palette[j],k*1.51,.989+j*.089,.254,.49,.084,.524).rotation.y=j*.19;
  contact(table,k*1.5,0,1.1,3,.43,.015);
 }
 const parchment=new T.CanvasTexture(drawChart());parchment.colorSpace=T.SRGBColorSpace;parchment.anisotropy=4;
 const print=new T.MeshBasicMaterial({map:parchment,color:0xe6d6c6});
 shaped(table,plane,print,0,.951,0,2.36,2.36,1,false).rotation.x=-PI/2;
 const survey=interact(table,0,0,3.51,'Study the river map',openMap);
 survey.available=p=>guildShelter(p)===guildRoom;
 survey.furniture=true;
 join(g);pack(g);
 animations.push(()=>{
  const p=worldTools.viewpoint;
  g.visible=within(guildRoom,p.x,p.z,doors.open?22:5);
  if(g.visible)skyWheel.rotation.z=PI-climate.hour*TAU/24;
 });
}

// One local coordinate system per building. The origin is at the centre
// of the finished floor. +Z points straight out through the front door.
const townRooms=new Map();
const houseIds={
 'The Tannery':'tannery','Cooper’s Yard':'cooper','The Red Buck':'red-buck','The Weaver’s House':'weaver',
 'The Old Granary':'granary','Westgate Cottage':'cottage','The Chandlery':'chandlery','Riverside Stores':'stores',
 'Highbank Mill':'mill','The Cider House':'cider','Barley Barn':'barn'
};
// Rain calls this for every drop. Look up only the buildings in the
// local 8 m cell, then use the exact rotated wall and belfry footprints.
const roofCells=new Map();
const roofCell=(x,z)=>floor(x/8)+256*floor(z/8);
function buildingAt(x,z){
 const nearby=roofCells.get(roofCell(x,z));
 if(!nearby)return;
 for(const r of nearby){
  const b=r.shell,u=x-b.x,v=z-b.z;
  if(abs(u)>r.radius||abs(v)>r.radius||!within(b,x,z))continue;
  if(r.kind==='bell'&&abs(u*b.c-v*b.s)+abs(u*b.s+v*b.c)>r.w/Math.SQRT2)continue;
  return r;
 }
}
function roomCover(p){
 const room=buildingAt(p.x,p.z);
 if(room&&!(p.y>room.shell.base+room.h+1))return room.shell;
}
function openRoom(root,x,y,z,angle,w,d,h,id,name,kind='shop'){
 const entry=group(root,x,y,z,angle);
 // Keep the moving leaves and culled furniture out of exterior mesh batches.
 const shell=roomBox(entry,0,0,w,d+.08,0,h);
 const yaw=atan2(shell.s,shell.c);
 const g=group(world,shell.x,shell.base,shell.z,yaw);
 g.name=name+' interior';g.userData.interior=true;
 const at=(u,v)=>[shell.x+u*shell.c+v*shell.s,shell.z-u*shell.s+v*shell.c];
 Object.assign(shell,{name,roof:'shakes',kind,houseId:id});
 shelters.push(shell);
 const room={id,name,shell,entry,g,w,d,h,kind,yaw,at,radius:(w+d)*.5+.2,
  porch:at(0,d*.5+(kind==='shop'?2.63:1.75)),work:{x:0,z:0,face:PI,task:'working'},
  station(x,z,face,task){this.work={x,z,face,task}},
  inspect(x,z,label,message,range=1.6){
   const spot=interact(g,x,z,range,label,()=>displayMessage(name,typeof message==='function'?message():message,5));
   spot.furniture=true;
   return spot;
  }
 };
 if(townRooms.has(id)||!id)throw Error('Missing or duplicate interior '+name);
 townRooms.set(id,room);
 for(let i=floor((shell.x-room.radius)/8);i<=floor((shell.x+room.radius)/8);i++)
  for(let j=floor((shell.z-room.radius)/8);j<=floor((shell.z+room.radius)/8);j++){
   const key=roofCell(i*8,j*8);
   if(!roofCells.has(key))roofCells.set(key,[]);
   roofCells.get(key).push(room);
  }
 if(!labels.has(name))labels.set(name,id);
 return room;
}
function makeRoomWalls(room,plaster){
 const {entry:g,w,d,h}=room,a=w/2,b=d/2;
 function wall(x,z,width,depth){
  block(g,plaster,x,h*.5,z,width,h,depth);
  solid(g,x,z,width,depth,h);
 }
 wall(0,-b+.141,w,.3);
 for(const side of pair){
  wall(side*(a-.14),0,.31,d);
  wall(side*(a+1)*.5,b-.12,a-1,.29);
 }
 block(g,plaster,0,(h+2.42)/2,b-.113,2.01,h-2.42,.3);
}
function townShell(g,w,d,h,base,wall,name){
 const room=openRoom(g,0,base,-d/2,0,w,d,h-base,houseIds[name],name);
 makeRoomWalls(room,wall);
}
function fitDoors(room){
 const {shell,w,d,h,g,id,name,kind}=room;
 const hinges=group(world,shell.x,shell.base,shell.z,room.yaw);
 const porch=group(hinges,0,0,d*.5+.42);
 porch.scale.y=.847;
 room.door=doubleDoor(porch,0,.98,false,'house.'+id);
 const action=spots.find(a=>a.door===room.door);
 action.label=()=>((room.door.open||room.door.passing)?'Close doors':'Open doors')+' · '+name;
 action.available=p=>{
  const dx=p.x-shell.x,dz=p.z-shell.z;
  return abs(dx*shell.c-dz*shell.s)<1.49&&abs(p.y-shell.base)<1.28;
 };
 const frame=group(hinges,0,0,d/2);
 for(const k of pair){
  joist(frame,k*1.065,0,.075,2.56,.19);
  block(frame,blackOak,k*1.015,1.22,-.149,.148,2.44,.339);
  block(frame,gilt,k*1.062,.53,.18,.224,.042,.063);
 }
 block(frame,blackOak,0,2.6,.176,2.5,.409,.38);
 block(frame,sunWood,0,2.81,.191,2.61,.086,.454);
 block(frame,cutStone,0,.009,0,2.16,.06,.648);
 const plate=texture(512,80,(c,W,H)=>{
  c.fillStyle=kind==='tower'?'#422028':'#173e41';c.fillRect(0,0,W,H);
  c.lineWidth=3;c.strokeStyle='#e7b879';c.strokeRect(4,4,W-8,H-8);
  c.textAlign='center';c.textBaseline='middle';c.fillStyle='#ffecb3';c.font='bold 43px Georgia';
  c.fillText(name.toUpperCase(),W/2,H*.54,W-48);
  for(const x of [17,W-17]){c.beginPath();c.arc(x,H/2,4,0,TAU);c.fill()}
 },false);
 shaped(frame,plane,new T.MeshBasicMaterial({map:plate}),0,2.604,.385,2.38,.364,1,false);
 join(frame);
}
function lining(room){
 const {g,w,d,h,id,kind}=room;
 const a=w/2,b=d/2;
 const masonry=kind!=='shop'||id==='tannery'||id==='mill';
 room.shell.paving=masonry;
 const rows=Math.ceil(d/(masonry?.71:.317)),size=d/rows;
 if(kind==='bell'){
  rod(g,cutStone,0,-.054,0,3.06,.12,3.06,8).rotation.y=PI/8;
  return;
 }
 for(let j=0;j<rows;j++){
  const z=j*size-b+size/2;
  if(masonry){
   for(let x=-a+.05-(j%2)*.49;x<a-.05;x+=1.13){
    const l=max(x,-a+.05),r=min(x+1.13,a-.05);
    if(r-l>.05)block(g,stone([0x998e81,0xa99b86,0x868379][(j+floor((x+a)*2)+3)%3]),(l+r)/2,-.038,z,r-l-.018,.089,size-.014);
   }
  }else block(g,j%3?timber(0x9e7954):timber(0x92745c),0,-.041,z,w-.19,.088,size-.006);
 }
 if(kind==='shop'){
  // Wide tie beams and pegged braces run across the pitch of each roof.
  const bays=max(2,round(w/2.63));
  for(let i=0;i<=bays;i++){
   const x=(a-.39)*(i/bays*2-1);
   block(g,blackOak,x,h-.1,0,.185,.193,d-.47);
   for(const k of pair){
    strut(g,beamWood,[x,h-.04,k*(b-.24)],[x,h+d*.467,0],.16,.167);
    strut(g,sunWood,[x,h-.095,k*d*.23],[x,h+d*.21,0],.099,.14);
   }
  }
  for(const k of pair){
   const flank=group(g,k*(a-.304),0,0,-k*PI/2);
   for(const side of pair){
    joist(flank,side*(b-.36),0,0,h,.17);
    lattice(flank,side*d*.23,1.58,.052,.947,1.31,true);
   }
   for(const y of [.23,h-.183])block(flank,beamWood,0,y,0,d-.61,.215,.164);
   const end=group(g,0,0,k*(b-.292),k<0?0:PI);
   const n=max(3,round(w/5)*2+1),bay=w/n;
   block(end,beamWood,0,h-.196,.036,w-.56,.231,.177);
   for(const s of pair){
    const l=k===1?1.13:0;
    block(end,blackOak,s*(a-.29+l)/2,.195,.02,a-.29-l,.188,.132);
    strut(end,beamWood,[s*(a-.47),h-1.11,.114],[s*(a-1.53),h-.18,.114],.123,.112);
    for(const y of [h-.32,h-.96])boss(end,forged,s*(a-.47-(y-h+1.11)*1.14),y,.179,.033);
   }
   for(let i=0;i<n;i++){
    const u=(i-(n-1)/2)*bay;
    if(k>0&&abs(u)<1.2)continue;
    if(k<0&&abs(u)<.01)continue;
    lattice(end,u,1.52,.012,bay*.466,1.212,true);
    const post=u+(u>0?-1:1)*bay*.5;
    if(abs(post)>1.05)block(end,beamWood,post,(h-.18)/2,.006,.136,h-.18,.101);
   }
  }
  // Enclosed lamps hang from the tie beams, away from the work aisle.
  for(const s of pair){
   const x=s*(a-.39)*(bays%2?1/bays:2/bays),y=min(3.128,h-.72);
   const v=-b*.345;
   rod(g,forged,x,(y+.268+h-.12)/2,v,.016,h-.12-y-.268);
   lamp(g,x,y,v,1.23);
  }
 }else block(g,blackOak,0,h,0,w,.19,d);
}
function fitTown(){
 const original=seed;
 for(const room of townRooms.values()){
  const {g,id,kind}=room;
  fitDoors(room);
  const from=spots.length;
  lining(room);
  if(kind!=='shop')fitWatch(room);
  else if(['tannery','cooper','red-buck','weaver'].includes(id))furnishMarketRoom(room);
  else furnishOuterRoom(room);
  // A workbench or seat against the wall must never be selectable from outside.
  for(const spot of spots.slice(from)){
   const active=spot.available;
   spot.available=p=>roomCover(p)===room.shell&&(!active||active(p));
  }
  join(g);pack(g);
  room.lamp=g.localToWorld(V(0,min(2.81,room.h-.51),-.38));
 }
 seed=original;
 // Keep one warm fill in the scene. The number of shader lights stays
 // constant while the player moves through doorways and crowded streets.
 const fill=add(world,new T.PointLight(0xffd398,0,9,1.35),0,0,0);
 animations.push(()=>{
  const p=worldTools.viewpoint;
  let nearest=null,dist=Infinity;
  for(const r of townRooms.values()){
   const {g,shell,door}=r;
   const d=(p.x-shell.x)**2+(p.z-shell.z)**2;
   const open=door.open||door.passing||door.progress>0;
   // The door controller must keep ticking even on distant NPC routes.
   g.visible=open&&d<52**2||within(shell,p.x,p.z,1.55);
   if(!g.visible)continue;
   const gap=within(shell,p.x,p.z)?0:hypot(p.x-door.gate.x,p.z-door.gate.z);
   if(gap<dist){dist=gap;nearest=r}
  }
  if(nearest)fill.position.copy(nearest.lamp);
  fill.intensity=nearest?(nearest.kind==='shop'?10.8:7.6)*(1-smooth(.6,4.2,dist)):0;
 });
}

// The four trades off the square. Workstations stay open on the aisle side
// so a worker can cross the shop while a visitor examines the other displays.
function furnishMarketRoom(room){
 const {id,g,w,d,h}=room,r=w/2,b=d/2;
 const linen=c=>dye('linen',c),leather=c=>dye('hide',c);
 const rope=linen(0xe4c592),oakum=linen(0x9e7547),bone=stone(0xffe6c6);
 const plum=linen(0x803552),blue=linen(0x366183),jade=linen(0x34766b),oat=linen(0xffedbf);
 const scarlet=linen(0xb1362b),honey=linen(0xe5a344),ochre=leather(0xc87839),chestnut=leather(0x964729);
 const colors=[plum,honey,jade,scarlet,blue,oat];
 const random=worldRandom('market-interior-'+id);
 function piece(x,z,width,depth,top,a=0){
  const m=group(g,x,0,z,a);
  solid(m,0,0,width,depth,top,false);
  contact(m,0,0,width*1.41,depth*1.56,.62,.019);
  return m;
 }
 function trestle(x,z,width,depth,y,a=0){
  const t=piece(x,z,width,depth,y,a);
  block(t,blackOak,0,y-.18,0,width-.13,.19,depth-.14);
  for(let i=-1;i<=1;i++)block(t,i?beamWood:sunWood,0,y-.054,i*depth/3,width,.108,depth/3-.01);
  for(const s of pair){
   const u=s*(width*.5-.19);
   for(const k of pair){
    const v=k*(depth*.5-.108);
    block(t,beamWood,u,(y-.14)*.5,v,.116,y-.14,.13);
    strut(t,beamWood,[u,.31,v],[u-s*.36,y-.165,v],.101,.073);
    boss(t,forged,u,y-.163,k*(depth*.5-.065),.035);
   }
   block(t,sunWood,u,.214,0,.108,.107,depth-.085);
  }
  block(t,beamWood,0,.209,0,width-.074,.116,.105);
  return group(t,0,y,0);
 }
 function tool(t,x,y,z,a=0){
  const hammer=group(t,x,y,z,a);
  rod(hammer,sunWood,0,.047,-.053,.028,.459,.021,8).rotation.x=PI/2;
  rod(hammer,blackOak,0,.083,.106,.082,.226,.083,10).rotation.z=PI/2;
  for(const k of pair)rod(hammer,forged,.083*k,.083,.106,.086,.027,.086,10).rotation.z=PI/2;
 }
 // Bound oak vessels, left open to reveal the hoops, liquor or staves.
 function tub(x,z,rad,height,liquid){
  const t=piece(x,z,2*rad,2*rad,height);
  for(let i=0;i<20;i++){
   const stave=group(t,0,0,0,i*TAU/20);
   block(stave,i%5?beamWood:sunWood,0,height*.5,rad-.045,rad*.303,height+random(-.017,.026),.079);
  }
  rod(t,blackOak,0,.064,0,rad-.06,.109,rad-.06,20);
  if(liquid)rod(t,liquid,0,height-.133,0,rad-.06,.028,rad-.06,20);
  for(const y of [.14,height-.138]){
   hoop(t,forged,0,y,0,rad,.042).rotation.x=PI/2;
   hoop(t,silver,0,y+.031,0,rad,.014).rotation.x=PI/2;
   for(let j=0;j<8;j++){
    const a=group(t,0,0,0,j*PI/4);
    boss(a,silver,0,y,rad+.033,.029);
   }
  }
  return t;
 }
 if(id==='tannery'){
  // Sinuous outline on the stretching frame. Each point has a brass
  // eyelet and a taut cord running back to the nearest rail.
  const frame=piece(-1.11,.878-b,2.4,.62,2.61);
  for(const k of pair){
   block(frame,beamWood,k*1.076,1.34,0,.109,2.68,.112);
   block(frame,sunWood,0,1.416+k*1.073,0,2.386,.105,.114);
   block(frame,blackOak,1.073*k,.063,0,.141,.126,.747);
   strut(frame,sunWood,[1.073*k,.094,.343],[1.073*k,.66,0],.086,.072);
   for(const y of [.346,2.49])boss(frame,forged,k*1.075,y,.079,.049);
  }
  const edge=[[.24,.932],[.37,.688],[.665,.709],[.862,.838],[.824,.537],[.562,.321],[.506,.109],[.542,-.187],[.722,-.452],[.862,-.78],[.538,-.691],[.254,-.837],[0,-.911]];
  const points=[...edge,...edge.slice(0,-1).reverse().map(([x,y])=>[-x,y])];
  for(let i=0;i<points.length;i++){
   const [x,y]=points[i],[u,v]=points[(i+1)%points.length];
   const p=[x,1.414+y,.036],q=[u,1.414+v,.036];
   mesh(frame,geo([0,1.5,.181,...p,...q],[0,1,2],[.5,.5,.5+x,.5+y,.5+u,.5+v]),ochre);
   beam(frame,chestnut,p,q,.017,.017,5);
   const pin=abs(x)>abs(y)?[Math.sign(x)*1.075,1.414+y,.07]:[x,1.414+Math.sign(y)*1.074,.07];
   beam(frame,rope,p,pin,.013,.013,4);boss(frame,gilt,x,p[1],.046,.03);
  }
  for(const [z,radius,color] of [[-.15,.764,0x552616],[1.394,.605,0x743c1f]]){
   const t=tub(.992-r,z,radius,.843,steel(color));
   for(let j=0;j<17;j++){
    const a=random(0,TAU),dist=random(.05,radius-.16);
    facet(t,j%2?oakum:chestnut,dist*cos(a),.73,dist*sin(a),.083,.022,.049);
   }
   strut(t,sunWood,[-.21,.364,0],[.44,1.32,-.291],.064,.061);
  }
  const table=trestle(1.945,-.344,2.334,.91,.859);
  // Hide drapes over the fleshing beam. An iron drawknife lies across it.
  rod(table,beamWood,-.345,.182,0,.184,1.161,.184,16).rotation.z=PI/2;
  surface(table,chestnut,12,16,(u,v)=>[u*.854-.775,.186+.212*sin(v*PI*1.49-.74),-.209*cos(v*PI*1.49-.74)],true);
  block(table,silver,-.34,.423,0,.42,.046,.09);
  for(const k of pair)rod(table,blackOak,-.34+k*.283,.429,0,.038,.171,.035).rotation.z=PI/2;
  for(let i=0;i<3;i++){
   const iroll=group(table,.439+i*.226,.11,.015,.05*i);
   rod(iroll,i%2?chestnut:ochre,0,0,0,.111,.712,.109,12).rotation.x=PI/2;
   rod(iroll,rope,0,0,0,.116,.048,.116,14).rotation.x=PI/2;
  }
  const rail=group(g,r-.52,0,.24,-PI/2);
  block(rail,blackOak,0,2.174,0,3.54,.133,.146);
  for(let j=-5;j<=5;j++){
   const strap=group(rail,j*.281,2.138,.102);
   rod(strap,forged,0,0,.014,.026,.172,.026,7).rotation.x=PI/2;
   const len=.82+.49*sin(j*2.7);
   hoop(strap,gilt,0,-.068,.038,.063,.011);
   block(strap,j%2?chestnut:ochre,0,-.132-len/2,.048,.119,len,.043);
   block(strap,gilt,0,-len-.066,.071,.138,.086,.036);
   for(let n=0;n<3;n++)boss(strap,blackOak,0,-.199-n*.074,.072,.012);
  }
  candle(table,-1.033,.001,-.278);
  room.station(1.57,-1.58,0,'Scraping a hide');
  room.inspect(-1.11,1.36-b,'Examine the hide','The hide is still damp. Small brass rings keep the lacings from tearing through it.');
  room.inspect(1.634-r,.491,'Smell the bark liquor','Crushed oak bark gives the steeping hides their warm chestnut colour.',1.28);
 }
 if(id==='cooper'){
  // Cask heads and spare iron tires fill the rear rack.
  const rack=piece(0,.69-b,4.92,.516,2.77);
  for(const s of [-1,0,1])block(rack,blackOak,2.319*s,1.411,0,.128,2.8,.164);
  for(const y of [.27,2.49])block(rack,beamWood,0,y,0,5.04,.158,.24);
  for(let i=0;i<5;i++){
   const hoopSet=group(rack,(i-2)*.92,1.879,.235);
   if(i%2===0){
    rod(hoopSet,sunWood,0,0,0,.456,.082,.456,24).rotation.x=PI/2;
    for(let n=-2;n<=2;n++){
     const x=.152*n;
     block(hoopSet,beamWood,x,0,.04,.012,sqrt(.454**2-x*x)*2,.009);
    }
    strut(hoopSet,blackOak,[-.31,-.073,.056],[.31,.11,.056],.094,.04);
   }
   for(let j=0;j<3;j++)hoop(hoopSet,j===1?silver:forged,0,.099*j,-.037*j,.478-.049*j,.023);
   rod(hoopSet,sunWood,0,.513,-.09,.043,.388).rotation.x=PI/2;
  }
  for(const k of pair)for(let j=0;j<7;j++){
   const plank=group(rack,k*(.416+.124*j),.671,.193);
   plank.rotation.z=-k*.17;
   block(plank,j%3?beamWood:planks,0,0,0,.116,1.33,.044);
  }
  // Curved staves drawn together at the foot by two truss hoops.
  const truss=piece(-1.694,-1.34,1.348,1.348,1.39);
  rod(truss,blackOak,0,.119,0,.7,.238,.688,20);
  for(let j=0;j<18;j++){
   const side=group(truss,0,.229,0,j*TAU/18);
   const p=y=>[0,y,.399+.226*y+.064*sin(y*PI)];
   for(let i=0;i<4;i++)strut(side,j%3?sunWood:beamWood,p(i*.3),p((i+1)*.3),.15+i*.015,.056);
   for(let j=0;j<2;j++)boss(side,forged,0,.148+j*.143,.495+j*.059,.022);
  }
  for(let j=0;j<2;j++)hoop(truss,forged,0,.375+j*.14,0,.494+j*.057,.039).rotation.x=PI/2;
  for(let i=0;i<3;i++){
   const z=-2.065+i*1.175;
   barrelAt(g,.99-r,z,.98+i*.133);
   if(i<2)barrelAt(g,.99-r,z+.157,.887,1.1*(.98+i*.133));
  }
  const bench=trestle(2.18,-.657,2.83,.953,.838);
  for(let i=0;i<5;i++){
   const x=-1.24+.391*i;
   block(bench,forged,x,.119,-.263,.059,.243,.059);
   block(bench,blackOak,x,.215,-.263,.192,.076,.094);
  }
  // Clamp, drawknife and a stave with the curled shavings still on it.
  for(let i=0;i<8;i++){
   const x=-1.095+i*.216;
   strut(bench,planks,[x,.096+.093*sin(i*PI/8),.109],[x+.214,.096+.093*sin((i+1)*PI/8),.109],.216,.066);
  }
  block(bench,silver,-.391,.244,.045,.112,.033,.566);
  for(let k of pair)rod(bench,blackOak,-.391,.245,.05+k*.258,.042,.257,.038,9).rotation.z=1.392;
  tool(bench,.964,0,.05,.694);
  for(let j=0;j<17;j++){
   const curl=group(bench,random(-1.148,.815),.033,.329+random(-.042,.079),random(0,PI));
   hoop(curl,planks,0,0,0,.028,.009);
  }
  // Wall-sized dividers, spare hoops and a loose bundle of seasoned oak.
  const side=group(g,r-.59,0,.19,-PI/2);
  block(side,beamWood,0,2.26,0,4,.162,.126);
  for(let j=0;j<3;j++){
   const x=(j-1)*1.24;
   rod(side,forged,x,2.27,.138,.049,.356).rotation.x=PI/2;
   if(j===1){
    for(let k of pair)strut(side,sunWood,[x,2.267,.128],[x+k*.464,.596,.116],.094,.075);
    boss(side,gilt,x,2.27,.211,.098);
   }else for(let i=0;i<4;i++)hoop(side,i%2?forged:silver,x,1.665+.04*i,.076+.05*i,.574-.046*i,.02);
  }
  const store=piece(2.8,1.916,2.052,.83,.62);
  for(let i=0;i<6;i++)for(let j=0;j<3;j++)
   block(store,i%2?sunWood:beamWood,0,.051+i*.102,.252*(j-1),2,.09,.221).rotation.y=.02*j;
  for(const k of pair)hoop(store,oakum,k*.721,.306,0,.433,.026,.87).rotation.y=PI/2;
  room.station(1.8,-1.89,0,'Planing oak staves');
  room.inspect(-1.685,-.672,'Check the open cask','The staves fan out at the top. Steam will soften them enough for the final hoops.');
  room.inspect(2.761,1.353,'Examine the oak','The cooper has split these boards along the grain so the cider stays in the barrel.',1.19);
 }
 if(id==='red-buck'){
  // The hearth sits beneath the two smoking pots at the west end.
  const stove=group(g,-1.568,0,4.269-b);
  spindleHearth(stove);
  block(g,rock,-3.928,(h+3.4)/2,.789-b,1.66,h-3.39,.656);
  const trophy=group(g,-3.928,2.38,1.248-b);
  // A carved hart with forked antlers over the same red shield as the porch.
  rod(trophy,sunWood,0,0,.02,.69,.147,.69,12).rotation.x=PI/2;
  rod(trophy,scarlet,0,0,.117,.636,.066,.636,12).rotation.x=PI/2;
  const head=group(trophy,0,.028,.235);
  const maple=timber(0xd58650);
  form(head,maple,[[-.42,.206,.198,0],[-.18,.181,.22,.102],[.14,.239,.237,.119],[.323,.178,.174,.092],[.354,.087,.093,.055]],12);
  form(head,maple,[[-.244,.113,.108,.41],[-.145,.132,.133,.387],[.071,.163,.167,.219],[.155,.162,.12,.17]],12);
  boss(head,blackOak,0,-.165,.522,.098);
  for(const k of pair){
   boss(head,blackOak,.157*k,.081,.323,.039);boss(head,gilt,.157*k,.092,.339,.016);
   ball(head,maple,.268*k,.224,.114,.172,.074,.061,rough).rotation.z=k*.63;
   const pts=[[.126,.238],[.241,.504],[.502,.628],[.77,.841],[.91,1.12]];
   for(let j=1;j<pts.length;j++){
    const [x,y]=pts[j-1],[u,v]=pts[j];
    beam(head,bone,[x*k,y,.026],[u*k,v,.026],.081-j*.011,.079-j*.018,7);
    if(j>1)beam(head,bone,[x*k,y,.034],[(x-.051)*k,y+.34,.221],.053,.008,7);
   }
  }
  // Hunting bows and a field quiver beside the fire.
  const hunt=group(g,-r+.485,0,.12,PI/2);
  for(const y of [.646,1.713])block(hunt,blackOak,0,y,-.149,1.686,.118,.145);
  rod(hunt,forged,0,.646,.066,.155,.091,.155,12);
  for(const k of pair){
   for(const [x,y] of [[.42,.658],[.671,1.694]])rod(hunt,forged,x*k,y,-.054,.031,.277,.031,7).rotation.x=PI/2;
   cable(hunt,sunWood,[[k*.39,.63,0],[k*.686,1.22,0],[k*.692,1.71,0],[k*.39,2.304,0]],.037);
   beam(hunt,rope,[k*.39,.63,0],[k*.39,2.304,0],.009);
   rod(hunt,chestnut,k*.691,1.48,0,.051,.242);
  }
  rod(hunt,chestnut,0,.646,.066,.134,.903,.185,12);
  for(const y of [.256,1.06])rod(hunt,gilt,0,y,.066,.189,.05,.187,14);
  for(let i=0;i<8;i++){
   const x=random(-.27,.27),z=random(-.074,.243),y=random(1.306,1.57);
   beam(hunt,planks,[0,.77,.066],[x,y,z],.013);
   ball(hunt,i%2?scarlet:bone,x,y,z,.04,.109,.029,rough);
  }
  const drinks=trestle(.411,-.98,3.32,.93,1.044);
  block(drinks,blackOak,0,-.577,.316,3.21,.821,.078);
  for(let i=-8;i<=8;i++)block(drinks,beamWood,.185*i,-.583,.368,.179,.833,.05);
  for(let k of pair)block(drinks,sunWood,0,-.554+.401*k,.392,3.26,.116,.099);
  braid(drinks,0,-.559,.419,3.06,.26,sunWood);
  const shelf=piece(.226,.601-b,3.694,.563,2.165);
  for(const k of pair)block(shelf,blackOak,k*1.748,1.184,0,.132,2.368,.361);
  for(let row=0;row<3;row++){
   const y=.659+.627*row;
   block(shelf,sunWood,0,y,0,3.647,.085,.451);
   for(let j=-4;j<=4;j++){
    const bottle=group(shelf,.361*j,y+.052,0),height=random(.174,.33);
    form(bottle,stone([0x626e43,0x904d33,0x4b645c,0xa07d49][(j+4+row)%4]),[[0,.087,.087],[height,.113,.113],[height+.065,.041,.041],[height+.173,.038,.038]],9);
    rod(bottle,planks,0,height+.172,0,.042,.062);
    rod(bottle,oat,0,height*.51,0,.109,.096,.11);
   }
  }
  function tankard(t,x,z){
   const m=group(t,x,0,z,random(0,6));
   rod(m,beamWood,0,.121,0,.104,.238,.092,10);
   hoop(m,forged,.122,.122,0,.071,.016,1.1);
   for(const y of [.023,.226])rod(m,silver,0,y,0,.112,.027,.11,10);
   rod(m,oat,0,.242,0,.092,.008);
  }
  for(const x of [-1.23,-.81,.91])tankard(drinks,x,random(0,.224));
  for(let k of pair)candle(drinks,1.45*k,0,.207);
  const supper=trestle(3.256,.063,3.814,1.186,.824,-PI/2);
  block(supper,scarlet,0,.012,0,3.897,.021,.546);
  for(const k of pair)block(supper,honey,0,.026,k*.217,3.884,.01,.043);
  for(let i=-1;i<=1;i++)for(let k of pair){
   rod(supper,bone,i*1.265,.051,.338*k,.232,.057,.25,14);
   facet(supper,i?ochre:scarlet,i*1.265,.127,.338*k,.161,.064,.117);
   tankard(supper,i*1.265+.42,.332*k);
  }
  for(const k of pair)candle(supper,.618*k,.025,0);
  const menu=group(supper,-.626,.019,.373,-.113);
  block(menu,oat,0,0,0,.327,.023,.383);
  for(let i=0;i<6;i++)block(menu,i?chestnut:scarlet,i?.024:0,.013,i*.042-.124,i?.191:.251,.004,i?.009:.029);
  boss(menu,scarlet,-.106,.02,.133,.035);
  villageSeat(g,4.938,.11,-PI/2,'buck.east');
  for(let j=0;j<=1;j++){
   const stool=piece(2.347,.227+j*1.265,.44,.44,.529);
   rod(stool,beamWood,0,.436,0,.269,.092,.269,14);
   rod(stool,chestnut,0,.507,0,.256,.068,.246,14);
   for(let i=0;i<3;i++){
    const foot=group(stool,0,0,0,i*TAU/3);
    strut(foot,blackOak,[0,0,.211],[0,.423,.127],.079);
   }
  }
  for(const k of pair){
   const banner=group(g,k*1.388,3.249,.78-b);
   rod(banner,sunWood,0,.889,0,.048,1.216).rotation.z=PI/2;
   block(banner,scarlet,0,0,0,1.035,1.77,.051);
   for(let s of pair){
    block(banner,honey,s*.444,0,.028,.026,1.74,.013);
    for(let i=0;i<3;i++)strut(banner,bone,[s*(.132+.09*i),.061+.165*i,.047],[s*(.079+.107*i),.309+.155*i,.047],.048,.024);
    strut(banner,bone,[0,-.404,.054],[s*.339,.458,.054],.055,.03);
   }
   for(let i=-6;i<=6;i++)rod(banner,honey,i*.078,-.928,0,.024,.144,.011,4);
  }
  room.station(.04,-2.18,0,'Pouring ale');
  room.inspect(2.917,-.561,'Read the supper menu','Rabbit pie, apple dumplings and a jug of dark ale. The hunters have kept a place for you.',1.58);
  room.inspect(-3.928,2.077-b,'Examine the carved hart','Fine knife marks run along the grain. Even the antlers were cut from a single piece of maple.');
 }
 if(id==='weaver'){
  // Dyed hanks hang by the front windows. The loom still holds a
  // half-finished length of the diamond-patterned blanket on the cot.
  const loom=piece(-3.48,-1.785,2.638,1.08,2.43);
  for(const k of pair){
   const x=k*1.164;
   block(loom,beamWood,x,.089,0,.197,.178,1.072);
   joist(loom,x,.132,0,2.308,.167);
   for(const j of pair)strut(loom,sunWood,[x,.098,j*.439],[x,.811,0],.111,.118);
   for(const y of [.419,2.207])boss(loom,gilt,x,y,.113,.076);
  }
  for(const y of [.416,2.207])rod(loom,sunWood,0,y,0,.089,2.668,.089,14).rotation.z=PI/2;
  for(let i=-32;i<=32;i++)strut(loom,i%5?oat:honey,[i*.031,.415,.04],[i*.031,2.206,.056],.012,.011);
  block(loom,plum,0,.739,.083,2.01,.836,.043);
  for(const y of [.432,1.049]){
   block(loom,honey,0,y,.113,2.02,.054,.03);
   block(loom,oat,0,y-.069,.113,2.02,.016,.03);
  }
  for(let j=-3;j<=3;j++){
   const diamond=group(loom,.282*j,.738,.117);diamond.rotation.z=PI/4;
   block(diamond,honey,0,0,0,.196,.196,.021);
   block(diamond,blue,0,0,.013,.124,.124,.021);
   block(diamond,oat,0,0,.026,.067,.067,.021);
  }
  for(let j=-9;j<=9;j++)rod(loom,j%3?plum:honey,j*.11,.244,.065,.037,.177,.024,6);
  block(loom,beamWood,0,1.469,.19,2.164,.102,.073);
  for(let j=-20;j<=20;j++)block(loom,sunWood,j*.047,1.636,.191,.018,.341,.021);
  const shuttle=group(loom,0,1.206,.149);
  ball(shuttle,sunWood,0,0,0,.277,.051,.056,rocky);
  rod(shuttle,honey,0,.007,0,.068,.194,.069,8).rotation.z=PI/2;
  join(shuttle,false);
  const wheel=piece(-5.726,.749,1.61,.704,1.627,.346);
  for(let i of pair){
   block(wheel,beamWood,i*.406,.231,0,.122,.462,.641);
   strut(wheel,blackOak,[i*.406,.16,-.116],[0,1.021,-.116],.091);
  }
  const hub=group(wheel,0,.976,.022);
  hoop(hub,sunWood,0,0,0,.736,.045);hoop(hub,planks,0,0,0,.664,.024);
  for(let j=0;j<12;j++){
   const spoke=group(hub);spoke.rotation.z=j*PI/6;
   rod(spoke,beamWood,0,.402,0,.044,.65,.024,6);
   ball(spoke,sunWood,0,.488,0,.052,.079,.049,rough);
  }
  rod(hub,gilt,0,0,0,.141,.233,.123,12).rotation.x=PI/2;
  rod(hub,blackOak,.11,0,.163,.028,.198,.027,8).rotation.x=PI/2;
  join(hub);
  let spinTime=0;
  const [sx,sz]=room.at(-3.48,-.49);
  animations.push((t,dt)=>{
   if(!g.visible||reducedMotion.matches)return;
   if(spinTime>0){
    hub.rotation.z+=dt*spinTime*1.73;
    spinTime-=dt;
   }
   const weaving=npcs.some(n=>abs(n.body.position.x-sx)<.69&&abs(n.body.position.z-sz)<.69);
   if(weaving)shuttle.position.x=.721*sin(3.21*t);
  });
  room.inspect(-5.382,1.06,'Spin the wheel',()=>{
   spinTime=5;
   return 'The flywheel glides almost silently on a well-oiled pin.';
  });
  // A woven river valley hangs opposite the entrance.
  const cloth=texture(768,416,(c,width,height)=>{
   c.fillStyle='#62213e';c.fillRect(0,0,width,height);
   for(const m of [10,34]){c.lineWidth=5;c.strokeStyle='#e2b363';c.strokeRect(m,m,width-2*m,height-2*m)}
   c.fillStyle='#f9c370';
   for(let j=0;j<30;j++)for(const y of [23,height-23]){
    c.save();c.translate(30+j*24,y);c.rotate(.785);c.fillRect(-6,-6,12,12);c.restore();
   }
   c.save();c.beginPath();c.rect(41,41,686,334);c.clip();
   c.fillStyle='#d5915a';c.fillRect(0,0,width,height);
   c.fillStyle='#fff0ad';c.beginPath();c.arc(386,158,76,0,TAU);c.fill();
   for(const [color,y,amp] of [['#855168',181,53],['#46466a',207,51],['#315359',239,37],['#172f3e',318,61]]){
    c.fillStyle=color;c.beginPath();c.moveTo(0,414);
    for(let i=0;i<64;i++){
     const x=i*13;c.lineTo(x,y+amp*sin(i*.27+y*.073)+random(-11,11));
    }
    c.lineTo(width,414);c.fill();
   }
   c.fillStyle='#68c5c6';c.beginPath();c.moveTo(402,234);
   c.bezierCurveTo(560,272,237,319,557,404);c.lineTo(339,404);
   c.bezierCurveTo(171,337,515,264,402,234);c.fill();
   for(const x of [70,123,246,634,698]){
    const y=random(93,169);c.fillStyle='#182a37';c.fillRect(x-4,y,8,279);
    for(let j=0;j<6;j++){
     const radius=19+6*j,v=y+j*26;
     c.beginPath();c.moveTo(x,v);c.lineTo(x-radius,v+63);c.lineTo(x+radius,v+63);c.fill();
    }
   }
   c.restore();
   for(let i=0;i<width;i+=2){c.fillStyle=i%4?'#f8eab01a':'#140d1629';c.fillRect(i,0,1,height)}
   for(let i=0;i<height;i+=3){c.fillStyle='#280f1950';c.fillRect(0,i,width,1)}
  },false);
  const hanging=group(g,0,1.69,.706-b);
  surface(hanging,new T.MeshStandardMaterial({map:cloth,side:T.DoubleSide}),36,4,(u,v)=>[3.451*(u-.5),1.85*(.5-v),.049*sin(u*PI*11)],false);
  rod(hanging,sunWood,0,.986,0,.047,3.966).rotation.z=PI/2;
  for(let k of pair)boss(hanging,gilt,k*1.984,.989,0,.091);
  for(let i=-6;i<=6;i++)block(hanging,plum,.263*i,.963,0,.114,.208,.087);
  for(let i=-20;i<=20;i++)rod(hanging,i%2?plum:honey,.084*i,-1.019,0,.028,.185,.021,5);
  const bolts=trestle(2.839,-1.849,2.202,.836,.89);
  for(let i=-1;i<=1;i++)for(let j=0;j<4;j++){
   const stack=group(bolts,.647*i,.052+.101*j,.016,random(-.084,.091));
   block(stack,colors[(i+2+2*j)%6],0,0,0,.593,.101,.594);
   block(stack,rope,0,0,0,.079,.107,.606);
  }
  const line=group(g,0,2.73,1.922);
  cable(line,rope,[[-r+.36,.28,0],[0,-.041,0],[r-.36,.28,0]],.021);
  for(let i=0;i<17;i++){
   const x=-6.17+i*.342;
   const hank=group(line,x,.006+.27*(x/(r-.36))**2,0);
   for(let j=0;j<4;j++)hoop(hank,colors[i%6],j*.036-.051,-.292,0,.103,.029,3.02).rotation.y=.52;
   block(hank,rope,0,-.218,.072,.296,.055,.162);
  }
  // A low woven rug separates the sleeping nook from the work floor.
  const rug=group(g,4.227,.012,.669);
  block(rug,plum,0,0,0,3.535,.014,1.465);
  for(const k of pair){
   block(rug,honey,0,.009,.603*k,3.5,.008,.088);
   block(rug,oat,0,.009,.511*k,3.5,.008,.034);
   for(let j=-10;j<=10;j++)block(rug,j%2?plum:honey,1.801*k,0,j*.069,.104,.01,.044);
  }
  for(let i=-3;i<=3;i++){
   const diamond=group(rug,.444*i,.011,0,PI/4);
   block(diamond,honey,0,0,0,.281,.006,.281);
   block(diamond,blue,0,.005,0,.207,.007,.207);
   block(diamond,oat,0,.011,0,.097,.007,.097);
  }
  const bed=piece(5.94,-1.14,1.33,2.26,.721);
  registerBed(bed,'weaver.cot',.67,-.75,{foot:1.28});
  for(const k of pair){
   for(const j of pair)joist(bed,.6*k,0,j*1.06,j<0?1.13:.77,.114);
   block(bed,beamWood,.59*k,.387,0,.123,.23,2.154);
   block(bed,sunWood,0,k<0?.69:.424,k*1.062,1.143,k<0?.536:.297,.116);
  }
  block(bed,oat,0,.512,0,1.098,.214,2.023);
  ball(bed,oat,0,.661,-.711,.507,.121,.254);
  block(bed,plum,0,.622,.302,1.177,.102,1.436);
  for(const z of [-.311,.81])block(bed,honey,0,.681,z,1.178,.019,.071);
  for(let i=-2;i<=2;i++)block(bed,oat,i*.217,.681,.547,.118,.016,.118).rotation.y=.785;
  const stand=trestle(4.713,-2.066,.581,.581,.691);
  candle(stand,0,0,0);
  room.station(-3.48,-.49,PI,'Weaving a coverlet');
  room.inspect(0,1.081-b,'Study the river tapestry','The gold thread catches the light. The weaver has stitched the whole bend of the Hart in blue silk.');
 }
}


// Harthwick's rural trades. The occupation, work surface and tools share
// the same floor frame as the door, including the raised orchard and barn.
function furnishOuterRoom(room){
 const {id,g,w,d,h}=room,half=w/2,end=d/2;
 const rng=worldRandom('furnish-'+id);
 const brass=gilt,copper=steel(0xd38c55),rope=dye('linen',0xc2a06e),oak=timber(0x9f683d);
 const red=dye('linen',0xa13d28),blue=dye('linen',0x2e6671),cream=dye('linen',0xffe6bc);
 const straw=dye('locks',0xedbe58),grain=stone(0xf4c969);
 const fit={mill,chandlery,stores,granary,cottage,cider,barn};
 fit[id]();

 function footprint(parent,x,z,width,depth,top){
  solid(parent,x,z,width,depth,top,false);
  contact(parent,x,z,width*1.52,depth*1.82,.79);
 }
 function bench(x,z,width,depth,a=0,height=.92){
  const b=group(g,x,0,z,a);
  footprint(b,0,0,width,depth,height);
  for(const k of pair){
   for(const j of pair)block(b,blackOak,k*(width/2-.138),height*.48,j*(depth/2-.116),.106,height*.96,.117);
   block(b,beamWood,0,height-.15,k*(depth/2-.11),width-.27,.18,.066);
   block(b,sunWood,0,height-.044,k*depth*.25,width,.088,depth*.5-.008);
  }
  block(b,beamWood,0,.26,0,width-.19,.092,.089);
  return group(b,0,height,0);
 }
 function jug(b,x,z,colour,scale=1){
  const pot=group(b,x,0,z,rng(-.36,.42));pot.scale.setScalar(scale);
  form(pot,stone(colour),[[0,.106,.106],[.07,.148,.148],[.22,.136,.136],[.278,.076,.076],[.36,.065,.065]],10);
  rod(pot,brass,0,.368,0,.081,.033,.081);
  rod(pot,blackOak,0,.386,0,.055,.01);
  hoop(pot,stone(colour),.122,.208,0,.079,.019,1.24);
 }
 function sack(x,z,size,band){
  const bag=group(g,x,.153*size,z,rng(0,6));
  bag.scale.setScalar(size);shapeSack(bag);
  rod(bag,band,0,.34,0,.079,.046,.078,9);
  return bag;
 }
 function pulley(parent,r,spokes,band=forged){
  for(const f of [.92,1])hoop(parent,f===1?band:sunWood,0,0,0,r*f,.037*r+.012);
  for(let i=0;i<spokes;i++){
   const a=group(parent);a.rotation.z=i*TAU/spokes;
   block(a,beamWood,0,.49*r,0,.13*r,.92*r,.129*r);
   boss(a,brass,0,r*.91,r*.069,r*.036);
  }
  beam(parent,oak,[0,0,-r*.19],[0,0,r*.19],r*.191);
  boss(parent,brass,0,0,r*.193,.112*r);
 }
 function rack(x,z,width,levels){
  const b=group(g,x,0,z);
  for(const k of pair)block(b,beamWood,k*width/2,1.15,0,.103,2.29,.43);
  for(const y of levels)block(b,sunWood,0,y,0,width,.066,.418);
  footprint(b,0,0,width+.1,.44,2.27);
  return b;
 }
 function coil(b,x,y,z,r,turns){
  for(let i=0;i<turns;i++)hoop(b,rope,x+.015*sin(i*3),y+.025+i*.046,z,r,.025).rotation.x=PI/2;
 }

 function mill(){
  // Continue the race's through-shaft into the pit wheel. Twenty-four
  // wooden cogs drive twelve lantern pinions at twice the wheel speed.
  const pit=group(g,-3.96,.91,0),runner=group(g,-3,0,0);
  pit.name='Pit wheel';runner.name='Runner stone';
  footprint(g,-3.91,0,3.68,2.46,2.44);
  beam(pit,blackOak,[-1.96,0,0],[.49,0,0],.246,.246,12);
  for(const x of [-1.17,-.55,.09]){
   beam(pit,forged,[x-.057,0,0],[x+.057,0,0],.269,.269,14);
  }
  const wheel=group(pit);wheel.rotation.y=PI/2;
  pulley(wheel,.767,8);
  for(let i=0;i<24;i++){
   const spoke=group(wheel);spoke.rotation.z=TAU*i/24;
   block(spoke,sunWood,0,.747,.308,.112,.119,.531);
  }
  for(const y of [1.459,1.866]){
   rod(runner,oak,0,y,0,.493,.084,.493,18);
   rod(runner,forged,0,y+.031,0,.504,.037,.504,18);
  }
  for(let i=0;i<12;i++){
   const a=(i+.5)*PI/6;
   rod(runner,sunWood,.415*cos(a),1.661,.415*sin(a),.046,.443,.046,8);
  }
  const axle=min(h-.22,4.16);
  rod(runner,blackOak,0,(axle+.74)/2,0,.129,axle-.74,.11,12);
  rod(runner,capStone,0,1.093,0,.924,.293,.916,24);
  for(let i=0;i<16;i++){
   const rim=group(runner,0,0,0,i*PI/8);
   block(rim,i%2?rock:cutStone,0,1.245,.537,.024,.022,.729).rotation.y=.29;
   block(rim,forged,0,1.101,.929,.033,.092,.019);
  }
  rod(runner,forged,0,1.102,0,.933,.051,.933,24);
  join(pit);join(runner);
  animations.push(t=>{
   if(!g.visible||reducedMotion.matches)return;
   pit.rotation.x=-.377*t;
   runner.rotation.y=-.754*t;
  });
  const stand=group(g,-3,0,0);
  rod(stand,beamWood,0,.29,0,1.109,.591,1.102,16);
  rod(stand,cutStone,0,.755,0,.961,.329,.961,24);
  for(const y of [.137,.478])rod(stand,forged,0,y,0,1.128,.074,1.128,16);
  for(const k of pair){
   joist(stand,0,0,1.112*k,axle,.182);
   strut(stand,oak,[0,axle-.69,k*1.112],[0,axle,.495*k],.136);
  }
  block(stand,beamWood,0,axle,0,.244,.193,2.59);
  // Grain falls from the timber hopper beside the drive shaft.
  const hopper=group(stand,.82,1.89,0);
  for(let i=0;i<4;i++){
   const face=group(hopper,0,0,0,i*PI/2);
   patch(face,planks,[[-.114,0,.114],[.114,0,.114],[.57,.832,.57],[-.57,.832,.57]]);
   block(face,blackOak,0,.832,.575,1.26,.091,.092);
   for(const k of pair)strut(face,oak,[k*.115,0,.115],[k*.573,.835,.573],.068);
  }
  block(hopper,grain,0,.746,0,1.035,.037,1.035);
  strut(stand,planks,[.82,1.94,0],[.335,1.26,0],.227,.241);
  block(stand,beamWood,0,2.182,1.126,1.62,.175,.164);
  strut(stand,beamWood,[.733,2.182,1.126],[.733,2.182,.243],.141);

  // A loaded handcart waits beside the bagging table.
  cartAt(g,-4.24,-3.22,PI/2);
  for(let i=0;i<78;i++){
   const a=rng(0,TAU),r=rng(.062,.698);
   const kernel=block(g,i%2?grain:cream,-1.89+r*sin(a),.014,1.219+.634*r*cos(a),.021,.018,.036);
   kernel.rotation.y=a;
  }
  const bagging=bench(.31,-end+1.12,3.77,.91);
  for(let i=-1;i<=1;i++){
   const b=group(bagging,i*.914,.184,0);b.scale.setScalar(1.284);
   shapeSack(b);rod(b,blue,0,.34,0,.079,.046,.078,9);
  }
  for(const k of pair)for(let i=0;i<4;i++){
   const x=half-1.11-(i%2)*.791,z=k*(end-1.04-floor(i/2)*.84);
   sack(x,z,1.62,k>0?blue:red);
  }
  for(const k of pair)footprint(g,half-1.49,k*(end-1.45),1.69,1.68,1.02);
  // Spare dressed stone against the wall, with a square eye and harps.
  const spare=group(g,half-.83,1.07,0,-PI/2);
  spare.rotation.x=-.16;
  beam(spare,capStone,[0,0,-.183],[0,0,.183],1.082,1.082,24);
  block(spare,blackOak,0,0,.187,.291,.291,.033);
  for(let i=0;i<16;i++){
   const a=group(spare);a.rotation.z=PI*i/8;
   block(a,rock,0,.673,.187,.034,.698,.016).rotation.z=.265;
  }
  footprint(g,half-.83,0,.747,2.16,2.17);
  room.station(-1.22,-.77,-PI/2,'Watching the millstones');
  room.inspect(-2.51,1.17,'Inspect the millstones','The lower stone stays still. The runner above it turns twice for each revolution of the waterwheel.',1.88);
 }

 function chandlery(){
  const wax=[cream,stone(0xf6be58),red,dye('linen',0x719579)];
  // Tapers hang in pairs over a copper double boiler. The cooling
  // rack along the other wall carries batches at different stages.
  const dip=group(g,-3.22,0,-.17);
  footprint(dip,0,0,1.94,1.96,2.38);
  rod(dip,rock,0,.209,0,.79,.422,.78,15);
  rod(dip,blackOak,0,.492,0,.68,.214,.688,12);
  for(let i=0;i<15;i++){
   const a=group(dip,0,0,0,i*TAU/15);
   block(a,cutStone,0,.329,.728,.259,.474,.161);
   rod(a,copper,0,.943,.702,.025,.696,.027,6);
  }
  rod(dip,copper,0,.917,0,.709,.678,.75,24);
  for(const y of [.589,1.217])rod(dip,brass,0,y,0,.791,.076,.79,24);
  rod(dip,wax[1],0,1.221,0,.728,.036,.728,24);
  for(const k of pair){
   joist(dip,0,0,k*.903,2.988,.099);
   hoop(dip,brass,0,2.879,k*.763,.092,.03);
  }
  block(dip,beamWood,0,2.976,0,.147,.122,2.1);
  const rackLift=group(dip),cords=group(dip);
  block(rackLift,sunWood,0,0,0,.22,.076,1.39);
  for(const k of pair){
   // The cord slides through a guide on the crosspiece.
   rod(cords,rope,0,.5,k*.652,.017,1);
   for(let j=-3;j<=3;j++){
    const x=k*.122,z=j*.162;
    rod(rackLift,rope,x,-.061,z,.014,.196);
    rod(rackLift,wax[1],x,-.403,z,.044,.541,.04,9);
    ball(rackLift,wax[1],x,-.668,z,.047,.061,.047,rough,false);
   }
  }
  join(rackLift);join(cords);
  function lift(y){
   rackLift.position.y=cords.position.y=y;
   cords.scale.y=2.976-y;
  }
  lift(2.16);
  animations.push(t=>{
   if(g.visible&&!reducedMotion.matches)lift(1.824+.448*sin(t*.71));
  });
  const candles=group(g,half-.731,0,0,-PI/2);
  footprint(candles,0,0,4,.536,2.396);
  for(const k of pair)block(candles,blackOak,k*1.94,1.235,0,.103,2.47,.485);
  for(let i=0;i<3;i++){
   const y=.899+i*.74;
   block(candles,oak,0,y,0,3.951,.094,.185);
   for(let j=-9;j<=9;j++){
    const x=.194*j,c=shade(i,j);
    for(const k of pair){
     rod(candles,rope,x,y-.051,k*.099,.009,.176,.009,5);
     rod(candles,c,x,y-.346,k*.099,.058,.452,.042,8);
    }
    block(candles,rope,x,y+.042,0,.02,.018,.221);
   }
  }
  function shade(i,j){return wax[(i+floor((j+9)/5))%4]}
  const desk=bench(.639,-end+1.062,4.23,1.032);
  const rackWall=rack(-2.772,-end+.765,2.33,[.331,1.01,1.708,2.173]);
  for(let i=-1;i<=1;i++)for(let j=0;j<3;j++){
   const y=[.414,1.097,1.794][j];
   for(let p=0;p<3;p++)rod(rackWall,wax[(3+j+i)%4],i*.665,y+p*.099,0,.184,.097,.192,6);
  }
  for(let n=0;n<9;n++){
   const b=group(desk,1.232+.166*(n%3),0,-.18+floor(n/3)*.152);
   rod(b,silver,0,.155,0,.069,.31,.069,8);
   rod(b,blackOak,0,.311,0,.061,.01,.061,8);
  }
  for(let i=0;i<4;i++)rod(desk,wax[i],.42,.05+i*.094,0,.312,.093,.317,6);
  for(const x of [-1.77,-1.23,-.711])candle(desk,x,0,.12);
  for(let i=0;i<2;i++)jug(desk,-1.482+i*.536,-.207,i?0xc4572a:0x9d8042);
  room.station(-1.58,0,-PI/2,'Dipping beeswax tapers');
  room.inspect(-2.712,.813,'Watch the dipping rack','Each plunge adds a skin of beeswax. The green pairs are for the lanterns on Eastbridge.',1.61);
 }

 function stores(){
  // Mesh floats, a grapnel and tarred line above a marine supply counter.
  const kit=group(g,-2.16,0,-end+.95);
  for(let i=0;i<2;i++){
   const rack=group(kit,i*1.898,0,0);
   for(const k of pair)block(rack,beamWood,k*.949,1.304,0,.078,2.66,.102);
   for(let j=-7;j<=7;j++){
    const x=.127*j;
    for(const k of pair){
     const x1=clamp(x+k*.649,-.96,.96);
     beam(rack,rope,[x,.984,0],[x1,.984+2*abs(x1-x),0],.011,.011,4);
    }
   }
   for(let j=0;j<=8;j++){
    const x=(j-4)*.223;
    ball(rack,j%2?red:cream,x,2.266,.034,.064,.124,.066,rough);
   }
   block(rack,blackOak,0,2.396,0,1.93,.107,.099);
   for(let j=-3;j<=3;j++){
    const x=.26*j,y=1.41+.196*cos(j*2.39);
    beam(rack,rope,[x,2.328,.115],[x,y,.139],.012,.011,4);
    const fish=group(rack,x,y,.139);fish.rotation.z=.116*sin(3*j);
    ball(fish,silver,0,.205,0,.088,.213,.043,rocky,false);
    for(const k of pair)beam(fish,steel(0x698082),[0,.357,0],[k*.078,.497,0],.041,.019,5);
    boss(fish,blackOak,.028,.081,.038,.013);
   }
  }
  const station=bench(-1.24,-end+1.19,3.94,1.005);
  coil(station,-1.362,0,.12,.294,4);
  const ledger=group(station,.102,.049,.112,-.24);
  for(const k of pair){
   block(ledger,red,.218*k,.005,0,.443,.078,.544);
   block(ledger,cream,.21*k,.045,0,.397,.053,.51);
   for(let j=-4;j<=4;j++)block(ledger,blackOak,.214*k,.075,j*.041,.303,.008,.007);
  }
  jug(station,1.571,-.228,0x34575c);
  rod(station,brass,.987,.128,0,.122,.247,.13);
  for(let i=0;i<4;i++)beam(station,cream,[1,.136,0],[.954+i*.076,.438+i*.039,0],.008,.021,5);
  const anchor=group(g,half-.767,0,.45,-PI/2);
  footprint(anchor,0,0,2.036,.646,2.304);
  hoop(anchor,forged,0,2.14,0,.173,.046);
  rod(anchor,forged,0,1.09,0,.071,1.801,.061);
  block(anchor,blackOak,0,1.772,0,1.619,.164,.15);
  for(const k of pair){
   block(anchor,copper,k*.654,1.774,0,.079,.186,.166);
   beam(anchor,forged,[0,.191,0],[.572*k,.339,0],.091);
   beam(anchor,forged,[.572*k,.339,0],[.873*k,.728,0],.087);
   beam(anchor,forged,[.764*k,.639,0],[.958*k,.951,0],.219,.009,5);
   coil(anchor,.46*k,0,.14,.278,3);
  }
  for(let i=0;i<3;i++){
   const x=half-1.014-(i%2)*1.03,z=-end+1.086+floor(i*.5)*.873;
   hamper(g,x,0,z,.933,.832,.792);
   if(i<2)hamper(g,x,.87,z,.886,.746,.687);
  }
  for(let i=-1;i<=1;i++)barrelAt(g,-half+.964,.76+i*.969,.943);
  room.station(.358,-.947,PI,'Checking the manifest');
  room.inspect(-1.132,-1.421,'Read the cargo book','Barley Quay sent eight casks of lamp oil upriver. The lighter brought back rope and salted fish.');
 }

 function granary(){
  // Painted bin fronts, copper number plates and sloped heaps of grain.
  for(const k of pair){
   const store=group(g,k*(half-1.296),0,0,-k*PI/2);
   footprint(store,0,0,4.37,1.75,1.31);
   for(let j=-1;j<=1;j++){
    const bin=group(store,j*1.426,0,0);
    for(const s of pair){
     block(bin,beamWood,s*.694,.784,0,.081,1.497,1.676);
     for(let n=0;n<5;n++)block(bin,n%2?oak:sunWood,0,.18+n*.219,s*.812,1.45,.205,.086);
     block(bin,blackOak,0,1.204,s*.819,1.46,.141,.129);
    }
    block(bin,j<0?red:j>0?blue:cream,0,.772,.898,.625,.384,.063);
    for(let i=0;i<j+2;i++)block(bin,brass,(i-(j+1)*.5)*.122,.779,.939,.054,.27,.03);
    const tint=j?grain:stone(0xbb8b47);
    block(bin,tint,0,.585,0,1.337,1.02,1.591);
    ball(bin,tint,0,1.081,0,.68,.268,.778,rocky,false);
    for(let i=0;i<34;i++){
     const a=rng(0,TAU),r=sqrt(rng(.02,.94));
     ball(bin,i%3?tint:cream,.627*r*cos(a),1.081+.26*sqrt(1-r*r),.71*r*sin(a),.048,.026,.027,rough,false);
    }
    if(!j){
     rod(bin,copper,.219,1.334,0,.173,.174,.181,10);
     strut(bin,oak,[.342,1.338,0],[.543,1.55,.18],.064);
    }
   }
  }
  const scale=bench(0,-end+.978,2.714,.853);
  block(scale,forged,0,.032,0,.512,.063,.366);
  rod(scale,copper,0,.632,0,.057,1.247,.037,10);
  boss(scale,brass,0,1.249,0,.114);
  const yoke=group(scale,0,1.156,0);
  block(yoke,brass,0,0,.08,1.857,.059,.069);
  for(const k of pair){
   const pan=group(yoke,k*.83,-.751,.078);
   rod(pan,copper,0,.023,0,.201,.117,.291,16);
   rod(pan,brass,0,.083,0,.305,.028,.307,16);
   for(let j=0;j<3;j++)beam(pan,forged,[0,.761,0],[.281*sin(TAU*j/3),.084,.281*cos(TAU*j/3)],.012,.012,4);
   if(k<0)ball(pan,grain,0,.096,0,.254,.149,.246,rough);
   else rod(pan,forged,0,.158,0,.123,.158,.099,6);
  }
  for(let i=0;i<4;i++)rod(scale,brass,-.629+.411*i,.083,.237,.073,.163,.051,6);
  room.station(.925,-.694,PI,'Weighing the barley');
  room.inspect(-.557,-1.459,'Check the grain scales','A pound of barley against the town weight. The bronze measures have the guild seal.',1.69);
 }

 function cottage(){
  const bed=group(g,-2.28,0,-.78);
  registerBed(bed,'westgate.cot',.662,.767,{foot:1.13});
  footprint(bed,0,0,1.457,2.346,1.08);
  block(bed,oak,0,.298,0,1.407,.303,2.259);
  block(bed,cream,0,.486,0,1.305,.23,2.197);
  ball(bed,cream,0,.669,-.756,.51,.123,.27);
  block(bed,blue,0,.577,.298,1.436,.169,1.693);
  for(const k of pair){
   for(const j of pair){
    const y=k<0?1.18:.75;
    block(bed,beamWood,.669*j,y/2,1.066*k,.102,y,.112);
    ball(bed,sunWood,.669*j,y,1.066*k,.106,.114,.106,rough);
   }
   for(let j=0;j<3;j++)block(bed,sunWood,0,.618-j*.202+(k<0?.352:0),k*1.092,1.365,.197,.091);
   block(bed,cream,0,.666,.277+k*.464,1.421,.018,.074);
   block(bed,cream,.577*k,.667,.277,.079,.019,1.559);
   for(let i=0;i<4;i++)block(bed,red,.717*k,.451,i*.358-.227,.019,.287,.164);
  }
  for(const k of [-1,0,1])for(const j of [-1,0,1]){
   const tile=group(bed,.336*j,.671,.286+.319*k,PI/4);
   block(tile,j%2?red:cream,0,0,0,.196,.016,.196);
   block(tile,blue,0,.014,0,.127,.013,.127);
  }
  spindleRunner(g,-.518,.005,.574,5);

  // Iron pot on a tiled cooking stove beside the spinner's chair.
  const stove=group(g,0,0,-end+1.092);
  footprint(stove,0,0,1.652,1.156,1.215);
  block(stove,rock,0,.49,0,1.63,1.011,1.08);
  block(stove,forged,0,1.009,0,1.737,.124,1.164);
  block(stove,blackOak,0,.47,.548,.722,.487,.054);
  const grate=stone(0xe66121);block(stove,grate,0,.481,.588,.637,.314,.03);
  for(let i=-2;i<=2;i++)block(stove,forged,.122*i,.476,.615,.023,.386,.033);
  for(const k of pair)for(let j=0;j<3;j++){
   block(stove,blue,.58*k,.226+.242*j,.552,.223,.223,.054);
   block(stove,cream,.58*k,.226+.242*j,.588,.122,.122,.026).rotation.z=PI/4;
  }
  rod(stove,forged,0,1.265,.071,.285,.412,.362,12);
  rod(stove,brass,0,1.47,.071,.377,.047,.38,12);
  hoop(stove,forged,0,1.462,.071,.374,.026);
  rod(stove,blackOak,0,1.49,.071,.327,.019,.327);
  block(stove,rock,0,(h+1.586)/2,-.391,.558,h-.484,.317);
  for(const y of [2.043,h-.269])block(stove,cutStone,0,y,-.379,.779,.126,.408);
  registerHearth(stove,0,.456,.612,6,.45);
  glow(stove,0,.438,.663,0xe8561f,.76,.44);

  const spinning=group(g,2.422,0,.398,-.34);
  footprint(spinning,0,0,1.372,.744,1.383);
  block(spinning,oak,0,.216,0,1.414,.134,.57);
  for(const k of pair){
   for(const j of pair)block(spinning,blackOak,.569*k,.112,j*.177,.124,.224,.103);
   block(spinning,beamWood,.122,.609,k*.184,.082,.761,.077);
  }
  const rim=group(spinning,.122,.864,0);
  pulley(rim,.519,8,oak);join(rim);
  animations.push(t=>{if(g.visible&&!reducedMotion.matches)rim.rotation.z=t*.424});
  rod(spinning,oak,-.565,.773,0,.041,1.282);
  rod(spinning,cream,-.565,1.154,0,.091,.279,.091,10);
  for(const y of [1.01,1.313])rod(spinning,sunWood,-.565,y,0,.117,.037);
  beam(spinning,cream,[-.565,1.312,0],[.122,1.386,0],.011,.011,4);
  beam(spinning,cream,[-.565,1.012,0],[-.293,.552,0],.011,.011,4);

  const mantle=bench(2.121,-1.647,1.746,.889);
  jug(mantle,.515,-.201,0x74895a);
  candle(mantle,-.661,0,-.107);
  for(let i=0;i<6;i++)ball(mantle,[cream,blue,red][i%3],(i%3)*.255-.264,.127,floor(i/3)*.267-.126,.141,.132,.137,rocky);
  const benchSeat=group(g,-2.212,0,1.786,PI);
  villageSeat(benchSeat,0,0,0,'westgate.settle');
  room.station(1.195,.394,PI/2,'Spinning wool');
  room.inspect(2.321,.612,'Examine the spinning wheel','A twist of indigo wool runs to the bobbin. Its colour matches the diamonds sewn into the quilt.');
 }

 function cider(){
  const press=group(g,-1.996,0,-1.321);
  footprint(press,0,0,2.811,1.898,2.61);
  footprint(press,0,1.24,.511,.472,.344);
  for(const k of pair){
   for(const j of pair)block(press,blackOak,1.059*k,.214,.72*j,.196,.459,.171);
   joist(press,k*1.146,.217,0,2.41,.2);
   strut(press,beamWood,[1.128*k,.521,.774],[1.128*k,1.638,0],.137);
   strut(press,beamWood,[1.114*k,1.917,0],[.686*k,2.374,0],.136);
  }
  block(press,oak,0,.431,0,2.762,.172,1.865);
  block(press,oak,0,2.426,0,2.718,.264,.284);
  // A threaded wooden spindle bears on a cask of crushed apples.
  rod(press,beamWood,0,1.964,0,.127,1.338,.128,10);
  for(let i=0;i<12;i++){
   const turn=hoop(press,i%2?sunWood:oak,0,1.42+.087*i,0,.136,.024);
   turn.rotation.set(PI/2,.19,0);
  }
  rod(press,forged,0,1.765,0,.166,.224,.166,12);
  beam(press,oak,[-.968,1.765,.114],[.969,1.765,-.114],.053);
  for(const k of pair)ball(press,sunWood,k*.966,1.765,-k*.114,.098,.104,.101,rough);
  rod(press,oak,0,1.314,0,.729,.126,.729,24);
  rod(press,red,0,1.214,0,.687,.183,.687,24);
  for(let i=0;i<22;i++){
   const stave=group(press,0,0,0,TAU*i/22);
   block(stave,i%2?sunWood:planks,0,.844,.698,.182,.658,.063);
  }
  for(const y of [.612,1.03])hoop(press,forged,0,y,0,.731,.041).rotation.x=PI/2;
  for(const k of pair)block(press,beamWood,.148*k,.489,.965,.078,.147,.464);
  strut(press,copper,[0,.526,.804],[0,.433,1.232],.248,.064);
  rod(press,copper,0,.177,1.241,.198,.348,.237,12);
  rod(press,stone(0xec942c),0,.322,1.241,.229,.017,.229,12);

  const shade=[0xd74a20,0xb63118,0xed9e33,0x9ca136];
  for(let j=0;j<3;j++){
   const x=-half+1.032+j*1.037,z=1.644;
   hamper(g,x,0,z,.967,.626,.847);
   for(let i=0;i<27;i++){
    const a=TAU*i/9,r=i<9?.109:.301,y=.69+.17*(1-r/.34);
    const apple=group(g,x+r*sin(a)+rng(-.082,.082),y+rng(-.029,.056),z+r*cos(a)+rng(-.082,.082));
    ball(apple,dye('skin',shade[(i+j)%4]),0,0,0,.112,.102,.107,rough);
    rod(apple,blackOak,0,.101,0,.01,.067,.007,4);
   }
  }
  const taps=bench(2.846,-1.589,2.139,1.241);
  for(const k of pair){
   const vat=group(taps,k*.499,.481,-.062);vat.rotation.x=PI/2;
   rod(vat,oak,0,0,0,.426,.981,.426,16);
   for(let i=0;i<4;i++)rod(vat,forged,0,(i-1.5)*.298,0,.439,.061,.439,16);
   beam(vat,brass,[0,.46,.146],[0,.631,.146],.06);
   beam(vat,brass,[0,.631,.146],[0,.631,.234],.033);
   block(taps,sunWood,k*.499,.038,0,.846,.076,.859);
  }
  for(let i=0;i<3;i++)barrelAt(g,half-1.013,.167+i*.898,.898);
  room.station(.038,-.989,-PI/2,'Turning the cider press');
  room.inspect(-1.996,-.079,'Examine the apple press','Fresh juice collects beneath the oak screw. The two casks across the room are from last autumn.');
 }

 function barn(){
  // Long threshing floor with a low hay bay and overhead drying rails.
  const stack=group(g,-half+1.432,0,-.139);
  footprint(stack,0,0,1.876,4.528,2.225);
  for(let j=0;j<4;j++)for(let n=0;n<3;n++){
   if(n===2&&j===3)continue;
   const bale=group(stack,rng(-.076,.071),.344+n*.698,-1.647+j*1.1,rng(-.048,.052));
   block(bale,straw,0,0,0,1.674,.676,1.083);
   for(const k of pair)block(bale,rope,k*.443,0,0,.067,.692,1.102);
   for(let i=0;i<16;i++){
    const z=rng(-.48,.48),y=rng(-.275,.274);
    beam(bale,i%2?grain:cream,[.844,y,z],[.905,y+rng(-.126,.074),z+.142],.014,.005,3);
   }
  }
  for(let j=0;j<2;j++){
   const z=j*3.411-1.797;
   joist(stack,.951,0,z,2.611,.142);
   strut(stack,beamWood,[.935,1.989,z],[.316,2.536,z],.131);
  }
  for(let j=0;j<6;j++)block(stack,j%2?sunWood:oak,.016,2.567,-1.91+j*.769,2.051,.145,.747);

  const plough=group(g,2.389,0,1.213,-.124);
  footprint(plough,0,0,1.767,2.368,1.234);
  beam(plough,forged,[-.872,.454,.593],[.872,.454,.593],.068);
  for(const k of pair){
   const wheel=group(plough,k*.683,.451,.593);wheel.rotation.y=PI/2;
   pulley(wheel,.449,7);
   strut(plough,oak,[.209*k,.421,.041],[.453*k,1.21,-.981],.129);
   beam(plough,beamWood,[k*.459,1.22,-.872],[k*.464,1.21,-1.152],.064);
  }
  block(plough,blackOak,0,.511,0,.238,.246,1.939);
  block(plough,forged,0,.312,-.285,.12,.622,.14);
  patch(plough,silver,[[-.543,.026,-.426],[.498,.031,-.577],[.293,.467,-.512],[-.073,.443,-.324]]);

  const tools=group(g,1.956,0,-end+.926);
  footprint(tools,0,0,2.666,.5,2.064);
  block(tools,blackOak,0,1.034,0,2.626,.119,.162);
  for(const k of pair)block(tools,beamWood,k*1.201,.763,0,.139,1.523,.174);
  for(let i=0;i<3;i++){
   const tool=group(tools,(i-1)*.706,0,.154);
   rod(tool,sunWood,0,.833,0,.043,1.69,.041,7);
   block(tool,forged,0,1.665,0,.528,.079,.06);
   for(let j=0;j<=2+i;j++)rod(tool,silver,.482*j/(2+i)-.241,1.884,0,.024,.401-i*.088,.004,5);
  }
  for(let i=0;i<2;i++)sack(-.942+i*.678,-2.246,1.193,red);
  footprint(g,-.613,-2.246,1.364,.674,.804);
  room.station(1.71,-1.22,PI,'Sorting the threshing tools');
  room.inspect(2.197,1.106,'Check the plough','The wheeled plough has a new iron share. Fresh straw is caught in the spokes.');
 }
}


// The corner keeps face the nearest lane inside the curtain wall.
const guardPosts=[
 ['northwest','The Armoury',-14.22,-18.48,0,8.9,2.69],
 ['northeast','Signal Tower',14.15,-18.48,0,7.5,2.71],
 ['southwest','Quartermaster',-14.1,18.55,PI/2,8.74,2.54],
 ['southeast','Infirmary',14.16,18.58,-PI/2,7.77,2.66]
];
function openTower(tower,id,name,r){
 const room=openRoom(tower,0,.052,0,0,r*2,r*1.744,3.54,id,name,'tower');
 makeRoomWalls(room,rock);
 block(tower,cutStone,0,-.061,0,r*2+.21,.196,r*1.744+.21);
}
function openBelfry(g){
 // The bell swings overhead. The octagonal stone ringing chamber is below it.
 const room=openRoom(g,0,.053,0,-PI/8,6.12,6.12,4.4,'belfry','Bell Chamber','bell');
 rod(g,cutStone,0,-.036,0,3.64,.15,3.64,8);
 rod(g,rock,0,4.52,0,3.47,.56,3.47,8);
 rod(g,cutStone,0,4.8,0,3.56,.248,3.56,8);
 for(let i=0;i<8;i++){
  const face=group(room.entry,0,0,0,i*PI/4);
  function pier(x,w){
   block(face,rock,x,2.14,2.889,w,4.34,.414);
   solid(face,x,2.889,w,.414,4.38);
   for(const y of [.216,.46,3.937])block(face,cutStone,x,y,2.946,w+.025,.173,.51);
  }
  if(i===0){
   for(const k of pair)pier(k*1.155,.31);
   block(face,rock,0,3.4,2.889,2.04,1.98,.414);
  }else{
   pier(0,2.55);
   for(const k of [-1,1]){
    const slit=group(face,0,2.31,2.889+k*.196,k<0?PI:0);
    block(slit,blackOak,0,0,.032,.34,1.32,.074);
    block(slit,cutStone,0,-.66,0,.64,.19,.3);
    block(slit,capStone,0,.69,0,.64,.18,.26);
   }
  }
 }
}
function ringHarvest(){
 bellTime=bellStrike=time;
 displayMessage('Bell Hill','The sound rolls downriver across the barley.',3);
}
function fitWatch(room){
 const {id,g,w,d,h}=room,a=w/2-.31,b=d/2-.31;
 const cloth=c=>dye('linen',c),cream=cloth(0xffeed1),ruby=cloth(0xb72d2b),teal=cloth(0x2d6871);
 const oak=timber(0x8c5734),cord=cloth(0xd1ae79);
 function ledger(x,y,z){
  const desk=group(g,x,y,z,-.11);
  block(desk,oak,0,.03,0,.62,.06,.422);
  for(const s of pair){
   block(desk,cream,s*.144,.072,0,.282,.052,.39).rotation.z=s*.07;
   for(let i=0;i<8;i++)block(desk,blackOak,s*.15,.102,(i-3.5)*.043,i%3?.19:.134,.006,.009).rotation.z=s*.07;
  }
  rod(desk,forged,.435,.06,-.12,.069,.113,.048);
  strut(desk,cream,[.435,.1,-.12],[.54,.48,-.22],.031,.02);
 }
 if(id==='belfry'){
  const bronze=steel(0xcf8c48);
  for(const s of pair){
   const x=s*1.04;
   joist(g,x,0,-1.69,4.35,.27);
   for(const y of [.29,.6,2.4,3.8])block(g,forged,x,y,-1.69,.294,.079,.297);
   strut(g,beamWood,[x,2.63,-1.69],[x*.33,3.81,-1.69],.143);
   solid(g,x,-1.69,.31,.31,4.4,false);
   const side=group(g,1.86*s,0,-.17,-s*PI/2);
   lamp(side,.08,2.19,0,1.57);
   rod(side,forged,.08,3.37,0,.025,1.67);
   barrelAt(side,0,0,.89);
   for(let i=0;i<5;i++)hoop(side,cord,0,1+i*.047,0,.257,.029).rotation.x=PI/2;
  }
  block(g,blackOak,0,3.88,-1.69,2.53,.237,.29);
  block(g,beamWood,0,2.54,-1.58,2.46,.21,.23);
  const winch=group(g,0,2.68,-1.31);
  for(const r of [.62,.692])hoop(winch,r<.68?bronze:blackOak,0,0,0,r,.067);
  for(let i=0;i<8;i++){
   const k=i*PI/4;
   strut(winch,sunWood,[0,0,0],[.64*sin(k),.64*cos(k),0],.075);
   boss(winch,gilt,.65*sin(k),.65*cos(k),.079,.047);
  }
  rod(winch,bronze,0,0,0,.16,.37,.16,12).rotation.x=PI/2;
  join(winch);
  const pull=group(g,0,1.32,-1.02);
  cable(pull,cord,[[0,0,0],[0,1.31,0],[.54,1.66,-.274],[.68,2.04,-.3],[.68,3.8,-.3]],.038);
  for(const s of pair)rod(pull,bronze,0,.109+s*.092,0,.064,.043);
  hoop(pull,gilt,0,-.159,0,.167,.043,1.23);
  join(pull);
  animations.push(t=>{
   const age=t-bellStrike;
   const swing=reducedMotion.matches||age<0?0:sin(age*5)*exp(-age*.51);
   winch.rotation.z=swing*.88;pull.position.y=1.32-abs(swing)*.44;
  });
  const mat=group(g,0,.021,-.36);
  for(const [w,d,y,m] of [[2.74,2.07,0,ruby],[2.61,1.94,.008,cord],[2.54,1.87,.016,ruby]])
   block(mat,m,0,y,0,w,.009,d);
  for(let i=-4;i<=4;i++)block(mat,cord,i*.268,.026,.81,.083,.012,.083).rotation.y=PI/4;
  room.station(0,-.55,PI,'ringing the bell');
  interact(g,0,-1,1.87,'Pull the harvest bell rope',ringHarvest);
  return;
 }
 const color=id==='northwest'?ruby:id==='northeast'?teal:id==='southwest'?cloth(0xba832d):cream;
 for(const s of pair){
  const wall=group(g,s*a,0,0,-s*PI/2);
  for(const v of [-1,1])joist(wall,b*v,0,.059,h,.164);
  block(wall,beamWood,0,h-.19,.041,2*b,.24,.199);
  lattice(wall,s*.915,1.98,.03,.533,1.06,true);
  block(g,beamWood,s*1.07,h-.226,0,.15,.23,d-.45);
  rod(g,forged,s*1.07,2.979,-.43,.017,.61);
  lamp(g,s*1.07,2.395,-.43,1.28);
 }
 const runner=group(g,0,.021,.62);
 block(runner,color,0,0,0,1.54,.017,2.14);
 for(const s of pair){
  for(const x of [.633,.706])block(runner,cord,x*s,.011,0,.026,.009,2.14);
  for(let i=-4;i<=4;i++)block(runner,cord,i*.139,.011,s*1,.071,.009,.071).rotation.y=PI/4;
 }
 // A trestle along the rear wall leaves an unbroken aisle from the doorway.
 const z=.448-b;
 solid(g,0,z,2.89,.71,.99,false);
 contact(g,0,z,4,1.43,.72,.027);
 for(const s of pair){
  for(const v of pair)block(g,beamWood,s*1.273,.435,z+v*.268,.139,.87,.126);
  block(g,blackOak,s*1.273,.217,z,.13,.117,.702);
 }
 block(g,oak,0,.22,z,2.77,.106,.096);
 block(g,blackOak,0,.796,z,2.797,.162,.642);
 block(g,sunWood,0,.924,z,2.915,.102,.744);
 candle(g,1.227,.975,z);
 if(id==='northwest'){
  for(let i=-1;i<=1;i++){
   const shield=group(g,1.28*i,2.055,.084-b);
   rod(shield,forged,0,0,0,.514,.116,.514,16).rotation.x=PI/2;
   rod(shield,i?ruby:teal,0,0,.069,.456,.047,.456,16).rotation.x=PI/2;
   for(let j=0;j<8;j++){
    const t=j*PI/4;
    boss(shield,gilt,.48*sin(t),.48*cos(t),.071,.029);
    strut(shield,gilt,[0,0,.098],[.36*sin(t),.36*cos(t),.098],.024);
   }
   boss(shield,silver,0,0,.131,.165);
  }
  for(const s of pair){
   const rack=group(g,s*(a-.23),0,0,-s*PI/2);
   solid(rack,0,0,1.65,.364,2.45,false);
   for(const y of [.11,1.36])block(rack,blackOak,0,y,0,1.653,.144,.34);
   for(let i=-2;i<=2;i++){
    const x=i*.322,rise=2.03+.111*(2-abs(i));
    rod(rack,oak,x,rise/2,0,.035,rise);
    rod(rack,gilt,x,rise,0,.053,.212);
    rod(rack,silver,x,rise+.243,0,.106,.384,.005,4);
   }
  }
  strut(g,silver,[-.65,1,z],[.68,1,z],.085,.042);
  block(g,gilt,.68,1.021,z,.062,.047,.275);
  block(g,oak,.861,1.021,z,.31,.061,.061);
  ball(g,forged,-1.081,1,z,.232,.28,.238,rough);
  rod(g,silver,-1.081,1.053,z,.25,.056);
  room.station(0,-.62,PI,'polishing blades');
  room.inspect(-1.59,.18,'Check the pike rack','Ten ash shafts, newly shod. The shortest pair carry the east gate mark.');
 }else if(id==='northeast'){
  const colors=[ruby,cream,teal,cloth(0xe4ae38),cloth(0x344c73)];
  for(let i=-2;i<=2;i++){
   const x=i*.68,t=colors[i+2];
   block(g,oak,x,2.768,.137-b,.66,.05,.083);
   for(let j=0;j<12;j++){
    const height=1.118-.231*abs(j/5.5-1);
    block(g,t,x+(j-5.5)*.045,2.75-height/2,.137-b+.019*sin(j*1.43),.048,height,.041);
   }
   block(g,i===-1?teal:cream,x,2.273,.197-b,.22,.22,.031).rotation.z=PI/4;
  }
  block(g,cream,0,.99,z,1.517,.024,.591);
  for(let i=-6;i<=6;i++){
   const u=sin(.48*i)*.123;
   block(g,teal,i*.105,1.008,z+u,.118,.008,.058).rotation.y=-.49*cos(.48*i);
   if(i%3===0)rod(g,i?ruby:gilt,i*.105,1.073,z-u,.041,.14,.012,5);
  }
  const scope=group(g,-1.024,1.26,z,.18);
  rod(scope,blackOak,0,0,0,.09,.665,.118,12).rotation.z=1.23;
  for(const s of pair){
   strut(scope,forged,[0,0,0],[.099*s,-.285,.17*s],.034);
   rod(scope,gilt,.26*s,-.091*s,0,.129,.072,.126,12).rotation.z=1.23;
   barrelAt(g,s*(a-.57),.23,.936);
   lamp(g,s*(a-.57),1.277,.23,1.55);
  }
  room.station(0,-.62,PI,'plotting signals');
  room.inspect(1.59,.2,'Read the signal code','One light for a clear road. Two call the watch. A red pennant closes the crossing.');
 }else if(id==='southwest'){
  const grid=group(g,0,2.056,.087-b);
  block(grid,blackOak,0,0,0,2.94,1.23,.126);
  for(let i=-2;i<=2;i++){
   const x=.564*i;
   block(grid,oak,x,0,.068,.502,1.133,.075);
   for(let j=0;j<4;j++)block(grid,cord,x-.138+.094*j,.25,.121,.023,.34,.017);
   block(grid,cord,x,.25,.137,.441,.019,.016).rotation.z=.433;
   for(let j=0;j<3-i;j++)block(grid,cord,x-.142+.092*j,-.267,.118,.019,.349,.017);
  }
  ledger(0,.977,z);
  for(const s of pair){
   barrelAt(g,s*(a-.461),-.92,.975);
   hamper(g,s*(a-.51),0,.1,.757,.711,.864);
   for(const i of [-1,0,1]){
    const x=s*(a-.51)+.174*i;
    ball(g,i?cord:cream,x,.922,.1,.144,.22,.291,rough);
    rod(g,oak,x,1.149,.1,.043,.082,.084);
   }
  }
  for(let j=0;j<3;j++)block(g,sunWood,-.922+.083*j,1,z,.068,.045,.528);
  room.station(0,-.62,PI,'counting rations');
  room.inspect(-1.49,.18,'Read the stores tally','Twelve measures of barley, ten of salt. Two flour sacks have gone to the infirmary.');
 }else{
  const cot=group(g,-a+.584,0,.33);
  for(const s of pair){
   for(const k of pair)block(cot,beamWood,s*.454,.283,k*.933,.105,.566,.102);
   block(cot,oak,s*.455,.403,0,.094,.162,2.11);
  }
  block(cot,cream,0,.496,0,.948,.152,2.019);
  block(cot,teal,0,.574,.302,.987,.082,1.388);
  block(cot,cream,0,.648,-.732,.721,.147,.419);
  for(const z of [.762,.843])block(cot,cream,0,.623,z,.989,.015,.028);
  solid(cot,0,0,1,2.092,.667,false);
  registerBed(cot,'infirmary.cot',.61,.87,{foot:1.26});
  for(let i=0;i<3;i++){
   const y=1.384+.411*i;
   block(g,beamWood,0,y,.225-b,2.247,.088,.427);
   for(let j=-3;j<=3;j++){
    const x=j*.281,m=[steel(0x508660),steel(0x866136),steel(0x526fa3),cream][(j+4*i+3)%4];
    rod(g,m,x,y+.139,.26-b,.095,.189,.078);
    rod(g,m,x,y+.251,.26-b,.043,.077);
    rod(g,oak,x,y+.299,.26-b,.031,.048);
   }
  }
  for(let j=0;j<3;j++)rod(g,cream,.49+.18*j,1.062,z,.084,.357).rotation.x=PI/2;
  rod(g,silver,0,1.055,z,.163,.167,.259);
  rod(g,steel(0x91b3c0),0,1.135,z,.224,.011);
  room.station(0,-.62,PI,'preparing dressings');
  room.inspect(1.139,z+.29,'Read the surgeon’s notes','Greta has set out clean linen and boiled water for the next change of watch.');
 }
}

// Workplaces use the same path planner, traffic handling and save IDs as the
// rest of the town. Destinations outside are in world metres, never warps.
function populateInteriors(){
 // Route along the steps. Without side edges a straight-line shortcut can
 // drop a walker from the raised porch to the ground in a single frame.
 const rails=stoops.flatMap(({x,z,c,s,half,n})=>pair.map(side=>{
  const d=(1+n*stairRun)/2;
  return {x:x+side*half*c+d*s,z:z-side*half*s+d*c,c,s,w:.02,d,h:.51};
 }));
 const district=(x,z,r)=>({x,z,r,here:(u,v)=>[u,v],walkHeight:(x,z)=>riverFloor({x,z,y:0}),
  barrier:b=>b.maxFeet==null,obstacles:rails.filter(b=>abs(b.x-x)<r&&abs(b.z-z)<r)});
 const market=district(0,0,24),east=district(33,-1,15),west=district(-26,2,14);
 const hall={id:'guildhall',name:guildRoom.name,shell:guildRoom,
  yaw:atan2(guildRoom.s,guildRoom.c),at:(x,z)=>point(guildRoom.root,x,z),
  work:{x:-2.28,z:-3.86,face:PI/2,task:'Charting the river'}};
 const shifts=[];
 function station(id,area,name,job,role,tint,line,errands,motion,existing=null){
  const room=id===hall.id?hall:townRooms.get(id);
  const {work,yaw,at}=room,base=at(work.x,work.z),angle=yaw+work.face;
  const n=existing||countryResident(area,name,job,role,base,errands,angle,line,tint,'keeper.'+id);
  if(existing)Object.assign(n,{area,base,angle,patrol:errands});
  const i=shifts.length,guard=role==='guard',trader=role==='shopkeeper';
  n.house=room.name;n.slot=i;n.walkSpeed=n.speed;
  n.shift={stay:trader?[49,78]:guard?[19,34]:[23,47],stops:[1,2]};
  n.wait=3+(i*7%31);
  n.body.position.set(base[0],area.walkHeight(...base),base[1]);
  n.body.rotation.y=angle;
  n.lunch=n.patrol[0];
  n.schedule=h=>{
   if(guard)return ['duty'];
   // Return in time to sound the hour, even during the meal break.
   if(id==='belfry'){
    if(h%1>.91||h%1<.02)return [work.task,base];
    if(h>=22||h<6)return ['Night watch',base];
   }
   if(h<(trader?8:6)||h>=22)return ['sleep',n.bed];
   if(job==='Innkeeper'&&h>=17)return ['serving',base];
   if(h>=19)return ['evening',base];
   if(climate.rain>.3)return ['shelter',base];
   const meal=11.5+(i%5)*.25;
   if(h>=meal&&h<meal+.5)return ['meal',n.lunch];
   return [id==='belfry'?'Checking the bell rope':work.task];
  };
  shifts.push({n,room,motion});
  return n;
 }
 station('tannery',market,'Odo','Tanner','civilian',0x907042,
  'The bark needs a week to steep. Rush it and you’ll have boots as stiff as boards.',[[-7,-1.7],[-5,0]],'scrape');
 station('cooper',market,'Fen','Cooper','civilian',0x8c4f30,
  'A new cask swells shut with a little water. I test every one before it goes to the press.',[[-5,10],[-5.48,-.55]],'scrape');
 station('red-buck',market,'Bess','Innkeeper','shopkeeper',0x8e3945,
  'The last barrel came from Russet Orchard. You can taste the frost in those apples.',[[4.8,7.3],[2.7,9]],'pour');
 const clothier=station('weaver',market,'Nella','Cloth merchant','shopkeeper',0x42658a,
  'The blue stripe is my mark. Look for it on the flour sacks from Highbank.',[[-1,11.4],[2.8,8.5]],'weave');
 station('guildhall',market,'Renn','Guild clerk','civilian',0x285368,
  'I walk the riverbank after every flood. Sometimes the map needs a new island.',[[7,-7.2],[3.3,-4.5]],'write');
 station('northwest',market,'Aldric','Armourer','guard',0x923022,
  'When the watch comes in I count the pikes, then check every head for rust.',[[-14,-13],[-16,-11]],'scrape');
 station('northeast',market,'Sella','Signal watch','guard',0x376165,
  'A lamp on Bell Hill means the road is clear. Two and I call the watch.',[[14,-13],[16,-11]],'check');
 station('southwest',market,'Brand','Quartermaster','guard',0x785437,
  'Flour and salt for the watch. Each sack gets a notch on my tally stick.',[[-10,18],[-7.6,15.2]],'write');
 const surgeon=station('southeast',market,'Greta','Surgeon','civilian',0x487764,
  'The watch bring me torn sleeves and worse. Fresh linen is worth its weight in silver.',[[10,18],[7.8,14]],'pour');
 station('chandlery',east,'Levin','Chandler','shopkeeper',0x957522,
  'A thin wick burns all evening. I plait them from the reeds along the Hart.',[[28,-.4],[33,-2.2]],'pour');
 station('stores',east,'Anke','Wharf clerk','civilian',0x5d7180,
  'The blue chalk means the dues are paid. The rest stays here until the boatman settles up.',[[39,.4],[43,-2]],'write');
 station('granary',west,'Hugh','Grain measurer','civilian',0x96643a,
  'Measure straight across the rim. A heaped scoop costs the farmer a loaf a day.',[[-27,2],[-23,3]],'pour');
 const spinner=station('cottage',west,'Rika','Spinner','civilian',0x954c66,
  'Nella takes my thread through the west gate. Her loom is at the south end of the market.',[[-24,6.6],[-29,3.8]],'weave');
 station('barn',district(28,50,15),'Aart','Farmhand','civilian',0x8d7036,
  'A dry wind does half my work. Toss the barley up and the chaff blows away.',[[28,54],[24,56]],'scrape');
 station('cider',district(-60,47,15),'Lotte','Cider maker','civilian',0x6a7630,
  'We press the bruised apples first. Tilda keeps the best fruit for her stall.',[[-60,51],[-55,53]],'scrape');
 station('belfry',district(-86,-47,13),'Oswin','Bell keeper','civilian',0x635383,
  'I count the hour on the rope. On a still day the miller hears every stroke.',[[-86,-41],[-81,-44]],'pull');
 // Preserve the miller's quest dialogue, identity and original flour run.
 const miller=npcs.find(n=>n.saveId==='willem');
 station('mill',district(76,-15,15),miller.name,miller.job,miller.role,null,miller.line,
  [miller.base,...miller.patrol],'check',miller);
 // Use actual registered cot transforms. The sleeper walks up to the open
 // side and only the pose crosses from aisle to mattress.
 function cot(n,id){
  const [item,bed]=[...beds].find(([,b])=>b.id===id);
  const side=bed.side+Math.sign(bed.side)*.47;
  n.bed=point(item,side,0);n.mattress=true;
  n.bearing=new T.Euler().setFromQuaternion(item.getWorldQuaternion(new T.Quaternion()),'YXZ').y;
  n.cot={offset:-side/n.body.scale.x,height:bed.height/n.body.scale.y};
 }
 cot(spinner,'westgate.cot');
 cot(clothier,'weaver.cot');
 cot(surgeon,'infirmary.cot');
 // Other trades keep a blanket rolled up for the night shift. These are
 // off the entrance aisle and clear of furniture, in each room's own axes.
 const bunks={mill:[3.94,-2.14,1],tannery:[2,-2.33,1],cooper:[2.73,-1.94,1], 'red-buck':[-4.68,-.25],
  guildhall:[6,-6.1],chandlery:[3,.13],stores:[2.68,.43],granary:[-1.26,0],
  barn:[2.35,-1.31,1],cider:[2.28,.93]};
 for(const {n,room} of shifts){
  if(!bunks[room.id])continue;
  const [x,z,cross]=bunks[room.id];
  n.bed=room.at(x,z);n.bearing=room.yaw+(cross?PI/2:0);
  const roll=n.roll=group(n.body);
  box(roll,cloth(0x744330),0,.072,0,.84,.113,2.01);
  box(roll,cloth(ivory),0,.16,-.71,.69,.1,.38);pack(roll);
  roll.visible=false;
 }
 animations.push(t=>{
  for(const {n,room,motion} of shifts){
   if(n.rig.distant||!n.body.visible&&(!worldTools.free||n.body.position.distanceToSquared(worldTools.viewpoint)>70*70))continue;
   if(n.sleeping&&n.cot){
    n.rig.base.position.set(n.cot.offset,n.cot.height+.213+.008*sin(t*1.8),0);
    continue;
   }
   const p=n.body.position;
   if(n.role==='guard'&&n.rig.tool)n.rig.tool.visible=!within(room.shell,p.x,p.z);
   if(n.task==='evening'||n.state!=='home'||n.path.length||n.verge||n.detour||n.sleeping||n.chatEnd>t||
    p.distanceToSquared(hero.body.position)<1.9||hypot(p.x-n.base[0],p.z-n.base[1])>.18)continue;
   workPose(n,motion,t+n.slot*1.77,t-bellStrike);
  }
 });
}
function workPose(n,motion,t,age){
 const {parts,chest,head}=n.rig;
 const beat=sin(t*2.7),pull=motion==='pull',write=motion==='write';
 const lift=pull&&age>=0?.55*sin(age*5)*exp(-age*.51):motion==='scrape'?.23*beat:0;
 chest.rotation.x=.12+lift*.28;
 head.rotation.x=.18+.035*sin(t*1.7);
 for(const arm of parts){
  const reach=motion==='weave'?arm.s*.26*beat:lift;
  arm.upper.rotation.x=(pull?-1.57:-.78)-reach;
  arm.lower.rotation.x=-.58+reach*.56;
 }
 if(motion==='check')head.rotation.y=.46*sin(t*1.4);
 if(write||motion==='pour'){
  parts[1].lower.rotation.x-=.33+(write?.13*sin(t*6):.4*sin(t*1.65));
  parts[1].upper.rotation.x+=.14*beat;
 }
}

// The avenue meets a raised well apron. All curb pieces, coping and the
// platform itself share the radii used for walking.
const wellX=1.94,wellZ=-.76;
function footing(p){
 if(guildShelter(p))return guildRoom.base;
 const inside=buildingAt(p.x,p.z);if(inside)return inside.shell.base;
 const r=hypot(p.x-wellX,p.z-wellZ);
 if(r<2.74)return r<2.54?.178:.091;
 for(const entry of stoops){
  const u=p.x-entry.x,v=p.z-entry.z;
  if(abs(u*entry.c-v*entry.s)>entry.half)continue;
  const z=u*entry.s+v*entry.c;
  if(z>=-.1&&z<1+entry.n*stairRun)return entry.y+entry.height*(1-max(0,floor((z-1)/stairRun))/entry.n)
 }
 return abs(p.x)<=18.6&&abs(p.z)<=22?0:elevation(p.x,p.z)
}
const stoops=[];
function well(){
 const g=group(world,wellX,0,wellZ);g.name='Stone well';
 const radius=1.08;
 function ring(r,t,y,h,n,offset){
  for(let i=0;i<n;i++){
   const k=i*TAU/n+offset,a=k-PI/n+.005,b=k+PI/n-.005;
   const point=(u,w,H)=>[w*sin(u),H,w*cos(u)],m=stone(choice([0xd1cabc,0xa29d94,0x928e84,0xadaea6,0xc0bcb2]));
   const P=[point(a,r,y),point(b,r,y),point(b,r-t,y),point(a,r-t,y)];
   const top=y+h+H(-.008,.007);
   const Q=P.map(([x,_,z])=>[x,top,z]);
   for(let j=0;j<4;j++)patch(g,m,[P[j],P[(j+1)%4],Q[(j+1)%4],Q[j]],.58,h);
   patch(g,m,Q,.58,t)
  }
 }
 contact(g,0,0,7.83,7.83,.69);
 rod(g,cutStone,0,.038,0,2.733,.084,2.73,54);
 ring(2.742,.3,.083,.094,36,0);
 rod(g,dye('cobble',0xe8dbc4),0,.113,0,2.46,.11,2.46,56);
 contact(g,0,0,4.27,4.27,.91,.175);
 for(let i=0;i<4;i++)ring(radius,.27,.159+i*.207,.202,14,i*.226);
 ring(radius+.082,.42,.975,.161,14,.095);
 rod(g,steel(0x334944),0,.583,0,.841,.025,.841,32);
 const bucket=group(g,-.976,1.14,.086,-.27);
 rod(bucket,beamWood,0,.147,0,.126,.284,.161,14);
 for(const y of [.042,.26])rod(bucket,forged,0,y,0,.133+.125*y,.028,.133+.125*y,14);
 rod(bucket,blackOak,0,.294,0,.148,.014,.148,14);
 cable(bucket,forged,[[-.161,.238,0],[-.128,.43,0],[0,.51,0],[.128,.43,0],[.161,.238,0]],.009,5);
 cable(bucket,sunWood,[[0,.488,0],[.171,.363,0],[.273,.041,0],[.407,-.402,0]],.016,6);
 for(let i=0;i<12;i++)solid(group(g,0,0,0,i*PI/6),0,.988,.607,.256,1.14,false);
 join(g);
 interact(g,0,0,2.46,'Draw water',()=>{
  stamina=1;displayMessage('Ice-cold well water','Stamina restored.',2);
  if(accepted.has(0))finish(0);
 });
}
function barrelAt(g,x,z,size=1,y=0){
 const b=group(g,x,y,z,H(0,6));
 const body=group(b);body.scale.setScalar(size);
 for(let i=0;i<16;i++){
  const a=group(body,0,0,0,i*PI/8);
  const c=timber(choice([0xc3b199,0xa8a490,0x927c63,0x847465]));
  for(const s of pair){
   const o=block(a,c,0,.552+s*.274,.352,.155,.56,.054);o.rotation.x=-s*.129;
  }
 }
 rod(body,blackOak,0,.55,0,.318,1.098,.318,16);
 rod(body,beamWood,0,1.097,0,.337,.017,.336,16);
 for(const p of [.061,.246,.824,1.033]){
  const r=.443-.13*abs(.55-p);
  rod(body,forged,0,p,0,r,.079,r,32);
  rod(body,silver,0,p+.037,0,r,.009,r,32);
  for(let j=0;j<6;j++)boss(body,forged,r*sin(j*PI/3),p,r*cos(j*PI/3),.023)
 }
 contact(b,0,0,1.57*size,1.44*size,.84);
 if(y===0)solid(b,0,0,.69*size,.69*size,1.09*size,false);
}
function hamper(g,x,y,z,w,h,d){
 const b=group(g,x,y,z,H(-.136,.136));
 block(b,blackOak,0,h*.5,0,w-.048,h-.012,d-.048);
 for(const s of pair){
  for(const k of pair)block(b,beamWood,w*.47*s,h*.5,d*.48*k,.072,h+.065,.074);
  for(let i=0;i<4;i++){
   block(b,sunWood,0,h*(i+.5)/4,d*.5*s,w,h/4-.014,.045);
   block(b,planks,w*.5*s,h*(i+.5)/4,0,.039,h/4-.014,d);
  }
  strut(b,beamWood,[-w*.47,.055,s*(d/2+.033)],[w*.47,h-.05,s*(d/2+.033)],.075,.061)
 }
 if(!y){solid(b,0,0,w,d,h,false);contact(b,0,0,w*1.98,d*1.87,.84)}
}
function marketStall(x,z,a,tint,wares){
 const g=group(world,x,0,z,a);g.name=wares?'Orchard stall':'Cloth stall';
 const w=3.12;
 for(const s of pair){
  for(const k of pair){
   solid(g,w*.5*s,k*.904,.103,.103,2.38);
   joist(g,w*.5*s,0,k*.904,k<0?2.91:2.26,.097);
   strut(g,beamWood,[w*.5*s,1.83,k*.904],[s*1.06,2.189,k*.904],.075,.078);
  }
  strut(g,beamWood,[w*.5*s,2.25,.931],[w*.5*s,2.96,-1.039],.103,.122);
  block(g,blackOak,0,s===1?2.23:2.89,s*.904,3.38,.115,.139);
 }
 for(let i=0;i<9;i++){
  const clothMat=dye('linen',i%2?tint:0xe9d9b8),left=(i-4.5)*.394;
  const roof=(u,v)=>[left+.394*u,2.259+v*.763-.165*sin(v*PI)-.12*cos((left+.394*u)*.85)+.02*sin(u*PI),1.107-v*2.39];
  surface(g,clothMat,6,9,roof,true,(u,v)=>[u*.64,v*4]);
  surface(g,clothMat,8,2,(u,v)=>{const [x,y,z]=roof(u,0);return [x,y-v*(.179+.068*sin(u*PI)),z+.045*v]},true);
 }
 block(g,beamWood,0,.49,.562,2.92,.887,.835);
 for(let i=0;i<18;i++)block(g,i%2?planks:sunWood,(i-8.5)*.16,.495,1,.154,.82,.055);
 for(const h of [.19,.76])block(g,beamWood,0,h,1.046,2.89,.084,.093);
 block(g,sunWood,0,.944,.586,3.13,.098,.97);
 for(let i=0;i<4;i++){
  const x=(i-1.5)*.698;
  if(wares){
   hamper(g,x,.99,.606,.657,.138,.65);
   for(let j=0;j<20;j++){
    const a=H(0,TAU),r=H(0,.27),c=choice([[0xaf3522,0xdf5122],[0xc5c444,0xb39239],[0x8c301a,0xe39c26],[0x60732a,0x83862c]][i]);
    ball(g,dye('skin',c),x+r*sin(a),1.263-r*.34,.626+r*cos(a),.079,.077,.081,rough)
   }
  }else{
   for(let j=0;j<3;j++){
    const r=rod(g,dye('linen',choice([0x815b36,0x884434,0xd3c5a5,0x3c656b])),x+.044*j,1.08+.149*j,.562,.104,.65,.11,12);
    r.rotation.z=PI/2;r.rotation.y=H(-.19,.19)
   }
  }
 }
 solid(g,0,.569,3.29,.975,1.05,false);
 contact(g,0,.562,5.7,2.75,.76);
 if(wares){barrelAt(g,-1.96,.21,.98);hamper(g,-2.16,.0,1.147,.82,.59,.79)}
 else{
  // End bands and projecting dowels on the bolts of wool.
  for(let i=0;i<4;i++)for(let j=0;j<3;j++){
   const x=(i-1.5)*.698+.044*j;
   rod(g,beamWood,x,1.08+.149*j,.562,.026,.713,.026,8).rotation.z=PI/2;
   for(const side of pair)rod(g,sunWood,x+side*.188,1.08+.149*j,.562,.11,.022,.11,10).rotation.z=PI/2
  }
 }
 join(g);
 interact(g,0,1.12,2.16,wares?'Inspect apples':'Inspect wool',()=>displayMessage(wares?'Hill apples':'Hand-dyed wool',wares?'A late harvest, still sharp and sweet.':'The blue comes from woad.',2.6))
}
function frameStall(){
 const g=group(world,-5.38,0,.17,.13);g.name='Cooper’s shed';
 for(const s of pair){
  for(const k of pair){
   joist(g,s*1.76,0,k*1.52,2.82,.198);
   strut(g,beamWood,[s*1.76,2.08,k*1.52],[s*1.03,2.718,k*1.52],.13,.151);
   solid(g,s*1.76,1.52*k,.24,.24,2.82)
  }
  block(g,beamWood,0,2.78,s*1.52,3.96,.237,.194);
  strut(g,beamWood,[0,4.19,s*1.581],[s*2.002,2.712,s*1.581],.221,.198);
  strut(g,sunWood,[0,2.8,s*1.564],[s*.851,3.49,s*1.564],.114,.134);
  block(g,beamWood,0,3.39,s*1.52,.154,1.32,.161);
  patch(g,dye('shake',0x907c67),[[s*2.08,2.735,1.675],[s*2.08,2.735,-1.675],[0,4.27,-1.675],[0,4.27,1.675]],1.46,1.25);
  block(g,blackOak,s*2.07,2.69,0,.13,.166,3.6)
 }
 block(g,beamWood,0,4.225,0,.21,.214,3.56);
 // The open lean-to holds finished casks en route to the orchard.
 block(g,blackOak,1.069,1.102,.48,.369,.083,.383);
 block(g,dye('linen',0xf3daac),1.069,1.152,.48,.317,.025,.338);
 for(let i=0;i<6;i++)block(g,blackOak,1.049,1.172,.37+i*.043,.217,.015,.011);
 interact(g,1.074,.44,1.37,'Read the cask docket',()=>displayMessage('Cooper’s shed','Three sound casks go to Russet Orchard. Return the small one to Fen for a new hoop.',4));
 barrelAt(g,.8,1.76,1.08);barrelAt(g,-.15,1.97,1.17);barrelAt(g,-1.17,1.76,1.07);
 barrelAt(g,.36,1.87,.86,1.235);barrelAt(g,1.05,.48,.96);
 hamper(g,1.82,0,2.34,.74,.57,.72);hamper(g,-.69,0,.26,.81,.82,.82);contact(g,0,1.71,6,4,.77);
 join(g);
}


function cartAt(g,x,z,a){
 const cart=group(g,x,0,z,a);
 for(const side of pair){
  const wheel=group(cart,side*.862,.552,0,PI/2);
  hoop(wheel,beamWood,0,0,0,.509,.053);
  hoop(wheel,forged,0,0,0,.554,.022);
  for(let i=0;i<10;i++){
   const k=i*PI/5;
   strut(wheel,sunWood,[0,0,0],[.5*sin(k),.5*cos(k),0],.044,.036)
  }
  beam(wheel,blackOak,[0,0,-.139],[0,0,.144],.102,.106);
  block(cart,beamWood,side*.544,.62,.934,.102,.107,4.35).rotation.x=.137;
  for(let i=0;i<3;i++){
   block(cart,planks,side*.71,.868+i*.166,0,.086,.148,2.13);
   block(cart,sunWood,0,.868+i*.163,side*1.052,1.411,.151,.069);
  }
  for(const s of pair)block(cart,beamWood,.708*side,1,.904*s,.121,.666,.119);
 }
 block(cart,beamWood,0,.718,0,1.398,.133,2.1);
 for(let j=0;j<7;j++){
  const sack=group(cart,H(-.398,.398),1.122,H(-.697,.68),H(0,6));
  sack.rotation.z=H(-.34,.34);
  shapeSack(sack);
 }
 solid(cart,0,0,1.93,2.24,1.43,false);
 solid(cart,0,1.999,1.21,1.91,.54,false);
 contact(cart,0,.038,3.8,4.7,.76);
}
function shapeSack(g){
 form(g,dye('linen',choice([0xbb9c77,0xc0ad87,0x897358])),[[-.148,.126,.127],[0,.24,.221],[.211,.216,.223],[.342,.054,.062],[.42,.128,.139]],14,.061);
 rod(g,sunWood,0,.344,0,.075,.033,.075,9)
}
function basketFlame(g,x,z){
 const p=group(g,x,0,z);
 rod(p,cutStone,0,.139,0,.34,.284,.295,8);
 rod(p,forged,0,.613,0,.114,.792,.15,9);
 rod(p,forged,0,1.036,0,.102,.354,.438,12);
 rod(p,steel(0xb28449),0,1.213,0,.449,.047,.448,12);
 for(let i=0;i<8;i++){
  const v=group(p,0,0,0,i*PI/4);
  beam(v,forged,[0,.36,.069],[0,.211,.289],.034,.036);
  beam(v,forged,[0,.946,.225],[0,1.343,.441],.031,.02);
  beam(v,blackOak,[0,1.21,-.217],[.15,1.32,.19],.047,.062)
 }
 const fire=group(p,0,1.223,0),glowColor=new T.MeshBasicMaterial({color:0xffae38});
 const tongues=[];
 for(let i=0;i<9;i++){
  const k=i*2.39,m=i%2?glowColor:new T.MeshBasicMaterial({color:0xffdc81});
  const f=rod(fire,m,.151*sin(k),.102,.151*cos(k),.082,H(.192,.42),.004,6,false);
  tongues.push(f)
 }
 lampSpill(fire,2.8,3.6,V(0,.154,0));
 animations.push(t=>{
  if(reducedMotion.matches)return;
  for(let i=0;i<tongues.length;i++){
   const q=tongues[i];q.scale.y=1+.341*sin(8.9*t+2.146*i);q.rotation.z=.257*sin(7*t+i)
  }
 });
 contact(p,0,0,1.58,1.56);solid(p,0,0,.621,.633,1.28,false)
}
function roadside(){
 const g=group(world);g.name='Traders’ lane';
 cartAt(g,-5.28,8.29,PI-.12);
 cartAt(g,11.86,-10.81,-.15);
 for(const [x,z,r] of [[-8.72,-9,.71],[-10.6,-11.62,1.11],[-7.83,-11.43,1.32],[-9,-10.85,1.15],[12.35,12.85,1.47]]){
  for(let i=0;i<22;i++){
   const h=H(.326,1.086)*r,dx=H(-1,1)*r,dz=H(-1,1)*r;
   const o=facet(g,stone(choice([0x75796e,0x8e9282,0x696b65])),x+dx,-.176,z+dz,h*.83,h,h*.91,rocky);
   o.rotation.y+=i*.4;
  }
  solid(g,x,z,3.13*r,2.7*r,r);
  meadShrub(g,x+r,z+r,r*.86,false);
 }
 for(const [x,z,h] of [[-3.13,3.662,.517],[6.523,7.406,.72],[2.756,12.82,.81],[3.457,12.989,.717],[-7.7,5.35,.81],[-6.93,5.24,.77],[10.23,-8.56,.93],[-7.48,1.91,.756]]){
  const sack=group(g,x,0,z,H(0,6));sack.scale.setScalar(h*1.81);sack.position.y=.23*h;
  shapeSack(sack);solid(g,x,z,h*.718,h*.72,h,false);contact(g,x,z,1.142,1.051)
 }
 for(const [x,z] of [[4.46,-7.93],[9.09,-7.86]])basketFlame(g,x,z);
 for(const [x,z] of [[-3.1,-9.6],[-2.2,-9.6],[7,10.38],[7.87,10.32],[8.974,10.58],[-7,12.98],[-5.93,12.86]]){
  barrelAt(g,x,z,H(.817,1.13))
 }
 for(const [x,z,w] of [[-6.82,6.57,.82],[-7.63,6.96,.79],[-8.99,-6.21,1.04],[9.04,-8.27,.94],[11.51,-7.89,1.013],[7,7.71,1.23],[-6.48,13.43,1.41],[6.78,11.8,1.23]]){
  const b=group(g,x,0,z);b.scale.setScalar(w);
  form(b,stone(0xac6a45),[[0,.211,.211],[.087,.241,.241],[.298,.327,.327],[.477,.261,.261],[.489,.298,.298],[.548,.299,.299]],16);
  rod(b,stone(0x543a27),0,.55,0,.259,.015,.261,14);
  for(let j=0;j<15;j++){
   const a=j*2.41,u=H(.034,.362),h=H(.674,1);
   beam(b,dye('linen',0x536325),[0,.532,0],[u*cos(a),h,u*sin(a)],.011,.008,5);
   ball(b,dye('linen',choice([0xe5b532,0xb44427,0xd78d29])),u*cos(a),h,u*sin(a),.059,.028,.052,rough)
  }
  solid(g,x,z,.521,.528,.7,false);contact(g,x,z,1.14,1.14)
 }
 join(g,true,16);
}

// Clip each stone against its neighbours, then shrink and bevel the
// resulting polygon. Joints stay irregular even at grazing camera angles.
function laySetts(){
 const rng=worldRandom('setts'),v=[],norm=[],uv=[],indices=[],rgb=[];
 const sites=[];
 const nx=49,nz=90;
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
  const z=(j-43)*.297+rng(-.11,.11);
  const x=(i-22+(j%2)*.48)* .421+rng(-.153,.153)+.207*cos(.935*z);
  sites.push({x,z})
 }
 function vertex(x,y,z,c,t,normal){
  v.push(x,y,z);uv.push(x*.82,z*.82);rgb.push(c.r*t,c.g*t,c.b*t);
  norm.push(normal.x,normal.y,normal.z);
 }
 for(let j=1;j<nz-1;j++)for(let i=1;i<nx-1;i++){
  const {x,z}=sites[j*nx+i],rr=hypot(x-wellX,z-wellZ);
  const road=min(abs(x-.8)-2.89,rr-5.8,max(abs(z-4)-1.085, x+2.42),max(abs(x-6.12)-1.88,z+2.72));
  if(road>rng(-.46,.65)||rr<2.66||z< -10.61||z>12.8)continue;
  let shape=[[-.48,-.41],[-.48,.41],[.48,.41],[.48,-.41]];
  for(let m=-2;m<=2;m++)for(let k=-2;k<=2;k++){
   if(m===0&&k===0)continue;
   const near=sites[(j+m)*nx+i+k];
   if(!near)continue;
   const dx=near.x-x,dz=near.z-z,d=(dx*dx+dz*dz)*.5;
   if(d>.59)continue;
   const next=[];
   for(let h=0;h<shape.length;h++){
    const [u,w]=shape[h],[a,b]=shape[(h+1)%shape.length];
    const q=u*dx+w*dz-d,r=a*dx+b*dz-d;
    if(q<0)next.push([u,w]);
    if((q<0)!==(r<0))next.push([mix(u,a,q/(q-r)),mix(w,b,q/(q-r))]);
   }
   shape=next;
  }
  const tone=choice([0xbeb5a6,0xc0bcae,0xb0a899,0xd1c9b9,0x928e84,0xaaa799,0x989797,0xa39e92]);
  const c=C(tone).multiplyScalar(rng(.665,1.092));
  const size=clamp(.923-.25*max(0,road)-rng(0,.092),.57,.96);
  const height=rng(-.011,.009);
  const start=v.length/3,up=V(0,1,0);
  vertex(x,height,z,c,1.12,up);
  for(let h=0;h<shape.length;h++){
   const [u,w]=shape[h],[a,b]=shape[(h+1)%shape.length];
   for(const f of [.111,.859]){
    const X=mix(u,a,f),Z=mix(w,b,f);
    vertex(x+X*size*.778,height-.01+rng(-.005,.004),z+Z*size*.778,c,1,V(X,.741,Z).normalize());
    vertex(x+X*size,height-.025,z+Z*size,c,.78,V(X,.153,Z).normalize());
    vertex(x+X*size,-.078,z+Z*size,c,.39,V(X,.031,Z).normalize());
   }
  }
  for(let k=0;k<shape.length*2;k++){
   const a=start+1+k*3,b=start+1+(k+1)%(shape.length*2)*3;
   indices.push(start,a,b,a,a+1,b,b,a+1,b+1,a+1,a+2,b+1,b+1,a+2,b+2)
  }
 }
 const material=dye('stone').clone();material.vertexColors=true;material.roughness=.627;
 material.normalScale.set(.9,.9);
 const o=mesh(world,geo(v,indices,uv,rgb,norm),material,0,0,0,false);o.name='Hand-set stones';flatBatch(o);
}

// The crown of each course sits over the joint between the sunken ground
// mesh and the market paving. Outside the sill the stones fall to grade.
function gateSill(u){
 return .017-.081*smooth(18.86,19.74,u);
}
function gateRoad(){
 const west=group(world),east=group(world);
 west.name='Westgate tracks';east.name='Eastgate tracks';
 const rng=worldRandom('gate tracks');
 const tones=[0xbaa98c,0xa69b85,0xc0ad98,0xb3a38a,0x928879,0xbaada0];
 const flagstone=()=>stone(tones[floor(rng(0,tones.length))]);
 for(const s of pair){
  const g=s>0?east:west;
  const lane=s===1?-3.3:4;
  const centre=u=>lane-(s>0?1.18*(1-smooth(8.7,17.4,u)):0);
  // A staggered double row of long sill stones. The narrower edging
  // extends into the building plinths at the jambs on both faces.
  for(let i=0;i<5;i++){
   const u=17.49+.46*i;
   for(let j=0;j<9;j++){
    const z=lane+(j-4)*.587+(i%2?.127:-.123),y=gateSill(u);
    const o=block(g,flagstone(),s*u,y-.089+rng(-.005,.004),z,.448,.17,.571);
    o.rotation.z=s*(gateSill(u+.23)-gateSill(u-.23))/.46;
   }
  }
  for(let j=0;j<27;j++){
   const u=17.107-.357*j;
   for(let i=-5;i<=5;i++){
    const z=centre(u)+(i+(j%2?.18:-.18))*.372+rng(-.028,.028);
    const wear=abs(abs(i)-2)*.138+.59*(j/29)**2;
    if(rng()<wear)continue;
    const h=rng(-.024,.002);
    const o=block(g,flagstone(),s*u,h-.067,z,rng(.298,.356),.132,rng(.289,.35));
    o.rotation.set(rng(-.025,.025),rng(-.05,.05),rng(-.044,.044));
   }
  }
  // Foundation water table and alternating headers, with a deeper
  // footing on the field side of the rampart.
  for(const k of pair){
   const span=22-lane*k-2.99;
   for(const side of pair){
    const x=(18+side*.77)*s,z=lane+k*(2.99+span*.5);
    block(g,stone(0x70695d),x,.183,z,.46,.74,span);
    block(g,cutStone,x,.514,z,.57,.147,span);
    for(let i=0;i<floor(span/.92);i++){
     block(g,flagstone(),x+side*s*.197,.214,lane+k*(3.46+i*.92),.164,.42,.899);
    }
    const edge=(18+side)*s;
    contact(g,edge,lane+k*3.93,2.01,6.52,.92,side<0?-.029:-.073);
    contact(g,s*18,lane+2.21*k,6.28,1.81,.89,.018);
    block(g,capStone,x,1.15,lane+k*2.52,1.11,.164,.94);
   }
   for(const [u,d,r] of [[19.22,3.54,.87],[19.39,4.36,1.01],[19.07,5.29,.71],[19.11,9.12,1.27],[16.77,3.2,.64],[16.54,4.17,.71]]){
    const X=s*u,Z=lane+k*d,Y=u<18?-.038:elevation(X,Z);
    meadShrub(group(g,X,Y,Z),0,0,r,rng()<.44);
   }
   for(let i=0;i<240;i++){
    const u=rng(11.9,22.26),x=s*u,z=centre(u)+k*rng(1.43,3.48),y=u<18.6?-.039:elevation(x,z);
    if(u>17.15&&u<19.94&&abs(z-lane)<2.57)continue;
    const r=rng(.022,.11);
    if(i%3===0)facet(g,flagstone(),x,y,z,r,.61*r,r*.82);
    else if(i%3===1){
     const shade=dye('linen',i%2?0xa9a353:0x667135);
     for(let j=0;j<6;j++){
      const v=x+rng(-.1,.1),w=z+rng(-.1,.1);
      patch(g,shade,[[v-.018,y,w],[v+.018,y,w],[v+rng(-.07,.07),y+rng(.076,.29),w+rng(-.08,.08)],[v-.016,y+.036,w]],.084,.24);
     }
    }else{
     patch(g,dye('linen',i%2?0xbe8831:0xddad4e),[[x-r,y+.018,z],[x,y+.033,z+.48*r],[x+r,y+.012,z],[x,y+.014,z-.41*r]],.19,.1);
    }
   }
  }
  // The guild colours hang below the parapet so both routes read at eye level.
  for(const side of pair)for(const k of pair){
   const sign=group(g,s*(18+side*.977),0,lane+3.68*k,s*side*PI/2);
   const fabric=dye('linen',s>0?0xbb4325:0x397677);
   block(sign,beamWood,0,4.39,0,1.23,.094,.078);
   patch(sign,fabric,[[-.473,4.38,.034],[.473,4.38,.034],[.473,2.44,.101],[-.473,2.44,.101]],1.3,2.2);
   patch(sign,fabric,[[-.473,2.44,.1],[.473,2.44,.1],[0,1.96,.14],[0,1.96,.14]]);
   for(const a of pair){
    strut(sign,dye('linen',0xf3cb72),[0,2.13,.14],[a*.382,2.5,.117],.049);
    strut(sign,dye('linen',0xf3cb72),[0,2.95,.111],[a*.29,3.27,.101],.052);
    strut(sign,dye('linen',0xf3cb72),[0,3.65,.105],[a*.29,3.27,.101],.052);
   }
  }
 }
 for(const [x,z,r] of [[16.21,.41,1.08],[15.27,.39,.83],[20.41,-6.84,1.07],[20.56,-7.77,.91],[-20.54,7.63,1.14],[-20.51,8.52,.97],[-13.43,1.15,.88],[-14.28,1,.91]]){
  const g=x>0?east:west,y=abs(x)<18.6?-.039:elevation(x,z);
  barrelAt(group(g,x,y,z),0,0,r);
 }
 for(const [x,z,r] of [[16.1,-7.07,.83],[15.16,-7.27,.93],[-20.61,.64,.97],[-20.51,-.47,.84],[20.67,.24,.89]]){
  const g=x>0?east:west,y=abs(x)<18.6?-.039:elevation(x,z);
  const crate=group(g,x,y,z);
  hamper(crate,0,0,0,r,.76*r,r);
  if(r>.9)hamper(crate,0,.81*r,0,r*.78,.53*r,r*.86);
 }
 join(west);join(east);
}

// Warm ochre highlights, cool umber in the shadows.
const paintMarket=daylightPass();

// The inn, guildhall and tavern all have lamps. Keep the shader layout
// constant across doorways and render the four closest indoor sources.
const lamps=[];
function indoorLamp(parent,lamp,x,y,z){
 const origin=parent.localToWorld(V(x,y,z));
 lamps.push({lamp,origin,parent,range:0});
 return lamp;
}
function lightTown(){
 const slots=Array.from({length:4},()=>add(world,new T.PointLight(0,0),0,0,0));
 animations.push(()=>{
  const p=worldTools.viewpoint;
  for(const light of lamps){
   light.range=p.distanceToSquared(light.origin);
   for(let q=light.parent;q&&q!==world;q=q.parent)if(!q.visible){light.range=Infinity;break}
  }
  lamps.sort((a,b)=>a.range-b.range);
  for(let i=0;i<slots.length;i++){
   const {origin,lamp,range}=lamps[i],slot=slots[i];
   slot.position.copy(origin);slot.color.copy(lamp.color);
   slot.distance=lamp.distance;slot.decay=lamp.decay;
   slot.intensity=range===Infinity?0:lamp.intensity;
  }
 });
}

// These broad, almost flat batches have very loose bounding spheres.
// Test the actual bounds on the main pass. Only non-casters qualify.
const flatViews=[],marketFrustum=new T.Frustum(),clipMatrix=new T.Matrix4();
function flatBatch(mesh){
 mesh.geometry.computeBoundingBox();
 mesh.updateWorldMatrix(true,false);
 flatViews.push({mesh,bounds:mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld)});
}
function renderTown(renderer,scene,camera,hidden){
 marketFrustum.setFromProjectionMatrix(clipMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
 for(const {mesh,bounds} of flatViews)if(mesh.visible&&!marketFrustum.intersectsBox(bounds)){
  mesh.visible=false;hidden.push(mesh);
 }
 try{paintMarket(renderer,scene,camera)}
 finally{
  for(const item of hidden)item.visible=true;
 }
}

// The dirt edge of each road is blended in world space. A second,
// differently sized sample breaks up the repeating colour of the cobbles.
function dressRoad(material){
 material.onBeforeCompile=shader=>{
  shader.uniforms.grit={value:finishMaps.sand.map};
  shader.vertexShader='varying vec3 street;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n street=position;');
  shader.fragmentShader='varying vec3 street; uniform sampler2D grit;\n'+shader.fragmentShader
   .replace('#include <map_fragment>',`
    vec2 p=street.xz;
    float apron=texture2D(grit,p*.053).r;
    float dust=texture2D(grit,p*.411).r;
    float fine=texture2D(grit,p*1.216).r;
    float ground=abs(p.x-.18*sin(1.82*p.y)-.8)-2.94;
    float rim=length(p-vec2(1.94,-.76))-5.84;
    float margin=min(ground,rim);
    margin=min(margin,abs(p.x-6.12)-1.81+max(0.,p.y+3.)*.8);
    margin=min(margin,abs(p.y-4.)-1.315+max(0.,p.x+2.25)*.76);
    float edges=smoothstep(-1.33,.79,margin+(apron-.193)*2.18+(dust-.19)*2.2);
    float scatter=smoothstep(.03,.58,dust*.65+apron-.26)*.51;
    float earth=clamp(edges+scatter,0.,1.);
    vec3 chips=texture2D(map,p*.142).rgb;
    vec3 dirt=vec3(.62,.399,.233)*(.17+.85*dust+.43*fine)*(.58+1.12*apron);
    vec3 stones=vec3(.112,.101,.084)*(.28+.74*chips+1.46*dust);
    diffuseColor.rgb=mix(stones,dirt,earth);
   `)
   .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n normal=normalize(mix(normal,nonPerturbedNormal,edges*.65));');
 };
}
function meadShrub(g,x,z,size,autumn=true){
 const p=group(g,x,0,z),base=autumn?[0xffbb39,0xffcf4a,0xd4b33a,0xe3c233,0xffde73]:[0x5c6e36,0x81933f,0x6a6e28,0x6e8041];
 const leaves=base.map(t=>dye('linen',t));
 contact(g,x,z,size*2.7,size*2,.68);
 for(let i=0;i<24;i++){
  const a=i*2.395,u=H(.15,.83),r=u*size,h=H(.56,1.08)*size*(1-u*.48);
  const apex=[r*cos(a),h,r*sin(a)],mid=[apex[0]*.38,h*.51,apex[2]*.38];
  beam(p,beamWood,[0,-.04,0],mid,.013*size,.009*size,5);
  beam(p,beamWood,mid,apex,.009*size,.004*size,5);
  for(let j=0;j<14;j++){
   const k=j/14,phi=j*2.57+a,U=cos(phi),V=sin(phi),b=H(.097,.205)*size;
   const X=mix(mid[0],apex[0],k),Z=mix(mid[2],apex[2],k),Y=H(-.035,.035)+h*(.41+.6*k);
   const length=b*H(.63,1.1),lift=H(.23,.98)*b,w=H(.15,.326)*b;
   const tip=[X+U*length,Y+lift,Z+V*length];
   const sx=X+U*length*.44,sz=Z+V*length*.44;
   const A=[sx-V*w,Y+.64*lift,sz+U*w],B=[sx+V*w,Y+.58*lift,sz-U*w];
   const spine=[sx,Y+.64*lift+.014,sz];
   const shade=choice(leaves);
   patch(p,shade,[[X,Y,Z],A,tip,spine],.14,.24);
   patch(p,shade,[[X,Y,Z],spine,tip,B],.14,.24)
  }
 }
}
function garden(){
 const g=group(world);g.name='Late summer';
 for(const [x,z,r,a] of [[-1.633,8.36,.71],[-2.25,8.09,.92],[-2.8,7.63,.69],[1.984,8.47,.62],[2.5,8.13,.91],
 [-3.34,4.89,.63,false],[-4.8,4.88,.8],[-1.47,-5.27,.53,false],[6.88,1.43,.93],[11.56,-8.69,1.17,false],[10.49,-8.13,.91],
 [-7.93,-6.34,1.37,false],[-7.73,-5.68,.74],[5.41,12,.91],[-4,13.66,.86,false],[-3.97,13.4,.74]])meadShrub(g,x,z,r,a);
 for(let i=0;i<2180;i++){
  const x=H(-9,8),z=H(-9.5,14),r=hypot(x-wellX,z-wellZ);
  if(r<2.8||abs(x-.8)<2.13&&H()<.935)continue;
  const radius=H(.018,.064),y=.006,k=H(0,6.28),dx=cos(k)*radius,dz=sin(k)*radius;
  if(H()<.55){
   patch(g,dye('linen',choice([0xb87939,0xbd8b44,0x94832e,0xdfac3e])),[[x-dx,y,z-dz],[x-.5*dz,y+.012,z+.5*dx],[x+dx,y+.016,z+dz],[x+.48*dz,y,z-.48*dx]],.17,.085)
  }else if(H()<.4){
   facet(g,stone(choice([0xa7937a,0x604e40,0x917d69])),x,0,z,radius,.41*radius,.63*radius)
  }else if(abs(x-.8)>3.54&&r>4.65){
   for(let j=0;j<8;j++){
    const u=x+H(-.104,.104),v=z+H(-.102,.102);
    patch(g,dye('linen',choice([0x708036,0xa59544,0x6e6425])),[[u-.013,0,v],[u+.014,0,v],[u+H(-.071,.071),H(.05,.241),v+H(-.09,.09)],[u-.003,.046,v]],.074,.34)
   }
  }
 }
 join(g,false,16);
 for(const o of g.children)if(o.isMesh&&!o.castShadow)flatBatch(o);
}
function porch(g){
 for(const z of [2.26,4.53,7.63]){
  joist(g,3.8,0,z,3.02,.224);
  solid(g,3.8,z,.223,.223,3.19);
  contact(g,3.8,z,1.32,1.32,.81);
  block(g,cutStone,3.8,.162,z,.37,.352,.384);
  for(const s of pair)strut(g,beamWood,[3.8,2.081,z],[3.8,2.938,z+.833*s],.159,.163);
  strut(g,beamWood,[3.8,2.11,z],[4.686,2.993,z],.165,.156);
  strut(g,blackOak,[3.45,3.043,z],[8.4,4.847,z],.16,.19)
 }
 block(g,blackOak,3.756,2.927,4.93,.217,.279,6.52);
 for(let i=0;i<23;i++){
  const z=1.782+i*.283;
  block(g,beamWood,5.955,3.95,z,5.36,.097,.276).rotation.z=.34
 }
 patch(g,dye('shake',0x8c8677),[[3.41,3.16,8.23],[3.41,3.16,1.66],[8.6,5.01,1.66],[8.6,5.01,8.23]],3,2.3);
 // Carved antlers on both sides of the iron-bound hanging shield.
 const sign=group(g,4.73,2.389,4.18,-.65);
 for(const side of pair)rod(sign,forged,side*.206,.514,0,.014,.61,.014,7);
 const outline=[[0,-.513],[.314,-.191],[.379,.342],[0,.49],[-.379,.342],[-.314,-.191]];
 for(let i=0;i<6;i++){
  const [x,y]=outline[i],[u,v]=outline[(i+1)%6];
  mesh(sign,geo([0,0,0,x,y,0,u,v,0],[0,1,2],[.5,.5,.5+x,.5+y,.5+u,.5+v]),sunWood);
  strut(sign,forged,[x,y,0],[u,v,0],.053,.074);
 }
 for(const s of pair)for(const d of pair){
  const z=d*.036;strut(sign,blackOak,[0,-.292,z],[s*.047,.018,z],.043,.028);
  strut(sign,blackOak,[s*.047,.018,z],[s*.23,.163,z],.033,.035);
  for(const k of [.13,.21])strut(sign,blackOak,[s*k,k-.08,z],[s*(k+.018),k+.061,z],.024,.019)
 }
 barrelAt(g,7.22,7.83,1.19);barrelAt(g,6.44,7.54,.806);hamper(g,6.41,7.99,.87,.79,.69,.66);
}
function skyline(){
 const g=group(world);g.name='Hill fort';
 for(const side of pair){
  const lane=side===1?-3.3:4;
  for(const end of pair){
   const span=22-lane*end-2.66;
   lowWall(g,side*18,lane+end*(2.66+span/2),1.5,span,5.5);
  }
  lowWall(g,0,22*side,37,1.16,4.5);
  for(let j=-17;j<=17;j+=1.64)block(g,rock,j,4.922,side*22,.966,.81,1.07);
  for(let j=-21;j<=21;j+=1.64)block(g,rock,side*18,5.86,j,1.31,.86,.993);
  const passage=group(g,18*side,0,lane,side*PI/2);
  block(passage,rock,0,4.86,0,5.55,1.28,1.5);
  // Twin archivolts with a suspended oak portcullis above the clear opening.
  for(const f of pair){
   const face=group(passage,0,0,f*.85,f<0?PI:0);
   for(const k of pair){
    joist(face,k*2.53,0,0,3.98,.33);
    block(face,cutStone,k*2.58,.58,0,.78,1.16,.71);
    for(let i=0;i<7;i++)block(face,stone(i%2?0xa9a197:0xc2b59d),k*2.56,1.4+i*.33,0,.57,.316,.58);
    strut(face,beamWood,[k*2.46,2.39,.38],[k*1.13,3.89,.38],.22,.21);
   }
   for(let i=-8;i<=8;i++){
    const a=i*.182;
    block(face,i===0?capStone:cutStone,2.55*sin(a),3.49+1.6*cos(a),0,.473,.52,.65).rotation.z=-a;
   }
   block(face,blackOak,0,3.96,.21,5.41,.29,.43);
   braid(face,0,3.97,.44,5.03,.22,sunWood);
   for(let i=-6;i<=6;i++)block(face,beamWood,i*.316,4.53,.022,.126,1.6-abs(i)*.126,.21);
  }
  for(const k of pair)solid(passage,k*2.57,0,.69,2.4,5.3);
  block(passage,cutStone,0,5.59,0,6.17,.23,1.92);
  for(const k of pair){
   const banner=group(passage,k*2.57,0,0);
   rod(banner,beamWood,0,6.95,0,.058,3.26,.048,8);
   waveFlag(banner,0,8.48,0,side>0?0xb63b24:0x338389,1.69,.75);
  }
 }
 for(const [id,name,x,z,angle,h,r] of guardPosts){
  const tower=group(g,x,0,z,angle);
  openTower(tower,id,name,r);
  block(tower,rock,0,(h+3.592)/2,0,2*r,h-3.592,r*1.744);
  for(let i=0;i<3;i++)block(tower,cutStone,0,h-.19-i*.237,0,2*r+.434-i*.12,.213,r*1.744+.428-i*.12);
  for(const s of pair){
   for(const a of [-1,0,1]){
    block(tower,blackOak,a*r*.568,h-1.964,s*(r*.872+.048),.216,1.145,.122);
    block(tower,beamWood,r*.77*a,h+.68,s*r*.772,.241,1.844,.225);
   }
   patch(tower,dye('shake',0x827565),[[-r-.59,h+1.15,s*(r+.406)],[r+.59,h+1.15,s*(r+.406)],[r*.73,h+3.309,0],[-r*.73,h+3.309,0]],2,2);
   patch(tower,dye('shake',0x907862),[[s*(r+.59),h+1.15,-r-.406],[s*(r+.59),h+1.15,r+.406],[s*r*.73,h+3.309,0],[s*r*.73,h+3.309,0]],2,1.54);
  }
 }
 join(g,false)
}
function edges(){
 skyline();
 const g=group(world);g.name='Red Buck porch';
 porch(g);join(g);
 garden();
}

// Bend the elbow as one surface. Vertices on both sides of the elbow share
// bone weights to preserve the silhouette between walking and guarding.
function flexArm(upper,lower,m,side){
 const rings=[
 [-.619,.036,.042,-.01,.039],[-.536,.047,.05,-.015,.043],
 [-.478,.052,.059,-.015,.046],[-.419,.066,.071,-.011,.052],
 [-.374,.065,.067,-.019,.05],[-.344,.054,.06,-.027,.04],
 [-.323,.055,.061,-.028,.038],[-.297,.06,.062,-.017,.038],
 [-.266,.068,.071,-.007,.036],[-.214,.073,.086,-.013,.034],
 [-.174,.081,.093,-.012,.03],[-.142,.078,.088,-.005,.028],
 [-.116,.079,.084,.002,.023],[-.074,.095,.092,.002,.022],
 [-.019,.094,.093,0,.009],[.027,.085,.092,-.008,-.007],
 [.057,.073,.074,-.015,-.017],[.075,.046,.054,-.017,-.022]
 ];
 const temp=group(upper),source=form(temp,m,rings.map(([y,w,d,z,x])=>[y,w,d,z,x*side]),24),geom=source.geometry;
 temp.removeFromParent();
 const attr=geom.attributes.position,skinIndex=[],skinWeight=[],colors=[];
 for(let i=0;i<attr.count;i++){
  const y=attr.getY(i),f=1-smooth(-.392,-.266,y),a=i%25*TAU/24;
  const cut=.013*sin(a*3+2*y)+.007*sin(6*a-12*y);
  const mid=smooth(-.33,-.176,y)*(1-smooth(-.17,-.034,y));
  attr.setZ(i,attr.getZ(i)+mid*cut);
  const value=1-.48*smooth(-.119,.011,y)-.18*mid*cos(3*a+2*y)-.23*(1-smooth(0,.046,abs(y+.33)));
  colors.push(value,value*.975,value*.975);
  skinIndex.push(0,1,0,0);skinWeight.push(1-f,f,0,0)
 }
 geom.computeVertexNormals();
 geom.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geom.setAttribute('skinIndex',new T.Uint16BufferAttribute(skinIndex,4));
 geom.setAttribute('skinWeight',new T.Float32BufferAttribute(skinWeight,4));
 const material=m.clone();material.vertexColors=true;
 const arm=add(upper,new T.SkinnedMesh(geom,material));
 arm.castShadow=arm.receiveShadow=true;
 upper.updateWorldMatrix(true,true);
 arm.bind(new T.Skeleton([upper,lower]));
 arm.frustumCulled=false;
}
// Radial sections in metres, with offsets for the calf, elbow, brow and chin.
// Each rigid section is batched once in the local coordinates of its joint.
function person(x,z,angle,kind){
 const player=!kind,guard=kind===1,female=kind===2||kind===4,civilian=kind>1;
 const body=group(world,x,0,z,angle);body.name=['Traveller','Watchman','Orchard vendor','Wool merchant','Townswoman','Porter'][kind];
 const root=group(body,0,.913,0),chest=group(root,0,.074,0),head=group(chest,0,.67,.011),parts=[],gear={};
 const complexion=skin([0xeab499,0xd39872,0xc28358,0xb47c59,0xffd0ad,0xe5ac85][kind]);
 const bronze=dye('iron',0xb18552),hide=dye('hide',guard?0x543228:0x593b2d),trim=dye('hide',0x2d211b);
 const wool=dye('linen',[0x655241,0x793933,0x617161,0x35535b,0x985444,0x84775f][kind]);
 const fabric=civilian?wool:hide;
 const hairColor=[0x604326,0x362a21,0x3e2418,0x302318,0x874624,0x5a422f][kind];
 const locks=dye('locks',hairColor);
 const s=female?.927:kind===5?.974:1;
 body.scale.set(s*(female?.924:1),s,s);
 const groundShadow=contact(body,0,0,1.19,.76,.82);
 function limb(parent,y,x,z=0){return group(parent,x,y,z)}
 function shape(g,m,rings,n=16,flute=0){return form(g,m,rings,n,flute)}
 const bodice=group(chest),upperWear=group(chest);
 shape(upperWear,complexion,[[.419,.215,.132],[.528,.239,.133],[.584,.189,.101,-.021],[.63,.081,.082,-.007],[.747,.077,.077,.015]],22);
 const model=[[.006,.168,.126],[.071,.153,.118],[.137,.16,.118],[.287,.186,.139],[.429,.236,.153],[.502,.255,.141,-.006],[.536,.251,.149,-.013],[.582,.201,.135,-.013],[.608,.119,.108,-.019]];
 shape(bodice,fabric,model,26,.016);
 if(player){
  // The travelling tunic remains visible while switching armour.
  const coat=group(chest);
  shape(coat,wool,model.map(([y,w,d,z])=>[y,w-.009,d-.013,z]),24,.006);
  const plate=group(chest);
  shape(plate,silver,model.map(([y,w,d,z])=>[y,w+.008,d+.011,z]),24,.023);
  for(const s of pair)strut(plate,bronze,[0,.236,.166],[s*.17,.498,.121],.026,.018);
  for(const h of [.058,.103])shape(plate,forged,[[h,.174,.141],[h+.024,.183,.147]],22);
  join(plate);join(coat);
  gear.plate=[plate];gear.leather=[bodice];gear.arms=[];gear.greaves=[];
 }
 for(let i=0;i<5;i++){
  const y=.088+i*.059,w=.167+i*.012;
  const strip=group(bodice,0,y,0);
  shape(strip,i%2?hide:fabric,[[-.024,w,.128+i*.006],[-.016,w+.007,.134+i*.006],[.032,w+.015,.136+i*.006]],22,.013);
  if(!civilian)shape(strip,trim,[[-.019,w+.005,.136+i*.006],[-.013,w+.007,.137+i*.006]],22);
 }
 for(const side of pair){
  // Conforming crossed leather straps with a stitched bronze welt.
  const path=[[side*.176,.586,-.094],[side*.139,.53,-.147],[side*.066,.47,-.172],[0,.418,-.177],[-side*.077,.349,-.158],[-side*.118,.3,-.129],[-side*.145,.235,-.092]];
  const strap=group(bodice);
  for(let i=0;i<path.length-1;i++){
   const a=path[i],b=path[i+1];
   const offset=(p,k,d)=>[p[0]+k,p[1],p[2]-d-(side*.003)+k*p[0]*2.8];
   patch(strap,trim,[offset(a,-.032,.003),offset(a,.032,.003),offset(b,.032,.003),offset(b,-.032,.003)],.14,.28);
   for(const k of pair)beam(strap,side>0?bronze:hide,offset(a,k*.025,.006),offset(b,k*.025,.006),.003,.003,5);
   if(i%2===0)boss(strap,bronze,...offset(a,0,.008),.008)
  }
  strut(bodice,trim,[side*.175,.547,.105],[side*.095,.13,.115],.052,.029);
  if(!civilian){
   const pauldron=group(chest,side*.204,.482,-.026);pauldron.rotation.z=side*-.339;
   for(const [j,m] of [[0,trim],[1,bronze],[2,hide],[3,trim],[4,fabric]]){
    const y=-.006+j*.019,w=.154-j*.012;
    shape(pauldron,m,[[y,w,.188-j*.008],[y+.021,w-.011,.183-j*.008],[y+.031,w-.018,.16-j*.008]],16)
   }
   for(let j=-2;j<=2;j++)boss(pauldron,gilt,side*j*.043,.036,-.169+.008*j*j,.009);
   join(pauldron);if(player)gear.arms.push(pauldron)
  }
 }
 if(!civilian){
  const clasp=group(bodice,0,.418,-.194,PI);
  block(clasp,bronze,0,0,0,.109,.109,.015).rotation.z=PI/4;
  block(clasp,trim,0,0,.01,.088,.088,.012).rotation.z=PI/4;
  for(const a of pair)strut(clasp,gilt,[0,.048,.019],[a*.036,-.006,.019],.006,.007);
  boss(clasp,gilt,0,-.013,.018,.014);
 }
 const skirt=group(root,0,-.913,0);
 shape(skirt,fabric,[[civilian&&female?.178:.692,.264,.198],[.84,.22,.141],[.99,.168,.131],[1.046,.164,.126]],24,.054);
 if(!civilian)for(let i=0;i<15;i++){
  const panel=group(skirt,0,.91,0,i*TAU/15),size=H(.175,.266);
  patch(panel,i%3?trim:hide,[[-.046,-size,.236],[.046,-size,.236],[.04,.02,.168],[-.04,.02,.168]],.23,.56);
  for(const h of [-size+.024,-.016])boss(panel,bronze,0,h,h<-.05?.233:.189,.009)
 }
 shape(skirt,trim,[[.933,.198,.155],[1.046,.185,.146]],24);
 shape(skirt,bronze,[[.973,.199,.158],[.981,.198,.158]],24);
 const bag=group(skirt,-.008,1.016,-.161,PI-.055);
 shape(bag,dye('hide',0x947153),[[-.15,.095,.03],[-.122,.13,.059],[-.014,.125,.043],[.026,.111,.036]],16,.046);
 shape(bag,dye('hide',0x604837),[[-.067,.124,.022,.035],[-.046,.134,.03,.046],[.016,.126,.024,.035],[.034,.112,.025,.02]],16,.046);
 block(bag,trim,0,-.052,.065,.037,.139,.017);boss(bag,bronze,0,-.091,.081,.015);
 block(skirt,bronze,0,.986,.165,.112,.076,.026);
 if(!civilian)for(let j=0;j<119;j++){
  const a=TAU*j/119;
  const x=.207*sin(a),z=.16*cos(a);
  beam(skirt,dye('locks',choice([0xb4a68c,0x827459,0x8e816b])),[x,.984,z],[x*1.091,H(.893,.964),z*1.131],.018,.002,5)
 }
 for(const side of pair){
  const leg=limb(root,-.009,side*.102),thigh=group(leg),knee=limb(leg,-.433,0);
  const calf=group(knee,0,0,.011),foot=group(knee,0,-.377,0);
  shape(thigh,wool,[[-.47,.077,.082,.022],[-.378,.083,.086,.013],[-.316,.088,.097],[-.198,.105,.113],[-.063,.113,.124],[.059,.09,.118]],14,.034);
  shape(calf,hide,[[-.425,.064,.076],[-.358,.063,.071,-.011],[-.306,.068,.075],[-.212,.079,.086,-.013],[-.124,.083,.09,-.01],[-.066,.077,.087],[.031,.076,.078,.01]],14,.036);
  for(const y of [-.31,-.246,-.119,-.061])rod(calf,trim,0,y,0,.088,.027,.09,14);
  shape(foot,trim,[[-.088,.079,.142,.057],[-.058,.084,.144,.056],[-.023,.079,.129,.038],[.017,.063,.082,.011]],15);
  if(player){
   const shin=group(knee,0,0,.011);
   for(let j=0;j<7;j++){
    const a=(j-3)*.286;
    strut(shin,silver,[.079*sin(a),-.323,.077*cos(a)],[.09*sin(a),-.056,.094*cos(a)],.029,.012)
   }
   ball(shin,forged,0,-.045,.074,.084,.085,.044,rocky);boss(shin,bronze,0,-.048,.118,.023);
   join(shin);gear.greaves.push(shin)
  }
  const upper=add(chest,new T.Bone(),side*.247,.477,0);
  const lower=add(upper,new T.Bone(),side*.039,-.328,-.021),wrist=group(lower);
  const c=civilian?wool:complexion;
  flexArm(upper,lower,c,side);
  shape(wrist,hide,[[-.281,.049,.048,.012],[-.246,.053,.054,.008],[-.114,.077,.081,.008],[-.086,.084,.086,.011]],15);
  for(const y of [-.264,-.209,-.148,-.093]){
   const w=.056+.035*(y+.264)/.171;
   rod(wrist,y===-.209?bronze:trim,0,y,.005,w,.023,w+.002,14)
  }
  for(let j=0;j<4;j++)boss(wrist,bronze,.013,-.238+j*.042,-.051-.005*j,.007);
  ball(wrist,trim,0,-.333,.024,.048,.075,.053,rocky);
  for(let i=0;i<4;i++){
   const a=.063-i*.023;
   beam(wrist,complexion,[side*.009,-.359,a],[side*.016,-.423+.014*abs(i-1),a+.006],.015,.011,7);
   beam(wrist,complexion,[side*.016,-.421+.014*abs(i-1),a+.006],[-side*.012,-.443+.011*abs(i-1),a+.005],.011,.008,7)
  }
  beam(wrist,complexion,[0,-.298,.062],[-side*.038,-.364,.086],.022,.013,8);
  parts.push({s:side,upper,lower,thigh:leg,shin:knee,foot});
  for(const segment of [thigh,calf,foot,wrist])join(segment);
 }
 if(player){
  // A shaggy fold of sheepskin over the top of the traveller's satchel.
  const lining=group(bag,0,-.022,.034);
  const fleece=Array.from([0x857a66,0xa39b81,0xb7af97,0xd3cdb3,0x726552],d=>dye('locks',d));
  shape(lining,fleece[1],[[-.057,.151,.031],[-.021,.151,.061],[.037,.138,.047]],18,.042);
  for(let i=0;i<244;i++){
   const x=H(-.14,.14),y=H(-.047,.045);
   const v=.058-.027*pow(x/.14,2)-.009*abs(y/.05);
   const cut=H(.014,.042);
   const m=choice(fleece);
   patch(lining,m,[[x+.001,y-cut,v+.004],[x+.013,y-.009,v+.006],[x,y+.01,v],[x-.011,y-.003,v]],.16,.19)
  }
  for(const s of pair){
   for(let j=0;j<7;j++){
    const a=PI+(j+.53)*s*.18;
    const flap=group(skirt,0,.945,0,a);
    strut(flap,hide,[0,0,.179],[0,-.247,.228],.014,.016);
    for(let b=0;b<4;b++)boss(flap,bronze,.013,-.089-.046*b,.196+.01*b,.006);
   }
  }
 }
 if(!civilian){
  const mantle=group(bodice,0,.565,-.103);
  shape(mantle,trim,[[-.033,.162,.065],[-.014,.174,.075],[.005,.168,.068],[.053,.125,.043]],23,.026);
  for(const s of pair){
   for(let j=0;j<4;j++){
    const a=group(bodice,0,.105+j*.06,0,PI+s*.67);
    const r=.142+j*.006;
    block(a,trim,0,0,r+.01,.038,.03,.017);
    boss(a,bronze,0,0,r+.023,.006)
   }
  }
 }
 const face=group(head),hair=group(head);
 head.userData.hair=hair;
 shape(face,complexion,[[-.024,.048,.047,.061],[-.004,.074,.073,.038],[.041,.087,.093,.027],[.09,.097,.106,.017],[.126,.099,.104,.019],[.158,.098,.109,.01],[.199,.089,.092,.002],[.236,.051,.056],[.24,.006,.02]],22);
 for(const side of pair){
  ball(face,complexion,side*.097,.081,.011,.018,.036,.023,rocky);
  ball(face,complexion,side*.046,.094,.094,.038,.019,.019,rocky);
  ball(face,skin(0x563b2c),side*.037,.111,.111,.017,.007,.006,rocky);
  ball(face,skin(0xe4cfb1),side*.037,.111,.114,.014,.004,.005,rocky);
  ball(face,skin(0x46382c),side*.037,.111,.118,.0048,.0048,.003,rocky);
  ball(face,complexion,side*.044,.126,.103,.034,.011,.013,rocky);
  strut(face,locks,[side*.017,.128,.121],[side*.073,.135,.094],.008,.009);
 }
 shape(face,complexion,[[.061,.014,.011,.127],[.069,.018,.016,.13],[.079,.012,.017,.127],[.119,.008,.011,.118],[.127,.011,.009,.114]],13);
 strut(face,dye('skin',0x975e49),[-.029,.026,.113],[.029,.026,.113],.006,.008);
 if(player||kind===1||kind===3||kind===5){
  shape(face,locks,[[-.06,.029,.035,.077],[-.023,.065,.071,.056],[.012,.079,.087,.038],[.059,.09,.089,.014]],21,.048);
  for(const k of pair)beam(face,locks,[k*.005,.052,.129],[k*.044,.028,.113],.008,.008,6)
 }
 shape(hair,locks,[[.135,.105,.119,-.01],[.193,.106,.109,-.011],[.237,.076,.082,.001],[.255,.02,.035]],22,.024);
 for(let j=0;j<(player?164:64);j++){
  const a=H(.768,5.51),length=(player?.131:female?.179:.053)*(.88+.118*sin(a-1)+H(-.37,.357));
  const brow=H(.154,.187),k=group(hair,0,0,0,a);
  const tint=C(hairColor).multiplyScalar(H(.49,1.86));
  const r=H(.006,.019),fall=H(-.063,.045),bend=H(-.023,.019);
  shape(k,dye('locks',tint.getHex()),[[brow-length-.104,.002,.003,.128+H(.008,.045),fall+bend*.84],[brow-length*.86-.061,r*.81,.012,.123+bend,fall*.66],[.071,r,.018,.121+bend*.44,fall*.23+.014],[.131,r,.018,.125,bend*.93],[.181,r,.015,.117,bend*.82-.014],[.224,r*.83,.014,.08,-.034],[.25,r*.47,.009,.026,-.041]],6)
 }
 for(const segment of [skirt,bodice,upperWear,face,hair])join(segment);
 if(guard){
  const helm=group(head);hair.visible=false;
  shape(helm,forged,[[.114,.119,.133],[.156,.12,.136],[.215,.103,.119],[.26,.072,.077],[.288,.018,.024]],18);
  shape(helm,bronze,[[.128,.123,.14],[.149,.122,.141]],18);
  block(helm,silver,0,.109,.138,.021,.097,.016);
  for(const s of pair){
   block(helm,forged,s*.094,.071,.047,.03,.146,.094).rotation.x=.062;
   boss(helm,gilt,.058*s,.137,.126,.008)
  }
  join(helm);
 }
 if(player){
  for(const id of ['spear','sword','axe','bow','helm']){
   const item=id==='helm'?group(head):group(parts[id==='bow'?0:1].lower,0,-.344,.068);
   gear[id]=[item];
   if(id==='helm')shape(item,silver,[[.125,.114,.139],[.198,.108,.125],[.261,.069,.088],[.289,.007,.015]]);
   else if(id==='bow'){
    cable(item,sunWood,[[0,-.78,-.235],[0,-.38,-.074],[0,0,0],[0,.38,-.074],[0,.78,-.235]],.018);
    beam(item,trim,[0,-.78,-.235],[0,.78,-.235],.003,.003,5)
   }else{
    // Measure the cutting edge from the grip, as the shared strike does.
    const tip=items[id].extension;
    if(id==='sword'){
     rod(item,beamWood,0,0,0,.019,.329,.019,10);
     block(item,gilt,0,.144,0,.257,.027,.041);
     shape(item,silver,[[.15,.047,.011],[.932,.032,.011],[tip,.001,.001]],4)
    }else if(id==='spear'){
     rod(item,beamWood,0,(tip-.84)/2,0,.024,tip+.24,.02,10);
     for(const y of [tip-.4,tip-.34,-.51])rod(item,bronze,0,y,0,.028,.027,.028);
     shape(item,silver,[[tip-.32,.026,.022],[tip-.22,.075,.02],[tip,.001,.001]],4)
    }else{
     rod(item,beamWood,0,(tip-.26)/2,0,.024,tip+.16,.031,10);
     for(const y of [-.16,tip-.21])rod(item,bronze,0,y,0,.034,.034,.034);
     block(item,forged,0,tip-.1,0,.101,.122,.128);
     shape(item,silver,[[tip-.24,.009,.019,.188],[tip-.14,.036,.109,.115],
      [tip-.056,.032,.123,.114],[tip,.009,.031,.189]],8)
    }
   }
   join(item)
  }
 }
 const rig={base:root,head,chest,parts,sh:groundShadow};
 const pose=humanMotion(body,rig,player,portrait(body.name),skirt,.837,.088);
 function animate(t,dt,distance,speed){
  pose(t,dt,distance,speed);
  if(guard){
   chest.rotation.z=.049;
   for(const arm of parts){
    arm.upper.rotation.set(-.452,0,-arm.s*.074);
    arm.lower.rotation.set(-2.056,0,-arm.s*1.264);
   }
  }
 }
 return {body,rig,gear,animate};
}
function company(){
 const extras=[];
 for(const [kind,x,z,a] of [[1,3.294,4.647,-.82],[2,-3.93,-5.54,.18],[3,.327,-6.29,-.23],[4,-1.89,-2.61,PI],[5,4.93,-1.58,.22]]){
  const model=person(x,z,a,kind);extras.push({model,kind,x,z,a});
  if(kind===1)interact(model.body,0,0,1.73,'Speak to the watchman',()=>displayMessage('Watchman','East for the Spindle and the mill. West for the orchard. The hill bell carries all the way down here.'))
 }
 animations.push((t,dt)=>{
  for(const {model,kind,x,z,a} of extras){
   let speed=0;
   if(kind===5){
    const v=t*.282,u=sin(v);
    model.body.position.set(x+.38*cos(v),0,z+u*3.09);
    model.body.rotation.y=atan2(-.38*sin(v),3.09*cos(v));
    speed=.282*hypot(.38*sin(v),3.09*cos(v));
   }else if(kind===4)model.body.rotation.y=a+.29*sin(t*.47);
   model.animate(t,dt,speed*dt,speed)
  }
 });
}

// The lower footbridge, quay and bridge share a straight reach with the wheel race.
// The river turns to the east beyond the mill, then bends back through the woods.
function riverX(z){
 return 60+smooth(0,37,-z-29)*(13+7*sin(z*.09))
   +smooth(15,46,z)*(1-smooth(44,63,z))*(9+2*cos(z*.14))
   +smooth(75,121,z)*(15*sin(z*.053)-6);
}
function bank(x,z){
 const width=7.65+smooth(4,21,min(abs(z+2),abs(z-68)))*(.65*sin(z*.28)+.38*cos(z*.57));
 return abs(x-riverX(z))-width;
}
const mainTracks=[
 [[-86,-44],[-76,-25],[-61,-20],[-44,0],[-32,4],[-14,4],[0,2],[8,-4.8],[18,-3.3],[28,-2],[75,-2],[88,-7],[96,-26],[111,-42],[106,-69],[121,-100],[158,-126]],
 [[-32,4],[-30,23],[-36,39],[-36,64],[-21,76],[7,74],[24,64],[43,68],[75,68],[95,52],[87,29],[80,11],[75,-2]],
 [[45,-2],[46,12],[39,31],[38,54],[43,68]],
 [[75,-2],[76,-16]],[[32,-2],[32,-7]],[[46,-2],[47,-19],[54,-38],[51,-66],[41,-85],[48,-114],[39,-161]]
];
const smallTracks=[
 [[-36,53],[-58,55],[-89,43],[-107,19],[-100,-7],[-86,-25],[-86,-44],[-97,-69],[-115,-78],[-155,-73]],
 [[-30,23],[-16,32],[9,32],[22,37],[38,41]],
 [[-44,0],[-39,-17],[-17,-36],[12,-42],[35,-43],[54,-38]],
 [[-21,76],[-32,92],[-51,111],[-55,154]],
 [[87,29],[102,23],[119,25],[116,8],[88,-7]]
];
// A small spatial grid keeps each terrain and foliage lookup local. Only
// distances within the road verge matter to planting and the ground material.
function pathField(tracks){
 const grid=new Map();
 for(const path of tracks)for(let i=1;i<path.length;i++){
  const [x,z]=path[i-1],[u,v]=path[i],a=u-x,b=v-z,k=1/(a*a+b*b);
  for(let m=floor((min(x,u)-9)/16);m<=floor((max(x,u)+9)/16);m++)
   for(let n=floor((min(z,v)-9)/16);n<=floor((max(z,v)+9)/16);n++){
    const id=m+128*n;
    if(!grid.has(id))grid.set(id,[]);
    grid.get(id).push({x,z,a,b,k});
   }
 }
 return (x,z)=>{
  const pieces=grid.get(floor(x/16)+floor(z/16)*128);
  if(!pieces)return 9;
  let d=81;
  for(const p of pieces){
   const u=x-p.x,v=z-p.z,t=clamp((u*p.a+v*p.b)*p.k,0,1);
   d=min(d,(u-t*p.a)**2+(v-t*p.b)**2);
  }
  return sqrt(d);
 };
}
const road=pathField(mainTracks),foot=pathField(smallTracks);
const trail=(x,z)=>min(road(x,z),foot(x,z)*1.46);
const rect=(x,z,a,b,w,d)=>max(abs(x-a)-w,abs(z-b)-d);
const orch=(x,z)=>rect(x,z,-36,53,18,16);
const crops=(x,z)=>rect(x,z,2,52,21,11);
const topHill=(x,z)=>hypot(x+86,z+47);
const millPlot=(x,z)=>rect(x,z,78,-22,10,12);
const extraPlots=(x,z)=>min(rect(x,z,34,8,12,6),rect(x,z,-27,-5,7,5),rect(x,z,-24,14,5,6));
const outwork=(x,z)=>min(extraPlots(x,z),rect(x,z,0,0,19,22),rect(x,z,33,-2,14,18),millPlot(x,z),
 rect(x,z,46,-15,7,10),rect(x,z,-60,44,7,7),rect(x,z,28,47,6,6),crops(x,z),topHill(x,z)-10);
function meadow(x,z){
 const u=hypot(x,z),ridge=smooth(91,192,u),r=bank(x,z);
 const approach=min(extraPlots(x,z)-1,rect(x,z,24,-3,27,17),rect(x,z,1,0,24,24),millPlot(x,z),
    rect(x,z,46,-15,8,11),rect(x,z,60,-2,15,5),rect(x,z,60,68,14,5));
 const rolling=5+3.9*noise(x/26,z/27)+2.2*noise(x/13,z/15);
 const edge=35+20*noise(x/32,z/28)+14*noise(x/12,z/12);
 const roughness=smooth(1.6,6,trail(x,z))*(.36*noise(x/3,z/2)+.61*noise(x/7,z/6));
 let hill=rolling;
 hill+=13*smooth(50,103,-z)*(1-smooth(18,42,abs(x+11)))+edge*ridge+roughness;
 hill=mix(28,hill,smooth(11,58,topHill(x,z)));
 // A clear sloping view from the bench, blended out across both shoulders.
 const view=smooth(-86,-78,x)*(1-smooth(-55,-26,x))*(1-smooth(8,21,abs(z-.55*x)));
 hill=mix(hill,min(hill,28-clamp((topHill(x,z)-11)*.615,0,18)),view);
 // Level areas under the barn, field and press house, then feather them into pasture.
 hill=mix(3.2,hill,smooth(0,14,min(crops(x,z)+.2,rect(x,z,-60,44,8,8),rect(x,z,28,47,7,7),orch(x,z))));
 hill*=smooth(0,23,approach)*smooth(1,20+ridge*34,r);
 // The river approach slopes past the south farm. Keep the steps on the barn grade.
 hill=mix(3.2,hill,smooth(0,7,rect(x,z,28,47,5.5,6.8)));
 const flat=mix(-.087,0,smooth(19,22,max(abs(x),abs(z))));
 // Grade dry land separately from the bank cut so a level plot never fills the river.
 const bed=-4.25+.32*noise(x/5,z/4);
 const cut=mix(bed,flat,smooth(-3.9,1.8,r));
 return cut+hill;
}
const orchardClearing=(x,z)=>orch(x,z)<4||outwork(x,z)<2||bank(x,z)<1.9||
 rect(x,z,67,-11,19,18)<0||topHill(x,z)<16||(x< -24&&x> -83&&abs(z-.55*x)<15);
const ground={
 water:{x:60,z:0,width:72,depth:720,flow:'vec2 q=vec2(p.x+.21*sin(.44*p.y),p.y-seconds*.81);',finish:millFoam},
 underRoof:(x,z)=>!!buildingAt(x,z)||guildRoom&&within(guildRoom,x,z)||abs(x-32)<5.35&&abs(z+11)<4.39||abs(x-76)<5.35&&z< -13.6&&z> -17||
  abs(x-18)<1&&abs(z+3.3)<2.4||abs(x+18)<1&&abs(z-4)<2.4||
  abs(x+3.76)<1.56&&abs(z+5.24)<1.1||abs(x-.31)<1.56&&abs(z+5.95)<1.1,
 relief:meadow,siteGround:(x,z,y)=>y,gradeLandmarks(){},riverX,roadDistance:road,footpath:(x,z)=>foot(x,z)*1.46,
 pathMask:(x,z)=>smooth(1,2.4,trail(x,z)),forestCover:(x,z)=>.16+.75*smooth(42,123,hypot(x,z))+.2*noise(x/41,z/39),
 wetland:(x,z)=>1-smooth(.4,4,abs(bank(x,z))),pineBelt:(x,z)=>smooth(86,148,-z),
 shoreline:(x,z)=>max(0,bank(x,z)),clearing:orchardClearing,
 gardenAt:(x,z)=>outwork(x,z)>.1&&bank(x,z)>-.5,landmarkAt:(x,z)=>outwork(x,z)<.1,
 shoals:()=>[-87,-44,-21,13,35,72,106].map(z=>[riverX(z),z,true]),
 placeWildlife(place){
  for(const [kind,x,z] of [['deer',-61,11],['deer',-58,14],['fox',-66,61],['rabbit',-27,35],['rabbit',9,34],['rabbit',22,28],['deer',99,39],['fox',-74,-70],['rabbit',96,-43],['deer',27,-67],['fox',-21,98]])
   place(kind,x,z,kind+'.'+abs(x));
 }
};
function harvestFinds({coffer,addNode,safe}){
 const rng=worldRandom('hedgerows');
 for(let i=0;i<200;i++){
  const x=rng(-128,128),z=rng(-128,128);
  if(!safe(x,z,.81))continue;
  const id=bank(x,z)<4?'reed':x< -32||z< -56?(i%2?'cap':'berry'):'bloom';
  addNode('lane.'+i,id,x,z);
 }
 coffer('belfry',-90,-50,17,['bread','apple']);
}

// Both crossings are wide enough for a horse. The deck only catches feet
// arriving from the banks. Swimmers can move freely between the piers.
const crossings=[
 {name:'Eastbridge',z:-2,half:2.48,rise:1.72},
 {name:'Reedwalk',z:68,half:1.66,rise:1.16}
];
const deckY=(b,u)=>.07+b.rise*(1-(u/12)**2);
const onQuay=(x,z)=>x>48&&x<55&&z>=-25&&z<=-10;
function riverFloor(p){
 const {x,y,z}=p;
 for(const b of crossings)if(abs(x-60)<=12&&abs(z-b.z)<b.half&&y>-.55)return deckY(b,x-60);
 if(onQuay(x,z)&&y>-.55)return .11;
 if(abs(x)>17.25&&abs(x)<19.78&&abs(z-(x>0?-3.3:4))<2.58)return gateSill(abs(x));
 return footing(p);
}
function bridgeSpan(b,stonework){
 const g=group(world,60,0,b.z);g.name=b.name;
 const half=b.half,deck=u=>deckY(b,u);
 if(stonework){
  // The barrel vault is a continuous strip under the cut-stone voussoirs.
  const arch=t=>[8.87*sin(t),-2.52+3.56*cos(t)];
  for(let i=0;i<34;i++){
   const a=PI*(i/34-.5),e=a+PI/34,[x,h]=arch(a),[u,v]=arch(e);
   patch(g,rock,[[x,h,half],[x,h,-half],[u,v,-half],[u,v,half]],2.4,.51);
   for(const k of pair){
    const z=half*k,w=z+.042*k;
    patch(g,rock,[[x,h,z],[u,v,z],[u,deck(u)-.1,z],[x,deck(x)-.1,z]],.53,1.08);
    const lip=t=>[9.34*sin(t),-2.52+4.03*cos(t),w];
    patch(g,i%2?capStone:cutStone,[[x,h,w],[u,v,w],lip(e),lip(a)],.56,.39);
   }
  }
  for(const s of pair){
   block(g,rock,s*10.4,-1.69,0,3.2,3.51,2*half);
   for(let j=0;j<8;j++){
    const u=s*(8.9+j*.405);
    block(g,rock,u,deck(u)/2-.2,0,.411,deck(u)+.09,2*half);
   }
   solid(g,s*10.41,0,3.18,half*2,4.1,false).maxFeet=-.57;
  }
 }
 for(const s of pair){
  for(let i=-4;i<=4;i++){
   const u=2.886*i,z=s*(half-.13),y=deck(u);
   if(!stonework){
    block(g,beamWood,u,y/2-2.24,z,.258,4.48+y,.258);
    for(const k of pair)strut(g,blackOak,[u,y-1.42,z],[u+1.04*k,y-.29,z],.145);
    solid(g,u,z,.26,.26,4,false).maxFeet=-.55;
   }
   block(g,stonework?rock:beamWood,u,y+.43,z,.322,1.2,.322);
   block(g,stonework?capStone:sunWood,u,y+1.035,z,.404,.12,.404);
   if(abs(i)===4||!i&&stonework)wayLight(g,u,y+1.1,z,.91);
  }
  const rail=solid(g,0,s*(half-.12),23.48,.33,1.18,false);rail.minFeet=-.55;
 }
 for(let i=0;i<80;i++){
  const u=-12+i*.3,v=u+.3,a=deck(u),e=deck(v),d=atan2(e-a,.3);
  block(g,stonework?cutStone:choice([sunWood,beamWood,planks]),u+.15,(a+e)/2-.093,0,.305,.186,2*half+.07).rotation.z=d;
  if(stonework){
   const strip=patch(g,dye('cobble',0xdfcdb0),[[u,a+.007,half],[v,e+.007,half],[v,e+.007,-half],[u,a+.007,-half]],.3/4.7,2*half/4.7);
   const uv=strip.geometry.attributes.uv;
   for(let j=0;j<4;j++)uv.setX(j,uv.getX(j)+u/4.7);
  }
  for(const s of pair){
   const z=s*(half-.12);
   if(stonework)block(g,rock,u+.15,(a+e)/2+.24,z,.31,.64,.294).rotation.z=d;
   else block(g,blackOak,u+.15,(a+e)/2-.29,z,.318,.26,.24).rotation.z=d;
   for(const h of [.59,.94])block(g,h>.9?sunWood:cutStone,u+.15,(a+e)/2+h,z,.318,.125,h>.9?.18:.29).rotation.z=d;
  }
 }
 join(g);
}
function millFoam(shader){
 shader.fragmentShader=shader.fragmentShader.replace('/*WATER_NORMAL*/',`
   ${crossings.map(b=>`shelter=max(shelter,1.-smoothstep(${b.half-.21},${b.half+.21},abs(p.y-(${b.z.toFixed(1)}))));`).join('\n')}
  `).replace('/*WATER_FOAM*/',`
   float reach=smoothstep(-25.,-21.7,p.y)*(1.-smoothstep(-21.,-8.,p.y));
   float wake=1.-smoothstep(.15,1.54+reach*.67,abs(p.x-65.4+.22*wave));
   float churn=wake*reach;
   float spray=smoothstep(.37,.69,fleck+.06*wave);
   foam=max(foam*(.17+.73*spray),churn*(.23+.72*spray));
   tint*=vec3(.69,.85,.77);
   tint+=vec3(.035,.076,.073)*churn;
  `);
}
// Rotation about the long horizontal axle carries the bottom paddles
// downstream. White drops arc off the rising side, falling back into the race.
function waterWheel(){
 const g=group(world,65.53,1.42,-22,PI/2);g.name='Mill race';
 const wheel=group(g);wheel.name='Oak waterwheel';
 const pointAt=(a,r,z)=>[r*cos(a),r*sin(a),z];
 for(const s of pair){
  const z=s*1.04;
  for(let i=0;i<32;i++){
   const a=i*PI/16,e=a+PI/16;
   for(const r of [2.67,3.12]){
    strut(wheel,i%2?beamWood:sunWood,pointAt(a,r,z),pointAt(e,r,z),.174,.202);
    strut(wheel,forged,pointAt(a,r,z+s*.108),pointAt(e,r,z+s*.108),.047);
   }
   strut(wheel,beamWood,pointAt(a,2.52,z),pointAt(a,3.28,z),.088,.19);
   const pin=pointAt(a,3.134,z+s*.133);boss(wheel,silver,...pin,.055);
   if(i%4===0){
    strut(wheel,sunWood,[0,0,z],pointAt(a,2.77,z),.21,.223);
    for(const k of pair)strut(wheel,beamWood,pointAt(a,1.24,z),pointAt(a+k*.268,2.66,z),.16);
   }
   if(s>0)block(wheel,planks,2.99*cos(a),2.99*sin(a),0,.742,.096,2.072).rotation.z=a+.13;
  }
  beam(wheel,beamWood,[0,0,z-.23],[0,0,z+.23],.53,.53,12);
  beam(wheel,forged,[0,0,z-.08],[0,0,z+.08],.556,.556,12);
 }
 beam(wheel,blackOak,[0,0,-2.36],[0,0,5.63],.285,.285,12);
 beam(wheel,gilt,[0,0,-2.51],[0,0,-2.29],.209,.271,12);
 join(wheel);
 const crib=group(g);
 for(const z of [-1.84,2.19]){
  for(const s of pair){
   block(crib,blackOak,s*1.48,-3.01,z,.397,6.12,.397);
   strut(crib,beamWood,[s*1.48,-.39,z],[-s*1.48,-2.78,z],.197);
  }
  block(crib,beamWood,0,-.453,z,3.89,.38,.55);
  block(crib,forged,0,.323,z,.89,.19,.53);
 }
 solid(g,0,.21,6.85,4.76,4.1);
 join(crib);
 const drops=new T.InstancedMesh(rough,new T.MeshLambertMaterial({color:0xb5e0dc}),80);
 g.add(drops);drops.frustumCulled=false;
 const seeds=Array.from({length:drops.count},()=>[H(),H(-1.06,1.06)]);
 const pose=new T.Matrix4();
 animations.push(t=>{
  if(reducedMotion.matches){drops.visible=false;return}
  wheel.rotation.z=-t*.377;
  drops.visible=worldTools.viewpoint.distanceToSquared(g.position)<39**2;
  if(!drops.visible)return;
  for(let i=0;i<drops.count;i++){
   const [a,z]=seeds[i],u=(a+t*1.46)%1,r=(.35+.59*sin(a*22)**2)*sin(PI*u);
   pose.makeScale(.031*r,.061*r,.027*r).setPosition(-2.39-u*(.95+.49*sin(37*a)),-2.14+.7*u-1.6*u*u,z+.13*sin(31*a)*u);
   drops.setMatrixAt(i,pose);
  }
  drops.instanceMatrix.needsUpdate=true;
 });
}
function millYard(){
 hall(76,-17,0,12,10,5.62,'Highbank Mill');
 const g=group(world,76,0,-17);g.name='Grain hoist';
 for(const z of [-1,-9]){
  block(g,rock,-6.9,-1.59,z,1.91,3.51,1.11);
  solid(g,-6.9,z,1.9,1.11,2.3);
 }
 block(g,rock,-6.44,-1.91,-5,1.13,3.98,9.42);
 solid(g,-6.44,-5,1.1,9.42,3.8);
 for(const s of pair){
  joist(g,s*4.86,0,2.97,3.48,.22);
  strut(g,beamWood,[s*4.86,2.34,2.97],[s*3.86,3.38,2.97],.156);
  solid(g,4.86*s,2.97,.264,.264,3.56);
 }
 block(g,beamWood,0,3.39,2.98,10.22,.25,.25);
 patch(g,dye('shake',0xd49661),[[-5.46,3.41,3.36],[5.46,3.41,3.36],[5.46,4.51,0],[-5.46,4.51,0]],4.5,1.6);
 for(let i=-6;i<=6;i++)strut(g,blackOak,[i*.835,3.32,3.36],[i*.835,4.42,0],.122);
 block(g,sunWood,0,6.72,2.16,.22,.24,4.56);
 strut(g,beamWood,[0,5.04,.26],[0,6.61,3.04],.17);
 hoop(g,forged,0,6.58,4.13,.207,.064);
 rod(g,sunWood,0,5.45,4.13,.024,2.33,.024);
 for(const k of pair)beam(g,sunWood,[0,4.36,4.13],[k*.54,3.89,4.13],.024);
 hamper(g,0,3.74,4.13,1.24,.59,.78);
 for(const x of [2.87,3.59,4.39])barrelAt(g,x,.91,.91);
 for(const x of [3.18,4,4.73])for(let i=0;i<3;i++){
  const q=group(g,x,.23,1.73+i*.52,H(0,6));q.scale.setScalar(1.37);shapeSack(q);
 }
 solid(g,4.05,2.31,2.28,1.52,.83,false);
 for(const s of pair)wayLight(g,s*4.86,1.78,3.16,.86);
 cartAt(g,7.44,6.66,-.81);
 join(g);
 waterWheel();
}
function quay(){
 const g=group(world,48,.11,-25);g.name='Barley Quay';
 for(let i=0;i<50;i++)block(g,i%3?planks:sunWood,3.5,-.106,.15+i*.3,7,.21,.293);
 for(const u of [.31,3.67,6.69]){
  block(g,blackOak,u,-.28,7.5,.25,.28,15.2);
  for(let j=0;j<5;j++){
   const z=.28+j*3.61;
   rod(g,beamWood,u,-2.1,z,.16,5.33,.16,9);
   if(u===6.69||j===0||j===4){
    rod(g,forged,u,.35,z,.174,.13,.174,10);
    solid(g,u,z,.274,.274,.55,false);
   }
  }
 }
 for(const [x,z,r] of [[5.47,1.06,1.06],[5.72,2.04,.91],[4.71,1.56,.99],[2,13,.83],[1.75,12.11,.88]])barrelAt(g,x,z,r);
 for(let i=0;i<3;i++)hamper(g,2.71,0,1.13+i*1.1,1.3,.84,.93);
 hamper(g,2.71,.89,1.11,1.13,.64,.83);
 wayLight(g,6.65,.53,.29,1.2);wayLight(g,6.65,.53,14.7,1.2);
 // Loop a taut hawser over each end bollard, leaving the central berth open.
 for(const s of pair){
  const z=s===1?10.9:3.88;
  for(let j=0;j<4;j++)hoop(g,sunWood,6.69,.195+j*.037,z,.178,.024).rotation.x=PI/2;
  cable(g,sunWood,[[6.69,.214,z],[7.09,-.26,z-.21*s],[7.58,-.985,z-.28*s],[8.65,-1.03,z-.26*s]],.035);
 }
 join(g);
 const boat=group(world,56.83,waterLevel,-17.98,.067);boat.name='Quay lighter';
 for(let i=0;i<18;i++){
  const z=i*.388-3.3,a=z/3.58,w=1.19-.82*a*a;
  block(boat,blackOak,0,.079,z,2*w,.164,.39);
  for(const k of pair){
   for(let j=0;j<3;j++)block(boat,j===2?sunWood:beamWood,k*(w+j*.038),.19+.166*j+.22*a*a,z,.094,.16,.414).rotation.y=-k*a*.43;
  }
  if(i%4===2)block(boat,planks,0,.435,z,2*w,.089,.29);
 }
 for(const k of pair)block(boat,beamWood,0,.42,k*3.51,1.15,.88,.105);
 for(let i=0;i<5;i++)shapeSack(group(boat,H(-.39,.39),.325,-.96+i*.52));
 solid(boat,0,0,2.56,7.21,1.15,false);join(boat);
 animations.push(t=>{
  boat.position.y=waterLevel+(reducedMotion.matches?0:.044*sin(2*t));
  boat.rotation.z=reducedMotion.matches?0:.027*sin(t*1.43);
 });
}
function waterMeadows(){
 bridgeSpan(crossings[0],true);bridgeSpan(crossings[1],false);
 millYard();quay();
 const g=group(world),rng=worldRandom('gravel banks');
 for(let i=0;i<340;i++){
  const z=rng(-150,150),x=riverX(z)+(rng()<.5?1:-1)*rng(4.7,8.35);
  if(abs(z+2)<5||abs(z-68)<4||z< -8&&z> -31||road(x,z)<3)continue;
  const r=rng(.18,.95),y=elevation(x,z);
  facet(g,stone(i%2?0xa2937b:0x7d7970),x,y-.1,z,r,r*.75,r*.79);
  if(r>.73)solid(g,x,z,r*1.3,r*1.22,r*.78,false).base=y;
 }
 join(g,false);
}

function wayLight(g,x,y,z,h=1.8){
 const pole=group(g,x,y,z);
 block(pole,blackOak,0,h*.5,0,.141,h,.141);
 block(pole,sunWood,0,h,0,.278,.117,.278);
 for(const s of pair){
  for(const k of pair)block(pole,forged,s*.125,h+.258,k*.125,.03,.441,.03);
  rod(pole,forged,0,h+.25+s*.206,0,.19,.055,.19,8);
 }
 rod(pole,forged,0,h+.524,0,.241,.15,.051,8);
 boss(pole,gilt,0,h+.62,0,.044);
 const glass=lampGlass(0xffdc86);
 lampSpill(rod(pole,glass,0,h+.249,0,.129,.367,.129,8,false),3.1,4.6);
 animations.push(t=>{
  const flicker=reducedMotion.matches?0:.048*sin(t*9+x);
  glass.color.setRGB(1,.69+flicker,.28).multiplyScalar(1-.48*climate.day);
 });
}
function countryLife(){
 bellCrown();russetTrees();barley();farmyards();
 hall(28.64,4.39,PI-.041,9.73,6.45,3.98,'The Chandlery');
 hall(39,5.08,PI+.066,8.52,6.86,4.96,'Riverside Stores');
 hall(-26.84,-2.16,-.036,8.39,5.83,3.61,'The Old Granary');
 hall(-24.52,10.64,PI-.128,7.17,5.65,4.28,'Westgate Cottage');
 const g=group(world);g.name='Drovers’ road';
 for(const [x,z] of [[15,-.79],[15,-5.88],[-15,1.42],[24,1.66],[43,1.59],
  [46,-4.88],[72,-5.38],[-33,7],[-33,34],[-38,69],[35,66],[39,43],[-45,-4],[-66,-18]]){
  const post=group(g,x,elevation(x,z),z);
  wayLight(post,0,0,0,2.1);solid(post,0,0,.196,.196,2.48,false);
 }
 for(const [x,z,r] of [[24.54,3.14,.91],[25.46,3.19,.86],[36.32,3.76,1.08],[35.42,3.56,.74],[-23.57,-1,1.09],[-24.52,-.96,.97],[-21.74,9.91,.85]])
  barrelAt(group(g,x,elevation(x,z),z),0,0,r);
 for(const [x,z] of [[31.68,3.11],[32.57,3.03],[41.81,3.47],[42.89,3.39],[-30.23,-.78]])
  hamper(group(g,x,elevation(x,z),z),0,0,0,.88,.79,.78);
 for(const [x,z] of [[21.75,2.4],[22.75,2.96],[33.68,3.19],[43.86,3.58],[44.91,4.14],[-22.61,-1.43],[-21.74,-2.25],[-29.03,9.57],[-28.12,9.08],[81.63,-15.52],[82.61,-14.98],[69.91,-15.83]])
  meadShrub(group(g,x,elevation(x,z),z),0,0,H(.75,1.42),H()>.45);
 villageSeat(group(g,38,0,-12),1.43,3.41,PI/2,'east.quay');
 join(g,true,32);
 milepost(22,-5.71,[['Highbank Mill',0],['The Spindle',.36],['Market',PI]]);
 milepost(44,-5.68,[['Eastbridge',0],['Quay',PI/2],['Reedwalk',-PI/2]]);
 milepost(78,-5.62,[['Mill',PI/2],['Market',PI],['Reedwalk',-1.42]]);
 milepost(-35,8.14,[['Bell Hill',2.62],['Orchard',-PI/2],['Market',0]]);
 milepost(-39,36.16,[['Cider House',PI],['Orchard',-PI/2],['Westgate',1.33]]);
 milepost(40,64.41,[['Reedwalk',0],['Orchard',PI],['Eastgate',PI/2]]);
 for(const [x,z] of [[4.46,-7.93],[9.09,-7.86]])registerHearth(world,x,1.36,z,7,.6);
 emberLight(world,4.46,1.46,-7.93,6,8);
}
// A double-faced fingerboard keeps directions readable approaching on foot.
function milepost(x,z,directions){
 const g=group(world,x,elevation(x,z),z);
 joist(g,0,-.17,0,2.77,.16);
 rod(g,forged,0,2.71,0,.2,.26,.015,6);
 solid(g,0,0,.22,.22,2.73,false);
 directions.forEach(([label,a],i)=>{
  const sign=group(g,0,2.32-i*.4,0,a);
  block(sign,sunWood,.83,0,0,1.94,.37,.104);
  block(sign,sunWood,1.78,0,0,.267,.267,.099).rotation.z=PI/4;
  const map=texture(512,96,(c,w,h)=>{
   c.font='bold 54px Georgia';c.fillStyle='#ffedb9';c.textAlign='center';
   c.fillText(label,w/2,67,485);
   c.fillStyle='#ce994e';c.fillRect(12,5,w-24,3);c.fillRect(12,h-8,w-24,3);
  },false);
  const material=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false});
  for(const k of pair){
   block(sign,blackOak,.923,0,k*.059,1.683,.338,.028);
   const name=shaped(sign,plane,material,.923,0,k*.075,1.61,.323,1,false);
   if(k<0)name.rotation.y=PI;
  }
 });
 join(g);
}
function farmRail(g,x,z,u,v,count){
 const angle=atan2(x-u,z-v),len=hypot(u-x,v-z)/count;
 let last;
 for(let i=0;i<=count;i++){
  const a=mix(x,u,i/count),b=mix(z,v,i/count),h=elevation(a,b);
  const post=group(g,a,h,b,angle);
  const height=H(1.03,1.24);
  block(post,beamWood,0,height*.44,0,.135,height*1.14,.148);
  block(post,sunWood,0,height,0,.159,.079,.157).rotation.x=.17;
  if(last){
   const [X,Y,Z]=last;
   for(const y of [.44,.86])strut(g,y>.7?planks:sunWood,[X,Y+y,Z],[a,h+y,b],.087,.097);
   if(i%3===0)strut(g,beamWood,[X,Y+.28,Z],[a,h+.94,b],.082,.073);
   solid(post,0,len*.5,.135,len,1.03,false);
  }
  last=[a,h,b];
 }
}
function bellCrown(){
 const g=group(world,-86,28,-47);g.name='Harvest belfry';
 // Open lantern frame over a tall octagon. Four heavy posts transfer
 // the weight of the swinging bronze bell into the stone plinth.
 openBelfry(g);
 for(const s of pair){
  for(const k of pair){
   joist(g,s*1.99,4.86,k*1.99,4.89,.38);
   for(const y of [5.06,9.43]){
    const bend=y===5.06?1:-1;
    strut(g,beamWood,[s*1.99,y+1.4*bend,k*1.99],[s*.75,y,k*1.99],.236);
    strut(g,beamWood,[s*1.99,y+1.4*bend,k*1.99],[s*1.99,y,k*.75],.236);
   }
  }
  for(const y of [5.06,9.43]){
   block(g,sunWood,0,y,s*2,4.63,.24,.31);
   block(g,blackOak,s*2,y,0,.31,.24,4.58);
  }
 }
 for(let i=0;i<8;i++){
  const polar=(j,y,r)=>[r*sin(j*PI/4),y,r*cos(j*PI/4)];
  for(const [a,b,u,v] of [[9.55,11.38,4.16,1.88],[11.38,16.3,1.88,.18]]){
   patch(g,dye('shake',0x789381),[polar(i,a,u),polar(i+1,a,u),polar(i+1,b,v),polar(i,b,v)],1.26,2.18);
   strut(g,blackOak,polar(i,a,u),polar(i,b,v),.15);
  }
  strut(g,beamWood,polar(i,9.55,4.16),polar(i+1,9.55,4.16),.24);
 }
 rod(g,gilt,0,16.73,0,.11,2.96,.053,9);
 ball(g,gilt,0,16.24,0,.38,.38,.38,rough);
 waveFlag(g,0,18.02,0,0xc73a21,3.67,1.16);
 const bell=group(g,0,8.81,0);
 block(bell,beamWood,0,0,0,4.18,.49,.5);
 form(bell,steel(0xd59d56),[[-2.58,1.39,1.39],[-2.41,1.49,1.49],[-2.22,1.21,1.21],[-1.69,1.01,1.01],
  [-.73,.86,.86],[-.44,.72,.72],[-.26,.34,.34],[-.16,.19,.19]],28);
 for(const [y,r] of [[-2.37,1.44],[-1.17,.958],[-.98,.938]])rod(bell,gilt,0,y,0,r,.069,r,28);
 rod(bell,blackOak,0,-2.58,0,1.28,.031,1.28,24);
 ball(bell,forged,0,-2.84,0,.24,.37,.24,rough);join(bell);
 const rope=group(g,3.68,0,0);
 cable(rope,sunWood,[[0,.96,0],[0,8.79,0],[-1.66,8.79,0]],.045);
 hoop(rope,gilt,0,.81,0,.18,.036);
 interact(rope,0,0,1.89,'Ring the harvest bell',ringHarvest);
 animations.push(t=>{
  if(floor(climate.hour)!==previousHour){
   previousHour=floor(climate.hour);bellStrike=t;
  }
  bell.rotation.x=reducedMotion.matches||t<bellStrike?0:.58*sin((t-bellStrike)*5)*exp(-(t-bellStrike)*.51);
 });
 const view=group(g,7.9,0,5,.97);
 villageSeat(view,0,0,0,'bell.view');
 for(const k of pair){
  const gate=group(g,2,0,k*4.92);
  wayLight(gate,0,0,0,2.04);
  solid(gate,0,0,.22,.22,2.16,false);
  for(let i=0;i<3;i++)meadShrub(gate,i-1,k*.76,H(.73,1.13),i%2===0);
 }
 join(g);pack(g);
}
function russetTrees(){
 const g=group(world);g.name='Russet Orchard';
 const rng=worldRandom('apple rows'),leafPosition=[],leafIndex=[],leafUV=[],leafRGB=[];
 function sprig(x,y,z,r,a,colour){
  const k=leafPosition.length/3,dx=r*cos(a),dz=r*sin(a);
  leafPosition.push(x-dx,y-r*.87,z-dz,x+dx,y-r*.72,z+dz,x+dx,y+r*.68,z+dz,x-dx,y+r*.95,z-dz);
  leafIndex.push(k,k+1,k+2,k,k+2,k+3);
  leafUV.push(.511,.01,.99,.01,.99,.99,.511,.99);
  for(const shade of [.68,.76,1.18,1.07])leafRGB.push(colour.r*shade*1.83,colour.g*shade*1.7,colour.b*shade*1.5);
 }
 for(const x of [-50,-43,-30,-23])for(let row=0;row<5;row++){
  const z=40+row*6;
  if(row===2&&x< -36)continue;
  const tree=group(g,x,elevation(x,z),z);
  const bark=timber(0x756351),height=rng(2.84,3.6);
  beam(tree,bark,[0,-.1,0],[.15,height*.67,.21],.234,.137,8);
  solid(tree,0,0,.421,.421,2.81);
  contact(tree,0,0,4.66,4.29,.56);
  for(let i=0;i<7;i++){
   const a=i*2.39+rng(-.36,.36),w=i<5?rng(1.25,1.96):rng(.26,.65);
   const dx=sin(a)*w,dz=cos(a)*w,h=height+(i>=5?.87:0)+rng(-.31,.28);
   const knuckle=[dx*.58,h*.68,dz*.58];
   beam(tree,bark,[.13,1.41,.174],knuckle,.121,.092,6);
   beam(tree,bark,knuckle,[dx,h,dz],.101,.047,6);
   for(let j=0;j<21;j++){
    const u=dx+rng(-.76,.76),v=dz+rng(-.72,.72),y=h+rng(-.54,.72);
    const tint=C(choice([0x7d9735,0xa7ab2f,0x668732,0xa1b74c,0x536d2a]));
    sprig(x+u,tree.position.y+y,z+v,rng(.74,1.33),j*2.392,tint);
    if(j<5){
     const y0=y-rng(.51,.89);
     beam(tree,bark,[u,y0+.39,v],[u,y0,v],.024,.012,4);
     ball(tree,dye('skin',choice([0xb12312,0xe6421b,0xe8a427,0xb53715])),u,y0,v,.116,.112,.115,rough);
    }
   }
  }
  for(let i=0;i<6;i++)ball(tree,dye('skin',i%2?0xb02816:0xbc8821),rng(-1.5,1.5),.084,rng(-1.5,1.5),.1,.09,.1,rough);
 }
 const m=new T.MeshLambertMaterial({map:assets3.crown,vertexColors:true,alphaTest:.39,side:T.DoubleSide});
 m.onBeforeCompile=s=>bendFoliage(s,'uv.y*.086');
 mesh(g,geo(leafPosition,leafIndex,leafUV,leafRGB),m);
 join(g);
}
function barley(){
 // Packed grain spikes and leaves. The foot of each stalk stays planted
 // while the ear follows the same gusts as the grass outside the field.
 const rng=worldRandom('barley'),pos=[],colors=[],normals=[];
 function blade(x,y,z,w,h,dx,dz,c,t){
  pos.push(x-w,y,z,x+w,y,z,x+dx,y+h,z+dz);
  for(const f of [.6,.72,1.27]){
   colors.push(f*c.r*t,f*c.g*t,f*c.b*t);normals.push(.17,.95,.18);
  }
 }
 const field=group(world);field.name='Summer barley';
 for(let i=0;i<114;i++){
  const x=-17.5+i*.343;
  if(abs(x-4)<1.02||abs(x+9)<1.1)continue;
  for(let j=0;j<93;j++){
   const u=x+rng(-.106,.108),z=42+j*.219+rng(-.088,.088);
   const y=elevation(u,z)-.028,h=rng(.63,1.14)+noise(u/4,z/5)*.24;
   const shade=C(j%2?0xffda73:0xffbc41).multiplyScalar(rng(1.09,1.82));
   const dx=rng(-.13,.14),dz=rng(-.17,.17);
   blade(u,y,z,.045,h,dx,dz,shade,.86);
   blade(u,y,z,.071,h*.82,-dx,-dz,shade,.7);
   blade(u+dx,y+h-.24,z+dz,.044,.39,.093,.017,C(0xffdb73),2.1);
  }
 }
 const grain=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x492b04});
 grain.onBeforeCompile=s=>bendFoliage(s,'clamp(position.y-3.2,0.,1.4)*.133');
 mesh(field,geo(pos,null,null,colors,normals),grain,0,0,0,false);
}
function farmyards(){
 hall(-60,47,0,9.2,6.11,3.65,'The Cider House',3.2);
 hall(28,50,0,8.18,6.35,3.96,'Barley Barn',3.2);
 const g=group(world);g.name='Harvest yards';
 for(const [x,z,u,v,n] of [[-53,37,-39,37,5],[-33,37,-19,37,5],[-19,37,-19,66,10],[-53,67,-39,67,5],
 [-28,67,-19,67,3],[-53,37,-53,51,5],[-53,58,-53,67,4],[22,40,22,63,8],[-17,40,1,40,7],[7,40,22,40,6],
 [42,19,44,5,5],[42,35,42,55,7],[-34,11,-33,23,4],[-32,-8,-42,-8,4]])farmRail(g,x,z,u,v,n);
 const yard=group(g,-60,3.2,51);
 cartAt(yard,3.43,.67,-.39);
 for(const u of [-4.47,-3.65,-2.84])barrelAt(yard,u,-1.89);
 for(let i=0;i<3;i++)hamper(yard,-3.55+i,0,-.45,.86,.8,.82);
 const basket=group(g,-41.24,3.2,51.58);
 for(const u of [-1,0,1]){
  hamper(basket,u,0,0,.91,.67,.91);
  for(let j=0;j<28;j++)ball(basket,dye('skin',choice([0xba2117,0xc65814,0xe6a923])),u+H(-.34,.34),H(.65,.84),H(-.34,.34),.091,.089,.092,rough);
 }
 for(const u of [-1.52,1.52])joist(basket,u,0,0,2.31,.098);
 for(let i=0;i<9;i++){
  const x=-1.71+i*.38;
  patch(basket,dye('linen',i%2?0xeedfb1:0x9b4524),[[x,2.27,-1.03],[x+.38,2.27,-1.03],[x+.38,2.66,.95],[x,2.66,.95]]);
 }
 const stack=group(g,28,3.2,53.42);
 for(const [u,v] of [[-2.99,1.17],[-1.22,2.01],[-3.29,-.83],[2.67,.54],[3.67,-1.57]]){
  rod(stack,dye('linen',0xc38d34),u,.84,v,.91,1.69,.49,9);
  rod(stack,dye('linen',0xe8bd62),u,1.74,v,.56,.47,.091,9);
  rod(stack,beamWood,u,1.29,v,.649,.113,.622,9);
  solid(stack,u,v,1.38,1.38,1.74);
 }
 join(g);
}

const wellGoal='Draw water from the well',chestGoal='Open your chest in the Copper Spindle';
const take='Collect flour under the mill awning',give='Bring flour to the market bread table';
const flour=()=>questCounts.get('loaves')===1;
const harvestGoal=i=>[wellGoal,flour()?give:take,chestGoal][i];
const harvestStory={
 quests:[['A cool draught',wellGoal,'Harthwick','spring'],['The first loaves',give,'Willem','loaves'],['Above the taproom',chestGoal,'Elske','lodging']],
 journalOffers:true,journalEntries:[
  {place:'The Well',note:'Walk to the stone well in the middle of Harthwick to draw water.',objectives:()=>[[wellGoal,done.has(0)]],art:'<path d="M22 30h76v14H22zM28 44v30h64V44M28 60h64M56 44v16M74 60v14M42 60v14"/>'},
  {place:'Highbank Mill · Harthwick Market',note:'Go east under the red banners. Cross Eastbridge and turn left. At the mill, take the blue-tied sack on the left under the awning. Bring it to the table beside the striped wool stall for 18 crowns.',
   objectives:()=>[[take,flour()||done.has(1)],[give,done.has(1)]],art:'<circle cx="60" cy="43" r="31"/><circle cx="60" cy="43" r="24"/><path d="M30 43h60M60 13v60M38 21l44 44M38 65l44-44M18 70q11-5 22 0t22 0t22 0t19 0"/>'},
  {place:residence.name,note:'Take the east gate by the guildhall. The Copper Spindle is on your left before the bridge. Your chest stands at the back of the taproom. Climb the stairs to sleep.',
   objectives:()=>[[chestGoal,done.has(2)]],art:'<path d="M19 43L60 13L101 43M28 37V72H92V37M48 72V46H72V72M82 28V13H90V34"/>'}
 ],
 horseNames:['Hazel'],horseIds:['hazel']
};
function riverFolk(){
 const stable=new T.Group();
 horse(stable,0,0x964722,0x362620,0xffedcd,0);
 horses[0].callOnly=true;
 const district=(x,z,r)=>({x,z,r,here:(u,v)=>[u,v],local:(u,v)=>[u-x,v-z],walkHeight:(x,z)=>riverFloor({x,z,y:0}),barrier:b=>b.maxFeet==null});
 const mill=district(78,-13,15),span=district(60,-2,18),dock=district(48,-18,14),orchard=district(-44,52,21);
 function local(area,name,job,role,base,patrol,a,line,tint){
  const n=countryResident(area,name,job,role,base,patrol,a,line,tint,name.toLowerCase());
  n.body.position.y=area.walkHeight(...n.base);
  n.walkSpeed=n.speed;n.shift={stay:[9,17],stops:[1,2]};
  n.wait=2.1;
  n.schedule=h=>h>=6&&h<19&&climate.rain<.38?['work']:['watch',n.base];
  return n;
 }
 local(mill,'Willem','Miller','civilian',[78.27,-14.5],[[78.1,-11.72],[73.39,-10.73],[70.29,-12.04]],-.42,
  'The first grinding goes to the bread table by the wool stall. Take the sack with the blue tie.',0xa86c31);
 const watch=local(span,'Maren','Bridge watch','guard',[69.06,-.79],[[47.2,-1.34],[60,-3.15]],-1.6,
  'Follow the bank south to Reedwalk. You can see the orchard from the far side.',0x2b685e);
 watch.schedule=()=>['duty'];
 local(dock,'Bram','Boatman','civilian',[49.76,-19.05],[[53,-15],[53.1,-21],[47.1,-16.46]],1.61,
  'The Hart flows south. The stone arch is high enough to pass underneath.',0x5b7492);
 local(orchard,'Tilda','Fruit seller','shopkeeper',[-41.31,53.35],[[-47,53.4],[-37.51,55.6]],1.16,
  'Try a windfall before you buy. The red ones keep through winter.',0x984535);
}
let bellStrike=-100,bellTime=-Infinity,previousHour=floor(settings.clock.start);
function harvestTable(){
 const shelf=group(world,72.74,0,-14.81);
 block(shelf,beamWood,0,.49,0,1.62,.12,.87);
 for(const k of pair)block(shelf,blackOak,k*.57,.23,0,.146,.5,.75);
 solid(shelf,0,0,1.62,.86,.54,false);
 const bag=group(shelf,0,.81,0);bag.name='Miller’s flour';bag.scale.setScalar(1.7);
 shapeSack(bag);
 rod(bag,dye('linen',0x3283b2),0,.317,0,.114,.082,.107,10);
 for(const k of pair)block(bag,dye('linen',0x3283b2),.106*k,.247,.111,.056,.25,.056).rotation.z=k*.48;
 join(bag);join(shelf);
 const parcel=group(hero.rig.chest,.245,.12,-.24);parcel.name='Blue-tied sack';
 shapeSack(parcel);parcel.scale.setScalar(.68);
 rod(parcel,dye('linen',0x3283b2),0,.317,0,.116,.086,.102,10);join(parcel);
 const pickup=interact(shelf,0,.28,2.1,take,()=>{
  if(!accepted.has(1)||flour())return;
  questCounts.set('loaves',1);taskPanel();sound.effect('pickup');
  displayMessage('The first grinding','Take the flour back across Eastbridge to the bread table by the wool stall.',5);
 });
 pickup.available=()=>accepted.has(1)&&!flour();pickup.furniture=true;
 const table=group(world,3.55,0,-5.65,-.037);
 table.name='Bread table';
 block(table,planks,0,.91,0,2.17,.142,.91);
 block(table,beamWood,0,.39,0,1.78,.106,.08);
 for(const s of pair){
  for(const k of pair)strut(table,beamWood,[s*.87,.03,k*.39],[s*.87,.88,-k*.32],.103);
  joist(table,s*1.04,0,-.362,2.44,.076);
 }
 solid(table,0,0,2.17,.91,.98,false);
 block(table,dye('linen',0x2e6677),0,.986,0,.72,.036,.911);
 block(table,dye('linen',0x2e6677),0,.71,.47,.72,.59,.041);
 const top=group(table);top.name='Harvest loaves';
 for(let i=0;i<8;i++){
  const bun=group(top,(i%4-1.5)*.49,1.109,i<4?.19:-.19,.13);
  ball(bun,dye('linen',i%2?0xdc9b44:0xd98634),0,0,0,.241,.136,.17,rocky);
  for(const k of [-1,0,1])block(bun,dye('linen',0xffd284),k*.092,.122,0,.027,.014,.134).rotation.y=-.23;
 }
 for(let i=-4;i<=4;i++){
  const x=i*.23,y=2.21+.19*x*x;
  patch(top,dye('linen',[0xd99832,0xb83f29,0x41807d][(i+4)%3]),[[x-.118,y,0],[x+.118,y,0],[x,y-.345,.047],[x,y-.345,.047]]);
 }
 join(top);join(table);
 animations.push(()=>{bag.visible=!flour()&&!done.has(1);parcel.visible=flour()&&!resting&&!swimming;top.visible=done.has(1)});
 const deliver=interact(table,0,.26,1.92,()=>flour()?give:'Inspect bread table',()=>{
  if(!flour()||!finish(1))return displayMessage('Bread table',done.has(1)?'A warm crust and the smell of rye.':'A note in floury hand. “Send to Highbank Mill for the first grinding.”',4);
  crowns+=18;questCounts.delete('loaves');bellTime=bellStrike=time;
  displayMessage('The first loaves','The baker sets out a fresh batch. The harvest bell rings.   +18 crowns',5);
 });
 deliver.furniture=true;
}
function riverAcoustics(p,place){
 const {x,y,z}=p;
 if(place.cover?.houseId){
  const b=place.cover;
  place.surface=b.paving?'stone':'wood';
  place.reverb=b.kind==='shop'?.28:.49;place.ceiling=b.base+b.h;
  if(b.houseId==='red-buck')place.zone='inn';
  return;
 }
 if(place.cover===guildRoom&&guildRoom){
  Object.assign(place,{zone:'house',surface:'wood',reverb:.46,ceiling:6.84,roof:'shakes'});return;
 }
 if(place.cover===home?.shell&&place.cover){
  place.zone='inn';place.reverb=y>3?.18:.34;place.ceiling=6.4;place.roof='shakes';
  if(y>3)place.shelter=.99;
  return;
 }
 for(const b of crossings)if(abs(x-60)<=12&&abs(z-b.z)<b.half){
  if(y>-.55)Object.assign(place,{zone:'bridge',surface:b===crossings[0]?'stone':'wood',reverb:.07});
  else Object.assign(place,{zone:'river',surface:'water',shelter:.64,reverb:.64,ceiling:deckY(b,x-60)});
  return;
 }
 if(onQuay(x,z)&&y>-.55)place.surface='wood';
 if(abs(x)<19&&abs(z)<22)place.surface='stone';
 if(abs(x-18)<1&&abs(z+3.3)<2.4||abs(x+18)<1&&abs(z-4)<2.4)
  Object.assign(place,{shelter:.69,reverb:.36,ceiling:4});
 if(abs(x+3.76)<1.56&&abs(z+5.24)<1.1||abs(x-.31)<1.56&&abs(z+5.95)<1.1)
  Object.assign(place,{shelter:.72,roof:'canvas',ceiling:2.73});
 if(abs(x-76)<5.35&&z< -13.6&&z> -17)Object.assign(place,{shelter:.81,roof:'shakes',ceiling:3.72});
}
let nextClack=0,nextPeal=floor(settings.clock.start);
function riverSounds(audio,p,place,t){
 const wheel={x:65.53,y:0,z:-22};
 if(abs(p.x-wheel.x)<35&&abs(p.z-wheel.z)<35){
  audio.loop('wheel','water',wheel,32,.078+.016*sin(12*time),'bandpass',1880+214*sin(6*time),1.3,'Mill race');
  if(t>nextClack){
   nextClack=t+PI/(8*.377);
   const axle=audio.voice('ambience',wheel,33,.057,1.02,'Mill axle');
   if(axle){
    axle.tone(0,231,96,.18,1);axle.tone(.02,105,73,.28,.84);
    axle.tone(.27,378,286,.42,.18,'sine',.21);
   }
  }
 }
 const hour=floor(climate.hour),delivery=time>=bellTime&&time-bellTime<1;
 if(delivery||hour!==nextPeal){
  bellTime=-Infinity;nextPeal=hour;
  const bell=audio.voice('chimes',{x:-86,y:36,z:-47},235,delivery?.127:.041,5.6,'Harvest bell');
  if(bell)for(const [f,v,d] of [[151,.73,5.46],[301,1,3.82],[359,.51,2.91],[449,.33,1.76],[601,.39,1.31],[831,.23,.96]])bell.tone(0,f,f,d,v);
 }
}

// The Copper Spindle. One continuous room from the east road to the upper
// landing. Only the static shell is batched, leaving the lid and pivots free.
function innShelter(p){
 return home?.shell&&within(home.shell,p.x,p.z)?home.shell:null;
}
function innArea(p){
 return home?.shell&&within(home.shell,p.x,p.z,2)?residence.name:null;
}
function marketInn(){
 const root=group(world,32,0,-11),A=5,B=4;
 const shell=roomBox(root,0,0,2*A,2*B,0,6.42);
 root.name=shell.name=residence.name;
 shell.kind='inn';shell.roof='shingle';
 root.userData.tiers=1;
 shelters.push(shell);
 const door=doubleDoor(root,B,1.2,true,'spindle.front');
 door.privateHome=true;
 home={root,A,B,shell,door};
 const shellFrame=group(root);
 shellFrame.name=residence.name;
 spindleFrame(shellFrame);join(shellFrame);pack(shellFrame);
 const frame=group(root);
 frame.name='Spindle interior';
 fitStoreys(frame,shell,1,(g,m,...dims)=>block(g,planks,...dims),'inn',true,spindleLoft);
 spindleHall(frame);
 const first=spots.length;
 furnishPlayerRoom(root,frame,A,B,true,false);
 for(const spot of spots.slice(first))spot.privateHome=true;
 join(frame);pack(frame);
 // Keep the doorway and outer frame visible while the stair, beds and
 // taproom are behind opaque walls. Only the front has a sightline in.
 animations.push(()=>{
  const p=worldTools.viewpoint,side=abs(p.x-shell.x),front=p.z-shell.z-B;
  frame.visible=within(shell,p.x,p.z,2)||((door.open||door.progress)&&front>0&&front<52&&side<5*front+2);
 });
 spindleKeeper(root);
 return home;
}
function spindleKeeper(root){
 const hall={x:root.position.x,z:root.position.z,r:7,angle:0,walkHeight:()=>.05,here:(x,z)=>point(root,x,z)};
 const host=countryResident(hall,'Elske','Innkeeper','shopkeeper',[-3.95,.36],
  [[-3.95,1.66],[-4,-1.23]],PI/2,
  'My mother ran a weaving shop here. I kept her sign and put the loom upstairs.',0x256065,'elske');
 host.closeHour=24;
 host.shift={stay:[23,37],stops:[1,2]};
 host.schedule=h=>h<8?['sleep',host.bed]:h<17?['work']:['serving',host.base];
 host.body.position.y=.05;
 assignHouseholds({innName:area=>area===hall?residence.name:null});
 host.bed=hall.here(-3.95,.36);
}

// Honey glass seen from the road and indoors. The diamond leading is solid
// metal, while the little panes catch different amounts of the lamplight.
function spindleGlass(){
 const map=texture(256,256,(c,w,h)=>{
  const wash=c.createRadialGradient(113,131,12,128,128,169);
  for(const [t,col] of [[0,'#ffecb3'],[.47,'#ffb34e'],[.79,'#ab5120'],[1,'#522510']])wash.addColorStop(t,col);
  c.fillStyle=wash;c.fillRect(0,0,w,h);
  for(let i=0;i<4700;i++){
   c.fillStyle=i%2?'#ffeed644':'#5f220f29';c.fillRect(H(0,w),H(0,h),H(1,4),H(1,6));
  }
 },false);
 const glass=new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffe6c6,roughness:.46});
 animations.push(()=>glass.emissiveIntensity=.9-.64*climate.day);
 return glass;
}
function spindleFrame(g){
 const plaster=stone(0xf1d6a5),lime=stone(0xf8e2c2),glass=spindleGlass();
 const blue=timber(0x489291);
 function pane(b,x,y,z,w,h,shutters=false){
  const p=group(b,x,y,z);
  block(p,blackOak,0,0,0,w+.22,h+.18,.135);
  shaped(p,plane,glass,0,0,.07,w,h,1,false);
  for(const s of pair){
   for(let c=-(h+w)/2+.236;c<(h+w)/2;c+=.236){
    const u=max(-w/2,-h/2-c),v=min(w/2,h/2-c);
    strut(p,forged,[u*s,u+c,.082],[v*s,v+c,.082],.015,.014);
   }
   block(p,beamWood,s*(w+.08)/2,0,.095,.102,h+.15,.125);
   block(p,sunWood,0,s*(h+.1)/2,.109,w+.37,.123,s<0?.29:.174);
   if(shutters){
    const wing=group(p,s*(w/2+.427),0,.072,s*.22);
    for(let i=-1;i<=1;i++)block(wing,blue,i*.18,0,0,.173,h+.064,.083);
    for(const k of pair){
     block(wing,forged,0,k*h*.35,.063,.563,.068,.053);
     boss(wing,gilt,-s*.198,k*h*.35,.103,.025);
    }
    block(wing,sunWood,0,0,.06,.192,.192,.047).rotation.z=PI/4;
    boss(wing,gilt,0,0,.092,.057);
   }
  }
  block(p,beamWood,0,0,.094,.084,h,.146);
  block(p,beamWood,0,.184,.094,w,.071,.097);
 }
 function wall(x,z,w,d){
  block(g,rock,x,.312,z,w+.084,.78,d+.088);
  block(g,cutStone,x,.66,z,w+.128,.146,d+.142);
  block(g,plaster,x,2.073,z,w,2.77,d);
  solid(g,x,z,w,d,6.42);
 }
 block(g,blackOak,0,-.055,0,10,.149,8);
 for(let i=-20;i<20;i++)block(g,choice([planks,sunWood,planks]),(i+.5)*.25,.014,0,.247,.072,8);
 for(let i=-3;i<=3;i++)block(g,cutStone,i*.406,-.057,4.7,.397,.193,1.63);
 wall(0,-4,10,.32);
 block(g,rock,0,3.18,4,2.47,.626,.32);
 block(g,blackOak,0,2.931,4,2.96,.14,.53);
 for(const s of pair){
  wall(s*3.1,4,3.8,.32);wall(s*5,0,.32,8);
  joist(g,s*1.315,.026,4.168,2.97,.239);
  const end=group(g,0,0,s*4,s<0?PI:0);
  const side=group(g,s*5,0,0,s*PI/2);
  // A jettied upper frame, carried on short projecting beam ends.
  for(const [face,w] of [[end,10],[side,8]]){
   block(face,lime,0,4.998,.132,w+.568,2.86,.316);
   for(const y of [3.53,6.38])block(face,beamWood,0,y,.128,w+.843,.284,.667);
   block(face,sunWood,0,3.685,.402,w+.734,.092,.113);
   block(face,beamWood,0,3.236,-.238,w,.23,.186);
   for(let j=-w/2;j<=w/2;j++){
    block(face,beamWood,j,3.302,.189,.176,.173,.82);
    strut(face,beamWood,[j,2.957,.164],[j,3.291,.494],.131);
   }
   for(const k of pair){
    const u=k*(w/2+.066);
    joist(face,u,.662,.201,2.596,.245);
    for(const x of [u,u-k*.97,k*1.17])joist(face,x,3.708,.33,2.586,.185);
    strut(face,beamWood,[u,3.72,.321],[u-k*.99,6.25,.321],.156);
    strut(face,beamWood,[k*1.18,5.46,.32],[k*1.87,6.24,.32],.139);
    for(let j=0;j<7;j++)block(face,stone(j%2?0xa9a399:0xcac0ad),u*.965,.205+j*.437,.021,j%2?.54:.68,.421,j%2?.687:.563);
    const a=face===end?3.197:2.17;
    pane(face,k*a,1.779,.206,1.322,1.408,true);
    pane(face,k*(a-.198),5.032,.3,1.272,1.41);
    const back=group(face,0,0,0,PI);
    if(face===end?s>0||k<0:s<0)pane(back,-k*a,1.779,.188,1.322,1.408);
    if(face!==end||s>0||k<0)pane(back,-k*(a-.198),5.032,.067,1.272,1.41);
    if(face===side)strut(face,beamWood,[k*.18,.706,.185],[k*.938,3.15,.185],.177);
   }
   pane(face,0,5.062,.317,1.28,1.383);
   pane(group(face,0,0,0,PI),0,5.062,.073,1.28,1.383);
  }
  joist(side,0,.695,.18,2.66);
  for(const k of pair){
   block(g,beamWood,4.726*s,1.968,k*3.65,.219,2.983,.214);
   strut(g,beamWood,[4.732*s,2.356,k*3.65],[3.83*s,3.328,k*3.65],.153);
  }
  // The main cross roof and the taller street gable use the hall workshop.
  gable(side,0,.31,6.42,8.71,3.68,.27,false);
  const v=s*4.99;
  patch(g,shingle,[[-5.72,5.89,v],[5.72,5.89,v],[5.72,10.1,0],[-5.72,10.1,0]],4.65,2.65);
  block(g,blackOak,0,5.864,v,11.67,.218,.204);
  block(g,sunWood,0,5.879,v+s*.098,11.75,.089,.073);
 }
 block(g,blackOak,0,10.117,0,11.79,.219,.246);
 gable(g,0,5.22,6.81,5.282,3.336,5.17,true);
 for(const s of pair){
  strut(g,beamWood,[2.32*s,5.27,4.332],[2.32*s,6.783,5.275],.212);
  strut(g,sunWood,[2.32*s,5.774,4.373],[2.32*s,6.68,4.786],.107);
 }
 const stack=group(g,-2.36,0,-3.39);
 block(stack,rock,0,7.049,0,1.108,6.878,.967);
 for(const y of [9.56,10.28,10.509])block(stack,capStone,0,y,0,1.283,.147,1.087);
 for(const k of pair){
  rod(stack,stone(0x9e5941),k*.283,10.802,0,.211,.548,.193,10);
  rod(stack,cutStone,k*.283,11.043,0,.242,.11,.235,10);
 }
 chimneyTrail(world,g,-2.36,11.11,-3.39);
 spindlePorch(g);
 spindleBorder(g);
 contact(g,0,3.82,15,4,.63);
}

// A copper whorl and a hank of golden thread on a blue roundel. Repeat
// the maker's mark over the fireplace and on the projecting trade sign.
function spindleMark(g,x,y,z,angle,size){
 const disk=group(g,x,y,z,angle);disk.scale.setScalar(size);
 rod(disk,timber(0x287a7a),0,0,0,.782,.119,.782,24).rotation.x=PI/2;
 const copper=steel(0xff9a55);
 for(const side of pair){
  const face=group(disk,0,0,side*.074,side<0?PI:0);
  hoop(face,sunWood,0,0,0,.782,.059);
  hoop(face,copper,0,0,.023,.703,.031);
  const wand=group(face);wand.rotation.z=-.49;
  rod(wand,copper,0,0,0,.046,1.228,.018);
  rod(wand,copper,0,-.309,.022,.272,.097,.31,14);
  rod(wand,gilt,0,-.254,.022,.322,.032,.311,14);
  for(let i=0;i<13;i++){
   const r=.196-.124*(i/12)**1.39;
   rod(wand,dye('linen',i%3?0xffbe53:0xffe6a8),0,i*.047-.213,0,r,.051,r-.006,12);
  }
  cable(wand,gilt,[[0,.584,.045],[-.342,.285,.06],[-.324,-.105,.056],[.013,-.491,.042],[.386,-.15,.048],[.307,.122,.043]],.022);
  for(let i=0;i<16;i++)boss(face,gilt,.638*sin(i*PI/8),.638*cos(i*PI/8),0,i%4?.019:.036);
 }
}
function spindlePorch(g){
 const port=group(g,0,0,4.27);
 // Thin timber shingle canopy and pegged braces over the open threshold.
 const eave=group(port,0,3.389,.712);
 eave.rotation.x=.279;
 block(eave,beamWood,0,0,0,4.292,.124,1.816);
 patch(eave,shingle,[[-2.2,.085,.977],[2.2,.085,.977],[2.2,.085,-.907],[-2.2,.085,-.907]],1.845,.76);
 block(eave,sunWood,0,-.021,.897,4.464,.196,.146);
 block(eave,blackOak,0,-.036,.972,4.293,.166,.05);
 braid(eave,0,-.036,1.008,4.135,.145,sunWood);
 for(const s of pair){
  const x=s*1.623;
  block(port,beamWood,x,2.246,0,.181,1.79,.216);
  block(port,beamWood,x,2.982,.721,.193,.196,1.678);
  strut(port,sunWood,[x,1.931,0],[x,2.949,1.23],.171);
  for(const k of [1.579,1.887,2.72])block(port,blackOak,x,k,0,.236,.119,.27);
  rod(port,forged,x,2.802,1.287,.016,.321);
  lamp(port,x,2.235,1.287,1.68);
  // Pool the light on the flags without adding a global shader light per lamp.
  const pool=contact(port,x*.689,1.059,4.406,3.724,0,.047);
  pool.material.color.setHex(0xff9f4f);pool.material.blending=T.AdditiveBlending;
  animations.push(()=>pool.material.opacity=.139*(1-climate.day));
 }
 // The sign projects west of the corner, visible along both roads.
 block(port,blackOak,-5.723,4.517,.097,2.746,.182,.194);
 block(port,beamWood,-4.897,4.793,.073,.237,1.934,.188);
 strut(port,sunWood,[-4.897,5.563,.076],[-6.819,4.512,.076],.149);
 for(const x of [-5.816,-6.49]){
  rod(port,forged,x,4.266,.091,.032,.548);
  hoop(port,gilt,x,4.047,.082,.084,.023);
 }
 spindleMark(port,-6.157,3.397,.092,-.243,1);
 for(const x of [-3.15,3.15]){
  const trough=group(port,x,.852,.108);
  block(trough,beamWood,0,0,0,1.78,.243,.352);
  for(const y of [-.087,.089])block(trough,forged,0,y,.178,1.824,.036,.053);
  for(let i=-9;i<=9;i++){
   const stem=i*.083,h=H(.222,.504);
   strut(trough,dye('linen',0x568040),[stem,.085,0],[stem+.07,h,.092],.017);
   for(const s of pair)facet(trough,dye('linen',choice([0x517735,0x75832f])),stem,.15,.117+s*.093,.129,.072,.089);
   facet(trough,dye('linen',choice([0xffae35,0xfadd92,0xdf5429])),stem+.072,h,.094,.069,.061,.071);
  }
 }
 for(const [x,z,r] of [[-4.427,4.842,1.102],[-3.664,5.124,.74],[3.859,4.792,.944]])barrelAt(g,x,z,r);
}
// A narrow border of sage and hollyhocks softens the lane-facing sill.
// All the leaves share the workshop linen batch and the verge stays walkable.
function spindleBorder(g){
 const bed=group(g,-5.671,0,0,-PI/2);
 const sage=[0x72874a,0x98a454,0x667036,0x557535].map(c=>dye('linen',c));
 contact(bed,0,0,11.67,2.77,.76);
 for(let i=0;i<38;i++){
  const x=(i-18.5)*.212,z=H(-.287,.223);
  const height=H(.326,.913),leaf=choice(sage);
  for(let j=0;j<8;j++){
   const a=2.39*j+i,dx=.26*sin(a),dz=.23*cos(a),h=height*H(.297,.894);
   patch(bed,leaf,[[x,-.021,z],[x+.57*dx+.23*dz,h*.68,z+.57*dz-.23*dx],
    [x+dx,h,z+dz],[x+.57*dx-.23*dz,h*.68,z+.57*dz+.23*dx]]);
  }
  if(i%3===0){
   const rise=height+.43,flower=dye('linen',choice([0xc44a32,0xda9239,0xc35750,0xffdb94]));
   strut(bed,leaf,[x,0,z],[x-.119,rise,z+.133],.017);
   for(let j=0;j<6;j++){
    const u=.631+.07*j;
    facet(bed,flower,x-.119*u+.049*sin(2.4*j),rise*u,z+.133*u+.041*cos(2.4*j),.063,.059,.069);
   }
  }
  facet(bed,cutStone,x,.037,H(.383,.547),.143,H(.065,.127),.151);
 }
 for(const s of pair){
  contact(g,s*3.291,4.27,5.438,2.149,.672);
  for(let j=0;j<23;j++){
   const x=s*H(1.946,4.97),z=H(4.253,4.461);
   facet(g,choice(sage),x,H(.028,.089),z,H(.087,.211),H(.057,.161),.141);
  }
 }
}
function spindleRunner(g,x,y,z,n){
 const rug=group(g,x,y,z),gold=dye('linen',0xefbc70),green=dye('linen',0x2d7373);
 block(rug,green,0,.007,0,1.541,.014,n*.614);
 for(const k of pair){
  for(const d of [.597,.699])block(rug,gold,d*k,.016,0,.033,.007,n*.607);
  block(rug,gold,0,.016,k*(n*.307-.046),1.457,.006,.042);
  for(let j=-13;j<=13;j++)block(rug,gold,j*.052,.007,k*n*.307,.026,.008,.141);
 }
 for(let i=0;i<n;i++){
  const a=(i-(n-1)/2)*.597;
  for(const s of pair)block(rug,gold,s*.423,.018,a,.078,.008,.078).rotation.y=.785;
  for(const [m,w,h] of [[gold,.334,.016],[green,.268,.021],[gold,.143,.026]])
   block(rug,m,0,h,a,w,.006,w).rotation.y=PI/4;
 }
}
function spindleHall(g){
 for(let j=-3;j<=2;j++){
  const x=j*1.372;
  block(g,beamWood,x,3.348,0,.174,.241,7.99);
  if(j!==0)strut(g,beamWood,[x,2.627,-3.808],[x,3.318,-3.06],.138);
 }
 spindleRunner(g,-.451,.051,.568,8);
 spindleHearth(g);
 spindleTapestry(g);
 // Elske serves from the west counter. Its ends are open to walk around.
 const bar=group(g,-2.834,.05,.327,PI/2);
 solid(bar,0,0,2.955,.813,1.084,false);
 block(bar,blackOak,0,.512,0,2.836,1,.732);
 for(let i=-8;i<=8;i++)block(bar,i%3?beamWood:sunWood,.163*i,.536,.355,.16,.96,.092);
 for(const y of [.139,.908])block(bar,sunWood,0,y,.398,2.924,.112,.116);
 block(bar,planks,0,1.031,0,2.991,.142,.871);
 for(const s of pair)for(const y of [.245,.89])boss(bar,forged,s*1.346,y,.453,.051);
 braid(bar,0,.554,.408,2.661,.294,sunWood);
 candle(bar,1.156,1.112,.13);
 for(let i=0;i<3;i++){
  const cup=group(bar,-1.126+i*.284,1.109,.097-.141*(i%2));
  rod(cup,steel(0x9c5e40),0,.136,0,.102,.261,.089,12);
  rod(cup,gilt,0,.263,0,.102,.024,.098,12);
  hoop(cup,gilt,.109,.137,0,.056,.014,1.346);
 }
 // Racks of salt-glazed jugs behind the bar, clear of the stair landing.
 const shelf=group(g,-4.65,0,0,PI/2);
 for(const y of [1.319,1.937,2.556]){
  block(shelf,beamWood,0,y,0,2.701,.092,.334);
  for(let i=-3;i<=3;i++){
   const h=H(.156,.292);
   const jug=group(shelf,i*.336,y+.051,.011);
   form(jug,stone(choice([0xa65e32,0xc3ac78,0x47604d,0x484248])),[[0,.089,.089],[h,.114,.114],[h+.105,.056,.056],[h+.164,.063,.063]],9);
   rod(jug,gilt,0,h+.164,0,.068,.025,.068,9);
  }
 }
 for(const s of pair)block(shelf,beamWood,s*1.269,1.958,0,.091,1.816,.294);
 // Wheel chandelier. Its iron ring stays above the walking headroom.
 const wheel=group(g,-.317,2.518,.082);
 for(const r of [.633,.708])hoop(wheel,forged,0,0,0,r,.031).rotation.x=PI/2;
 for(let j=0;j<8;j++){
  const arm=group(wheel,0,0,0,j*PI/4);
  block(arm,beamWood,0,0,.369,.052,.082,.711);
  if(j%2)beam(arm,forged,[0,0,.671],[0,.821,0],.017);
  else candle(arm,0,.031,.671);
 }
 indoorLamp(g,new T.PointLight(0xffc588,13,6.45,1.59),-.317,2.073,.082);
}
// A woven souvenir of the valley over the chest. Draw into a single
// linen map so the threads and silhouette stay sharp at the mantel.
function spindleTapestry(g){
 const cloth=texture(500,340,(c,w,h)=>{
  c.fillStyle='#173b43';c.fillRect(0,0,w,h);
  function motif(x,y,r,color){
   c.fillStyle=color;c.beginPath();c.moveTo(x,y-r);c.lineTo(x+r*.71,y);c.lineTo(x,y+r);c.lineTo(x-r*.71,y);c.fill();
  }
  for(const n of [10,33]){c.strokeStyle='#e2aa63';c.lineWidth=4;c.strokeRect(n,n,w-2*n,h-2*n)}
  for(let i=22;i<w;i+=24)for(const y of [22,h-22])motif(i,y,6,'#ebc48a');
  for(let i=46;i<h-40;i+=24)for(const x of [22,w-22])motif(x,i,6,'#ebc48a');
  c.save();c.beginPath();c.rect(42,42,416,256);c.clip();
  const sky=c.createLinearGradient(0,42,0,254);
  sky.addColorStop(0,'#2c5357');sky.addColorStop(.71,'#ea9c54');sky.addColorStop(1,'#eec18f');
  c.fillStyle=sky;c.fillRect(42,42,416,256);
  c.fillStyle='#ffe1a0';c.beginPath();c.arc(285,139,47,0,TAU);c.fill();
  for(let i=0;i<24;i++){const a=i*PI/12;motif(285+61*cos(a),139+61*sin(a),4,'#ffe1a0')}
  for(let i=0;i<12;i++)motif(H(65,449),H(52,106),H(3,8),'#ffdf9a');
  for(const [y,color] of [[172,'#935340'],[211,'#394d4d'],[251,'#215451'],[292,'#192e33']]){
   c.fillStyle=color;c.beginPath();c.moveTo(20,320);
   for(let x=20;x<=492;x+=16)c.lineTo(x,y+21*sin(.024*x+y*.076)+15*cos(.031*x+y*.109)+H(-6,6));
   c.lineTo(492,320);c.fill();
  }
  for(const x of [72,108,151,372,422,451]){
   const y=H(104,231);
   c.fillStyle='#122e32';c.fillRect(x-4,y,8,189);
   for(let j=0;j<6;j++)motif(x,y+16+j*23,28+5*j,'#122e32');
  }
  c.restore();
  for(let i=0;i<w;i+=2){c.fillStyle=i%4?'#fff5bf17':'#26121224';c.fillRect(i,0,1,h)}
  for(let j=0;j<h;j+=3){c.fillStyle='#140e0b42';c.fillRect(0,j,w,1)}
 },false);
 const wall=group(g,.348,2.219,-3.693);
 rod(wall,sunWood,0,.714,0,.047,2.436,.047).rotation.z=PI/2;
 for(const k of pair)boss(wall,gilt,1.188*k,.713,0,.082);
 for(let i=-3;i<=3;i++)block(wall,dye('linen',0x39716b),i*.299,.655,0,.152,.227,.107);
 for(let i=-23;i<=23;i++)block(wall,dye('linen',i%3?0x477474:0xedb561),i*.043,-.714,.015,.022,.122,.037);
 surface(wall,new T.MeshStandardMaterial({map:cloth,side:T.DoubleSide}),36,3,
  (u,v)=>[1.994*(u-.5),.64-1.326*v,.066+.024*cos(u*PI*9)],false);
}
function spindleHearth(g){
 const hearth=group(g,-2.36,0,-3.48);
 solid(hearth,0,.225,2.139,1.168,3.36);
 block(hearth,rock,0,2.31,0,1.857,2.298,.668);
 block(hearth,stone(0x261811),0,.68,0,1.756,1.346,.377);
 block(hearth,cutStone,0,.117,.376,2.228,.166,1.356);
 for(const k of pair){
  for(let j=0;j<4;j++)block(hearth,cutStone,k*.858,.324+j*.324,.178,.349,.313,.807);
  block(hearth,blackOak,0,.322,.478,1.131,.176,.144).rotation.z=k*.125;
  rod(hearth,forged,k*.498,.403,.728,.043,.436,.034);
  boss(hearth,gilt,k*.498,.649,.728,.074);
  candle(hearth,k*.838,1.624,.446);
 }
 for(const y of [.293,.428])block(hearth,forged,0,y,.731,1.143,.047,.061);
 block(hearth,capStone,0,1.301,.178,1.714,.273,.816);
 block(hearth,beamWood,0,1.482,.181,2.21,.159,.966);
 block(hearth,sunWood,0,1.577,.207,2.276,.082,1.01);
 braid(hearth,0,1.478,.675,1.971,.137,sunWood);
 spindleMark(hearth,0,2.357,.389,0,.698);
 registerHearth(hearth,0,.634,.62,8.2);
 // Layer the flames from orange outer tongues to a white-hot core. The
 // asymmetric sections bend around the logs without exposing a flat side.
 const flame=group(hearth,0,.287,.401);
 for(const [color,z,rise,r] of [[0xf9520d,0,.611,.141],[0xffb529,.103,.415,.098],[0xffe194,.177,.247,.078]]){
  const pos=[],ix=[];
  for(let i=-4;i<=4;i++){
   const h=rise*(1+.239*sin(1.7*i+z*28)+.196*sin(i*2.7+.729)-.181*abs(i)/4);
   for(let j=0;j<=7;j++){
    const u=j/7,dx=.119*i+.076*u*sin(6.32*u+1.85*i+z*12);
    const radius=r*(1-u)*(.74+.515*sin(1.6*PI*u+.26));
    for(let k=0;k<8;k++){
     const a=k*PI/4,m=pos.length/3,b=k===7?m-7:m+1;
     pos.push(dx+radius*sin(a),u*h,z+radius*cos(a));
     if(j)ix.push(m-8,b-8,m,b-8,b,m);
    }
   }
  }
  mesh(flame,geo(pos,ix),new T.MeshBasicMaterial({color}),0,0,0,false);
 }
 for(let i=-6;i<=6;i++)facet(hearth,stone(i%3?0x522a1e:0xdf5513),i*.093,.233,.759,.078,.053,.101);
 const halo=glow(hearth,0,.614,.736,0xff7c28,2.553,.64);
 const fire=indoorLamp(hearth,new T.PointLight(0xff853b,8,4.65,1.74),0,.898,1.134);
 animations.push(t=>{
  const f=reducedMotion.matches?0:.144*sin(t*9)+.101*cos(t*16);
  flame.scale.y=.923+f;halo.material.opacity=.571+.428*f;fire.intensity=8+6*f;
 });
}

// The player's room above the tavern. The rail and the full-width landing
// are engine stairs. Keep the north aisle free all the way to the bed.
function spindleLoft(g,w,d,y,kind,rich,top,obstacle){
 const room=group(g,0,y,0);
 const blue=dye('linen',0x2d7a80),cream=dye('linen',0xffe6bc),ochre=dye('linen',0xe8a548);
 for(let i=-3;i<=3;i++)block(room,beamWood,i*1.472,2.597,0,.174,.209,7.99);
 spindleRunner(room,-.368,.001,-.234,9);
 for(const x of [-4.726,4.728])for(const z of [-3.764,3.762])joist(room,x,0,z,2.68,.222);
 obstacle(-2.36,-3.39,1.108,.967,2.695);
 const bed=group(room,-2.85,0,-1.167);
 obstacle(-2.85,-1.167,2.11,2.703,2.296);
 registerBed(bed,'bed',.812,1.054,{foot:1.324,eye:[2.847,1.583,.822],target:[0,1.03,-.138]});
 ball(bed,cream,0,.797,-.9,.794,.151,.239);
 block(bed,blackOak,0,.346,0,1.864,.295,2.462);
 block(bed,cream,0,.582,0,1.993,.284,2.553);
 block(bed,beamWood,0,.724,-1.256,2.029,1.134,.132);
 block(bed,sunWood,0,1.288,-1.248,2.037,.148,.154);
 block(bed,beamWood,0,1.631,-1.27,.837,.636,.109);
 spindleMark(bed,0,1.631,-1.201,0,.316);
 for(const s of pair){
  for(const t of pair){
   joist(bed,s*.994,.024,t*1.262,2.171,.112);
   ball(bed,gilt,s*.994,2.318,t*1.262,.093,.132,.093,rough);
  }
  block(bed,beamWood,s*.999,.373,0,.131,.17,2.474);
  block(bed,sunWood,0,.374,s*1.258,1.927,.157,.129);
  ball(bed,cream,s*.431,.809,-.94,.493,.16,.271).rotation.x=.227;
  // Tied-back curtains with a flared hem and narrow gold cords.
  surface(bed,blue,24,16,(u,v)=>{
   const width=.286+.659*abs(v-.47)+.149*v;
   return [s*(1.008+.063*cos(u*PI*9)),.544+v*1.63,-1.313+width*u];
  });
  hoop(bed,gilt,s,1.314,-1.157,.19,.026,.625).rotation.set(PI/2,0,PI/2);
  rod(bed,ochre,s,1.189,-.961,.048,.215,.014);
  surface(bed,blue,24,4,(u,v)=>[s*(1.033+.042*cos(u*PI*14)),1.981+.21*v-.071*sin(PI*u),2.564*(u-.5)]);
 }
 block(bed,beamWood,0,2.191,0,2.176,.102,2.738);
 block(bed,ochre,0,2.162,0,2.194,.047,2.762);
 block(bed,blue,0,2.074,1.29,2.161,.157,.139);
 braid(bed,0,2.065,1.368,2.047,.139,ochre);
 block(bed,blue,0,.749,.333,2.012,.192,1.873);
 for(const s of pair){
  surface(bed,blue,32,8,(u,v)=>[s*(1.006+(.026+.024*sin(9*u*PI))*v),.845-.256*v+.025*cos(7*u*PI)*v,1.868*u-.593]);
 }
 block(bed,cream,0,.848,-.546,2.021,.052,.24);
 for(const t of [.736,1.162])block(bed,ochre,0,.853,t,2.014,.016,.063);
 for(let i=-4;i<=4;i++)block(bed,ochre,i*.208,.856,.946,.129,.019,.129).rotation.y=PI/4;
 block(bed,blue,0,.644,1.291,1.826,.428,.059);
 block(bed,ochre,0,.485,1.329,1.818,.047,.021);
 for(let j=-15;j<=15;j++)block(bed,ochre,j*.057,.398,1.315,.026,.097,.019);
 contact(bed,0,0,3.465,3.898,.866,.008);
 const shade=contact(bed,0,.171,1.31,2.69,.781,.869);
 animations.push(()=>shade.visible=resting?.item===bed);

 // The old weaving frame still holds a half-finished length of wool.
 const loom=group(room,-2.81,0,2.969,PI);
 obstacle(-2.81,2.969,2.126,1.048,2.02);
 for(const s of pair){
  block(loom,beamWood,s*.919,.058,0,.172,.116,1.056);
  joist(loom,s*.919,.094,0,2.066,.14);
  strut(loom,sunWood,[s*.919,.099,.462],[s*.919,.847,0],.09);
 }
 for(const h of [.346,1.952])rod(loom,sunWood,0,h,0,.088,2.154,.088,12).rotation.z=PI/2;
 for(let j=-17;j<=17;j++)strut(loom,cream,[j*.042,.34,0],[j*.042,1.972,0],.013);
 block(loom,blue,0,.769,.012,1.501,.792,.064);
 for(const h of [.476,.769,1.077])block(loom,ochre,0,h,.046,1.518,.062,.015);
 for(let i=-3;i<=3;i++)block(loom,cream,i*.216,.915,.064,.107,.107,.026).rotation.z=.785;
 block(loom,beamWood,0,1.263,.059,1.701,.081,.083);
 for(let i=-9;i<=9;i++)block(loom,sunWood,i*.078,1.35,.067,.018,.216,.019);
 const desk=group(room,1.807,0,2.961,PI);
 obstacle(1.807,2.961,1.778,.787,1.148);
 for(const s of pair)for(const t of pair)block(desk,beamWood,s*.706,.456,t*.269,.133,.912,.136);
 block(desk,sunWood,0,.952,0,1.778,.114,.787);
 for(let j=0;j<4;j++)block(desk,[cream,blue,ochre,cream][j],.421,1.062+j*.099,0,.671,.107,.543).rotation.y=.116*j;
 candle(desk,-.58,1.012,.016);
 for(const i of [-1,0,1]){
  const spool=group(desk,-.242+i*.151,1.012,.167*cos(i*2));
  rod(spool,sunWood,0,.126,0,.043,.249);
  rod(spool,[cream,blue,ochre][1+i],0,.126,0,.074,.164);
 }
 rod(room,forged,-1.383,2.436,.853,.021,.424);
 lamp(room,-1.383,1.955,.853,1.158,false);
 indoorLamp(room,new T.PointLight(0xffc48a,11.86,5.61,1.67),-1.383,1.889,.853);
}

const noop=()=>{};
const labels=new Map([[playerStart.name,'market'],[residence.name,'spindle'],['Guildhall','hall'],['The Well','well'],['Cooper’s Yard','cooper'],
 ['Eastbridge','bridge'],['Reedwalk','reedwalk'],['River Hart','hart'],['Barley Quay','quay'],['Highbank Mill','mill'],
 ['Bell Hill','hill'],['Russet Orchard','orchard'],['Hart Wood','wood'],['Summerfields','fields'],['Eastgate','east'],['Westgate','west']]);
const places={
 sites:[{saveId:'market',type:'city',name:playerStart.name,x:0,z:0,r:23,build:noop}],
 landmarks:[['Highbank Mill',76,-22,13],['Barley Quay',51,-17,9],['Bell Hill',-86,-47,12],['Russet Orchard',-36,53,18]]
  .map(([name,x,z,r])=>({name,x,z,r,saveId:labels.get(name),build:noop})),
 settlementName:p=>abs(p.x)<19&&abs(p.z)<22?playerStart.name:null,
 upperWalls:()=>null,shelterAt:p=>innShelter(p)||guildShelter(p)||roomCover(p)
};
function square(){
 workshop();terrain();trees();
 // The sampled ground dips under the old setts and returns to grade
 // outside each gate. This keeps the original bevels and contact shade.
 const paving=group(world);paving.name='Market paving';
 patch(paving,dye('cobble'),[[-18.6,0,22],[18.6,0,22],[18.6,0,-22],[-18.6,0,-22]],8,9);
 paving.position.y=-.04;join(paving,false);laySetts();dressRoad(paving.children[0].material);
 hall(2.37,-10.65,-.047,15.77,7.86,4.012,'Guildhall');
 hall(-10.23,-4.24,1.409,7.72,6.45,3.98,'The Tannery');
 hall(-8.83,9.98,1.63,9.43,7.6,4.65,'Cooper’s Yard');
 hall(8.13,4.64,-1.34,11.23,7.22,5.64,'The Red Buck');
 hall(1.12,14.32,PI-.063,14.58,6.15,4.25,'The Weaver’s House');
 well();frameStall();
 marketStall(-3.76,-5.24,.15,0x457579,true);
 marketStall(.31,-5.95,-.128,0x618082,false);
 edges();roadside();gateRoad();
 waterMeadows();countryLife();
 groundMist([[-101,23,-26,65,11],[-64,13,-68,74,14],[11,10,-70,64,13],[104,10,-36,53,9],
  [63,-.52,-32,23,4],[63,-.38,21,24,4],[57,-.39,64,18,4],[-28,4,70,42,6],[9,4,46,26,6]]);
}
function cast(){
 hero=person(playerStart.x,playerStart.z,PI,0);
 worn.weapon=null;backpack[5]='sword';
 zoom=2.52;pitch=.121;
 company();marketInn();riverFolk();
 fitTown();populateInteriors();
}
function areaName(p){
 const {x,z,y}=p;
 const inside=roomCover(p);if(inside)return inside.name;
 for(const b of crossings)if(abs(x-60)<=12&&abs(z-b.z)<b.half&&y>-.55)return b.name;
 if(onQuay(x,z)&&y>-.55||rect(x,z,47,-17,3.5,8)<0)return 'Barley Quay';
 if(bank(x,z)<.69)return 'River Hart';
 if(millPlot(x,z)<2)return 'Highbank Mill';
 if(innArea(p))return residence.name;
 if(topHill(x,z)<13)return 'Bell Hill';
 if(orch(x,z)<2||rect(x,z,-60,44,7,9)<0)return 'Russet Orchard';
 if(abs(x)<17&&abs(z)<22){
  if(z< -7)return 'Guildhall';
  if(hypot(x-wellX,z-wellZ)<3)return 'The Well';
  if(x< -4)return 'Cooper’s Yard';
  return playerStart.name;
 }
 if(abs(x-30)<15&&abs(z+5)<14)return 'Eastgate';
 if(abs(x+23)<8&&abs(z-4)<8)return 'Westgate';
 return hypot(x,z)>82?'Hart Wood':'Summerfields';
}
function destinations(){
 return [[playerStart.name,0,0,-.53,8.75,PI],[residence.name,32,-11,32,-5.4,PI],
  ['Eastbridge',60,-2,46,-2,PI/2],['Barley Quay',51,-17,47,-15,2.1],['Highbank Mill',76,-22,76,-9,PI],
  ['Reedwalk',60,68,46,68,PI/2],['Bell Hill',-86,-47,-79,-44,-2.14],
  ['Russet Orchard',-36,53,-36,41,0],['Summerfields',2,52,1,33,0],['Hart Wood',116,9,112,13,2.32],
  ['River Hart',62,103,riverX(103)-13,103,PI/2]];
}
function drawChart(){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=mapLimit*8;
 const c=canvas.getContext('2d');c.scale(4,4);c.translate(mapLimit,mapLimit);
 const grass=C(0xecd9ac),green=C(0x83986c),dirt=C(0xb88759),water=C(0x4c8485);
 for(let z=-mapLimit;z<mapLimit;z+=.75)for(let x=-mapLimit;x<mapLimit;x+=.75){
  const y=elevation(x,z),relief=clamp(.95+.16*(y-elevation(x-1,z-1))+.032*noise(x*5,z*5),.64,1.32);
  const canopy=clamp(.16+.74*smooth(41,107,hypot(x,z))+.29*noise(x/14,z/11),0,1);
  const ink=y<waterLevel?water:trail(x,z)<1.86?dirt:grass.clone().lerp(green,canopy);
  c.fillStyle='#'+ink.clone().multiplyScalar(relief).getHexString();
  c.fillRect(x,z,.78,.78);
 }
 c.fillStyle='#42573081';
 for(const tile of valleyTiles)for(const {x,z,h} of tile.trees){
  if(abs(x)>mapLimit||abs(z)>mapLimit)continue;
  c.beginPath();c.arc(x,z,h*.087,0,TAU);c.fill();
 }
 for(const x of [-50,-43,-30,-23])for(let z=40;z<=65;z+=6){
  c.beginPath();c.arc(x,z,1.69,0,TAU);c.fill();
 }
 c.fillStyle='#cc993d';for(let i=0;i<8;i++)c.fillRect(-18,42+i*2.6,39,2.04);
 c.fillStyle='#c9a677';c.fillRect(-18,-22,36,44);
 c.fillStyle='#75452c';
 for(const b of solids){
  if(b.h<3||b.w+b.d<2)continue;
  c.save();c.translate(b.x,b.z);c.rotate(-atan2(b.s,b.c));
  c.fillRect(-b.w,-b.d,b.w*2,b.d*2);c.restore();
 }
 for(const {shell:b} of townRooms.values()){
  c.save();c.translate(b.x,b.z);c.rotate(-atan2(b.s,b.c));
  c.fillRect(-b.w,-b.d,b.w*2,b.d*2);c.restore();
 }
 c.save();c.translate(guildRoom.x,guildRoom.z);c.rotate(-atan2(guildRoom.s,guildRoom.c));
 c.fillRect(-guildRoom.w,-guildRoom.d,guildRoom.w*2,guildRoom.d*2);c.restore();
 c.fillRect(27,-15,10,8);c.fillRect(48,-25,7,15);
 for(const b of crossings)c.fillRect(48,b.z-b.half,24,b.half*2);
 c.fillStyle='#fff0c8';for(const b of crossings)c.fillRect(48,b.z-.67,24,1.34);
 c.fillStyle='#51341f';c.font='bold 6.2px Georgia';c.textAlign='center';c.lineWidth=1.48;c.strokeStyle='#eddfba';
 for(const [name,x,z] of [['N',0,-132],['40 m',-109,125],['Harthwick',-8,-29],['Market',-2,11],
  [residence.name,18,-42],['Eastbridge',73,10],['Barley Quay',38,-24],['Highbank Mill',86,-33],['River Hart',34,105],
  ['Reedwalk',60,80],['Russet Orchard',-46,76],['Bell Hill',-86,-60],['Hart Wood',114,-3],['Summerfields',4,67]]){
  c.strokeText(name,x,z);c.fillText(name,x,z);
 }
 c.fillRect(-129,130,40,.8);for(const x of [-129,-109,-89])c.fillRect(x,128,.7,4.8);
 return canvas;
}
function openingShots(){
 const curve=path=>new T.CatmullRomCurve3(path.map(q=>V(...q)));
 const shot=(name,from,to,seconds)=>({name,path:curve(from),look:curve(to),fov:55,seconds,clearance:1.55});
 return [
  shot('Bell Hill',[[-68,35,-34],[-59,31,-31],[-49,29,-25]],[[2,2,11],[3,2,6],[7,2,2]],3.4),
  shot('Highbank Mill',[[56,1.56,-24],[56,2.54,-16],[59,4.9,-9]],[[68,2,-23],[70,2,-21],[72,2,-21]],3.8),
  shot(residence.name,[[24,3.62,-1],[28,2.46,.8],[33,2.11,-.36]],[[32,4,-10],[32,3.1,-9],[32,2.33,-8]],3.1),
  shot(playerStart.name,[[-1.85,3.54,5.75],[-.783,2.89,8.6],[0,1.96,10.44]],[[0,1.2,-4],[.32,.74,1.55],[0,.25,2]],3.26)
 ];
}
function prepareMarket(camera){
 // Rotate the shared solar path over the avenue, retaining the clock's
 // low sun, twilight, lightning and lunar lighting.
 const c=climate;
 if(c.day>0){
  const a=(c.hour-6)*PI/12;
  const afternoon=V(-cos(a)-.19,max(.15,sin(a)),.43).normalize();
  const direction=c.direction.clone().lerp(afternoon,c.day).normalize();
  sun.position.copy(sun.target.position).addScaledVector(direction,45);
  skyState.lightDir.value.copy(direction);
  sun.intensity=mix(1.75,4.23,c.day)*(1-.83*c.rain-.62*c.mist)*(1-.49*c.dusk);
  c.ambient.groundColor.setHex(0x5c536b).lerp(C(0xb7a58d),c.day);
  world.fog.density=mix(.0044,.0063,c.day)+.021*c.mist+.008*c.rain;
 }
 if(mode!=='intro'&&!worldTools.moving&&!boarding&&!aboard&&!mount&&!resting&&!localRoom(hero.body.position)){
  camera.rotation.order='YXZ';
  camera.rotation.x=-clamp(pitch+.058,-.44,1.28);
  camera.rotation.y=yaw;camera.rotation.z=0;
  camera.fov=55;camera.updateProjectionMatrix();camera.updateMatrixWorld();
 }
}
function drawSceneMarket(renderer,scene,camera){
 // Closed rooms have opaque walls. Skip the actors hidden with their
 // furnishings for this draw only. The crowd, sound and debug overlay
 // still use the real positions and visibility after the render pass.
 const hidden=[];
 for(const n of npcs){
  if(!n.body.visible)continue;
  const p=n.body.position,r=buildingAt(p.x,p.z);
  if(r&&!r.g.visible){n.body.visible=false;hidden.push(n.body)}
 }
 renderTown(renderer,scene,camera,hidden);
}
installWorld({
 terrain:ground,places,buildLandscape:square,populate:cast,buildRoutes:noop,dailyWorld:noop,encounters:noop,placeFinds:harvestFinds,buildLandmarks(){
  harvestTable();fitChartHouse();lightTown();
  ladderLookout('Granary watch',-35.3,-.48,PI,0x34716c);
 },
 persistence:{actor:n=>n.saveId,building:(s,name)=>labels.get(name),places:()=>labels},
 trade:standardTrade('iron','amber'),inns:new Set([residence.name]),beards:new Map([['Willem',2]]),drivers:[],tradeRoad:()=>[],nearTradeRoad:()=>false,
 story:harvestStory,objective:harvestGoal,onChest:()=>finish(2),meal:()=>displayMessage('Supper','Warm bread and orchard apples.'),
 districtFor:noop,faceMeal:noop,talk:n=>canTrade(n)?openShop(n):displayMessage(n.name+' · '+n.job,n.line,5),groundHeight:riverFloor,
 acoustics:riverAcoustics,ambient:riverSounds,
 cameraLimit(p,ray,target,want){
  const room=buildingAt(p.x,p.z);
  if(room){
   // Avoid looking through the lintel when backing up across the doorway.
   const gate=room.door?.gate;
   if(gate&&ray.y>0&&segmentHits(gate,p.x,p.z,p.x+ray.x*want,p.z+ray.z*want,.12))
    want=min(want,(gate.base+2.31-target.y)/ray.y);
   return max(.21,want);
  }
  if(resting||mount||localRoom(p))return want;
  const close=1-smooth(15,24,max(abs(p.x),abs(p.z)-3));
  if(!close)return want;
  const shift=close*.089*min(1,cam.aspect/1.44);
  ray.x+=shift*cos(yaw);ray.z-=shift*sin(yaw);return max(.4,want-.79*close);
 },
 prepareView:prepareMarket,drawScene:drawSceneMarket,areaName,drawChart,openingShots,destinations
});
// Home returns to the original comparison angle. U hides the HUD for photographs.
const viewStyle=document.createElement('style');
viewStyle.textContent=`
#stage[data-scene="outside"] #world{filter:contrast(1.09) saturate(.94)}
#stage[data-scene="outside"]:after{content:"";position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at 50% 40%,transparent 52%,rgba(29,20,11,.235) 112%)}
#stage.clean #gameUI>:not(#use):not(#toast):not(#pause):not(#bowSight):not(#worldReadout):not(#inspectPoint){display:none!important}
#stage.clean[data-scene="outside"] #actions{display:none!important}
#stage[data-scene="menu"] #menuLinks{margin-top:9px}
#stage[data-scene="menu"] #mainMenu:after{content:'J for journal  ·  M for map  ·  U to hide interface';font:clamp(11px,1.08vw,17px) Georgia;letter-spacing:.04em;display:block;margin-top:1.2em;color:#fff4d8;text-shadow:0 1px 5px #000,0 1px 8px #000;text-transform:none}
`;
document.head.append(viewStyle);
addEventListener('keydown',e=>{
 if(e.repeat||!active()||e.metaKey||e.ctrlKey||actionOf(e.code))return;
 if(e.code==='KeyU')stage.classList.toggle('clean');
 if(e.code!=='Home')return;
 e.preventDefault();relocate(playerStart.x,playerStart.z,playerStart.facing);
 zoom=2.52;pitch=.121;follow(0,true);
});

if(!content)throw Error("World did not register");
bind();
}