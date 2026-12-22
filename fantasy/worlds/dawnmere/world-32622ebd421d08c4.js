// Metre-based control lines. Sample a uniform Catmull–Rom spline with exact
// knots, then interpolate the endpoint heights by distance along each arc.
function surveyPath(knots,levels,closed=false){
 const n=knots.length,get=i=>knots[closed?(i+n)%n:clamp(i,0,n-1)],out=[];
 for(let i=0;i<n-(closed?0:1);i++){
  const a=get(i-1),b=get(i),c=get(i+1),d=get(i+2);
  const steps=max(3,Math.ceil(hypot(c[0]-b[0],c[1]-b[1])/5));
  const start=out.length;
  let previous,total=0;
  for(let j=0;j<=steps;j++){
   const t=j/steps;
   const axis=k=>b[k]+.5*t*(c[k]-a[k]+t*(2*a[k]-5*b[k]+4*c[k]-d[k]+t*(3*b[k]-3*c[k]+d[k]-a[k])));
   const x=axis(0),z=axis(1);
   if(previous)total+=hypot(x-previous.x,z-previous.z);
   previous={x,z,run:total};
   if(j<steps||i===n-(closed?1:2))out.push(previous);
  }
  for(let k=start;k<out.length;k++){
   const p=out[k],t=p.run/total;
   p.y=levels?mix(levels[i],levels[i+1],t):0;
   p.fraction=(i+t)/(n-1);
  }
 }
 return out;
}

// A small fixed grid keeps exact distance, grade and tangent queries local.
// Callers own the result to avoid per-vertex allocation when building land.
function surveyIndex(lines,radius){
 const buckets=new Map(),cellSize=24,width=Math.ceil((mapLimit+400)*2/cellSize);
 const tile=x=>floor(x/cellSize);
 for(const line of lines){
  const points=line.path;
  for(let i=1;i<points.length;i++){
   const a=points[i-1],b=points[i],dx=b.x-a.x,dz=b.z-a.z;
   const length=hypot(dx,dz);
   if(length<.00001)continue;
   const s={a,b,line,dx,dz,key:1/(length*length),length};
   for(let j=tile(min(a.z,b.z)-radius);j<=tile(max(a.z,b.z)+radius);j++)
    for(let k=tile(min(a.x,b.x)-radius);k<=tile(max(a.x,b.x)+radius);k++){
     const slot=j*width+k;
     if(!buckets.has(slot))buckets.set(slot,[]);
     buckets.get(slot).push(s);
    }
  }
 }
 return (x,z,out)=>{
  const pieces=buckets.get(tile(z)*width+tile(x));
  if(!pieces)return radius;
  let best=radius*radius,seg,at;
  for(let k=0;k<pieces.length;k++){
   const p=pieces[k],u=x-p.a.x,v=z-p.a.z,t=clamp((u*p.dx+v*p.dz)*p.key,0,1);
   const d=(u-t*p.dx)**2+(v-t*p.dz)**2;
   if(d<best){best=d;seg=p;at=t}
  }
  if(out&&seg){
   out.line=seg.line;
   out.y=mix(seg.a.y,seg.b.y,at);
   out.t=mix(seg.a.fraction,seg.b.fraction,at);
   out.dx=seg.dx/seg.length;out.dz=seg.dz/seg.length;
  }
  return sqrt(best);
 };
}

// Apertures, islands and concave banks share even–odd scanlines. The same
// interpolated shore is used for gameplay, painting and water geometry.
function surveyBasin(outlines){
 const rows=Array.from({length:stride},()=>[]);
 for(const {path} of outlines)for(let k=1;k<path.length;k++){
  const a=path[k-1],b=path[k];
  for(let j=Math.ceil(min(a.z,b.z)/cell);j<max(a.z,b.z)/cell;j++)
   rows[halfGrid+j].push(mix(a.x,b.x,(j*cell-a.z)/(b.z-a.z)));
 }
 for(const row of rows)row.sort((a,b)=>a-b);
 return (x,z)=>{
  const row=rows[halfGrid+round(z/cell)];
  if(!row)return false;
  for(let j=0;j<row.length;j+=2)if(x>=row[j]&&x<row[j+1])return true;
  return false;
 };
}

// Triangles contained in a flat basin can span several terrain cells. Match
// channel vertices to the land grid and its diagonal, including shore foam.
function surveyWater(material,field){
 const positions=[],indices=[],current=[],vertices=new Map();
 function vertex(i,j){
  const k=i+j*stride;
  if(vertices.has(k))return vertices.get(k);
  const x=(i-halfGrid)*cell,z=(j-halfGrid)*cell,index=positions.length/3;
  const {level,dx,dz}=field(x,z);
  positions.push(x,level,z);current.push(dx,dz);
  vertices.set(k,index);return index;
 }
 function quad(i,j,n){
  const a=vertex(i,j),b=vertex(i+n,j),c=vertex(i,j+n),d=vertex(i+n,j+n);
  indices.push(a,c,b,b,c,d);
 }
 const wet=new Uint8Array(heights.length);
 for(let j=0,k=0;j<stride;j++)for(let i=0;i<stride;i++,k++){
  const level=waterAt((i-halfGrid)*cell,(j-halfGrid)*cell);
  if(level>heights[k])wet[k]=level===waterLevel?1:2;
 }
 for(let j=0;j<stride-1;j+=4)for(let i=0;i<stride-1;i+=4){
  let bits=0,all=true;
  for(let v=j;v<=j+4;v++)for(let u=i;u<=i+4;u++){
   const value=wet[v*stride+u];bits|=value;if(value!==1)all=false;
  }
  if(!bits)continue;
  if(all){quad(i,j,4);continue}
  for(let v=j;v<j+4;v++)for(let u=i;u<i+4;u++){
   const k=u+v*stride;
   if(wet[k]||wet[k+1]||wet[k+stride]||wet[k+stride+1])quad(u,v,1);
  }
 }
 const shape=geo(positions,indices);
 shape.setAttribute('current',new T.Float32BufferAttribute(current,2));
 const surface=mesh(world,shape,material,0,0,0,false);
 surface.name='Watershed';
 return surface;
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

{
// Greenhollow relief from the 10 m survey around the well (decimetres, north first).
const heightsDM=[
 [486,478,467,452,437,427,426,344,344,349,360,362,361,368,367,373,386,395,396,397,401],
 [474,473,467,454,441,429,421,333,331,344,356,357,366,373,373,379,390,390,394,400,390],
 [458,460,457,451,441,424,410,336,342,355,364,367,369,376,380,384,383,389,394,395,383],
 [440,444,445,442,428,411,395,387,361,365,368,370,371,375,379,381,383,386,391,390,380],
 [427,429,430,426,413,396,383,375,368,369,369,369,370,371,373,373,376,380,386,387,375],
 [419,418,417,411,401,387,376,370,367,367,367,367,367,367,367,366,365,373,377,379,369],
 [416,410,408,402,393,383,375,366,365,364,364,364,364,364,365,363,362,364,368,368,364],
 [415,407,402,398,390,382,374,365,364,362,362,362,362,361,361,361,358,355,356,358,356],
 [411,404,398,394,387,380,373,365,364,362,361,360,359,359,358,358,356,353,351,350,348],
 [403,400,394,388,384,378,369,366,364,362,360,359,358,357,356,355,353,351,349,348,345],
 [392,394,389,383,380,373,369,367,364,362,360,359,357,356,354,353,351,350,348,346,345],
 [381,390,385,379,375,371,369,367,365,363,360,358,357,355,354,352,351,349,348,346,345],
 [370,384,382,375,371,368,367,366,364,362,359,358,356,355,353,352,351,349,348,347,343],
 [357,374,378,372,368,365,364,364,362,361,357,357,356,355,353,352,351,350,347,337,317],
 [342,358,369,370,366,362,361,360,359,358,356,355,355,354,353,352,349,341,324,305,287],
 [358,335,354,363,364,361,358,356,355,355,353,353,354,352,348,340,326,309,288,306,318],
 [370,353,327,348,358,359,358,355,352,351,352,352,348,339,325,311,294,308,319,329,336],
 [382,366,348,325,340,350,354,354,352,351,348,341,329,315,296,312,323,330,337,344,350],
 [390,377,362,346,325,328,338,343,344,340,331,319,300,313,325,334,340,347,352,356,359],
 [394,386,375,361,346,331,311,318,320,314,300,315,325,334,342,350,356,359,362,362,361],
 [395,391,384,374,361,349,338,328,323,325,330,336,344,351,358,362,365,365,364,361,357]
];
const village={id:'V01',type:'Village',name:'Greenhollow',x:0,z:0,y:36,width:130};
const towns=[village];
const roads=[
 {name:'Miller’s Road',path:surveyPath([[-178,-74],[-147,-44],[-93,-32],[-45,3],[0,0]],[49,45,41,37,36])},
 {name:'Barley Road',path:surveyPath([[0,0],[64,14],[132,-7],[208,-34]],[36,35,34,35])}
];
const paths=[
 {name:'Back Lane',path:surveyPath([[-55,28],[-43,28.7],[-34,28.1],[-24,29],[-12,29.3],[2,30],[14,29],[25,28.4],[32,29]])},
 {name:'Orchard Lane',path:surveyPath([[31,37],[32,29],[29,21],[28,14],[29,6],[31,-5],[30,-17]])},
 {name:'Mill Lane',path:surveyPath([[0,0],[4,-4.7],[5,-10],[5.3,-13.7],[12.8,-14.5],[19,-20],[21,-27]])},
 {name:'Byre Lane',path:surveyPath([[-23,1],[-24,11],[-23,20],[-22,29]])},
 {name:'Shrine way',path:surveyPath([[35,-177],[14,-108],[5,-16],[5,-10],[4,-4.7],[0,0]])},
 {name:'Old drovers’ track',path:surveyPath([[-123,-159],[-77,-114],[-45,3]])}
];
const traceRoad=surveyIndex(roads,19),traceTrail=surveyIndex(paths,15);
const roadDistance=(x,z)=>traceRoad(x,z)*.82;
const footpath=(x,z)=>min(1.46*traceTrail(x,z),laneDistance(x,z));
const pathMask=(x,z)=>smooth(.96,2.4,min(roadDistance(x,z),footpath(x,z)));
const roadProbe={};
function relief(x,z){
 const u=clamp(x/10+10,0,19.999),v=clamp(z/10+10,0,19.999);
 const i=floor(u),j=floor(v);
 const row=r=>mix(heightsDM[r][i],heightsDM[r][i+1],u-i);
 const road=traceRoad(x,z,roadProbe),trail=traceTrail(x,z);
 const a=x-150,b=z+700;
 const grain=noise(a*.25,b*.25)*.21+noise(a/11,b/11)*.58;
 let y=.1*mix(row(j),row(j+1),v-j)+grain*smooth(.8,6,min(road,trail));
 if(road<19)y=mix(roadProbe.y,y,smooth(3.9,mix(9,19,smooth(1.6,6,trail)),road));
 // The distant hills form the horizon outside the playable farms.
 const ridge=smooth(88,284,hypot(x,z));
 return y+ridge*(33+21*noise(x/80,z/80)+12*noise(x/36,z/36));
}
function forestCover(x,z){
 return clamp(.135+.28*noise((x-150)/52,(z+700)/48)+.17*noise((x-150)/21,(z+700)/21)+
  .26*smooth(83,144,hypot(x,z)),0,.9);
}
function clearing(x,z){
 return hypot(x,z)<69||onLot(x,z,3.8)||abs(abs(x)-mapLimit)<2||abs(abs(z)-mapLimit)<2;
}
function earthColor(x,z){
 const a=noise((x-150)/29,(z+700)/29),b=noise((x-150)/5,(z+700)/5);
 return C(0x87a05e).lerp(C(0x688845),.32+.25*a).multiplyScalar(.94+a*.12+b*.08);
}
const pasture=[0xc9ad51,0xb7af51,0xd1bb59,0x839847];
const terrainPlan={
 bareLandmarks:true,relief,siteGround:(x,z,y)=>y,gradeLandmarks:planDistricts,roadDistance,footpath,pathMask,
 forestCover,clearing,groundColor:earthColor,
 landmarkAt:(x,z)=>onLot(x,z,.4)||hypot(x+52,z+35)<5,
 gardenAt:(x,z,r=.24)=>!underHitch(x,z,r)&&!(abs(x+54)<4+r&&z< -6&&z> -21)&&greenPlanting(x,z,r)&&!nearPlots(x,z).some(p=>plotDistance(p,x,z)<r+.83||
   p.streetGoods?.some(b=>within(b,x,z,r+.27))),
 grassTints:()=>pasture,wetland:()=>0,pineBelt:()=>0,broadleaf:()=>.8,
 leafTint:(x,z,birch)=>birch?0xa9b54b:noise(x/9,z/9)>.4?0xb3a83e:0x709445,
 shoreline:()=>300,riverX:()=>300,shoals:()=>[],
 // An explicit height also tells landingHeight to consult the authored
 // floors on arrival, including the Sheaf's raised kitchen floor.
 water:{height:()=>waterLevel,flow:'vec2 q=p-vec2(.064,.029)*seconds;'},
 underRoof:(x,z)=>!!undercrofts.find(worldTools.viewpoint)||underHitch(x,z)||!!greenShelter({x,z}),
 placeWildlife(place){
  for(const [i,[x,z]] of [[-60,-46],[57,-53],[50,56],[-48,55]].entries())place('rabbit',x,z,'rabbit.'+i);
 },
 roadShader(s){
  s.uniforms.cobbles={value:assets3.paving};
  s.uniforms.closes={value:greenEarth??=makeGreenEarth()};
  return {uniforms:'uniform sampler2D cobbles,closes;',color:`vec2 metres=(vMapUv-.5)*vec2(60.,-60.);
   vec2 local=metres;
   if(max(abs(local.x),abs(local.y))<64.){
    vec3 wear=texture2D(closes,.5+local/128.).rgb;
    float stain=wear.r*(1.-smoothstep(55.,64.,max(abs(local.x),abs(local.y))));
    earth=mix(earth,earth*vec3(.43,.34,.29),stain);
    earth+=vec3(.18,.114,.044)*wear.g;
    if(wear.b>.05){
     vec3 setts=texture2D(cobbles,ground*.343).rgb;
     float grit=texture2D(sand,ground*.315).r;
     earth=mix(earth,setts*vec3(.77,.657,.49),smoothstep(.21,.91,wear.b+.53*(grit-.45)));
    }
    diffuseColor.rgb=mix(diffuseColor.rgb,earth*.84,min(1.,stain*1.55));
   }
   `};
 }
};

// Offsets from survey centres. Local +Z faces the street. Each row gives
// a door name, kit, east, south, width, depth, eaves and facing in degrees.
// An optional last coordinate offsets the entrance along the front wall.
// The through road sets the working frontages. South of it, the crofts
// share Back Lane. Barley End turns west where the orchard track joins.
const wards=[
 ['V01','Well green',[
  ['The Gilded Sheaf','inn',-13,-11,17.4,8,6.6,22],
  ['Flour House','shop',-13,16,10,6.6,3.8,179],
  ['Clapper Forge','workshop',19,18.3,9.6,7.2,4.25,-167],
  ['Wayside Chapel','temple',24,-5.5,8,10,5.1,-12]
 ]],
 ['V01','Field edge',[
  ['Barley Mill','windmill',27,-33,7.6,7.6,10.35,-58],
  ['Granary','warehouse',40,-18,11.8,7.2,5.45,-94],
  ['Threshing Barn','barn',-40,-15,13.6,8,4.1,3],
  ['Byre','stable',-35,17,11,7,3.6,174],
  ['Thistle Farm','thatch',-26,36,9,7,3.25,175],
  ['Honeysuckle Farm','thatch',2,37.8,11.2,7,3.7,-177],
  ['Barley End','thatch',39,29,8.5,6.6,3.4,-94],
  ['Ash Bow','croft',4.25,17.1,8.35,6.85,3.54,-174,1.25],
  ['Blue Jug','croft',-49.5,35.5,7.9,6.4,3.25,175,-.94],
  ['Lark Cottage','croft',-13.25,36.7,6.4,6.5,3.16,179,.69],
  ['Two Keys','croft',40,-.42,11.6,7.4,3.85,-12,-.44]
 ]],
];

// Half-extents of the freestanding hitch roof, shared by rain cover and map.
const sheafYard={x:-27,z:-14.8,w:3.585,d:2.34,name:'Sheaf stables',roof:'timber'};

// North is negative v. Keep hand traffic out of the survey's road network.
// A lane is walkable soil all the way to its destination. It affects
// planting, wet dirt, sound and the map without introducing a cart route.
const dairyWalk=[[-42,10],[-42,19],[-41.71,26],[-41.64,28],[-45.33,30.23],[-46.84,30.94]];
// Repeated trips from hedges and back walls to the work itself. These
// are softer than the main approaches, with a narrow trodden centre.
const greenYardTracks=[
 [[-25,24],[-30.9,27.28],[-32.32,31.33],[-32.96,34.06],[-34.146,36.926]],
 [[-34.146,36.926],[-31.88,39.27],[-29.98,40.86],[-27.6,40.31],[-24.26,41.36],[-21.08,39.58],[-18.47,34.46],[-19.31,29.24],[-23.2,29.8]],
 [[-41.64,28],[-38.85,28.92],[-35.75,28.61],[-32.32,31.33]],
 [[8,30],[10.67,32.27],[10.53,35.04],[11.28,37.48],[13.17,38.36],[15.48,39.56]],
 [[-7,30],[-6.34,32.58],[-6.82,34.46],[-7.11,36.16],[-6.74,39.32],[-5.05,41.37]],
 [[-24,-21],[-26.25,-22.55],[-30.34,-21.65],[-34.46,-21],[-37.15,-20.65]],
 [[34,-22],[35.57,-25.46],[39.96,-25.79],[44.61,-25.03],[45.23,-21.1],[45.21,-17.01]],
 [[-24,19],[-22,22.17],[-18.33,24.27],[-16.1,25.39],[-14,27]],
 // Walk right around the house to Dain's seasoned wood and Cora's
 // drying shelf. No imaginary shortcut through the sleeping chambers.
 [[3.6,12.3],[2.28,11.47],[.54,12.25],[-.08,12.86],[-2.03,20.69],[-1.52,21.55],[1.2,22.22]],
 [[-46.84,30.94],[-51.99,28.63],[-52.7,29.12],[-55.76,36],[-55.41,36.93],[-52.94,38.03]]
];
const bridlePath=[[sheafYard.x+1.53,sheafYard.z],[sheafYard.x+1.53,-10],[-25.5,-5],[-25.5,1.5]];
const greenWalks=[
 bridlePath,
 [[-41,9],[-34,11],[-25,12],[-19,9.3],[-11,8.85],[-6,8],[-1,4]],
 [[-24,11],[-19,10.5],[-13,10.2],[-6,9]], [[-10,9],[-6,5],[-2,1]],
 [[-35,12],[-35,6],[-36,1]], [[-14,29],[-14,33]], [[2,30],[2,33]],
 [[-6,9],[1,10],[9,10],[14,12],[18,10],[22,7]],
 [[9,10],[11.3,11.8],[11,19],[12,24],[14,29]],[[24,8],[26,12],[28,14]],
 // The cart run goes straight to the barn. The field path passes
 // between the barn and the hitch before turning behind the stables.
 [[-43,3],[-40.8,-3],[-39.7,-9],[-32,-8],bridlePath[1]],
 [[-39.7,-9],[-35,-3],[-27,0],[-21,-1],[-17,-2],[-12,-3.3]],
 [[-32,-8],[-31.9,-15],[-31.7,-19],[-24,-20],[-23,-23],[-20,-26.91],[-11,-26.91],[-7,-23],[-4,-17],[3,-14],[5.3,-13.7]],
 [[-2,-2],[4,-4.7],[5,-10],[5.3,-13.7],[12.8,-14.5],[19,-20],[21,-27]],
 [[16,-15],[22,-17],[28,-17],[35,-18],[34,-22],[29,-25],[23,-27]],
 [[31,-4],[29,1],[24,3],[23,6]],
 [[1,10],[3.6,12.3],[4.12,13.43]], [[-14,27],[-15.1,30.6],[-14.64,34.2]],
 dairyWalk,
 [[31,-3],[31.68,3.31],[35,5],[38,5.1],[38.52,4.26]],
 [[-47.5,16],[-47.5,10],[-48,6]], [[-46,10],[-41,10],[-38,11]],
 ...greenYardTracks
].map(row=>({path:row.map(([u,v])=>({x:u,z:v}))}));
function greenTracks(){
 const split=greenWalks.length-greenYardTracks.length;
 const track=surveyIndex(greenWalks.slice(0,split),4);
 const foot=surveyIndex(greenWalks.slice(split),4);
 const over=[
  [-47.5,16,4.8,4],[-49,6,3,1.8],[-39.7,-9,5,1.8],
  [10,-9,3,3.3],[15,12,3,2],[34,-18,2.1,4],[-10,11,2,1.4]
 ];
 // Share the public and staff tread with grass placement and footsteps,
 // including the turns on both sides of each angled market counter.
 for(const {x,z,degrees,station} of Object.values(greenAwnings)){
  const a=degrees*PI/180;
  for(const [across,depth] of [[-1.22,1.58],[0,1.83],[1.22,1.58],[station,-.59]]){
   over.push([x+across*cos(a)+depth*sin(a),z-across*sin(a)+depth*cos(a),.83,.81]);
  }
 }
 over.push([14.35,19.5,1.33,1.61],[25.6,20.1,2.52,1.91]);
 return (x,z)=>{
  let d=min(track(x,z)*1.71,foot(x,z)*2.46+.33);
  for(const [u,v,w,h] of over){
   const a=abs(x-u),b=abs(z-v);
   if(a<w+3&&b<h+3)d=min(d,max(a-w,b-h)+1.2);
  }
  return d;
 };
}
// The ring of a stone curb, turns at a quench trough and the two lines
// worn by cart wheels must survive both grass settings. The map stores
// continuous coverage, not another coplanar surface over the road.
let greenEarth;
function makeGreenEarth(){
 const next=worldRandom('threshed ground');
 const mask=texture(1024,1024,(ctx,w)=>{
  ctx.translate(w/2,w/2);ctx.scale(8,-8);
  ctx.fillStyle='#000';ctx.fillRect(-64,-64,128,128);
  function stroke(points,width,color){
   ctx.lineJoin=ctx.lineCap='round';ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();
   for(const [x,z] of points)ctx.lineTo(x,z);
   ctx.stroke();
  }
  function patch(u,v,a,b,hue){
   ctx.save();ctx.translate(u,v);ctx.scale(a,b);
   const c=ctx.createRadialGradient(0,0,.1,0,0,1);
   c.addColorStop(0,hue);c.addColorStop(1,'#0000');
   ctx.fillStyle=c;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  // The cut bank and the sheltered strip below an eave stay darker.
  const eaves=worldRandom('farm drip lines');
  for(const [x,z,u,v] of [[-45,-24,-38,-24],[-28,-24,-15,-24],[-45,-47,-45,-38],[-45,-32,-45,-25],[6,-18,21,-18]])
   for(let j=0;j<=18;j++)patch(mix(x,u,j/18),mix(z,v,j/18),eaves(.62,1.34),eaves(.64,1.27),'#892a00ac');
  // Store ambient contact and compaction independently of storm response.
  for(const p of plots)if(p.town==='V01'){
   ctx.save();ctx.translate(p.x,p.z);ctx.rotate(-p.angle);
   for(let i=8;i>0;i--){
    const r=i*.32;ctx.fillStyle='rgba(100,30,0,.14)';
    ctx.fillRect(-p.w/2-r,-p.d/2-r,p.w+2*r,p.d+2*r);
   }
   for(const s of [-1,1])stroke([[s*(p.w/2+.63),-p.d/2],[s*(p.w/2+.63),p.d/2]],.2,'#70290d88');
   if(p.wing){
    const {x,z,w,d}=p.wing;
    ctx.fillStyle='rgba(100,30,0,.62)';ctx.fillRect(x-w/2-1,z-d/2-1,w+2,d+2);
    patch(x,z-d/2-1.57,w*.81,3.126,'#d14500');
   }else patch(0,-p.d/2-1.42,p.w*.704,2.52,'#d14500');
   if(['stable','barn','warehouse'].includes(p.kind)){
    const r=p.d/2,stock=p.kind==='stable';
    patch(0,r+1.66,stock?3.56:2.7,3.4,stock?'#413900':'#aa6000');
    if(!stock)for(const s of [-1,1])stroke([[.97*s,r+.12],[.91*s,r+2.32],[.84*s+.48,r+4.18]],.122,'#6024009c');
   }
   for(const side of [-1,1])patch(side*(p.w/2+.75),0,1.67,p.d*.72,'#913510');
   for(const side of [-1,1])for(let j=0;j<12;j++){
    const length=eaves(.64,1.479);
    patch(side*(p.w/2+.498),eaves(-.5,.5)*p.d,length,1.24,'#8e340091');
    patch(eaves(-.51,.51)*p.w,side*(p.d/2+.519),1.37,length,'#972b0087');
   }
   patch(p.entryX||0,p.d/2+.5,1.8,2.4,'#a67a22');
   ctx.restore();
  }
  const yard=sheafYard;
  patch(yard.x,yard.z,5.3,4.5,'#c85b13');
  stroke(bridlePath,1.73,'#af5a21d8');
  patch(-4.2,-5.2,4.6,4.1,'#b88635');
  patch(-2,-13.21,4.9,4.3,'#b62b12');
  patch(16,-9.41,4.32,4.15,'#af2500');
  stroke([[-4.8,-1.62],[-2.8,-2.16],[-1.42,-3.22],[-1,-5.34],[-1.12,-6.54]],1.22,'#bb5a37bf');
  stroke([[3,-4.75],[5,-6.64],[5,-10],[5.3,-13.7],[8,-14]],1.38,'#ad7542d7');
  stroke([[16.4,-5.66],[14.5,-3.38],[12.35,-3.24],[10.23,-3.73]],1.41,'#af7530d8');
  patch(15,14,5,4,'#bc1800');stroke([[14,14],[13,17],[14,21],[16,23],[21,24],[25,23],[28,21],[28,16],[26,13],[22,12]],1.73,'#8f381d83');patch(23,14,3.8,3,'#da2208');
  // The host origin is under the roof, not where customers turn.
  // Rub the two steps from the aisle and wear a second slot at the rear.
  const queue=worldRandom('boots before the board');
  for(const {x,z,degrees,station} of Object.values(greenAwnings)){
   ctx.save();ctx.translate(x,z);ctx.rotate(-degrees*PI/180);
   patch(0,.39,4.24,4.81,'#9b4800');
   patch(station,-.66,1.96,1.06,'#bf5a0e');
   stroke([[-1.88,1.71],[-.2,1.56],[1.84,1.65]],.79,'#c0763ea9');
   for(let j=0;j<52;j++)
    patch(queue(-2.01,2.01),1.66+queue(-.49,.89),queue(.24,.91),queue(.27,.97),j%3?'#ae531191':'#7a472fa1');
   ctx.restore();
  }
  // Cooled iron crosses the west wall to the wheel and mould. A pair
  // of narrower ruts breaks into the apron, missing the hitching rail.
  patch(14.55,19.28,3.61,4.22,'#bb3600');
  patch(24.93,20.55,4.48,4.35,'#844509');
  for(const s of [-1,1])stroke([[9.7+.71*s,10],[13+.68*s,13],[13.88+.67*s,16],[13.15+.69*s,18.53]],.211,'#bc5114ba');
  patch(-47,16,6.6,6,'#ea4721');patch(-48,9,3.1,5.3,'#e34d04');
  for(const side of [-.84,.84]){
   for(const road of roads){
    ctx.save();
    const pts=road.path.filter(q=>abs(q.x)<74&&abs(q.z)<74).map(q=>[q.x,q.z+side]);
    if(pts.length>1){stroke(pts,.54,'#66220c50');stroke(pts,.145,'#b9340f92')}
    ctx.restore();
   }
   stroke([[side-39.7,-10],[side-40,-6],[side-40.8,-3],[side-43,3]],.19,'#9b480dbb');
  }
  // The cut through the wheat is narrow and ends at the north track.
  for(let i=0;i<115;i++){
   const x=-55+i*.365,z=-35+.63*sin((x+47.3)*.338);
   patch(x,z+next(-.21,.21),1.46,next(.81,1.34),'#cc6501d1');
  }
  // Wear collects near changes of direction. Sample the curve in
  // metres so the frayed edge remains irregular at every grass setting.
  const tread=worldRandom('barley yard treads');
  for(const path of greenYardTracks){
   stroke(path,.54,'#956017ab');
   for(let j=1;j<path.length;j++){
    const [x,z]=path[j-1],[u,v]=path[j],n=Math.ceil(hypot(u-x,v-z)*3.1);
    for(let i=0;i<n;i++)patch(mix(x,u,i/n)+tread(-.34,.34),mix(z,v,i/n)+tread(-.34,.34),tread(.33,1.135),tread(.34,1.29),'#b85c16a2');
   }
  }
  for(const [x,z,w,d] of [[-32.05,35.14,2.4,2.12],[-28.4,42,3.8,1.89],[11.87,36.31,1.69,2.86],[-37.68,24.98,3.04,2.71],[35,-18,3.83,2.84],[-16.83,-23.76,3.92,2.66],[-35,-21.26,2.46,2.74]])
   patch(x,z,w,d,'#9b4800');
  // One side of the wheelway is damp from the washing. A dry spine
  // survives at the fork to the chapel. The fine aggregate shows through
  // where the crossing is scoured down to its old stone bedding.
  patch(-3.31,-3.68,4.52,3.83,'#d233a1');
  patch(1.7,-2.75,4.2,2.72,'#4531e7');
  patch(3.12,-4.75,2.61,2.47,'#7148cf');
  patch(5.41,-6.45,3.18,2.8,'#733691');
  patch(8.06,-4.91,2.67,1.72,'#431dc8');
  for(const s of [-1,1]){
   const tracks=[[-13,.78],[-6,.37],[-2,.12],[3,-.08],[7,-.04],[11,.53],[17,.52]];
   for(const [w,c] of [[.85,'#93420a5c'],[.41,'#bf30157c'],[.171,'#c4220fa4']])
    stroke(tracks.map(([u,v])=>[u,v+.873*s]),w,c);
  }
  for(let i=0;i<57;i++){
   const k=next(),a=next(-.68,.7),b=next(-.47,.57);
   patch(-4.6+4.4*k+a,-3.47+2.81*k+b,next(.18,.79),next(.16,.71),'#f31127a9');
  }
  // Break the paths into lighter treads, loose edges, hoof marks and chaff.
  for(let i=0;i<4600;i++){
   const x=next(-59,59),z=next(-54,54);
   if(footpath(x,z)>2.17&&roadDistance(x,z)>2.72)continue;
   stroke([[x,z],[x+next(-.13,.14),z+next(.05,.23)]],next(.05,.19),i%4?'#a21b0582':'#27ad40a0');
  }
 },false);
 // Coverage channels are linear data. Decoding as painted sRGB hid the worn tracks.
 mask.colorSpace=T.NoColorSpace;return mask;
}
// Do not generate full meadow shrubs through crops, the service yards,
// the sweep of the herd or beneath the counters. Preserve the low sward.
const greenBorders=[];
function greenPlanting(x,z,r){
 if(abs(x)>70||abs(z)>64)return true;
 const u=x,v=z;
 if(hypot(x-5.1,z+6.54)<3.54+r)return false;
 if(r<.46&&onLot(x,z,1.37+r+.85*noise(x*.83,z*.83)))return false;
 if(r<.34&&v> -15&&noise(x*.42,z*.42)<.11+.28*sin(.24*u+.12*v))return false;
 if(v< -17&&u> -46&&u<42&&v> -55&&r>.35)return false;
 if(u> -55&&u< -40&&v>=3&&v<=22)return false;
 if(u>9&&u<30&&v>=11&&v<=24)return false;
 if(r>.6&&u> -22&&u<24&&v> -18&&v<18)return false;
 for(const a of Object.values(greenAwnings))if(abs(u-a.x)<2.85&&abs(v-a.z)<2.65)return false;
 return !greenBorders.some(o=>within(o,x,z,r+.23));
}
function greenGround(g,at,ground){
  frontageFinishes(g);
 fairColours(g);fairGround(g,ground);
 fairStreet(at,ground,barrier);
 greenBenches(at,barrier);
 const rng=worldRandom('lowland closes'),k=streetKit;
 const bark=tim(0x5b3827),oak=tim(0x92603e),fresh=tim(0xc3955e),rim=metal(0x383537);
 const stone=weatheredMaterial('granite',0xd1c2a2),dark=weatheredMaterial('granite',0x907763);
 const flint=[0x97816a,0xb7a58d,0xa19883,0x796957];
 const sides=[-1,1];
 for(const p of plots)if(p.town==='V01')greenEaves(group(g,p.x,p.y,p.z,p.angle),p,ground);
 function barrier(b,w,d,h,cam=h>1.3){
  const rec=solid(b,0,0,w,d,h,cam);
  rec.maxFeet=b.position.y+h;rec.lowland=true;greenBorders.push(rec);
  return rec;
 }
 function pole(b,a,c,width,color=oak){beam(b,color,a,c,width,width,4)}

 // Broad, pollarded orchard crowns. Break the shadow into lobes and leave
 // sky between boughs. The lowest fork sits above a mounted rider's head.
 function tree(x,z,h,fruit=false){
  const b=at(x,z,rng(-175,175)),f=h/6;
  barrier(b,.66*f,.66*f,h);
  const bole=group(b);bole.scale.setScalar(f);
  // The bakehouse pollard has been cut back along the gable. Prune
  // the whole branch, including its blossom spurs and hanging fruit.
  const spread=x===-5.66?.67:1;
  form(bole,bark,[[-.38,.58,.47],[.33,.32,.29],[1.68,.22,.21,.08,-.13],[2.43,.28,.26,.1,.07],[3.55,.14,.12,.27,.39]],7,.075);
  for(let i=0;i<7;i++){
   const a=i*2.39,l=i===6?.54:rng(1.38,2.2);
   const u=sin(a)*l*spread,v=cos(a)*l*spread,y=i===6?5.55:rng(3.59,4.85);
   const elbow=[u*.61,2.94+i*.09,v*.61];
   const tip=[u,y,v],fork=[u*.6+.56*spread,y,v*.78-.49*spread];
   beam(bole,bark,[.069+.033*i,2.12+i*.16,.083+.019*i],elbow,.158,.092,6);
   beam(bole,oak,elbow,tip,.106,.037,5);
   beam(bole,bark,elbow,fork,.093,.036,5);
   const colors=fruit?[0x859457,0x9ec86e,0xe9f48b]:[0x809068,0xc0cb7b,0xf4ee93];
   for(let j=0;j<5;j++){
    const t=j*2.43+i,r=spread*(j===0?.08:rng(.52,1.16));
    const leaf=ball(bole,[colors[j===0?0:j===4?2:1],'leaves'],u+r*sin(t),y-.41+j*.23,v+r*cos(t),rng(.85,1.36),rng(.63,1.01),rng(.89,1.47),rough);
    leaf.rotation.set(.19*j,t,.3*sin(i+j));
   }
   if(fruit)for(let j=0;j<3;j++){
    const t=j*2.393+i,r=spread*rng(.64,1.19),drop=rng(.65,1.02);
    const branch=j===1?fork:tip;
    const spur=[u+r*sin(t),max(2.42/f,y-drop),v+r*cos(t)];
    const apple=[spur[0]+.033*cos(t),spur[1]-.204,spur[2]-.033*sin(t)];
    beam(bole,bark,branch,spur,.044,.026,5);
    beam(bole,oak,spur,apple,.016,.012,5);
    ball(bole,j%3?0xb64724:0xe79836,...apple,.109,.115,.109,rough);
    const leaf=ball(bole,0x899844,spur[0]+.127*sin(t),spur[1]-.047,spur[2]+.127*cos(t),.065,.024,.164,rough);
    leaf.rotation.set(.34,t,0,'YXZ');
   }
  }
  for(let j=0;j<5;j++){
   const a=j*1.25;beam(bole,bark,[0,.36,0],[.85*sin(a),-.08,.85*cos(a)],.181,.065,5);
  }

 }
 function verge(x,z,r,n,flowers=false){
  for(let i=0;i<n;i++){
   const a=rng(0,TAU),d=r*sqrt(rng()),u=x+d*cos(a),v=z+d*sin(a),h=ground(u,v);
   const high=rng(.11,.38);
   for(let j=0;j<3;j++){
    const leaf=ball(g,j===2?0x859337:0x556532,u,h+high*.41,v,.07,high*.61,.1,rough);
    leaf.rotation.set(.23*i,a+j,.38+j*.41);
   }
   if(flowers&&i%2){
    pole(g,[u,h,v],[u+.09,h+high+.18,v],.018,0x64752c);
    for(let j=0;j<3;j++)ball(g,i%3===0?0xffba39:0xfff0cc,u+.083+.038*cos(2.1*j),h+high+.18+.04*sin(j),v+.047*sin(2.1*j),.052,.047,.061,rough);
   }
  }
 }
 function wall(x,z,u,v,height=.56){
  const len=hypot(u-x,v-z),n=Math.ceil(len/.87),angle=atan2(z-v,u-x);
  const root=at((x+u)/2,(z+v)/2,angle*180/PI);
  barrier(root,len,.48,height,false);
  for(let j=0;j<3;j++)for(let i=0;i<n;i++){
   const t=(i+.45+.13*(j%2))/n,a=mix(x,u,t),c=mix(z,v,t),y=ground(a,c);
   const stone=box(g,weatheredMaterial('stone',flint[(i+j*3)%4]),a,y+height*(j-.03)/2.54,c,len/n*rng(.88,1.02),height*(j===2?.32:.491),.54-.075*j);
   stone.rotation.set(.043*sin(i),angle+rng(-.06,.06),rng(-.116,.116));
  }
 }
 function pavers(x,z,u,v,w,count){
  const angle=atan2(u-x,v-z);
  for(let j=0;j<count;j++){
   const t=rng(),k=rng(-w,w),a=mix(x,u,t)+k*cos(angle),b=mix(z,v,t)-k*sin(angle);
   const r=rng(.067,.253);
   const p=rod(g,flint[j%4],a,ground(a,b)-.023,b,r,.086,r*.93,5,false);
   p.scale.z=.72;p.rotation.y=rng(0,PI);
  }
 }
 function rack(x,z,angle,length,h,roof){
  const b=at(x,z,angle);
  barrier(b,length,1.17,h);
  for(const s of sides){
   box(b,bark,s*(length/2-.117),h/2-.13,-.41,.148,h+.35,.148);
   box(b,oak,s*(length/2-.117),h/2-.23,.449,.126,h-.02,.126);
   pole(b,[s*(length/2-.11),h-.27,.54],[s*(length/2-.11),h+.086,-.56],.145);
   pole(b,[s*(length/2-.11),h-.71,.419],[s*(length/2-.66),h-.25,.419],.106);
  }
  box(b,bark,0,h-.245,.436,length,.137,.126);
  for(let i=0;i<5;i++)box(b,i%2?oak:bark,0,.18+i*.29,-.48,length,.209,.081);
  for(let j=0;j<4;j++)box(b,roof,0,h+.164-.105*j,-.519+.355*j,length+.42,.092,.424).rotation.x=.296;
  return b;
 }
 function trough(x,z,angle){
  const b=at(x,z,angle);barrier(b,2.22,.96,.72);
  for(const s of sides){
   box(b,dark,0,.274,s*.4,2.27,.718,.173);
   box(b,stone,s*1.047,.298,0,.151,.669,.734);
   box(b,stone,0,.638,s*.398,2.291,.073,.193);
  }
  box(b,0x49686b,0,.504,0,2.05,.07,.718);
  for(let j=0;j<3;j++)box(b,0x81968d,.5+.13*j,.543,.1-.04*j,.16,.008,.024);
  return b;
 }
 function wheel(b,x,y,z,r,missing){
  const a=group(b,x,y,z);
  for(let i=0;i<14;i++){
   const t=i*PI/7,n=t+PI/7;
   if(i!==missing)pole(a,[r*sin(t),r*cos(t),0],[r*sin(n),r*cos(n),0],.082,rim);
   if(i%2===0&&i!==missing)pole(a,[0,0,0],[r*sin(t),r*cos(t),0],.065,i===missing-2?fresh:oak);
  }
  rod(a,fresh,0,0,0,.134,.233,.133,9).rotation.x=PI/2;
  rod(a,rim,0,0,.112,.084,.064,.084,9).rotation.x=PI/2;
  return a;
 }
 // A single tree shades the bread queues. Its trunk stands well left of
 // the opening axis, with the old curbstones as a waiting place.
 tree(-1.75,-13.21,7.08);
 wall(-3.48,-13.41,-2.45,-11.97);
 verge(-2,-13.21,1.67,19,true);verge(-.9,-11.1,.54,9);
 pavers(-5.4,-3.18,-2.07,-5.59,.66,30);
 pavers(4.75,-10.07,5.33,-13.7,.78,39);
 // A broken watercourse of local flint, level enough for the coach.
 const cut=worldRandom('washing stones');
 for(let i=0;i<28;i++){
  const t=i/27,x=-4.41+4.11*t,z=-3.3+2.27*t-.46*sin(PI*t);
  for(const side of [-1,1]){
   if(cut()<.12+.41*t)continue;
   const a=x-.118*side+cut(-.032,.032),b=z+.212*side+cut(-.08,.08);
   const p=rod(g,flint[(i+(side===1?2:0))%4],a,ground(a,b)-.025,b,cut(.114,.218),cut(.078,.132),.148,6,false);
   p.rotation.y=cut(-.5,.4);p.scale.z=.74;
  }
 }
 for(let i=0;i<94;i++){
  // Loose straw catches near the busy fault in the paving and against
  // the wheels' raised inner shoulder, away from the boot-polished centre.
  const x=cut(-3.5,9),z=(i%2?.54:-.42)+cut(-.17,.17)-x*.036;
  const length=cut(.062,.222);
  box(g,i%3?0xba923d:0xeac472,x,ground(x,z)+.017,z,length,.016,.018,false).rotation.y=cut(-1.4,1.4);
 }
 // Rough grey apron to the well. Only the sector facing the queue was
 // repaired, bedded down into the actual slope below the notices.
 for(let i=0;i<38;i++){
  const t=-1.52+(i%19)*.184,r=1.5+floor(i/19)*.317;
  const x=-4.2+r*sin(t),z=-5.2+r*cos(t);
  box(g,weatheredMaterial('granite',flint[i%4]),x,ground(x,z)-.028,z,r*.174,.108,.294,false).rotation.y=t;
 }
 const stall=greenAwnings.Kit;
 for(const side of sides){
  const a=stall.degrees*PI/180;
  const rail=at(stall.x+side*2.36*cos(a),stall.z-side*2.36*sin(a),stall.degrees);
  box(rail,oak,0,1.02,0,.095,2.43,.091);
  barrier(rail,.095,.091,2.235);
  for(const i of [0,1,2])box(rail,fresh,0,1.81+i*.077,0,.132,.04,.143);
  const pennant=group(rail,0,1.733,0);pennant.rotation.y=.36;
  const fold=(u,v,d=0)=>[side*u*.46,-v*(.59+.19*u)-.062*sin(u*PI),.063*sin(5*u)+d];
  surface(pennant,cloth(0xad4932),12,3,fold);
  // Both faces of the embroidery ripple with the pennant.
  for(const s of sides)surface(pennant,cloth(0xe8c876),4,4,(u,v)=>
   fold(.5+.24*(u-v),.34+.16*(u+v-1),s*.004));
 }
 // Where the last load dragged over the sill a fan of short stalks
 // gathers to one side. The hat is on the other side of the stile.
 for(let i=0;i<105;i++){
  const x=cut(-51.5,-44.824),z=-35+.63*sin((x+47.3)*.338)+cut(-1.11,.386);
  box(g,i%4?0xb58a34:0xffdd89,x,ground(x,z)+.021,z,cut(.082,.328),.019,.026,false).rotation.y=cut(-.8,1.2);
 }
 // Short, wind-flattened tufts where feet have missed the fenceline.
 // Keep the centre of the stile clear to the field.
 const edge=worldRandom('aftermath at the stile');
 for(const s of sides)for(let j=0;j<93;j++){
  const x=edge(-54,-44.5),z=-35+.63*sin((x+47.3)*.338)+s*edge(.96,4.21);
  const a=edge(-PI,PI),h=ground(x,z),l=edge(.04,.21)*(.75+.23*cos(x*2+z));
  for(let i=0;i<4;i++){
   const k=a+i*1.496;
   const blade=box(g,i<2?0x8e8438:i===2?0xb7af51:0x697733,x+.079*sin(k),h+l*.33,z+.079*cos(k),.035,l*1.39,.026,false);
   blade.rotation.set(.61,k,.287);
  }
 }
 // Open wheelwright end. The missing section faces the two pale splints
 // laid out on the smith's bench. Leave the corner by the grindstone free.
 const store=rack(26.69,21.5,144,3.42,2.46,weatheredMaterial('slate',0xd3c2b5));
 wheel(store,-.81,.764,.127,.748,4).rotation.x=-.14;
 for(let j=0;j<9;j++){
  const bar=box(store,rim,.35+.095*j,1.02,.059,.046,1.83-.046*j,.063);bar.rotation.z=-.143;
 }
 k.pail(store,.379,0,.368);
 trough(31.32,19.63,-85);
 const charcoal=at(17.1,24.47,37);
 barrier(charcoal,3,1.24,1.1);
 for(let i=0;i<3;i++)box(charcoal,oak,0,.15+i*.235,-.53,3.12,.192,.093);
 for(const s of sides)box(charcoal,bark,1.47*s,.27,0,.105,.894,1.23);
 for(let i=0;i<46;i++){
  const x=rng(-1.3,1.3),z=rng(-.38,.4);
  ball(charcoal,i%3?0x393336:0x252329,x,.17+rng(.24,.56)*(1-.4*abs(x)),z,.249,.21,.218,rough);
 }
 const shovel=group(charcoal,.84,.13,.403);shovel.rotation.z=-.55;
 box(shovel,rim,0,.07,0,.344,.34,.061);box(shovel,fresh,0,.78,0,.062,1.35,.064);
 pavers(15,12,23.66,11,.82,35);pavers(21.3,11.67,24.5,15,.8,31);
 for(let j=0;j<18;j++){
  const x=22.8+rng(0,2.51),z=13.45+rng(0,3.3);
  box(g,j%4?0x3e3430:0xc79561,x,ground(x,z)+.019,z,.148,.037,.053,false).rotation.y=rng(-1,1);
 }
 tree(33.09,15.95,6.35);
 wall(32.4,17.1,34.38,18.31);verge(33.1,16.9,1.04,11);
 // Leave a clear sight from the door back across the road. An old
 // low stone end, flame-darkened posts and a bright repaired felloe.
 wall(10.21,13.58,12.31,14.98,.61);
 const hitch=at(11.32,14.22,146);
 for(const s of sides)box(hitch,bark,s*.98,.68,0,.155,1.71,.155);
 box(hitch,oak,0,1.322,0,2.39,.14,.163);
 wheel(hitch,-.21,.594,.143,.562,-1).rotation.x=-.138;
 verge(10.89,15.31,.86,9);
 const ironMark=at(13.88,19.5,-55);
 barrier(ironMark,1.87,.76,.82);
 k.table(ironMark,0,0,0);
 for(let j=0;j<2;j++)box(ironMark,j?fresh:oak,-.09,.78,.13-.197*j,1.214,.073,.102).rotation.y=j*.117;
 box(ironMark,rim,.386,.879,.018,.099,.063,.436);
 // The imprint visible on the bell can also be found on a cracked
 // casting mould, tucked out of sight of the green.
 const die=group(ironMark,-.46,1.061,-.12);
 die.rotation.x=-.21;
 box(die,0x925439,0,0,0,.517,.538,.117);
 rod(die,0x452a24,0,.086,.061,.084,.026,.084,12).rotation.x=PI/2;
 for(let i=0;i<3;i++)cable(die,0x422f23,[[-.163,-.043-i*.055,.063],[-.081,-.021-i*.055,.063],[.083,-.066-i*.055,.063],[.166,-.044-i*.055,.063]],.015);
 pole(die,[-.214,.24,.062],[-.06,.019,.062],.015,0x381e16);
 pole(die,[-.06,.019,.062],[-.156,-.24,.062],.014,0x381e16);
 const clue=interact(ironMark,0,.52,1.31,'Examine the cracked mould',()=>displayMessage('A sun over three ripples',gateBell.stage===3?
  'The same sun and ripples are stamped into the bronze of the bell you mended.':
  'A sun pressed deep into clay, above three ripples. The same mark is cast into the bronze at the cattle pen.',5));
 clue.available=p=>abs(p.y-ironMark.position.y)<1.9;
 // Domestic grounds, centred on the secondary walk. A low woven fence
 // can frame a bed or keep birds and stock out without enclosing the path.
 function hurdle(x,z,u,v,h=1.04){
  const len=hypot(u-x,v-z),n=Math.ceil(len/1.76);
  const a=atan2(z-v,u-x);
  const b=at((x+u)/2,(z+v)/2,a*180/PI);
  barrier(b,len,.153,h,false);
  const pins=[];
  for(let i=0;i<=n*2;i++){
   const k=i/(n*2),px=mix(x,u,k),pz=mix(z,v,k),y=ground(px,pz);
   const p=i%2?.055:.098;
   box(g,i%2?oak:bark,px,y+.44*h,pz,p,h*rng(1.09,1.31),p).rotation.y=a;
   pins.push([px,y,pz]);
  }
  for(let j=0;j<5;j++)for(let i=1;i<pins.length;i++){
   const near=([x,y,z],sign)=>[x+sign*.063*sin(a),y+h*(.12+j*.177),z+sign*.063*cos(a)];
   const s=(i+j)%2?1:-1;
   pole(g,near(pins[i-1],s),near(pins[i],-s),.071,[oak,fresh,bark][j%3]);
  }
 }
 function hay(x,z,h,s){
  const b=at(x,z,rng(0,359));barrier(b,s*1.6,s*1.6,h);
  form(b,[0xffdc86,'reeds'],[[-.16,s*.8,s*.8],[h*.29,s,s*.95],[h*.66,s*.85,s*.89],[h,.15,.13,.017,-.09]],10,.045);
  for(const band of [.28,.59]){
   rod(b,0x95623a,0,h*band,0,s*(band>.5?.924:1.021),.062,s*(band>.5?.92:1.019),10);
  }
  for(let i=0;i<22;i++){
   const a=i*TAU/22,r=rng(.81,1.02);
   beam(b,i%2?0xc4943e:0xe9bb5b,[r*s*cos(a),h*rng(.16,.42),r*s*sin(a)],[.14*cos(a),h*rng(.91,1.07),.13*sin(a)],.047,.015,4);
  }
 }
 // The clean end has fresh bedding. A low retaining lip and a barrow
 // separate the dunging place from the slope down to the household plots.
 const feed=rack(-37.3,24.72,-14,3.98,2.38,[0xeabe78,'reeds']);
 for(let i=0;i<3;i++){
  const bale=box(feed,[0xffdc91,'reeds'],-1.23+i*1.24,.434,.02,1.18,.88,.84);
  for(const s of sides)box(bale.parent,bark,bale.position.x+.29*s,.452,.024,.052,.931,.87);
 }
 box(feed,[0xffe6a1,'reeds'],-.59,1.207,-.028,1.72,.617,.764);
 const fork=group(feed,1.37,.077,.68,.069);fork.rotation.z=.237;
 box(fork,fresh,0,1.03,0,.052,1.69,.048);
 for(let i=-1;i<=1;i++)beam(fork,rim,[0,.338,0],[.15*i,0,.064],.027,.013,5);
 for(let j=0;j<38;j++){
  const x=rng(-41,-32),z=rng(21.3,25.65);
  box(g,j%3?0xcb9e53:0xf9d58a,x,ground(x,z)+.023,z,.033,.021,.386,false).rotation.y=j*2.39;
 }
 wall(-53.9,24.51,-48.52,25.11,.58);hurdle(-48.52,25.11,-46.04,22.64,.85);
 const heap=at(-50.7,23.27);barrier(heap,3.7,1.74,1.04);
 for(let j=0;j<21;j++){
  const x=rng(-1.43,1.43),z=rng(-.51,.51);
  ball(heap,j%4?0x503829:0x735138,x,.215,z,.59,1-.36*abs(x),.564,rough);
  box(heap,0xb79555,x,.97-.31*abs(x),z,.053,.028,.431).rotation.y=2.41*j;
 }
 trough(-55.68,13.07,-87);verge(-54.22,15.59,1,7);
 hay(-43.98,24.53,2.6,1.21);hay(-46.62,25.68,1.86,.92);
 // From the gate the near side stays low. A gap through the rail looks
 // onto the bell and the return from the field, clear of the leaf arc.
 hurdle(-48.9,27.23,-43.05,27.6);hurdle(-40.43,27.22,-36.51,26.86);
 tree(-55.9,19.1,8.2);verge(-52.09,21.38,1.16,9);
 // Seed beds. Short riven boards retain the upper side of each strip.
 // One bed has been pricked out, one has fresh holes, the third is under straw.
 function bed(x,z,length,angle,stage){
  const b=at(x,z,angle);barrier(b,length,1.22,.32,false);
  box(b,0x61422b,0,.034,0,length,.303,1.04);
  for(const s of sides){
   box(b,stage===1?fresh:oak,0,.12,s*.578,length+.12,.31,.078);
   box(b,bark,s*length/2,.132,0,.069,.294,1.2);
   for(const t of sides)box(b,oak,s*(length/2-.16),.14,t*.587,.118,.577,.106);
  }
  for(let j=0;j<10;j++)for(const s of sides){
   const u=length*(j-4.5)/10,v=.217*s;
   if(stage===2||stage===1&&j>=5){
    if(stage===1)rod(b,0x37291b,u,.19,v,.086,.01,.086,6);
    else for(let i=0;i<4;i++)box(b,0xdfb66c,u+rng(-.1,.1),.213,v,.054,.043,.436).rotation.y=rng(-.67,.67);
   }else for(let i=0;i<4;i++)ball(b,i%2?0x94a636:0x618035,u+.056*sin(1.56*i),.31,v+.075*cos(1.56*i),.078,rng(.177,.286),.072,rough).rotation.set(.791*cos(1.56*i),0,.81*sin(1.56*i));
  }
  return b;
 }
 bed(-35.6,31.11,4.42,-27,0);bed(-36.63,33.08,4.29,-27,1);bed(-37.63,35.04,3.87,-27,2);
 hurdle(-39.52,29.24,-42.33,35.49,.89);hurdle(-42.33,35.49,-34.69,39.14,.86);
 tree(-39.34,26.53,5.08,true);verge(-39.52,29.51,1.11,10,true);
 const seedRack=rack(-28.36,42.85,-160,3.76,2.14,[0xf4cf86,'reeds']);
 for(let j=0;j<6;j++){
  const x=(j-2.5)*.51;
  k.pot(seedRack,x,0,.121,j%2?0x925332:0xc98643);
  const u=x+.19*sin(j*4);
  for(let i=-1;i<=1;i++)beam(seedRack,i?0xf9d587:0xc78228,[x,.28,.138],[u+i*.096,1.13+.32*cos(j),.13],.023,.047,5);
  box(seedRack,0xf4e4bc,x,.18,.218,.153,.102,.017);
 }
 // Narrow strips at the back of the second row. Leave breaks to haul
 // manure and seed from the field path. The orchard keeps its stone wall.
 for(const [x,z,u,v] of [[-32,41,-33,55],[-33,55,-22,55],[-19.5,55,-19.5,32],
  [-19.5,55,-11.5,55],[-9,55,-5,55],[-5,55,-5,47],[-5,55,7,54],[10,54,10,48],
  [-8,21,-8,26],[-8,26,-15,26],[-20,18,-20,26],[-20,26,-17.5,26]])hurdle(x,z,u,v,.89);
 for(let i=0;i<3;i++){
  bed(-29.5+i*2.15,49,6.6,87,i);
  bed(-13+i*2.17,48.5,5.5,91,(i+1)%3);
 }
 tree(-15.84,50.4,5.2,true);
 tree(4.34,52.3,5.4,true);
 hay(-1.35,49.12,2.18,.88);
 hay(-.12,50.5,1.5,.75);
 verge(-21.8,53.42,1.26,12,true);
 // Bread and dry wood come around different corners of the bakehouse.
 const fuel=rack(-14.81,23.78,-29,3.93,2.61,[0xe3c278,'shakes']);
 for(let i=-2;i<=2;i++)for(let j=0;j<(i===2?1:3);j++)k.logs(fuel,.71*i,.414*j,.14);
 const chop=at(-18.14,22.78,-13);barrier(chop,.87,.85,.82,false);
 rod(chop,bark,0,.34,0,.419,.74,.36,9);rod(chop,fresh,0,.713,0,.339,.024,.334,9);
 box(chop,rim,.11,.737,0,.354,.17,.098).rotation.z=.125;
 beam(chop,oak,[.21,.81,.019],[-.18,1.4,.109],.039,.029,6);
 for(let i=0;i<19;i++){
  const x=rng(-18.91,-16.71),z=rng(23,24.13);
  box(g,0xe3b671,x,ground(x,z)+.039,z,.06,.04,.16).rotation.y=rng(0,PI);
 }
 tree(-5.66,18.64,6.51,true);verge(-5.67,18.62,1.24,14,true);
 hurdle(-5.16,20.72,-1.94,24.87);hurdle(-.23,25.83,5.32,25.58,.85);
 // Mag's covered draining board faces west, away from her dye wash.
 const dairy=rack(-4.81,37.18,-81,3.25,2.38,[0xebba85,'shakes']);
 for(const y of [.739,1.4]){
  box(dairy,fresh,0,y,0,2.99,.092,.68);
  for(let i=0;i<(y<1?3:5);i++){
   const x=(i-2)*.533;
   rod(dairy,0xeda744,x,y+.151,0,.233,.198,.227,11);
   rod(dairy,0xffd07b,x,y+.236,0,.232,.054,.232,11);
  }
 }
 for(const s of sides)box(dairy,cloth(0xe4ddbb),s*1.42,1.18,0,.031,1.59,.78);
 k.pail(dairy,.72,0,.24);
 trough(14.89,41.72,-61);hurdle(12.88,39.06,9.21,46.19);verge(10.93,44.28,1.37,16,true);
 wall(7.98,47.26,3.8,48.9);tree(-7.12,45.21,6.1,true);
 // The hemming end of the plot gives onto the shared footpath.
 const wash=at(12.27,35.6,20);barrier(wash,1.7,.67,.91);
 k.table(wash,0,0,0);
 for(let j=0;j<3;j++)box(wash,cloth(j===2?0x7d4d7f:0xfbe9c8),-.23,.79+.086*j,0,.571,.091,.456).rotation.y=j*.087;
 k.basket(wash,.38,.741,.01);
 // Kit's saddle tree faces the road. One right trace has gone for repair.
 const horse=at(45.38,25.18,-53);barrier(horse,2.36,1.32,1.39);
 for(const s of sides)for(const d of sides)pole(horse,[s*.83,-.17,d*.54],[s*.83,1.27,0],.113);
 box(horse,fresh,0,1.29,0,2.46,.153,.286);
 surface(horse,cloth(0x9b3b25),4,8,(u,v)=>[u-.47,1.39-.637*abs(2*v-1),.49*(v-.5)]);
 for(const s of sides){
  const strap=group(horse,.61*s,1.407,0);
  cable(strap,0x563225,[[0,-.496,-.18],[0,0,-.05],[0,0,.07],[0,s<0?-.884:-.375,.211]],.051);
  if(s<0)hoop(strap,metal(0xd19c44),0,-.889,.213,.083,.019);
 }
 k.basket(horse,-.21,0,.26,0x9d4823);
 for(const [x,z,h] of [[47,29,5.74],[51,23,5.34],[52,32,6.3],[44,36,5.87],[36,41,5.39],[31,39,4.84]])tree(x,z,h,true);
 hurdle(47.54,20.69,54.46,21.65);hurdle(55.42,23.1,56.04,32.15);hurdle(54.18,34.49,46.39,39.7);
 for(let j=0;j<18;j++){
  const x=rng(45.76,48.09),z=rng(27.5,30.23);
  ball(g,j%3?0xad3f1e:0x92a134,x,ground(x,z)+.061,z,.078,.073,.081,rough);
 }
 valeHandcart(at,ground,31.33,29.86,-20,'market');

 // A broken line from the west field into the barn. The binder's
 // poles stand on one side so a cart can still reverse through the gap.
 hurdle(-47.83,-20.4,-45.43,-22.38,.93);hurdle(-43.82,-23.28,-37.72,-23.78,.76);
 hay(-43.6,-21.24,3.47,1.65);hay(-40.52,-21.4,2.24,1.12);
 hay(-37.92,-22.12,2.62,1.21);
 const thresh=at(-34.2,-22.9,8);
 barrier(thresh,4.1,.91,1.62);
 for(const s of [-1,0,1])box(thresh,bark,s*1.93,.84,0,.129,2.25,.134);
 for(const y of [.37,1.49])box(thresh,oak,0,y,0,4.19,.124,.144);
 for(let j=0;j<7;j++){
  const x=(j-3)*.51;
  const sheaf=group(thresh,x,.01,.28);sheaf.rotation.z=rng(-.13,.14);
  form(sheaf,[0xf1c05d,'reeds'],[[0,.274,.25],[.62,.147,.12],[1.44,.283,.18],[1.69,.122,.138]],7,.05);
  rod(sheaf,bark,0,.64,0,.162,.09,.157,7);
 }
 wall(-47.74,-8.1,-47.18,-4.7,.47);
 tree(-60,-14,7.29);
 verge(-47.43,-6.5,.71,6,true);
 // The service side of the inn. A cask on skids, peg to tap and a
 // stool lying on its side. No goods in the guest route or stair arc.
 const runner=at(-17.7,-24.6,22);barrier(runner,3.37,1.23,1.37);
 for(const s of sides)box(runner,bark,0,.215,s*.328,3.44,.274,.161);
 for(let i=0;i<3;i++){
  const keg=group(runner,(i-1)*1.02,.758,0);
  keg.rotation.x=PI/2;
  form(keg,oak,[[-.56,.375,.375],[-.26,.444,.444],[.26,.444,.444],[.56,.375,.375]],11);
  for(const z of [-.47,-.244,.244,.47])rod(keg,rim,0,z,0,abs(z)>.4?.414:.459,.048,abs(z)>.4?.414:.459,11);
  if(i<2)box(keg,0xe3c187,0,.569,0,.09,.13,.31);
  else rod(keg,0x271c15,0,.565,0,.064,.03,.063,8);
 }
 k.stool(runner,1.6,.19,.82).rotation.z=1.36;
 const stop=at(-3.75,-17.5,19);barrier(stop,2.6,.68,.96);
 k.table(stop,0,0,0);k.basket(stop,-.117,.74,0);k.pail(stop,.394,.74,.05);
 for(const i of [0,1,2])box(stop,cloth(i===2?0x2c695c:0xe9ceb1),-.429,.79+.077*i,.04,.372,.077,.41);
 pavers(-8,-4.8,-11.4,-5.83,.98,19);
 pavers(-7.23,-4.56,-8,-1.34,.33,13);
 // A maintained seat at the quieter end. People can sit under the
 // pollard and look back to the market while someone passes in front.
 tree(16.44,-9.41,6.52);
 wall(17.88,-9.78,19.09,-11.06,.53);
 const pause=at(15.09,-9.09,-68);
 const seat=group(world,g.position.x+pause.position.x,pause.position.y,g.position.z+pause.position.z,pause.rotation.y);
 seatInteraction(seat,'green.pollard',{offset:.24,range:1.42,height:.538,label:'Sit under the pollard'});
 barrier(pause,2.2,.54,.56,false);
 for(const s of sides)box(pause,dark,s*.857,.18,0,.341,.581,.48);
 box(pause,oak,0,.476,0,2.372,.124,.587);
 verge(17.42,-10.51,.92,9,true);
 // Beeswax tapers, herbs and a splint binding the replacement arm.
 const shrine=at(28.84,-13.05,-17);barrier(shrine,1.43,.68,1.34);
 box(shrine,stone,0,.35,0,1.47,.93,.668);
 box(shrine,dark,0,.883,0,1.571,.136,.772);
 for(let j=0;j<5;j++){
  const h=rng(.062,.227);
  rod(shrine,0xf7de9a,.157*j-.31,.953+h/2,.132,h*.076+.047,h,.062,8);
  box(shrine,0x292720,.157*j-.31,.969+h,.132,.011,.033,.011);
 }
 box(shrine,bark,0,1.521,-.124,.131,1.38,.141);
 box(shrine,oak,0,1.831,-.115,1.14,.122,.172);
 box(shrine,fresh,.364,1.818,-.014,.437,.103,.071);
 for(let j=0;j<4;j++)box(shrine,0xc0a067,.19+.079*j,1.82,-.058,.031,.167,.279);
 k.pot(shrine,-.546,.957,0);verge(27.86,-11.23,.981,7,true);
 // Tal's loading place. Rope guard behind the raised skids. Six clean
 // seats in a dusty stack of dunnage, still waiting for the missing load.
 const landing=at(30.19,-21.09,-82);barrier(landing,3.3,1.39,.45,false);
 for(const x of [-1.4,0,1.4])box(landing,bark,x,.063,0,.201,.329,1.384);
 for(let i=-5;i<=5;i++)box(landing,i%2?oak:fresh,i*.294,.255,0,.287,.083,1.399);
 for(let i=0;i<6;i++){
  const name=group(landing,(i%3-1)*.924,.301,(i<3?1:-1)*.357);
  for(const s of sides)box(name,0xf1d795,s*.351,.002,0,.027,.009,.451);
  box(name,0xf1d795,0,.002,-.224,.724,.009,.028);
 }
 k.broom(landing,1.491,.317,-.4);
 const spare=rack(49.1,-16.87,-156,4.14,2.46,[0xe6bf91,'shakes']);
 k.crate(spare,-1.41,0,0);k.sack(spare,-1.36,.456,0);
 for(let j=0;j<7;j++)box(spare,j===3?fresh:oak,.201,.156+.126*j,.072,2.14,.11,.44).rotation.y=.065*sin(j);
 for(const s of sides)box(spare,rim,.26+.81*s,.491,.16,.076,1.039,.41);
 hurdle(47.19,-21.38,51.57,-18.54);hurdle(50.23,-14.05,47.41,-9.26);
 tree(46.43,-7.04,7.03);
 // Windward repairs share the red canvas of the working sail. Keep the
 // skyline clear to the west and a blank swath for the sweep of the blade.
 const trestle=at(36.37,-34.96,12);barrier(trestle,4.48,1.14,1.09);
 for(const s of sides)for(const d of sides)pole(trestle,[s*1.66,-.119,d*.54],[s*1.66,.958,0],.118);
 for(const s of sides)box(trestle,oak,0,.92,.404*s,4.57,.097,.097);
 for(let i=0;i<8;i++)box(trestle,fresh,(i-3.5)*.564,.99,0,.066,.059,.97);
 surface(trestle,cloth(0xb0482c),8,7,(u,v)=>[1.13+u*.851,1.051-.644*v**6+.016*sin(u*22),-.37+1.23*v-.318*v**5]);
 for(let j=0;j<5;j++)box(trestle,rim,1.19+.167*j,1.041,-.329,.061,.041,.067);
 pavers(21.3,-29,24.78,-31.49,.694,22);
 hurdle(36.12,-29.54,43.53,-30.45,.82);
 // A few long boundaries die away into the pasture. There is no fence
 // around the settlement and no rows across the north track.
 for(const [x,z,u,v] of [[-60,-26,-68,-31],[-42,45,-56,37],[16,47,28,44],[46,-35,54,-38],[-7,-51,-20,-53]]){
  for(let i=0;i<12;i++){
   const k=i/11,a=mix(x,u,k),b=mix(z,v,k);
   if(footpath(a,b)<2.06||traceRoad(a,b)<5.4)continue;
   ball(g,[i%3?0x9ea749:0xc2cf6b,'leaves'],a,ground(a,b)+.28,b,rng(.69,1.13),rng(.44,.943),rng(.68,1.22),rough);
  }
 }

}
// Grounded stems stay fixed. Each clump has a different lean and wind
// phase. All the cut grain and live ears share an embedded, drawn atlas.
function greenWheat(t,ground){
 const rng=worldRandom('the last cut'),pos=[],idx=[],uv=[],rgb=[];
 const service=surveyIndex(greenWalks,4),lane=surveyIndex(lanes,4);
 const grain=texture(512,256,(c,w,h)=>{
  c.lineCap='round';
  for(let col=0;col<4;col++){
   c.save();c.beginPath();c.rect(col*128,0,128,h);c.clip();c.translate(col*128,0);
   for(let i=0;i<17;i++){
    const u=rng(5,123),x=clamp(u+rng(-21,21),8,120),y=rng(20,88)+col*6;
    const s=i%4;
    c.lineWidth=rng(2.4,4);c.strokeStyle=['#a46527','#e6a845','#d89430','#ffcf69'][s];
    c.beginPath();c.moveTo(u,256);c.quadraticCurveTo(u+14,150,x,y);c.stroke();
    c.fillStyle=c.strokeStyle;
    c.beginPath();c.moveTo(u,234);c.lineTo(u+4,176);c.lineTo(u+(i%2?34:-29),117);c.closePath();c.fill();
    c.fillStyle=['#efa947','#fabe59','#ffcf70','#ffe59d'][s];
    for(let j=0;j<6;j++){
     const a=j%2?1:-1;c.beginPath();c.ellipse(x+a*2.7,y+6*j,3.8,8.4,-a*.5,0,TAU);c.fill();
    }
    c.fillRect(x-1,y-12,1.9,17);
   }
   c.restore();
  }
 },false);
 function row(x0,x1,z0,z1){
  for(let i=0;x0+i*.53<x1;i++)for(let j=0;z0+j*.53<z1;j++){
   const u=x0+i*.53+rng(-.12,.12),v=z0+j*.53+rng(-.21,.21)+.53*sin(u*.17);
   const x=u+t.x,z=v+t.z;
   if(onLot(x,z,2.4)||traceTrail(x,z)<2.78||traceRoad(x,z)<4.1||lane(x,z)<2.03||service(x,z)<1.64)continue;
   if(u> -21.4&&u< -14.6&&v> -26.74)continue;
   if(u< -24&&v> -26||u>29&&v> -25||u< -40&&v> -29)continue;
   const furrow=abs(v+35-.63*sin((u+47.3)*.338));
   const y=ground(u,v)-.093,full=rng(.89,1.32)+.13*sin(u*.42+v*.28),phase=rng(0,PI),w=rng(.34,.47);
   // The sunny headland has been partly cut. Leave patches of stubble
   // at the turns and straggling ears outside the denser stand.
   const edge=min(u-x0,x1-u,v-z0,z1-v,service(x,z)-1.48,lane(x,z)-1.86);
   const fringe=edge+.38*sin(.86*u+.48*v)+.25*sin(2.17*u-.67*v);
   const standing=mix(.194,full,smooth(-.32,1.46,fringe));
   const h=u< -14?mix(.178,standing,smooth(.56,1.39,furrow)):standing;
   for(let k=0;k<2;k++){
    const a=phase+k*PI/2,b=pos.length/3,cell=floor(rng(0,4)),l=rng(.69,1.04);
    for(const high of [0,1])for(const s of [-1,1]){
     pos.push(u+w*cos(a)*s+.079*high,y+high*h,v+w*sin(a)*s);
     uv.push((cell+(s>0?.992:.008))*.25,high);
    const f=(high?.78:.29)*l;rgb.push(f,f,high?f:f*.69);
    }
    idx.push(b,b+1,b+3,b,b+3,b+2);
   }
  }
 }
 row(-45,-3,-47,-24);row(5,23,-28,-18);row(26,41,-29,-22);
 // A scythed headland and a second strip beyond the stile leave a
 // soft transition out to the track, without occupying the survey view.
 row(-39,-17,-55,-49);
 const geometry=geo(pos,idx,uv,rgb),norm=geometry.attributes.normal;
 for(let i=0;i<norm.count;i++)norm.setXYZ(i,0,1,0);
 const breeze={value:0},mat=new T.MeshLambertMaterial({side:T.DoubleSide,map:grain,vertexColors:true,alphaTest:.43});
 mat.onBeforeCompile=s=>{
  s.uniforms.sway=breeze;
  s.vertexShader='uniform float sway;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   float wave=sin(sway*1.93+position.x*.41+position.z*.24);
   transformed.x+=uv.y*(.089*wave+.046*sin(sway*3.1-position.z*.85));
   transformed.y-=uv.y*.019*abs(wave);`);
  s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nnormal*=faceDirection;');
 };
 const crops=mesh(world,geometry,mat,t.x,0,t.z,false);crops.name='Edda’s wheat';
 // The local vertices use the same x,z offset as the yard, and absolute y.
 districtFeatures.push([crops,236]);
 animations.push(()=>{breeze.value=reducedMotion.matches?0:climate.wind});
}

// Cut water channels and repairs live with the wall, not the resampled
// threshold. Check the survey of the real wall before sizing the run.
function greenEaves(plotGroup,p,ground){
 const {w,d,kind,h,name}=p,rear=-d/2;
 // The new rear gable drains down its cheeks. Hang the chain at the
 // low end of the west slope, clear of the shutters and kitchen counter.
 const side=p.wing,edge=side&&side.x-side.w/2;
 const back=side?group(plotGroup,edge,0,side.z,-PI/2):group(plotGroup,0,0,rear,PI);
 const oak=tim(0x92613b),split=tim(0xb58856),iron=metal(0x453531);
 const rng=worldRandom('drip line',p.seed);
 const floorAt=(x,z)=>{
  const q=side?plotPoint(p,edge-z,side.z+x):plotPoint(p,-x,rear-z);
  return ground(q.x,q.z)-p.y;
 };
 // Collection is reserved for the hard roofs. Keep the end of the run
 // away from the hearth and tip to an open splash bed below the scupper.
 if(['inn','workshop','stable'].includes(kind)){
  const hot=kind==='workshop',inn=kind==='inn',length=w*(inn?.51:.79);
  const x=inn?.168:-.24,y=h-(hot?.81:inn?.62:.53),z=hot?.91:inn?.472:.68;
  const slope=.026;
  const channel=group(back,x,y,z);
  channel.rotation.z=slope;
  for(const s of [-1,1])box(channel,s===1?oak:split,0,.053,s*.093,length,.173,.041).rotation.x=.234*s;
  box(channel,oak,0,-.031,0,length,.074,.213);
  const n=Math.ceil(length/1.49);
  for(let i=0;i<=n;i++){
   const k=i*length/n-length/2;
   box(channel,iron,k,-.09,-z/2,.081,.068,z+.26);
   box(channel,iron,k,-.002,.123,.082,.211,.045);
   beam(channel,oak,[k,-.524,-z],[k,-.111,-.032],.091,.081,4);
  }
  const u=x-length/2+.033,a=y-length*slope/2,t=floorAt(u,z);

  // A rain chain hangs over the barrel. The lowest link stays clear of
  // the head. All of these rings are packed with the wall.
  const gap=a-t-1.026,count=Math.ceil(gap/.153);
  for(let i=0;i<count;i++){
   const hook=group(back,u,a-.065-gap*i/count,z,i%2?PI/2:0);
   for(const s of [-1,1]){
    box(hook,iron,s*.046,0,0,.015,.18,.018);
    box(hook,iron,0,s*.081,0,.098,.019,.018);
   }
  }
  const tub=group(back,u,t,z);
  rod(tub,oak,0,.466,0,.319,.963,.371,11);rod(tub,0x443329,0,.951,0,.334,.011,.334,11);
  rod(tub,0x4c6768,0,.958,0,.315,.015,.315,11);
  for(const k of [.139,.717,.87])rod(tub,iron,0,k,0,.345+.043*k,.054,.343+.04*k,11);
  const rec=solid(tub,0,0,.626,.626,.97,false);rec.lowland=true;greenBorders.push(rec);rec.maxFeet=p.y+t+1;
  for(let i=0;i<12;i++){
   const v=z+.19+i*.109,b=u+.023*i*i;
   const stone=ball(back,i%3?0x857a63:0x9b947e,b,floorAt(b,v)+.016,v,.12,.064,.148,rough,false);
   stone.rotation.y=i*1.67;
  }
  const wash=group(world,...tub.localToWorld(V(0,.99,0)).toArray());
  for(let i=0;i<4;i++)box(wash,0xabc4ba,.015*i,0,.017,.014,.161,.014,false);
  animations.push(t=>{
   wash.visible=wetness.value>.22&&wash.position.distanceToSquared(worldTools.viewpoint)<31**2&&!reducedMotion.matches;
   if(wash.visible)for(const [i,drop] of wash.children.entries())drop.position.y=gap*(1-((t*1.31+i*.267)%1)**2);
  });
 }
 if(kind==='windmill'){
  // Keep the folded sail and lines high off the earth, within reach
  // from the trestle side. Bare strips beyond show the old lacing pitch.
  const rail=group(back,2.022,2.267,.154);
  for(const s of [-1,1])box(rail,oak,.924*s,.046,.054,.104,.206,.456);
  box(rail,split,0,.063,.217,2.218,.108,.122);
  const fold=(u,v)=>[(u-.5)*1.15-.317,.115-v*(1.523+.129*u),.292+.059*sin(TAU*3*u)+.038*v];
  surface(rail,cloth(0xe4c089),15,4,fold);
  for(const y of [.57,.78])surface(rail,cloth(0xa73519),15,2,(u,v)=>{
   const q=fold(u,y+v*.127);q[2]+=.014;return q;
  });
  box(rail,cloth(0xe4c089),-.32,.139,.215,1.158,.048,.253);
  for(let i=0;i<4;i++)hoop(rail,0xb58144,.611,-.381,.164+i*.054,.216,.031,2.29);
  for(let j=0;j<6;j++)box(back,iron,-2.841+j*.281,2.372,.064,.043,.083,.167);
 }
 // New pegs and bleached timber around the repaired foot of a boarded
 // wall. Keep the upper casements open and the lime free of thorn.
 if(kind==='stable'||kind==='barn'||kind==='warehouse'){
  const x=w*(kind==='stable'?-.12:.22);
  for(let j=0;j<4;j++){
   const u=x+j*.204,ht=rng(.63,1.32);
   box(back,j===2?split:oak,u,.32+ht/2,.071,.192,ht,.092);
   for(const y of [.44,ht+.21])rod(back,iron,u,y,.125,.019,.025,.02,6).rotation.x=PI/2;
  }
 }
 if(kind==='croft'){
  // Keep the rear walks clear. Timber left under the eaves, a bird box
  // on the warm gable and end-of-season planting give the walls scale.
  const k=streetKit;
  if(name==='Ash Bow'){
   const rack=group(back,-1.96,1.017,.212);
   for(const s of [-1,1]){
    box(rack,oak,.871*s,.011,0,.097,1.273,.163);
    box(rack,oak,.871*s,-.467,.121,.092,.111,.502);
    box(rack,split,.871*s,-.338,.318,.078,.316,.057);
   }
   for(let j=0;j<4;j++)box(rack,j%2?oak:split,.081*sin(j*4),-.337+j*.122,.178,2.658-j*.181,.116,.169);
   box(rack,[0xb5805d,'shakes'],0,.69,-.011,3.019,.098,.721).rotation.x=.321;
  }else if(name==='Lark Cottage'){
   for(const [u,y] of [[-.328,2.42],[.317,2.114]]){
    const a=group(back,u,y,.197);
    box(a,split,0,0,0,.394,.477,.376);
    rod(a,0x2d1f15,0,.053,.194,.088,.021,.088,9).rotation.x=PI/2;
    rod(a,oak,0,-.091,.284,.024,.205).rotation.x=PI/2;
    for(const s of [-1,1])box(a,oak,s*.127,.302,.038,.317,.083,.526).rotation.z=-s*.456;
   }
  }else if(name==='Blue Jug'){
   const rail=group(back,-1.772,1.39,.212);
   box(rail,oak,0,0,0,2.219,.133,.527);
   for(const s of [-1,1])beam(rail,oak,[.72*s,-.37,-.167],[.72*s,-.049,.227],.084,.078,4);
   for(let i=0;i<5;i++)k.pot(rail,(i-2)*.377,.066,.059,i===1?0x4d7296:i===4?0xf9eac6:0xa04d2c);
  }else{
   const crib=group(back,0,0,.169);
   for(let j=0;j<4;j++)for(let i=-1;i<=1;i++)
    box(crib,j%2?split:oak,i*.794,.26+j*.141,.121,.81,.132,.247).rotation.z=.023*i;
   for(const s of [-1,1])box(crib,oak,s*1.243,.47,.074,.098,1.16,.47);
   box(crib,[0xcc9580,'pantile'],0,1.069,.153,2.966,.112,.735).rotation.x=.293;
  }
 }
 if(['Wayside Chapel','The Gilded Sheaf','Thistle Farm','Honeysuckle Farm','Flour House','Two Keys','Blue Jug'].includes(name)){
  const leaves=name==='Honeysuckle Farm'?[0x809739,0x9ca141,0x556728]:[0x486439,0x738642,0x66823f];
  const a=kind==='shop'?-1:1,root=a*((side?side.d:w)/2-.31),length=min(4.63,h-.62);
  for(let i=0;i<3;i++){
   let start=[root,0,.17];
   for(let j=1;j<=9;j++){
    const y=length*j/9*(.88+.06*i),u=root-a*(.127*i+j*j*i*.009+.138*sin(j*.81));
    const end=[u,y,.173+.049*sin(j*.79+i)];
    beam(back,0x685127,start,end,.031,.023,4);start=end;
    for(let k=0;k<2;k++){
     const v=u+rng(-.159,.161);
     ball(back,[leaves[(i+j+k)%3],'leaves'],v,y+rng(-.155,.124),.237,.18,.136,.112,rough).rotation.z=i+j;
     if(name==='Honeysuckle Farm'&&k&&j%2)ball(back,0xf5c679,v,y,.347,.051,.056,.059,rough);
    }
   }
  }
 }
}

// One-off rear surfaces share the same small footprint as the other
// Eldermere street cells. Keep originals for the public work faces.
function greenYardScene(g,p,k){
 const oak=tim(0x864e30),birch=tim(0xd0a367),cord=0x87552c,iron=0x453a32;
 switch(p.name){
  case 'Flour House':{
   k.basket(g,-.456,0,-.024,0x9b3826);
   k.crate(g,.297,0,-.024);
   for(let j=0;j<5;j++){
    const x=.243+.154*sin(j*2.39),z=.12*cos(j*2.39);
    ball(g,j%2?0xb73b20:0x96a139,x,.51,z,.077,.064,.074,rough);
    ball(g,0xffdb94,x,.554,z,.069,.021,.054,rough);
   }
   box(g,iron,.478,.478,.106,.315,.033,.081).rotation.y=.32;
   box(g,oak,.671,.473,.044,.138,.049,.081).rotation.y=.32;
   return 'Windfalls from Kit, cut open on a box beside the cooling wall';
  }
  case 'Granary':{
   for(let i=0;i<4;i++)box(g,birch,.262,.074+i*.104,.012,.814,.099,.472);
   k.sack(g,-.443,0,0);
   for(const j of [-1,1]){
    box(g,cord,.266+.239*j,.254,.006,.052,.525,.522);
    box(g,0xf7de9a,.31+j*.236,.52,.11,.182,.033,.113).rotation.y=j*.117;
   }
   rod(g,0x833521,.549,.545,.112,.053,.021,.055,9);
   return 'Tied empties with two tally tags and the last seal still attached';
  }
  case 'Thistle Farm':{
   k.table(g,0,0,0);
   for(const j of [-1,0,1]){
    const b=group(g,.448*j,.743,0,j*.057);
    box(b,oak,0,.056,0,.417,.108,.379);box(b,0x51371e,0,.111,0,.381,.02,.332);
    for(let i=0;i<9;i++){
     if(j===1&&i>2)break;
     const x=(i%3-1)*.121,z=(floor(i/3)-1)*.098;
     ball(b,j===-1?0x8eaa32:0xf8ce70,x,.153,z,.028,j===-1?.109:.037,.036,rough).rotation.z=i*.33;
    }
    box(b,birch,.122,.22,-.142,.092,.271,.029).rotation.z=-.143;
   }
   return 'Three marked lots, one sprouted and a handful still to sow';
  }
  case 'Threshing Barn':{
   k.basket(g,-.498,0,.047);k.stool(g,.239,0,-.013);
   const screen=group(g,.178,.49,.024,-.09);screen.rotation.z=-.12;
   rod(screen,oak,0,.037,0,.248,.084,.269,10);
   rod(screen,0x866136,0,.084,0,.243,.011,.243,10);
   for(let j=-4;j<=4;j++)for(const r of [0,PI/2])box(screen,birch,.047*j,.091,0,.012,.015,.46-.009*j*j).rotation.y=r;
   for(let i=0;i<15;i++)ball(g,0xc89643,.054*i-.54,.021,.224+.061*sin(i),.047,.028,.021,rough);
   return 'Winnowing sieve tipped on a stool, chaff spilling towards the field';
  }
 }
}


// The ropes use the rear uprights of the booths. The low point of each
// run stays above the canvas, with no free poles in the mill approach.
function fairColours(g){
 const ends={},pine=tim(0x98633c),dyes=[0xb23b27,0xd99529,0x236b68,0xf6d492];
 for(const [name,{x,z,degrees}] of Object.entries(greenAwnings)){
  const a=degrees*PI/180,side=name==='Nell'||name==='Els'?-1:1;
  const X=x+1.873*side*cos(a)-1.011*sin(a),Z=z-1.873*side*sin(a)-1.011*cos(a);
  const height=elevation(x,z)+4.82;
  ends[name]=[X,height,Z];
  const tip=group(g,X,height,Z);
  rod(tip,pine,0,-.8,0,.068,2.1,.048,8);
  for(const h of [-1.52,-.1,.1])rod(tip,0xd5a64d,0,h,0,.083,.074,.083,8);
  ball(tip,0xecc06c,0,.26,0,.09,.13,.09);
 }
 const pennants=group(world);
 function line(from,to,sag){
  const [x,y,z]=ends[from],[X,Y,Z]=ends[to],n=Math.round(hypot(X-x,Z-z)/.64);
  const cord=t=>[mix(x,X,t),mix(y,Y,t)-sag*4*t*(1-t),mix(z,Z,t)];
  cable(g,0x604029,Array.from({length:n+1},(_,i)=>cord(i/n)),.023);
  for(let i=0;i<n;i++){
   const h=i%3?.49:.65;
   const drape=(u,v)=>{
    const [a,b,c]=cord((i+.5+(u-.5)*.84*(1-.98*v))/n);
    return [a+.17*v,b-h*v,c+.084*v+.062*sin(PI*u)*sin(PI*v)];
   };
   surface(pennants,cloth(dyes[i%4]),4,3,drape);
   surface(pennants,cloth(0xe4b55c),4,1,(u,v)=>{
    const p=drape(u,.06+.064*v);p[2]+=.009;return p;
   },true,(u,v)=>[u,1-(.06+.064*v)]);
  }
 }
 line('Nell','Kit',.78);
 line('Els','Hugh',.53);
 // One deforming cloth batch. The attachment edge stays fixed to the cord.
 pack(pennants,false);
 for(const child of pennants.children)if(child.isMesh){
  const p=child.geometry.attributes.position,rest=p.array.slice(),uv=child.geometry.attributes.uv;
  animations.push(t=>{
   if(abs(cam.position.x-5)>75||abs(cam.position.z+7)>75)return;
   for(let i=0;i<p.count;i++){
    const x=rest[i*3],z=rest[i*3+2],d=1-uv.getY(i);
    p.setZ(i,z+d*(.105*sin(3*t+x)+.03*sin(5*t+x*4)));
   }
   p.needsUpdate=true;
  });
 }
}

// Worn flint marks the old trading circle. Leave open dirt for wheels
// and break the outer courses where hand barrows turn into the lane.
function fairGround(g,ground){
 const pick=worldRandom('market stones'),palette=[0xb8a285,0xd1bb95,0xb1987c,0xc0ad96,0x998675];
 for(let i=0;i<10;i++){
  const r=.18+i*.314,n=Math.round(TAU*r/.43);
  for(let j=0;j<n;j++){
   const a=TAU*(j+i*.41)/n,x=5.1+r*sin(a),z=-6.54+r*cos(a);
   if(i>6&&pick()<.14*(i-6))continue;
   const tint=i===2||i===7?0x846956:palette[floor(pick(0,palette.length))];
   const p=box(g,weatheredMaterial('granite',tint),x,ground(x,z)-.057,z,
    TAU*r/n*pick(.84,.98),pick(.135,.16),pick(.267,.31),false);
   p.rotation.y=a+pick(-.068,.068);
  }
 }
}

// A load waiting for the carrier, an outdoor tap and a potter's herb
// board across the road. Keep furniture off the wheel and foot tracks.
function fairStreet(at,ground,barrier){
 function fixture(b,w,d,h){
  barrier(b,w,d,h).fair=true;
 }
 const k=streetKit,oak=tim(0x79432b),cut=tim(0xb7804c),iron=metal(0x40342c);
 const ochre=0xe6a13e,rose=0xb33330,blue=0x407782,flax=0xffdf96;
 function flowers(g,x,y,z,color){
  const jug=k.pot(g,x,y,z,0xa74d2c);
  jug.scale.setScalar(1.48);
  for(let i=0;i<11;i++){
   const a=i*2.39,h=.49+.063*sin(i*3.52),r=i<3?.064:.175;
   const tip=[r*sin(a),h,r*cos(a)];
   beam(jug,0x59712a,[0,.27,0],tip,.013,.008,4);
   const leaf=ball(jug,i%2?0x869638:0x507836,tip[0],h-.093,tip[2],.039,.091,.028,rough);
   leaf.rotation.z=.87*sin(a);
   ball(jug,i%4?color:flax,...tip,.052,.044,.057,rough);
  }
 }
 function pole(x,z,angle,paint){
  const a=at(x,z,angle);
  fixture(a,.35,.35,3.8);
  box(a,oak,0,1.66,0,.172,3.93,.185);
  for(const h of [.31,1.32,2.88,3.49])box(a,iron,0,h,0,.221,.1,.221);
  rod(a,ochre,0,3.68,0,.165,.29,.02,6);
  box(a,cut,.19,3.28,0,1.99,.117,.127);
  beam(a,oak,[.05,2.66,0],[.62,3.28,0],.082,.071,4);
  // Lamp glass and fabric are separate from the packed yard timbers.
  const arm=group(world,x,a.position.y,z,a.rotation.y);
  lamp(arm,.92,2.81,0,1.41);
  const linen=(u,v,d=0)=>[-.724+.552*u,3.28-v*(1.3+.24*(1-abs(2*u-1))),.062*sin(7*v+u)+.082*v+d];
  surface(a,cloth(paint),6,9,linen);
  for(const s of [-1,1]){
   for(const v of [.083,.826])surface(a,cloth(flax),6,1,(u,t)=>linen(u,v+.035*t,s*.005));
   // Embroidered barley ear in the village colours.
   for(let j=0;j<5;j++)for(const r of [-1,1])
    surface(a,cloth(ochre),4,2,(u,v)=>linen(.5+r*(.03+.31*u),.36+j*.071-.068*u+.061*v*sin(PI*u),s*.007));
  }
  flowers(a,-.21,0,.27,paint===blue?ochre:rose);
 }
 pole(13.45,-1.23,-21,blue);
 pole(-8.66,-2.61,14,rose);
 pole(8.82,9.21,190,rose);
 pole(-18.91,26.66,5,blue);

 // A barrow and the potter's delivery on the quiet side of the pollard.
 valeHandcart(at,ground,14.31,-4.23,27,'market').fair=true;
 const board=at(13.61,-12.24,-35);
 fixture(board,2.34,1.03,1.24);
 k.table(board,0,0,0);
 for(const [x,c] of [[-.48,blue],[-.16,rose],[.19,ochre],[.49,blue]])
  k.pot(board,x,.74,0,c);
 k.crate(board,-.91,0,.07);k.basket(board,-.9,.452,.07);
 k.sack(board,.88,0,.13);k.sack(board,.82,0,-.24);
 // Rest the empty kegs on the inn side. A dipped mug and crumbs stay
 // on the upturned one while the driver waits for the road to clear.
 const tap=at(-17.25,-3.15,16);
 fixture(tap,3.16,1.22,1.13);
 barrelStock(tap,-1,0,0,1.11);barrelStock(tap,-.04,-.11,0,.94);
 box(tap,cut,-1,1.095,0,1.04,.061,.89);
 k.pot(tap,-1.22,1.128,0,blue);
 rod(tap,flax,-.84,1.15,.027,.154,.04,.17,12);
 ball(tap,ochre,-.83,1.22,.025,.126,.075,.106,rough);
 k.stool(tap,.79,.01,.16);k.pail(tap,1.23,.01,-.11);
 k.broom(tap,-.39,0,.37);
 // Facing the green from the south. The unglazed pots wait for cuttings.
 const herbs=at(-5.86,7.77,173);
 fixture(herbs,3.52,1.05,1.45);
 k.table(herbs,0,0,0);
 for(const [x,c] of [[-.48,rose],[0,flax],[.48,blue]])flowers(herbs,x,.74,0,c);
 for(const s of [-1,1]){
  k.crate(herbs,s*.99,0,0);
  flowers(herbs,s*.99,.453,0,s===1?ochre:rose);
  k.basket(herbs,s*1.52,0,.14,s===1?0x719239:ochre);
  k.pot(herbs,s*.28,0,.12);
 }
 const loads=at(10.27,9.86,-21);
 fixture(loads,1.89,1.14,1.22);
 barrelStock(loads,.45,0);
 k.crate(loads,-.34,-.01,-.19);k.crate(loads,-.34,.442,-.19);
 k.sack(loads,-.66,0,.283);k.sack(loads,-.18,0,.36);
 // Back Lane has smaller domestic scenes, below the fence tops.
 const split=at(-17.23,26.91,3);
 fixture(split,2.02,.92,1.08);
 k.logs(split,-.46,0,.15);k.logs(split,-.41,0,-.21);
 rod(split,oak,.49,.24,0,.31,.52,.292,9);
 rod(split,0xd49758,.49,.51,0,.263,.015,.263,9);
 box(split,iron,.47,.624,0,.234,.227,.07).rotation.z=.39;
 beam(split,cut,[.45,.676,0],[.88,1.132,0],.037,.031,6);
 const wash=at(7.43,31.89,177);
 fixture(wash,2.51,.94,.98);
 k.stool(wash,-.83,0,.13);k.pail(wash,-.32,0,-.16);k.basket(wash,.31,0,0);
 for(let i=0;i<3;i++)box(wash,cloth(i===1?blue:flax),.31,.298+i*.083,.02,.421,.089,.298).rotation.y=i*.12;
 flowers(wash,.94,0,.15,rose);
}

// A pair of trestles carries two oak planks. A low painted rail keeps the
// view across the green clear from the street.
function greenBenches(at,barrier){
 for(const [id,x,z,degrees,paint] of [
  ['market',-1.83,8.04,164,0x29665b],
  ['inn',-11.92,6.95,-171,0x973b29],
  ['mill',18.7,-13.1,156,0x906031],
  ['orchard',33,13.65,-71,0x386047],
  ['lane',-10.2,26.92,7,0x446678]
 ]){
  const b=at(x,z,degrees);
  const seat=group(world,x,b.position.y,z,b.rotation.y);
  seatInteraction(seat,'green.bench.'+id,{offset:.33,range:1.34,height:.484,onSit(){
   yaw=seat.rotation.y+PI-.41;pitch=.21;zoom=3.12;
   follow(0,true);
  }});
  barrier(b,2.24,.66,.92,false).bench=true;
  trestleBench(b,paint);
 }
}

// The hot bay is on the right, with a second, raised outlet above its roof.
// Keep the work and handover in sight of the lane through the open hatch.
function forgeProfile(p){
 return {side:true,ridge:p.h+2.18,top:p.h+5.25,stack:[1.87,p.h+5.25,-p.d/2+.92]};
}
function smithyRoof(g,p,near){
 const {w,d,h}=p,W=w/2,D=d/2;
 const {ridge,stack:[x,tip,z]}=forgeProfile(p),sides=[-1,1];
 const stone=weatheredMaterial('stone',0xd1bb9d),ash=weatheredMaterial('granite',0x886858);
 const oak=weatheredMaterial('timber',0xbd977d),rail=metal(0x413537);
 const slate=weatheredMaterial('slate',0xc2c3cc),pine=weatheredMaterial('timber',0xfad5a6);
 if(near)greenWalls(g,p,stone,ash);
 else{
  box(g,stone,0,(h-1)/2,0,w,h+1,d);
  box(g,oak,0,1.19,D,1.92,2.38,.05);
  box(g,0x211c1a,2.69,1.86,D,3.01,2.19,.05);
 }
 const bay=group(g,1.73,ridge,0);
 box(bay,oak,0,.22,0,4,.95,1.29);
 for(const s of sides){
  const pitch=(a,m,b,y,l,v,rise)=>{
   const len=hypot(l,rise);
   box(a,m,0,y+rise/2,v+s*l/2,b,.152,len).rotation.x=s*atan2(rise,l);
  };
  pitch(g,slate,w+1.23,h-.63,D+1.04,0,ridge-h+.63);
  pitch(bay,slate,4.52,.604,1.052,0,.638);
  const end=group(g,s*W,h,0,s*PI/2);
  mesh(end,geo([-D,0,0,D,0,0,0,ridge-h,0],[0,1,2],[0,0,d/3,0,D/3,(ridge-h)/3]),stone);
  if(!near)continue;
  const face=group(g,0,0,s*D,s<0?PI:0);
  box(face,oak,0,h-.3,.06,w+.53,.24,.221);
  box(face,oak,0,h-.748,.997,w+1.34,.174,.181);
  box(bay,rail,0,.291,s*.652,3.8,.618,.031);
  for(let i=0;i<3;i++)box(bay,oak,0,.062+i*.226,s*.717,3.8,.078,.243).rotation.x=s*.38;
  for(let i=-1;i<=1;i++)box(bay,pine,i*1.9,.232,s*.791,.12,.91,.141);
  for(const k of sides){
   box(face,ash,k*(W-.15),1.857,.024,.493,3.87,.434);
   for(const y of [.36,1.32,2.29,3.27])box(face,stone,k*(W-.15),y,.055,.593,.318,.483);
   box(end,oak,k*1.32,.647,.051,.157,1.296,.144);
   beam(end,oak,[0,2.106,.565],[k*(D+1.05),-.751,.565],.187,.187,4);
  }
  for(const u of [-4.25,-1.23,1.23,4.25])beam(face,pine,[u,h-1.42,.057],[u,h-.725,.983],.159,.158,4);
 }
 box(g,oak,0,ridge+.029,0,w+1.27,.209,.231);
 box(g,stone,x,(tip+h)/2,z,1.093,tip-h,.999);
 if(!near)return;
 // Under the west vent the smith checks a new rim against two worn
 // hoops. The rail is pegged into the masonry beside the mould table.
 const gable=group(g,W,0,0,PI/2);
 box(gable,oak,0,3.54,.064,d-.26,.2,.17);
 box(gable,pine,-.854,3.352,.165,2.81,.131,.618).rotation.x=.313;
 for(const s of sides){
  beam(gable,oak,[s*3.23,3.58,.081],[s*1.32,h+.51,.081],.123,.111,4);
  box(gable,ash,-.853+s*1.215,2.639,.057,.179,1.46,.209);
 }
 box(gable,oak,.31,1.714,.068,4.91,.191,.144);
 for(const [u,r,tint] of [[-1.42,.51,0x77523d],[-.114,.594,0x573d30],[1.617,.68,0x99a3a8]]){
  box(gable,rail,u,1.703,.195,.058,.067,.33);
  box(gable,rail,u,1.743,.34,.057,.137,.052);
  const ring=group(gable,u,1.765-r,.218);
  for(let i=0;i<22;i++){
   const a=TAU*i/22;
   box(ring,metal(tint),r*sin(a),r*cos(a),0,r*.294,.06,.113).rotation.z=-a;
  }
 }
 for(const i of [.148,.61,1.16])box(g,ash,x,tip-i,z,1.34,.216,1.21);
 box(g,0x221b1d,x,tip,z,.791,.011,.743);
 // Ash builds down the leeward side and at the joints between courses.
 for(let i=0;i<4;i++){
  const side=group(g,x,tip,z,i*PI/2);
  for(let j=0;j<9;j++){
   const u=(j-4)*.106,fall=.32+.283*(1+sin(j*3.92+i));
   box(side,j%3?0x403633:0x62544b,u,-fall/2,i%2?.552:.504,.111,fall,.016);
  }
 }
 // The finished shoe hangs from the outer brace. The seven nail holes
 // and the unbent end on the bench can be compared from the same place.
 const shoe=group(g,-1.844,2.484,D+.491);
 box(shoe,oak,0,.664,-.197,.091,.092,.742);
 rod(shoe,rail,0,.513,0,.031,.359);
 for(let j=0;j<13;j++){
  const a=(j-6)*.322;
  box(shoe,metal(0xe4c6a5),.418*sin(a),.418*cos(a),0,.136,.13,.073).rotation.z=-a;
  if(j%2===0)box(shoe,rail,.418*sin(a),.418*cos(a),.04,.04,.05,.021);
 }
 for(const s of sides)box(shoe,metal(0xe4c6a5),s*.356,-.257,0,.137,.299,.073).rotation.z=-s*.266;
 for(const u of [-3.02,0,3.18]){
  box(g,oak,u,h-.273,0,.209,.238,d+.294);
  for(const k of sides){
   beam(g,oak,[u,h-.147,k*D],[u,ridge-.123,0],.18,.18,4);
   beam(g,pine,[u,h-.165,k*2.08],[u,ridge-.177,0],.147,.151,4);
  }
 }
}

// Air inlet and wall hopper sit on the cool side of the hearth. The smith
// can turn to the anvil without bringing a hot bar through the public way.
function smithyHearth(r,obstacle){
 const {g,p}=r,{stack:[x,,z]}=forgeProfile(p);
 const stone=weatheredMaterial('stone',0xb7a080),ash=weatheredMaterial('granite',0x61555a);
 const oak=weatheredMaterial('timber',0xf0cd91),iron=metal(0x403838),brass=metal(0xbc7d36);
 const a=group(g,x,0,z),sides=[-1,1];
 obstacle(x,z+.08,2.26,1.45,p.h);
 box(a,stone,0,.47,.073,2.19,.94,1.37);
 box(a,ash,0,.97,.094,2.314,.14,1.446);
 box(a,0x2a2022,0,1.639,-.521,2.132,1.263,.29);
 for(const s of sides){
  box(a,stone,s*.993,1.56,-.11,.214,1.143,.922);
  box(a,iron,s*1.095,1.602,.718,.068,1.197,.081);
 }
 box(a,stone,0,(p.h+3.03)/2,0,1.079,p.h-2.99,.972);
 const hood=group(a,0,0,.088);
 for(let i=0;i<4;i++){
  const side=group(hood,0,0,0,PI*i/2);
  surface(side,iron,1,1,(u,v)=>[(u*2-1)*mix(i%2?.818:1.236,.539,v),2.128+1.029*v,mix(i%2?1.236:.818,.539,v)]);
 }
 for(const i of [0,1]){
  const y=2.132+1.006*i;
  box(hood,ash,0,y,0,2.54-1.321*i,.137,1.69-.578*i);
  for(let j=-4;j<=4;j++)box(hood,brass,j*(.276-.166*i),y,.849-.289*i,.037,.04,.031);
 }
 const embers=new T.MeshBasicMaterial({color:0xff9a34});
 const fire=group(a,0,1.08,.177);
 ball(fire,embers,0,.024,0,.706,.109,.398,rough);
 for(let i=0;i<22;i++){
  const u=i*2.4;
  ball(a,i%3?0x2a1e1a:0x54413a,.719*sin(u),1.097+.041*cos(i*4),.183+.389*cos(u),.14,.122,.11,rough);
 }
 for(let i=-2;i<=2;i++)rod(fire,embers,i*.181,.158,.074,.139,.34+.184*cos(i*4),.008,6);
 animations.push(t=>{if(g.visible)fire.scale.y=reducedMotion.matches?1:1+.16*sin(t*9)+.127*sin(t*15)});
 registerHearth(a,0,1.19,.239);
 lampSpill(a,5.1,5.88,V(0,1.51,.59),0xff8e43);
 glow(a,0,1.211,.436,0xed7131,2.96,.79);
 const b=group(a,-1.94,0,-.041);
 obstacle(x-1.94,z,1.65,1.04,1.82);
 for(const s of sides){
  box(b,oak,-.546,.664,s*.447,.115,1.34,.113);
  beam(b,oak,[-.84,1.31+s*.41,0],[.638,1.31,0],.097,.827,4);
 }
 surface(b,0x793f2c,5,12,(u,v)=>[1.438*u-.824,1.31+sin(TAU*v)*(.43-.39*u),cos(TAU*v)*(.424-.259*u)]);
 for(let j=0;j<3;j++){
  const t=.07+j*.31;
  surface(b,0x42281e,1,12,(u,v)=>[1.438*t-.824+u*.046,1.31+sin(TAU*v)*(.436-.39*t),cos(TAU*v)*(.431-.259*t)]);
 }
 rod(b,brass,.854,1.31,0,.143,.638,.071,7).rotation.z=-PI/2;
 const rack=group(g,-3.18,0,z);
 obstacle(-3.18,z,2.28,1.031,1.45);
 for(const s of sides)box(rack,oak,s*1.066,.839,0,.14,1.677,.628);
 for(const y of [.18,.872,1.49]){
  box(rack,oak,0,y,0,2.22,.13,.887);
  for(let i=-2;i<=2;i++)box(rack,metal(i%2?0xa9a096:0x797877),0,y+.142,i*.15,1.569+.31*sin(i*3+y),.155,.132);
 }
 for(let j=0;j<16;j++)box(g,j%2?0x3e302c:0x54473d,2.21+.769*sin(j),.014,-.35+cos(3*j),.051,.019,.083).rotation.y=j;
}

// One measured opening through both faces. Local wall u increases to the
// viewer's right from outside. Shuttered slots ventilate the stock buildings.
function greenWindows(p,i,upper){
 if(p.kind==='inn'&&i===2)return [];
 const {w,d,kind}=p,face=!i,end=i%2,span=end?d:w;
 const pair=(u,r,y,h,finish)=>[-1,1].map(s=>[s*u,r,y,y+h,finish]);
 if(upper){
  if(face)return [-3,-1,1,3].map(j=>[j*w/8,.7,4.08,5.95]);
  if(end)return i===1?[[1.31,.518,4.56,5.82,'glass']]:[[2.84,.438,4.38,5.69,'glass']];
  return [[-3.98,.61,4.36,5.74,'glass'],[1.42,.52,4.39,5.72,'glass']];
 }
 switch(kind){
  case 'workshop':
   return face?[[2.69,1.506,.762,2.952,'hatch'],[-2.83,.651,1.58,2.597]]:
    end?[[-.853,1.074,2.074,3.126,'vent']]:[[-3.526,.456,2.18,3.21,'vent']];
  case 'inn':
   return face?pair(.308*w,.835,1.019,1.381,'glass'):i===1?[]:
    i===3?[[-1.41,.664,1.08,2.39,'glass']]:[[3.48,.63,1.21,2.41,'glass']];
  case 'thatch':
   if(face)return pair(w*.291,.55,1.15,1.201);
   if(i===2)return p.name==='Honeysuckle Farm'?[[-w*.381,.465,1.41,2.34,'glass']]:[];
   if(i===3)return [[-1.11,.456,1.47,2.28,'glass']];
   if(p.name==='Honeysuckle Farm')return pair(1.09,.574,1.23,1.14,'vent');
   return [[-1.056,.76,1.121,2.291,p.name==='Thistle Farm'?undefined:'glass']];
  case 'shop':
   return face?[[-2.861,.53,1.382,2.388,'glass'],[2.743,1.044,1.139,2.633,'hatch']]:
    i===1?[[-.944,1.063,1.31,2.554]]:i===2?[[-2.84,.48,2.26,3.084,'vent']]:[];
  case 'temple':
   return pair(face?2.176:end?2.4:2.08,.519,1.544,2.384,'tracery');
  case 'windmill':
   return face?pair(2.346,.413,1.471,1.09):i===1?[[-1.311,.548,1.472,2.482]]:[[-1.217,.481,1.6,2.38,'vent']];
  case 'warehouse':
   return pair(face?3.92:end?1.09:2.173,.673,3.12,.82,'vent');
  case 'barn':
   if(i===2)return pair(1.736,1.342,1.296,1.532,'hatch');
   return pair(face?4.738:1.168,.582,2.07,.855,'vent');
  case 'stable':
   return pair(face?3.931:end?1.128:2.193,face?.86:.791,1.753,1.122,'slat');
  default:return [];
 }
}

// Bess's house mark, picked out in ochre wool. The same three ears are
// stitched at three scales. This is a local, hand-drawn procedural swatch.
function sheafLinen(){
 if(!assets3.sheafLinen){
  const next=worldRandom('sheaf linen');
  assets3.sheafLinen=texture(256,320,(c,w,h)=>{
   c.fillStyle='#135754';c.fillRect(0,0,w,h);
   const straw='#eeb853',silk='#ffedb9';
   function thread(tint,width,pts){
    c.strokeStyle=tint;c.lineWidth=width;c.beginPath();
    for(const [x,y] of pts)c.lineTo(x,y);
    c.stroke();
   }
   for(const a of [7,14,31]){
    c.strokeStyle=a===14?silk:straw;c.lineWidth=a===14?2:4;
    c.strokeRect(a,a,w-2*a,h-2*a);
   }
   for(const s of [-1,1]){
    for(let i=0;i<18;i++)thread(straw,2,[[128+102*s,19+i*16],[128+108*s,25+i*16],[128+102*s,31+i*16]]);
    for(let i=0;i<13;i++)thread(straw,2,[[27+i*16,160+134*s],[33+i*16,160+140*s],[39+i*16,160+134*s]]);
   }
   c.save();c.translate(128,223);
   for(const i of [-1,1,0]){
    c.save();c.rotate(i*.4);
    if(i)c.scale(.86,.86);
    thread(straw,8,[[0,49],[0,-147]]);
    thread(silk,3,[[0,-42],[0,-178]]);
    for(let j=0;j<5;j++)for(const s of [-1,1]){
     c.save();c.translate(12*s,-72-j*18);
     thread(straw,2,[[0,0],[11*s,-26]]);
     c.rotate(.77*s);c.fillStyle=j%2?straw:silk;c.beginPath();
     c.ellipse(0,0,6,13,0,0,TAU);c.fill();c.restore();
    }
    c.restore();
   }
   thread('#a4402e',17,[[-29,3],[28,-9]]);
   thread(silk,4,[[-29,3],[28,-9]]);
   thread('#cf6143',8,[[-5,1],[9,17],[29,21],[43,37]]);
   c.restore();
   for(let j=0;j<h;j+=3){c.fillStyle='#32162736';c.fillRect(0,j,w,1)}
   for(let j=0;j<7500;j++){
    c.fillStyle=j%2?'#ffffff24':'#0904182b';
    c.fillRect(next(0,w),next(0,h),next(.52,3.8),1);
   }
  },false);
 }
 return [0xffffff,'sheafLinen'];
}
function sheafEntrance(g,d,w){
 const rail=metal(0x48322a),oak=weatheredMaterial('timber',0xe8c390);
 const green=cloth(0x246454),selvedge=cloth(0xdcb468);
 const b=group(g,0,0,d);
 for(const s of [-1,1]){
  const lampArm=group(b,s*1.638,2.117,.603);
  box(lampArm,rail,0,.441,-.28,.071,.062,.741);
  beam(lampArm,rail,[0,.422,-.11],[0,.144,-.52],.04,.04,4);
  lamp(lampArm,0,0,0,1.43,false);
  lampSpill(lampArm,3.79,4.46,V(0,0,.16));
  glow(lampArm,0,0,.19,0xff9933,1.42,.372);
  const sash=group(b,s*.308*w,1.171,.15);
  for(const k of [-1,1]){
   const wing=group(sash,k*.906,.436,0,-.353*k);
   box(wing,green,k*.333,0,0,.671,1.441,.072);
   for(const j of [-.474,.477])box(wing,rail,k*.345,j,.04,.68,.083,.051);
   box(wing,selvedge,k*.344,0,.046,.202,.202,.033).rotation.z=PI/4;
  }
  box(sash,oak,0,-.379,.097,1.993,.223,.431);
  for(let i=-5;i<=5;i++){
   const h=.162+.078*cos(1.38*i);
   ball(sash,i%2?0x587543:0x789037,.166*i,-.204,.114,.191,h,.186,rough);
   ball(sash,i%3?0xeea744:0xb64632,.166*i,-.207+h,.219,.087,.089,.092,rough);
  }
  // Roll the cloth over the gallery handrail, clear of the doorway lamp.
  const clothTop=group(b,s*2.559,4.216,1.471);
  surface(clothTop,sheafLinen(),8,5,(u,v)=>[(u-.5)*1.018,-1.152*v+.034*sin(u*8)*v,.066*sin(u*TAU*2.5)+.043*v]);
  box(clothTop,green,0,.014,-.066,1.025,.064,.273);
 }
}
function sheafHall(r,supper,bar){
 const {g,p}=r,D=p.d/2,dye=cloth(0x235c52),oak=weatheredMaterial('timber',0xe4c49e);
 const iron=metal(0x383434),linen=cloth(0xffecc8);
 sheafEntrance(g,D,p.w);
 shaped(g,plane,sheafLinen(),.068,2.301,-D+1.123,.826,1.021,1,false);
 box(g,oak,.068,2.832,-D+1.12,1.09,.062,.059);
 shaped(bar,plane,sheafLinen(),0,-.56,.425,.531,.677,1,false);
 // A ladle and pot stay on the iron crane while guests eat.
 box(g,iron,.822,1.256,-D+1.299,.069,1.09,.069);
 box(g,iron,.461,1.694,-D+1.299,.786,.061,.061);
 const pot=group(g,.089,.735,-D+1.299);
 form(pot,iron,[[0,.184,.183],[.144,.318,.316],[.347,.253,.251],[.372,.274,.272]],10);
 rod(pot,0xd18c35,0,.373,0,.244,.011,.244,11);
 hoop(pot,iron,0,.367,0,.299,.023);
 box(pot,iron,0,.78,0,.028,.362,.024);
 beam(pot,oak,[.112,.31,.05],[.382,.712,-.057],.043,.043,5);
 box(supper,dye,0,.006,0,.559,.01,4.24);
 for(const s of [-1,1]){
  box(supper,linen,s*.241,.014,0,.021,.005,4.238);
  shaped(supper,plane,sheafLinen(),0,-.316,s*2.119,.557,.659,1,false).rotation.y=s<0?PI:0;
 }
 const hooks=group(g,p.w/2-2.035,1.61,1.254,-PI/2);
 box(hooks,oak,0,.258,0,1.397,.141,.064);
 for(const x of [-.483,-.103,.433]){
  box(hooks,iron,x,.247,.111,.038,.057,.246);
  if(x>0)continue;
  const cloak=group(hooks,x,.239,.132);
  surface(cloak,x<-.2?cloth(0x833f29):cloth(0x455872),10,3,(u,v)=>[(u-.5)*(.115+v*.44),-v*(1.124+x*.29),.031*sin(TAU*3*u)]);
 }
}
// Local x on the open side runs from foot to pillow. Leave the centre
// clear at shoulder height for the turn out of bed into the aisle.
function lowlandBedding(cot,p,oak,post,iron){
 const {kind,name}=p,smith=kind==='workshop',mill=kind==='windmill';
 const barley=name==='Barley End',mag=name==='Honeysuckle Farm';
 const wool=cloth(({shop:0x9d473b,workshop:0x30475a,warehouse:0x415748,
  barn:0xb78036,stable:0x793f35,inn:0x285e51,temple:0x375469,
  windmill:0x9c6d52})[kind]||(mag?0x71375f:barley?0x3a6e64:0x916233));
 const flax=cloth(0xe5ca9e),madder=cloth(0xb24e32),sides=[-1,1];
 const side=group(cot,.544,0,0,PI/2);
 box(cot,wool,0,.481,.393,1.114,.061,1.406);
 const drop=barley||mag||kind==='barn'?.324:kind==='temple'?.207:.141;
 surface(side,wool,15,3,(u,v)=>[
  -1.085+u*1.382,.513-v*(drop+.028*sin(14*u)),.014+v*(.017+.024*sin(26*u))]);
 // Only cloth and repairs lie under the sleeper's feet.
 if(mag||barley||kind==='barn'){
  for(let i=0;i<5;i++){
   const patch=mag?cloth(i%2?0xbb7396:0xd9a880):i%2?madder:flax;
   box(cot,patch,.217*(i-2),.516,.871,.21,.01,.253);
   if(i!==4)continue;
   box(side,patch,-.856,.367,.077,.238,.186,.014);
   for(let j=0;j<4;j++)box(side,flax,-.939+.056*j,.446,.088,.014,.042,.012).rotation.z=.51;
  }
 }else{
  const width=smith?.045:kind==='temple'?.172:.091;
  for(const z of [.679,.959])box(cot,flax,0,.516,z,1.125,.009,width);
  if(kind==='inn')shaped(cot,plane,sheafLinen(),0,.523,.675,.432,.556,1,false).rotation.x=-PI/2;
 }
 if(kind==='inn')return;
 const rail=(h,end=h)=>{
  for(const s of sides){
   const y=s===1?h:end;
   for(const k of sides)box(cot,post,k*.527,y/2,-s*1.066,.084,y,.086);
   box(cot,oak,0,y,-s*1.066,1.144,.079,.094);
  }
  box(side,oak,0,h,-.017,2.218,.083,.086).rotation.z=atan2(h-end,2.132);
 };
 function curtain(a,start,width,height,length,colour){
  const point=(u,v)=>[start+u*width+.067*sin(PI*v),height-v*length,.035*sin(4*TAU*u)+.009];
  surface(a,colour,16,5,point);
  surface(a,flax,16,1,(u,v)=>{
   const [x,y,z]=point(u,.861+v*.035);
   return [x,y,z+.013];
  });
 }
 function partition(height,cap){
  rail(height);
  if(cap)box(cot,post,0,height+.069,0,1.157,.079,2.23);
  if(smith||kind==='stable'){
   for(let j=-2;j<=2;j++)box(cot,j%2?oak:post,j*.193,(height+.382)/2,-1.074,.187,height-.382,.067);
  }else curtain(group(cot,0,0,-1.061,PI),-.51,.953,height,height-.376,wool);
 }
 if(mill||kind==='shop'||smith){
  // Dust boards over the miller's pillow. The baker can wash her
  // flour screen, the smith uses a riveted wooden spark guard.
  const h=mill?1.713:smith?1.964:2.044;
  partition(h,mill);
  if(smith){
   for(let j=0;j<4;j++)box(side,oak,.446+.171*j,1.219,-.007,.162,1.394,.071);
   for(const y of [.657,1.756]){
    box(side,iron,.709,y,.037,.714,.099,.042);
    for(const x of [.439,.953])box(side,0x92745c,x,y,.067,.057,.057,.027);
   }
  }else{
   curtain(side,mill?.177:.381,mill?.859:.614,h,h-.457,mill?flax:wool);
   curtain(side,-1.044,mill?.288:.488,h,h-.463,mill?wool:flax);
  }
 }else if(mag||kind==='temple'){
  const h=mag?1.986:2.176;
  partition(h,false);
  curtain(side,.327,.669,h,h-.281,wool);
  curtain(side,-1.031,mag?.379:.278,h,h-.314,wool);
  if(mag)for(let i=-3;i<=3;i++)
   box(side,i%2?flax:cloth(0xb57991),i*.28,h-.086,.043,.188,.188,.031).rotation.z=PI/4;
  else hoop(side,brass,.664,1.436,.064,.156,.019);
 }else if(kind==='stable'||kind==='barn'){
  partition(kind==='stable'?1.543:1.824,true);
  curtain(side,kind==='barn'?.192:.418,kind==='barn'?.796:.579,kind==='barn'?1.824:1.543,kind==='barn'?1.394:1.138,wool);
  // A pair of muddied boots hangs upside down by the heels.
  const height=kind==='stable'?1.543:1.824;
  for(const x of [-.859,-.577]){
   box(side,oak,x,height-.064,.042,.067,.131,.163);
   rod(side,0x64371f,x,height-.321,.112,.117,.365,.086,8);
   box(side,0x71412b,x,height-.132,.152,.176,.124,.324);
   box(side,0x3e2418,x,height-.055,.152,.197,.038,.339);
   rod(side,0x462e1c,x,height-.493,.112,.122,.073,.122,8);
  }
 }else{
  const h=barley?1.472:kind==='warehouse'?1.694:1.206;
  rail(h);
  for(let i=-2;i<=2;i++)box(cot,oak,.183*i,(h+.411)/2,-1.074,.138,h-.411,.061);
  if(barley||kind==='warehouse'){
   // The harness-maker's bag has two straps. The keeper keeps a
   // single broad brass clasp over the flap of her tally satchel.
   const satchel=group(side,-.674,h,.119);
   for(const s of sides)beam(satchel,0x713b29,[s*.159,-.314,0],[s*.049,.022,-.129],.047,.042,4);
   box(satchel,0x81462b,0,-.469,0,.48,.411,.169);
   box(satchel,0xa7643d,0,-.399,.083,.494,.249,.067);
   for(const x of barley?[-.147,.147]:[0]){
    box(satchel,post,x,-.524,.129,.072,.191,.033);
    box(satchel,brass,x,-.536,.151,.093,.069,.026);
   }
  }else{
   // Edda dries two samples by the window before sowing.
   for(const x of [-.876,-.579]){
    rod(side,0xe5b051,x,h-.217,.036,.108,.464,.036,7);
    box(side,post,x,h-.073,.047,.132,.066,.094);
   }
  }
 }
}
function sheafRoom(loft,bed,desk,post,trim,cover,halfWidth){
 // Curtains gather just above pillow height, leaving the bed side usable.
 for(const s of [-1,1]){
  const drape=group(bed,s*.971,2.138,-.144,s*PI/2);
  // Gather the aisle curtain at the head post, clear of the waking view.
  const fall=(u,v)=>{
   const draw=sin(PI*.87*v);
   const x=s>0?.816+(u-.5)*(.546-.247*draw):(u-.5)*(1.952-.98*draw)+.52*sin(v*PI*.768);
   return [x,-v*1.638,.074*sin(4*TAU*u)+.021*v];
  };
  surface(drape,cover,22,6,fall);
  for(const j of [.519,.923])surface(drape,trim,22,1,(u,v)=>{
   const q=fall(u,j+.046*v);q[2]+=.012;return q
  });
  const valance=group(bed,s*.97,2.129,0,s*PI/2);
  surface(valance,cover,24,1,(u,v)=>[(u-.5)*2.534,-v*(.154+.063*cos(8*PI*u)),.063]);
 }
 shaped(bed,plane,sheafLinen(),0,.817,.411,.633,.779,1,false).rotation.x=-PI/2;
 const hanging=group(loft,.349-halfWidth,1.63,.011,PI/2);
 box(hanging,post,0,1.19,0,2.69,.079,.081);
 surface(hanging,sheafLinen(),14,4,(u,v)=>[(u-.5)*2.114,1.148-v*2.362,.045*sin(u*TAU*4)]);
 // An ochre line on the travel map forks at the ford.
 for(const [a,b] of [[[-.393,.018],[-.182,.035]],[[-.182,.035],[.015,-.149]],[[-.182,.035],[-.069,.131]]])
  beam(desk,0x84472d,[a[0],1.052,a[1]],[b[0],1.052,b[1]],.009,.009,4);
 rod(desk,metal(0x584447),-.661,1.114,.176,.093,.174,.059,9);
 beam(desk,ivory,[-.662,1.165,.176],[-.531,1.581,.23],.013,.018,5);
 ball(desk,cloth(0xf5ebca),-.561,1.497,.23,.056,.179,.019,rough).rotation.z=-.341;
 const rest=group(loft,2.161,1.593,3.765,PI);
 box(rest,post,0,.181,0,1.663,.121,.147);
 for(const [j,color] of [0x6f4935,0xb18450,0x34716c].entries()){
  const x=(j-1)*.477;
  box(rest,brass,x,.181,.125,.043,.039,.216);
  if(!j)continue;
  const satchel=group(rest,x,-.407,.177,.109*j);
  hoop(satchel,0x845431,0,.301,0,.119,.021,2.625);
  box(satchel,cloth(color),0,-.131,0,.396,.351,.149);
  box(satchel,cloth(color),0,-.077,.084,.418,.213,.043);
  box(satchel,brass,0,-.149,.122,.069,.083,.026);
 }
}

// A cart can turn below the granary head. A miller uses the smaller hoist
// on the service side, away from the face swept by the sails. Neither
// beam, hook nor pulley reaches down into the playable headroom.
function lowlandJoinery(g,p,near){
 const {w,d,h,kind,name}=p,W=w/2,D=d/2;
 const {ridge}=frontageProfile(p);
 const stone=weatheredMaterial('stone',0xd1bb9d),ash=weatheredMaterial('granite',0xb7aa96);
 const oak=weatheredMaterial('timber',0xd6ac8b),rail=metal(0x413537);
 const slate=weatheredMaterial('slate',0xd3cccc),pine=weatheredMaterial('timber',0xfad5a6);
 const shakes=[0xe9c48e,'shakes'],tile=[0xdeb498,'pantile'];
 const sides=[-1,1],front=group(g,0,0,D),back=group(g,0,0,-D,PI);
 const tie=(a,m,b,c,d=.165)=>beam(a,m,b,c,d,d,4);
 function dryingRail(parent,x,width){
  const rail=group(parent,x,0,0);
  box(rail,shakes,0,2.821,.353,width+.455,.127,.957).rotation.x=.373;
  for(const s of sides){
   const u=s*(width/2-.121);
   tie(rail,oak,[u,1.952,.061],[u,2.619,.732],.111);
   box(rail,pine,u,2.536,.281,.107,.116,.628);
  }
  box(rail,oak,0,2.453,.411,width,.092,.091);
  return rail;
 }
 function lift(a,y,reach){
  box(a,oak,0,y,reach*.39,.283,.264,reach*1.36);
  tie(a,oak,[0,y-1.153,-.141],[0,y-.111,reach*.734],.187);
  box(a,rail,0,y,reach,.297,.272,.144);
  if(!near)return;
  rod(a,oak,0,y-.184,reach,.208,.169,.208,11).rotation.z=PI/2;
  for(const s of sides)box(a,rail,.118*s,y-.126,reach,.062,.491,.198);
  for(const s of sides)rod(a,0xc0a074,0,y-.671,reach+.154*s,.023,1.121,.023,6);
  rod(a,oak,0,y-1.18,reach,.158,.134,.158,11).rotation.z=PI/2;
  cable(a,rail,[[0,y-1.276,reach],[0,y-1.531,reach],[-.147,y-1.53,reach],[-.147,y-1.405,reach]],.034);
 }
 function hood(a,b,y,r,length,m){
  const half=b/2;
  for(const s of sides){
   const z=length/2-.117;
   box(a,m,s*half/2,y+r/2,z,hypot(half,r),.157,length+.234).rotation.z=-s*atan2(r,half);
   if(!near)continue;
   tie(a,oak,[s*half,y-.063,length],[0,y+r-.062,length],.179);
   box(a,oak,s*(half-.19),y-.031,z,.176,.162,length+.25);
   tie(a,oak,[s*(half-.27),y-.792,.022],[s*(half-.27),y-.035,length-.058],.129);
  }
  box(a,oak,0,y+r+.029,length/2-.16,.193,.165,length+.412);
 }
 if(kind==='inn')return;
 if(kind==='shop'){
  // Arcaded pass counter under its own clay canopy.
  const ledge=group(front,.979,0,0);
  box(ledge,tile,0,3.092,.682,6.615,.179,1.671).rotation.x=.342;
  box(ledge,oak,0,2.789,1.455,6.713,.162,.148);
  for(const s of sides)tie(ledge,oak,[s*3.108,2.044,0],[s*3.108,2.763,1.426]);
  if(!near)return;
  box(front,pine,2.743,1.184,.225,2.391,.099,.694);
  // Salt green shutters on the cool side, split-red boards under the
  // counter lip on the hot side. A repaired piece breaks the old paint.
  for(const s of sides){
   const x=-2.861+s*.848;
   box(front,0x4c7464,x,1.884,.067,.491,1.07,.091);
   for(const y of [1.525,2.251])box(front,oak,x,y,.134,.512,.077,.064);
  }
  for(let i=-5;i<=5;i++)
   box(front,i===-3?pine:i%2?0x974129:0xac5534,2.743+i*.203,.778,.078,.199,.694,.099);
  box(front,oak,2.743,.449,.126,2.372,.123,.163);
  for(let j=0;j<7;j++){
   const u=-1.945+j*.979;
   box(ledge,j===2?pine:oak,u,2.871,.689,.104,.126,1.664).rotation.x=.342;
  }
  for(const s of sides)tie(front,oak,[2.743+s*.884,.565,.016],[2.743+s*.884,1.145,.505],.114);
  for(let i=0;i<4;i++)box(ledge,i===1?oak:pine,.099+i*.846,2.98,.693,.127,.144,1.559).rotation.x=.342;
  // The fireback steps out of the brickwork. Small split sticks can
  // finish drying on the shelf above the clean-out door.
  box(back,ash,-.057,1.376,.123,2.453,2.832,.499);
  box(back,tile,-.057,2.797,.266,2.69,.176,.796).rotation.x=.399;
  box(back,rail,-.057,.678,.387,.989,.663,.07);
  for(const s of sides)box(back,oak,-.057+s*.575,.678,.405,.139,.794,.171);
  box(back,stone,-.057,1.139,.389,1.587,.148,.443);
  for(let i=0;i<7;i++)box(back,i%2?pine:oak,-.508+i*.15,1.291,.482,.129,.15,.207).rotation.z=.113*sin(i);
  const rack=dryingRail(group(g,-W,0,0,-PI/2),1.455,2.049);
  for(const s of sides){
   const x=.367*s;
   box(rack,pine,x,1.937,.343,.066,1.323,.058);
   box(rack,oak,x,1.131,.346,.444,.552,.067);
   box(rack,rail,x,2.399,.394,.11,.053,.182);
  }
  return;
 }
 if(kind==='warehouse'){
  hood(front,4.089,h-.057,1.688,1.956,shakes);
  lift(front,h+.357,1.619);
  if(!near)return;
  for(const a of [front,back]){
   for(const s of sides){
    const u=s*2.365;
    box(a,oak,u,2.886,.082,.256,5.067,.307);
    box(a,oak,s*3.818,.923,.086,4.122,.226,.237);
    tie(a,pine,[u,.94,.096],[s*3.872,2.663,.092]);
    for(const k of [2.365,5.496]){
     box(a,ash,s*k,.362,.09,.476,.94,.57);
     box(a,stone,s*k,.781,.069,.783,.185,.856);
    }
   }
   box(a,oak,0,h-.379,.123,w+.22,.212,.231);
  }
  return;
 }
 if(kind==='windmill'){
  // The actual working side faces away from the sails. A half-stage rests
  // on paired struts with square feet let into the masonry.
  const stage=group(g,W,0,0,PI/2);
  box(stage,pine,0,3.633,.131,4.861,.201,1.911);
  for(const s of sides)tie(stage,oak,[2.088*s,2.367,0],[s*2.088,3.546,.943]);
  lift(group(stage,0,0,-.619),6.239,1.798);
  if(!near)return;
  for(const y of [4.036,4.716])box(stage,oak,0,y,.991,4.983,.116,.116);
  for(let j=-2;j<=2;j++)box(stage,pine,j*1.173,4.218,.99,.1,1.133,.118);
  for(const s of sides)box(stage,oak,s*2.365,4.716,.222,.106,.114,1.632);
  for(const i of [0,2,4,6]){
   const f=group(g,0,0,0,PI*i/4);
   const shutter=group(f,0,6.118,3.128);
   shutter.rotation.x=-.181;
   box(shutter,oak,0,0,0,1.242,1.676,.113);
   for(const s of sides)box(shutter,pine,0,s*.591,.067,1.319,.148,.144);
   tie(shutter,pine,[-.513,-.549,.098],[.539,.553,.098],.106);
   box(shutter,rail,-.427,0,.096,.337,.089,.092);
  }
  return;
 }
 if(kind==='stable'){
  // A renewed cap stands clear of the old shingle ridge for ventilation.
  const b=group(g,0,ridge,0,PI/2);
  box(b,oak,0,.097,0,1.2,.73,7.77);
  for(const s of sides){
   box(b,shakes,s*.403,.589,0,.914,.126,8.118).rotation.z=-s*.456;
   if(!near)continue;
   box(b,0x362925,s*.606,.239,0,.066,.329,7.63);
   for(let j=-3;j<=3;j++)box(b,pine,s*.623,.162,j*1.222,.139,.631,.102);
  }
 }
 if(kind==='barn'){
  hood(front,5.84,3.27,1.831,1.772,shakes);
  if(near)for(const s of sides){
   const x=s*3.441;
   box(back,oak,x,1.961,.033,.246,3.826,.292);
   tie(back,pine,[x,.689,.107],[x+s*2.135,2.89,.083]);
   box(front,oak,x,1.884,.056,.258,3.844,.225);
   tie(front,oak,[x,.613,.061],[x+s*.846,1.576,.061]);
  }
 }
 if(kind==='temple'){
  hood(front,3.35,2.824,1.064,1.142,slate);
  if(near)for(const s of sides){
   const x=s*1.339;
   box(front,stone,x,1.481,.103,.268,2.873,.419);
   box(front,ash,x,.332,.099,.379,.57,.497);
   box(front,stone,x,2.647,.122,.494,.227,.557);
   for(const y of [1.124,2.133])box(front,ash,x,y,.169,.288,.137,.371);
  }
 }
 if(kind==='thatch'&&near){
  // Damage follows the eaves. Long replacement boards go under the wet
  // end at Kit's. Edda uses the high rail to keep the cut heads dry.
  if(name==='Barley End'){
   const patched=group(g,-W,0,0,-PI/2);
   for(let j=0;j<5;j++)box(patched,j%2?pine:oak,1.827+j*.234,1.507,.072,.228,1.919+.101*sin(j),.073);
   tie(patched,oak,[1.723,.74,.147],[2.761,2.153,.146],.139);
   const patch=group(front,-1.472,h+1.052,-.547);
   patch.rotation.x=.727;
   for(let i=0;i<5;i++)box(patch,i%2?shakes:oak,i*.216,0,0,.213,.063,1.479+.096*cos(i));
   box(patch,pine,.443,.063,-.331,1.198,.066,.101);
  }else if(name==='Thistle Farm'){
   const frame=dryingRail(back,2.25,3.138);
   for(let j=0;j<5;j++){
    const f=group(frame,(j-2)*.538,2.434,.412);
    f.rotation.z=.203*sin(j*1.71);
    rod(f,0xecc563,0,-.511,0,.189,.804+.094*cos(j),.059,7);
    rod(f,oak,0,-.208,0,.103,.079,.103,7);
    for(let i=0;i<8;i++){
     const x=.178*cos(i*2.35),z=.196*sin(i*2.35);
     beam(f,0xaf9544,[0,-.18,0],[x,-.89,z],.022,.013,4);
     ball(f,i%2?0xa9a139:0xe9ae37,x,-.912+.127*sin(i*j),z,.065,.185,.069,rough).rotation.z=x*2;
    }
   }
  }else{
   const dairy=group(g,W,0,0,PI/2);
   box(dairy,shakes,0,2.757,.419,4.11,.142,1.087).rotation.x=.287;
   for(const s of sides)tie(dairy,oak,[s*1.872,1.919,.038],[s*1.872,2.48,.813],.145);
   box(dairy,oak,0,1.09,.102,4.073,.129,.412);
   const rail=dryingRail(back,2.167,3.058);
   for(let i=0;i<3;i++){
    const rag=group(rail,(i-1)*.858,2.492,.436);
    surface(rag,cloth([0xe5cc97,0x85407a,0xe39db4][i]),12,4,(u,v)=>[
     (u-.5)*(.719+.082*v),-v*(1.304-.178*i+.042*sin(6*u+i)),.053*sin(TAU*3*u)+.021]);
    for(const s of sides)box(rag,pine,s*.271,-.012,.027,.049,.142,.133);
   }
  }
 }
}

// An arched brick mouth, insulated dome, loading shelf and ash pit. The
// register sits at the mouth, leaving the back of the oven clear of flame.
function bakeOven(r,obstacle){
 const {g,p}=r,D=p.d/2,{stack:[x,,z]}=frontageProfile(p);
 const a=group(g,x,0,z),brick=weatheredMaterial('stone',0xee9066);
 const mortar=weatheredMaterial('plaster',0xd8bc92),iron=metal(0x403538);
 const hot=new T.MeshBasicMaterial({color:0xff9a22});
 obstacle(x,z+.234,2.127,1.467,p.h);
 box(a,brick,0,.443,.116,2.083,.886,1.221);
 box(a,mortar,0,.908,.208,2.201,.124,1.492);
 box(a,0x38211b,0,.484,.743,1.421,.557,.045);
 for(let j=0;j<7;j++){
  const pile=group(a,(j%4-1.42)*.33,.327+floor(j/4)*.243,.708);
  rod(pile,0x543223,0,0,0,.124,.326,.124,7).rotation.x=PI/2;
  rod(pile,0xb87e43,0,0,.167,.093,.017,.093,7).rotation.x=PI/2;
 }
 box(a,mortar,0,1.477,.123,1.966,1.044,1.189);
 ball(a,mortar,0,1.951,.117,1.043,.731,.637);
 box(a,brick,0,(p.h+2.06)/2,0,.753,p.h-2.096,.693);
 const mouth=group(a,0,1.144,.726);
 rod(mouth,0x27110d,0,0,0,.529,.035,.529,18).rotation.x=PI/2;
 box(mouth,0x27110d,0,-.077,.019,1.05,.191,.064);
 for(let j=0;j<11;j++){
  const t=(j-5)*PI/10;
  box(mouth,j%3?brick:0xb96841,.606*sin(t),.606*cos(t),.048,.171,.189,.172).rotation.z=-t;
 }
 for(const s of [-1,1]){
  box(mouth,brick,s*.603,-.134,.043,.19,.152,.181);
  box(mouth,iron,s*.882,.13,.076,.087,.516,.149);
 }
 for(let j=-2;j<=2;j++)rod(mouth,hot,j*.157,-.063,.052,.11,.278+.092*cos(j),.011,7);
 glow(mouth,0,.023,.094,0xff9833,1.76,.78);
 registerHearth(mouth,0,0,.131);
 lampSpill(mouth,4.87,4,V(0,.214,.307),0xff8a36);
}
function lowlandShavings(g,x,z,n,r,tint,angle=0){
 const rng=worldRandom('spilled chaff',round((x+z)*14));
 const a=group(g,x,0,z,angle);
 for(let i=0;i<n;i++){
  const phi=rng(0,TAU),v=rng(.08,1.01)*r;
  box(a,tint,v*sin(phi),.011,.421*v*cos(phi),rng(.043,.16),.017,rng(.015,.031)).rotation.y=rng(0,PI);
 }
}
function fruitBowl(g,x,z,bruised=false){
 const a=group(g,x,0,z),fruit=bruised?[0xaa612b,0xc17a2e,0x839239]:[0xbc3021,0xd99025,0xa0ae42];
 rod(a,0x884a28,0,.091,0,.187,.167,.294,11);
 for(let i=0;i<7;i++){
  const t=i*1.047;
  ball(a,fruit[i%3],i<6?.174*sin(t):0,i<6?.196:.246,i<6?.174*cos(t):0,.097,.097,.097,rough);
 }
}
function bakingTable(counter){
 const ash=cloth(0xe4c38f),wood=weatheredMaterial('timber',0xffe6a8);
 const f=group(counter);
 for(let i=0;i<31;i++){
  const r=i/59;
  ball(f,0xf6e0bf,.79*r*sin(i*1.32),.004,r*cos(i*1.32),.078,.007,.063,rough);
 }
 ball(f,ash,-.116,.107,.008,.307,.163,.227,rough);
 const pin=group(f,.113,.089,-.441,-.381);
 rod(pin,wood,0,0,0,.081,.592,.082,8).rotation.z=PI/2;
 rod(pin,wood,0,0,0,.027,.852,.026,7).rotation.z=PI/2;
 fruitBowl(f,.112,-.948,true);
 lowlandShavings(f,.184,.539,18,.413,0xf4dfa7);
}
function farmhouse(r,kit){
 const {g,p}=r,{name,w,d}=p,W=w/2,D=d/2;
 const {table,obstacle,fire,rug,ware,sill,oak,post,pine,iron}=kit;
 const cream=cloth(0xfaf0d1),straw=0xe6b04c,sides=[-1,1];
 const work=(x,z,b,l,along=.19)=>{
  // Keep the near edge a forearm from the work point.
  r.station(x-b/2-.671,along,PI/2,'farm');
  return table(x,z,b,l);
 };
 const wash=(a,x,z)=>{
  rod(a,oak,x,.135,z,.224,.266,.291,9);
  rod(a,0x5493a8,x,.261,z,.25,.013,.25,9);
  for(const y of [.054,.172])rod(a,iron,x,y,z,.232+y*.251,.022,.232+y*.251,9);
 };
 fire(frontageProfile(p).stack[0]);
 if(name==='Thistle Farm'){
  const counter=work(W-1.2,.131,1.132,2.941);
  for(const z of [-.833,.79]){
   const bin=group(counter,.037,0,z);
   box(bin,oak,0,.083,0,.794,.161,.672);
   box(bin,0x674526,0,.166,0,.734,.017,.612);
   for(let j=0;j<13;j++)ball(bin,j%2?straw:0xffdd85,.314*sin(j),.187,.262*cos(j*2.39),.057,.033,.031,rough);
  }
  for(const s of sides)box(counter,pine,.046,.039,s*.191,.76,.074,.05);
  for(let i=0;i<9;i++)ball(counter,straw,.141-.039*i,.043,.098*sin(i*1.52),.073,.028,.022,rough);
  const rack=table(-W+1.791,.317,2.113,.793,.624);
  for(const s of sides)box(rack,post,s*.93,.868,-.129,.085,1.873,.131);
  for(const h of [.153,.841,1.686])box(rack,oak,0,h,-.146,2.056,.086,.211);
  for(let j=0;j<10;j++){
   const h=1.13+.39*sin(j*.91);
   const sh=group(rack,(j-4.5)*.177,.043,.058);
   beam(sh,j%2?straw:0xc5873a,[0,0,0],[.038*sin(j),h,0],.024,.016,5);
   ball(sh,j%2?straw:0xf5c076,.038*sin(j),h,0,.054,.226,.059,rough).rotation.z=.116*sin(j);
   box(sh,cream,0,.849,0,.137,.109,.063);
  }
  // Sorting trays line up with the seed bed outside.
  const gate=group(rack,0,0,.301);
  box(gate,pine,0,.147,0,1.876,.244,.191);
  for(let i=0;i<7;i++)box(gate,post,(i-3)*.249,.243,0,.029,.127,.211);
  lowlandShavings(g,-2.337,.889,18,.891,straw,.268);
  const stool=table(-2.202,1.254,.586,.49,.453);
  ware(stool,0,.01,0);
  rug(-1.07,1.827,1.167,1.711);
 }else if(name==='Honeysuckle Farm'){
  // Mag's cutting table is separate from the cooler cheese rack beside
  // the louvred wall. A trough catches the run-off from the open sill.
  const counter=work(2.169,.211,1.258,2.44);
  box(counter,cloth(0x874577),-.049,.021,.077,.926,.041,1.586);
  box(counter,cloth(0xae6591),-.219,.058,.118,.414,.033,.447);
  for(let i=0;i<7;i++)box(counter,cream,-.428+i*.061,.079,.336,.034,.013,.011);
  for(const j of [0,1,2]){
   const thread=group(counter,.41,0,j*.252-.933);
   rod(thread,oak,0,.127,0,.091,.249,.091,8);
   rod(thread,j===2?cloth(0x85407a):cream,0,.124,0,.113,.189,.113,9);
  }
  // The sewn end comes off the table towards the visitor. The bolt
  // feeds over two pins at the far end, clear of Mag's cutting hand.
  const roll=group(counter,0,0,-1.092);
  for(const s of sides)box(roll,oak,s*.553,.229,0,.086,.549,.135);
  rod(roll,post,0,.409,0,.041,1.243,.041,9).rotation.z=PI/2;
  const silk=cloth(0x874577),rose=cloth(0xea9984),golden=cloth(0xeabc70);
  rod(roll,silk,-.045,.409,0,.199,.923,.199,14).rotation.z=PI/2;
  for(const s of sides)rod(roll,rose,s*.39-.045,.409,0,.202,.037,.202,14).rotation.z=PI/2;
  surface(roll,silk,8,2,(u,v)=>[u*.926-.512,.505-.477*v,.168+.239*v]);
  const hem=(u,v)=>[u*.926-.512,.038-.767*v,1.249+.033*sin(17*u)*v];
  box(counter,silk,-.049,.021,1.058,.926,.041,.396);
  surface(counter,silk,24,5,hem);
  for(const start of [.08,.692,.813])surface(counter,start===.692?rose:golden,24,1,(u,v)=>{
   const [x,y,z]=hem(u,start+v*.046);return [x,y,z+.004];
  });
  for(let j=0;j<7;j++){
   const [x,y,z]=hem(.082+j*.139,.414);
   box(counter,rose,x,y,z+.015,.101,.101,.024).rotation.z=.785;
   box(counter,golden,x,y,z+.029,.051,.051,.015).rotation.z=.785;
  }
  const rack=group(g,W-.716,0,-.912,PI/2);
  obstacle(W-.716,-.912,.728,3.98,2.336);
  for(const s of sides)box(rack,oak,s*1.823,1.209,0,.112,2.419,.458);
  for(const j of [0,1,2]){
   const ledge=group(rack,0,.513+j*.537,0);
   box(ledge,pine,0,0,0,3.716,.121,.614);
   for(let i=0;i<5;i++){
    if(i===1&&j===1||i===4&&j===2||i===2&&j===2)continue;
    const c=j===2?0xe0b05a:0xffdf8d;
    rod(ledge,c,.675*(i-2),.201,0,.258,.261,.254,12);
    rod(ledge,0xb27534,.675*(i-2),.297,0,.259,.034,.259,12);
   }
  }
  // A knotted straining cloth drips into a bowl by the hatch.
  // Leave the entire aisle below and both halves of the vent clear.
  box(rack,oak,0,2.369,0,3.737,.121,.137);
  const drain=group(rack,0,1.648,0);
  rod(drain,0x46716a,0,.072,0,.128,.144,.251,11);
  rod(drain,0xffe6ae,0,.133,0,.219,.009,.221,11);
  beam(drain,cream,[0,.48,0],[0,.792,0],.017);
  form(drain,cream,[[.181,.028,.027],[.249,.134,.138],[.342,.157,.148],[.473,.065,.058],[.516,.03,.033],[.591,.063,.071]],13);
  rod(drain,0xa45641,0,.511,0,.047,.039,.045,10);
  const basin=table(3.836,-D+.981,1.321,1.161);
  wash(basin,-.262,.166);ware(basin,.361,.237,0);
  for(let j=0;j<3;j++)box(basin,cream,.158,.038+j*.067,-.248,.872,.063,.389);
  box(sill,oak,0,-.496,.034,1.477,.217,.527);
  box(sill,0xf9ead0,0,-.376,.051,1.372,.036,.398);
  for(const s of sides)box(sill,post,s*.621,-.782,.011,.11,.671,.224);
  const patch=group(g,-1.438,1.762,-D+.348);
  box(patch,oak,0,.626,.029,.529,.047,.096);
  surface(patch,cloth(0x874577),8,2,(u,v)=>[(u-.5)*(.383+.214*v),.62-v*1.295,.044*sin(TAU*2*u)+.076]);
  box(patch,cloth(0xd17eb6),0,-.206,.159,.32,.271,.023);
  // Loose strips are worked into one low oval mat by the cloth frame.
  for(let i=0;i<8;i++){
   const mat=rod(g,[silk,rose,silk,golden,0xa96c53,0xab724f,0xa96c53,0x985e43][i],-1.397,.011+.002*i,.587,.74-.089*i,.018,.74-.089*i,24,false);
   mat.scale.z=1.569;
  }
 }else{
  const tableTop=work(W-1.087,-.093,1.019,2.642);
  // A working end for Kit's harness, and a separate fruit and meal bench.
  const leather=0x77411e;
  // A pale skiving hide separates old harness from the dark worktop.
  box(tableTop,0xe8c993,0,.004,.013,.864,.009,2.185);
  const awl=group(tableTop,-.311,.049,-.688,.143);
  rod(awl,iron,0,0,.147,.027,.311,.006,6).rotation.x=PI/2;
  rod(awl,0x964222,0,0,-.094,.056,.214,.042,8).rotation.x=PI/2;
  rod(awl,brass,0,0,.022,.054,.037,.053,9).rotation.x=PI/2;
  for(let j=0;j<3;j++)hoop(tableTop,0xe49d26,.291,.033+.028*j,-.891,.126,.017).rotation.x=PI/2;
  cable(tableTop,0xb47627,[[.217,.04,-.812],[.296,.027,-.652],[.291,.029,-.374],[.319,.027,-.24]],.012);
  for(let i=0;i<2;i++){
   box(tableTop,leather,-.129+.196*i,.031,0,.143,.056,1.891);
   for(let j=0;j<8;j++)box(tableTop,0x312118,-.129+.196*i,.061,-.842+j*.119,.036,.014,.042);
  }
  for(const s of sides)box(tableTop,brass,-.029,.083,.421+.129*s,.443,.066,.059);
  box(tableTop,brass,.16,.083,.42,.048,.061,.282);
  const hook=group(g,2.386,1.635,-D+.371);
  box(hook,post,0,.337,0,1.86,.137,.112);
  for(const s of sides){
   box(hook,iron,s*.524,.326,.163,.052,.063,.383);
   hoop(hook,leather,s*.524,-.253,.183,.334,.059,1.739);
   box(hook,brass,s*.211,-.348,.183,.133,.154,.147);
  }
  const apples=table(-W+1.687,D-.964,2.139,1.021);
  fruitBowl(apples,-.589,.116);fruitBowl(apples,.132,-.069,true);
  box(apples,oak,.732,.054,.004,.377,.094,.743);
  ball(apples,0xc63b1e,.722,.168,.006,.106,.106,.11,rough);
  for(let j=0;j<4;j++)box(apples,0xe2be81,.641,.12,.166+j*.039,.109,.046,.039);
  box(apples,iron,.793,.125,-.217,.041,.046,.209);
  const dry=group(g,-W+.336,1.964,1.762,PI/2);
  for(let j=0;j<2;j++){
   const cord=group(dry,0,.356*j,0);
   for(const s of sides){
    box(cord,oak,s*.908,.073,-.037,.124,.229,.147);
    box(cord,iron,s*.908,.061,.123,.051,.056,.253);
   }
   const sag=x=>.061-.126*(1-x*x/.824);
   cable(cord,cream,[-.908,-.612,0,.612,.908].map(x=>[x,sag(x),.192]),.012);
   for(let i=0;i<14;i++){
    const x=.12*(i-6.5);
    rod(cord,i%2?0xf9d693:0xffb565,x,sag(x),.192,.097,.032,.093,9).rotation.z=1.437+.284*sin(i+j);
   }
  }
  rug(.109,1.508,1.146,1.628);
 }
}

// The candle stand keeps the morning vigil at the entrance and leaves
// the central aisle clear of Alwin's path to the sleeping quarters.
function travellerChapel(r){
 const {g,p}=r,D=p.d/2;
 const oak=weatheredMaterial('timber',0xe8c39a),dye=cloth(0x39716d),wax=0xffe6be;
 const offerings=group(g,-2.738,0,D-.834,PI);
 box(offerings,oak,0,.496,0,.963,.992,.678);
 box(offerings,metal(0x796259),0,1.015,0,1.064,.079,.752);
 for(let i=0;i<8;i++){
  const x=(i%4-1.5)*.212,z=i%3*.121-.146;
  const h=.116+.207*(.5+.5*cos(i*2.344));
  rod(offerings,wax,x,1.054+h/2,z,.046,h,.051,7);
  rod(offerings,wax,x,1.062,z,.094,.013,.067,7);
  if(i===2||i===4||i===7)rod(offerings,lampGlass(0xffcc88),x,1.116+h,z,.037,.119,.003,6);
 }
 glow(offerings,0,1.407,.121,0xffac55,1.4,.527);
 solid(offerings,0,0,1.03,.718,1.064,false);
 for(const s of [-1,1]){
  const rail=group(g,0,0,-D+.468);
  beam(rail,oak,[s*1.198,.927,0],[s*1.198,3.994,0],.099,.099,4);
  // Light through a narrow panel of coloured glass.
  for(let i=0;i<4;i++){
   const a=group(g,s*2.08,1.741+.534*i,-D+.181);
   box(a,i%2?dye:cloth(0xe4c56f),0,0,0,.177,.177,.024).rotation.z=PI/4;
  }
 }
}
function grainHall(r,{table,obstacle,oak,post,pine,iron,stone}){
 const {g,p}=r,{w,d,kind}=p,D=d/2,W=w/2;
 const straw=0xebbb61,cream=0xffdf9a,sides=[-1,1];
 if(kind==='windmill'){
  // Discharge spout, catching bin, flour tracked towards the sling.
  const spout=group(g,2.127,0,.272);
  box(spout,oak,0,.737,.04,.497,.412,.402);
  for(const s of sides)box(spout,pine,s*.212,.686,.251,.054,.21,.576).rotation.x=.52;
  box(spout,oak,0,.593,.23,.413,.041,.567).rotation.x=.52;
  box(spout,post,0,.237,.536,.854,.451,.729);
  box(spout,cream,0,.473,.536,.787,.021,.661);
  obstacle(2.127,.792,.868,.743);
  lowlandShavings(g,1.93,1.364,32,.717,cream,.631);
  const ledge=table(-2.482,-2.951,1.51,.493,1.101);
  const measure=group(ledge,0,0,.011);
  rod(measure,oak,0,.131,0,.201,.253,.227,9);
  rod(measure,cream,0,.263,0,.191,.018,.193,9);
  box(measure,pine,.317,.191,0,.368,.087,.085);
  // The spare runner is dressed by hand. The radial cuts pick out the
  // same pattern seen on the turning upper stone.
  const wheel=group(g,1.652,.957,-D+.473);
  rod(wheel,weatheredMaterial('granite',0xbaa98c),0,0,0,.918,.217,.917,22).rotation.x=PI/2;
  box(wheel,post,0,-.939,0,1.682,.048,.347);
  for(const s of sides){
   box(wheel,oak,s*.498,-.843,0,.218,.153,.326);
   box(wheel,pine,s*.386,-.843,0,.203,.086,.319).rotation.z=s*.418;
  }
  for(let i=0;i<11;i++){
   const a=group(wheel);
   a.rotation.z=i*TAU/11;
   box(a,0x605349,.071,.513,.112,.044,.687,.009).rotation.z=-.194;
   for(let j=1;j<=2;j++)
    box(a,0x807465,.078-.089*j,.531+.076*j,.111,.017,.644-.147*j,.008).rotation.z=-.194;
  }
  rod(wheel,0x363027,0,0,.112,.166,.021,.166,12).rotation.x=PI/2;
  obstacle(1.652,-D+.473,1.788,.359,1.85);
  return;
 }
 if(kind==='warehouse'){
  const chalk=0xf5ebca;
  const tally=group(g,-1.901,1.647,-D+.412);
  box(tally,post,0,0,0,1.754,1.182,.083);
  box(tally,0x283733,0,0,.042,1.614,1.017,.026);
  for(let i=0;i<6;i++)box(tally,chalk,-.671+i*.142,.233,.061,.031,.391,.019).rotation.z=i===4?-.834:.071;
  box(tally,chalk,0,-.021,.067,1.496,.026,.016);
  box(tally,chalk,.467,-.336,.067,.439,.018,.021);
  const rack=group(g,1.643,0,-D+.988);
  obstacle(1.643,-D+.988,2.521,1.417);
  for(let j=0;j<7;j++)box(rack,pine,(j-3)*.361,.193,0,.338,.193,1.582);
  for(const s of sides)box(rack,post,0,.064,s*.558,2.586,.129,.117);
  for(let j=0;j<6;j++){
   const a=group(rack,(j%3-1)*.774,.294,j<3?-.411:.411);
   rod(a,0x976438,0,0,0,.313,.006,.313,10);
   box(a,chalk,.301,.014,.101,.063,.016,.026);
  }
  lowlandShavings(g,.631,-1.553,18,.693,straw,.134);
  const records=group(g,-3.501,.847,-1.53,.2);
  box(records,0x6d3926,0,.031,0,.469,.061,.416);
  box(records,chalk,0,.061,0,.409,.022,.371);
  for(let j=0;j<6;j++)box(records,0x4c3a2a,-.012,.076,(j-2.5)*.046,.274+.038*sin(j),.011,.008);
  return;
 }
 if(kind==='barn'){
  // High open tie trusses replace the former low, flat boarded ceiling.
  const peak=p.h-greenSill+frontageProfile(p).ridge-p.h;
  for(const x of [-W+.501,-2.334,2.334,W-.501]){
   const h=p.h-greenSill-.219,top=abs(x)>3?peak-1.667:peak-.211;
   box(g,oak,x,h,0,.273,.266,d-.27);
   box(g,post,x,(h+top)/2,0,.252,top-h,.212);
   for(const s of sides){
    beam(g,oak,[x,h,s*(D-.16)],[x,top,0],.19,.175,4);
    beam(g,pine,[x,h,s*1.721],[x,h+(top-h)*.661,0],.156,.136,4);
   }
  }
  const rack=group(g,5.749,0,-1.273);
  obstacle(5.749,-1.273,1.245,4.03,1.56);
  for(let i=0;i<8;i++){
   const a=group(rack,.47*sin(i*2.411),.06,(i-3.5)*.467);
   const length=1.316+.462*sin(i*1.817);
   a.rotation.z=.146*sin(i*2.47);
   rod(a,i%2?cream:straw,0,length/2,0,.207,length,.142,7);
   rod(a,0x976537,0,length*.672,0,.194,.082,.194,8);
   for(let j=0;j<4;j++)beam(a,0xf6d387,[0,length*.946,0],[.174*sin(j*2.4),length+.314,.174*cos(j*2.4)],.032,.053,5);
  }
  lowlandShavings(g,1.171,.116,63,2.144,straw,.683);
  lowlandShavings(g,-2.937,-1.183,29,1.291,cream,.229);
  for(let j=0;j<7;j++)box(g,0x8e613b,j*.43-1.35,.007,.13,.019,.008,3.46-.257*cos(j)).rotation.y=.18;
  return;
 }
 // Cora has a rake for the fresh bedding, a short stool and clean churn.
 const stall=group(g,3.831,0,.037);
 for(const s of sides){
  const bedding=group(stall,0,0,s*.866);
  ball(bedding,[0xffd982,'reeds'],0,.097,0,1.128,.129,.671,rough);
  lowlandShavings(bedding,-1.139,-.161,24,.82,straw,.234);
 }
 const churn=group(g,2.557,0,.461);
 rod(churn,oak,0,.511,0,.34,.982,.259,10);
 for(const y of [.147,.801])rod(churn,iron,0,y,0,.363-.096*y,.054,.364-.096*y,10);
 rod(churn,pine,0,1.021,0,.293,.074,.293,9);
 rod(churn,oak,0,1.35,0,.04,.69,.04,7);
 box(churn,post,0,1.679,0,.313,.066,.094);
 const rake=group(g,-.633,0,-D+.544);
 rake.rotation.z=.188;
 box(rake,post,0,1.086,0,.069,2.172,.081);
 box(rake,oak,0,.105,0,.814,.136,.171);
 for(let j=-3;j<=3;j++)box(rake,oak,.11*j,.08,.173,.058,.068,.228);
 const stool=group(g,-1.698,0,-2.66);
 for(const s of sides)box(stool,oak,s*.162,.219,0,.116,.423,.361);
 box(stool,pine,0,.414,0,.547,.105,.404);
 obstacle(-1.698,-2.66,.541,.422);
 lowlandShavings(g,.675,-2.465,26,1.773,straw,.224);
}

// The local +Z axis points to the street. Preserve the entrance axis and
// give each bed a known approach on the side without a headboard. Paths
// from the hall double as walking checks for the invisible door reveals.
function householdRooms(r,{table,obstacle,oak,post,pine,iron,stone,ware,loaf,rug}){
 const {g,p,shell}=r,{name,kind}=p,W=p.w/2,D=p.d/2,H=shell.h-greenSill-.103;
 const lime=weatheredMaterial('plaster',0xffe6bf),white=cloth(0xf8e8c1);
 const paint=weatheredMaterial('timber',kind==='temple'?0x689196:kind==='shop'?0xc47149:0x789882);
 const grain=weatheredMaterial('timber',0xe8c196),straw=0xecc88a,navy=cloth(0x285264);
 const north=-D+.233,south=D-.233,west=-W+.233,east=W-.233,panels=[];
 // The actual wall, jambs and sight blocker come from one measured length.
 // Keep carved lintels above the highest indoor shoulder camera.
 function screen(x,z,u,v,material=lime,height=H){
  const length=hypot(u-x,v-z);
  const a=group(g,(x+u)/2,0,(z+v)/2,atan2(z-v,u-x));
  const b=solid(a,0,0,length,.206,height);
  Object.assign(b,{interiorWall:true,minFeet:shell.base-.1,maxFeet:shell.base+height});
  panels.push(b);
  box(a,material,0,height/2,0,length,height,.141);
  for(const s of [-1,1])box(a,post,s*(length/2-.063),height/2,0,.126,height,.208);
  for(const y of [.146,height-.099])box(a,post,0,y,0,length,.172,.181);
  return a;
 }
 function rail(x,z,u,v,h=3){
  const high=min(h,H-.086);
  beam(g,post,[x,high,z],[u,high,v],.147,.183,4);
 }
 function sleep(x,z,face,walk,via,watch=false){
  const a=group(g,x,0,z,face);
  r[watch?'watchBed':'sleep']={x,z,face,height:.47,walk,via};
  box(a,post,0,.218,0,1.103,.31,2.203);
  box(a,cloth(0xe7d1aa),0,.4,0,1.091,.131,2.143);
  if(watch){
   box(a,cloth(0x485d3a),0,.481,.393,1.114,.061,1.406);
   for(const s of [-1,1])box(a,post,s*.525,.813,-1.061,.102,1.626,.093);
   for(const y of [.634,.904,1.174,1.444])box(a,oak,0,y,-1.066,.987,.238,.084);
   box(a,brass,0,.516,.859,1.109,.011,.097);
  }else lowlandBedding(a,p,oak,post,iron);
  ball(a,white,0,.483,-.732,.463,.109,.25);

  const across=abs(sin(face))>.5;
  obstacle(x,z,across?2.24:1.16,across?1.16:2.24);
 }
 function detail(x,z,range,label,copy){
  const spot=interact(g,x,z,range,label,()=>displayMessage(name,copy,6));
  // A short reach still crosses the thin walls at the chamber doors.
  spot.available=q=>!panels.some(b=>segmentHits(b,q.x,q.z,spot.x,spot.z,.02));
  r.keepsake=spot;
 }
 function niche(x,z,h=2.27){
  rod(g,iron,x,(H+h+.213)/2,z,.012,H-h-.213,.012,5);
  lamp(g,x,h,z,.91);
 }
 function settle(x,z,face,task){r.evening={x,z,face,task}}
 if(name==='Thistle Farm'){
  // The headboard faces the quieter rear plot. Edda framed the sorting
  // rack into the side of her end chamber, leaving the short side open.
  const a=screen(west,-.192,-.865,-.192,grain,2.427);
  screen(-.865,north,-.865,-2.337,grain,2.427);
  screen(-.865,-.72,-.865,-.198,grain,2.427);
  rail(-.865,north,-.865,-.203);
  sleep(-3.418,-1.774,0,[-2.367,-1.774],[[0,-1.529],[-2.367,-1.529]]);
  niche(-1.655,-2.477);
  // Move the real hat on arrival. The hook remains empty if a late
  // supper or an obstruction keeps Edda away from her bed.
  const peg=group(g,-2.893,1.746,north-.029);
  peg.rotation.x=PI/2;
  box(peg,post,0,.052,0,.491,.073,.136);
  rod(peg,oak,0,.153,0,.031,.196,.035,7);
  let edda;
  animations.push(()=>{
   edda??=npcs.find(n=>n.saveId==='green.edda');
   if(!edda?.rig.hat)return;
   const {hat,head}=edda.rig,mount=edda.sleeping?peg:head;
   if(hat.parent!==mount)mount.add(hat);
  });
  for(let i=-5;i<=5;i++)box(a,pine,i*.278,1.143,.077,.064,1.936,.041);
  const top=table(-3.387,2.625,1.265,.721,.731);
  ware(top,.336,.072);loaf(top,-.311,-.061);
  // Two hares from Finn's bench. The little shelf sits between the fire
  // and the bedchamber, in view of the cottage door.
  const mantel=group(g,.073,1.428,north+.164);
  box(mantel,oak,0,-.055,0,1.401,.11,.375);
  box(mantel,paint,0,-.093,.181,1.404,.086,.038);
  for(const s of [-1,1]){
   beam(mantel,post,[s*.536,-.429,-.161],[s*.536,-.093,.106],.093,.081,4);
   const hare=group(mantel,s*.314,0,0,s*.422),timber=s<0?0xc8804b:straw;
   ball(hare,timber,s*.057,.164,0,.191,.184,.119,rough);
   ball(hare,timber,-s*.071,.327,.013,.124,.119,.099,rough);
   ball(hare,ivory,s*.218,.109,.009,.071,.074,.072,rough);
   ball(hare,iron,-s*.106,.35,.103,.02,.02,.017,rough);
   for(const k of [-1,1]){
    ball(hare,timber,-s*.044,.51,k*.045,.04,.143,.037,rough).rotation.z=-s*(.22+.221*k);
    box(hare,timber,-s*.103,.039,.068*k,.187,.075,.059);
   }
  }
  detail(.073,-3.04,1.255,'Look at the wooden hares',
   'One hare has gone smooth with handling. Under the other, a tiny lark. Finn’s mark.');
  rug(-2.086,-1.799,1.083,2.302);
  settle(-2.086,2.57,-PI/2,'Evening tea');
 }else if(name==='Honeysuckle Farm'){
  // Cool dairy and scullery to the east. Mag can see through the hatch
  // from her cloth table. The different room on the west is hers alone.
  screen(-2.346,north,-2.346,-2.216);
  screen(-2.346,-.48,-2.346,south);
  rail(-2.346,-2.216,-2.346,-.48);
  sleep(-4.636,1.777,0,[-3.542,1.777],[[-1.306,-1.285],[-3.542,-1.285]]);
  niche(-3.025,1.116);
  screen(2.97,north,2.97,-1.535);
  screen(2.97,-1.535,2.97,.863,lime,1.103);
  screen(2.97,.863,2.97,1.317);
  rail(2.97,.853,2.97,south);
  const hatch=group(g,2.97,1.103,-.336,-PI/2);
  box(hatch,pine,0,.019,0,2.42,.098,.291);
  box(hatch,oak,0,1.32,0,2.427,.126,.22);
  box(hatch,lime,0,(1.381+H-1.103)/2,0,2.427,H-2.484,.141);
  for(const s of [-1,1]){
   box(hatch,oak,1.192*s,.663,0,.109,1.253,.183);
   beam(hatch,oak,[.821*s,1.287,0],[1.192*s,.911,0],.083,.113,4);
  }
  for(let i=-1;i<=1;i++)box(hatch,paint,i*.519,.657,0,.052,1.238,.073);
  const dishes=table(2.02,-2.778,1.477,.71,.911);
  for(let j=0;j<3;j++){
   const set=group(dishes,.429*(j-1),0,.017);
   for(let i=0;i<=j;i++){
    rod(set,j===2?0x416761:0x9d5533,0,.082+i*.086,0,.101,.164,.182,9);
    rod(set,ivory,0,.151+i*.086,0,.177,.023,.181,9);
   }
  }
  // Mag stretches her larger pieces on the clean side of the partition.
  // The honeysuckle heads are made from the same cloth as the patchwork.
  const clothFrame=group(g,-2.26,1.549,1.254,PI/2);
  box(clothFrame,oak,0,1.023,.024,1.973,.098,.108);
  const berry=cloth(0x84355d),rose=cloth(0xe9a592);
  box(clothFrame,berry,0,0,.029,1.481,2.092,.043);
  for(const s of [-1,1]){
   box(clothFrame,straw,.646*s,0,.055,.036,2.092,.013);
   box(clothFrame,rose,0,.931*s,.053,1.483,.049,.015);
  }
  for(let i=0;i<5;i++){
   const y=.288*(i-2),s=i%2?-1:1;
   beam(clothFrame,straw,[0,y-.136,.058],[.31*s,y+.123,.058],.039,.042,4);
   ball(clothFrame,i%2?rose:white,.358*s,y+.169,.066,.094,.124,.018,rough).rotation.z=-s*.721;
   ball(clothFrame,straw,.298*s,y+.013,.065,.114,.048,.014,rough);
  }
  box(clothFrame,straw,0,0,.062,.032,1.491,.019);
  for(let i=-3;i<=3;i++)box(clothFrame,i%2?rose:berry,.194*i,-1.101,.031,.131,.118,.043);
  const desk=table(-4.027,-2.562,2.158,1.021);
  candle(desk,-.725,0,-.076);
  const letter=group(desk,0,.013,.089,-.219);
  box(letter,ivory,0,0,0,.573,.021,.639);
  for(let j=0;j<8;j++){
   const len=.369+.062*sin(j);
   box(letter,post,len/2-.224,.012,-.212+j*.05,len,.005,.012);
  }
  rod(letter,0x972d32,.173,.027,.221,.067,.026,.072,8);
  rod(desk,iron,.629,.094,.168,.104,.179,.077,10);
  beam(desk,straw,[.629,.162,.168],[.846,.597,.195],.014,.008);
  ball(desk,ivory,.799,.508,.187,.061,.17,.026,rough).rotation.z=-.448;
  detail(-4.027,-2.394,1.262,'Look at the open letter',
   'The wax bears two crossed shuttles. The paper has nearly worn through at the folds.');
  rug(-3.318,1.265,1.164,2.928);
  settle(-4.027,-1.467,PI,'Reading a letter');
 }else if(name==='Barley End'){
  // The fruit-drying rail is fixed to a board partition. A turn at the
  // left-hand end leads into a transverse bedroom at the back of the house.
  screen(-1.207,north,-1.207,-.051,grain);
  screen(-2.511,-.051,-1.207,-.051,grain);
  rail(west,-.051,-2.511,-.051);
  sleep(-2.566,-2.241,-PI/2,[-2.566,-1.189],[[-1.346,1.076],[-3.276,.834],[-3.276,-1.189]]);
  niche(-1.812,-1.078,2.345);
  // Kit hangs a small lute between the drying lines and the sleeping
  // room. A piece of harness leather replaces the original shoulder strap.
  const music=group(g,-1.832,1.137,.128);
  box(music,oak,0,1.097,-.078,.794,.126,.118);
  rod(music,brass,.156,1.097,.052,.04,.235,.04,7).rotation.x=PI/2;
  const lute=group(music);lute.rotation.z=-.143;
  cable(lute,0x964526,[[-.205,-.105,.035],[-.321,.19,.036],[-.168,.713,.041],[0,1.139,.035],[.139,1.007,.032],[.039,.693,.027]],.022);
  form(lute,0xb46e32,[[-.32,.132,.071],[-.254,.258,.115],[-.089,.321,.123],[.089,.301,.123],[.352,.109,.075],[.391,.074,.042]],14);
  box(lute,post,0,.687,.013,.112,.841,.148);
  rod(lute,0x40241a,0,.039,.123,.093,.017,.093,12).rotation.x=PI/2;
  hoop(lute,straw,0,.039,.135,.105,.011);
  box(lute,post,0,-.183,.121,.229,.05,.058);
  for(let i=-1;i<=1;i++){
   const y=.891+.08*i;
   rod(lute,straw,0,y,.034,.022,.222,.022,6).rotation.z=PI/2;
   beam(lute,i?0xbc8e58:ivory,[.037*i,-.192,.153],[.031*i,.96,.091],.008,.006,4);
  }
  detail(-1.832,.214,1.326,'Look at the little lute',
   'A strip of old harness serves as a sling. A slip tucked under it reads “Bring your fiddle, Dain.”');
  box(lute,ivory,-.191,.569,.042,.238,.15,.015).rotation.z=.216;
  for(let i=-1;i<=1;i++)box(lute,post,-.191,.569+i*.034,.052,.171,.011,.005).rotation.z=.216;
  rug(-2.619,-1.046,2.292,.786);
  settle(-2.205,1.033,PI-.387,'Choosing a tune');
 }else if(kind==='shop'){
  // From the bake room turn past the bread cupboard, through the low
  // parlour, then back into the room behind it. The oven stays outside.
  screen(-1.461,north,-1.461,1.285);
  rail(-1.461,1.285,-1.461,south);
  screen(west,.245,-3.523,.245);
  screen(-1.911,.245,-1.461,.245);
  rail(-3.523,.245,-1.911,.245);
  sleep(-3.92,-1.349,0,[-2.801,-1.349],[[0,2.129],[-2.744,2.129],[-2.744,-1.349]]);
  niche(-2.11,-2.268);
  const bakery=group(g,-1.373,1.526,-.692,PI/2);
  box(bakery,paint,0,.774,0,3.713,.173,.087);
  box(bakery,oak,0,.889,0,3.739,.066,.136);
  // Coiled basket bottoms have different marks to tell the loaves
  // apart. The folded linen can be lifted off the short shelf beneath.
  for(let j=-1;j<=1;j++){
   const basket=group(bakery,.997*j,.108,.103);
   rod(basket,iron,0,.654,0,.036,.218,.029,7).rotation.x=PI/2;
   cable(basket,0x91542b,[[-.184,.329,.064],[0,.682,.067],[.183,.329,.055]],.022);
   rod(basket,0xb97338,0,0,0,.311,.143,.398,14).rotation.x=PI/2;
   for(let i=0;i<4;i++)hoop(basket,i%2?0xeead5e:straw,0,0,.076+i*.014,.129+.081*i,.038);
   for(const s of [-1,1])box(basket,0x78412c,.033*s,0,.091,.028,.129,.024).rotation.z=.612*j;
  }
  box(bakery,oak,0,-.511,.089,3.433,.1,.263);
  for(const s of [-1,1]){
   for(let i=0;i<=2+s;i++)box(bakery,i%2?white:0xe4c38f,.932*s,.047*i-.432,.104,.704,.053,.213);
   beam(bakery,post,[s*1.561,-.552,.155],[s*1.561,-.833,-.027],.067,.079,4);
  }
  const board=table(-4.103,1.746,.731,1.902);
  ware(board,.118,.621);loaf(board,-.044,-.668);
  // Els has turned her supper table into a pocket shipyard. The belly
  // of the linen is pulled out by two sheets tied to opposite rails.
  const ship=group(board,-.075,0,-.044,PI/2-.186);
  form(ship,oak,[[0,.209,.057],[.042,.305,.106],[.158,.44,.144],[.197,.444,.145]],12);
  rod(ship,0xc38248,0,.179,0,.145,.024,.145,12).scale.x=3.12;
  box(ship,pine,0,.56,0,.034,.739,.038);
  box(ship,oak,0,.791,.043,.691,.029,.026);
  for(const s of [-1,1])beam(ship,post,[s*.407,.183,.022],[s*.264,.334,.041],.013,.011);
  surface(ship,white,8,7,(u,v)=>[.532*(u-.5),.786-.465*v,.043+.112*sin(PI*v)]);
  surface(ship,navy,8,1,(u,v)=>[.533*(u-.5),.786-.465*(.804+v*.097),.051+.112*sin(PI*(.804+v*.097))]);
  box(ship,cloth(0xb43628),-.133,.899,.001,.259,.095,.015);
  rod(board,oak,.185,.092,.271,.071,.184,.071,7);
  rod(board,navy,.185,.089,.271,.084,.127,.084,9);
  detail(-4.103,1.667,1.334,'Inspect the model boat',
   'The little sail is cut from a flour sack. A dusting of white still clings to the seams.');
  rug(-2.591,-1.447,1.179,2.22);
  settle(-3.117,1.459,-PI/2,'Late supper');
 }else if(kind==='temple'){
  // A two-sided choir screen creates a pair of rooms at the quiet end.
  // Alwin comes off watch as Vera begins the day, so the two doorways
  // have separate turns and the public way to the altar stays open.
  for(const s of [-1,1]){
   const x=s*1.024;
   screen(x,north,x,-3.343,stone,3.257);
   screen(x,-1.473,s*east,-1.473,paint,3.257);
   rail(x,-1.473,x,-3.343,3.118);
   const path=[[0,-2.372],[s*1.905,-2.372]];
   sleep(s*2.973,-3.331,s<0?0:PI,[s*1.905,-3.026],path,s>0);
   niche(s*2.054,-2.375,2.472);
   const wing=group(g,s*2.395,0,-1.386);
   for(const k of [-1,1]){
    box(wing,oak,k*1.076,1.568,0,.196,3.136,.122);
    box(wing,brass,k*1.076,2.141,.053,.221,.112,.127);
    beam(wing,oak,[k*1.076,2.246,.048],[0,2.966,.048],.157,.183,4);
    beam(wing,brass,[k*1.076,2.16,.101],[0,2.882,.101],.032,.054,4);
   }
   for(const y of [.67,2.99])box(wing,oak,0,y,0,2.151,.119,.129);
   const triptych=group(wing,0,1.419,.013);
   box(triptych,post,0,0,0,1.546,1.302,.041);
   box(triptych,navy,0,0,.023,1.486,1.234,.038);
   for(const j of [-1,1]){
    for(const x of [.444,.766])box(triptych,brass,j*x,0,.053,.036,1.297,.023);
    for(const z of [-1,1])box(triptych,brass,j*.592,z*.484,.059,.11,.11,.019).rotation.z=PI/4;
    box(triptych,straw,j*.591,0,.055,.091,.53,.019);
   }
   // Personal offerings beneath the paired panels. A high bridge on
   // easterly blue, a lamp kept lit on the western bank.
   const scene=group(triptych,0,0,.069);
   if(s>0){
    for(let i=0;i<8;i++){
     const a=i*PI/8,b=a+PI/8;
     beam(scene,ivory,[.321*cos(a),.39*sin(a)-.223,0],[.321*cos(b),.39*sin(b)-.223,0],.073,.076,4);
    }
    for(const z of [-.373,-.498])for(let i=-1;i<=1;i++)
     box(scene,0x83aeb5,i*.212,z+.021*sin(i*2),0,.157,.047,.021).rotation.z=.145*i;
    box(scene,straw,0,.23,0,.744,.077,.034);
    for(const j of [-1,1])box(scene,ivory,j*.306,.339,0,.079,.253,.03);
   }else{
    box(scene,straw,0,0,0,.352,.51,.039);
    box(scene,ivory,0,0,.031,.213,.413,.023);
    for(const j of [-1,1])box(scene,straw,j*.101,.331,0,.287,.087,.033).rotation.z=-j*.712;
    box(scene,brass,0,-.31,0,.459,.093,.027);
    hoop(scene,brass,0,.494,0,.092,.019);
   }
   // A screen has a reverse, too. Leave room for both hands lifting the
   // shutters and keep loose equipment away from the narrow bed aisle.
   const inner=group(g,s*1.823,1.352,-1.601,PI);
   box(inner,oak,0,.016,.112,1.072,.066,.247);
   if(s<0){
    for(let i=-3;i<=3;i++){
     const h=.29+.072*cos(i*1.47);
     box(inner,cloth(i%2?0xa14836:0x645832),i*.128,.049+h/2,.132,.107,h,.174);
     box(inner,straw,i*.128,.149,.22,.11,.035,.01);
    }
   }else{
    const hat=group(inner,.071,.044,.116);
    ball(hat,metal(0x837b65),0,.122,0,.222,.187,.142,rough);
    rod(hat,iron,0,.067,0,.245,.1,.207,8);
    box(hat,brass,0,.059,.228,.066,.105,.034);
   }
  }
  settle(-2.649,3.136,0,'Tending the lights');
 }
}

// A sleeping rig is turned onto its back. Turn the cover upright again
// and undo the actor's build so the hem still reaches the mattress.
// Parenting it to the sleeper lets the chest rise and keeps hidden-body
// views, LOD changes, inn floor cuts and the made bed in agreement.
function greenQuilt(n,r,sleep){
 const dye={
  Edda:0x916233,Mag:0x71375f,Kit:0x3a6e64,Els:0x9d473b,Vera:0x375469,Alwin:0x485d3a,
  Bess:0x285e51
 }[n.name];
 const {base}=n.rig,{scale}=n.body;
 const quilt=group(base,0,0,-.157);
 quilt.rotation.x=PI/2;
 quilt.scale.set(1/scale.x,1/scale.y,1/scale.z);
 const width=sleep.height>.48?.602:.561;
 const skirt=n.name==='Vera';
 const flax=cloth(0xe5ca9e),thread=cloth(0xc39656);
 const {wool,bands}=sleep.linen||{
  wool:cloth(dye),bands:[[0,.057,flax],[.068,.081,thread],[.718,.733,flax],[.744,.771,flax]]
 };
 greenCover(quilt,{width,skirt,slot:n.slot,hem:sleep.height>.48?.089:.039,wool,flax,bands});
 quilt.visible=false;
 animations.push(()=>{
  quilt.visible=n.sleeping&&r.g.visible&&(!r.kitchenRoot||r.kitchenRoot.visible)&&atPlan(n);
 });
}
function greenCover(quilt,{width,skirt=false,slot=0,hem=.049,wool,flax,bands,guest=false}){
 const end=guest?(width>.7?1.241:1.119):1.068;
 // A turned-back cuff, shallow valley above the knees and twin peaks at
 // the toes. Ease the shoulder corners out over wide sleeves and taper
 // the folds towards the foot. The selvedge meets the flat cloth below.
 function cover(u,v,lift=0){
  const x=2*u-1,side=x*width;
  const z=mix((guest?-.436:-.546)+.056*cos(x*PI),end,v);
  const feet=smooth(.597,.817,z),breadth=1-smooth(-.37,.292,z);
  const edge=smooth((guest?.377:.304)+breadth*.058,width,abs(side));
  const legs=smooth(.12,.512,z);
  const extra=skirt?.121*exp(-31*(z-.292)**2):0;
  const centre=(guest?.516:.452)-.109*legs+extra+feet*((guest?.139:.097)-.069*smooth(.154,.38,abs(side)));
  const fold=.018*cos(15*x+z*2+.214*slot)*sin(2.36*v)+.009*cos(29*x-8*z);
  const crest=.016*cos(v*PI*16)*(1-smooth(0,.15,v));
  const trim=hem;
  const rise=mix(centre+fold+crest,trim,edge**1.82);
  return [side,mix(rise,.014,smooth(end-.085,end,z))+lift,z];
 }
 surface(quilt,wool,24,24,(u,v)=>cover(u,v));
 for(const side of [0,1])surface(quilt,wool,24,1,(u,v)=>{
  const [x,y,z]=cover(side,u);
  return [x,mix(y,-.009,v),z];
 });
 // A short return closes the quilt by the pillow without touching the
 // sleeper's face. Every stripe follows the roll, including at the sides.
 surface(quilt,flax,24,3,(u,v)=>{
  const [x,y,z]=cover(u,0);
  return [x,mix(y,.013,v),z+.033*v];
 });
 for(const [a,b,color] of bands)
  surface(quilt,color,24,3,(u,v)=>cover(u,mix(a,b,v),.006));
 pack(quilt);
}

// The Sheaf uses Eldermere's gallery design at both viewing distances.
// Keep its crosswise ridge and flue in the footprint used by the skyline.
function sheafProfile(p){
 const die=worldRandom('town roof',p.seed);
 const ridge=p.h+p.d*die(.43,.58);
 const stack=[.069,ridge+die(.55,1.42),-p.d/2-.157];
 return {side:true,ridge,top:max(ridge+.28,stack[1]+.06),stack};
}

function sheafFrontage(g,p,near,{base,shell,pane,chimney,bar,panel,stone,oak,post,ridge,stack}){
 const {w,d,h}=p,W=w/2,D=d/2;
 const first=3.13,lip=.28,front=D+lip;
 const draw=worldRandom('borough',p.seed),choose=list=>list[floor(draw(0,list.length))];
 const sides=[-1,1],warm=weatheredMaterial('timber',0xffdca2);
 const chalk=weatheredMaterial('plaster',choose([0xfff1dc,0xf2e5bf,0xfffcf4,0xffd0a6,0xcacfc5]));
 const hearth=weatheredMaterial('stone',0xcead87);
 const roof=[choose([0xf9c6a9,0xffddbe,0xffedd7,0xf3b5a2]),'pantile'];

 // The projecting upper wall has its own openings on both faces.
 if(near){
  greenWalls(g,p,stone,stone,chalk);
  for(const s of sides){
   box(g,post,0,first-.018,s*(D+.028)+(s>0?lip:0),w+.22,.26,.17);
   box(g,post,s*(W+.028),first-.018,lip/2,.17,.26,d+lip);
  }
 }else{
  base(g,w,d);
  shell(g,stone,w,d,.38,first);
  shell(group(g,0,0,lip/2),chalk,w,d+lip,first,h);
  box(g,post,0,first-.018,lip*.5,w+.22,.26,d+lip+.23);
 }

 // Gables face the sides of the house. The dormers look onto the green.
 const hall=group(g,0,0,lip/2,PI/2);
 const half=(d+lip)/2,rise=ridge-h,run=half+.42,eave=ridge-rise*run/half;
 const backZ=-W-.42,frontZ=W+.46,full=frontZ-backZ;
 for(const s of sides){
  const line=(u,v)=>[s*run*(1-v),mix(eave,ridge,v),mix(backZ,frontZ,u)];
  surface(hall,roof,1,1,line,true,(u,v)=>[(line(u,v)[2]+W)/3,v*hypot(run,ridge-eave)/3]);
  if(near){
   box(hall,post,s*run,eave-.07,(frontZ+backZ)/2,.18,.22,full+.11);
   for(const z of [0,1])bar(hall,oak,line(z,0),line(z,1),.205);
  }
  const face=group(hall,0,h,W*s,s<0?PI:0);
  mesh(face,geo([-half,0,0,half,0,0,0,rise,0],[0,1,2],
   [0,0,(d+lip)/3,0,half/3,rise/3]),chalk);
  if(near){
   const halfLite=min(.73,rise*.202);
   pane(face,0,rise*.355,halfLite*1.52,halfLite*2);
   box(face,post,0,0,.045,d+lip+.18,.245,.21);
   for(const k of sides){
    const x=k*half*.43;
    box(face,post,x,rise*.281,.04,.192,rise*.563,.17);
    bar(face,oak,[x,.075,.05],[k*half*.69,rise*.25,.05],.148);
   }
   box(face,post,0,rise*.79,.04,.16,rise*.429,.15);
  }
 }
 if(near)box(hall,roof,0,ridge+.078,(backZ+frontZ)/2,.294,.206,full+.13);
 // Closed cheeks under a little tiled window, intersected into the slope.
 function dormer(x){
  const z=front-.04,base=h+.15;
  const a=group(g,x,base,z);
  const height=min(1.33,(ridge-h)*.51),run=1.03,back=-(height+.83)*(d+lip)*.5/(ridge-h)-.28;
  box(a,post,0,height*.44,back*.5,1.63,height*1.12,-back);
  mesh(a,geo([-.82,height,0,.82,height,0,0,height+.73,0],[0,1,2],[0,0,1,0,.5,1]),chalk);
  for(const s of sides){
   surface(a,roof,1,1,(u,v)=>[s*run*(1-v),height-.14+.87*v,mix(.26,back,u)],true,
    (u,v)=>[u*abs(back-.26)/3,v*.46]);
   if(near)bar(a,warm,[s*run,height-.14,.26],[0,height+.73,.26],.15);
  }
  if(near){
   pane(a,0,height*.49,1.18,height*.92);
   for(const s of sides)box(a,oak,s*.752,height/2,.06,.139,height,.17);
  }
 }
 for(const s of sides)dormer(s*w*.222);
 chimney(...stack,.843);
 if(near){
  const shaft=group(g,stack[0],0,stack[2]);
  box(shaft,stone,0,h/2-.01,0,1.103,h+.11,.728);
  box(shaft,stone,0,1.343,.029,1.719,3.218,.831);
  for(let j=0;j<6;j++)box(shaft,hearth,0,.412+j*.426,-.358,1.756,.14,.132);
 }else panel(group(g,0,0,D),post,0,1.18,.076,1.56,2.36);

 const topFace=group(g,0,first,front),level=h-first;
 // Lean-to tiles, an open X-braced rail and a continuous bracketed deck.
 const length=w-.714,bal=1.062;
 box(topFace,oak,0,.021,bal/2,length+.229,.193,bal+.11);
 box(topFace,post,0,1.131,bal,length+.21,.122,.166);
 const hoodY=level-.514;
 surface(topFace,roof,1,1,(u,v)=>[(u-.5)*w,hoodY-.56*v,1.42*v],true,(u,v)=>[u*w/3,(1-v)*.55]);
 if(near){
  const count=round(length/1.76);
  for(let i=0;i<=count;i++){
   const x=length*(i/count-.5);
   box(topFace,post,x,(hoodY-.38)/2,bal,.136,hoodY-.38,.14);
   if(abs(x)>1.35)bar(topFace,oak,[x,-.041,.957],[x,-.814,-lip+.032],.148);
   if(i<count)for(const s of sides)bar(topFace,warm,[x,.61+s*.46,bal],[x+length/count,.61-s*.46,bal],.087);
  }
  box(topFace,oak,0,hoodY-.57,1.398,w+.12,.139,.177);
  for(const s of sides)box(topFace,oak,s*length/2,1.131,bal/2,.16,.12,bal);
 }
 if(!near){
  for(const x of [-.237,.237])panel(topFace,0x353639,w*x,level*.51,.033,1.29,level*.51);
  return;
 }

 // The service wing shares the back wall. On the street the four
 // timber bays line up with the upstairs openings in greenWindows.
 for(const i of [0,1,3]){
  const end=i%2,span=end?d:w;
  const a=group(group(g,0,0,0,i*PI/2),0,0,end?W:D);
  for(const s of sides)box(a,post,s*(span/2-.102),first/2,.016,.196,first,.181);
  const b=group(a,end?(i===1?-lip:lip)/2:0,first,end?0:lip);
  const width=span+(end?lip:0),n=end?3:4,sill=level*.273;
  box(b,oak,0,level-.077,.045,width+.158,.193,.193);
  box(b,post,0,sill-.067,.019,width,.137,.128);
  for(let j=0;j<=n;j++){
   const x=(j/n-.5)*width;
   box(b,post,x,level/2,.021,.203,level,.189);
   if(end||j===n)continue;
   const cell=width/n,u=x+cell/2,glaze=1.4;
   for(const s of sides)bar(b,post,[u+cell*.494*s,level-.11,.048],[u+(glaze/2+.102)*s,sill+.131,.048],.109);
  }
 }
}

// The Gilded Sheaf grew back from the green. The hall and stair keep their
// old address. Its second gable shelters a service range and three lettings.
function sheafExterior(g,p,near){
 const {x,z,w,d}=p.wing,W=w/2,D=d/2;
 const a=group(g,x,0,z),eave=6.32,ridge=8.91;
 const oak=weatheredMaterial('timber',0xdbb88e),post=weatheredMaterial('timber',0xae8b77);
 const stone=weatheredMaterial('stone',0xd1bb9d),chalk=weatheredMaterial('plaster',0xffe6c6);
 const tile=[0xffd0b1,'pantile'];
 // The transverse main ridge is higher. Extend the new slopes into it,
 // leaving no gap at either cheek of the valley.
 for(const s of [-1,1]){
  const y=eave-.185;
  surface(a,tile,1,1,(u,v)=>[s*(W+.36)*v,mix(ridge,y,v),mix(-D-.49,D+3.1,u)],true,
   (u,v)=>[3.74*u,v*2.03]);
  if(near){
   beam(a,post,[s*(W+.36),y,-D-.46],[0,ridge,-D-.46],.231,.229,4);
   box(a,oak,s*(W+.31),y-.063,.021,.18,.18,d+.96);
  }
 }
 const rear=group(a,0,0,-D,PI);
 mesh(rear,geo([-W,eave,0,W,eave,0,0,ridge,0],[0,1,2],[0,0,w/3,0,W/3,(ridge-eave)/3]),chalk);
 box(a,tile,0,ridge+.03,1.31,.27,.189,d+3.72);
 // A second flue rises from the scullery range.
 box(a,stone,1.64,6.221,-3.04,.522,6.602,.546);
 box(a,post,1.64,9.52,-3.04,1.046,.19,1.046);
 if(!near){
  box(a,stone,0,1.02,0,w,4.22,d);
  box(a,chalk,0,(3.13+eave)/2,0,w,eave-3.13,d);
  return;
 }
 // Cut true reveals for the leaded glass and a pair of delivery shutters.
 function wall(b,width,lower,upper){
  box(b,stone,0,-.303,-.111,width,1.56,.222);
  for(const [low,high,windows,mat] of [[.477,3.13,lower,stone],[3.13,eave,upper,chalk]]){
   const pier=(l,r,bottom,top)=>box(b,mat,(l+r)/2,(bottom+top)/2,-.111,r-l,top-bottom,.222);
   let from=-width/2;
   for(const [u,r,bottom,top,delivery] of windows){
    pier(from,u-r,low,high);pier(u-r,u+r,low,bottom);pier(u-r,u+r,top,high);
    const y=(bottom+top)/2;
    if(delivery){
     for(const s of [-1,1]){
      box(b,oak,u+s*r/2,y,-.101,r-.018,top-bottom,.142);
      for(const h of [bottom+.24,top-.24])box(b,post,u+s*r/2,h,-.007,r,.096,.073);
      beam(b,post,[u+s*.07,bottom+.25,.01],[u+s*(r-.05),top-.25,.01],.102,.088,4);
      box(b,post,u+s*r/2,y,-.208,r,.121,.07);
     }
     box(b,pineMaterial(),u,bottom,.169,2*r+.35,.144,.826);
     box(b,tile,u,top+.11,.36,2*r+.79,.155,1.21).rotation.x=.296;
     for(const s of [-1,1])beam(b,post,[u+s*r,top-.51,.066],[u+s*r,top-.019,.729],.123,.12,4);
    }else{
     shaped(b,plane,[0xffe1ae,'casement'],u,y,-.11,2*r,top-bottom,1,false);
     box(b,post,u,y,-.094,.068,top-bottom,.128);
     box(b,post,u,top-.361,-.11,2*r,.073,.124);
    }
    for(const s of [-1,1])box(b,post,u+s*r,y,-.113,.113,top-bottom,.32);
    for(const v of [top,bottom])box(b,oak,u,v,-.105,2*r+.185,.121,.406);
    from=u+r;
   }
   pier(from,width/2,low,high);
  }
  for(const hi of [3.13,eave-.079])box(b,post,0,hi,0,width+.197,.218,.193);
  for(let i=0;i<4;i++){
   const u=(i/3-.5)*(width-.129);
   box(b,post,u,4.683,0,.177,3.11,.171);
   if(i===0||i===3)beam(b,oak,[u,5.29,0],[u+(i?-1:1)*.86,6.192,0],.148,.15,4);
  }
 }
 function pineMaterial(){return weatheredMaterial('timber',0xffd9a1)}
 wall(rear,w,[[-3.61,.91,1.063,2.52,true],[2.43,.57,1.23,2.49]],
  [-3.34,.01,3.37].map(u=>[u,.625,4.26,5.729]));
 for(const s of [-1,1]){
  const side=group(a,s*W,0,.111,s*PI/2);
  wall(side,d-.222,[[s>0?-.79:-1.598,.589,1.398,2.578]],
   [[s>0?-2.64:2.64,.473,4.36,5.72]]);
 }
 box(rear,post,0,7.574,.052,.21,2.62,.175);
 for(const s of [-1,1]){
  beam(rear,oak,[0,8.666,.05],[s*2.43,6.386,.05],.172,.153,4);
  box(rear,post,s*2.449,6.94,.054,.157,1.31,.165);
 }
}

function sheafPlate(g,text,x,y,z,angle=0,scale=.55){
 const a=group(g,x,y,z,angle);a.scale.setScalar(scale);
 box(a,tim(0x513028),0,0,0,2.81,.61,.094);
 notice(a,text,0,0,.051);
}
function sheafShelf(g,x,z,angle,fill,oak,post){
 const a=group(g,x,0,z,angle);
 for(const s of [-1,1])box(a,post,.993*s,1.052,0,.128,2.101,.51);
 for(let i=0;i<=3;i++){
  const y=.172+.573*i;
  box(a,oak,0,y-.06,0,2.058,.114,.564);
  if(i<3)fill(group(a,0,y,0),i);
 }
}
// Waxed covers are tied over the preserve crocks. The colour of the tie
// survives in lamplight, so a cook can tell sour damsons from honey.
function sheafCrocks(g,row){
 for(let j=0;j<4;j++){
  const q=group(g,(j-1.5)*.443,0,.04*sin(j*13+row));
  q.scale.setScalar(.85+.12*sin(j*3.1+row));
  form(q,[0xb35231,0xb88f50,0x645640][(j+row)%3],
   [[0,.143,.143],[.113,.195,.195],[.31,.181,.181],[.37,.136,.136]],9);
  rod(q,cloth(0xe4cca7),0,.388,0,.167,.089,.147,9);
  rod(q,cloth(row%2?0x9b4432:0x326858),0,.373,0,.164,.029,.164,9);
 }
}
function sheafCrate(g,x,y,z,oak,post){
 const a=group(g,x,y,z);
 box(a,oak,0,.329,0,.988,.658,.724);
 for(const s of [-1,1]){
  for(const k of [-1,1])box(a,post,s*.444,.333,k*.37,.096,.693,.113);
  for(const h of [.066,.59])box(a,post,0,h,s*.38,1.03,.095,.082);
 }
 beam(a,post,[-.421,.089,.409],[.443,.576,.409],.092,.078,4);
}

function sheafFit(r,kit){
 const {p,g,shell,loft}=r,{oak,post,pine,iron,stone}=kit,{x,z,w,d}=p.wing;
 const H=greenLoft;
 r.wing=roomBox(g,x,z,w,d,0,shell.h);r.upperWalls=[];
 // The shared chimney thickens into the old wall. One collision outline
 // on both levels keeps the gallery runner and the service path clear.
 for(const [u,v,b,l] of [[x,-11.54,w,.22],[-5.34,z,.22,d],[4.54,z,.22,d],[.069,-4.257,1.721,.656]]){
  const q=solid(g,u,v,b,l,6.2);q.plot=p.id;q.maxFeet=shell.base+6.2;
 }
 // A short throat joins the hall's overmantel to the old outside stack.
 box(g,stone,.069,2.635,-3.724,1.274,.752,.481);
 const kitchen=r.kitchenRoot=group(g),guests=r.guestRoot=group(loft);
 // A shared slab must still be visible looking up from below.
 // The service range is roofed. Use the dry batch even at full outdoor saturation.
 box(g,weatheredMaterial('granite',0xd7b8a1,true),x,-.083,z+.082,w-.183,.166,d+.164);
 box(g,pine,x,H-.107,z,w-.19,.214,d);
 box(g,post,x,6.135,z,w-.16,.167,d);
 const chalk=weatheredMaterial('plaster',0xffe0b0);
 function block(a,u,v,b,l,h=1.05,wall=false){
  const up=a===guests||a===loft;
  const rec=solid(a,u,v,b,l,h,!up&&h>1.3);
  if(up){
   rec.minFeet=shell.base+H-.29;
   if(h>1.3)r.upperWalls.push(rec);
  }
  rec.maxFeet=shell.base+(up?6.2:H-.28);
  if(!wall)shadow(a,u,v,b+.696,l+.696,.53,.012);
  return rec;
 }
 function panel(a,u,v,b,l){
  const h=a===loft?3.291:2.948;
  box(a,chalk,u,h/2,v,b,h,l);
  const x=b>l;
  for(const y of [.189,2.735])box(a,post,u,y,v,b+(x?0:.036),.118,l+(x?.036:0));
  block(a,u,v,b,l,h,true);
 }
 function arch(a,u,v,width,angle,sign,tint,screen=false){
  const q=group(a,u,0,v,angle);
  // A diagonal shoulder view can clear both posts but bury the lens
  // inside the lintel. Include the frame and braces in the camera pass
  // only. The floor beneath is still a usable doorway.
  (r.lintels??=[]).push(roomBox(q,0,0,width+.21,.34,1.98,a===loft?1.32:1.04));
  const dye=cloth(tint);
  box(q,post,0,2.663,0,width+.19,.556,.241);
  if(a===loft)box(q,post,0,3.114,0,width+.191,.386,.239);
  for(const s of [-1,1]){
   const edge=s*width/2;
   box(q,oak,edge,1.199,0,.152,2.405,.271);
   beam(q,post,[edge,2.016,.008],[edge-s*.33,2.39,.008],.127,.146,4);
   if(!screen)continue;
   const drape=(i,j)=>[edge-s*(i*(.368-.23*sin(PI*j))-.039),2.34-2.24*j,.122+.049*sin(6*PI*i)];
   surface(q,dye,12,8,drape);
   for(const y of [.56,.915])surface(q,cloth(0xf4bf65),12,1,(i,j)=>{
    const point=drape(i,y+j*.032);point[2]+=.012;return point;
   });
  }
  if(sign)sheafPlate(q,sign,0,2.603,.142);
  box(q,dye,0,.012,0,width-.42,.022,.523);
 }
 for(const a of [guests,kitchen]){
  for(const v of [-10.961,-8.029,-5.932]){
   box(a,post,x,2.824,v,w-.32,.219,.182);
   for(const s of [-1,1]){
    const u=x+s*(w/2-.301);
    box(a,oak,u,1.423,v,.145,2.846,.161);
    beam(a,oak,[u,1.979,v],[u-s*.747,2.773,v],.132,.131,4);
   }
  }
  arch(a,2.2,-3.837,2.06,0,a===guests?'Guest rooms':'Kitchen',0x2a6456);
  for(const [u,v] of a===guests?[[1.43,-5.281],[-3.41,-5.281]]:[[1.121,-7.471],[-3.468,-5.216]]){
   lamp(a,u,2.414,v,1.16,false);
   rod(a,iron,u,2.741,v,.018,.546);
  }
 }
 // The old first-floor suite retains the guest's chest and canopy bed.
 panel(loft,.451,-3.35,.143,1.3);panel(loft,.451,1.54,.143,4.92);
 arch(loft,.451,-1.81,1.78,PI/2,'Your room',0x285e51,true);
 const tools={...kit,arch,panel,block};
 sheafLettings(r,tools);
 sheafKitchen(r,tools);
 pack(guests,false);pack(kitchen,false);
}
function sheafKitchen(r,{oak,post,pine,iron,stone,block,panel,arch}){
 const {g,p,kitchenRoot:a}=r;
 // Deliveries land at the right shutter. The cook can turn from there
 // to the long board, pots or larder without crossing the dining room.
 function counter(u,v,width,depth,angle=0){
  const q=group(a,u,.901,v,angle);
  const turned=abs(angle)===PI/2;
  block(a,u,v,turned?depth:width,turned?width:depth,.901);
  box(q,pine,0,-.074,0,width,.148,depth);
  for(const s of [-1,1])for(const k of [-1,1])
   box(q,post,s*(width/2-.117),-.513,k*(depth/2-.115),.148,.774,.152);
  box(q,oak,0,-.723,0,width-.132,.087,depth-.104);
  return q;
 }
 const handoff=counter(3.276,-10.93,2.117,.931);
 sheafCrate(handoff,.331,0,0,oak,post);
 for(let i=0;i<2;i++)ball(handoff,0xd3a157,-.514,.089,i*.347-.144,.266,.104,.137,rough);
 const prep=counter(3.797,-7.286,3.239,1.093,-PI/2);
 box(prep,oak,.037,.051,0,.988,.104,.671);
 const loaf=group(prep,.176,.11,-.069,.191);
 for(let j=0;j<4;j++)ball(loaf,0xe3aa54,j*.093,.118,0,.091,.123,.143,rough);
 box(prep,iron,-.29,.125,.076,.143,.032,.354).rotation.y=-.12;
 box(prep,post,-.343,.13,.282,.076,.067,.201).rotation.y=-.12;
 mealWare(prep,-.976,-.123);
 mealWare(prep,-1.34,.154,true);
 for(let i=0;i<6;i++)ball(prep,i%2?0x87a238:0xb83f29,.846+(i%3)*.199,.103,.25-.253*floor(i/3),.101,.115,.097,rough);
 for(let i=0;i<4;i++){
  const y=-.638+i*.075;
  box(prep,cloth(0xe4c89d),-.897,y,.082,.576,.074,.561);
  box(prep,cloth(0x964832),-.772,y,.368,.05,.077,.014);
 }
 const bar=group(prep,1.181,1.351,.079);
 box(bar,post,0,0,0,.073,.083,.941);
 for(const s of [-1,1])rod(bar,iron,0,.31,s*.41,.018,.621);
 for(let j=-1;j<2;j++){
  const z=j*.29;
  rod(bar,0xbc9551,0,-.203,z,.013,.412);
  for(const s of [-1,1])ball(bar,s<0?0x587a32:0x96a549,s*.052,-.415,z,.061,.17,.086,rough).rotation.z=s*.344;
 }
 // Embers and a suspended black kettle, positioned for Bess's ladle.
 const stove=group(a,1.239,0,-10.594);
 block(a,1.239,-10.594,2.02,1.667,1.29);
 box(stove,stone,0,.168,0,2.013,.337,1.657);
 box(stove,stone,0,1.398,-.598,1.981,2.117,.529);
 for(const s of [-1,1])box(stove,stone,s*.887,1.042,.029,.251,1.528,1.423);
 box(stove,stone,0,1.872,.017,2.021,.39,1.477);
 box(stove,post,0,1.846,.764,2.16,.236,.146);
 for(let i=0;i<4;i++)box(stove,stone,0,2.142+i*.242,-.089-i*.045,1.919-i*.233,.265,1.073-.09*i);
 box(stove,iron,0,1.598,.626,1.677,.063,.071);
 const pot=group(stove,.261,.581,.624);
 for(const s of [-1,1]){
  rod(pot,iron,s*.28,.701,0,.018,.624);
  beam(stove,post,[-.518,.447,.441+s*.123],[.639,.401,.48-s*.123],.117,.129,6);
 }
 form(pot,iron,[[0,.221,.221],[.123,.351,.351],[.411,.297,.297],[.462,.32,.32]],12);
 rod(pot,0xd19841,0,.457,0,.293,.012,.293,12);
 for(let j=0;j<9;j++)ball(pot,j%2?0x7d8f35:0xefad66,.188*sin(j*2.7),.463,.16*cos(j*2.7),.043,.021,.036,rough);
 const fire=group(stove,0,.337,.282);
 for(let j=-4;j<=4;j++)ball(fire,j%2?0xfa932c:0xdd4320,j*.142,.125,.156*sin(j),.105,.157+.083*sin(j*7),.117,rough);
 glow(stove,-.155,.572,.531,0xff6825,2.06,.53);
 lampSpill(stove,4.32,4.271,V(-.31,.609,.917),0xff8a4c);
 registerHearth(stove,-.123,.541,.754,5.43,.681);
 pack(fire,false);
 animations.push(t=>{if(g.visible&&a.visible)fire.scale.y=1+.192*sin(t*9.64)+.089*sin(t*15.21)});
 // Pantry, cellar hatch and a private door beyond the common room.
 panel(a,-3.365,-7.331,3.967,.151);
 for(const [lo,hi] of [[-11.528,-9.725],[-7.879,-6.699],[-4.873,-4]])panel(a,-1.382,(lo+hi)/2,.183,hi-lo);
 arch(a,-1.382,-8.802,1.846,PI/2,'Bess',0x973b2e,true);
 arch(a,-1.382,-5.786,1.826,PI/2,'Pantry',0x80472b);
 sheafShelf(a,-3.679,-6.931,0,sheafCrocks,oak,post);
 block(a,-3.679,-6.931,2.134,.619,2.101);
 const hatch=group(a,-4.176,0,-5.312,PI/2);
 for(let i=-4;i<=4;i++)box(hatch,i%2?oak:pine,i*.167,.022,0,.159,.044,1.298);
 for(const s of [-1,1])box(hatch,iron,0,.061,s*.452,1.586,.039,.096);
 hoop(hatch,brass,0,.123,.313,.117,.022).rotation.x=.817;
 sheafPlate(a,'Cellar',-4.137,1.886,-4.019,PI,.484);
 // The keeper keeps a half-finished embroidery frame next to the window.
 r.sleep={x:-4.42,z:-9.14,height:.47,face:0,walk:[-3.35,-9.14],via:[]};
 const cot=group(a,r.sleep.x,0,r.sleep.z);
 block(a,r.sleep.x,r.sleep.z,1.149,2.237,.53);
 box(cot,post,0,.218,0,1.103,.31,2.203);
 box(cot,cloth(0xe7d1aa),0,.4,0,1.091,.131,2.143);
 lowlandBedding(cot,p,oak,post,iron);
 ball(cot,cloth(0xf3e6c4),0,.483,-.732,.463,.109,.25);
 box(cot,oak,0,.548,-1.103,1.153,1.08,.114);
 const desk=counter(-2.898,-10.904,1.852,.786);
 candle(desk,-.597,0,-.02);
 const frame=group(desk,.03,.132,0,.13);frame.rotation.x=.406;
 rod(frame,cloth(0xe3d3a6),0,0,0,.252,.035,.252,15);
 hoop(frame,oak,0,0,0,.25,.024).rotation.x=PI/2;
 for(let j=0;j<6;j++)ball(frame,0x923849,.094*sin(j*PI/3),.018,.092*cos(j*PI/3),.044,.009,.05,rough);
 for(let j=0;j<3;j++)rod(desk,cloth([0x923849,0x3f7552,0xd6ac53][j]),.479+j*.132,.113,.11*sin(j*4),.059,.227);
 const stool=group(a,-2.628,0,-9.949);
 rod(stool,oak,0,.439,0,.339,.089);
 for(let j=0;j<3;j++)rod(stool,post,.223*sin(TAU*j/3),.202,.22*cos(TAU*j/3),.053,.404);
 block(a,-2.628,-9.949,.641,.641,.496);
 const rug=cloth(0x8e3932);
 box(a,rug,-2.871,.013,-8.641,1.421,.021,1.998);
 for(const z of [-9.446,-7.856])box(a,cloth(0xd0a25e),-2.871,.025,z,1.304,.008,.083);
 lamp(a,-3.788,2.393,-8.689,1.14,false);
 rod(a,iron,-3.788,2.724,-8.689,.02,.524);
}

// These shutters belong entirely to the upper floor. World street
// thresholds open for passing NPCs and span all storeys, which would let
// the cook unlock a chamber by walking beneath it.
function sheafLatch(r,q,z,signed,oak,post,iron){
 const a=r.guestRoot,id=q.id+'.locked',closed=()=>signed(q)&&questCounts.has(id);
 const gate=solid(a,q.x,z-.136,1.596,.146,2.351,false),leaves=[];
 gate.minFeet=gate.maxFeet=r.shell.base+6.32;
 r.upperWalls.push(gate);
 for(const side of [-1,1]){
  const pivot=group(a,q.x+side*.752,0,z-.136);
  for(let i=0;i<5;i++)box(pivot,i%2?oak:post,-side*(i+.5)*.15,1.204,0,.148,2.331,.085);
  for(const y of [.387,1.987])box(pivot,iron,-side*.343,y,0,.715,.094,.121);
  for(const s of [-1,1]){
   box(pivot,iron,-side*.591,1.154,s*.05,.139,.224,.036);
   box(pivot,brass,-side*.591,1.184,s*.083,.034,.036,.066);
   hoop(pivot,brass,-side*.591,1.124,.095*s,.059,.014);
  }
  // Keep the camera and a traveller's shoulders off the folded leaf.
  const folded=solid(a,q.x+side*.792,z-.509,.149,.754,2.351,false);
  folded.minFeet=r.shell.base+greenLoft-.27;folded.maxFeet=gate.maxFeet;
  r.upperWalls.push(folded);
  pack(pivot,false);leaves.push({pivot,folded});
 }
 let progress=0;
 function pose(t,dt){
  if(dt&&!a.visible)return;
  const target=+closed();
  progress=dt?progress+clamp(target-progress,-3*dt,3*dt):target;
  gate.minFeet=progress>.109||target?r.shell.base+greenLoft-.27:gate.maxFeet;
  for(let j=0;j<2;j++){
   const {pivot,folded}=leaves[j];
   pivot.rotation.y=(j?-1:1)*1.681*(1-progress);
   folded.minFeet=progress<.51?r.shell.base+greenLoft-.27:folded.maxFeet;
  }
 }
 animations.push(pose);
 const use=interact(a,q.x,z-.136,1.466,()=> (closed()?'Unlock ':'Lock ')+q.name,()=>{
  const opening=closed();
  if(!signed(q))return;
  if(opening)questCounts.delete(id);else questCounts.set(id,1);
  sound.effect('door',{x:gate.x,y:gate.base+1,z:gate.z},opening);
 });
 use.upstairs=true;
 use.available=p=>{
  if(!signed(q))return false;
  const dx=p.x-gate.x,dz=p.z-gate.z,v=dx*gate.s+dz*gate.c;
  return abs(dx*gate.c-dz*gate.s)<.845&&(closed()||v>.432||v< -1.087);
 };
 q.lock=()=>{questCounts.set(id,1);pose(0,0)};
}

// A lease runs through 24 hours of play, including the additional hours
// slept. The climate preview can change the dial but never the paid term.
// Store integer microseconds with the existing save's per-event counters.
function sheafLettings(r,{oak,post,pine,iron,block,panel:wall,arch}){
 const {g,loft,guestRoot:a}=r;
 const hours=settings.clock.secondsPerHour*1e6;
 const clock=()=>round(time*1e6)+(questCounts.get('sheaf.sleep')||0);
 const rooms=[
  {name:'Willow',x:-3.715,tint:0x426947,cost:4,icon:'linen',detail:'Green wool and a deep washbowl.'},
  {name:'Swallow',x:-.39,tint:0x355376,cost:5,icon:'candle',detail:'A writing desk beneath the middle window.'},
  {name:'Cooper',x:2.923,tint:0xa44328,cost:3,icon:'bag',detail:'Rust linen and a rack for a pack.'}
 ];
 const left=q=>max(0,(questCounts.get(q.id)||0)-clock())/hours;
 const signed=q=>left(q)>0;
 // The old linen press occupies the narrow end of the landing.
 const cream=cloth(0xece1c3),golden=cloth(0xe7b14e);
 sheafShelf(loft,1.083,1.731,PI/2,(shelf,i)=>{
  for(let j=0;j<4;j++)for(const s of [-1,1]){
   const y=.061+j*.11;
   box(shelf,j===3&&i?cloth(0x446163):cream,s*.439,y,0,.733,.105,.411);
   box(shelf,j===3?golden:cloth(0x98482d),s*.599,y,.208,.056,.104,.013);
  }
 },oak,post);
 block(loft,1.083,1.731,.61,2.104,2.09);
 // A clear gallery runs past the back of the chimney. A step into any bay
 // reveals another room. Each doorway and bedspread share the same dye.
 box(a,cloth(0x8e482f),-.41,.014,-5.382,9.266,.019,1.121);
 for(const s of [-1,1])box(a,golden,-.41,.026,-5.382+s*.486,9.13,.01,.036);
 for(const u of [-2.046,1.26])wall(a,u,-8.984,.16,5.206);
 block(a,1.24,-10.865,.522,.546,2.944,true);
 for(const [j,q] of rooms.entries()){
  const {name,x,tint}=q;
  q.id='sheaf.'+name.toLowerCase();
  const dye=cloth(tint);
  const l=[-5.31,-2.046,1.26][j],h=[-2.046,1.26,4.52][j];
  const gap=.821,z=-6.381;
  wall(a,(l+x-gap)/2,z,x-gap-l,.151);
  wall(a,(h+x+gap)/2,z,h-x-gap,.151);
  arch(a,x,z,gap*2,0,name,tint,true);
  sheafLatch(r,q,z,signed,oak,post,iron);
  const side=j===1?-1:1,across=j===2;
  const u=x+(across?0:-side*.696),v=across?-10.52:-9.484;
  const runner=group(a,x+(across?0:side*.462),0,across?-8.258:-8.912),length=across?2.667:3.966;
  box(runner,dye,0,.016,0,.921,.022,length);
  for(const s of [-1,1])box(runner,golden,0,.031,s*(length/2-.224),.899,.012,.082);
  const bed=group(a,u,0,v,across?-PI/2:0);
  const inside=v=>{
   const dx=v.x-r.p.x,dz=v.z-r.p.z;
   return abs(dx*r.p.c-dz*r.p.s-x)<1.449&&dx*r.p.s+dz*r.p.c<z-.141&&greenShelter(v)===r.shell;
  };
  registerBed(bed,q.id,.593,.979*side,{
   label:'Sleep in '+name,range:1.101,eye:[1.692*side,1.785,-.162],target:[0,.827,-.048],
   available:v=>signed(q)&&inside(v)
  });
  const point=interact(a,x+(across?0:side*.282),across?v+.979:v,1.101,name+' · Book downstairs',()=>{
   displayMessage('The Gilded Sheaf','Sign the register beside the supper table to take this room. Your own room by the stairs is always yours.',5);
  });
  point.upstairs=true;point.available=v=>!signed(q)&&inside(v);
  block(a,u,v,across?2.379:1.329,across?1.329:2.379,.683);
  box(bed,oak,0,.236,0,1.275,.326,2.284);
  for(const s of [-1,1]){
   box(bed,post,s*.591,.511,-1.123,.111,1.022,.114);
   ball(bed,brass,s*.591,1.036,-1.123,.085,.088,.085,rough);
  }
  box(bed,pine,0,.687,-1.127,1.141,.507,.123);
  box(bed,cream,0,.467,0,1.223,.188,2.181);
  ball(bed,cream,.017,.599,-.767,.471,.131,.239);
  box(bed,dye,0,.581,.36,1.322,.097,1.534);
  for(const v of [-.271,.887])box(bed,golden,0,.637,v,1.332,.023,.081);
  surface(bed,dye,14,2,(u,v)=>[side*(.66+v*.046),.625-v*(.279+.031*sin(8*u)),1.126-1.511*u]);
  shaped(bed,plane,sheafLinen(),0,.641,.293,.414,.516,1,false).rotation.x=-PI/2;
  const tx=x+(across?-1.132:.692*side),tz=across?-8.344:-11.019;
  const table=group(a,tx,.867,tz,across?PI/2:0);
  block(a,tx,tz,across?.638:1.253,across?1.253:.638,.896);
  box(table,pine,0,-.071,0,1.257,.137,.667);
  for(const s of [-1,1])box(table,post,s*.481,-.501,0,.129,.748,.546);
  candle(table,.454,0,-.046);
  if(j===0){
   // A half-tester, valance and embroidered hanging over the pillow.
   for(const s of [-1,1])box(bed,oak,s*.591,1.493,-1.123,.086,1.204,.094);
   box(bed,post,0,2.104,-.523,1.434,.118,1.419);
   for(const [u,v,yaw] of [[0,.209,0],[-.719,-.521,-PI/2],[.719,-.521,PI/2]]){
    const valance=group(bed,u,2.164,v,yaw);
    const fall=(i,k)=>[(i-.5)*1.451,-(.252+.04*cos(i*TAU*5))*k,.022*sin(i*TAU*11)+.04];
    surface(valance,dye,35,3,fall);
    surface(valance,golden,35,1,(i,k)=>{
     const p=fall(i,.712+k*.142);p[2]+=.01;return p;
    });
   }
   shaped(bed,plane,sheafLinen(),0,1.544,-1.14,.873,.988,1,false);
   rod(table,0xd3c492,-.145,.097,0,.192,.191,.29,10);
   rod(table,0x729ba8,-.145,.191,0,.271,.007,.271,10);
   const rail=group(a,x+1.588,1.572,-9.752,-PI/2);
   for(const s of [-1,1])box(rail,brass,s*.402,0,.083,.047,.061,.227);
   box(rail,oak,0,0,.184,.988,.05,.05);
   const towel=(i,j)=>[(i-.5)*.597,-.798*j+.044,.198+.031*sin(6*PI*i)+j*.034];
   surface(rail,cream,16,2,towel);
   for(const y of [.786,.854])surface(rail,dye,16,1,(i,k)=>{
    const p=towel(i,y+k*.041);p[2]+=.012;return p;
   });
  }else if(j===1){
   // The warmer side of the flue is the scribe's room. Bess leaves a
   // quill, an unfinished route map and a few old copybooks here.
   townBook(table,-.116,0,0x294235);
   rod(table,iron,.404,.088,.184,.092,.183,.068,8);
   beam(table,ivory,[.398,.134,.185],[.292,.517,.246],.012,.011,4);
   ball(table,cream,.321,.442,.224,.051,.157,.019,rough).rotation.z=.28;
   const desk=group(a,x-1.538,1.633,-9.473,PI/2);
   box(desk,oak,0,0,0,1.694,1.161,.084);
   box(desk,cream,0,0,.061,1.481,.949,.018);
   for(const s of [-1,1])for(const k of [-1,1])
    ball(desk,brass,s*.651,k*.381,.084,.027,.027,.019,rough);
   for(let i=0;i<8;i++){
    const dot=i=>[(i-4)*.151,.123*sin(i*1.17),.083];
    beam(desk,0x336267,dot(i),dot(i+1),.029,.025,4);
    if(i===2||i===6)box(desk,0x96432f,...dot(i),.103,.106,.019).rotation.z=.458;
   }
   box(desk,post,0,.663,.064,1.888,.084,.309);
   for(let i=0;i<8;i++)box(desk,i%3?dye:0x9a4438,-.634+i*.114,.86,.072,.097,.294+.051*cos(i),.212);
   const seat=group(a,x-.823,0,-10.177);
   box(seat,dye,0,.451,0,.529,.146,.467);
   for(const s of [-1,1])box(seat,post,s*.187,.192,0,.079,.401,.398);
   block(a,x-.823,-10.177,.522,.465,.524);
  }else{
   // A bed across the end wall leaves the most floor space for baggage.
   for(let i=0;i<2;i++)box(table,cream,-.106,.054+.113*i,0,.65,.108,.381);
   const rack=group(a,x+1.414,0,-8.553,-PI/2);
   for(const s of [-1,1])box(rack,post,s*.576,.357,.191,.121,.724,.409);
   for(const v of [.097,.269,.443])box(rack,pine,0,.719,v,1.442,.081,.116);
   block(a,x+1.201,-8.553,.534,1.471,.737);
   const roll=group(rack,-.189,.972,.294);
   rod(roll,cloth(0xb78d51),0,0,0,.208,.804,.213,9).rotation.z=PI/2;
   for(const s of [-1,1])rod(roll,post,s*.272,0,0,.217,.079,.217,9).rotation.z=PI/2;
   const pegs=group(a,x+1.419,1.714,-7.42,-PI/2);
   box(pegs,oak,0,0,0,1.116,.152,.204);
   for(const u of [-.358,0,.358])box(pegs,iron,u,0,.145,.041,.051,.194);
   lamp(pegs,0,-.343,.206,1.153,false);
   for(const s of [-1,1]){
    const boot=group(a,x+1.148,0,-7.358+s*.299,-PI/2+.065*s);
    const hide=tim(0x714931);
    rod(boot,hide,0,.224,0,.107,.428,.121,8);
    rod(boot,dark,0,.441,0,.131,.086,.131,8);
    ball(boot,hide,0,.097,.085,.134,.111,.227,rough);
    box(boot,post,0,.047,.083,.225,.07,.421);
   }
  }
  // Weighted keys leave their hooks when a room is let.
  const key=q.hook=group(g,-4.95+.416*j,1.723,1.15);
  box(key,dye,0,.119,-.02,.228,.247,.037);
  box(g,brass,-4.95+.416*j,1.84,1.178,.036,.034,.17);
  ball(g,brass,-4.95+.416*j,1.84,1.266,.039,.037,.036,rough);
  hoop(key,brass,0,.063,.071,.071,.014);
  rod(key,brass,0,-.086,.072,.018,.194);
  box(key,brass,.028,-.162,.072,.074,.037,.039);
  pack(key,false);
 }
 // Registration stays outside both the supper aisle and the stair run.
 const desk=group(g,-4.492,1.003,1.442);
 block(g,-4.492,1.442,1.412,.819,1.023);
 box(desk,post,0,-.539,0,1.354,.931,.751);
 box(desk,pine,0,-.056,0,1.452,.119,.841);
 for(const s of [-1,1])box(desk,oak,s*.638,.154,-.404,.115,2.307,.092);
 box(desk,post,0,.827,-.371,1.382,.41,.091);
 sheafPlate(desk,'Guest book',0,1.191,-.338,0,.551);
 townBook(desk,.11,.081);
 candle(desk,-.481,0,-.122);
 shaped(desk,plane,sheafLinen(),0,-.523,.381,.472,.664,1,false);
 animations.push((t,dt)=>{
  if(resting?.sleeping&&dt&&rooms.some(signed))
   questCounts.set('sheaf.sleep',(questCounts.get('sheaf.sleep')||0)+round(4e6*dt));
  if(g.visible)for(const q of rooms)q.hook.visible=!signed(q);
 });
 interact(g,-4.421,2.065,1.507,'Read the guest book',()=>{
  const ready=()=>{
   const keeper=npcs.find(n=>n.saveId==='green.bess');
   return keeper&&canTrade(keeper);
  };
  panel.querySelector('#lettings')?.remove();
  const page=document.createElement('section');page.id='lettings';
  page.setAttribute('aria-label','Rooms for hire');
  showPanel('lodgings','The Gilded Sheaf');
  const status=document.createElement('p');
  status.textContent='Your room by the stairs is paid for. Extra rooms are yours for 24 hours, including sleep.';
  page.append(status);
  for(const q of rooms){
   const row=document.createElement('div');row.className='offer';
   row.innerHTML=itemArt(q.icon)+'<div><strong>'+q.name+'</strong><small>'+q.detail+'</small></div>';
   const button=document.createElement('button');button.dataset.room=q.name;
   button.setAttribute('aria-label',signed(q)?q.name+' booked':'Rent '+q.name+' for '+q.cost+' crowns');
   button.textContent=signed(q)?Math.ceil(left(q))+' h left':'Rent '+q.cost+' cr';
   button.disabled=signed(q)||!ready()||crowns<q.cost;
   button.onclick=()=>{
    if(!panel.open||lastPanel!=='lodgings'||!page.isConnected||!ready()||signed(q)||crowns<q.cost)return;
    crowns-=q.cost;questCounts.set(q.id,round(clock()+24*hours));q.hook.visible=false;q.lock();
    sound.effect('coins');closeDialog();
    displayMessage(q.name+' · 24 hours','Take your key upstairs and unlock '+q.name+' in the guest gallery.',5);
   };
   row.append(button);page.append(row);
  }
  const purse=document.createElement('p');
  purse.textContent=crowns+' crowns · '+(ready()?'Bookings close at ten tonight.':'Bess takes bookings from eight in the morning until ten at night.');
  page.append(purse);
  panel.querySelector('.sheet').append(page);panel.scrollTop=0;
  // A native dialog dispatches close asynchronously. Reopening immediately
  // must never expose an old price or a second set of purchase buttons.
  const watcher=new MutationObserver(()=>{
   if(!panel.open||!page.isConnected){watcher.disconnect();page.remove()}
  });
  watcher.observe(panel,{attributes:true,attributeFilter:['open']});
 });
}

// The same isolated simulation space as the Vale's walkable vaults.
// Only the Sheaf has a cellar in this village. As in Eldermere it occupies
// a separate height band over the pantry, with its own floor and walls.
const undercrofts=(()=>{
 const base=480;
 let cellar;
 const find=p=>cellar&&p?.y>=base-1&&p.y<base+11&&
  abs(p.x-cellar.x)<12&&abs(p.z-cellar.z)<10?cellar:undefined;
 function move(q,angle){
  clearInput();clearCombat();resetTravel();
  hero.body.position.copy(q);hero.body.rotation.y=angle;
  yaw=angle-PI;pitch=.12;
  travel(q);updateClimate(time,0);follow(0,true);
  updateAction();updateNavigation();sound.effect('door',q,true);
 }
 function touch(d,x,z,range,label,action){
  const spot=interact(d.root,x,z,range,label,action);
  spot.upper=true;spot.door=true;
  spot.available=p=>find(p)===d;
 }
 function view(camera){
  if(!cellar)return;
  cellar.root.visible=!!find(camera.position);
  if(!cellar.root.visible)return;
  sun.intensity=0;climate.ambient.intensity=.89;climate.fill.intensity=.2;
  climate.ambient.color.setHex(0x8eabbc);climate.ambient.groundColor.setHex(0x937763);
  world.fog.color.setHex(0x243239);world.fog.density=.027;
 }
 return {find,view,build(){cellar=sheafCellar(base,move,touch)},
  floor:p=>find(p)?base:undefined,
  altitude:p=>find(p)?cellar.level+p.y-base:p.y,
  camera(ray,target,want){
   if(ray.y>0)want=min(want,(base+3.05-target.y)/ray.y);
   return max(.14,want);
  }};
})();

// Outside the cellar, the atlas reports the actual depth below the pantry.
function sheafCellar(base,move,touch){
 const r=greenRooms.get('The Gilded Sheaf'),name='Sheaf Cellar';
 const {x,z}=r.at(-.39,-7.8);
 const g=group(world,x,base,z);
 const d={x,z,cellar:true,level:r.shell.base-3.67,root:g,key:'sheaf.cellar',
  cover:{name,base,h:3.74,paving:true,roof:'slate',kind:'vault'},walls:[],name};
 labels.set(name,d.key);
 g.name=name;g.visible=false;
 const stone=weatheredMaterial('stone',0xb3a99b),dark=weatheredMaterial('granite',0x867a6b);
 const oak=weatheredMaterial('timber',0xe8c59d),post=weatheredMaterial('timber',0xb29b84);
 const iron=metal(0x483e38);
 const block=(u,v,b,l,h)=>d.walls.push(roomBox(g,u,v,b,l,0,h));
 box(g,dark,0,-.132,0,9.529,.264,8.374);
 box(g,stone,0,3.713,0,9.529,.211,8.374);
 for(const s of [-1,1]){
  for(const [u,v,b,l] of [[4.64*s,0,.268,8.241],[0,4.027*s,9.473,.278]]){
   block(u,v,b,l,3.614);box(g,stone,u,1.807,v,b,3.614,l);
  }
  for(const v of [-3.637,-.807,1.679,3.63]){
   const u=4.293*s;
   box(g,dark,u,1.227,v,.465,2.454,.372);
   block(u,v,.465,.372,2.399);
   beam(g,dark,[u,2.231,v],[u*.7,3.129,v],.312,.299,4);
   beam(g,dark,[u*.7,3.129,v],[u*.39,3.481,v],.299,.297,4);
   box(g,dark,.865*s,3.48,v,1.802,.252,.397);
  }
 }
 for(const [u,v] of [[.06,1.653],[1.823,-.779],[-1.696,-.821]]){
  rod(g,iron,u,2.919,v,.021,.904);
  lamp(g,u,2.327,v,1.29,false);
  lampSpill(g,6.51,6.15,V(u,2.327,v),0xffb066);
 }
 // Rungs meet the ironbound hatch above. The step-off is outside the
 // return trigger, so one input never traverses both directions.
 const ladder=group(g,0,0,3.476,PI);
 ladder.rotation.x=-.158;
 for(let j=0;j<10;j++)box(ladder,oak,0,.241+j*.334,0,.939,.089,.092);
 for(const s of [-1,1])box(ladder,post,s*.473,1.836,0,.114,3.672,.133);
 block(0,3.55,1.061,.698,3.51);
 box(g,oak,0,3.559,3.146,1.571,.073,1.345);
 sheafPlate(g,'Pantry',-1.228,1.973,3.873,PI,.429);
 const entrance=interact(r.g,-3.891,-5.312,1.331,'Descend to the cellar',()=>move(V(x,base,z+1.831),PI));
 entrance.available=q=>greenShelter(q)===r.shell&&abs(q.y-r.shell.base)<.4&&!mount&&!aboard;
 entrance.furniture=true;
 touch(d,0,3.227,1.312,'Climb to the pantry',()=>{
  const q=r.at(-2.914,-5.312);
  move(V(q.x,q.y,q.z),r.p.angle+PI/2);
 });
 // Two stillages facing the aisle. Turned casks bear chalk marks above
 // the spigots. The upper tier rests between pairs of the lower casks.
 for(const s of [-1,1]){
  const rack=group(g,3.621*s,0,.347,-s*PI/2);
  block(3.621*s,.347,1.392,2.149,2.014);
  for(const k of [-1,1])box(rack,post,0,.163,k*.383,2.198,.219,.182);
  for(const [u,y] of [[-.519,.749],[.519,.749],[0,1.55]]){
   const cask=group(rack,u,y,.609);cask.rotation.x=-PI/2;
   barrelStock(cask,0,0,0,1.17);
   box(rack,brass,u,y-.15,.673,.091,.092,.213);
   rod(rack,brass,u,y-.204,.745,.042,.154);
   for(let j=0;j<(u<0?2:3);j++)box(rack,0xe5d6b3,u-.046+j*.067,y+.151,.613,.015,.103,.015).rotation.z=.22;
  }
  shadow(g,3.621*s,.347,2.61,3.13,.732);
 }
 // Delivery stock and preserves are separate from the slow casks. A
 // weathered rain sump catches seepage by the tally shelf.
 for(const u of [1.672,-1.671]){
  sheafShelf(g,u,-3.549,0,sheafCrocks,oak,post);
  block(u,-3.549,2.141,.674,2.11);
 }
 const tally=group(g,0,.931,-2.156);
 block(0,-2.156,2.144,.881,1.04);
 box(tally,oak,0,-.064,0,2.144,.13,.881);
 for(const s of [-1,1])for(const k of [-1,1])box(tally,post,s*.917,-.518,k*.304,.143,.826,.137);
 townBook(tally,-.101,.016);
 candle(tally,.691,0,.1);
 mealWare(tally,-.786,.07,true);
 touch(d,-.097,-1.681,1.389,'Read the cellar tally',()=>{
  displayMessage('A note in the margin','Send the sound apples up to Kit. Press the bruised ones before the frost. Leave the top cask until the miller’s next delivery.',6);
 });
 for(const s of [-1,1]){
  for(const j of [0,1])sheafCrate(g,s*(2.371+j*1.121),0,3.096,oak,post);
  sheafCrate(g,2.954*s,.699,3.096,oak,post);
  block(2.932*s,3.096,2.162,.873,1.416);
 }
 for(const v of [-1.798,-2.857])barrelStock(g,-3.625,v,0,1.136);
 block(-3.625,-2.34,1.124,2.157,1.178);
 box(g,dark,3.632,.291,-2.484,1.309,.581,1.427);
 box(g,0x596361,3.632,.594,-2.484,1.233,.039,1.317);
 for(const s of [-1,1]){
  box(g,stone,3.628+s*.589,.63,-2.484,.141,.201,1.4);
  box(g,stone,3.628,.63,-2.484+s*.65,1.289,.201,.137);
 }
 box(g,dark,4.169,1.348,-2.483,.761,.259,.26);
 box(g,0x879a99,3.817,1.011,-2.483,.041,.752,.049);
 block(3.684,-2.483,1.432,1.42,1.35);
 // The long-disused crocks below the springing of the vault carry fine
 // dusty webs. Keep their strands in the same static batch as the stone.
 for(const s of [-1,1]){
  const web=group(g,4.091*s,3.303,3.501,-s*.574);
  const ray=(j,v)=>[-s*cos(j*PI/12)*v*1.71,-sin(j*PI/12)*v*1.383,.029*cos(j*2.35)*v];
  const strand=(a,b)=>beam(web,0xb7b09c,a,b,.005,.005,3);
  for(let j=0;j<=6;j++){
   strand(ray(j,0),ray(j,1));
   if(j)for(const v of [.188,.438,.71,.887])strand(ray(j-1,v),ray(j,v));
  }
 }
 pack(g,false);
 return d;
}

// The bar keeps its original serving end beside Bess. The eastern return
// and stillage sit clear of her route from the kitchen and the stair foot.
function sheafTaproom(r,{table,obstacle,oak,post,iron,ware}){
 const {g}=r,brass=metal(0xe4b661);
 const bar=table(4.14,-.075,4.32,.81,1.08);
 box(bar,post,0,-.565,0,4.19,.99,.734);
 for(let j=-7;j<=7;j++)box(bar,oak,j*.287,-.561,.37,.073,.953,.064);
 for(const y of [-.941,-.15])box(bar,oak,0,y,.379,4.237,.103,.071);
 for(const x of [-1.832,-.621,.621,1.832])box(bar,brass,x,-.846,.497,.046,.048,.282);
 rod(bar,brass,0,-.846,.617,.031,3.911,.031,7).rotation.z=PI/2;
 for(let i=0;i<3;i++)ware(bar,i*.282-1.837,.086,i);
 candle(bar,-.86,0,-.087);
 candle(bar,1.819,0,.026);
 const turn=table(5.975,-1.167,.646,1.394,1.08);
 box(turn,oak,0,-.589,0,.581,.913,1.334);
 for(let i=0;i<3;i++)ware(turn,0,-.443+i*.338,i);
 // The drips gather in a beaten metal tray beneath two tapped barrels.
 const rack=table(4.64,-3.024,2.489,1.186,.76);
 for(const k of [-1,1]){
  const x=k*.542;
  box(rack,post,0,.052,k*.362,2.422,.11,.129);
  const cask=group(rack,x,.533,.497);cask.rotation.x=-PI/2;
  barrelStock(cask,0,0,0,1.025);
  box(rack,brass,x,.413,.63,.074,.078,.31);
  rod(rack,brass,x,.387,.741,.043,.194);
  box(rack,post,x,.514,.741,.189,.041,.067);
  rod(rack,iron,x,-.015,.728,.191,.034,.209,10);
  box(rack,oak,x,-.091,.627,.479,.106,.639);
 }
 box(rack,post,0,1.116,-.546,2.423,2.216,.099);
 box(rack,oak,0,1.105,0,2.471,.115,1.103);
 const shelf=group(rack,0,1.17,0);
 for(let i=0;i<7;i++)ware(shelf,.324*(i-3),.15,i);
 sheafPlate(rack,'House ale',0,1.677,-.443,0,.683);
 for(const x of [3.692,4.883,5.935]){
  const stool=group(g,x,0,1.041);
  obstacle(x,1.041,.404,.404,.644);
  for(const s of [-1,1])for(const k of [-1,1])
   beam(stool,post,[s*.204,0,k*.204],[s*.121,.594,k*.121],.071,.071,4);
  rod(stool,oak,0,.604,0,.269,.093,.259,10);
 }
 lamp(g,4.26,2.374,-.075,1.18,false);
 rod(g,iron,4.26,2.724,-.075,.017,.552);
 return bar;
}

// Two spare places face the working supper table. The other table has
// its own end chairs for travellers arriving between the two sittings.
function sheafDining(r,supper,{table,obstacle,loaf,oak,post,iron,ware}){
 const {g}=r,red=cloth(0x97432c),gold=cloth(0xe4b455);
 function chair(id,x,z,a){
  const item=group(g,x,0,z,a);
  obstacle(x,z,.49,.49,.928);
  box(item,oak,0,.414,0,.538,.089,.492);
  box(item,red,0,.47,0,.492,.039,.452);
  for(const s of [-1,1]){
   box(item,post,s*.213,.504,-.205,.071,1.008,.076);
   beam(item,post,[s*.233,.002,.221],[s*.194,.421,.178],.07,.062,4);
   box(item,oak,s*.201,.153,0,.057,.063,.389);
  }
  box(item,oak,0,.922,-.212,.553,.202,.084);
  box(item,gold,0,.916,-.256,.108,.107,.016).rotation.z=PI/4;
  seatInteraction(item,'sheaf.'+id,{offset:0,range:1.313,label:'Sit at the dining table',onSit(){
   // Look across the table from the aisle. The standard bench orbit
   // puts the camera in the drying wool or against the outer wall.
   yaw=r.p.angle+({hearth:-1.024,window:-2.332,green:1.026,field:.686,west:.376})[id];
   pitch=.327;zoom=2.61;
   follow(0,true);
  }});
 }
 for(const [id,z] of [['hearth',-1.219],['window',.113]]){
  chair(id,-4.18,z,PI/2);
  mealWare(supper,-.296,z);
  ware(supper,-.357,z+.377,0);
 }
 // A pegged rail dries the guests’ woollens above the benches.
 const rail=group(g,-5.127,1.992,-3.654);
 box(rail,post,0,0,0,4.924,.144,.123);
 for(let i=-3;i<=3;i++){
  const x=i*.705;
  rod(rail,oak,x,.018,.104,.038,.234,.041,7).rotation.x=1.21;
  if(i===1||i===-2)continue;
  const length=.83+.17*cos(i*7.13);
  const c=[0x47604d,0x966541,0xab7949,0x813e34,0x627869,0x8c4c39,0x4a575d][i+3];
  surface(rail,cloth(c),12,5,(u,v)=>[x+(u-.5)*(.103+.429*v),.07-length*v+.029*cos(u*13),.125+.035*sin(16*u)+.037*v]);
 }
 const t=table(-6.762,-.466,1.218,3.459);
 box(t,red,0,.012,0,.516,.02,3.514);
 for(const s of [-1,1]){
  box(t,gold,s*.217,.026,0,.023,.009,3.507);
  box(t,red,0,-.311,s*1.751,.516,.652,.022);
  shaped(t,plane,sheafLinen(),0,-.311,s*1.768,.443,.541,1,false).rotation.y=s<0?PI:0;
  chair(s===1?'green':'field',-6.762,-.466+s*2.323,s===1?PI:0);
  mealWare(t,0,s*1.387);
  ware(t,.338*s,s*1.379,1);
 }
 interact(g,-6.151,-.503,.965,'Share a meal',content.meal);
 chair('west',-7.879,-.472,PI/2);
 mealWare(t,-.353,0);
 ware(t,-.347,.416);
 loaf(t,.154,.694);
 candle(t,.215,.014,-.429);
 lamp(g,-6.762,2.391,-.466,1.26,false);
 rod(g,iron,-6.762,2.731,-.466,.017,.537);
}

// Washed linen and spare quilts occupy the ends of the wider gallery.
function sheafLinenRoom(loft,upper,oak,post,pine){
 for(const [x,z,a] of [[-6.831,-3.349,0],[4.53,3.459,PI]]){
  upper(x,z,2.139,.583,2.09);
  sheafShelf(loft,x,z,a,(row,i)=>{
   for(const s of [-1,1]){
    for(let j=0;j<=i;j++)box(row,cloth(j===1?0x36655c:0xffe6c6),.438*s,.073+j*.14,0,.713,.136,.455);
    box(row,pine,.433*s,.069,.235,.092,.047,.021);
   }
  },oak,post);
 }
}

// Work addresses stay stable for trade, danger and delivery. A resident
// may have a different home. These are tenancy arrangements, not kinship.
const greenAddresses={Dain:'Ash Bow',Cora:'Blue Jug',Finn:'Lark Cottage',Gerrit:'Two Keys',Tal:'Two Keys'};
// The leaf pivots and saved latches remain the same for every span.
// Dress both faces so the bracing still reads with the doors folded back.
function greenFreightDoor(leaf,s,w,kind){
 const byre=kind==='stable',barn=kind==='barn';
 const dark=tim(0x673f27),oak=tim(0xb3824b),steel=metal(0x433e39);
 const a=group(leaf,-s*w/2,0,0);a.scale.x=s;
 for(const f of [-1,1]){
  const z=f*.116;
  if(byre){
   for(let j=0;j<8;j++)box(a,j%2?0x487169:0x426660,(j-3.5)*w/8,.603,.068*f,w/8-.012,1.097,.026);
   for(const y of [.205,1.104,1.88,2.513])box(a,y<1.6?oak:dark,0,y,z,w-.027,.119,.081);
   beam(a,oak,[-w*.36,.971,z],[w*.394,.237,z],.081,.081,4);
   for(let j=0;j<4;j++)box(a,dark,(j-1.5)*.32,2.188,z,.247,.49,.038);
  }else if(barn){
   for(const y of [.247,1.609,2.661])box(a,oak,0,y,z,w-.024,.177,.067);
   for(const h of [.26,2.639])beam(a,oak,[-w*.391,1.609,z],[w*.421,h,z],.116,.116,4);
   for(const u of [-.429,.423])box(a,dark,u*w,1.446,z,.149,2.796,.092);
   for(const j of [.28,1.619,2.643])box(a,steel,w*.328,j,z+f*.044,.61,.117,.037);
  }else{
   for(let j=0;j<4;j++){
    box(a,steel,0,j*.724+.239,z,w-.063,.099,.061);
    for(let i=0;i<5;i++)box(a,0xb49b77,(i-2)*.266,j*.724+.239,z+.044*f,.055,.052,.044);
   }
   box(a,dark,.285,1.445,z-.021*f,.111,2.787,.048);
  }
 }
}
function greenLoadingDeck(g,D){
 // Transfer sacks from the side of a cart to dry boards above the mud.
 const a=group(g,4.025,-greenSill,D+1.092),post=tim(0x724329),oak=tim(0xbc874a);
 const b=solid(a,0,0,2.99,1.378,1.435);b.lowland=true;
 for(const s of [-1,1])for(const k of [-1,1]){
  box(a,post,s*1.29,.237,k*.478,.212,1.063,.237);
  box(a,0x897868,s*1.29,.648,k*.478,.387,.136,.433);
 }
 for(const s of [-1,1])box(a,post,0,.749,s*.475,2.98,.166,.197);
 for(let j=0;j<7;j++)box(a,j===1?post:oak,0,.887,(j-3)*.199,3.026,.117,.189);
 const k=streetKit;
 k.crate(a,1.09,.946,.119);k.sack(a,.39,.946,-.235);k.sack(a,.129,.946,.193);
 for(let j=0;j<5;j++)box(a,0xecc875,-.693+.057*j,.949,.23*sin(j*9),.088,.009,.031);
}

function croftStory(g,p,k,back){
 if(p.name==='Ash Bow'){
  if(back){
   k.logs(g,-.382,0,.026);k.crate(g,.282,0,0);
   k.pot(g,.279,.453,0,0x563832);
   return 'Short billets kept beside a little pot of pitch';
  }
  k.stool(g,.411,0,0);k.boots(g,-.112,0,.05);k.broom(g,-.581,0,0);
  return 'Dain’s soot-black boots left at the step';
 }
 if(p.name==='Blue Jug'){
  if(back){
   k.table(g,0,0,0);
   for(let j=-1;j<2;j++)k.pot(g,.411*j,.74,.069*cos(j*3),j===1?0xeee1bc:0x366291);
   return 'Two cobalt jugs and their pale sister drying in a row';
  }
  k.crate(g,-.29,0,0);k.pot(g,-.299,.453,0,0x284e77);
  k.basket(g,.295,0,.051,0x847e31);
  return 'Green plums and a blue pitcher on a turned box';
 }
 if(p.name==='Lark Cottage'){
  if(back){
   k.logs(g,.283,0,0);k.stool(g,-.425,0,0);
   for(let i=0;i<9;i++)box(g,0xe5ae72,-.421+.087*cos(i*3),.442+.013*(i%2),.079*sin(i*2),.101,.022,.028).rotation.y=i;
   return 'Slivers of pale wood on the chopping stool';
  }
  k.basket(g,-.445,0,.04);k.sack(g,.027,0,0);k.broom(g,.446,0,0);
  return 'A whisk broom and a little sack of gleanings';
 }
 if(back){
  k.pail(g,.485,0,.041);k.pail(g,.091,0,-.055);k.sack(g,-.397,0,0);
  return 'Two empty buckets lying in wait for the rain';
 }
 k.table(g,0,0,0);k.basket(g,-.321,.74,0,0xb35022);k.pot(g,.351,.74,0,0x6a8c68);
 return 'A gift of russets beside a green jar';
}

// A small hall with a slipped pitch, an end-on dairy cottage, a narrow
// reed roof and a tiled double lodging. The hearth below locates the flue.
const greenRoofs={
 'Ash Bow':     {along:false,rise:3.26,peak:-.81,flue:0,finish:'shakes',tint:0xdebf91,color:0x426b67,wall:0xe9c8a9},
 'Blue Jug':    {along:true,rise:3.18,peak:.24,flue:1.324,finish:'reeds',tint:0xffe6a3,color:0x416782,wall:0xfff8ea},
 'Lark Cottage':{along:false,rise:2.86,peak:.23,flue:-1.19,finish:'reeds',tint:0xe5bd80,color:0x994b37,wall:0xf4dfb9},
 'Two Keys':    {along:true,rise:3.37,peak:.54,flue:0,finish:'pantile',tint:0xe6b8a2,color:0x536846,wall:0xffeac8}
};
function croftProfile(p){
 const {rise,along,flue}=greenRoofs[p.name],ridge=p.h+rise;
 const stack=p.name==='Blue Jug'?[-p.w/2+.72,ridge+.78,flue]:[flue,ridge+.78,-p.d/2+.72];
 return {side:along,ridge,top:ridge+.78,stack};
}
// A shortened ridge opens a broad, sheltered brow over Dain's boot rail.
// The front hip cuts both slopes at the same fraction of each unequal run.
function ashBowRoof(g,p,near,tile,oak,split){
 const {peak,rise}=greenRoofs[p.name],{h}=p,W=p.w/2,D=p.d/2;
 const high=h+rise,front=D+.46,back=-front,cut=.62,end=front-2.28;
 const apex=[peak,high,end],tail=[peak,high,back];
 const tie=(a,b,r=.106)=>beam(g,oak,a,b,r,r,5);
 function face(material,points,uv){
  mesh(g,geo(points.flat(),points.length===3?[0,1,2]:[0,1,2,2,3,0],uv.flat()),material);
 }
 const hip=[],wall=[];
 for(const sign of [-1,1]){
  const run=W-sign*peak,x=sign*(W+.59),drop=rise*(run+.59)/run;
  const corner=[peak+sign*run*cut,high-rise*cut,front];
  const base=[x,high-drop,front],rear=[x,high-drop,back];
  hip.push(corner);
  const y=corner[1]+(front-D)*rise*cut/(front-end);
  wall.push([peak+sign*run*(high-y)/rise,y,D]);
  // UVs in metres keep the courses level all the way to the cut.
  const pts=[tail,apex,corner,base,rear];
  if(sign<0)pts.reverse();
  mesh(g,geo(pts.flat(),[0,1,2,0,2,3,0,3,4],pts.flatMap(([u,v,z])=>[z/3,-hypot(u-peak,v-high)/2.6])),tile);
  tie(apex,corner,.154);tie(corner,base);tie(base,rear,.142);tie(tail,rear);
  if(near){
   tie([sign*(W-.15),h,D+.04],[peak+sign*run*.57,h+rise*.43,D+.04]);
   tie([sign*(W-.15),h,-D-.04],[peak,h+rise,-D-.04]);
   for(let j=0;j<8;j++){
    const z=back+.31+j*.998;
    tie([sign*(W-.11),h-.104,z],[x,high-drop-.086,z],.081);
   }
  }
 }
 face(tile,[hip[0],hip[1],apex],[[0,0],[p.w*cut/3,0],[(W+peak)*cut/3,1.19]]);
 tie(...hip,.146);tie(tail,apex,.174);
 face(split,[[-W,h,D],[W,h,D],wall[1],wall[0]],[[0,0],[3,0],[2.25,1],[.5,1]]);
 face(split,[[W,h,-D],[-W,h,-D],[peak,high,-D]],[[0,0],[3,0],[1.7,1]]);
 if(!near)return;
 // Board over the old lime at the weather end. Leave an air slot above the tie.
 for(let i=0;i<6;i++){
  const y=h+.104+i*.187,q=1-(y-h)/rise;
  box(g,i===2?oak:split,peak*(1-q),y,D+.048,2*W*q,.175,.094);
 }
 box(g,oak,peak,h+.61,D+.11,1.39,.87,.13);
 for(let i=0;i<4;i++)box(g,split,peak,h+.32+i*.192,D+.235,1.25,.091,.293).rotation.x=.412;
 // Cantilever from the wall plate, clear of the door swing and footpath.
 const roof=group(g,.74,3.126,D+.722);
 box(roof,tile,0,0,0,5.86,.158,1.82).rotation.x=.306;
 box(roof,oak,0,-.339,.842,5.92,.17,.169);
 for(const x of [-2.646,-.612,1.631,2.695]){
  beam(roof,oak,[x,-.809,-.73],[x,-.391,.791],.117,.097,5);
  beam(roof,split,[x,.104,-.791],[x,-.37,.841],.103,.097,4);
 }
}
function croftExterior(g,p,near){
 const {name,w,d,h,entryX:e}=p,W=w/2,D=d/2;
 const {along,peak,finish,color,tint,wall:shade}=greenRoofs[name];
 const {ridge,top,stack}=croftProfile(p);
 const stone=weatheredMaterial('stone',0xd3c5a5),lime=weatheredMaterial('plaster',shade);
 const oak=tim(0x71442b),split=tim(0xb28152),tile=[tint,finish],reed=finish==='reeds',wide=name==='Two Keys',sides=[-1,1];
 const {width:clear,height}=greenEntry(p),k=streetKit;
 const doorTop=height+greenSill;
 const scarp=reed?.67:.43;
 if(!near)box(g,lime,0,(h-1)/2,0,w,h+1,d);
 else for(let j=0;j<4;j++){
  const face=group(g,0,0,0,j*PI/2),end=j%2?W:D,half=j%2?D-.238:W;
  const a=group(face,0,0,end);
  // One continuous framed reveal through both wall faces.
  function panel(l,r,b,t,m=lime){
   if(r>l&&t>b)box(a,m,(l+r)*.5,(t+b)*.5,-.119,r-l,t-b,.238);
  }
  const holes=[];
  if(!j){
   holes.push([e,clear,-1,doorTop,true]);
   if(wide)for(const side of sides)holes.push([3.81*side,.66,1.08,2.38]);
   else holes.push([e<0?W*.53:-W*.51,.733,1.15,2.33]);
  }else if(j===2){
   holes.push([wide||stack[0]<0?-W*.59:W*.59,.52,1.23,2.14]);
   if(wide)holes.push([W*.59,.44,1.28,2.36]);
   if(name==='Blue Jug')holes.push([1.764,.786,1.642,2.549]);
  }else holes.push([j===3?-.79:.31,wide?.51:.415,1.27,2.19]);
  let last=-half;
  const foot=name==='Blue Jug'?.85:.57;
  for(const [x,r,b,t,door] of holes.sort((u,v)=>u[0]-v[0])){
   panel(last,x-r,-1,foot,stone);panel(last,x-r,foot,h);
   panel(x-r,x+r,-1,min(foot,b),stone);panel(x-r,x+r,foot,b);panel(x-r,x+r,t,h);
   last=x+r;
   for(const s of sides)box(a,oak,x+s*(r+.069),door?t/2:(b+t)/2,-.088,.143,door?t:t-b+.25,.398);
   box(a,oak,x,t+.068,-.066,2*r+.41,.16,.431);
   if(door){
    box(a,stone,x,.009,.118,clear*2+.32,.165,.681);
    // Different paint, lintel and tiny brass device identify each home.
    box(a,color,x,t+.307,.114,1.17,.303,.107);
    for(let i=0;i<(wide?2:1);i++){
     const off=wide?i*.32-.16:0;
     box(a,metal(0xe5bc73),x+off,t+.31,.179,.147,.147,.032).rotation.z=PI/4;
    }
    if(wide||name==='Ash Bow')continue;
    const porch=group(a,x,t+.572,.486);
    box(porch,tile,0,0,0,2.31,.152,1.193).rotation.x=.227;
    for(const s of sides)beam(porch,oak,[.94*s,-.62,-.457],[.94*s,-.213,.41],.108,.104,4);
   }else{
    box(a,split,x,b-.051,-.02,r*2+.29,.131,.5);
    for(let i=0;i<2;i++){
     const pane=group(a,x,(t+b)/2,-.131+i*.01,i?0:PI);
     shaped(pane,plane,[0xfce6ae,'casement'],0,0,0,r*2,t-b,1);
    }
    for(const z of [-.21,-.055]){
     box(a,oak,x,(t+b)/2,z,.067,t-b,.055);
     box(a,oak,x,b+(t-b)*.62,z,r*2,.056,.055);
    }
    if(!j||wide)for(const s of sides){
     const u=x+s*(1.46*r+.184);
     box(a,color,u,(t+b)/2,.05,.83*r,t-b,.067);
     for(const v of [b+.188,t-.174])box(a,oak,u,v,.101,.88*r,.077,.064);
    }
   }
  }
  panel(last,half,-1,foot,stone);panel(last,half,foot,h);
  box(a,oak,0,h-.107,.018,half*2+.14,.206,.168);
  for(const s of sides){
   const u=s*(half-.081);
   box(a,oak,u,h/2,.016,.155,h,.162);
   if(j!==0||abs(u-e)>1.82)beam(a,oak,[u,h-1.11,.041],[u-s*.886,h-.096,.041],.107,.11,4);
  }
  if(name==='Ash Bow'&&j===3)for(let f=0;f<3;f++)box(a,split,half-1.07,.412+.142*f,.023,1.61,.12,.064);
 }
 if(name==='Ash Bow')ashBowRoof(g,p,near,tile,oak,split);
 else{
 const roof=group(g,0,0,0,along?PI/2:0),A=along?D:W,B=along?W:D;
 const eave=reed?.74:.53;
 for(const s of sides){
  const end=group(roof,0,0,B*s,s<0?PI:0);
  mesh(end,geo([-A,0,0,A,0,0,s*peak,ridge-h,0],[0,1,2],[0,0,A*.62,0,(A+s*peak)*.31,(ridge-h)*.31]),wide?tim(0xb2885b):lime,0,h,0);
  if(near){
   box(end,oak,s*peak,(h+ridge)/2,.045,.171,ridge-h,.11);
   for(const sign of sides){
    const l=A-sign*s*peak;
    beam(end,oak,[s*peak+sign*.44*l,h,.08],[s*peak,ridge-.49,.08],.137,.149,4);
    beam(end,split,[s*peak,ridge,.16],[sign*A,h,.16],.179,.191,4);
    if(wide)box(end,oak,sign*1.63,h+.46,.026,.153,.94,.13);
   }
  }
  const run=A-s*peak,slope=(ridge-h)/run,x=s*(A+eave),low=h-slope*eave;
  const span=hypot(x-peak,ridge-low);
  const a=group(roof,(x+peak)/2,(low+ridge)/2,0,-s*PI/2);
  // Local +z runs up the pitch. The eye sees the binding on the underside.
  a.rotation.order='YXZ';a.rotation.x=-atan2(ridge-low,abs(x-peak));
  box(a,tile,0,0,0,2*B+scarp*2,reed?.328:.219,span+.16);
  if(near){
   box(a,reed?0xb48546:oak,0,-.114,-span/2,2*B+scarp*2+.05,.159,.18);
   for(const edge of sides)box(a,reed?0xe0b065:split,edge*(B+scarp),0,0,.131,reed?.41:.242,span+.186);
   if(reed)for(let i=0;i<3;i++)box(a,[0xe6ca8b,'reeds'],0,.144,(i-1)*span*.278,2*B+scarp*2,.097,.358);
   for(let i=-Math.floor(B);i<=B;i++)box(a,oak,i,-.197,-span/2+.39,.119,.157,1.022);
  }
 }
 box(roof,reed?tile:oak,peak,ridge+.089,0,reed?.56:.35,reed?.348:.244,2*(B+scarp+.108));
 if(near&&reed)for(let i=-B;i<B;i+=.57)
  for(const s of sides)beam(roof,oak,[peak+s*.367,ridge-.094,i-.08],[peak-s*.179,ridge+.413,i+.078],.052,.063,4);
 }
 const [x,y,z]=stack;
 box(g,stone,x,(y+h)/2,z,.816,y-h+.2,.88);
 box(g,oak,x,y-.067,z,.942,.133,1.01);
 box(g,0x382921,x,y+.002,z,.533,.013,.567);
 if(near&&name==='Two Keys'){
  const awning=group(g,e,2.986,D+.436);
  for(const s of sides){
   box(awning,oak,s*1.266,-1.349,.459,.164,2.879,.168);
   box(awning,stone,s*1.266,-2.631,.459,.254,.772,.255);
   beam(awning,oak,[1.266*s,-.944,.461],[.613*s,-.272,.461],.129,.105,4);
   const flower=group(g,s*3.81,.964,D+.179);
   box(flower,oak,0,-.014,0,1.697,.273,.383);
   for(let j=-4;j<=4;j++){
    ball(flower,[0x658149,'leaves'],j*.179,.187,.055,.206,.164+.03*sin(j),.13,rough);
    if(j%2)ball(flower,s<0?0xd27d49:0xffe6c6,j*.179,.339,.08,.096,.082,.093,rough);
   }
  }
  box(awning,tile,0,.036,.217,3.294,.153,1.61).rotation.x=.247;
  box(awning,oak,0,-.247,.462,2.972,.181,.18);
 }
 if(near&&name==='Blue Jug'){
  const sill=group(g,W*.53,1.15,D+.228);
  box(sill,split,0,-.063,.026,1.69,.122,.342);k.pot(sill,.49,0,0,0x43698a);
  for(const i of [-1,0])k.pot(sill,i*.35,0,0,0x94713f);
 }
}

// A resident walks to the long side, then lies within the same frame.
// The hearth, stops and partitions all use the floor's own axes.
function greenDwelling(r,{table,obstacle,fire,ware,loaf,rug,oak,post,pine,iron,stone}){
 const {g,p,shell}=r,{name,w,d}=p,W=w/2,D=d/2,H=p.h-greenSill;
 const k=streetKit,{flue,color}=greenRoofs[name],cream=0xffefcf,red=0xae4934;
 const ash=name==='Ash Bow',blue=name==='Blue Jug',shared=name==='Two Keys';
 r.bedsByName=new Map();r.leisure=new Map();
 function sleep(who,x,z,face,walk,tint){
  const a=group(g,x,0,z,face);
  box(a,post,0,.233,0,1.215,.214,2.217);
  for(const s of [-1,1])for(const end of [-1,1]){
   const h=end===-1?.942:.608;
   box(a,oak,s*.535,h*.5,end*1.022,.127,h,.127);
   ball(a,oak,s*.535,h,end*1.022,.11,.11,.11,rough);
  }
  box(a,oak,0,.566,-1.061,1.064,.518,.089);
  box(a,cloth(0xe1bb85),0,.395,0,1.14,.161,2.058);
  ball(a,cloth(cream),0,.502,-.731,.504,.098,.249,rough);
  // Measure bands from the turned cuff to the foot. The same binding
  // follows the longer curve of the occupied cover in greenQuilt.
  const flax=cloth(0xe5ca9e),thread=cloth(0xc39656),wool=cloth(tint);
  const bands=[[0,.057,flax],[.068,.081,thread]];
  if(blue)bands.push([.718,.733,flax],[.744,.771,flax]);
  else if(shared)bands.push([.707,.741,thread],[.826,.838,flax]);
  else if(ash)bands.push([.79,.843,flax],[.856,.871,thread]);
  else bands.push([.626,.638,flax],[.653,.679,flax],[.694,.706,flax]);
  box(a,wool,0,.49,.333,1.162,.094,1.43);
  for(const [u,v,c] of bands)
   box(a,c,0,.54,-.382+1.43*(u+v)/2,1.162,.009,1.43*(v-u));
  // Turn over the rail before letting the long blue skirt fall. Keep
  // the trough of every fold outside the 607.5 mm timber half-width.
  for(const s of [-1,1])surface(a,wool,20,5,(u,v)=>{
   const hem=blue?.354:.192;
   const reach=min(1,v*3);
   return [s*(.58+.044*reach+.011*v*cos(23*u)),.537-v*(hem+.012*sin(13*u)),.283+s*1.33*(u-.5)];
  });
  const rec=solid(a,0,0,1.185,2.234,.82,false);
  rec.privateCot=who;
  r.bedsByName.set(who,{x,z,face,walk,height:.49,linen:{wool,bands}});
  return a;
 }
 function screen(x1,z1,x2,z2,wall=true){
  const dx=x2-x1,dz=z2-z1,l=hypot(dx,dz),h=wall?H-.19:1.75;
  const a=group(g,(x1+x2)/2,0,(z1+z2)/2,atan2(-dz,dx));
  const b=solid(a,0,0,l,.134,h);
  b.maxFeet=shell.base+h;b.minFeet=shell.base-.07;b.interiorWall=true;
  const n=Math.ceil(l/.29);
  for(let i=0;i<n;i++)box(a,wall?weatheredMaterial('plaster',0xffe6c6):i%2?oak:pine,(i+.5)*l/n-l*.5,h/2,0,l/n+.003,h,.115);
  for(const s of [-1,1])box(a,post,s*(l/2-.055),h/2,0,.125,h,.154);
  for(const y of [.137,h-.087])box(a,oak,0,y,0,l,.123,.193);
  if(wall)beam(a,oak,[-l*.42,.23,.06],[l*.42,h-.17,.06],.113,.09,4);
 }
 function evening(who,x,z,face,task){
  r.leisure.set(who,{seat:[x,z],face:p.angle+face,task});
 }
 function book(a,x,z){
  const b=group(a,x,.032,z,-.11);
  box(b,0x753827,0,-.013,0,.531,.04,.356);
  for(const s of [-1,1]){
   const leaf=group(b,s*.124,.029,0);leaf.rotation.z=s*.121;
   box(leaf,cream,0,0,0,.249,.036,.337);
   for(let j=0;j<6;j++)box(leaf,j===0?red:0x5c4235,0,.02,j*.041-.118,.178-.029*(j%3),.005,.014);
  }
 }
 // The polished head and pegs identify a musical instrument, even while
 // its owner is on the other side of the green making hinges.
 function fiddle(a,x,z,scale=1){
  const b=group(a,x,.081,z,.16);b.scale.setScalar(scale);
  for(const s of [-1,1]){
   ball(b,0xaf5629,s*.125,0,0,.194,.075,s<0?.232:.187,rough);
   box(b,0x542a16,.121,.073,s*.092,.093,.017,.024).rotation.y=s*.34;
  }
  box(b,0x71341c,.53,.044,0,.804,.062,.083);
  ball(b,0x894122,.966,.051,0,.09,.072,.062,rough);
  for(const s of [-1,1])for(const i of [0,1])ball(b,0x4b2d26,.78+.095*i,.059,s*.081,.024,.036,.055,rough);
  for(const s of [-1,0,1])box(b,0xf6d391,.314,.087,.024*s,1.13,.011,.009);
  box(b,oak,.191,-.056,.34,1.16,.045,.031).rotation.y=-.068;
 }
 function blueware(a,x,z,tint){
  const v=group(a,x,0,z);
  form(v,tint,[[0,.121,.121],[.091,.184,.184],[.256,.191,.191],[.367,.093,.104],[.476,.094,.1],[.499,.118,.108]],12);
  for(const y of [.123,.221])rod(v,cream,0,y,0,.197,.025,.197,12);
  hoop(v,tint,.163,.34,0,.091,.022,1.25);
  rod(v,0x302320,0,.495,0,.07,.01,.071,11);
 }
 function bird(a,x,z,tint){
  const b=group(a,x,.14,z);
  ball(b,tint,0,0,0,.173,.124,.097,rough);
  ball(b,tint,-.134,.119,0,.083,.086,.084,rough);
  rod(b,0xefa637,-.224,.117,0,.043,.115,.008,5).rotation.z=PI/2;
  for(const s of [-1,1]){
   ball(b,0x251d16,-.173,.14,s*.073,.018,.018,.018,rough);
   beam(b,tint,[.054,0,s*.089],[.244,.169,s*.237],.078,.021,5);
  }
 }
 function story(x,z,label,copy){
  const a=interact(g,x,z,1.32,label,()=>displayMessage(name,copy,5.5));
  a.croft=name;
 }
 // The rear walls take fittings, leaving the bed approaches open.
 function ledge(x,y,z,width,depth,angle=0){
  const a=group(g,x,y,z,angle);
  box(a,oak,0,-.038,depth/2,width,.076,depth);
  for(const s of [-1,1]){
   const u=s*(width/2-.117);
   box(a,post,u,-.197,.036,.085,.393,.072);
   beam(a,oak,[u,-.347,.027],[u,-.074,depth-.077],.064,.066,4);
  }
  return a;
 }
 function washStand(){
  // Below the sill, next to the pillow. The used cloth dries away
  // from the clean stack by the door.
  const a=ledge(-2.01,.944,-D+.238,1.11,.476);
  const basin=group(a,-.187,0,.235);
  rod(basin,metal(0x916238),0,.074,0,.139,.148,.22,14);
  rod(basin,0x537473,0,.151,0,.199,.007,.199,14);
  k.pot(a,.271,0,.176,0x437873);
  for(const x of [.107,.469])box(a,iron,x,-.046,.508,.038,.038,.115);
  beam(a,iron,[.065,-.047,.557],[.507,-.047,.557],.024);
  const towel=(u,v)=>[.165+.246*u,-.028-.521*v,.572+.026*sin(14*u)*v];
  surface(a,cloth(cream),14,4,towel);
  for(const v of [.723,.809])surface(a,cloth(color),14,1,(u,t)=>{
   const [x,y,z]=towel(u,v+t*.046);return [x,y,z+.004];
  });
 }
 function dairyWindow(){
  // A draw curtain shields the low bed from the stock path. Leave
  // the centre bright over the bedside drinking cup.
  const a=group(g,W*.59,1.23-greenSill,-D+.238);
  for(const s of [-1,1])box(a,oak,s*.594,1,.086,.061,.071,.218);
  beam(a,oak,[-.76,1,.174],[.76,1,.174],.033);
  for(const s of [-1,1]){
   const clothEdge=(u,v)=>{
    const draw=sin(PI*v);
    return [s*(.641-.293*u+.123*draw*u),1.015-1.228*v,.179+.047*cos(6*PI*u)*(1-.59*draw)];
   };
   surface(a,cloth(color),18,8,clothEdge);
   for(const v of [.558,.87,.914])surface(a,cloth(cream),18,1,(u,t)=>{
    const [x,y,z]=clothEdge(u,v+t*.025);return [x,y,z+.006];
   });
  }
  box(a,oak,0,-.049,.101,.857,.096,.222);
  const cup=group(a,.151,0,.112);
  rod(cup,color,0,.11,0,.07,.22,.094,10);
  rod(cup,0x393336,0,.221,0,.078,.004,.078,10);
  for(const y of [.086,.135])rod(cup,cream,0,y,0,.087,.017,.089,10);
  hoop(cup,color,.092,.122,0,.054,.014);
 }
 function millersBed(a){
  // A draught screen between the side window and Gerrit's bed. The
  // room side stays completely open to the late arrival from the hall.
  for(const x of [-.535,.535])box(a,oak,x,1.373,-1.022,.114,1.201,.114);
  box(a,oak,-.535,1.224,.369,.114,1.49,.114);
  box(a,pine,0,1.967,-1.022,1.203,.118,.145);
  box(a,pine,-.535,1.966,-.308,.143,.122,1.54);
  const fold=(u,v)=>[-.529+.034*cos(8*PI*u),1.922-v*1.285,-1.008+u*1.369];
  surface(a,cloth(0x863d32),24,2,fold);
  for(const v of [.094,.863])surface(a,cloth(0xe4b765),24,1,(u,t)=>{
   const [x,y,z]=fold(u,v+.036*t);return [x+.005,y,z];
  });
 }
 function bedtimeReading(){
  // Tal's books stay within reach of the headboard and out of the
  // passage to the shared table. A ribbon marks the unfinished one.
  const a=ledge(2.777,1.227,2.52,1.07,.286,PI/2);
  for(const i of [0,1]){
   const b=group(a,-.148,.053+.106*i,.139,i?.103:0);
   box(b,i?0x446353:0x874737,0,0,0,.397,.106,.25);
   box(b,cream,0,0,.017,.366,.069,.225);
   if(i)box(b,cloth(red),.063,-.033,.144,.045,.009,.101);
  }
  rod(a,metal(0xa87235),.281,.026,.148,.116,.052,.098,10);
  rod(a,cream,.281,.154,.148,.048,.216,.041,9);
  rod(a,0x2d1f15,.281,.272,.148,.009,.025,.009,5);
  // Only Tal passes this side of the partition. Leave the outer coat
  // on the first peg before reaching for the book.
  const pegs=group(g,2.777,1.776,1.156,PI/2);
  box(pegs,oak,0,0,.033,.948,.119,.078);
  for(const x of [-.24,.24])beam(pegs,oak,[x,0,.061],[x,.064,.209],.032);
  const fold=(u,v)=>[.24+(u-.5)*(.103+.598*sin(v*1.65)),.057-v*1.292,.143+.042*cos(8*u*PI)];
  surface(pegs,cloth(0x405e4e),24,8,fold);
  surface(pegs,cloth(0xd0a457),24,1,(u,v)=>{
   const [x,y,z]=fold(u,.932+.022*v);return [x,y,z+.004];
  });
 }
 function larkShutter(){
  // The carver fitted a sliding board beside the tiny window. Repeat
  // the feather cut on the shutter and the linen box lid.
  const a=group(g,W*.59,1.23-greenSill,-D+.238);
  for(const x of [-1.226,.592])box(a,post,x,.46,.061,.099,1.116,.132);
  for(const y of [-.053,.969])box(a,oak,-.313,y,.101,1.933,.097,.097);
  for(const x of [-.978,-.792,-.606,-.42,-.234])
   box(a,pine,x,.457,.089,.178,.951,.047);
  for(const y of [.133,.782])box(a,post,-.606,y,.137,.936,.115,.05);
  for(const s of [-1,1])for(let i=0;i<4;i++)
   box(a,oak,-.606+.102*s,.297+i*.102,.119,.213,.041,.018).rotation.z=s*.46;
  hoop(a,iron,-.252,.44,.155,.05,.016,1.27);
  box(a,iron,-.252,.497,.13,.031,.038,.06);
 }
 fire(flue);
 r.station(0,-.38,PI,'home');
 if(ash){
  screen(-1.266,-D+.238,-1.266,.32);screen(-1.266,2.18,-1.266,D-.238);
  sleep('Dain',-W+.904,-1.63,0,[-W+2.196,-.86],0x246968);
  washStand();
  const rack=table(-2.87,2.571,1.84,.732,.613);
  k.boots(g,-2.86,0,1.98);k.basket(rack,-.271,0,.03);
  for(let i=0;i<3;i++)box(rack,i!==1?color:cream,.522,.052+i*.097,0,.602,.1,.521);
  const a=table(2.716,-2.413,1.99,.936);fiddle(a,-.314,-.134);
  ware(a,-.762,.18,2);rug(-.443,.888,1.433,2.44);
  k.stool(g,3.54,0,-1.362);
  const food=table(3.488,.69,.746,1.959,.887);
  loaf(food,.043,.537);k.pot(food,-.05,0,-.36,0x87623c);
  evening('Dain',2.45,-1.408,PI,'Restringing a fiddle');
  story(2.572,-1.16,'Inspect the fiddle','A curve of ash, rubbed bright under the chin. Dain has wound a new string onto one peg.');
 }else if(blue){
  screen(1.43,-D+.239,1.43,-.41);
  screen(1.43,1.31,W-.23,1.31,false);
  sleep('Cora',2.618,-1.97,-PI/2,[2.666,-.806],0x374f83);
  dairyWindow();
  // A corner bench takes light from the back and the side. The high
  // sill clears the tallest jug. Cora works at the lower, central board.
  const b=table(-1.764,-D+.788,2.887,.918,.89);
  for(let i=-1;i<=1;i++)blueware(b,.87*i,i===0?.146:-.052,i===1?0x9d6943:color);
  for(let j=0;j<2;j++){
   const pen=group(b,.337+j*.095,.027,.169,.133-.034*j);
   box(pen,oak,0,0,0,.044,.038,.324);
   box(pen,j?color:cream,0,0,-.183,.047,.042,.063);
  }
  const rack=table(-W+.682,-.892,.722,2.056,.647);
  box(rack,pine,0,.529,0,.683,.076,1.982);
  for(const z of [-.897,.897])box(rack,post,-.218,.264,z,.084,.542,.119);
  for(const j of [-1,0,1]){
   k.pot(rack,0,0,.603*j,j===-1?color:0xb76a4a);
   k.pot(rack,0,.567,.603*j,j?0xdda864:color);
  }
  const ledge=table(2.719,2.136,1.892,.687,.47);
  k.basket(ledge,-.418,0,0);k.pail(ledge,.411,0,0);
  k.boots(g,.804,0,2.124);
  // A turned and stitched mat faces the fire instead of the door.
  for(let i=0;i<8;i++)box(g,i%3?color:cream,-.544,.018,.532+.142*i,2.339-.018*cos(i),.022,.141);
  evening('Cora',-1.764,-D+1.665,PI,'Painting a pitcher');
  story(-1.764,-D+1.693,'Inspect the blue jugs','Two finished pairs of stripes. The last jug still waits for the brush beside it.');
 }else if(shared){
  for(const s of [-1,1])solid(g,p.entryX+1.266*s,D+.895,.207,.207,2.822);
  // Separate end chambers. Enter the west room through the front bay
  // and the east room from the hearth end of the common hall.
  screen(-2.72,-D+.238,-2.72,.69);screen(-2.72,2.31,-2.72,D-.238);
  screen(2.72,-D+.238,2.72,-2.63);screen(2.72,-.97,2.72,D-.238);
  millersBed(sleep('Gerrit',-4.873,-1.496,0,[-3.717,-1.51],0x993c2b));
  sleep('Tal',4.156,2.513,PI/2,[4.173,1.339],0x5b6d38);
  bedtimeReading();
  const west=table(-4.352,2.866,1.935,.86,.682);
  k.basket(west,-.431,0,0);bird(west,.34,-.03,0x9d6127);
  const east=table(4.962,-1.562,.726,2.412);
  book(east,.034,-.483);k.pot(east,0,0,.511,0x3e735b);
  const a=table(1.479,.009,1.012,1.623,.739);
  for(let i=0;i<6;i++)for(let j=0;j<6;j++)box(a,(i+j)%2?0xe7bd81:0x6e3a23,(i-2.5)*.136,.021,(j-2.5)*.136,.136,.038,.136);
  for(const [x,z,c] of [[0,0,0],[1,1,1],[0,2,1],[4,2,0],[5,4,0],[3,5,1],[4,0,0]]){
   rod(a,c?cream:0x251d15,(x-2.5)*.136,.064,(z-2.5)*.136,.053,.048,.041,8);
  }
  ware(a,.155,-.643);ware(a,-.151,.629,1);
  rug(-1.405,-.351,1.405,2.468);
  for(const z of [-1.381,1.381])k.stool(g,1.502,.01,z);
  evening('Gerrit',1.494,1.381,PI,'Considering a move');
  evening('Tal',1.51,-1.381,0,'Watching the board');
  story(.607,.005,'Inspect the board','Two cups, seven counters. A pale piece has reached the far side.');
 }else{
  screen(-.017,-.927,-.017,-D+.224,false);
  screen(.003,-.904,1.11,-.904,false);
  sleep('Finn',1.592,-2.14,-PI/2,[2.156,-1.106],0xa47334);
  larkShutter();
  // The foot of Finn's bed just leaves room for a narrow linen box
  // against the screen. Its lid carries carved feather marks.
  const chest=group(g,.276,0,-2.141);
  box(chest,oak,0,.359,0,.354,.718,1.092);
  box(chest,pine,0,.746,0,.39,.069,1.136);
  for(const z of [-.4,.4])box(chest,iron,0,.772,z,.364,.029,.048);
  for(const s of [-1,1])for(let i=0;i<4;i++)
   box(chest,post,.064*s,.784,(i-1.5)*.138,.139,.015,.037).rotation.y=s*.49;
  const a=table(-2.516,.91,.716,2.251,.877);
  for(let i=-1;i<=1;i++)bird(a,.024,i*.621,i===1?0xac682e:0xd19243);
  for(let i=0;i<9;i++)box(a,cream,.19+.035*cos(i*7),.018,.34+.074*sin(i*3),.104,.024,.014).rotation.y=i*.72;
  k.logs(g,2.505,0,2.537);k.boots(g,-2.383,0,2.556);
  evening('Finn',-1.534,.857,-PI/2,'Whittling a lark');
  story(-1.517,.78,'Inspect the little flock','Three larks from the same scrap of pear wood. One has yet to find its voice.');
 }
}
function atGreenHearth(n,rest,t){
 const {parts,chest,head,tool}=n.rig;
 if(tool)tool.visible=false;
 if(n.address==='Two Keys'){
  seatRig(n,.44/n.body.scale.y+.122);
  n.body.rotation.y=rest.face;
  const turn=n.name==='Tal'?0:PI;
  const reach=smooth(.28,.99,sin(t*.72+turn));
  chest.rotation.set(.16+.245*reach,0,0);
  head.rotation.set(.336+.08*cos(t+turn),.27*sin(t*.71+turn),.014);
  parts[0].upper.rotation.set(-.31,0,-.13);parts[0].lower.rotation.x=-.96;
  reachWithHand(n,parts[1],.53+.227*reach,.91-.054*reach,chest.rotation.x);
  return;
 }
 if(n.chatEnd>t||n.body.position.distanceToSquared(hero.body.position)<1.17)return;
 n.body.rotation.y=rest.face;
 const wave=sin(t*(1.63+.073*n.slot)+n.slot),reach=rest.gesture!==false;
 chest.rotation.x=reach?.17+.057*wave:.035;
 head.rotation.set(.29+.069*wave,.19*cos(t*.85+n.slot),.03*wave);
 if(reach)for(const arm of parts){
  arm.upper.rotation.x=-.63+.14*arm.s*wave;
  arm.lower.rotation.x=-.527-.177*arm.s*wave;
 }
}

// Keep the central threshing floor and the cartway clear. Light goods
// go on the raised bench, wet work behind a separate washable screen.
function greenTradeBay(r,{table,obstacle,oak,post,pine,iron,stone}){
 const {g,p}=r,{kind}=p,k=streetKit,W=p.w/2,D=p.d/2,x=1.69-W,z=D-1.11;
 const milk=kind==='stable',count=kind==='warehouse',dust=kind==='windmill';
 const pale=0xffefcf,ash=0x332724;
 if(kind==='workshop'){
  // A low masonry quenching bath. Keep the water away from the hearth.
  const a=group(g,x,0,z-.316);
  obstacle(x,z-.316,2.14,1.052,.681);
  box(a,stone,0,.264,0,2.099,.528,1.03);box(a,0x345054,0,.54,0,1.861,.021,.842);
  for(const s of [-1,1]){
   box(a,stone,s*.993,.564,0,.137,.179,1.028);
   box(a,stone,0,.564,s*.461,1.879,.179,.106);
   const v=group(a,.36,.689,0,.21);
   beam(v,iron,[s*.135,0,-.624],[-s*.073,0,.544],.048,.052,4);
   box(v,iron,-s*.071,0,.54,.097,.097,.139);
  }
  rod(a,iron,.347,.687,-.011,.052,.09);
  for(let i=0;i<5;i++){
   const h=.675+i*.257;
   for(const s of [-1,1])box(a,oak,s*.67,h,.907,.089,.073,.301);
   box(a,iron,-.098+.077*cos(i*3),h+.082,.887,1.973+.18*sin(i),.103,.091);
  }
  return;
 }
 if(count||milk){
  const edge=-W+(count?3.783:3.29),height=milk?1.64:2.534;
  const screen=group(g,edge,0,D-1.363);
  obstacle(edge,D-1.363,.193,2.309,height);
  for(let j=0;j<10;j++)box(screen,milk?0xede0c3:j%2?oak:pine,0,height*.5,(j-4.5)*.229,.115,height,.227);
  for(const s of [-1,1])box(screen,post,0,height*.5,s*1.117,.167,height+.073,.152);
  for(const y of [.22,height-.101])box(screen,oak,0,y,0,.18,.118,2.293);
  if(count){
   box(screen,0x28433d,.089,1.557,0,.036,.911,1.376);
   for(let j=0;j<6;j++)box(screen,pale,.109,1.602,(j-2.5)*.142,.011,.425,.032).rotation.x=j===4?.94:0;
  }
 }
 const a=table(x,z,dust?1.878:2.281,.895,milk?.761:.859);
 if(milk){
  k.pail(a,.746,0,-.08);
  for(let j=0;j<3;j++){
   rod(a,0xa84b29,j*.466-.805,.116,0,.189,.226,.221,12);
   rod(a,pale,j*.466-.805,.228,0,.194,.019,.212,12);
  }
  k.stool(g,x-1.021,0,z-1.07);
 }else if(count){
  k.crate(g,x-1.009,0,z-.992);
  for(let j=0;j<3;j++){
   const ledger=group(a,-.594,.057+j*.11,-.03,.15*sin(j*3.86));
   box(ledger,pale,0,0,0,.495,.094,.556);
   for(const s of [-1,1])box(ledger,0x764430,0,s*.044,0,.529,.022,.576);
  }
  box(a,pale,.38,.008,-.021,.716,.013,.559);
  for(let j=0;j<9;j++)box(a,ash,.309+.04*sin(j),.018,(j-4)*.042,.426+.064*cos(j),.008,.01);
  rod(a,ash,.893,.09,0,.079,.18,.065,8);
  beam(a,pale,[.889,.144,0],[.953,.531,.067],.027,.049);
 }else if(dust){
  k.sack(a,-.612,0,.004);
  rod(a,oak,.293,.109,.013,.374,.207,.371,16);
  rod(a,0xffe6ad,.293,.21,.013,.341,.007,.337,16);
  for(let i=0;i<8;i++)box(a,0xbaa371,.293,.217,(i-3.5)*.08,.637-.027*(i-3.5)**2,.007,.01);
 }else{
  k.basket(a,-.652,0,0,0xecc17e);
  for(let j=0;j<3;j++){
   const handle=group(a,.37,.056,.254*(j-1),.061*sin(j));
   rod(handle,pine,0,0,0,.054,1.288,.049,8).rotation.z=PI/2;
   for(const u of [.31,.378,.451])rod(handle,ash,u,0,0,.059,.044,.058,8).rotation.z=PI/2;
  }
  k.logs(g,x+1.749,0,z);
 }
}

// Columns give the ridge direction (true along the street), rise, wall,
// roof, ridge ends, entry and optional dormer positions as fractions of width.
const uplandLots={
 'V01.threshing-barn': [true,4.36,'board','reed','hip','shed'],
 'V01.thistle-farm':   [true,3.98,'lime','reed','fork','hood',[-.248,.248]],
 'V01.honeysuckle-farm':[false,4.88,'lime','reed','curl','porch'],
 'V01.barley-end':     [true,3.34,'board','reed','hip','shed',[.171]],
};

function uplandProfile(p){
 const lot=uplandLots[p.id];
 if(!lot)return null;
 const [side,rise,,roof,end]=lot;
 const ridge=p.h+rise;
 const crown=end==='curl'?1.31:end==='vent'?1.12:end==='fork'?.98:roof==='reed'?.54:.32;
 const stack=p.kind==='warehouse'||p.kind==='barn'?undefined:
  [(p.seed%2?1:-1)*.231*p.w,ridge+(p.seed%5)*.177+.46,-p.d*.207];
 if(p.town==='V01'&&stack){stack[0]=p.name==='Thistle Farm'?2.24:.057;stack[2]=-p.d/2+.72}
 return {side,ridge,top:max(ridge+crown,stack?stack[1]:0),stack};
}

// Use short cantilevers on the lanes that turn immediately at the door.
// Elsewhere the same plinth centres drive the visible posts and collision.
function uplandBounds(p){
 const entry=uplandLots[p.id]?.[5];
 if(!['porch','gable','brace'].includes(entry))return [];
 const brace=entry==='brace',gable=entry==='gable';
 const x=gable?1.52:p.w*.39;
 const z=p.d/2+(brace?.98:gable?1.43:1.19);
 const height=brace?p.h-.39:gable?2.82:p.kind==='warehouse'?3.26:2.68;
 return [[-x,z,.44,.44,height],[x,z,.44,.44,height]];
}

// Low boarded wings stop short of the entrance. Leave the full width of
// the double doors for carts at the store and the common room.
function porchWings(p){
 if(uplandLots[p.id]?.[5]!=='porch')return [];
 const edge=p.w*.39,opening=p.kind==='warehouse'?2.08:1.336;
 return [-1,1].map(s=>[s*(edge+opening)*.5,p.d/2+.694,edge-opening+.17,1.34,1.15]);
}

function raiseUpland(g,p,near){
 const profile=uplandProfile(p);
 if(!profile)return false;
 const {w,d,h,kind}=p,W=w/2,D=d/2,signs=[-1,1];
 const {side,ridge,stack}=profile;
 const [,,skin,roof,end,entry,dormers]=uplandLots[p.id];
 const straw=roof==='reed',loft=skin==='split',log=skin==='log',pit=p.town==='V03';
 const barn=kind==='warehouse'||kind==='barn';
 const inside=near&&p.town,green=inside&&p.town==='V01';
 const opening=null;
 const single=kind==='cabin'||kind==='thatch'||kind==='cottage';
 const r=green?greenEntry(p).width:opening?opening.width:barn?1.519:single?.698:.793,lintel=barn?2.885:2.315;
 const dark=weatheredMaterial('timber',pit?0x988889:0xa7998d);
 const oak=weatheredMaterial('timber',pit?0xe9d5c7:0xffe6bc);
 const pine=weatheredMaterial('floor',0xffe0b0);
 const stone=weatheredMaterial('stone',pit?0xc2bdbb:0xe9deca);
 const cut=weatheredMaterial('granite',pit?0xe7dcd5:0xffedcd);
 const iron=metal(0x342d2a),bronze=metal(0xe4af5e);
 const boards=[pit?0xb7afb3:log?0xe1ccad:0xebd2bb,'lapboard'];
 const body=skin==='stone'?stone:skin==='lime'?weatheredMaterial('plaster'):boards;
 const paint=cloth((pit?[0x87352d,0x33515a,0x84472b]:[0x457269,0x94492d,0x487044])[p.seed%3]);
 const cover=straw?[[0xffedc4,0xe9d09e,0xfffcde][p.seed%3],'reeds']:
  roof==='slate'?weatheredMaterial('slate'):[pit?0xb9aba6:0xdbbca2,'shakes'];
 const bar=(a,m,u,v,b=.16)=>beam(a,m,u,v,b,b,4);
 const sheet=(a,m,x,y,z,b,l)=>shaped(a,plane,m,x,y,z,b,l,1);
 const diamond=(a,m,x,y,z,b)=>{sheet(a,m,x,y,z,b,b).rotation.z=PI/4};
 const front=group(g,0,0,D);
 const pane=(a,x,y,b,l)=>{
  sheet(a,near?[(p.seed%2?0xffdb9c:0xffefcf),'casement']:0x49403b,x,y,.095,b,l);
  if(!near)return;
  box(a,skin==='stone'?cut:pine,x,y-l/2,.095,b+.22,.118,.292);
  box(a,dark,x,y+l/2,.092,b+.18,.135,.211);
 };
 // The carved bargeboards follow the flare of the thatch and continue
 // above the ridge in one piece. Taper both horns back into a tight scroll.
 function barge(a,s,points,z){
  const n=points.length-1;
  const edge=(u,v,t)=>{
   const i=round(n*u),[x,y,r]=points[i],b=points[max(i-1,0)],e=points[min(i+1,n)];
   const dx=e[0]-b[0],dy=e[1]-b[1],f=(v-.5)*r/hypot(dx,dy);
   return [s*(x-f*dy),y+f*dx,z+t];
  };
  const uv=(u,v)=>[v*.12,u*n*.31];
  surface(a,oak,n,1,(u,v)=>edge(u,v,0),true,uv);
  if(!near)return;
  surface(a,dark,n,1,(u,v)=>edge(u,v,-.172),true,uv);
  for(const k of [0,1])surface(a,dark,n,1,(u,v)=>edge(u,k,-.172*v),true,uv);
  surface(a,pine,n,1,(u,v)=>edge(u,.17+.105*v,.008),true,uv);
  for(const k of [0,1])surface(a,dark,1,1,(u,v)=>edge(k,u,-.172*v));
 }

 const half=side?D:W,length=side?W:D,rise=ridge-h;
 const hall=group(g,0,0,0,side?PI/2:0);
 const verge=straw?.78:.58,tip=length+verge,eave=1+verge/half;
 const hip=end==='hip'?1.86:0,cap=hip?.5*(1-verge/hip):0;
 const thickness=straw?.411:.215;
 // A steep upper pitch breaks into a gentler lower pitch. Beyond the
 // wall plate it flares again, keeping the side passages clear.
 const breakAt=straw?.56:.51;
 const pitch=t=>t<=.5?ridge-rise*breakAt*2*t:t<=1?h+rise*(1-t)*2*(1-breakAt):h-(t-1)*half*.44;
 const run=t=>tip-hip*max(0,1-2*t);
 const distance=hypot(half,rise);
 const steps=near&&straw?[0,.25,.5,.75,1,eave]:[0,.5,1,eave];
 for(const s of signs){
  const face=group(hall,0,h,s*length,s<0?PI:0);
  const pts=[0,0,0],tri=[],uv=[0,0];
  const outline=hip?[-1,-.5,-cap,cap,.5,1]:[-1,-.5,0,.5,1];
  for(const [i,t] of outline.entries()){
   const x=t*half,y=pitch(abs(t))-h;
   pts.push(x,y,0);uv.push(x/3,y/3);
   if(i)tri.push(0,i+1,i);
  }
  mesh(face,geo(pts,tri,uv),boards);
  const slope=(u,t,y)=>[s*half*t,pitch(t)+y,(u*2-1)*run(t)];
  // Separate faces keep a shadow beneath the cut edge of each course.
  for(let j=1;j<steps.length;j++){
   const from=steps[j-1],to=steps[j],lip=near&&straw&&to<=1?.102:0;
   surface(hall,cover,1,1,(u,v)=>slope(u,mix(from,to,v),thickness+lip*v),true,(u,v)=>{
    const t=mix(from,to,v);
    return [(u-.5)*run(t)*2/3,-t*distance/(straw?1.72:3)];
   });
   if(lip)surface(hall,[0xd6b787,'reeds'],1,1,(u,v)=>slope(u,to,thickness+lip*v),true,
    (u,v)=>[u*run(to)*2/3,v*.13]);
   if(near)for(const k of [0,1])surface(hall,cover,1,1,
    (u,v)=>slope(k,mix(from,to,u),v*(thickness+lip*u)),true,(u,v)=>[u*(to-from)*distance/2,v*.21]);
  }
  const fringe=near&&straw?round(length*5):1;
  surface(hall,straw?[0xf4cc87,'reeds']:dark,fringe,1,
   (u,v)=>slope(u,eave,thickness*v-(1-v)*(.039+.04*sin(57*u))),
   true,(u,v)=>[u*tip*.88,v*.31]);
  if(near){
   surface(hall,dark,1,3,(u,v)=>slope(u,[0,.5,1,eave][round(v*3)],-.012),
    true,(u,v)=>[v*distance/3,u*tip*.667]);
   for(let j=-1;j<2;j++)
    bar(hall,oak,[s*(half-.04),h-.05,j*length*.77],[s*(half+verge),pitch(eave)-.05,j*length*.77],.176);
  }
  if(hip){
   // The short hip starts above the loft light, closing the same cut
   // used for the ridge ends on the two long planes.
   const dy=pitch(.5)-ridge;
   for(const q of near?[0,thickness]:[thickness]){
    mesh(face,geo([0,rise+q,verge-hip,-half*.5,rise+dy+q,verge,half*.5,rise+dy+q,verge],
     [0,1,2],[half/6,hypot(hip,dy)/2,0,0,half/3,0]),q?cover:dark);
   }
   box(face,straw?cover:dark,0,rise+dy+thickness/2,verge,half+.12,thickness,.147);
   if(near)for(const k of signs){
    bar(face,oak,[0,rise+thickness,verge-hip],[k*half*.5,rise+dy+thickness,verge],.163);
    bar(face,oak,[k*half*.5,rise+dy+.117,verge+.053],[k*half,.082,verge+.053],.223);
    bar(face,oak,[k*half,.082,verge+.053],[k*half*eave,pitch(eave)-h+.094,verge+.053],.22);
   }
  }else{
   const y=rise+thickness*.5,t=thickness+.105;
   for(const k of signs){
    const points=[[-half*eave-.084,pitch(eave)-h+thickness*.5,t*.76],[-half,thickness*.5,t],
     [-half*.5,pitch(.5)-h+thickness*.5,t],[0,y,t]];
    if(end==='curl')points.push([.58,y+.676,.35],[.91,y+.858,.308],[1.17,y+.812,.281],
     [1.32,y+.612,.236],[1.26,y+.367,.181],[1.062,y+.285,.14],[.94,y+.443,.063]);
    if(end==='fork')points.push([.683,y+.661,.219]);
    if(near||end==='fork'||end==='curl')barge(face,k,points,verge+.124+k*.025);
   }
   if(near){
    diamond(face,dark,0,y,verge+.171,.42);
    diamond(face,bronze,0,y,verge+.183,.185);
   }
  }
  if(!near)continue;
  const span=pitch(cap)-h;
  box(face,dark,0,-.074,.042,half*2+.21,.284,.221);
  const canopy=entry==='gable'?4.727:entry==='hood'?4.01:0;
  const clear=!side&&s===1?max(.233,canopy-h):.233;
  const light=min(1.37,(span-clear)*.51);
  pane(face,0,clear+light/2,.95,light);
  const stop=span-clear-light;
  box(face,oak,0,span-stop/2,.055,.195,stop,.194);
  for(const k of signs){
   const x=k*half*.485,y=pitch(.485)-h;
   box(face,oak,x,y*.5,.014,.163,y,.173);
   bar(face,oak,[x,.045,.086],[k*.159,span*.747,.086],.163);
   bar(face,pine,[k*half*.784,.083,.086],[x,y*.68,.086],.106);
  }
 }
 const len=2*(tip-hip);
 if(end==='vent'){
  // A louvred smoke lantern above the mine and lumber roofs.
  const b=len*.57;
  box(hall,dark,0,ridge+.485,0,1.05,.84,b);
  for(const s of signs){
   if(near)for(const level of [.364,.589,.814]){
    box(hall,oak,s*.571,ridge+level,0,.213,.093,b+.03).rotation.z=s*.31;
   }
   bar(hall,cover,[0,ridge+1.156,0],[s*.866,ridge+.824,0],.148).scale.z=b+.49;
  }
 }else if(straw){
  // Round off the ridge roll, with short split-wood spars pinning the
  // first layer down. The ends sit inside the crossed bargeboards.
  const roll=rod(hall,cover,0,ridge+.272,0,.323,len+.042,.323,8);
  roll.rotation.x=PI/2;
  const uv=roll.geometry.attributes.uv;
  for(let i=0;i<18;i++)uv.setXY(i,uv.getX(i),uv.getY(i)*len/2);
  if(near){
   const count=max(2,round(len/1.53));
   for(let j=0;j<count;j++){
    const z=len*((j+.5)/count-.5);
    for(const s of signs)bar(hall,oak,[0,ridge+.589,z],[s*.574,pitch(.574/half)+.454,z],.081);
   }
  }
 }else box(hall,dark,0,ridge+thickness-.054,0,.31,.24,len+.12);

 // Small loft lights break up the long eaves. Take the sill height from
 // the host roof so each cheek dies into its pitch, even on the short hip.
 if(dormers)for(const x of dormers){
  const y=pitch(.716)+thickness+.057,b=.846,r=1.657,z=D*.716;
  const a=group(g,w*x,y,z),mat=straw?[0xd7b88c,'shakes']:cover;
  mesh(a,geo([-b,-.076,0,b,-.076,0,b,.874,0,0,r,0,-b,.874,0],[0,1,2,0,2,4,4,2,3],
   [0,0,.61,0,.61,.298,.305,.562,0,.298]),boards);
  pane(a,0,.537,.788,.796);
  for(const s of signs){
   surface(a,boards,1,1,(u,v)=>[s*b,v*.874,-u*z],true,(u,v)=>[u*z/3,v*.3]);
   surface(a,mat,1,1,(u,v)=>[s*(b+.138)*v,r+.109-v*.913,.235-u*(z+.235)],
    true,(u,v)=>[u*z*.38,1-v*.57]);
   if(!near)continue;
   bar(a,oak,[0,r+.081,.238],[s*(b+.115),.771,.238],.175);
   box(a,dark,s*(b-.067),.424,.049,.12,1.065,.16);
  }
  if(near)box(a,oak,0,.038,.071,2*b+.296,.121,.156);
 }
 if(stack){
  const [x,y,z]=stack;
  box(g,stone,x,(y+h)/2,z,.769,y-h,.692);
  if(near){
   for(const b of [.47,.104])box(g,cut,x,y-b,z,.923,.153,.825);
   box(g,0x211c1b,x,y,z,.523,.015,.481);
  }
 }
 if(near&&p.id==='V03.patched-cottage'){
  const patch=group(hall,-half*.704,pitch(.704)+thickness+.126,.742,-PI/2);
  patch.rotation.order='YXZ';patch.rotation.x=atan2(rise*2*(1-breakAt),half)-PI/2;
  for(let n=-2;n<=2;n++)box(patch,n%2?pine:oak,n*.283,.082*sin(n),0,.278,1.648,.102);
  bar(patch,dark,[-.733,-.518,.08],[.631,.523,.08],.124);
 }

 // Use the stone base to take up changes in grade. A log rests on two
 // half-laps. Its end grain is exposed on alternating courses at each corner.
 const level=loft?h/2:h,base=loft?level:skin==='stone'?0:pit?1.02:.53;
 if(green)greenWalls(g,p,body,stone);
 for(let i=0;i<4;i++){
  const b=i%2?d:w,z=i%2?W:D,angle=i*PI/2;
  const a=i?group(g,z*sin(angle),0,z*cos(angle),angle):front;
  const wall=(mat,y1,y2)=>surface(a,mat,1,1,(u,v)=>[b*(u-.5),mix(y1,y2,v),0],true,
   (u,v)=>[u*b/3,v*(y2-y1)/3]);
  if(!inside)wall(stone,-1.15,skin==='stone'?h:base);
  if(log&&near){
   if(!inside)sheet(a,dark,0,(h+base)/2,-.073,b,h-base);
   const count=round((h-base)/.37),dy=(h-base)/count;
   for(let j=0;j<count;j++){
    const length=b+((i+j)%2?.456:0);
    const y=base+(j+.5)*dy;
    const edge=v=>v===0||v===1?-.056:.073;
    splitLogs(a,j%4?oak:pine,length,y,dy,edge,
     (u,v)=>[v*dy/3+j*.126,u*length/3+j*.71],i?null:opening);
    if(length>b)for(const s of signs){
     surface(a,pine,1,3,(u,v)=>[s*length*.5,y+(v-.5)*dy,mix(-.214,edge(v),u)],true,
      (u,v)=>[u*.13,j*.171+v*.129]);
    }
   }
  }else if(!inside&&skin!=='stone')wall(body,base,h);
  const row=kind==='barracks'&&b>10;
  const x=b*(row?.319:i===0?barn?.31:.291:.254);
  for(const s of signs){
   if(!green)pane(a,s*x,barn?2.151:loft?1.505:1.75,barn?.834:min(1.094,b*.153),barn?.745:loft?1.054:1.202);
   if(loft)pane(a,s*x,level*1.479,1.22,1.406);
   if(!near)continue;
   if(!i&&!barn&&!loft&&!row&&skin!=='stone'&&b>=7){
    for(const k of signs){
     const wing=group(a,s*x+k*.524,1.75,.106,-k*.246);
     box(wing,paint,k*.195,0,0,.39,1.155,.079);
     for(const j of signs)sheet(wing,dark,k*.195,j*.374,.051,.376,.081);
    }
   }
   if(skin==='stone'||loft){
    for(let j=0;j<4;j++)box(a,cut,s*(b/2-(j%2?.24:.134)),.499+j*.542,.028,j%2?.513:.284,.472,.153);
   }else if(!log){
    const from=min(.81,base);
    bar(a,dark,[s*(b*.5-.065),h-1.024,.061],[s*(b*.5-1.085),h-.195,.061],.162);
    if(!i)box(a,oak,s*(barn?2.058:1.058),(from+h)/2,.049,.169,h-from,.174);
   }
  }
  if(!near)continue;
  if(i===0&&!loft&&skin!=='stone'){
   const run=W+.095-r;
   for(const s of signs)box(a,dark,s*(r+run/2),base,.04,run,.184,.198);
  }else if(skin!=='stone')box(a,dark,0,base,.04,b+.19,.184,.198);
  box(a,dark,0,h-.178,.033,b+.215,.187,.219);
  if(!log&&skin!=='stone')box(a,dark,-b/2+.033,(h+base)/2,-.03,.319,h-base,.319);
  if(i&&!log&&skin!=='stone')box(a,oak,0,(h+base)/2,.047,.163,h-base,.135);
  if(row){
   box(a,dark,0,2.528,.075,b,.134,.16);
   for(const s of signs){
    box(a,dark,s*b*.164,h*.495,.041,.203,h,.169);
    pane(a,s*b*.218,1.75,.874,1.202);
   }
   if(i)pane(a,0,1.755,1.13,1.177);
  }
 }

 // Plank doors with iron straps and cut-stone or timber jambs.
 const jamb=skin==='stone'||loft?cut:oak;
 const leaf=weatheredMaterial('floor',single?log?0xffdda7:0xd9b39a:pit?0xb8a394:0xeac292);
 if(!inside)sheet(front,near?leaf:dark,0,lintel/2,.116,2*r,lintel);
 if(near&&!inside){
  box(front,cut,0,.031,.131,2*r+.55,.145,.643);
  box(front,jamb,0,lintel+.079,.109,2*r+.751,.247,.371);
  if(single){
   // A high diamond light over one stout leaf. The farm doors also
   // split horizontally so a keeper can tend the yard over the latch.
   diamond(front,dark,0,1.696,.148,.536);
   diamond(front,[0xffdba0,'casement'],0,1.696,.159,.441);
   for(const y of [.312,1.084,2.067]){
    box(front,iron,-r*.52,y,.165,r*.957,.097,.049);
    diamond(front,bronze,-r*.063,y,.198,.087);
   }
   diamond(front,iron,.449,1.082,.175,.239);
   box(front,bronze,.434,1.082,.223,.181,.078,.099);
   if(kind==='thatch'){
    box(front,dark,0,1.229,.149,r*2,.087,.062);
    bar(front,oak,[-r+.04,.114,.163],[r-.031,.895,.163],.081);
   }
  }else box(front,dark,0,lintel/2,.145,.041,lintel,.064);
  for(const s of signs){
   const x=s*(r+.112);
   box(front,jamb,x,lintel/2,.098,.225,lintel,.307);
   if(jamb===cut){
    bar(front,cut,[x,lintel-.361,.166],[x-s*.501,lintel+.041,.166],.211);
    box(front,cut,x,.23,.09,.354,.438,.382);
   }
   diamond(front,jamb===cut?iron:pine,x,lintel-.106,.285,.125);
   if(single)continue;
   for(const y of [.458,lintel-.335]){
    box(front,iron,s*r*.688,y,.165,r*.76,.107,.04);
    diamond(front,iron,s*r*.309,y,.189,.147);
    diamond(front,bronze,s*r*.309,y,.201,.077);
   }
   diamond(front,iron,s*.185,1.088,.194,.192);
   box(front,bronze,s*.184,1.082,.235,.087,.148,.113);
   if(barn)bar(front,oak,[s*(r-.04),.245,.227],[s*.074,lintel-.241,.227],.133);
  }
 }
 const posts=uplandBounds(p);
 for(const [x,z,b,l,y] of posts){
  if(entry==='brace'){
   bar(g,oak,[x,.286,z],[x,y,D+.063],.278);
  }else{
   box(g,dark,x,y/2,z,.24,y,.24);
   if(near){
    const s=x>0?1:-1;
    bar(g,oak,[x,y-.687,z],[x-s*.794,y-.082,z],.161);
    bar(g,oak,[x,y-.812,z],[x,y-.08,z-.941],.154);
    for(const k of [.516,y-.709,y-.209])box(g,oak,x,k,z,.324,.134,.324);
    for(const k of [1.124,y-.474])diamond(g,pine,x,k,z+.133,.113);
   }
  }
  if(near)box(g,cut,x,-.352,z,b,1.47,l);
 }
 if(entry==='hood'||entry==='gable'){
  const long=entry==='gable',half=long?1.893:1.428,depth=long?1.817:1.29;
  const y=long?2.767:2.673,crown=y+(long?1.797:1.16);
  const back=side?min(-.02,-(crown-h+.19)*D/(rise*(2-2*breakAt))):-.046;
  const face=group(front,0,y,depth-.093);
  mesh(face,geo([-half,0,0,half,0,0,0,crown-y,0],[0,1,2],[0,0,half*.89,0,half*.445,(crown-y)*.5]),boards);
  box(front,dark,0,y,depth-.166,half*2,.184,.217);
  for(const s of signs){
   surface(front,straw?cover:[0xd0b394,'shakes'],1,1,(u,v)=>[s*half*v,mix(crown,y,v)+.092,mix(back,depth,u)],
    true,(u,v)=>[u*(depth-back)/2,1-v]);
   bar(front,oak,[0,crown+.04,depth],[s*half,y,depth],.249);
   if(!near)continue;
   box(front,dark,s*(half-.168),y-.026,depth/2,.197,.183,depth);
   if(!long)bar(front,oak,[s*1.191,2.007,.086],[s*1.191,y-.033,depth-.071],.169);
   bar(face,pine,[s*half*.73,.03,.127],[0,(crown-y)*.493,.127],.091);
   surface(front,dark,1,1,(u,v)=>[s*half*v,mix(crown,y,v)-.036,mix(back,depth,u)]);
   surface(front,oak,1,1,(u,v)=>[s*half,y+mix(-.036,.092,v),depth*u],true,(u,v)=>[v*.044,u*.62]);
  }
  if(near){
   box(face,oak,0,(crown-y)*.49,.149,.209,crown-y+.264,.193);
   diamond(face,paint,0,(crown-y)*.489,.254,.347);
   diamond(face,bronze,0,(crown-y)*.489,.263,.173);
  }
 }else if(entry!=='brace'&&p.id!=='V01.threshing-barn'){
  const wide=entry==='porch',b=wide?w*.863:barn?4.407:3.379,depth=wide?1.522:1.163;
  const y=wide?posts[0][4]:barn?3.288:2.624,mat=roof==='slate'?cover:[0xe6bf94,'shakes'];
  if(wide)for(const [x,z,width,depth] of porchWings(p)){
   const s=Math.sign(x),outer=s*w*.39,inner=x-s*(width/2-.085),railZ=D+1.191;
   box(g,dark,x,-.36,z,width,1.023,depth);
   if(barn){
    // Cross-stacked lengths of sawn timber under the loading canopy.
    for(let i=0;i<5;i++){
     box(g,i%2?oak:boards,x,.24+.169*i,z,width-.28-.11*(i%3),.15,1.055);
    }
    if(near)for(const k of signs)box(g,iron,x+k*width*.261,.58,z,.093,.912,1.091);
   }else{
    box(g,pine,x,.18,z,width+.059,.174,depth+.07);
    box(g,oak,inner,.652,railZ,.178,1.029,.184);
    for(const level of [.457,1.043]){
     bar(g,oak,[outer,level,railZ],[inner,level,railZ],.15);
     bar(g,oak,[outer,level,railZ],[outer,level,D],.15);
    }
    if(!near)continue;
    for(const k of [.33,.67])box(g,dark,mix(inner,outer,k),.744,railZ,.102,.592,.109);
    box(g,cut,inner,1.171,railZ,.221,.111,.227);
    if(pit)bar(g,oak,[outer,.469,railZ+.072],[inner,1.038,railZ+.072],.097);
   }
  }
  surface(front,mat,1,1,(u,v)=>[(u-.5)*b,y+.476*(1-v),depth*v],true,(u,v)=>[u*b/3,-v*.61]);
  box(front,dark,0,y-.042,depth,b+.155,.154,.172);
  for(const s of signs){
   const x=s*(b/2-.054);
   bar(front,oak,[x,y+.443,0],[x,y-.027,depth],.149);
   if(!wide&&near)bar(front,dark,[x,y-.644,.031],[x,y-.041,depth-.053],.121);
  }
 }
 return true;
}


// Gold, ivory and incised lines over a painted oak ground. Each panel is
// drawn once, then both faces use the same atlas cell in street batches.
const tradePanels=[
 [["The Gilded Sheaf"],"#215445","M54 90L73 65L46 44L51 39L68 55L59 33L65 32L76 54L77 32H83L84 54L95 32L101 33L92 55L109 39L114 44L87 65L106 90L81 95Z","M65 61L94 57L96 67L66 71Z","M70 87L78 73M81 91V74M92 87L84 72M71 66L89 62"],
 [["Flour House"],"#903126","M28 66C36 32 64 25 83 25C113 25 128 38 134 63Q137 86 83 88Q27 87 28 66Z","M46 57Q45 40 66 36L49 62ZM69 55Q65 34 90 31L72 58ZM93 54Q90 35 108 37L97 57Z","M35 69Q79 83 124 68M112 60L118 59"],
 [["Clapper Forge"],"#792d2a","M28 50H67V45H130V62L109 64Q91 77 116 84V91H56V84Q78 77 64 66Q39 65 28 50Z","M60 18L101 33L114 27L105 48L97 40L55 26Z M73 30L80 33L71 53L64 53Z M68 48H126V55H68Z","M65 60H101M74 81H95M45 31L38 27M48 40L35 41"]
];
const tradeColumns=6,tradeRows=Math.ceil(tradePanels.length/tradeColumns);
const boardRim=[[20,5],[140,5],[156,21],[156,91],[140,107],[20,107],[4,91],[4,21]];
function paintTradeBoards(){
 assets3.tradeBoards=texture(tradeColumns*160,tradeRows*112,c=>{
  const draw=worldRandom('oak boards');
  for(const [i,[names,colour,silhouette,highlights,cuts]] of tradePanels.entries()){
   c.save();c.translate(i%tradeColumns*160,floor(i/tradeColumns)*112);
   c.fillStyle='#372114';c.fillRect(0,0,160,112);
   const frame=new Path2D();
   for(const [x,y] of boardRim)frame.lineTo(x,y);
   frame.closePath();c.clip(frame);
   const varnish=c.createRadialGradient(77,34,8,83,56,94);
   varnish.addColorStop(0,colour);varnish.addColorStop(.64,colour);varnish.addColorStop(1,'#291619');
   c.fillStyle=varnish;c.fill(frame);
   c.strokeStyle='#ac6538';c.lineWidth=13;c.stroke(frame);
   c.strokeStyle='#532915';c.lineWidth=6;c.stroke(frame);
   c.save();c.translate(80,56);c.scale(.87,.825);c.translate(-80,-56);
   c.strokeStyle='#f0bd6d';c.lineWidth=2.2;c.stroke(frame);c.restore();
   const goldLeaf=c.createLinearGradient(0,14,9,92);
   for(const [s,tint] of [[0,'#fff0af'],[.47,'#e7a446'],[.65,'#ffd978'],[1,'#cf8033']])goldLeaf.addColorStop(s,tint);
   c.lineJoin=c.lineCap='round';
   for(const [path,tint] of [[silhouette,goldLeaf],[highlights,'#fff3c8']]){
    const shape=new Path2D(path);
    c.strokeStyle='#391c16';c.lineWidth=tint===goldLeaf?4:2;c.stroke(shape);
    c.fillStyle=tint;c.fill(shape);
   }
   if(names[0]==='The Gilded Sheaf'){
    const ear=new Path2D('M0 -3Q8 5 0 11Q-8 5 0 -3 M-9 4Q0 6 0 17Q-9 15 -9 4 M9 4Q0 6 0 17Q9 15 9 4 M-9 15Q0 17 0 28Q-9 26 -9 15 M9 15Q0 17 0 28Q9 26 9 15');
    for(let n=-2;n<=2;n++){
     c.save();c.translate(80+n*25,17+n*n*2.7);c.rotate(n*.432);
     c.strokeStyle='#6f3a18';c.lineWidth=1.6;c.stroke(ear);c.fill(ear);c.restore();
    }
   }
   if(cuts){c.lineWidth=2.7;c.strokeStyle='#592c18';c.stroke(new Path2D(cuts))}
   for(const x of [18,142]){
    c.save();c.translate(x,56);c.rotate(PI/4);
    c.fillStyle='#38201b';c.fillRect(-6,-6,12,12);
    c.fillStyle='#ebb15a';c.fillRect(-4,-4,8,8);
    c.fillStyle='#fff5cd';c.fillRect(-4,-4,4,4);c.restore();
   }
   for(let j=0;j<320;j++){
    c.fillStyle=j%3?'#220d0817':'#ffe99a1c';
    c.fillRect(draw(0,160),draw(0,112),draw(1,21),draw(.45,1.4));
   }
   for(const y of [41,76]){
    c.fillStyle='#26171261';c.fillRect(3,y,154,1.2);
    c.fillStyle='#f6d79c33';c.fillRect(3,y+1.2,154,1);
   }
   c.restore();
  }
 },false);
}

function hangTradeBoard(g,p,i){
 if(!assets3.tradeBoards)paintTradeBoards();
 const pier=p.kind==='guild',x=-p.w*(pier?.465:.4),y=min(p.h-.74,pier?3:2.85);
 // Cant the whole bracket slightly towards the street. The lowest board
 // clears the approach even at the fletcher's low eaves.
 const bracket=group(g,x,y,p.d/2+(pier?1.06:0),-PI/2-.155);
 bracket.scale.setScalar(min(pier?1.06:1,(y-2.04)/.801));
 const iron=metal(0x34282b),oak=weatheredMaterial('timber',0xe8c298);
 // Guild backplates reach down to the capital at the spring of the arch.
 const height=pier?.88:.448;
 box(bracket,oak,.049,-height/2,0,.202,height,.174);
 box(bracket,iron,.876,-.057,0,1.736,.071,.085);
 beam(bracket,iron,[.104,-.372,0],[.584,-.053,0],.06,.062,4);
 box(bracket,metal(0xd79853),1.753,-.072,0,.092,.092,.099).rotation.z=PI/4;
 const sign=group(bracket,1.124,-.489,0);
 for(const side of [-1,1])box(sign,iron,.292*side,.386,0,.047,.179,.061);
 const xy=boardRim.map(([u,v])=>[(u-80)*.0061,(56-v)*.0061]);
 const face=geo(xy.flatMap(([x,y])=>[x,y,0]),[0,2,1,0,3,2,0,4,3,0,5,4,0,6,5,0,7,6],
  boardRim.flatMap(([u,v])=>[(i%tradeColumns+u/160)/tradeColumns,1-(floor(i/tradeColumns)+v/112)/tradeRows]));
 for(const side of [-1,1])mesh(sign,face,[0xffffff,'tradeBoards'],0,0,side*.052).rotation.y=side<0?PI:0;
 for(const [j,[x,y]] of xy.entries()){
  const [a,b]=xy[(j+1)%xy.length];
  surface(sign,oak,1,1,(u,v)=>[mix(x,a,u),mix(y,b,u),.104*(v-.5)],true,(u,v)=>[u*.22,v*.054]);
 }
}

// A few trained stems on the brighter return walls. Keep them inside the
// narrow strip between the corner posts (wider at temples) and first sill.
const ivyCorners=new Set(['Wayside Chapel','Two Keys']);
function climbingIvy(g,p){
 const draw=worldRandom('wall ivy',p.seed),temple=p.kind==='temple';
 const side=.37*p.c+.43*p.s>0?1:-1;
 const wall=group(g,side*(p.w/2+.025),0,p.d/2,side*PI/2);
 const tint=[0x304c2e,0x446130,0x637b36,0x809143],leaves=tint.map(()=>[]),stems=[];
 const root=temple?.725:.544,phase=draw(0,TAU),height=draw(1.86,2.52),fork=floor(draw(3,8));
 function shoot(x,y,length,count,bend){
  for(let i=1;i<=count;i++){
   const t=i/count,u=x+side*(.056*sin(i*.88+phase)+bend),v=y+length/count+.029*sin(i*1.76+phase);
   stems.push(x-.014,y,0,x+.014,y,0,u+.009,v,0,u+.009,v,0,u-.009,v,0,x-.014,y,0);
   for(const k of [-1,1]){
    const r=draw(.15,.239)*(1-.35*t),a=k*draw(.3,1.52),along=k===1?1:draw(.19,.87);
    const leaf=(w,h,z)=>[mix(x,u,along)+r*(w*cos(a)+h*sin(a)),mix(y,v,along)+r*(w*sin(a)-h*cos(a)),z];
    const base=leaf(0,0,.002),l=leaf(-.68,.04,.019),m=leaf(-.31,.39,.042),end=leaf(0,1,.029);
    const n=leaf(.31,.39,.045),rgt=leaf(.68,.04,.017),list=leaves[floor(draw(0,3)+t*.89)];
    list.push(...base,...l,...m,...base,...m,...end,...base,...end,...n,...base,...n,...rgt);
   }
   if(i===fork&&count>8)shoot(u,v,length*draw(.27,.44),6,.044);
   x=u;y=v;
  }
 }
 shoot(side*root,.07,height,14,-.007);
 mesh(wall,geo(stems),0x554029);
 for(const [j,points] of leaves.entries())if(points.length)mesh(wall,geo(points),tint[j]);
}
function tradeDetail(g,p){
 const i=tradePanels.findIndex(([names])=>names.includes(p.name));
 if(i!==-1)hangTradeBoard(g,p,i);
 if(ivyCorners.has(p.name))climbingIvy(g,p);
}


// Physical addresses live for the whole session. Meshes may come and go.
const plots=[],plotGrid=new Map(),lanes=[];
const bin=(x,z)=>floor(x/24)+128*floor(z/24);
const emptyBlock=[];
function nearPlots(x,z){return plotGrid.get(bin(x,z))||emptyBlock}
function plotDistance(p,x,z){
 const a=x-p.x,b=z-p.z,u=a*p.c-b*p.s,v=a*p.s+b*p.c;
 const gap=hypot(max(0,abs(u)-p.w/2),max(0,abs(v)-p.d/2));
 if(!p.wing)return gap;
 const q=p.wing;
 return min(gap,hypot(max(0,abs(u-q.x)-q.w/2),max(0,abs(v-q.z)-q.d/2)));
}
function plotPoint(p,a,b){
 return {x:p.x+p.c*a+p.s*b,z:p.z-p.s*a+p.c*b};
}
function onLot(x,z,r){
 for(const p of nearPlots(x,z)){
  if(plotDistance(p,x,z)<r)return true;
  if(abs(p.door.x-x)<r+1&&abs(p.door.z-z)<r+1)return true;
 }
 return false;
}
function reserve(p){
 p.angle*=PI/180;p.s=sin(p.angle);p.c=cos(p.angle);
 p.seed=Array.from(p.id).reduce((n,c)=>(Math.imul(n,31)+c.charCodeAt(0))>>>0,39017);
 if(p.id==='V01.the-gilded-sheaf')p.wing={x:-.4,z:-7.825,w:10.1,d:7.65};
 p.door=plotPoint(p,p.entryX||0,p.d/2+1.32);p.doors=[p.door];
 p.bounds=[[0,0,p.w,p.d,frontageProfile(p).ridge]];
 if(p.wing){
  const {x,z,w,d}=p.wing;
  p.bounds.push([x,z,w,d,frontageProfile(p).ridge]);
 }
 if(p.town){
  const posts=[...uplandBounds(p),...porchWings(p)];
  p.porch=max(0,...posts.map(([,z,,d])=>z+d/2-p.d/2));
  p.bounds.push(...posts);
 }
 plots.push(p);
 const r=hypot(p.w,p.d)/2+16;
 for(let j=floor((p.z-r)/24);j<=floor((p.z+r)/24);j++)
  for(let i=floor((p.x-r)/24);i<=floor((p.x+r)/24);i++){
   const k=i+128*j;
   if(!plotGrid.has(k))plotGrid.set(k,[]);
   plotGrid.get(k).push(p);
  }
}
function planDistricts(){
 for(const [town,ward,rows] of wards){
  const t=towns.find(q=>q.id===town);
  for(const [name,kind,x,z,w,d,h,angle,entryX] of rows){
   const id=town+'.'+name.toLowerCase().replace(/[^a-z]+/g,'-');
   reserve({town,ward,id,name,kind,x:x+t.x,z:z+t.z,w,d,h,angle,entryX});
  }
 }
 gradePlots();
 for(const p of plots)p.door.y=elevation(p.door.x,p.door.z);
 layLanes();
}
// First measure on the natural surface. At the edge of two adjoining
// terraces let the nearer masonry win. Retain the centreline of each route.
function gradePlots(){
 const edits=new Map();
 for(const p of plots){
  const base=elevation(p.x,p.z),sill=elevation(p.door.x,p.door.z);
  p.y=mix(base,sill,.39);
  const reach=7;
  const r=hypot(p.w,p.d)/2+reach+(p.wing?.d||0);
  for(let j=Math.ceil((p.z-r)/cell);j<=(p.z+r)/cell;j++)
   for(let i=Math.ceil((p.x-r)/cell);i<=(p.x+r)/cell;i++){
    const x=i*cell,z=j*cell,gap=plotDistance(p,x,z);
    if(gap>reach)continue;
    const apron=min(...p.doors.map(a=>hypot(x-a.x,z-a.z)));
    const trail=traceTrail(x,z),road=traceRoad(x,z);
    const a=1-smooth(1.58,reach,min(gap,apron));
    const weight=a*smooth(2.2,4.1,road)*smooth(1.76,2.8,trail);
    if(weight<=0)continue;
    const k=halfGrid+i+(halfGrid+j)*stride;
    const b=edits.get(k);
    if(!b||gap<b.gap)edits.set(k,{gap,y:p.y,weight});
   }
 }
 for(const [k,e] of edits)heights[k]=mix(heights[k],e.y,e.weight);
 const grade=[];
 for(const [k,e] of edits){
  if(e.gap<.46||e.weight<.03)continue;
  const x=(k%stride-halfGrid)*cell,z=(floor(k/stride)-halfGrid)*cell;
  if(nearPlots(x,z).some(p=>p.doors.some(q=>hypot(q.x-x,q.z-z)<1.55)))continue;
  grade.push({k,rate:.63*smooth(.46,1.8,e.gap)*smooth(.03,.38,e.weight)});
 }
 for(let i=0;i<8;i++)for(const g of grade){
  const k=g.k,mean=(heights[k-1]+heights[k+1]+heights[k-stride]+heights[k+stride])*.25;
  heights[k]=mix(heights[k],mean,g.rate);
 }
}

// A flood from all streets creates a shortest walk to every front door.
// Trace each walk only to its first shared branch. Unused yards stay green.
let laneDistance=()=>8;
function laneObstructed(p,x,z){
 if(!p.porch||p.wing)return plotDistance(p,x,z)<1.02;
 const u=(x-p.x)*p.c-(z-p.z)*p.s,v=(x-p.x)*p.s+(z-p.z)*p.c;
 return abs(u)<p.w/2+1.02&&v>-p.d/2-1.02&&v<p.d/2+p.porch+1.02;
}
function layLanes(){
 for(const t of towns){
  const step=1.5,n=Math.ceil(t.width/step/2)*2+1,mid=floor(n/2);
  const x0=t.x-mid*step,z0=t.z-mid*step;
  const nodes=Array(n*n),queue=[];
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   const x=x0+i*step,z=z0+j*step,k=i+j*n;
   if(nearPlots(x,z).some(p=>laneObstructed(p,x,z)))continue;
   const node=nodes[k]={x,z,i,j,k,y:elevation(x,z)};
   if(min(traceRoad(x,z),traceTrail(x,z))<1.1){
    node.linked=true;queue.push(node);
   }
  }
  for(let k=0;k<queue.length;k++){
   const a=queue[k];
   for(const off of [1,-1,n,-n,1+n,1-n,n-1,-1-n]){
    const b=nodes[a.k+off];
    if(!b||abs(a.i-b.i)>1||b.linked||b.next||
     abs(a.y-b.y)>.58*hypot(a.x-b.x,a.z-b.z))continue;
    b.next=a;queue.push(b);
   }
  }
  for(const p of plots.filter(p=>p.town===t.id)){
   for(const door of p.doors){
    // The survey flood knows the buildings but not the cattle fence.
    // Share the dairy path with the field walk, right up to the threshold.
    if(p.id==='V01.blue-jug'){
     const route=[door,...dairyWalk.slice(0,-1).reverse().map(([u,v])=>({x:t.x+u,z:t.z+v}))];
     for(let v=9;v>=4.5;v-=1.5)route.push({x:t.x-42,z:t.z+v});
     lanes.push({id:p.id,path:route});continue;
    }
    let start,dist=Infinity;
    for(const a of queue){
     const score=(door.x-a.x)**2+(door.z-a.z)**2;
     if(score<dist){dist=score;start=a}
    }
    const route=[door];let at=start;
    while(at){
     route.push({x:at.x,z:at.z});
     if(at.linked)break;
     at.linked=true;at=at.next;
    }
    lanes.push({id:p.id,path:route});
   }
  }
 }
 const trace=surveyIndex(lanes,6),yards=greenTracks();
 laneDistance=(x,z)=>min(trace(x,z)*1.32,yards(x,z),hypot(x,z)-6);
}

// The same section drives the street and skyline models. Stack coordinates
// and heights are relative to the doorstep's plot, before terrain fitting.
// Leave the path under the mill clear even when the outside corner of
// the last batten is directly below the axle.
function sailLength(p){return min(7.7,p.h-2.9)}
function frontageProfile(p){
 if(p.kind==='croft')return croftProfile(p);
 if(p.id==='V01.clapper-forge')return forgeProfile(p);
 if(p.id==='V01.the-gilded-sheaf')return sheafProfile(p);
 const upland=uplandProfile(p);
 if(upland)return upland;
 const {w,d,h,kind,town}=p,draw=worldRandom('roof',p.seed);
 const side=p.id==='V01.granary'?false:['barn','stable','barracks','warehouse','smelter','mill'].includes(kind)?w>d:
  ['cottage','shop','house','cabin','thatch','workshop'].includes(kind)&&w>d*.88&&draw()<.48;
 const span=side?d:w;
 let rise=clamp(span*draw(.315,.43),2,4.35);
 if(town==='CT01')rise*=1.24;
 if(p.id==='V01.granary')rise=4.363;
 if(p.id==='V01.byre')rise=2.321;
 if(kind==='castle')rise=min(10,w*.55);
 if(kind==='temple')rise=min(7,w*.52);
 if(kind==='mill'&&town==='V02')rise=3.1;
 let ridge=h+rise,top=ridge+.5,stack;
 if(kind==='mill'&&town==='V02')top+=.81;
 switch(kind){
  case 'windmill':ridge=h+3;top=max(ridge,h-.28+hypot(sailLength(p)*.971+.04,1.591));break;
  case 'tower':ridge=h+4.4;top=ridge+.48;break;
  case 'gatehouse':ridge=h+5.25;top=ridge+.48;break;
  case 'castle':top=ridge+6.18;break;
  case 'temple':top=ridge+7.07;break;
  case 'smelter':stack=[-.226*w,h+10,-.18*d];break;
  case 'barn':case 'warehouse':case 'stable':case 'mill':break;
  default:{
   const x=(draw()<.5?-1:1)*.24*w;
   stack=[x,ridge+draw(.41,1.26),-.216*d];
  }
 }
 if(town==='V01'&&kind==='shop')stack=[.05,ridge+1.23,-d/2+.72];
 if(p.id==='V01.byre')top=ridge+.85;
 if(stack)top=max(top,stack[1]+.015);
 return {side,ridge,top,stack};
}

// Prepare the common kit's reed, shake and tile swatches once. As with the
// roofs themselves, streaming order must have no effect on the random stream.
function frontageFinishes(g){
 if(!assets3.reeds){
  const before=seed;
  try{seed=settings.seed;buildingKit(g,{architecture:'medieval'})}finally{seed=before}
 }
 if(assets3.casement)return;
 // Diamond leadwork, reflection, mullion and a deep reveal in one atlas cell.
 assets3.casement=texture(128,160,(c,w,h)=>{
  const wash=c.createLinearGradient(0,0,w*.32,h);
  for(const [s,tint] of [[0,'#1b1b20'],[.35,'#c7e4f5'],[.51,'#829db0'],[.68,'#454e5a'],[1,'#e4bf79']])
   wash.addColorStop(s,tint);
  c.fillStyle=wash;c.fillRect(0,0,w,h);
  for(let col=0;col<10;col++)for(let row=0;row<7;row++){
   const x=col*15,y=row*30+col%2*15;
   c.beginPath();c.moveTo(x,y-15);c.lineTo(x+15,y);c.lineTo(x,y+15);c.lineTo(x-15,y);
   c.closePath();c.fillStyle=(col+row*2)%4?'#12223424':'#ffffff21';c.fill();
   c.strokeStyle='#271f1a';c.lineWidth=1.6;c.stroke();
  }
  c.fillStyle='#36251b';c.fillRect(60,0,8,h);c.fillRect(0,57,w,7);
  c.strokeStyle='#201915';c.lineWidth=23;c.strokeRect(0,0,w,h);
  c.strokeStyle='#876446';c.lineWidth=4;c.strokeRect(6,6,w-12,h-12);
 },false);
}

function raiseFrontage(g,p,near){
 frontageFinishes(g);
 if(p.kind==='croft')return croftExterior(g,p,near);
 if(near)tradeDetail(g,p);
 if(p.id==='V01.the-gilded-sheaf')sheafExterior(g,p,near);
 if(p.id==='V01.clapper-forge')return smithyRoof(g,p,near);
 if(p.town==='V01')lowlandJoinery(g,p,near);
 if(raiseUpland(g,p,near))return;
 const {w,d,h,town,kind}=p,W=w/2,D=d/2,signs=[-1,1];
 const {side,ridge,top,stack}=frontageProfile(p);
 const draw=worldRandom('facade',p.seed),select=a=>a[floor(draw(0,a.length))];
 const port=town==='CT02',crest=town==='CT01',pit=town==='V03',pine=town==='V02';
 const noble=['manor','guild','castle','temple'].includes(kind);
 const inside=near&&town==='V01';
 const keep=['castle','tower','gatehouse','temple'].includes(kind);
 const store=['barn','stable','warehouse','smelter','mill'].includes(kind);
 const log=pine||kind==='cabin',reed=kind==='thatch'||kind==='barn'&&town==='V01';
 const wood=c=>weatheredMaterial('timber',c),cut=c=>weatheredMaterial('granite',c);
 const stone=weatheredMaterial('stone',pit?0xb7afac:crest?0xe0e0df:0xe9d9c6);
 const block=cut(0xffefd7),shade=cut(0xb1a293),post=wood(pit?0x9f9190:0xc2aca0);
 const oak=wood(0xfde5c4),boards=weatheredMaterial('floor',log?0xeed6ba:0xdbccbb);
 const ink=metal(0x30292b),gold=metal(0xe5b562),slate=weatheredMaterial('slate',0xf3f5ff);
 const plaster=weatheredMaterial('plaster',select(noble?[0xfffaff,0xfffcf6]:
  [0xfff7f0,0xfbead6,0xf7edd7,0xecf5ec,0xffdcc6]));
 const wall=keep||kind==='smelter'?stone:log||store?boards:plaster;
 const accent=select(crest?[0x263e62,0x762738]:port?[0x1c6367,0x963c2b,0x2d5168]:[0x884331,0x426242,0x36726b]);
 const paint=cloth(accent),copper=metal(0x34716c);
 const tile=reed?[0xffedcd,'reeds']:crest||keep||pit||noble&&draw()<.5?slate:
  (port&&!store&&draw()<.74||kind==='inn')?[select([0xeabbb0,0xffebd5,0xfadecf]),'pantile']:
  [select([0xffdfbc,0xc0b4ac,0xe9e0ce]),'shakes'];
 const bar=(a,m,u,v,b=.16)=>beam(a,m,u,v,b,b,4);
 const panel=(a,m,x,y,z,b,l)=>shaped(a,plane,m,x,y,z,b,l,1);
 function drum(a,m,x,y,z,r,len,tip,n){
  const ring=rod(a,m,x,y,z,r,len,tip,n),uv=ring.geometry.attributes.uv;
  for(let i=0;i<2*(n+1);i++)uv.setXY(i,uv.getX(i)*r*TAU/3,uv.getY(i)*len/3);
  return ring;
 }
 // The skyline drops hidden caps and floors to keep enough triangles for
 // door and window shadows. Each side retains its own flat normal.
 function shell(a,m,b,l,lo,hi){
  if(near){box(a,m,0,(lo+hi)/2,0,b,hi-lo,l);return}
  for(let i=0;i<4;i++){
   const k=i*PI/2,r=(i%2?b:l)/2;
   panel(a,m,r*sin(k),(lo+hi)/2,r*cos(k),i%2?l:b,hi-lo).rotation.y=k;
  }
 }
 function base(a,b,l){
  shell(a,stone,b+(near?.085:0),l+(near?.085:0),-1.15,.39);
  if(near)box(a,keep?block:post,0,.4,0,b+.166,.148,l+.166);
 }
 function pane(a,x,y,b=1.09,l=1.32,shutters=false){
  const tint=kind==='smelter'?0xff8239:select([0xffdc92,0xffedcb,0xadc9db,0xc6eaff]);
  panel(a,[tint,'casement'],x,y,.036,b,l);
  box(a,keep?block:oak,x,y-l/2,.081,b+.211,.113,.265);
  if(shutters)for(const k of signs){
   const f=group(a,x+k*(b/2-.012),y,.031,k*draw(-.32,-.1));
   box(f,paint,k*b*.206,0,0,b*.41,l-.04,.068);
   for(const s of signs)panel(f,ink,k*b*.17,s*l*.32,.039,b*.41,.056);
  }
 }
 function banner(a,x,y,z,size=1){
  const b=group(a,x,y,z);b.scale.setScalar(size);
  box(b,gold,0,0,0,1.191,.072,.096);
  panel(b,paint,0,-1.11,0,.966,2.2);
  mesh(b,geo([-.483,-2.208,0,0,-2.68,0,.483,-2.208,0],[0,1,2],[0,0,.5,1,1,0]),paint);
  for(const [m,w,z] of [[gold,.476,.018],[paint,.249,.031]])panel(b,m,0,-1.11,z,w,w).rotation.z=PI/4;
 }

 // Map the grain across the plate and the courses up the pitch. The triangular
 // infill meets the underside of the overhanging roof at the wall line.
 function gable(a,span,length,y,rise,material,skin,detail=true){
  const half=span/2,end=length/2,pitch=atan2(rise,half);
  const straw=material[1]==='reeds',over=straw?.62:.436,eave=half+over;
  const drop=rise*eave/half,ridge=y+rise,len=hypot(drop,eave),thick=straw?.32:.158;
  for(const k of signs){
   const face=group(a,0,y,end*k,k<0?PI:0);
   mesh(face,geo([-half,0,0,half,0,0,0,rise,0],[0,1,2],[0,0,span/3,0,half/3,rise/3]),skin);
   const slope=group(a,k*eave/2,ridge-drop/2,0,k*PI/2);
   slope.rotation.order='YXZ';slope.rotation.x=pitch-PI/2;
   const width=length+2*over;
   surface(slope,material,1,1,(u,v)=>[width*(u-.5),len*(v-.5),near?thick/2:0],true,
    (u,v)=>[u*width/3,v*len/(straw?2:3)]);
   if(!near)continue;
   if(p.name==='Patched Cottage'&&k===1){
    const patch=group(slope,0,-len*.217,.135);
    for(let j=0;j<5;j++)box(patch,j%2?oak:boards,(j-2)*.288,0,0,.278,1.437+.141*sin(j),.085);
    bar(patch,post,[-.677,.415,.066],[.652,-.504,.066],.107);
   }
   panel(slope,post,0,0,-.023,width,len);
   box(slope,straw?material:post,0,-len/2,.016,width+.04,straw?.255:.148,thick+.08);
   if(straw){
    for(let i=0;i<4;i++)
     box(slope,material,0,len*(i/4-.383),thick*.19,width+.018,len*.253,thick).rotation.x=-.106;
   }
   for(const s of signs){
    bar(face,keep?block:oak,[0,rise+.048,over],[s*(eave+.08),rise-drop,over],straw?.29:.21);
    if(detail){
     box(face,keep?shade:post,s*span*.205,rise*.29,.034,.15,rise*.576,.151);
     bar(face,keep?block:post,[s*span*.204,.02,.041],[s*span*.36,rise*.277,.041],.132);
    }
   }
   box(face,keep?block:post,0,-.071,.058,span-.02,.224,.19);
   if(!detail)continue;
   if(keep){
    const r=min(1.82,rise*.257),center=group(face,0,rise*.377,.07);
    rod(center,block,0,0,.026,r*1.14,.161,r*1.14,16).rotation.x=PI/2;
    rod(center,copper,0,0,.123,r,.055,r,16).rotation.x=PI/2;
    for(let i=0;i<8;i++){
     const petal=group(center,0,0,.17);
     petal.rotation.z=i*PI/4;
     const c=[0xe7a342,0x8dbfca,0x8f2d36,0x8dbfca][i%4];
     mesh(petal,geo([0,.09*r,0,.204*r,.59*r,0,0,.956*r,0,-.204*r,.59*r,0],[0,1,2,2,3,0],
      [.5,0,1,.5,.5,1,0,.5]),cloth(c));
    }
    panel(center,gold,0,0,.19,r*.31,r*.31).rotation.z=PI/4;
   }else if(p.id==='V01.flour-house'){
    // The oven vents into the stack at the back. The screened opening
    // over the counter airs the roof space above a single occupied floor.
    if(k>0){
     const grille=group(face,0,rise*.361,.085);
     box(grille,post,0,0,0,2.284,1.114,.105);
     for(const s of signs)box(grille,oak,s*1.126,0,.068,.134,1.33,.183);
     for(let i=0;i<5;i++)box(grille,oak,0,i*.213-.41,.119,2.13,.098,.247).rotation.x=.424;
     box(grille,post,0,0,.209,.121,1.186,.104);
     box(grille,tile,0,.651,.151,2.686,.118,.612).rotation.x=.352;
    }
    box(face,post,0,rise*.746,.063,.17,.504*rise,.17);
   }else if(rise>2.42&&p.id!=='V01.granary'){
    const l=balcony&&k>0?2.16:min(1.58,rise*.42);
    pane(face,0,l*(balcony?.52:.69),1.05,l);
    box(face,keep?block:post,0,(rise+l*1.193)/2,.049,.18,rise-l*1.193,.134);
   }else box(face,post,0,rise/2,.044,.159,rise,.178);
   if(pine||noble){
    box(face,pine?oak:gold,0,rise+.083,over,.101,.72,.103);
    box(face,pine?oak:gold,0,rise+.327,over,.215,.215,.177).rotation.z=PI/4;
   }
  }
  if(near){
   box(a,straw?material:keep?copper:post,0,ridge+.089,0,straw?.54:.317,straw?.348:.236,length+over*2+.24);
   for(const k of signs)for(let i=-1;i<=1;i++)
    box(a,oak,k*(half+.071),y-(drop-rise)-.12,i*length*.372,.764,.147,.162);
  }
 }
 function chimney(x,y,z,b){
  const height=y-h;
  box(g,stone,x,h+height/2,z,b,height,b*.91);
  if(!near)return;
  for(const v of [.106,.501])box(g,shade,x,y-v,z,b+.191,.167,b*.91+.18);
  box(g,0x211c1d,x,y,z,b*.74,.021,b*.66);
  if(kind==='smelter')for(let t=h+1;t<y-1;t+=2)
   box(g,ink,x,t,z,b+.051,.183,b*.91+.056);
 }
 if(p.id==='V01.the-gilded-sheaf')return sheafFrontage(g,p,near,
  {base,shell,pane,chimney,bar,panel,stone,oak,post,ridge,stack});
 if(kind==='windmill'){
  const b=min(w,d),r=b*.461;
  if(inside)greenWalls(g,p,stone,stone);
  else{base(g,w,d);box(g,stone,0,1.803,0,w,2.88,d)}
  box(g,post,0,3.389,0,w+.437,.32,d+.437);
  drum(g,boards,0,(h+3.46)/2,0,r*1.117,h-3.46,r*.724,8).rotation.y=PI/8;
  drum(g,tile,0,h+1.5,0,r*.91,3,.046,8);
  if(near){
   for(let i=0;i<8;i++){
    const face=group(g,0,0,0,PI*i/4);
    if(i%2===0&&!inside){
     const windows=group(face,0,0,i%4?W:D);
     for(const s of signs)pane(windows,s*(i%4?D:W)*.62,1.719,.829,1.24);
    }
    const corner=group(face,0,0,0,PI/8);
    bar(corner,post,[0,3.44,r*1.117],[0,h,r*.724],.166);
   }
   for(const y of [4,h-1.29,h-.02]){
    const radius=r*mix(1.117,.724,(y-3.46)/(h-3.46))+.083;
    rod(g,post,0,y,0,radius,.16,radius,8).rotation.y=PI/8;
   }
  }
  // Sails move as one rigid assembly, including the red repair on blade 1.
  const length=sailLength(p),rotor=group(g,0,h-.28,D+.827);
  rotor.userData.rotor=true;
  rod(g,oak,0,h-.28,D-.321,.274,2.84,.274,8).rotation.x=PI/2;
  for(let i=0;i<4;i++){
   const arm=group(rotor,0,0,0);arm.rotation.z=i*PI/2;
   box(arm,post,0,length/2,0,.199,length,.187);
   const height=length*.678;
   panel(arm,cloth(0xeed8ac),.786,length*.632,.041,1.49,height);
   if(near){
    for(let k=0;k<=6;k++)box(arm,oak,.732,length*.632+height*(k/6-.5),.074,1.718,.068,.064);
    box(arm,post,1.5,length*.632,.059,.074,height,.087);
   }
   if(i===1)panel(arm,cloth(0xa04331),.89,.792*length,.114,.722,.812).rotation.z=.082;
  }
  return;
 }

 // Common hall. A jettied upper floor leaves room for carved brackets and
 // shop blinds. The sawmill has a separate lower roof over its sorting bay.
 const saw=kind==='mill'&&pine,balcony=kind==='inn'&&port;
 const floors=keep||store?1:h>=8.56?3:h>=5.76?2:1,level=h/floors;
 const jet=floors>1&&(noble||port||crest)?.232:0;
 const split=jet||floors>1&&(pit||noble);
 const edge=side?w:d,span=side?d:w;
 const hall=group(g,0,0,0,side?PI/2:0);
 const opening=null;
 if(inside)greenWalls(g,p,wall,stone);

 else base(g,w,d);
 if(!near&&split){
  shell(g,stone,w,d,.39,level);
  shell(g,wall,w+jet*2,d+jet*2,level,h);
 }else if(!near)shell(g,wall,w,d,.39,h);

 const spanRoof=span+2*jet;
 if(saw){
  for(let i=0;i<3;i++){
   const height=h+(2-i)*.403;
   const section=group(hall,0,0,(i-1)*edge/3);
   if(height>h)box(section,boards,0,(height+h)/2-.02,0,span-.012,height-h+.04,edge/3-.012);
   gable(section,span,edge/3,height,ridge-h,tile,boards,i!==1);
  }
 }else gable(hall,spanRoof,edge+2*jet,h,ridge-h,tile,wall);
 if(stack){
  if(kind==='smelter'){
   chimney(...stack,1.87);chimney(-stack[0],stack[1]-1.24,stack[2],1.87);
  }else chimney(...stack,.762);
 }
 if(kind==='castle'){
  const r=min(3.21,w*.17),tor=ridge+.38,z=D-r*.73;
  for(const s of signs){
   const b=group(g,s*(W-r*.59),0,z);
   if(near){
    // Below the eaves only the outer faces of each drum are visible.
    // Terminate them in the masonry of the hall, clear of the stair.
    const tip=r*(1-.08*(h+1.15)/(tor+1.15));
    drum(b,stone,0,(tor+h)/2,0,tip,tor-h,r*.92,10);
    function arc(m,lo,hi,foot,head){
     surface(b,m,6,1,(u,v)=>{
      const i=round((s>0?u:1-u)*6),radius=mix(foot,head,v);
      const t=PI*(i-2)/5;
      if(!i)return [-s*.63*r, mix(lo,hi,v),.692*r];
      return [s*(i===6?.554*r:radius*sin(t)),mix(lo,hi,v),radius*cos(t)];
     },true,(u,v)=>[u*r*1.1,v*(hi-lo)/3]);
    }
    arc(stone,-1.15,h,r,tip);
    arc(shade,.27,.65,r*1.035,r*1.035);
   }else drum(b,stone,0,(tor-1.15)/2,0,r,tor+1.15,r*.92,10);
   rod(b,block,0,tor-.52,0,r*1.055,.99,r*1.117,10);
   drum(b,slate,0,tor+2.55,0,r*1.211,5.1,.042,10);
   rod(b,0xe5edf5,0,tor+3.681,0,r*.731,3.05,.05,10);
   if(!near)continue;
   for(const y of [h,tor-1.17])rod(b,shade,0,y,0,r*1.035,.373,r*1.035,10);
   for(let j=0;j<10;j++){
    const face=group(b,0,0,0,(j+.5)*PI/5);
    for(const y of [tor*.31,tor*.69,tor-2.78]){
     const angle=(j+.5)*PI/5;
     if(y<h&&s*sin(angle)<.62&&cos(angle)<.77)continue;
     const z=r*(1-.08*(y+1.15)/(tor+1.15))*cos(PI/10);
     panel(face,0x201c21,0,y,z+.077,.248,1.281);
    }
    box(face,shade,0,tor-1.38,r*.951,.45,.79,.51);
   }
   rod(b,gold,0,top-.44,0,.127,.879,.019,6);
  }
 }
 if(kind==='temple'){
  const b=group(g,0,0,-D*.424),r=min(1.87,w*.195);
  box(b,stone,0,(ridge+h)/2+.403,0,r*2,ridge-h+.93,r*2);
  box(b,block,0,ridge+.809,0,2*r+.422,.309,2*r+.422);
  rod(b,copper,0,ridge+3.73,0,(r+.46)*Math.SQRT2,5.74,.043,4).rotation.y=PI/4;
  if(near){
   for(let i=0;i<4;i++){
    const wall=group(b,0,0,0,PI*i/2);
    for(const s of signs){
     box(wall,block,s*(r-.138),ridge-.342,r,.284,2.38,.226);
     panel(wall,0x291e1a,s*r*.374,ridge-.331,r+.025,.607,1.461);
    }
   }
   rod(b,gold,0,top-.465,0,.143,.93,.018,6);
  }
 }
 if(balcony){
  for(let i=1;i<=3;i++){
   const y=i*level-.12,b=w*(i===3?.555:.921),front=group(g,0,y,D+jet);
   box(front,post,0,0,.812,b,.223,1.816);
   if(!near){panel(front,post,0,.588,1.598,b,1.084);continue}
   box(front,oak,0,1.172,1.598,b+.126,.159,.162);
   box(front,oak,0,.541,1.598,b,.092,.121);
   // Each of the Three Lanterns hangs above a different balcony.
   box(front,ink,0,1.236,1.599,.367,.099,.321);
   box(front,0xffcb71,0,1.456,1.599,.276,.387,.242);
   rod(front,ink,0,1.747,1.599,.294,.214,.048,4).rotation.y=PI/4;
   const count=round(b/.618);
   for(let j=0;j<=count;j++)box(front,oak,(j/count-.5)*b,.635,1.598,.079,1.23,.093);
   for(const s of signs){
    box(front,oak,s*b/2,1.172,.847,.146,.136,1.65);
    bar(front,post,[s*b*.372,-.858,-.16],[s*b*.372,-.068,1.426],.211);
    banner(front,s*b*.31,1.178,1.689,.731);
   }
  }
 }
 if(!near){
  panel(g,post,0,1.132,D+.064,store?2.45:1.55,2.214);
  for(const s of signs)panel(g,0x443d38,s*w*.294,level*.573,D+.064,1.12,min(1.48,level*.41));
  if(floors>1)for(const s of signs)panel(g,0x443d38,s*w*.247,level*1.516,D+jet+.057,1.14,1.46);
  return;
 }

 const loading=store&&kind!=='smelter';
 const entrance=group(g,0,0,D);

 // Build each wall in its own local frame. Panels and rafters stay evenly
 // spaced on long warehouses as well as on compact lane-facing cottages.
 for(let i=0;i<4;i++){
  const front=i===0,width=i%2?d:w,face=group(g,0,0,0,PI*i/2);
  const a=group(face,0,0,i%2?W:D);
  if(keep){
   const n=front?2:clamp(round(width/3.5),2,6);
   for(let j=0;j<n;j++){
    const x=(j-(n-1)/2)*width/(front?1.88:n);
    if(!inside)pane(a,x,h*.584,min(1.361,width*.138),h*.46);
    if(front)banner(a,x*.587,h-.424,.169,min(1.1,width*.095));
   }
   for(let j=0;j<=n;j++){
    if(front&&j>0&&j<n)continue;
    const x=(j/n-.5)*(width-.416);
    box(a,shade,x,h*.477,0,.437,h*.929,.693);
    box(a,block,x,h*.948,0,.54,.217,.758);
   }
   continue;
  }
  for(let j=0;j<floors;j++){
   const y=level*j,e=j?jet:0,b=width+e*2,f=group(a,0,y,e);
   const beams=log||store?.224:.18;
   // Put a square quoin on each corner once, with a timber belt per floor.
   box(f,post,-b/2+.037,level/2-.078,-.037,beams+.06,level-.156,beams+.06);
   box(f,post,0,level-.159,.018,b+.12,.188,.161);
   if(j>0&&jet){
    box(f,oak,0,.018,.02,b+.184,.148,.247);
    for(const s of signs)bar(f,post,[s*b*.418,-.766,-jet],[s*b*.418,0,.115],.198);
   }
   const multi=b>10.9&&(!front||j),n=multi?3:2;
   const height=store?min(level*.334,1.185):min(level*.417,1.605);
   const paneWidth=log?.878:noble?1.25:min(1.148,b*.181);
   const offset=front&&!j?(loading?.357:.302):.248;
   for(let k=0;k<n;k++){
    const x=multi?(k-1)*b*.303:(k*2-1)*b*offset;
    const shutters=front&&!j&&!store&&b>6.36&&kind!=='shop';
    if(inside)continue;
    if(balcony&&i===3&&j===2&&k===1)continue;
    if(front&&j&&balcony&&k===1)pane(f,x,1.147,1.31,2.25);
    else if(front&&noble&&j&&b>10){
     for(const s of signs)pane(f,x+s*.533,level*.524,.987,height*1.176);
     box(f,oak,x,level*.524+height*.622,.076,2.346,.142,.244);
    }else pane(f,x,store?level*.634:level*.535,paneWidth,height,shutters);
   }
   if(front&&noble&&j){
    for(const s of signs){
     box(f,oak,s*b*.445,level*.506,.058,.135,level-.213,.192);
     panel(f,gold,s*b*.445,level*.604,.171,.224,.224).rotation.z=PI/4;
    }
   }
   if(!front||j)for(let k=1;k<n;k++)box(f,post,b*(k/n-.5),level/2+(j?-.104:.148),.016,.149,level-(j?.074:.487),.19);
   else for(const s of signs)box(f,post,s*(loading?b*.224:b*.166),level/2+.128,-.014,.143,level-.49,.187);
   for(const s of signs){
    const high=front&&!j?level-.202:j?.068:.447;
    const low=front&&!j?level-min(level*.298,1.189):min(1.47,level*.46);
    const out=s*(b/2-.084);
    bar(f,post,[out,low,.031],[out-s*min(b*.146,1.437),high,.031],.153);
   }
   if(log){
    // Scalloped courses of roughly hewn logs with alternating end laps.
    const count=round((level-.65)/.36),dy=(level-.65)/count;
    for(let k=0;k<count;k++){
     const y=.42+(k+.5)*dy;
     const length=b+((i+k)%2?.43:0);
     splitLogs(f,k%3?oak:boards,length,y,dy,v=>v===0||v===1?-.036:.023,
      (u,v)=>[v*dy/3+k*.136,u*length/3+k*.51],front&&!j?opening:null);
    }
   }
  }
 }
 if(kind==='castle'){
  const host=group(entrance,0,0,.203);
  // A second arch frames an inset double door, with flanking engaged piers.
  for(const s of signs){
   box(host,shade,s*2.186,2.14,.167,.671,4.27,.808);
   for(const y of [.352,3.98])box(host,block,s*2.186,y,.167,.814,.444,.967);
   bar(host,block,[s*2.446,4.21,.17],[0,6.067,.17],.457);
   bar(host,shade,[s*2.446,4.366,.192],[0,6.223,.192],.284);
   banner(entrance,s*1.193,8.741,.231,.931);
  }
  const arms=group(entrance,0,4.417,.157);
  panel(arms,copper,0,0,0,1.024,1.024).rotation.z=PI/4;
  panel(arms,gold,0,0,.024,.602,.602).rotation.z=PI/4;
  panel(arms,paint,0,0,.045,.367,.367).rotation.z=PI/4;
 }
 if(p.name==='Braced Bunkhouse')for(const s of signs){
  const x=s*W*.876;
  bar(entrance,oak,[x,.04,.961],[x,h-.446,.124],.226);
  box(entrance,shade,x,.12,.941,.456,.317,.466);
 }
 if(kind==='warehouse'||kind==='mill'&&port){
  const upper=group(entrance,0,h-.496,.101);
  const height=min(1.674,h-4.023);
  box(upper,post,0,-height/2,0,1.68,height,.153);
  for(const s of signs){
   bar(upper,oak,[.707*s,-.072,.107],[-.707*s,.072-height,.107],.105);
   box(upper,oak,s*.849,-height/2,.087,.134,height+.154,.143);
  }
  box(upper,oak,0,-height,.081,1.989,.147,.233);
  if(h>5.5&&p.id!=='V01.granary'){
   box(upper,post,0,.09,.718,.181,.19,1.817);
   box(upper,ink,0,-.306,1.477,.051,.741,.051);
   box(upper,gold,0,-.706,1.477,.131,.132,.131).rotation.z=PI/4;
  }
 }
 if(kind==='mill'&&port){
  const wheel=group(g,W+.708,1.95,0,PI/2);
  rod(wheel,post,0,0,-.1425,.223,1.438,.223,8).rotation.x=PI/2;
  for(let i=0;i<14;i++){
   const arm=group(wheel,0,0,0);arm.rotation.z=i*PI/7;
   box(arm,boards,0,1.97,0,.137,.51,1.194);
   for(const s of signs){
    box(arm,oak,0,1.819,s*.48,.86,.148,.136);
    if(i%2)box(arm,post,0,.908,s*.48,.171,1.817,.167);
   }
  }
 }
 if(!inside&&(kind==='shop'||kind==='workshop'||kind==='inn'&&!balcony)){
  const b=min(w*.657,4.52),panels=7;
  for(let j=0;j<panels;j++){
   const x=(j-3)*b/panels,m=j%2?cloth(0xeed6aa):paint;
   surface(entrance,m,1,3,(u,v)=>[x+(u-.5)*b/panels,2.99-v*.49-.135*sin(v*PI),.075+v*1.372]);
   surface(entrance,m,3,1,(u,v)=>[x+(u-.5)*b/panels,2.5-v*(.166+.081*sin(u*PI)),1.447]);
  }
  for(const s of signs)bar(entrance,post,[s*b*.46,2.105,0],[s*b*.46,2.461,1.407],.105);
  box(entrance,oak,0,2.479,1.384,b+.253,.084,.085);
 }
}

// Preserve the alternating exposed ends of log courses on both sides of
// the frame. Only logs above the lintel run all the way across the front.
function splitLogs(a,m,length,y,dy,edge,uv,entry){
 const log=(x,b)=>surface(a,m,1,3,(u,v)=>[x+(u-.5)*b,y+(v-.5)*dy,edge(v)],true,
  (u,v)=>uv(.5+(x+(u-.5)*b)/length,v));
 if(!entry||y-dy/2>=greenSill+entry.height)log(0,length);
 else for(const s of [-1,1])log(s*(length/2+entry.width)/2,length/2-entry.width);
}

// Eldermere's small goods. All origins are on the supporting surface.
// Keep a small material palette so a street can share its vertex batches.
const streetKit=(()=>{
 const pine=tim(0xbe874e),board=tim(0x875135),end=0xe0b476,ring=0x463c36;
 const sides=[-1,1];
 function table(g,x,y,z){
  const b=group(g,x,y,z);
  for(let i=-1;i<=1;i++)box(b,i===0?board:pine,0,.699,i*.18,1.36,.082,.176);
  for(const a of sides){
   for(const s of sides)box(b,board,.539*a,.32,.184*s,.079,.709,.084).rotation.z=-a*.045;
   box(b,board,a*.56,.574,0,.097,.142,.508);
   box(b,board,0,.426,a*.18,1.193,.104,.047);
  }
  return b;
 }
 function stool(g,x,y,z){
  const b=group(g,x,y,z);
  rod(b,pine,0,.392,0,.181,.076,.179,9);
  for(let i=0;i<3;i++){
   const a=group(b,0,0,0,TAU*i/3);
   beam(a,board,[0,-.026,.144],[0,.36,.094],.036,.025,5);
  }
  return b;
 }
 function pail(g,x,y,z){
  const b=group(g,x,y,z);
  rod(b,pine,0,.17,0,.128,.35,.165,9);
  rod(b,0x423627,0,.346,0,.14,.006,.14,9);
  for(const j of [.05,.286])rod(b,ring,0,j,0,.141+j*.106,.032,.144+j*.106,9);
  for(const s of sides)beam(b,ring,[s*.157,.277,0],[s*.082,.421,.084],.012,.012,4);
  box(b,board,0,.42,.084,.173,.035,.033);
  return b;
 }
 function pot(g,x,y,z,color=0xb45532){
  const b=group(g,x,y,z);
  form(b,color,[[0,.087,.087],[.118,.137,.137],[.19,.13,.13],[.241,.077,.077],[.257,.094,.094],[.29,.095,.095]],9);
  rod(b,0x34251b,0,.292,0,.072,.005,.072,9);
  return b;
 }
 function basket(g,x,y,z,color){
  const b=group(g,x,y,z);
  rod(b,0xc3894c,0,.144,0,.149,.287,.219,10);
  for(const j of [.067,.157,.269])rod(b,j>.2?0xe4bc73:0x93532b,0,j,0,.159+j*.237,.031,.163+j*.237,10);
  rod(b,0x633f25,0,.29,0,.192,.005,.192,10);
  if(color)for(let i=0;i<7;i++)ball(b,color,.126*sin(i*2.39),.304+.068*(i===6),.124*cos(i*2.39),.073,.078,.073,rough);
  return b;
 }
 function sack(g,x,y,z){
  const b=group(g,x,y,z);
  form(b,cloth(0xe4bf84),[[-.016,.134,.138],[.09,.192,.174],[.324,.171,.16,.026],[.406,.113,.108],[.462,.058,.062,0,.024],[.56,.116,.122,0,.057]],8,.059);
  rod(b,0x7d4928,.022,.459,0,.077,.039,.081,8);
  return b;
 }
 function crate(g,x,y,z){
  const b=group(g,x,y,z);
  box(b,board,0,.212,0,.479,.445,.419);
  for(const s of sides){
   for(let j=0;j<3;j++)box(b,pine,0,.074+.149*j,s*.213,.504,.136,.021);
   for(const h of sides)box(b,board,.242*s,.218,.204*h,.051,.47,.049);
  }
  box(b,0xa26b3a,0,.447,0,.415,.012,.363);
  beam(b,board,[-.216,.024,.234],[.216,.42,.234],.078,.019,4);
  return b;
 }
 function logs(g,x,y,z){
  const b=group(g,x,y,z);
  for(const [i,[u,h]] of [[-.265,.069],[-.086,.078],[.09,.081],[.263,.08],[-.175,.23],[0,.231],[.177,.229],[.086,.362]].entries()){
   const log=group(b,u,h,cos(i)*.027,.073*sin(i));
   rod(log,i%3?board:0x563724,0,0,0,.086,.36,.088,7).rotation.x=PI/2;
   rod(log,end,0,0,.181,.07,.009,.071,7).rotation.x=PI/2;
  }
  return b;
 }
 function broom(g,x,y,z){
  const b=group(g,x,y,z);
  rod(b,0xc38e42,0,.136,0,.109,.29,.043,7);
  for(const j of [.185,.222])rod(b,ring,0,j,0,.074,.022,.064,7);
  beam(b,board,[0,.28,0],[.091,1.27,-.128],.024,.018,5);
  return b;
 }
 function boots(g,x,y,z){
  const b=group(g,x,y,z);
  for(const s of sides){
   const a=group(b,s*.084,0,s*.044,.26*s);
   ball(a,0x462c22,0,.054,.03,.072,.067,.13,rough);
   rod(a,0x6d3925,0,.134,-.026,.064,.172,.074,7);
   rod(a,0x251714,0,.221,-.026,.052,.008,.052,7);
   box(a,0xb67844,0,.146,.042,.063,.029,.017);
  }
  return b;
 }
 return {table,stool,pail,pot,basket,sack,crate,logs,broom,boots};
})();

// Street-side work left at each village door. Local +Z faces the lane.
// Keep the small marks on the work surface where they can be read from above.
function villageScene(g,p,k){
 if(p.kind==='croft')return croftStory(g,p,k,false);
 const bark=0x5b3825,oak=0x956041,pine=0xd19756,cut=0xf0c685,straw=0xe0ac47;
 const iron=0x353236,steel=0x909795,brass=0xc58b3d,soot=0x261f20,rope=0xb48c53;
 const linen=0xf3e2be,red=0xa63829,green=0x31675a,blue=0x375469;
 const sides=[-1,1];
 function rail(x,width,h,color=bark){
  for(const s of sides){
   box(g,color,x+s*(width/2-.08),h/2,-.18,.081,h+.09,.093);
   box(g,oak,x+s*(width/2-.08),.035,-.02,.121,.13,.54);
  }
  box(g,color,x,h,-.127,width,.097,.083);
 }
 function chips(x,y,z,color,n=6){
  for(let i=0;i<n;i++)
   box(g,i%3?color:bark,x+((i*5)%9-4)*.044,y+.008,z+((i*3)%7-3)*.024,
    .048+i%3*.027,.016+(i%3)*.005,.02).rotation.y=i*1.41;
 }
 function clothEnd(x,width,drop,color){
  box(g,color,x,.747,.03,width,.019,.49);
  box(g,color,x,.75-drop/2,.278,width,drop,.019);
  for(const side of sides)box(g,linen,x+side*width*.34,.749-drop/2,.289,.021,drop,.006);
 }
 function loaf(x,y,z){
  ball(g,0xb9692a,x,y+.069,z,.172,.095,.102,rough);
  for(const i of [-1,0,1])box(g,cut,x+i*.064,y+.151-.018*i*i,z,.023,.012,.099).rotation.y=-.37;
 }
 function mug(x,y,z,color){
  rod(g,color,x,y+.105,z,.09,.21,.084,9);
  rod(g,brass,x,y+.193,z,.087,.033,.087,9);
  rod(g,soot,x,y+.21,z,.073,.003,.073,9);
  hoop(g,color,x+.085,y+.107,z,.056,.014,1.14);
 }
 function sheaf(x,z,height){
  // Separate straw tips fan out above the binding.
  rod(g,0xbf8135,x,height*.3,z,.144,height*.66,.092,7);
  for(let i=-2;i<=2;i++){
   const h=height-.034*i*i;
   beam(g,i%2?straw:cut,[x+i*.033,height*.56,z],[x+i*.089,h,z+i%2*.049],.041,.057,6);
  }
  rod(g,bark,x,height*.58,z,.118,.064,.115,7);
 }
 function jar(x,y,z,color){
  rod(g,color,x,y+.119,z,.085,.238,.115,8);
  rod(g,color,x,y+.275,z,.115,.076,.044,8);
  rod(g,brass,x,y+.338,z,.051,.056,.051,8);
  rod(g,cut,x,y+.379,z,.037,.04,.043,7);
 }
 function hammer(x,y,z){
  box(g,iron,x,y+.062,z,.108,.122,.221);
  box(g,oak,x+.175,y+.057,z,.423,.047,.048);
  box(g,steel,x,y+.062,z+.109,.101,.117,.014);
 }
 function lamp(x,y,z){
  rod(g,iron,x,y+.039,z,.117,.078,.104,8);
  rod(g,0xe29b49,x,y+.175,z,.085,.203,.074,8);
  for(const s of sides)box(g,iron,x+s*.085,y+.173,z,.023,.227,.055);
  rod(g,iron,x,y+.309,z,.121,.085,.049,8);
  hoop(g,brass,x,y+.401,z,.063,.012);
 }

 switch(p.name){
  // Greenhollow · well green
  case 'The Gilded Sheaf':{
   k.table(g,0,0,0);
   clothEnd(-.255,.419,.371,green);
   rod(g,oak,-.257,.809,.01,.111,.111,.19,10);
   rod(g,0xcc792e,-.257,.867,.01,.169,.009,.169,10);
   for(const [x,z] of [[-.31,.073],[-.209,.027],[-.244,-.066]])
    ball(g,straw,x,.875,z,.029,.019,.027,rough);
   beam(g,pine,[-.3,.863,.043],[-.567,1.089,.09],.019,.028,6);
   mug(.485,.74,-.088,green);
   loaf(.114,.74,-.116);
   chips(.193,.74,.12,cut,5);
   for(const [x,z] of [[.33,.17],[.36,.092],[.43,.133]])rod(g,brass,x,.746,z,.036,.012,.036,7);
   return 'Barley broth, bread crumbs and three coins on Bess’s green runner';
  }
  case 'Flour House':{
   // A loaded peel still rests across both crates.
   k.crate(g,-.384,0,0);
   k.crate(g,.31,0,0);
   box(g,pine,.217,.477,.042,.844,.062,.413);
   box(g,oak,-.359,.482,.04,.743,.064,.081);
   for(const [x,z] of [[.002,-.033],[.402,-.047],[.229,.139]])loaf(x,.508,z);
   beam(g,bark,[-.481,.45,-.151],[-.492,1.3,-.086],.033,.036,7);
   box(g,pine,-.49,1.412,-.08,.389,.395,.061).rotation.z=.066;
   ball(g,linen,-.337,.46,.133,.105,.032,.069,rough);
   chips(.343,0,.199,cut);
   return 'Three scored loaves cooling on a peel beside the flour spill';
  }
  case 'Clapper Forge':{
   rod(g,bark,-.271,.342,0,.269,.76,.235,9);
   rod(g,cut,-.271,.727,0,.232,.021,.232,9);
   for(const y of [.164,.611])rod(g,iron,-.271,y,0,.27-.04*y,.07,.27-.04*y,9);
   hammer(-.376,.739,-.078);
   // One end of the shoe is still straight.
   for(let i=0;i<6;i++){
    const a=i*.6;
    box(g,steel,-.304+.099*Math.cos(a),.766,.055+.099*Math.sin(a),.05,.049,.074).rotation.y=-a;
   }
   box(g,steel,-.205,.766,.006,.052,.049,.149);
   k.pail(g,.521,0,.089);
   rail(.381,.682,1.302);
   for(const x of [.223,.496]){
    box(g,steel,x,1.016,-.035,.059,.492,.043);
    for(let i=0;i<5;i++)box(g,iron,x,.864+.071*i,-.01,.028,.03,.008);
    hoop(g,iron,x,.753,-.03,.061,.025);
    box(g,iron,x,1.29,-.082,.04,.042,.155);
   }
   chips(.068,0,.188,iron,8);
   return 'A half-turned horseshoe under two punched gate straps';
  }
  case 'Wayside Chapel':{
   for(const s of sides){
    box(g,0x897864,s*.455,.34,0,.234,.764,.383);
    box(g,0xb7a58d,s*.455,.096,0,.304,.194,.478);
   }
   box(g,0xcfbea2,0,.781,0,1.358,.162,.52);
   box(g,0x813944,0,.87,.016,.402,.02,.501);
   box(g,0x813944,0,.611,.267,.402,.531,.017);
   box(g,straw,0,.557,.278,.219,.219,.014).rotation.z=Math.PI/4;
   box(g,0x813944,0,.557,.288,.128,.128,.013).rotation.z=Math.PI/4;
   for(const [x,z,h] of [[-.505,-.114,.309],[-.316,.088,.128],[.291,-.045,.356],[.508,.046,.197]]){
    rod(g,brass,x,.881,z,.096,.038,.082,8);
    rod(g,linen,x,.9+h/2,z,.06,h,.055,8);
    rod(g,soot,x,.915+h,z,.009,.034,.007,5);
    rod(g,linen,x+.039,.85+h,z+.035,.018,.118,.012,6);
   }
   for(let i=0;i<3;i++)ball(g,linen,-.432+i*.052,.868,.121-i*.037,.041,.013,.028,rough);
   k.pot(g,0,0,.03,0x864858);
   for(const s of [-1,0,1]){
    const h=.55-.068*Math.abs(s);
    beam(g,green,[0,.288,.03],[s*.121,h,.083],.011,.012,6);
    ball(g,s?0xb24e47:linen,s*.121,h,.083,.061,.053,.058,rough);
   }
   return 'Spent votives and dripped wax on Vera’s embroidered runner';
  }

  // Greenhollow · field edge
  case 'Barley Mill':{
   k.sack(g,-.516,0,0);
   k.crate(g,.156,0,0);
   rod(g,oak,.163,.602,.015,.164,.307,.207,10);
   for(const y of [.485,.724])rod(g,iron,.163,y,.015,.177+(y-.48)*.148,.038,.181+(y-.48)*.148,10);
   ball(g,linen,.163,.755,.015,.192,.071,.192,rough);
   // Scoop half sunk in the meal, with a streak down the near side.
   rod(g,pine,.08,.808,-.042,.065,.091,.092,7);
   beam(g,oak,[.084,.824,-.087],[-.235,1.176,-.114],.031,.023,7);
   box(g,linen,.16,.653,.211,.065,.25,.026).rotation.z=.111;
   ball(g,linen,.161,.46,.204,.102,.027,.059,rough);
   for(let i=0;i<8;i++)ball(g,linen,.087+i*.057,.007,.21+.056*Math.sin(i*4),.049,.016,.039,rough);
   sheaf(.552,-.08,1.29);
   return 'A flour scoop left in an overflowing mill measure';
  }
  case 'Granary':{
   rail(0,1.39,1.247);
   box(g,bark,0,1.046,-.057,1.135,.553,.08);
   box(g,0x33403b,0,1.045,-.012,1.017,.466,.016);
   // Six outbound marks, none in the return column.
   box(g,linen,0,1.046,.003,.012,.446,.01);
   for(let i=0;i<6;i++)box(g,linen,i===4?-.347:-.434+i*.057,1.104,.007,i===4?.019:.015,
    i===4?.288:.151,.012).rotation.z=i===4?-.995:.071*i;
   box(g,oak,0,.765,.015,1.178,.057,.187);
   box(g,linen,.367,.805,.045,.147,.027,.035).rotation.y=-.214;
   k.crate(g,.276,0,.033);
   k.sack(g,-.233,0,.042);
   for(const x of [.137,.314,.44]){
    box(g,cut,x,.476,.084,.074,.042,.294).rotation.y=.107;
    box(g,red,x+.01,.5,.153,.055,.01,.029);
   }
   chips(-.079,0,.178,straw,5);
   return 'Tal’s six chalk marks and an empty returns column';
  }
  case 'Threshing Barn':{
   sheaf(-.439,-.04,1.289);
   sheaf(-.097,.09,.882);
   // Leather thong of a folded flail around a resting pole.
   beam(g,pine,[.273,-.041,-.05],[.564,1.597,-.144],.038,.033,7);
   rod(g,red,.559,1.565,-.135,.053,.069,.056,7);
   beam(g,bark,[.557,1.561,-.132],[.663,1.478,-.041],.022,.025,6);
   beam(g,oak,[.663,1.49,-.041],[.479,.751,.092],.047,.063,7);
   box(g,bark,.412,.311,-.191,.489,.685,.13);
   box(g,oak,.412,.628,-.121,.588,.08,.35);
   box(g,iron,.53,.359,-.116,.079,.592,.023).rotation.z=.199;
   box(g,iron,.392,.679,-.064,.123,.093,.119);
   chips(.277,0,.161,straw,9);
   return 'A flail folded over its handle beside tied sheaves and chaff';
  }
  case 'Byre':{
   k.stool(g,.411,0,.039);
   k.pail(g,.413,.43,.037);
   rod(g,linen,.413,.784,.037,.144,.012,.144,11);
   rod(g,oak,-.319,.423,-.055,.231,.905,.163,12);
   for(const y of [.132,.54,.821])rod(g,iron,-.319,y,-.055,.243-y*.077,.049,.238-y*.077,12);
   rod(g,cut,-.319,.885,-.055,.189,.04,.185,12);
   rod(g,pine,-.319,1.202,-.055,.032,.61,.032,7);
   box(g,bark,-.319,1.508,-.055,.369,.064,.068);
   box(g,blue,-.291,.751,.148,.194,.353,.023).rotation.z=.098;
   box(g,blue,-.309,.919,.028,.193,.023,.258);
   for(let i=0;i<6;i++)ball(g,linen,.382-.098*i,.007,.197+.051*Math.sin(i*2),.052,.011,.036,rough);
   return 'Butter churn, blue rag and a trail of milk from Cora’s pail';
  }
  case 'Thistle Farm':{
   k.table(g,0,0,0);
   // Edda has pricked out two rows, leaving a gap for the dibber.
   box(g,bark,-.164,.803,-.026,.918,.126,.387);
   box(g,0x392822,-.164,.869,-.026,.87,.02,.341);
   for(let i=0;i<5;i++)for(const s of sides){
    if(i===4&&s===1)continue;
    const x=-.506+.169*i,z=-.029+.081*s;
    for(const dir of sides)beam(g,dir>0?0x759d39:0x427446,[x,.867,z],
     [x+dir*.059,.971+.031*((i+s+2)%3),z+.025*dir],.017,.034,5);
   }
   beam(g,pine,[.179,.851,.052],[.277,1.219,.013],.016,.039,7);
   ball(g,oak,.281,1.236,.013,.063,.049,.057,rough);
   k.pot(g,.49,.74,-.062,0x975133);
   chips(.447,.74,.161,0x392822,6);
   return 'A dibber in the last gap in Edda’s seedling tray';
  }
  case 'Honeysuckle Farm':{
   rail(0,1.298,1.406);
   for(const [x,h,c] of [[-.354,.951,green],[.013,.766,0x804577],[.35,1.131,red]]){
    box(g,c,x,1.44-h/2,-.03,.319,h,.047);
    box(g,c,x,1.458,-.101,.317,.044,.175);
    for(const sign of sides)box(g,cut,x,1.519-h+sign*.026,-.003,.307,.018,.01);
   }
   box(g,green,.031,.891,-.002,.154,.181,.018).rotation.z=.17;
   for(let i=0;i<4;i++)box(g,linen,-.018+i*.034,.96+i*.006,.011,.012,.045,.008);
   k.stool(g,-.325,0,.081);
   for(const [x,z,c] of [[-.386,.139,red],[-.258,.029,straw]]){
    rod(g,c,x,.508,z,.057,.143,.057,8);
    for(const h of [.446,.578])rod(g,pine,x,h,z,.074,.028,.074,8);
   }
   chips(.147,0,.171,0x804577);
   return 'A pocket half stitched onto Mag’s purple apron';
  }
  case 'Barley End':{
   k.crate(g,-.455,0,-.038);
   k.crate(g,.181,0,-.026);
   k.basket(g,-.452,.45,-.044,red);
   box(g,oak,.288,.476,.018,.664,.054,.444);
   for(let i=0;i<5;i++){
    const x=.051+i*.102,z=-.124+i%2*.156;
    ball(g,i%2?0xaac04c:0xc84923,x,.563,z,.077,.082,.077,rough);
    beam(g,bark,[x,.612,z],[x+.024,.676,z],.007,.009,5);
    ball(g,0x6d3522,x,.553,z+.067,.032,.034,.017,rough);
   }
   box(g,steel,.14,.514,.159,.186,.018,.052).rotation.y=.174;
   box(g,bark,.314,.515,.129,.182,.033,.041).rotation.y=.174;
   for(const [x,z] of [[.53,.183],[.619,.017],[.364,.247]])
    ball(g,0x973b1e,x,.051,z,.073,.063,.071,rough);
   chips(.579,0,.164,red,4);
   return 'Bruised windfalls set aside for the baker beside Kit’s paring knife';
  }

 }
}

// The quiet side of a building tells a different part of its story.
// Keep enough of the work in progress that it reads without its owner.
function yardScene(g,p,k){
 if(p.kind==='croft')return croftStory(g,p,k,true);
 const {name,kind,town,ward,seed}=p;
 if(town==='V01'){
  const story=greenYardScene(g,p,k);
  if(story)return story;
 }
 const cast=worldRandom('yard contents',seed);
 const board=tim(cast()<.5?0x885535:0x9b704b),slate=0x5c5150,edge=0xbeb9a3;
 const hearth=town==='V03'||town==='V02';
 const tint=[0xa23932,0xc58236,0x296060,0x7d494d,0x445682][floor(cast()*5)];
 const left=cast()<.5?1:-1;
 function flowering(x,y,z,c,height){
  k.pot(g,x,y,z,c);
  for(let i=0;i<5;i++){
   const h=height*cast(.71,1),a=i*2.39;
   const tip=[x+.14*sin(a),y+.26+h,z+.123*cos(a)];
   beam(g,0x52632e,[x,y+.25,z],tip,.014,.011,4);
   ball(g,0x70863f,x+.092*sin(a),y+.228+h*.67,z+.09*cos(a),.111,.079,.075,rough);
   ball(g,i%2?tint:0xffdf8f,...tip,.066,.081,.063,rough);
  }
 }
 // Fuel, washing and service work depend on what the household makes.
 // Each kit uses the same surveyed 1.58 m strip, including its offcuts.
 const serves=(...places)=>places.includes(name);
 if(serves('Clapper Forge','Rivet Forge','Wainwright','High Smithy','Coppersmith','West Armoury','Shield and Spur','The Chain Shed','Ironwash Smelter','Iron Warehouse')){
  const w=group(g,left*.292,0,.026,cast(-.1,.1));
  for(const s of [-1,1]){
   for(const a of [-1,1])box(w,board,a*.154,.31,s*.151,.081,.689,.077).rotation.z=a*.204;
   box(w,board,0,.578,s*.153,.628,.081,.074);
   rod(w,slate,0,.698,s*.147,.062,.197,.062,8).rotation.x=PI/2;
  }
  rod(w,0x928977,0,.698,0,.374,.168,.369,13).rotation.x=PI/2;
  beam(w,slate,[0,.698,.233],[.124,.492,.233],.038,.036,5);
  beam(w,board,[.124,.492,.233],[.124,.492,.3],.045,.044,6);
  k.pail(g,-.545*left,0,-.099);
  for(let i=0;i<4;i++)box(g,i===2?edge:slate,-.345*left,.029+.045*i,.131,.479,.054,.074).rotation.y=cast(-.264,.232);
  return 'Hand-cranked grindstone with flat stock and a cooling pail';
 }
 if(serves('Herring Shed','Eel House','Smoke and Salt','The Smelt','Kingfisher','Whitebait','The Hook','Boatshed')){
  for(const s of [-1,1])box(g,board,.632*s,.7,-.12,.071,1.43,.074);
  box(g,board,0,1.34,-.063,1.448,.086,.084);
  const n=3+seed%3;
  for(let i=0;i<n;i++){
   const h=cast(.42,.662),x=(i-(n-1)/2)*.217;
   beam(g,0x9a7043,[x,1.37,-.081],[x,1.234,.022],.015,.013,4);
   const fish=group(g,x,1.245,.022,cast(-.48,.46));
   fish.rotation.z=cast(-.144,.156);
   rod(fish,0x556875,0,-.058,0,.099,.111,.023,5).scale.z=.42;
   ball(fish,0x94a497,0,-h/2-.078,0,.083,h/2,.055,rough);
   ball(fish,0x343032,-.023,-h*.857-.078,.041,.016,.018,.014,rough);
  }
  k.basket(g,.433*left,0,.033);k.pail(g,-.142*left,0,.061);k.pot(g,-.565*left,0,-.041);
  return 'Gutted lake fish hanging to dry above a brine jar';
 }
 if(serves('Barley Mill','Flour House','Threshing Barn','Granary','Tithe Barn','Snowbread','Rye and Roll','Lakeside Mill','Thistle Farm')){
  k.crate(g,-.462*left,0,-.012);
  k.sack(g,-.481*left,.457,-.042);k.sack(g,-.054*left,0,.018);
  const bin=group(g,.374*left,0,-.026,cast(-.147,.205));
  rod(bin,board,0,.198,0,.223,.412,.303,11);
  for(const y of [.09,.331])rod(bin,slate,0,y,0,.235+.192*y,.043,.245+.192*y,11);
  ball(bin,0xe5bd67,0,.397,0,.283,.057,.283,rough);
  const scoop=group(bin,.082,.448,0,-.53);scoop.rotation.z=.546;
  rod(scoop,0x975835,0,0,0,.084,.093,.092,7);
  beam(scoop,board,[.076,.007,0],[.293,.018,0],.024,.023,6);
  for(let i=0;i<15;i++)ball(g,0xe5bd67,cast(-.113,.267)*left,.012,cast(.193,.304),.028,.013,.019,rough);
  return 'Spilled grain and a wooden measure left in the bin';
 }
 if(serves('Bark Hut','Byre','Timber Store','Blackwood Sawmill','Flight and Feather','White Fir','Sail Loft','Dovetail','Braced Bunkhouse','The Landing','Cooperage')){
  for(const s of [-1,1])box(g,board,s*.477,.074,0,.12,.19,.54);
  const rows=3+seed%4;
  for(let i=0;i<rows;i++){
   for(const s of [-1,1])box(g,i%2?board:0xbd8755,cast(-.084,.073),.207+i*.119,s*.11,1.348,.09,.204);
   if(i+1<rows)for(const s of [-1,1])box(g,board,s*.398,.266+i*.119,0,.052,.034,.49);
  }
  const saw=group(g,left*.049,.251+rows*.119,0,cast(-.106,.108));
  box(saw,edge,.024,0,0,.742,.025,.146);
  for(let i=0;i<12;i++)box(saw,slate,i*.056-.314,0,.082,.037,.023,.042).rotation.y=.65;
  box(saw,0x743c26,-.434,0,0,.216,.059,.089);
  for(let i=0;i<6;i++)box(g,0xe7bd7d,cast(-.368,.317),.022,cast(.194,.276),.068,.034,.043).rotation.y=i;
  return 'A hand saw left on a stack of newly cut boards';
 }
 if(kind==='temple'||serves('Crown House','Larch Court','The Water Mark','The Archivist','Raven Bank','Carvers’ Court','Goldweaver','East Lodge')){
  const stone=town==='CT01'?0xc9bca1:0xbd9879;
  for(const s of [-1,1])box(g,stone,s*.411,.245,0,.14,.53,.42);
  box(g,stone,0,.523,0,1.473,.106,.5);
  for(const s of [-1,1])flowering(.52*s,.58,-.047,stone,cast(.38,.57));
  const a=group(g,0,.589,.016,.142*left);
  for(const s of [-1,1]){
   const page=group(a,s*.148,.033,0);page.rotation.z=s*.096;
   box(page,tint,0,0,0,.297,.051,.378);
   box(page,0xf4dcad,0,.03,0,.288,.021,.35);
   for(let j=0;j<5;j++)box(page,slate,0,.043,j*.047-.113,.213-.016*(j%3),.004,.008);
  }
  return 'Book left open on a stone bench between flowering pots';
 }
 if(['castle','cityhall','temple','manor','terrace'].includes(kind)){
  // A gardener has stopped halfway through clipping the bay.
  const s=left,stone=town==='CT01'?0xc1b39b:0xc79575;
  const a=group(g,s*.439,0,.013,.26);
  for(const [h,r,l] of [[.06,.297,.14],[.249,.191,.27],[.407,.258,.107],[.568,.226,.237],[.694,.269,.063]])
   rod(a,stone,0,h,0,r,l,r,8);
  rod(a,board,0,.94,0,.059,.57,.047,6);
  for(let j=0;j<7;j++)ball(a,j%2?0x556c29:0x395326,.097*sin(j),1.284+.16*cos(j*2.71),.097*cos(j),.25,.214,.215,rough);
  flowering(-s*.036,.015,-.125,stone,cast(.23,.48));
  k.stool(g,-s*.478,0,.046);
  for(const d of [-1,1]){
   const h=group(g,-s*.478,.456,.044,.29+d*.281);
   box(h,0x543322,.102,0,0,.178,.034,.031);
   box(h,edge,-.067,.01,0,.179,.023,.042);
  }
  for(let j=0;j<6;j++)ball(g,0x566628,cast(-.34,.33),.012,cast(.04,.278),.063,.026,.036,rough);
  return 'Fresh clippings and open shears';
 }
 if(ward==='Fishing quay'||['Kingfisher','Ropemakers','The Hook','Anchor Court','Otter House'].includes(name)){
  const w=cast(.58,.725);
  for(const s of [-1,1])box(g,board,s*w,.674,-.175,.07,1.406,.074);
  // Repair a torn mesh. Fill alternating knots with cork floats.
  const knot=(i,j)=>[w*(i/4-1)+.048*(j%2),1.31-.148*j-.133*sin(i*PI/8),-.142+.082*cos(i+j)];
  for(let i=0;i<=8;i++){
   if(!(i%2))ball(g,i%4?0xdb9954:tint,...knot(i,0),.067,.087,.067,rough);
   for(let j=0;j<5;j++)for(const d of [-1,1]){
    if((i+j)%2||i+d<0||i+d>8||(j===3&&i===5))continue;
    beam(g,0xa88755,knot(i,j),knot(i+d,j+1),.019,.019,4);
   }
  }
  k.basket(g,.383*left,0,.078);
  k.pail(g,-.164*left,0,.093);
  for(let i=0;i<3;i++)rod(g,0x80552f,-.574*left,.051+i*.071,.058,.143,.068,.142,8);
  return 'Net with an unknotted tear, spare corks and creel';
 }
 if(['barracks','tower','stable'].includes(kind)&&town==='CT01'){
  for(const s of [-1,1])box(g,board,s*.54,.595,-.182,.087,1.223,.08);
  box(g,board,0,1.087,-.116,1.44,.093,.083);
  for(const x of [-.643,-.469,-.284]){
   beam(g,board,[x,.005,.107],[x+.069,1.509,-.079],.028,.025,6);
   rod(g,edge,x+.072,1.57,-.082,.071,.202,.005,5);
  }
  for(const x of [.165,.465]){
   const a=group(g,x,.431,.027,.063);
   a.rotation.x=-.19;
   rod(a,x>.29?0x314973:board,0,0,0,.419,.072,.414,10).rotation.x=PI/2;
   rod(a,slate,0,0,.057,.118,.089,.059,8).rotation.x=PI/2;
  }
  return 'Replacement shafts and two shields left for drill';
 }
 if(serves('Sailmakers’ Court','Cloth Warehouse','The Cotton House','Pitch End','The Canvas House','Red Silk','Silver Needle','Glovers’ Row','Pewter and Lace','Russet House','The Patch','Hare House')){
  const dye=cloth(tint);
  k.crate(g,-left*.453,0,.012);
  for(let i=0;i<3;i++){
   const h=cast(.652,1.124),x=left*(.413-i*.235);
   const roll=group(g,x,0,-.061,.158);
   rod(roll,board,0,h/2,0,.048,h,.048,7);
   rod(roll,i===0?dye:cloth(i===1?0xeed494:0x32606e),0,h*.466,0,.117,h*.936,.117,9);
   for(const y of [.23,.68])rod(roll,0x96673f,0,h*y,0,.121,.033,.121,9);
  }
  for(let i=0;i<3;i++)box(g,i===1?dye:cloth(0xe4cfad),-left*.449,.479+.059*i,.009,.465,.058,.361).rotation.y=.073*i;
  k.basket(g,.655*left,0,.114).scale.setScalar(.612);
  return 'Bound bolts and folded remnants awaiting collection';
 }
 if(ward==='Warehouse row'||['warehouse','barn','mill','windmill','stable','guild'].includes(kind)){
  const a=k.crate(g,-left*.453,0,.027);
  a.rotation.y=cast(-.103,.108);
  if(seed%2)k.sack(g,-left*.431,.448,.026);
  else k.crate(g,-left*.441,.451,.023).rotation.y=-.117;
  k.sack(g,-left*.01,0,.012);
  const cask=group(g,.453*left,0,-.013,.18);
  form(cask,board,[[-.01,.231,.23],[.392,.285,.28],[.801,.238,.238]],10);
  for(const y of [.098,.548,.728]){
   const radius=.291-.12*abs(.39-y);
   rod(cask,slate,0,y,0,radius,.055,radius,10);
  }
  // The receiving ticket has been nailed down against the wind.
  const ticket=group(cask,0,.814,0,cast(-.5,.5));
  box(ticket,0xffe6ae,0,0,0,.278,.008,.201);
  for(let i=-1;i<=1;i++)box(ticket,slate,.028,.006,i*.043,.136,.004,.009);
  rod(ticket,tint,-.088,.009,.05,.034,.018,.034,7);
  return 'Freight set aside with a customs ticket';
 }
 if(serves('The Hanging Bell','The Last Shift','The Three Lanterns','The Watch Kitchen','Butcher','Foreman’s House','Sparrow Hall','The Wine Factor')){
  k.table(g,0,0,0);
  k.pail(g,.5*left,0,.022);k.basket(g,-.213*left,0,.029,0x84934a);
  k.pot(g,.481*left,.743,-.058,tint);
  for(let i=0;i<3;i++){
   const a=group(g,left*(i*.251-.535),.742,cast(-.07,.112),cast(-.72,.72));
   rod(a,board,0,.095,0,.08,.19,.084,8);
   rod(a,0x382116,0,.192,0,.069,.005,.069,8);
   for(const y of [.038,.166])box(a,board,.103,y,0,.08,.021,.029);
   box(a,board,.134,.101,0,.021,.146,.029);
  }
  rod(g,0x96602e,.211*left,.745,.111,.149,.007,.084,9).scale.z=.621;
  return 'An emptied pitcher and a round of mugs waiting for a wash';
 }
 if(serves('Poppy House','South Croft','Barley End','Old Slate','Needle House','Firedamp Cottage','Day Bunkhouse','Holly House','Lantern Lane','Hearth Lodge','Crow Lane','Oyster','Old Quays')){
  k.stool(g,.496*left,0,-.045);
  k.boots(g,.116*left,0,-.052);
  const toy=group(g,-.393*left,0,.066,.153*left);
  box(toy,tint,0,.123,0,.398,.087,.194);
  for(const s of [-1,1]){
   box(toy,board,0,.191,s*.088,.412,.101,.032);
   for(const d of [-1,1])rod(toy,0xc79462,.134*d,.083,s*.121,.092,.044,.091,8).rotation.x=PI/2;
  }
  for(let i=0;i<3;i++)box(toy,[0x437662,0xc77532,0xcaa964][i],i*.105-.109,.231,0,.093,.149,.096).rotation.z=i*.154;
  beam(toy,0xd19a58,[.191,.157,0],[.331,.014,.026],.012,.013,4);
  beam(toy,0xd19a58,[.331,.014,.026],[.529,.01,.162],.013,.014,4);
  return 'Small painted pull cart abandoned beside muddy boots';
 }
 if(kind==='inn'||kind==='shop'||['The Watch Kitchen','Tanner House','Half Moon','Madder House','Honeysuckle Farm','Eaves End'].includes(name)){
  const x=.371*left;
  const tub=group(g,x,0,-.02);
  rod(tub,board,0,.196,0,.234,.412,.303,11);
  for(const y of [.063,.364])rod(tub,slate,0,y,0,.245+.164*y,.049,.254+.163*y,11);
  rod(tub,0x618587,0,.406,0,.274,.007,.274,11);
  surface(tub,cloth(tint),6,4,(u,v)=>[u*.284-.133,.435-.307*v**3+.021*sin(u*15),.168+.159*sin(v*1.644)]);
  k.pail(g,-x*.352,0,.123);k.stool(g,-x*1.47,0,-.062);
  for(let j=0;j<3;j++)box(g,cloth(j===1?tint:0xe9dbc5),-x*1.44,.467+j*.072,-.07,.371,.071,.251).rotation.y=-.09*j;
  return 'Half-rinsed cloth and folded linen';
 }
 if(hearth||kind==='cabin'||kind==='thatch'||seed%4===0){
  const n=kind==='cabin'||kind==='thatch'?2:1;
  for(let i=0;i<n;i++)k.logs(g,-left*.398,i*.416,-.045+i*.043);
  const axe=group(g,.327*left,0,-.018,cast(-.24,.24));
  rod(axe,0x5b412c,0,.204,0,.254,.445,.203,9);
  rod(axe,0xc79462,0,.432,0,.174,.017,.174,9);
  box(axe,slate,0,.525,0,.191,.212,.064).rotation.z=.294;
  box(axe,edge,.008,.448,0,.218,.048,.077).rotation.z=.294;
  beam(axe,board,[0,.587,0],[-.493*left,1.112,.024],.049,.036,6);
  for(let i=0;i<7;i++)box(g,i%2?0xd4a164:board,cast(-.01,.632)*left,.023,.223+cos(i)*.068,.137,.04,.043).rotation.y=i*1.28;
  return 'An axe sunk in a chopping block and split kindling';
 }
 if(seed%3===1||kind==='tenement'){
  const high=cast(.857,1.43);
  for(let j=0;j<4;j++){
   const h=high*cast(.79,1.15);
   box(g,j===2?0xb88e55:board,left*(j*.198-.097),h/2,-.103,.171,h+.064,.056).rotation.z=left*.125;
  }
  k.broom(g,-left*.668,0,-.046);k.boots(g,-left*.427,0,.079);
  k.pail(g,left*.361,0,.117);
  return 'Muddy boots and salvaged planking';
 }
 k.crate(g,.456*left,0,-.034);
 flowering(.497*left,.451,-.027,0xbb6a41,cast(.204,.492));
 flowering(.019,0,.049,tint,cast(.221,.477));
 k.basket(g,-.471*left,0,-.035,seed%2?0x8e9f48:0xb24627);
 return 'Kitchen garden with potted herbs and a day’s picking';
}

// Survey the working edge of a plot once, after the yard fixtures and the
// appointments have been laid out. Draw distance never changes collision.
function planStreetLife(){
 const entries=[],yards=[],stops=[],lines=[];
 for(const a of lanes)for(let i=1;i<a.path.length;i++){
  const p=a.path[i-1],q=a.path[i];
  lines.push([p.x,p.z,q.x,q.z]);
 }
 for(const n of npcs)if(n.house||n.saveId==='green.alwin'){
  for(const a of [...n.patrol,...(n.appointments||[]).map(t=>t[3]),n.counter,n.rainPost])
   if(a)stops.push(a);
 }
 const rooms=plots.filter(p=>p.town).flatMap(p=>p.rooms);
 const edges=new Map();
 function survey(p){
  const reach=max(p.w,p.d)/2+5;
  const close=(x,z,r=0)=>abs(x-p.x)<reach+r&&abs(z-p.z)<reach+r;
  return {
   lanes:lines.filter(([x,z,a,b])=>close(x,z,max(abs(x-a),abs(z-b)))),
   feet:stops.filter(([x,z])=>close(x,z)),
   walls:solids.filter(o=>close(o.x,o.z,o.w+o.d)&&!(o.maxFeet<p.y-1||o.minFeet>p.y+1.93))
  };
 }
 function clear(b,edge,extra){
  // Test in both local frames. Account for rotated neighbours, street
  // posts and market queues as well as the centre line of the walk.
  if(edge.feet.some(([x,z])=>within(b,x,z,.49)))return false;
  if(edge.lanes.some(line=>segmentHits(b,...line,extra?.65:.44)))return false;
  // A driver rounds the same bend from two directions. Leave a refuge
  // on the building side so pedestrians can step clear of the lane
  // while the team is turning.
  if(traceRoad(b.x,b.z)<4.2||extra&&traceTrail(b.x,b.z)<2.1)return false;
  for(const o of edge.walls){
   const dx=b.x-o.x,dz=b.z-o.z;
   if(abs(dx)>o.w+o.d+1.4||abs(dz)>o.w+o.d+1.4)continue;
   const c=abs(b.c*o.c+b.s*o.s),s=abs(b.s*o.c-b.c*o.s);
   if(abs(dx*o.c-dz*o.s)<o.w+c*b.w+s*b.d+.035&&abs(dx*o.s+dz*o.c)<o.d+s*b.w+c*b.d+.035&&
      abs(dx*b.c-dz*b.s)<b.w+c*o.w+s*o.d+.035&&abs(dx*b.s+dz*b.c)<b.d+s*o.w+c*o.d+.035)return false;
  }
  return true;
 }
 function choose(p,extra){
  const edge=survey(p),W=p.w/2,D=p.d/2;
  const sign=p.seed%2?1:-1;
  const rich=p.kind==='cityhall'||p.kind==='temple'||p.kind==='castle';
  const booth=false;
  const width=greenEntry(p).width;
  let best,cost=Infinity;
  function candidate(side,u,gap,rank){
   if(p.entryX&&!side&&abs(u-p.entryX)<width+1.01)return;
   const a=p.angle+side*PI/2,s=sin(a),c=cos(a);
   const v=(abs(side)===1?W:D)+gap;
   const x=p.x+c*u+s*v,z=p.z-s*u+c*v;
   if(p.wing&&plotDistance(p,x,z)<.51)return;
   const b={x,z,w:.79,d:.32,s,c};
   if(rank>=cost||!clear(b,edge,extra))return;
   const h=elevation(x,z);
   let low=h,high=h;
   for(const i of [-.76,0,.76])for(const j of [-.31,.31]){
    const y=elevation(x+i*c+j*s,z-i*s+j*c);
    low=min(low,y);high=max(high,y);
   }
   const slope=high-low;
   const score=rank+slope*7;
   if(score>=cost||slope>(extra?.26:.48))return;
   cost=score;
   best={...b,y:high-.008,low,p,side,u,gap,angle:a};
  }
  if(!extra){
   const end=W-.83,start=width+1.03;
   const favoured=max(start,min(end,W*(.54+.19*((p.seed>>>4)%11)/10)));
   for(const s of [sign,-sign])for(const u of [favoured,end,start,(end+start)/2,W*.43]){
    if(u<start-.04||u>W-.55)continue;
    const apron=booth?1.014:rich?.84:.591+.044*((p.seed>>>8)%5);
    for(const gap of [apron,apron+.24,.58,1.38]){
     candidate(0,s*u,gap,.17*abs(u-favoured)+(s===sign?0:.12)+(booth&&gap<.995?2:0)+abs(apron-gap));
    }
   }
  }
  const main=edges.get(p);
  if(extra||!best||cost>1.8){
   // Put fuel, household chores and repairs along the less formal edges.
   const faces=extra?[2,-sign,sign,0]:[sign,-sign,2];
   for(const side of faces){
    const span=abs(side)===1?D:W;
    for(const t of [-.64,.58,-.12,.24]){
     const u=t*span;
     if(!side&&(abs(u)<width+1.02||main?.side===0&&main.u*u>0))continue;
     const pref=(p.seed>>>6)%3;
     const base=extra?abs(faces.indexOf(side)-pref)*.22:1.75+(side===2?1:0)-t*.41;
     candidate(side,u,side||!booth?.59:1.06,base);
    }
   }
  }
  if(!best)return;
  const {x,y,z,s,c,w,d}=best;
  // The hero can jump over a low load. Small goods should not tug the camera.
  const rec={x,z,s,c,w:w-.04,d:d-.036,h:.87,base:y,maxFeet:y+.94,streetGoods:p.id};
  solids.push(rec);
  const lot=p.room.lot||p;
  (lot.streetGoods??=[]).push(rec);
  return best;
 }
 for(const {p} of rooms){
  const a=choose(p,false);
  if(!a)throw Error('Missing clear work area at '+p.id);
  edges.set(p,a);entries.push(a);
 }
 for(const {p} of rooms){
  if(p.kind==='gatehouse')continue;
  const b=choose(p,true);
  if(b)yards.push(b);
 }
 return {entries,yards};
}

// Markets are stocked by the seller's actual appointment. No stock or
// weather state to serialise: restoring the actor and clock is sufficient.
const settlementWeather=(()=>{
 const stalls=[],cloths=[],stacks=[],meals=[];
 const pose=new T.Object3D();
 // The same times drive the household visit and what is left on the line
 // after a fast journey. Night crews and hunters keep their own shifts.
 function washDay(p){
  if(p.name!=='Honeysuckle Farm')return;
  return {hang:7.12+p.seed%9*.083,gather:17.45+p.seed%5*.18};
 }
 let smoke,drops;
 function market(t,x,z,a,stock,vendor){
  const host=group(world,t.x+x,elevation(t.x+x,t.z+z),t.z+z,a);
  host.name=t.name+' · market stock';
  host.visible=false;
  const closed=group(world,host.position.x,host.position.y,host.position.z,a);
  closed.name=t.name+' · folded stall';
  // A knotted rain sheet and a pair of empty upturned baskets.
  for(const s of [-1,1]){
   const b=group(closed,s*1.12,1.19,.483,.097*s);
   rod(b,0x966134,0,.142,0,.239,.275,.16,10);
   for(const j of [0,.088,.241])rod(b,0xc89050,0,j,0,.249-j*.29,.034,.24-j*.29,10);
  }
  for(const s of [-1,1]){
   rod(closed,0x77533c,s*.391,1.313,.517,.122,.037,.122,8).rotation.z=PI/2;
  }
  rod(closed,cloth(0xc9ae83),0,1.313,.517,.107,1.28,.107,9).rotation.z=PI/2;
  pack(closed,false);closed.visible=false;
  stalls.push({host,closed,town:t.id,stock,vendor});
 }
 function laundry(p,resident){
  const low=p.kind==='tenement',len=low?p.w*.765:min(4.44,p.w*.56);
  const height=low?p.h-.239:min(p.h-.42,3.54);
  const q=plotPoint(p,0,p.d/2+.626);
  const pivot=group(world,q.x,p.y+height,q.z,p.angle);
  pivot.name=p.name+' · washing';
  if(!low){
   for(const s of [-1,1])box(pivot,tim(0x865434),s*len/2,0,-.344,.097,.098,.84);
   for(let j=0;j<9;j++){
    const peg=u=>[len*(u-.5),-.556*u*(1-u),0];
    beam(pivot,0x725031,peg(j/9),peg((j+1)/9),.022,.022,4);
   }
   pack(pivot,false);
  }
  // Rope tail and cleat let the resident lower the line from the step.
  const tackle=group(pivot);
  const reach=height-1.69;
  beam(tackle,0x966635,[-len/2,0,0],[-1.226,-.197,-.074],.017,.017,4);
  beam(tackle,0x966635,[-1.226,-.197,-.074],[-1.206,-reach,-.202],.018,.018,4);
  box(tackle,tim(0x865434),-1.206,-reach,-.41,.08,.105,.481);
  box(tackle,tim(0xc69a63),-1.206,-reach,-.181,.155,.14,.079);
  pack(tackle,false);
  const line=group(pivot),draw=worldRandom('wash day',p.seed);
  // Leave the central name board legible from both approaches. Peg
  // short pieces at the outer ends with the long cloths behind them.
  const count=2+2*(len>4.92);
  const dye=[0x963831,0x435f73,0x317568,0xd18d37][(p.seed>>>4)%4];
  for(let i=0;i<count;i++){
   const width=min(draw(.52,.78),(len/2-1.42)/(count/2)-.048),length=draw(.413,.841);
   const fromEnd=.073+width/2+floor(i/2)*((len/2-1.42)/(count/2));
   const offset=i%2?len-fromEnd:fromEnd;
   function fold(u,v){
    const t=(offset+(u-.5)*width)/len;
    return [len*(t-.5)+v*.072,-.556*t*(1-t)-length*v,.043*cos(4*PI*u)+.094*v];
   }
   surface(line,cloth(i===1?dye:i%2?0xc2a385:0xe9dcc1),8,3,fold,false);
   if(i%2===0)surface(line,cloth(dye),8,1,(u,v)=>{
    const a=fold(u,.874+.039*v);a[2]+=.009;return a;
   },false);
   for(const u of [.131,.853])box(line,0x896043,...fold(u,0),.044,.096,.061);
  }
  pack(line,false);
  cloths.push({p,pivot,line,resident,...washDay(p)});
 }
 function setup(chimneys,washing){
  const sources=new Map();
  for(const n of npcs)if(n.house&&!sources.has(n.house))sources.set(n.house,n);
  for(const a of stalls){
   a.seller=a.vendor?npcs.find(n=>n.name===a.vendor&&n.saveId?.startsWith('green.')):
    npcs.find(n=>n.stallAngle!==undefined&&n.appointments?.some(([, ,task,[x,z]])=>
     task==='Market stall'&&hypot(x-a.host.position.x,z-a.host.position.z)<1.6));
   a.trays=a.stock(a.host,a.seller?.house);
   pack(a.host,false);
   delete a.stock;
  }
  for(const p of washing)laundry(p,sources.get(p.name));
  for(const b of chimneys){
   const {lot:p}=b;
   const hearth=['inn','workshop'].includes(p.kind)||['Rye and Roll','Snowbread','Flour House','The Watch Kitchen','Herring Shed'].includes(p.name);
   if(hearth||p.seed%3===0)stacks.push({...b,hearth,resident:sources.get(p.name)});
  }
  for(const a of habitation.entries)if(a.p.name==='The Gilded Sheaf')
   meals.push({...plotPoint(a,-.26,.012),y:a.y+.874});
  // One draw for the nearby flues and cooking steam, one for runoff.
  const mist=texture(64,64,ctx=>{
   const cloud=ctx.createRadialGradient(32,32,1,32,32,31);
   cloud.addColorStop(0,'rgba(255,255,255,.62)');
   cloud.addColorStop(.52,'rgba(245,245,245,.29)');
   cloud.addColorStop(1,'rgba(245,245,245,0)');
   ctx.fillStyle=cloud;ctx.fillRect(0,0,64,64);
  },false);
  function batch(name,geometry,mat,n){
   const m=new T.InstancedMesh(geometry,mat,n);
   m.name=name;m.frustumCulled=false;m.count=0;m.visible=false;
   m.instanceMatrix.setUsage(T.DynamicDrawUsage);world.add(m);return m;
  }
  smoke=batch('Warm hearths',plane,new T.MeshBasicMaterial({map:mist,depthWrite:false,transparent:true,opacity:.32}),384);
  drops=batch('Eaves · runoff',cube,new T.MeshBasicMaterial({color:0xafcdd6,depthWrite:false,transparent:true,opacity:.62}),112);
 }
 function update(camera){
  if(!smoke)return;
  const {x,z}=camera.position,h=climate.hour,t=reducedMotion.matches?0:time;
  const rain=climate.rain>.3,wet=max(wetness.value,climate.rain);
  for(const {seller,host,closed,trays} of stalls){
   const nearby=hypot(x-host.position.x,z-host.position.z)<91;
   const serving=seller?.task==='Market stall'&&atPlan(seller);
   host.visible=!!(nearby&&!rain&&serving);
   closed.visible=nearby&&!host.visible;
   if(trays&&host.visible){
    const stock=merchantStock(seller);
    for(const {pieces,id,capacity} of trays)pieces.count=min(stock[id]||0,capacity);
   }
  }
  let m=0,n=0;
  pose.quaternion.identity();
  for(const {p,pivot,line,resident,hang,gather} of cloths){
   const q=pivot.position;
   pivot.visible=hypot(q.x-x,q.z-z)<76;
   if(!pivot.visible)continue;
   const working=resident&&atPlan(resident);
   const hung=resident?.task==='Hanging linen'?working:h>=hang;
   const inBasket=resident?.task==='Taking in linen'?working:h>=gather;
   line.visible=!!(hung&&!inBasket&&!rain);
   line.rotation.x=reducedMotion.matches?0:-.096+gustStrength.value*.107*sin(t*1.86+q.x)+.026*sin(t*5+q.z);
   if(wet>.19&&t){
    const s=p.seed%2?1:-1;
    const edge=plotPoint(p,s*(p.w/2-.276),p.d/2+.514);
    for(let i=0;i<(rain?4:1);i++){
     const v=(t*(rain?1.67:.66)+p.seed%11+i*.24)%1;
     pose.position.set(edge.x,p.y+.052+(q.y-p.y)*(1-v*v),edge.z);
     pose.scale.set(.018,(.046+.108*v)*wet,.018);pose.updateMatrix();
     drops.setMatrixAt(n++,pose.matrix);
    }
   }
  }
  pose.quaternion.copy(camera.quaternion||cam.quaternion);
  function puff(a,small){
   const count=small?5:7;
   for(let j=0;j<count&&m<smoke.instanceMatrix.count;j++){
    const phase=t*(small?.67:.192)+a.x*.23+j/count;
    const u=phase-floor(phase),spread=u*u*gustStrength.value;
    const size=(small?.29:2.87)*(.22+u)*(1-smooth(.64,1,u));
    pose.position.set(a.x+(small?.051:1.75)*spread+.064*u*sin(t*1.38+j),a.y+(small?.72:3.72)*u,a.z+spread*(small?.04:.46));
    pose.scale.set(size,size*1.267,1);pose.updateMatrix();smoke.setMatrixAt(m++,pose.matrix);
   }
  }
  for(const a of stacks)if(hypot(a.x-x,a.z-z)<88){
   const active=a.hearth?(a.resident?.task!=='sleep'||h>4.5&&h<6):h>5.8&&h<9.5||h>16.5&&h<22.5||rain&&h>8&&h<21;
   if(active)puff(a,false);
  }
  if(h>=6&&h<21.5&&!rain)for(const a of meals)if(hypot(a.x-x,a.z-z)<18)puff(a,true);
  smoke.material.opacity=.13+.23*climate.day;
  for(const [o,count] of [[smoke,m],[drops,n]]){
   o.count=count;o.visible=count>0;
   if(o.visible)o.instanceMatrix.needsUpdate=true;
  }
 }
 return {setup,update,market,stalls,cloths,washDay};
})();

// The fixtures in dressYards already keep these spaces clear. Add to their
// working surfaces without widening the obstacles or moving the approaches.
function villageCommons(t,at,ground,k){
 const bark=0x5b3825,oak=0x956041,pine=0xd19756,cut=0xf0c685,linen=0xf3e2be;
 const iron=0x353236,steel=0x909795,red=0xa63829,blue=0x375469;
 const sides=[-1,1];
 if(t.id==='V01'){
  // Two neighbouring capstones away from the notice board. A clean pail
  // is full, the other load is wrung out and draining over the coping.
  const well=at(-4.2,-5.2,29);
  const pail=group(well,0,1.004,0,-2.5*TAU/14);
  k.pail(pail,0,0,1.055);
  rod(pail,0x557c81,0,.352,1.055,.141,.007,.141,9);
  const wash=group(well,0,1.004,0,-1.5*TAU/14);
  box(wash,blue,.013,.013,1.109,.391,.027,.338);
  function drape(u,v){
   return [(u-.5)*.394+.012+.034*v,.022-v*(.444+.069*u),
    1.276+.011*cos(4*PI*u)+.033*v];
  }
  surface(wash,cloth(blue),7,3,drape);
  surface(wash,linen,7,1,(u,v)=>{
   const p=drape(u,.778+.061*v);p[2]+=.006;return p;
  });
  box(wash,linen,.033,.062,1.047,.298,.078,.164).rotation.y=-.119;
  box(wash,0xe4b46c,-.014,.133,1.051,.131,.065,.094).rotation.y=.184;

  // A straw hat and a rake with a missing tooth on the field side of
  // the south stile. Keep both ends of the crossing open.
  const rail=at(-47.3,-35+2.514);
  const hat=group(rail,0,1.41,-.654);
  hat.rotation.z=PI/2;
  rod(hat,0xe2ad4f,0,-.038,0,.298,.027,.291,10);
  rod(hat,0xcea045,0,.035,0,.165,.129,.135,10);
  rod(hat,red,0,-.002,0,.167,.043,.157,10);
  box(rail,oak,.059,1.285,-.652,.057,.322,.07);
  box(rail,oak,0,1.191,.659,.102,.101,.758);
  for(let i=0;i<7;i++)if(i!==2)
   box(rail,cut,0,1.259,.373+.096*i,.039,.127,.042).rotation.z=i===3?.192:0;
  beam(rail,pine,[-.077,1.202,.674],[-.074,-.055,1.117],.026,.03,6);
  beam(rail,oak,[-.062,1.203,.401],[-.078,.915,.773],.024,.027,6);
  box(rail,bark,-.049,1.18,.679,.104,.093,.069);

  // The market stock changes with Kit’s shift. Only the culls stay under
  // the counter, where the apples have rolled out of a tipped basket.
  const {x:fx,z:fz,degrees}=greenAwnings.Kit;
  const fruit=at(fx,fz,degrees);
  const floor=(x,z)=>ground(fx+x*cos(fruit.rotation.y)+z*sin(fruit.rotation.y),
   fz-x*sin(fruit.rotation.y)+z*cos(fruit.rotation.y))-fruit.position.y;
  k.basket(fruit,-1.23,floor(-1.23,.316)+.179,.316).rotation.z=-1.426;
  for(const [x,z,c] of [[-.873,.321,red],[-.747,.217,0xab7133],[-.661,.337,red],[-.293,.159,0x8c421b]]){
   const y=floor(x,z)+.078;
   ball(fruit,c,x,y,z,.097,.097,.096,rough);
   box(fruit,bark,x,y+.095,z,.014,.049,.015).rotation.z=.34;
  }
 }
}

// Cart wheels sit on the two ground samples at the axle. A prop holds
// the shafts up at the front. Keep the two hand positions unoccupied.
function valeHandcart(at,ground,x,z,angle,load){
 const g=at(x,z,angle),a=g.rotation.y;
 const height=(u,v)=>ground(x+u*cos(a)+v*sin(a),z-u*sin(a)+v*cos(a))-g.position.y;
 const l=height(-.606,-.29),r=height(.606,-.29);
 const wood=tim(0x93542c),rim=0x392c2b,slat=tim(0xba864e);
 const frame=solid(g,0,0,1.43,2.728,1.43);
 const b=group(g,0,.487+(l+r)/2,-.29);
 b.rotation.z=atan2(r-l,1.212);
 box(b,rim,0,0,0,1.39,.097,.128);
 for(const s of [-1,1]){
  const wheel=group(b,s*.606,0,0,PI/2);
  for(let i=0;i<12;i++){
   const h=i*PI/6,t=(i+1)*PI/6;
   beam(wheel,rim,[.458*sin(h),.458*cos(h),0],[.458*sin(t),.458*cos(t),0],.073,.081,4);
   beam(wheel,wood,[0,0,0],[.444*sin(h),.444*cos(h),0],.041,.051,4);
  }
  rod(wheel,slat,0,0,0,.115,.184,.116,9).rotation.x=PI/2;
  for(let j=0;j<3;j++)
   box(b,j===1?wood:slat,s*.467,.296+j*.179,0,.061,.16,1.596);
  for(const v of [-.708,.718])box(b,wood,s*.49,.413,v,.064,.709,.104);
  box(b,wood,s*.343,.12,.324,.082,.09,2.57);
  const u=s*.343,v=.88;
  beam(b,wood,[u,.11,1.17],[u,height(u,v)-b.position.y-.083,1.17],.091,.083,4);
 }
 for(let i=-2;i<=2;i++)box(b,wood,.18*i,.189,0,.176,.083,1.594);
 for(let j=0;j<3;j++)box(b,slat,0,.296+j*.179,-.784,.891,.16,.067);
 if(load==='quay'){
  streetKit.crate(b,.112,.23,-.464);
  streetKit.sack(b,-.211,.23,-.021);
  // Canvas spilled over the tailboard. The far end is pinned by a bale.
  const flap=(u,v)=>[(u-.5)*.713,.266+.018*sin(19*u)-.494*v**6,-.49+1.4*sin(1.47*v)];
  surface(b,cloth(0xb69b77),9,7,flap);
  for(const off of [.083,.876])surface(b,0x346767,9,7,(u,v)=>{
   const [x,y,z]=flap(off+.046*u,v);return [x,y+.006,z+.008];
  });
 }else if(load==='market'){
  streetKit.basket(b,-.171,.23,-.438,0xa84a36);
  streetKit.basket(b,.172,.23,.053,0x8a9b48);
  streetKit.basket(b,-.127,.23,.493);
  for(let i=0;i<4;i++)ball(b,0xc0ad57,.116+i*.068,.302,.686,.069,.074,.071,rough);
 }else{
  streetKit.sack(b,-.221,.23,-.352);streetKit.sack(b,.19,.23,-.434);
  streetKit.crate(b,-.017,.23,.009);
  for(let i=-2;i<=2;i++){
   const u=i*.136,h=.641-.088*abs(i);
   rod(b,0xe6b25d,u,.231+h/2,.461,.089,h,.053,6);
  }
  box(b,0x704932,0,.432,.46,.789,.061,.197);
 }
 return frame;
}


// Eight reusable masks share a texture and the street cell's one
// transparent batch. Their orientation follows the work, not world north.
function streetMasks(){
 const draw=worldRandom('marks in the lane');
 return texture(1024,512,c=>{
  for(let tile=0;tile<8;tile++){
   c.save();c.translate(256*(tile%4),256*floor(tile/4));
   c.beginPath();c.rect(1,1,254,254);c.clip();
   function patch(x,y,w,d,opacity,angle=0){
    c.globalAlpha=opacity;c.fillStyle='#fff';c.beginPath();
    c.ellipse(x,y,w,d,angle,0,TAU);c.fill();
   }
   if(tile===0){
    const brush=c.createRadialGradient(128,128,0,128,128,124);
    for(const [t,a] of [[0,1],[.38,.8],[.74,.34],[1,0]])brush.addColorStop(t,'rgba(255,255,255,'+a+')');
    c.fillStyle=brush;c.fillRect(0,0,256,256);
   }else if(tile<4){
    // A heel rarely lands squarely in the print left on the last trip.
    for(let i=0;i<5;i++){
     const x=128+(i%2?1:-1)*draw(11,24)+sin(i*1.1)*12;
     c.save();c.translate(x,25+i*50);c.rotate(draw(-.238,.22));
     const v=draw(.32,1);
     if(tile===3){
      // A broken horseshoe with daylight through the centre.
      c.globalAlpha=v;c.strokeStyle='#fff';c.lineWidth=5;
      c.beginPath();c.ellipse(0,0,12,8,.01,.73,PI-.73+PI);c.stroke();
     }else{
      patch(0,-5,9,10,v);patch(0,9,7,5,v*.88);
     }
     for(let j=0;j<21;j++)patch(draw(-14,14),draw(-15,15),draw(.4,2),1.2,draw(.17,.57));
     c.restore();
    }
   }else if(tile<6){
    for(let y=14;y<243;y+=2){
     const x=sin(y*.011)*8;
     for(const s of [-1,1])patch(128+x+s*71+draw(-2,2),y,draw(4,8),draw(1.5,4),draw(.06,.26));
    }
   }else{
    // Ash, cooking spills and the damp ground beneath a leaky pail.
    for(let j=0;j<42;j++){
     const a=draw(0,TAU),r=draw(0,82);
     patch(128+sin(a)*r,128+cos(a)*r,draw(2,29),draw(4,34),draw(.09,.43),a);
    }
   }
   if(tile){
    c.globalCompositeOperation='destination-out';
    for(let j=0;j<1450;j++)patch(draw(0,256),draw(0,256),draw(1,3.8),draw(.7,3.1),draw(.23,.97));
   }
   c.restore();
  }
 },false);
}

// A second, much shorter range than the skyline or street architecture.
// One shared draw per finish in each live cell. A visit never consumes the
// gameplay random stream, rebuilds collision or creates another appointment.
const habitation=(()=>{
 const cells=[],chimneys=[],washing=[],entries=[],yards=[];
 let soot;
 function build(){
  const survey=planStreetLife(),bins=new Map();
  entries.push(...survey.entries);yards.push(...survey.yards);
  for(const a of [...entries,...yards]){
   a.yard=yards.includes(a);
   const i=floor(a.x/23),j=floor(a.z/23),key=i+128*j;
   if(!bins.has(key))bins.set(key,{x:(i+.5)*23,z:(j+.5)*23,sites:[],radius:0});
   const cell=bins.get(key);
   cell.sites.push(a);
   cell.radius=max(cell.radius,hypot(cell.x-a.x,cell.z-a.z));
  }
  cells.push(...bins.values());
  soot=new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.61,
   map:streetMasks(),side:T.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  for(const lot of plots)if(lot.town){
   const {stack}=frontageProfile(lot);
   if(stack&&lot.kind!=='smelter'){
    const [u,h,v]=stack;
    chimneys.push({...plotPoint(lot,u,v),y:lot.y+h,lot});
   }
   if(settlementWeather.washDay(lot))washing.push(lot);
  }
  settlementWeather.setup(chimneys,washing);
 }
 function bake(cell){
  const root=group(world,cell.x,0,cell.z);
  root.name=cell.sites[0].p.ward+' · street life';
  const shadowPos=[],uv=[],idx=[],colors=[];
  // A soft contact stain and a scuffed approach conform to the *actual*
  // ground triangles, including beside the farm lanes.
  function stain(x,z,c,s,w,d,strength,tile=0){
   for(let j=0;j<=4;j++)for(let i=0;i<=4;i++){
    const u=(i/4-.5)*w,v=(j/4-.5)*d;
    const a=x+c*u+s*v,b=z-s*u+c*v,n=shadowPos.length/3;
    shadowPos.push(a-cell.x,elevation(a,b)+.017,b-cell.z);
    const k=strength;
    colors.push(k*1.17,k,k*.73);
    uv.push((tile%4+.012+.976*i/4)/4,1-(floor(tile/4)+.012+.976*j/4)/2);
    if(i&&j)idx.push(n-6,n-5,n,n-6,n,n-1);
   }
  }
  const save=seed;
  try{
   for(const a of cell.sites){
    const {x,y,z,low,p,angle,s,c,yard}=a;
    const g=group(root,x-cell.x,y,z-cell.z,angle);
    seed=p.seed;
    // Use a cut plinth on sloping plots, otherwise seat the objects
    // directly in the ground. Keep the highest edge just below the top.
    if(y-low>.019){
     box(g,p.town.startsWith('CT')?0x796f63:tim(0x765030),0,(low-y-.082)/2,0,1.603,y-low+.081,.665);
    }
    const make=yard?yardScene:villageScene;
    a.label=make(g,p,streetKit);
    stain(x,z,c,s,2.38,1.152,.033);
    if(!yard){
     const q=plotPoint(p,p.entryX||0,p.d/2+.92);
     stain(q.x,q.z,p.c,p.s,1.96,2.04,.049);
     const cart=['warehouse','stable','mill','barn','smelter','windmill'].includes(p.kind);
     const scuff=cart||p.town==='V03'||p.kind==='tenement'||p.ward==='Fishing quay'||p.seed%3===0;
     if(scuff){
      const theta=p.angle+(p.seed%9-4)*.058,along=cart?2.45:1.75;
      const r=plotPoint(p,p.entryX||0,p.d/2+.24+along);
      // The cart cut two ruts, a porter went through the middle.
      if(cart)stain(r.x,r.z,p.c,p.s,2.29,4.87,.043,4+(p.seed%2));
      stain(r.x,r.z,cos(theta),sin(theta),1.128,2.29,.031,p.kind==='stable'?3:1+p.seed%2);
     }
    }
    if((p.seed+(yard?1:0))%3===1&&p.kind!=='manor')
     stain(x+s*.531,z+c*.531,c,s,1.29,.85,.042,6+p.seed%2);
    streetWear(g,a);
   }
   pack(root,false);
   root.children.filter(c=>!c.isMesh).forEach(c=>c.removeFromParent());
   mesh(root,geo(shadowPos,idx,uv,colors),soot,0,0,0,false).receiveShadow=false;
   cell.root=root;
  }finally{seed=save}
 }
 function update(camera){
  const {x,z}=camera.position;
  let next,nearest=Infinity;
  for(const cell of cells){
   const r=hypot(x-cell.x,z-cell.z)-cell.radius;
   if(cell.root&&r>76){
    cell.root.removeFromParent();
    for(const o of cell.root.children)o.geometry.dispose();
    cell.root=null;
   }
   if(cell.root)cell.root.visible=r<41;
   else if(r<54&&r<nearest){nearest=r;next=cell}
  }
  if(next){bake(next);next.root.visible=nearest<41}
  settlementWeather.update(camera);
 }
 return {entries,yards,cells,build,update};
})();

function streetWear(g,a){
 const {p,x,y,z,c,s,yard}=a;
 const pick=worldRandom(yard?'leavings':'street wear',p.seed);
 const city=p.town.startsWith('CT'),poor=p.kind==='tenement'||p.ward==='Workers’ row';
 const kept=['castle','cityhall','temple','terrace','manor'].includes(p.kind);
 const color=p.town==='V03'?0x584237:p.town==='V01'?0xd1a660:p.town==='V02'?0xb08952:
  p.ward==='Fishing quay'?0x9e8059:poor?0x8c5a43:0x88755e;
 // Irregular clusters of shavings, broken pots and gravel. Sample each
 // resting point separately instead of lifting a whole pile on a slope.
 const start=(pick()<.5?1:-1)*.52;
 for(let i=0;i<(kept?3:poor?10:7);i++){
  const u=start+pick(-.447,.447),v=pick(.38,.724);
  const h=elevation(x+c*u+s*v,z-s*u+c*v)-y;
  const straw=(!city&&p.town!=='V03'||p.kind==='stable')&&i%3;
  const o=straw?box(g,color,u,h+.019,v,pick(.102,.311),.022,.03):
   ball(g,i%3?color:0x695343,u,h+.005,v,pick(.041,.107),pick(.018,.049),pick(.027,.066),rough);
  o.rotation.y=pick(0,PI);
 }
 if(!yard)return;
 // A replacement plank, an iron tie or a long patch of moss emerging
 // from the foundation. The repair never projects across a doorway.
 if(poor||p.town==='V02'||p.kind==='cottage'){
  const plate=group(g,0,p.y-y+.398,-a.gap+.072);
  plate.rotation.z=pick(-.123,.116);
  box(plate,tim(0x95643e),0,0,0,1.54,.168,.135);
  for(const i of [-.57,.51])box(plate,0x443938,i,0,.071,.061,.061,.032);
 }else if(!kept){
  for(let i=0;i<5;i++){
   const u=pick(-.77,.77),v=-a.gap+.082;
   const h=elevation(x+c*u+s*v,z-s*u+c*v)-y;
   ball(g,i%2?0x535933:0x616334,u,h+.014,v,pick(.119,.27),pick(.051,.157),.122,rough);
  }
 }
}

// Sellers enter from the high, open back. Their foot position and
// gaze use the same local +Z axis as the low valance and counter front.
const greenAwnings={
 Els:{x:1.55,z:-10.95,degrees:23,station:.131,tint:0x9e3b2b,fruit:false},
 Kit:{x:10.45,z:-4.55,degrees:-53,station:.466,tint:0x256e6a,fruit:true},
 Nell:{x:.55,z:-5.15,degrees:62,station:-.14,tint:0x784272,fruit:false},
 Hugh:{x:8.35,z:-10.95,degrees:-20,station:.17,tint:0xd08b2c,fruit:false}
};
function greenMarketPost(name){
 const t=towns.find(t=>t.id==='V01');
 // The west end of the cheese board is beside the well, clear of the notices.
 if(name==='Cora')return [t.x-5.276,t.z-3.01];
 // Kit works near the balance. Els serves the middle tray of pies.
 const {x,z,degrees,station}=greenAwnings[name],a=degrees*PI/180;
 return [t.x+x+station*cos(a)-.6*sin(a),t.z+z-station*sin(a)-.6*cos(a)];
}
function serveGreenMarket(n,t){
 const {degrees,fruit}=greenAwnings[n.name],a=degrees*PI/180;
 const {chest,head,parts}=n.rig;
 const p=n.body.position,q=hero.body.position;
 const along=(q.x-p.x)*cos(a)-(q.z-p.z)*sin(a);
 const ahead=(q.x-p.x)*sin(a)+(q.z-p.z)*cos(a);
 const customer=ahead>1.3&&ahead<3.6&&abs(along)<2.1;
 // Greet the customer over the trays. Keep both feet planted behind
 // the boards even if another pedestrian stops to talk on the lane.
 const beat=.5+.5*sin(t*(fruit?1.32:.98)+n.slot);
 const gesture=customer?.42+.28*beat:.57*smooth(.33,.86,beat);
 n.body.rotation.y=a;
 chest.rotation.set(.052+.136*gesture,0,0);
 head.rotation.set(customer?-.144+.043*sin(t*3):.14+.15*gesture,
  customer?clamp(atan2(along,ahead),-.66,.66):.23*sin(.86*t+n.slot),0);
 for(const arm of parts){
  const active=arm.s===(fruit?-1:1);
  arm.upper.rotation.set(active?-.33-.64*gesture:-.25-.18*beat,0,.066*arm.s);
  arm.lower.rotation.x=active?-.57-.36*gesture:-.33-.19*beat;
 }
}

// The shop pauses the clock. On return, offer one tied parcel for the
// purchase, even if the buyer took several pieces in the same visit.
// The inventory already belongs to the player. Reloading, restocking or
// breaking off the shift must never replay a sale or award another item.
function greenMarketExchange(n,display,goods,hand,tint){
 const {base,chest,parts,head}=n.rig,arm=parts[hand],dairy=n.job==='Cowherd';
 const parcel=group(arm.lower,0,-.32,.015);
 parcel.name='Market parcel';parcel.visible=false;
 const wrap=cloth(0xe5c490),tie=cloth(tint);
 box(parcel,wrap,0,.135,.051,.286,.149,.271);
 for(const side of [-1,1]){
  box(parcel,wrap,side*.063,.211,.051,.154,.038,.268).rotation.z=side*-.21;
  ball(parcel,tie,side*.04,.251,.051,.058,.022,.03,rough).rotation.z=side*.19;
 }
 box(parcel,tie,0,.152,.051,.031,.196,.275);
 box(parcel,tie,0,.152,.051,.291,.199,.027);
 pack(parcel,false);
 const counter=display.getWorldPosition(V());
 const angle=new T.Euler().setFromQuaternion(display.getWorldQuaternion(new T.Quaternion()),'YXZ').y;
 const previous=[];
 let inventory,start;
 animations.push(t=>{
  parcel.visible=false;
  if(n.task!==(dairy?'Selling cheese':'Market stall')||!atPlan(n)||n.rig.distant||
     !n.body.visible||climate.rain>.3){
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
  if(elapsed<0||elapsed>=1.82){start=undefined;return}
  const lift=smooth(0,.39,elapsed),give=smooth(.34,.75,elapsed),back=smooth(1.53,1.82,elapsed);
  const weight=lift*(1-back),extension=give*(1-smooth(1.19,1.55,elapsed));
  // Solve the wrist just over the seller's rail. Lift the package
  // before extending so the forearm clears the raised row of cheese.
  const p=n.body.position,lean=mix(chest.rotation.x,dairy?.434:.54,extension);
  const reach=(counter.x-p.x)*sin(angle)+(counter.z-p.z)*cos(angle)+(dairy?-.154:.22);
  const height=counter.y-p.y+(dairy?.513:1.524);
  n.body.rotation.y=angle;
  base.position.x*=1-weight;
  chest.rotation.set(lean,chest.rotation.y*(1-weight),chest.rotation.z*(1-weight));
  head.rotation.x=mix(head.rotation.x,.18-.43*extension,weight);
  const upper=arm.upper.rotation.x,lower=arm.lower.rotation.x,swing=arm.upper.rotation.z;
  reachWithHand(n,arm,mix(dairy?.27:.408,reach,extension),height+.026*(1-extension),lean);
  arm.upper.rotation.x=mix(upper,arm.upper.rotation.x,weight);
  arm.upper.rotation.z=swing*(1-weight);
  arm.lower.rotation.x=mix(lower,arm.lower.rotation.x,weight);
  parcel.rotation.x=-lean-arm.upper.rotation.x-arm.lower.rotation.x;
  parcel.visible=elapsed>=.23&&elapsed<1.2;
 });
}

// Two side trays and the smaller goods between them. The instance order
// determines which place empties when someone buys the next item.
function greenMarketGoods(display,fruit,vendor){
 const trays=[];
 function portions(id,order,make){
  const sample=new T.Group();
  make(sample);
  pack(sample,false);
  const mesh=sample.children.find(c=>c.isMesh);
  const pieces=new T.InstancedMesh(mesh.geometry,mesh.material,order.length);
  pieces.name=id;pieces.receiveShadow=true;
  const pose=new T.Object3D();
  for(const [i,[x,z]] of order.entries()){
   pose.position.set(x,1.181,.539+z);
   pose.rotation.y=.18*sin(i*2.39);
   pose.updateMatrix();
   pieces.setMatrixAt(i,pose.matrix);
   if(id==='apple')pieces.setColorAt(i,new T.Color(x<0?0xd33c22:0xffb836));
  }
  pieces.computeBoundingSphere();
  display.add(pieces);trays.push({pieces,id,capacity:order.length});
 }
 const four=[[-.223,-.142],[.223,-.142],[-.223,.142],[.223,.142]];
 const five=[[-.295,-.134],[.295,-.134],[0,-.134],[-.174,.134],[.174,.134]];
 const sides=order=>order.flatMap(([x,z])=>[[x-1.108,z],[x+1.108,z]]);
 if(carriers[vendor])travellingGoods(vendor,display,portions);
 else if(fruit){
  // Hang two fruiting sprays opposite the scale, out of the serving reach.
  for(const s of [-1,1]){
   const spray=group(display,-1.34+.155*s,2.677,1.025);
   const drop=.529+.085*s;
   rod(spray,0xc59b61,0,-drop/2,0,.013,drop,.013,5);
   for(let j=0;j<5;j++){
    const side=j%2?1:-1,y=-drop+.151-j*.082;
    ball(spray,j%2?0x60812d:0x9ca331,.064*side,y,0,.123,.052,.045,rough).rotation.z=-.49*side;
    ball(spray,j%2?0xd33c22:0xeb9829,.041*side,y-.067,.039,.068,.071,.067,rough);
   }
  }
  portions('apple',sides(five),b=>{
   ball(b,0xffffff,0,.101,0,.119,.108,.116,rough);
   box(b,0x71442d,0,.22,0,.022,.074,.022).rotation.z=.28;
  });
  portions('berry',four,b=>{
   rod(b,0xb27746,0,.064,0,.117,.128,.145,10);
   rod(b,0xe9b870,0,.106,0,.146,.025,.151,10);
   for(let j=0;j<7;j++){
    const r=j<6?.084:0;
    ball(b,j%2?0x694797:0x403564,r*sin(j*PI/3),j<6?.142:.187,r*cos(j*PI/3),.051,.051,.051,rough);
   }
  });
 }else{
  // A fan of wheat, bound in the baker's ribbon.
  const sheaf=group(display,1.367,1.717,1.041);
  rod(sheaf,0xc79853,0,.677,0,.012,.609,.012,5);
  for(let i=-3;i<=3;i++){
   const x=.061*i,y=.57-.022*i*i;
   beam(sheaf,0xdead45,[-x*.52,0,0],[x,y,0],.024,.016,4);
   ball(sheaf,i%2?0xffdb77:0xe9a931,x,y,0,.036,.13,.04,rough).rotation.z=-i*.19;
  }
  rod(sheaf,greenAwnings.Els.tint,0,.162,0,.095,.086,.074,8);
  portions('bread',sides(four),b=>{
   ball(b,0xe3ab59,0,.091,0,.212,.101,.122,rough);
   for(const i of [-1,0,1])box(b,0xffdb92,.082*i,i?.174:.19,0,.021,.022,.13).rotation.y=-.24;
  });
  portions('pie',five,b=>{
   rod(b,0xb8541d,0,.049,0,.101,.098,.132,10);
   rod(b,0xe4ac4d,0,.098,0,.134,.027,.133,10);
   for(const s of [-1,1])for(let i=-1;i<=1;i++)
    box(b,0xffde89,.06*i,.116+s*.005,0,.023,.011,.158).rotation.y=s*.52;
  });
 }
 return trays;
}

// The mats and linens come in with the goods. Nell already pins samples
// across the counter, so leave that rail clear for the full dye range.
function greenMarketLinens(display,vendor,tint){
 const cream=0xffe6b1;
 if(vendor==='Nell'){
  box(display,0xd5a36d,0,1.023,.583,3.535,.014,1.007);
  return;
 }
 function fold(x,width,y,z,length,base,edge){
  box(display,base,x,y-.006,(z+.062)/2,width,.012,z-.062);
  const point=(u,v)=>[x+width*(u-.5),y-v*length(u),
   z+v*(.028+.023*sin(width*12*u))];
  // Cut the bands into the folds so the two layers cannot show through.
  const rows=[0,.728,.784,.858,.914,1];
  for(let i=1;i<rows.length;i++)
   surface(display,i%2?base:edge,width>2?38:14,1,(u,v)=>point(u,rows[i-1+v]));
 }
 const pottery=vendor==='Hugh',fruit=vendor==='Kit';
 const dye=pottery?0x356988:tint;
 fold(0,3.535,1.026,1.081,u=>(pottery?.397:.278)+.044*cos(u*18),cream,dye);
 const x=fruit?-.77:pottery?-.45:0,width=pottery?1.13:.906;
 fold(x,width,1.038,1.143,u=>.652+.052*sin(6*u)+(fruit?.11:0)*u,dye,cream);
}

// Two alternating lengths per seller, cut from one sheet. Reserve the
// bottom of each length for the valance, with the braid following its hem.
function greenMarketCloth(){
 const sellers=Object.keys(greenAwnings);
 const sheet=texture(1024,1024,(c,w,h)=>{
  const cream='#ffe9ba';
  for(const [i,name] of sellers.entries()){
   const dye='#'+C(greenAwnings[name].tint).getHexString();
   const trim={Els:'#e0a044',Kit:'#d7ae4b',Nell:'#d38741',Hugh:'#25556b'}[name];
   for(let p=0;p<2;p++){
    const ground=p?cream:dye,thread=p?dye:cream;
    c.save();c.translate(i*256+p*128,0);
    c.fillStyle=ground;c.fillRect(0,0,128,h);
    const stripe=(ink,x,y,b,d)=>{c.fillStyle=ink;c.fillRect(x,y,b,d)};
    for(const x of [6,118]){
     stripe(trim,x,0,4,h);
     if(name==='Nell'||name==='Hugh')stripe(thread,x===6?14:107,0,7,h);
    }
    // Narrow woven borders leave a plain field between the two rails.
    for(const y of [81,726,948]){
     stripe(thread,0,y-33,128,66);
     stripe(trim,0,y-28,128,56);
     stripe(ground,0,y-23,128,46);
     const repeat=name==='Nell'?2:1;
     for(let j=0;j<repeat;j++){
      c.save();c.translate((j+.5)*128/repeat,y);c.scale(1/repeat,1);
      c.fillStyle=thread;c.beginPath();
      if(name==='Hugh')c.arc(0,0,20,0,TAU);
      else{c.moveTo(-50,0);c.lineTo(0,-23);c.lineTo(50,0);c.lineTo(0,23)}
      c.fill();stripe(trim,-8,-8,16,16);c.restore();
     }
    }
    stripe(thread,0,995,128,10);
    c.restore();
   }
  }
  c.globalCompositeOperation='multiply';
  c.fillStyle=c.createPattern(assets3.fabric.image,'repeat');c.fillRect(0,0,w,h);
 },false);
 const material=new T.MeshLambertMaterial({map:sheet,side:T.DoubleSide});
 return (b,vendor,width)=>{
  const start=sellers.indexOf(vendor)*256;
  const n={Els:7,Kit:9,Nell:5,Hugh:7}[vendor];
  for(let j=0;j<n;j++){
   const uv=(u,y)=>[(start+(j%2)*128+2+124*u)/1024,1-y/1024];
   // Keep the fabric above all four rails. Only the unsupported middle
   // can sag deeply. At the ends the cloth turns down over the timber.
   const roof=(u,v)=>{
    const x=width*((j+u)/n-.5),slack=max(0,sin((v-.125)*PI/.75));
    const curl=max(0,1-12*min(v,1-v));
    const y=2.75+.526*v-.116*curl-.218*slack*(1-(x/2.08)**2)**2;
    return [x,y+.026*sin(u*PI),1.312-2.612*v];
   };
   surface(b,material,6,12,roof,true,(u,v)=>uv(u,856-v*848));
   surface(b,material,6,2,(u,v)=>{
    const [x,y,z]=roof(u,0);
    const scallop=vendor==='Nell'?1-abs(2*u-1):sin(u*PI);
    return [x,y-v*(.201+.105*scallop),z+.036*v];
   },true,(u,v)=>uv(u,856+v*160));
  }
 };
}

// Props sit in the spaces between the surveyed roads and the walks to the
// doors. Coordinates are offsets from the settlement pin, +Z to the south.
function dressYards(){
 const canopy=greenMarketCloth();
 const wood=c=>weatheredMaterial('timber',c),oak=wood(0xf7debe),post=wood(0xb69b87);
 const iron=metal(0x443630),pale=weatheredMaterial('granite',0xffe6c6),dark=weatheredMaterial('granite',0xa39387);
 const sides=[-1,1],draw=worldRandom('Eldermere yards');
 const crossbar=(a,c,p,q,size=.103)=>beam(a,c,p,q,size,size,4);
 return towns.map(t=>{
  const g=group(world,t.x,0,t.z);g.name=t.name+' · yards';
  const ground=(x,z)=>elevation(t.x+x,t.z+z);
  const at=(x,z,angle=0)=>group(g,x,ground(x,z),z,angle*PI/180);
  function well(x,z,angle){
   const b=at(x,z,angle),n=14;
   solid(b,0,0,2.4,2.4,2.85);
   // Leave the central shaft open. Setting each course out of phase
   // breaks the joints below the coping and leaves room for the bucket.
   rod(b,dark,0,-.196,0,1.406,.466,1.333,n);
   rod(b,metal(0x325958),0,.198,0,.948,.104,.948,n);
   for(let j=0;j<4;j++)for(let i=0;i<n;i++){
    const a=group(b,0,0,0,(i+j*.5)*TAU/n),cap=j===3;
    box(a,cap||draw()<.4?pale:dark,0,.175+.238*j,1.054,cap?.497:.488,.23,cap?.407:.314);
   }
   for(const s of sides){
    box(b,post,s*.981,1.706,0,.186,1.859,.179);
    box(b,iron,s*.981,2.351,0,.218,.153,.211);
    crossbar(b,oak,[s*.981,2.08,0],[s*.541,2.571,0]);
   }
   box(b,oak,0,2.637,0,2.682,.173,.193);
   rod(b,oak,0,1.931,0,.117,2.646,.117,9).rotation.z=PI/2;
   box(b,iron,1.29,1.751,0,.075,.489,.073);
   box(b,oak,1.408,1.538,0,.291,.083,.086);
   rod(b,0xb9925e,.19,1.931,0,.156,.601,.156,9).rotation.z=PI/2;
   rod(b,0x80613b,.414,1.589,.12,.021,.703,.021,5);
   rod(b,oak,.414,.944,.12,.199,.489,.273,10);
   rod(b,post,.414,1.188,.12,.238,.012,.238,10);
   for(const y of [.799,1.152])rod(b,iron,.414,y,.12,.218+(y-.8)*.16,.061,.231+(y-.8)*.16,10);
   for(const s of sides)crossbar(b,iron,[.414+s*.231,1.121,.12],[.414,1.341,.12],.028);
   if(t.type==='City'){
    const port=t.id==='CT02';
    const u=group(b,0,1.004,0,.2244);
    if(port){
     streetKit.pot(u,0,0,1.05,0xba703e);streetKit.pot(u,-.327,0,1.022,0x846947);
    }else{
     // A second balance of colour. Red madder run-off has stained the rim.
     streetKit.pail(u,0,0,1.061);
     rod(u,0x772a2c,0,.351,1.061,.144,.011,.141,9);
     for(const v of [.04,.17,.22])box(u,0x953630,-.13-v,.009,1.129,.047,.013,.147+v*.4);
    }
    const cloths=group(b,0,1.004,0,1.122);
    box(cloths,cloth(0xe9d2ac),0,.05,1.056,.358,.096,.254);
    box(cloths,cloth(port?0x2d6871:0x843832),.017,.146,1.067,.306,.093,.233).rotation.y=-.117;
   }
   if(t.id==='V01'){
    // The village posts its errands on the well coping. Keep the bucket
    // and handle clear, and leave the farmer's selling spot to the left.
    const board=group(b,.55,1.37,.96,.5);
    for(const s of sides)box(board,post,.42*s,-.18,0,.065,.63,.079);
    for(let i=0;i<4;i++)box(board,i%2?oak:post,0,.165*i-.19,.041,1.09,.16,.08);
    box(board,post,0,.422,.04,1.16,.061,.215);
    for(const [x,y,a,color] of [[-.325,.102,-.14,0xf2da9c],[-.04,.015,.11,0xf9eac5],[.29,.135,-.06,0xefbf74]]){
     const paper=group(board,x,y,.095);
     paper.rotation.z=a;
     box(paper,color,0,0,0,.261,.362,.011);
     ball(paper,iron,0,.153,.009,.014);
     for(let j=0;j<5;j++)box(paper,0x6a4830,-.013,.09-.033*j,.008,j%2?.14:.18,j?.007:.018,.006);
     ball(paper,0xa82913,.059,-.111,.012,.043,.045,.017);
    }
    // Keep the south approach available to buy cheese. The notices
    // read from the east, where their painted face turns to the lane.
    interact(board,0,.19,1.46,'Read village notices',readBoard);
   }
  }
  function awning(x,z,degrees,tint,fruit,vendor){
   const b=at(x,z,degrees),width=4.16;
   // The old valance crossed the sellers' eyes in the follow camera.
   // Pitch the cover on taller front uprights and lift its balance too.
   const front=vendor?.416:0,back=vendor?.192:0;
   // The tray is low enough to pass goods across the counter.
   solid(b,0,.49,3.83,1.2,1.27);
   for(const s of sides){
    if(vendor)solid(b,s*1.873,-1.011,.127,.127,2.924+back);
    for(const k of sides){
     const height=k===1?2.283+front:2.924+back;
     box(b,post,s*1.873,(height-.545)/2,k*1.011,.127,height+.545,.127);
     crossbar(b,oak,[s*1.874,height-.535,k],[s*1.441,height-.041,k],.092);
    }
    crossbar(b,oak,[s*1.875,2.942+back,-1.092],[s*1.875,2.282+front,1.076],.115);
    box(b,post,0,s===1?2.282+front:2.924+back,s*1.011,4.132,.119,.135);
    box(b,post,s*1.691,.223,.521,.169,1.44,.81);
   }
   canopy(b,vendor,width);
   box(b,oak,0,.963,.537,3.682,.114,1.004);
   box(b,post,0,.581,.955,3.602,.712,.081);
   for(const y of [.255,.869])box(b,oak,0,y,1.016,3.632,.117,.086);
   for(let j=-1;j<=1;j++){
    const x=j*1.108;
    box(b,post,x,t.id==='V01'?1.1:1.104,.539,.975,t.id==='V01'?.162:.154,.728);
    for(const side of sides)box(b,oak,x,1.185,.539+.342*side,1,.142,.059);
   }
   const unpack=marketLoads(b,vendor);
   // A hung balance leaves the entire counter accessible to a customer.
   const end=x<0?-1:1;
   if(fruit){
    const hanger=group(b,end*1.17,1.975+(vendor?.194:0),.47);
    if(vendor)box(b,oak,0,2.665,.47,3.8,.082,.084);
    rod(hanger,iron,0,.252,0,.013,.554,.013,5);
    box(hanger,0xb58142,0,0,0,.747,.042,.054).rotation.z=.055;
    for(const s of sides){
     const u=s*.325,high=u*.055;
     for(const v of sides)beam(hanger,iron,[u,high,0],[u+.157*v,high-.307,0],.011,.011,4);
     rod(hanger,0xd39844,u,high-.337,0,.063,.078,.176,10);
    }
   }else if(vendor==='Nell')box(b,oak,1.546,2.568,1.095,.642,.08,.157);
   if(t.type==='City'){
    // The damage is always on the cart side, beneath the outer tray.
    for(let i=0;i<7;i++){
     const u=end*(1.413+.28*sin(i*3.79)),v=1.331+.218*cos(i*2.7);
     const y=ground(x+u*cos(b.rotation.y)+v*sin(b.rotation.y),z-u*sin(b.rotation.y)+v*cos(b.rotation.y))-b.position.y;
     ball(b,fruit?(i%2?0xa13d28:0x9b9127):0xdfb472,u,y+.028,v,.062,.047,.067,rough);
    }
    const under=group(b,-end*.973,0,.457);
    streetKit.crate(under,0,0,0);streetKit.basket(under,.302*end,.456,0);
   }
   settlementWeather.market(t,x,z,degrees*PI/180,(display,house)=>{
    if(t.id==='V01'){
     unpack(display);
     greenMarketLinens(display,vendor,tint);
     const trays=greenMarketGoods(display,fruit,vendor);
     const seller=npcs.find(n=>n.name===vendor&&n.saveId?.startsWith('green.'));
     greenMarketExchange(seller,display,trays.map(t=>t.id),fruit?0:1,tint);
     return trays;
    }
    // The traders describe their own wares. Keep the hanging scale free
    // and leave a gap in the trays as though a customer has just bought.
    for(let j=-1;j<=1;j++){
     const x=j*1.108;
     const tone=fruit?[0xb6422e,0x91aa43,0xe3aa39][j+1]:[0xbe9055,0xe6cc89,0xb77541][j+1];
     if(house==='Snowbread'&&!j){
      for(const s of sides){
       const pie=group(display,x+s*.216,1.182,.534);
       rod(pie,0xd3873c,0,.053,0,.18,.108,.214,10);
       rod(pie,0xb45221,0,.111,0,.181,.009,.181,10);
       for(const d of sides)for(let r=-1;r<=1;r++)
        box(pie,0xf4c977,r*.093,.12+d*.007,0,.029,.012,.31).rotation.y=d*.64;
      }
     }else if(!fruit){
      const buns=house==='Rye and Roll'&&j!==0,n=buns?5:3;
      for(let k=0;k<n;k++){
       const loaf=group(display,x+(buns?k%3-1:k-1)*.299,1.282,buns?.396+.264*floor(k/3):.539,.1*sin(j+k));
       const length=buns?.145:.301;
       ball(loaf,tone,0,0,0,.152,.124,length,rough);
       for(let i=-1;i<=1;i++)box(loaf,0xeebf82,0,i===0?.12:.102,i*length*.412,.157,.019,.022).rotation.y=-.24;
      }
     }else if(!j&&(house==='Juniper House'||house==='Whitebait')){
      for(let i=0;i<5;i++){
       const plant=group(display,.294*(i%3-1),1.205,.395+floor(i/3)*.286,i*.531);
       ball(plant,0x547434,0,.077,0,.127,.146,.114,rough);
       for(let k=0;k<4;k++)ball(plant,0x8caa48,.098*sin(k*1.57),.156,.098*cos(k*1.57),.062,.132,.066,rough);
       if(house==='Juniper House')ball(plant,0xf4b738,0,.304,0,.07,.059,.069,rough);
      }
     }else if(house==='The Copper Cup'||house==='Reed Hall'&&j!==1){
      for(const s of sides){
       const dish=group(display,x+s*.22,1.179,.541);
       rod(dish,house==='Reed Hall'?0xd99751:0x487380,0,.074,0,.11,.15,.208,9);
       rod(dish,0xffd090,0,.15,0,.211,.024,.211,9);
       for(let k=0;k<6;k++)ball(dish,tone,.115*sin(k*2.39),.196+.078*(k===5),.115*cos(k*2.39),.081,.084,.082,rough);
      }
     }else for(let k=0;k<10;k++){
      const a=TAU*k/11,r=k%2?.307:.157;
      ball(display,tone,x+sin(a)*r,1.396-.32*r,.539+cos(a)*r*.699,.115,.115,.118,rough);
     }
    }
   },vendor);
  }
  function fields(){
   // The stile at P01 looks down the rows. Retain the gap to the windmill
   // door and leave the north trail through the crop open at ground level.
   const service=surveyIndex(greenWalks,4),greenFieldMargin=(x,z)=>service(x,z)>1.61;
   const margin=surveyIndex(lanes,4);
   const clear=(a,b)=>{
    const x=t.x+a,z=t.z+b;
    return !onLot(x,z,1.78)&&greenFieldMargin(x,z)&&traceRoad(x,z)>3.7&&traceTrail(x,z)>2.728&&margin(x,z)>2.402;
   };
   greenWheat(t,ground);
   // Old laid stems connect the high clumps. Preserve the breaks in
   // the line and the existing yard stream for the rest of the vale.
   const bank=worldRandom('field bank');
   function hedge(x,z,dx,dz,count){
    for(let i=0;i<count;i++){
     const u=x+i*dx,v=z+i*dz,y=ground(u,v);
     if(!clear(u,v))continue;
     const height=draw(.46,.79)*(.835+.36*cos(i*1.613+x)),shift=bank(-.18,.18);
     const a=group(g,u,y,v,dx?0:-PI/2);
     const crown=ball(a,[i%3?0x919c45:0xa8b25a,'leaves'],.08,.22+height*.631,shift,
      bank(.69,.935),height,bank(.54,.727),rough);
     crown.rotation.set(bank(-.36,.36),bank(-.66,.66),bank(-.46,.46));
     beam(a,post,[-.264,-.173,0],[.116,.38+height*.46,shift],.073,.033,5);
     beam(a,post,[-.136,.129,0],[.679,.424,shift],.047,.023,4);
     if(height>.42){
      const side=bank(-.436,.436);
      ball(a,[side<0?0x788535:0x657936,'leaves'],side,.299,-shift,.507,.342,.531,rough).rotation.y=i;
     }
    }
   }
   hedge(-45,-24,1.134,0,7);hedge(-28,-24,1.134,0,12);hedge(-45,-47,0,1.045,9);
   hedge(-45,-32,0,1.045,8);hedge(6,-18,.937,0,17);
   for(const s of sides){
    const x=-47.3,z=-35+s*2.514;
    const run=group(g,x,ground(x,z),z);
    solid(run,0,0,.17,2.8,1.13);
    for(const k of sides)box(run,post,0,.561,k*1.355,.188,1.693,.179);
    for(const y of [.57,1.075])box(run,oak,0,y,0,.115,.149,2.848);
    crossbar(run,oak,[.097,.376,-1.356],[.097,1.105,1.354]);
   }
  }
   well(-4.2,-5.2,29);
   for(const [name,{x,z,degrees,tint,fruit}] of Object.entries(greenAwnings))
    awning(x,z,degrees,tint,fruit,name);
   fields();
   greenGround(g,at,ground);
  villageCommons(t,at,ground,streetKit);
  pack(g);
  g.children.filter(o=>!o.isMesh).forEach(o=>o.removeFromParent());
  return g;
 });
}



// The skyline remains resident. Only the detailed masonry, trim and props
// are streamed. Collision and discovery never depend on which mesh is live.
const blocks=[],activeWards=new Set(),silhouettePalette=new Map(),districtFeatures=[];
let skylineMaterial,swatches;
function simplify(group){
 if(!swatches){
  swatches=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
  swatches.canvas.width=swatches.canvas.height=1;
 }
 group.traverse(o=>{
  if(!o.isMesh||!o.material.map)return;
  const m=o.material;
  if(!silhouettePalette.has(m)){
   swatches.drawImage(m.map.image,0,0,1,1);
   const [r,g,b]=swatches.getImageData(0,0,1,1).data;
   const shade=C((r<<16)+(g<<8)+b).multiply(m.color);
   silhouettePalette.set(m,mat(shade.getHex()));
  }
  o.material=silhouettePalette.get(m);
 });
}
function bakeBlock(b,near){
 const root=group(world,b.x,0,b.z),rotors=[];
 root.name=b.name+(near?' · street':' · skyline');
 for(const p of b.lots){
  const g=group(root,p.x-b.x,p.y,p.z-b.z,p.angle);
  raiseFrontage(g,p,near);
 }
 if(!near)simplify(root);
 root.traverse(o=>{if(o.userData.rotor)rotors.push(o)});
 // Retain the pivot under a yaw-only parent. Reapplying local Z to an
 // already rotated Euler would tip the sails when the mill faces west.
 const mounts=rotors.map(r=>{
  const pivot=r.parent;
  r.removeFromParent();
  pack(r,near);
  r.children.filter(c=>!c.isMesh).forEach(c=>c.removeFromParent());
  return pivot;
 });
 pack(root,near);
 root.children.filter(c=>!c.isMesh).forEach(c=>c.removeFromParent());
 if(!near){
  // Match the hue of the coarse outer woods, especially for Bell Isle
  // against the bright lake. Allow the weather to obscure it in storms.
  if(!skylineMaterial){
   skylineMaterial=root.children[0].material.clone();
   skylineMaterial.onBeforeCompile=s=>{
    s.uniforms.veil=atmosphere.obscurity;
    s.fragmentShader='uniform float veil;\n'+s.fragmentShader.replace('#include <fog_fragment>',`
     #include <fog_fragment>
     float distant=smoothstep(220.,500.,vFogDepth)*(1.-veil);
     gl_FragColor.rgb*=mix(vec3(1.),vec3(.62,.69,.76),distant);
     gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,smoothstep(680.,786.,vFogDepth));
    `);
   };
  }
  for(const mesh of root.children)mesh.material=skylineMaterial;
 }
 rotors.forEach((r,i)=>{
  const pivot=mounts[i];pivot.clear();root.add(pivot);pivot.add(r);
 });
 return {root,rotors};
}
function activate(b){
 const saved=seed;
 try{
  b.detail=bakeBlock(b,true);
  b.detail.root.visible=false;
 }finally{seed=saved}
}
function release(b){
 b.detail.root.removeFromParent();
 // Only the merged buffers belong to this block. Textures, materials and
 // primitive geometry remain in the engine's shared pool.
 b.detail.root.traverse(o=>{if(o.isMesh&&o.material.vertexColors)o.geometry.dispose()});
 b.detail=null;
}
function buildDistricts(){
 for(const root of dressYards())districtFeatures.push([root,214]);
 const cells=new Map();
 for(const [town,ward] of wards)labels.set(ward,town.toLowerCase()+'.'+ward.toLowerCase().replace(/[^a-z]+/g,'-'));
 for(const p of plots){
  const name=p.ward||p.name;
  if(!p.town||p.kind==='cityhall')labels.set(p.name,p.id.toLowerCase());
  const key=name+':'+floor(p.x/39)+','+floor(p.z/39);
  if(!cells.has(key))cells.set(key,{name,lots:[]});
  const b=cells.get(key);
  b.lots.push(p);
  const local=new T.Group();
  local.position.set(p.x,p.y,p.z);local.rotation.y=p.angle;
  // Keep the porch posts, rails and mill wheel outside the replacement
  // room shells. Gatehouses have two footprints, one per guardroom.
  greenRoom(p);p.rooms=[p.room];
  // The Sheaf's linked wing has its own wall segments inside one room.
  const enclosed=(p.rooms?.length||0)+(p.wing?1:0);
  for(const [x,z,w,d,h] of p.bounds.slice(enclosed)){
   const rec=solid(local,x,z,w,d,h);
   rec.maxFeet=p.y+h;rec.plot=p.id;
  }
 }
 greenLights();
 for(const b of cells.values()){
  b.x=b.lots.reduce((a,p)=>a+p.x,0)/b.lots.length;
  b.z=b.lots.reduce((a,p)=>a+p.z,0)/b.lots.length;
  b.r=max(...b.lots.map(p=>hypot(p.x-b.x,p.z-b.z)+hypot(p.w,p.d)/2));
  b.range=b.lots.some(p=>p.town||p.h>=12)?790:360;
  b.sky=bakeBlock(b,false);b.sky.root.visible=false;
  blocks.push(b);
 }
}
function streamDistricts(camera){
 const {x,z}=camera.position;
 let next,nearest=Infinity;
 activeWards.clear();
 for(const [root,range] of districtFeatures)root.visible=hypot(x-root.position.x,z-root.position.z)<range;
 for(const b of blocks){
  const d=hypot(b.x-x,b.z-z)-b.r;
  if(d<112)activeWards.add(b.name);
  if(b.detail&&d>208)release(b);
  if(!b.detail&&d<163&&d<nearest){nearest=d;next=b}
  const close=!!b.detail&&d<138;
  b.sky.root.visible=!close&&d<b.range;
  if(b.detail)b.detail.root.visible=close;
  if(d<b.range)for(const r of (close?b.detail:b.sky).rotors)r.rotation.z=-time*.32;
 }
 // One batch per frame even on teleport. The complete skyline is drawn
 // until the replacement exists, with 25 m of prefetch for moving riders.
 if(next)activate(next);
 habitation.update(camera);
}

// The well stands to the northwest of the open arrival on the green.
// Land on the working side of each building, looking towards its door.
// The atlas already has a permanent link to the room at the Sheaf.
function destinations(){
 const pins=[['Well green',-4.2,-5.2,-2,2.85,141*Math.PI/180]];
 for(const [name,x,z] of [
  ['Barley Mill',20,-26],['Threshing Barn'],['Byre',-33.2,9.5],
  ['Clapper Forge',17.6,11.3],['Wayside Chapel',22.6,2.1]
 ]){
  const p=plots.find(q=>q.name===name);
  const landing=x===undefined?plotPoint(p,0,p.d/2+3.1):{x,z};
  pins.push([name,p.x,p.z,landing.x,landing.z,Math.atan2(p.door.x-landing.x,p.door.z-landing.z)]);
 }
 return pins;
}

function drawChart(){
 const sheet=document.createElement('canvas'),size=1000,scale=size/(2*mapLimit);
 sheet.width=sheet.height=size;
 const c=sheet.getContext('2d'),ink='#49321f',paper='#fff0c2',green='#264737';
 c.translate(size/2,size/2);
 c.scale(scale,scale);
 c.lineJoin=c.lineCap='round';
 function line(color,width,...points){
  c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(...points[0]);
  for(let i=1;i<points.length;i++)c.lineTo(...points[i]);
  c.stroke();
 }
 function disc(x,z,r,color){
  c.fillStyle=color;c.beginPath();c.arc(x,z,r,0,2*Math.PI);c.fill();
 }
 function label(text,x,z,em=4.5,color=ink){
  c.font='bold '+em+'px Georgia, serif';
  c.textAlign='center';c.textBaseline='middle';
  c.lineWidth=1.3;c.strokeStyle=paper;c.strokeText(text,x,z);
  c.fillStyle=color;c.fillText(text,x,z);
 }

 // Mottled grass wash fading into the paper at the margins. Use a
 // separate stream so opening the map cannot change the simulation.
 let seed=127;
 const random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
 const wash=c.createRadialGradient(0,0,8,0,0,102);
 wash.addColorStop(0,'#e1d499');wash.addColorStop(.64,'#bac182');wash.addColorStop(1,'#e8d39b');
 c.fillStyle=wash;c.fillRect(-mapLimit,-mapLimit,2*mapLimit,2*mapLimit);
 for(let i=0;i<2000;i++){
  const x=random()*160-80,z=random()*160-80;
  disc(x,z,.8+random()*5,i%2?'#fff5b811':'#4c66220c');
  if(i%4===0)line('#5362295e',.19,[x-.64,z-.46],[x,z],[x+.34,z-.81]);
 }
 // The broken row through the west field is the cut back to the stile.
 for(const [x,z,w,d] of [[-45,-47,42,21],[-39,-55,22,6],[5,-28,16,10],[28,-29,13,6]]){
  c.fillStyle='#daad53';c.fillRect(x,z,w,d);
  for(let i=.5;i<w;i+=1.13){
   line('#f4d781',.53,[x+i,z+random()],[x+i+.4,z+d*.52],[x+i-.3,z+d-random()]);
  }
 }
 line('#dfc77b',1.22,[-45,-34.6],[-38,-35.6],[-31,-34.6],[-18,-35]);
 for(const [x,z,u,v] of [
  [-45,-47,-45,-38],[-45,-32,-45,-24],[-45,-24,-39,-24],[-28,-24,-17,-24],[6,-18,21,-18],
  [-32,41,-33,55],[-33,55,-22,55],[-19.5,55,-19.5,32],[-19.5,55,-11.5,55],[-9,55,-5,55],
  [-5,55,-5,47],[-5,55,7,54],[10,54,10,48],[-8,21,-8,26],[-8,26,-15,26],
  [-48,27,-43,28],[-40,27,-36,27],[-40,29,-42,35],[-42,35,-35,39],[13,39,9,46],
  [48,21,54,22],[55,23,56,32],[54,34,46,40]
 ]){
  line('#596735',1.25,[x,z],[u,v]);line('#919b4a',.6,[x,z-.32],[u,v-.32]);
 }
 line('#85623f',.55,[-49,11],[-54,11],[-54,21],[-42,21],[-42,11],[-46,11]);

 // Outline each whole network before filling so that junctions stay open.
 function tracks(routes,width,edge,fill){
  c.beginPath();
  for(const {path} of routes){
   c.moveTo(path[0].x,path[0].z);
   for(const q of path)c.lineTo(q.x,q.z);
  }
  c.lineWidth=width+.53;c.strokeStyle=edge;c.stroke();
  c.lineWidth=width;c.strokeStyle=fill;c.stroke();
 }
 tracks([...paths,...lanes,...greenWalks],1.22,'#ac8c55','#f4e3a9');
 tracks(roads,4,'#885d36','#ffe4a3');
 for(const [x,z] of [
  [-60,-14],[-56,19],[-39,26],[-6,19],[-7,45],[-2,-12],[16,-9],[46,-7],[33,16],
  [47,29],[51,23],[52,32],[44,36],[36,41],[31,39]
 ]){
  disc(x+.4,z+.55,2.1,'#536337');
  for(let i=0;i<5;i++)disc(x+Math.cos(i*1.26),z+Math.sin(i*1.26),1.24,i<2?'#698445':'#859841');
  disc(x-.51,z-.67,1.15,'#a5ac50');
 }
 for(const [x,z,a,color] of Object.values(greenAwnings).map(a=>[a.x,a.z,a.degrees,'#'+a.tint.toString(16).padStart(6,'0')])){
  c.save();c.translate(x,z);c.rotate(-a*Math.PI/180);
  for(let i=0;i<7;i++){
   c.fillStyle=i%2?paper:color;c.fillRect(-2.1+i*.6,-1.3,.6,2.6);
  }
  c.restore();
 }
 disc(-4.2,-5.2,1.9,ink);disc(-4.2,-5.2,1.46,paper);disc(-4.2,-5.2,1,'#286477');

 // Rotate the survey footprint about its own centre before adding a
 // ridge, weather side and entrance. The inn's wing is in local metres.
 function roof(x,z,w,d,tile,shadow){
  const l=x-w/2,t=z-d/2;
  c.fillStyle='#56310e44';c.fillRect(l+.8,t+1,w,d);
  c.fillStyle=tile;c.fillRect(l,t,w,d);
  c.fillStyle=shadow;c.fillRect(l,z,w,d/2);
  c.strokeStyle=ink;c.lineWidth=.44;c.strokeRect(l,t,w,d);
  line('#fce9ae',.29,[l,z],[l+w,z]);
 }
 roof(sheafYard.x,sheafYard.z,2*sheafYard.w,2*sheafYard.d,'#a58169','#815241');
 roof(-54,-11,5.45,5.45,'#769390','#3b5358');
 line(ink,.4,[-56.7,-13.7],[-51.3,-8.3]);line(ink,.4,[-56.7,-8.3],[-51.3,-13.7]);
 label('West Watch',-56,-20,4.3);
 label('Back Lane',-7,29.3,3.55);
 label('Market',5,-16.9,4.1);
 for(const p of plots){
  c.save();c.translate(p.x,p.z);c.rotate(-p.angle);
  const chapel=p.name==='Wayside Chapel',inn=p.name==='The Gilded Sheaf';
  const colors=chapel?['#849493','#475860']:inn||p.name==='Clapper Forge'?
   ['#d57d4b','#8c3d2c']:['#e8b867','#ae6834'];
  if(p.wing){
   const {x,z,w,d}=p.wing;
   roof(x,z,w,d,...colors);
  }
  roof(0,0,p.w,p.d,...colors);
  if(chapel){
   line(paper,.72,[0,-2.9],[0,2.9]);line(paper,.72,[-1.85,-1],[1.85,-1]);
  }
  if(inn){
   line(ink,1.47,[-3,.2],[0,-2.2],[3,.2]);
   c.fillStyle='#ffda65';c.fillRect(-2,-.5,4,2.73);
   line('#ffda65',.86,[-3,.2],[0,-2.2],[3,.2]);
   c.fillStyle=ink;c.fillRect(-.57,.51,1.14,1.74);
  }
  if(p.name==='Barley Mill'){
   for(let i=0;i<4;i++){
    c.rotate(Math.PI/2);
    line(ink,.52,[0,0],[0,-7.3],[1.57,-7.3],[.99,-2],[0,-2]);
    line(paper,1.06,[.67,-6.97],[.48,-2.3]);
   }
   disc(0,0,.92,ink);
  }
  c.restore();
  line(ink,1.38,[p.door.x,p.door.z],[p.door.x-1.42*Math.sin(p.angle),p.door.z-1.42*Math.cos(p.angle)]);
 }
 label('Barley Mill',27,-44);label('Granary',56.5,-18);
 const barn=plots.find(p=>p.name==='Threshing Barn');
 label('Barn',barn.x,barn.z-9,4.25);label('Sheaf Inn',-12,-28,4.5);
 label('Well',3.8,-5,4.25);label('Chapel',23,3.8);
 label('Byre',-48,16);label('Flour House',-14,24,4.1);label('Forge',19,26);
 label('Thistle Farm',-27,46,4,green);label('Honeysuckle Farm',2,53,4,green);
 label('Barley End',37,47,4,green);

 // Flank the title with ears of wheat. Leave both ends of the road clear.
 label('GREENHOLLOW',0,-66,7,green);
 for(const side of [-1,1]){
  c.save();c.scale(side,1);c.translate(35,-65);
  line(green,.42,[0,.9],[6,0],[12,-1.7],[15,-3]);
  for(let i=0;i<5;i++){
   c.translate(1.9,-.4);
   for(const s of [-1,1]){
    c.beginPath();c.ellipse(1.5,s*.9,1.34,.51,s*.56,0,Math.PI*2);
    c.fillStyle=green;c.fill();
   }
  }
  c.restore();
 }
 label('N',65,-70,4.4);
 disc(65,-60,5.25,ink);disc(65,-60,4.9,paper);
 c.save();c.translate(65,-60);
 for(let i=0;i<4;i++){
  c.rotate(Math.PI/2);
  c.fillStyle=i===3?'#a03422':green;
  c.beginPath();c.moveTo(-1.85,0);c.lineTo(0,-7.7);c.lineTo(1.85,0);c.fill();
  line(paper,.25,[0,-6.2],[0,0]);
 }
 c.restore();
 for(let i=0;i<4;i++){
  c.fillStyle=i%2?paper:ink;c.fillRect(-10+5*i,68,5,1.34);
 }
 c.strokeStyle=ink;c.lineWidth=.29;c.strokeRect(-10,68,20,1.34);
 label('20 m',0,64,3.9);
 c.lineWidth=.52;c.strokeRect(-78,-78,156,156);
 c.lineWidth=.18;c.strokeRect(-77,-77,154,154);
 return sheet;
}

// The street meshes can be rebuilt in any order. Hinges, furniture, routes
// and saves live at the plot's permanent address, in metres above its floor.
const greenRooms=new Map();
const greenFlames=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
const greenSill=.092,greenLoft=3.18;
// Supper places in the inn. Keep the middle of the
// long side clear for a traveller coming in from the green.
const supperPlaces=[
 [-2.97,-2.66,.08],[-2.02,-.88,-1.34],[-2.02,.92,-1.79],[-3.04,2.67,PI-.08]
];
function greenEntry(p){
 if(p.kind==='croft')return {width:.734,height:2.24};
 if(p.kind==='barn')return {width:2.086,height:3.076};
 if(p.kind==='stable')return {width:1.682,height:2.599};
 if(p.kind==='warehouse')return {width:1.483,height:2.873};
 return {width:p.kind==='temple'?1.09:p.kind==='thatch'?.82:.931,height:2.33};
}

// This is the near version of the solid skyline mass. Split the whole
// section, foundation included, at the jambs and working casements.
function greenWalls(g,p,wall,stone,upper){
 const {w,d,kind}=p,W=w/2,D=d/2,H=kind==='windmill'?3.26:p.h;
 const {width,height}=greenEntry(p),oak=weatheredMaterial('timber',0xffe6bc);
 const dark=weatheredMaterial('timber',0xb7a090),farm=kind==='thatch';
 function tier(m,base,top,front,upperFloor=false){
  for(let i=0;i<4;i++){
   const span=i%2?front+D:w-.476;
   const a=group(g,i===1?W:i===3?-W:0,0,i%2?(front-D)/2:i===2?-D:front,i*PI/2);
   const pier=(l,r,b,t)=>{if(r>l&&t>b)box(a,m,(l+r)/2,(b+t)/2,-.119,r-l,t-b,.238)};
   const windows=base<0?[]:greenWindows(p,i,upperFloor);
   if(!i&&!upperFloor)windows.push([0,width,base,min(top,greenSill+height),'door']);
   if(kind==='inn'&&i===2)windows.push([-2.2,1.03,base,min(top,(upperFloor?greenLoft:0)+greenSill+2.49),'door']);
   let end=-span/2;
   for(const [x,r,b,t,finish] of windows.sort((a,b)=>a[0]-b[0])){
    pier(end,x-r,base,top);pier(x-r,x+r,base,b);pier(x-r,x+r,t,top);end=x+r;
    if(finish==='door')continue;
    const frame=kind==='temple'?stone:dark;
    for(const s of [-1,1])box(a,frame,x+s*r,(t+b)/2,-.103,.097,t-b,.371);
    box(a,kind==='temple'?stone:oak,x,b,-.136,2*r+.21,.116,.52);
    box(a,frame,x,t,-.081,2*r+.19,.14,.361);
    if(finish==='hatch')continue;
    if(finish==='vent'||finish==='slat'){
     const n=finish==='slat'?2:4;
     for(let j=0;j<n;j++)
      box(a,j%2?oak:dark,x,b+(t-b)*(j+.5)/n,-.094,2*r,.074,.238).rotation.x=.42;
     continue;
    }
    if(finish){
     const tint=finish==='tracery'?(x<0?0x74b7ba:0xfbb36a):0xffe6bb;
     shaped(a,plane,[tint,'casement'],x,(t+b)/2,-.123,r*2,t-b,1,false);
    }
    box(a,frame,x,(t+b)/2,-.08,.055,t-b,.083);
    box(a,frame,x,t-.302,-.077,r*2,.056,.084);
   }
   pier(end,span/2,base,top);
  }
 }
 const foot=farm?.53:.4;
 tier(stone,-1.15,foot,D);
 tier(wall,foot,upper?3.13:H,D);
 if(upper)tier(upper,3.13,H,D+.28,true);
 // Jambs splay into the room. Keep the aperture clear of the sill and trim.
 const a=group(g,0,greenSill,D);
 box(a,stone,0,-.074,.042,2*width+.42,.15,.721);
 for(const s of [-1,1]){
  const x=s*(width+.093);
  box(a,dark,x,height/2,-.086,.195,height,.458);
  box(a,oak,x,height/2,.137,.134,height,.073);
  for(const y of [.23,height-.13])box(a,stone,x,y,.048,.253,.205,.384);
 }
 box(a,dark,0,height+.156,-.006,2*width+.62,.322,.52);
 box(a,oak,0,height+.32,.049,2*width+.697,.068,.547);
}

function greenShelter({x,z,y}){
 // Rain samples this path once per drop. Reuse the terrain's spatial index.
 for(const p of nearPlots(x,z)){
  if(p.town==='V01'&&p.room&&(within(p.room.shell,x,z)||p.room.wing&&within(p.room.wing,x,z))&&!(y>p.y+p.room.shell.h+.15))return p.room.shell;
 }
}
function greenFloor(x,z,y){
 const shell=greenShelter({x,z,y});
 if(!shell)return;
 const stair=shell.stair;
 if(stair){
  const u=(x-shell.x)*shell.c-(z-shell.z)*shell.s,v=(x-shell.x)*shell.s+(z-shell.z)*shell.c;
  if(u>stair.edge&&abs(v)<stair.run)return shell.base+stair.rise*(.5-v/(2*stair.run));
  // A hop from the prep bench still belongs to the lower floor.
  // Match the stair exit so the player must reach the top treads.
  if(y>shell.base+stair.landing)return shell.base+stair.rise;
 }
 return shell.base;
}
function greenCamera(p,ray,target,want){
 for(const lot of nearPlots(p.x,p.z)){
  if(!lot.rooms)continue;
  for(const r of lot.rooms){
  const {shell:b,door}=r;
  if(!within(b,p.x,p.z,want+.6)&&!(r.wing&&within(r.wing,p.x,p.z,want+.6)))continue;
  const u=(p.x-b.x)*b.c-(p.z-b.z)*b.s,v=(p.x-b.x)*b.s+(p.z-b.z)*b.c;
  const dx=ray.x*b.c-ray.z*b.s,dz=ray.x*b.s+ray.z*b.c;
  // Test the lintel from both directions, including the gallery overhang.
  const gate=(b.d-v)/dz;
  if(gate>0&&gate<want+.3&&abs(u+gate*dx-(r.p.entryX||0))<door.gate.w+.2&&target.y+gate*ray.y>b.base+r.height-.21)
   want=min(want,gate-.38);
  if(!within(b,p.x,p.z)&&!(r.wing&&within(r.wing,p.x,p.z)))continue;
  // Once through the entrance, frame the player from the room side.
  // A camera beyond a narrow jamb hides most of a diagonal view.
  if(gate>.73&&gate<want+.47&&abs(u+gate*dx-(r.p.entryX||0))<door.gate.w+.35)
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
   if(gate>0&&gate<want+.68&&abs(u+gate*dx-(r.p.entryX||0))<door.gate.w+.57)
    want=min(want,gate-.68);
  }
  if(r.ceiling&&ray.y>0)want=min(want,(b.base+r.ceiling-.46-target.y)/ray.y);
  const stair=b.stair;
  if(!stair)continue;
  // The cut-out follows the whole flight. Keep a shoulder camera off the
  // treads and out of the landing while looking either way up the stairs.
  for(let t=.12;t<want+.15;t+=.1){
   const x=u+dx*t,z=v+dz*t,y=target.y+t*ray.y-b.base;
   const lane=x>stair.edge+.09&&abs(z)<stair.run-.04;
   // The turned post at the suite and the central chimney behind the
   // kitchen counter both project beyond the flat wall.
   if((y>stair.rise&&abs(x-.451)<.413&&abs(z+1.81)<1.17&&t>.53)||
      (y<stair.rise&&abs(x-.069)<1.34&&z> -4.92&&z< -2.083)){want=min(want,t-.24);break}
   const blocked=lane?y<stair.rise*(.5-z/(2*stair.run))+.21:
    y>stair.rise-.49&&y<stair.rise+.18;
   const partition=y>stair.rise&&r.upperWalls?.some(w=>w.minFeet!==w.maxFeet&&within(w,p.x+ray.x*t,p.z+ray.z*t,.14));
   if(blocked||y>b.h-.47||partition||z< -b.d&&y>5.85||abs(z+b.d)<.426&&(y%stair.rise>1.977||x<1.53||x>2.71)){want=min(want,t-.13);break}
  }
  }
 }
 return max(.12,want);
}

function greenRoom(p){
 const {name,w,d,kind}=p,{width,height}=greenEntry(p);
 const base=p.y+greenSill,g=group(world,p.x,base,p.z,p.angle);
 frontageFinishes(g);
 g.name=name+' · furnishings';g.userData.interior=true;
 const shell=roomBox(g,0,0,w,d,0,kind==='windmill'?3.23:p.h);
 Object.assign(shell,{name,kind,paving:['temple','windmill','workshop','stable'].includes(kind),
  roof:kind==='croft'?({reeds:'thatch',pantile:'tile'}[greenRoofs[name].finish]||'shakes'):kind==='temple'||kind==='workshop'?'slate':kind==='inn'?'tile':uplandLots[p.id]?'thatch':'shakes'});
 // A single-height shelter caps the camera at the ground-floor ceiling.
 // The inn instead uses its stepped camera volume in greenCamera.
 if(kind!=='inn')shelters.push(shell);
 const hinges=group(world,p.x,base,p.z,p.angle);
 const entry=p.entryX||0,head=group(group(hinges),entry,0,d/2-.08);
 head.scale.y=height/2.88;
 const freight=['stable','warehouse','barn'].includes(kind);
 const door=doubleDoor(head,0,width,false,p.id.toLowerCase(),
  freight?(leaf,s,w)=>greenFreightDoor(leaf,s,w,kind):null);
 door.gate.h=height;
 const use=spots.find(a=>a.door===door);
 use.label=()=>((door.open||door.passing)?'Close doors':'Open doors')+' · '+name;
 use.available=q=>abs(q.y-base)<1.17&&abs((q.x-p.x)*p.c-(q.z-p.z)*p.s-entry)<width+.51;
 const r={p,g,shell,door,hinges,height,
  at:(x,z)=>({...plotPoint(p,x,z),y:base}),
  station(x,z,face,task='working'){this.work={x,z,face,task}}
 };
 p.room=r;greenRooms.set(name,r);
 const W=w/2,D=d/2;
 function wall(x,z,b,l){
  const rec=solid(g,x,z,b,l,shell.h);rec.plot=p.id;rec.maxFeet=base+shell.h;
 }
 if(kind==='inn'){
  for(const [x,X] of [[-W,1.17],[3.23,W]])wall((x+X)/2,-D+.119,X-x,.238);
  r.kitchen=[1.24,-9.3];
 }else wall(0,-D+.119,w,.238);
 for(const s of [-1,1]){
  wall(s*(W-.119),0,.238,d);
  wall((s*(W+width)+entry)/2,D-.119,W-width-s*entry,.238);
 }
 const from=spots.length,first=solids.length;
 greenFurnish(r);
 // The usual centre ray can clear a doorway while the sides of the
 // image disappear into a jamb. Keep a little width for the lens.
 r.screens=solids.slice(first).filter(b=>b.h>1.3);
 if(r.lintels)r.screens.push(...r.lintels);
 for(const item of spots.slice(from)){
  const available=item.available;
  item.available=q=>greenShelter(q)===shell&&abs(q.y-base-(item.upstairs?greenLoft:0))<.64&&(!available||available(q));
  item.furniture=true;
 }
 pack(g);
 g.visible=false;
}

function greenLights(){
 // Keep the number of GPU lights constant. The same warm light follows
 // the nearest open room and the player up the inn stairs.
 const occupied=[...greenRooms.values()];
 const fill=add(world,new T.PointLight(0xffcd93,0,9.3,1.42));
 animations.push(t=>{
  const eye=worldTools.viewpoint;
  let room,nearest=Infinity;
  for(const r of occupied){
   const {g,shell,hinges,door}=r;
   const d=hypot(eye.x-shell.x,eye.z-shell.z);
   // Leaves may be culled but never their parent or the NPC door timer.
   hinges.visible=d<154;
   if(r.sign)r.sign.visible=d<24;
   const reach=door.open||door.passing||door.progress>0;
   // The four cottages use opaque casements and carry their own signs
   // on the outer mesh. An open door keeps the complete sightline live.
   g.visible=r.key?d<max(shell.w,shell.d)+5||d<46&&reach:
    d<(shell.kind==='croft'?max(shell.w,shell.d)+6:44)||d<92&&reach;
   if(!g.visible)continue;
   const insideWing=r.wing&&within(r.wing,eye.x,eye.z,1);
   if(r.wing){
    const show=d<15&&eye.y<shell.base+9;
    r.kitchenRoot.visible=show&&eye.y<shell.base+greenLoft+.2;
    r.guestRoot.visible=show&&eye.y>shell.base+greenLoft-.2;
   }
   const gap=insideWing||within(shell,eye.x,eye.z)?0:hypot(door.gate.x-eye.x,door.gate.z-eye.z);
   if(gap<nearest){nearest=gap;room=r}
  }
  if(room){
   const {shell,p}=room;
   const h=room.flights?clamp(eye.y-shell.base,0,6.2):shell.stair?clamp(eye.y-shell.base,0,shell.stair.rise):0;
   if(room.wing&&within(room.wing,eye.x,eye.z,1.73))
    fill.position.set(eye.x,shell.base+2.19+h,eye.z);
   else fill.position.set(p.x,shell.base+2.21+h,p.z);
  }
  fill.intensity=room?(8.4+4.8*(1-climate.day)+.19*sin(t*5))*(1-smooth(.5,5,nearest)):0;
  // Batches are created lazily as districts stream in.
  for(const m of batches.values())if(m.map&&m.map===assets3.casement){
   if(!m.emissiveMap){m.emissiveMap=m.map;m.needsUpdate=true}
   m.emissive.setHex(0xffa243).multiplyScalar(1.11*(1-climate.day)+.18*climate.dusk);
  }
 });
}

function greenMeal(){
 changeStamina(1);
 displayMessage('The Gilded Sheaf','Barley broth, a heel of bread and fresh cheese. Your stamina is full.',3.8);
}

function greenFurnish(r){
 const {g,p,shell}=r,{name,kind,w,d}=p,W=w/2,D=d/2;
 const inn=kind==='inn',farm=kind==='thatch',H=inn?greenLoft:shell.h-greenSill;
 const oak=weatheredMaterial('timber',0xffe6c6),post=weatheredMaterial('timber',0xb7a090);
 const stone=weatheredMaterial('stone',0xd8c6ae),iron=metal(0x443938);
 const pine=weatheredMaterial('floor',0xffe0b0),honey=cloth(0xe4b455),sides=[-1,1];
 const dye=cloth([0x377069,0x964133,0x365560,0x687841][p.seed%4]);
 const floorMat=shell.paving?weatheredMaterial('granite',0xb19c85,true):pine;
 box(g,floorMat,0,-.077,0,w-.26,.154,d-.26);
 if(!inn&&kind!=='workshop'&&kind!=='barn')box(g,post,0,H-.051,0,w-.25,.104,d-.25);
 for(let i=0;i<4;i++){
  const span=i%2?d:w;
  const a=group(g,0,0,0,i*PI/2);
  const end=(i%2?W:D)-.26;
  for(const s of sides){
   const x=s*(span/2-.355);
   box(a,post,x,H/2,end,.18,H,.184);
   beam(a,oak,[x,H-1.11,end],[x-s*.94,H-.205,end],.14,.14,4);
  }
  box(a,oak,0,H-.217,end,span-.36,.201,.147);
  if(i&&!(inn&&i===2))box(a,post,0,.33,end,span-.33,.113,.119);
 }
 const beams=inn?[-2.88,0,2.88]:kind==='workshop'?[]:[-D*.733,0,D*.733];
 for(const z of beams){
  const high=H-.28;
  if(inn)box(g,post,-.955,high,z,w-1.91,.191,.183);
  else box(g,post,0,high,z,w-.35,.191,.183);
  for(const s of sides)if(!inn||s<0){
   const x=s*(W-.382);
   box(g,oak,x,high/2,z,.177,high,.172);
   beam(g,post,[x,high-.85,z],[x-.78*s,high,z],.145,.145,4);
  }
 }
 const lightY=min(2.78,H-.62);
 const lx=name==='Blue Jug'?-1.749:name==='Honeysuckle Farm'?1.783:name==='Barley End'?2.196:0;
 const lz=name==='Blue Jug'?-1.621:0;
 rod(g,iron,lx,(lightY+H)/2,lz,.014,H-lightY);
 lamp(g,lx,lightY,lz,1.21);
 // The roof beam nearest the road carries a name visible from the path.
 const boardDepth=name==='Thistle Farm'?1.414:name==='Barley End'?1.284:
  name==='Honeysuckle Farm'?1.657:kind==='barn'?1.896:kind==='temple'?1.294:.272;
 if(kind==='stable'){
  const nameplate=group(g,2.489,1.581,D+.216);nameplate.scale.setScalar(.578);
  box(nameplate,oak,0,0,-.077,2.853,.62,.148);notice(nameplate,name,0,0,.001);
 }else if(kind==='warehouse'){
  const nameplate=group(g,-3.96,2.54,D+.232);nameplate.scale.setScalar(.775);
  box(nameplate,post,0,0,-.088,2.891,.66,.161);notice(nameplate,name,0,0,.001);
  greenLoadingDeck(g,D);
 }else if(kind!=='croft')notice(g,name,0,r.height+.15,D+boardDepth);
 if(boardDepth>1)box(g,post,0,r.height+.15,D+boardDepth-.075,2.816,.552,.129);
 function obstacle(x,z,b,l,h=1.01){
  const rec=solid(g,x,z,b,l,h,h>1.3);
  if(inn)rec.maxFeet=shell.base+greenLoft-.28;
  shadow(g,x,z,b+.73,l+.73,.66,.013);
 }
 function table(x,z,b,l,h=.84){
  const a=group(g,x,0,z);
  for(const s of sides){
   for(const k of sides)box(a,post,s*(b/2-.11),h/2,k*(l/2-.11),.133,h,.135);
   box(a,oak,0,h*.36,s*(l/2-.11),b-.113,.114,.11);
  }
  box(a,post,0,h*.36,0,.13,.106,l-.18);
  const n=Math.ceil(b/.28);
  for(let i=0;i<n;i++)box(a,i%2?oak:pine,(i-(n-1)/2)*b/n,h-.067,0,b/n-.008,.134,l);
  obstacle(x,z,b,l);
  return group(a,0,h,0);
 }
 function loaf(a,x,z){
  ball(a,0xcc7939,x,.122,z,.254,.146,.164,rough);
  for(let j=-1;j<=1;j++)ball(a,0xf5c27b,x+j*.106,.246-abs(j)*.019,z,.027,.019,.106,rough).rotation.y=.43;
 }
 function ware(a,x,z,i=0){
  const c=[0x476c61,0xaf5535,0xc79965][i%3];
  rod(a,c,x,.119,z,.092,.226,.103,9);
  rod(a,0x492213,x,.235,z,.08,.008);
  hoop(a,c,x+.104,.129,z,.056,.017,1.31);
 }
 function rug(x,z,b,l,y=.017){
  box(g,dye,x,y,z,b,.015,l);
  for(const s of sides)for(const k of [.068,.161]){
   box(g,honey,x+s*(b/2-k),y+.009,z,.04,.008,l-k*1.72);
   box(g,honey,x,y+.009,z+s*(l/2-k),b-k*1.72,.008,.04);
  }
  for(let i=-1;i<=1;i++)box(g,honey,x,y+.014,z+i*l*.261,.297,.008,.297).rotation.y=PI/4;
 }
 function sack(x,z,h=0){
  const a=group(g,x,h,z);
  form(a,cloth(0xdac6a0),[[0,.241,.205],[.13,.37,.328],[.548,.323,.269],[.708,.13,.099],[.812,.18,.15]]);
  rod(a,post,0,.701,0,.132,.058,.128,8);
  rod(a,0xe4b761,0,.812,0,.149,.007,.149,8);
 }
 function shelf(x,z,goods='food'){
  cupboard(g,x,z,false,goods);obstacle(x,z,1.94,.72,2);
 }
 function fire(x){
  const tiled=name==='Blue Jug',clay=name==='Lark Cottage',deep=name==='Two Keys',ash=name==='Ash Bow';
  const a=tiled?group(g,-W+.84,0,x,PI/2):group(g,x,0,-D+.84);
  if(tiled){
   a.scale.x=.806;
   obstacle(-W+.87,x,1.156,1.765,H);
  }else obstacle(x,-D+.87,2.09,1.156,H);
  const hood=clay?weatheredMaterial('plaster',0xd27d49):tiled?0x345368:ash?0x9a6c58:stone;
  const width=deep?2.176:ash?1.378:1.79;
  box(a,hood,0,(H+1.48)/2-.006,-.12,width,H-1.492,.78);
  box(a,0x2d1915,0,.73,-.209,1.78,1.46,.262);
  box(a,stone,0,.087,.134,2.18,.174,1.05);
  for(const s of sides)box(a,hood,s*.822,.789,.153,.379,1.446,.751);
  box(a,tiled?0x75a5aa:clay?0xbe7140:post,0,1.569,.071,2.142,.19,1.061);
  box(a,tiled?0xffefda:clay?0x8e4829:oak,0,1.672,.066,2.19,.069,1.085);
  const ledge=group(a,0,1.707,.379),k=streetKit;
  if(tiled){
   for(let j=0;j<4;j++)for(let i=-2;i<=2;i++){
    box(a,0x457786,i*.333,1.872+j*.266,.291,.312,.244,.064);
    box(a,j%2?0xd4e7ca:0x85bac3,i*.333,1.872+j*.266,.328,.104,.104,.018).rotation.z=PI/4;
   }
   for(const s of sides)for(let i=0;i<5;i++){
    box(a,0x729ba3,s*.823,.292+i*.269,.546,.349,.256,.049);
    box(a,0xf5ebca,s*.823,.292+i*.269,.577,.1,.1,.025).rotation.z=PI/4;
   }
   for(const u of [-.803,.832])k.pot(ledge,u,0,.053,0xdedbc0);
  }else if(clay){
   for(let j=-4;j<=4;j++){
    const theta=j*.319;
    box(a,j%2?0x863e2e:0xa14c2b,.741*sin(theta),.794+.674*cos(theta),.369,.253,.251,.416).rotation.z=-theta;
   }
   k.basket(ledge,-.614,0,0,0x839046);k.pot(ledge,.52,0,.026);
   for(const x of [-.451,.451])rod(a,oak,x,2.44,.307,.044,.249,.044,7).rotation.x=PI/2;
   beam(a,oak,[-.774,2.446,.403],[.778,2.446,.403],.052);
   for(let j=0;j<5;j++){
    const h=2.197+.071*sin(2.4*j),x=(j-2)*.247;
    beam(a,0xb5894b,[x,2.468,.415],[x,h,.456],.014);
    ball(a,0xd9ae6b,x,h,.456,.095,.134,.091,rough);
   }
  }else if(deep||name==='Thistle Farm'||name==='Honeysuckle Farm'){
   const t=deep?0x355d49:name==='Thistle Farm'?0x9b472f:0x67364f;
   const band=cloth(t);
   box(a,band,0,2.317,.299,deep?1.442:.779,1.156,.027);
   for(const s of sides)box(a,honey,0,2.317+s*.481,.319,deep?1.438:.774,.032,.016);
   for(let j=deep?-1:0;j<=(deep?1:0);j++){
    for(let i=0;i<2;i++)box(a,i?band:honey,.441*j,2.312,.324+i*.007,i?.191:.303,i?.191:.303,.012).rotation.z=PI/4;
   }
   if(deep){
    for(const s of sides)candle(ledge,s*.868,0,0);
    beam(a,iron,[-.711,1.313,.433],[.714,1.313,.433],.036);
    for(const s of sides)beam(a,iron,[s*.231,.894,.446],[0,1.316,.432],.022);
    form(group(a,0,.619,.461),iron,[[0,.188,.186],[.168,.296,.296],[.351,.249,.249]],10);
    rod(a,0xaa5e2a,0,.971,.461,.241,.012,.241,10);
   }else if(name==='Thistle Farm'){
    for(let i=0;i<3;i++)k.pot(ledge,(i-1)*.43,0,.054,i===1?t:0x996c43);
   }else{
    ware(ledge,-.712,.016,2);
    for(let i=-1;i<=1;i++)box(ledge,i?0xf9df9e:t,.471,.154+i*.1,0,.581,.102,.382);
   }
  }else if(ash){
   for(const s of sides)beam(a,oak,[.652*s,2.317,.156],[1.021*s,1.611,.397],.156,.156,4);
   const v=group(a,0,2.219,.298);
   rod(v,0x482e21,0,0,0,.381,.066,.379,14).rotation.x=PI/2;
   for(let j=0;j<8;j++){
    const b=group(v);b.rotation.z=j*PI/4;
    box(b,0xe39c49,0,.187,.041,.107,.253,.026).rotation.z=PI/4;
   }
   k.pot(ledge,.637,0,.036,0x537572);
   for(const i of [0,1,2])box(ledge,i===1?0x885631:0x3c6256,-.538,.038+i*.078,0,.439,.076,.404).rotation.y=i*.083;
  }else{
   candle(a,-.716,1.707,.31);ware(group(a,0,1.707,0),.64,.327,1);
  }
  const flame=0xff8832,core=0xffd778;
  const fire=group(a,0,.197,.224);
  for(let i=-3;i<=3;i++){
   const h=.433+.184*sin(1.41*i+1.23)+.031*i;
   const tongue=group(fire,.137*i,0,.069*cos(i*2));
   tongue.rotation.z=.237*cos(i*3.17);
   rod(tongue,flame,0,h*.53,0,.142,h,.005,7);
   ball(tongue,core,0,h*.29,.064,.076,h*.319,.056,rough);
  }
  // The tongues move together. Preserve their unlit vertex colours
  // with one submission per visible hearth.
  pack(fire,false);
  for(const tongue of fire.children)if(tongue.isMesh)tongue.material=greenFlames;
  const phase=p.seed%37;
  animations.push(t=>{
   if(!g.visible)return;
   const h=climate.hour;
   const tending=inn?1:mix(.314,deep?.79:1,smooth(5.3,6.14,h)*(1-smooth(21.54,22.69,h)));
   fire.scale.y=tending*(1+.113*sin(t*9+phase)+.069*sin(t*15+phase));
  });
  for(const s of sides)beam(a,post,[-.594,.311+s*.085,.374],[.594,.311-s*.085,.41],.148);
  glow(a,0,.48,.41,0xff7426,2.29,.61);
  registerHearth(a,0,.45,.52);
  lampSpill(a,4.7,4.87,V(0,.61,.59),0xff8e43);
 }
 if(kind==='croft')return greenDwelling(r,{table,obstacle,fire,ware,loaf,rug,oak,post,pine,iron,stone});
 if(['workshop','windmill','stable','warehouse','barn'].includes(kind))greenTradeBay(r,{table,obstacle,oak,post,pine,iron,stone});
 if(inn){
  r.station(2.54,-1.21,0,'serving');
  const bar=sheafTaproom(r,{table,obstacle,oak,post,iron,ware});
  fire(.069);
  const supper=table(-3.1,0,1.09,4.17);
  sheafHall(r,supper,bar);
  for(const [j,[x,z,a]] of supperPlaces.entries()){
   const seat=group(g,x,0,z,a);
   for(const k of sides)for(const l of sides)
    beam(seat,post,[k*.191,0,l*.166],[k*.127,.398,l*.107],.067,.067,4);
   box(seat,oak,0,.388,0,.476,.104,.409);
   const place=group(supper,x+3.1+.89*sin(a),0,z+.89*cos(a),a);
   rod(place,0xd89d62,0,.041,0,.172,.074,.218,12);
   rod(place,0xb96e35,0,.083,0,.18,.009,.18,12);
   for(let k=0;k<4;k++)ball(place,k%2?0x9ca747:0xe9c687,.091*sin(k*2),.093,.096*cos(k*2),.036,.022,.04,rough);
   const [u,v]=[[-.248,-1.768],[.342,-.314],[.382,.387],[-.278,1.721]][j];
   ware(supper,u,v,j);
  }
  for(const z of [-1.24,1.24])loaf(supper,.126,z);
  candle(supper,.143,0,.045);
  sheafDining(r,supper,{table,obstacle,loaf,oak,post,iron,ware});
  for(const z of [-1.38,0,1.38])interact(g,-2.36,z,1.23,'Share a meal',content.meal);
  rug(0,.762,1.558,4.443);
  greenStairs(r,oak,post,pine);
  sheafFit(r,{oak,post,pine,iron,stone});
 }else if(farm){
  const sill=group(g,w*.291,1.167,D-.508);
  box(sill,oak,0,-.071,.026,1.72,.138,.562);
  farmhouse(r,{table,obstacle,fire,rug,ware,sill,oak,post,pine,iron});
  if(name==='Thistle Farm'){
   for(const k of sides){
    box(sill,post,.337*k,.091,0,.625,.18,.419);
    box(sill,0x462e1c,.337*k,.185,0,.56,.021,.365);
    for(let i=0;i<4;i++)for(const s of sides)
     ball(sill,0x78a549,.337*k+.121*(i-1.5),.251,.087*s,.032,.118,.043,rough).rotation.z=s*.48;
   }
  }else if(name==='Honeysuckle Farm'){
   for(let i=-1;i<=1;i++){
    rod(sill,oak,i*.465,.101,0,.205,.202,.214,13);
    rod(sill,0xffe0a1,i*.465,.22,0,.182,.147,.175,13);
    for(const y of [.041,.169])rod(sill,iron,.465*i,y,0,.218,.019,.218,13);
   }
  }else{
   for(const s of sides){
    hoop(sill,post,s*.281,.319,0,.271,.063,1.415);
    box(sill,brass,s*.551,.285,0,.127,.121,.126);
   }
   cable(sill,0x793f2a,[[-.55,.29,0],[.104,.038,-.038],[.57,.087,-.076],[.711,-.39,-.27]],.041);
  }
  interact(g,w*.291,D-.801,1.1,'Inspect the kitchen sill',()=>displayMessage(name,
   name==='Thistle Farm'?'New barley shoots lean towards the morning light.':name==='Honeysuckle Farm'?
    'Whey drips from the cheese moulds into a trough below.':'One buckle is still missing from the half-mended harness.'));
 }else if(kind==='temple'){
  r.station(-1.874,-.733,PI);
  travellerChapel(r);
  const altar=table(0,-3.729,1.779,.973,1.021);
  box(altar,dye,0,0,0,1.762,.04,1.082);
  box(altar,dye,0,-.49,.511,1.762,1.016,.031);
  hoop(altar,brass,0,-.468,.538,.219,.046);
  for(const s of sides){
   candle(altar,s*.718,0,.224);
   box(altar,ivory,s*.218,.071,.03,.428,.079,.53).rotation.z=.099*s;
   for(const z of [.58,2.16]){
    const pew=table(s*1.664,z,1.59,.48,.491);
    box(pew,post,0,.256,.238,1.598,.553,.092);
    box(pew,oak,0,.536,.242,1.69,.088,.14);
   }
  }
  rug(0,.632,1.24,6.351);
  hoop(g,brass,0,2.786,-D+.442,.772,.066);
  for(let i=0;i<12;i++){
   const star=group(g,0,2.786,-D+.438);star.rotation.z=i*PI/6;
   box(star,i%2?honey:dye,0,.543,0,.131,.726,.063).rotation.z=.126;
  }
  interact(g,0,-3.13,1.19,'Read the wayside prayer',()=>displayMessage('Wayside Chapel','A light in each window, a hand on each bridge. Bring every traveller home.'));
 }else if(kind==='shop'||kind==='workshop'){
  const bake=kind==='shop';
  r.station(1.16,-.353,PI/2,bake?'baking':'smith');
  if(bake){
   bakeOven(r,obstacle);shelf(W-1.42,-D+.69,'baker');
   const counter=table(2.337,-.283,1.042,2.951,.924);
   box(counter,post,0,-.471,0,.863,.851,2.844);
   bakingTable(counter);
   const pass=group(g,2.743,1.146,D+.118);
   for(let i=-1;i<=1;i++)loaf(pass,.591*i,0);
   lowlandShavings(g,2.65,1.523,25,.871,0xd1ae8d);
   sack(3.12,2.054);sack(2.402,2.143);obstacle(2.761,2.102,1.459,.74);
   // A hung peel clear of the oven's landing and of Els at the counter.
   const peel=group(g,1.566,1.455,-D+.412);
   peel.rotation.z=-.242;box(peel,oak,0,0,0,.062,2.798,.076);
   box(peel,pine,0,.866,0,.461,.667,.055);
   rod(peel,iron,0,1.329,-.067,.029,.298,.029,7).rotation.x=PI/2;
   rod(peel,brass,0,1.329,.082,.051,.021,.051,7).rotation.x=PI/2;
  }else{
   smithyHearth(r,obstacle);
   const anvil=group(g,2.29,0,-.353);
   rod(anvil,oak,0,.307,0,.473,.611,.413,11);
   rod(anvil,iron,0,.532,0,.438,.073,.438,11);
   box(anvil,iron,0,.686,0,.581,.155,.632);
   box(anvil,iron,0,.826,0,.283,.287,.349);
   box(anvil,iron,0,.996,0,.476,.184,.84);
   rod(anvil,iron,0,.99,.63,.091,.475,.236,9).rotation.x=-PI/2;
   obstacle(2.29,-.353,.958,1.38);
   const rack=table(3.462,1.935,.901,2.016);
   for(let i=-1;i<=2;i++){
    box(rack,oak,-.146,.053,i*.351,.553,.074,.078);
    box(rack,iron,.135,.099,i*.351,.179,.176,.282);
   }
   barrel(g,-3.531,-.347);
  }
 }else if(kind==='windmill'){
  r.station(.87,-.643,PI/2);
  const stoneBed=group(g,2.186,0,-.631);
  rod(stoneBed,post,0,.31,0,.832,.619,.836,12);
  const grit=weatheredMaterial('granite',0xbaa98c);
  rod(stoneBed,grit,0,.724,0,.87,.234,.866,22);
  rod(stoneBed,oak,0,2.16,0,.116,2.27,.116,8);
  for(const s of sides)box(stoneBed,oak,s*.752,1.461,0,.121,1.872,.155);
  box(stoneBed,oak,0,2.32,0,1.72,.162,.237);
  rod(stoneBed,pine,0,1.883,0,.162,.637,.702,4).rotation.y=PI/4;
  obstacle(2.186,-.631,1.746,1.747,H);
  const drive=group(world,p.x,shell.base,p.z,p.angle),wheel=group(drive,2.186,2.66,-.631);
  rod(wheel,post,0,0,0,.78,.185,.78,16);
  for(let i=0;i<16;i++){
   const t=i*PI/8;
   box(wheel,oak,.789*sin(t),0,.789*cos(t),.127,.158,.246).rotation.y=t;
  }
  const runner=group(drive,2.186,.976,-.631);
  rod(runner,grit,0,0,0,.87,.234,.866,22);
  for(let i=0;i<9;i++){
   const pin=group(runner,0,0,0,i*TAU/9);
   box(pin,iron,0,0,.863,.053,.157,.041);
   box(pin,oak,.059,.114,.617,.041,.016,.416).rotation.y=.478;
  }
  pack(wheel);pack(runner);
  animations.push(t=>{drive.visible=g.visible;if(g.visible)wheel.rotation.y=runner.rotation.y=t*.96});
  for(let i=0;i<4;i++)sack(-2.39+.693*(i%2),-2.212+.673*floor(i/2));
  obstacle(-2.04,-1.88,1.419,1.366);
  barrel(g,2.672,2.449);
 }else{
  r.station(1.44,.05,PI/2,kind==='warehouse'?'working':'farm');
  if(kind==='warehouse'){
   box(g,pine,3.33,.092,0,2.165,.149,3.522);
   for(let i=0;i<3;i++)for(let j=0;j<5;j++)sack(2.618+i*.724,(j-2)*.667,.161);
   for(let j=0;j<4;j++)sack(3.674,(j-1.5)*.666,.908);
   obstacle(3.33,0,2.176,3.445,1.61);
   const scales=table(-2.982,-1.835,2.315,1.186);
   rod(scales,brass,0,.471,0,.037,.941);
   box(scales,brass,0,.829,0,1.41,.054,.072);
   for(const s of sides){
    rod(scales,brass,.597*s,.27,0,.091,.071,.23,13);
    for(const k of sides)beam(scales,iron,[.597*s,.84,0],[.597*s+.207*k,.29,0],.014);
   }
   crate(g,-4.509,-2.446,.942,.084);crate(g,-4.317,-1.49,.831,-.117);
  }else{
   const byre=kind==='stable';
   for(let j=-1;j<=1;j++){
    const z=j*1.716;
    if(byre){
     for(const x of [2.614,4.827])box(g,post,x,.897,z,.148,1.794,.18);
     for(const y of [.432,1.166])box(g,oak,3.718,y,z,2.272,.116,.13);
    }
    const a=group(g,byre?3.815:3.214,0,z);
    box(a,[0xffd982,'reeds'],0,.44,0,byre?.79:1.886,.872,1.386);
    for(const s of sides)box(a,post,0,.44,s*.43,byre?.82:1.912,.898,.048);
   }
   obstacle(3.618,0,2.817,4.911,byre?1.8:1.024);
   if(byre){
    // Keep the cloths and spare halters off the stall floor, close to
    // the wash trough. The low slatted crib sits below the rear light.
    const wall=group(g,0,0,-D+.28);
    box(wall,post,0,1.96,0,2.38,.156,.121);
    for(const x of [-.98,-.53,.04,.45,.95])box(wall,pine,x,1.97,.108,.053,.066,.24);
    for(const x of [-.98,.04]){
     const loop=group(wall,x,1.57,.14);
     for(let j=0;j<16;j++){
      const a=j*PI/8,b=a+PI/8;
      beam(loop,j===9?iron:0xaa6742,[.158*cos(a),.404*sin(a),0],[.158*cos(b),.404*sin(b),0],.039,.042,4);
     }
     box(loop,brass,.123,-.234,.015,.072,.126,.024);
    }
    const towel=group(wall,.705,1.977,.187);
    surface(towel,cloth(0xc04132),9,4,(u,v)=>[u*.64-.32,-v*(.817+.133*u),.023*sin(13*u)+v*.06]);
    for(const y of [-.71,-.76])box(towel,0xffe7ac,0,y,.09,.63,.023,.013).rotation.z=-.14;
    const crib=group(g,2.647,0,-2.889);
    obstacle(2.647,-2.889,2.367,.61,1.09);
    for(const x of [-1.12,1.12])box(crib,post,x,.543,0,.108,1.086,.558);
    for(const y of [.182,.99])box(crib,oak,0,y,.229,2.25,.126,.101);
    for(let i=0;i<8;i++){
     const x=(i-3.5)*.259;
     box(crib,pine,x,.59,.235,.075,.73,.079);
     ball(crib,[0xf1c868,'reeds'],x,.491,-.024,.266,.456+.135*sin(i*2.6),.207,rough);
    }
    const trough=table(-3.117,-1.89,2.836,.841,.507);
    box(trough,0x3a696d,0,.024,0,2.68,.041,.726);
    for(const s of sides)box(trough,pine,0,.059,s*.396,2.857,.183,.091);
   }else{
    const bench=table(-3.289,-1.99,2.72,.957);
    for(let i=0;i<3;i++){
     box(bench,oak,0,.051,(i-1)*.233,2.16,.068,.07);
     box(bench,post,.743,.1,(i-1)*.233,1.039,.098,.09).rotation.y=-.139;
    }
   }
   barrel(g,-W+1.08,-D+.923);
  }
 }
 if(farm||kind==='shop'||kind==='temple')
  householdRooms(r,{table,obstacle,oak,post,pine,iron,stone,ware,loaf,rug});
 if(['windmill','stable','warehouse','barn'].includes(kind))
  grainHall(r,{table,obstacle,oak,post,pine,iron,stone});
}

// A continuous walking surface follows the visible treads. Barriers at the
// blind ends only apply to the opposite level, including on an indoor reload.
function greenStairs(r,oak,post,pine){
 const {g,shell,p}=r,{w,d}=shell;
 const edge=w-1.92,run=2.33,rise=greenLoft,x=(w+edge)/2,width=w-edge;
 r.stair=shell.stair={edge,run,rise,landing:rise-.64};
 // Leave the flight open. Away from the cut-out the underside of
 // the floor is 2.97 m above the kitchen. Allow headroom on a hop.
 shell.jumpCeiling=p=>{
  const dx=p.x-shell.x,dz=p.z-shell.z;
  if(dx*shell.c-dz*shell.s>edge&&abs(dx*shell.s+dz*shell.c)<run)return;
  return shell.base+(p.y>shell.base+shell.stair.landing?rise:0)+1.08;
 };
 box(g,pine,(edge-w)/2,rise-.104,0,w+edge,.208,2*d);
 for(const s of [-1,1])box(g,pine,x,rise-.104,s*(d+run)/2,width,.208,d-run);
 solid(g,edge,0,.137,2*run,4.23,false);
 solid(g,x,-run,width,.142,2.77).maxFeet=shell.base+shell.stair.landing;
 solid(g,x,run,width,.142,4.24,false).minFeet=shell.base+1.48;
 solid(g,0,d-.107,2.16,.22,6.6,false).minFeet=shell.base+1.48;
 box(g,post,x,1.501,-run,width,3,.12);
 const n=Math.ceil(rise/.204);
 for(let i=0;i<n;i++){
  const y=rise*(i+1)/n,z=run-2*run*(i+.5)/n;
  box(g,i%2?pine:oak,x,y-.107,z,width,.214,2*run/n+.008);
  box(g,post,x,y-.031,z+run/n,width,.062,.047);
  if(i%2===0)box(g,oak,edge,y+.39,z,.105,.926,.106);
 }
 beam(g,post,[edge,1.006,run],[edge,rise+1.006,-run],.115,.115,4);
 for(const top of [false,true]){
  const n=top?6:14;
  for(let i=0;i<=n;i++)box(g,oak,top?edge+i*width/n:edge,rise+.497,top?run:run*(i*2/n-1),.093,1,.093);
  box(g,post,top?x:edge,rise+1,top?run:0,top?width:.129,.119,top?.129:2*run+.07);
 }
 const loft=group(g,0,rise,0),ceiling=p.h-rise-greenSill;
 box(loft,post,0,ceiling-.054,.123,p.w,.108,p.d+.26);
 for(let j=-3;j<=3;j++){
  const u=j*2.75;
  box(loft,oak,u,ceiling-.183,0,.166,.231,p.d+.22);
  for(const s of [-1,1]){
   const z=s*(d-.328)+(s>0?.28:0);
   box(loft,post,u,ceiling/2,z,.165,ceiling,.16);
   beam(loft,oak,[u,ceiling-1.11,z],[u,ceiling-.21,z-.931*s],.142,.142,4);
  }
 }
 lamp(loft,.61,2.51,.21,1.24);
 rod(loft,iron,.61,2.942,.21,.019,.613);
 const cover=cloth(0x235c52),trim=cloth(0xf4bf65);
 box(loft,cover,-.834,.019,.292,2.31,.029,4.719);
 for(const s of [-1,1])box(loft,trim,-.834+s, .037,.292,.069,.012,4.512);
 for(let j=-2;j<=2;j++)if(abs(j)>1)box(loft,trim,-.834,.037,.292+j*.734,.331,.012,.331).rotation.y=PI/4;
 shaped(loft,plane,sheafLinen(),-.834,.042,.292,1.635,2.049,1,false).rotation.x=-PI/2;
 function upper(u,v,b,l,h){
  solid(loft,u,v,b,l,h,false).minFeet=shell.base+rise-.3;
  shadow(loft,u,v,b+.829,l+.91,.641);
 }
 const bed=registerBed(group(loft,-3.734,0,.687),'bed',.787,1.037,{foot:1.381,eye:[2.228,1.969,-.23],target:[0,1.044,-.124]});
 upper(-3.734,.687,1.989,2.61,1.046);
 box(bed,oak,0,.332,0,1.884,.396,2.594);
 box(bed,cloth(0xf8e3bf),0,.587,0,1.863,.274,2.49);
 box(bed,cover,0,.741,.297,1.911,.134,1.955);
 box(bed,trim,0,.816,-.531,1.931,.047,.162);
 for(const s of [-1,1]){
  ball(bed,cloth(0xffedc9),.447*s,.768,-.912,.431,.129,.277);
  for(const k of [-1,1]){
   box(bed,post,s*.921,1.105,k*1.229,.114,2.21,.114);
   ball(bed,brass,s*.921,2.264,k*1.229,.092);
  }
  if(s<0)box(bed,cover,s*.937,1.447,-.947,.133,1.51,.67);
 }
 box(bed,cover,0,2.237,0,2.038,.108,2.649);
 box(bed,trim,0,2.158,0,2.089,.061,2.688);
 cupboard(loft,-3.766,-3.272,true,'food');upper(-3.766,-3.272,1.951,.71,2);
 const desk=group(loft,-2.39,0,3.456,PI);
 upper(-2.39,3.456,1.794,.822,1.04);
 box(desk,post,0,.477,0,1.731,.954,.721);
 box(desk,pine,0,.979,0,1.853,.094,.846);
 for(let j=0;j<3;j++){
  box(desk,oak,0,.181+.293*j,.387,1.579,.244,.056);
  for(const s of [-1,1])ball(desk,brass,s*.497,.179+.293*j,.452,.037);
 }
 box(desk,ivory,-.198,1.038,0,.617,.019,.427).rotation.y=.146;
 candle(desk,.57,1.026,-.008);
 const chest=group(loft,-.379,0,-3.069);
 upper(-.379,-3.069,1.682,.949,1.023);
 box(chest,pine,0,.358,0,1.656,.711,.947);
 box(chest,post,0,.733,0,1.51,.06,.841);
 for(let j=0;j<26;j++)rod(chest,j%3?gold:brass,.597*sin(j*37),.783+.017*sin(j),.271*cos(j*61),.086,.034,.086,8);
 for(const s of [-1,1])box(chest,iron,s*.59,.37,0,.114,.74,.977);
 box(chest,brass,0,.571,.491,.21,.243,.059);
 sheafRoom(loft,bed,desk,post,trim,cover,w);
 sheafLinenRoom(loft,upper,oak,post,pine);
 r.loft=loft;r.chest=chest;
}

function greenHome(){
 const {shell,g,door,chest}=greenRooms.get('The Gilded Sheaf');
 home={root:g,A:shell.w,B:shell.d,shell,door,anchorOnly:true};
 // Keep the pivot outside the static furniture batch. The engine saves
 // both its angle and the active sleeping pose by their normal identities.
 const lid=group(chest,0,.819,-.474);
 box(lid,tim(0xb6753d),0,.119,.474,1.662,.225,.951);
 for(const s of [-1,1])box(lid,iron,s*.59,.116,.474,.123,.241,.979);
 box(lid,brass,0,-.013,.968,.173,.314,.061);
 ball(lid,iron,0,-.069,1.007,.043);
 pack(lid);openChest=lid;
 // Add covers only after batching. Each quilt follows its own registered
 // bed and the saved pose. Waking immediately reveals the made bed again.
 for(const [item,{height,id}] of beds)if(isHomeBed(item)){
  const quilt=group(item,0,height,0);
  quilt.name='Guest quilt';
  const wool=id==='bed'?cloth(0x235c52):cloth(0xe4c89e);
  const flax=cloth(id==='bed'?0xf0b95a:0x7d4442);
  greenCover(quilt,{width:id==='bed'?.858:.635,wool,flax,guest:true,
   bands:[[0,.054,flax],[.066,.077,flax],[.764,.777,flax],[.79,.813,flax]]});
  quilt.visible=false;
  animations.push(()=>{quilt.visible=!!resting?.sleeping&&resting.item===item});
 }
 const action=interact(chest,0,.51,1.59,()=>lid.userData.open?'Close chest':'Open chest',chestAction);
 action.privateHome=action.furniture=true;
 action.available=q=>abs(q.y-shell.base-greenLoft)<.43&&
  (q.x-shell.x)*shell.c-(q.z-shell.z)*shell.s<.45;
}
function mealWare(t,x,z,drink=false){
 if(drink){
  rod(t,0x895134,x,.114,z,.085,.228,.097,8);
  rod(t,0x42281b,x,.229,z,.074,.008,.074,8);
  hoop(t,0x996c49,x+.091,.118,z,.061,.019);
 }else{
  rod(t,0xa16039,x,.079,z,.093,.149,.207,9);
  rod(t,0xe29d3d,x,.147,z,.185,.018,.185,9);
  for(let i=0;i<4;i++)ball(t,i%2?0x57742d:0x9b3b20,x+.087*cos(2*i),.171,z+.095*sin(i*2),.037,.022,.037,rough);
 }
}
function townBook(g,x,z,colour=0x9c4631){
 const q=group(g,x,0,z,.14);
 box(q,colour,0,.039,0,.66,.073,.465);
 for(const s of [-1,1]){
  const a=group(q,s*.149,.112,0);a.rotation.z=s*.121;
  box(a,0xf2daac,0,0,0,.292,.081,.423);
  for(let i=0;i<7;i++)box(a,0x6a4830,0,.043,-.151+.051*i,i%3?.199:.14,.005,.012);
 }
 rod(q,0x91241a,.205,.176,.151,.046,.017);
}
function barrelStock(g,x,z,y=0,scale=1){
 const a=group(g,x,y,z);a.scale.setScalar(scale);
 for(const s of [-1,1]){
  rod(a,tim(0x996341),0,.49+s*.232,0,s>0?.436:.355,.465,s>0?.355:.436,11);
  rod(a,iron,0,.49+s*.343,0,.394,.071,.394,11);
 }
 rod(a,iron,0,.49,0,.444,.073,.444,11);
 box(a,tim(0x482c1e),0,.971,0,.631,.023,.073);
}

// The same bronze weight, gauze tie and iron shaft travel from the
// smith's rack to the gate. The loop hides inside the bell after fitting.
function greenClapper(parent,x,y,z){
 const piece=group(parent,x,y,z),bronze=metal(0xdc9742);
 hoop(piece,bronze,0,0,0,.063,.017);
 rod(piece,metal(0x474043),0,-.183,0,.03,.256);
 ball(piece,bronze,0,-.316,0,.093,.132,.093);
 for(const h of [-.236,-.397])rod(piece,bronze,0,h,0,.085,.026);
 const tie=cloth(0x27958b);
 rod(piece,tie,0,-.18,0,.047,.061);
 for(const s of [-1,1])box(piece,tie,.072*s,-.211,.022,.143,.05,.024).rotation.z=-s*.49;
 pack(piece);
 return piece;
}

// The loose clapper was made before the player arrived. Working another
// strip of hot iron cannot create, destroy or duplicate Cora's commission.
function greenSmith(n,r){
 const {base,chest,head,parts,hammer}=n.rig;
 const steel=metal(0x474043);
 const hook=group(r.g,3.46,.84,1.2);
 box(hook,tim(0x855234),0,.498,0,.104,1,.119);
 box(hook,tim(0xc4935a),-.184,.965,0,.54,.092,.121);
 beam(hook,tim(0x835634),[0,.62,0],[-.215,.955,0],.065,.063,4);
 box(hook,cloth(0x27958b),-.343,.962,0,.156,.118,.145);
 cable(hook,steel,[[-.345,.941,0],[-.345,.791,0],[-.345,.78,.073],[-.345,.832,.079]],.017);
 pack(hook);
 const piece=greenClapper(hook,-.345,.819,.032);
 // Dain can be asked for the commission at supper too. Use one visible
 // copy at a time and derive custody from his location and the quest.
 const belt=group(base,-.217,.092,-.069);
 box(belt,steel,.033,0,.017,.127,.067,.09);
 const carried=greenClapper(belt,-.036,-.018,0);
 carried.rotation.z=-.242;

 // Use the near edge so the hammer clears the smith in the doorway view.
 const arm=parts[0],steady=parts[1];
 arm.lower.add(hammer);
 const face=r.p.angle+r.work.face,scale=n.body.scale;
 const x=2.19,z=r.work.z+.274*scale.x,height=1.088+.036;
 const source=r.g.localToWorld(V(x,height,z));
 const heat=new T.MeshStandardMaterial({color:0x684138,emissive:0xff5d10});
 const bar=box(r.g,heat,x,1.106,z-.206,.105,.036,.614);
 const grip=1.718,handHeight=1.181;
 const tongs=group(r.g,grip,handHeight,r.work.z-.274*scale.x);
 for(const s of [-1,1]){
  beam(tongs,steel,[-.068,.022*s,0],[.255,0,0],.017);
  beam(tongs,steel,[.255,0,0],[.427,-.076-.032*s,0],.017);
  box(tongs,steel,.453,-.076-.032*s,0,.097,.027,.049);
 }
 ball(tongs,steel,.255,0,0,.026,.026,.039,rough);pack(tongs);
 const parked=group(r.g,x,1.248,z);
 rod(parked,tim(oak),-.24,0,0,.024,.512).rotation.z=PI/2;
 box(parked,steel,0,0,0,.124,.248,.111);
 pack(parked);
 const sparks=group(r.g,x,height,z),glint=new T.MeshBasicMaterial({color:0xffc257});
 for(let i=0;i<8;i++)box(sparks,glint,0,0,0,.013,.012,.056,false);
 sparks.visible=false;
 const job=n.forge={source,piece,belt,hook,bar,sparks,blows:0,waiting:0};
 let cycle=0,last=-Infinity;
 hammer.position.z=.036;
 // Solve the arm in its sagittal plane. Match the grip to the real handle
 // and the bottom face of the scaled head to the top of the hot strap.
 function pose(lift){
  const lean=.39,upper=.305,lower=hypot(.32,hammer.position.z);
  const reach=(x-r.work.x)/scale.z-.37-.492*sin(lean)-.002*cos(lean);
  const drop=base.position.y+.492*cos(lean)-.002*sin(lean)-height/scale.y-.1175;
  const elbow=Math.acos(clamp((reach*reach+drop*drop-upper*upper-lower*lower)/(2*upper*lower),-1,1));
  const shoulder=atan2(reach,drop)-atan2(lower*sin(elbow),upper+lower*cos(elbow));
  n.body.rotation.y=face;
  base.position.x=0;chest.rotation.set(lean-.241*lift,0,0);
  head.rotation.set(.201+.163*lift,.061,0);
  arm.upper.rotation.set(mix(-shoulder-lean,-1.653,lift),0,0);
  arm.lower.rotation.set(mix(-elbow+atan2(hammer.position.z,.32),-1.056,lift),0,0);
  hammer.rotation.x=-chest.rotation.x-arm.upper.rotation.x-arm.lower.rotation.x-.968*lift;
  reachWithHand(n,steady,grip-r.work.x,handHeight,chest.rotation.x);
 }
 animations.push((t,dt)=>{
  const readyForPickup=gateBell.stage<2;
  const away=readyForPickup&&!within(r.shell,n.body.position.x,n.body.position.z);
  piece.visible=readyForPickup&&!away;
  belt.visible=away&&!n.sleeping&&!n.rig.distant;
  const ready=n.task==='Forging hinges'&&atPlan(n)&&!n.rig.distant&&!n.sleeping&&
    !(n.chatEnd>t)&&n.body.position.distanceToSquared(hero.body.position)>1.38**2;
  hammer.visible=ready;parked.visible=!ready;
  // A new upswing starts only after returning to the mark. Suppress stale
  // impacts on a time jump, dropped appointment or obstructed approach.
  if(!ready){
   cycle=0;job.waiting=0;job.pending=false;
  }else{
   const duration=[1.11,1.03,1.33,2.38][job.blows%4];
   const before=cycle;
   cycle+=dt;
   if(before<.67&&cycle>=.67){
    cycle=.67;last=t;job.pending=true;job.when=t;job.blows++;
    job.waiting=duration;
   }
   const lift=cycle<.67?(.34+.66*smooth(0,.39,cycle))*(1-smooth(.39,.67,cycle)):
    .34*smooth(.729,.96,cycle);
   pose(lift);
   if(cycle>=job.waiting&&job.waiting)cycle=0;
  }
  const age=t-last;
  heat.emissiveIntensity=(ready?.52:0)+1.08*(1-smooth(0,1.53,age));
  sparks.visible=!reducedMotion.matches&&age>=0&&age<.34;
  if(sparks.visible)for(let i=0;i<sparks.children.length;i++){
   const a=i*2.412+job.blows*.73,v=.67+(i%3)*.361,s=sparks.children[i];
   s.position.set(v*age*sin(a),age*(1.68+.21*(i%4)-4.96*age),v*age*cos(a));
   s.rotation.set(0,a,0,'YXZ');s.rotation.x=atan2(9.82*age-1.85,v);
   s.scale.z=.052*(1-smooth(.12,.34,age));
  }
 });
 return job;
}

// A trestle projects south from the well. Its eight portions
// display the same daily stock that travels with Cora and survives a save.
function greenCheese(n){
 const x=-4.461,z=-2.948;
 const stand=group(world,x,elevation(x,z),z,1.46);
 const counter=group(stand,0,1.008,0);
 const planks=tim(0xb6753d),oak=tim(0x714734);
 for(const s of [-1,1]){
  box(stand,planks,0,.965,.164*s,1.572,.086,.319);
  const a=group(stand,.564*s,0,0);
  for(const k of [-1,1])beam(a,oak,[0,-.196,k*.293],[0,.946,-k*.22],.073,.073,4);
  box(a,oak,0,.871,0,.113,.113,.663);
 }
 box(stand,oak,0,.445,0,1.416,.13,.084);
 solid(stand,0,0,1.569,.651,1.013,false);
 pack(stand);
 const tray=group(counter);
 const clothTop=cloth(0x198977),birch=tim(0xe4b064);
 box(tray,birch,0,.034,0,1.27,.07,.569);
 for(const s of [-1,1])box(tray,tim(0x935c33),s*.601,.127,0,.058,.174,.558);
 box(tray,clothTop,0,.078,0,1.153,.015,.576);
 // A step inside the tray exposes both rows from the customer's side.
 box(tray,birch,0,.16,-.134,1.14,.15,.265);
 box(tray,clothTop,0,.234,-.134,1.149,.021,.271);
 box(tray,clothTop,0,-.144,.285,1.092,.466,.021);
 for(const h of [-.294,-.333])box(tray,0xffe6ac,0,h,.297,1.091,.02,.012);
 for(const i of [-2,-1,0,1,2])box(tray,0xe6b04a,.196*i,-.192,.299,.074,.074,.011).rotation.z=PI/4;
 pack(tray);
 const portions=[];
 for(let i=0;i<8;i++){
  const wedge=group(counter,(i%4-1.5)*.282,i<4?.244:.086,i<4?-.134:.139,.24*sin(5*i));
  rod(wedge,0xffd05b,0,.081,0,.132,.162,.126,10);
  rod(wedge,0xbe7127,0,.13,0,.128,.03,.132,10);
  rod(wedge,0xffe8a4,0,.166,0,.115,.021,.115,10);
  box(wedge,0x985922,0,.179,0,.113,.009,.017);
  pack(wedge,false);portions.push(wedge);
 }
 // The covered basket goes out in her hand and comes home with her.
 // Draw the sale rounds only after reaching the well and setting it down.
 const arm=n.rig.parts[0],basket=group(arm.lower,0,-.32,.031);
 hoop(basket,tim(0xb98141),0,-.183,0,.187,.014);
 rod(basket,0xb36a32,0,-.312,0,.179,.241,.251,11);
 for(let i=0;i<5;i++)rod(basket,0xe6a24f,0,-.394+i*.046,0,.194+.0138*i,.018,.196+.0138*i,11);
 ball(basket,clothTop,0,-.191,0,.248,.041,.242,rough);
 box(basket,clothTop,0,-.25,.211,.261,.162,.024).rotation.x=.32;
 pack(basket);
 n.dairy={counter,portions,basket};
 greenMarketExchange(n,counter,['cheese'],0,0x198977);
 animations.push(()=>{
  const there=atPlan(n),carrying=!there&&!n.sleeping&&!n.rig.distant&&
   (n.task==='Selling cheese'||climate.hour>=10&&climate.hour<14.42&&
    (n.task==='work'||n.task==='shelter'));
  basket.visible=carrying;
  if(carrying){
   arm.upper.rotation.set(-.22,0,-.34);
   arm.lower.rotation.set(-.68,0,0);
   basket.rotation.set(.85,0,.28);
  }
  counter.visible=n.task==='Selling cheese'&&atPlan(n)&&climate.rain<=.3&&
   worldTools.viewpoint.distanceToSquared(stand.position)<62**2;
  if(!counter.visible)return;
  const count=merchantStock(n).cheese;
  for(let i=0;i<portions.length;i++)portions[i].visible=i<count;
 });
}

function greenUtensil(n){
 const tool=group(n.rig.parts[1].lower,0,-.32,0);
 beam(tool,0xc89055,[.059,.028,-.052],[-.231,-.028,.168],.013,.018,6);
 ball(tool,0xca8d53,-.231,-.028,.168,.061,.014,.042,rough).rotation.y=.63;
 pack(tool);tool.visible=false;n.spoon=tool;
}

// Bess lifts a cup by its handle, checks or washes it, then sets it down.
// Leave the aisle beside the bar free for trade and the stairs.
function greenService(n,r){
 const {base,chest,head,parts}=n.rig,{scale}=n.body;
 const x=r.work.x+.274*scale.x,z=-.327;
 const cup=group(r.g,x,1.08,z),amber=0xa84e22;
 rod(cup,amber,0,.108,0,.082,.212,.088,12);
 rod(cup,0xf5c582,0,.212,0,.093,.017,.092,12);
 rod(cup,0x552c1d,0,.222,0,.073,.004,.073,12);
 hoop(cup,amber,0,.117,-.114,.061,.019,1.2).rotation.y=PI/2;
 pack(cup);
 const service=n.service={cup,sets:0,source:r.g.localToWorld(V(x,1.097,z))};
 // A ladle parked across the kettle rim. Rotate it about its grip so
 // the bowl can sweep the broth without the handle slipping in her hand.
 const ladle=group(r.kitchenRoot,1.24+.274*scale.x,1.312,-9.733);
 const wood=tim(0xbe874e);
 rod(ladle,wood,0,-.139,0,.026,.516,.024,8);
 ball(ladle,wood,0,-.39,0,.099,.057,.086,rough);
 ball(ladle,wood,0,.112,0,.038,.047,.038,rough);
 pack(ladle);service.ladle=ladle;
 const arm=parts[1];
 let cycle=0,held=false;
 animations.push((t,dt)=>{
  const cooking=n.task==='Preparing broth'||n.task==='meal';
  const stir=cooking&&atPlan(n)&&!n.rig.distant&&!(n.chatEnd>t)&&
   n.body.position.distanceToSquared(hero.body.position)>1.07;
  const phase=t*2.39;
  const grip=service.grip=stir?min(1,(service.grip||0)+dt*2.31):0;
  const tip=grip*(.041+.029*sin(phase));
  ladle.position.y=1.14+.087*grip+tip;
  ladle.position.z=-9.53-grip*(.23+.041*cos(phase));
  ladle.rotation.set(.932-.4*grip,.03,.337*sin(phase)*grip);
  if(stir){
   n.body.rotation.y=r.p.angle+PI;
   const lean=.214+.044*cos(phase);
   base.position.x=0;chest.rotation.set(lean,0,0);
   head.rotation.set(.296+.07*sin(phase),-.083,0);
   reachWithHand(n,parts[0],r.kitchen[1]-ladle.position.z,ladle.position.y,lean,grip);
  }
  const busy=n.task==='Setting out cups'||n.task==='Washing cups';
  const ready=busy&&atPlan(n)&&!n.rig.distant&&!(n.chatEnd>t)&&
   n.body.position.distanceToSquared(hero.body.position)>1.38**2;
  if(!ready){
   cycle=0;held=false;cup.position.set(x,1.08,z);cup.rotation.x=0;return;
  }
  cycle+=dt;
  const reach=smooth(.15,.83,cycle)*(1-smooth(3.41,4.14,cycle));
  const lift=smooth(.83,1.49,cycle)*(1-smooth(2.74,3.41,cycle));
  if(held&&cycle>=3.41){
   sound.effect('dishes',service.source);held=false;service.sets++;
  }else if(cycle>=.83&&cycle<3.41)held=true;
  const drying=n.task==='Washing cups';
  const tilt=(drying?.46:.082)*sin(t*5.2)*lift;
  cup.rotation.x=tilt;
  cup.position.set(x,1.08+lift*(drying?.291:.178),z-lift*.172);
  const lean=.306-.176*lift;
  n.body.rotation.y=r.p.angle;
  base.position.x=0;chest.rotation.set(.057+(lean-.057)*reach,0,0);
  head.rotation.x=.114+.188*reach;
  reachWithHand(n,arm,cup.position.z-r.work.z-.114*cos(tilt)+.117*sin(tilt),
   cup.position.y+.117*cos(tilt)+.114*sin(tilt),lean,reach);
  if(cycle>(drying?5.49:6.41)+.43*sin(service.sets))cycle=0;
 });
}

// The collision anchor remains at the stool. Lower the hips to the actual
// plank height and let the shin length, boot sole and scale set knee pitch.
function greenDiner(n,t){
 const {chest,head,parts,tool}=n.rig;
 if(tool)tool.visible=false;
 const s=n.body.scale.y,y=.44/s+.122;
 const angle=n.supperFacing,tempo=1.23+.082*(n.slot%6),phase=t*tempo+n.slot*2.18;
 n.body.rotation.y=angle;
 seatRig(n,y);
 const bite=smooth(.03,.93,.5+.5*sin(phase)),lean=.421-.191*bite;
 chest.rotation.set(lean,0,0);
 head.rotation.set(.102-.26*bite,.31*sin(phase*.31)*(1-bite),0);
 for(const a of parts){
  if(a.s<0){
   a.upper.rotation.set(-.324+.081*sin(phase),0,-.083);
   a.lower.rotation.set(-.858,0,0);
  }
 }
 const hand=parts[1],forward=mix(.89-.168*n.body.scale.z,.214,bite);
 reachWithHand(n,hand,forward,mix(.967,.44+.812*s,bite)+.113*sin(PI*bite),lean);
 n.spoon.visible=true;
 n.spoon.rotation.x=-lean-hand.upper.rotation.x-hand.lower.rotation.x;
}

// The watch covers the western bend where the drovers join Miller’s Road.
// Its rear stair belongs to the post. Everyone else walks around the tower.
function westWatch(area){
 const x=-54,z=-11,base=elevation(x,z),g=group(world,x,base,z);
 const timber=weatheredMaterial('timber',0xe8c292),cut=weatheredMaterial('timber',0xffe6bc);
 const board=weatheredMaterial('floor',0xc5ac91),stone=weatheredMaterial('stone',0xd3c6b7);
 const ironwork=metal(0x413b39),gilt=metal(0xe4ac4f),sides=[-1,1];
 const deck=4.8,top=deck+2.64,ground=(u,v)=>elevation(x+u,z+v)-base;
 const frame=solid(g,0,0,3.98,3.98,top),stair=solid(g,0,-4.55,2.52,5.1,deck);
 // Rubble piers beneath a raised, cross-braced store for the road watch.
 const sill=max(...sides.flatMap(a=>sides.map(b=>ground(a*1.7,b*1.7))))+.22;
 box(g,stone,0,sill-1,0,3.47,2,3.47);
 for(const a of sides)for(const b of sides){
  const u=a*1.74,v=b*1.74;
  box(g,stone,u,sill-.89,v,.59,2.21,.59);
  box(g,0x998e7c,u,sill+.245,v,.657,.134,.657);
  box(g,timber,u,(sill+top)/2,v,.315,top-sill,.315);
  for(const h of [sill+.47,deck-.57,deck+.11,top-.17])
   box(g,ironwork,u,h,v,.342,.096,.342);
 }
 for(let i=0;i<4;i++){
  const face=group(g,0,0,0,i*PI/2);
  box(face,board,0,(sill+deck)/2,1.63,3.23,deck-sill,.145);
  for(const h of [sill+.17,deck-1.78,deck-.31])box(face,timber,0,h,1.774,3.54,.22,.235);
  for(const side of sides){
   if(i!==0)beam(face,timber,[-side*1.56,sill+.26,1.73+side*.07],[side*1.56,deck-1.84,1.73+side*.07],.135,.135,4);
   beam(face,cut,[side*1.57,deck-1.69,1.76],[side*.48,deck-.36,1.76],.136,.136,4);
   beam(face,timber,[side*1.58,top-.73,1.73],[side*.93,top-.11,1.73],.122,.122,4);
   box(face,timber,side*1.17,deck-.2,1.92,.17,.23,.84);
   beam(face,timber,[side*1.17,deck-.85,1.79],[side*1.17,deck-.27,2.23],.107,.11,4);
  }
  box(face,timber,0,top,1.78,4.52,.245,.21);
  box(face,cut,0,deck-.15,2.05,4.28,.235,.155);
  if(i===2)continue;
  // Low rails keep a guard visible from the street below.
  for(const h of [deck+.24,deck+.83])box(face,cut,0,h,1.91,3.78,.125,.148);
  for(let k=-3;k<=3;k++)box(face,timber,k*.461,deck+.4,1.91,.083,.82,.086);
 }
 box(g,board,0,deck-.074,0,4.22,.148,4.22);
 // A shuttered armoury, spare spears, water and a chalk tally of carts.
 const store=group(g,0,sill,1.83);
 box(store,cut,0,.132,0,3.24,.177,.45);
 for(const a of sides)box(store,timber,.735*a,1.25,0,.136,2.14,.2);
 for(let i=-3;i<=3;i++)box(store,board,i*.184,1.25,.011,.176,2.02,.08);
 for(const h of [.56,1.88]){
  box(store,ironwork,-.338,h,.067,.78,.101,.034);
  for(const u of [-.57,-.15])ball(store,gilt,u,h,.089,.023,.023,.019,rough);
 }
 hoop(store,ironwork,.431,1.1,.113,.094,.018);
 box(store,timber,0,2.34,0,3.25,.167,.27);
 box(store,0x383939,1.178,1.47,.014,.61,.422,.073);
 for(let i=0;i<4;i++)box(store,ivory,.991+i*.116,1.47,.058,.019,.24,.013).rotation.z=-.106;
 box(store,ivory,1.171,1.47,.067,.5,.022,.013).rotation.z=.34;
 for(const u of [-1.46,-1.23,-1]){
  rod(store,cut,u,1.206,.037,.029,1.97);
  rod(store,metal(0x908e88),u,2.189,.037,.065,.285,.001,4);
 }
 box(store,timber,-1.21,.98,.097,.655,.095,.075);
 streetKit.pail(store,1.219,.221,.044);
 notice(store,'WEST WATCH',0,2.371,.148);
 // Signal colours and barley ears repeat the inn's field mark.
 const cloths=group(g,0,deck+.9,2.117);
 box(cloths,cloth(0x185555),0,-.897,0,1.03,1.794,.036);
 for(const a of sides)box(cloths,gilt,a*.451,-.897,.022,.026,1.77,.018);
 for(const u of [-.182,0,.182]){
  const ear=group(cloths,u,-1.1+(u===0?.173:0),.027);ear.rotation.z=-u*.96;
  box(ear,gilt,0,-.042,0,.021,.684,.022);
  for(let i=0;i<3;i++)for(const a of sides)
   ball(ear,gilt,.033*a,.089+i*.091,0,.028,.066,.028,rough).rotation.z=-a*.46;
 }
 // Hipped shingle cap with a finial, road light and forked braces.
 const roof=weatheredMaterial('slate',0xdceafb);
 for(let i=0;i<4;i++){
  const face=group(g,0,top,0,i*PI/2);
  surface(face,roof,1,1,(u,v)=>[(u-.5)*(5.45-5.2*v),.09+v*2.13,2.725-2.6*v]);
  box(face,timber,0,.035,2.72,5.49,.18,.142);
  beam(face,cut,[2.73,.11,2.73],[.1,2.26,.1],.09,.076,4);
  for(const u of [-1.78,-.71,.71,1.78])beam(face,timber,[u,0,2.68],[u*.45,1.11,1.28],.088,.077,4);
 }
 rod(g,timber,0,top+2.77,0,.111,1.64,.073);
 ball(g,gilt,0,top+3.606,0,.126,.184,.126,rough);
 rod(g,ironwork,-1.727,top-.386,2.16,.024,.848);
 pack(g);
 lamp(g,-1.727,top-1.107,2.16,1.42);
 waveFlag(g,0,top+3.466,0,0x176f70,2.4,.74);
 waveFlag(g,0,top+2.934,0,0xf1af3e,1.5,.36);

 // March up one side of the rear stair and down the other. The guard grid
 // follows its actual rails, while visitors and villagers see the footprint.
 const steps=group(g),start=-7.1,end=-2.09,low=ground(0,start);
 for(const a of sides){
  solid(g,a*1.235,(start+end)/2,.14,end-start,deck);
  solid(g,a*1.89,0,.18,4.18,top);
  solid(g,a*1.59,end,.83,.14,top);
  for(const y of [-.174,.897])
   beam(steps,timber,[a*1.208,low+y,start],[a*1.208,deck+y,end],.107,.107,4);
  for(let j=0;j<=4;j++){
   const k=j/4,v=mix(start,end,k),h=mix(low,deck,k),foot=ground(a*1.208,v)-.22;
   box(steps,timber,a*1.208,(foot+h+.99)/2,v,.138,h+.99-foot,.138);
  }
 }
 solid(g,0,1.85,3.8,.172,deck);
 for(let j=0;j<20;j++){
  const v=mix(start,end,(j+.5)/20),h=mix(low,deck,(j+.5)/20);
  box(steps,cut,0,h-.052,v,2.53,.104,(end-start)/20+.087);
 }
 // The watch lifts a hinged crossbar to pass. Its post stands outside
 // the clear stair width so the lower step stays visible from the lane.
 const bar=group(g,-1.2,low+.844,start-.04);
 box(bar,cut,1.19,0,0,2.52,.149,.124);
 for(const u of [.04,.21,2.22,2.38])box(bar,ironwork,u,0,0,.088,.173,.147);
 const warning=group(bar,1.23,0,-.076,PI);
 warning.scale.setScalar(.566);
 notice(warning,'WATCH ONLY',0,0,.012);
 rod(steps,gilt,-1.2,low+.844,start-.18,.054,.21,.054,10).rotation.x=PI/2;
 pack(bar);pack(steps);
 const beat={...area,barrier:b=>b!==frame&&b!==stair&&area.barrier(b),
  walkHeight(X,Z){
   const u=X-x,v=Z-z;
   if(abs(u)<1.86&&v>=start&&v<1.86)return base+mix(low,deck,min(1,(v-start)/(end-start)));
   return area.walkHeight(X,Z);
  }};
 // Both names and the current leg survive a save. The sentry waits until
 // the relief is actually on the platform, even if the player skips time.
 const guards=[],stations=[];
 const route=[[-49,-17],[-49,-6],[-42,2],[-28,.8],[-14,.2],[0,2.7],[15,4],[5,6],[-12,5],[-29,5],[-43,3],[-49,-7]];
 const owner=h=>1-floor((h+1.5)/4)%2;
 for(const [i,name] of ['Alwin','Maud'].entries()){
  const side=i===0?-1:1,post=[x+side*.78,z+1.36],foot=[x+side*.59,z+start-.72];
  const initial=i===owner(settings.clock.start)?post:route[4];
  const n=countryResident(beat,name,'West watch','guard',initial,route,-.58,
   i===0?'I take the high watch at half past ten. Maud checks the market lane until we change again at half past two.':
   'Watch for the green pennant above the road. Alwin and I trade places every four hours.',
   i===0?0x784235:0x355964,'green.'+name.toLowerCase());
  guards.push(n);
  n.walkSpeed=n.speed=1.53;n.index=4;n.body.position.y=beat.walkHeight(...initial);
  stations.push({post,foot});
 }
 watchRotation(guards,{stations,owner,route,startIndex:4,
  inside:p=>p.z>z+start-.25&&p.z<z+1.86&&abs(p.x-x)<1.86});
 animations.push((t,dt)=>{
  const passing=guards.some(n=>{
   const p=n.body.position;
   return abs(p.x-x)<2.13&&abs(p.z-z-start)<1.36;
  });
  bar.rotation.z=clamp(bar.rotation.z+(passing?1:-1)*dt*4.4,0,1.56);
  for(const n of guards)if(n.task==='Lookout'&&atPlan(n)){
   n.body.rotation.y=-.63+.84*sin(t*.31);
   n.rig.head.rotation.y=.27*sin(t*.81);
  }
 });
 return guards[0];
}

// A black and white mouser. Follow the same swept street grid as the
// villagers so a new counter cannot put her route through a wall.
function villageCat(){
 const stops=[[-2,1.3],[-7,-1],[-13,-2.1],[-20,.3],[-28,.1],[-32,-6],[-37,1],
  [-25,5],[-14,8],[-4,6],[4,4],[12,3],[8,-1],[6,-8],[3,-4]];
 roamingPet({name:settings.pet,saveId:'green.luzia',stops,angle:-.8,speed:1.04,wait:2.7,
  area:npcs.find(n=>n.saveId==='green.cora').area,model:houseCat,
  greet(cat){
   sound.meow(cat.body.position);
   displayMessage(cat.name,cat.name+' leans into your hand and purrs.',2.4);
  }
 });
}

// The open front faces the road. Rowan can ride out from the east bay.
// Keep the mounting aisle free between the horse and the centre post.
function underHitch(x,z,r=0){
 const a=sheafYard;
 return abs(x-a.x)<a.w+r&&abs(z-a.z)<a.d+r;
}
function hitchYard(){
 const {x,z,w,d}=sheafYard,y=elevation(x,z),g=group(world,x,y,z);
 const timber=tim(0x794329),cut=tim(0xb67842),pitch=tim(0x522f1f),band=metal(0x342e2c);
 const tile=weatheredMaterial('slate',0xc6a997),oats=0xe6b057;
 const ground=(u,v)=>elevation(x+u,z+v)-y;
 sheafYard.base=y;
 for(const u of [-3,0,3])for(const side of [-1,1]){
  const v=side*1.83;
  box(g,timber,u,1.43,v,.208,3.54,.21);
  box(g,band,u,.35,v,.232,.13,.235);
  box(g,band,u,2.78,v,.225,.083,.231);
  solid(g,u,v,.218,.218,3.1,false);
  const a=u>0?-1:1;
  beam(g,cut,[u,2.31,v],[u+a*.78,3.03,v],.128,.128,4);
  if(!u)beam(g,cut,[u,2.31,v],[u-.78,3.03,v],.128,.128,4);
 }
 for(const s of [-1,1]){
  const face=group(g,0,0,0,s===1?0:PI);
  box(face,timber,0,3.05,1.83,6.8,.22,.209);
  box(face,pitch,0,2.96,2.28,7,.17,.13);
  for(let i=-3;i<=3;i++)
   beam(face,cut,[i,3.01,2.26],[i,4.14,0],.13,.14,4);
  surface(face,tile,4,2,(u,v)=>[(u-.5)*7,3.08+v*1.17,d*(1-v)],true,(u,v)=>[u*2,v]);
  for(const u of [-3.47,3.47])beam(face,timber,[u,3.02,2.36],[u,4.26,0],.15,.16,4);
 }
 box(g,pitch,0,4.265,0,2*w,.16,.17);
 for(let i=0;i<7;i++)box(g,i%2?timber:cut,0,.19+i*.243,-1.92,6.11,.226,.083);
 solid(g,0,-1.88,6.14,.18,1.82);
 // Two iron rings and a pegged manger of loose hay and barley.
 for(const u of [-1.5,1.5]){
  box(g,cut,u,1.16,-1.53,2.89,.16,.144);
  hoop(g,band,u+.83,1.079,-1.414,.103,.024);
  box(g,timber,u,.62,-1.53,2.27,.39,.45);
  box(g,cut,u,.84,-1.305,2.38,.13,.094);
  solid(g,u,-1.56,2.4,.51,1.21,false);
  for(let j=0;j<68;j++){
   const k=u+sin(j*3.48),v=-1.52+.149*cos(j*2.83);
   beam(g,j%3?oats:0xaa772f,[k,.82,v],[k+.137*sin(j),1+.098*cos(3*j),v+.12],.023,.009,5);
  }
  for(const d of [-1,1])box(g,pitch,u+d,.46,-1.42,.09,.93,.098);
 }
 for(const side of [-1,1])for(const h of [.72,1.26]){
  box(g,cut,side*3,h,0,.14,.144,3.81);
  if(h===.72)solid(g,side*3,0,.15,3.76,1.32,false);
 }
 // Feed basket, coarse stalks, water and a spare lead hanging by the post.
 const basket=group(g,.04,ground(.04,-.54),-.54);
 rod(basket,0x96602d,0,.35,0,.31,.74,.411,14);
 for(let j=0;j<9;j++)rod(basket,j%2?cut:timber,0,.076+j*.08,0,.343+j*.011,.04,.35+j*.011,14);
 ball(basket,oats,0,.73,0,.396,.13,.396);
 for(let j=0;j<56;j++)ball(basket,j%2?oats:0xc98638,.3*sin(j),.812+.056*cos(4*j),.18*cos(j*1.42),.037,.028,.054,rough);
 solid(g,.04,-.54,.82,.82,.8,false);
 for(let i=0;i<4;i++)hoop(g,0xbc894c,0,1.66,1.98+.03*i,.156+i*.008,.021,1.84);
 box(g,band,0,1.925,2,.08,.08,.35);
 const pail=group(g,-.24,ground(-.24,1.36),1.36);
 rod(pail,cut,0,.23,0,.223,.48,.28,12);
 rod(pail,0x62969e,0,.478,0,.255,.016,.255,12);
 for(const h of [.088,.402])rod(pail,band,0,h,0,.246+h*.122,.043,.249+h*.12,12);
 solid(g,-.24,1.36,.53,.53,.49,false);
 // A visitor's grey stays with the inn. Only Rowan enters the riding roster.
 cable(g,0xb18455,[[-.67,1.061,-1.43],[-.86,.93,-1.16],[-1.28,1.48,-1.05]],.024);
 pack(g);
 const guest=horse(group(world,x-1.54,elevation(x-1.54,z+.49),z-.12),0,0x99928a,0x312c29,0xfef1d4,0,true);
 guest.model.rotation.y=PI;
 solid(g,-1.54,.19,.95,2.52,2.15,false);
 animations.push((t,dt)=>{
  animateHorse(guest,dt,0,0,false,t);
  guest.neck.rotation.x+=.43+.23*sin(t*.71);
 });
 park(horses[0],x+1.53,z+.48,0,y);
 const tie=interact(g,.13,1.84,1.87,'Hitch Rowan',()=>{
  const q=hero.body.position;
  if(within(horseBounds(x+1.53,z+.48,0),q.x,q.z,.42)){
   displayMessage('Sheaf stables','Stand beside the middle post to leave the bay clear.');return;
  }
  park(horses[0],x+1.53,z+.48,0,y);
  sound.effect('horse',horses[0].model.position);
  displayMessage('Rowan','Hitched under cover with fresh feed.');
 });
 tie.available=()=>{
  const h=horses[0],p=h.model.position,d=hypot(p.x-x-1.53,p.z-z-.48);
  return h.parked&&d>.35&&d<9;
 };
}

// The clapper belongs to the gate. Carry it as quest progress so a full
// pack, a sale or a reload can never strand the errand.
const gateBell={
 quest:['The silent gate','Fit a new clapper to the byre bell.','Cora the cowherd','silent-gate'],
 get index(){return content.story.quests.indexOf(this.quest)},
 get stage(){return done.has(this.index)?3:questCounts.get('byre')||0},
 entry:{
  place:'Greenhollow',
  note:'Cora sells cheese beside the well from ten until two in fair weather. Look for her at the byre in the rain. Dain works at Clapper Forge, southeast of the well. Walk west from Flour House past the byre to the bell post. The herd comes home at seven.',
  objectives:()=>[
   ['Ask Cora about the silent gate',gateBell.stage>=1],
   ['Collect a clapper from Dain',gateBell.stage>=2],
   ['Fit the clapper at the byre gate',gateBell.stage===3]
  ],
  art:'<path d="M22 73V17h70v56M16 73h84M22 38l21-21M92 38L71 17M57 18v10M38 61q8-7 8-20a11 11 0 0 1 22 0q0 13 8 20zM43 54h28M53 62v3a4 4 0 0 0 8 0v-3M35 41l-7-3m7 11h-8m51-8 7-3m-7 11h8"/>'
 },
 goal(){return ['Ask Cora at the well or byre','Collect the clapper from Dain','Fit the clapper at the byre gate','The gate bell rings again'][this.stage]},
 progress(step){
  if(this.stage!==step-1)return;
  accepted.add(this.index);questCounts.set('byre',step);trackQuest(this.index);
  if(step===1)displayMessage('Cora · Cowherd','I found the bell swinging empty this morning. Dain made me a new clapper. Could you fetch it from Clapper Forge, southeast of the well, and hang it for me?',8);
  else displayMessage('Dain · Smith','Here’s the new clapper. Walk west from Flour House past the byre. Slip the loop over the hook inside the bell at the cattle pen.',7);
 },
 use(){
  if(this.stage===3){
   this.ring();
   displayMessage('Byre bell','A sun above three ripples, cast into the bronze. A founder’s mark.',4);
  }else if(this.stage===2){
   if(finish(this.index)){
    questCounts.delete('byre');this.ring();
    displayMessage('The silent gate · Complete','The clapper catches on the hook. Listen for the bell when Cora brings the cows in at seven.',6);
   }
  }else if(this.stage===1)displayMessage('Empty hook','Dain has the new clapper at Clapper Forge, southeast of the well.');
  else{
   accepted.add(this.index);trackQuest(this.index);
   displayMessage('The silent gate','A bronze bell with an empty hook. Ask Cora at the well at midday, or look in the byre.',6);
  }
 },
 ring(){this.strike=time;this.pending=true}
};
function greenTrade(){
 const trade=standardTrade('iron','amber');
 trade.goods.cheese=['Byre cheese',270,7,'A wedge of Cora’s sharp farmhouse cheese.',12,22];
 trade.merchantCatalog.Cowherd=[{cheese:8},['bowl','linen']];
 trade.merchantCatalog.Innkeeper[1].push('cheese');
 // Dain sells iron and equipment, but the village has no crystal mines.
 trade.merchantCatalog.Smith[1]=['ore','relic','wood'];
 trade.goods.ore[3]='A chunk of iron ore from Dain’s forge.';
 trade.goods.linen[3]='Bess pays well for dyed cloth at the Gilded Sheaf.';
 delete trade.services.Smith;
 itemPaths.cheese='<path fill="#d58932" d="M7 39L52 14Q68 22 72 36V56L7 65Z"/><path fill="#ffe49c" d="M7 39L52 14Q68 22 72 36Z"/><path fill="#f3bf58" d="M7 39L72 36V56L7 65Z"/><g fill="#b4712b"><circle cx="23" cy="52" r="5"/><circle cx="44" cy="45" r="3"/><circle cx="60" cy="50" r="4"/></g>';
 return trade;
}
function greenTalk(n){
 if(n.job==='Chapel keeper'&&gateBell.stage===3){
  displayMessage('Vera · Chapel keeper','I can hear Cora’s bell again. When the cows come home at seven, that’s my cue to light the evening candles.',5);
  return;
 }
 let extra;
 if(n.job==='Cowherd'){
  if(!gateBell.stage)extra={label:'Why is the byre gate silent?',action:()=>gateBell.progress(1)};
  else extra={label:'Ask about the bell',action:()=>displayMessage('Cora · Cowherd',[
   '', 'Dain’s forge is southeast of the well. Follow the hammering.',
   'Head west from Flour House. Just past the byre you’ll see the bell over the cattle gate.',
   'I heard it clear across the green. Come by at seven and you’ll see who comes running first.'
  ][gateBell.stage],5)};
 }
 if(n.job==='Smith'&&gateBell.stage===1)extra={label:'Collect Cora’s clapper',action:()=>gateBell.progress(2)};
 if(canTrade(n))openShop(n,extra);
 else if(extra)extra.action();
 else displayMessage(n.name+' · '+n.job,n.line,5);
}

const greenHerd=[];
const greenDrive={blocked:false,gate:[-45.1,9.74],pasture:[-52.44,7.18]};
let greenAnvil;
function greenSounds(audio,p,place,t){
 // Only play the hoof that just planted. Old strides and distant changes
 // of position must never queue a burst of impacts on returning.
 for(const cow of greenHerd){
  if(!(time-cow.contact<.22)||cow.contact>time)continue;
  cow.contact=-Infinity;
  const v=audio.voice('actors',cow.position,15,.091,.38,'Byre · cloven hoof');
  if(!v)continue;
  v.noise(0,440,.062,.28);v.tone(.017,127,81,.104,.35,'triangle');
  v.sample(wetness.value>.34?'mud':'dirt',.028,.45,cow.scale.x);
 }
 if(greenAnvil?.pending){
  const a=greenAnvil;
  a.pending=false;
  if(abs(time-a.when)<.25){
   const v=audio.voice('actors',a.source,47,.16,1.63,'Clapper Forge · anvil');
   if(v){
    const pitch=1+.016*sin(3.43*a.blows);
    v.noise(0,2130,.057,.69);
    for(const [f,d,w] of [[462,.18,.38],[977,.78,.31],[1934,1.25,.14],[3061,.29,.12]])
     v.tone(0,f*pitch,f*pitch*.99,d,w);
   }
  }
 }
 if(!gateBell.pending)return;
 gateBell.pending=false;
 if(gateBell.stage!==3||abs(time-gateBell.strike)>.8)return;
 const voice=audio.voice('chimes',gateBell.source,73,.09,3.8,'Byre bell');
 if(!voice)return;
 for(const [at,loud] of [[0,1],[.48,.61],[1.04,.31]]){
  voice.noise(at,1840,.043,.19*loud);
  for(const [f,v,d] of [[394,1,2.4],[802,.62,1.74],[947,.53,1.19],[1640,.21,.9],[2093,.13,.61]])
   voice.tone(at,f,f,d,v*loud);
 }
}

// The yard west of the byre, clear of the street and doorstep.
function byreYard(){
 const x=-47.5,z=11,base=elevation(x,z),g=group(world,x,base,z);
 const timber=weatheredMaterial('timber',0xc7a183),pale=weatheredMaterial('timber',0xf3dbba);
 const bronze=metal(0xd89641),band=metal(0xf0c675),strap=metal(0x4c3f37);
 const ground=(u,v)=>elevation(x+u,z+v)-base;
 const fence=group(g);
 function rail(a,b,count){
  const [u,v]=a,dx=b[0]-u,dz=b[1]-v;
  const panel=group(fence,u,0,v,atan2(-dz,dx));
  const length=hypot(dx,dz);
  solid(panel,length/2,0,length,.18,1.18);
  for(let i=0;i<=count;i++){
   const h=ground(u+i*dx/count,v+i*dz/count),k=length*i/count;
   if(i<count||!v){
    box(panel,timber,k,h+.49,0,.172,1.52,.172);
    box(panel,pale,k,h+1.23,0,.194,.074,.194);
   }
   if(i===count)break;
   const next=ground(u+(i+1)*dx/count,v+(i+1)*dz/count);
   for(const y of [.44,.97]){
    beam(panel,pale,[k,h+y,0],[k+length/count,next+y,0],.125,.089,4);
    ball(panel,strap,k,h+y,-.087,.027,.027,.017,rough);
   }
  }
 }
 rail([-1.65,0],[-6.25,0],2);rail([-6.25,0],[-6.25,10],4);
 rail([-6.25,10],[4.58,10],5);rail([4.58,10],[4.58,0],4);rail([4.58,0],[1.65,0],2);
 const h=ground(1.65,0);
 box(fence,timber,1.65,h+1,0,.24,2.73,.24);
 box(fence,pale,1.56,h+2.25,0,1.27,.14,.21);
 beam(fence,pale,[1.65,h+1.73,0],[2.12,h+2.25,0],.115,.115,4);
 for(const y of [1.32,2.08])box(fence,strap,1.65,h+y,0,.264,.098,.264);
 pack(fence);
 const leaf=group(g,-1.65,ground(-1.65,0),0);
 for(const y of [.31,.65,1])box(leaf,pale,1.62,y,0,3.12,.148,.086);
 for(const u of [.22,1.6,3])box(leaf,timber,u,.67,.061,.116,1.04,.098);
 beam(leaf,timber,[.25,.25,-.083],[3,1.06,-.083],.121,.086,4);
 for(const y of [.31,1])box(leaf,strap,.31,y,-.062,.74,.082,.046);
 pack(leaf);
 // The founder’s sun and ripples are cast into both sides of the bell.
 const bell=group(g,1.11,h+2.18,0);
 hoop(bell,strap,0,-.071,0,.07,.022);
 const shell=group(bell,0,-.14,0);
 form(shell,bronze,[[-.51,.299,.299],[-.46,.313,.313],[-.38,.254,.254],[-.21,.204,.204],[-.085,.185,.185],[-.022,.135,.135],[0,.044,.044]],24);
 rod(shell,strap,0,-.513,0,.271,.012,.271,24);
 for(const [y,r] of [[-.457,.315],[-.394,.269],[-.112,.195]])rod(shell,band,0,y,0,r,.028,r,24);
 for(const side of [-1,1]){
  const stamp=group(shell,0,-.258,.219*side,side<0?PI:0);
  stamp.rotateX(-.263);
  rod(stamp,band,0,.056,-.004,.052,.025,.052,16).rotation.x=PI/2;
  for(let j=0;j<3;j++){
   const y=-.015-.035*j;
   cable(stamp,band,[[-.115,y,-.021],[-.051,y+.017,0],[.051,y-.017,0],[.115,y,-.021]],.009);
  }
 }
 pack(bell);
 const clapper=greenClapper(bell,0,-.506,0);
 gateBell.clapper=clapper;
 gateBell.source=bell.getWorldPosition(V());
 const action=interact(g,1.11,0,2.06,()=>['Examine the silent bell','Examine the empty hook','Fit the new clapper','Ring the byre bell'][gateBell.stage],()=>gateBell.use());
 action.available=p=>abs(p.y-base)<1.9;
 const cattle=[
  [-4.25,5.75,-11.6,-7.2,0x51362b],[-1.4,6.6,-7.1,-5.7,0xa05931],
  [1.1,5.95,-3.3,-7.1,0x3e302b],[3.01,7.36,1.59,-3.74,0x954a27]
 ].map((row,i)=>byreCow(x,z,row,i));
 let previous;
 function animate(t,dt){
  const hour=climate.hour;
  // The drive is a single file. Store only time lost to an obstruction.
  // On Continue one offset reconstructs all four positions and the gate.
  const leaving=hour<12,clock=(hour-(leaving?6:19))*settings.clock.secondsPerHour;
  const near=worldTools.viewpoint.distanceTo(g.position)<112;
  g.visible=near;
  const key='byre.hold',player=hero.body.position;
  const delay=(questCounts.get(key)||0)*.000001;
  let elapsed=clock-delay;
  const moving=elapsed>=0&&elapsed<36;
  const occupied=abs(player.x-x)<.96&&abs(player.z-z)<2.33&&abs(player.y-base)<2.6;
  // The intent switches back as soon as the threat clears. Wait for
  // Cora's feet as well, even after reloading a delayed crossing.
  const herder=greenDrive.herder;
  const waiting=herder&&(herder.task==='shelter'||(herder.task==='Tending the gate'&&!atPlan(herder)));
  const blocked=moving&&near&&(occupied||waiting);
  if(blocked){
   // After loading, the previous rendered frame may be from another
   // save. Use the actual clock increment to keep the first step still.
   const advance=climate.fixedHour==='auto'?dt:0;
   elapsed=max(0,elapsed-advance);
   questCounts.set(key,round((clock-elapsed)*1000000));
   if(occupied&&!previous?.blocked&&toastEnd<=time)
    displayMessage('Cattle at the gate','Step clear beside the bell post to let the herd through.',4.5);
  }else if(!moving&&delay)questCounts.delete(key);
  greenDrive.blocked=blocked;
  greenDrive.moving=moving;
  const passing=p=>abs(p.x-x)<2.13&&abs(p.z-z)<2.66;
  const open=moving||passing(hero.body.position)||npcs.some(n=>n.role&&passing(n.body.position));
  if(previous&&clock>=previous.clock&&clock-previous.clock<.6&&dt>0&&
     gateBell.stage===3&&time-(gateBell.strike??-Infinity)>.65&&
     (moving&&!previous.moving||open&&!previous.open))gateBell.ring();
  previous={open,moving,blocked,clock};
  leaf.rotation.y=mix(leaf.rotation.y,open?-1.59:0,dt?1-exp(-dt*5):1);
  clapper.visible=gateBell.stage===3;
  const age=t-gateBell.strike;
  bell.rotation.z=clapper.visible&&age>=0&&age<4?(reducedMotion.matches?.085:.41)*sin(age*6.4)*exp(-age*1.04):0;
  clapper.rotation.z=-1.42*bell.rotation.z;
  for(const step of cattle)step(t,elapsed,leaving,near,blocked);
 }
 animations.push(animate);animate(time,0);
}

// Distinct coats, split hooves and a jointed neck. The herd files through
// one opening in both directions. Each cow has her own resting place.
function byreCow(x,z,[u,v,a,b,coat],i){
 const cow=group(world),torso=group(cow),cream=0xf5e7cc,legs=[];
 cow.name=['Pip','Marigold','Rook','Apple'][i];
 cow.scale.setScalar([.87,.82,.92,.89][i]);greenHerd.push(cow);
 const dark=0x382820;
 ball(torso,cream,0,1.08,0,.446,.483,1.04);
 ball(torso,coat,0,1.12,-.606,.452,.49,.543);
 ball(torso,i%2?coat:cream,0,1.174,.566,.419,.443,.462);
 ball(torso,0xeca08b,0,.68,-.52,.265,.182,.284);
 const neck=group(cow,0,1.19,.695);
 ball(neck,coat,0,.035,.275,.293,.311,.517);
 ball(neck,coat,0,.111,.793,.272,.349,.353);
 ball(neck,cream,0,.108,1.022,.114,.28,.126);
 ball(neck,0xd99076,0,-.116,1.102,.241,.15,.166);
 for(const side of [-1,1]){
  ball(torso,coat,side*.341,1.164,.238*sin(i+side),.116,.316,.291);
  for(const end of [-1,1]){
   const leg=group(cow,side*.25,.985,end*.655);
   const k=end*.049;
   beam(leg,coat,[0,.107,0],[0,-.429,-k],.171,.093,9);
   beam(leg,cream,[0,-.414,-k],[0,-.9,.012],.091,.066,9);
   for(const toe of [-1,1])ball(leg,dark,toe*.046,-.926,.042,.062,.074,.128,rough);
   packFur(leg);legs.push([leg,(side+1)*PI/2+(end+1)*PI/4]);
  }
  ball(neck,coat,side*.315,.302,.738,.199,.085,.113).rotation.z=side*.31;
  beam(neck,ivory,[side*.135,.36,.759],[side*.314,.49,.681],.069,.037);
  beam(neck,ivory,[side*.314,.49,.681],[side*.357,.603,.656],.037,.005);
  ball(neck,dark,side*.211,.161,1.008,.049);
  ball(neck,ivory,side*.221,.181,1.04,.012);
  ball(neck,dark,side*.097,-.082,1.247,.037,.023,.022);
 }
 const tail=group(cow,0,1.45,-1.035);
 rod(tail,coat,0,-.383,0,.022,.768,.041);ball(tail,dark,0,-.809,0,.065,.186,.06);
 packFur(torso);packFur(neck);packFur(tail);shadow(cow,0,0,2.1,3.54,.69);
 const curve=new T.CatmullRomCurve3([V(u,0,v),V(.18*u,0,2.68),V(0,0,.35),V(.12*a,0,-2.14),V(a,0,b)]);
 const length=curve.getLength(),mid=curve.getLengths()[curve.arcLengthDivisions/2],speed=.79;
 const q=V(),heading=V();
 let previous;
 return (t,elapsed,leaving,near,blocked)=>{
  const crossing=15+5*i;
  const distance=clamp(mid+(elapsed-crossing)*speed*(leaving?1:-1),0,length);
  cow.visible=near;
  if(!near&&previous===distance)return;
  const stride=distance-previous;
  previous=distance;
  const fraction=distance/length;
  curve.getPointAt(fraction,q);
  cow.position.set(x+q.x,elevation(x+q.x,z+q.z),z+q.z);
  if(!near)return;
  curve.getTangentAt(fraction,heading);
  const phase=(reducedMotion.matches?0:t)*(.92+i*.071)+i*1.7,pace=smooth(0,.66,min(distance,length-distance));
  const direction=atan2(heading.x,heading.z)+(leaving?0:PI);
  const rest=distance<mid?2.75+i*.25:1.28+2*i;
  cow.rotation.y=direction+(1-pace)*atan2(sin(rest-direction),cos(rest-direction));
  neck.rotation.x=.14+(1-pace)*(.61+.54*sin(phase*.66))-(blocked?.11*pace:0);
  neck.rotation.y=.11*sin(phase*.94);tail.rotation.z=.29*sin(phase*2.08);
  const step=distance*4.68;
  if(abs(stride)<.3&&floor(step/PI)!==floor((distance-stride)*4.68/PI))cow.contact=time;
  for(const [leg,delay] of legs){
   leg.rotation.x=blocked?0:.24*pace*sin(step+delay);
   leg.position.y=.985+(blocked?0:.049*pace*max(0,cos(step+delay)));
  }
 };
}

function populateGreenhollow(){
 byreYard();
 const green=towns.find(s=>s.id==='V01'),chapel=greenRooms.get('Wayside Chapel').p;
 // Offset half-metre cells so the diagonal chapel aisle stays clear of the pews.
 const area={x:green.x+.1,z:green.z+.2,r:63,here:(x,z)=>[x,z],
  // Keep the tight turn past the projecting chapel corner clear.
  obstacles:[walkingBox(plotPoint(chapel,chapel.w/2,chapel.d/2),.17)],
  walkHeight:(x,z)=>greenFloor(x,z)??elevation(x,z),
  barrier:b=>b.minFeet==null||b.minFeet<elevation(b.x,b.z)+1.4};
 const inn=greenRooms.get('The Gilded Sheaf'),staff=[];
 const at=(room,x,z)=>{
  const p=room.at(x,z);return [p.x,p.z];
 };
 const square=(x,z)=>[green.x+x,green.z+z];
 function supperPlace(n,index){
  const [x,z,a]=supperPlaces[index];
  n.supper=at(inn,x,z);n.supperFacing=inn.p.angle+a;
  greenUtensil(n);
 }
 // Each local has a favourite seat. The times include the walk there.
 // Keep meal service, Kit's trading hours and the evening sittings clear.
 const breaks={
  Mag:['green.bench.market',[9.95,10.43],[14.95,15.44]],
  Finn:['green.bench.inn',[11.36,11.93],[16.75,17.26]],
  Gerrit:['green.bench.mill',[10.58,11.06],[15.58,16.04]],
  Kit:['green.bench.orchard',[8,8.64],[17,17.68]],
  Edda:['green.bench.lane',[11.55,12.19],[14.48,15.12]],
  Vera:['green.pollard',[8.53,9.09],[13.18,13.86]]
 };
 function local(name,house,job,role,tint,line,errand,meal){
  const room=greenRooms.get(house),{work,p}=room;
  const lodging=greenRooms.get(greenAddresses[name])||room;
  const sleep=lodging.bedsByName?.get(name)||lodging.sleep;
  const base=at(room,work.x,work.z),face=p.angle+work.face;
  const n=countryResident(area,name,job,role,base,[errand],face,line,tint,'green.'+name.toLowerCase());
  n.house=house;n.address=lodging.p.name;n.slot=staff.length;
  // The two longest late-sitting routes cross the whole village.
  const brisk=name==='Cora'||name==='Tal';
  n.walkSpeed=n.speed=brisk?1.528:1.28+(n.slot%3)*.06;
  n.bed=at(lodging,...sleep.walk);n.mattress=true;n.bearing=lodging.p.angle+sleep.face;
  const home=lodging.evening;
  const evening=lodging.leisure?.get(name)||(home&&{
   seat:[home.x,home.z],face:lodging.p.angle+home.face,task:home.task,gesture:false
  });
  if(evening)n.hearth=at(lodging,...evening.seat);
  if(name==='Bess')n.prep=at(inn,...inn.kitchen);
  if(meal)supperPlace(n,meal[1]);
  const [bench,...hours]=breaks[name]||[];
  const cowherd=job==='Cowherd',host=job==='Innkeeper';
  residentRoutine(n,{
   centre:green,alertRadius:13,returnRadius:65,wake:cowherd?5.5:6,bedtime:22,
   meal:meal&&{from:meal[0],to:meal[2]??meal[0]+.87,floor:inn.shell.base},
   evening:19.24,leisure:evening?.task,
   // Take the road out of the market to avoid the chapel bottleneck.
   bench:bench&&{id:bench,hours,approach:pos=>name==='Kit'&&pos.x<19&&pos.z<3?['Orchard road',[14,6]]:null},
   duty(h){
    if(host){
     if(h>=17.5&&h<17.93)return ['meal',n.prep];
     if(h>=6.16&&h<7.7||h>=15.8&&h<17.5)return ['Preparing broth',n.prep];
     return [h<8||h>=21.57?'Washing cups':'Setting out cups',base];
    }
    if(cowherd){
     const hour=h<12?6:19,elapsed=(h-hour)*settings.clock.secondsPerHour;
     if(elapsed>=(h<12?-24:-13)&&elapsed<36+.000001*(questCounts.get('byre.hold')||0))
      return ['Tending the gate',greenDrive.gate];
    }
   },
   work(h){
    if(job==='Smith')return [h<19?'Forging hinges':'evening',base];
    if(cowherd){
     if(h>=6&&h<8||h>=16.5&&h<19)return ['Watching the herd',greenDrive.pasture];
     if(h>=10&&h<14)return ['Selling cheese',errand];
    }else{
     if(job==='Fruit seller'&&h>=9&&h<16||job==='Baker'&&h>=10&&h<13)return ['Market stall',errand];
     if(job==='Farmer'&&h>=7&&h<11.5)return ['work',errand];
     if(job!=='Baker'&&job!=='Fruit seller'&&h>=8&&h<18&&h%1>=n.slot*.06&&h%1<n.slot*.06+.32)
      return ['Errand',errand];
    }
    return [job==='Farmer'?'Sorting seeds':'work',base];
   }
  });
  const [,start]=n.schedule(settings.clock.start);
  n.body.position.set(start[0],area.walkHeight(...start),start[1]);
  staff.push({n,room,face,sleep,evening});return n;
 }
 local('Bess','The Gilded Sheaf','Innkeeper','shopkeeper',0x94372a,
  'Your bed’s upstairs, behind the bar. There are spare potions in your chest. Supper starts at seven.',square(-9,-5));
 local('Els','Flour House','Baker','shopkeeper',0xb46632,
  'You can smell the first batch from the green. I take the rest to the striped stall at ten.',greenMarketPost('Els'),[19,1]);
 local('Dain','Clapper Forge','Smith','shopkeeper',0x315569,
  'See the sun above three ripples on Cora’s bell? Look on the table outside my forge. You’ll find the same mark in the cracked mould.',square(16,12),[19.1,2]);
 local('Vera','Wayside Chapel','Chapel keeper','civilian',0x824858,
  'I used to set out the evening candles when I heard Cora’s bell. It’s seven when the cows come home. Have you asked her why it’s gone quiet?',square(-1,-5.75),[12.25,2,12.76]);
 local('Gerrit','Barley Mill','Miller','civilian',0x78552f,
  'Tal can count six sacks at a glance and still miss a piece creeping up the board. Come to Two Keys after supper and see for yourself.',square(5,-9),[19,0]);
 local('Tal','Granary','Grain clerk','civilian',0x366865,
  'Gerrit says I lost count. Look at the six marks on the loading boards outside the granary. One for each sack I’m still waiting on.',square(17,-4),[20,1]);
 local('Finn','Threshing Barn','Thresher','civilian',0x9a6f2c,
  'Edda’s got two of my hares on the shelf at Thistle Farm. Turn one over and look for the little lark. That’s how you know it’s mine.',square(-13,-1),[20,2]);
 local('Cora','Byre','Cowherd','shopkeeper',0x387e7f,
  'A good sharp cheese wants time. I turn each wheel by hand twice a week.',greenMarketPost('Cora'),[20,0]).closeHour=18;
 local('Edda','Thistle Farm','Farmer','farmer',0x7d793b,
  'I keep a handful of seed from the tallest stalks, every year. That’s my wheat up by the mill.',square(-18,-28),[20,3]);
 local('Mag','Honeysuckle Farm','Cloth merchant','shopkeeper',0x644d8e,
  'A stout seam lasts longer than a pretty buckle. I can put a pair of deep pockets on that pack.',square(-7.12,-3.6),[19.2,3,19.97]);
 local('Kit','Barley End','Fruit seller','shopkeeper',0x9c4635,
  'I put the windfalls aside for Els. They go soft and sweet in the oven.',greenMarketPost('Kit'),[16.12,1,16.79]);
 const guard=westWatch(area);
 const sanctuary=greenRooms.get('Wayside Chapel'),watchBed=sanctuary.watchBed;
 guard.bed=at(sanctuary,...watchBed.walk);guard.bearing=sanctuary.p.angle+watchBed.face;
 guard.mattress=true;guard.slot=staff.length;
 staff.push({n:guard,room:sanctuary,sleep:watchBed});
 for(const {n,room,sleep} of staff)
  greenQuilt(n,greenRooms.get(n.address)||room,sleep);
 const smith=staff.find(a=>a.n.job==='Smith');
 greenAnvil=greenSmith(smith.n,smith.room);
 greenService(staff.find(a=>a.n.job==='Innkeeper').n,inn);
 greenDrive.herder=staff.find(a=>a.n.job==='Cowherd').n;
 greenCheese(greenDrive.herder);
 // The rigid sleep pose lies on the cot. The resident's walking and
 // collision position is the adjacent aisle, so getting up has a clear path.
 animations.push(t=>{
  for(const {n,room,face,sleep,evening} of staff){
   if(n.spoon)n.spoon.visible=false;
   if(n.rig.distant||!n.body.visible||!atPlan(n))continue;
   if(evening&&n.task===evening.task){atGreenHearth(n,evening,t);continue}
   if(n.sleeping){
    const dx=sleep.x-sleep.walk[0],dz=sleep.z-sleep.walk[1];
    n.rig.base.position.set((dx*cos(sleep.face)-dz*sin(sleep.face))/n.body.scale.x,
     sleep.height/n.body.scale.y+.157+.006*sin(1.7*t),
     (dx*sin(sleep.face)+dz*cos(sleep.face))/n.body.scale.z);
    continue;
   }
   if(n.seated)continue;
   if(n.task==='supper'){
    greenDiner(n,t);
    continue;
   }
   if(n.task==='Tending the gate'){
    const hold=greenDrive.blocked,signal=greenDrive.moving?.5+.5*sin(2.31*t):0;
    n.body.rotation.y=-1.24;
    n.rig.head.rotation.y=hold?.23:.36*sin(.84*t);
    const arm=n.rig.parts[1];
    arm.upper.rotation.x=hold?-1.27:-.24-.81*signal;
    arm.upper.rotation.z=hold?.45:.211+.43*signal;
    arm.lower.rotation.x=hold?-1.65:-.43-.421*signal;
    continue;
   }
   if(n.task==='Market stall'){serveGreenMarket(n,t);continue}
   if(n.task==='Preparing broth'||n.task==='meal')continue;
   if(n.task==='Selling cheese'){n.body.rotation.y=1.46;continue}
   if(n===guard||n.chatEnd>t||hero.body.position.distanceToSquared(n.body.position)<1.9)continue;
   const facing=
    n.task==='Watching the herd'?PI:face;
   n.body.rotation.y=facing;
   if(!(n.role==='civilian'&&n.task==='work'||n.task==='Sorting seeds'))continue;
   const beat=sin(t*2.65+n.slot);
   n.rig.chest.rotation.x=.13+.042*beat;
   n.rig.head.rotation.x=.22+.088*beat;
   for(const arm of n.rig.parts){
    arm.upper.rotation.x=-.72+.2*beat*arm.s;
    arm.lower.rotation.x=-.61+.19*sin(t*3.2);
   }
  }
 });
}

// The carriers lodge upriver. Their stock and route survive a save, but they
// arrive on foot and go beyond the playable road and the actor draw distance
// at closing time. They never reserve a bed, a seat or a house in the village.
const carriers={
 Nell:{job:'Linen seller',id:'linen',dye:0x5d416e,close:17,
  line:'The madder cloth goes to Bess. She likes it for the guest rooms.'},
 Hugh:{job:'Potter',id:'bowl',dye:0x996c3c,close:16.5,
  line:'I brought these wrapped in rushes. Six blue bowls, and never a chip.'}
};
function marketTrade(t){
 t.merchantCatalog.Potter=[{bowl:6},['wood']];
 t.merchantCatalog['Linen seller']=[{linen:6},['reed','bloom']];
 return t;
}
function visitingMerchants(){
 // A shared half-metre street grid spans the market and Barley Road.
 const way={x:77,z:0,r:86,here:(x,z)=>[x,z],barrier:b=>b.minFeet==null||b.minFeet<elevation(b.x,b.z)+1.4};
 for(const [name,{job,line,dye,close}] of Object.entries(carriers)){
  const {degrees}=greenAwnings[name],angle=degrees*PI/180,post=greenMarketPost(name);
  const side=name==='Nell'?1:-1;
  // Keep to the north verge so a waiting coach cannot trap the sellers.
  const bend=[64,10.8+side*.49],cross=[8,-.81+side*.43],away=[157,-16+side*.86];
  const n=countryResident(way,name,job,'shopkeeper',post,[bend],angle,line,dye,'green.'+name.toLowerCase());
  n.slot=npcs.length;n.speed=n.walkSpeed=side===1?1.58:1.52;
  marketSeller(n,{arrival:7.4,opens:8,closes:close,away,bend,cross,post,awayTask:'Away on Barley Road'});
  animations.push(t=>{
   if(n.rig.distant||!n.body.visible||!atPlan(n))return;
   if(n.task==='Market stall')serveGreenMarket(n,t);
   else if(n.task==='Under the awning')n.body.rotation.y=angle;
  });
 }
}

// The cloth rolls and blue bowls use the same counted trays as fruit and
// bread. The ones actually on sale disappear one by one when bought.
function travellingGoods(name,display,portions){
 const {id}=carriers[name],clothier=id==='linen';
 const order=[-1.108,1.108,0].flatMap(x=>[-.225,.225].map(d=>[x+d,0]));
 const blue=0x327497,cream=0xffe6a8;
 if(clothier){
  portions(id,order,b=>{
   rod(b,0x97444a,0,.159,0,.16,.53,.16,12).rotation.x=PI/2;
   for(const s of [-1,1]){
    rod(b,cream,0,.159,.17*s,.165,.029,.165,12).rotation.x=PI/2;
    rod(b,0xb38a5d,0,.159,.268*s,.051,.035,.051,9).rotation.x=PI/2;
   }
  });
  // Long lengths of cloth are pinned over the rail for comparing dyes.
  for(const [i,tone] of [0x476988,0xb05836,0x69764a,0x764068].entries()){
   const swatch=group(display,-1.34+.87*i,1.03,1.08);
   const length=[.82,.64,.78,.71][i];
   const fold=(u,v,d=0)=>[(u-.5)*.698,-length*v+.023*sin(6*u)*v,
    .034*sin(16*u+.47*v)+.078*v+d];
   surface(swatch,cloth(tone),12,4,fold);
   for(const j of [.72,.825])surface(swatch,cloth(cream),12,1,(u,v)=>fold(u,j+v*.049,.006));
   for(const side of [-1,1])box(swatch,0xb8874e,side*.26,-.04,.046,.048,.174,.046);
  }
 }else{
  portions(id,order,b=>{
   form(b,blue,[[0,.106,.106],[.035,.112,.112],[.098,.177,.177],[.166,.2,.2]],12);
   rod(b,cream,0,.166,0,.203,.022,.203,12);
   rod(b,0x3e6e81,0,.178,0,.18,.006,.18,12);
   for(let i=0;i<8;i++){
    const a=TAU*i/8;
    ball(b,cream,.165*sin(a),.089,.165*cos(a),.022,.025,.022,rough);
   }
  });
  // A glazed plate hanging above the end post carries his maker's mark.
  const plate=group(display,-1.47,2.035,1.055);
  for(const s of [-1,1])beam(plate,0xa67636,[.16*s,.58,0],[.12*s,.183,0],.014,.014,5);
  for(const [r,z,c] of [[.301,0,blue],[.27,.033,cream],[.239,.046,blue],[.192,.06,cream]])
   rod(plate,c,0,0,z,r,.034,r,18).rotation.x=PI/2;
  for(let i=0;i<6;i++){
   const a=TAU*i/6;
   ball(plate,blue,.101*sin(a),.101*cos(a),.087,.031,.067,.017).rotation.z=-a;
  }
 }
}

// Anchor unpacked stock beside the supports and leave the queue, rear
// passage and the contrasting pale wheel tracks across the green clear.
function marketLoads(b,vendor){
 const side=vendor==='Els'||vendor==='Nell'?-1:1;
 const {x,z}=b.position,a=b.rotation.y;
 const h=(u,v)=>elevation(x+u*cos(a)+v*sin(a),z-u*sin(a)+v*cos(a))-b.position.y;
 // Two nailed chests step out from the end of the board. The loose pieces
 // go away with the counter stock, leaving closed wood in their place.
 const u=side*1.35,v=1.44;
 const tall=h(u,v),low=h(u+.56*side,v);
 streetKit.crate(b,u,tall,v);
 streetKit.crate(b,u,tall+.453,v);
 streetKit.crate(b,u+.56*side,low,v);
 solid(b,side*1.63,v,1.116,.56,.931,false);
 return display=>{
  const {sack,pot,basket}=streetKit;
  const top=group(display,u,tall+.906,v);
  const step=group(display,u+.56*side,low+.453,v);
  if(vendor==='Els'){
   sack(top,0,0,0);
   basket(step,0,0,0,0xcea54d);
   for(let i=0;i<5;i++){
    const a=group(top,0,.25,0,.82*i);
    beam(a,0xc39c44,[0,.184,0],[.12,.47,.02],.009,.008,4);
    for(let j=0;j<5;j++)ball(a,0xe6b953,.104+.011*j,.418+j*.024,.022*(j%2),.016,.031,.019,rough);
   }
  }else if(vendor==='Kit'){
   basket(top,0,0,0,0xc74724);
   basket(step,0,0,0,0xe9a03c);
   // Three windfalls in the shadow of the corner post.
   for(let i=0;i<3;i++){
    const x=1.32+.21*i,z=1.81+.05*cos(i*4);
    ball(display,i%2?0xa3301b:0xc79531,x,h(x,z)+.068,z,.073,.072,.077,rough);
   }
  }else if(vendor==='Nell'){
   for(let i=0;i<4;i++)box(top,cloth([0x97444a,0xf0d090,0x317568,0x89365a][i]),0,.045+i*.09,0,.414,.09,.392).rotation.y=.11*sin(i*2);
   basket(step,0,0,0,0xebe0c6);
   // A narrow braid of skeins catches the eye on the walk back from the mill.
   for(const [i,tone] of [0xd9a230,0x39716a,0xae4928].entries()){
    const x=1.39+i*.128;
    rod(display,0xc79354,x,2.1,1.15,.011,.885,.011,4);
    for(const s of [-1,1])ball(display,tone,x+.016*s,1.932-i*.076,1.15,.049,.272,.048,rough);
    rod(display,0xefd38c,x,1.921-i*.076,1.15,.069,.066,.059,10);
   }
  }else{
   // Nested vessels still carry the cream slip of the potter's plate.
   const jug=pot(top,0,0,0,0x367a84);
   jug.scale.setScalar(1.47);
   for(const y of [.205,.22])rod(jug,0xffe6a8,0,y,0,.126,.012,.116,9);
   for(const s of [-1,1]){
    beam(jug,0x367a84,[.075*s,.246,0],[.196*s,.223,0],.017,.017,6);
    beam(jug,0x367a84,[.196*s,.223,0],[.12*s,.127,0],.017,.017,6);
   }
   pot(step,0,0,0,0xbe613a).scale.setScalar(1.62);
  }
 };
}

// These outlying households send carriers to collect orders. The orders
// are packed separately from the counted trays available to the player.
function greenVisitors(){
 const area={x:.1,z:.2,r:174,here:(x,z)=>[x,z],
  walkHeight:(x,z)=>greenFloor(x,z)??elevation(x,z),
  barrier:b=>b.minFeet==null||b.minFeet<elevation(b.x,b.z)+1.4};
 // Follow the southern verge around both bends. Cross the carriage road
 // at the foot of Mill Lane, away from the well and the player's arrival.
 const west=[[-94,-29],[-77,-17.5],[-58,-1],[-45,5.9],[-33,7.6],[-20,6.6],[-7,4.4],[2,3.8],[3.6,-1.7]];
 const east=[[108,4.9],[83,13.4],[64,16.9],[43,14.7],[24,10.2],[11,6.1],[6,4.5],[5.3,-1.6]];
 const inn=greenRooms.get('The Gilded Sheaf');
 const inHall=(x,z)=>{const p=inn.at(x,z);return [p.x,p.z]};
 const bar=inHall(4.291,1.793),bed=inHall(-4.99,-2.889);
 // Shoppers keep the centre of each counter and the straight mill walk
 // free. Some browse a second trade or stop by the well before leaving.
 const stops={
  apples:[6.69,-4.18,'Kit'],linen:[4.08,-5.43,'Nell'],
  bread:[3.52,-7.39,'Els'],pottery:[6.29,-7.53,'Hugh'],
  well:[-2.43,-7.33],shade:[13.69,-8.56],flowers:[-4.34,6.53]
 };
 const visits={
  Orrin:['apples','pottery','well'],Wyn:['linen','bread','flowers'],
  Piers:['pottery','apples','shade'],Rose:['bread','linen','well'],
  Alden:['apples','linen','flowers'],Faye:['pottery','apples','shade'],
  Oswin:['bread','pottery','well']
 };
 const orders=[
  // Name, dye, supplier, opening position along the approach, road and purpose.
  ['Ada',0x375979,'Kit',east.length,east,'I take the reddest apples to the cider press down Barley Road.'],
  ['Orrin',0xb87531,'Els',west.length-1,west,'Els puts aside the crusty loaves for our mill hands.'],
  ['Wyn',0x853553,'Hugh',east.length-3,east,'Another bowl broken in the dairy. Hugh knows my order by heart.'],
  ['Piers',0x426553,'Nell',5,west,'Nell’s red linen is for the cuffs on our Sunday shirts.'],
  ['Rose',0x8e492b,'Kit',1,west,'My children can tell a Greenhollow apple by the smell.'],
  ['Alden',0x645383,'Hugh',-1,east,'We send a cart of clay in and carry the glazed bowls home.'],
  ['Faye',0x276274,'Els',-1,east,'I collect the bread for the haymakers. They’ve been out since dawn.',43],
  ['Oswin',0x8c6941,'Nell',-1,west,'Red cloth shows up well on a scarecrow in the barley.',105],
  ['Ivo',0x3e746f,'Nell',-1,west,'I sleep under the drying rail at the Sheaf. The walk home takes all morning.']
 ];
 for(const [j,[name,dye,vendor,start,road,line,delay=0]] of orders.entries()){
  const overnight=name==='Ivo',supplier=npcs.find(n=>n.name===vendor);
  const {x,z,degrees}=greenAwnings[vendor],a=degrees*PI/180;
  const side=vendor==='Nell'||vendor==='Els'?1:-1;
  // Stand at the end opposite the crates. The centre remains free for E.
  const counter=[x+side*1.86*cos(a)+1.68*sin(a),z-side*1.86*sin(a)+1.68*cos(a)];
  const home=road===west?[-156-j*1.9,-47-j*1.8]:[157+j*2,-13-j*.7];
  const origin=start<0?home:road[start]||counter;
  const n=countryResident(area,name,overnight?'Wayfarer':'Market visitor','civilian',origin,[counter],a+PI,line,dye,'green.'+name.toLowerCase());
  n.slot=npcs.length;n.speed=n.walkSpeed=1.38+.06*(j%4);
  const goods={Kit:'apples',Nell:'linen',Hugh:'pottery',Els:'bread'}[vendor];
  const [opens,closes]={Kit:[9,16],Els:[10,13],Nell:[8,17],Hugh:[8,16.5]}[vendor];
  const tour=visits[name];
  const visit=marketVisit(n,{
   supplier,goods,road,home,counter,start,delay,opens,closes,
   tour:tour?.map(key=>stops[key]),dwell:i=>13+(j*7+i*11)%15,returnDelay:33+j*13,
   stay:overnight?{bar,bed,arrival:15.7,lastArrival:3,sleep:21,wake:6,label:'At the Sheaf'}:null
  });
  const {browse,carried,lodging}=visit;
  if(tour)animations.push(t=>{
   if(n.task!==browse||!n.body.visible||!atPlan(n))return;
   const key=tour[n.index],[x,z,seller]=stops[key];
   const focus=greenAwnings[seller]||{well:{x:-4.2,z:-5.2},shade:{x:6,z:-6},flowers:{x:-5.86,z:7.77}}[key];
   n.body.rotation.y=atan2(focus.x-x,focus.z-z);
   n.rig.head.rotation.set(.13+.09*sin(t*1.68),.34*sin(t*.84+j),0);
  });
  const order=marketExchange(n,visit,side,a,item=>makeOrder(item,vendor));
  if(overnight)visitorBedroll(n,inn,lodging,order,carried);
 }
}

function makeOrder(order,vendor){
 if(vendor==='Kit')streetKit.basket(order,0,.045,0,0xe7391d);
 if(vendor==='Nell'){
  rod(order,cloth(0xb3343d),0,.203,0,.156,.54,.156,12).rotation.z=PI/2;
  for(const s of [-1,1])rod(order,0xffdb94,s*.171,.203,0,.16,.031,.16,12).rotation.z=PI/2;
 }
 if(vendor==='Els'){
  ball(order,0xba6028,0,.177,0,.294,.13,.171,rough);
  for(const x of [-.106,0,.106])ball(order,0xffc268,x,.274,0,.029,.031,.104,rough).rotation.y=.34;
 }
 if(vendor==='Hugh'){
  form(order,0x327497,[[.045,.106,.106],[.08,.112,.112],[.143,.177,.177],[.211,.2,.2]],12);
  rod(order,0xffe6a8,0,.211,0,.203,.022,.203,12);
  rod(order,0x3e6e81,0,.223,0,.18,.006,.18,12);
 }
}

function visitorBedroll(n,inn,lodging,order,carried){
 // Clear of both sittings, under the pegs in the common room. Nothing
 // in the lettings book or upstairs is allocated to passing wayfarers.
 n.bearing=inn.p.angle-PI/2;
 const mat=group(n.body);
 mat.name='Travel bedroll';
 box(mat,cloth(0x795335),0,.055,0,1.146,.104,2.214);
 ball(mat,cloth(0xe4cf96),0,.146,-.8,.423,.129,.247,rough);
 pack(mat,false);mat.visible=false;
 const wool=cloth(0x39716a),flax=cloth(0xf6d88c);
 greenQuilt(n,{g:inn.g},{height:.102,linen:{wool,bands:[[.02,.08,flax],[.747,.775,flax]]}});
 const atFoot=order.clone();
 mat.add(atFoot);atFoot.position.set(-.742,-.044,-.513);atFoot.rotation.y=PI/2;
 const atBar=order.clone();
 inn.g.add(atBar);atBar.position.set(3.857,1.04,.122);
 const arm=n.rig.parts[0],ale=group(arm.lower,0,-.32,.014);
 rod(ale,0x498275,0,.021,-.085,.081,.198,.09,12);
 rod(ale,0xffd791,0,.118,-.085,.094,.017,.093,12);
 rod(ale,0x66371c,0,.13,-.085,.076,.008,.076,12);
 pack(ale,false);ale.visible=false;
 animations.push(t=>{
  mat.visible=!!n.sleeping;
  atFoot.visible=n.sleeping&&carried();
  const served=n.task===lodging&&atPlan(n)&&n.body.visible;
  atBar.visible=served&&carried();
  ale.visible=served&&!n.rig.distant;
  if(!n.body.visible||!atPlan(n))return;
  if(n.sleeping)n.rig.base.position.set(0,.104/n.body.scale.y+.157+.006*sin(1.7*t),0);
  if(served){
   n.body.rotation.y=inn.p.angle+PI;
   const sip=smooth(.74,.97,sin(t*.612));
   const {chest,head}=n.rig;
   chest.rotation.x=.066+.081*sip;head.rotation.x=.098-.182*sip;
   reachWithHand(n,arm,.345-.088*sip,(1.163+.353*sip)*n.body.scale.y,chest.rotation.x);
   arm.upper.rotation.z=.27*sip;
   ale.rotation.x=-chest.rotation.x-arm.upper.rotation.x-arm.lower.rotation.x-.28*sip;
  }
 });
}

// Both roads already have a surface and a grade. Reuse their surveyed
// centrelines without repainting the fields or widening the well green.
function greenCoaches(){
 const road=[{x:-201,z:-97},...roads[0].path.slice(0,-1),...roads[1].path];
 function lane(side){
  return road.map(({x,z},i)=>{
   const a=road[max(i-1,0)],b=road[min(i+1,road.length-1)];
   const dx=b.x-a.x,dz=b.z-a.z;
   const shift=side*1.52*smooth(47,64,abs(x))/hypot(dx,dz);
   return V(x+dz*shift,0,z-dx*shift);
  });
 }
 // Return beyond the 105 m team draw distance, even from the boundary.
 tradeRoute=new T.CatmullRomCurve3([...lane(1),...lane(-1).reverse()],true);
 tradeRoute.arcLengthDivisions=3200;
 const length=tradeRoute.getLength();
 const saved=seed;
 try{tradeTraffic()}finally{seed=saved}
 for(const [i,w] of wagons.entries()){
  const n=w.driver;
  n.saveId='green.'+n.name.toLowerCase();
  // Edwin comes in from Barley Road. Merrin follows from the west.
  w.distance=i?56:length*.75-42;
  drive(w,0);
  // Cap the shared driver's acceleration before it moves the axle. Engine
  // braking for people, mounted riders, parked teams and boarding still wins.
  let speed=w.speed,limit=Infinity;
  Object.defineProperty(w,'speed',{get:()=>speed,set:v=>speed=min(v,limit)});
  animations.push((t,dt)=>{
   if(!dt)return;
   const x=w.cart.position.x,r=abs(x),outbound=x*w.bounds.s>0;
   limit=Infinity;
   // One track through the village. Wait on the wide approach until
   // opposing traffic clears. Both teams finish the current trip at dusk.
   if(!outbound&&r>=69&&r<82&&wagons.some((o,j)=>{
    const other=abs(o.cart.position.x);
    return other<r||other===r&&j<i;
   }))
    limit=max(0,(r-70)*1.3);
   if(!outbound&&r>188&&(climate.hour<6||climate.hour>=20))limit=0;
   // The inn call is a single saved appointment on each westbound run.
   if(w.bounds.s<0&&abs(x+11)<4){
    if(!n.handover&&x<=-10.9)n.handover=t+5.5;
    if(!n.handover)limit=min(limit,max(.3,(x+11)*1.45));
    else if(t<n.handover)limit=0;
   }else n.handover=0;
   // Through passengers use the normal animated step down on the verge.
   // Keep looking for a clear tread and never carry a rider out of bounds.
   if(outbound&&r>=62&&aboard===w&&!boarding){
    if(planTransfer(null,w,true)){
     startTransfer(null,w,true);
     if(boarding)displayMessage(n.name,'Last stop before the fields.',3);
    }
    if(r>=74)limit=0;
   }
  });
 }
}

// The two village districts share a single day, with the well at the centre
// of the playable square. Keep the world and save identity independent.
const noop=()=>{};
const labels=new Map([['Greenhollow','v01'],['Mill stile','p01'],['Barley fields','fields']]);
const places={
 sites:[{...village,type:'village',saveId:'v01',r:65,build:noop}],
 landmarks:[],upperWalls:p=>undercrofts.find(p)?.walls,
 shelterAt:p=>undercrofts.find(p)?.cover||greenShelter(p)||(underHitch(p.x,p.z)?sheafYard:undefined),
 coveredRoad:p=>underHitch(p.x,p.z),
 settlementName:p=>hypot(p.x,p.z)<=65?'Greenhollow':undefined
};
function areaName(p){
 const room=places.shelterAt(p);
 if(room)return room.name;
 if(hypot(p.x+54,p.z+11)<6)return 'West Watch';
 if(abs(p.z-29)<2.8&&p.x<32)return 'Back Lane';
 if(hypot(p.x+52,p.z+35)<8)return 'Mill stile';
 if(hypot(p.x-5,p.z+7)<7.2)return 'Market Green';
 if(hypot(p.x,p.z)<9)return 'Greenhollow';
 let nearest=12,label=hypot(p.x,p.z)>57?'Barley fields':'Greenhollow';
 for(const lot of nearPlots(p.x,p.z)){
  const d=plotDistance(lot,p.x,p.z);
  if(d<nearest){nearest=d;label=lot.ward}
 }
 return label;
}
function buildLandscape(){
 terrain();trees();
 const saved=seed;
 try{paveStreets(world);buildDistricts()}finally{seed=saved}
}
function populate(){
 const {x,z,facing}=playerStart;
 hero=character(0,x,z,facing);pitch=.11;zoom=3.82;
 horse(new T.Group(),0,0x964722,0x362620,0xffedcd,0);
 horses[0].callOnly=true;
 greenHome();
 for(const [name,r] of greenRooms)labels.set(name,r.p.id.toLowerCase());
 hitchYard();
 populateGreenhollow();
 visitingMerchants();
 villageCat();
 greenVisitors();
 greenCoaches();
 const saved=seed;
 try{undercrofts.build();habitation.build()}finally{seed=saved}
}
function openingShots(){
 const curve=path=>new T.CatmullRomCurve3(path.map(([x,h,z])=>V(x,elevation(x,z)+h,z)));
 return [
  {name:'Barley Mill',seconds:3.6,fov:57,clearance:2,
   path:curve([[-52,3.8,-35],[-44,5.4,-35],[-34,7.4,-35]]),
   look:curve([[27,5,-33],[27,6,-33],[27,7,-33]])},
  {name:'Greenhollow',seconds:3.2,fov:56,clearance:2,
   path:curve([[5.1,4.4,-10.5],[4.3,2.6,-4.7],[1.9,1.9,-.45],[-.7,1.6,1.4]]),
   look:curve([[-2,1.2,2.85],[-2,1.2,2.85],[-2,1.47,2.85]])}
 ];
}
const renderVillage=daylightPass({saturation:.95,exposure:1.13});
installWorld({
 boundaryLabel:'Edge of Greenhollow',sideDiscovery:()=>true,
 terrain:terrainPlan,places,buildLandscape,populate,buildRoutes:noop,dailyWorld:noop,
 encounters:noop,placeFinds:noop,buildLandmarks:noop,
 persistence:{actor:n=>n.saveId,building:(s,name)=>labels.get(name),places:()=>labels},
 trade:marketTrade(greenTrade()),inns:new Set([residence.name]),beards:new Map([['Dain',2],['Gerrit',1]]),removableHats:new Set(['Edda']),
 drivers:['Edwin','Merrin'],carriageLine:'The mill road takes us through the green.',tradeRoad:()=>[],nearTradeRoad:()=>false,
 story:{quests:[gateBell.quest],journalOffers:true,journalEntries:[gateBell.entry],horseNames:['Rowan'],horseIds:['rowan']},
 objective:()=>gateBell.goal(),onChest:noop,meal:greenMeal,districtFor:noop,faceMeal:noop,talk:greenTalk,
 groundHeight:p=>undercrofts.floor(p)??greenFloor(p.x,p.z,p.y)??elevation(p.x,p.z),
 cameraLimit(p,ray,target,want){
  return undercrofts.find(p)?undercrofts.camera(ray,target,want):greenCamera(p,ray,target,want);
 },
 mapCoordinates:p=>({x:p.x,z:p.z,y:undercrofts.altitude(p)}),
 acoustics(p,place){
  if(undercrofts.find(p)){Object.assign(place,{zone:'cave',reverb:.76,surface:'stone'});return}
  if(place.site)place.herd=greenHerd;
  if(place.cover){
   place.surface=place.cover.paving?'stone':'wood';
   if(place.cover.kind==='temple'){place.zone='church';place.reverb=.71}
  }
 },
 ambient(audio,p,place,t){
  const cellar=undercrofts.find(p);
  if(cellar)audio.loop('vault-water','water',{x:cellar.x,y:cellar.cover.base,z:cellar.z-1.47},16,.021,'bandpass',980,.68,'Water in the vault');
  else greenSounds(audio,p,place,t);
 },
 prepareView(camera){streamDistricts(camera);undercrofts.view(camera)},
 drawScene(renderer,scene,camera){
  if(undercrofts.find(camera.position))sun.shadow.autoUpdate=false;
  renderVillage(renderer,scene,camera);
 },
 areaName,drawChart,openingShots,destinations
});

if(!content)throw Error("World did not register");
bind();
}