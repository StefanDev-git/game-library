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


// Three metres per repeat. Surface colour supplies the relief map too, so joints
// and cracks are darker than the worn lips that catch the light beside them.
function weatheredTexture(kind){
 const r=worldRandom('weathered.'+kind),size=512;
 return texture(size,size,(c,w,h)=>{
  const rgb=(a,b,d)=>'rgb('+round(a)+','+round(b)+','+round(d)+')';
  c.lineJoin=c.lineCap='round';
  function fill(color){c.fillStyle=color;c.fillRect(0,0,w,h)}
  function path(points){
   c.beginPath();
   for(const [x,y] of points)c.lineTo(x,y);
  }
  function line(points,color,width=1){
   path(points);c.strokeStyle=color;c.lineWidth=width;c.stroke();
  }
  // Draw an identical copy of any feature extending beyond a tile edge.
  function wrap(x,y,a,b,paint){
   const dx=x<0?[0,w]:x+a>w?[0,-w]:[0],dy=y<0?[0,h]:y+b>h?[0,-h]:[0];
   for(const u of dx)for(const v of dy){
    c.save();c.translate(u,v);paint();c.restore();
   }
  }
  function masonry(){
   fill('#484747');
   const heights=[0,68,124,206,262,330,401,452,512],phase=heights.map(()=>r(0,TAU));
   // Adjacent courses share each undulating bed joint, even across a wrap.
   const bed=(i,x)=>heights[i]+6*sin(phase[i%8]+x*TAU*2/w)+3*cos(phase[i%8]+x*TAU*5/w);
   function stone(x,a,top,bottom){
    const y=top(x),z=bottom(x),L=x+2,R=x+a-2;
    const points=[[L,y+r(6,13)],[L+r(4,11),y+2],[x+a*.47,top(x+a*.47)+r(1,4)],
     [R-r(6,12),top(R)+2],[R,top(R)+r(6,13)],[R-r(0,3),bottom(R)-r(7,14)],
     [R-r(5,14),bottom(R)-2],[x+a*.42,bottom(x+a*.42)-r(2,5)],[L+r(5,14),z-2],[L,z-r(7,13)]];
    const tone=r(114,154),warm=r(-9,8),face=c.createLinearGradient(0,y,0,z);
    for(const [p,value] of [[0,tone+10],[.67,tone],[1,tone-11]])
     face.addColorStop(p,rgb(value+warm,value+2,value+6-warm));
    wrap(x,y-20,a,z-y+40,()=>{
     path(points);c.closePath();c.fillStyle=face;c.fill();
     line(points.slice(4),'#312f32a3',4.8);
     line([points[9],...points.slice(0,5)],'#f1e4cb60',3.3);
    });
   }
   for(let i=0;i<8;i++){
    const n=floor(r(5,8)),start=r(-64,-14),top=x=>bed(i,x),bottom=x=>bed(i+1,x);
    const mid=x=>(top(x)+bottom(x))*.5;
    let x=start;
    for(let j=1;j<=n;j++){
     const next=start+(j===n?w:j*w/n+r(-14,14));
     if(heights[i+1]-heights[i]>=68&&r()<.21){
      stone(x,next-x,top,mid);stone(x,next-x,mid,bottom);
     }else stone(x,next-x,top,bottom);
     x=next;
    }
   }
  }
  function shingles(){
   fill('#171b25');
   const rows=10,cols=11;
   for(let i=0;i<rows;i++){
    const y=i*h/rows,b=(i+1)*h/rows,start=-(i%2+.23)*w/(2*cols);
    let x=start;
    for(let j=1;j<=cols;j++){
     const next=start+j*w/cols+(j<cols?r(-6,6):0),left=b-r(1,4),right=b-r(1,4);
     const points=[[x+1,y],[next-1,y],[next-1,right-r(3,8)],[next-r(3,8),right],
      [(x+next)/2,b-r(0,3)],[x+r(3,7),left],[x+1,left-r(2,8)]];
     const tone=r(49,72),face=c.createLinearGradient(0,y,0,b);
     for(const [p,v] of [[0,-24],[.31,-4],[.88,5],[1,-1]])
      face.addColorStop(p,rgb(tone+v,tone+v+9,tone+v+24));
     wrap(x,y,next-x,b-y,()=>{
      path(points);c.closePath();c.fillStyle=face;c.fill();
      line(points.slice(2),'#a6b2c178',1.8);
     });
     x=next;
    }
   }
  }
  function wood(flooring){
   fill(flooring?'#895e45':'#684435');
   const knots=[],joints=[];
   const n=flooring?10:5;
   for(let i=0;i<n;i++){
    const x=i*w/n,a=w/n,v=r(-12,10);
    if(flooring){
     c.fillStyle=rgb(144+v,99+v,73+.8*v);c.fillRect(x,0,a,h);
     joints.push([x,r(16,h-16),a]);
    }
    const count=flooring?2:1;
    for(let j=0;j<count;j++)knots.push([x+r(.24,.76)*a,h*(j+r(.14,.86))/count,r(3,6)*(flooring?1:2.2)]);
   }
   for(let i=0;i<(flooring?388:211);i++){
    const x=r(0,w),s=flooring?1:2.4,points=[];
    const near=knots.filter(([a,b,radius])=>abs(a-x)<4*radius);
    for(let y=-8;y<=h+8;y+=5){
     const u=y*TAU/h;
     let v=x+s*(1.9*sin(u+x*.043)+1.4*cos(2*u+x*.078)+.5*sin(5*u+x*.13));
     for(const [a,b,radius] of near){
      const dx=x-a,dz=(y-b)*.47;
      v+=3*dx*exp(-(dx*dx+dz*dz)/(3*radius*radius));
     }
     points.push([v,y]);
    }
    const ink=r()<.55?'#28141142':'#eec18f29',width=r(.5,2.1)*s;
    wrap(x-16,0,32,h,()=>line(points,ink,width));
   }
   for(const [x,y,a] of knots){
    const tilt=r(-.24,.24),swell=r(-.26,.26);
    for(let j=3;j>0;j--){
     const ring=[];
     for(let i=0;i<32;i++){
      const t=i*TAU/32,v=sin(t),radius=j*a*(1+swell*v+.08*cos(4*t));
      ring.push([x+radius*(.37*cos(t)+tilt*v),y+radius*.93*v]);
     }
     path(ring);c.closePath();c.strokeStyle='#29130c6b';c.lineWidth=1.1;c.stroke();
     c.fillStyle=j===1?'#341b1099':'#3719041e';c.fill();
    }
   }
   for(const [x,y,a] of joints){
    line([[x+2,0],[x+2,h]],'#e8ad774d',2);
    line([[x+1,0],[x+1,h]],'#30180e',2.2);
    line([[x,y],[x+a,y]],'#32190eda',2);
    line([[x+3,y+1.6],[x+a-2,y+1.6]],'#fbc78f59');
    for(const k of [-1,1])for(const u of [x+8,x+a-7]){
     const v=y+6*k;
     c.beginPath();c.arc(u,v,1.9,0,TAU);c.fillStyle='#2a1c18';c.fill();
     line([[u-.8,v-.8],[u+.7,v-.8]],'#ad9581');
    }
   }
  }
  function plaster(){
   const wash=c.createLinearGradient(0,0,0,h);
   for(const [p,t] of [[0,'#c3a985'],[.11,'#d9c4a0'],[.44,'#e1ceac'],[.84,'#dac5a2'],[1,'#c3a985']])wash.addColorStop(p,t);
   fill(wash);
   function crack(x,y,a,n){
    const points=[[x,y]];
    for(let i=0;i<n;i++){
     const angle=a+r(-.97,.97),d=r(2,9);
     x+=d*cos(angle);y+=d*sin(angle);points.push([x,y]);
     if(n>=10&&r()<.16)crack(x,y,a+1.25,5);
    }
    wrap(x-130,y-130,260,260,()=>{
     c.translate(.7,1);line(points,'#fff5cf7a',1.4);
     c.translate(-.7,-1);line(points,'#734d335d',n>=10?1.1:.7);
    });
   }
   for(let i=0;i<9;i++)crack(r(0,w),r(0,h),r(0,TAU),14);
  }
  if(kind==='stone')masonry();
  else if(kind==='slate')shingles();
  else if(kind==='plaster')plaster();
  else if(kind==='timber'||kind==='floor')wood(kind==='floor');
  else throw Error('Unknown surface '+kind);

  // Periodic value noise adds broad stains, weathering and fine grit.
  const image=c.getImageData(0,0,w,h),pixels=image.data,shade=new Float32Array(w*h);
  const strength=kind==='stone'?1:kind==='plaster'?.72:.58;
  for(const [n,power] of [[8,14],[32,11],[128,9]]){
   const grid=Float32Array.from({length:n*n},()=>r(-power,power));
   for(let y=0;y<h;y++){
    const v=y*n/h,j=floor(v),row=j*n,next=(j+1)%n*n;
    for(let x=0;x<w;x++){
     const u=x*n/w,i=floor(u),k=(i+1)%n;
     shade[y*w+x]+=mix(mix(grid[row+i],grid[row+k],u-i),mix(grid[next+i],grid[next+k],u-i),v-j);
    }
   }
  }
  for(let i=0;i<shade.length;i++){
   const grain=r(-1,1);
   const v=strength*(shade[i]+grain*13+(grain<-.964?-17:0));
   for(let j=0;j<3;j++)pixels[4*i+j]+=v;
  }
  c.putImageData(image,0,0);
 });
}

// Shared finishes. Each texture and each rigid batch is built once. World
// packages can pick a tint without adding another texture or draw call.
function weatheredMaterial(kind,tint=0xffffff){
 const id='weathered.'+kind;
 if(!assets3[id]){
  const map=kind==='granite'?graniteTexture():weatheredTexture(kind);
  map.userData.metres=3;
  map.userData.finish=kind;
  assets3[id]=map;
 }
 return [tint,id];
}
function graniteTexture(){
 const die=worldRandom('granite');
 return texture(256,256,(c,w,h)=>{
  const raw=c.createImageData(w,h);
  for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k+=4){
   const u=x/w,v=y/h;
   const n=.67*noise(u*7,v*7)+.21*noise(u*21,v*13)+.12*noise(u*62,v*65);
   const vein=1-smooth(.015,.056,abs(n+.2*sin(v*15+u*7)));
   const tone=121+54*n+36*vein+die(-21,22);
   raw.data.set([tone*.92,tone*.96,tone,255],k);
  }
  c.putImageData(raw,0,0);
 });
}
function applyFinish(m,map){
 const kind=map.userData.finish;
 const depth={stone:.075,timber:.041,plaster:.015,slate:.085,floor:.018,granite:.068};
 m.bumpMap=map;m.bumpScale=depth[kind];
 m.specular.setHex(kind==='slate'?0x48576a:kind==='granite'?0x474a52:0x252327);
 m.shininess=kind==='slate'?37:19;
 // Avoid wet interiors. Rain darkens exposed masonry and deepens the sky sheen on roofs.
 if(kind==='floor'||kind==='plaster'||kind==='timber')return;
 m.onBeforeCompile=s=>{
  s.uniforms.saturation=wetness;
  s.uniforms.skyDay=skyState.daylight;
  s.uniforms.exposure={value:kind==='slate'||kind==='granite'?1:.45};
  s.fragmentShader='uniform float saturation, skyDay, exposure;\n'+s.fragmentShader
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    vec3 surfaceN=(vec4(normal,0.)*viewMatrix).xyz;
    float rainFilm=(.28+.72*saturation)*exposure*smoothstep(-.1,.78,surfaceN.y);
    diffuseColor.rgb*=1.-rainFilm*.25;
    specularStrength+=3.8*rainFilm;
   `).replace('#include <opaque_fragment>',`
    float grazing=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),3.);
    outgoingLight+=vec3(.11,.18,.27)*rainFilm*grazing*(.5+skyDay);
    #include <opaque_fragment>
   `);
 };
}

// Wheel ruts, wet soil and water films. Puddles use a sky approximation,
// the actual scene lights and the surface normal, with no extra scene pass.
function mudTexture(){
 const draw=worldRandom('road-grit');
 const tile=texture(512,512,(c,w,h)=>{
  const pixels=c.createImageData(w,h),d=pixels.data;
  for(let k=0,j=0;j<h;j++)for(let i=0;i<w;i++,k+=4){
   const u=i/w,v=j/h;
   // Wrap the noise field so clods and swirls cross tile seams.
   const layer=f=>mix(mix(noise(u*f,v*f),noise(u*f-f,v*f),u),
    mix(noise(u*f,v*f-f),noise(u*f-f,v*f-f),u),v);
   const clay=layer(14)*22+layer(36)*18+layer(84)*17+draw(-19,19);
   d[k]=130+clay;d[k+1]=94+clay*.91;d[k+2]=72+clay*.85;d[k+3]=255;
  }
  c.putImageData(pixels,0,0);
  // Tiny pebbles with a shadow on the lower edge and occasional pale straw.
  for(let i=0;i<4450;i++){
   const x=draw(0,w),z=draw(0,h),r=draw(.32,1.3)+2.9*draw()**8;
   const a=draw(-3,3),t=draw(0,1);
   c.beginPath();c.ellipse(x,z+r*.4,r*1.41,r,a,0,TAU);
   c.fillStyle='#211c1abe';c.fill();
   c.beginPath();c.ellipse(x,z,r*1.18,r*.82,a,0,TAU);
   c.fillStyle=t>.74?'#a89784':t>.37?'#75614e':'#564d46';c.fill();
   c.fillStyle='#f6d8b588';c.fillRect(x-.54*r,z-.69*r,r,.56*r);
   if(i%14===0){
    c.strokeStyle='#ceaa6c81';c.lineWidth=.85;
    c.beginPath();c.moveTo(x,z);c.lineTo(x+sin(a)*9,z+cos(a)*13);c.stroke();
   }
  }
 });
 return tile;
}
function weatheredGround(){
 const grit=mudTexture(),soil=new T.MeshPhongMaterial({
  map:grit,specular:0x373f47,shininess:54,vertexColors:true,side:T.DoubleSide});
 soil.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{groundNoise:{value:cloudMap},seconds:waterTime,wet:wetness,
   daylight:skyState.daylight,weather:skyState.cloudCover,lunar:{value:V(...(settings.moonlight||[.4,.45,-1])).normalize()}});
  s.vertexShader='attribute float road;varying float roadDist;varying vec3 site;\n'+s.vertexShader
   .replace('#include <begin_vertex>','#include <begin_vertex>\n roadDist=road;site=position;');
  s.fragmentShader=`
   varying float roadDist;
   varying vec3 site;
   uniform sampler2D groundNoise;
   uniform float wet, seconds, daylight, weather;
   uniform vec3 lunar;
  `+s.fragmentShader.replace('#include <map_fragment>',`
    vec2 p=site.xz;
    float patchTone=texture2D(groundNoise,p*.026).r;
    float closeTone=texture2D(groundNoise,p*.109).r;
    float granules=texture2D(groundNoise,p*.311).r;
    vec4 clods=texture2D(map,p*.229);
    float slope=1.-abs((vec4(normalize(vNormal),0.)*viewMatrix).y);
    float bank=1.-smoothstep(.01,.87,site.y-${waterLevel.toFixed(5)});
    float track=roadDist+(closeTone-.5)*.62+(patchTone-.5)*.66;
    float lane=1.-smoothstep(1.48,2.52,track+granules*.33);
    float rut=1.-smoothstep(.055,.27,abs(roadDist-.86+.11*(patchTone-.5)+.055*sin(p.x*3.+p.y)));
    float rock=smoothstep(.04,.18,slope)*(1.-lane);
    vec3 base=vColor.rgb*vec3(.36,.43,.50)*(.36+clods.r*2.15+.56*granules);
    // Cold moss and rusty leaf mould, with dark wet seams at the gravel lip.
    float fall=smoothstep(.43,.75,closeTone*.54+granules*.35+clods.g*.68);
    base=mix(base,vec3(.128,.070,.040)*(.56+patchTone),fall*.65);
    base*=1.-.33*wet-.31*(1.-smoothstep(.0,.54,abs(track-1.92)));
    vec3 strata=mix(vec3(.053,.06,.073),vec3(.19,.168,.146),patchTone)*(.55+.55*granules+clods.g*1.6);
    vec3 dirt=clods.rgb*vec3(.79,.81,.94)*(.43+patchTone*.96)*(1.-rut*.48);
    diffuseColor.rgb=mix(mix(base,strata,rock),dirt,lane);
    // Residual water collects in uneven ground even after rain has dried.
    float depression=.46*patchTone+.33*closeTone+.21*granules+.077*rut-.14*clods.r;
    float pool=smoothstep(.525-.071*wet,.612-.071*wet,depression)*
     (1.-smoothstep(.004,.033,slope))*lane*smoothstep(.12,.65,site.y-${waterLevel.toFixed(5)});
    float damp=max(bank,lane*(.32+.51*wet+.16*patchTone));
    diffuseColor.rgb*=1.-.32*damp-.22*pool;
   `).replace('#include <color_fragment>','')
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    vec2 grain=vec2(dFdx(clods.g),dFdy(clods.g));
    vec3 detail=mat3(viewMatrix)*vec3(grain.x,0.,grain.y);
    normal=normalize(normal+detail*(1.24*lane+.31)*(1.-pool));
    normal=normalize(mix(normal,mat3(viewMatrix)*vec3(0.,1.,0.),pool*.97));
    specularStrength=.015+.34*damp+2.94*pool+.13*bank;
   `).replace('#include <opaque_fragment>',`
    if(pool>.001){
     vec2 grid=p*2.44;
     float phase=fract(seconds*1.55+fract(sin(dot(floor(grid),vec2(12.32,73.43)))*4253.3));
     float ring=(1.-smoothstep(.008,.04,abs(length(fract(grid)-.5)-phase*.42)))*(1.-phase)*min(1.,weather)*wet;
     vec3 ray=normalize(site-cameraPosition);
     vec3 reflected=reflect(ray,normalize(vec3(.015*(closeTone-.5),1.,.04*(clods.r-.15)+ring*.12)));
     float fres=pow(1.-clamp(-ray.y,0.,1.),3.);
     float cloud=texture2D(groundNoise,reflected.xz/(abs(reflected.y)+.38)*.25+vec2(.0009*seconds,0.)).r;
     vec3 sky=mix(vec3(.062,.116,.19),vec3(.34,.48,.65),daylight)*(.62+.85*cloud);
     float shine=max(0.,dot(reflected,lunar));
     sky+=vec3(.65,.82,1.)*(.54*pow(shine,68.)+.88*pow(shine,490.))*(1.-daylight)*(1.-.7*wet);
     // Use the lights' view-space positions, so reflected lanterns track
     // the eye and their warm streaks break up on rippling water.
     #if NUM_POINT_LIGHTS > 0
      vec3 mirrorRay=mat3(viewMatrix)*reflected;
      for(int i=0;i<NUM_POINT_LIGHTS;i++){
       vec3 delta=pointLights[i].position+vViewPosition;
       float glint=max(0.,dot(normalize(delta),mirrorRay));
       sky+=pointLights[i].color*pow(glint,86.)/(10.+dot(delta,delta));
      }
     #endif
     outgoingLight=mix(outgoingLight,sky,pool*(.18+.59*fres))+vec3(.16,.18,.21)*pool*ring;
    }
    #include <opaque_fragment>
   `);
 };
 makeGround(soil);
}

// The root sits at water level, with the road following local X. The deck,
// guard rails and player all use this same profile, in metres.
const gothicDeck=x=>1.04+1.65*(1-(x/9)**2);
function gothicBridge(root){
 const masonry=group(root),stone=weatheredMaterial('stone',0xd1d4de),cut=tint=>weatheredMaterial('granite',tint);
 const edge=cut(0xdce1ea),darkStone=cut(0x858991),light=cut(0xfaf9e9),ironwork=metal(0x403633);
 const rng=worldRandom('bridge-masonry');
 const arch=x=>-1.6+3.72*sqrt(max(0,1-(x/7.22)**2));
 const slope=x=>Math.atan(-3.3*x/81);
 const setts=[0xc0beba,0xd1cfca,0xd9d4c9,0xc3c6cd,0xb7bbc1].map(cut);
 const face=()=>setts[floor(rng(0,setts.length))];
 masonry.name='Dressed arch and paving';
 // Draw the underside and the bed below the paving. Match the arch perimeter
 // samples on both faces so there are no cracks when seen from the river.
 surface(masonry,stone,96,1,(u,v)=>[18*u-9,arch(18*u-9),4.16*v-2.08],false,(u,v)=>[u*6,v*1.38]);
 surface(masonry,darkStone,48,1,(u,v)=>[18*u-9,gothicDeck(18*u-9)-.034,2.1-4.2*v],true,(u,v)=>[u*6,v*1.4]);
 for(let row=0;row<12;row++){
  const z=(row-5.5)*.31;
  for(let a=-9;a<8.999;){
   const b=min(9,a+rng(.43,.75)),x=(a+b)/2;
   if(b-a>.025)box(masonry,face(),x,gothicDeck(x)-.042,z,(b-a-.014)/cos(slope(x)),.09,.298).rotation.z=slope(x);
   a=b;
  }
 }
 for(const s of [-1,1]){
  const faceY=(t,h)=>mix(arch(t*18-9),gothicDeck(t*18-9)-.025,h);
  surface(masonry,stone,96,1,(t,h)=>[t*18-9,faceY(t,h),s*2.08],true,(t,h)=>[t*6,(faceY(t,h)+1.62)/3]);
  solid(root,0,2.02*s,18,.3,3.54,false).minFeet=.48;
  solid(root,s*7.7,0,2.55,4,1.15,false).maxFeet=.48;
  // Individually tapered voussoirs follow the ellipse. Use a darker bed
  // behind the reveals, then a second narrow projecting archivolt.
  const stoneAt=(a,h)=>[(7.22+h)*sin(a),-1.6+(3.72+h)*cos(a)];
  for(let j=-15;j<=15;j++){
   const k=j===0,mid=j*PI/31,gap=PI/62-.0018;
   for(const [lo,hi,d,material] of [[k?-.15:-.04,.417,k?.3:.18,k?light:face()],[.435,.523,.13,edge]]){
    const pts=[stoneAt(mid-gap,lo),stoneAt(mid+gap,lo),stoneAt(mid+gap,hi),stoneAt(mid-gap,hi)];
    const p=[],uv=[],idx=[];
    for(const side of [[0,1,2,3],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]]){
     const n=p.length/3;
     for(const i of side){
      const [x,y]=pts[i%4],z=i<4?d:-.044;
      p.push(x,y,s*(2.08+z));uv.push((x+z*.37)/3,(y-z*.95)/3);
     }
     idx.push(n,n+1,n+2,n,n+2,n+3);
    }
    mesh(masonry,geo(p,idx,uv),material);
   }
  }
  for(const x of [-7.58,7.58]){
   const pier=group(masonry,x,0,s*2.04,s<0?PI:0);
   box(pier,stone,0,-.12,0,1.1,3.32,1.27);
   box(pier,darkStone,0,-.03,0,1.32,.69,1.44);
   box(pier,edge,0,.36,0,1.28,.13,1.46);
   box(pier,edge,0,1.34,.42,1.23,.26,.88).rotation.x=.64;
   for(const side of [-1,1])box(pier,darkStone,.44*side,.78,.62,.155,.86,.23);
   box(pier,ironwork,0,.84,.64,.46,.54,.106);
   for(const side of [-1,1])box(pier,edge,.1*side,.83,.72,.074,.336,.045).rotation.z=side*-.6;
  }
  // The parapet courses and capping are separate from the walking surface.
  for(let i=0;i<24;i++){
   const x=-9+(i+.5)*.75,y=gothicDeck(x),a=slope(x),l=.75/cos(a);
   for(const [m,h,d,w,len] of [[stone,.282,.6,.36,l+.006],[darkStone,.005,.14,.56,l+.006],
     [edge,.542,.08,.42,l],[face(),.644,.142,.51,l-.016]]){
    box(masonry,m,x,y+h,s*2,len,d,w).rotation.z=a;
   }
  }
  for(const x of [-8.67,0,8.67]){
   const y=gothicDeck(x),post=group(masonry,x,y,2*s,s<0?PI:0);
   for(const [m,h,size,tall] of [[stone,.45,.69,1.12],[darkStone,.11,.79,.27],[edge,.28,.74,.1],
     [edge,.94,.75,.112],[light,1.044,.83,.108],[darkStone,1.136,.63,.1]])box(post,m,0,h,0,size,tall,size);
   for(const side of [-1,1]){
    const panel=group(post,0,.619,.345*side,side<0?PI:0);
    box(panel,darkStone,0,0,.012,.37,.37,.044).rotation.z=PI/4;
    for(const k of [-1,1])for(const axis of [0,1]){
     const petal=ball(panel,edge,k*.093*axis,k*.093*(1-axis),.04,.072,.097,.045,rough);
     petal.rotation.z=axis*PI/2;
    }
    ball(panel,brass,0,0,.081,.044,.044,.029,rough);
   }
   rod(post,ironwork,0,1.35,0,.226,.36,.119,8);
   rod(post,brass,0,1.39,0,.181,.07,.18,8);
   rod(post,ironwork,0,1.6,0,.132,.254,.334,10);
   rod(post,brass,0,1.727,0,.34,.052,.341,10);
   for(let j=0;j<8;j++){
    const grate=group(post,0,0,0,j*PI/4);
    beam(grate,ironwork,[0,1.53,.2],[0,1.94,.37],.039,.016,5);
   }
   gothicBrazier(root,x,y+1.7,2*s,s===1);
  }
 }
 pack(masonry);
 bridgeSparks(root);
}
// All six baskets share one particle buffer, including the reflected view.
function bridgeSparks(root){
 const xyz=[],motion=[],rng=worldRandom('brazier cinders');
 for(const x of [-8.67,0,8.67])for(const z of [-2,2])for(let i=0;i<16;i++){
  xyz.push(x+rng(-.17,.17),gothicDeck(x)+1.98,z+rng(-.17,.17));
  motion.push(rng(),rng(.39,.91),rng(.65,1.58));
 }
 const g=new T.BufferGeometry();
 for(const [name,data] of [['position',xyz],['motion',motion]])g.setAttribute(name,new T.Float32BufferAttribute(data,3));
 const mat=new T.ShaderMaterial({
  uniforms:{wind:skyState.gust,day:skyState.daylight},
  transparent:true,blending:T.AdditiveBlending,depthWrite:false,
  vertexShader:`
   attribute vec3 motion;
   uniform float wind,day;
   varying float opacity;
   void main(){
    float t=fract(wind*motion.y+motion.x),turn=wind*4.+motion.x*75.;
    vec3 q=position+vec3(t*(.37*t+.12*sin(turn)),t*motion.z,t*.22*cos(turn*.79));
    vec4 p=modelViewMatrix*vec4(q,1.);
    opacity=(1.-t*t)*(1.-.78*day)*(1.-smoothstep(24.,51.,-p.z));
    gl_Position=projectionMatrix*p;
    gl_PointSize=clamp(20./max(1.,-p.z),1.,3.);
   }`,
  fragmentShader:`
   varying float opacity;
   void main(){gl_FragColor=vec4(1.,.51,.15,opacity);}
  `
 });
 const sparks=new T.Points(g,mat);sparks.name='Bridge cinders';root.add(sparks);
 animations.push(()=>sparks.visible=!reducedMotion.matches&&graphics.settings.foliage>34);
}
// A single vertex-coloured flame per basket, warm at the tip, white at
// the coals. The light budget is shared between the two sides of the span.
function gothicBrazier(g,x,y,z,live){
 const f=group(g,x,y,z),p=[],idx=[],col=[],phase=x*3+z;
 for(let j=0;j<5;j++){
  const a=j*2.4,r=j?.147:0,tall=[.74,.52,.33,.41,.26][j];
  for(let k=0;k<4;k++)for(let i=0;i<7;i++){
   const u=TAU*i/7,b=[.105,.142,.07,.002][k]*(j?.68:1),c=C([0xff5113,0xffef99,0xff9a1f,0xeb4912][k]);
   const n=p.length/3;
   p.push(r*cos(a)+b*sin(u)+.054*sin(k*2+a),tall*[0,.26,.6,1][k],r*sin(a)+b*cos(u)+.04*k*cos(a));
   col.push(c.r,c.g,c.b);
   const v=n+(i===6?-6:1);
   if(k)idx.push(n-7,v-7,v,v,n,n-7);
  }
 }
 const flame=mesh(f,geo(p,idx,null,col),new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),0,0,0,false);
 const core=glow(f,0,.21,0,0xffb54a,.54,.71);
 if(live)emberLight(f,0,.42,-.33,21,7.8);
 else lampSpill(f,3.8,4.6,V(0,.27,0));
 animations.push(t=>{
  const a=reducedMotion.matches?0:sin(9*t+phase)+.43*sin(14*t-phase);
  flame.scale.y=.98+.14*a;flame.rotation.z=.174*a;
  core.material.opacity=.67+.079*a;
 });
}

// Placement, floors and rain cover use the same local axes as the stonework.
// The castle forecourt faces +Z, the bridge runs east out of its right wall.
function gothicPlan(x,y,z,angle){
 function frame(u,v,a){
  const originX=x+u*cos(angle)+v*sin(angle),originZ=z-u*sin(angle)+v*cos(angle);
  const c=cos(angle+a),s=sin(angle+a);
  return {
   root:p=>group(p,u,0,v,a),angle:angle+a,
   at:(i,j)=>[originX+i*c+j*s,originZ-i*s+j*c],
   local:(X,Z)=>[(X-originX)*c-(Z-originZ)*s,(X-originX)*s+(Z-originZ)*c]
  };
 }
 const nave=frame(3,12,.54),span=frame(21.5,7.8,.45);
 function floor(u,v){
  const w=abs(u);
  return w<=14.2&&v>=-.25&&v<=9.35||inside(u,v);
 }
 function inside(u,v){
  const w=abs(u);
  return w<=7&&v>=-30&&v<=0||w<=13.1&&v>=-29.6&&v<=-.45||w<=22&&v>=-26&&v<=-17;
 }
 function gate(i,j){
  return abs(j)<2.05&&(i>=-9.5&&i<=.5||i>=37.5&&i<=43.5);
 }
 const onDeck=(i,j)=>i>=-13.5&&i<=44&&abs(j)<=1.67;
 const deck=i=>y+gothicViaductHeight(i);
 return {nave,span,inside,floor,gate,onDeck,deck,y,root:()=>group(world,x,y,z,angle)};
}
function gothicCastle(parent,plan){
 const g=group(parent);
 g.name='Gothic citadel and viaduct';
 const ashlar=weatheredMaterial('stone',0x727888),shadowStone=weatheredMaterial('stone',0x333241);
 const pier=weatheredMaterial('stone',0x989daf),coping=weatheredMaterial('stone',0xddd8d6);
 const slate=weatheredMaterial('slate',0x777d91),rock=weatheredMaterial('granite',0x737681);
 const draw=worldRandom('gothic-citadel'),sides=[-1,1];

 // The rose window and four lancet tints share one atlas. Paint the leads into
 // the panes so that the smallest windows resolve to amber slivers at dusk.
 const glassMap=assets3.gothicGlass??=texture(512,512,c=>{
  function arch(x,y,w,h,ink){
   const b=y+min(w*.98,h*.44);
   c.beginPath();c.moveTo(x-w/2,y+h);c.lineTo(x-w/2,b);
   c.quadraticCurveTo(x-w*.5,y+w*.42,x,y);
   c.quadraticCurveTo(x+w*.5,y+w*.42,x+w*.5,b);
   c.lineTo(x+w*.5,y+h);c.closePath();c.fillStyle=ink;c.fill();
  }
  function disc(x,y,r,ink){
   c.fillStyle=ink;c.beginPath();c.arc(x,y,r,0,TAU);c.fill();
  }
  const dark='#100e16',edge='#493533';
  function lancet(x,y,w,h){
   arch(x,y,w,h,dark);arch(x,y+w*.06,w*.9,h-w*.12,edge);
   const fire=c.createLinearGradient(0,y,0,y+h);
   for(const [t,col] of [[0,'#da6028'],[.3,'#ffb451'],[.74,'#fff2bf'],[1,'#ff902c']])fire.addColorStop(t,col);
   arch(x,y+w*.14,w*.655,h-w*.225,fire);
   c.fillStyle='#32151abe';
   for(let j=1;j<=4;j++)c.fillRect(x-w*.335,y+h*j/4.5,w*.67,3.8);
   c.fillRect(x-1.45,y+w*.37,2.9,h-w*.44);
  }
  arch(156,4,302,502,dark);arch(156,18,285,482,edge);arch(156,31,266,465,dark);
  for(let i=-2;i<=2;i++)lancet(156+i*49,251-abs(i)*15,49,243+abs(i)*15);
  disc(156,169,102,edge);disc(156,169,97,dark);disc(156,169,92,'#ff922f');disc(156,169,85,dark);
  c.save();c.translate(156,169);
  for(let i=0;i<10;i++){
   c.rotate(TAU/10);disc(0,67,13.4,'#ffb444');disc(0,67,8,dark);disc(0,67,5,'#ffad38');
   c.fillStyle=i%2?'#ffa23b':'#ffc761';c.beginPath();c.moveTo(0,27);
   c.bezierCurveTo(-32,60,32,60,0,27);c.fill();
   disc(20,54,4,'#ffd77f');
  }
  disc(0,0,21,'#ffd265');disc(0,0,15,edge);disc(0,0,12,'#fff6b8');c.restore();
  for(let i=0;i<4;i++){
   c.save();c.translate(320+96*(i%2),256*floor(i/2));c.scale(.5,.5);
   lancet(96,6,171,493);
   c.globalCompositeOperation='source-atop';
   c.fillStyle=['#220d1787','#170c15b1','#2c0f1232','#281220dd'][i];
   c.fillRect(0,0,192,512);c.restore();
  }
 },false);
 const glass=new T.MeshLambertMaterial({map:glassMap});
 const halo=new T.MeshLambertMaterial({map:assets3.ao});
 function pane(p,x,y,z,w,h,angle=0,rose=false){
  const tint=draw(),i=tint<.4?0:tint<.67?1:tint<.94?2:3;
  const u=rose?.012:.635+.1875*(i%2),v=rose?.595:u+.168;
  const a=surface(p,glass,1,1,(t,f)=>[(t-.5)*w,f*h,0],false,(t,f)=>[mix(u,v,t),rose?.02+f*.97:.01+f*.485+(i<2?.5:0)]);
  a.position.set(x,y,z);a.rotation.y=angle;
  // A soft spill across the jambs. Merge all glows before enabling blending.
  if(rose||i===2||i===0&&w>1){
   const b=surface(p,halo,1,1,(t,f)=>[(t-.5)*w*(rose?1.84:3.1),h*(1.4*f-.29),rose?.82:.27],false);
   b.position.copy(a.position);b.rotation.y=angle;
  }
 }
 // One strip per stone or slate course. Vertical faces keep metre-scale
 // texture coordinates, including the long, tapering faces of the roofs.
 function shaft(p,mat,x,z,b,t,r,R,n=8){
  const side=2*sin(PI/n)*r;
  surface(p,mat,n,1,(u,v)=>{
   const a=TAU*(u+.5/n),w=mix(r,R,v);
   return [x+sin(a)*w,mix(b,t,v),z+cos(a)*w];
  },false,(u,v)=>[u*n*side/3,v*(t-b)/3]);
 }
 function needle(p,x,b,z,r,h,ornate=false){
  const rim=b+h*.08,tip=b+h;
  shaft(p,pier,x,z,b-.35,b,r*.9,r*1.1);
  shaft(p,coping,x,z,b,b+.16,r*1.11,r*1.11);
  shaft(p,slate,x,z,b+.15,rim,r*1.16,r*.8);
  shaft(p,slate,x,z,rim,tip-.67,r*.8,.055);
  if(ornate){
   shaft(p,coping,x,z,rim,rim+.17,r*.87,r*.84);
   const band=r*.8*(.4*h-.67)/(.92*h-.67)+.045;
   shaft(p,pier,x,z,b+.6*h,b+.6*h+.23,band+.05,band);
   rod(p,coping,x,tip-.86,z,.18,.52,.085,6);
  }
  rod(p,coping,x,tip-.36,z,.069,1.52,.012,4);
 }
 function turret(p,x,z,r,h,spire,lit=true,base=-2){
  shaft(p,ashlar,x,z,base,h-.68,r*1.09,r);
  shaft(p,pier,x,z,h-.7,h-.32,r,r*1.12);
  shaft(p,shadowStone,x,z,h-.32,h+.1,r*1.12,r*1.12);
  const a=h-min(6,r*2.35)-1.2;
  shaft(p,coping,x,z,a-.31,a,r*1.12,r*1.12);
  if(lit)for(const theta of [-PI/2,-PI/4,0,PI/4,PI/2])
   pane(p,x+sin(theta)*r*.985,a+.13,z+cos(theta)*r*.985,r*.46,h-a-1,theta);
  needle(p,x,h,z,r*1.05,spire,r>1.45);
 }
 function cap(p,x,y,z,w,d){
  box(p,shadowStone,x,y-.25,z,w+.14,.45,d+.14);
  box(p,coping,x,y+.05,z,w+.44,.22,d+.44);
 }
 function gable(p,x,z,w,d,eave,peak,roofOnly=false){
  if(!roofOnly)box(p,ashlar,x,eave*.5-1,z,w,eave+2,d);
  cap(p,x,eave,z,w,d);
  for(const s of sides){
   surface(p,ashlar,1,1,(u,v)=>[x+w*(u-.5)*(1-v),mix(eave,peak,v),z+d*s*.5],
    false,(u,v)=>[u*w*(1-v)/3,v*(peak-eave)/3]);
   const a=atan2(peak-eave,w*.5),len=hypot(peak-eave,w*.5);
   box(p,slate,x+w*.25*s,(peak+eave)/2,z,len+.54,.47,d+.58).rotation.z=-a*s;
   box(p,pier,x+w*.25*s,(peak+eave)/2,z+d*.5+.35,len+.66,.48,.48).rotation.z=-a*s;
  }
  box(p,coping,x,peak+.2,z,.33,.32,d+.73);
 }
 // A curved soffit with its own projecting archivolt. Used both on the
 // cathedral's flying buttresses and the open spans of the valley crossing.
 function archSpan(p,x,z,w,d,top,lower){
  const v=(u,h)=>mix(lower(u),top(u),h),X=u=>x+w*u;
  for(const s of sides){
   const face=z+s*d/2;
   surface(p,ashlar,16,1,(u,h)=>[X(u),v(u,h),face],false,(u,h)=>[X(u)/3,v(u,h)/3]);
   surface(p,pier,16,1,(u,h)=>[X(u),lower(u)+.42*h,face+.04*s],false,(u,h)=>[X(u)/3,lower(u)/3+h*.14]);
  }
  surface(p,shadowStone,16,1,(u,h)=>[X(u),lower(u),z+d*(h-.5)],false,(u,h)=>[X(u)/3,d*h/3]);
 }

 // Nave, two lower aisles and a pair of flanking chapels.
 const nave=plan.nave.root(g);
 gable(nave,0,-15,14,30,19.5,26.2,true);
 for(const s of sides){
  gable(nave,10*s,-15,6.1,29,12,16,true);
  gable(nave,17*s,-21.5,10,9,13.2,19,true);
  for(const i of [-1,0,1])pane(nave,17*s+2*i,6.8,-16.93,1.35,6.5-abs(i));
  for(let i=0;i<6;i++){
   const z=-2.7-5*i;
   if(i<3||i===5)pane(nave,13.15*s,5.1,z,1.76,6.45,s*PI/2);
   pane(nave,7.11*s,14.2,z,1.8,5,s*PI/2);
  }
  for(const z of [-.7,-5,-10,-15,-25,-29.6]){
   const abutment=group(nave,7*s,0,z,s<0?PI:0);
   box(abutment,pier,6.34,6.85,0,1.12,15.2,1.22);
   cap(abutment,6.34,14.5,0,1.15,1.26);
   archSpan(abutment,0,0,6.34,.81,u=>19.38-4.91*u,u=>12.86+5.57*sqrt(1-u));
   beam(abutment,coping,[0,19.4,0],[6.36,14.49,0],.25,.99,4);
   needle(abutment,6.34,14.72,0,.62,draw(3.2,5.8));
   box(abutment,pier,.19,17.2,0,.86,6.84,1.14);
   needle(abutment,.19,20.56,0,.71,draw(3.8,6));
  }
  turret(nave,21.5*s,-17,2.1,s<0?17.8:17,8.5);
  turret(nave,13.6*s,-.65,1.41,s<0?19.7:17.2,s<0?8.6:6.7);
  turret(nave,7*s,.1,1.73,s<0?24.4:23.1,s<0?9.6:8.5);
  pane(nave,10.26*s,5.36,-.37,2.03,6.18);
  box(nave,pier,s*5.13,10,.12,.95,21.81,1.35);
  needle(nave,5.13*s,20.9,.12,.69,4.59);
  box(nave,shadowStone,5.01*s,5.9,1,1.42,11.8,1.6);
  cap(nave,5.01*s,11.8,1,1.5,1.67);
  needle(nave,5.01*s,12.06,1,.76,4.2);
 }
 pane(nave,0,5.19,.45,9.37,17.9,0,true);
 for(const s of sides){
  box(nave,coping,4.66*s,10.71,.66,.23,11.4,.33);
  for(let i=0;i<5;i++){
   const pt=t=>[s*4.66*(1-t*t),16.4+6.65*t,.66];
   beam(nave,coping,pt(i/5),pt((i+1)/5),.26,.4,4);
  }
 }
 for(const i of [-3,-1,1,3])
  box(nave,shadowStone,.769*i,9.28,.512,.22,8.35,.27);
 box(nave,pier,0,5.04,.37,10,.45,1.45);
 box(nave,coping,0,27.34,.36,.25,3.54,.27);
 box(nave,coping,0,28.27,.36,1.81,.27,.25);
 // The belfry and its corner pinnacles break up the roofline.
 const bell=group(nave,-1.7,0,-17.8);
 box(bell,ashlar,0,25.75,0,10,12.5,10);
 for(const y of [26,32])cap(bell,0,y,0,10,10);
 for(const a of [0,-PI/2,PI/2,PI]){
  const wall=group(bell,0,0,0,a);
  for(const j of [-1,0,1]){
   pane(wall,j*2.35,26.35,5.09,1.85,j?4.3:5.33);
   box(wall,ashlar,j*2.35,32.61,4.83,1.17,.97,.62);
  }
 }
 for(const i of sides)for(const j of sides)turret(bell,i*4.77,j*4.77,1.23,34.65+i*.83-j*.56,10.35-j*.31,true,21.5);
 needle(bell,0,32.2,0,4.09,8.66,true);
 // The outer wall wraps a paved lookout. The eastern return meets the
 // bridgehouse along its solid flank, leaving the stair axis unobstructed.
 const kit={ashlar,shadowStone,pier,coping,slate,pane,archSpan,needle,turret,cap,gable};
 gothicCourtHall(nave,kit);
 const bridge=plan.span.root(g);
 gothicViaduct(bridge,kit);
 const paving=weatheredMaterial('granite',0xb7abb2);
 box(nave,ashlar,0,-1.62,4.55,28.9,3.54,10);
 box(nave,paving,0,.175,4.63,28.5,.15,9.34);
 for(let i=-6;i<=6;i++){
  const x=i*2.08;
  box(nave,coping,x,.252,4.69,.048,.009,9.02);
  if(i%2===0)box(nave,pier,x,.254,4.64,.52,.014,.52).rotation.y=PI/4;
 }
 for(let i=0;i<5;i++)box(nave,coping,0,.253,.48+i*2.08,28.18,.012,.055);
 function parapet(x,z,len,a){
  const wall=group(nave,x,0,z,a);
  box(wall,ashlar,0,-2.36,0,len,7.32,.82);
  box(wall,coping,0,1.31,0,len,.18,.94);
  solid(wall,0,0,len,.86,1.48);
  const count=round(len/1.94);
  for(let i=0;i<count;i++){
   const u=(i+.5)*len/count-len/2;
   box(wall,pier,u,1.73,0,.98,.69,.79);
   box(wall,coping,u,2.1,0,1.04,.13,.86);
   if(i%2===1){
    box(wall,ashlar,u,-4,.56,1.28,11.1,.81);
    box(wall,pier,u,1.52,.62,1.36,.21,.92);
   }
  }
 }
 parapet(0,9.16,28.5,0);
 parapet(-14,4.2,10,-PI/2);
 // A recess at the foot of the stairs gives a clear line to the doorway.
 for(const s of sides){
  const x=13.93*s;
  turret(nave,x,9.01,1.67,s<0?10.7:8.9,5.4,true,-7);
  solid(nave,x,9.01,3.24,3.24,11);
  solid(nave,s*13.53,-.51,2.85,3.11,18);
  solid(nave,s*7,.1,3.35,3.39,18);
  solid(nave,s*5.1,.81,1.47,2,12);
  for(const z of [-5,-10,-15,-25,-29.6])solid(nave,s*13.32,z,1.17,1.23,14);
  solid(nave,21.5*s,-17,4.05,4.08,17);
  for(const z of [1.73,8.1]){
   const u=s*(z<2?3.47:7.78);
   box(nave,pier,u,.74,z,.58,1.04,.58);
   box(nave,coping,u,1.29,z,.69,.16,.69);
   solid(nave,u,z,.57,.57,1.38);
   gothicLantern(nave,u,1.68,z);
  }
 }
 // The return along the open side closes the seam beside the stair tower.
 parapet(13.95,1.49,3.32,PI/2);
 // The stair landing's north and south cheeks are in the bridge frame.
 for(const s of sides){
  const side=group(bridge,-8,0,2.12*s);
  box(side,ashlar,0,-1.7,0,9.9,3.84,1.07);
 }
 pack(g,false);
 // Keep lanterns and their moving parts. Discard empty placement frames.
 const frames=[];
 g.traverse(o=>{if(o.isGroup&&o!==g)frames.push(o)});
 for(const o of frames.reverse())if(!o.children.length&&!o.userData.lantern)o.removeFromParent();
 // Low mist sits in the valley. Keep the high pinnacles above its densest
 // layer without altering the shared finishes used elsewhere in the world.
 const mist={value:0};
 for(const o of g.children){
  if(!o.isMesh||o.material.map===assets3.ao||o.material.map===assets3[rock[1]])continue;
  const finish=o.material.onBeforeCompile;
  o.material=o.material.clone();
  o.material.onBeforeCompile=s=>{
   finish(s);
   s.uniforms.lowMist=mist;
   s.vertexShader='uniform float lowMist;\n'+s.vertexShader.replace('#include <fog_vertex>',
    '#include <fog_vertex>\n#ifdef USE_FOG\n vFogDepth*=1.-lowMist*smoothstep(-9.,21.,position.y);\n#endif');
  };
 }
 const panes=g.children.find(o=>o.material?.map===glassMap).material;
 panes.alphaTest=.36;panes.emissiveMap=glassMap;panes.emissive.setHex(0xffcb98);
 const lights=g.children.find(o=>o.material?.map===assets3.ao);
 lights.material=new T.MeshBasicMaterial({map:assets3.ao,color:0xff8124,fog:false,transparent:true,
  blending:T.AdditiveBlending,depthWrite:false});
 animations.push(()=>{
  const dusk=1-climate.day;
  panes.emissiveIntensity=.07+1.44*dusk;
  lights.visible=dusk>0;
  lights.material.opacity=.22*dusk*(1-.83*climate.mist-.62*climate.rain);
  mist.value=.66*climate.mist;
 });
 return g;
}


// The stair, bridge and road apron share a centreline on local X. Use this
// continuous walking profile for footing and camera clearance on every run.
function gothicViaductHeight(x){
 return x<0?.25+6.29*(x+13.5)/13.5:6.54-.148*min(x,38);
}
// Place in the castle's unscaled crossing frame, before packing the castle.
function gothicViaduct(bridge,{ashlar,shadowStone,pier,coping,slate,pane,archSpan,needle,turret,cap,gable}){
 const sides=[-1,1],draw=worldRandom('gothic-viaduct'),span=9.5,length=4*span;
 const walk=gothicViaductHeight;
 const granite=c=>weatheredMaterial('granite',c),trim=granite(0xebe4d9),bed=granite(0x61606d);
 const flags=[0xa6a7b3,0xbab9c5,0xc0bcc3,0xabadb9,0xc9c5ca].map(granite);
 const stone=()=>flags[floor(draw(0,flags.length))];
 const wrought=metal(0x403844),gilt=metal(0xd59f54);
 const base=bridge.getWorldPosition(V()).y;
 // Each run is straight. Project its length and thickness into the slope
 // so that the top of a paving slab is exactly at the walking height.
 function course(a,b,z,top,h,d,m){
  const dy=walk(b)-walk(a),len=hypot(b-a,dy),t=h*(b-a)/len;
  box(bridge,m,(a+b)/2+h*dy/(2*len),walk(a)+dy/2+top-t/2,z,len,h,d).rotation.z=atan2(dy,b-a);
 }
 // The window atlas already contains shaded amber glass. Use a clear patch
 // between two leads, so that each lantern follows the castle's dusk cycle.
 const glass=new T.MeshLambertMaterial({map:assets3.gothicGlass});
 const halo=new T.MeshLambertMaterial({map:assets3.ao});
 function lantern(x,y,z){
  const l=group(bridge,x,y,z),pt=(u,v)=>[.178*sin(TAU*u),.47*(v-.5),.178*cos(TAU*u)];
  surface(l,glass,6,1,pt,false,(u,v)=>[.727+.036*u,.19+.071*v]);
  for(let i=0;i<6;i++)beam(l,wrought,pt(i/6,0),pt(i/6,1),.019,.017,5);
  for(const s of sides){
   rod(l,wrought,0,s*.26,0,.222,.064,.222,6);
   rod(l,gilt,0,s*.221,0,.193,.026,.193,6);
  }
  rod(l,wrought,0,.405,0,.27,.25,.056,6);
  rod(l,gilt,0,.53,0,.082,.084,.063,6);
  rod(l,wrought,0,-.353,0,.09,.13,.219,6);
  l.userData.lantern=true;
  lampSpill(l,2.75,4.2);
 }
 // Below the parapets the stone piers and their cutwaters are solid, even
 // when the traveller is far beneath the deck. Keep the span mouths open.
 for(let i=0;i<4;i++){
  const x=span*i,top=u=>walk(x+span*u)-.23;
  archSpan(bridge,x,0,span,3.06,top,u=>top(u)-.95-5.67*(1-sqrt(1-abs(u*2-1))));
  for(const s of sides){
   box(bridge,pier,x+span/2,top(.5)-.44,s*1.57,.58,1.07,.23);
   box(bridge,coping,x+span/2,top(.5)-.94,s*1.57,.42,.19,.3);
  }
 }
 const foot=-31,riverbed=group(bridge,0,foot,0);
 for(let i=0;i<=4;i++){
  const x=i*span,y=walk(x)-.23;
  box(bridge,ashlar,x,(y-4+foot)/2,0,1.52,y-4-foot,3.06);
  // At the head of the stairs the last movement step can begin several
  // treads below the deck. End the pier collision at its actual stone cap.
  solid(riverbed,x,0,1.52,3.06,y-4-foot,false).maxFeet=base+y-4;
  cap(bridge,x,y-6.46,0,1.7,3.85);
  for(const s of sides){
   const z=s*1.6;
   box(bridge,pier,x,(y-1+foot)/2,z,.89,y-1-foot,.82);
   solid(riverbed,x,z,.89,.82,y-1-foot,false).maxFeet=base+y-(i===0?2.3:1);
   box(bridge,shadowStone,x,y-.81,z,1.06,.5,.98);
   box(bridge,coping,x,y-.35,z,1.14,.42,1.11);
  }
 }
 // Long dressing courses carry a thinner bed and individual granite flags.
 for(const [a,b] of [[0,length],[length,44.035]]){
  course(a,b,0,-.14,.39,3.65,coping);
  course(a,b,0,-.012,.19,3.55,bed);
  for(let row=-4;row<=4;row++){
   for(let p=a;p<b;){
    const q=min(b,p+draw(.5,.79));
    if(q-p>.026)course(p+.006,q-.006,row*.39,0,.068,.378,stone());
    p=q;
   }
  }
 }
 // Thirty-six rises, with half-treads on the two landings. Split the treads
 // into staggered lengths and carry their front edges over the riser faces.
 const run=13.5/36;
 for(let i=0;i<=36;i++){
  const x=(i-36)*run,a=max(-13.5,x-run/2),b=min(0,x+run/2),y=walk(x)+(i?0:.009);
  box(bridge,pier,(a+b)/2,(y-2.011)/2,0,b-a,y+1.989,3.48);
  for(let p=-1.73;p<1.73;){
   const q=min(1.73,p+draw(.79,1.47));
   if(q-p>.02)box(bridge,stone(),(a+b-.014)/2,y-.048,(p+q)/2,b-a+.014,.096,q-p-.01);
   p=q;
  }
 }
 // Split the elevated barriers by span so the underside is accessible on
 // either bank. The stair cheek walls rise from the courtyard itself.
 for(const s of sides){
  const z=s*1.61;
  for(const [a,b] of [[-13.5,-9],[0,length]]){
   course(a,b,z,.64,.74,.42,ashlar);
   course(a,b,z,.118,.165,.49,bed);
   course(a,b,z,.664,.09,.455,pier);
   const count=round((b-a)/.76);
   for(let j=0;j<count;j++){
    course(mix(a,b,j/count)+.007,mix(a,b,(j+1)/count)-.007,z,.792,.14,.5,stone());
   }
  }
  solid(bridge,-11.25,z,4.5,.42,3.3,false);
  for(let i=0;i<4;i++){
   const x=(i+.5)*span;
   solid(bridge,x,z,span,.42,walk(x)+1,false).minFeet=base+walk(x+span/2)-1;
  }
  for(const x of [-13.18,span,2*span,3*span]){
   const y=walk(x),post=group(bridge,x,y,1.73*s,s<0?PI:0);
   box(post,pier,0,.54,0,.63,1.43,.62);
   box(post,bed,0,.2,0,.71,.18,.69);
   box(post,trim,0,1.27,0,.73,.147,.74);
   box(post,bed,0,1.39,0,.59,.11,.57);
   box(post,wrought,0,1.029,-.324,.25,.25,.045).rotation.z=PI/4;
   box(post,gilt,0,1.029,-.352,.126,.126,.034).rotation.z=PI/4;
   rod(post,wrought,0,1.523,0,.23,.184,.073,8);
   lantern(x,y+2,1.73*s);
   needle(post,0,2.63,0,.117,.928);
   // Light against the pavement, aligned with its pitch.
   if(x<0)continue;
   const spill=group(post,0,.034,-.79);
   spill.rotation.z=s*atan2(-.148,1);
   surface(spill,halo,1,1,(u,v)=>[(u-.5)*4.6,0,(.5-v)*2.38],false);
  }
 }

 // A pointed barrel vault follows the stair pitch. Its end walls, dressed
 // arch stones, ribs and ceiling all share the same two half-curves.
 const half=1.7,spring=3.12,rise=2.08;
 function curve(x,s,t,d=0){
  return [x,walk(x)+spring+t*(rise+d),s*(half+d)*(1-t*t)];
 }
 function rib(x,s,portal){
  const y=walk(x),z=s*half;
  rod(bridge,pier,x,y+1.54,z,.195,3.2,.195,8);
  for(const [h,r,t,m] of [[.09,.308,.59,bed],[.42,.278,.14,trim],[2.83,.216,.072,bed],
    [2.945,.233,.158,pier],[3.065,.304,.106,coping]]){
   rod(bridge,m,x,y+h,z,r,t,r,8);
  }
  for(const k of sides)rod(bridge,trim,x+.113*k,y+1.665,s*1.567,.052,2.38,.052,6);
  // Individual arch stones, including the inner reveal. Keep hard edges
  // between the cut faces rather than averaging normals around the corners.
  const thick=portal?.27:.12;
  for(let j=0;j<8;j++){
   const p=[],uv=[],idx=[],points=[];
   for(const dx of [-thick,thick])for(const d of [-.131,portal?.37:.065]){
    for(const t of [(j+.015)/8,(j+.985)/8]){
     const [,h,w]=curve(x,s,t,d);
     points.push([x+dx,h,w]);
    }
   }
   for(const face of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[1,5,7,3],[0,2,6,4]]){
    const n=p.length/3;
    for(const i of face){
     const [a,b,c]=points[i];
     p.push(a,b,c);uv.push((a+c)/3,(b-a*.74)/3);
    }
    idx.push(n,n+1,n+2,n,n+2,n+3);
   }
   mesh(bridge,geo(p,idx,uv),j===7?trim:stone());
   if(portal){
    const at=i=>curve(x,s,i/8,.443);
    beam(bridge,coping,at(j),at(j+1),.093,.093,6);
   }
  }
 }
 function gatehouse(a,b,west){
  const mid=(a+b)/2,outer=west?4:3,foot=west?-7:-25;
  const ceiling=walk(b)+5.74,eave=west?13.14:8.13,peak=west?17.87:11.32;
  const bays=west?3:2;
  // Raise the shared gabled shell so its underside is above the vault.
  const roof=group(bridge,mid,ceiling+2,0,PI/2);
  gable(roof,0,0,outer*2,b-a,eave-ceiling-2,peak-ceiling-2);
  if(!west){
   box(bridge,ashlar,mid,(foot+.68)/2,0,b-a,.68-foot,outer*2);
   solid(bridge,mid,0,b-a,outer*2,1,false).maxFeet=base+.08;
  }
  for(const s of sides){
   const z=s*(outer+half)/2;
   box(bridge,ashlar,mid,(ceiling+foot)/2,z,b-a,ceiling-foot,outer-half);
   solid(bridge,mid,s*(outer+1.4)/2,b-a,outer-1.4,eave);
   surface(bridge,shadowStone,1,16,(u,t)=>curve(mix(a,b,u),s,t),false,
    (u,t)=>[(b-a)*u/3,t]);
   for(const x of [a,b]){
    surface(bridge,ashlar,16,1,(t,h)=>{
     const [,y,z]=curve(x,s,t);
     return [x,mix(y,ceiling,h),z];
    },false,(t,h)=>[curve(x,s,t)[2]/3,mix(curve(x,s,t)[1],ceiling,h)/3]);
   }
   for(let j=0;j<=bays;j++)rib(mix(a,b,j/bays),s,j===0||j===bays);
   // Narrow lancets set between the ribs, with diagonals rising to a boss.
   for(let j=0;j<bays;j++){
    const x=mix(a,b,(j+.5)/bays),y=walk(x);
    const wall=group(bridge,x,y,s*half,s>0?PI:0);
    pane(wall,0,.864,.024,.84,2.04);
    box(wall,trim,0,.803,.055,.96,.11,.185);
    for(const end of [j,j+1]){
     const start=mix(a,b,end/bays);
     const pt=t=>curve(mix(start,x,t),s,t,-.03);
     for(let k=0;k<6;k++)beam(bridge,pier,pt(k/6),pt((k+1)/6),.065,.065,6);
    }
    if(s>0)rod(bridge,coping,x,y+5.055,0,.118,.185,.217,8);
   }
   // Light the jambs from suspended iron lanterns at both entrances.
   for(const x of [a+.54,b-.54]){
    const y=walk(x)+2.29,z=s*1.432;
    beam(bridge,wrought,[x,y+.69,s*1.74],[x,y+.69,z],.045,.045,4);
    beam(bridge,wrought,[x,y+.37,s*1.74],[x,y+.69,s*1.49],.023,.023,5);
    rod(bridge,gilt,x,y+.596,z,.022,.235,.022,6);
    lantern(x,y,z);
   }
   // Tall windows on the valley side preserve the illuminated silhouette.
   const sill=west?5.83:4.02;
   for(const j of west?[-1,0,1]:[-.5,.5]){
    const x=mid+j*(west?1.67:1.13);
    pane(bridge,x,sill,s*(outer+.037),west?1.47:.932,eave-sill-.57-abs(j)*.83,s<0?PI:0);
   }
   box(bridge,pier,mid,sill-.103,s*outer,b-a,.21,.33);
   box(bridge,coping,mid,sill-.245,s*outer,b-a,.09,.26);
   // A spired turret flanks each entry without narrowing the opening.
   for(const end of sides){
    const x=(end<0?a:b)-end*(west?.49:.25);
    const r=west?(end<0?1.17:1.45):1.04,z=s*(west?3.62:2.84);
    const h=west?(end<0?13.56:s>0?14.1:16.48):(end<0?9.5:10.4);
    const spire=west?(end<0?5.51:s>0?8.78:6.63):(end<0?5.3:6.1);
    turret(bridge,x,z,r,h,spire,true,foot);
    solid(bridge,x,z,2.02*r,2.02*r,h);
   }
   const x=s>0?b:a;
   pane(bridge,x+s*.041,eave+.287,0,west?2.12:1.375,west?3.21:2.1,s*PI/2,true);
  }
  if(west){
   for(const i of [-1,0,1])pane(bridge,a-.04,8.52,i*1.21,1.05,3.93-abs(i)*.56,-PI/2);
   // Raised portcullis. Only the bottom of the grate hangs in the arch.
   const x=b-.42,y=walk(x)+3.85;
   for(const h of [.14,.495])box(bridge,wrought,x,y+h,0,.09,.088,3.4);
   for(let j=-5;j<=5;j++){
    const z=j*.276;
    box(bridge,wrought,x,y+.72,z,.07,1.44,.063);
    rod(bridge,wrought,x,y-.102,z,.004,.26,.088,4);
    box(bridge,gilt,x+.058,y+.14,z,.044,.061,.061).rotation.x=PI/4;
   }
  }
 }
 gatehouse(-9,0,true);
 gatehouse(38,43,false);
}

// The same five roofs as the exterior cathedral. All measurements are in
// nave space, with the threshold at z=0 and the high seat at the far end.
function gothicCourtHall(nave,{ashlar,shadowStone,pier,coping,pane,archSpan,seatId='court'}){
 const side=[-1,1],draw=worldRandom('gothic-court'),floorY=.25;
 const stone=weatheredMaterial('stone',0xd2c7bf),vault=weatheredMaterial('plaster',0x66708d);
 const oak=weatheredMaterial('timber',0xe8c5a5),walnut=weatheredMaterial('timber',0xa3837a);
 const gilt=metal(0xffcc69),bronze=metal(0xb67941),ironwork=metal(0x413442);
 const red=cloth(0xb51f38),wine=cloth(0x76112a),ivory=cloth(0xfff0ce);
 // Keep the seat anchors and candle effects independent of the static batch.
 const fittings=group(nave);
 world.attach(fittings);
 fittings.name='Court seats and candlelight';
 function seat(x,y,z,a,id,label){
  const item=group(fittings,x,y,z,a);
  publicSeat(item,seatId+'.'+id);
  const spot=interact(item,0,.49,1.53,label,()=>beginRest(item,false));
  spot.furniture=true;
  spot.available=p=>{
   const q=item.worldToLocal(p.clone());
   return abs(q.y)<.65&&q.z>.31;
  };
 }

 // Inlaid paving with small brass stars where the four clipped corners meet.
 // The rectangular slabs meet edge to edge, including the transept thresholds.
 assets3.courtPaving??=texture(512,512,(c,w,h)=>{
  const die=worldRandom('court-marble');
  c.fillStyle='#252330';c.fillRect(0,0,w,h);
  for(let i=0;i<4;i++)for(let j=0;j<4;j++){
   const x=i*128,y=j*128,k=(i+j)%2;
   c.save();c.translate(x,y);
   c.beginPath();for(const [a,b] of [[19,1],[109,1],[127,19],[127,109],[109,127],[19,127],[1,109],[1,19]])c.lineTo(a,b);
   c.closePath();
   const g=c.createLinearGradient(0,0,110,128);
   g.addColorStop(0,k?'#b9b3b0':'#827f88');g.addColorStop(1,k?'#8f8780':'#66646c');
   c.fillStyle=g;c.fill();c.strokeStyle='#c2b9a98a';c.lineWidth=1.6;c.stroke();
   c.clip();
   for(let n=0;n<12;n++){
    c.strokeStyle=n%2?'#f7e6cb20':'#453b4021';c.lineWidth=die(.4,2.2);
    c.beginPath();const v=die(0,192);
    for(let b=0;b<=128;b+=8)c.lineTo(v-b*.74+die(-5,5),b);
    c.stroke();
   }
   c.restore();
  }
  for(let i=0;i<=4;i++)for(let j=0;j<=4;j++){
   c.save();c.translate(128*i,128*j);c.rotate(PI/4);
   c.fillStyle='#b6925f';c.fillRect(-9,-9,18,18);c.fillStyle='#433740';c.fillRect(-6,-6,12,12);
   c.restore();
  }
  for(let i=0;i<32000;i++){c.fillStyle=i%2?'#f4eddd20':'#26202c22';c.fillRect(die(0,w),die(0,h),2,2)}
 });
 function paving(x,z,w,d){
  box(nave,shadowStone,x,-.94,z,w,2.34,d);
  surface(nave,[0xffffff,'courtPaving'],1,1,(u,v)=>[x+(u-.5)*w,floorY,z+(.5-v)*d],false,
   (u,v)=>[(x+(u-.5)*w)/3,((v-.5)*d-z)/3]);
 }
 paving(0,-15,14,30);
 for(const s of side){paving(s*10.025,-15,6.05,29);paving(s*17.525,-21.5,8.95,9)}

 function wall(x,z,w,d,h){
  box(nave,ashlar,x,h/2-1,z,w,h+2,d);
  solid(nave,x,z,w,d,h);
 }
 function lintel(x,z,w,d,b,t){
  box(nave,ashlar,x,(b+t)/2,z,w,t-b,d);
 }
 function pointed(u){return sqrt(1-abs(2*u-1))}
 function arch(frame,x,z,w,d,spring,peak,top){
  archSpan(frame,x-w/2,z,w,d,()=>top,u=>mix(spring,peak,pointed(u)));
 }
 // Mouldings and ribs use the same parabolic halves as their masonry.
 function rib(parent,m,a,b,r){
  const curve=new T.QuadraticBezierCurve3(V(...a),V(a[0],mix(a[1],b[1],.5),a[2]),V(...b));
  mesh(parent,new T.TubeGeometry(curve,8,r,6,false),m);
 }
 const bay=[-.74,-5,-10,-15,-20,-25,-29.26];
 // Two crossed pointed barrels meet along four diagonal ribs. The side
 // cells rise over each clerestory lancet to leave the coloured glass clear.
 function cell(cx,w,z0,z1,spring,crown,large=false){
  const cz=(z0+z1)/2,d=(z0-z1)/2,r=w/2;
  for(const s of side){
   for(const k of side)for(const across of [true,false]){
    // Start at the corner and expand each half-cell to the crown line.
    const shape=(u,v)=>{
     const q=1-u*u,t=mix(q,1,v);
     return [cx+r*s*(across?t:q),mix(spring,crown,u),cz+d*k*(across?q:t)];
    };
    surface(nave,vault,8,1,shape,false,(u,v)=>{
     const [x,y,z]=shape(u,v);
     return [(x+(across?0:s*y*.5))/3,(z+(across?k*y*.5:0))/3];
    });
   }
   const peak=[cx,crown-.058,cz];
   for(const z of [z0,z1])rib(nave,stone,[cx+s*r,spring,z],peak,large?.139:.101);
   for(const z of z0===bay[0]||abs(cx)>13?[z0,z1]:[z1])
    rib(nave,pier,[cx+s*r,spring,z],[cx,crown-.06,z],large?.197:.119);
  }
  rod(nave,bronze,cx,crown-.15,cz,large?.42:.243,.23,large?.29:.2,8);
  rod(nave,gilt,cx,crown-.293,cz,large?.165:.098,.121,large?.356:.195,8);
 }
 wall(0,-29.63,14,.74,19.5);
 lintel(0,-.37,14,.74,5.25,19.5);
 arch(nave,0,-.37,4.2,.74,2.96,4.71,5.25);
 box(nave,coping,0,.249,0,4.23,.024,.354);
 for(const s of side){
  wall(4.55*s,-.37,4.9,.74,5.25);
  for(const z of [.12,-.86]){
   box(nave,pier,2.365*s,1.59,z,.505,3.12,.4);
   for(const y of [.425,2.93])box(nave,coping,2.365*s,y,z,.637,.225,.502);
   rib(nave,coping,[2.18*s,2.96,z],[0,4.81,z],.153);
   rib(nave,stone,[2.5*s,2.98,z],[0,5.07,z],.123);
  }
  solid(nave,2.37*s,-.37,.64,1.48,4.7);
  const aisle=group(nave,6.64*s,0,0,PI/2);
  lintel(6.64*s,-15,.72,28.52,9.98,19.5);
  for(let i=0;i<bay.length;i++){
   const z=bay[i],x=6.64*s;
   const column=group(nave,x,0,z);
   // Clustered colonnettes carry the ribs down to banded octagonal plinths.
   box(column,ashlar,0,4.93,0,.72,10.1,.98);
   rod(column,pier,0,3.43,0,.601,5.8,.538,8);
   for(const a of side){
    rod(column,stone,0,3.21,.494*a,.177,5.04,.136,7);
    rod(column,stone,.493*a,3.21,0,.199,5.08,.165,7);
   }
   for(const [y,bottom,h,top,m] of [[.41,.844,.32,.844,pier],[.661,.803,.197,.687,stone],
    [.805,.693,.099,.694,coping],[5.53,.686,.155,.754,pier],[5.78,.731,.356,.906,stone],[6.02,.919,.132,.919,coping]])
    rod(column,m,0,y,0,bottom,h,top,8);
   rod(column,pier,-.432*s,9.89,0,.286,7.74,.22,8);
   rod(column,stone,-.43*s,13.69,0,.321,.38,.48,8);
   solid(nave,x,z,1.53,1.53,14.1);
   if(i===0)continue;
   const prev=bay[i-1],centre=(z+prev)/2;
   arch(aisle,-centre,0,prev-z-.98,.72,5.84,9.39,9.98);
   cell(9.7*s,5.46,prev,z,8.64,11.44);
   if(s>0)cell(0,12.66,prev,z,13.76,18.95,true);
   pane(nave,6.215*s,14.16,centre,1.82,4.68,-s*PI/2);
  }
  for(const y of [10.26,13.77])box(nave,stone,6.275*s,y,-15,.225,.175,28.52);

  // The wing doors interrupt the outer aisle walls between the last two piers.
  wall(10.025*s,-.85,6.05,.7,12);
  wall(10.025*s,-29.15,6.05,.7,12);
  wall(12.69*s,-10.25,.72,19.5,12);
  wall(12.69*s,-27.1,.72,4.8,12);
  const wingDoor=group(nave,12.69*s,0,-22.35,PI/2);
  arch(wingDoor,0,0,4.7,.72,3.45,6.8,12);
  for(const k of side){
   const z=-22.35+2.55*k;
   solid(nave,12.69*s,z,1.29,1.076,7);
   rod(nave,pier,12.69*s,1.895,z,.592,3.29,.533,8);
   for(const y of [.4,3.456])box(nave,coping,12.69*s,y,z,1.29,.257,.738);
  }
  wall(17.525*s,-17.35,8.95,.7,13.2);
  wall(17.525*s,-25.65,8.95,.7,13.2);
  wall(21.65*s,-21.5,.7,7.6,13.2);
  // A short upstand fills the gap where the chapel eave meets the aisle.
  lintel(12.69*s,-21.5,.72,9,12,13.2);
  cell(17.16*s,8.27,-17.64,-25.36,9.12,11.46);
  for(const z of [-17.69,-25.31])for(const x of [13.11,21.29]){
   rod(nave,pier,s*x,4.7,z,.43,9.1,.38,8);
   rod(nave,coping,s*x,9.09,z,.44,.28,.59,8);
   solid(nave,s*x,z,.81,.81,9.2);
  }
  pane(nave,10.26*s,5.3,-1.28,2.03,5.98,PI);
  for(const z of [-2.7,-7.7,-12.7,-27.7]){
   pane(nave,12.254*s,5.1,z,1.76,6.31,-s*PI/2);
  }
  for(const i of [-1,0,1])pane(nave,17*s+2*i,5.59,-17.77,1.35,5.63-.77*abs(i),PI);
 }

 // Keep small, opaque furnishings in a separate proximity-culled batch.
 const decor=group(fittings);
 // A thorn wreath, a five-pointed crown and a double rose on wine silk.
 // The same woven borders run the full length of the carpet without a seam.
 function brocade(runner){
  return texture(512,768,(c,w,h)=>{
   const die=worldRandom('court-silk');
   const field=c.createLinearGradient(0,0,w,0);
   for(const [u,color] of [[0,'#47112a'],[.11,'#861831'],[.5,'#be1f37'],[.89,'#861831'],[1,'#47112a']])field.addColorStop(u,color);
   c.fillStyle=field;c.fillRect(0,0,w,h);
   const thread='#efb854',shadow='#571b29',light='#ffe6a1';
   function diamond(x,y,r,d,ink){
    c.fillStyle=ink;c.beginPath();c.moveTo(x,y-d);c.lineTo(x+r,y);c.lineTo(x,y+d);c.lineTo(x-r,y);c.fill();
   }
   for(let j=0;j<=16;j++)for(let i=0;i<8;i++){
    const x=i*64+(j%2)*32,y=j*48;
    diamond(x,y,12,22,'#68143380');diamond(x,y,5,11,'#f1a04e44');
   }
   for(const x of [15,64,78,433,447,496]){
    c.fillStyle=thread;c.fillRect(x-2,0,x===64||x===447?6:3,h);
    c.fillStyle=light;c.fillRect(x,0,1.5,h);
   }
   for(const x of [39,473])for(let i=0;i<16;i++){
    diamond(x,i*48+24,18,24,thread);diamond(x,i*48+24,12,15,shadow);diamond(x,i*48+24,6,9,light);
   }
   c.save();c.translate(256,runner?384:420);
   if(runner)c.scale(.77,.77);
   for(let k=0;k<16;k++){
    c.rotate(PI/8);
    c.beginPath();c.arc(0,0,121,0,.433);c.lineWidth=7;c.strokeStyle=thread;c.stroke();
    c.fillStyle=thread;c.beginPath();c.moveTo(118,7);c.lineTo(156,-14);c.lineTo(123,26);c.fill();
    c.fillStyle=light;c.beginPath();c.arc(121,1,6,0,TAU);c.fill();
   }
   for(let k=0;k<8;k++){
    c.rotate(PI/4);
    c.fillStyle=thread;c.beginPath();c.moveTo(0,16);c.bezierCurveTo(-75,108,75,108,0,16);c.fill();
    diamond(0,62,11,25,shadow);diamond(0,47,5,18,light);diamond(35,81,5,16,thread);
   }
   diamond(0,0,32,32,thread);diamond(0,0,14,14,light);
   if(runner){
    for(const s of side){
     diamond(0,s*321,154,166,thread);diamond(0,s*321,144,153,shadow);
     diamond(0,s*321,109,27,thread);diamond(0,s*321,23,123,thread);diamond(0,s*321,15,67,light);
    }
   }else{
    c.fillStyle=thread;c.beginPath();
    for(const [x,y] of [[-94,-180],[-125,-269],[-65,-223],[-54,-279],[-26,-234],[0,-315],[26,-234],[54,-279],[65,-223],[125,-269],[94,-180]])c.lineTo(x,y);
    c.fill();c.fillStyle=light;c.fillRect(-94,-175,188,11);
    for(const x of [-57,0,57])diamond(x,-201,11,20,shadow);
    diamond(0,247,36,89,thread);diamond(0,247,21,54,shadow);
    for(const s of side){diamond(74*s,215,16,54,thread);diamond(116*s,191,9,27,light)}
   }
   c.restore();
   for(let j=0;j<h;j+=3){c.fillStyle='#2807142b';c.fillRect(0,j,w,1)}
   for(let i=0;i<21000;i++){c.fillStyle=i%2?'#fadd9d22':'#16031329';c.fillRect(die(0,w),die(0,h),2,2)}
  });
 }
 assets3.thornSilk??=brocade(false);assets3.thornRug??=brocade(true);
 function banner(x,y,z,a,w,h){
  const flag=group(decor,x,y,z,a);
  rod(flag,bronze,0,0,0,.051,w+.46,.051,8).rotation.z=PI/2;
  for(const s of side)ball(flag,gilt,s*(w/2+.24),0,0,.092,.092,.092,rough);
  surface(flag,[0xffffff,'thornSilk'],28,8,(u,v)=>{
   const q=u*2-1;
   return [q*w/2,-v*h*(1-.18*abs(q)*v),.018+(.04+.045*v)*sin(21*u+v)+.089*sin(PI*v)];
  });
 }
 surface(decor,[0xffffff,'thornRug'],1,1,(u,v)=>[3.58*(u-.5),.264,-.54-25.93*v],false,(u,v)=>[u,5*v]);
 for(const s of side)for(const d of [1.894,1.991])box(decor,bronze,d*s,.255,-13.5,.034,.008,26.03);
 // The rose over the door is echoed above the throne, between carved
 // mullions. Both bays have light on the inner and outer faces.
 for(const k of side){
  const front=k>0,end=group(nave,0,0,front?-.82:-29.18,front?PI:0);
  pane(end,0,5.23,0,7.44,13.21,0,true);
  if(!front)pane(nave,0,5.23,-30.09,7.44,13.21,PI,true);
  for(const s of side){
   box(end,pier,s*3.732,9.28,.071,.213,8.35,.245);
   rib(end,coping,[s*3.732,13.39,.071],[0,18.48,.071],.126);
   for(const x of [.644,1.886])box(end,shadowStone,x*s,8.23,.047,.129,6.04,.138);
  }
  box(end,coping,0,5.17,.064,7.92,.23,.456);
 }
 for(const s of side){
  banner(s*4.85,10.384,-28.746,0,1.97,8.835);
  box(decor,bronze,s*4.85,10.41,-29,.2,.17,.57);
  for(const z of [-5,-10,-15,-20,-25]){
   const x=5.019*s;
   box(decor,bronze,5.87*s,9.324,z,1.85,.127,.147);
   beam(decor,bronze,[5.192*s,9.326,z],[6.26*s,8.271,z],.085,.085,4);
   banner(x,9.336,z+.089,.19*s,1.718,5.69);
  }
 }

 // Carved choir stalls face inwards across the carpet.
 for(const s of side)for(let i=0;i<3;i++){
  const z=-7.5-5*i,x=4.265*s,a=-s*PI/2,b=group(decor,x,floorY,z,a);
  solid(b,0,-.045,2.76,.771,1.48);
  seat(x,floorY,z,a,(s<0?'west.':'east.')+(i+1),'Sit on the bench');
  box(b,walnut,0,.405,0,2.576,.138,.646);
  box(b,red,0,.499,.039,2.483,.096,.52);
  box(b,oak,0,.846,-.298,2.562,.72,.167);
  for(const y of [.404,.651,1.213])box(b,bronze,0,y,y<.5?.312:-.193,2.62,.043,.063);
  for(const k of side){
   box(b,walnut,1.263*k,.466,0,.19,.934,.699);
   box(b,oak,1.263*k,.948,0,.234,.111,.76);
   rod(b,bronze,1.263*k,1.124,-.285,.092,.324,.063,8);
   ball(b,gilt,1.263*k,1.327,-.285,.08,.105,.08,rough);
  }
  for(const j of [-2,-1,0,1,2]){
   const u=.459*j;
   box(b,walnut,u,.939,-.208,.417,.479,.054);
   box(b,bronze,u,.939,-.163,.226,.226,.052).rotation.z=PI/4;
   box(b,wine,u,.939,-.13,.139,.139,.024).rotation.z=PI/4;
  }
 }

 // A low footboard supports the sitter's feet. The throne, arms and carved
 // pinnacles have a separate, taller obstacle behind the lip of the dais.
 const throne=group(decor,0,floorY,-27.17);
 solid(throne,0,-.213,2.917,2.344,.249);
 solid(throne,0,-.398,1.924,1.561,4.76);
 seat(0,floorY+.204,-27.17,0,'throne','Sit on the throne');
 box(throne,pier,0,.058,-.213,2.917,.116,2.344);
 box(throne,coping,0,.152,-.213,2.763,.08,2.214);
 box(throne,wine,0,.194,-.168,2.285,.02,2.104);
 box(throne,walnut,0,.421,-.073,1.527,.432,1.036);
 box(throne,gilt,0,.595,-.073,1.59,.094,1.108);
 box(throne,red,0,.677,-.047,1.258,.138,.856);
 box(throne,walnut,0,1.689,-.54,1.763,2.994,.298);
 box(throne,wine,0,1.702,-.361,1.416,2.596,.102);
 for(const s of side){
  for(const z of [-.524,.369]){
   const y=z<0?3.826:1.074;
   rod(throne,oak,s*.752,(y+.191)/2,z,.165,y-.191,.111,8);
   for(const b of [.352,.693,1.057,y-.062])rod(throne,gilt,s*.752,b,z,.175,.064,.175,8);
   ball(throne,bronze,s*.752,y+.041,z,.156,.162,.156,rough);
   if(z<0)rod(throne,gilt,s*.752,4.177,z,.143,.574,.004,6);
  }
  box(throne,oak,s*.758,1.016,-.072,.281,.111,.918);
  box(throne,bronze,s*.758,1.073,-.072,.309,.047,.918);
  box(throne,gilt,s*.563,1.654,-.276,.053,1.911,.07);
  rib(throne,gilt,[.563*s,2.605,-.276],[0,3.126,-.276],.044);
  beam(throne,oak,[.915*s,3.068,-.49],[0,4.006,-.49],.254,.306,4);
  beam(throne,gilt,[.929*s,3.068,-.316],[0,4.01,-.316],.063,.073,4);
 }
 mesh(throne,geo([-.87,3.16,-.402,.87,3.16,-.402,0,4.025,-.402],[0,1,2]),0x451728);
 hoop(throne,gilt,0,3.439,-.287,.218,.042);
 for(let i=0;i<4;i++)box(throne,gilt,0,3.437,-.271,.052,i%2?.28:.485,.055).rotation.z=i*PI/4;
 for(let j=0;j<4;j++)for(let k=-1;k<=1;k++)
  box(throne,bronze,.319*k,1.655+.274*j,-.294,.037,.037,.048).rotation.z=PI/4;
 rod(throne,bronze,0,4.097,-.49,.175,.268,.086,8);
 rod(throne,gilt,0,4.458,-.49,.119,.539,.005,6);

 // All candles share one instanced draw. The little lamps on the floor
 // flank the carpet, leaving a clear crossing in front of both chapels.
 const flames=[];
 function taper(x,y,z,h=.253){
  rod(decor,bronze,x,y+.027,z,.092,.054,.115,7);
  rod(decor,ivory,x,y+.054+h/2,z,.06,h,.051,7);
  flames.push([x,y+h+.129,z]);
 }
 function pricket(x,z,h){
  const b=group(decor,x,floorY,z);
  solid(b,0,0,.681,.579,h+.39);
  rod(b,ironwork,0,.066,0,.327,.132,.308,8);
  rod(b,bronze,0,.212,0,.254,.175,.094,8);
  rod(b,ironwork,0,(h+.134)/2,0,.096,h-.395,.073,8);
  for(const a of [.338,h-.192])rod(b,gilt,0,a,0,.143,.093,.132,8);
  rod(b,bronze,0,h-.085,0,.092,.195,.184,8);
  for(const s of side){
   beam(b,bronze,[0,h-.343,0],[.26*s,h-.108,0],.044,.039,6);
   taper(x+.26*s,h+floorY-.11,z,.237);
  }
  taper(x,h+floorY,z,.349);
 }
 for(const s of side){
  for(const z of [-4.3,-10,-15,-20])pricket(3.185*s,z,1.416);
  pricket(2.312*s,-26.096,1.867);
  pricket(11.538*s,-19.395,1.623);
 }
 function corona(x,y,z,r,ceiling,n){
  const p=group(decor,x,y,z),height=ceiling-y;
  rod(p,ironwork,0,(height+1.53)/2,0,.042,height-1.42,.042,6);
  rod(p,bronze,0,1.563,0,.163,.244,.08,8);
  for(const h of [-.09,.09])hoop(p,gilt,0,h,0,r,.032).rotation.x=PI/2;
  for(let i=0;i<n;i++){
   const a=TAU*i/n,b=TAU*(i+1)/n,u=r*sin(a),v=r*cos(a);
   beam(p,ironwork,[u,0,v],[r*sin(b),0,r*cos(b)],.102,.098,6);
   if(i%3===0)beam(p,bronze,[u,.036,v],[0,1.59,0],.034,.034,5);
   rod(p,bronze,u,-.091,v,.038,.349,.087,6);
   taper(x+u,y+.074,z+v,.271);
  }
 }
 corona(0,5.337,-7.5,1.632,18.95,15);
 corona(0,5.672,-17.5,1.632,18.95,15);
 for(const s of side)corona(17.16*s,4.09,-21.5,1.112,11.46,12);

 // The west library. Each shelf uses a single strip of painted book
 // spines, behind turned stiles and a projecting cornice.
 assets3.thornBooks??=texture(1024,512,(c,w,h)=>{
  const die=worldRandom('court-bindings'),inks=['#772439','#a34b37','#306462','#484575','#ad693b','#603635','#8f3120'];
  c.fillStyle='#271826';c.fillRect(0,0,w,h);
  for(let j=0;j<4;j++)for(let x=0;x<w;){
   const b=die(15,47),y=128*(j+1),t=die(77,124),v=die(0,1);
   c.fillStyle=inks[floor(die(0,inks.length))];c.fillRect(x,y-t,b-3,t);
   for(const a of [6,12,t-16,t-11]){c.fillStyle='#dfb269';c.fillRect(x,y-a,b-3,2)}
   c.fillStyle='#4b2531';c.fillRect(x+2,y-t+18,b-7,18);
   for(const a of [23,29]){c.fillStyle='#e2b45e';c.fillRect(x+4,y-t+a,b-12,2)}
   c.fillStyle='#fff4bd24';c.fillRect(x+2,y-t,3,t);c.fillStyle='#160c1d48';c.fillRect(x+b-6,y-t,3,t);
   x+=b+(v<.05?21:0);
  }
 });
 function shelves(x,z,a){
  const b=group(decor,x,floorY,z,a);
  solid(b,0,0,3.407,.628,3.595);
  box(b,walnut,0,1.822,-.215,3.231,3.493,.114);
  for(const k of [-1,0,1]){
   box(b,oak,k*1.593,1.785,0,.164,3.57,.553);
   box(b,bronze,k*1.593,1.907,.279,.043,2.936,.039);
  }
  for(const y of [.133,3.536])box(b,oak,0,y,0,3.469,.207,.631);
  for(let j=0;j<7;j++){
   const y=.244+j*.458,t=floor(draw(0,4)),v=draw();
   box(b,oak,0,y,0,3.259,.067,.53);
   surface(b,[0xffffff,'thornBooks'],1,1,(u,f)=>[(u-.5)*3.156,y+.032+f*.42,.174],false,(u,f)=>[v+u,(t+f)/4]);
  }
 }
 for(const x of [-15.36,-18.844])shelves(x,-24.978,0);
 shelves(-20.94,-21.938,PI/2);
 box(decor,walnut,-17.105,3.994,-25.041,6.927,.222,.57);
 for(const x of [-15.42,-18.79])pane(nave,x,4.485,-25.212,1.953,5.561);
 const desk=group(decor,-17.845,floorY,-21.27,.23);
 function trestle(b,w,d){
  solid(b,0,0,w,d,.938);
  for(const s of side){
   const u=s*(w/2-.323);
   box(b,walnut,u,.094,0,.228,.186,d-.07);
   box(b,oak,u,.469,0,.19,.717,.298);
   for(const k of side)beam(b,oak,[u,.338,0],[u,.795,k*(d/2-.082)],.099,.123,4);
  }
  box(b,walnut,0,.336,0,w-.282,.121,.121);
  box(b,oak,0,.868,0,w,.137,d);
  for(const s of side)box(b,bronze,0,.846,s*d/2,w,.035,.025);
 }
 trestle(desk,2.276,1.214);
 for(const k of side){
  const half=group(desk,k*.213,.974,.009);
  half.rotation.z=.127*k;
  box(half,wine,0,0,0,.445,.062,.622);
  box(half,ivory,0,.054,0,.421,.077,.59);
  for(let j=0;j<9;j++)box(half,0x6a483d,0,.095,-.17+j*.042,.298-.037*sin(j*3),.006,.012);
  box(half,red,-.105,.096,-.223,.105,.006,.029);
 }
 for(let i=0;i<3;i++){
  const book=group(desk,.864,.994+.108*i,-.229,.081+.252*i);
  box(book,[wine,cloth(0x447168),walnut][i],0,0,0,.386,.106,.481);
  box(book,ivory,0,0,.024,.377,.069,.442);
 }
 const [tx,ty,tz]=decor.worldToLocal(desk.localToWorld(V(-.797,.937,-.256))).toArray();
 taper(tx,ty,tz,.387);
 rod(desk,ironwork,-.724,1.019,.131,.079,.161,.044,8);
 beam(desk,ivory,[-.725,1.052,.137],[-.988,1.479,.176],.011,.036,5);
 box(decor,oak,-19.944,1.893,-24.057,.106,3.562,.127).rotation.x=-.393;
 box(decor,oak,-19.31,1.893,-24.057,.106,3.562,.127).rotation.x=-.393;
 for(let j=0;j<8;j++){
  const h=.48+j*.379;
  box(decor,oak,-19.627,h,-24.057-(h-1.893)*.414,.646,.077,.117);
 }
 solid(decor,-19.627,-24.064,.741,1.45,3.65);

 // The east refectory. Leave a full circuit around the two long benches
 // and keep both ends of the table clear for approaching the sideboard.
 const feast=group(decor,17.844,floorY,-21.664,PI/2);
 trestle(feast,4.52,1.535);
 box(feast,wine,0,.945,0,4.534,.017,.644);
 for(const s of side){
  box(feast,gilt,0,.956,s*.263,4.532,.011,.036);
  box(feast,wine,2.266*s,.722,0,.021,.474,.646);
  const bench=group(feast,0,0,s*1.214);
  solid(bench,0,0,3.911,.493,.528);
  // Face out into the aisle to leave room for the seated character's knees.
  seat(17.844+1.214*s,floorY,-21.664,s*PI/2,s<0?'feast.inner':'feast.outer','Sit on the feast bench');
  box(bench,oak,0,.455,0,3.911,.136,.493);
  for(const k of side)box(bench,walnut,1.653*k,.215,0,.138,.429,.452);
  for(let i=0;i<4;i++){
   const x=(i-1.5)*.995,z=.526*s;
   rod(feast,ivory,x,.953,z,.164,.035,.212,12);
   rod(feast,bronze,x,.976,z,.137,.014,.137,10);
   const cup=group(feast,x+.287,.936,.428*s);
   rod(cup,bronze,0,.021,0,.075,.039,.037,7);
   rod(cup,gilt,0,.091,0,.022,.121,.025,7);
   rod(cup,gilt,0,.189,0,.045,.112,.077,8);
   rod(cup,wine,0,.247,0,.064,.007,.063,8);
  }
  taper(17.844,floorY+.953,-21.664+s*1.824,.39);
  const bowl=group(feast,.641*s,.955,0);
  rod(bowl,bronze,0,.062,0,.159,.124,.244,10);
  for(let i=0;i<6;i++)ball(bowl,i%2?0xa02820:0xdeb150,.143*sin(i*TAU/6),.154,.143*cos(i*TAU/6),.08,.087,.08,rough);
  ball(bowl,0xa93427,0,.234,0,.099,.098,.099,rough);
 }
 ball(feast,0xcf8737,0,1.062,0,.247,.126,.165,rough);
 const sideboard=group(decor,17.39,floorY,-24.94);
 solid(sideboard,0,0,4.52,.724,1.545);
 box(sideboard,walnut,0,.595,0,4.419,1.19,.605);
 box(sideboard,oak,0,1.212,0,4.52,.119,.724);
 for(let i=-2;i<=2;i++){
  box(sideboard,oak,i*.852,.617,.293,.795,.931,.116);
  box(sideboard,walnut,i*.852,.617,.352,.635,.774,.049);
  ball(sideboard,bronze,i*.852+.218,.742,.408,.051,.051,.051,rough);
  if(i<0){
   for(let j=0;j<=4;j++)rod(sideboard,ivory,i*.818,1.297+.05*j,0,.159,.05,.216,12);
  }else{
   const bottle=group(sideboard,i*.593,1.27,0);
   form(bottle,i===1?0x50222b:0x2d5647,[[0,.121,.121],[.282,.12,.12],[.377,.054,.054],[.54,.05,.05]],8);
   rod(bottle,gilt,0,.501,0,.06,.035,.059,8);
  }
 }
 for(const s of side){
  box(decor,bronze,17.251+1.67*s,6.943,-25.054,.155,.145,.55);
  banner(17.251+1.67*s,6.943,-24.785,0,1.884,4.838);
 }
 pane(nave,17.251,3.174,-25.218,1.339,7.435);
 for(const s of side){
  for(const z of [-5,-10,-15,-27.9]){
   const shield=group(decor,s*12.296,2.55,z,-s*PI/2);
   for(const k of side){
    beam(shield,metal(0xced1dc),[.537*k,-.733,.047],[-.929*k,1.215,.047],.089,.018,4);
    beam(shield,bronze,[.476*k,-.642,.066],[.821*k,-1.099,.066],.061,.059,6);
    beam(shield,gilt,[.308*k,-.804,.066],[.725*k,-.479,.066],.056,.054,6);
   }
   rod(shield,oak,0,0,.114,.668,.137,.668,10).rotation.x=PI/2;
   rod(shield,wine,0,0,.192,.575,.051,.575,10).rotation.x=PI/2;
   for(let i=0;i<4;i++)box(shield,gilt,0,0,.226,.069,i%2?.472:.873,.041).rotation.z=i*PI/4;
   ball(shield,bronze,0,0,.254,.123,.123,.095,rough);
  }
 }

 pack(decor,false);
 // Anchors live on fittings. The placement frames in this batch are empty.
 for(const child of [...decor.children])if(child.isGroup)child.removeFromParent();

 const clock={value:0},fire=new T.ShaderMaterial({
  uniforms:{clock},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:`
   varying vec2 p;
   varying float phase;
   void main(){
    vec4 centre=instanceMatrix*vec4(0.,0.,0.,1.);
    vec4 pos=modelViewMatrix*centre;
    phase=centre.x*4.+centre.z;
    p=uv-.5;
    pos.xy+=position.xy*1.47;
    gl_Position=projectionMatrix*pos;
   }`,
  fragmentShader:`
   varying vec2 p;
   varying float phase;
   uniform float clock;
   void main(){
    float flicker=sin(clock*9.+phase)+.52*cos(clock*17.-phase);
    vec2 wick=p*vec2(34.,16.+1.2*flicker);
    wick.x+=.19*flicker*wick.y;
    float flame=1.-smoothstep(.48,1.,length(wick));
    float glow=pow(max(0.,1.-2.*length(p)),4.)*(.44+.04*flicker);
    gl_FragColor=vec4(vec3(1.,.34,.039)*glow+vec3(1.,.82,.38)*flame,1.);
    #include <colorspace_fragment>
   }`
 });
 const candles=new T.InstancedMesh(plane,fire,flames.length);
 flames.forEach((v,i)=>candles.setMatrixAt(i,new T.Matrix4().makeTranslation(...v)));
 candles.frustumCulled=false;fittings.add(candles);
 // Three lights cover the hall. As a visitor approaches either transept
 // the middle light follows the pools of light up to its lower chandelier.
 // Cull the entire set beyond the court, including the lights themselves.
 const lamps=[[0,4.81,-7.5,76,15],[0,5.08,-17.5,70,14],[0,3.32,-25.13,38,10]].map(([x,y,z,power,reach])=>
  add(fittings,new T.PointLight(0xffad6a,power,reach,1.73),x,y,z));
 const centre=fittings.localToWorld(V(0,3,-15)),eye=V();
 animations.push(t=>{
  const viewpoint=worldTools.viewpoint;
  fittings.visible=centre.distanceToSquared(viewpoint)<46*46;
  if(!fittings.visible)return;
  fittings.worldToLocal(eye.copy(viewpoint));
  const wing=smooth(4.5,14.4,abs(eye.x))*smooth(10,18,-eye.z);
  lamps[1].position.set((eye.x<0?-1:1)*17.16*wing,mix(5.08,3.58,wing),mix(-17.5,-21.5,wing));
  clock.value=reducedMotion.matches?0:t;
  const fade=(1-.63*climate.day)*(1+.024*sin(9*clock.value)+.018*cos(17*clock.value));
  lamps[0].intensity=76*fade;
  lamps[1].intensity=mix(70,36,wing)*fade;
  lamps[2].intensity=38*fade;
 });
}

// Rooted in a single local frame. The caller packs the static pieces after
// dressing the site. Small metal details use the same material across props.
function gothicFinial(g,x,y,z,h){
 const black=metal(0x392f2a);
 rod(g,black,x,y+.31*h,z,.044,h*.62,.039,6);
 rod(g,brass,x,y+.55*h,z,.076,.045,.076,8);
 rod(g,black,x,y+.655*h,z,.041,h*.13,.093,4);
 rod(g,black,x,y+.86*h,z,.093,h*.28,.004,4);
}
function gothicLantern(g,x,y,z){
 const p=group(g,x,y,z),black=metal(0x3c312b);
 for(const side of [-1,1]){
  rod(p,black,0,.224*side,0,.185,.054,.185,6);
  rod(p,brass,0,.196*side,0,.162,.024,.162,6);
 }
 rod(p,black,0,.3,0,.238,.14,.064,6);
 ball(p,brass,0,.395,0,.046,.069,.046,rough);
 for(let i=0;i<6;i++)rod(p,black,.139*sin(i*PI/3),0,.139*cos(i*PI/3),.015,.42,.015,4);
 const glass=lampGlass(0xffce70);
 rod(p,glass,0,0,0,.128,.39,.128,6,false);
 const size=g.scale.x;
 lampSpill(p,2.8*size*size,4*size);
 animations.push(t=>{
  const pulse=reducedMotion.matches?0:.059*sin(7*t+x)+.048*sin(13*t+z);
  glass.color.setRGB(1,.67+pulse,.28).multiplyScalar(1-.48*climate.day);
 });
 return p;
}
// Each fence bay has its own pitch and a matching narrow collision box.
// Input points use the frame of the parent. Y is the height at each foot.
function gothicFence(root,points){
 const oak=weatheredMaterial('timber',0xb6aca2),strap=metal(0x584638);
 points.forEach(([x,y,z],i)=>{
  const post=group(root,x,y,z,.097*sin(13*i));
  post.rotation.z=.06*cos(i*7);
  box(post,oak,0,.45,0,.17,1.42+.12*sin(3*i),.18);
  box(post,strap,0,.955,0,.18,.069,.19);
  if(!i)return;
  const [u,h,v]=points[i-1],len=hypot(u-x,v-z);
  const bay=group(root,(u+x)/2,(y+h)/2,(v+z)/2,atan2(z-v,u-x));
  for(const height of [.41,.84]){
   const rail=box(bay,oak,0,height,.1,hypot(len,h-y)+.13,.14,.09);
   rail.rotation.z=atan2(h-y,len);
  }
  if(i%3===2)box(bay,oak,0,.62,.2,hypot(len,h-y+.52),.088,.068).rotation.z=atan2(h-y+.52,len);
  solid(bay,0,.07,len,.17,1.03,false);
 });
}
function gothicSignpost(g,directions){
 const oak=weatheredMaterial('timber',0xc6ac89),metalwork=metal(0x44332f);
 box(g,oak,0,1.13,0,.186,2.94,.18);
 for(const h of [.11,.24,2.48,2.58])box(g,metalwork,0,h,0,.2,.068,.202);
 gothicFinial(g,0,2.6,0,.5);
 for(const [i,[label,dir]] of directions.entries()){
  const b=group(g,.17*dir,2.25-i*.415,.152,.04*dir);
  b.rotation.z=.032*dir;
  box(b,oak,0,0,0,1.85,.374,.108);
  box(b,oak,.924*dir,0,0,.256,.256,.105).rotation.z=PI/4;
  for(const h of [-.167,.167])box(b,metalwork,0,h,.06,1.85,.025,.02);
  const map=texture(512,96,(c,w,h)=>{
   c.fillStyle='#37241d';c.fillRect(0,0,w,h);
   c.font='bold 54px Georgia, serif';c.textAlign='center';c.textBaseline='middle';
   c.fillStyle='#ffe2a6';c.fillText(label.toUpperCase(),w/2,h*.536,w-40);
   c.fillStyle='#1208073b';
   for(let j=0;j<93;j++)c.fillRect(w*abs(sin(j*2.7)),(j*61)%h,18+67*cos(j),1.2);
  },false);
  const panel=new T.MeshBasicMaterial({map,color:0xe9d9c6});
  for(const k of [-1,1]){
   const face=group(b,0,0,.057*k,k<0?PI:0);
   shaped(face,plane,panel,0,0,0,1.712,.309,1,false);
   for(const side of [-1,1])ball(face,brass,.886*side,0,0,.028,.028,.016,rough);
  }
 }
 solid(g,0,0,.21,.21,2.6,false);
 pack(g);
}
// Flights are real tapered wing meshes sharing one dynamic buffer. The flock
// banks around its roost at dusk and disappears in daylight and heavy rain.
function gothicBats(root,radius){
 const count=5,p=[],idx=[];
 for(let i=0;i<count;i++)for(const side of [-1,1]){
  const n=p.length/3;
  for(let k=0;k<8;k++)p.push(0,0,0);
  for(const k of [0,1,2,0,2,7,7,2,6,6,2,4,4,2,3,6,4,5])idx.push(n+k);
 }
 const wings=geo(p,idx),v=wings.attributes.position;
 v.setUsage(T.DynamicDrawUsage);
 const bats=mesh(root,wings,new T.MeshBasicMaterial({color:0x100e19,side:T.DoubleSide}),0,0,0,false);
 bats.name='Roving bats';wings.boundingSphere=new T.Sphere(V(),radius+9);
 animations.push(t=>{
  bats.visible=climate.day<.32&&climate.rain<.83;
  if(!bats.visible)return;
  const sec=reducedMotion.matches?12:t;
  let k=0;
  for(let i=0;i<count;i++){
   const a=sec*(.238+.007*i)+i*.213-2.85,r=radius+3*cos(i*4);
   const x=r*sin(a),y=1.27*sin(a*4+i*3)+i*.54,z=r*.72*cos(a);
   const tilt=.21*sin(i+sec*1.72),beat=.48*sin(sec*(15+i*.39)+i*4.76);
   for(const side of [-1,1]){
    function vertex(u,h,d){
     const stretch=side*u,span=stretch*(1.16-.58*abs(beat));
     v.setXYZ(k++,x+d*cos(a)-span*sin(a),y+1.23*(h+beat*u+tilt*stretch),z-d*sin(a)-span*cos(a));
    }
    vertex(0,0,.18);vertex(.16,.095,.15);vertex(.47,.18,.12);vertex(.91,-.02,-.24);
    vertex(.55,.015,-.09);vertex(.48,-.008,-.25);vertex(.26,.018,-.115);vertex(0,0,-.27);
   }
  }
  v.needsUpdate=true;
 });
}

// A sealed wayside tomb. The space in front of the grille is accessible.
// The stone base extends below grade so the model can sit on uneven ground.
function gothicCrypt(root){
 const side=[-1,1],stone=weatheredMaterial('stone',0xc7c9d0),ash=weatheredMaterial('granite',0xf3ebdb);
 const shadow=weatheredMaterial('granite',0x757984),roof=weatheredMaterial('slate',0x999ba1);
 const ironwork=metal(0x30292b),trim=metal(0xae8646);
 const g=group(root);
 g.name='Sealed crypt';
 solid(root,0,0,4.36,3.98,4.87);
 box(g,stone,0,-.18,0,4.51,1.04,3.98);
 box(g,ash,0,.32,0,4.63,.19,4.1);
 box(g,stone,0,1.79,-.49,4.04,2.88,2.65);
 box(g,shadow,0,1.6,.865,2.05,2.6,.11);
 box(g,stone,0,3.03,1.32,2.14,.36,1.04);
 // Recess the amber window, tracery and ironwork behind the projecting rim.
 const amber=new T.MeshBasicMaterial({color:0xff9a32}),panes=[],faces=[];
 const lancet=(o,x,b,z,r,stem,top)=>{
  for(const s of side){
   box(o,ironwork,x+s*r,b+stem*.5,z,.052,stem,.07);
   const p=[[x+s*r,b+stem,z],[x+s*r*.82,b+stem+.44*top,z],[x,b+stem+top,z]];
   cable(o,ironwork,p,.028);
  }
  const n=panes.length/3,m=new T.Matrix4();
  o.updateWorldMatrix(true,false);g.updateWorldMatrix(true,false);
  m.copy(g.matrixWorld).invert().multiply(o.matrixWorld);
  for(const [u,h] of [[-r,0],[r,0],[r,stem],[.82*r,stem+.44*top],[0,stem+top],[-.82*r,stem+.44*top],[-r,stem]])
   panes.push(...V(x+u,b+h,z-.04).applyMatrix4(m).toArray());
  for(let i=1;i<6;i++)faces.push(n,n+i,n+i+1);
 };
 for(let i=-1;i<=1;i++)lancet(g,.485*i,.94,1.026,.218,1.1-.27*abs(i),.5);
 const rise=1.98,run=2.31,len=hypot(rise,run);
 for(const s of side){
  box(g,stone,1.45*s,1.82,1.26,1.16,2.89,1.08);
  // Three narrower lancets in each return wall, divided by stone mullions.
  const window=group(g,2.053*s,0,0,s*PI/2);
  box(window,ash,0,1.055,0,1.83,.148,.326);
  for(const i of [-1,0,1]){
   const w=.519*i,h=i===0?1.18:.86;
   lancet(window,w,1.117,.076,.209,h,.478);
   box(window,ironwork,w,1.55,.073,.437,.04,.055);
   box(window,ironwork,w,1.117+h/2,.081,.033,h,.05);
   for(const k of side)beam(window,ash,[w+.244*k,1.142+h,.061],[w,1.674+h,.061],.055,.052,6);
  }
  for(const i of [-1.5,-.5,.5,1.5])box(window,ash,.52*i,1.533,.09,.079,.976,.14);
  // Fill the spandrels above the opening all the way to the eaves.
  surface(g,stone,10,1,(t,h)=>{
   const x=.898*t;
   return [s*x,mix(1.81+1.395*sqrt(max(0,1-x/.898)),3.24,h),1.812];
  },true,(t,h)=>[.31*t,h*.26]);
  const pediment=group(g,0,3.23,s*1.801,s<0?PI:0);
  mesh(pediment,geo([-run,0,0,run,0,0,0,rise,0],[0,1,2],[0,0,1.54,0,.77,.66]),stone);
  box(g,roof,s*run/2,3.23+rise/2,0,len+.083,.17,4.23).rotation.z=-s*Math.atan2(rise,run);
  box(g,ash,s*2.15,3.215,0,.39,.2,4.29);
  for(const k of side){
   box(g,ash,s*run/2,3.23+rise/2,k*2.1,len+.24,.23,.17).rotation.z=-s*Math.atan2(rise,run);
   const wing=group(g,s*2,0,k*1.72);
   for(const [m,y,w,h] of [[stone,1.64,.52,3.23],[shadow,.4,.66,.48],[ash,.72,.61,.18],
     [ash,2.89,.61,.13],[ash,3.23,.74,.19],[shadow,3.45,.45,.29],[ash,3.62,.54,.11]])
    box(wing,m,0,y,0,w,h,w);
   rod(wing,ash,0,4,0,.353,.74,.03,4).rotation.y=PI/4;
   ball(wing,trim,0,4.405,0,.065,.09,.065,rough);
  }
  // Twin archivolts curve to a point over the iron grille.
  for(const [rad,z,r,m] of [[.85,1.84,.104,shadow],[1.04,1.97,.112,ash],[1.2,1.914,.051,ash]]){
   const x=s*rad;
   rod(g,m,x,1.135,z,r,1.57,r,8);
   for(const y of [.57,1.85])rod(g,m,x,y,z,r*1.5,.18,r*1.5,8);
   cable(g,m,[[x,1.89,z],[.88*x,2.37,z],[.52*x,2.81,z],[0,3.26+rad-.85,z]],r,8);
  }
  for(let i=0;i<5;i++){
   const x=s*(.084+i*.166),h=2.65-.135*i-.022*i*i;
   box(g,ironwork,x,.39+h/2,1.719,.041,h,.06);
   if(i%2===0)gothicFinial(g,x,1.83,1.719,.424);
  }
  for(const h of [.72,1.65])hoop(g,ironwork,s*.415,h+.183,1.727,.171,.024);
  box(g,ash,s*1.564,1.5,1.993,.304,.15,.44);
  gothicLantern(g,s*1.562,1.843,2.04);
 }
 box(g,shadow,0,5.225,0,.21,.21,4.48);
 for(const y of [.502,.738,1.588,1.952])box(g,ironwork,0,y,1.76,1.796,.071,.074);
 for(const k of [-1,1])box(g,trim,0,1.41,1.805,1.82,.044,.035).rotation.z=k*.33;
 box(g,trim,0,1.39,1.85,.236,.253,.099).rotation.z=PI/4;
 rod(g,ironwork,0,1.377,1.906,.052,.025,.052,7).rotation.x=PI/2;
 // The compass motif is echoed in the grave markers and the player's cloak.
 const dial=group(g,0,4.045,1.86);
 rod(dial,shadow,0,0,0,.51,.1,.51,16).rotation.x=PI/2;
 hoop(dial,ash,0,0,.068,.482,.065);
 for(let i=0;i<8;i++){
  const spoke=group(dial,0,0,.08);spoke.rotation.z=PI*i/4;
  rod(spoke,trim,0,.178,0,.087,i%2?.207:.402,.004,4);
 }
 ball(dial,brass,0,0,.111,.117,.117,.076,rough);
 box(g,ash,0,5.61,1.97,.16,1.1,.19);
 box(g,ash,0,5.784,1.97,.67,.154,.19);
 hoop(g,trim,0,5.784,2,.242,.029);
 pack(g);
 mesh(g,geo(panes,faces),amber,0,0,0,false);
 const halo=glow(root,0,1.63,1.8,0xff842a,2.24,.23);
 emberLight(root,0,1.76,2.46,7,5.8);
 animations.push(t=>{
  const intensity=(1-.81*climate.day)*(reducedMotion.matches?1:.94+.06*sin(t*4));
  amber.color.setRGB(1,.373,.072).multiplyScalar(intensity);
  halo.material.opacity=.22*intensity;
 });
}
function gothicMarker(g,i){
 const ash=weatheredMaterial('granite',i%2?0xccc6bc:0xe9e5d6);
 const relief=weatheredMaterial('granite',0x696b65);
 solid(g,0,0,.78,.37,1.11,false);
 const slab=group(g);
 slab.rotation.z=.13*sin(i*3.47);
 box(slab,ash,0,.048,0,.79,.386,.421);
 if(i%3===0){
  box(slab,ash,0,.872,0,.189,1.444,.213);
  box(slab,ash,0,1.182,0,.912,.18,.213);
  hoop(slab,ash,0,1.182,0,.309,.051);
 }else{
  box(slab,ash,0,.642,0,.634,.994,.19);
  if(i%3===1)rod(slab,ash,0,1.123,0,.317,.186,.317,18).rotation.x=PI/2;
  else for(const s of [-1,1])box(slab,ash,s*.156,1.189,0,.447,.174,.256).rotation.z=-.52*s;
  box(slab,relief,0,.887,.111,.052,.369,.04);
  box(slab,relief,0,.944,.111,.259,.055,.04);
  for(let k=0;k<3;k++)box(slab,relief,0,.61-.076*k,.101,.415-.064*k,.018,.018);
 }
 for(let k=0;k<5;k++)ball(slab,[0x485525,'leaves'],.272*cos(k+i),.108+.09*cos(i+k*.4),.15+.03*sin(k),.129,.134,.122,rough,false);
}
// A stepped footing lets the railing follow a slope without floating.
function gothicRailing(root,start,end){
 const [x,y,z]=start,[u,h,v]=end,w=hypot(u-x,v-z);
 const line=group(root,(x+u)/2,(y+h)/2,(z+v)/2,atan2(z-v,u-x));
 const stone=weatheredMaterial('stone',0xa8aaa3),ironwork=metal(0x423e37);
 solid(line,0,0,w,.36,1.16,false);
 const n=Math.ceil(w/2.5);
 for(let i=0;i<n;i++){
  const t=(i+.5)/n,a=group(line,w*(t-.5),(h-y)*(t-.5),0);
  const base=.76+abs(h-y)/n;
  box(a,stone,0,.26-base/2,0,w/n,base,.38);
  box(a,weatheredMaterial('granite'),0,.304,0,w/n+.02,.11,.44);
  for(const k of [.48,.87])box(a,ironwork,0,k,0,w/n,.053,.048);
  // Each spear is one continuous four-sided section, with a forged collar.
  const m=Math.ceil(w/n/.277);
  for(let j=0;j<m;j++){
   const spike=form(a,ironwork,[[.35,.032,.032],[.887,.032,.032],[.958,.078,.078],[1.16,.002,.002]],4);
   spike.position.x=((j+.5)/m-.5)*w/n;
  }
 }
}

// Original painted panels for the coaching inn. The lead, individual amber
// diamonds and blackened edges are baked once and shared by every casement.
function innGlazing(){
 if(!assets3.innGlass)assets3.innGlass=texture(256,320,(c,w,h)=>{
  const die=worldRandom('innGlass');
  const g=c.createRadialGradient(117,202,10,128,172,212);
  for(const [t,col] of [[0,'#ffecab'],[.46,'#ffba51'],[.79,'#dc6224'],[1,'#481920']])g.addColorStop(t,col);
  c.fillStyle=g;c.fillRect(0,0,w,h);
  c.strokeStyle='#321210a6';c.lineWidth=2.2;
  for(let j=0;j<=10;j++)for(let i=-1;i<=5;i++){
   const x=(i+.5*(j%2))*52,y=j*32;
   c.beginPath();c.moveTo(x,y-32);c.lineTo(x+26,y);c.lineTo(x,y+32);c.lineTo(x-26,y);c.closePath();
   c.fillStyle=die()<.5?'#ffeb9f30':'#99330526';c.fill();c.stroke();
  }
  for(let i=0;i<5800;i++){
   c.fillStyle=i%2?'#61160038':'#fff4ad66';c.fillRect(die(0,w),die(0,h),die(1,4),die(1,6));
  }
  const shade=c.createLinearGradient(0,0,0,h);
  for(const [t,col] of [[0,'#220e10de'],[.14,'#2d12091a'],[.7,'#2d120900'],[1,'#29100dbb']])shade.addColorStop(t,col);
  c.fillStyle=shade;c.fillRect(0,0,w,h);
 },false);
 return new T.MeshLambertMaterial({map:assets3.innGlass});
}

// A gilt, foaming tankard on an iron-bound shield, visible from both roads.
function innSign(g,wood,ironwork){
 if(!assets3.innAle)assets3.innAle=texture(320,384,(c,w,h)=>{
  const ground=c.createRadialGradient(139,174,8,152,188,182);
  ground.addColorStop(0,'#69351d');ground.addColorStop(1,'#170f11');
  c.fillStyle=ground;c.fillRect(0,0,w,h);
  for(let x=0;x<w;x+=40){c.fillStyle='#160c0873';c.fillRect(x,0,2,h)}
  function paint(d,fill,stroke,width=4){
   const p=new Path2D(d);
   if(fill){c.fillStyle=fill;c.fill(p)}
   if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke(p)}
  }
  const light='#ffeaad',edge='#7c3919',gilt='#ebae54';
  paint('M19 18H301V302L160 361L19 302Z',null,'#b67539',5);
  paint('M29 27H291V293L161 350L29 293Z',null,'#8e4d28',2);
  paint('M195 131C295 97 282 215 198 220',null,gilt,20);
  paint('M196 128C293 91 276 210 198 217',null,light,4);
  const ale=c.createLinearGradient(79,0,211,0);
  for(const [t,col] of [[0,edge],[.28,'#ffdf75'],[.6,'#ffae22'],[.91,'#b44b12'],[1,'#ffee99']])ale.addColorStop(t,col);
  paint('M95 102H195L210 264H84Z',ale,gilt,8);
  for(let x=106;x<=190;x+=21)paint('M'+x+' 127v111',null,'#91390c88',4);
  for(const y of [125,241]){c.fillStyle=edge;c.fillRect(84,y,122,10);c.fillStyle=light;c.fillRect(82,y,126,5)}
  paint('M71 267L83 253H209L220 267V274H71ZM82 104H209V117H82Z',gilt,light);
  paint('M81 105C63 88 78 71 92 75Q98 48 124 63Q151 33 170 65Q199 53 198 82Q226 82 206 106L131 106V141Q119 162 115 142V108Z','#fff2c2','#ffc66a',5);
  paint('M145 145L153 177L178 189L153 198L145 226L136 198L112 190L136 177Z','#fff1ad',edge,3);
  for(const [x,y] of [[59,139],[251,77],[257,253],[160,311],[124,311],[196,311]]){
   c.save();c.translate(x,y);paint('M0 -16L4 -4L14 0L4 4L0 16L-4 4L-14 0L-4 -4Z',gilt);c.restore();
  }
 },false);
 const signMap=new T.MeshLambertMaterial({map:assets3.innAle});
 const outline=[[-.73,.86],[-.73,-.52],[0,-.84],[.73,-.52],[.73,.86]];
 const xy=outline.flatMap(([x,y])=>[x,y,0]),uv=outline.flatMap(([x,y])=>[.5+x/1.46,.5+y/1.72]);
 mesh(g,geo(xy,[0,1,2,0,2,3,0,3,4],uv),signMap,0,0,0,false);
 for(let i=0;i<outline.length;i++){
  const a=outline[i],b=outline[(i+1)%outline.length];
  beam(g,wood,[...a,0],[...b,0],.115,.18,4);
  beam(g,ironwork,[...a,.09],[...b,.09],.042,.042,4);
  ball(g,brass,...a,.12,.04,.04,.034,rough);
 }
 for(const s of [-1,1]){
  const x=s*.48;
  hoop(g,ironwork,x,.955,0,.076,.022);
  rod(g,ironwork,x,1.085,0,.035,.23,.035,6);
 }
 // Forged scrolled stays around the projecting iron arm.
 box(g,ironwork,.42,1.21,0,2.95,.104,.123);
 cable(g,ironwork,[[-1.11,1.31,0],[-.97,1.22,0],[-.84,1.36,0],[-.97,1.5,0],[-1.05,1.38,0]],.045);
 cable(g,ironwork,[[-.58,1.23,0],[.13,1.57,0],[.76,1.87,0],[1.25,1.92,0],[1.53,1.55,0],[1.28,1.27,0],[.97,1.52,0],[1.18,1.7,0],[1.29,1.55,0]],.062);
 cable(g,ironwork,[[.25,1.62,0],[.6,1.45,0],[.55,1.28,0],[.39,1.39,0]],.044);
 cable(g,ironwork,[[.89,1.2,0],[1.2,.98,0],[1.66,.47,0]],.062);
 for(const y of [.48,1.23,1.85])box(g,ironwork,1.69,y,0,.22,.21,.33);
}

// Fixed 10 × 8 metre shell. +Z is the entrance. The two flights of roof
// meet at the same ridge height, and the walkable upper floor uses fitStoreys.
function gothicInn(root,shell,loft){
 shell.roof='slate';
 const frame=group(root),sides=[-1,1],A=5,B=4;
 const stone=weatheredMaterial('stone',0xd9d3ca),granite=weatheredMaterial('granite',0xada599);
 const oak=weatheredMaterial('timber',0xb7a69d),trim=weatheredMaterial('timber',0xf3dbba);
 const plaster=weatheredMaterial('plaster',0xbfb1a5),boards=weatheredMaterial('floor',0xc7b19c);
 const slate=weatheredMaterial('slate'),ironwork=metal(0x30292b),glass=innGlazing();
 function brace(g,x,y,x2,y2,z,w=.15){beam(g,oak,[x,y,z],[x2,y2,z],w,w,4)}
 function wall(x,z,w,d){
  box(frame,stone,x,1.66,z,w,3.54,d);
  box(frame,stone,x,.24,z,w+.14,.51,d+.14);
  solid(root,x,z,w,d,6.42);
 }
 box(frame,boards,0,-.045,0,2*A,.19,2*B);
 for(let i=-2;i<=2;i++)box(frame,granite,i*.585,-.035,B+.75,.576,.16,1.8);
 for(const k of sides){
  wall(k*3.1,B,3.8,.32);
  wall(k*A,0,.32,2*B);
  box(frame,oak,k*1.25,1.5,B,.19,3,.54);
 }
 wall(0,-B,2*A,.32);
 box(frame,stone,0,3.18,B,2.4,.58,.32);
 box(frame,trim,0,2.96,B,2.68,.16,.52);
 frame.updateWorldMatrix(true,false);
 fitStoreys(frame,shell,1,(g,m,...dims)=>box(g,boards,...dims),'inn',true,loft);
 for(let i=-1;i<=1;i++)box(frame,oak,i*2.7,3.28,0,.24,.31,7.88);

 function casement(g,x,y,z,w=1.09,h=1.48,n=2){
  const bay=group(g,x,y,z);
  box(bay,oak,0,0,0,w+.18,h+.2,.107);
  shaped(bay,plane,glass,0,0,.065,w,h,1,false);
  for(let i=1;i<n;i++)box(bay,oak,w*(i/n-.5),0,.097,.077,h,.105);
  for(const k of sides){
   box(bay,trim,k*(w+.07)/2,0,.086,.113,h+.15,.175);
   box(bay,oak,0,k*(h+.13)/2,.092,w+.43,.152,k<0?.36:.28);
   box(bay,trim,0,k*(h+.31)/2,.128,w+.3,.051,.23);
   box(bay,trim,0,k*h*.168,.089,w,.053,.092);
  }
  return bay;
 }
 function shutter(g,x,y,z,s){
  const p=group(g,x,y,z,s*.27);
  for(let j=-1;j<=1;j++)box(p,j?oak:trim,j*.173,0,0,.17,1.43,.068);
  for(const k of sides){
   box(p,ironwork,0,k*.46,.05,.54,.093,.05);
   ball(p,brass,.135*s,k*.46,.086,.024,.024,.016,rough);
  }
 }
 for(const k of sides){
  const end=group(frame,0,0,k*B,k<0?PI:0),jet=k>0?.4:.14;
  const front=group(end,0,0,jet);
  box(front,plaster,0,4.99,0,10.43,2.95,.25);
  box(front,oak,0,3.56,-.11,10.68,.32,.82);
  box(front,oak,0,6.39,.06,10.64,.27,.39);
  for(let j=-4;j<=4;j++)box(front,oak,j*1.23,3.33,-.08,.22,.21,.9);
  for(const s of sides){
   for(const u of [1.32,2.41,4.26,5.13])box(front,oak,s*u,4.97,.13,.185,2.81,.22);
   brace(front,s*1.31,3.68,s*2.4,6.32,.14,.19);
   brace(front,s*4.25,6.32,s*5.13,3.68,.14,.2);
   brace(front,s*1.32,5.65,s*2.1,5.65,.147,.12);
   box(front,oak,s*3.26,4.24,.103,1.88,.17,.22);
   casement(front,s*3.34,5.17,.145,1.14,1.45);
   if(k>0||s<0){
    casement(end,s*3.14,1.77,.17,1.49,1.46,3);
    casement(group(end,s*3.14,1.77,-.17,PI),0,0,0,1.49,1.46,3);
    for(const dir of sides)shutter(end,s*3.14+dir*1.13,1.77,.328,dir);
   }
   if(k>0)glow(front,s*3.34,5.07,.35,0xff842a,2.83,.24);
   for(let i=0;i<7;i++)
    box(end,granite,s*4.91,.242+i*.467,-.06,i%2?.61:.56,.441,i%2?.64:.7);
  }
  casement(front,0,5.17,.146,1.68,1.46,3);
  casement(group(front,0,5.17,-.14,PI),0,0,0,1.68,1.46,3);
  const flank=group(frame,k*5.11,0,.13,k*PI/2);
  box(flank,plaster,0,4.99,0,8.48,2.95,.24);
  for(const h of [3.58,6.39])box(flank,oak,0,h,.04,8.97,.25,.4);
  for(let i=-2;i<=2;i++)box(flank,oak,i*2.11,4.98,.12,.19,2.78,.19);
  for(const s of sides){
   casement(flank,s*2.32,1.83,.064);
   casement(flank,s*1.04,5.03,.14);
   casement(group(flank,s*1.04,5.03,-.14,PI),0,0,0);
   brace(flank,s*2.11,3.68,s*4.21,6.32,.13);
   if(k<0)casement(group(flank,s*2.32,1.83,-.28,PI),0,0,0);
  }
 }

 // One narrow strip per course, with a projecting lip. Follow the ten
 // staggered courses in the shared slate map from the ridge to the drip edge.
 function pitch(g,x,y,z,yaw,width,run,rise){
  const slope=group(g,x,y,z,yaw),length=hypot(run,rise),rows=round(length/.32);
  // Rotate around the *local* X after yaw, including on the far side.
  slope.rotateX(Math.atan(rise/run));
  box(slope,oak,0,-.045,0,width,.19,length+.03);
  const pos=[],idx=[],uv=[];
  for(let i=0;i<rows;i++){
   const a=length*(i/rows-.5),b=a+length/rows;
   const v=1-i/10,n=pos.length/3;
   // Separate edges keep the tile tops and lips flat-shaded.
   for(const [d,h,t] of [[a,.061,v],[b,.109,v-.097],[b,.109,v-.097],[b,.05,v-.1]]){
    pos.push(-width/2,h,d,width/2,h,d);uv.push(0,t,width/3,t);
   }
   for(const k of [n,n+4])idx.push(k,k+2,k+1,k+1,k+2,k+3);
  }
  mesh(slope,geo(pos,idx,uv),slate);
  box(slope,trim,0,-.05,length/2-.083,width+.11,.207,.19);
  for(const s of sides)box(slope,oak,s*width/2,-.028,0,.15,.23,length+.16);
 }
 function roof(g,width,run,rise){
  for(const k of sides)pitch(g,0,rise/2,k*run/2,k<0?PI:0,width,run,rise);
  box(g,oak,0,rise+.048,0,width+.21,.16,.41);
  rod(g,ironwork,0,rise+.131,0,.153,width+.26,.153,8).rotation.z=PI/2;
  const bands=max(1,floor(width/.69));
  for(let j=0;j<=bands;j++)
   rod(g,ironwork,mix(-width/2,width/2,j/bands),rise+.13,0,.174,.059,.174,8).rotation.z=PI/2;
 }
 function gable(face,run,rise){
  mesh(face,geo([-run,0,0,run,0,0,0,rise,0],[0,1,2],[0,0,run*2/3,0,run/3,rise/3]),plaster);
  box(face,trim,0,.034,.04,run*2-.34,.205,.21);
  box(face,oak,0,rise/2-.078,.045,.22,rise-.156,.22);
  for(const k of sides){
   brace(face,0,rise-.18,k*run,-.18,.08,.193);
   box(face,oak,k*run*.36,rise*.32-.055,.065,.16,rise*.64-.11,.21);
   brace(face,k*run*.36,.08,k*run*.673,rise*.317,.053);
  }
 }
 const eave=6.38,rise=4.2;
 roof(group(frame,0,eave,.13),11.74,5.08,rise);
 for(const k of sides)gable(group(frame,5.17*k,eave,.13,k*PI/2),5.08,rise);
 roof(group(frame,0,eave,2.85,PI/2),5.44,3.06,rise);
 const peak=group(frame,0,eave,4.92);
 box(peak,oak,0,-.016,-.24,6.12,.29,.62);
 gable(peak,3.06,rise);
 // Paired lights and a wheel window over the entry bay.
 for(const s of sides){
  casement(peak,s*.453,.96,.175,.687,1.3,1);
  brace(peak,0,3.18,s*1.07,2.04,.132,.138);
  brace(peak,0,rise-.05,s*3.1,-.204,.675,.209);
  brace(peak,0,rise-.18,s*2.83,-.17,.71,.084);
  beam(peak,oak,[s*2.08,-.612,-.337],[s*2.08,-.038,.262],.164,.164,4);
 }
 const eye=group(peak,0,2.16,.26);
 mesh(eye,new T.CircleGeometry(.506,24),glass,0,0,0,false);
 hoop(eye,trim,0,0,.04,.5,.097);
 hoop(eye,brass,0,0,.062,.409,.022);
 for(let i=0;i<4;i++)box(eye,oak,0,0,.063,.055,.9,.074).rotation.z=i*PI/4;
 glow(peak,0,1.51,.4,0xff842a,3.92,.25);
 rod(peak,ironwork,0,rise+.35,.65,.097,1.32,.006,8);
 ball(peak,brass,0,rise+.41,.65,.107,.166,.107,rough);
 for(const s of sides){
  const dormer=group(frame,s*3.56,7.08,4.51);
  box(dormer,oak,0,.66,-.814,1.134,1.36,1.63);
  gable(group(dormer,0,1.274,.01),.768,1.005);
  roof(group(dormer,0,1.274,-1.581,PI/2),3.7,.735,1.005);
  casement(dormer,0,.655,.052,.706,.942,2);
 }
 const stack=group(frame,2.84,0,.65);
 box(stack,stone,0,10.17,0,1.04,3.52,.849);
 for(const h of [11.39,11.89])box(stack,granite,0,h,0,1.26,.196,1.04);
 for(const k of sides){
  rod(stack,0x552f28,.271*k,12.16,0,.199,.41,.186,8);
  rod(stack,ironwork,.271*k,12.38,0,.207,.11,.214,8);
 }
 chimneyTrail(world,root,2.84,12.43,.65);

 // The overhanging slate porch has two posts, leaving the lane and doorway
 // completely clear. Short knee braces carry its cantilevered outer ends.
 pitch(frame,0,3.707,5.044,0,10.7,1.927,.883);
 box(frame,oak,0,3.068,5.582,10.54,.271,.313);
 for(let j=-10;j<=10;j++){
  const p=j*.51;
  beam(frame,trim,[p,3.66,4.39],[p,3.026,5.92],.127,.142,4);
 }
 for(const s of sides){
  const x=s*1.961;
  box(frame,oak,x,1.719,5.58,.296,2.88,.313);
  solid(root,x,5.58,.456,.46,3,false);
  box(frame,granite,x,.3,5.58,.481,.686,.47);
  for(const y of [.116,.619,2.853])box(frame,trim,x,y,5.58,.499,.146,.5);
  for(const y of [.784,2.314,2.702])box(frame,ironwork,x,y,5.58,.329,.096,.337);
  for(const d of sides)brace(frame,x,2.24,x+.858*d,3.044,5.58,.189);
  beam(frame,oak,[x,2.27,5.58],[x,3.34,4.38],.168,.168,4);
  beam(frame,oak,[s*4.88,2.195,4.27],[s*4.88,3.08,5.581],.22,.22,4);
  box(frame,oak,s*4.88,2.638,4.274,.256,1.482,.24);
  for(let j=0;j<6;j++)box(frame,granite,s*1.406,.225+j*.44,4.19,.347,.425,.317);
  const lampX=s*1.327;
  rod(frame,ironwork,lampX,2.823,5.51,.023,.339,.023,6);
  lamp(frame,lampX,2.231,5.51,1.52,false);
  emberLight(root,lampX,2.17,5.727,15.77,8.5);
 }
 // Taper the arch stones to the actual curve of the doorway.
 for(let i=-5;i<=5;i++){
  const pos=[],uv=[];
  for(const z of [4.062,4.354])for(const a of [(i-.479)*PI/11,(i+.479)*PI/11]){
   for(const r of [0,1]){
    const x=(1.234+r*.345)*sin(a),y=2.615+(.41+r*(i?.327:.41))*cos(a);
    pos.push(x,y,z);uv.push(x/3,y/3);
   }
  }
  mesh(frame,geo(pos,[4,6,5,5,6,7,0,2,4,4,2,6,1,5,3,3,5,7,0,4,1,1,4,5,2,3,6,6,3,7],uv),granite);
 }
 box(frame,oak,-5.052,5.19,4.624,.264,2.371,.341);
 innSign(group(frame,-6.69,4.197,4.774,.078),oak,ironwork);

 barrel(frame,2.426,4.706,1.067);
 barrel(frame,4.428,4.707,1.222);
 barrel(frame,3.74,5.118,.816);
 crate(frame,2.957,4.562,.464,-.176);
 barrel(frame,-2.636,4.643,.98);
 // Keep the passage under the porch open between the casks.
 for(const [x,z,r] of [[2.426,4.706,.38],[4.428,4.707,.447],[3.74,5.118,.301],[-2.636,4.643,.36]])
  solid(root,x,z,r*2,r*2,1.08,false);
 // A spare cartwheel leans on the right-hand water butt.
 const wheel=group(frame,4.654,.577,5.423,-.29);
 wheel.rotation.x=-.316;
 hoop(wheel,trim,0,0,0,.571,.06);
 hoop(wheel,ironwork,0,0,0,.618,.024);
 for(let j=0;j<6;j++)box(wheel,oak,0,0,0,.053,1.141,.053).rotation.z=j*PI/6;
 rod(wheel,oak,0,0,0,.129,.229,.129,10).rotation.x=PI/2;

 // The fireplace, plate rack and trestle table share a clear centre aisle.
 const hearth=group(frame,-2.36,0,-3.51);
 solid(hearth,0,0,1.98,.97,2.4);
 box(hearth,stone,0,2.34,0,1.8,2.3,.51);
 box(hearth,0x211417,0,.68,0,1.684,1.346,.32);
 box(hearth,granite,0,.1,.326,2.087,.173,1.173);
 for(const k of sides){
  for(let j=0;j<4;j++)box(hearth,granite,k*.803,.196+j*.325,.151,.354,.31,.681);
  box(hearth,oak,k*.813,1.066,.458,.171,.46,.217);
  box(hearth,trim,0,.289,.381,1.136,.139,.161).rotation.z=k*.116;
  rod(hearth,ironwork,k*.495,.347,.614,.037,.414,.047,6);
  ball(hearth,brass,k*.495,.606,.614,.064,.091,.064,rough);
 }
 for(let i=0;i<2;i++)box(hearth,ironwork,0,.239+.167*i,.6,1.227,.047,.044);
 box(hearth,granite,0,1.204,.185,1.521,.218,.647);
 box(hearth,oak,0,1.373,.144,2.074,.211,.889);
 box(hearth,trim,0,1.476,.171,2.161,.089,.924);
 candle(hearth,-.718,1.52,.392);
 candle(hearth,.713,1.52,.392);
 const fire=group(hearth,0,.265,.321);
 const hot=new T.MeshBasicMaterial({color:0xffe6a1}),warm=new T.MeshBasicMaterial({color:0xfa6813});
 // Gather the tongues into two animated meshes, separate from the masonry.
 for(const m of [warm,hot]){
  const pos=[],idx=[],r=m===hot?.071:.117;
  for(let i=-3;i<=3;i++){
   const h=(.533+.141*sin(i*2.39)+.081*cos(i*7))*(m===hot?.62:1);
   const x=.14*i,z=m===hot?.159:0;
   for(let j=0;j<6;j++){
    const a=TAU*j/6,b=TAU*(j+1)/6,n=pos.length/3,lean=.061*sin(i*4);
    pos.push(x+r*cos(a),0,z+r*sin(a),x+r*cos(b),0,z+r*sin(b),
     x+lean+.61*r*cos(b),h*.52,z+.69*r*sin(b),x+lean+.61*r*cos(a),h*.52,z+.69*r*sin(a),x-lean,h,z);
    idx.push(n,n+1,n+2,n,n+2,n+3,n+3,n+2,n+4);
   }
  }
  mesh(fire,geo(pos,idx),m,0,0,0,false);
 }
 const halo=glow(hearth,0,.578,.624,0xff782b,2.41,.551);
 emberLight(hearth,0,1.18,1.16,7.88,6);
 animations.push(t=>{
  const flicker=reducedMotion.matches?0:.14*sin(t*9)+.113*cos(t*15);
  fire.scale.y=.94+flicker;halo.material.opacity=.537+flicker*.48;
 });

 const rack=group(frame,.299,0,-3.66);
 for(const s of sides){
  box(rack,oak,s*1.288,2.319,0,.103,1.358,.294);
  brace(rack,1.288*s,1.51,.928*s,1.914,.049,.107);
 }
 for(const y of [1.894,2.467,3.015])box(rack,trim,0,y,0,2.838,.096,.404);
 for(let i=-4;i<=4;i++){
  const h=.172+.067*sin(i*1.731);
  const bottle=group(rack,i*.251,1.943,.024);
  form(bottle,[0x234936,0x64332b,0x37423b][(i+4)%3],
   [[0,.078,.078],[h,.079,.079],[h+.087,.037,.039],[h+.19,.037,.037]],8);
  rod(bottle,brass,0,h+.183,0,.049,.036,.049,8);
  const cup=group(rack,i<0?i*.27-.043:i*.236+.068,2.516,.044);
  if(i<0){
   rod(cup,0xa45a37,0,.122,0,.092,.244,.092,8);
   hoop(cup,brass,.088,.119,0,.048,.013,1.3);
   for(const y of [.034,.227])rod(cup,brass,0,y,0,.1,.025,.1,8);
  }else if(i%2===0){
   rod(cup,0xb7af8e,0,.216,0,.211,.034,.211,14).rotation.x=PI*.544;
   hoop(cup,0x416357,0,.216,.018,.137,.011).rotation.x=.138;
  }
 }
 const shield=group(hearth,0,2.369,.291);
 rod(shield,oak,0,0,0,.48,.071,.48,10).rotation.x=PI/2;
 hoop(shield,brass,0,0,.049,.443,.026);
 for(let i=0;i<4;i++)box(shield,brass,0,0,.058,.044,i%2?.485:.727,.045).rotation.z=i*PI/4;
 ball(shield,brass,0,0,.079,.104,.104,.071,rough);
 for(const x of [-4.689,-1.318,1.866]){
  box(frame,oak,x,1.791,-3.76,.188,3.227,.24);
  beam(frame,oak,[x,2.481,-3.741],[x,3.314,-2.776],.179,.179,4);
 }
 box(frame,oak,0,3.249,-3.674,9.816,.219,.248);
 box(frame,oak,-.842,3.281,-2.784,7.997,.222,.227);
 box(frame,cloth(0x69232b),-.88,.064,.94,2.11,.025,4.78);
 for(const k of sides){
  box(frame,cloth(0xc5934a),-.88+k*.94,.08,.94,.055,.009,4.6);
  for(let i=0;i<13;i++)box(frame,cloth(0xcf9651),-.88+k*.82,.08,-1.132+i*.346,.089,.009,.089).rotation.y=PI/4;
 }
 pack(frame);
 // Emissive maps retain the painted leadwork and gilding after batching.
 for(const o of frame.children){
  const m=o.material;
  if(!m||m.map!==assets3.innGlass&&m.map!==assets3.innAle)continue;
  m.emissiveMap=m.map;
  m.emissive.setHex(0xffefd7);
  const strength=m.map===assets3.innAle?1.38:1.13;
  animations.push(()=>m.emissiveIntensity=strength*(1-.87*climate.day));
 }
}

// A double bed with its own local frame. +Z points towards the footboard.
// The bed stays attached after the rigid furniture is batched for rendering.
function gothicBedroom(parent,w,d,y,kind,rich,top,obstacle){
 const room=group(parent,0,y,0),x=-2.56,z=-1.52;
 const bed=group(room,x,0,z),sides=[-1,1];
 bed.name='Amethyst double bed';
 const walnut=weatheredMaterial('timber',0x886363),oak=weatheredMaterial('timber',0xc99a89);
 const gilt=metal(0xe4b461),bronze=metal(0x986039),ironwork=metal(0x362b36);
 const velvet=cloth(0x662687),satin=cloth(0xb46ede),silk=cloth(0xffe6d3),plum=cloth(0x431452);
 // Carry the exposed wooden framing through from the outside wall.
 for(const s of sides){
  box(room,walnut,3.015*s,2.609,0,.316,.193,d*2);
  for(const a of [-2.18,0,2.18])box(room,oak,s*(w-.016),1.348,a+.13,.179,2.68,.17);
  for(const h of [.171,2.52])box(room,walnut,s*(w-.059),h,0,.2,.207,2*d);
 }
 for(const a of [-2.88,-.705,1.7])box(room,walnut,0,2.633,a,w*2,.141,.201);
 obstacle(x,z,2.29,2.72,1.02);
 obstacle(x,z-1.28,2.43,.26,2.52);
 // Embroider a damask repeat directly into the woven quilt.
 const id='amethyst-quilt';
 if(!assets3[id])assets3[id]=texture(512,512,(c,W,H)=>{
  const die=worldRandom('amethyst');
  c.fillStyle='#752799';c.fillRect(0,0,W,H);
  for(let i=0;i<512;i++){
   c.fillStyle=i%2?'#ffffff0d':'#23032c10';c.fillRect(0,i,W,1);c.fillRect(i,0,1,H);
  }
  for(let i=0;i<18000;i++){
   c.fillStyle=i%2?'#f4cbff1c':'#10001e29';c.fillRect(die(0,W),die(0,H),2,1);
  }
  for(let j=0;j<=4;j++)for(let i=-1;i<=4;i++){
   const u=128*i+64*(j%2),v=128*j;
   c.save();c.translate(u,v);
   c.strokeStyle='#c37bde83';c.lineWidth=1.6;
   c.beginPath();c.moveTo(0,-63);c.bezierCurveTo(13,-26,45,-28,57,0);
   c.bezierCurveTo(45,28,13,26,0,63);c.bezierCurveTo(-13,26,-45,28,-57,0);
   c.bezierCurveTo(-45,-28,-13,-26,0,-63);c.stroke();
   for(let k=0;k<4;k++){
    c.rotate(PI/2);c.fillStyle=k%2?'#ae64c4':'#c488df';
    c.beginPath();c.moveTo(0,4);c.quadraticCurveTo(-12,14,0,32);c.quadraticCurveTo(12,14,0,4);c.fill();
   }
   c.fillStyle='#f3cb79';c.beginPath();c.arc(0,0,4.1,0,TAU);c.fill();c.restore();
  }
 });
 // Paired posts and carved rails, with a low footboard to keep the view open.
 box(bed,walnut,0,.26,0,2.14,.287,2.58);
 box(bed,oak,0,.395,0,2.032,.079,2.61);
 box(bed,silk,0,.488,0,2.04,.191,2.42);
 for(const s of sides){
  for(const end of sides){
   const u=1.079*s,v=end*1.277,h=end<0?2.16:.753;
   box(bed,walnut,u,.304,v,.162,.608,.162);
   rod(bed,oak,u,(h+.46)/2,v,.092,h-.46,.08,8);
   for(const a of [.108,.397,.553,h-.032])rod(bed,gilt,u,a,v,.102,.039,.102,8);
   rod(bed,walnut,u,h+.085,v,.065,.167,.105,8);
   ball(bed,gilt,u,h+.18,v,.092,.113,.092,rough);
   rod(bed,bronze,u,h+.293,v,.063,.17,.002,6);
  }
  box(bed,oak,0,.459,s*1.28,2.13,.436,.115);
  for(const a of [.284,.618])box(bed,gilt,0,a,s*1.344,2.127,.024,.021);
  box(bed,bronze,s*1.072,.199,0,.034,.033,2.6);
 }
 for(let i=-3;i<=3;i++)box(bed,gilt,i*.273,.45,1.342,.114,.114,.027).rotation.z=PI/4;
 // Inlaid pointed arches and a pierced rose above the pillows.
 const head=group(bed,0,0,-1.27);
 box(head,walnut,0,.949,0,2.146,1.06,.153);
 for(const i of [-1,0,1]){
  const panel=group(head,i*.683,0,.092),h=i===0?2.278:1.946;
  const points=[[-.337,.68],[.337,.68],[.337,1.421],[.286,h-.321],[0,h],[-.286,h-.321],[-.337,1.421]];
  mesh(panel,geo(points.flatMap(([u,v])=>[u,v,0]),[0,1,2,0,2,6,6,2,4,2,3,4,6,4,5],points.flatMap(([u,v])=>[u,v])),i===0?velvet:plum);
  for(const s of sides){
   box(panel,oak,s*.331,1.039,.02,.061,.791,.106);
   const arc=[[s*.33,1.4,.02],[s*.282,h-.32,.02],[0,h,.02]];
   cable(panel,oak,arc,.052,7);
   cable(panel,gilt,arc.map(([u,v])=>[u*.92,v-.044,.064]),.014);
  }
  const r=i===0?.194:.135,a=i===0?1.722:1.507;
  hoop(panel,gilt,0,a,.052,r,.017);
  for(let j=0;j<6;j++){
   const f=TAU*j/6;
   hoop(panel,bronze,.622*r*sin(f),a+.622*r*cos(f),.055,.33*r,.012);
  }
  ball(panel,gilt,0,a,.067,.041,.045,.033,rough);
 }
 // Pinched folds at the sides and a rolled-back top hem. Follow the same
 // fabric surface for the edging so the gold piping never floats over it.
 function quilt(u,v,offset=0){
  const q=2*u-1,t=smooth(.85,1,abs(q)),wrinkle=.012*sin(23*q+6*v)+.008*cos(36*q-4*v);
  return [q*(1.22-.065*t)+t*wrinkle,.646-.345*t*t+wrinkle*(.35+.65*abs(q))+.026*sin(14*v+3*q)*abs(q)+offset,
   -.588+1.795*v+.036*sin(q*4)*(1-v)];
 }
 surface(bed,[0xffffff,id],48,32,quilt,true,(u,v)=>[1.49*u,1.26*v]);
 surface(bed,satin,48,8,(u,v)=>quilt(u,v*.113,.014+.039*sin(PI*v)));
 surface(bed,plum,48,4,(u,v)=>quilt(u,.793+.166*v,.009));
 for(const k of [.01,.11,.803,.825,.927,.951])
  surface(bed,gilt,48,1,(u,v)=>quilt(u,k+.009*v,.025));
 for(let j=-4;j<=4;j++){
  const [u,h,v]=quilt(.5+j*.092,.878,.026);
  box(bed,gilt,u,h,v,.063,.009,.063).rotation.y=PI/4;
 }
 for(const s of sides){
  const pillow=group(bed,s*.484,.685,-.884,.075*s);
  ball(pillow,silk,0,0,0,.516,.145,.302);
  const sham=group(pillow,s*.271,.183,-.062,-.14*s);
  sham.rotation.x=-.324;sham.rotation.z=-s*.18;
  ball(sham,satin,0,0,0,.245,.224,.103);
  ball(sham,velvet,0,0,.034,.223,.201,.103);
  ball(sham,gilt,0,0,.14,.026,.026,.013,rough);
 }
 // Gathered curtains on a rail behind the two tall posts.
 rod(bed,bronze,0,2.48,-1.45,.039,3.04,.039,10).rotation.z=PI/2;
 for(const s of sides){
  ball(bed,gilt,s*1.539,2.48,-1.45,.081,.081,.081,rough);
  surface(bed,velvet,32,16,(u,v)=>{
   const pull=exp(-((v-.62)**2)*25);
   return [s*(1.179+.169*pull+(u-.5)*(.642-.48*pull)),2.456-v*2.365,-1.436+.068*sin(u*28)*(.99-.63*pull)];
  });
  box(bed,gilt,s*1.34,.997,-1.379,.212,.085,.098);
  const swag=(u,v)=>[s*u*1.478,2.47-.288*sin(u*PI)*(.67+.33*v)-.105*v,-1.377+.029*sin(32*u)];
  surface(bed,plum,30,4,swag);
  surface(bed,gilt,30,1,(u,v)=>swag(u,.966+v*.146));
 }
 // Woven runner and a night shelf with turned legs and a gilt drawer pull.
 box(bed,plum,0,.019,.79,3.19,.027,2.64);
 for(const s of sides)for(const edge of [1.459,1.521])box(bed,gilt,s*edge,.035,.79,.023,.009,2.57);
 for(const o of [1.91,2.01])box(bed,gilt,0,.035,o,3.024,.009,.021);
 const stand=group(bed,1.725,0,-.959);
 stand.name='Bedside candle shelf';
 obstacle(x+1.725,z-.959,.845,.63,.876);
 for(const a of sides)for(const b of sides)rod(stand,oak,a*.339,.37,b*.225,.04,.743,.058,7);
 box(stand,walnut,0,.206,0,.735,.061,.527);
 box(stand,walnut,0,.695,0,.78,.26,.573);
 box(stand,oak,0,.69,.299,.698,.176,.033);
 ball(stand,gilt,0,.682,.343,.049,.043,.045);
 box(stand,oak,0,.845,0,.854,.078,.656);
 box(stand,bronze,0,.791,0,.835,.03,.623);
 const flames=[];
 function taper(g,u,h,v,length){
  rod(g,bronze,u,h+.018,v,.106,.034,.092,10);
  rod(g,gilt,u,h+.048,v,.058,.068,.076,10);
  rod(g,ivory,u,h+.065+length/2,v,.049,length,.044,10);
  rod(g,ironwork,u,h+.088+length,v,.007,.052,.007,5);
  flames.push([g,u,h+.1+length,v]);
 }
 taper(stand,-.218,.885,-.094,.256);
 taper(stand,.032,.885,-.109,.364);
 taper(stand,.202,.885,.096,.166);
 // Eight candles on a suspended bronze wheel, clear of the stair lane.
 const wheel=group(bed,.2,2.069,.815);
 wheel.name='Candle chandelier';
 rod(wheel,ironwork,0,.383,0,.035,.51,.035,8);
 rod(wheel,bronze,0,.47,0,.165,.075,.09,10);
 for(const h of [.014,.118])hoop(wheel,gilt,0,h,0,.509,.021).rotation.x=PI/2;
 for(let j=0;j<8;j++){
  const arm=group(wheel,0,0,0,j*PI/4);
  beam(arm,ironwork,[0,.064,.51],[.361,.064,.361],.05,.05,6);
  cable(arm,bronze,[[0,.106,.29],[0,.008,.485],[0,.133,.62]],.022);
  if(j%2===0)beam(arm,ironwork,[0,.53,0],[0,.099,.499],.017,.017,6);
  ball(arm,gilt,0,-.008,.498,.037,.081,.037,rough);
  taper(arm,0,.12,.622,.161);
 }
 rod(wheel,bronze,0,.103,0,.041,.26,.123,8);
 ball(wheel,gilt,0,-.066,0,.067,.088,.067,rough);
 const flameMat=new T.MeshBasicMaterial({color:0xffe48a});
 const candles=flames.map(([g,u,h,v])=>({
  flame:ball(g,flameMat,u,h+.034,v,.026,.065,.026,rough,false),
  halo:glow(g,u,h+.053,v,0xffac35,.47,.77)
 }));
 // Two light sources serve all eleven tapers. Fade out when the room is far away.
 for(const [g,h,brightness,radius] of [[stand,1.32,2.78,2.9],[wheel,.23,5.72,4.35]]){
  const source=g.localToWorld(V(0,h,0)),p=parent.worldToLocal(source.clone());
  const light=add(parent,new T.PointLight(0xffab68,brightness,radius,1.65),p.x,p.y,p.z);
  animations.push(t=>{
   const flicker=reducedMotion.matches?0:.041*sin(9*t+h)+.032*sin(17*t+h*4);
   light.intensity=brightness*(1+flicker)*(1-.4*climate.day)*clamp((20-worldTools.viewpoint.distanceTo(source))/7,0,1);
  });
 }
 const centre=bed.getWorldPosition(V());
 animations.push(t=>{
  room.visible=centre.distanceTo(worldTools.viewpoint)<12;
  if(!room.visible)return;
  for(let i=0;i<candles.length;i++){
   const {flame,halo}=candles[i],a=reducedMotion.matches?0:sin(t*8.6+3*i)+.35*sin(t*16.1+i);
   flame.scale.y=.068+.012*a;flame.rotation.z=.165*a;halo.material.opacity=.72+.11*a;
  }
 });
 cupboard(room,-w+1.28,d-.546,true,kind);obstacle(-w+1.28,d-.546,1.94,.691,2);
 pack(room);
 return registerBed(bed,'bed',.65,1.18,{offset:-.28,along:.98,foot:1.39,eye:[2.38,1.81,2.93],target:[0,1.162,-.12]});
}

// Hand-shaped scaffold limbs carry smaller, seeded sprays. Rings share vertices
// along each limb, so bark grain, fluting and forks follow the bends.
function gothicWood(){
 const bark=new T.MeshPhongMaterial({map:assets3.bark,bumpMap:assets3.bark,bumpScale:.061,
  specular:0x28272a,shininess:13,vertexColors:true,side:T.DoubleSide});
 const greens=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
 const details=[],crowns=[],bushes=[],stones=group(world);
 function batch(){return {p:[],i:[],uv:[],c:[]}}
 const shape=b=>geo(b.p,b.i,b.uv,b.c);
 function vertex(b,p,color,u=0,v=0){
  b.p.push(...p);b.c.push(color.r,color.g,color.b);b.uv.push(u,v);
 }
 function stem(b,points,sides,tone,twist=.12){
  // Subdivide the larger curves without adding cost to the twig tips.
  if(sides>=8&&points[0][3]>.26){
   const path=new T.CatmullRomCurve3(points.map(([x,y,z])=>V(x,y,z)));
   points=points.flatMap((p,j)=>{
    if(j===points.length-1)return [p];
    const mid=path.getPoint((j+.5)/(points.length-1));
    return [p,[...mid,(p[3]+points[j+1][3])*.5]];
   });
   twist*=.5;
  }
  const line=points.map(([x,y,z])=>V(x,y,z)),last=line.length-1;
  let axis=V(0,0,1),v=points[0][3]<.26?.38:.01;
  for(let j=0;j<=last;j++){
   const p=line[j],r=points[j][3];
   if(j)v+=p.distanceTo(line[j-1])*.083;
   const tangent=line[min(last,j+1)].clone().sub(line[max(0,j-1)]).normalize();
   if(abs(tangent.dot(axis))>.97)axis=abs(tangent.x)>.7?V(0,0,1):V(1,0,0);
   const cross=V().crossVectors(tangent,axis).normalize();
   axis.crossVectors(cross,tangent);
   const color=C(tone);
   for(let i=0;i<=sides;i++){
    const a=TAU*i/sides,t=a+twist*j;
    const groove=sides<6?0:sin(a*5+j*.34)*.109+cos(a*3-j*.14)*.093;
    const radius=r*(1+groove);
    const q=p.clone().addScaledVector(axis,radius*cos(t)).addScaledVector(cross,radius*sin(t));
    const k=b.p.length/3,shade=(.87+groove*2.7)*(j===0?.73:1);
    vertex(b,q,color.clone().multiplyScalar(shade),i/sides,min(.996,v));
    if(i&&j)b.i.push(k-sides-2,k-sides-1,k,k-sides-2,k,k-1);
   }
  }
  // The cut ends of fallen boughs can face the camera.
  for(let i=1,k=b.p.length/3-1-sides;i<sides-1;i++)b.i.push(k,k+i,k+i+1);
 }
 // Fold leaves along a raised midrib so a few facets catch the moonlight.
 function leaf(b,p,a,length,width,lift,tint){
  const k=b.p.length/3,c=C(tint),tip=V(sin(a)*length,lift,cos(a)*length);
  for(const [u,w,y,f] of [[0,0,0,.46],[.45,-1,0,.69],[1,0,0,1.19],[.48,1,0,.78],[.5,0,.33,1.37]]){
   const q=p.clone().addScaledVector(tip,u).add(V(width*w*cos(a),y*width,-width*w*sin(a)));
   vertex(b,q,c.clone().multiplyScalar(f));
  }
  for(let j=0;j<4;j++)b.i.push(k+j,k+(j+1)%4,k+4);
 }
 function barkMesh(b,name,x,y,z,angle,size){
  const o=mesh(world,shape(b),bark,x,y,z);
  o.rotation.y=angle;o.scale.setScalar(size);o.name=name;
  return o;
 }
 function collider(x,y,z,r,h){
  const tile=tilesNear(x,z,0)[0],hit={x,z,r,top:y+h};
  tile.trunks.push(hit);
  if(hypot(tile.x-playerStart.x,tile.z-playerStart.z)<56)nearbyTrunks.push(hit);
 }
 function oak(x,z,size,angle,spread=1){
  const tree=batch(),ivy=batch(),tips=[],rng=worldRandom('oak',round(x*100),round(z*100));
  const y=elevation(x,z),tone=0x735e50;
  function ground(u,v){
   return (elevation(x+size*(u*cos(angle)+v*sin(angle)),z+size*(v*cos(angle)-u*sin(angle)))-y)/size;
  }
  const trunk=[[0,-.95,0,.85],[-.13,.14,.01,.77],[.03,.86,-.05,.55],[.23,1.74,-.08,.425],
   [.12,2.38,.07,.38],[-.13,3.14,-.07,.35],[-.06,3.8,.03,.35],[.21,4.27,.09,.31],
   [.59,4.7,.08,.28],[.52,5.08,.04,.255],[.73,5.45,0,.24],[1.22,5.96,.14,.21],
   [1.48,6.45,.1,.18],[1.39,7.1,.03,.16],[1.05,7.7,.13,.133],[1.16,8.35,.04,.09],[1.04,8.75,0,.06]];
  stem(tree,trunk,18,tone,.205);
  // Sink buttresses into the actual slope, including at a water's edge.
  for(let i=0;i<8;i++){
   const a=i*TAU/8+rng(-.27,.27),length=rng(1.63,2.72);
   const roots=[[.08*sin(a),rng(.85,1.46),.08*cos(a),.31]];
   for(const [t,h,r] of [[.25,.42,.3],[.44,.15,.235],[.55,.19,.175],[.78,.036,.13],[1,-.12,.025]]){
    const u=t*length*sin(a+rng(-.16,.16)),v=t*length*cos(a+rng(-.16,.16));
    roots.push([u,ground(u,v)+h,v,r]);
   }
   stem(tree,roots,8,0x645844);
  }
  // Each finger bends away from its parent, then hooks back before splitting.
  function finger([u,h,v],a,length,slope,radius,split){
   const p=[[u,h,v,radius]],bend=rng(-.93,.93);
   for(let j=1;j<=4;j++){
    const t=a+(j%3?bend:-bend)+rng(-.66,.66),step=length*rng(.19,.31);
    u+=sin(t)*step;v+=cos(t)*step;h+=step*(slope+rng(-.78,.76));
    p.push([u,h,v,radius*[1,.81,.62,.34,.036][j]]);
   }
   // Put the smallest tips last in the index so distant trees can omit
   // them without a second mesh or another draw call.
   const start=tree.i.length;
   stem(tree,p,split?4:3,tone);
   if(!split)tips.push(...tree.i.splice(start));
   if(split){
    finger(p[2],a+rng(.52,1.36),length*.58,slope+rng(.1,.78),radius*.48,false);
    finger(p[3],a-rng(.59,1.58),length*.59,slope+rng(-.92,.1),radius*.38,false);
   }
  }
  function limb(path,a,lift,reach=1){
   stem(tree,path,8,tone);
   const n=path.length-1;
   finger(path[n],a,rng(.69,1.01)*reach,lift,path[n][3]*1.05,true);
   for(let j=2;j<n;j++){
    const direction=a+(j%2?1:-1)*rng(.39,1.61);
    finger(path[j],direction,rng(.48,.97)*reach,lift+rng(-.91,.86),min(.067,path[j][3]*.71),j%3!==0);
    if(reach<1)finger(path[j],2*a-direction,rng(.42,.75)*reach,lift+rng(-1,1),path[j][3]*.43,true);
   }
  }
  // Two swept limbs leave open space between the low and high forks.
  limb([[-.06,3.8,.03,.17],[.24,4.04,.12,.143],[.39,4.38,.05,.112],
   [.61,4.57,.06,.085],[.82,4.51,.15,.069],[1.03,4.54,.06,.058],[1.19,4.35,.09,.044],
   [1.47,4.29,.19,.028]].map(([u,h,v,r])=>[u*spread,h,v,r]),1.68,-.13,.66);
  limb([[.54,5.11,.04,.14],[.84,5.39,.12,.13],[.99,5.57,.14,.104],
   [1.13,5.5,.22,.094],[1.31,5.61,.1,.066],[1.48,5.87,.07,.05],[1.69,6.24,.14,.035]],
   1.48,1.1,.61);
  // Old side forks fan out in three dimensions around the leader.
  for(let j=0;j<8;j++){
   const [u,h,v,r]=trunk[[5,7,9,10,12,13,14,16][j]];
   const a=j===0?-1.64:j===1?-.3:j*2.4+rng(-.4,.4);
   const length=rng(2.35,3.98)*(j===7?.44:1),rise=rng(1.6,3.08);
   const path=[[u,h,v,r*.67]];
   for(let n=1;n<8;n++){
    const t=n/7,turn=a+.16*sin(n*1.63)+rng(-.065,.065);
    path.push([u+t*length*sin(turn),h+t*rise+rng(-.23,.23),v+t*length*cos(turn),r*.69*(1-t*.89)]);
   }
   limb(path,a,rng(.34,1.28));
  }
  const coarse=tree.i.length;
  tree.i.push(...tips);
  const o=barkMesh(tree,'Gnarled oak • exposed roots and crown',x,y,z,angle,size);
  crowns.push({o,coarse});
  // The shared trunk list serves walking, mounted travel and camera collision.
  collider(x,y,z,.62*size,5*size);
  for(let strand=0;strand<4;strand++){
   const a=strand*1.57+rng(-.3,.3),end=rng(3.2,8.55),vine=[];
   for(let t=1;t<end;t+=.14){
    const i=floor(t),[u,h,v,r]=trunk[i].map((q,k)=>mix(q,trunk[i+1][k],t-i));
    const dir=a+.48*sin(t*1.44)+.32*t;
    const p=V(u+(r+.027)*sin(dir),h,v+(r+.027)*cos(dir));
    vine.push([...p,.014]);
    for(const side of [-1,1]){
     const turn=dir+side*rng(.64,1.43);
     leaf(ivy,p,turn,rng(.084,.17),rng(.05,.087),rng(-.18,-.021),rng()<.34?0x869346:0x496533);
    }
   }
   stem(ivy,vine,3,0x546236,0);
  }
  const leaves=mesh(o,shape(ivy),greens,0,0,0,false);
  leaves.name='Climbing ivy';details.push(leaves);
 }
 function crag(x,z,w,h,d){
  const y=elevation(x,z);
  const o=ball(stones,weatheredMaterial('granite',0x9796a1),x,y,z,w,h,d,rough);
  o.rotation.set(.16*sin(x),z,-.24*cos(x));
  for(let i=0;i<5;i++){
   const u=sin(x+i*1.6)*w*.36,v=cos(z+i*1.7)*d*.44;
   ball(stones,[i%2?0x809047:0x5c6e3c,'leaves'],x+u,y+.75*h,z+v,w*.4,h*.19,d*.35,smallLeaf,false);
  }
  if(h>.64)solid(stones,x,z,1.3*w,1.3*d,h,false).base=y;
 }
 function deadfall(x,z,length,angle){
  const log=batch(),moss=batch(),rng=worldRandom('fallen bough',round(x),round(z));
  const dx=sin(angle),dz=cos(angle),path=[];
  for(let i=0;i<=7;i++){
   const u=i/7*length,r=.29-.017*i;
   const p=V(x+dx*u,0,z+dz*u);
   p.y=elevation(p.x,p.z)+r*(i===0?-.3:.58)+.11*sin(i*.69);
   path.push([...p,r]);
   if(i===2||i===5){
    const q=p.clone().add(V(dz*.26,.3,-dx*.26));
    stem(log,[[...p,.115],[...q,.083],[q.x+.27,q.y+.22,q.z,.037]],7,0x897362);
   }
   for(let j=0;j<13;j++){
    const a=rng(0,TAU),v=rng(-.52,.52)*r;
    const base=V(p.x+dz*v,p.y+r*.79,p.z-dx*v);
    leaf(moss,base,a,rng(.12,.34),rng(.037,.081),rng(-.13,.124),rng()<.28?0xb49b41:0x738a37);
   }
  }
  stem(log,path,11,0x907565);
  barkMesh(log,'Mossy deadfall',0,0,0,0,1);
  const sorrel=mesh(world,shape(moss),greens,0,0,0,false);
  sorrel.name='Deadfall wood sorrel';details.push(sorrel);
 }
 function berry(b,p,r,tint){
  const k=b.p.length/3,c=C(tint);
  vertex(b,V(p.x,p.y+r,p.z),c.clone().lerp(C(0xffaf73),.22));
  vertex(b,V(p.x,p.y-r,p.z),c.clone().multiplyScalar(.45));
  for(let j=0;j<4;j++){
   const a=j*PI/2;
   vertex(b,p.clone().add(V(r*cos(a),0,r*sin(a))),c);
   const u=k+2+j,v=k+2+(j+1)%4;
   b.i.push(k,v,u,k+1,u,v);
  }
 }
 function thornModel(variant){
  const b=batch(),rng=worldRandom('thorn spray',variant);
  for(let i=0;i<6;i++){
   const a=i*2.39,reach=rng(.39,.8),h=rng(.68,1.4)-.29*reach,path=[];
   for(let j=0;j<=5;j++){
    const t=j/5,u=reach*t*t,angle=a+.24*sin(j*1.42);
    const p=V(u*sin(angle),-.12+t*h,u*cos(angle));
    path.push([...p,.026*(1.12-t)]);
    if(!j)continue;
    for(const side of [-1,1]){
     const dir=angle+side*rng(.48,1.68);
     const tint=variant&&rng()<.34?0xb6571f:rng()<.36?0xbf3128:0x821933;
     leaf(b,p,dir,rng(.15,.295),rng(.045,.085),rng(-.072,.14),tint);
     leaf(b,p,dir-.54,rng(.13,.21),rng(.047,.06),rng(-.14,.058),rng()<.46?0x6a612a:0x761728);
     const v=V(.07*sin(dir),.11,.07*cos(dir));
     if(j===5||j===3&&side===1&&i%2===0){
      const center=p.clone().add(v.multiplyScalar(.36));
      for(let k=0;k<3;k++){
       const q=center.clone().add(V(.034*sin(k*2.4),.079-.03*k,.034*cos(k*2.4)));
       berry(b,q,rng(.027,.043),rng()<.39?0xfc3e1f:0xdb1223);
      }
     }else{
      const k=b.p.length/3;
      for(const q of [p,p.clone().add(v),p.clone().add(V(0,.035,0))])vertex(b,q,C(0x9d633f));
      b.i.push(k,k+1,k+2);
     }
    }
   }
   stem(b,path,3,0x663431);
  }
  return shape(b);
 }
 function thorn(x,z,size){
  const rng=worldRandom('blackberry',round(x*100),round(z*100));
  bushes.push({x,y:elevation(x,z),z,size,angle:rng(0,TAU),variant:rng()<.43?1:0});
 }
 // Ragged evergreen skirts use the needle cutout and wind of the valley pines.
 function spruce(grove){
  const b=batch(),rng=worldRandom('spruce'),normals=[];
  for(let i=0;i<13;i++){
   const h=.24+i*.055,reach=.175*pow(1-h,.76),n=i<8?8:6;
   for(let j=0;j<n;j++){
    const a=TAU*j/n+2.4*i,r=reach*rng(.74,1.22),sag=rng(.046,.098);
    const k=b.p.length/3,light=(.51+.65*h)*rng(.81,1.16);
    for(const [w,t] of [[0,0],[-1,.66],[0,1],[1,.66],[0,.54]]){
     const u=t*r,v=w*r*.5,y=mix(min(1,h+.14),h-sag,t)+abs(w)*.015;
     const color=C(0x356152).multiplyScalar(light*(.76+.4*t));
     vertex(b,V(u*sin(a)+v*cos(a),y,u*cos(a)-v*sin(a)),color,.5+w*.5,1-t);
     normals.push(.87*sin(a),.49,.87*cos(a));
    }
    for(let edge=0;edge<4;edge++)b.i.push(k+4,k+edge,k+(edge+1)%4);
   }
  }
  const opts={map:assets3.needles,alphaTest:.36,side:T.DoubleSide};
  const canopy=new T.MeshLambertMaterial({...opts,vertexColors:true});
  const shade=new T.MeshDepthMaterial({...opts,depthPacking:T.RGBADepthPacking});
  windMaterial(canopy,true);windMaterial(shade,true);
  const trunks=new T.InstancedMesh(treeStem(false),bark.clone(),grove.length);
  trunks.material.vertexColors=false;trunks.material.color.setHex(0x74584b);
  const tips=new T.InstancedMesh(geo(b.p,b.i,b.uv,b.c,normals),canopy,grove.length);
  tips.customDepthMaterial=shade;
  grove.forEach(([x,z,h],i)=>{
   const y=elevation(x,z),w=h*rng(.88,1.29);
   const transform=new T.Matrix4().makeRotationY(rng(0,TAU)).scale(V(w,h,w)).setPosition(x,y-.23,z);
   trunks.setMatrixAt(i,transform);tips.setMatrixAt(i,transform);
   collider(x,y,z,.024*w,h);
  });
  for(const o of [trunks,tips]){
   o.name=o===tips?'Spruce grove':'Spruce trunks';
   o.receiveShadow=o.castShadow=true;world.add(o);
  }
 }
 function finish(){
  pack(stones);
  stones.name='Lichen-covered granite';
  const leafMat=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:12,specular:0x222020});
  windMaterial(leafMat,true);
  for(let variant=0;variant<2;variant++){
   const model=thornModel(variant),cells=new Map();
   for(const bush of bushes)if(bush.variant===variant){
    const key=floor(bush.x/29)+','+floor(bush.z/29);
    if(!cells.has(key))cells.set(key,[]);
    cells.get(key).push(bush);
   }
   for(const list of cells.values()){
    const thorns=new T.InstancedMesh(model,leafMat,list.length);
    thorns.name='Thorn thicket • autumn leaves and berry clusters';
    list.forEach(({x,y,z,size,angle},i)=>{
     thorns.setMatrixAt(i,new T.Matrix4().makeRotationY(angle).scale(V(size,size,size)).setPosition(x,y,z));
    });
    thorns.receiveShadow=true;world.add(thorns);details.push(thorns);
   }
  }
  // The permanent silhouettes cast shadows. Cull fine colour at the selected
  // foliage range, measured from the flying or cinematic camera as applicable.
  const ranges=details.map(o=>{
   if(o.isInstancedMesh)o.computeBoundingSphere();
   else o.geometry.computeBoundingSphere();
   o.updateWorldMatrix(true,false);
   const sphere=(o.isInstancedMesh?o.boundingSphere:o.geometry.boundingSphere).clone().applyMatrix4(o.matrixWorld);
   return {o,sphere};
  });
  animations.push(()=>{
   const focus=worldTools.viewpoint;
   const reach=graphics.settings.foliage;
   for(const {o,sphere} of ranges)o.visible=sphere.distanceToPoint(focus)<reach*.43;
   for(const {o,coarse} of crowns){
    const near=focus.distanceTo(o.position)<reach*.72;
    o.geometry.setDrawRange(0,near?Infinity:coarse);
   }
  });
 }
 return {oak,deadfall,crag,thorn,spruce,finish};
}

// Ribbon leaves are built once per species. The same geometry serves an
// entire verge. The tips flex more than the roots, which sit below the soil.
function gothicVerge(species,plants){
 if(!plants.length)return;
 const rng=worldRandom('moor '+species);
 const reed=species==='rush',fern=species==='bracken';
 const pos=[],idx=[],colors=[],norm=[];
 function vertex(x,y,z,f){
  pos.push(x,y,z);colors.push(f,f,f);norm.push(0,1,0);
 }
 function ribbon(a,x,z,rise,lean,width,n,seed=false){
  const u=sin(a),v=cos(a),tone=rng(.71,1.18);
  let last;
  for(let i=0;i<=n;i++){
   const k=pos.length/3;
   const t=i/n,h=rise*(t+(fern?.72:0)*sin(2.46*t)*t);
   const w=width*(fern?(.4+.9*sin(PI*t)):(1-.91*t));
   const b=lean*t*t,px=x+u*b,pz=z+v*b;
   const py=h-.072,f=(.16+.96*t)*tone;
   vertex(px-v*w,py,pz+u*w,f);vertex(px+v*w,py,pz-u*w,f*.86);
   if(i)idx.push(last,last+1,k,k,last+1,k+1);
   last=k;
   if(fern&&i>0&&i<n){
    // Paired tapering pinnae along each curved frond.
    const length=.205*(1-t*.54);
    for(const s of [-1,1]){
     const l=pos.length/3;
     vertex(px+s*v*length+u*.098,py+.048-.093*t,pz-s*u*length+v*.098,f*1.36);
     vertex(px+u*.037,py+.042,pz+v*.037,f);
     idx.push(s<0?k:k+1,l,l+1);
    }
   }
   if(seed&&i===n){
    const l=pos.length/3;
    for(let j=0;j<3;j++){
     const m=j*.077;
     vertex(px+u*lean*m-v*.027,py+m,pz+v*lean*m+u*.027,1.64);
     vertex(px+u*lean*m+v*.027,py+m,pz+v*lean*m-u*.027,1.29);
     vertex(px+u*lean*(m+.11),py+m+.11,pz+v*lean*(m+.11),2.25);
     idx.push(l+j*3,l+j*3+1,l+j*3+2);
    }
   }
  }
 }
 for(let i=0;i<(fern?5:reed?9:9);i++){
  const a=i*2.4+rng(-.36,.36),s=rng(.6,1.14);
  const x=rng(-.18,.18),z=rng(-.17,.17);
  if(fern)ribbon(a,x,z,.46*s,.66*s,.018,6);
  else if(i%5===1)ribbon(a,x,z,(reed?1.31:.87)*s,.23*s,.012,3,true);
  else ribbon(a,x,z,s,(reed?.33:.47)*s,rng(.015,.031),2);
 }
 const geometry=geo(pos,idx,null,colors,norm);
 const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x101009});
 const reach={value:32},flex={value:1};
 material.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{gust:skyState.gust,reach,flex});
  // Give both sides the same up-facing light on the paper-thin blades.
  s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal*=faceDirection;');
  s.vertexShader='uniform float gust, reach, flex;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vec3 root=instanceMatrix[3].xyz;
   float lod=1.-smoothstep(reach*.71,reach,distance(cameraPosition,root));
   float t=gust*2.4+root.x*1.16+root.z*.83;
   transformed.y*=lod;
   transformed.x+=.115*flex*lod*position.y*position.y*(sin(t)+.35*sin(t*1.47));
  `);
 };
 const m=new T.Matrix4(),scale=V();
 const plots=new Map();
 for(const [x,y,z,h,c] of plants){
  const key=floor((x+10)/24)+100*floor((z+8)/24);
  if(!plots.has(key))plots.set(key,[]);
  m.makeRotationY(rng(0,TAU)).scale(scale.set(h,h,h)).setPosition(x,y,z);
  plots.get(key).push([m.clone(),C(c).multiplyScalar(rng(.9,1.52))]);
 }
 const beds=[];
 for(const list of plots.values()){
  const batch=new T.InstancedMesh(geometry,material,list.length);
  list.forEach(([m,c],i)=>{batch.setMatrixAt(i,m);batch.setColorAt(i,c)});
  batch.name='Verge '+species;
  batch.computeBoundingSphere();batch.receiveShadow=true;
  world.add(batch);beds.push(batch);
 }
 animations.push(()=>{
  reach.value=min(39,graphics.settings.foliage*.56);
  for(const g of beds)g.visible=g.boundingSphere.distanceToPoint(worldTools.viewpoint)<reach.value;
  flex.value=reducedMotion.matches?0:gustStrength.value;
 });
}

// Blackthorn's travelling clothes use the same head, chest, stride and loadout
// as the other worlds. Coordinates are local to the joints, with +Z forward.
function gothicTraveller(actor){
 const {rig}=actor,{head,chest,cape}=rig,sides=[-1,1];
 const petrol=cloth(0x21666d),fold=cloth(0x123843),welt=cloth(0x42958c);
 const hide=0x613621,edge=0xa96032,strap=0x43281e,thread=0xd49d60;
 const buckle=metal(0xe4b565),bronze=metal(0x946035);
 const tailor=g=>pack(g,true,m=>m.map===assets3.fabric?4:[hide,edge,strap].includes(m.color.getHex())?2:0);

 // Keep the hood and hair inside the same equipment switch. A sleeping
 // traveller can push the hood back without revealing hair through a helmet.
 const hair=head.userData.hair,unhelmed=group(head);
 head.userData.hair=unhelmed;
 unhelmed.add(hair);
 const hood=group(unhelmed);
 hood.name='Fitted travelling hood';
 // Each arch runs from one shoulder over the brow to the other. The crown
 // falls into a soft point behind the skull. The last arch rolls inward.
 const arches=[
  [-.256,.057,-.132,.079,-.027],[-.229,.128,-.154,.151,-.024],
  [-.171,.166,-.168,.193,-.015],[-.087,.177,-.156,.22,-.01],
  [-.023,.174,-.171,.217,.002],[.051,.177,-.168,.207,.006],
  [.117,.171,-.155,.188,.002],[.157,.159,-.168,.183,0],
  [.162,.152,-.165,.167,0],[.091,.139,-.161,.144,0]
 ];
 function arch(u,j){
  const [z,r,b,h,dx]=arches[j],a=(u-.5)*PI,t=cos(a),q=sin(a);
  const wrinkle=.008*sin(6*a+.63*j)*sin(2*a)+.005*cos(11*a+j*.83);
  return [dx*t+q*(r+wrinkle+.016*t+.005*cos(3*a)),mix(b,h,t)+wrinkle*t+.011*exp(-abs(12*a)),
    z+smooth(4,7,j)*(.054*t*t-.043*abs(q)**5)];
 }
 surface(hood,petrol,28,7,(u,v)=>arch(u,round(v*7)));
 surface(hood,petrol,28,1,(u,v)=>v?arch(u,0):[(u-.5)*.09,-.168,-.194]);
 surface(hood,fold,28,2,(u,v)=>arch(u,7+round(v*2)));
 function seam(index,r,color){
  cable(hood,color,Array.from({length:15},(_,i)=>arch(i/14,index)),r);
 }
 seam(7,.009,welt);seam(8,.004,thread);
 cable(hood,fold,[[0,-.116,-.249],[0,.014,-.256],...arches.slice(0,8).map((_,i)=>arch(.5,i))],.004);
 // Two creases gather the back panel where it folds into the collar.
 for(const s of sides){
  const line=[[0,-.064,-.254],arch(.5+s*.38,0),arch(.5+s*.38,1),arch(.5+s*.335,2),arch(.5+s*.3,3)];
  cable(hood,cloth(0x2d7377),line,.004);
 }
 for(const side of sides){
  // Small curls tucked under the brow, leaving the eyes clear.
  for(let i=0;i<4;i++)ball(hood,i%2?0x4c3021:0x603825,side*(i*.021+.007),.105+.01*cos(2*i+side),.094-.007*i,
   .022,.044,.026,rocky).rotation.z=.39*side-.55;
  for(let i=0;i<3;i++)ball(hood,i?0x4a2d22:0x754028,side*(.094+.005*i),.044-i*.036,.091,
   .02,.054,.032,rocky).rotation.z=side*(.4-.2*i);
 }
 tailor(hood);

 // Shoulder cape with a rolled upper fold. It stops above the moving
 // pauldrons and leaves the cuirass or scout's vest visible at the front.
 const kit=group(chest),harness=group(kit);
 kit.name='Shoulder mantle and travelling pack';
 rig.pack=kit;
 function mantle(u,v){
  const a=TAU*u,s=sin(a),c=cos(a),d=.011*sin(9*a+3*v)+.006*sin(14*a);
  const ridge=.021*sin(PI*v)+.014*sin(3*PI*v);
  return [s*(.147+v*.204+ridge+d),.706-.185*v-.052*(1-v)*max(0,c)**4+v*(.063*s*s+.024*c+.012*sin(4*a))+d,
    -.014+c*(.148+.098*v+ridge+d)];
 }
 surface(kit,petrol,40,9,mantle);
 for(const [v,w,h,c] of [[.285,.028,.004,welt],[.857,.093,.003,fold],[.885,.019,.005,thread],[.972,.028,.004,welt]])
  surface(kit,c,40,1,(u,t)=>{
   const [x,y,z]=mantle(u,v+t*w);
   return [x+h*sin(TAU*u),y,z+h*cos(TAU*u)];
  });
 for(const s of sides){
  const points=[[.117,.103,.175],[.12,.154,.185],[.136,.273,.184],[.151,.395,.211],[.174,.485,.198],[.173,.539,.179],
   [.21,.603,.091],[.215,.594,-.063],[.19,.54,-.195],[.111,.401,-.305]];
  surface(harness,strap,1,points.length-1,(u,v)=>{
   const [x,y,z]=points[round(v*(points.length-1))];return [s*(x+.045*(u-.5)),y,z-(u-.5)*.021];
  });
  const pin=group(kit,s*.177,.529,.181,.37*s);
  ball(pin,bronze,0,0,0,.039,.039,.017,rough);
  hoop(pin,buckle,0,0,.015,.029,.006);
  box(pin,buckle,0,0,.02,.025,.025,.007).rotation.z=PI/4;
  ball(pin,0x148c80,0,0,.027,.009,.009,.006,rough);
 }
 cable(kit,buckle,[[-.177,.525,.199],[-.071,.493,.216],[0,.481,.22],[.071,.493,.216],[.177,.525,.199]],.005);
 // Give the straps room to expand over the breastplate.
 tailor(harness);

 // A gusseted hide bag. Its curved flap and binding follow the same cut.
 const bag=group(kit,0,.239,-.336,PI);
 bag.rotation.z=-.064;
 form(bag,hide,[[-.172,.123,.064],[-.153,.171,.09],[-.102,.19,.106],
  [.067,.181,.099],[.121,.158,.074]],16,.028);
 function flap(u,v){
  const q=2*u-1;
  return [.166*q,.095-.098*v+.046*q*q*v-.015*cos(q*PI),
   .11+.017*sin(v*1.93)-.052*q*q];
 }
 surface(bag,edge,14,4,flap);
 cable(bag,strap,Array.from({length:9},(_,j)=>flap(j/8,1)),.006);
 for(const s of sides){
  const band=group(bag,.079*s,-.068,.099,.23*s);
  box(band,strap,0,.022,.011,.041,.172,.012);
  for(const k of sides){
   box(band,buckle,k*.023,.018,.024,.007,.055,.009);
   box(band,buckle,0,.018+k*.024,.024,.053,.007,.009);
  }
  box(band,edge,0,.053,.032,.023,.057,.009);
  ball(band,buckle,0,-.045,.021,.007,.007,.004,rough);
 }
 hoop(bag,bronze,0,-.061,.108,.041,.006);
 box(bag,buckle,0,-.061,.115,.04,.04,.005).rotation.z=PI/4;
 box(bag,strap,0,-.061,.121,.024,.024,.005).rotation.z=PI/4;

 // A tightly rolled blanket lashed diagonally across the bag. Pinch the
 // wool under the straps and expose the spiral at each end.
 const roll=group(kit,-.006,.439,-.389,.115);
 roll.rotation.z=-.307;
 const wool=cloth(0xe4b77a),binding=cloth(0x875032),oat=cloth(0xffda99);
 function spiral(x,a,r){return [x,r*sin(a),-r*cos(a)]}
 function blanket(x,a,offset=0){
  const fold=.004*sin(5*a+3*x)+.003*cos(9*a-2*x);
  const channel=exp(-(((abs(x)-.181)/.032)**2));
  return spiral(x,a,.104+fold+offset-.01*channel+.005*sin(21*x));
 }
 surface(roll,wool,24,16,(u,v)=>blanket(.68*(u-.5),TAU*v));
 for(const s of sides){
  for(const [x,w,h,c] of [[.183,.052,.007,strap],[.187,.031,.009,hide],[.306,.026,.003,binding],[.306,.009,.005,oat],[.28,.006,.003,binding],[.336,.01,.002,oat]])
   surface(roll,c,2,16,(u,v)=>blanket(s*(x+w*(u-.5)),TAU*v,h));
  surface(roll,binding,1,16,(u,v)=>blanket(s*.34,TAU*v).map((k,i)=>i?u*k:k));
  const end=Array.from({length:34},(_,i)=>spiral(.342*s,i*.54,.008+i*.00263));
  mesh(roll,new T.TubeGeometry(new T.CatmullRomCurve3(end.map(p=>V(...p))),47,.011,4),wool);
  box(roll,edge,s*.183,-.024,-.102,.034,.134,.014).rotation.x=.075;
  for(const k of sides){
   box(roll,buckle,s*.183+k*.026,.003,-.109,.008,.052,.011);
   box(roll,buckle,s*.183,.003+k*.024,-.109,.061,.008,.011);
  }
  box(roll,buckle,s*.183,.002,-.116,.006,.035,.01);
  ball(roll,bronze,s*.183,-.061,-.113,.008,.008,.005,rough);
  // Tether the roll to the stitching at the top of the pack.
  cable(kit,hide,[[s*.127,.298,-.372],[s*.133,.351,-.431],[s*.168,.405-.052*s,-.416]],.015);
 }
 tailor(kit);rig.dress(kit);rig.dress(hood);

 // Dye, flecks, patches of lighter nap and broken embroidery are baked once.
 // A small compass rose and thorn sprigs sit just above the worn hem.
 const random=worldRandom('Blackthorn travelling coat');
 cape.material.map=texture(512,704,(c,w,h)=>{
  const dye=c.createLinearGradient(0,0,0,h);
  for(const [t,col] of [[0,'#173541'],[.4,'#23636b'],[.72,'#348084'],[.96,'#225059'],[1,'#243735']])dye.addColorStop(t,col);
  c.fillStyle=dye;c.fillRect(0,0,w,h);
  for(let i=0;i<580;i++){
   const x=random(-10,518),y=random(-280,620),length=random(72,579),r=random(.1,10);
   c.fillStyle=i%2?'#01182615':'#93e4bd0e';
   c.beginPath();c.moveTo(x,y);
   c.quadraticCurveTo(x+10+r,y+length*.43,x-4,y+length);
   c.quadraticCurveTo(x+4-r,y+length*.6,x,y);c.fill();
  }
  const shade=c.createRadialGradient(256,209,59,256,209,168);
  shade.addColorStop(0,'#06131ed9');shade.addColorStop(1,'#0e202600');
  c.fillStyle=shade;c.fillRect(0,0,w,h);
  c.strokeStyle='#b19865';
  for(const side of sides){
   c.save();c.translate(w/2,h-142);c.scale(side,1);
   c.beginPath();c.moveTo(20,30);c.bezierCurveTo(64,49,82,48,143,-8);c.lineWidth=2.7;c.stroke();
   for(let i=0;i<6;i++){
    c.save();c.translate(36+i*17,37-i*i*.92);c.rotate(-i*.15);
    c.fillStyle=i%2?'#caab68':'#a48c63';
    for(const dir of sides){
     c.scale(1,dir);c.beginPath();c.moveTo(0,0);c.lineTo(3,-11);c.lineTo(15,-19);c.lineTo(9,-7);c.fill();
    }
    c.restore();
   }
   c.restore();
  }
  c.save();c.translate(w/2,h-142);
  c.beginPath();c.arc(0,0,30,0,TAU);c.stroke();
  for(let j=0;j<8;j++){
   c.rotate(PI/4);
   for(const s of sides){
    c.fillStyle=s===1?'#e1c581':'#a97b48';
    c.beginPath();c.moveTo(0,0);c.lineTo(7*s,-8);c.lineTo(0,j%2?-49:-23);c.fill();
   }
  }
  c.restore();
  c.strokeStyle='#092b31';c.lineWidth=26;c.strokeRect(14,-16,w-28,h-11);
  for(const n of [10,22,32]){
   c.lineWidth=n===10?3:2;c.strokeStyle=n===22?'#dfc48b':'#9e865c';
   c.setLineDash(n===22?[6,5]:[]);c.strokeRect(n,-10,w-2*n,h-2*n);
  }
  for(let i=0;i<27000;i++){
   c.fillStyle=i%2?'#c2fff924':'#08112740';c.fillRect(random(0,w),random(0,h),random(.7,3),random(.5,2));
  }
  for(let i=0;i<1200;i++){
   const y=h-100*random()**3;c.fillStyle=i%2?'#7b66494d':'#1723276e';
   c.fillRect(random(0,w),y,random(1,5),random(1,13));
  }
  c.globalCompositeOperation='destination-out';c.fillStyle='#000';
  for(let i=0;i<135;i++){
   const x=random(0,w),y=h-random(3,27);
   c.beginPath();c.moveTo(x,h);c.lineTo(x+random(1,7),y);c.lineTo(x+random(3,12),h);c.fill();
  }
 },false);
 cape.material.alphaTest=.48;cape.material.vertexColors=true;
 cape.name='Thorn and compass cloak';

 // Resting folds run all the way through the fabric. The bag holds the
 // upper section fixed while the pleats below it catch the wind and stride.
 const cols=40,rows=18,indices=[],uv=[],colors=[],folds=[];
 const wear=Array.from({length:cols+1},(_,i)=>
  .025*sin(i*.88)+.017*cos(i*.53)+random(0,.026)+([3,14,26,34].includes(i)?.062:0));
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
  const u=i/cols,v=j/rows,q=2*u-1,k=folds.length;
  const wave=sin(31*u+2*v)+.35*sin(49*u-1.6*v)+.31*cos(19*u+2*v);
  const x=q*(.277+.212*v+.028*sin(PI*v));
  const y=.562-1.185*v+v*v*(.166*q*q+.034*q)+v**8*wear[i];
  const z=-.239-.132*v-.034*sin(PI*v)+.106*q*q+(.014+.035*v)*wave;
  folds.push({v,q,x,y,z,wave,free:smooth(.38,1,v)});
  // Paint deeper creases into the pleats so they hold their shape in moonlight.
  const tone=1.09-.38*wave+.15*cos(17*u+v);
  colors.push(tone,tone,tone);
  uv.push(u,1-v);
  if(i&&j)indices.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);
 }
 cape.geometry.dispose();
 const clothGeo=geo(new Float32Array(folds.length*3),indices,uv,colors);
 cape.geometry=clothGeo;
 const p=clothGeo.attributes.position;
 p.setUsage(T.DynamicDrawUsage);
 clothGeo.attributes.normal.setUsage(T.DynamicDrawUsage);
 rig.drape=(t,pace,step)=>{
  const asleep=!!resting?.sleeping;
  hair.visible=asleep;hood.visible=!asleep;kit.visible=!resting;
  harness.scale.z=worn.chest==='plate'?1:.787;
  if(resting)return;
  const {cross,tail,flutter:gust,tuck}=rig.cloth;
  const wind=climate.wind,walk=reducedMotion.matches?0:pace;
  if(mount)step=mount.motion.phase*TAU;
  const sway=cross+gust*sin(1.63*wind)+walk*.034*sin(step);
  const lean=chest.rotation.x+(mount?rig.base.rotation.x-mount.body.rotation.x:0),c=cos(lean),s=sin(lean);
  const lift=swimming?.04:pace*.125+(jumping?.089:0);
  for(let i=0;i<folds.length;i++){
   const {x,y,z,q,v,wave,free}=folds[i];
   const flutter=free*(gust*sin(wind*2.7+3.8*q-3*v)+walk*.036*sin(step*2-4*v));
   if(mount){
    // Spread the cloak across the rump and let the sides hang down.
    const span=smooth(.3,.63,v),a=abs(q);
    const h=.073-.132*smooth(.83,1,v)-.33*a**3+.019*wave+flutter*.45;
    const d=-.3-1.11*(v-.37)+.118*q*q+.021*wave;
    p.setXYZ(i,x+free*sway*.3,mix(y,h*c+d*s,span),mix(z,d*c-h*s,span));
   }else{
    p.setXYZ(i,x+free*sway,y+free*(lift+.49*tuck+.33*abs(tail))+flutter*.4,z+flutter-free*(lift*2.45+tail));
   }
  }
  if(tuck===1)settleCloak(cape);
  p.needsUpdate=true;clothGeo.computeVertexNormals();
 };
 rig.drape(0,0,0);
}


// Retain the scene's linear lighting. A small highlight buffer softens moon
// and candle highlights without redrawing the models, the HUD or the atlas.
function gothicLight(){
 let film;
 function prepare(w,h){
  const scene=new T.Scene(),eye=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const target=new T.WebGLRenderTarget(w,h,{colorSpace:T.SRGBColorSpace,samples:2});
  const small=new T.WebGLRenderTarget(1,1,{depthBuffer:false});
  const uniforms={source:{value:target.texture},soft:{value:small.texture},dx:{value:new T.Vector2()},
   day:skyState.daylight,weather:skyState.cloudCover};
  const pass=fragment=>new T.ShaderMaterial({depthWrite:false,depthTest:false,uniforms,
   vertexShader:'varying vec2 p; void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}',
   fragmentShader:`
    varying vec2 p;
    uniform sampler2D source,soft;
    uniform vec2 dx;
    uniform float day,weather;
    `+fragment
  });
  const extract=pass(`
   // Sample a four by four grid of a downsampled box. A coloured light can be warm
   // and bright even when its blue channel is almost zero.
   void main(){
    vec3 glow=vec3(0.);
    for(int y=0;y<4;y++)for(int x=0;x<4;x++){
     vec2 offset=vec2(float(x)-1.5,float(y)-1.5);
     vec3 c=texture2D(source,p+dx*offset*2.).rgb;
     glow+=c*smoothstep(.35,.91,max(c.r,max(c.b,c.g)));
    }
    gl_FragColor=vec4(glow*.0625,1.);
   }`);
  const finish=pass(`
   void main(){
    vec3 c=texture2D(source,p).rgb;
    float night=1.-day;
    float l=dot(c,vec3(.2126,.7152,.0722));
    // Blue reflected light stays in the shadows. Leave flame cores amber.
    float cool=night*(1.-smoothstep(.06,.36,l));
    float warm=smoothstep(.028,.22,c.r-c.b);
    c=mix(vec3(l),c,mix(.92,1.04,warm));
    c*=mix(vec3(1.02,1.015,1.0),vec3(.86,1.01,1.17),cool*(1.-warm));
    c+=vec3(.001,.002,.003)*night;
    // Wide tent weights in highlight space. Preserve small glints
    // and prevent bright areas blowing out to solid white.
    vec3 halo=vec3(0.);
    vec2 spread=dx*7.5;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
     float w=(x==0?2.:1.)*(y==0?2.:1.)*.0625;
     halo+=texture2D(soft,p+spread*vec2(float(x),float(y))).rgb*w;
    }
    c+=halo*(.05+night*(.185+.045*weather))*(1.-c);
    vec2 edge=p-.5;
    c*=1.034-.285*dot(edge,edge);
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
   }`);
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),extract);
  quad.frustumCulled=false;scene.add(quad);
  return {scene,eye,quad,extract,finish,target,small,uniforms};
 }
 return (r,scene,camera)=>{
  if(!graphics.settings.shadows||!r.capabilities.isWebGL2||r.capabilities.maxSamples<2){
   if(film){
    film.target.dispose();film.small.dispose();film.quad.geometry.dispose();
    film.extract.dispose();film.finish.dispose();film=null;
   }
   paintWorld(r,scene,camera);return;
  }
  const {width:w,height:h}=canvas;
  film??=prepare(w,h);
  const {target,small,quad,extract,finish,uniforms}=film;
  target.setSize(w,h);small.setSize(max(1,round(w/6)),max(1,round(h/6)));
  uniforms.dx.value.set(1/w,1/h);
  const reset=r.info.autoReset;
  try{
   r.setRenderTarget(target);paintWorld(r,scene,camera);
   // Keep the main scene counters for diagnostics and visual checks.
   r.info.autoReset=false;
   quad.material=extract;r.setRenderTarget(small);r.render(film.scene,film.eye);
   quad.material=finish;r.setRenderTarget(null);r.render(film.scene,film.eye);
  }finally{r.info.autoReset=reset;r.setRenderTarget(null)}
 };
}

// Project a carried light onto the walkable surface. One reusable sector
// supplies both the pool on the ground and a faint shaft from the wick.
function lanternSight(n,hook,wick){
 const rays=96,steps=24,count=(rays+1)*(steps+1),indices=[];
 const geometry=new T.BufferGeometry();
 const points=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
 const uv=new T.BufferAttribute(new Float32Array(count*2),2).setUsage(T.DynamicDrawUsage);
 geometry.setAttribute('position',points);geometry.setAttribute('uv',uv);
 geometry.boundingSphere=new T.Sphere();
 for(let i=1;i<=rays;i++)for(let j=1;j<=steps;j++){
  const k=i*(steps+1)+j,a=k-steps-1;
  indices.push(a-1,a,k,k,k-1,a-1);
 }
 geometry.setIndex(indices);
 const source=V(),tint=C(0xffb84f);
 function light(air){
  const material=new T.ShaderMaterial({
   transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,
   uniforms:{wick:{value:source},tint:{value:tint},air:{value:air}},
   vertexShader:`
    uniform vec3 wick;
    uniform bool air;
    varying vec2 sector;
    void main(){
     sector=uv;
     vec3 p=position;
     if(air)p=mix(p,wick,pow(1.-uv.y,3.));
     gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
   fragmentShader:`
    uniform vec3 tint;
    uniform bool air;
    varying vec2 sector;
    void main(){
     float d=sector.y, edge=abs(sector.x);
     float beam=(1.-smoothstep(.72,1.,edge))*(1.-d);
     float rim=smoothstep(.955,.988,edge)*(1.-smoothstep(.988,1.,edge));
     float arc=smoothstep(.975,.992,d)*(1.-smoothstep(.992,1.,d));
     float pool=(.061+.24*beam*beam)*(1.-smoothstep(.94,1.,d));
     float strength=air ? .14*beam*beam+.085*rim*(1.-d) :
       smoothstep(0.,.04,d)*(pool+.22*rim+.24*arc);
     gl_FragColor=vec4(tint,strength);
     #include <colorspace_fragment>
    }`
  });
  material.forceSinglePass=true;
  const mesh=new T.Mesh(geometry,material);
  mesh.name=n.name+(air?' · lantern shaft':' · lantern sight');
  return mesh;
 }
 const cone=n.lampCone=light(false);
 cone.add(light(true));cone.visible=false;world.add(cone);
 const amber=C(0xffbd54),warning=C(0xff892f),alarm=C(0xff4226);
 const blockers=[],along=[],q=V(),last=V();
 let heading,refresh=0;
 function project(p,angle,rule){
  const {sight,field}=rule,eye=p.y+1.58;
  // Collect nearby occluders once, then only test heights on the rays
  // which cross them. Use the same rotated footprints as NPC eyesight.
  blockers.length=0;
  for(const b of solids)if(abs(b.x-p.x)<=sight+b.w+b.d&&abs(b.z-p.z)<=sight+b.w+b.d)blockers.push(b);
  for(const door of thresholds)if(door.progress<.75)blockers.push(door.gate);
  for(const t of nearbyTrunks)if(abs(t.x-p.x)<=sight+t.r&&abs(t.z-p.z)<=sight+t.r)
   blockers.push({...walkingBox(t,t.r),base:waterLevel,h:t.top-waterLevel});
  for(let i=0,k=0;i<=rays;i++){
   const u=2*i/rays-1,a=angle+u*field*PI/360,dx=sin(a),dz=cos(a);
   along.length=0;
   for(const b of blockers)if(segmentHits(b,p.x,p.z,p.x+dx*sight,p.z+dz*sight,0))along.push(b);
   let dist=0,y=p.y,stop=false,horizon=-Infinity;
   function clear(d){
    q.set(p.x+d*dx,y,p.z+d*dz);
    q.y=content.groundHeight(q);
    // End the pool at a ledge. Never stretch a triangle from a bridge
    // deck down its face onto the riverbed.
    if(q.y<=waterLevel||abs(q.y-y)>.18+.78*(d-dist))return false;
    const target=q.y+1.24;
    if(q.distanceToSquared(p)>sight*sight+1e-6||target<eye+horizon*d||abs(target-eye)>1.95+d*.66)return false;
    for(const b of along)if(blocksSight(b,p,q,eye,target))return false;
    return true;
   }
   for(let j=0;j<=steps;j++,k++){
    if(j&&!stop){
     let end=j*sight/steps;
     if(clear(end)){
      dist=end;y=q.y;
      horizon=max(horizon,(elevation(q.x,q.z)-eye)/dist);
     }else{
      // Finish at the wall instead of snapping to the preceding ring.
      for(let m=0;m<5;m++){
       const mid=(dist+end)/2;
       if(clear(mid)){dist=mid;y=q.y}else end=mid;
      }
      stop=true;
     }
    }
    points.setXYZ(k,p.x+dx*dist,y+.035,p.z+dz*dist);
    uv.setXY(k,u,dist/sight);
   }
  }
  geometry.boundingSphere.set(p,sight+1);
  points.needsUpdate=uv.needsUpdate=true;
 }
 animations.push(t=>{
  const w=n.awareness,p=n.body.position,a=n.body.rotation.y;
  const was=cone.visible;
  cone.visible=!!(hook.visible&&w&&!w.allied&&stage.dataset.scene!=='intro');
  if(!cone.visible)return;
  wick.getWorldPosition(source);
  tint.copy(amber).lerp(w.alerted?alarm:warning,w.level);
  if(!reducedMotion.matches)tint.multiplyScalar(1+.028*sin(7*t)+.024*sin(13*t));
  if(!was||t>=refresh||t<refresh-.25||abs(heading-a)>.0005||last.distanceToSquared(p)>.0001){
   project(p,a,w.rule);
   last.copy(p);heading=a;refresh=t+.25;
  }
 });
}

{
// The last bend doubles back into the outer gate. Index the smoothed road
// by northing, since the terrain, walking surface and atlas sample it often.
const citadel=gothicPlan(-47,25.9,-98,.23);
const highBridge='High Viaduct',stronghold='Blackthorn Castle';
const ascent=(()=>{
 const curve=new T.CatmullRomCurve3([
  [4,1,1],[4.5,1.08,-10],[3,1.55,-17],[5,2.52,-24],[10,3.8,-32],[8,5.75,-42],
  [5,7.44,-51],[8,10.36,-61],[15,13.4,-70],[18,16.3,-79],[16,19.1,-89],
  [12,22.3,-98],[14,24.65,-107],[19,26.42,-116],[19,26.75,-122],[16,26.816,-126],
  ...[48,46,44,41].map(t=>{const [x,z]=citadel.span.at(t,0);return [x,citadel.deck(t),z]})
 ].map(p=>V(...p)));
 const samples=curve.getSpacedPoints(86),rows=new Map();
 for(let k=1;k<samples.length;k++){
  const a=samples[k-1],b=samples[k],dx=b.x-a.x,dz=b.z-a.z;
  const segment={a,b,dx,dz,inv:1/(dx*dx+dz*dz)};
  for(let i=floor(min(a.z,b.z)-12);i<=max(a.z,b.z)+12;i++){
   if(!rows.has(i))rows.set(i,[]);
   rows.get(i).push(segment);
  }
 }
 function nearest(x,z,grade=false){
  if(x< -10||x>33||z< -139||z>10)return grade?null:30;
  let best=144,height;
  for(const {a,b,dx,dz,inv} of rows.get(floor(z))||[]){
   const u=x-a.x,v=z-a.z,t=clamp((u*dx+v*dz)*inv,0,1);
   const d=(u-t*dx)**2+(v-t*dz)**2;
   if(d<best){best=d;height=mix(a.y,b.y,t)}
  }
  if(!grade)return sqrt(best);
  return height==null?null:[sqrt(best),height];
 }
 return {samples,nearest};
})();

function castleGround(x,z,y){
 if(z> -4)return y;
 if(z< -60&&x<3&&x> -95){
  const [u,v]=citadel.nave.local(x,z);
  // A shelf supports the whole nave and both transepts, including the
  // projecting buttresses. Feather its margins into the rock and riverbed.
  const pad=min(max(abs(u)-16,-33-v,v-10.7),max(abs(u)-24.6,-28-v,v+14.2));
  // Weathering cuts the rim into projecting granite shoulders. Use the
  // height field itself so these outcrops are walkable from every angle.
  const wear=noise(x*.28,z*.28)*2.5+noise(x*.56,z*.56)*1.45+noise(x/7,z/7)*3.1;
  const edge=smooth(.15,11.3,pad+wear*smooth(0,4,pad));
  y=mix(25.93,y,edge)+wear*1.52*edge*(1-edge);
 }
 if(z< -70){
  const [i,j]=citadel.span.local(x,z);
  const ledge=max(-14-i,i-1,abs(j)-5.35);
  y=mix(25.93,y,smooth(0,5,ledge));
  // The keeper's lodge sits on the eastern lip. Leave daylight under the
  // four arches and a flush, level threshold at the end of the apron.
  const gate=max(37-i,i-45,abs(j)-4.5);
  y=mix(26.63,y,smooth(0,6,gate));
  if(i>=43&&i<=47&&abs(j)<3)y=mix(y,citadel.deck(44),smooth(43,44,i));
 }
 const route=ascent.nearest(x,z,true);
 if(route){
  const [d,h]=route;
  y=mix(y,h,(1-smooth(2.82,11.8,d))*smooth(4,16,-z)*smooth(.1,3.3,shore(x,z)));
 }
 if(z< -110&&x>2&&x<14){
  const [i,j]=citadel.span.local(x,z);
  if(i>=37&&i<=44&&abs(j)<2)y=min(y,citadel.deck(i)-.16*(1-smooth(43.2,44,i)));
 }
 return y;
}
function castleClear(x,z){
 if(z>=-60)return false;
 const [i,j]=citadel.span.local(x,z);
 if(i>=-16&&i<=47&&abs(j)<7)return true;
 const [u,v]=citadel.nave.local(x,z);
 return abs(u)<26&&v>=-35&&v<13;
}
function castleRoof(x,z){
 if(z>=-60)return false;
 return citadel.inside(...citadel.nave.local(x,z))||citadel.gate(...citadel.span.local(x,z));
}
function castleHeight(p){
 const [i,j]=citadel.span.local(p.x,p.z);
 // Footing updates once per frame. An 8× sprint can cross six stair
 // treads between updates, so test against the landing on the solid stairs.
 if(citadel.onDeck(i,j)){
  const top=citadel.deck(i);
  if(p.y>=(i<0?citadel.y-.3:top-max(.85,(4-i)*.47)))return top;
 }
 if(citadel.floor(...citadel.nave.local(p.x,p.z)))return citadel.y+.25;
 return elevation(p.x,p.z);
}
function castleArea(p){
 const [i,j]=citadel.span.local(p.x,p.z);
 if(citadel.onDeck(i,j)&&p.y>=citadel.deck(i)-1.5)return i<0?stronghold:highBridge;
 if(citadel.floor(...citadel.nave.local(p.x,p.z)))return stronghold;
 return null;
}
function castleCamera(p,ray,target,want){
 want=realmCamera([],p,ray,target,want);
 if(p.z> -60)return want;
 // Clip against the rising stair treads when looking downhill and keep
 // the trailing camera below the lintels as it passes through either arch.
 for(let d=.16;d<want;d+=.14){
  const x=p.x+ray.x*d,z=p.z+ray.z*d,y=target.y+ray.y*d;
  const [i,j]=citadel.span.local(x,z);
  if(citadel.onDeck(i,j)&&p.y>24.9){
   const f=citadel.deck(i);
   if(y<f+.2||citadel.gate(i,j)&&y>f+3.3)return d;
  }
  const [u,v]=citadel.nave.local(x,z);
  if(abs(u)<2.33&&abs(v)<.69&&y>citadel.y+3.79)return d;
 }
 return want;
}

// Coordinates are in metres. The plateau at either end of the span and
// the inn foundation blend into the same sampled terrain used for walking.
const riverX=z=>-10+smooth(6,34,abs(z-3))*(3.6*sin(z*.128)+1.2*sin(z*.34));
const shore=(x,z)=>abs(x-riverX(z))-(5.6+.58*sin(.53*z)+.27*sin(z*1.1));
function lane(z){
 if(z< -6){
  const pts=ascent.samples;
  for(let i=1;i<pts.length;i++){
   const a=pts[i-1],b=pts[i];
   if(b.z<=z)return mix(a.x,b.x,(z-a.z)/(b.z-a.z));
  }
  return 16;
 }
 const path=z>12?4*cos((z-12)*.115)+1.7*sin((z-12)*.224):4+1.5*sin((12-z)*.117);
 // Pull the remote bends inland on the broad sloping banks.
 const inland=riverX(z)+11.6+smooth(37,71,abs(z))*3.8;
 return mix(path,max(path,inland),smooth(28,38,z)+smooth(8,21,-z));
}
function road(x,z){
 const west=3+smooth(0,20,-x-19)*(7*sin((x+19)*.132)-.17*(x+19));
 const spur=abs(z-11.9+.235*(x-6));
 return min(z< -6?ascent.nearest(x,z):abs(x-lane(z)),max(abs(z-west),x-4),max(spur,x-9,3-x));
}
function foundation(x,z){
 const r=shore(x,z),d=hypot(x-11,z-6);
 const knoll=1.48*smooth(12,31,z)*(1-smooth(5,28,abs(x)));
 const hills=smooth(16,90,hypot(x,z))*(7.4+5*noise(x/26,z/27)+4*noise(x/12,z/20));
 const bluff=smooth(55,105,-z)*(20+9*noise(x/15,z/22));
 const terrace=hypot((x+47)*.77,z+98);
 const keep=25*(1-smooth(16,42,terrace));
 const ridge=smooth(95,180,hypot(x,z))*(21+19*noise(x/21,z/21)+8*noise(x/7,z/9))*(1-.65*smooth(0,30,-z)*(1-smooth(5,42,abs(x+55))));
 const roughness=noise(x/2,z/2)*.31+noise(x/7,z/8)*.88;
 const grade=1+(knoll+hills+max(keep,bluff)+ridge+roughness*smooth(1.6,6,road(x,z)))*
  smooth(7.5,15,d)*smooth(0,7,max(abs(x+10)-10,abs(z-3)-4));
 // Broader shoulders on the high river reaches prevent a sheer cut to the water.
 const bank=smooth(-1.6,2.4+smooth(11,45,abs(z-3))*min(30,grade*1.52),r);
 return castleGround(x,z,mix(-1.95+.38*noise(x/4,z/3),grade,bank));
}
function nearHouse(x,z){
 const a=-.44,u=x-11,v=z-6;
 return abs(u*cos(a)-v*sin(a))<5.55&&abs(u*sin(a)+v*cos(a))<4.6;
}
const burial={name:'Crow Rest',x:-27,z:-12,r:7,saveId:'crow-rest',build:buildChurchyard};
const inYard=(x,z)=>abs(x-burial.x)<6.3&&abs(z-burial.z)<7.46;
function trail(x,z){
 const branch=max(-14-z,z-3,abs(x+27-4.1*smooth(-6,3,z))*1.77);
 return min(road(x,z),branch);
}
function pad(x,z,y){
 // Feather the footing into the rise at the head of the path.
 return mix(2.06,y,smooth(0,2.4,max(abs(x+27)-2.84,abs(z+16.3)-2.45)));
}
const bareSlope=(x,z)=>z< -50&&(castleClear(x,z)||hypot(elevation(x,z+1)-elevation(x,z-1),elevation(x+1,z)-elevation(x-1,z))>1.3);
const moor={
 water:{x:-10,z:0,width:36,depth:570,flow:'vec2 q=vec2(p.x+.29*sin(.48*p.y),p.y-seconds*.86);'},
 underRoof,relief:foundation,siteGround:pad,gradeLandmarks(){},riverX,
 pathMask:(x,z)=>smooth(1,2.3,trail(x,z)),roadDistance:road,footpath:trail,
 forestCover:(x,z)=>.56+.4*noise(x/53,z/41),wetland:(x,z)=>1-smooth(0,4,abs(shore(x,z))),
 pineBelt:()=>1,shoreline:(x,z)=>max(0,shore(x,z)),
 clearing:(x,z)=>nearHouse(x,z)||(abs(x+27)<8&&abs(z+12)<8)||(z>-11&&z<34&&x>-26&&x<20)||shore(x,z)<2||castleClear(x,z)||(z< -56&&z>-93&&x<12&&x> -65),
 gardenAt:(x,z)=>!bareSlope(x,z)&&!nearHouse(x,z)&&!(abs(x+27)<2.43&&abs(z+16.3)<2.26)&&shore(x,z)>-.1&&!(z>21&&z<34&&abs(x)<4.2),
 landmarkAt:(x,z)=>nearHouse(x,z)||inYard(x,z)||bareSlope(x,z),shoals:()=>[-55,-30,-7,14,32,55].map(z=>[riverX(z),z,true]),
 placeWildlife(place){place('deer',33,28,'deer');place('fox',-35,25,'fox')}
};
// The low saddles on each side meet the arch just above the waterline.
function footHeight(p){
 if(p.z< -60)return castleHeight(p);
 const u=p.x+10;
 if(abs(u)<=9&&abs(p.z-3)<2.13&&p.y>=.48)return gothicDeck(u);
 return elevation(p.x,p.z);
}
function crossing(){
 const g=group(world,-10,0,3);
 g.name=bridge;
 gothicBridge(g);
}
// Gravel and fallen leaves use the exact sampled road surface. All of
// the small pieces along the roads share a single draw and no collision.
function roadEdges(){
 const pos=[],colors=[],idx=[],rng=worldRandom('verge');
 function piece(x,z,size,a,leaf){
  const k=pos.length/3,shade=C(leaf?pickLocal([0xc78128,0x974422,0xa53827,0xd19340]):pickLocal([0x745e4c,0x938271,0x775f4b,0x54504a]));
  const w=size*(leaf?.46:.76);
  for(const [u,v,h] of [[-.85,0,0],[.12,.9,.03],[1,0,0],[-.12,-1,0],[0,0,leaf?.17:.51]]){
   const X=x+size*u*cos(a)+w*v*sin(a),Z=z-size*u*sin(a)+w*v*cos(a),f=h>.1?1.18:.63;
   pos.push(X,elevation(X,Z)+.009+size*h,Z);
   colors.push(f*shade.r,f*shade.g,f*shade.b);
  }
  for(let i=0;i<4;i++)idx.push(k+4,k+i,k+(i+1)%4);
 }
 function pickLocal(items){return items[floor(rng(0,items.length))]}
 for(let i=0;i<1140;i++){
  const z=rng(-49,59),x=lane(z)+rng(-4,4);
  if(nearHouse(x,z)||shore(x,z)<.7||road(x,z)<1.52&&rng()<.89)continue;
  const leaf=rng()<.57;
  for(let j=0;j<(leaf?7:4);j++){
   const u=x+rng(-.38,.38),v=z+rng(-.36,.36);
   if(!nearHouse(u,v))piece(u,v,rng(.026,.12),rng(0,TAU),leaf);
  }
 }
 const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
 mesh(world,geo(pos,idx,null,colors),material,0,0,0,false).name='Road gravel and leaves';
}
function riverRocks(){
 const g=group(world),draw=worldRandom('banks');
 // Low outcrops break up the reflection, leaving the central channel open.
 for(const [x,z,r,h] of [[-13.8,13.3,1.3,.52],[-12.8,13.6,.65,.29],[-14.3,14.4,.74,.38],
    [-6.83,10.95,.73,.265],[-6.35,11.44,.425,.17],[-12.83,17,.51,.187],[-8,18.3,.76,.29]]){
  const y=elevation(x,z);
  if(y>h)continue;
  const rock=ball(g,weatheredMaterial('granite',0x8c939e),x,y*.55,z,r,h-y*.62,r*.76,rough);
  rock.rotation.y=x;
  solid(g,x,z,r*1.35,r*1.13,h-y,false).base=y;
 }
 for(let i=0;i<460;i++){
  const z=draw(-85,86),sign=draw()<.5?1:-1;
  if(abs(z-3)<3.75)continue;
  const x=riverX(z)+sign*draw(3.55,7.77),y=elevation(x,z);
  if(road(x,z)<2.45)continue;
  const w=draw(.15,1.17);
  const a=ball(g,weatheredMaterial('granite',pick([0x969da7,0x6a7280,0xb3b6b5])),x,y-.21,z,w,w*draw(.66,1.16),w*draw(.72,1.23),rough);
  a.rotation.set(draw(-.5,.5),draw(0,6),draw(-.52,.52));
  if(w>.81&&y>-.5)solid(g,x,z,w*1.18,w*1.18,w,false);
 }
 greywaterFlow(g.children);
 pack(g);
}

// Keep the decorative rock silhouettes behind the playable valley.
// The faces on the approach follow the walkable terrain grid below.
function escarpment(){
 const draw=worldRandom('Blackthorn cliffs'),pos=[],idx=[],uv=[],col=[];
 function vertex(x,y,z,u,v,tone,f){
  pos.push(x,y,z);uv.push(u,v);col.push(tone.r*f,tone.g*f,tone.b*f);
 }
 function join(stride){
  const k=pos.length/3-1;
  idx.push(k-stride-1,k-stride,k,k-stride-1,k,k-1);
 }
 // Close the view up the river with a more distant saddle. The lower
 // centre leaves clear sky around the spires, the gate and the moon.
 const granite=C(0x9caab5),n=220,wings=worldRandom('Blackthorn foothills');
 for(let j=0;j<=7;j++)for(let i=-40;i<=n+40;i++){
  const u=i*1.72-189,t=j/7,fold=noise(u*.16,15);
  const peak=51+smooth(27,98,abs(u+10))*(15+18*noise(u/23,17))+6*noise(u/9,12)+2.7*fold;
  const rng=i<0||i>n?wings:draw,edge=smooth(137,255,abs(u));
  const x=u+3.1*t+rng(-.4,.4),y=mix(-8,peak*(1-edge),t)+rng(-1.3,1.3);
  const z=-175-35*t+67*edge+11*noise(u*.033,2)+5*fold+rng(-1.6,1.6);
  vertex(x,y,z,x/11,(y+.31*x)/8,granite,(.65+.32*fold+.67*t)*rng(.8,1.22));
  if(i>-40&&j)join(n+81);
 }
 // Slabs flare into the scree. A recessed seam under each chipped lip
 // gives the rock a dark split that still reads at the far end of the road.
 function slab(x,z,top,w,d,lean,spur=false){
  const angle=draw(0,6),tilt=draw(-.27,.28),tone=C(0x858693).lerp(C(0xcebead),draw());
  const sides=7;
  const edges=Array.from({length:sides},(_,i)=>{
   const a=angle+i*TAU/sides+draw(-.19,.19);
   return [sin(a)*w*draw(.81,1.2),cos(a)*d*draw(.87,1.16),draw(.57,1.35)];
  });
  const split=draw(.54,.77),rings=[[0,1.52,.46],[split-.12,1.13,.87],[split,.89,.53],[split+.034,1.01,.98],
   [spur?.87:.93,spur?.76:.9,.85],[1,spur?.19:.51,1.25]];
  for(const [j,[t,r,light]] of rings.entries())for(let i=0;i<=sides;i++){
   const [a,b,f]=edges[i%sides],q=r+.084*sin(b+j*2.7);
   const X=x+a*q+lean*(1-t),Z=z+b*q+1.5*(1-t);
   const Y=mix(-3,top,t)+t*(tilt*a-.31*b+.51*sin(2*a+j));
   vertex(X,Y,Z,(w+d)*.47*i/sides,(Y+.29*X-.18*Z)/5,tone,light*f);
   if(i&&j)join(sides+1);
  }
  // Map the cap from above. Reusing the wrapped side UVs would stretch a seam across it.
  const cap=pos.length/3;
  for(let i=0;i<sides;i++){
   const k=3*(cap-sides-1+i),X=pos[k],Y=pos[k+1],Z=pos[k+2];
   vertex(X,Y,Z,X/5,Z/5,tone,.92);
  }
  for(let i=1;i<sides-1;i++)idx.push(cap,cap+i,cap+i+1);
 }
 // Beyond the map, the spurs break up the skyline on both shoulders.
 for(const side of [-1,1])for(let i=0;i<30;i++){
  const x=side*draw(28,173),z=draw(-218,-176);
  const y=elevation(x,z),h=draw(2,9)*smooth(20,41,y)*smooth(13,44,abs(x));
  slab(x,z,y+h,draw(5,13),draw(6,12),-side*9,true);
 }
 // Fractured granite ribs are rooted below the hillside and taper into
 // the turf below the curtain wall. The road and bridge landing stay clear.
 for(let i=0;i<19;i++){
  const [x,z]=citadel.nave.at(-18+i*1.72,draw(12.6,15.2));
  const y=elevation(x,z),r=draw(1.03,1.52);
  if(y<7||shore(x,z)<4)continue;
  const h=min(25.74,y+draw(1.1,3.8));
  slab(x,z,h,r,1.14*r,.31);
  solid(world,x,z,1.97*r,2.1*r,h,false).maxFeet=h+.38;
 }
 const map=assets3[weatheredMaterial('granite')[1]],stone=new T.MeshPhongMaterial({map,vertexColors:true,side:T.DoubleSide});
 applyFinish(stone,map);stone.specular.setHex(0x282e37);
 mesh(world,geo(pos,idx,uv,col),stone,0,0,0,false).name='Greywater granite';

 // The valley streams in 48 m tiles. Fade ground-dependent details before
 // their host tiles drop out of view, including on the shortest draw range.
 const horizon={value:0};
 animations.push(()=>horizon.value=graphics.settings.distance-tileWidth*.8);
 function surfaceLayer(shape,options,name){
  const m=new T.MeshLambertMaterial({vertexColors:true,...options});
  m.onBeforeCompile=s=>{
   s.uniforms.horizon=horizon;
   s.vertexShader='uniform float horizon;\n'+s.vertexShader.replace('#include <color_vertex>',
    '#include <color_vertex>\n vColor.a*=1.-smoothstep(horizon-13.,horizon,distance(position.xz,cameraPosition.xz));');
  };
  mesh(world,shape,m,0,0,0,false).name=name;
 }
 // Walkable banks use the valley grid and its exact triangle diagonal.
 // Feather granite over the steep faces, keeping paths and shelves clear.
 const cliff=[],face=[],grain=[],shade=[];
 for(const [left,right,back,front] of [[-60,28,-98,-35]]){
  const step=right-left+1;
  for(let j=back;j<=front;j++)for(let i=left;i<=right;i++){
   const x=i*cell,z=j*cell,y=elevation(x,z),k=cliff.length/3;
   const dx=elevation(x+1,z)-elevation(x-1,z),dz=elevation(x,z+1)-elevation(x,z-1);
   const edge=smooth(0,3,min(i-left,j-back,right-i,front-j));
   const a=edge*smooth(1.05,2.4,hypot(dx,dz))*smooth(1.5,2.7,road(x,z));
   const f=.23+.47*abs(noise(x/2,z/4))+.09*noise(x/5,z/2);
   cliff.push(x,y,z);
   // Project along each bank so vertical walls retain a rocky grain.
   grain.push((right<0?x-z*.61:z+x*.3)/7+.21*noise(x/4,z/5),(y+.35*x-.28*z)/4+.17*noise(x/2,z/3));
   shade.push(f,f*.94,f*.91,a*.8);
   if(i>left&&j>back&&(a||shade[4*k-1]||shade[4*(k-step)+3]||shade[4*(k-step)-1]))
    face.push(k-step-1,k-1,k-step,k-step,k-1,k);
  }
 }
 const mantle=geo(cliff,face,grain);
 mantle.setAttribute('color',new T.Float32BufferAttribute(shade,4));
 surfaceLayer(mantle,{map,transparent:true,depthWrite:false,polygonOffset:true,
  polygonOffsetFactor:-1,polygonOffsetUnits:-1},'Greywater granite • slope');

 // Four silhouettes, each drawn once into a narrow atlas. Crossing two
 // planes per spruce keeps the ragged crowns visible from either bank.
 const trees=worldRandom('Blackthorn ridge'),needles=texture(512,256,c=>{
  c.lineCap='round';
  function twig(x,y,u,v,width,ink){
   c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.lineWidth=width;c.strokeStyle=ink;c.stroke();
  }
  for(let i=0;i<4;i++){
   const x=64+128*i;
   twig(x,6,x,255,5,'#615145');
   for(let j=0;j<52;j++){
    const t=1-j/52,y=9+t*193;
    for(const s of [-1,1]){
     const w=s*(2+pow(t,.74)*trees(24,52)),drop=4+trees(.24,.76)*abs(w);
     const ink=trees()<.54?'#38534e':'#547265';
     twig(x,y,x+w,y+drop,3+6*t,'#223b37');
     for(let k=0;k<8;k++){
      const u=k/8,a=x+w*u,b=y+drop*u;
      twig(a,b,a+w*.17,b+trees(4,13),trees(2,5),ink);
     }
    }
   }
  }
 },false);
 // The valley can reuse the same four cuts for its far tiles. Three
 // crossing faces with distinct outlines keep distant groves irregular.
 const posFar=[],faceFar=[],uvFar=[];
 for(let i=0;i<3;i++){
  const a=PI*i/3;
  for(const t of [0,1])for(const s of [-1,1]){
   posFar.push(s*.219*cos(a),t,s*.219*sin(a));
   uvFar.push(i*.25+(s+1)*.125,t);
  }
  const k=4*i;
  faceFar.push(k,k+1,k+3,k,k+3,k+2);
 }
 moor.distantPine={geometry:geo(posFar,faceFar,uvFar),
  material:new T.MeshLambertMaterial({map:needles,side:T.DoubleSide,alphaTest:.39}),get range(){return graphics.settings.foliage===34?55:68}};
 const p=[],tex=[],colors=[],faces=[];
 function pine(x,y,z,h){
  const angle=trees(0,PI),w=h*trees(.19,.28),u=floor(trees(0,4))/4,tint=trees(.73,1.34);
  for(const a of [angle,angle+PI/2]){
   const k=p.length/3;
   for(const t of [0,1])for(const s of [-1,1]){
    p.push(x+s*w*cos(a),y-.54+t*h,z+s*w*sin(a));
    tex.push(u+(s+1)*.125,t);
    const f=tint*(.31+.93*t);
    colors.push(f,f,f,1);
   }
   faces.push(k,k+1,k+3,k,k+3,k+2);
  }
 }
 for(let i=0;i<285;i++){
  const x=trees(-170,170),z=trees(-172,-81);
  for(let j=0;j<7;j++){
   const a=x+trees(-7,7),b=z+trees(-4,4),y=elevation(a,b);
   if(y<3||y>trees(36,52)||max(abs(a),abs(b))<mapLimit+5)continue;
   if(abs(elevation(a+1,b)-elevation(a-1,b))>3.1)continue;
   pine(a,y,b,trees(3.2,10.6));
  }
 }
 const grove=geo(p,faces,tex);
 grove.setAttribute('color',new T.Float32BufferAttribute(colors,4));
 surfaceLayer(grove,{map:needles,alphaTest:.39,side:T.DoubleSide},'Ridge spruces');
}

// The road follows the eastern shore. Keep the two opening trees off the
// lane and sweep their low branches toward the edges of the camera view.
function crowWood(){
 const wood=gothicWood();
 for(const tree of [
  [-3.05,26.42,1,0,.88],[8.65,23.95,.99,3.2,2.35],
  [-20.8,8.5,.9,.42],[-31,-3.3,.73,1.32],[-25,-22,.83,-.68],
  [-37,-22,1.12,3.9],[-42,-13,.72,1.45],[23,13,.83,-2.36],
  [18,-6,1.06,2.4],[10,42,1.07,.75]
 ])wood.oak(...tree);
 wood.spruce([
  [-23,-24,11.3],[-20.8,-23,8.6],[-36,-24,13.4],[-41,-21,12.4],
  [-36,-31,10.4],[-30,-33,8.6],[-21,-42,10.2],[-24,-46,11.4],[-30,-51,9.3],
  [22,-11,11.7],[17,-12,9.2],[25,3,14.1],[21,8,11.6],[22,10,7.8],
  [-26,10,13.1],[-24,14,9.3],[-22,16,11.2],[-26,16,7.4],
  [-32,30,10.5],[-25,27,13.4],[-23,23,11.8],[-29,19,14.6]
 ]);
 for(const rock of [
  [3.28,26.16,.47,.29,.45],[3.77,26.41,.4,.19,.31],[2.67,25.96,.28,.16,.28],
  [-2.34,26.72,.66,1.38,.59],[-2.25,25.9,.45,.53,.58],[-2.85,25.1,.69,.76,.55],
  [6.8,24.8,.85,.58,.67],[7.65,23.97,.94,.81,.82],[-20.4,9.7,.94,.69,.82],
  [-27.4,-20.4,1.12,.8,1.36],[-36.5,-21.2,.82,.59,1.12]
 ])wood.crag(...rock);
 for(const log of [
  [-23.8,9.9,4.52,1.24],[-30.4,-19.35,3.6,1.84],[-40,-24,3.9,-1.19],
  [20.7,17,4.64,.8],[7.2,25,3.8,1.99],[-28.4,24,3.7,2.65]
 ])wood.deadfall(...log);
 for(const bush of [
  [3.71,26.62,.76],[4.32,26.31,.86],[2.71,26.64,.52],[2.24,26.86,.42],
  [-1.48,20.18,.49],[-1.78,19.65,.45],[-1.46,15.08,.44],[-1.75,9.33,.51],
  [-31.96,-8.19,.47],[-31.88,-7.98,.59],[-22.1,-13.93,.62],[-22.1,-14.5,.57],
  [-2.07,26.71,1.43],[-1.9,25.98,1.09],[-2.17,25.12,.66],[-2.46,24.17,.73],
  [5.64,25.52,1.03],[6.05,24.82,1.08],[6.82,24.17,.76],[7.53,23.4,1.02],
  [-18.84,8.25,1.14],[-18.51,7.58,.81],[-21.74,7.86,.97],[-22.52,8.4,.84],
  [-29.64,-19.53,.91],[-28.79,-20.21,.66],[-27.19,-21.17,1.08],[-25.51,-21.66,.86],
  [-25.37,-22.87,.88],[-36.48,-20.82,.77],[-36.12,-20.26,1.16],[-36.5,-19.73,.65]
 ])wood.thorn(...bush);
 const rng=worldRandom('crow wood thickets');
 for(let i=0;i<42;i++){
  const x=rng(-52,38),z=rng(-41,45);
  if(x>-17&&x<18&&z>-11&&z<34||x>-36&&x<-18&&z>-20&&z<-4)continue;
  for(let j=0;j<3;j++){
   const u=x+rng(-1.3,1.3),v=z+rng(-1.3,1.3);
   if(road(u,v)>3.4&&shore(u,v)>2&&elevation(u,v)>.18&&hypot(u+39,v+17)>2)wood.thorn(u,v,rng(.53,1.09));
  }
 }
 // Short, wind-bent spruces root in the irregular shelves below the walls.
 const grove=[],slope=worldRandom('Citadel hillside');
 for(let i=0;i<80;i++){
  const [x,z]=citadel.nave.at(slope(-22,19),slope(11.9,19.5));
  const y=elevation(x,z);
  if(y<3||y>26||hypot(elevation(x+.6,z)-elevation(x-.6,z),elevation(x,z+.6)-elevation(x,z-.6))>1.3||castleClear(x,z)||shore(x,z)<2||
    grove.some(([a,b])=>hypot(a-x,b-z)<2.7))continue;
  const h=slope(2.42,5.57);
  grove.push([x,z,h]);
  wood.thorn(x,z,.64);
 }
 for(let i=0;i<76;i++){
  const q=ascent.samples[floor(slope(22,74))];
  const x=q.x+slope(4,8),z=q.z+slope(-2,2);
  if(road(x,z)<4||castleClear(x,z))continue;
  if(i%4===0)wood.crag(x,z,slope(.82,1.67),slope(.87,2.1),slope(.8,1.43));
  else wood.thorn(x,z,slope(.65,1.3));
 }
 if(grove.length)wood.spruce(grove);
 wood.finish();
}

// The gate, paths, stoop and graves are kept clear. On steeper banks each
// clump has a separate soil sample so the bottom of the stem remains planted.
function riverMeadow(){
 const rng=worldRandom('greywater heath'),rush=[],sedge=[],fern=[];
 const choose=a=>a[floor(rng(0,a.length))];
 for(let i=0;i<1220;i++){
  const z=rng(-36,51),s=rng()<.5?1:-1;
  let x=lane(z)+s*rng(1.97,4.7);
  if(i<440)x=riverX(z)+s*rng(5.1,10.8);
  else if(i<910)x=rng(-46,31);
  if(noise(x*.45,z*.36)<-.52)continue;
  const bank=shore(x,z),d=trail(x,z);
  if(d<1.91||bank<.27||nearHouse(x,z)||z>28&&z<32&&abs(x)<1.9)continue;
  const sedges=d<2.86||rng()<.54;
  const r=bank<2.46?rush:sedges?sedge:fern;
  const size=r===rush?rng(.36,.86):r===sedge?rng(.16,.42):rng(.44,.9);
  const c=choose(r===fern?[0x4f7445,0x897440,0x63814d]:r===rush?[0x96905b,0x637748,0x899052]:[0xa39358,0xb79c70,0x776b43,0x82934c,0x748454]);
  for(let j=0;j<(r===fern?1:4);j++){
   const u=x+rng(-.47,.47),v=z+rng(-.55,.55),y=elevation(u,v);
   if(y<-.085||trail(u,v)<1.82||nearHouse(u,v)||abs(u+27)<2.78&&abs(v+16.3)<2.6)continue;
   if(abs(u+10)<9.7&&abs(v-3)<2.9||inYard(u,v)&&abs(u+27)<1.55)continue;
   r.push([u,y,v,size*rng(.74,1.17),c]);
  }
 }
 for(let i=0;i<142;i++){
  const z=rng(18,30),x=lane(z)+(i%2?1:-1)*rng(1.73,3.9);
  if(shore(x,z)<.31||trail(x,z)<1.76)continue;
  sedge.push([x,elevation(x,z),z,rng(.22,.49),choose([0xa48d53,0x75914c,0x996c40])]);
 }
 gothicVerge('rush',rush);gothicVerge('sedge',sedge);gothicVerge('bracken',fern);
}

// Bake standing wakes at the actual waterline, before the granite is packed.
// R holds the breaking crest and its trailing fans. G bends the current around
// the obstacle. Ten samples per metre cover the whole playable reach.
function greywaterWakes(rocks){
 const w=280,h=1800,field=new Uint8Array(w*h*2);
 for(let i=1;i<field.length;i+=2)field[i]=128;
 function wake(x,z,a,b,strength){
  const tail=1+3.1*a,width=a+.74+tail*.34;
  for(let j=max(0,floor((z-b-.64)*10+h/2));j<min(h-1,(z+b+tail)*10+h/2);j++){
   const v=(j+.5-h/2)/10-z,drift=max(0,v)/tail;
   for(let i=max(0,floor((x+10-width)*10+w/2));i<min(w-1,(x+10+width)*10+w/2);i++){
    const u=(i+.5-w/2)/10-10-x,k=(j*w+i)*2;
    const edge=sqrt((u/a)**2+(v/b)**2)-1;
    const bow=1-smooth(.015,.39,abs(edge)*min(a,b));
    const gap=abs(abs(u)-a-max(0,v)*.28);
    const fan=(1-smooth(.02,.23+.46*drift,gap))*smooth(-.2,.3,v)*(1-smooth(.12,1,drift));
    const crest=strength*max(bow*(1-.53*smooth(-.1,b,v)),fan*.76);
    const bend=-u/(a+.35)*(1-smooth(-.16,.83,edge*min(a,b)))*.57;
    field[k]=max(field[k],round(255*crest));
    if(abs(bend)*127>abs(field[k+1]-128))field[k+1]=round(128+127*clamp(bend,-1,1));
   }
  }
 }
 // The bank stones use unindexed, triangular dodecahedra. Slice their
 // transformed edges at the river surface to skip dry and submerged rocks.
 const bounds=new T.Box3(),points=[V(),V(),V()],hit=V();
 for(const rock of rocks){
  const p=rock.geometry.attributes.position;
  rock.updateMatrix();bounds.makeEmpty();
  for(let i=0;i<p.count;i+=3){
   for(let j=0;j<3;j++)points[j].fromBufferAttribute(p,i+j).applyMatrix4(rock.matrix);
   for(let j=0;j<3;j++){
    const a=points[j],b=points[(j+1)%3];
    if((a.y>waterLevel)!==(b.y>waterLevel))
     bounds.expandByPoint(hit.lerpVectors(a,b,(waterLevel-a.y)/(b.y-a.y)));
   }
  }
  if(bounds.isEmpty())continue;
  const {min:lo,max:hi}=bounds,a=(hi.x-lo.x)*.5,b=(hi.z-lo.z)*.5;
  if(min(a,b)>.06)wake(lo.x+a,lo.z+b,a,b,smooth(.05,.4,a));
 }
 // The arch meets the river 6.5 m either side of the centre line.
 for(const side of [-1,1]){
  wake(-10+side*6.67,1,.54,.35,.68);
  wake(-10+side*6.44,5.1,.4,.32,.82);
 }
 const map=new T.DataTexture(field,w,h,T.RGFormat);
 map.magFilter=map.minFilter=T.LinearFilter;map.needsUpdate=true;
 return map;
}

function greywaterFlow(rocks){
 const wakes=greywaterWakes(rocks);
 // Warp the shared current around each bank stone and shelter the bridge.
 moor.water.finish=s=>{
  s.uniforms.wakes={value:wakes};
  s.fragmentShader='uniform sampler2D wakes;\n'+s.fragmentShader.replace('/*WATER_STREAM*/',`
   stream=mix(q,p-vec2(0.,seconds*.86),.65);
  `).replace('/*WATER_NORMAL*/',`
   vec2 bank=vec2(p.x+10.,p.y)+.22*(swell.rg-.5)+.28*(swell.b-.5);
   vec2 wake=texture2D(wakes,bank/vec2(28.,180.)+.5).rg;
   stream.x+=(wake.g-.502)*.91;
   roughness+=.11*wake.r;
   shelter=1.-smoothstep(1.95,2.4,abs(p.y-3.));
  `).replace('/*WATER_FOAM*/',`
   // Let bands of bubbles shear apart as they drift downstream.
   float boil=smoothstep(.43,.64,fleck+.18*(wake.r-.5));
   float spray=smoothstep(.62,.85,fleck)*smoothstep(.1,.24,lace.r-.5);
   foam=max(foam*(.11+.53*boil),wake.r*(.03+.97*boil));
   foam=min(1.,foam+(.07+.4*wake.r)*spray);
   tint*=vec3(.65,.62,.86)*(.8+.38*swell.b-.25*shelter);
  `).replace('#include <opaque_fragment>',`
   diffuseColor.a=min(1.,diffuseColor.a+.12*smoothstep(.25,1.9,depthM));
   outgoingLight+=mix(vec3(.16,.23,.29),vec3(.34),daylight)*foam*(.11+.89*lace.a);
   #include <opaque_fragment>
  `);
 };
}

// The camera can shelter under the eaves while the weather continues outside.
// Keep the little spray pairs on the surface they struck (including the deck).
function lanternShowers(){
 const rng=worldRandom('rain spray');
 const points=[],rates=[];
 for(let i=0;i<1950;i++){
  const z=rng(-19,34);
  let x=lane(z)+rng(-2.3,2.4),v=z,y;
  if(i>=1690){
   const a=rng(.7,37.4);
   [x,v]=citadel.span.at(a,rng(-1.13,1.13));y=citadel.deck(a);
  }else if(i>=1360){
   const q=ascent.samples[floor(rng(10,78))];
   x=q.x+rng(-1.59,1.59);v=q.z+rng(-.54,.54);
  }else if(i<235){
   x=rng(-18.86,-1.13);v=rng(1.25,4.75);
   y=gothicDeck(x+10)+.014;
  }else if(i<486){
   x=rng(3,10.6);v=11.9-.235*(x-6)+rng(-1.78,1.78);
  }else if(i<733){
   x=rng(-31,-19.2);v=rng(-12,5);
   if(trail(x,v)>1.67)continue;
  }
  if(y==null){
   y=elevation(x,v);
   if(y<.03||underRoof(x,v)||abs(x+10)<9.2&&abs(v-3)<2.13)continue;
  }
  const r=rng(),k=rng(0,TAU);
  for(const s of [-1,1]){
   points.push(x,y+.01,v);rates.push(r,k,s);
  }
 }
 const spray=new T.BufferGeometry();
 spray.setAttribute('position',new T.Float32BufferAttribute(points,3));
 spray.setAttribute('rate',new T.Float32BufferAttribute(rates,3));
 const mat=new T.ShaderMaterial({
  transparent:true,depthWrite:false,
  uniforms:{clock:waterTime,cloud:skyState.cloudCover},
  vertexShader:`
   attribute vec3 rate;
   uniform float clock,cloud;
   varying float opacity;
   void main(){
    float phase=fract(clock*(.83+rate.x*.78)+rate.y*.91)*4.3;
    vec3 pos=position;
    pos.xz+=rate.z*phase*vec2(cos(rate.y),sin(rate.y))*.117;
    pos.y+=phase*(1.-phase)*(.21+.26*rate.x);
    vec4 p=modelViewMatrix*vec4(pos,1.);
    opacity=.59*cloud*(1.-smoothstep(.15,1.,phase))*(1.-smoothstep(8.,23.,-p.z));
    gl_Position=projectionMatrix*p;
    gl_PointSize=clamp(11./max(1.,-p.z),1.,3.);
   }`,
  fragmentShader:`
   varying float opacity;
   void main(){
    if(opacity<.02)discard;
    gl_FragColor=vec4(.76,.87,1.,opacity);
   }`
 });
 const splashes=new T.Points(spray,mat);
 splashes.name='Rain on paving and mud';world.add(splashes);
 animations.push(()=>splashes.visible=climate.rain>.01&&!reducedMotion.matches&&graphics.settings.foliage>34);
}
function underRoof(x,z){
 const a=-.44,u=x-11,v=z-6;
 const left=abs(u*cos(a)-v*sin(a)),front=u*sin(a)+v*cos(a);
 return castleRoof(x,z)||left<5.55&&front> -4.5&&front<(left<3.12?5.78:4.71)||abs(x+27)<2.53&&abs(z+16.3)<2.21;
}

// All coordinates and names stay local to this package.
function roadside(){
 const rails=group(world);
 rails.name='Lantern Road fence';
 gothicFence(rails,[[-1.69,8.52],[-1.87,10.75],[-1.43,12.85],[-1.48,15.11],[-1.21,17.73],[-1.39,19.96],[-1.86,21.82]].map(([x,z])=>[x,elevation(x,z),z]));
 pack(rails);
 const post=group(world,.12,elevation(.12,6.53),6.53,.39);
 post.name='Bridge signpost';
 gothicSignpost(post,[[forest,-1],[residence.name,1]]);
 gothicBats(group(world,1,20,-28),13);
}


// Lamps step up the outside of each bend. Leave room for the shoulders
// of a horse and level the masonry from the surface at each post.
function markAscent(){
 const sign=group(world,1.14,elevation(1.14,-3.4),-3.4,1.03);
 sign.name='Castle direction';
 gothicSignpost(sign,[[stronghold,1],[bridge,-1]]);
 const stone=weatheredMaterial('stone',0xb7b4ad),base=weatheredMaterial('granite',0x8c8581);
 const wayside=group(world);
 wayside.name='High road lamps';
 const pts=ascent.samples;
 function offset(i,r){
  const q=pts[i],a=pts[i-1],b=pts[i+1],d=hypot(a.x-b.x,a.z-b.z);
  const x=q.x+r*(a.z-b.z)/d,z=q.z+r*(b.x-a.x)/d;
  return [x,elevation(x,z),z];
 }
 for(const i of [9,18,26,34,41,48,55,62,69,75,80]){
  const side=i<20||i===41||i===62?1:-1;
  const [x,y,z]=offset(i,side*2.85);
  const plinth=group(wayside,x,y,z,.17*sin(i));
  for(const [w,h,l,m] of [[.62,.72,.03,base],[.43,1.24,.89,stone],[.56,.12,1.49,base],[.66,.08,1.58,stone]]){
   box(plinth,m,0,l,0,w,h,w);
  }
  solid(plinth,0,0,.57,.57,1.64);
  gothicLantern(plinth,0,1.89,0);
 }
 for(const [i,n] of [[28,9],[42,10],[55,6],[65,8]]){
  gothicFence(wayside,Array.from({length:n},(_,k)=>offset(i+k,-3.34)));
 }
 pack(wayside);
}

// The walk from the bridge passes between the gate piers and ends at the
// grille. Sample every wall joint and headstone from the rendered terrain.
function buildChurchyard(){
 const yard=group(world);
 yard.name=burial.name;
 const at=(x,z)=>[x,elevation(x,z),z];
 gothicCrypt(group(yard,...at(-27,-16.3)));
 const fence=group(yard),front=-6.66;
 for(const s of [-1,1]){
  const gate=-27+s*1.52,corner=-27+s*5.79;
  const pier=group(fence,...at(gate,front));
  for(const [m,w,y,h] of [['stone',.59,.57,1.98],['granite',.73,1.53,.152],['granite',.59,1.666,.13]]){
   box(pier,weatheredMaterial(m),0,y,0,w,h,w);
  }
  solid(pier,0,0,.634,.634,1.64);
  gothicLantern(pier,0,1.977,0);
  gothicRailing(fence,at(gate,front),at(corner,front));
  for(const [a,b] of [[front,-9.6],[-9.6,-14],[-14,-19.05]])gothicRailing(fence,at(corner,a),at(corner,b));
  gothicRailing(fence,at(corner,-19.05),at(-27,-19.05));
  for(const [i,[d,z]] of [[2.3,-9.33],[4.36,-9.89],[2.65,-11.83],[4.31,-12.49],[4.1,-15.58]].entries()){
   const marker=group(fence,...at(-27+s*d,z+.33*sin(2*i+s)),.167*cos(3*i+s));
   gothicMarker(marker,i+(s>0?5:0));
  }
 }
 pack(fence);
}

// The Crooked Lantern is the player's lodging. Keep the door pivots and chest
// lid on the unbatched root so their interaction and save state stay separate.
function buildInn(){
 const root=group(world,11,1,6,-.44),A=5,B=4;
 const shell=roomBox(root,0,0,2*A,2*B,0,6.42);
 root.name=shell.name=residence.name;
 shelters.push(shell);
 root.userData.tiers=1;
 const door=doubleDoor(root,B,1.2,true,'inn.front');
 door.privateHome=true;
 home={root,A,B,shell,door};
 gothicInn(root,shell,gothicBedroom);
 const furniture=group(root),first=spots.length;
 furnishPlayerRoom(root,furniture,A,B,true,false);
 for(const a of spots.slice(first))a.privateHome=true;
 pack(furniture);
 return home;
}

// Each district has a small steering grid. Walkers on the bridge use the
// paving for both route heights and detours. The underside is for swimmers.
function lanternFolk(){
 const hall={x:11,z:6,r:8,angle:-.44,here:(x,z)=>point(home.root,x,z)};
 const crossing={x:-10,z:3,r:14,here:(x,z)=>[x,z],
  walkHeight:(x,z)=>footHeight({x,z,y:1}),barrier:b=>b.maxFeet==null};
 const yard={x:-27,z:-12,r:10,here:(x,z)=>[x,z]};
 const innkeeper=countryResident(hall,'Anwen','Innkeeper','shopkeeper',[2.49,-.41],
  [[2.55,1.51],[.52,1.54],[-1.42,.09]],-PI/2,
  'The first loaves come out at eight. There’s always a fire in the hall.',0x773243,'anwen');
 innkeeper.closeHour=24;
 innkeeper.schedule=h=>h>=8?(h<17?['work']:['serving',innkeeper.base]):['sleep',innkeeper.bed];
 innkeeper.shift={stay:[21,31],stops:[1,2]};
 const guard=countryResident(crossing,'Garrick','Bridge watch','guard',[-2.63,3.98],
  [[-20.34,3.45],[-9.8,2.13]],-.95,
  'The cemetery path turns north on the far bank. Watch the steps at the gate.',0x3e4c69,'garrick');
 guard.body.position.y=crossing.walkHeight(...guard.base);
 guard.shift={stay:[9,17],stops:[1,2]};guard.wait=1.5;
 const keeper=countryResident(yard,'Nell','Lamplighter','civilian',[-30.26,-7.72],
  [[-28.09,-11.01],[-25.93,-10.51],[-23.74,-8.11]],.73,
  'I trim the wicks each evening. The one by the grille needs a flame from the inn.',0x506557,'nell');
 keeper.schedule=h=>h>=6&&h<10?['Off watch',keeper.base]:['Tending the lamps'];
 keeper.wait=3.33;keeper.shift={stay:[8,14],stops:[2,3]};
 carryLight(keeper);carryLight(guard);
 courtHousehold();
 assignHouseholds({watch:(_,n)=>n.saveId,innName:area=>area===hall?residence.name:null});
 // Keep Anwen's roll against the side wall, clear of the stair and fireplace.
 innkeeper.bed=hall.here(-3.64,.58);
}
function courtHousehold(){
 const sentry=countryResident(court,'Osric','Gate watch','guard',[-2.38,1.34],
  [[-10.2,5.1],[-5.7,7.44],[2.23,1.63]],.69,
  'Through the arch and past the last pair of banners. The library is on your left, the feast hall on your right.',0x773349,'osric');
 const watch=countryResident(court,'Brynn','Hall watch','guard',[3.58,-24.39],
  [[1.94,-19],[1.98,-5.24],[-3.63,-24.51]],-.36,
  'After dark you can see the lights of the inn from the terrace.',0x53334a,'brynn');
 const scribe=countryResident(court,'Iona','Keeper of records','civilian',[-15.46,-20.56],
  [[-14.64,-23.73],[-9.96,-22.42],[-14.91,-18.54]],-1.42,
  'I can hear every footstep from the bridge in here. The sound travels through the stone.',0x514464,'iona');
 scribe.schedule=h=>h>=7&&h<19?['Copying records',scribe.base]:['Checking the shelves'];
 for(const n of [sentry,watch,scribe]){
  n.body.position.y=court.walkHeight(...n.base);
  n.shift={stay:[12,23],stops:[1,2]};
 }
 carryLight(sentry);
}
function carryLight(n){
 const {parts}=n.rig,arm=parts[0],hook=group(arm.lower,0,-.335,.033);
 hoop(hook,brass,0,-.075,0,.079,.011);
 const cage=group(hook,0,-.165,0);
 cage.scale.setScalar(.66);
 const wick=gothicLantern(cage,0,-.426,0);pack(hook);
 const inv=new T.Quaternion(),vertical=new T.Quaternion();
 animations.push(t=>{
  hook.visible=n.body.visible&&!n.rig.distant&&!n.sleeping&&climate.day<.78;
  if(!hook.visible)return;
  // A weighted handle follows the hand while gravity keeps the wick upright.
  arm.upper.rotation.x=-.41;arm.lower.rotation.x=-1.24;
  arm.upper.rotation.z=arm.s*.19;
  const swing=reducedMotion.matches?0:(n.path.length ? .115 : .027)*sin(t*4.3);
  arm.lower.getWorldQuaternion(inv).invert();
  vertical.setFromEuler(new T.Euler(swing,n.body.rotation.y,.046,'YXZ'));
  hook.quaternion.multiplyQuaternions(inv,vertical);
 });
 if(n.role==='guard'&&settings.awareness?.Guard?.enabled)lanternSight(n,hook,wick);
}
function chat(n){
 if(n.awareness?.allied){
  const report={garrick:'The river crossing is secure, Your Majesty.',osric:'The gate is yours, Your Majesty. We hold it in your name.',brynn:'Your throne is safe, Your Majesty. My spear is yours.'};
  return displayMessage(n.name+' · '+n.job,report[n.saveId]||'At your service, Your Majesty.',4);
 }
 if(canTrade(n))return openShop(n);
 if(n.name==='Nell'&&done.has(1))return displayMessage(n.name,'You can see that little light all the way from the bridge.');
 if(n.name==='Garrick'&&climate.rain>.3)return displayMessage(n.name,'Cross up here. There’s a strong pull under the arch tonight.');
 displayMessage(n.name+' · '+n.job,n.line,5);
}

// The same metre coordinates drive the paving, shelter and room acoustics.
// The upper landing is quieter, while both gates remain open at either end.
function valleyAcoustics(p,place){
 const {x,y,z}=p;
 if(place.cover===home?.shell&&place.cover){
  place.zone='inn';place.reverb=y>4?.18:.34;
  if(y>4)place.shelter=.99;
  return;
 }
 if(inYard(x,z)){place.zone='graveyard';return}
 if(abs(x+10)<=9&&abs(z-3)<2.13){
  if(y>=.48)Object.assign(place,{zone:'bridge',surface:'stone',reverb:.08});
  else Object.assign(place,{zone:'river',surface:'water',shelter:.62,reverb:.64});
  return;
 }
 if(z>=-60)return;
 const [i,j]=citadel.span.local(x,z);
 if(citadel.onDeck(i,j)&&y>=citadel.deck(i)-1.5){
  const gate=citadel.gate(i,j);
  place.ceiling=citadel.deck(i)+3.8;
  Object.assign(place,{zone:i<0?'castle':'bridge',surface:'stone',roof:gate?'slate':'',shelter:gate?.59:0,reverb:gate?.59:.09});
  return;
 }
 const [u,v]=citadel.nave.local(x,z);
 if(citadel.floor(u,v)){
  const inside=citadel.inside(u,v),wing=abs(u)>13.1;
  const door=1-smooth(0,5,hypot(u,v));
  place.ceiling=citadel.y+(abs(u)<6.33?18.95:11.46);
  Object.assign(place,{zone:'castle',surface:'stone',roof:inside?'slate':'',shelter:inside?.98-door*.49:0,
   reverb:inside?(wing?.56:.87)-door*.19:.13});
  if(inside&&wing&&u>0){
   const [x,z]=citadel.nave.at(16,-22);
   place.feast={x,y:citadel.y+1.3,z};
  }
 }
}
function valleyHearths(){
 // Put the crackle at the glowing front of the grate, clear of the masonry.
 registerHearth(home.root,-2.36,.578,-2.886,8.4);
 for(const x of [-8.67,0,8.67])for(const side of [-1,1]){
  registerHearth(world,x-10,gothicDeck(x)+1.85,3+2*side,6,.58);
 }
}
let nextCall=0,previousHour=floor(settings.clock.start),tollAt=-Infinity;
function valleySound(audio,p,place,now){
 const hour=floor(climate.hour);
 const toll=time>=tollAt&&time-tollAt<.5;
 tollAt=-Infinity;
 if(toll||hour!==previousHour){
  const [x,z]=citadel.nave.at(-1.7,-17.8);
  const bell=audio.voice('chimes',{x,y:citadel.y+28,z},285,toll?.095:.041,5.8,'Castle bell');
  // Slightly inharmonic bell partials. The low hum outlasts the bright strike.
  if(bell)for(const [hz,vol,length] of [[110,.41,5.7],[221,1,4.2],[264,.63,2.7],[331,.33,1.9],[443,.33,1.9],[575,.2,1.4],[892,.1,.76]])
   bell.tone(0,hz,hz,length,vol);
 }
 previousHour=hour;
 if(now>nextCall){
  nextCall=now+18+7*sin(time*.27);
  const level=.023*(1-climate.day)*(1-.82*climate.rain);
  if(level<.001)return;
  const owl=audio.voice('birds',{x:-31,y:9,z:-16},73,level,1.8,'Owl');
  if(owl)for(const [delay,hz,duration] of [[0,414,.47],[.53,368,.17],[.86,354,.83]]){
   owl.tone(delay,hz,hz*.84,duration,1,'sine',.36);
   owl.tone(delay,hz*2,hz*1.68,duration,.18,'sine',.29);
  }
 }
}

// The journal, prompts and visible wick all read the same saved favour state.
const vigil='vigil',take='Light a taper at the inn hearth',offer='Light the votives at the Crow Rest grille';
const carrying=()=>questCounts.get(vigil)===1;
const vigilEntry={
 place:'The Crooked Lantern · Crow Rest',
 note:'Nell has set fresh candles by the crypt. Take a flame from the inn fire, cross Greywater Bridge and follow the path north through the iron gate. Reward · 12 crowns.',
 art:'<path d="M37 74H83M44 69V36L60 23L76 36V69ZM52 29V17A8 8 0 0 1 68 17V29M46 41H74M60 63C45 56 60 51 59 44C68 52 69 60 60 63Z"/>',
 objectives:()=>[[take,carrying()||done.has(1)],[offer,done.has(1)]]
};
function memorial(){
 // A small storm lantern clips to the pack, keeping both hands free.
 const lamp=group(hero.rig.pack,.253,.34,-.446);
 lamp.name='Sheltered taper';
 hoop(lamp,brass,0,-.055,0,.063,.008);
 const cage=group(lamp,0,-.254,0);
 cage.scale.setScalar(.446);gothicLantern(cage,0,0,0);pack(lamp);
 animations.push(t=>{
  lamp.visible=carrying()&&!swimming;
  if(lamp.visible)lamp.rotation.z=reducedMotion.matches?0:.08*sin(4*t);
 });
 const taper=interact(home.root,-2.36,-2.87,1.56,take,()=>{
  if(!accepted.has(1)||carrying())return;
  questCounts.set(vigil,1);taskPanel();
  displayMessage('A sheltered flame','Carry the taper to the crypt at Crow Rest.',4);
 });
 taper.privateHome=taper.furniture=true;
 taper.available=()=>accepted.has(1)&&!carrying();
 const stand=group(world,-25.6,elevation(-25.6,-13.6),-13.6);
 const iron=metal(0x443d3a),stone=weatheredMaterial('granite');
 box(stand,stone,0,.045,0,.69,.28,.66);
 rod(stand,stone,0,.53,0,.29,.71,.24,8);
 rod(stand,brass,0,.84,0,.29,.075,.29,8);
 rod(stand,iron,0,.94,0,.37,.14,.465,10);
 solid(stand,0,0,.86,.83,1.2,false);
 const lit=group(stand),light=new T.MeshBasicMaterial({color:0xffe6a3});
 lit.name='Crow Rest votive flames';
 for(let i=0;i<8;i++){
  const h=i?.16+.13*sin(i*1.73)**2:.38,x=i?.282*sin(i*TAU/7):0,z=i?.282*cos(i*TAU/7):0;
  rod(stand,cloth(i%2?0xa82e38:0xffd691),x,1+h*.5,z,.072,h,.066,9);
  rod(stand,iron,x,1.02+h,z,.012,.05,.01,5);
  ball(lit,light,x,1.095+h,z,.034,.084,.034,rough,false);
 }
 pack(stand);
 lampSpill(lit,1.36,2.65,V(0,1.38,0));
 animations.push(t=>{
  lit.visible=done.has(1)&&worldTools.viewpoint.distanceToSquared(stand.position)<55**2;
  if(lit.visible)light.color.setRGB(1,.79+(reducedMotion.matches?0:.06*sin(t*9)),.34);
 });
 const give=interact(stand,-.36,.27,1.85,offer,()=>{
  if(!carrying()||!finish(1))return;
  crowns+=12;questCounts.delete(vigil);
  tollAt=time;
  displayMessage('A light for Crow Rest','The candles catch. A bell answers across the water.   +12 crowns',5);
 });
 give.available=p=>accepted.has(1)&&carrying()&&p.z>=-14.4;
 give.furniture=true;
}

// Keep a record of each witness throughout the attempt. Losing line of sight
// stops pursuit but cannot substitute for subduing a guard who raised the alarm.
const crownQuest=2,throneId='court.throne',alarmId='crown-spotted';
const reigns=()=>done.has(crownQuest);
const exposed=()=>questCounts.has(alarmId);
const witnessKey=n=>alarmId+'.'+n.saveId;
const witnessed=n=>questCounts.has(witnessKey(n));
const claimGoal='Sit on the throne unseen';
const retryGoal='Subdue the alerted guards or retreat to High Viaduct';
const quietGoal='Sit unseen before the watch recovers';
const crownRules=[
 ['Reach the great hall','Follow the north road past the inn and cross High Viaduct. Sit on the throne unseen to win the kingdom and the loyalty of its guards.'],
 ['Slip past the watch','A guard who sees you for '+settings.awareness.Guard.detect+' seconds raises the alarm. Use walls for cover or pass behind patrols. Sit only when no guard can see you.'],
 ['If spotted','Subdue every guard who raised the alarm. Each stays down for '+subduedSeconds+' seconds. Sit before the first one wakes. To try again, stay out of sight for five seconds and return to High Viaduct.']
];
function watchSubdued(){
 return observers.some(witnessed)&&observers.every(n=>!witnessed(n)||n.vitals.downUntil>time);
}
function crownObjective(){
 return !exposed()?claimGoal:watchSubdued()?quietGoal:retryGoal;
}
function clearWitnesses(){
 questCounts.delete(alarmId);
 for(const n of observers)questCounts.delete(witnessKey(n));
}
const crownEntry={
 place:stronghold,
 note:crownRules.map(([,text])=>text).join(' '),
 art:'<path d="M25 29l8 34h54l8-34-21 16-14-26-14 26Z M33 55h54M60 36l5 7-5 7-5-7Z"/><circle cx="25" cy="26" r="3"/><circle cx="95" cy="26" r="3"/><circle cx="60" cy="16" r="3"/>',
 objectives:()=>[[crownObjective(),reigns()],['Win the allegiance of the guard',reigns()]]
};
// The crown is a sign of allegiance. It never replaces equipped armour.
function makeCirclet(){
 const head=hero.rig.head.userData.hair,band=group(head,0,.108,-.011);
 band.name='Crown of Blackthorn';
 const gold=metal(0xffcf61),amber=metal(0xc78232),ruby=metal(0xd42539);
 const rim=(y,h,r)=>{rod(band,gold,0,y,0,r,h,r,32).scale.z=1.28};
 const base=rod(band,amber,0,.026,0,.174,.046,.169,32);
 base.scale.z=1.28;
 rim(.004,.012,.178);rim(.05,.01,.174);
 for(let i=0;i<10;i++){
  const t=i*TAU/10,point=group(band,sin(t)*.166,.05,cos(t)*.214,t);
  const height=i%2?.07:.112;
  rod(point,gold,0,height*.5,0,.042,height,.005,4).scale.z=.42;
  ball(point,gold,0,height,.001,.012);
  ball(point,ruby,0,-.021,.013,.012,.017,.009);
 }
 pack(band);
 band.visible=false;
 animations.push(()=>{band.visible=reigns()&&!resting?.sleeping});
}
function startClaim(){
 // Old saves only recorded the alarm. Retain the guards still in pursuit or down.
 if(exposed()&&!observers.some(witnessed)){
  for(const n of observers)if(n.awareness.alerted||n.vitals.downUntil>time)questCounts.set(witnessKey(n),1);
 }
 if(reigns()||accepted.has(crownQuest))return;
 accepted.add(crownQuest);
 if(quest===-1)quest=crownQuest;
 taskPanel();
}
let lastWatchGoal;
const castleWatch={
 allied:n=>n.role==='guard'&&reigns(),
 spotted(n){
  const first=!exposed();
  questCounts.set(alarmId,1);
  questCounts.set(witnessKey(n),1);
  lastWatchGoal=retryGoal;taskPanel();
  if(first)displayMessage(n.name+' spotted you',retryGoal+'.',4);
 },
 clear(){
  if(!exposed())return;
  if(castleArea(hero.body.position)===stronghold){
   const goal=crownObjective();
   if(lastWatchGoal!==goal){lastWatchGoal=goal;taskPanel()}
   return;
  }
  clearWitnesses();taskPanel();
  displayMessage('The watch has stood down','You can approach the throne again.',3);
 }
};
function canSit(id){
 if(id!==throneId||reigns())return true;
 if(observers.some(n=>n.awareness.alerted)||exposed()&&!watchSubdued()){
  displayMessage('The throne is guarded',retryGoal+'.',4);
  return false;
 }
 // Check the actual sight line at the keypress, even during suspicion buildup.
 const watcher=observers.find(n=>!n.awareness.allied&&seesPlayer(n));
 if(watcher){
  displayMessage(watcher.name+' can see you','Break sight before you sit on the throne.',3);
  return false;
 }
 return true;
}
function seated(id){
 if(id!==throneId)return;
 // Look back at the new ruler from the aisle, clear of the carved armrests.
 resting.centered=true;
 yaw=hero.body.rotation.y;pitch=.045;zoom=2.76;
 if(reigns()||!finish(crownQuest))return;
 clearWitnesses();resetObservers();
 tollAt=time;
 displayMessage('Sovereign of Blackthorn','The kingdom is yours. The guards now serve you.',7);
}

// The proclamation uses the same rules as the journal. Reading it never
// changes which favour the player is following unless they choose Track.
function readCrownBoard(){
 const list=$('quests');
 list.replaceChildren();
 for(const [heading,body] of crownRules){
  const row=document.createElement('section'),title=document.createElement('strong'),text=document.createElement('small');
  row.className='note';title.textContent=heading;text.textContent=body;
  row.append(title,text);list.append(row);
 }
 const button=(label,action)=>{
  const b=document.createElement('button');b.className='bare';b.textContent=label;b.onclick=action;list.append(b);
 };
 if(!reigns()&&quest!==crownQuest)button('Track this quest',()=>{trackQuest(crownQuest);closeDialog()});
 button('Close board',closeDialog);
 showPanel('quests',content.story.quests[crownQuest][0]);panel.scrollTop=0;
}

function crownBoard(){
 const x=.5,z=17.4,y=elevation(x,z);
 const stand=group(world,x,y,z,atan2(playerStart.x-x,playerStart.z-z));
 stand.name='The Unseen Crown · Quest board';
 const oak=weatheredMaterial('timber',0xb49374),iron=metal(0x443738),trim=metal(0xb98347);
 const slate=weatheredMaterial('slate',0x757887);
 for(const side of [-1,1]){
  const u=side*.92,[px,pz]=point(stand,u,0);
  const foot=elevation(px,pz)-y;
  box(stand,oak,u,(2.25+foot)/2,0,.15,2.52-foot,.19);
  box(stand,iron,u,foot+.1,0,.175,.42,.217);
  for(const v of [.72,1.98,2.18])box(stand,iron,u,v,0,.174,.075,.216);
  gothicFinial(stand,u,2.36,0,.42);
  beam(stand,oak,[u,.41,0],[u*.55,.84,0],.094,.108,4);
  box(stand,slate,0,2.27,side*.16,2.32,.08,.42).rotation.x=.42*side;
 }
 box(stand,oak,0,2.38,0,2.38,.11,.14);
 for(let i=0;i<6;i++)box(stand,oak,0,.87+i*.216,0,1.77,.212,.118);
 for(const h of [.72,2.095]){
  box(stand,oak,0,h,0,2.06,.12,.17);
  box(stand,trim,0,h,.09,1.72,.025,.02);
 }
 // A painted crown and a wax seal make the proclamation readable at night.
 const paper=texture(768,576,(c,w,h)=>{
  const ink='#40271c',wine='#742337';
  const base=c.createLinearGradient(0,0,w,h);
  base.addColorStop(0,'#c38d51');base.addColorStop(.45,'#ffe8b5');base.addColorStop(1,'#daac6e');
  c.fillStyle=base;c.fillRect(0,0,w,h);
  c.strokeStyle=wine;c.lineWidth=5;c.strokeRect(16,16,w-32,h-32);
  c.lineWidth=2;c.strokeRect(25,25,w-50,h-50);
  c.textAlign='center';c.fillStyle=wine;
  c.beginPath();c.moveTo(306,63);c.lineTo(351,96);c.lineTo(384,40);c.lineTo(417,96);
  c.lineTo(462,63);c.lineTo(446,131);c.lineTo(322,131);c.closePath();c.fill();
  c.fillRect(324,138,120,7);
  c.fillStyle=ink;c.font='bold 54px Georgia, serif';c.fillText('THE UNSEEN CROWN',384,223,670);
  c.fillStyle=wine;c.fillRect(109,250,550,3);
  c.font='italic 39px Georgia, serif';c.fillText('By decree of Blackthorn',384,318);
  c.fillStyle=ink;c.font='32px Georgia, serif';c.fillText('Claim the throne unseen',384,381);
  c.fillStyle=wine;c.beginPath();c.arc(384,469,53,0,TAU);c.fill();
  c.strokeStyle='#ffcf79';c.lineWidth=3;c.beginPath();c.arc(384,469,43,0,TAU);c.stroke();
  c.fillStyle='#ffda91';c.font='bold 51px Georgia, serif';c.fillText('B',384,487);
 },false);
 shaped(stand,plane,new T.MeshBasicMaterial({map:paper,color:0xdfc396}),0,1.41,.074,1.48,1.11,1,false);
 for(const u of [-.68,.68])for(const h of [.92,1.9])ball(stand,brass,u,h,.082,.026);
 const hook=group(stand,-.92,1.6,.33);
 hook.scale.setScalar(.68);
 box(stand,iron,-.92,1.9,.215,.055,.06,.47);
 gothicLantern(hook,0,0,0);
 solid(stand,0,0,2.02,.27,2.4);
 const read=interact(stand,0,.24,2.45,'Read quest board',readCrownBoard);
 read.available=p=>!swimming&&abs(p.y-y)<1.5;
 pack(stand);
}

// Blackthorn is an authored pocket world. All movement, weather, graphics,
// inventory, interaction and save logic belongs to the normal game runtime.
const bridge='Greywater Bridge',forest='Crow Wood',river='Greywater',roadName=playerStart.name;
const labels=new Map([[residence.name,'inn'],[bridge,'bridge'],[river,'river'],[forest,'forest'],[roadName,'road'],[burial.name,burial.saveId],[highBridge,'high-viaduct'],[stronghold,'blackthorn-castle']]);
const [courtX,courtZ]=citadel.nave.at(0,-11);
const court={name:stronghold,saveId:'blackthorn-castle',type:'castle',x:courtX,z:courtZ,r:28,
 here:citadel.nave.at,angle:citadel.nave.angle,walkHeight:()=>citadel.y+.25,
 // Keep the skyline visible past the usual 190 m settlement cutoff.
 build(){gothicCastle(citadel.root(),citadel)}};
const places={
 sites:[court],landmarks:[burial],settlementName:()=>null,upperWalls:()=>null,
 shelterAt:p=>shelters.find(b=>within(b,p.x,p.z))||castleRoof(p.x,p.z),
 // The eastern gatehouse is a covered road. The western gate leads to stairs.
 coveredRoad(p){
  const [i,j]=citadel.span.local(p.x,p.z);
  return i>=37.5&&i<=43.5&&citadel.onDeck(i,j)&&p.y>=citadel.deck(i)-.85;
 }
};
function areaName(p){
 if(p.z< -60){
  const place=castleArea(p);
  if(place)return place;
 }
 if(inYard(p.x,p.z))return burial.name;
 if(places.shelterAt(p)||hypot(p.x-11,p.z-6)<7)return residence.name;
 if(abs(p.x+10)<9.2&&abs(p.z-3)<2.4&&p.y>0)return bridge;
 if(shore(p.x,p.z)<1)return river;
 return road(p.x,p.z)<3.7?roadName:forest;
}
const destinations=()=>[[residence.name,11,6],[roadName,0,26],[bridge,-10,3,-.25,3,1.5*PI],[forest,-39,-17],
 [burial.name,burial.x,burial.z,-27,-5.18,PI],[river,-10,48,riverX(48)+8,48,1.5*PI],
 [highBridge,...citadel.span.at(20,0),...citadel.span.at(46,0),citadel.span.angle-PI/2],
 [stronghold,...citadel.nave.at(0,-14),...citadel.nave.at(0,5.4),citadel.nave.angle+PI]];
function drawChart(){
 const sheet=document.createElement('canvas');sheet.width=sheet.height=mapLimit*8;
 const c=sheet.getContext('2d');c.scale(4,4);c.translate(mapLimit,mapLimit);
 const clearing=C(0xe4cfa4),woods=C(0x929e74);
 for(let z=-mapLimit;z<mapLimit;z+=.5)for(let x=-mapLimit;x<mapLimit;x+=.5){
  const y=elevation(x,z),shade=clamp(1+.12*(y-elevation(x-1,z-1))+.045*noise(x*5,z*5),.69,1.36);
  const track=trail(x,z),d=min(shore(x,z),track*1.6,hypot(x-11,z-6)-6);
  const canopy=smooth(2,15,d+noise(x/8,z/9)*4+noise(x/2,z/3)*1.3);
  const ink=y<waterLevel?C(0x477579):track<2?C(0xa4764b):clearing.clone().lerp(woods,canopy);
  c.fillStyle='#'+ink.multiplyScalar(shade).getHexString();
  c.fillRect(x,z,.51,.51);
 }
 c.fillStyle='#3946327d';
 for(const tile of valleyTiles)for(const {x,z,h} of tile.trees){
  if(abs(x)>mapLimit||abs(z)>mapLimit||road(x,z)<4)continue;
  const r=h*.078;
  c.beginPath();c.moveTo(x,z-r*1.7);c.lineTo(x+r,z+r);c.lineTo(x-r,z+r);c.fill();
 }
 c.fillStyle='#563d2e';c.fillRect(-19,1,18,4);c.fillRect(-29.3,-18.3,4.6,4.1);
 c.fillRect(-129,130,40,.8);
 for(const x of [-129,-109,-89])c.fillRect(x,128,.7,4.8);
 c.save();c.translate(11,6);c.rotate(.44);c.fillRect(-5,-4,10,8);c.restore();
 // Draw the same rotated footprints as the stonework. Keep the centre
 // stripe continuous from the last hairpin through both gatehouses.
 const draw=(frame,fn)=>{
  c.save();c.translate(...frame.at(0,0));c.rotate(-frame.angle);fn();c.restore();
 };
 draw(citadel.nave,()=>{
  c.fillStyle='#594236';c.fillRect(-14,0,28,9.5);c.fillRect(-22,-26,44,9);
  c.fillRect(-13,-30,26,30);
  c.fillStyle='#b59476';c.fillRect(-12,0,24,8);
  c.fillStyle='#854632';c.fillRect(-6.5,-29.4,13,29.4);
  c.fillStyle='#64382b';
  for(const a of [-1,1])for(const z of [-17,0,9]){
   c.beginPath();c.arc(a*(z===-17?21.5:13.6),z,2.1,0,TAU);c.fill();
  }
 });
 draw(citadel.span,()=>{
  c.fillStyle='#534538';c.fillRect(-13.5,-2.14,57.5,4.28);
  c.fillRect(-9,-4.2,9,8.4);c.fillRect(38,-3.3,5,6.6);
  c.fillStyle='#dec698';c.fillRect(-13.5,-1,57.5,2);
 });
 c.fillStyle='#453323';c.font='bold 6.1px Georgia';c.textAlign='center';c.lineWidth=1.48;c.strokeStyle='#eddfba';
 for(const [name,x,z] of [['N',0,-134],['40 m',-109,125],[residence.name,48,16],[bridge,-52,4],[forest,-65,-29],[burial.name,-67,-10],[roadName,22,39],[river,-37,58],[stronghold,-84,-74],[highBridge,45,-100]]){
  c.strokeText(name,x,z);c.fillText(name,x,z);
 }
 return sheet;
}
function openingShots(){
 const curve=path=>new T.CatmullRomCurve3(path.map(q=>V(...q)));
 const shot=(name,from,to,seconds)=>({name,path:curve(from),look:curve(to),fov:56,seconds,clearance:1.55});
 const h=elevation(0,26);
 return [
  shot(bridge,[[-7,3,22],[-10,3.8,14],[-9,6.6,6]],[[-17,10,-32],[-16,11,-32],[-19,15,-32]],4),
  shot(residence.name,[[-1,5,12],[2,4,14],[6,3,14]],[[10,5,7],[11,5,7],[9,3.8,8]],3.8),
  shot('',[[0,h+1.5,22],[0,h+1.7,24.87]],[[0,h+1.3,26],[0,h+1.62,26]],3.2)
 ];
}
const goal='Open the chest inside the Crooked Lantern';
function populate(){
 hero=character(0,playerStart.x,playerStart.z,playerStart.facing);
 gothicTraveller(hero);makeCirclet();
 pitch=.016;
 const stable=new T.Group();
 horse(stable,0,0x844330,0x39211d,0xffebcc,0);
 horses[0].callOnly=true;
 buildInn();valleyHearths();householdLights();burial.build();lanternFolk();startClaim();
}
function buildLandscape(){
 weatheredGround();escarpment();trees();crossing();
 court.build();markAscent();
 riverRocks();roadEdges();crowWood();roadside();riverMeadow();lanternShowers();
 groundMist([[-40,14,-53,98,19],[-52,22,-70,67,13],[-20,18,-81,55,11],[4,14,-64,51,9],[-21,9,-45,60,8],[-59,15,-74,75,11],[29,10,-44,74,14],
  [-9,1,-17,32,5],[-11,.48,8,15,2.6],[-8,.58,20,20,2],[-9,.33,12,16,1.65],[-31,4,-18,32,3.8],[-19,4,27,51,3.4],[32,5,7,48,4.8],[-38,6,-23,41,7],
  [27,5,39,62,7],[-34,5,27,42,6],[-28,8,50,73,9],[50,8,-2,72,8]]);
}
const idle=()=>{};
installWorld({
 drawScene:gothicLight(),terrain:moor,places,buildLandscape,populate,buildRoutes:idle,dailyWorld:idle,encounters:idle,placeFinds:idle,buildLandmarks(){
  memorial();crownBoard();
  ladderLookout('Greywater watch',1.64,-6.6,-PI/2,0x792332,{fenceSide:-1,frontFence:true});
 },
 acoustics:valleyAcoustics,ambient:valleySound,
 persistence:{actor:n=>n.saveId,building:(s,name)=>labels.get(name),places:()=>labels},
 trade:standardTrade('the ice caves','the fire caves'),inns:new Set(),beards:new Map([['Garrick',2]]),drivers:[],tradeRoad:()=>[],nearTradeRoad:()=>false,
 awareness:castleWatch,
 story:{canSit,seated,resume:startClaim,quests:[['A room for the night',goal,'Anwen','lodging'],['A light for Crow Rest',offer,'Nell',vigil],
   ['The Unseen Crown',claimGoal,'The Crown of Blackthorn','unseen-crown']],journalOffers:true,
  journalEntries:[{place:residence.name,note:'Follow the lanterns to the inn on the eastern bank. Your belongings are in the chest against the far wall.',
   art:'<path d="M21 27 H99 V73 H21 Z M21 43 H99 M52 38 H68 V55 H52 Z"/>',objectives:()=>[[goal,done.has(0)]]},vigilEntry,crownEntry],
  horseNames:['Sorrel'],horseIds:['sorrel']},
 objective:i=>i===crownQuest?crownObjective():i===1?(carrying()?offer:take):goal,onChest:()=>finish(0),meal:()=>displayMessage('Supper','Warm bread and orchard apples.'),
 districtFor:idle,faceMeal:idle,talk:chat,groundHeight:footHeight,cameraLimit:castleCamera,
 treadHeight(p){
  if(p.z>=-60)return;
  const [u,v]=citadel.span.local(p.x,p.z);
  if(u>=-13.5&&u<0&&citadel.onDeck(u,v)&&p.y>=citadel.y-.3)return citadel.deck(round(u/.375)*.375);
 },
 areaName,drawChart,destinations,openingShots
});

if(!content)throw Error("World did not register");
bind();
}