// 하늘 공사장 렌더러: 스캔/베이크 재질, 실사 하늘, 높이 안개, SSAO·블룸·빛줄기·필름 톤
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
const {sin,cos,abs,min,max,floor,PI,hypot,exp,random,sqrt}=Math;
const clamp=(v,a,b)=>min(b,max(a,v)),mix=(a,b,t)=>a+(b-a)*t;
const SUN=new T.Vector3(.7076,.3049,.6374).normalize(),sunS=`vec3(${SUN.toArray().map(v=>v.toFixed(5))})`;

/* 높이 안개 + 태양 쪽 산란을 모든 재질에 적용 */
const C=T.ShaderChunk;
const FOG=`vec3 airlight(vec3 fc,vec3 wd){float g=max(dot(wd,${sunS}),0.);return fc*(1.+vec3(1.5,.95,.5)*pow(g,5.)+vec3(3.,1.9,.9)*pow(g,40.));}
float fogAmt(float D,float C0,float cy,float wy,float d){float k=.02,t=k*wy*d,I=abs(t)<1e-3?1.:(1.-exp(-t))/t;return 1.-exp(-(D*exp(-k*cy)*I+C0)*d);}`;
C.fog_pars_vertex='#ifdef USE_FOG\nvarying vec3 vFP;\n#endif';
C.fog_vertex='#ifdef USE_FOG\nvFP=mvPosition.xyz;\n#endif';
C.fog_pars_fragment='#ifdef USE_FOG\nuniform vec3 fogColor;uniform float fogNear,fogFar;varying vec3 vFP;\n'+FOG+'\n#endif';
C.fog_fragment=`#ifdef USE_FOG
{float fd=length(vFP);vec3 wd=(vec4(vFP/fd,0.)*viewMatrix).xyz;gl_FragColor.rgb=mix(gl_FragColor.rgb,airlight(fogColor,wd),fogAmt(fogNear,fogFar,cameraPosition.y,wd.y,fd));}
#endif`;

/* 눈: SNOW0 높이부터 쌓이기 시작해 SNOW1에서 가득. 위를 보는 면에만 쌓인다 */
export const SNOW0=33,SNOW1=52;
C.normal_fragment_maps+=`
#if defined(USE_FOG) && !defined(USE_COLOR)
{float wy=cameraPosition.y+(vec4(vFP,0.)*viewMatrix).y,hs=smoothstep(${SNOW0}.,${SNOW1}.,wy);
 if(hs>0.){float up=(vec4(nonPerturbedNormal,0.)*viewMatrix).y,nz=.5;
 #ifdef USE_MAP
  nz=dot(texture2D(map,vMapUv*.31+.17).rgb,vec3(.33));nz=clamp(nz*2.2,0.,1.)*.55+.45*(sin(vMapUv.x*5.1+sin(vMapUv.y*3.7))*.5+.5);
 #endif
  float k=smoothstep(.45,.85,up)*smoothstep(1.02-hs*1.02,1.30-hs*1.02,1.-nz*.72+.06);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.90,.96),k*.94);roughnessFactor=mix(roughnessFactor,.72,k);metalnessFactor*=1.-k;normal=normalize(mix(normal,nonPerturbedNormal,k*.65));}}
#endif
`;

export async function create(S,cv,onP){
const {WIND,G,P,cam,live,ballPos,rng,calm}=S;
const ren=new T.WebGLRenderer({canvas:cv,antialias:false,powerPreference:'high-performance',stencil:false,depth:false});
ren.toneMapping=T.NoToneMapping;ren.shadowMap.enabled=true;ren.shadowMap.type=T.PCFSoftShadowMap;ren.info.autoReset=false;
const sc=new T.Scene(),cm=new T.PerspectiveCamera(60,1,.12,1100);

/* ---- 소재 불러오기 ---- */
const names=['concrete','red','yellow','hazard','cont','steel','wood','fac1','fac2','ground'],tl=new T.TextureLoader(),tx={};
let done=0;const total=names.length*3+3,tick=()=>onP(++done/total),aniso=min(8,ren.capabilities.getMaxAnisotropy());
const load=(f,srgb)=>tl.loadAsync('./'+f).then(t=>{t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=aniso;if(srgb)t.colorSpace=T.SRGBColorSpace;tick();return t});
const jobs=[];for(const n of names)for(const k of 'cnr')jobs.push(load(`${n}_${k}.jpg`,k==='c').then(t=>tx[n+k]=t));
let sky,cloudT,hero;jobs.push(load('sky.jpg').then(t=>{t.wrapT=T.ClampToEdgeWrapping;t.generateMipmaps=false;t.minFilter=T.LinearFilter;sky=t}),load('cloud.png').then(t=>cloudT=t),fetch('./kid.json').then(r=>r.json()).then(j=>{hero=j;tick()}));
await Promise.all(jobs);

const M={};
function std(n,o={},macro=0){const m=new T.MeshStandardMaterial(Object.assign({map:tx[n+'c'],normalMap:tx[n+'n'],roughnessMap:tx[n+'r'],metalnessMap:tx[n+'r'],aoMap:tx[n+'r'],roughness:1,metalness:1},o));
  if(macro)m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
   {float l=dot(texture2D(map,vMapUv*.137+.31).rgb,vec3(.33));diffuseColor.rgb*=mix(.62,1.22,smoothstep(${(macro*.45).toFixed(3)},${(macro*1.6).toFixed(3)},l));}`)};return M[n]=m}
std('concrete',{color:new T.Color(1.5,1.47,1.42)},.24);std('red',{color:new T.Color(1.35,1.2,1.15)},.07);std('yellow');std('hazard');std('cont');std('steel');std('wood',{color:new T.Color(1.3,1.25,1.2)},.2);std('fac1',{envMapIntensity:1.3,color:new T.Color(1.35,1.32,1.28)});std('fac2',{envMapIntensity:1.5});std('ground',{normalScale:new T.Vector2(.65,.65)},.13);
const plain=(c,r,m=0,o={})=>new T.MeshStandardMaterial(Object.assign({color:c,roughness:r,metalness:m},o));
const galv=plain(0x8d9498,.42,.9),cable=plain(0x1c1e20,.5,.7),dark=plain(0x15171a,.95),gold=plain(0xffb02a,.16,1,{emissive:0x5a2c00}),rebar=plain(0x6b4630,.8,.4),orange=plain(0xd2540f,.55);
const lamp=new T.MeshBasicMaterial({color:new T.Color(14,9,4.5),fog:false});
M.galv=galv;M.rebar=rebar;M.orange=orange;

/* ---- 형상 도구 ---- */
function uvw(g,s=.4,ou=0,ov=0){const p=g.attributes.position,n=g.attributes.normal,u=g.attributes.uv||(g.setAttribute('uv',new T.BufferAttribute(new Float32Array(p.count*2),2)),g.attributes.uv);
  for(let i=0;i<p.count;i++){const x=abs(n.getX(i)),y=abs(n.getY(i)),z=abs(n.getZ(i));let a,b;if(y>=x&&y>=z){a=p.getX(i);b=p.getZ(i)}else if(x>z){a=p.getZ(i);b=p.getY(i)}else{a=p.getX(i);b=p.getY(i)}u.setXY(i,a*s+ou,b*s+ov)}return g}
const box=(w,h,d,x=0,y=0,z=0)=>new T.BoxGeometry(w,h,d).translate(x,y,z);
const rb=(w,h,d,r=.025,x=0,y=0,z=0)=>new RoundedBoxGeometry(w,h,d,2,r).translate(x,y,z);
function cyl(r,l,ax,x,y,z,n=10){const g=new T.CylinderGeometry(r,r,l,n);if(ax==='x')g.rotateZ(PI/2);if(ax==='z')g.rotateX(PI/2);return g.translate(x,y,z)}
function pipe(r,a,b,n=7){const d=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]),l=d.length(),g=new T.CylinderGeometry(r,r,l,n,1,true);g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.divideScalar(l)));return g.translate((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2)}
function join(gs){let v=0,n=0;for(const g of gs){v+=g.attributes.position.count;n+=g.index?g.index.count:g.attributes.position.count}
  const p=new Float32Array(v*3),m=new Float32Array(v*3),u=new Float32Array(v*2),ix=new Uint32Array(n);let a=0,b=0;
  for(const g of gs){const c=g.attributes.position.count;p.set(g.attributes.position.array,a*3);m.set(g.attributes.normal.array,a*3);u.set(g.attributes.uv.array,a*2);
    if(g.index)for(const i of g.index.array)ix[b++]=i+a;else for(let i=0;i<c;i++)ix[b++]=i+a;a+=c;g.dispose()}
  const o=new T.BufferGeometry();o.setAttribute('position',new T.BufferAttribute(p,3));o.setAttribute('normal',new T.BufferAttribute(m,3));o.setAttribute('uv',new T.BufferAttribute(u,2));o.setIndex(new T.BufferAttribute(ix,1));return o}
const ibeam=(L,w,h,ax,x,y,z)=>{const t=.035,b=(a,c,d,q,r)=>ax==='x'?box(a,c,d,x,y+q,z+r):box(d,c,a,x+r,y+q,z);
  const o=[b(L,t,w,h/2-t/2,0),b(L,t,w,-h/2+t/2,0),b(L,h-2*t,t*.8,0,0)];
  for(const e of[-1,1]){const k=e*(L/2-.12);o.push(ax==='x'?box(.025,h-2*t,w*.92,x+k,y,z):box(w*.92,h-2*t,.025,x,y,z+k));
    for(const q of[-1,1])o.push(ax==='x'?cyl(.022,h+.03,'y',x+k-e*.12,y,z+q*w*.32,6):cyl(.022,h+.03,'y',x+q*w*.32,y,z+k-e*.12,6))}return o};
const mesh=(g,m,cast=true)=>{const o=new T.Mesh(g,m);o.castShadow=cast;o.receiveShadow=true;return o};

/* ---- 하늘·태양·환경광 ---- */
const U={time:{value:0},tint:{value:new T.Color()},fogC:{value:new T.Color()},fogD:{value:.01},fogK:{value:.002},sunC:{value:new T.Color()},disc:{value:1}};
const skyM=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,depthTest:false,fog:false,uniforms:{m:{value:sky},tint:U.tint,fogC:U.fogC,fogD:U.fogD,fogK:U.fogK,sunC:U.sunC,disc:U.disc},
 vertexShader:'varying vec3 p;void main(){p=(modelMatrix*vec4(position,0.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec3 p;uniform sampler2D m;uniform vec3 tint,fogC,sunC;uniform float fogD,fogK,disc;${FOG}
 void main(){vec3 v=normalize(p);vec2 uv=vec2(atan(v.z,v.x)/6.2831853+.5,asin(clamp(v.y,-1.,1.))/3.1415927+.5);
  vec3 e=texture2D(m,uv).rgb;e*=e;vec3 c=e/(1.02-min(e,vec3(.97)))*tint;float g=max(dot(v,${sunS}),0.);
  c+=disc*sunC*(smoothstep(.99955,.99985,g)*26.+pow(g,900.)*1.6+pow(g,60.)*.12);
  float f=max(fogAmt(fogD,fogK,cameraPosition.y,max(v.y,0.)*1.6+.004,300.)*exp(-max(v.y,0.)*2.2),exp(-max(v.y,0.)*22.)*.85);gl_FragColor=vec4(mix(c,airlight(fogC,v),f*disc),1.);}`});
const skyO=new T.Mesh(new T.SphereGeometry(500,32,20),skyM);skyO.frustumCulled=false;skyO.renderOrder=-10;sc.add(skyO);
sc.fog=new T.Fog(0,0,0);
const sun=new T.DirectionalLight(0xffffff,4);sun.castShadow=true;sun.shadow.bias=-.0004;sun.shadow.normalBias=.035;sun.shadow.radius=2.2;
Object.assign(sun.shadow.camera,{left:-15,right:15,top:14,bottom:-14,near:1,far:90});sc.add(sun,sun.target);
const hemi=new T.HemisphereLight(0xffffff,0xffffff,1);sc.add(hemi);const work=new T.PointLight(0xffb066,0,13,1.8);sc.add(work);
const pm=new T.PMREMGenerator(ren),envS=new T.Scene();envS.add(new T.Mesh(new T.SphereGeometry(50,32,20),skyM));let envRT=null,envAt=-1;
const PAL=[ // 아침 안개, 구름 위 맑음, 노을, 푸른 저녁
 {t:[1.25,1.22,1.2],s:[1,.80,.58],i:10,D:.0085,K:.0019,f:[.66,.68,.68],e:1.22,w:9},
 {t:[1.35,1.4,1.5],s:[1,.88,.72],i:11,D:.004,K:.0006,f:[.62,.74,.90],e:1.12,w:4},
 {t:[1.75,1.12,.78],s:[1,.58,.28],i:11,D:.005,K:.0009,f:[1.05,.62,.38],e:1.08,w:12},
 {t:[.50,.62,1.05],s:[.66,.74,1],i:3.2,D:.005,K:.0011,f:[.20,.27,.46],e:1.65,w:30}];
const fogW=g=>{if(g<.01)return;const c=U.fogC.value,l=c.r*.3+c.g*.5+c.b*.2,k=min(1,g*.85);c.lerp(new T.Color(l*.44,l*.50,l*.60),k);sc.fog.color.copy(c);sun.intensity*=1-.72*k;U.sunC.value.multiplyScalar(1-.8*k)};
let expo=1;const lerp3=(o,a,b,f)=>o.setRGB(mix(a[0],b[0],f),mix(a[1],b[1],f),mix(a[2],b[2],f));
function mood(y){const k=y/46,i=floor(k),f=clamp((k-i-.5)/.5,0,1),a=PAL[i%4],b=PAL[(i+1)%4];
  lerp3(U.tint.value,a.t,b.t,f);lerp3(U.fogC.value,a.f,b.f,f);lerp3(sun.color,a.s,b.s,f);sun.intensity=mix(a.i,b.i,f);U.sunC.value.copy(sun.color).multiplyScalar(sun.intensity*.24);
  U.fogD.value=mix(a.D,b.D,f);U.fogK.value=mix(a.K,b.K,f);sc.fog.color.copy(U.fogC.value);sc.fog.near=U.fogD.value;sc.fog.far=U.fogK.value;
  expo=mix(a.e,b.e,f);hemi.color.copy(U.fogC.value);hemi.groundColor.copy(U.fogC.value).lerp(sun.color,.45).multiplyScalar(1.5);hemi.intensity=mix(1.35,.95,clamp(y/80,0,1));work.intensity=mix(a.w,b.w,f);
  const e=floor(k*6);if(e!==envAt){envAt=e;U.disc.value=0;const n=pm.fromScene(envS,0,.1,100);U.disc.value=1;if(envRT)envRT.dispose();envRT=n;sc.environment=n.texture}}

/* ---- 지상 현장과 도시 ---- */
const ground=new T.Group();sc.add(ground);
{const g=uvw(new T.CircleGeometry(420,64).rotateX(-PI/2),.16);ground.add(mesh(g,M.ground,false));
 const r=rng(5),A=[],B=[],roof=[];
 for(let i=0;i<230;i++){const a=r()*6.283,d=50+r()*r()*300,w=13+r()*16,q=13+r()*16,h=(14+r()*r()*80)*(d<90?.75:1),rot=floor(r()*4)*.39,x=cos(a)*d,z=sin(a)*d,two=r()<.42;
  const add=(L,w,h,q,y,s)=>{const b=box(w,h,q,0,y+h/2,0);uvw(b,s,floor(r()*8)/8,floor(r()*8)/8);b.rotateY(rot);L.push(b.translate(x,0,z))};
  add(two?B:A,w,h,q,0,two?.045:.055);if(r()<.4)add(two?B:A,w*.66,h*.28,q*.66,h,.05);
  add(roof,w+.5,.8,q+.5,h-.2,.3);for(let j=0;j<3;j++){const b=uvw(box(1.5+r()*3,1.5+r()*2.5,1.5+r()*3,(r()-.5)*w*.6,h+1.5,(r()-.5)*q*.6),.3);b.rotateY(rot);roof.push(b.translate(x,0,z))}}
 ground.add(mesh(join(A),M.fac1,false),mesh(join(B),M.fac2,false),mesh(join(roof),M.concrete,false));
 const L={red:[],wood:[],cont:[],galv:[],concrete:[],rebar:[],hazard:[],yellow:[]};
 const put=(m,x,z,ro,...gs)=>gs.forEach(g=>{uvw(g,m==='cont'?.42:.4,r(),r());g.rotateY(ro);L[m].push(g.translate(x,0,z))});
 for(let i=0;i<44;i++){const a=r()*6.283,d=13+r()*r()*26,x=cos(a)*d,z=sin(a)*d,ro=r()*3,k=i%6;
  if(k===0)for(let j=0;j<6;j++)put('red',x,z,ro,...ibeam(6.5,.24,.3,'x',0,.2+floor(j/3)*.32,(j%3-1)*.34));
  if(k===1)for(let j=0;j<5;j++)put('wood',x,z,ro,box(2.6,.1,1.3,(r()-.5)*.1,.12+j*.17,(r()-.5)*.1),...[-1,0,1].map(e=>box(.1,.07,1.3,e*1.1,.04+j*.17,0)));
  if(k===2&&d>17){put('cont',x,z,ro,box(6,2.55,2.4,0,1.35,0));put('galv',x,z,ro,...[-1,1].flatMap(e=>[-1,1].flatMap(f=>[box(.14,2.7,.14,e*2.96,1.35,f*1.16)])),box(6,.14,.1,0,2.62,1.18),box(6,.14,.1,0,2.62,-1.18))}
  if(k===3)for(let j=0;j<10;j++)put('galv',x,z,ro,cyl(.055,5.5,'x',(r()-.5)*.3,.07+floor(j/5)*.11,(j%5-2)*.115,8));
  if(k===4)for(let j=0;j<16;j++)put('rebar',x,z,ro,cyl(.018,6.5,'x',(r()-.5)*.4,.05+floor(j/6)*.04,(j%6-3)*.05,5));
  if(k===5)put('concrete',x,z,ro,rb(1.9,.85,.55,.06,0,.42,0),rb(1.9,.85,.55,.06,2.1,.42,.05))}
 for(let i=0;i<40;i++){const a=i/40*6.283,x=cos(a)*43,z=sin(a)*43;put('cont',x,z,-a+PI/2,box(6.7,3,.06,0,1.5,0))}
 for(const m in L)ground.add(mesh(join(L[m]),M[m]));
 // 타워크레인
 const g2=[],X=-25,Z=22,H=68;for(const[a,b]of[[-1,-1],[1,-1],[-1,1],[1,1]])g2.push(box(.2,H,.2,X+a*.9,H/2,Z+b*.9));
 for(let y=0;y<H;y+=1.8)for(const q of[-1,1]){const k=(y/1.8)%2?1:-1;g2.push(pipe(.05,[X-.9*k,y,Z+q*.9],[X+.9*k,y+1.8,Z+q*.9],5),pipe(.05,[X+q*.9,y,Z-.9*k],[X+q*.9,y+1.8,Z+.9*k],5),box(1.8,.09,.09,X,y,Z+q*.9),box(.09,.09,1.8,X+q*.9,y,Z))}
 for(const[y,z]of[[0,-.7],[0,.7],[1.5,0]])g2.push(box(60,.16,.16,X+15,H+1+y,Z+z));
 for(let x=-15;x<45;x+=1.5)for(const q of[-1,1])g2.push(pipe(.04,[X+x,H+1,Z+q*.7],[X+x+.75,H+2.5,Z],5),pipe(.04,[X+x+.75,H+2.5,Z],[X+x+1.5,H+1,Z+q*.7],5));
 g2.push(box(.5,8,.5,X,H+5,Z),box(1.7,2.1,1.7,X+1.9,H-.4,Z));g2.forEach(g=>uvw(g,.4));ground.add(mesh(join(g2),M.yellow));
 const cb=[pipe(.04,[X,H+9,Z],[X+32,H+2.5,Z]),pipe(.04,[X,H+9,Z],[X-13,H+2.5,Z]),pipe(.03,[X+17,H+1,Z],[X+17,H-26,Z])];ground.add(mesh(join(cb),cable));
 ground.add(mesh(join([uvw(rb(3.6,2.8,2.2,.05,X-12,H-.6,Z),.3)]),M.concrete),mesh(join(ibeam(6,.3,.4,'z',X+17,H-26.3,Z).map(g=>uvw(g))),M.red))}

/* ---- 구름바다: 밀도 텍스처로 솟아오르는 표면 ---- */
const CLY=60,cloud=(()=>{const RN=110,SN=144,g=new T.BufferGeometry(),p=[],ix=[];for(let i=0;i<=RN;i++){const r=7*Math.pow(1.0425,i)-7;for(let j=0;j<=SN;j++){const a=j/SN*PI*2;p.push(cos(a)*r,0,sin(a)*r)}}
 for(let i=0;i<RN;i++)for(let j=0;j<SN;j++){const a=i*(SN+1)+j,b=a+SN+1;ix.push(a,a+1,b,b,a+1,b+1)}g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);
 const D=`uniform sampler2D d;uniform float t;float den(vec2 p){vec2 q=p*.0021+vec2(t*.0006,t*.0003);float a=texture2D(d,q).r,b=texture2D(d,q*2.3+.4+t*.0004).g;return a*.72+b*.28*(.3+a);}`;
 const m=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{d:{value:cloudT},t:U.time,fogC:U.fogC,sunC:U.sunC,tint:U.tint},
 vertexShader:D+'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;w.y+=(den(w.xz)-.62)*26.*smoothstep(2.,60.,length(position.xz));gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
 fragmentShader:D+`uniform vec3 fogC,sunC,tint;varying vec3 w;${FOG}
 float fine(vec2 p){return den(p)*26.+texture2D(d,p*.0113+t*.0008).g*4.2+texture2D(d,p*.034-t*.0012).g*1.3;}
 void main(){vec3 v=w-cameraPosition;float dd=length(v);v/=dd;float e=1.6+dd*.014,h=fine(w.xz);vec3 n=normalize(vec3(h-fine(w.xz+vec2(e,0.)),e*1.15,h-fine(w.xz+vec2(0.,e))));
  float nl=dot(n,${sunS});float dif=smoothstep(-.75,1.,nl),cav=smoothstep(4.,24.,h);float back=pow(max(dot(v,${sunS}),0.),6.)*(1.-max(n.y,0.))*1.6;
  vec3 c=(fogC*.55+tint*vec3(.10,.15,.23))*mix(.55,1.15,cav)+sunC*(dif*.40*mix(.45,1.,cav)+back*.35);
  c=mix(c,airlight(fogC,v),1.-exp(-dd*.0036));gl_FragColor=vec4(c,1.);}`});
 const o=new T.Mesh(g,m);o.frustumCulled=false;sc.add(o);return o})();

/* ---- 가운데 건물: 골조가 드러난 층 ---- */
const FH=4.5,NM=17,core=new T.Group();sc.add(core);
const inst=(gs,m,cast=true)=>{const o=new T.InstancedMesh(join(gs),m,NM);o.castShadow=cast;o.receiveShadow=true;o.frustumCulled=false;core.add(o);return o};
{const c=[uvw(rb(7.1,.3,7.1,.03,0,.15,0),.36)],st=[],gal=[],org=[],lp=[],wd=[];
 for(const a of[-1,0,1])for(const b of[-1,0,1])if(a||b)c.push(uvw(rb(.52,FH-.3,.52,.02,a*3,.3+(FH-.3)/2,b*3),.36,a*.3,b*.2));
 c.push(uvw(box(3,FH-.3,3,0,FH/2+.15,0),.36,.2,.1),uvw(box(6.5,.45,.3,0,FH-.2,3),.36),uvw(box(6.5,.45,.3,0,FH-.2,-3),.36),uvw(box(.3,.45,6.5,3,FH-.2,0),.36),uvw(box(.3,.45,6.5,-3,FH-.2,0),.36));
 for(let f=0;f<4;f++){const R=(g)=>g.rotateY(f*PI/2);
  for(const x of[-2.2,-1.2,1.1,2.1])gal.push(R(cyl(.035,FH-.3,'y',x,FH/2+.1,2.35,7)),R(box(.16,.015,.16,x,.31,2.35)));
  org.push(R(box(6.9,.05,.05,0,1.35,3.5)),R(box(6.9,.05,.05,0,.85,3.5)),R(box(6.9,.14,.025,0,.38,3.5)));
  for(const x of[-3.5,-1.17,1.17])gal.push(R(cyl(.03,FH,'y',x,FH/2,3.98,7)));for(const x of[-3.5,-1.17,1.17,3.5])gal.push(R(cyl(.03,FH,'y',x,FH/2,4.55,7)),R(cyl(.024,.75,'z',x,2.2,4.25,6)),R(box(.09,.09,.09,x,2.2,4.55)),R(box(.09,.09,.09,x,3.6,4.55)));
  for(const y of[2.2,3.6])gal.push(R(cyl(.026,8.9,'x',0,y,4.55,6)),R(cyl(.026,8.2,'x',0,y,3.98,6)));
  gal.push(R(pipe(.024,[-3.5,0,4.6],[-1.17,FH,4.6],6)),R(pipe(.024,[1.17,FH,4.6],[3.5,0,4.6],6)));
  wd.push(R(uvw(box(7.4,.045,.5,0,2.16,4.27),.4,f*.3)));
  lp.push(R(box(.55,.05,.05,f%2?1.6:-1.6,FH-.5,2.4)));
  if(f%2)st.push(R(uvw(box(1.1,.7,.8,-1.4,.66,2.0),.5)));else wd.push(R(uvw(box(1.4,.5,.7,1.6,.55,1.95),.4)))}
 for(const a of[gal,org])a.forEach(g=>uvw(g));
 inst(c,M.concrete);inst(gal,galv);inst(org,orange);inst(wd,M.wood);inst(st,M.cont);inst(lp,lamp,false);
 const m=new T.Matrix4();core.children.forEach(o=>{for(let i=0;i<NM;i++)o.setMatrixAt(i,m.makeTranslation(0,(i-6)*FH,0))})}
/* 바람에 흔들리는 안전망 */
const netT=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');x.fillStyle='#8c8c8c';x.fillRect(0,0,128,128);for(let i=0;i<128;i+=4){x.fillStyle=i%8?'#d8d8d8':'#fff';x.fillRect(i,0,2,128);x.fillRect(0,i,128,2)}const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;return t})();
const netM=new T.MeshStandardMaterial({color:0x2e6f63,alphaMap:netT,transparent:true,opacity:.82,side:T.DoubleSide,roughness:.9,depthWrite:true});
netM.onBeforeCompile=s=>{s.uniforms.time=U.time;s.vertexShader='uniform float time;\n'+s.vertexShader.replace('#include <begin_vertex>',`vec3 transformed=position;
 {float e=sin(uv.x/7.*3.1416)*sin(uv.y/7.*3.1416);float iy=instanceMatrix[3].y;transformed.z+=e*(.10+.13*sin(time*1.7+position.x*.9+iy)+.05*sin(time*4.3+position.y*2.1+position.x*1.7+iy));}`)};
const nets=(()=>{const g=new T.PlaneGeometry(6.9,FH-.15,14,8);const u=g.attributes.uv;for(let i=0;i<u.count;i++)u.setXY(i,u.getX(i)*7,u.getY(i)*7);const o=new T.InstancedMesh(g,netM,NM*2);o.receiveShadow=true;o.castShadow=false;o.frustumCulled=false;o.renderOrder=3;sc.add(o);return o})();
let coreAt=-99;function placeCore(k){if(k===coreAt)return;coreAt=k;core.position.y=k*FH;const m=new T.Matrix4(),q=new T.Matrix4();for(let i=0;i<NM;i++){const a=k+i-6,r=rng(a*77+13);for(let j=0;j<2;j++){const f=(floor(r()*2)+j*2)%4,on=r()<.5&&a>0;m.makeTranslation(0,on?a*FH+FH/2:-999,0);q.makeRotationY(f*PI/2);m.multiply(q);q.makeTranslation(0,0,3.86);m.multiply(q);nets.setMatrixAt(i*2+j,m)}}nets.instanceMatrix.needsUpdate=true}

/* ---- 발판 ---- */
function sign(n){const c=document.createElement('canvas');c.width=512;c.height=256;const x=c.getContext('2d'),r=rng(n);x.fillStyle='#12384a';x.fillRect(0,0,512,256);x.strokeStyle='#e9ece8';x.lineWidth=9;x.strokeRect(18,18,476,220);x.fillStyle='#e9ece8';x.font='176px "Black Han Sans",sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(n+'층',256,138);
  for(let i=0;i<240;i++){x.fillStyle=`rgba(${r()<.5?'40,30,22':'150,150,140'},${r()*.22})`;x.fillRect(r()*512,r()*256,r()*r()*70,1+r()*3)}const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=aniso;return t}
const nutG=(()=>{const s=new T.Shape();for(let i=0;i<6;i++)s[i?'lineTo':'moveTo'](cos(i*PI/3)*.3,sin(i*PI/3)*.3);const h=new T.Path();h.absarc(0,0,.15,0,6.3,true);s.holes.push(h);return new T.ExtrudeGeometry(s,{depth:.12,bevelSize:.03,bevelThickness:.03,bevelSegments:4,curveSegments:24}).translate(0,0,-.06)})();
const ballG=uvw(new T.SphereGeometry(.52,40,28),.8);
function build(q){const s=q.s,g=new T.Group(),fix=new T.Group(),L=s.L,W=s.W,h=s.h,b={},r=rng(s.y*1000|0),ou=r(),ov=r();q.g=g;q.fix=fix;q.own=[];
  const put=(m,...x)=>(b[m]=b[m]||[]).push(...x.map(e=>uvw(e,m==='wood'?.46:m==='steel'?.62:.4,ou,m==='wood'?0:ov)));
  const bars=(e,n)=>{for(let i=0;i<n;i++)for(const y of[-.08,-h+.08]){const l=.18+r()*.22;put('rebar',cyl(.012,l,'x',e*(L/2+l/2-.02),y,(i/(n-1)-.5)*(W-.3),6))}};
  if(s.k==='slab'){put('concrete',rb(L,h,W,.03,0,-h/2,0));bars(1,7);bars(-1,7)}
  if(s.k==='pad'){put('concrete',rb(L,h,W,.03,0,-h/2,0));for(const e of[-1,1]){(b.hazard=b.hazard||[]).push(uvw(box(.3,.012,W-.08,e*(L/2-.2),.004,0),.8));put('red',...ibeam(W,.2,.24,'z',e*L*.32,-h-.12,0))}
    for(const y of[1.08,.58])put('orange',cyl(.028,L-.1,'x',0,y,W/2-.07,8));put('orange',box(L-.1,.15,.02,0,.09,W/2-.07));for(let i=0;i<5;i++){const x=(i/4-.5)*(L-.16);put('orange',cyl(.03,1.1,'y',x,.55,W/2-.07,8));put('galv',box(.14,.02,.14,x,.012,W/2-.07))}
    put('wood',box(1.1,.1,.5,-L*.3,.05,W/2-.55),box(1.1,.1,.5,-L*.3+.04,.16,W/2-.57));put('hazard',cyl(.13,.5,'y',L*.36,.25,W/2-.42,16))}
  if(s.k==='plank'){put('wood',rb(L,.06,W,.012,0,-.03,0));for(const e of[-1,1]){put('galv',cyl(.03,W+.5,'z',e*L*.36,-.095,0,9),cyl(.03,L+.4,'x',0,-.155,e*W*.36,9));for(const f of[-1,1])put('galv',box(.1,.11,.1,e*L*.36,-.125,f*W*.36))}}
  if(s.k==='grate'){put('steel',box(L-.05,.03,W-.05,0,-.015,0));const m=s.mv?'yellow':'galv';for(const e of[-1,1]){put(m,box(L,.18,.05,0,-.085,e*(W/2-.02)),box(.05,.18,W,e*(L/2-.02),-.085,0));put(m,box(L-.1,.09,.05,0,-.08,e*W*.17))}
    if(s.mv)for(const e of[-1,1])for(const f of[-1,1])(b.hazard=b.hazard||[]).push(uvw(box(.34,.008,.34,e*(L/2-.2),.003,f*(W/2-.2)),1))}
  if(s.k==='beam')put('red',...ibeam(L,W,h,'x',0,-h/2,0));
  if(s.k==='disc'){const c=new T.LatheGeometry([[0,0],[L/2-.04,0],[L/2-.01,-.012],[L/2,-.04],[L/2,-h],[0,-h]].reverse().map(p=>new T.Vector2(...p)),56);put('concrete',c);
    const ring=new T.RingGeometry(L/2-.34,L/2-.1,56).rotateX(-PI/2).translate(0,.006,0);(b.hazard=b.hazard||[]).push(uvw(ring,.8))}
  for(const m in b){const o=mesh(join(b[m]),M[m]);g.add(o);q.own.push(o.geometry)}
  const F=[],z0=-W*.38-(s.mv&&s.mv.ax==='z'?1.4:0),z1=s.r-3.2,am=s.mv?s.mv.ax:'',yy=-h-.15+(s.k==='plank'?.06:0);
  if(am==='y'){for(const e of[-.5,.5])F.push(box(.12,3.2,.14,e,-.2,W/2+.14),...ibeam(z1-W/2-.1,.2,.24,'z',e,-1.6,(W/2+.1+z1)/2))}
  else{const xs=L>2.2?[-L*.28,L*.28]:[0];for(const x of xs){F.push(...ibeam(z1-z0,.18,.24,'z',x,yy-(am?.05:0),(z0+z1)/2));F.push(pipe(.045,[x,yy-.1,max(z0+.6,z1-2.9)],[x,yy-2.1,z1],8))}
    if(am==='x')for(const e of[-.3,.3])F.push(box(L+1.7,.07,.08,0,yy+.12,e*W))}
  if(s.ball)F.push(...ibeam(z1+2.6,.24,.36,'z',0,4.78,(z1-2.6)/2),pipe(.04,[0,4.9,-2.2],[0,7,z1],8));
  if(q.i){F.forEach(e=>uvw(e,.4,ou,ov));const o=mesh(join(F),s.ball||am?M.yellow:M.red);fix.add(o);q.own.push(o.geometry)}
  if(s.spin){const o=new T.Group(),a=mesh(uvw(cyl(.13,4.3,'x',0,.36,0,22),.9),M.hazard),c=mesh(join([uvw(cyl(.26,.3,'y',0,.15,0,24)),uvw(cyl(.18,.62,'y',0,.31,0,24))]),M.yellow);o.add(a,c);q.own.push(a.geometry,c.geometry);g.add(o);q.bar=o}
  if(s.ball){const o=new T.Group();o.position.y=4.6;const a=mesh(ballG,M.red);a.position.y=-3.7;const c=mesh(join([cyl(.025,3.4,'y',0,-1.65,0,8),new T.TorusGeometry(.09,.028,8,18).translate(0,-3.14,0),cyl(.09,.12,'y',0,-3.27,0,12)]),cable);o.add(a,c);q.own.push(c.geometry);fix.add(o);q.pen=o}
  if(s.nut&&!q.got){q.nut=mesh(nutG,gold);g.add(q.nut)}
  if(s.cp&&s.fl){const t=sign(s.fl),m=plain(0xffffff,.42,.1,{map:t}),o=mesh(new T.PlaneGeometry(1.7,.85),m);o.position.set(.3,1.75,W/2-.035);o.rotation.y=PI;g.add(o);
    const p=mesh(join([cyl(.03,2.25,'y',-.5,1.12,W/2+.02,8),cyl(.03,2.25,'y',1.1,1.12,W/2+.02,8),rb(1.8,.95,.045,.015,.3,1.75,W/2)].map(e=>uvw(e))),galv);g.add(p);q.own.push(o.geometry,p.geometry,t,m)}
  g.rotation.y=fix.rotation.y=q.th;fix.position.set(cos(s.a)*s.r,s.y,sin(s.a)*s.r);sc.add(g,fix)}
const dropMesh=q=>{sc.remove(q.g,q.fix);q.own.forEach(o=>o.dispose());q.g=null};

/* ---- 주인공: 안전모 쓴 어린이 (kid.json: 정점 + 스킨 가중치) ---- */
const man=new T.Group();sc.add(man);
const weave=(k,d)=>{const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),im=x.createImageData(64,64);for(let j=0;j<64;j++)for(let i=0;i<64;i++){const f=(a,b)=>k?sin((a+b)/8*PI*2)*.6+sin(a/4*PI*2)*.4:sin(a/8*PI*2)*sin(b/8*PI*2),o=(j*64+i)*4,h=f(i,j),nx=(h-f(i+1,j))*d,ny=(f(i,j+1)-h)*d,l=hypot(nx,ny,1);im.data.set([(nx/l*.5+.5)*255,(ny/l*.5+.5)*255,(1/l*.5+.5)*255,255],o)}x.putImageData(im,0,0);const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(9,9);t.anisotropy=4;return t};
const knit=weave(0,1.1),twill=weave(1,.8),suit=new T.Color(1,.3,.05);
const phys=o=>new T.MeshPhysicalMaterial(Object.assign({vertexColors:true,metalness:0},o));
const KM={skin:phys({roughness:.52,sheen:.6,sheenRoughness:.45,sheenColor:new T.Color(.9,.32,.2)}),eye:phys({roughness:.06,clearcoat:1,clearcoatRoughness:.03}),hair:phys({roughness:.42,sheen:.5,sheenRoughness:.35,sheenColor:new T.Color(.45,.28,.18)}),
 helmet:phys({roughness:.30,clearcoat:.8,clearcoatRoughness:.12,side:T.DoubleSide}),black:phys({roughness:.65}),cloth:phys({roughness:.92,normalMap:knit,sheen:.7,sheenRoughness:.6,sheenColor:new T.Color(.7,.66,.6)}),
 denim:phys({roughness:.85,normalMap:twill,sheen:.35,sheenRoughness:.5,sheenColor:new T.Color(.4,.5,.7)}),glove:phys({roughness:.8,normalMap:knit}),metal:phys({roughness:.25,metalness:1}),boot:phys({roughness:.24,clearcoat:.6,clearcoatRoughness:.2}),pack:phys({roughness:.75,normalMap:twill,sheen:.3,sheenRoughness:.5}),reflect:phys({roughness:.2,metalness:.7,emissive:0x22262a})};
const PAR=[-1,0,1,1,3,1,5,0,7,8,0,10,11],bones=hero.joints.map((j,i)=>{const b=new T.Bone(),p=PAR[i]<0?[0,0,0]:hero.joints[PAR[i]];b.position.set(j[0]-p[0],j[1]-p[1],j[2]-p[2]);b.rotation.order='YXZ';return b});bones.forEach((b,i)=>PAR[i]<0?0:bones[PAR[i]].add(b));
const kid=new T.Group();kid.scale.setScalar(1.06);man.add(kid);kid.add(bones[0]);kid.updateMatrixWorld(true);
{const sk=new T.Skeleton(bones),buf=Uint8Array.from(atob(hero.data),c=>c.charCodeAt(0)).buffer;
 for(const q of hero.parts){const n=q.v,g=new T.BufferGeometry();let o=q.o;const u=new Uint16Array(buf,o,n*3),p=new Float32Array(n*3);for(let i=0;i<n*3;i++)p[i]=u[i]/65535*hero.sc+hero.lo;o+=n*6;
  g.setAttribute('position',new T.BufferAttribute(p,3));const nm=new Int8Array(buf,o,n*3),nf=new Float32Array(n*3);for(let i=0;i<n*3;i++)nf[i]=nm[i]/127;g.setAttribute('normal',new T.BufferAttribute(nf,3));o+=n*3;
  const cu=new Uint8Array(buf,o,n*3),cf=new Float32Array(n*3);for(let i=0;i<n*3;i++)cf[i]=Math.pow(cu[i]/255,2.2);g.setAttribute('color',new T.BufferAttribute(cf,3));o+=n*3;
  g.setAttribute('skinIndex',new T.BufferAttribute(new Uint8Array(buf.slice(o,o+n*4)),4));o+=n*4;const w=new Uint8Array(buf,o,n*4),wf=new Float32Array(n*4);for(let i=0;i<n*4;i++)wf[i]=w[i]/255;g.setAttribute('skinWeight',new T.BufferAttribute(wf,4));
  g.setIndex(new T.BufferAttribute(n<65536?new Uint16Array(buf,q.io,q.i):new Uint32Array(buf,q.io,q.i),1));uvw(g,1.6);
  const m=new T.SkinnedMesh(g,KM[q.m]);m.castShadow=m.receiveShadow=true;m.frustumCulled=false;kid.add(m);m.bind(sk,new T.Matrix4().copy(kid.matrixWorld));m.normalizeSkinWeights()}}
let air_=0,mv_=0,lookT=0;
function pose(dt){const play=G.state==='play',v=play?hypot(P.vx,P.vz):0,air=play&&!P.on&&P.air>.05?1:0,r_=clamp(v/5.6,0,1);P.run+=dt*v*2.55;
  air_=mix(air_,air,min(1,dt*13));mv_=mix(mv_,r_,min(1,dt*10));const a=air_,g=1-a,r=mv_*g,ph=P.run,s=sin(ph),c=cos(ph),t=G.t,up=P.vy>0?1:clamp(1+P.vy/14,0,1),id=(1-mv_)*g,kn=P.knock?1:0;
  {const k=G.state==='play'?WIND.k*.26:0,cy=cos(P.yaw),sy=sin(P.yaw),fw=WIND.dx*sy+WIND.dz*cy,sd=WIND.dx*cy-WIND.dz*sy;kid.rotation.x=mix(kid.rotation.x,-fw*k,min(1,dt*6));kid.rotation.z=mix(kid.rotation.z,sd*k,min(1,dt*6))}
  const R=(i,x,y=0,z=0)=>bones[i].rotation.set(x,y,z);
  // 다리: 앞으로 뻗을 때 펴고 뒤로 찰 때 접는다
  const leg=(h,s1,c1,sd)=>{const th=-s1*.92*r-.10*r,k=(.18+max(0,c1)*1.55)*r;R(h,mix(th,sd>0?-1.15*up-.25:.30+.25*(1-up),a)-P.land*1.9,0,sd*.03+sd*.05*a);R(h+1,mix(k,sd>0?1.35*up+.35:.95*up+.45,a)+P.land*3.8);R(h+2,mix((-.1+max(0,-c1)*.35-max(0,c1)*.1)*r,.45*up,a)-P.land*1.9)};
  leg(7,s,c,1);leg(10,-s,-c,-1);
  const idl=sin(t*2.1);const arm=(b,s1,sd)=>{const fl=(1-up)*sin(t*15+sd)*.35;R(b,mix(s1*1.05*r+idl*.03*id,-2.35*up-.9*(1-up)+fl-kn*.6,a),0,sd*(mix(-.10*id+.10*r,.55+.55*(1-up),a)));R(b+1,mix(-.18*id-1.45*r,-.45,a),0,0)};
  arm(3,s,1);arm(5,-s,-1);
  R(1,mix(.20*r+idl*.012*id,-.06,a)-kn*.35+P.land*1.1,-s*.20*r,0);R(0,.04*r,s*.12*r,c*.045*r);
  lookT=id>.6?lookT+dt:0;const lk=lookT>2?sin(lookT*.8)*.55*min(1,(lookT-2)):0;R(2,-.14*r-.10*a*up+.18*a*(1-up)+idl*.015*id-P.land,s*.07*r+lk,s*.03*r+sin(t*1.1)*.03*id);
  bones[0].position.y=hero.joints[0][1]+(abs(c)*.062-.02)*r-P.land*.62+idl*.0025*id}
const blob=new T.Mesh(new T.CircleGeometry(.42,28).rotateX(-PI/2),new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{o:{value:.5}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 u;uniform float o;void main(){float r=length(u-.5)*2.;gl_FragColor=vec4(0.,0.,0.,o*smoothstep(1.,.25,r));}'}));blob.renderOrder=2;sc.add(blob);

/* ---- 입자: 먼지, 불꽃, 떠다니는 티끌 ---- */
const NP=140,pp=new Float32Array(NP*3),pa=new Float32Array(NP*4),pv=[...Array(NP)].map(()=>({x:0,y:0,z:0,l:0,m:1,k:0,g:0}));let pi=0;
const pg=new T.BufferGeometry();pg.setAttribute('position',new T.BufferAttribute(pp,3));pg.setAttribute('a',new T.BufferAttribute(pa,4));
const ptM=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{h:{value:800},fogC:U.fogC,sunC:U.sunC},vertexShader:'attribute vec4 a;varying vec4 v;uniform float h;void main(){v=a;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=a.x*h/-p.z;}',
 fragmentShader:'varying vec4 v;uniform vec3 fogC,sunC;void main(){float r=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,0.,r);if(v.z>.5)gl_FragColor=vec4(vec3(9.,3.6,.9)*v.w,a*a*v.y);else gl_FragColor=vec4((fogC*.9+sunC*.22)*vec3(.95,.88,.78),a*a*v.y);}'});
const pts=new T.Points(pg,ptM);pts.frustumCulled=false;pts.renderOrder=12;sc.add(pts);
function burst(kind){const n=kind==='spark'?26:kind==='thud'?12:4;for(let i=0;i<n;i++){const q=pv[pi=(pi+1)%NP],a=random()*6.28,s=kind==='spark'?1+random()*4:.4+random()*1.3;q.k=kind==='spark'?1:0;q.x=cos(a)*s;q.z=sin(a)*s;q.y=q.k?random()*4:.15+random()*.35;q.l=q.m=q.k?.35+random()*.4:.5+random()*.6;pp[pi*3]=P.x+cos(a)*.12;pp[pi*3+1]=P.y+(q.k?.6:.06);pp[pi*3+2]=P.z+sin(a)*.12}}
function parts(dt){for(let i=0;i<NP;i++){const q=pv[i];if(q.l<=0){pa[i*4+1]=0;continue}q.l-=dt;const f=max(0,q.l/q.m);if(q.k)q.y-=9*dt;else{q.x*=1-2.5*dt;q.z*=1-2.5*dt}pp[i*3]+=q.x*dt;pp[i*3+1]+=q.y*dt;pp[i*3+2]+=q.z*dt;pa[i*4]=q.k?.045:.35+(1-f)*.75;pa[i*4+1]=q.k?f:f*.30;pa[i*4+2]=q.k;pa[i*4+3]=f}pg.attributes.position.needsUpdate=pg.attributes.a.needsUpdate=true}
const moM=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{t:U.time,h:ptM.uniforms.h,c:{value:new T.Vector3()},sunC:U.sunC},vertexShader:'uniform float t,h;uniform vec3 c;varying float a;void main(){vec3 p=position+vec3(sin(t*.3+position.y*9.),t*.02,cos(t*.23+position.x*7.))*.05+vec3(t*.03,0.,t*.02);p=c+(fract(p-c/9.)-.5)*9.;vec4 q=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;float d=-q.z;a=smoothstep(.4,1.5,d)*smoothstep(5.,2.,d);gl_PointSize=clamp(.012*h/d,1.,9.);}',
 fragmentShader:'varying float a;uniform vec3 sunC;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(sunC*.45,a*.5*smoothstep(1.,.1,r));}'});
{const g=new T.BufferGeometry(),a=new Float32Array(540).map(()=>random());g.setAttribute('position',new T.BufferAttribute(a,3));const o=new T.Points(g,moM);o.frustumCulled=false;o.renderOrder=13;sc.add(o)}

/* ---- 내리는 눈 ---- */
const snM=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{t:U.time,h:ptM.uniforms.h,c:moM.uniforms.c,n:{value:0},w:{value:new T.Vector3()},v:{value:new T.Vector3()},g:{value:0},fogC:U.fogC,sunC:U.sunC},
 vertexShader:`attribute float k;uniform float t,h,n;uniform vec3 c,w,v;uniform float g;varying float a;varying vec3 sd;void main(){float S=13.,f=.8+k*.7;vec3 p=position*S+vec3(t*.75+sin(t*f+k*40.)*.35,-t*(1.1+k*.9),t*.35+cos(t*f*.8+k*70.)*.35);
  p+=w*(.8+.4*fract(k*5.3));p=c+(fract((p-c)/S)-.5)*S;vec4 q=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;float d=max(-q.z,.01);a=step(fract(k*7.13),n)*smoothstep(.5,1.6,d)*smoothstep(6.6,5.2,d)*.9;float sz=clamp((.030+.034*fract(k*3.7))*h/d,2.,h*.020);
  vec2 m=(viewMatrix*vec4(v,0.)).xy;float l=length(m);float st=1.+g*4.5*min(1.,l);sd=vec3(l>.01?m/l:vec2(1.,0.),st);gl_PointSize=min(sz*st,h*.075);a*=1.-g*.15;}`,
 fragmentShader:'varying float a;varying vec3 sd;uniform float g;uniform vec3 fogC,sunC;void main(){vec2 q=(gl_PointCoord-.5)*vec2(2.,-2.);float r=length(vec2(dot(q,sd.xy),dot(q,vec2(-sd.y,sd.x))*sd.z));float e=a*smoothstep(1.,.25,r);if(e<.01)discard;gl_FragColor=vec4(fogC*.75+sunC*.28+.12+g*.45,e*.9);}'});
const SN=5200,snow=(()=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array(SN*3).map(()=>random()),3));g.setAttribute('k',new T.BufferAttribute(new Float32Array(SN).map(()=>random()),1));const o=new T.Points(g,snM);o.frustumCulled=false;o.renderOrder=14;sc.add(o);return o})();

/* ---- 후처리 ---- */
const V='varying vec2 u;void main(){u=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',tri=new T.BufferGeometry();tri.setAttribute('position',new T.BufferAttribute(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3));
const fq=new T.Mesh(tri),fs=new T.Scene(),fc=new T.Camera();fq.frustumCulled=false;fs.add(fq);
const pass=(fr,un)=>new T.ShaderMaterial({vertexShader:V,fragmentShader:'varying vec2 u;'+fr,uniforms:un,depthTest:false,depthWrite:false});
const run=(m,t)=>{fq.material=m;ren.setRenderTarget(t);ren.render(fs,fc)};
const HF={type:T.HalfFloatType,depthBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter};
const LZ='uniform sampler2D tD;uniform vec4 pj;float lz(vec2 p){float d=texture2D(tD,p).r;return pj.z*pj.w/(pj.w-d*(pj.w-pj.z));}vec3 vp(vec2 p){vec2 S=vec2(textureSize(tD,0));p=(floor(p*S)+.5)/S;float z=lz(p);return vec3((p*2.-1.)*pj.xy*z,z);}'; // pj: tan*aspect, tan, near, far
const pj={value:new T.Vector4()},px={value:new T.Vector2()};
const mAO=pass(LZ+`uniform vec2 px;void main(){vec3 p=vp(u);if(p.z>70.){gl_FragColor=vec4(1.);return;}
 vec3 a=vp(u+vec2(px.x,0.))-p,b=p-vp(u-vec2(px.x,0.)),c=vp(u+vec2(0.,px.y))-p,d=p-vp(u-vec2(0.,px.y));vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));if(n.z>0.)n=-n;
 float j=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00583)))),o=0.,R=.7;vec2 rr=min(R/(p.z*pj.xy)*.5,vec2(.12));
 for(int i=0;i<11;i++){float f=(float(i)+.5+j*.5)/11.5,t=float(i)*2.39996+j*6.2832;vec3 q=vp(u+vec2(cos(t),sin(t))*rr*f)-p;float l=dot(q,q);o+=max(dot(q,n)-.005*p.z-.014,0.)/(l+.02)*smoothstep(R*R*1.6,0.,l);}
 gl_FragColor=vec4(clamp(1.-o*.30,0.,1.));}`,{tD:{value:null},pj,px});
const mAB=pass(LZ+`uniform sampler2D tA;uniform vec2 px;void main(){float z=lz(u),s=0.,w=0.;for(int y=-2;y<2;y++)for(int x=-2;x<2;x++){vec2 p=u+(vec2(x,y)+.5)*px;float k=exp(-abs(lz(p)-z)*6./(.3+z*.12));s+=texture2D(tA,p).r*k;w+=k;}gl_FragColor=vec4(s/max(w,1e-3));}`,{tA:{value:null},tD:mAO.uniforms.tD,pj,px});
const mDn=pass('uniform sampler2D t;uniform vec2 px;uniform float f;void main(){vec3 c=vec3(0.);float W=0.;for(int i=0;i<4;i++){vec2 o=vec2(i%2,i/2)*2.-1.;vec3 s=min(texture2D(t,u+o*px).rgb,vec3(24.));float w=f>.5?1./(1.+max(s.r,max(s.g,s.b))):1.;c+=s*w;W+=w;}gl_FragColor=vec4(max(c/W,0.),1.);}',{t:{value:null},px:{value:new T.Vector2()},f:{value:0}});
const mUp=pass('uniform sampler2D t,b;uniform vec2 px;void main(){vec3 c=texture2D(t,u).rgb*4.;for(int i=0;i<4;i++){vec2 o=vec2(i%2,i/2)*2.-1.;c+=texture2D(t,u+o*px).rgb*2.;c+=texture2D(t,u+vec2(i==0?1.4:i==1?-1.4:0.,i==2?1.4:i==3?-1.4:0.)*px).rgb;}gl_FragColor=vec4(mix(texture2D(b,u).rgb,c/16.,.62),1.);}',{t:{value:null},b:{value:null},px:{value:new T.Vector2()}});
const sp={value:new T.Vector3()};
const mRy=pass('uniform sampler2D t,tD;uniform vec3 s;void main(){vec2 d=(s.xy-u)*.034;vec2 p=u+d*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.0058))));vec3 c=vec3(0.);float w=1.;for(int i=0;i<22;i++){p+=d;vec2 q=clamp(p,0.,1.);float k=step(.99995,texture2D(tD,q).r);c+=min(texture2D(t,q).rgb,vec3(5.))*k*w;w*=.94;}gl_FragColor=vec4(c/22.*s.z,1.);}',{t:{value:null},tD:mAO.uniforms.tD,s:sp});
const mF=pass(LZ+`uniform sampler2D t,tA,tB,tR,tH;uniform vec2 px;uniform float ex,ao,tm,ry,nt;
 vec3 aces(vec3 v){v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v;v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.432951)+.238081);return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.);}
 void main(){vec2 k=u-.5;float r2=dot(k,k);vec3 c=texture2D(t,u).rgb;
  vec3 n=texture2D(t,u+vec2(px.x,0.)).rgb+texture2D(t,u-vec2(px.x,0.)).rgb+texture2D(t,u+vec2(0.,px.y)).rgb+texture2D(t,u-vec2(0.,px.y)).rgb;n*=.25;c=max(c+(c-n)*.32/(1.+max(c.g,n.g)),0.);
  float z=lz(u);c=mix(c,texture2D(tH,u).rgb,smoothstep(60.,220.,z)*.7*step(z,1050.));
  if(ao>.5){float a=texture2D(tA,u).r;float l=dot(c,vec3(.3,.6,.1));c*=mix(vec3(1.),mix(vec3(a),vec3(1.,.97,.93),a*.35)*mix(a,1.,.35)*.62+.38,1.-.45*smoothstep(.3,1.6,l));}
  c=mix(c,texture2D(tB,u).rgb,.085);if(ry>.5)c+=texture2D(tR,u).rgb*.5;c*=ex*(1.-r2*.62);
  c=aces(c*.98);float l=dot(c,vec3(.25,.65,.1));c=mix(c,c*vec3(.92,1.0,1.09),(1.-smoothstep(0.,.45,l))*.55);c=mix(c,c*vec3(1.05,1.005,.93),smoothstep(.4,1.,l)*.6);c=mix(vec3(l),c,1.1);
  c=mix(12.92*c,1.055*pow(max(c,vec3(.0031)),vec3(1./2.4))-.055,step(.0031308,c));
  float g=fract(sin(dot(gl_FragCoord.xy+tm*61.,vec2(12.9898,78.233)))*43758.5453)-.5;c+=g*.022*(1.-l*.6);gl_FragColor=vec4(c,1.);}`,
 {t:{value:null},tA:{value:null},tB:{value:null},tR:{value:null},tH:{value:null},tD:mAO.uniforms.tD,pj,px:{value:new T.Vector2()},ex:{value:1},ao:{value:1},ry:{value:1},tm:{value:0},nt:{value:0}});
let RT=null;
function targets(w,h,q){if(RT)for(const k in RT)[].concat(RT[k]).forEach(t=>{t.depthTexture?.dispose();t.dispose()});
  const mk=d=>new T.WebGLRenderTarget(max(2,floor(w/d)),max(2,floor(h/d)),HF),m=new T.WebGLRenderTarget(w,h,{...HF,depthBuffer:true,samples:q?4:2});m.depthTexture=new T.DepthTexture(w,h,T.UnsignedIntType);
  const A=()=>new T.WebGLRenderTarget(floor(w/2),floor(h/2),{depthBuffer:false});RT={m,a:A(),a2:A(),d:[2,4,8,16,32,64].map(mk),up:[2,4,8,16,32].map(mk),r:mk(4)}}
function post(){const q=tier;ren.setRenderTarget(RT.m);ren.render(sc,cm);const t=Math.tan(cm.fov*PI/360);pj.value.set(t*cm.aspect,t,cm.near,cm.far);mAO.uniforms.tD.value=RT.m.depthTexture;
  if(q>0){px.value.set(1/RT.a.width,1/RT.a.height);run(mAO,RT.a);mAB.uniforms.tA.value=RT.a.texture;run(mAB,RT.a2)}
  let s=RT.m;RT.d.forEach((d,i)=>{mDn.uniforms.t.value=s.texture;mDn.uniforms.px.value.set(.5/s.width,.5/s.height);if(i)mDn.uniforms.px.value.multiplyScalar(2);mDn.uniforms.f.value=i?0:1;run(mDn,d);s=d});
  for(let i=4;i>=0;i--){mUp.uniforms.t.value=s.texture;mUp.uniforms.b.value=RT.d[i].texture;mUp.uniforms.px.value.set(1/s.width,1/s.height);run(mUp,RT.up[i]);s=RT.up[i]}
  const v=SUN.clone().multiplyScalar(400).add(cm.position),f=v.clone().applyMatrix4(cm.matrixWorldInverse).z<0;v.project(cm);const off=max(abs(v.x),abs(v.y));sp.value.set(v.x*.5+.5,v.y*.5+.5,f?clamp((2-off)/1.1,0,1):0);
  const ry=q>0&&sp.value.z>0;if(ry){mRy.uniforms.t.value=RT.d[1].texture;run(mRy,RT.r)}
  const F=mF.uniforms;F.t.value=RT.m.texture;F.tA.value=RT.a2.texture;F.tB.value=RT.up[0].texture;F.tR.value=RT.r.texture;F.tH.value=RT.d[0].texture;F.px.value.set(1/RT.m.width,1/RT.m.height);F.ex.value=expo;F.ao.value=q>0?1:0;F.ry.value=ry?1:0;F.tm.value=(U.time.value*24|0)%97;run(mF,null)}

/* ---- 화질 ---- */
let tier=2,scale=1,fovB=60;const cap=[1,1.5,2];
function size(){const w=cv.clientWidth||innerWidth,h=cv.clientHeight||innerHeight,d=min(devicePixelRatio||1,cap[tier])*scale;ren.setPixelRatio(1);ren.setSize(max(2,floor(w*d)),max(2,floor(h*d)),false);size.w=cv.clientWidth;size.h=cv.clientHeight;cm.aspect=w/h;fovB=w<h?68:54;cm.fov=fovB;cm.updateProjectionMatrix();ptM.uniforms.h.value=h*d/(2*Math.tan(fovB*PI/360));targets(floor(w*d),floor(h*d),tier);
  const s=[1024,1536,2048][tier];if(sun.shadow.mapSize.x!==s){sun.shadow.mapSize.set(s,s);sun.shadow.map?.dispose();sun.shadow.map=null}}
new ResizeObserver(()=>{if((cv.clientWidth!==size.w||cv.clientHeight!==size.h)&&cv.clientHeight)size()}).observe(cv);size();
const setQuality=(t,s=1)=>{tier=t;scale=s;size()};
/* 느린 기기: 해상도를 먼저, 그다음 효과를 낮춘다 */
function slower(){if(scale>.8)scale-=.15;else if(tier>0){tier--;scale=1}else if(scale>.6)scale-=.1;else return false;size();return true}

/* ---- 그리기 ---- */
let gust=0,ang0=2.45,fk=0,cd=0;
function draw(dt){const menu=G.state==='menu',live_=G.state!=='pause';U.time.value+=dt;
  for(const q of live.values()){if(!q.g)build(q);const s=q.s;q.g.position.set(q.x,q.y,q.z);if(q.fall>0&&q.fall<.85)q.g.position.y+=sin(q.fall*70)*.016;q.g.visible=q.fall<2.2;
    if(q.bar)q.bar.rotation.y=G.t*s.spin-q.th;if(q.pen)q.pen.rotation.x=-ballPos(q).an;
    if(q.nut){q.nut.visible=!q.got;q.nut.rotation.y=G.t*2.2;q.nut.position.y=.95+sin(G.t*2+q.i)*.07}}
  man.position.set(P.x,P.y,P.z);man.rotation.y=P.yaw;if(live_)pose(dt);if(live_)parts(dt);
  let by=P.y>0?.02:-9;for(const q of live.values()){const x=P.x-q.x,z=P.z-q.z;if(q.y<=P.y+.1&&q.y>by&&abs(x*q.c-z*q.n)<q.s.L/2&&abs(x*q.n+z*q.c)<q.s.W/2)by=q.y}
  blob.position.set(P.x,by+.025,P.z);blob.material.uniforms.o.value=.62*clamp(1-(P.y-by)/9,.35,1);blob.visible=P.y-by<12;
  if(menu){ang0+=dt*(calm?0:.035);const w=innerWidth<innerHeight;cm.position.set(cos(ang0)*(w?19:18),3.6,sin(ang0)*(w?19:18));cm.lookAt(0,w?9.5:7.5,0);cam.snap=true}
  else{const k=cam.snap?1:min(1,dt*9),kk=cam.snap?1:min(1,dt*20);if(cam.snap)cd=0;cam.snap=false;cam.x=mix(cam.x,P.x,kk);cam.z=mix(cam.z,P.z,kk);cam.y=mix(cam.y,P.y,k);
    let D=innerWidth<innerHeight?5.5:4.9;const cp=cos(cam.pitch),fx=sin(cam.yaw)*cp,fz=cos(cam.yaw)*cp;if(api.closeup)D=api.closeup;for(;!api.closeup&&D>1.8&&abs(cam.x-fx*D)<5&&abs(cam.z-fz*D)<5;)D-=.25;
    cd=cd?mix(cd,D,min(1,dt*8)):D;cam.shake=max(0,cam.shake-dt);const j=calm?0:cam.shake*.35,ty=cam.y+1.2,t=U.time.value,h=calm?0:.012;
    cm.position.set(cam.x-fx*cd+(random()-.5)*j+sin(t*.9)*h,max(.4,ty+sin(cam.pitch)*cd+(random()-.5)*j+sin(t*1.3)*h),cam.z-fz*cd);cm.lookAt(cam.x+fx*1.6,ty,cam.z+fz*1.6);
    const f=calm?0:clamp(hypot(P.vx,P.vz)/5.6,0,1)*2.5+clamp(-P.vy-8,0,14)*.7;fk=mix(fk,f,min(1,dt*4));cm.fov=fovB+fk;cm.updateProjectionMatrix()}
  cm.updateMatrixWorld();const y=menu?5:cam.y,cy=cm.position.y;mood(max(0,y));{const k=exp(-(((cy-CLY-2)/7)**2));U.fogD.value+=k*.22;U.fogK.value+=gust*.034;sc.fog.near=U.fogD.value;sc.fog.far=U.fogK.value;fogW(gust)}skyO.position.copy(cm.position);
  sun.target.position.set(menu?0:cam.x,y+(menu?4:1),menu?0:cam.z);const tex=30/sun.shadow.mapSize.x*4;sun.target.position.set(...sun.target.position.toArray().map(v=>Math.round(v/tex)*tex));sun.position.copy(sun.target.position).addScaledVector(SUN,45);
  placeCore(floor(y/FH));const la=menu?ang0:Math.atan2(P.z,P.x);work.position.set(cos(la)*4,floor(y/FH)*FH+3.9,sin(la)*4);
  ground.visible=y<190;{const w=snM.uniforms.w.value,b=menu||!WIND.on?0:1;gust=mix(gust,b*(.25+WIND.k),min(1,dt*3));w.x+=WIND.dx*gust*dt*13;w.z+=WIND.dz*gust*dt*13;w.y-=gust*dt*2.5;snM.uniforms.v.value.set(WIND.dx,-.22,WIND.dz);snM.uniforms.g.value=clamp(gust-.2,0,1);const k=clamp((y-SNOW0+5)/18,0,1);snM.uniforms.n.value=k;snow.visible=k>0;snow.geometry.setDrawRange(0,[1800,3400,SN][tier])}moM.uniforms.c.value.copy(cm.position);
  cloud.position.set(cm.position.x,y<96?CLY:y-36,cm.position.z);cloud.visible=cy>CLY-3;
  post()}
cv.addEventListener('webglcontextlost',e=>{e.preventDefault();S.lost?.()});
const api={draw,poseOnly:pose,dropMesh,setQuality,slower,burst,ren,get tier(){return tier},paint:c=>{suit.set(c);KM.helmet.color.copy(suit);KM.pack.color.copy(suit)}};return api;
}
