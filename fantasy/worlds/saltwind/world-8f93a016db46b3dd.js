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
 const material=dome.material,u=material.uniforms;
 u.relief={value:lunarRelief()};
 u.moon={value:moonDirection};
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
 const night=1-c.day,clouds=max(.64*c.clouds,c.rain+.54*c.mist),flash=lightning.value;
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
function weatheredMaterial(kind,tint=0xffffff,sheltered=false){
 const id='weathered.'+kind+(sheltered?'.indoors':'');
 // A dry batch shares the texture source with its exposed counterpart.
 // The distinct map identity keeps the wet finish off sheltered floors.
 if(sheltered&&!assets3[id]){
  const [,outside]=weatheredMaterial(kind);
  const map=assets3[outside].clone();
  map.userData.sheltered=true;
  assets3[id]=map;
 }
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
 if(map.userData.sheltered||kind==='floor'||kind==='plaster'||kind==='timber')return;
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

// Coastal masonry and joinery. Lots are full dimensions in metres. As with
// buildingKit the door is on local +Z, and the parent supplies the ground.
function colonialKit(parent,site){
 const {block,overhang,pot}=buildingKit(parent,site);
 const lime=weatheredMaterial('plaster'),stone=weatheredMaterial('stone',0xffefca);
 const boards=weatheredMaterial('floor'),woodwork=tim(0x71442d),sides=[-1,1];
 const chalk=0xefd8ac,sandstone=0xc2986c,oxblood=0x893629;
 const shutters=[0x23575a,0x684732,0x25445a,0x8c4232,0x426954];
 // Fold the clay pantiles around all four pitches, preserving spacing across
 // the hips. The ridge contracts to a single finial on the campanile.
 function hipRoof(b,W,D,h,rise,tint=0xffffff,spire=false){
  const A=W+.51,B=D+.51,X=spire?0:max(.001,A-B*.82),Z=spire?0:max(.001,B-A*1.25);
  for(const s of sides){
   for(const axis of [0,1]){
    const [a,d,x,z]=axis?[B,A,Z,X]:[A,B,X,Z],r=hypot(d-z,rise);
    const face=group(b,0,h,0,(axis?PI/2:0)+(s<0?PI:0));
    const scale=(u,v)=>(2*u-1)*mix(a,x,v);
    surface(face,[tint,'pantile'],1,1,
     (u,v)=>[scale(u,v),v*rise,mix(d,z,v)],true,(u,v)=>[scale(u,v)/3,r*v/3]);
    box(face,woodwork,0,-.078,d-.08,2*a,.162,.2);
    box(face,0xd99058,0,.015,d-.024,2*a,.085,.12);
    beam(face,0xc67344,[a,0,d],[x,rise,z],.112,.105,8);
    if(spire)for(let i=-3;i<=3;i++)
     beam(face,0xba6540,[a*i/4,0,d],[0,rise,0],.067,.02,6);
   }
  }
  if(!spire)beam(b,0xc97848,[-X,h+rise,-Z],[X,h+rise,Z],.134,.14,9);
  box(b,woodwork,0,h-.097,0,2*A-.12,.1,2*B-.12);
 }
 function arch(b,x,y,z,r,thick,colour,depth=.24){
  const N=17;
  for(let i=0;i<N;i++){
   const a=PI*((i+.5)/N-.5);
   box(b,i===8?chalk:colour,x+r*sin(a),y+r*cos(a),z,
    r*PI/N*1.085,thick*(i===8?1.43:1),depth+(i===8?.064:0)).rotation.z=-a;
  }
 }
 function pane(face,x,y,tint,leaf,h=1.65){
  const f=group(face,x,y,.185);
  box(f,0x29211b,0,0,0,1.28,h+.14,.12);
  box(f,[0x483a2d,'leaded'],0,0,.071,1.07,h-.1,.04);
  box(f,woodwork,0,0,.102,.056,h,.068);
  for(const s of sides)box(f,woodwork,0,s*h/6,.102,1.16,.06,.076);
  box(f,chalk,0,-h/2-.078,.03,1.57,.14,.395);
  box(f,sandstone,0,h/2+.088,.02,1.51,.123,.325);
  if(!leaf)return;
  for(const s of sides){
   const door=group(f,s*.945,0,.12,-s*.2);
   box(door,tim(tint),0,0,0,.557,h,.092);
   for(const k of sides)box(door,0x392d26,0,k*.335*h,.056,.58,.069,.061);
   for(let j=-2;j<=2;j++)box(door,tint,0,j*.107*h,.061,.455,h*.092,.04).rotation.x=.31;
  }
 }
 function balcony(g,w,d,y,tint){
  const W=w-.35,L=1.36;
  const b=group(g,0,y,d);
  overhang(b,0,L*.5,2*W,L,y-.16);
  box(b,boards,0,-.09,.73,2*W+.22,.21,L+.16);
  box(b,woodwork,0,-.16,L+.06,2*W+.28,.24,.14);
  for(const h of [.14,.95]){
   box(b,woodwork,0,h,L,2*W+.11,.099,.12);
   for(const s of sides)box(b,woodwork,s*W,h,L*.5,.1,.099,L);
  }
  const count=2*round(W/.242);
  for(let i=0;i<=count;i++)box(b,tint,W*(2*i/count-1),.55,L,.072,.85,.063);
  for(const s of sides){
   for(let i=1;i<=5;i++)box(b,tint,s*W,.55,.215*i,.071,.85,.075);
   for(const u of [W*.46,W]){
    box(b,woodwork,s*u,.45,L,.134,1.08,.14);
    box(b,woodwork,s*u,-.225,.81,.19,.15,1.53);
    beam(b,woodwork,[s*u,-.9,.18],[s*u,-.26,1.19],.152,.152,4);
   }
  }
  // Trailing flowers over one end of the rail.
  const basket=group(b,W-.87,.79,L+.21);
  box(basket,tim(0x9b5636),0,0,0,1.37,.28,.35);
  for(let i=0;i<14;i++){
   const x=(i-6.5)*.09,h=.26+.1*cos(i*2.35);
   ball(basket,i%2?0x4f7435:0x72933d,x,h,0,.15,.22,.21,rough);
   ball(basket,i%3?0xb83152:0xff9a64,x,h+.073,.18,.067,.088,.09,rough);
   if(i%4===0)ball(basket,0x53743c,x,-.01,.22,.085,.29,.076,rough);
  }
 }
 function house(lot){
  const {x,z,w,d,a,kind,name,id,colour,floors=1,style=0,terrace=false}=lot;
  const W=w/2,D=d/2,church=kind==='church',inn=kind==='inn';
  const skin=weatheredMaterial('plaster',colour),paint=shutters[style%shutters.length];
  const h=terrace?10.2:church?8.21:3.72+2.88*(floors-1),tall=floors>1;
  const root=group(parent,x,0,z,a),outside=group(root),inside=group(root);
  root.name=name;
  const shell=roomBox(root,0,0,w,d,0,h);
  Object.assign(shell,{name,kind,roof:'pantile'});
  shelters.push(shell);
  const first=solids.length;
  const gap=church?1.45:1.2;
  for(const s of sides){
   const u=s*(W+gap)/2;
   for(const [cx,cz,U,V] of [[u,D,W-gap,.34],[s*W,0,.34,d]]){
    box(outside,skin,cx,h*.5,cz,U,h,V);
    box(outside,stone,cx,.27,cz,U+.086,.57,V+.096);
    box(outside,chalk,cx,.595,cz,U+.114,.085,V+.15);
    solid(root,cx,cz,U,V,h);
   }
   for(const k of sides)box(outside,lime,W*s,h/2,D*k,.446,h,.49);
   for(const k of sides)box(outside,sandstone,s*W,.32,D*k,.57,.67,.59);
   box(outside,lime,s*(gap+.112),1.46,D+.104,.253,2.95,.36);
   box(outside,sandstone,s*(gap+.123),2.85,D+.167,.349,.165,.49);
   if(W>3.32)pane(group(outside,0,0,D),u,1.866,paint,W>4.52);
   const flank=group(outside,s*W,0,0,s*PI/2);
   for(const j of sides)pane(flank,j*.48*D,1.88,paint,false);
   if(church)for(const j of [-1,0,1])pane(flank,j*.61*D,5.72,paint,false,2.66);
  }
  box(outside,skin,0,(h+2.91)/2,D,2*gap,h-2.91,.34);
  box(outside,skin,0,h*.5,-D,w,h,.34);
  box(outside,stone,0,.277,-D,w,.57,.47);
  solid(root,0,-D,w,.34,h);
  box(outside,woodwork,0,2.932,D,2*gap+.17,.16,.51);
  box(outside,chalk,0,3.094,D+.17,2*gap+.75,.18,.47);
  for(const s of sides)pane(group(outside,0,0,-D,PI),s*W*.52,1.88,paint,false);
  for(const y of [h-.42,h-.195])box(outside,y<h-.3?sandstone:lime,0,y,0,w+.57,.17,d+.59);
  for(let i=1;i<floors;i++){
   const y=3.64+2.88*(i-1),gallery=i===1&&(style%3!==1||inn);
   box(outside,lime,0,y-.07,0,w+.5,.18,d+.502);
   for(const s of sides){
    const face=group(outside,0,y,s*D,s===1?0:PI),flank=group(outside,s*W,y,0,s*PI/2);
    for(const j of sides)pane(flank,j*.48*D,1.4,paint,D>4.3);
    for(const j of [-1,0,1])pane(face,j*.62*W,1.425,paint,s>0&&W>=4.6,j===0&&gallery?2.36:1.7);
   }
   if(gallery)balcony(outside,W,D,y,paint);
  }
  if(!terrace)hipRoof(outside,W,D,h,church?2.93:1.28+.28*(style%4),
   [0xffedda,0xf5c78b,0xfffcf8,0xdeccac][style%4]);
  const door=doubleDoor(root,D,gap,church||inn||!!lot.open,id+'.front');
  const tiers=terrace?0:floors-1;
  root.userData.tiers=tiers;
  inside.updateWorldMatrix(true,false);
  if(tiers)fitStoreys(inside,shell,tiers,block,kind,inn||style%2===0);
  else box(inside,boards,0,church?h-.46:3.48,0,w,.17,d);
  box(inside,church?stone:boards,0,-.024,0,w,.132,d);
  if(inn||church||kind==='shop'){
   box(outside,iron,-1.79,3.15,D+.42,.092,.084,.625);
   lamp(outside,-1.79,2.79,D+.68,1.28);
  }
  shadow(outside,0,0,w+5,d+4,.91,.022);
  if(terrace)for(const wall of solids.slice(first))wall.maxFeet=shell.base+h-.35;
  Object.assign(lot,{root,shell,door,inside,outside,h});
  return lot;
 }
 // A stairless roof walk uses the same climb, collision and rest states as
 // ladderLookout. Its ladder rises along the west face in local coordinates.
 function roofWalk(lot){
  const {outside:g,shell,h,root,name}=lot,W=shell.w,D=shell.d;
  const b=group(g,0,h,0),lower=group(g,-W-1.2,0,0,PI/2);
  const bottom=lower.localToWorld(V()),top=lower.localToWorld(V(0,h,2.2));
  box(b,boards,0,-.113,0,2*W+.05,.226,2*D+.05);
  // Cap the exposed wall thickness and hide the plaster-to-board seam.
  for(const k of sides){
   box(b,woodwork,k*W,.021,0,.42,.089,2*D+.4);
   box(b,woodwork,0,.022,k*D,2*W+.39,.092,.42);
  }
  for(const s of sides){
   for(const [x,z,w,d] of [[s*W,0,.21,2*D],[0,s*D,2*W,.21]]){
    solid(b,x,z,w,d,1.46,false).minFeet=top.y-.35;
    if(x===-W){
     for(const k of sides)box(b,lime,x,.425,k*(D+.61)/2,w,.85,D-.61);
    }else box(b,lime,x,.425,z,w,.85,d);
   }
   for(const k of sides){
    box(b,lime,W*s,.51,D*k,.45,1.02,.45);
    box(b,sandstone,W*s,1.05,D*k,.55,.118,.55);
    ball(b,chalk,W*s,1.31,D*k,.195);
   }
   box(lower,woodwork,s*.42,(h+.9)/2,.46,.115,h+.98,.15);
   for(let i=0;i<5;i++)box(lower,iron,s*.42,.23+2.45*i,.75,.128,.097,.87);
   box(lower,woodwork,s*.42,h+.86,.921,.118,.092,1.081);
  }
  for(let i=1;i<=34;i++)box(lower,tim(0xc18149),0,h*i/34-.04,.46,.96,.08,.096);
  solid(lower,0,.46,1.01,.152,h).maxFeet=top.y-.35;
  box(lower,boards,0,h-.08,.899,1.19,.16,.884);
  ladders.push({name,root:lower,angle:root.rotation.y+PI/2,bottom,top,rungSpacing:h/34,deck:shell});
 }
 function chapel(lot){
  const {outside:g,inside:b,shell,id,h}=lot,W=shell.w,D=shell.d;
  const face=group(g,0,0,D);
  for(const s of sides){
   for(const x of [2.28,W-.5]){
    const u=s*x;
    rod(face,lime,u,3.45,.31,.272,6.9,.214,10);
    for(const y of [.42,3.55,6.75])box(face,chalk,u,y,.31,.73,.328,.676);
    rod(face,lime,u,7.79,.31,.269,1.67,.224,8);
    ball(face,chalk,u,8.69,.31,.321);
    rod(face,brass,u,9.12,.31,.122,.465,0,7);
   }
   arch(face,s*3.46,4.67,.213,.742,.175,chalk);
   pane(face,s*3.46,4.016,0,false,1.52);
  }
  arch(face,0,2.93,.285,1.63,.32,chalk);
  for(const [r,m] of [[1.14,chalk],[.963,0x48362d],[.818,[0x47566c,'leaded']]])
   rod(face,m,0,6.176,.464-.24*r,r,.066,r,24).rotation.x=PI/2;
  for(let j=0;j<6;j++)box(face,brass,0,6.176,.39,.066,1.78,.11).rotation.z=j*PI/6;
  for(const [y,w] of [[7.57,W*2],[8,2*W+.42],[8.46,6.34],[9.15,4.63],[9.87,2.96]])
   box(face,lime,0,y,.09,w,.75,.61);
  for(const s of sides)beam(face,chalk,[s*4.63,8.28,.328],[0,10.74,.328],.296,.29,4);
  function cross(g,x,y,z,k){
   box(g,brass,x,y,z,.174*k,2.11*k,.174*k);
   box(g,brass,x,y+.378*k,z,1.23*k,.163*k,.175*k);
  }
  cross(face,0,11.353,.15,1.04);
  const drum=group(g,0,h,-2);
  rod(drum,lime,0,1.53,0,3.3,3.1,3.3,12);
  for(const y of [2.84,3.1])rod(drum,chalk,0,y,0,3.51,.18,3.51,12);
  ball(drum,0x70a090,0,2.95,0,3.245,2.99,3.245);
  for(let i=0;i<12;i++){
   const f=group(drum,0,3.08,0,i*PI/6);
   cable(f,0xb5b493,Array.from({length:6},(_,j)=>[0,2.925*sin(j*PI/10),3.29*cos(j*PI/10)]),.078);
  }
  rod(drum,chalk,0,6.472,0,.662,1.4,.603,8);
  ball(drum,0x608574,0,7.115,0,.73,.69,.73);
  cross(drum,0,8.35,0,.75);
  for(const s of sides)for(let i=-1;i<=1;i++)villageSeat(b,s*2.54,i*2.42,PI,id+'.pew.'+(s>0?'e':'w')+(i+1));
  box(b,cloth(oxblood),0,.05,.22,1.889,.02,2*D-1.3);
  for(const s of sides)box(b,cloth(gold),s*.873,.065,.22,.048,.009,2*D-1.3);
  const altar=group(b,0,0,-D+1.68);
  box(altar,lime,0,.522,0,3.64,1,.989);solid(altar,0,0,3.7,1.01,1.02);
  box(altar,cloth(ivory),0,1.024,0,3.83,.087,1.129);
  cross(altar,0,3.67,-1.326,1.89);
  for(const s of sides){
   lamp(altar,s*1.42,1.346,0,1.76);
   for(let i=0;i<3;i++)candle(altar,s*(.57+i*.253),1.086,.1);
   box(altar,cloth(oxblood),s*2.47,3.29,-1.383,.994,4.57,.032);
  }
 }
 function belfry(lot){
  const {x,z,w,d,a}=lot;
  const g=group(parent,x,0,z,a);
  solid(g,0,0,w,d,17.1);
  box(g,stone,0,1.12,0,w+.08,2.26,d+.08);
  box(g,weatheredMaterial('plaster',lot.colour),0,7.5,0,w,10.8,d);
  for(const y of [2.21,6.56,12.41,12.82,17.45,17.8])box(g,lime,0,y,0,w+.538,.27,d+.538);
  for(let i=0;i<4;i++){
   const f=group(g,0,0,0,i*PI/2);
   for(const s of sides)box(f,lime,s*(w/2-.32),7.26,d/2,.447,10.53,.22);
   pane(group(f,0,0,d/2),0,9.03,0,false,2.38);
   arch(f,0,10.184,d/2+.22,.765,.166,chalk);
   box(f,lime,w/2-.41,15.062,d/2-.41,.868,4.84,.868);
   arch(f,0,15.83,d/2-.41,1.848,.49,chalk,.64);
   for(const y of [13.23,15.72,17.29])box(f,chalk,w/2-.41,y,d/2-.41,1.056,.243,1.056);
  }
  box(g,woodwork,0,16.912,0,w,.36,.33);
  rod(g,iron,0,16.03,0,.103,2.24);
  ball(g,iron,0,14.427,0,.244);
  form(g,metal(0x98603c),[[14.655,1.094,1.094],[14.78,1.116,1.116],[15.18,.79,.79],[15.921,.625,.625],[16.18,.21,.21]],18);
  hipRoof(g,w/2,d/2,18,4,0xffe6c6,true);
  rod(g,brass,0,22.64,0,.105,1.52,.05);
  ball(g,gold,0,22.27,0,.251);
  box(g,brass,0,22.974,0,.782,.094,.084);
  pack(g);
 }
 return {house,chapel,belfry,roofWalk,pot,overhang};
}

// Waterline at local y=0, bow towards +Z. Hull sides, walking limits and
// gunwales all use the same breadth and sheer at each station.
const sailKit=(()=>{
 const rail=tim(0x59382b),spar=tim(0xb7804c),rope=0x49332a,hemp=0xaf8758;
 const tar=0x302a29,gilt=metal(0xe4ac52),bronze=metal(0x866043);
 const sides=[-1,1],wales=tim(0x231e21);
 function lashing(g,x,y,z,r,thickness){
  mesh(g,new T.TorusGeometry(r,thickness,4,12),hemp,x,y,z).rotation.x=PI/2;
 }
 const width=z=>3.5-.99*(max(-z,0)/11.5)**2-3.42*(max(z,0)/11.5)**3.65;
 const height=z=>2.3+1.14*clamp((-z-4.45)/2.1,0,1);
 function canvasCloth(tint){
  if(!assets3.sailcloth){
   // Hand-stitched panels, patches, cringles and salt staining.
   const die=worldRandom('sail.cloth');
   assets3.sailcloth=texture(512,384,(c,w,h)=>{
    const light=c.createLinearGradient(0,0,0,h);
    for(const [p,v] of [[0,'#c7af86'],[.11,'#ebdaba'],[.43,'#fff6df'],[.83,'#f3dfb8'],[1,'#d7bd91']])light.addColorStop(p,v);
    c.fillStyle=light;c.fillRect(0,0,w,h);
    c.strokeStyle='#83684488';c.lineWidth=7;c.strokeRect(0,0,w,h);
    for(let i=0;i<16;i++){
     c.fillStyle='rgba(104,72,48,'+die(.01,.11)+')';c.fillRect(32*i,0,32,h);
     c.fillStyle='#fffbec7c';c.fillRect(32*i+1,0,1,h);
     c.fillStyle='#78552e6c';c.fillRect(32*i,0,1,h);
     for(const y of [10,100,168]){
      c.fillRect(32*i-2,y,4,4);
      if(y>10)c.fillRect(32*i,y+1,32,1);
     }
    }
    for(let i=0;i<8;i++){
     const x=32*floor(die(1,15)),y=die(15,349);
     c.fillStyle='#ad88602c';c.fillRect(x,y,32,27);
     c.strokeStyle='#87624a69';c.lineWidth=1;c.strokeRect(x,y,32,27);
    }
    for(let i=0;i<7000;i++){
     c.fillStyle=die()<.5?'#411d050e':'#fffbf229';c.fillRect(die(0,w),die(0,h),die(1,4),die(1,4));
    }
   },false);
  }
  return [tint,'sailcloth'];
 }
 function hull(g,a,b,widthAt,y,paint,big){
  const n=big?34:16,z=u=>mix(a,b,u),keel=big?-1.35:-.63;
  const section=(u,v,k)=>{
   const w=z(u),f=.14+.9*(1-(1-v)**3)-.04*v;
   return [k*widthAt(w)*f,mix(keel,y,v),mix(w*.84,w,v)];
  };
  for(const k of sides){
   for(const [from,to,color] of [[0,.45,tim(0x673e32)],[.45,.75,tim(0x432924)],[.75,.93,paint],[.93,1,wales]])
    surface(g,color,n,from===0?4:2,(u,v)=>section(u,mix(from,to,v),k),true,(u,v)=>[v,u*(big?6:2)]);
   for(const [v,col,r] of [[.63,wales,.072],[.75,gilt,.036],[.925,gilt,.042]]){
    const path=Array.from({length:12},(_,i)=>section(i/11,v,k));
    cable(g,col,path,big?r:r*.54);
   }
  }
  for(const t of [0,1])
   surface(g,rail,1,8,(u,v)=>section(t,v,2*u-1));
  surface(g,weatheredMaterial('floor',0xfff3db),n,1,(u,v)=>[(2*v-1)*widthAt(z(u)),y,z(u)],
   true,(u,v)=>[(2*v-1)*widthAt(z(u))/3,z(u)/3]);
 }
 // A cut-away foot and convex belly suggest wind in a square sail.
 function course(g,z,top,bottom,half,angle,paint,upper=false){
  const frame=group(g,0,top,z,angle),w=half+.42,h=top-bottom;
  beam(frame,spar,[-w,0,0],[w,0,0],.106,.106,10);
  const piece=(u,v)=>{
   const s=2*u-1,bulge=sin(v*PI);
   return [s*half*(1-.09*v-.024*bulge),-h*v+.64*(1-s*s)*v-.08,.13+.83*bulge*(1-.57*s*s)+.06*sin(16*PI*u)*bulge];
  };
  surface(frame,canvasCloth(0xfffcf8),32,9,piece);
  surface(frame,cloth(paint),20,1,(u,v)=>piece(u,.986+.014*v).map((a,i)=>i===2?a+.012:a));
  for(const k of sides){
   beam(frame,rope,[k*w,0,0],[.04,upper?.77:2.1,-.17],.022,.022,5);
   beam(frame,hemp,[k*(w-.24),0,0],[k*(w-.05),0,0],.125,.125,7);
   const p=piece(k>0?1:0,1);
   if(upper)beam(frame,rope,p,[k*half,-h-(top+.99)*.016,.03],.021,.021,5);
   else{
    const dz=k*.97-.17,d=width(z+dz)*k;
    beam(frame,rope,p,[d*cos(angle)-dz*sin(angle),3.22-top,d*sin(angle)+dz*cos(angle)],.021,.021,5);
   }
  }
 }
 // The ratlines splay towards the channels and taper into the masthead.
 function rig(g,z,top,beamWidth,paint){
  rod(g,spar,0,top/2+1.15,z,.216,top-2.3,.082,12);
  for(const y of [2.41,2.63,3.8,top*.62,top*.68,top-.54]){
   const r=.25-.132*(y-2.3)/(top-2.3);
   rod(g,tar,0,y,z,r,.128,r);
  }
  rod(g,rail,0,top*.654,z,.38,.38,.83,12);
  rod(g,tar,0,top*.665,z,.93,.103,.93,12);
  rod(g,rail,0,top+.766,z,.076,1.56,.046);
  rod(g,gilt,0,top+1.55,z,.098,.145,.086);
  const w=width(z);
  for(const k of sides){
   const line=(i,t)=>[k*mix(w+.27,.06,t),mix(2.6,top*.706,t),z+mix(.41*i-.83,.05*i-.13,t)-.68*sin(PI*t)];
   for(let i=0;i<5;i++){
    const [x,y,a]=line(i,0);
    cable(g,rope,[line(i,0),line(i,.33),line(i,.66),line(i,1)],.024,3);
    beam(g,tar,[x,y,a],[x*.86,1.05,a],.029,.029,5);
    ball(g,rail,x,y+.14,a,.08,.107,.094,rough);
   }
   for(let j=1;j<=23;j++)beam(g,rope,line(0,j/24),line(4,j/24),.013,.013,5);
   box(g,rail,k*w,2.47,z,.72,.148,2.21);
   beam(g,rope,[k*(w+.15),2.6,z-.9],[0,top-.6,z],.024,.024,5);
  }
  course(g,z+.18,top*.62,6.1,beamWidth,.13,paint);
  course(g,z+.145,top-.99,top*.636,beamWidth*.76,.13,paint,true);
 }
 function headsail(g,low,high,tack,tint){
  beam(g,rope,tack,high,.027,.027,5);
  surface(g,canvasCloth(tint),9,7,(u,v)=>{
   const p=low.map((a,i)=>mix(mix(a,tack[i],u),high[i],v));
   p[0]+=(.52+.09*sin(22*u))*sin(PI*v)*(1-u)+.28*sin(PI*u)*(1-v);
   p[1]+=.22*sin(PI*u)*(1-v);
   return p;
  });
 }
 function gun(g,k,z){
  const w=width(z),x=k*(w-.91);
  const s=group(g,x,2.3,z,k*PI/2);
  for(const side of sides){
   box(s,tim(0x913a21),side*.27,.33,0,.129,.37,1.27);
   for(const a of [-.42,.42]){
    beam(s,rail,[side*.28,.172,a],[side*.48,.172,a],.17,.17,9);
    beam(s,bronze,[side*.47,.172,a],[side*.519,.172,a],.054,.054,8);
   }
  }
  box(s,rail,0,.23,0,.64,.14,1.16);
  const bore=group(s,0,.575,0);
  bore.rotation.x=-.051;
  const tube=(a,b,r,t,c)=>beam(bore,c,[0,0,a],[0,0,b],r,t,12);
  const black=metal(0x343338);
  tube(-.56,1.42,.212,.126,black);
  for(const [a,r] of [[-.61,.24],[-.37,.225],[.22,.19],[1.23,.156],[1.39,.17]])tube(a,a+.066,r,r,black);
  tube(1.456,1.463,.098,.098,0x0d0f0f);
  ball(bore,black,0,0,-.59,.135,.134,.176,rough);
  solid(s,0,.2,1.05,1.49,1,false);
 }
 function quarterdeck(g){
  // Raised stern with broad steps, transom lights and a working space at the wheel.
  surface(g,weatheredMaterial('floor'),12,1,(u,v)=>{
   const z=mix(-11.5,-6.55,u);return [(2*v-1)*width(z),3.44,z];
  },true,(u,v)=>[v*2,u*1.65]);
  for(let i=0;i<8;i++){
   const z=-4.45-2.1*(i+.5)/8,h=1.14*(i+1)/8;
   box(g,i%2?spar:tim(0x98603c),0,2.3+h-.089,z,2*width(z),.176,.27);
  }
  box(g,tim(0x21404a),0,2.68,-11.5,5.02,1.53,.145);
  for(const y of [1.93,2.13,3.23,3.44])box(g,gilt,0,y,-11.582,5.17,.091,.11);
  for(let i=-3;i<=3;i++){
   const x=i*.629;
   box(g,rail,x,2.68,-11.597,.627,.944,.131);
   box(g,0xfcc572,x,2.68,-11.671,.535,.815,.027);
   for(let h=-1;h<=1;h++)box(g,rail,x,2.68+h*.212,-11.703,.537,.031,.043);
   for(const k of sides)box(g,rail,x+k*.091,2.68,-11.703,.033,.82,.04);
  }
  const wheel=group(g,0,4.52,-8.12);
  box(wheel,rail,0,-.54,-.27,.25,1.08,.24);
  beam(wheel,bronze,[0,0,-.45],[0,0,.14],.126,.126,10);
  hoop(wheel,spar,0,0,0,.49,.05);
  for(let i=0;i<8;i++){
   const a=TAU*i/8,f=d=>[d*sin(a),d*cos(a),0];
   beam(wheel,spar,f(.1),f(.765),.023,.031,7);beam(wheel,gilt,f(.456),f(.534),.059,.059);
   beam(wheel,rail,f(.593),f(.745),.044,.039,6);
  }
  solid(group(g,0,3.44,0),0,-8.21,1.23,.59,1.45,false);
  for(const k of sides){
   rod(g,rail,2.22*k,4.11,-11.45,.088,1.43);
   lamp(g,2.22*k,5.07,-11.45,1.45);
  }
 }
 // Raised rails follow the hull, leaving the gangway and gun ports open.
 function bulwarks(g,k,guns){
  const deck=group(g,0,2.3,0);
  const xs=[-11.5,-9,-6.55,-4.45,-3.1,-2.36,-1.2,1.2,1.51,2.61,4,5.1,6.2,7.3,7.96,9.06,9.83,10.5,11,11.5];
  for(let j=1;j<xs.length;j++){
   const a=xs[j-1],b=xs[j],z=(a+b)/2;
   if(k===1&&abs(z)<.8)continue;
   const gunport=guns.some(c=>abs(c-z)<.1);
   const bottom=gunport?.18:.34,top=gunport?.21:.96;
   const at=(u,h)=>[k*width(u),height(u)+h,u];
   for(const [m,h,r] of [[rail,-.026,.166],[spar,bottom*.31,.164],[wales,top,.16],[gilt,top+.073,.053]])
    beam(g,m,at(a,h),at(b,h),r,r,4);
   for(const u of [a,b])beam(g,rail,at(u,0),at(u,top),.121,.122,4);
   surface(g,tim(0x294446),1,1,(u,v)=>at(mix(a,b,u),v*bottom));
   surface(g,rail,1,1,(u,v)=>{
    const p=mix(a,b,u);return [k*width(p),mix(2.26,height(p),v),p];
   });
   const dx=k*(width(b)-width(a));
   const range=group(deck,k*(width(a)+width(b))*.5,0,z,atan2(dx,b-a));
   solid(range,0,0,.163,hypot(dx,b-a),1.25,false).minFeet=.6;
  }
  if(k===1)solid(deck,0,-11.46,5.15,.16,2.1,false).minFeet=.6;
 }
 function brig(g,paint=0x28616a){
  hull(g,-11.5,11.5,width,2.3,tim(paint),true);
  quarterdeck(g);
  const guns=[2.06,6.75,8.51];
  for(const k of sides){
   bulwarks(g,k,guns);
   for(const z of guns)gun(g,k,z);
   beam(g,rope,[0,19,-2.75],[k*2.39,4.35,-10.65],.024,.024,5);
   beam(g,rope,[0,5.39,16.58],[k*2.71,2.45,7.31],.022,.022,5);
  }
  rig(g,-2.75,19.5,5.86,paint);
  rig(g,5.1,16.25,4.62,paint);
  beam(g,rope,[0,19,-2.75],[0,15.99,5.1],.031,.031,5);
  beam(g,spar,[0,2.53,9.11],[0,5.39,16.58],.195,.078,10);
  beam(g,tar,[0,.15,10.33],[0,5.39,16.58],.041,.041,6);
  headsail(g,[.1,5.91,7.43],[0,15.71,5.1],[0,5.39,16.58],0xffedcd);
  // Deck hatch, belaying pins and two anchors held in their bow tackles.
  box(g,tar,0,2.309,1.24,1.49,.018,1.49);
  for(const k of sides){
   box(g,rail,k*.72,2.337,1.24,.104,.074,1.56);
   box(g,rail,0,2.337,1.24+k*.72,1.56,.074,.104);
   const tackle=group(g,k*2.9,1.83,7.92,k*1.04);
   const black=metal(0x28272a);
   hoop(tackle,black,0,1.13,0,.142,.037);
   rod(tackle,black,0,.11,0,.087,1.77,.061);
   beam(tackle,rail,[-.69,.75,0],[.69,.75,0],.129,.151,4);
   cable(tackle,black,[[-.66,-.317,0],[-.44,-.649,0],[0,-.82,0],[.44,-.649,0],[.66,-.317,0]],.077,7);
   for(const side of sides){
    const fluke=rod(tackle,black,side*.664,-.277,0,.165,.4,.018,3);
    fluke.rotation.z=-side*.34;
   }
   cable(g,hemp,[[k*1.31,3.126,9.94],[k*2.64,2.81,9.28],[k*2.9,2.954,7.92],[k*2.7,3.15,7.89]],.042);
   for(const z of [-2.75,5.1])for(let i=-2;i<=2;i++)
    rod(g,spar,k*width(z),2.831,z+i*.265,.037,.396,.026,6);
  }
  for(let i=-5;i<=5;i++){
   box(g,tim(0x764428),i*.123,2.341,1.24,.046,.039,1.4);
   box(g,spar,0,2.329,1.24+i*.123,1.41,.039,.037);
  }
  for(const z of [-2.75,5.1]){
   solid(g,0,z,.51,.51,12,false);
   for(let i=0;i<4;i++)hoop(g,hemp,0,2.352,z,.307+i*.046,.021).rotation.x=PI/2;
  }
  // An underwater hull avoids passing through the ship while swimming.
  for(let i=-11;i<12;i++)
   solid(g,0,i,2*width(i),1.01,2.3,false).maxFeet=.6;
  pack(g);
 }
 function cutter(g,paint=0x9a3c2a){
  const half=z=>1.223-.409*(max(0,1.05-z)/3.05)**2-1.189*(max(0,z-1.05)/3.55)**2.32;
  hull(g,-2,4.6,half,1.3,tim(paint),false);
  for(const k of sides){
   for(const [t,h,r] of [[rail,.075,.126],[gilt,.159,.048],[rail,.262,.111]])
    cable(g,t,Array.from({length:10},(_,i)=>{
     const z=-2+i*6.6/9;return [k*half(z),1.3+h+.078*(z-1.2)**2/3,z];
    }),r*.65);
   for(let i=0;i<8;i++){
    const z=-2+i*6.46/7;
    rod(g,rail,k*half(z),1.45,z,.05,.31+.045*(z-1.2)**2);
   }
   beam(g,rope,[k*1.17,1.55,1.24],[0,7.53,1.82],.019,.019,5);
   beam(g,rope,[k*1.12,1.56,2.38],[0,7.53,1.82],.018,.018,5);
   beam(g,rail,[k*.758,1.52,-2],[k*.89,1.52,-1.01],.082);
  }
  box(g,rail,0,1.517,-2,1.65,.46,.115);
  box(g,gilt,0,1.76,-2,1.64,.055,.131);
  box(g,spar,0,1.61,-1.39,1.88,.123,.36);
  box(g,rail,0,.38,-2.16,.145,2.26,.324);
  beam(g,spar,[0,1.63,-2.28],[.41,1.89,-.62],.072,.048);
  rod(g,spar,0,4.55,1.82,.112,6.51,.062,9);
  for(const y of [1.35,1.6,3.54,6.36,7.57])rod(g,tar,0,y,1.82,.12,.1,.12);
  beam(g,spar,[0,1.4,3.6],[0,2.12,5.63],.115,.05);
  beam(g,rope,[0,.36,4.15],[0,2.12,5.63],.021,.021,5);
  headsail(g,[.15,2.39,2.33],[0,7.37,1.82],[0,2.12,5.63],0xfff8ea);
  // Sheet the gaff sail out to the side, leaving a clear view over the helm.
  const boom=(u,v)=>[u*(2.14-.36*v),3.49+.53*u+v*(2.86+.92*u),1.81-u*(2.65-.74*v)];
  for(const v of [0,1])beam(g,spar,boom(-.07,v),boom(1.05,v),.075,.044);
  beam(g,rope,boom(.72,1),[0,7.59,1.82],.016,.016,5);
  beam(g,rope,boom(1,0),[.77,1.67,-1.76],.022,.021,5);
  function stripe(t,v0,v1){
   surface(g,t,16,6,(u,v)=>{
    v=mix(v0,v1,v);
    const p=boom(u,v),belly=sin(u*PI)*sin(v*PI)*(.34+.037*sin(u*TAU*7));
    p[0]+=belly;p[2]+=belly;return p;
   });
  }
  stripe(canvasCloth(0xfffaf0),0,.87);
  stripe(cloth(paint),.87,.965);stripe(cloth(0xf5c894),.965,1);
  for(let i=0;i<7;i++)lashing(g,0,3.78+i*.37,1.82,.132,.013);
  for(let i=0;i<4;i++)lashing(g,-.51,1.333+i*.021,2.22,.227+i*.021,.017);
  pack(g);
 }
 function pennant(g,x,y,z,w,h,color,wind=.19){
  const flag=surface(g,color?.isMaterial?color:cloth(color),16,4,(u,v)=>[u*w,-v*h,0]);
  flag.position.set(x,y,z);flag.rotation.y=wind;
  const pos=flag.geometry.attributes.position;
  return elapsed=>{
   const t=reducedMotion.matches?0:elapsed;
   for(let j=0;j<=4;j++)for(let i=0;i<=16;i++){
    const u=i/16,v=j/4,s=1-.23*(1-abs(v*2-1))*u**4;
    const wave=sin(9*u-5*t+z);
    pos.setXYZ(17*j+i,w*u*s,h*(-v-.22*u+.09*u*wave),h*u*(.21*wave+.19*sin(4*u-3*t+z)));
   }
   pos.needsUpdate=true;flag.geometry.computeVertexNormals();
  };
 }
 function pier(g,w,d,lanterns=true){
  // Separate boards and angled braces catch the low sun and light the underside.
  const n=max(1,round(d/.34)),r=w/2-.157,rows=max(1,Math.ceil((d-.4)/3.1));
  box(g,tim(0x372622),0,-.183,d/2,w,.086,d);
  for(let i=0;i<n;i++){
   const dye=[0xfff9f0,0xeee7d9,0xfdf7f0,0xded7c7,0xf7ecdb][i%5];
   box(g,weatheredMaterial('timber',dye),0,-.075,d*(i+.5)/n,w+.04*sin(42*i),.15,d/n-.014);
  }
  for(const k of sides){
   box(g,rail,k*r,-.291,d/2,.27,.25,d);
   for(let i=0;i<=rows;i++){
    const z=.2+(d-.4)*i/rows,x=k*r;
    rod(g,rail,x,-1.9,z,.186,4.82,.166,9);
    rod(g,spar,x,.511,z,.164,.012,.164,9);
    rod(g,tar,x,.396,z,.181,.076,.181,10);
    for(let j=0;j<3;j++)lashing(g,x,.117+j*.051,z,.176,.027);
    solid(g,x,z,.302,.302,.54,false);
    if(i<rows)beam(g,rail,[x,-1.35,z],[x,-.21,z+1.29],.101,.129,4);
    if(lanterns&&(i===rows||i===0&&d>15))lamp(g,x,.759,z,1.34);
   }
  }
  pack(g);
 }
 return {brig,width,height,cutter,pennant,pier};
})();

// Costumes for the shared character rig. +Z is forward, lengths in metres.
// Index alternates cuts and hairstyles. Pass the resident's dye to match
// their distant silhouette. Neither the simulation nor its seed changes.
function dressSeafarer(actor,style,index=0,dye){
 const {rig,gear}=actor,{torso,head,chest,parts,cape}=rig;
 const captain=style==='captain',guard=style==='guard',crew=style==='crew',woman=index%2===1;
 const navy=0x143f4e,cream=0xffe6ba,bronze=0xb68146,thread=0xefbc70;
 const hide=0x5d3525,strap=0x39211d,welt=0x994d2d,tar=0x241e20;
 const color=captain?navy:dye||(guard?0x962733:[0x2a6670,0x964734,0xe3b970,0x607a69,0x954e53][index%5]);
 const lining=captain?0x1e6670:guard?0x233d55:cream;
 const sash=captain?0xc52c24:guard?0xf9dfaf:[0xb5392a,0x366893,0xd78b30,0x972734][index%4];
 const sides=[-1,1],id=portrait(actor.name||'captain');
 const skin=captain?0xcc8863:[0xdd9c76,0xb67550,0x905738,0xc2835d,0xe2ad89,0x814831][(id>>>9)%6];
 const hair=captain?0x52311f:[0x2e211d,0x1f181a,0x562717,0x38211e,0x231813,0x73635b][(id>>>16)%6];
 function stitch(g){
  pack(g,true,m=>m.map===assets3.fabric?4:[hide,strap,tar,welt].includes(m.color.getHex())?2:m.color.getHex()===hair?3:m.color.getHex()===skin?1:0);
  rig.dress(g);
 }
 function buckle(g,x,y,z,r){
  const b=group(g,x,y,z);
  for(const s of sides){
   box(b,thread,r*.62*s,0,0,.009,r,.013);
   box(b,thread,0,.46*r*s,0,r*1.26,.009,.013);
  }
  box(b,bronze,0,.005,.005,.96*r,.009,.009);
  return b;
 }
 // Reuse the character's facial model without the integrated steel cap,
 // bonnet or bun, preserving hands, complexion and named beard choices.
 if(!captain){
  const saved=seed;seed=id;
  head.clear();
  face(head,5,skin,hair,color,id,actor.role,actor.name);
  seed=saved;
 }
 const locks=captain?head.userData.hair:head;
 const cap=group(locks),queue=group(locks);
 if(captain||woman||guard){
  const tail=group(queue,0,-.041,-.131);
  tail.rotation.x=.39;
  for(let i=0;i<6;i++){
   const a=TAU*i/6;
   ball(tail,i%3?hair:C(hair).multiplyScalar(1.46).getHex(),.026*sin(a),-.096,.029*cos(a),.038,.144,.034,rocky).rotation.z=.15*cos(a);
  }
  rod(tail,captain?cloth(sash):tar,0,-.05,0,.069,.032,.066);
  if(woman)ball(tail,hair,0,-.067,0,.094,.102,.094,rocky);
 }
 if(captain||crew||woman){
  const scarf=group(cap,0,.066,-.013);
  scarf.rotation.z=.074;
  form(scarf,cloth(sash),[[-.023,.154,.172],[.008,.169,.187],[.026,.174,.185],[.034,.17,.182],[.052,.171,.189],[.095,.174,.181]],18,.021);
  if(!captain&&!(crew&&index%4===0)&&!guard){
   ball(scarf,cloth(sash),0,.085,0,.193,.139,.191,sphere);
   ball(scarf,cloth(sash),.131,.013,-.106,.054,.041,.058,rough);
   for(const s of sides)ball(scarf,cloth(sash),.153,-.066,-.126+s*.031,.035,.111,.022,rough).rotation.z=.27;
  }
 }
 if(captain||guard||crew&&index%4===0){
  // The brim rolls up into the crown between each pair of points.
  const hat=group(cap,0,.117,-.014,captain?-.16:0);
  hat.rotation.z=captain?-.077:.02;
  hat.rotation.x=-.043;
  form(hat,tar,[[-.024,.176,.182],[.036,.176,.18],[.137,.144,.155],[.149,.113,.121]],24);
  form(hat,cloth(captain?0x953226:lining),[[-.004,.181,.185],[.04,.177,.183]],24);
  function brim(u,v){
   const a=TAU*u,t=(1-cos(a*3))*.5;
   const r=.148+.186*v-.159*t*v*v+.031*t*sin(PI*v);
   return [sin(a)*r,.01-.046*sin(PI*v)+.126*t*v*v+.02*cos(2*a)*v,cos(a)*r];
  }
  const n=captain?60:33;
  surface(hat,tar,n,6,brim);
  for(const [v,r,c] of [[1,.007,thread],[.901,.003,bronze]]){
   const line=Array.from({length:n+1},(_,i)=>brim(i/n,v));
   cable(hat,c,line,r,4);
  }
  const pin=group(hat,-.187,.073,.099,-1.03);
  for(let i=0;i<9;i++){
   const a=TAU*i/9;
   ball(pin,cloth(i%2?0xa7251f:0xc83824),.03*sin(a),.03*cos(a),0,.016,.026,.008,rough).rotation.z=-a;
  }
  ball(pin,thread,0,0,.011,.022,.022,.009,rocky);
  if(captain){
   const plume=(u,v)=>[.018-.067*v+.025*(2*u-1)*sin(PI*v),.014+.195*v-.105*v*v+.057*(2*u-1)*sin(PI*v),
    .012-.204*v*v+.052*v+.023*sin(PI*u)*sin(PI*v)];
   surface(pin,cloth(0xc33524),4,14,plume);
   cable(pin,0xf2bc68,Array.from({length:10},(_,i)=>plume(.5,i/9)),.003);
  }
 }else if(!woman&&!crew&&index%4===0){
  rod(cap,0xd3963e,0,.109,0,.294,.022,.297,21);
  rod(cap,0xeab964,0,.176,0,.185,.134,.139,19);
  rod(cap,cloth(color),0,.144,0,.185,.04,.176,19);
 }
 if(captain){stitch(queue);stitch(cap)}
 else stitch(head);

 // The separate armor slots can be worn over the shirt. The shoulder
 // belt follows the outside of an equipped breastplate.
 torso.visible=false;cape.visible=false;
 const jacket=group(chest),kit=captain?group(chest):jacket,belt=group(kit);
 const coat=cloth(color),shirt=cloth(cream);
 rod(jacket,skin,0,.613,.006,.083,.176,.086);
 form(jacket,coat,[[-.121,.262,.182],[.015,.214,.157],[.135,woman?.182:.209,.146],[.305,.23,.157],[.46,.272,.174],[.535,.247,.145],[.581,.119,.099]],22,.014);
 form(jacket,shirt,[[.109,.115,.085,.07],[.319,.118,.111,.07],[.462,.151,.112,.07],[.567,.114,.075,.07]],14,.021);
 for(const s of sides){
  const panel=[[.065,.169,.146],[.089,.321,.147],[.107,.436,.158],[.15,.481,.143],[.113,.51,.156],[.157,.557,.126],[.074,.607,.109]];
  surface(jacket,cloth(lining),1,6,(u,v)=>{
   const [x,y,z]=panel[round(v*6)];
   return [s*(x-.059*u),y,z+.037*u];
  });
  cable(jacket,thread,panel.map(([x,y,z])=>[x*s,y,z+.003]),.005,4);
  for(let i=0;i<5;i++)ball(jacket,thread,s*(.064+.008*i),.198+i*.061,.169+i*.004,.011,.011,.008,rough);
 }
 form(jacket,cloth(lining),[[.532,.148,.142],[.589,.184,.131],[.637,.141,.129]],20,.026);
 ball(jacket,shirt,0,.551,.151,.061,.053,.05,rocky);
 for(const s of sides)ball(jacket,shirt,.026*s,.492,.174,.034,.079,.023,rocky).rotation.z=.27*s;
 if(!captain&&woman&&!crew&&!guard){
  form(jacket,coat,[[-.532,.37,.302],[-.342,.337,.269],[-.04,.269,.179],[.089,.22,.157]],22,.047);
  form(jacket,cloth(lining),[[-.512,.373,.31],[-.482,.369,.309]],22,.047);
 }else if(!captain&&guard)form(jacket,coat,[[-.273,.322,.241],[-.121,.272,.194],[.051,.235,.155]],20,.035);
 // Three folds wrap the sash under the waist belt. Contrasting knots
 // and the brass buckle give the silhouette a readable centre.
 for(let i=0;i<3;i++){
  const h=.022+i*.044,r=.242-.008*i;
  const band=form(jacket,cloth(C(sash).multiplyScalar(.82+.18*i).getHex()),
   [[h-.034,r,.173],[h+.008,r+.009,.187],[h+.051,r-.002,.172]],20,.01);
  band.rotation.z=.042*(i%2?1:-1);
 }
 form(jacket,strap,[[.002,.249,.195],[.064,.244,.193]],22);
 buckle(jacket,0,.033,.195,.069);
 if(captain||crew||guard){
  const points=[[-.203,.123,.123],[-.068,.252,.183],[.064,.398,.209],[.144,.494,.179],[.186,.561,.103],
   [.19,.586,.005],[.171,.549,-.112],[.094,.469,-.184],[-.022,.348,-.188],[-.135,.219,-.153],[-.22,.114,-.106]];
  const path=(u,v)=>{
   const [x,y,z]=points[round(v*(points.length-1))],w=u-.5;
   return [x+.066*w,y-.069*w*min(1,abs(z)*9),z-.02*w];
  };
  surface(belt,hide,2,points.length-1,path);
  for(const u of [.049,.95])cable(belt,bronze,points.map((_,i)=>path(u,i/(points.length-1))),.004,4);
  buckle(belt,.055,.394,.211,.075).rotation.z=-.736;
  for(let i=0;i<3;i++)ball(belt,thread,.101-.033*i,.47-.034*i,-.191,.009,.009,.008,rough);
  const pouch=group(kit,.163,.026,-.175,PI-.51);
  box(pouch,hide,0,-.017,0,.147,.122,.061);
  box(pouch,welt,0,.015,.029,.146,.067,.028);
  ball(pouch,thread,0,.004,.046,.014,.014,.006,rough);
  ball(kit,cloth(sash),-.195,.09,-.129,.065,.064,.053,rocky);
  for(const side of sides)ball(kit,cloth(sash),-.227,.019,-.153+side*.022,.043,.115,.024,rough).rotation.z=-.34;
 }
 stitch(jacket);
 if(captain)stitch(belt);
 for(const {upper,lower,shin,s} of parts){
  if(!captain&&!guard&&!crew)continue;
  const boot=group(shin);
  if(captain||guard){
   const sleeve=group(upper),cuff=group(lower);
   // Arms and greaves remain independent equippable objects.
   for(const g of upper.children)if(g!==lower&&g!==sleeve&&!gear.arms.includes(g))g.visible=false;
   form(sleeve,coat,[[-.335,.081,.082],[-.189,.096,.105],[-.06,.112,.113],[.018,.117,.114],[.056,.103,.096],[.085,.057,.061]],14,.028);
   if(captain){
    const seam=group(sleeve,0,.057,0);
    seam.rotation.z=.035*s;
    form(seam,cloth(lining),[[-.016,.115,.115],[.008,.108,.103],[.026,.082,.086],[.035,.051,.056]],16);
    form(seam,thread,[[-.019,.116,.116],[-.012,.116,.116]],16);
   }
   form(cuff,coat,[[-.24,.081,.08],[-.137,.089,.092],[-.011,.086,.091],[.036,.074,.073]],14,.022);
   form(cuff,cloth(lining),[[-.252,.09,.092],[-.221,.105,.109],[-.129,.117,.118]],14,.012);
   for(const [y,r] of [[-.132,.122],[-.161,.118],[-.236,.106]])rod(cuff,thread,0,y,0,r,.008,r,14);
   for(let j=0;j<3;j++)ball(cuff,bronze,(.11-.014*abs(j-1))*s,-.183,.049*(j-1),.012,.013,.012,rough);
   stitch(sleeve);stitch(cuff);
  }
  form(boot,strap,[[-.225,.083,.09],[-.111,.111,.117],[-.067,.123,.127],[-.006,.115,.107]],14,.012);
  rod(boot,hide,0,-.069,0,.126,.024,.126,14);
  box(boot,bronze,.119*s,-.062,0,.016,.036,.049);
  stitch(boot);
 }
 if(!captain){
  // The civilian and watch costumes have no cape.
  rig.drape=()=>{};
  return;
 }

 // The scabbard is part of the kit. Its hilt disappears when drawn.
 const sheath=group(kit,-.265,.028,.028);
 sheath.rotation.x=.87;sheath.rotation.z=-.12;
 form(sheath,tar,[[-.914,.018,.018,.087],[-.801,.036,.024,.064],[-.53,.042,.027,.02],[0,.049,.03]],10);
 for(const y of [-.892,-.217,-.028])rod(sheath,bronze,0,y,y<-.5?.079:0,.053,.037,.052).scale.z=.69;
 function hilt(parent){
  rod(parent,tar,0,0,0,.027,.24,.024);
  for(let i=0;i<=6;i++)rod(parent,i%6?bronze:thread,0,-.114+i*.038,0,.029,.008,.029);
  ball(parent,thread,0,-.131,0,.038,.033,.036);
  box(parent,bronze,0,.125,0,.194,.026,.06);
  cable(parent,thread,[[-.081,.129,0],[-.107,.063,0],[-.076,-.084,0],[-.016,-.124,0]],.014);
  ball(parent,bronze,-.045,.109,0,.078,.042,.081,rocky);
 }
 const carried=group(chest);carried.position.copy(sheath.position);carried.rotation.copy(sheath.rotation);
 hilt(group(carried,0,.125,0,PI).rotateX(PI));
 const blade=gear.sword[0];blade.clear();hilt(blade);
 form(blade,metal(0xc9d2d6),[[.126,.049,.012],[.52,.045,.013,0,.009],[.81,.041,.011,0,.041],[.982,.038,.009,0,.091],[items.sword.extension,.001,.001,0,.154]],4);
 stitch(carried);stitch(blade);
 // Brass-bound flintlock tucked through the sash, decorative only.
 const sidearm=group(kit,.199,.064,.118,.62);
 sidearm.rotation.z=.89;
 form(sidearm,welt,[[-.194,.024,.025],[-.046,.029,.03],[.058,.027,.031],[.115,.027,.026,0,.036],[.144,.036,.034,0,.071]],10);
 rod(sidearm,metal(0x5f5e56),-.017,-.101,0,.021,.259,.022);
 hoop(sidearm,thread,.041,.008,.002,.033,.006,1.35);
 ball(sidearm,thread,.071,.139,0,.039,.017,.038,rocky);
 beam(sidearm,bronze,[-.015,.04,.018],[-.065,.041,.027],.011);
 stitch(kit);
 rig.pack=kit;
 captainTails(rig,(asleep)=>{
  kit.visible=!resting;carried.visible=!resting&&worn.weapon!=='sword';
  cap.visible=!asleep;queue.visible=!asleep;
  belt.scale.z=worn.chest==='plate'?1.31:1;
 });
}

// Two vented panels share the player's original cloth material and rain
// response. Sample the shared wind and leg stride when displacing the hem.
function captainTails(rig,dress){
 const {cape,cloth}=rig;
 cape.material.map=texture(256,384,(c,w,h)=>{
  const wash=c.createLinearGradient(0,0,0,h);
  wash.addColorStop(0,'#112735');wash.addColorStop(.51,'#205264');wash.addColorStop(1,'#153346');
  c.fillStyle=wash;c.fillRect(0,0,w,h);
  c.fillStyle='#387378';c.fillRect(0,0,16,h);c.fillRect(w-16,0,16,h);c.fillRect(0,h-23,w,23);
  for(const [x,color] of [[5,'#ecc480'],[13,'#c68f56'],[26,'#ae854a']]){
   c.strokeStyle=color;c.lineWidth=x===5?4:2;
   c.setLineDash(x===26?[4,6]:[]);
   c.strokeRect(x,-2,w-2*x,h-x);
  }
  for(const x of [49,w-49]){
   c.save();c.translate(x,h-53);c.rotate(PI/4);
   c.fillStyle='#f0c886';c.fillRect(-10,-10,20,20);
   c.fillStyle='#132738';c.fillRect(-6,-6,12,12);
   c.restore();
  }
  const scatter=worldRandom('coat lining');
  for(let i=0;i<8300;i++){
   c.fillStyle=i%2?'#e7d5a91b':'#110e0c30';
   c.fillRect(scatter(0,w),scatter(0,h),.9,scatter(1,7));
  }
 },false);
 const folds=[],uv=[],indices=[],cols=17,rows=12;
 for(const side of [-1,1])for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
  const u=i/cols,v=j/rows,k=folds.length,a=1.97*u;
  const pleat=.016*sin(a*12+v);
  const x=side*((.222+.135*v+pleat)*sin(a)+.045*v*v);
  const y=.055-v*(.602-.247*u**3+.024*sin(7*u));
  const z=-(.178+.083*v+pleat)*cos(a)-.077*v;
  folds.push({x,y,z,v,u,side});uv.push(u,1-v);
  if(i&&j)indices.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);
 }
 cape.geometry.dispose();
 const panel=cape.geometry=geo(new Float32Array(folds.length*3),indices,uv);
 const p=panel.attributes.position;
 p.setUsage(T.DynamicDrawUsage);panel.attributes.normal.setUsage(T.DynamicDrawUsage);
 rig.drape=(t,pace,step)=>{
  dress(!!resting?.sleeping);
  cape.visible=!resting;
  if(resting)return;
  const {cross,tail,flutter,tuck}=cloth;
  const wind=climate.wind;
  for(let i=0;i<folds.length;i++){
   const {x,y,z,v,u,side}=folds[i],free=v*v;
   const breeze=flutter*sin(3*wind+6*u-3*v);
   const swing=pace*(.22-.12*cos(step)*side);
   if(mount){
    p.setXYZ(i,x+side*free*.097,y*(1-v)+v*(.07-.22*u),z-v*.47);
   }else{
    p.setXYZ(i,x+free*(.52*cross+breeze),y+free*(.46*tuck+.11*pace+.11*abs(tail)),
     z-free*(swing+.66*tail+breeze));
   }
  }
  if(tuck===1)settleCloak(cape);
  p.needsUpdate=true;panel.computeVertexNormals();
 };
 rig.drape(0,0,0);
}

// Instanced coconut trees. Heights, leaf bases and bends are in fractions
// of one tree. The faster distant crown keeps the same curved silhouette.
function tropicalCanopy(){
 const leaf=texture(256,512,(c,w,h)=>{
  const random=worldRandom('pinnae');
  c.fillStyle='#bad071';c.fillRect(126,0,4,h);
  for(const s of [-1,1])for(let i=0;i<60;i++){
   const t=i/60,y=h*(1-t),span=122*pow(sin(PI*(.02+.97*t)),.61)*random(.81,1);
   c.fillStyle=['#7fa438','#628628','#60862b','#8aa93f','#9fad4f'][floor(random(0,5))];
   const u=128+s*span,dy=random(28,78)*(.21+.8*t);
   c.beginPath();c.moveTo(128,y);c.quadraticCurveTo(u,y-dy*.61,u,y-dy);
   c.quadraticCurveTo(u-s*span*.42,y-dy*.42,128,y-random(6,17));c.fill();
  }
 },false);
 function fronds(far,fan=false){
  const pos=[],idx=[],colors=[],uv=[],random=worldRandom('fronds');
  const n=far?4:9,count=fan?11:16;
  for(let i=0;i<count;i++){
   const a=i*2.4+random(-.16,.16),f=i/count,S=sin(a),K=cos(a);
   const length=random(.36,.5)*(1-.42*f*f),h=.08+.36*f,span=fan?.112:.066;
   const shade=random(.71,1.08)*(.76+.33*f);
   for(let j=0;j<=n;j++){
    const t=j/n,r=t*length,y=.82+h*t-(.337-.072*f)*t*t;
    const k=pos.length/3;
    for(const s of [-1,0,1]){
     const w=s*span;
     pos.push(.084+r*S+w*K,y-abs(w)*(.43+.52*t),r*K-w*S);
     const v=shade*(s?.86:1.13);
     colors.push(v,v,v);uv.push(.5+.5*s,t);
    }
    if(j)for(const m of [k,k+1])idx.push(m-3,m-2,m,m,m-2,m+1);
   }
  }
  return geo(pos,idx,uv,colors);
 }
 function stem(rings=40,section=8){
  const pos=[],idx=[],colors=[];
  for(let j=0;j<=rings;j++)for(let i=0;i<section;i++){
   const t=j/rings,a=i*TAU/section,u=.084*t*(2-t);
   const r=.0175+.016*pow(1-t,14)+.008*pow(t,8)+(j%2?.002:0);
   pos.push(u+r*sin(a),.84*t,r*cos(a));
   const v=j%2?.63:1;
   colors.push(.37*v,.233*v,.119*v);
   const k=section*j+i,next=section*j+(i+1)%section;
   if(j)idx.push(k-section,next-section,k,k,next-section,next);
  }
  return geo(pos,idx,null,colors);
 }
 function foliage(map,alphaTest){
  const opt={map,alphaTest,side:T.DoubleSide};
  const m=new T.MeshLambertMaterial({...opt,vertexColors:true});
  const depth=m.userData.depth=new T.MeshDepthMaterial({...opt,depthPacking:T.RGBADepthPacking});
  for(const a of [m,depth]){
   a.customProgramCacheKey=()=>'palm';
   a.onBeforeCompile=s=>bendFoliage(s,'.096*smoothstep(.55,1.1,position.y)',true);
  }
  return m;
 }
 const stemGeo=stem(),farStem=stem(3,5),fine=fronds(false),far=fronds(true),fan=fronds(false,true);
 const frondMat=foliage(leaf,.34),bark=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
 const branch=treeStem(true),canopy=leafCrown(false,false),simple=distantTree(leafCrown(false,true));
 const forest=foliage(assets3.crown,.44),distant=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
 const timber=new T.MeshLambertMaterial({map:assets3.bark,side:T.DoubleSide});
 function batch(tile,offshore=false){
  const palms=[],broad=[],small=[];
  for(const t of tile.trees){
   if(t.palm||t.y<2||t.angle<1.67)palms.push(t);
   else broad.push({...t,color:t.color.clone().multiply(C(t.angle<3?0x527330:0x719636))});
   if(!offshore&&!t.palm&&t.angle<2.8)small.push({...t,h:1.65,w:3.3,y:t.y+.2});
  }
  // Unreachable islands need only one set of crowns and simplified trunks.
  if(offshore){
   instanceSet(tile,farStem,bark,palms);
   instanceSet(tile,far,frondMat,palms);
   instanceSet(tile,simple,distant,broad);
   return;
  }
  instanceSet(tile,stemGeo,bark,palms);
  instanceSet(tile,fine,frondMat,palms,1);instanceSet(tile,far,frondMat,palms,2);
  instanceSet(tile,fan,frondMat,small,1);
  instanceSet(tile,branch,timber,broad.map(t=>({...t,color:C(0x865f3f)})),1);
  instanceSet(tile,canopy,forest,broad,1);
  instanceSet(tile,simple,distant,broad,2);
 }
 function plant(x,z,h,angle,w=h){
  const tile=valleyTiles.find(t=>x>=t.x-24&&x<t.x+24&&z>=t.z-24&&z<t.z+24);
  const y=elevation(x,z);
  tile.trees.push({x,y:y-.12,z,w,h,angle,color:C(0xffffff),palm:true});
  tile.trunks.push({x,z,r:.024*w,top:y+h*.82});
 }
 // Two crossed, textured faces keep the treeline on distant slopes when
 // streamed groves fade out. Match their roots and overlap the coarse ground.
 function skyline(trees){
  if(!trees.length)return;
  const draw=worldRandom('island canopy');
  const map=texture(128,192,c=>{
   c.fillStyle='#59422e';c.fillRect(60,47,8,145);
   for(let i=0;i<32;i++){
    const a=2.4*i,r=draw(0,37);
    c.fillStyle=i<12?'#41552c':i%3?'#718942':'#94ad52';
    c.beginPath();c.arc(64+r*cos(a),53+r*sin(a)-i*.24,draw(12,21),0,TAU);c.fill();
   }
  },false);
  const pos=[],uv=[],idx=[];
  for(const a of [0,PI/2]){
   const k=pos.length/3;
   for(const t of [0,1])for(const s of [-1,1]){
    pos.push(.37*s*cos(a),t*1.43-.5,.37*s*sin(a));uv.push((s+1)/2,t);
   }
   idx.push(k,k+1,k+3,k,k+3,k+2);
  }
  const m=new T.MeshLambertMaterial({map,alphaTest:.38,side:T.DoubleSide});
  const forest=instances(geo(pos,idx,uv),distanceMaterial(m,'backdrop'),trees);
  forest.name='Island canopy';world.add(forest);
 }
 return {batch,plant,skyline};
}

// A world supplies the hull, deck and safe berths. Boat poses use the helm
// as their origin, with +Z toward the bow. Sleeping and walking stay ashore.
function sailingVessel({name,make,berths,blocks,deck=1.3}){
 let hull,keel,underway=false,speed=0,rudder=0,lastWarning=-10;
 const wake=[];
 function init(){
  hull=make();
  keel=solid(hull,0,1.05,2.14,5.84,1.28,false);
  keel.maxFeet=waterLevel+.49;
  moor(berths[0]);
  const foam=texture(128,256,(c,w,h)=>{
   const roll=worldRandom('wake');
   for(let i=0;i<1200;i++){
    const u=roll(-1,1),t=roll();
    c.fillStyle='rgba(233,255,255,'+(.68*(1-t)*(1-abs(u)))+')';
    c.beginPath();c.ellipse(w*(.5+u*(.12+t*.38)),h*(1-t),roll(1,5),roll(1,7),0,0,TAU);c.fill();
   }
  },false);
  for(const s of [-1,1]){
   const m=new T.MeshBasicMaterial({map:foam,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide});
   const plume=shaped(hull,plane,m,s*1.86,.066,-3,2.1,8,1,false);
   plume.rotation.set(-PI/2,-s*.235,0,'YXZ');
   wake.push(plume);
  }
  animations.push(t=>{
   const roll=reducedMotion.matches?0:.025*sin(t*1.89);
   hull.rotation.z=roll+rudder*speed*.006;
   hull.position.y=waterLevel+roll;
   for(const plume of wake){
    plume.position.y=.068-roll-hull.rotation.z*plume.position.x;
    plume.visible=abs(speed)>.38;
    plume.material.opacity=clamp(speed*.113,0,.92);
   }
  });
 }
 function alignKeel(){
  const {x,z}=hull.position,a=hull.rotation.y;
  keel.s=sin(a);keel.c=cos(a);keel.x=x+1.05*keel.s;keel.z=z+1.05*keel.c;
 }
 function moor(b){
  hull.position.set(b.x,waterLevel,b.z);
  hull.rotation.set(0,b.angle,0,'YXZ');alignKeel();
 }
 function carry(){
  alignKeel();
  hero.body.position.copy(hull.position);hero.body.position.y+=deck;
  hero.body.rotation.y=hull.rotation.y;
 }
 function board(berth){
  if(berth)moor(berth);
  clearInput();cancelDraw();groundVelocity.set(0,0,0);
  swimming=false;underway=true;speed=rudder=0;
  carry();yaw=hull.rotation.y-PI;pitch=.269;zoom=6;follow(0,true);
  displayMessage(name,keyLabel('KeyW')+' / '+keyLabel('KeyS')+' sail or reverse  ·  '+keyLabel('KeyA')+' / '+keyLabel('KeyD')+' steer  ·  '+keyLabel('Space')+' brake',5);
 }
 function release(){
  if(!underway)return;
  underway=false;speed=rudder=0;pitch=.16;zoom=4;
 }
 function leave(b){
  const p=hero.body.position;
  clearInput();release();
  if(b){
   moor(b);
   p.set(b.u,waterLevel+deck,b.v);
   hero.body.rotation.y=b.angle+PI;
  }else{
   const a=hull.rotation.y;
   let spot;
   for(const side of [1,-1]){
    const x=p.x+side*2*cos(a),z=p.z-side*2*sin(a);
    if(!blocks(x,z,.35)&&max(abs(x),abs(z))<mapLimit){spot=[x,z];break}
   }
   if(!spot){board();return}
   p.set(spot[0],waterLevel-swimDepth,spot[1]);
   updateTravel(0,0,false);
  }
  yaw=hero.body.rotation.y-PI;
  travel(p);follow(0,true);
 }
 function action(p){
  if(underway){
   const b=berths.find(q=>hypot(q.u-p.x,q.v-p.z)<11.5);
   return {label:b?'Dock · '+b.name:'Drop anchor',hidePrompt:!b,vehicle:true,action:()=>leave(b)};
  }
  if(mount||resting||aboard||jumping||playerStrike)return;
  const b=berths.find(q=>hypot(q.u-p.x,q.v-p.z)<2.35&&abs(p.y-waterLevel-deck)<.6);
  if(b)return {label:'Set sail · '+name,vehicle:true,action:()=>board(b)};
  if(hull&&hypot(hull.position.x-p.x,hull.position.z-p.z)<3.55)
   return {label:'Take the helm · '+name,vehicle:true,action:()=>board()};
 }
 function fits(x,z,a){
  // Sample the changing beam along the keel, including the bow and stern.
  for(const [d,r] of [[-1.42,.8],[0,1.22],[1.68,1.2],[3.32,.81],[4.32,.35]]){
   const u=x+d*sin(a),v=z+d*cos(a);
   if(max(abs(u),abs(v))+r>mapLimit||blocks(u,v,r))return false;
   for(const j of [-1,0,1])if(elevation(u+j*r*cos(a),v-j*r*sin(a))>waterLevel-.39)return false;
  }
  return true;
 }
 function step(dt,x,z,sprint){
  const p=hull.position;
  const brake=keys.has('Space');
  const target=brake?0:-z*(z>0?3.5:sprint?11:7.8);
  speed=mix(speed,target,1-exp(-dt*(brake?5:z?1.26:.87)));
  rudder=mix(rudder,-x,1-exp(-dt*6));
  const turn=rudder*dt*(1.65-abs(speed)*.062);
  const a=hull.rotation.y+turn;
  if(fits(p.x,p.z,a)){hull.rotation.y=a;yaw+=turn}
  const angle=hull.rotation.y,d=dt*speed;
  const u=p.x+d*sin(angle),v=p.z+d*cos(angle);
  if(fits(u,v,angle)){p.x=u;p.z=v}
  else{
   if(abs(speed)>.55&&time>lastWarning+4){
    lastWarning=time;displayMessage('No passage','Reverse and turn, or press '+keyLabel('KeyE')+' to leave the boat.',2.6);
   }
   speed=0;
  }
  carry();
 }
 function capture(){return {x:hull.position.x,z:hull.position.z,a:hull.rotation.y,active:underway}}
 function valid(s){
  // The title screen enumerates slots before the height grid exists.
  return !!s&&typeof s.active==='boolean'&&[s.x,s.z,s.a].every(Number.isFinite)&&
   max(abs(s.x),abs(s.z))<=mapLimit&&(!hull||fits(s.x,s.z,s.a));
 }
 function restore(s){
  moor({...s,angle:s.a});underway=s.active;speed=rudder=0;
  if(underway)carry();
 }
 return {name,get knots(){return round(abs(speed)*1.944)},get active(){return underway},init,step,action,capture,valid,restore,release};
}

{
// The harbour shelf and jungle spine form the main island. Two smaller
// shelves keep the jetties level where the banks cut across the contour.
const squareGap=(x,z,u,v,w,d)=>max(abs(x-u)-w,abs(z-v)-d);
const townGap=(x,z)=>squareGap(x,z,0,-13,38,31);
const crownGap=(x,z)=>squareGap(x,z,127,-20,22,12);
const keyGap=(x,z)=>squareGap(x,z,88,111,8,12);
const ridgeGap=(x,z)=>hypot(x+67,z+40);
const onStreet=(x,z)=>min(abs(x),abs(abs(x)-20),abs(z),abs(z+18),abs(z-15));
const hideout=(x,z)=>min(hypot(x+117,z-108)-10,squareGap(x,z,-117,90,3,14));
function trail(x,z){
 const t=clamp((-x-37)/30,0,1);
 return hypot(x+37+t*30,z+18+t*22-4*sin(PI*t));
}
function road(x,z){
 return min(max(abs(x+117)*1.46,76-z,z-108),max(townGap(x,z),onStreet(x,z)),trail(x,z)*1.45,
  max(keyGap(x,z),abs(x-88)*1.4),max(crownGap(x,z),abs(z+20)));
}
function reef(x,z){
 const plain=townGap(x,z),p=crownGap(x,z),k=keyGap(x,z);
 const swell=noise(x/12,z/14)*3.2+noise(x/4,z/5)*1.6;
 const grain=noise(x/3,z/3)*.51+noise(x/7,z/6)*1.15;
 const bed=-5.4+.84*swell;
 const summit=(u,v,w,d,h)=>h*(1-smooth(.02,1,hypot((x-u)/w,(z-v)/d)+.024*swell));
 const slope=summit(-32,-86,68,54,39)+summit(25,-83,46,43,22)+summit(-72,-38,37,48,18);
 const coast=min(hypot((x+22)*.86,(z+61)*.89)-62,hypot(x+70,z+29)-33);
 const lip=min(plain-3+smooth(0,8,plain)*swell*.44,coast+swell);
 let main=1.3+(slope+grain+2.3*noise(x/13,z/11))*smooth(0,32,plain);
 // Grade the lane from the square to the west signal station.
 main=mix(1.3+13.2*smooth(38,63,-x),main,smooth(1.8,8,min(trail(x,z),ridgeGap(x,z)-6)));
 main=mix(main,bed,smooth(-1,11,lip));
 // A dredged channel reaches both sides of the timber quay.
 const cut=1-smooth(13,25,abs(x));
 if(z>18)main=mix(main,min(main,mix(1.3,bed,smooth(18,24,z))),cut);
 const away=min(p-4,hypot(x-138,z+30)-39+swell);
 const east=1.3+(grain+summit(144,-43,37,36,32)+summit(143,-8,26,28,12))*smooth(0,8,p);
 const beach=min(k-3,hypot((x-91)*.85,z-119)-23+.9*swell);
 const south=1.3+(grain*.53+summit(102,127,18,19,7))*smooth(0,7,k);
 let y=max(main,mix(east,bed,smooth(-2,9,away)),mix(south,bed,smooth(-1,10,beach)));
 for(const [u,v,w,d,h] of [[-117,108,31,42,27],[-93,129,24,17,9],[-151,-37,28,37,21],
  [-15,146,11,7,5],[46,137,9,12,4],[19,158,7,7,4],[158,79,13,16,6],
  [73,-122,40,33,12],[113,-149,32,41,23],[-170,32,12,23,9]]){
  const r=hypot((x-u)/w,(z-v)/d)+.018*swell;
  if(r<1.25)y=max(y,mix(h+grain,bed,smooth(.05,1.25,r)));
 }
 // A graded trail climbs from the northern beach to the duelling ground.
 const rise=1.3+11*smooth(80,101,z);
 y=mix(rise,y,smooth(0,7,hideout(x,z)));
 // The outer islands rise from the same seabed as the charted keys.
 // Return to deep water before the edge of the height and depth maps.
 const edge=max(abs(x),abs(z));
 if(edge<=218)return y;
 const islands=12+29*noise(x/46,z/48)+14*noise(x/17,z/16)+swell;
 return mix(y,islands,smooth(218,288,edge)*(1-smooth(298,368,edge)));
}
function coastTint(col,x,z,y,d,normal){
 const pale=C(0xf1d49a),cove=1-smooth(1.3,3.4,y);
 const shade=.96+.11*noise(x/2,z/2)+.076*noise(x/9,z/9);
 col.lerp(C(0x698333),.46).lerp(pale.multiplyScalar(shade),cove*.93);
 if(townGap(x,z)<0)col.lerp(C(0xc39560).multiplyScalar(shade),.37);
 if(y<0)col.lerp(C(0x3e9591),smooth(0,3,-y));
 col.lerp(C(0x988369).multiplyScalar(shade),smooth(.14,.43,1-normal.y));
}
function breakers(shader){
 shader.fragmentShader=shader.fragmentShader.replace('/*WATER_FOAM*/',`
  float swellLine=sin(depthM*8.6+seconds*1.76+wave*.54);
  float surge=smoothstep(.15,.83,swellLine)*(1.-smoothstep(.0,1.28,depthM));
  foam=max(foam,surge*smoothstep(.37,.68,fleck));
  float bars=.12*sin(p.x*.31+p.y*.23)+.1*cos(p.y*.63-p.x*.18);
  tint=mix(vec3(.09,.71,.55),vec3(.005,.205,.27),smoothstep(.32,4.35,column+.66*bars));
  tint+=vec3(.026,.12,.12)*(1.-smoothstep(.28,.82,swell.b+bars));`);
}
const bare=(x,z)=>hideout(x,z)<.47||townGap(x,z)<1.5||crownGap(x,z)<1||keyGap(x,z)<1||ridgeGap(x,z)<9||trail(x,z)<2;
const palms=[[4.75,11.79],[-5.8,12.5],[-6,2.2],[7,1.15],[-8.1,-13.8],[9,-14.5],[-6.3,-23],[13.8,-21],
 [21,13],[-21,13],[18,-17],[-18,-17],[31,1],[-31,1],[19,-38],[-19,-38],
 [-15,17],[19,17],[28,17],[-33,17],[81,101],[94,105],[84,112],[86,122],[94,120],[106,-28],[108,-13],[134,-10],[-73,-43]];
let grove;
const sand={
 water:{x:0,z:0,width:2200,depth:2200,flow:'vec2 q=vec2(p.x*.76+seconds*.29,p.y*.65-seconds*.52);',finish:breakers},
 underRoof:(x,z)=>portRoof(x,z),relief:reef,siteGround:(x,z,y)=>y,gradeLandmarks(){},tint:coastTint,
 riverX:()=>0,roadDistance:road,footpath:trail,pathMask:(x,z)=>smooth(.91,2.49,road(x,z)),
 forestCover:(x,z)=>(.84*smooth(.3,5,elevation(x,z))+.08)*(1-smooth(248,310,max(abs(x),abs(z)))),
 wetland:()=>0,pineBelt:()=>0,
 shoreline:(x,z)=>max(0,elevation(x,z)*2.9),clearing:(x,z)=>max(abs(x),abs(z))>310||bare(x,z)||elevation(x,z)<.52,
 gardenAt:()=>false,landmarkAt:bare,canopy:tile=>grove.batch(tile,max(abs(tile.x),abs(tile.z))>mapLimit),
 plantings(){
  const canopy=[];
  for(const tile of valleyTiles)for(const t of tile.trees){
   if(max(abs(t.x),abs(t.z))>218&&t.y>2&&t.angle>=1.67)canopy.push(t);
  }
  grove.skyline(canopy);
  const draw=worldRandom('coconut');
  for(const [x,z] of palms)grove.plant(x,z,draw(8.7,13.3),draw(0,TAU),draw(8.6,11.8));
 },
 shoals:()=>[[20,42],[-24,50],[78,80],[97,-16],[48,4],[-98,33],[62,123]].map(p=>[...p,true]),
 placeWildlife(place){
  place('rabbit',-54,-36,'ridge');place('rabbit',-60,-44,'brush');place('rabbit',-58,-41,'thicket');
 }
};

// A quay lane, a proper market and the long square below the mission.
// Dimensions here also drive map silhouettes, storm cover and room queries.
const portLots=[
 ['oar','The Broken Oar','inn',-12,8,11,8,90,0x81d0e5,2,0],
 ['customs','Customs House','store',12,9,10,10.4,180,0xffd576,3,2],
 ['sail','Sail Loft','house',-28,8.5,10,9,180,0xffb49c,2,1],
 ['salt','Salt Shed','store',28,8.5,12,9,180,0xe6e1d7,1,2],
 ['coral','Coral House','house',-14,-9,10,8.4,90,0xffce77,3,3],
 ['indigo','Indigo House','shop',14,-9,10.5,8,-90,0xb5e0dc,2,8],
 ['press','The Printer’s Yard','shop',-28,-9,10,10,0,0xffe6c6,1,5],
 ['spice','Spice Exchange','shop',28,-9,11.8,10,0,0xf5a07d,2,5],
 ['mar','Nuestra Señora del Mar','church',0,-33,10.6,14,0,0xfff3d9,1,2],
 ['bell','The Watch Bell','tower',8,-29,4.84,4.84,0,0xffd085,1,1],
 ['mint','The Assay Office','shop',-12,-28.6,9,11.2,0,0xf59a83,2,4],
 ['court','Port Court','house',16,-30,8.9,10,0,0xffd385,2,2],
 ['wool','The Ropewalk','store',-28,-27.5,11,9,0,0xb3d4c0,1,1],
 ['cooper','Cooperage','store',29,-28,10,8,0,0xffc583,1,1],
 ['powder','Old Powder House','store',-29,-38.5,8.3,7,3,0xf6e6c2,1,3],
 ['chandler','Chandler’s House','house',29,-38.5,10,7,-4,0x8ac6c8,2,0]
].map(([id,name,kind,x,z,w,d,bearing,colour,floors,style])=>({
 id,name,kind,x,z,w,d,a:bearing*PI/180,colour,floors,style,terrace:id==='customs',open:id==='indigo'
}));
const portCovers=[];
function portShelter(p){
 if(abs(p.x)>38||p.z< -43||p.z>17)return null;
 for(const b of portCovers)if(!(p.y>=b.base+b.h-.18)&&within(b,p.x,p.z))return b;
 return null;
}
function portRoof(x,z){
 if(abs(x)>38||z< -43||z>17)return false;
 for(const b of portCovers)if(within(b,x,z,.22))return true;
 return false;
}
function sailingChart(){
 // The pilot's ink survives a spilled cup. Rhumb lines intersect two
 // compass roses, with a red sounding line between the reef and the bay.
 const map=texture(512,384,(ctx,w,h)=>{
  const wash=ctx.createRadialGradient(255,156,26,267,176,327);
  wash.addColorStop(0,'#fae6ab');wash.addColorStop(1,'#a86c3b');
  ctx.fillStyle=wash;ctx.fillRect(0,0,w,h);
  for(const [x,y,r] of [[99,91,37],[409,280,53]]){
   ctx.strokeStyle='#7c342657';ctx.lineWidth=1;
   for(let i=0;i<16;i++){
    const a=TAU*i/16;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+639*cos(a),y+639*sin(a));ctx.stroke();
   }
   ctx.strokeStyle='#4b3b22';ctx.lineWidth=2;
   ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.stroke();
   for(let i=0;i<8;i++){
    const a=i*PI/4;
    ctx.fillStyle=i%2?'#9c3e21':'#493624';
    ctx.beginPath();ctx.moveTo(x-7*sin(a),y+7*cos(a));
    ctx.lineTo(x+r*cos(a),y+r*sin(a));ctx.lineTo(x+7*sin(a),y-7*cos(a));ctx.fill();
   }
  }
  ctx.fillStyle='#817245';
  for(const [x,y,r] of [[248,154,92],[367,113,31],[165,284,48],[290,326,21],[70,194,12]]){
   ctx.beginPath();
   for(let i=0;i<52;i++){
    const a=TAU*i/52,R=r*(.81+.14*sin(7*a+x)+.18*sin(3*a)+.11*cos(16*a));
    ctx.lineTo(x+R*cos(a),y+.71*R*sin(a));
   }
   ctx.closePath();ctx.fill();ctx.stroke();
  }
  ctx.lineWidth=4;ctx.strokeStyle='#a43725';ctx.setLineDash([6,6]);
  ctx.beginPath();ctx.moveTo(213,299);ctx.quadraticCurveTo(169,176,347,217);ctx.lineTo(390,143);ctx.stroke();
  ctx.setLineDash([]);ctx.strokeStyle='#5e351f';ctx.strokeRect(9,9,w-18,h-18);
  ctx.font='italic 22px Georgia';ctx.fillStyle='#55301d';ctx.fillText('Caribe    1715',26,351);
 },false);
 return new T.MeshLambertMaterial({map});
}
function rumBottle(g,x,y,z,tint){
 const glass=group(g,x,y,z);
 form(glass,tint,[[0,.087,.087],[.207,.09,.09],[.281,.042,.042],[.386,.04,.04]],8);
 rod(glass,brass,0,.382,0,.05,.035,.05,8);
 rod(glass,0x996840,0,.411,0,.035,.047,.035,8);
}
function brokenOar(lot){
 const {root,inside:g,outside:b,shell,door}=lot;
 const A=shell.w,B=shell.d;
 door.privateHome=true;
 home={root,A,B,shell,door};
 const start=spots.length;
 furnishPlayerRoom(root,g,A,B,true,false);
 for(const a of spots.slice(start))a.privateHome=true;
 notice(b,lot.name,0,4.158,B+1.48);
 const sign=group(b,-3,3.98,B+1.43,.04);
 box(sign,wood,0,.42,.49,.088,.083,1.35);
 for(const s of [-1,1])box(sign,iron,0,.23,.55+s*.358,.025,.59,.033);
 const board=group(sign,0,-.339,.55,PI/2);
 box(board,tim(0x23575a),0,0,0,1.24,.84,.105);
 for(const s of [-1,1]){
  const oar=group(board,0,0,s*.081);
  box(oar,ivory,-.215,-.126,0,.67,.053,.033).rotation.z=.51;
  box(oar,gold,.324,.178,0,.447,.11,.041).rotation.z=.51;
  box(oar,ivory,0,s*.366,0,1.14,.026,.033);
 }
 // Port side is the private chart table. The other side remains clear
 // for the shared food table and the staircase up to the player's bed.
 const t=group(g,-2.6,.044,1);
 box(t,weatheredMaterial('floor'),0,.92,0,2.52,.184,1.57);
 for(const s of [-1,1])for(const k of [-1,1])box(t,walnut,s*1.04,.415,k*.575,.131,.83,.143);
 solid(t,0,0,2.52,1.57,1.03,false);
 const parchment=group(t,-.12,1.018,.04,-.11);
 shaped(parchment,plane,sailingChart(),0,0,0,1.691,1.27,1).rotation.x=-PI/2;
 for(const s of [-1,1])rod(parchment,0xecd18e,.813*s,.042,0,.043,1.295,.041,10).rotation.x=PI/2;
 candle(t,-1.088,1.013,-.509);
 rumBottle(t,.996,1.013,.418,0x264137);
 rod(t,brass,.92,1.04,-.427,.161,.064,.159,14);
 rod(t,ivory,.92,1.077,-.427,.141,.02,.141,14);
 box(t,0xb6371f,.92,1.091,-.427,.038,.019,.23).rotation.y=-.67;
 const tube=group(t,-.172,1.117,.635,.066);
 for(let i=0;i<3;i++)rod(tube,i===1?walnut:brass,-.24+.24*i,0,0,.065+.019*i,.246,.065+.019*i,10).rotation.z=PI/2;
 const light=group(g,-2.6,2.57,.96);
 box(light,iron,0,.55,0,.031,.78,.031);
 lamp(light,0,0,0,1.45);
 for(const x of [-4.93,-2.61,.14,3.38])box(g,walnut,x,3.379,0,.189,.178,2*B);
 const badge=group(g,0,2.29,-B+.217);
 hoop(badge,tim(0x744832),0,0,0,.614,.082);
 rod(badge,brass,0,0,.066,.132,.093,.132,12).rotation.x=PI/2;
 for(let i=0;i<4;i++){
  const spoke=group(badge,0,0,.016);
  spoke.rotation.z=PI*i/4;
  box(spoke,tim(0x7d4b28),0,0,0,.062,1.665,.065);
  for(const s of [-1,1])ball(spoke,brass,0,.778*s,0,.058,.081,.057,rough);
 }
 for(const k of [-1,1]){
  const pane=group(g,-A+.195,1.92,k*1.91,PI/2);
  box(pane,[0x588582,'leaded'],0,0,0,1.58,1.54,.032);
  for(const s of [-1,1]){
   box(pane,walnut,s*.797,0,.025,.113,1.654,.124);
   box(pane,walnut,0,s*.784,.025,1.69,.122,.127);
   box(pane,walnut,0,s*.313,.057,1.635,.056,.075);
   box(pane,walnut,s*.258,0,.057,.057,1.55,.075);
  }
 }
 for(const x of [-4.02,-2]){
  cupboard(g,x,-B+.551,false,'inn');
  solid(g,x,-B+.551,1.942,.744,2.04);
 }
 for(let i=0;i<6;i++)rumBottle(g,-4.73+i*.52,2.044,-B+.527,i%2?0x503428:0x426451);
 barrel(g,-4.746,2.91,1.29);
 barrel(g,-4.62,1.841,1);
 barrel(b,4.26,B+.824,1.18);
 barrel(b,3.32,B+.73,.93);
}
function customsColours(lot,kit){
 const {outside:g,shell,inside:b}=lot;
 const flank=group(g,shell.w,0,0,PI/2);
 // Two split-tail pennants frame the customs shed on the market side.
 for(const k of [-1,1]){
  const x=k*3.989;
  box(flank,walnut,x,9.279,.681,1.57,.091,.102);
  box(flank,iron,x,9.279,.451,.114,.111,.749);
  for(const s of [-1,1])ball(flank,brass,x+s*.822,9.279,.681,.083);
  const clothPanel=group(flank,x,9.23,.719);
  const fold=(u,v)=>[(u-.5)*1.241,-v*(4.7-.712*(1-abs(2*u-1))),.071*sin(u*TAU*2+.97*v)+.14*sin(v*PI)];
  surface(clothPanel,cloth(0x9e3026),14,8,fold);
  for(const k of [0,.935])surface(clothPanel,cloth(0xf1ba57),2,8,(u,v)=>{
   const at=fold(k+.065*u,v);at[2]+=.018;return at;
  });
  for(const h of [0,1])surface(clothPanel,cloth(0xf1ba57),14,3,(u,v)=>{
   const at=fold(h?.415+(v-.5)*.136:u,.47+(h?(u-.5)*.537:(v-.5)*.047));at[2]+=.019;return at;
  });
 }
 // A sailcloth sunshade over the quay ledger.
 const ridge=group(flank,0,3.363,.184);
 for(let i=0;i<9;i++){
  const x=t=>(t+i-4.5)*.52;
  surface(ridge,cloth(i%2?0x4d817f:0xf7dea5),4,5,(u,v)=>[x(u),-.64*v-.109*sin(v*PI)+.028*sin(u*PI),1.706*v]);
  surface(ridge,cloth(i%2?0x4d817f:0xf7dea5),5,1,(u,v)=>[x(u),-.59-.15*v-.096*v*sin(u*PI),1.706]);
 }
 for(const s of [-1,1])beam(ridge,walnut,[s*2.294,-.91,0],[s*2.294,-.684,1.746],.071,.074,4);
 kit.overhang(ridge,0,.8,4.7,1.84,2.407);
 box(b,tim(0x825c40),-.62,.968,-1.85,3.53,.145,1.21);
 for(const k of [-1,1])box(b,walnut,-.62+k*1.287,.477,-1.85,.178,.942,1.11);
 solid(b,-.62,-1.85,3.5,1.2,1.036,false).maxFeet=shell.base+lot.h-.35;
 for(let i=0;i<5;i++){
  const book=group(b,-1.47,1.105+i*.115,-1.85,.097*i);
  box(book,i%2?0x6a3b29:0x425854,0,0,0,.676,.113,.871);
  box(book,ivory,0,0,.018,.667,.089,.878);
 }
 candle(b,.739,1.045,-1.973);
}
function dressPortRoom(lot,kit){
 const {inside:g,kind,shell,id,style}=lot,W=shell.w,D=shell.d;
 if(kind==='inn'){brokenOar(lot);return}
 if(kind==='church'){kit.chapel(lot);return}
 if(kind==='store'){
  const first=solids.length;
  for(let i=0;i<4;i++){
   const x=-W+.99+(i%2)*1.12,z=-D+.931+floor(i/2)*1.15;
   if(id==='cooper'||i===2)barrel(g,x,z,1.22);
   else crate(g,x,z,.98,.038*i);
   if(i===1&&id!=='cooper')crate(g,x,z,.898,-.073,.98);
  }
  if(id==='customs'){
   kit.roofWalk(lot);
   customsColours(lot,kit);
   notice(lot.outside,lot.name,0,4.111,D+1.479);
  }
  box(g,walnut,0,2.38,-D+.57,3.92,.17,.616);
  for(let i=0;i<7;i++)kit.pot(g,-1.53+.5*i,2.47,-D+.57,.213,i%2?0x9b4832:0xb38765);
  if(lot.terrace)for(const obj of solids.slice(first))if(obj.minFeet==null)obj.maxFeet=shell.base+lot.h-.35;
 }else{
  const x=-W+1.281,z=-D+.616;
  cupboard(g,x,z,true,kind==='house'?'baker':'merchant');
  solid(g,x,z,1.92,.686,2);
  if(kind==='shop'){
   const t=group(g,x+.04,0,.23);
   box(t,weatheredMaterial('timber'),0,.521,0,1.87,1.05,1.24);
   box(t,tim(0x9a603d),0,1.055,0,2.03,.095,1.27);
   solid(t,0,0,2.03,1.27,1.12,false);
   for(let i=0;i<6;i++){
    if(id==='indigo')box(t,cloth(i%2?0x385177:0x40668d),-.214,1.14+i*.07,.23,.948,.072,.44).rotation.y=.055*i;
    else if(id==='press')box(t,ivory,-.22,1.14+i*.065,0,.78,.065,.75).rotation.y=.03*i;
    else kit.pot(t,-.61+.366*(i%3),1.103,.158-.367*floor(i/3),.15,i%2?0xAF6530:0xc4916c);
   }
   candle(t,.721,1.105,.37);
   notice(lot.outside,lot.name,0,3.096,D+.443);
  }else{
   villageSeat(g,-W+1.484,.49,PI/2,id+'.seat');
   box(g,cloth(style%2?0xb45834:0x427175),0,.052,0,2.74,.01,3.59);
  }
 }
}
function marketCloth(kit,g,x,z,a,shade,stock){
 const b=group(g,x,0,z,a);
 const w=1.98,d=1.27;
 for(const s of [-1,1])for(const k of [-1,1]){
  box(b,walnut,w*s,1.416,k*d,.096,2.834,.102);
  solid(b,s*w,k*d,.11,.11,2.8);
 }
 for(const v of [-d,d])box(b,wood,0,2.736,v,w*2+.28,.097,.097);
 box(b,wood,0,3.24,0,w*2+.28,.097,.113);
 for(const s of [-1,1])beam(b,walnut,[s*w,2.723,-d],[s*w,2.723,d],.084,.086,4);
 for(let i=0;i<9;i++){
  const m=cloth(i%3===0?0xffdda1:shade);
  const x=u=>(i+u-4.5)*.49;
  surface(b,m,5,12,(u,v)=>[x(u),3.29-.743*abs(v*2-1)+.031*sin(PI*u)-.114*sin(PI*(i+u)/9),(v*2-1)*1.6]);
  for(const s of [-1,1])surface(b,m,6,2,(u,v)=>[x(u),2.602-.114*sin(PI*(i+u)/9)-v*(.176+.105*sin(u*PI)),s*(1.598+.066*v+.016*sin(u*TAU))]);
 }
 kit.overhang(b,0,0,w*2+.31,d*2+.68,2.21);
 portCovers.push({...roomBox(b,0,0,w*2+.36,d*2+.64,0,2.78),name:'Sailcloth Market',kind:'shop',roof:'canvas'});
 box(b,tim(0x865131),0,.491,.827,3.48,.907,.712);
 box(b,tim(0xb7703f),0,.966,.826,3.67,.097,.87);
 solid(b,0,.826,3.63,.812,1.02,false);
 for(let i=0;i<4;i++){
  const u=(i-1.5)*.861;
  if(stock===1){
   for(let j=0;j<4;j++)box(b,cloth([0x365564,0xb24536,0xe5a840,0x486b53][(i+j)%4]),
    u,1.062+j*.102,.849,.69,.1,.567).rotation.y=.09*j;
  }else if(stock===2){
   if(i===3)kit.pot(b,u,1.018,.839,.285,0xbf582f);
   else for(let j=0;j<3;j++){
    const loaf=group(b,u,j===2?1.29:1.123,.839+(j===0?-.169:j===1?.146:0),j*.042);
    ball(loaf,i===1?0xb66321:0xd38c37,0,0,0,.382,.121,.155);
    for(let n=-1;n<=1;n++)ball(loaf,0xf4c475,n*.147,.115-abs(n)*.014,0,.026,.014,.078).rotation.y=.26;
   }
  }else{
   rod(b,0x945b32,u,1.092,.825,.289,.174,.389,13);
   for(let j=0;j<12;j++){
    const r=j<8?.244:.113;
    ball(b,[0xd76b21,0x759639,0xf0af32,0xc8482d][i],u+r*cos(2.4*j),j<8?1.199:1.324,.841+r*sin(2.4*j),.097,.114,.103,rough);
   }
  }
 }
 lamp(b,-1.73,2.27,1.284,1.22);shadow(b,0,0,5.63,4.4,.74);
}
function quayside(kit,g){
 marketCloth(kit,g,5.6,-6,-PI/2,0xc45738,0);
 marketCloth(kit,g,5.6,-12,-PI/2,0x247171,2);
 marketCloth(kit,g,-5.6,-10,PI/2,0xa33832,1);
 freightCart(g,-5.61,-4.55,.18);
 for(const [x,z] of [[-16,-21],[23,-11.8],[-23.8,-13.1],[24,-22.3],[-24,14.4]]){
  crate(g,x,z,.902,.114);
  crate(g,x+1,z,.882,-.03);
  crate(g,x,z,.796,.006,.914);
  barrel(g,x,z-.978,1.14);
 }
 villageSeat(g,-7.72,-20,PI/2,'square.west');
 villageSeat(g,7.72,-20,-PI/2,'square.east');
 // Dark stone wheel tracks, narrowly spaced at the quayside. All paving
 // lies within a few centimetres of the graded surface and adds no steps.
 const rng=worldRandom('quay-verge');
 for(const s of [-1,1])for(let i=0;i<59;i++){
  const z=15.4-.701*i,x=s*(2.61+.251*cos(.16*z)+rng(-.035,.035));
  box(g,weatheredMaterial('stone',i%3?0xffe6be:0xe9dbbd),x,-.032,z,.41,.091,.67,false).rotation.y=rng(-.06,.06);
 }
 for(const lot of portLots){
  if(lot.kind==='tower')continue;
  const walk=group(g,lot.x,0,lot.z,lot.a);
  for(let i=0;i<3;i++)for(let j=-2;j<=2;j++){
   if(abs(j)===2&&i===2)continue;
   box(walk,weatheredMaterial('stone',rng()>.5?0xffedcc:0xf9dfc1),.681*j,-.019,lot.d/2+.496+i*.641,.654,.077,.618,false);
  }
 }
 pack(g);
}
function buildPort(){
 const town=group(world,0,1.3,0);
 const kit=colonialKit(town,{y:1.3,type:'city'});
 const sectors=Array.from({length:4},()=>group(town));
 for(const lot of portLots){
  if(lot.kind==='tower'){kit.belfry(lot);continue}
  kit.house(lot);
  portCovers.push(lot.shell);
  dressPortRoom(lot,kit);
  const {inside,outside,door,name,shell}=lot;
  const prompt=spots.find(a=>a.door===door);
  prompt.label=()=>((door.open||door.passing)?'Close doors':'Open doors')+' · '+name;
  prompt.available=p=>p.y<shell.base+.8;
  pack(inside);
  sectors[+(lot.x>0)+2*(lot.z< -16)].attach(outside);
  // Contents always draw from within or just beyond the threshold, and
  // through open doors. Closed rooms still retain all solids and hinges.
  animations.push(()=>{
   const p=hero.body.position;
   inside.visible=door.progress>.001||within(shell,p.x,p.z,.72);
  });
 }
 for(const sector of sectors)pack(sector);
 quayside(kit,group(town));householdLights();
}

// Port pilots bring sailboats alongside the east face. The ship is made
// fast to the western bollards, leaving the central quay clear for traffic.
const harbourPiers=[],harbourFlags=[],moorings=[];
const petrel={x:-8.2,z:33};
const harbourDeck=1.3;
function timberPier(x,z,angle,length,width){
 const g=group(world,x,harbourDeck,z,angle);
 g.name='Timber landing';
 sailKit.pier(g,width,length);
 harbourPiers.push({x,z,c:cos(angle),s:sin(angle),width,length});
 return g;
}
function buildLanding(x,z,angle,length){
 return timberPier(x,z,angle,length,3);
}
function createCutter(){
 const g=group(world);
 g.name='Gaff cutter';
 sailKit.cutter(g,0x993927);
 harbourFlags.push(sailKit.pennant(g,0,7.77,1.82,1.24,.39,0xd54726,.36));
 return g;
}
// The Petrel's colours. Draw both wings in the same local coordinates
// so the bird stays centred in the uncut portion of the swallowtail.
function petrelColours(){
 const map=texture(512,256,(c,w,h)=>{
  const night='#172831',ivory='#ffedbd';
  c.fillStyle=night;c.fillRect(0,0,w,h);
  c.fillStyle='#be3e26';c.fillRect(0,0,w,17);c.fillRect(0,h-17,w,17);
  c.fillStyle=ivory;c.fillRect(0,0,9,h);
  c.translate(209,137);
  for(const s of [-1,1]){
   c.save();c.scale(s,1);
   c.fillStyle=ivory;c.beginPath();c.moveTo(20,-15);
   c.quadraticCurveTo(85,-92,171,-76);
   c.lineTo(115,-52);c.lineTo(144,-51);c.lineTo(97,-30);c.lineTo(124,-29);
   c.quadraticCurveTo(74,-6,39,20);c.fill();
   c.lineWidth=8;c.strokeStyle=ivory;c.beginPath();c.moveTo(26,37);c.lineTo(-86,67);c.stroke();
   for(const u of [-1,1]){
    c.beginPath();c.arc(-82+u*2,66+u*6,7,0,TAU);c.fill();
   }
   c.restore();
  }
  c.beginPath();c.arc(0,-14,43,0,TAU);c.fill();c.fillRect(-21,9,42,29);
  c.fillStyle=night;
  for(const s of [-1,1]){
   c.beginPath();c.ellipse(17*s,-11,13,16,.33*s,0,TAU);c.fill();
   c.fillRect(7*s-2,24,4,15);
  }
  c.beginPath();c.moveTo(0,1);c.lineTo(7,15);c.lineTo(-7,15);c.fill();
 },false);
 return new T.MeshLambertMaterial({map,side:T.DoubleSide});
}
function buildHarbour(){
 const quay=timberPier(0,17,0,27,5);
 const cargo=group(quay);
 for(const [x,z,r] of [[-1.77,3.8,.93],[-1.88,4.76,.98],[-1.01,4.19,.84],[1.68,13.8,.95],[-1.76,23,.9],[-1.87,24,1.08]])
  barrel(cargo,x,z,r);
 for(const [x,z,s,a] of [[1.63,5.84,.93,.12],[1.69,6.87,.82,-.15],[1.54,12.76,.98,.14],[-1.68,9.96,.98,-.19]])
  crate(cargo,x,z,s,a);
 crate(cargo,1.64,5.84,.66,-.14,.93);
 const ship=group(world,petrel.x,0,petrel.z);
 ship.name='Petrel';sailKit.brig(ship);
 harbourFlags.push(sailKit.pennant(ship,0,20.97,-2.75,4.04,1.97,petrelColours(),.39),
  sailKit.pennant(ship,0,17.72,5.1,3.27,.79,0xb82e1c,.39));
 for(const [a,b] of [[.2+26.6*3/9,-8.6],[.2+26.6*8/9,8.1]]){
  const u=petrel.x+sailKit.width(b),v=16+b;
  cable(cargo,0x725336,[[-2.343,.184,a],[(u-2.343)/2,.41,(a+v)/2],[u,sailKit.height(b)-.55,v]],.044);
 }
 // The rail starts and ends just inside the clear gap between the bollards.
 const ramp=group(cargo,-2.5,0,16);
 const length=hypot(2.2,1);
 ramp.rotation.z=-atan2(1,2.2);
 for(let i=0;i<10;i++)
  box(ramp,tim(i%2?0xa4764b:0x976543),-length*(i+.5)/10,-.053,0,length/10-.01,.106,2.4);
 for(const k of [-1,1]){
  const z=k*1.14;
  box(ramp,tim(0x513228),-length*.5,-.148,z,length,.16,.14);
  for(const x of [-.072,-length+.083])rod(ramp,0x62412d,x,.341,z,.057,.866,.06);
  cable(ramp,0xa37e4b,[[-.072,.699,z],[-length*.5,.544,z],[-length+.083,.699,z]],.035);
  solid(cargo,-3.6,16+z,2.24,.087,1.22,false).minFeet=.6;
 }
 pack(cargo);
 for(const [x,z,a,scale,tint] of [[-42,60,-.81,1.58,0xb97630],[76,48,2.4,2.11,0x32606e]]){
  const g=group(world,x-1.3*scale*sin(a),0,z-1.3*scale*cos(a),a);
  g.scale.setScalar(scale);g.name='Anchored trader';sailKit.cutter(g,tint);
  const hull=solid(g,0,1.3,2.52*scale,6.6*scale,2.51,false);
  moorings.push({g,hull,a});
  harbourFlags.push(sailKit.pennant(g,0,7.77,1.82,1.65,.53,tint,-a-.24));
 }
}
function atHarbourPier(x,z,r){
 for(const p of harbourPiers){
  const u=x-p.x,v=z-p.z;
  if(abs(p.c*u-p.s*v)>p.width/2+r)continue;
  const along=p.s*u+p.c*v;
  if(along>=-r&&along<=p.length+r)return true;
 }
 return false;
}
function harbourBlocks(x,z,r=0){
 if(atHarbourPier(x,z,r))return true;
 if(x>=-4.8-r&&x<=-2.5+r&&abs(z-petrel.z)<=1.2+r)return true;
 if(abs(z-petrel.z)<=11.5+r&&abs(x-petrel.x)<=r+sailKit.width(clamp(z-petrel.z,-11.5,11.5)))return true;
 return moorings.some(m=>within(m.hull,x,z,r));
}
function harbourHeight({x,y,z}){
 if(atHarbourPier(x,z,0))return harbourDeck;
 if(y<.6)return null;
 const a=z-petrel.z;
 if(abs(a)<=1.2&&x<=-2.5&&x>=-4.85)return harbourDeck+min(1,(-x-2.5)/2.2);
 if(abs(a)<=11.5&&abs(x-petrel.x)<=sailKit.width(a))return sailKit.height(a);
 return null;
}
function harbourFrame(t){
 for(const wave of harbourFlags)wave(t);
 for(const {g,a} of moorings){
  g.position.y=reducedMotion.matches?0:.079*sin(t*1.7+a);
  g.rotation.z=reducedMotion.matches?0:.024*sin(t*1.12-a);
 }
}

const berths=[
 {name:'Puerto Brisa',x:4.6,z:39,u:1.55,v:39,angle:0},
 {name:'Bell Key',x:84,z:77,u:87.45,v:77,angle:PI},
 {name:'Parrot Reef',x:-113,z:57,u:-116.52,v:57,angle:PI},
 {name:'Fort Rojo',x:86,z:-16,u:86,v:-19.5,angle:-PI/2}
];
const vessel=sailingVessel({name:'Swift',make:createCutter,berths,blocks:harbourBlocks});
function outports(){
 buildLanding(-117,77,PI,24);buildLanding(88,99,PI,26);buildLanding(105,-20,-PI/2,23);
 vessel.init();animations.push(harbourFrame);
 for(const b of berths){
  const g=group(world,b.u,1.3,b.v,b.angle);
  const marker=group(g,.76,0,1.9);
  rod(marker,tim(0x593321),0,1.28,0,.066,2.56,.049);lamp(marker,0,2.64,0,1.16);
  harbourFlags.push(sailKit.pennant(marker,0,2.42,0,1.38,.47,0x098696,-b.angle-.55));
 }
 battery();wreck();watchFire();gulls();
 const flag=group(world,-117,12.3,115);
 rod(flag,walnut,0,3.8,0,.159,7.77,.082);solid(flag,0,0,.32,.32,7.8,false);
 const banner=group(flag);
 harbourFlags.push(sailKit.pennant(banner,0,7.63,0,3.14,1.42,0xc0251c,-.4));
 animations.push(()=>banner.visible=!done.has(3));
 barrel(flag,1.6,-.93);crate(flag,-2,-1,.86);lamp(flag,0,2.1,-.28,1.3);
}
function battery(){
 const g=group(world,127,1.3,-20);
 const stone=weatheredMaterial('granite',0xe8c489),rim=weatheredMaterial('granite',0xe9d5a5);
 function rampart(x,z,w,d,h=2.86){
  box(g,stone,x,h/2-.17,z,w,h+.34,d);solid(g,x,z,w,d,h);
  box(g,rim,x,h-.18,z,w+.14,.29,d+.14);
  for(let i=0;i<max(w,d)-1;i+=2){
   box(g,stone,x+(w>2?i-w/2+.68:0),h+.23,z+(d>2?i-d/2+.68:0),min(w,1.36),.56,min(d,1.36));
  }
 }
 for(const s of [-1,1]){
  rampart(-12,6.1*s,1.35,6.9);rampart(.5,9*s,25,1.24,2.28);rampart(12,6.7*s,1.32,4.4,2.64);
  const turret=group(g,-12,0,9*s);
  rod(turret,stone,0,2.12,0,2.38,4.69,2.1,10);
  rod(turret,rim,0,4.39,0,2.38,.37,2.39,10);
  solid(turret,0,0,3.8,3.8,4.6);
  for(let i=0;i<10;i++)box(turret,stone,1.86*sin(i*TAU/10),4.88,1.86*cos(i*TAU/10),.78,.7,.76).rotation.y=i*TAU/10;
  rod(turret,walnut,0,6.8,0,.09,4.6,.059);
  harbourFlags.push(sailKit.pennant(turret,0,9,0,2.89,1.12,0xb72917,-.35));
  lamp(g,-12.8,2.05,3.24*s,1.28);
  for(const z of [3.8,6]){
   const battery=group(g,-14.5,0,z*s);
   box(battery,tim(0x9b4724),0,.45,0,1.55,.44,.74);
   for(const k of [-1,1])for(const x of [-.49,.53])rod(battery,dark,x,.35,.47*k,.34,.16,.34,12).rotation.x=PI/2;
   beam(battery,metal(0x413b32),[.78,.81,0],[-1.95,1.13,0],.26,.19,12);
   ball(battery,0x151410,-1.96,1.13,0,.02,.15,.15);
   for(const x of [-1.83,-.25,.47])rod(battery,metal(0x282728),x,.903-.116*x,0,.267+x*.02,.09).rotation.z=1.45;
   solid(battery,-.4,0,2.6,1.1,1.16,false);
  }
  for(const x of [-5,1,6]){
   const z=s*(x===1?4.7:3.4);
   crate(g,x,z,1.45);crate(g,x,z,.95,.1,1.46);crate(g,x+1.4,z,1.24);
   barrel(g,x-.4,z+s*1.35);
  }
 }
 box(g,walnut,-12,3.2,0,1.19,.47,6.1);
 for(const k of [-1,1])for(const s of [-1,1])rod(g,walnut,8+k*2.52,1.72,s*2.5,.087,3.44);
 for(const s of [-1,1]){
  box(g,cloth(0xb44525),8,3.25,s*1.3,5.66,.08,2.82).rotation.x=.29*s;
  box(g,cloth(0xd38c47),8,2.72,s*2.62,5.66,.38,.07);
 }
 box(g,tim(0x8c4c28),8,.97,0,1.26,.14,3.5);
 for(const k of [-1,1])for(const s of [-1,1])box(g,walnut,8+.52*k,.45,s*1.53,.1,.91,.1);
 solid(g,8,0,1.26,3.5,1.04,false);
 box(g,cloth(0x923b2a),8,1.13,0,.76,.17,.94);
 box(g,ivory,8,1.22,0,.71,.015,.88);
 for(let i=0;i<9;i++)box(g,0x674529,7.79+i*.053,1.23,0,.012,.007,.61);
 lamp(g,8,1.24,1.21);pack(g);
 const book=interact(g,7.44,0,2.14,'Examine the red ledger',readLedger);
 book.furniture=true;
}
function wreck(){
 const g=group(world,88,1.3,114);
 // Rib ends mark the buried half of the longboat.
 for(let i=-5;i<=5;i++){
  const span=1.9-.045*i*i;
  for(const s of [-1,1]){
   const d=s*span;
   beam(g,tim(0x795133),[i,-.12,d*.65],[i,.85+.4*sin(i*7+s),d],.15,.14,4);
   if(i<5)box(g,tim(0x704022),i+.45,.17,d*.78,1.16,.33,.111).rotation.y=.075*i*s;
  }
 }
 rod(g,tim(0x835a31),-4.1,2.41,.2,.17,5.3,.12).rotation.z=.12;
 beam(g,tim(oak),[-6,4.18,.2],[-2,4.18,.2],.085);
 cable(g,0x784e30,[[-5,.78,1],[-5.66,2,.6],[-5.9,4.17,.2]],.025);
 harbourFlags.push(sailKit.pennant(g,-4.65,4.94,.2,2.88,.8,0xdec493,-.53));
 for(const s of [-1,1])solid(g,0,1.27*s,10,.35,1.26,false);
 barrel(g,4,-3.3);crate(g,-4,-3,.82);
 const strong=group(g,0,0,-2.8);
 box(strong,metal(0x334a4b),0,.35,0,1.4,.74,.87);
 for(const s of [-1,1])box(strong,brass,.51*s,.375,0,.09,.78,.9);
 box(strong,brass,0,.54,-.453,.23,.26,.04);
 solid(strong,0,0,1.4,.86,.76,false);pack(g);
 const cache=interact(g,0,-3.1,2.03,'Examine the brass-bound strongbox',salvage);
 cache.furniture=true;
}
function watchFire(){
 const g=group(world,-67,14.5,-40),m=weatheredMaterial('granite',0xdbc38e);
 for(const [h,r,c] of [[.33,2.23,m],[1.61,1.59,m],[3.3,1.5,m],[4.5,1.45,m],[5.3,1.72,walnut]])
  rod(g,c,0,h,0,r,1.78,r*.94,10);
 for(let i=0;i<10;i++)rod(g,iron,1.14*sin(i*TAU/10),6.69,1.14*cos(i*TAU/10),.055,1.92);
 rod(g,metal(0x326462),0,7.95,0,1.76,1.47,.085,10);
 solid(g,0,0,3.15,3.15,8.43);
 const lit=group(g,0,6.69,0);
 rod(lit,new T.MeshBasicMaterial({color:0xffe287}),0,0,0,1,1.66,1,10,false);
 glow(lit,0,0,0,0xff963a,11,.75);
 animations.push(()=>lit.visible=done.has(1));
 barrel(g,3,-2);crate(g,4.14,-2,.86);
 box(g,tim(oak),2.25,.79,0,.37,1.57,.79);hoop(g,brass,2.46,1.25,0,.24,.046);
 pack(g);
 interact(g,2.6,0,2.16,'Inspect the beacon winch',fireSignal).furniture=true;
}
// Quay stones meet the dredged basin. Break up exposed jungle slopes
// with small packed groups of coral limestone and moss.
function dressShore(){
 const random=worldRandom('bluffs'),g=group(world,0,1.3,18);
 for(const side of [-1,1]){
  for(let i=0;i<10;i++){
   const x=(3.25+1.6*i)*side;
   box(g,weatheredMaterial('granite',i%3?0xe7d2ab:0xc9ae87),x,-1.23,.06,1.58,2.4,.86);
   box(g,weatheredMaterial('stone',0xf3daa8),x,.008,.06,1.58,.116,1.06);
   if(i%3===1){
    rod(g,metal(0x513e2b),x,.32,0,.165,.57,.142,8);
    rod(g,metal(0x795b36),x,.6,0,.218,.088,.22,8);
    solid(g,x,0,.41,.42,.66,false);
   }
  }
  for(const [x,z] of [[8.9,-1.47],[23.15,-1.23],[32.91,-2.36]]){
   crate(g,x*side,z,1.02,.08*side);
   barrel(g,(x+1)*side,z,.96);
   crate(g,x*side,z,.75,-.13,1.02);
  }
 }
 pack(g);
 const groups=new Map();
 for(let i=0;i<3200;i++){
  const x=random(-163,175),z=random(-148,135),y=elevation(x,z);
  if(y<3||bare(x,z)||trail(x,z)<4||ridgeGap(x,z)<11||townGap(x,z)<3)continue;
  const grade=hypot(elevation(x+1,z)-elevation(x-1,z),elevation(x,z+1)-elevation(x,z-1));
  if(grade<1.6)continue;
  const id=floor(x/48)+32*floor(z/48);
  if(!groups.has(id))groups.set(id,group(world));
  const stone=groups.get(id),w=random(.54,2.4);
  const a=ball(stone,weatheredMaterial('granite',i%2?0xb7ae89:0x958975),x,y-w*.62,z,w*1.41,w*1.07,w,rough);
  a.rotation.set(random(-.4,.4),random(0,PI),random(-.32,.32));
  if(w>1.3)solid(stone,x,z,w*1.75,w*1.32,w*.5,false).base=y;
 }
 for(const stone of groups.values())pack(stone);
}
function gulls(){
 const flock=[];
 for(let i=0;i<15;i++){
  const bird=group(world),wings=[];
  ball(bird,0xfff3d9,0,0,0,.076,.084,.29,rough,false);
  for(const s of [-1,1]){
   const wing=group(bird);
   const v=[0,0,.11,0,0,-.12,.39*s,.116,.13,.43*s,.105,-.095,.77*s,.04,-.11];
   mesh(wing,geo(v,[0,1,2,2,1,3,2,3,4]),0xfaf8f1,0,0,0,false);wings.push(wing);
  }
  flock.push({bird,wings});
 }
 animations.push(t=>flock.forEach(({bird,wings},i)=>{
  const a=i*2.197+(reducedMotion.matches?0:t*.18),r=12+i*1.81;
  bird.position.set(r*sin(a)-6,14+i*.66+sin(2*a),r*cos(a)+15);
  bird.rotation.set(0,a+PI/2,-.26);
  wings.forEach((g,j)=>g.rotation.z=(j?1:-1)*.43*sin(8*t+i)*smooth(.35,.8,cos(a*3))*(reducedMotion.matches?0:1));
 }));
}

// The crew's articles. Keep progress by permanent quest key so the chart,
// props, journal, watchmen and conversations agree after restoring a game.
const jobs=[
 ['A Captain’s Share','Mara Reed','share',[
  'Read the chart in the Broken Oar','Ask Mara aboard the Petrel','Recover the payroll on Bell Key','Return to Mara on the Petrel'],
  'The Broken Oar · Petrel · Bell Key',
  'Our crew voted to divide the missing payroll. Read the chart inside the blue inn west of the quay. Cross the gangplank to Mara, then take the cutter southeast to Bell Key. The brass-bound box lies just north of the wreck. Your share is 42 crowns.',
  '<path d="M56 12v52M56 13L26 48h30M62 23l24 25H62zM20 55l13 13h54l12-13zM10 75q8-5 16 0t16 0t16 0t16 0t16 0t16 0"/>'],
 ['A Light to Steer By','Esteban','light',[
  'Take the wick from your supply chest','Raise the flame at West Beacon'],
  'The Broken Oar · West Beacon',
  'The pilots are guiding skiffs in by candlelight. Open your chest in the Broken Oar for a new wick. Go north to the church square, then follow the west road uphill. Turn the brass winch on the east side of the beacon. The pilots offer 16 crowns.',
  '<path d="M40 74h40L70 36H50zM47 36V21l13-10 13 10v15zM36 27H12m72 0h24M36 22l-19-9m67 9 19-9M54 52h12"/>'],
 ['Names in Red','Jo Baptiste','ledger',[
  'Copy the ledger under the red awning','Take the names to Jo on the quay'],
  'Fort Rojo · Puerto Brisa',
  'The fort lists free sailors as deserters. Sail east around the headland to the west pier of Fort Rojo. Slip past the watch and copy the book at the far end of the yard. If spotted, hide behind the crates until the search ends. Jo waits at the foot of the town pier with 28 crowns.',
  '<path d="M16 19q22-10 44 2 22-12 44-2v50q-22-10-44 2-22-12-44-2zM60 21v50M24 28l21 1m-21 8 25 2m-25 8 16 1m32-20 22-2m-22 12 20-2m-20 12 24-2"/>'],
 ['The Red Pennant','Paco','pennant',['Defeat Silas Pike on Parrot Reef'],
  'Parrot Reef · West of the harbour',
  'Silas took the crew’s silver and ran up his own colours. Accept his challenge, sail west past the anchored trader and dock on the north beach. Follow the track to the red flag. Use Swap weapons to draw your cutlass. Block the first cut and strike before he recovers. Paco offers 35 crowns.',
  '<path d="M37 73V13Q51 2 72 16L98 21 82 31 96 48Q71 48 64 41T37 39M52 22l20 13m0-14L52 35M24 73h27"/>']
];
function phase(i){return done.has(i)?jobs[i][3].length:questCounts.get(jobs[i][2])||0}
function need(i,n){return accepted.has(i)&&phase(i)===n}
function progress(i,message){
 const [title,,id,goals]=jobs[i],next=phase(i)+1;
 if(next===goals.length){
  if(!finish(i))return;
  questCounts.delete(id);const reward=[42,16,28,35][i];crowns+=reward;
  displayMessage(title,message+'   +'+reward+' crowns',5);
  if(i===2)resetObservers();
 }else{
  questCounts.set(id,next);taskPanel();sound.effect('pickup');
  displayMessage(title,message,5);
 }
 return true;
}
const currentGoal=i=>jobs[i][3][phase(i)]||'Completed';
const story={
 quests:jobs.map(([name,by,id,goals])=>[name,goals[0],by,id]),journalOffers:true,
 journalEntries:jobs.map(([,,,goals,place,note,art],i)=>({place,note,art,objectives:()=>goals.map((goal,j)=>[goal,phase(i)>j])})),
 horseNames:['Pepper'],horseIds:['pepper'],
 progress(action,id){
  if(action==='defeat'&&id==='silas'&&need(3,0))progress(3,'Silas yields. The red pennant comes down and the crew recovers its silver.');
 },
 resume(){items.sword.name='Boarding cutlass'}
};
function readChart(){
 if(need(0,0))return progress(0,'The pay boat went down off Bell Key. Ask Mara for the lock combination aboard the Petrel.');
 displayMessage('The pilot’s chart','A pencilled cross lies southeast of the quay. Two bells and a brass key. See A Captain’s Share in your journal.',5);
}
function salvage(){
 if(need(0,2))return progress(0,'Two left, one right. The lock opens. Bring the payroll aboard the Petrel.');
 displayMessage('Paymaster’s box',phase(0)>=3?'Only a coil of wet twine remains.':'Locked tight. The lid bears the name of the Petrel’s quartermaster, Mara Reed.',4);
}
function fireSignal(){
 if(need(1,1))return progress(1,'The new wick catches. Pilots can find the western channel again.');
 displayMessage('West Beacon',done.has(1)?'A steady light above the palms.':'The wick has burnt through. Esteban left a spare in your chest at the inn.',4);
}
function readLedger(){
 if(need(2,0)){
  if(observers.some(n=>n.awareness.alerted))return displayMessage('Under watch','Get out of sight and wait for the watch to stand down.',3);
  return progress(2,'Six sailors, all signed on with the Petrel. Give the list to Jo at the foot of the town pier.');
 }
 displayMessage('The red ledger','Salt-stained signatures in three different hands. A list of names is tucked into the spine.',4);
}
function chat(n){
 if(canTrade(n))return openShop(n);
 if(n.saveId==='mara'){
  if(need(0,1))return progress(0,'Turn the lock twice left and once right. Swift is moored off the east side of this pier.');
  if(need(0,3))return progress(0,'Every hand gets a share, Captain. Even the lad who fell asleep on watch.');
 }
 if(n.saveId==='jo'&&need(2,1))return progress(2,'Six letters of safe passage by morning. You’ve given these sailors their names back.');
 displayMessage(n.name+' · '+n.job,n.line,5);
}
function residents(){
 hero=character(0,playerStart.x,playerStart.z,playerStart.facing);
 Object.assign(worn,{weapon:null,secondary:'sword',chest:null,arms:null,legs:null});
 backpack.fill(null);backpack[0]='green';backpack[1]='axe';
 Object.assign(items.sword,{name:'Boarding cutlass',info:'A short curved blade with a brass guard. Swap weapons to draw or stow it.'});
 dressSeafarer(hero,'captain');zoom=3.79;pitch=-.055;
 horse(new T.Group(),0,0x964722,0x362620,0xffedcd,0);horses[0].callOnly=true;
 const district=(x,z,r)=>({x,z,r,here:(u,v)=>[u,v],walkHeight:(x,z)=>deckFloor({x,z,y:1.3}),barrier:b=>b.maxFeet==null});
 const port=district(0,-11,39),jetty=district(0,31,16),fort=district(126,-20,16),ridge=district(-67,-40,9);
 function addFolk(area,id,name,job,style,i,x,z,a,line,patrol=[],trade=false){
  const dye=style==='guard'?0x983925:[0x306970,0x994b37,0xc28329,0x497865,0x993c55,0xd3986c,0x395578,0x783953][i%8];
  const n=countryResident(area,name,job,trade?'shopkeeper':style==='guard'?'guard':'civilian',[x,z],patrol.length?patrol:[[x,z]],a,line,dye,id);
  n.walkSpeed=n.speed;n.body.position.y=area.walkHeight(x,z);n.slot=npcs.length;
  n.wait=2+i%4;n.shift={stay:[5,14],stops:[1,3]};
  n.schedule=h=>!patrol.length?['On station',n.base]:style==='guard'?['duty']:
   h<6||h>=20||climate.rain>.42?['Off watch',n.base]:['work'];
  dressSeafarer(n,style,i,dye);
  return n;
 }
 addFolk(jetty,'mara','Mara Reed','Quartermaster','crew',1,-9.45,33,1.58,'Twenty-three of us signed these articles. Nobody draws a second share until everyone has one.');
 addFolk(jetty,'paco','Paco','Boatswain','crew',2,-1,26,.1,'Look for the blue-green flag at the end of each pier. Take the helm there, even if you left Swift at anchor.',[[.69,28],[-.5,31],[.6,20.4]]);
 addFolk(port,'jo','Jo Baptiste','Papers and seals','crew',5,3.7,15.9,-1.62,'The lists at Fort Rojo would get half the crew hanged. I can make their ink work for us.');
 addFolk(port,'kit','Kit Mercer','Innkeeper','crew',4,-12.8,10.6,PI/2,'Take the stairs for your bunk, Captain.',[],true);
 addFolk(port,'ines','Inés','Fruit seller','local',3,5.6,-6,-PI/2,'I sell the last of the fruit before sundown.',[],true);
 addFolk(port,'pilar','Pilar','Cloth merchant','local',5,-5.6,-10,PI/2,'Canvas for sails and linen for the sick.',[],true);
 addFolk(port,'ben','Ben Cole','Baker','local',0,5.6,-12,-PI/2,'Leave the biscuit in the tin. The weevils here know how to swim.',[],true);
 addFolk(port,'flores','Flores','Bell ringer','local',4,2,-23,0,'Two bells for a homecoming. Three for a stranger.',[[6,-24],[-6,-20],[1,-17]]);
 addFolk(port,'isa','Isabel','Printer','local',7,-28,-2,1.4,'I print the proclamations. Jo keeps the good paper.',[[-13,0],[-3,0],[-2,-16]]);
 addFolk(port,'juan','Juan Sol','Cooper','local',2,27,-21,0,'Look for the hoop stamped with a rising sun. That rum is ours.',[[20,-19],[21,-2],[27,1]]);
 addFolk(port,'ada','Ada Hart','Sailmaker','local',1,-24,2.5,2.1,'The southwest reef eats more canvas than the hurricanes.',[[-20,14],[-6,15],[-3,6]]);
 addFolk(port,'luc','Luc','Deckhand','crew',6,-2.8,4,0,'The customs roof gives a splendid view. Climb up the east wall.',[[1,7],[2,-9],[2,-19]]);
 addFolk(port,'bea','Bea','Diver','crew',3,3.8,2,-2.4,'I found a clipped coin in the shallows west of the harbour.',[[3,11],[-1,-6],[-4,-17]]);
 addFolk(port,'ned','Ned Flood','Pilot','crew',0,14,-1,-1.6,'You can see the beacon from the anchorage on a clear night.',[[2,.25],[2,9],[18,1]]);
 addFolk(port,'ala','Alana','Chandler','local',1,27,-33.5,0,'Bring me the yellow flowers on the ridge.',[],true);
 addFolk(ridge,'esteban','Esteban','Light keeper','local',6,-66,-44,0,'Find the spare wick at the inn, then use the winch on the east wall.',[[-63,-43],[-63,-38]]);
 addFolk(fort,'serra','Serra','Port watch','guard',0,123,-21,-1.53,'Keep your hands where I can see them.',[[118,-20],[123,-19],[123,-25]]);
 addFolk(fort,'ruiz','Ruiz','Port watch','guard',2,131,-22,0,'The clerk has orders to burn all loose paper.',[[130,-18],[126,-20],[131,-20]]);
}
const portTrade=standardTrade('the reef','the old fort');
for(const [id,title,info] of [['bread','Ship’s biscuit','Baked twice to keep at sea.'],['berry','Sea grapes','Picked along the shore.'],['apple','Guava','Sweet fruit from the hills.'],['pie','Spiced hand pie','A sailor’s hot lunch.'],['relic','Silver doubloon','An old coin with a clipped edge.'],['wood','Cedar boards','Planks for hull repairs.'],['linen','Sailcloth','A roll of sturdy canvas.']]){
 const spec=portTrade.goods[id];spec[0]=title;spec[3]=info;
}

function sailingMap(){
 const scale=3,size=mapLimit*2*scale;
 const paper=document.createElement('canvas');paper.width=paper.height=size;
 const c=paper.getContext('2d'),image=c.createImageData(size,size);
 for(let j=0,k=0;j<size;j++)for(let i=0;i<size;i++,k+=4){
  const x=i/scale-mapLimit,z=j/scale-mapLimit,y=elevation(x,z);
  const relief=clamp(38*(y-elevation(x-1,z-1)),-38,37);
  const ink=y<-.8?[59,131,144]:y<0?[105,175,166]:y<1?[248,223,171]:y>20?[125,129,84]:y>3?[150,163,100]:[219,197,140];
  const fleck=noise(1.7*x,1.7*z)*7+noise(x/11,z/11)*7;
  for(let n=0;n<3;n++)image.data[k+n]=ink[n]+fleck+(y<0?max(-27,y*5):relief-15*(y>3&&y%5<.4));
  image.data[k+3]=255;
 }
 c.putImageData(image,0,0);c.scale(scale,scale);c.translate(mapLimit,mapLimit);
 c.fillStyle='#874629';
 for(const {x,z,w,d,a} of portLots){c.save();c.translate(x,z);c.rotate(-a);c.fillRect(-w/2,-d/2,w,d);c.restore()}
 for(const {x,z,width,length,c:k,s} of harbourPiers){
  c.save();c.translate(x,z);c.rotate(-atan2(s,k));c.fillRect(-width/2,0,width,length);c.restore();
 }
 c.fillRect(-11,22,6,22);c.strokeStyle='#703f29';c.lineWidth=2;c.strokeRect(115,-29,24,18);
 c.fillStyle='#f8eaca';c.strokeStyle='#f9edb77a';c.lineWidth=.38;
 c.save();c.translate(146,-147);
 for(let i=0;i<16;i++){
  c.rotate(PI/8);
  c.beginPath();c.moveTo(0,0);c.lineTo(0,540);c.stroke();
  if(i%2)continue;
  const r=i%4?12:21;
  c.beginPath();c.moveTo(0,0);c.lineTo(-3,4);c.lineTo(0,r);c.lineTo(3,4);c.fill();c.stroke();
 }
 c.beginPath();c.arc(0,0,15,0,TAU);c.stroke();c.restore();
 for(const b of berths){c.beginPath();c.arc(b.u,b.v,3,0,TAU);c.fill()}
 c.lineWidth=.6;c.strokeStyle='#f6d692';c.strokeRect(-194,-194,388,388);c.strokeRect(-191,-191,382,382);
 c.fillRect(-175,172,50,.9);
 c.lineJoin='round';c.lineWidth=1.87;c.textAlign='center';c.strokeStyle='#172e30';
 for(const [name,x,z,font=8] of [['N',146,-172,10],['Caribbean Sea',-111,-156,13],['1715',-111,-142,9],['50 m',-150,168],
  ['Puerto Brisa',-2,-48,10],['The Broken Oar',-34,12,6],['West Beacon',-76,-51],['Petrel',-27,39],['Swift',16,40],
  ['Fort Rojo',129,-36,10],['Bell Key',90,133,10],['Parrot Reef',-118,114],['Gull Rock',-151,-35],['Saltwind Ridge',-24,-97]]){
  c.font='bold '+font+'px Georgia';c.strokeText(name,x,z);c.fillText(name,x,z);
 }
 return paper;
}
function shots(){
 const curve=path=>new T.CatmullRomCurve3(path.map(q=>V(...q)));
 const shot=(name,from,to,seconds)=>({name,path:curve(from),look:curve(to),fov:54,seconds,clearance:2});
 return [
  shot('Caribbean Sea  ·  1715',[[46,31,78],[35,22,66],[21,13,57]],[[1,8,2],[-1,8,7],[-7,7,23]],4),
  shot('Petrel',[[-28,13,57],[-25,8,44],[-22,6,34]],[[-7,8,33],[-6,8,33],[-6,6,31]],3.5),
  shot('Puerto Brisa',[[13,21,17],[5,18,8],[.8,13,3]],[[1,8,-20],[0,6,-18],[0,4,-18]],3.7),
  shot('The pirate captain',[[-1.85,4.35,6.6],[-1,3.54,9.6],[-.35,3.03,11.8]],[[0,2.4,13.6],[0,2.55,13.6],[0,2.82,13.6]],3.1)
 ];
}

const noop=()=>{},deckFloor=p=>harbourHeight(p)??elevation(p.x,p.z);
const atlas=[
 ['Puerto Brisa','brisa',0,-7,34,0,13.6],['West Beacon','beacon',-67,-40,9,-61,-39,-PI/2],
 ['Petrel','petrel',-8,33,12,0,16,0],['Fort Rojo','fort',127,-20,22,108,-20,PI/2],
 ['Bell Key','key',88,113,21,88,102,0],['Parrot Reef','reef',-117,108,32,-117,108],
 ['Gull Rock','gull',-151,-37,24,-151,-37],['Saltwind Ridge','ridge',-32,-82,28,-32,-82]
];
const names=new Map([...atlas.map(([name,id])=>[name,id]),...portLots.map(b=>[b.name,b.id]),
 ['Caribbean Sea','sea'],['Sailcloth Market','market'],['Long Pier','pier'],['Swift','swift']]);
const site=([name,saveId,x,z,r])=>({name,saveId,x,z,r,build:noop});
const places={
 sites:[{...site(atlas[0]),type:'city'}],landmarks:atlas.slice(1).map(site),
 settlementName:p=>townGap(p.x,p.z)<0?playerStart.name:null,
 shelterAt:portShelter,upperWalls:()=>null
};
function areaName(p){
 const {x,z,y}=p;
 if(vessel.active)return 'Swift';
 const house=portShelter(p);if(house?.name)return house.name;
 if(abs(x)<2.6&&z>=17&&z<=44)return 'Long Pier';
 if(x< -2.5&&harbourHeight(p)>1.3)return 'Petrel';
 if(townGap(x,z)<0)return playerStart.name;
 if(y<0)return 'Caribbean Sea';
 if(ridgeGap(x,z)<13)return 'West Beacon';
 if(x>72&&z<38&&z> -82)return 'Fort Rojo';
 if(x>48&&z>67)return 'Bell Key';
 if(x< -65&&z>52)return 'Parrot Reef';
 if(x< -116&&z<0)return 'Gull Rock';
 return elevation(x,z)>0?'Saltwind Ridge':'Caribbean Sea';
}
// Challenge a single rival. The engine owns pursuit, parries, damage
// and defeat. His human rig plays a raised guard and a cut on impact.
damageTypes.Buccaneer={max:96,enabled:true,power:16,range:1.75,delay:.71,cooldown:2.13,speed:2.73,alert:9,bound:12,respawn:60,warning:'Cutlass raised'};
function duel(){
 const n=buccaneer(-117,108,'Silas Pike');
 n.saveId='silas';
 n.available=()=>accepted.has(3)||done.has(3)&&time-n.vitals.hitAt<1.6;
 monsters.push(n);
}
function buccaneer(x,z,name){
 const dye=0x9b2d1f;
 const man=character(3,x,z,PI,'civilian',dye,name,'Mutineer');
 man.name=name;dressSeafarer(man,'crew',6,dye);
 const {body,rig}=man,arm=rig.parts[1],blade=hero.gear.sword[0].clone();
 arm.lower.add(blade);blade.visible=true;
 body.position.y=elevation(x,z);body.visible=false;
 const n={name,type:'Buccaneer',monster:true,body,home:body.position.clone(),
  lair:{x,z,r:15},state:'idle',path:[],hand:1,windup:0,patrol:0,repath:0,
  animate(speed,dt){
   man.animate(time,dt,speed*dt,speed);
   const elapsed=time-n.vitals.swingAt;
   const lift=smooth(0,.52,elapsed)*(1-smooth(.62,.85,elapsed));
   const swipe=smooth(.6,.81,elapsed)*(1-smooth(.84,1.24,elapsed));
   rig.chest.rotation.y+=.21*lift-.36*swipe;
   arm.upper.rotation.x=-.38-1.6*lift-1.06*swipe;
   arm.lower.rotation.x=-.73-.51*lift+.65*swipe;
   blade.rotation.set(1.43+.75*lift+1.6*swipe,0,-.2);
  }};
 return n;
}
function finds({safe,addNode,coffer}){
 const draw=worldRandom('cove');
 for(let i=0;i<440;i++){
  const x=draw(-148,153),z=draw(-110,149);
  if(safe(x,z,.83))addNode('strand.'+i,i%3===0?'bloom':i%3===1?'berry':'cap',x,z);
 }
 coffer('reef',-114,107,34,['relic','pie']);coffer('gull',-151,-34,23,['bowl','candle']);
}
function sunlight(camera){
 const c=climate;
 const p=hero.body.position;
 stage.classList.toggle('inPort',!openCountry(p.x,p.z)||elevation(p.x,p.z)<=0);
 if(c.day>0){
  const a=(c.hour-6)*PI/12;
  const direction=c.direction.clone().lerp(V(-cos(a),max(.15,sin(a)),.52).normalize(),c.day).normalize();
  sun.position.copy(sun.target.position).addScaledVector(direction,45);
  skyState.lightDir.value.copy(direction);
  sun.intensity=mix(1.14,3.79,c.day)*(1-max(.54*c.clouds,.83*c.rain+.62*c.mist))*(1-.49*c.dusk);
  c.ambient.groundColor.setHex(0x5c536b).lerp(C(0xdfc2a3),c.day);
 }
 if(mode!=='intro'&&!worldTools.moving&&!boarding&&!aboard&&!mount&&!resting&&!localRoom(hero.body.position)){
  camera.rotation.order='YXZ';camera.rotation.x=-clamp(pitch+(vessel.active?.036:.083),-.44,1.28);
  camera.rotation.y=yaw;camera.rotation.z=0;camera.fov=55;camera.updateProjectionMatrix();camera.updateMatrixWorld();
 }
}
installWorld({
 terrain:sand,places,vessel,fairSky:.23,boundaryLabel:'Edge of the chart',
 buildLandscape(){
  grove=tropicalCanopy();terrain();trees();buildPort();
  for(const lot of portLots)if(lot.door)lot.shell.door=lot.door;
  buildHarbour();outports();dressShore();
 },
 practiceEnemies:{buccaneer:{type:'Buccaneer',create:buccaneer}},
 populate:residents,buildRoutes:noop,dailyWorld:noop,encounters:duel,placeFinds:finds,
 buildLandmarks(){
  const chart=interact(world,-10.53,10.6,2.14,'Read the pilot’s chart',readChart);
  chart.privateHome=chart.furniture=true;
 },
 persistence:{actor:n=>n.saveId,building:(s,name)=>names.get(name),places:()=>names},
 trade:portTrade,inns:new Set([residence.name]),beards:new Map([['Paco',2],['Esteban',1]]),drivers:[],tradeRoad:()=>[],nearTradeRoad:()=>false,
 story,objective:currentGoal,onChest:()=>need(1,0)&&progress(1,'A new wick wrapped in oilskin. Follow the road west from the church square.'),
 meal:()=>displayMessage('Supper','Peppers, conch and a squeeze of lime.'),
 awareness:{spotted:()=>displayMessage('The watch has seen you','Break their line of sight behind the cargo.',3),allied:()=>done.has(2)},
 districtFor:noop,faceMeal:noop,talk:chat,groundHeight:deckFloor,
 ambient:portSounds,
 acoustics(p,place){
  if(vessel.active&&p===hero.body.position||harbourHeight(p)!=null)place.surface='wood';
  if(place.cover)place.roof=place.cover.name==='Sailcloth Market'?'canvas':'pantile';
 },
 cameraLimit(p,ray,target,want){
  if(vessel.active){target.y+=1;return max(7,want+4.4)}
  if(onLookout()||maneuver?.kind==='climb')return zoom;
  // Keep the eye on this side of the door frame while orbiting in a room.
  const gate=portShelter(p)?.door?.gate;
  if(gate&&segmentHits(gate,p.x,p.z,p.x+ray.x*want,p.z+ray.z*want,.23)){
   const outward=ray.x*gate.s+ray.z*gate.c;
   if(outward>.01)want=max(.19,min(want,((gate.x-p.x)*gate.s+(gate.z-p.z)*gate.c-.18)/outward));
  }
  return realmCamera([],p,ray,target,want);
 },
 prepareView:sunlight,drawScene:daylightPass({saturation:1.04,exposure:1.13}),areaName,
 drawChart:sailingMap,openingShots:shots,destinations:()=>atlas.map(([name,id,x,z,r,...landing])=>[name,x,z,...landing])
});
// The sea and rigging remain audible from the town end of the pier.
let gullTime=0,lastBell=floor(settings.clock.start);
function portSounds(audio,p,place,t){
 const hour=floor(climate.hour);
 if(hour!==lastBell){
  lastBell=hour;
  const bell=audio.voice('chimes',{x:8,y:16,z:-29},153,.059,3.8,'Watch bell');
  for(const [hz,gain] of [[214,1],[438,.58],[571,.32],[843,.23],[1163,.09]])
   bell?.tone(0,hz,hz,3.1,gain);
 }
 if(place.shelter>.68)return;
 if(vessel.active||elevation(p.x,p.z)<1.15){
  const level=.019+.011*sin(1.38*t)+.002*vessel.knots;
  audio.loop('swash','water',null,0,level,'bandpass',540+175*cos(t*.62),.82,'Sea wash');
 }
 if(t>gullTime&&climate.day>.7&&climate.rain<.38){
  gullTime=t+10+4*cos(.94*t);
  const cry=audio.voice('birds',{x:13*sin(t),y:11,z:20+12*cos(t)},75,.031,1.71,'Harbour gull');
  for(const s of [0,.62,1.06]){
   cry?.tone(s,920,1350,.095,.46,'sine',.36);
   cry?.tone(s+.075,1350,740,.34,.61,'triangle',.15);
  }
 }
}
const style=document.createElement('style');
style.textContent=`
@media(min-aspect-ratio: 5/4){#stage[data-scene=menu] #mainMenu{left:23.4%}}
#titleBox::before{content:'Caribbean Sea  ·  1715';display:block;color:#ffdf9a;font:1.36em Cinzel,Georgia,serif;letter-spacing:.23em;text-transform:uppercase;margin-bottom:1.4em}
#titleBox .herald{display:none}
#stage[data-scene=menu] #shade{background:linear-gradient(90deg,#021f27a6 0%,#00182055 35%,transparent 62%)}
#stage[data-scene=outside] #world{filter:contrast(1.065)}
#stage[data-scene=outside].inPort #transport{display:none}
#stage.clean #gameUI,#stage.clean #actions,#stage.clean #fps{display:none!important}
#stage[data-scene=menu] #mainMenu:after{content:'J   Journal     ·     M   Chart     ·     U   Hide interface';font:1.02em Georgia;color:#ffe4ae;letter-spacing:.05em;margin-top:1.6em}
`;
document.head.append(style);
addEventListener('keydown',e=>{
 if(e.code==='KeyU'&&active()&&!e.repeat&&!e.metaKey&&!e.ctrlKey&&!actionOf(e.code))stage.classList.toggle('clean');
});

if(!content)throw Error("World did not register");
bind();
}