// 배경음악: 캐롤 느낌의 자작곡 (G장조, AABA). 소리는 모두 WebAudio로 그 자리에서 만든다.
const A=[[74,1],[71,.5],[72,.5],[74,1],[79,1],[76,1.5],[78,.5],[79,2],[76,1],[79,.5],[78,.5],[76,1],[72,1],[74,3],[0,1],
 [74,1],[71,.5],[72,.5],[74,1],[79,1],[83,1.5],[81,.5],[79,2],[81,1],[79,.5],[76,.5],[78,1],[81,1],[79,3],[0,1]];
const B=[[76,.5],[78,.5],[79,1],[84,1],[79,1],[83,1.5],[81,.5],[79,2],[72,.5],[74,.5],[76,1],[81,1],[76,1],[79,1.5],[76,.5],[74,2],
 [76,.5],[78,.5],[79,1],[84,1],[88,1],[86,1.5],[83,.5],[79,2],[81,1],[83,.5],[81,.5],[78,1],[76,1],[74,3],[0,1]];
const CH={G:[43,59,62,67],Em:[40,59,64,67],C:[48,60,64,67],D:[50,57,62,66],Am:[45,60,64,69],Gb:[47,59,62,67],D7:[38,60,66,69]};
const HA=['G','Em','C','D','G','Em','Am/D','G'],HB=['C','G','Am','G','C','Gb','D','D7'];
const SCALE=[0,2,4,6,7,9,11]; // G장조 음 (C 기준)
const third=n=>{let k=0,m=n;while(k<2){m--;if(SCALE.includes(m%12))k++}return m};
const SONG=[A,A,B,A],HAR=[HA,HA,HB,HA],BARS=32;
const notes=SONG.flatMap((s,i)=>{let b=i*32;return s.map(([n,d])=>{const o={n,d,b};b+=d;return o})}).filter(o=>o.n);
const hz=n=>440*2**((n-69)/12);

export function createMusic(ac,out){
  const bus=ac.createGain(),lp=ac.createBiquadFilter(),wet=ac.createGain(),rev=ac.createConvolver();
  bus.gain.value=0;lp.type='lowpass';lp.frequency.value=9000;lp.Q.value=.3;wet.gain.value=.34;
  {const n=ac.sampleRate*1.9|0,b=ac.createBuffer(2,n,ac.sampleRate);for(let c=0;c<2;c++){const d=b.getChannelData(c);let y=0;for(let i=0;i<n;i++){y+=((Math.random()*2-1)-y)*.45;d[i]=y*(1-i/n)**3.2}}rev.buffer=b}
  bus.connect(lp);lp.connect(out);lp.connect(rev);rev.connect(wet);wet.connect(out);
  const nb=ac.createBuffer(1,ac.sampleRate*.4|0,ac.sampleRate);{const d=nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}
  const osc=(f,t,d,g,type='sine',at=.004)=>{const o=ac.createOscillator(),a=ac.createGain();o.type=type;o.frequency.value=f;a.gain.setValueAtTime(0,t);a.gain.linearRampToValueAtTime(g,t+at);a.gain.exponentialRampToValueAtTime(.0006,t+d);o.connect(a);a.connect(bus);o.start(t);o.stop(t+d+.02)};
  const box=(n,t,g)=>{const f=hz(n);osc(f,t,1.7,g);osc(f*3.01,t,.5,g*.20);osc(f*6.3,t,.16,g*.10)};      // 오르골
  const pad=(n,t,d,g)=>{for(const u of[-4,4]){const o=ac.createOscillator(),a=ac.createGain();o.type='triangle';o.frequency.value=hz(n);o.detune.value=u;a.gain.setValueAtTime(0,t);a.gain.linearRampToValueAtTime(g,t+d*.3);a.gain.setValueAtTime(g,t+d*.75);a.gain.linearRampToValueAtTime(0,t+d*1.12);o.connect(a);a.connect(bus);o.start(t);o.stop(t+d*1.15)}};
  const sleigh=(t,g)=>{const s=ac.createBufferSource(),q=ac.createBiquadFilter(),a=ac.createGain();s.buffer=nb;q.type='bandpass';q.frequency.value=7600;q.Q.value=2.2;a.gain.setValueAtTime(0,t);a.gain.linearRampToValueAtTime(g,t+.006);a.gain.exponentialRampToValueAtTime(.0006,t+.17);s.connect(q);q.connect(a);a.connect(bus);s.start(t,Math.random()*.2,.19);osc(5270,t,.12,g*.05);osc(6480,t,.10,g*.04)};
  let beat=0,next=0,on=false; // beat: 반 박 단위로 진행
  function half(b,t,sp,lv){ // b: 곡 안의 박(0~127.5), lv 0 지상 / 1 눈 / 2 구름 위
    const bar=Math.floor(b/4),q=b%4;
    for(const o of notes)if(o.b===b){box(o.n,t,.20);if(lv>0)box(third(o.n),t,.075);if(lv>1&&o.d>=1)osc(hz(o.n+12),t,1.1,.035)}
    const h=HAR[bar>>3][bar&7].split('/'),c=CH[h[h.length>1&&q>=2?1:0]];
    if(q===0||(h.length>1&&q===2)){const d=(h.length>1?2:4)*sp;for(const n of c.slice(1))pad(n,t,d,.017);osc(hz(c[0]),t,d*.9,.12,'triangle',.02)}
    else if(q===2)osc(hz(c[0]+(c[0]<45?12:7)),t,1.5*sp,.06,'triangle',.02);
    if(lv>1||(b%1===.5&&lv>0))osc(hz(c[1+((b*2)%3|0)]+12),t,.7,.030);
    if(lv>0)sleigh(t,b%1===0?.085:.04);
  }
  return{notes,bus,
    /* 매 프레임 호출: 0.35초 앞까지만 예약한다 */
    tick(s,ahead=.35){const now=ac.currentTime,v=s.on?(s.quiet?.45:1)*(1-.6*s.storm):0;bus.gain.setTargetAtTime(v,now,.5);lp.frequency.setTargetAtTime(s.quiet?1800:9000-6800*s.storm,now,.4);
      if(!s.on){on=false;return}if(!on){on=true;next=now+.12;beat=0}if(next<now-.3)next=now+.05; // 화면이 꺼졌다 켜진 경우
      const sp=60/(s.hurry?138:112);while(next<now+ahead){half(beat,next,sp,s.level);next+=sp/2;beat=(beat+.5)%(BARS*4)}},
    restart(){beat=0;next=ac.currentTime+.12}}
}
