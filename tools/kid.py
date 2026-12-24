# 안전모 쓴 어린이: SDF 조형 -> 메시 + 스킨 가중치
import numpy as np,json,base64
from skimage.measure import marching_cubes
from scipy.ndimage import map_coordinates
L=np.linalg.norm;clip=np.clip
def ss(a,b,x):t=clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def ell(p,c,r):q=(p-np.array(c))/np.array(r);k=L(q,axis=-1);g=L(q/np.array(r),axis=-1)+1e-9;return k*(k-1)/g
def sph(p,c,r):return L(p-np.array(c),axis=-1)-r
def cap(p,a,b,r1,r2=None):
    a=np.array(a,float);b=np.array(b,float);r2=r1 if r2 is None else r2;h=clip(((p-a)@(b-a))/((b-a)@(b-a)),0,1);return L(p-a-h[...,None]*(b-a),axis=-1)-(r1+(r2-r1)*h)
def smin(a,b,k):h=clip(.5+.5*(b-a)/k,0,1);return b+(a-b)*h-k*h*(1-h)
def smax(a,b,k):return -smin(-a,-b,k)
def rbox(p,c,h,r):q=np.abs(p-np.array(c))-np.array(h)+r;return L(np.maximum(q,0),axis=-1)+np.minimum(q.max(-1),0)-r
smax2=lambda a,b:smax(a,b,.006)
mir=lambda p:np.stack([np.abs(p[...,0]),p[...,1],p[...,2]],-1)
def rotx(p,c,a):
    q=p-np.array(c);y=q[...,1]*np.cos(a)+q[...,2]*np.sin(a);z=-q[...,1]*np.sin(a)+q[...,2]*np.cos(a);return np.stack([q[...,0],y,z],-1)
# 뼈: 0 골반 1 몸통 2 머리 | 3,4 왼팔 5,6 오른팔 | 7,8,9 왼다리 10,11,12 오른다리 (왼=+x)
SH=(.128,.735,0);EL=(.205,.605,-.005);WR=(.262,.482,.022);HP=(.066,.44,0);KN=(.073,.245,.006);AN=(.075,.075,-.004);HC=(0,1.0,.0)
J=[(0,.46,0),(0,.54,0),(0,.84,0),SH,EL,(-SH[0],*SH[1:]),(-EL[0],*EL[1:]),HP,KN,AN,(-HP[0],*HP[1:]),(-KN[0],*KN[1:]),(-AN[0],*AN[1:])]
parts=[]
def wr(p,s=1):return s*(np.sin(p[...,1]*95+np.sin(p[...,0]*38)*1.6+p[...,2]*30)*.5+np.sin(p[...,1]*51-p[...,0]*60)*.5)
def add(name,f,lo,hi,h,col,w):
    lo=np.array(lo,float);hi=np.array(hi,float);n=np.ceil((hi-lo)/h).astype(int)+1
    G=np.stack(np.meshgrid(*[lo[i]+np.arange(n[i])*h for i in range(3)],indexing='ij'),-1);V=f(G)
    v,t,_,_=marching_cubes(V,0);v=lo+v*h;e=.0012
    N=np.stack([f(v+np.eye(3)[i]*e)-f(v-np.eye(3)[i]*e) for i in range(3)],-1);N/=L(N,axis=1,keepdims=True)+1e-9
    a,b,c=v[t[:,0]],v[t[:,1]],v[t[:,2]]
    if (np.cross(b-a,c-a)*N[t[:,0]]).sum()<0:t=t[:,::-1]
    C=np.broadcast_to(np.array(col(v) if callable(col) else col,float),v.shape);W=np.zeros((len(v),13));
    for k,x in w(v).items():W[:,k]+=x
    ix=np.argsort(-W,1)[:,:4];ww=np.take_along_axis(W,ix,1);ww/=ww.sum(1,keepdims=True);parts.append((name,v,N,C,ix,ww,t));print(name,len(v),len(t))
rig=lambda k:(lambda v:{k:np.ones(len(v))})
def warm(v):
    s=v[:,0]>0;d=np.array(EL)-np.array(SH);q=mir(v);u=((q-np.array(EL))@d)/(d@d)**.5;f=ss(-.035,.035,u);o={}
    for a,b,m in((3,4,s),(5,6,~s)):o[a]=(1-f)*m;o[b]=f*m
    return o
def wleg(v,foot=False):
    r=ss(-.02,.02,v[:,0]);up=ss(.50,.405,v[:,1]);kn=ss(.285,.205,v[:,1]);ft=ss(.115,.075,v[:,1]) if foot else 0*r;o={0:1-up}
    for a,m in((7,r),(10,1-r)):o[a]=up*m*(1-kn);o[a+1]=up*m*kn*(1-ft);o[a+2]=up*m*kn*ft
    return o
wtor=lambda v:(lambda f:{0:1-f,1:f})(ss(.46,.60,v[:,1]))
mixc=lambda a,b,t:np.array(a)+(np.array(b)-np.array(a))*t[:,None]
# 피부: 머리
SK=(.93,.66,.51)
def head(p):
    q=mir(p);d=ell(p,(0,1.0,0),(.163,.166,.158));d=smin(d,ell(q,(.066,.945,.062),(.082,.070,.078)),.05);d=smin(d,ell(p,(0,.895,.070),(.058,.042,.052)),.045)
    d=smax(d,-ell(q,(.0625,1.0,.168),(.046,.044,.030)),.022);d=smin(d,ell(p,(0,.962,.158),(.017,.0145,.019)),.018)
    ear=smax(ell(q,(.162,.975,-.005),(.021,.037,.027)),-ell(q,(.181,.975,.006),(.012,.022,.015)),.008);d=smin(d,ear,.012)
    d=smin(d,cap(p,(0,.80,-.012),(0,.90,-.008),.050,.052),.03)
    mx=p[...,0];my=p[...,1]-(.908+7*mx**2);d=smax(d,-(L(np.stack([mx*.26,my*1.0,(p[...,2]-.139)*.55],-1),axis=-1)-.0088),.007);return d
def hcol(v):
    q=mir(v);c=np.tile(np.array(SK),(len(v),1));k=np.exp(-((L(q-np.array([.093,.942,.12]),axis=1)/.036)**2));c=c+(np.array([.95,.40,.34])-c)*(k*.55)[:,None]
    k=np.exp(-((L(v-np.array([0,.962,.176]),axis=1)/.02)**2));c=c+(np.array([.95,.47,.38])-c)*(k*.35)[:,None]
    k=np.exp(-((L(q-np.array([.17,.975,0]),axis=1)/.028)**2));c=c+(np.array([.93,.45,.36])-c)*(k*.4)[:,None]
    m=ss(.010,.004,np.abs(v[:,1]-(.908+7*v[:,0]**2)))*ss(.040,.033,np.abs(v[:,0]))*(v[:,2]>.10);return c+(np.array([.62,.20,.19])-c)*(m*.9)[:,None]
add('skin',head,(-.20,.79,-.18),(.20,1.18,.20),.0066,hcol,lambda v:(lambda f:{1:1-f,2:f})(ss(.83,.88,v[:,1])))
# 눈
EC=(.0625,.998,.1235)
def ecol(v):
    q=mir(v);d=q-np.array(EC);r=np.hypot(d[:,0]+.003,d[:,1]);c=np.full(v.shape,.96);ir=mixc((.16,.075,.03),(.42,.22,.09),ss(.012,.0245,r)*(d[:,1]<.004));c=c+(ir-c)*ss(.0265,.0245,r)[:,None]
    c=c*(1-.96*ss(.0140,.0125,r))[:,None];c*=(.62+.38*ss(.036,.020,d[:,1]))[:,None]
    g=np.maximum(ss(.0082,.0068,np.hypot(v[:,0]-np.sign(v[:,0])*EC[0]-.010,d[:,1]-.011)),.6*ss(.0045,.0035,np.hypot(v[:,0]-np.sign(v[:,0])*EC[0]+.010,d[:,1]+.011)));return c+(1.6-c)*(g*(d[:,2]>0))[:,None]
add('eye',lambda p:ell(mir(p),EC,(.0385,.0415,.037)),(-.11,.95,.08),(.11,1.05,.17),.0042,ecol,rig(2))
def brow(p):
    q=mir(p);d=cap(q,(.034,1.052,.158),(.072,1.060,.147),.0058,.0066);d=smin(d,cap(q,(.072,1.060,.147),(.100,1.049,.127),.0066,.003),.006)
    for a,b in(((.030,1.018,.158),(.050,1.036,.160)),((.050,1.036,.160),(.075,1.037,.155)),((.075,1.037,.155),(.101,1.017,.138))):d=np.minimum(d,cap(q,a,b,.0038))
    return smin(d,cap(q,(.101,1.017,.138),(.110,1.024,.134),.0034,.0012),.003)
add('hair',brow,(-.13,1.0,.10),(.13,1.08,.18),.0030,(.11,.065,.045),rig(2))
# 머리카락: 안전모 아래로 나오는 단발과 앞머리
def hair(p):
    x,y,z=p[...,0],p[...,1],p[...,2];th=np.arctan2(x,z);st=.0045*np.sin(th*46+y*26)+.0028*np.sin(th*83-y*41)
    fl=1+.10*ss(.98,.90,y);o=ell(np.stack([x/fl,y,z/fl],-1),(0,1.005,-.012),(.184,.182,.182))+st;bot=.892+.016*np.abs(np.sin(th*7))+.010*np.sin(th*15);d=smax(o,-ell(p,(0,1.0,-.0),(.158,.168,.152)),.008);d=smax(d,bot-y,.014)
    fr=1.062+.016*np.abs(np.sin(th*9+.6))-.02*ss(.35,.75,np.abs(th));side=ss(.72,.92,np.abs(th));cut=fr*(1-side)+.80*side;return smax(d,np.where(z>-.02,cut-y,-1.),.010)
add('hair',hair,(-.23,.86,-.23),(.23,1.21,.21),.0085,lambda v:mixc((.10,.058,.04),(.21,.12,.075),.5+.5*np.sin(np.arctan2(v[:,0],v[:,2])*46+v[:,1]*26)),rig(2))
# 안전모
def helm(p):
    r=rotx(p,(0,1.062,-.006),-.10);y=r[...,1];d=ell(r,(0,0,0),(.202,.176,.216));d=np.abs(d+.010)-.010;d=smax(d,-y,.004)
    for a,w in((0,.017),(.062,.010),(-.062,.010)):d=smin(d,np.maximum(ell(r,(0,0,0),(.210,.186,.224)),np.maximum(np.abs(r[...,0]-a)-w,-y+.02)),.009)
    k=ell(r*np.array([1,0,1]),(0,0,.0),(.218,1,.236));br=np.maximum(np.abs(y-.001)-.005,k);vis=np.maximum(np.abs(y+.004+(r[...,2]-.2)*.10)-.005,ell(r*np.array([1,0,1]),(0,0,.075),(.182,1,.222)));vis=np.maximum(vis,-r[...,2]+.02)
    inn=ell(r*np.array([1,0,1]),(0,0,0),(.192,1,.206));return smin(d,smax(smin(br,vis,.008),-inn,.004),.007)
add('helmet',helm,(-.24,1.0,-.27),(.24,1.27,.33),.0088,(1,1,1),rig(2))
add('black',lambda p:np.minimum(cap(mir(p),(.181,1.05,.03),(.118,.892,.088),.0055),cap(mir(p),(.118,.892,.088),(0,.858,.108),.0055)),(-.21,.84,0),(.21,1.08,.13),.0045,(.05,.05,.055),rig(2))
# 후드티
def hood(p):
    d=ell(p,(0,.63,0),(.142,.185,.112));d=smin(d,ell(p,(0,.735,-.004),(.128,.075,.086)),.05);d=smin(d,ell(p,(0,.50,.004),(.140,.055,.112)),.04)
    h=smax(ell(p,(0,.800,-.075),(.118,.062,.082)),-ell(p,(0,.845,-.045),(.084,.055,.066)),.02);h=smin(h,cap(mir(p),(.082,.808,-.035),(.030,.778,.082),.026,.022),.03);d=smin(d,h,.022);return d+.0028*wr(p)
CR=(.93,.89,.80)
add('cloth',hood,(-.18,.42,-.19),(.18,.88,.15),.0105,CR,wtor)
def slv(p):
    q=mir(p);d=smin(cap(q,(.105,.742,0),EL,.055,.050),cap(q,EL,WR,.050,.044),.02);d=d+.0034*wr(p*1.1);W=np.array(WR);D=(W-np.array(EL));D/=L(D);u=(q-W)@D;d=smax(d,u-.0,.01);return smin(d,cap(q,W-D*.004,W+D*.020,.036,.034)+.0012*np.sin(np.arctan2(q[...,2]-W[2],q[...,0]-W[0])*22),.006)
add('cloth',slv,(-.33,.42,-.09),(.33,.83,.10),.0098,CR,warm)
# 손 (작업 장갑)
def hand(p):
    q=mir(p);W=np.array(WR);d=ell(q,W+np.array([.020,-.052,.006]),(.026,.036,.034))
    for i,z in enumerate((-.020,-.0065,.007,.020)):a=W+np.array([.024,-.074,.006+z]);d=smin(d,cap(q,a,a+np.array([.004,-.030+abs(i-1.4)*.004,.004]),.0098,.0088),.007)
    a=W+np.array([.012,-.044,.032]);return smin(d,cap(q,a,a+np.array([-.004,-.026,.020]),.0112,.0095),.009)
add('glove',hand,(-.34,.33,-.05),(.34,.49,.11),.0068,(.96,.52,.16),lambda v:{4:(v[:,0]>0)*1.,6:(v[:,0]<=0)*1.})
# 멜빵바지
def pant(p):
    q=mir(p);d=ell(p,(0,.455,0),(.138,.078,.112));g=smin(cap(q,HP,KN,.080,.069),cap(q,KN,(.076,.135,0),.069,.040),.02);d=smin(d,g,.03);d=smax(d,.118-q[...,1],.012);d=smin(d,cap(q,(.076,.126,0),(.076,.140,0),.040)*1.0,.004);return d+.0036*wr(p*np.array([1,1.15,1]))
DN=(.10,.19,.34)
add('denim',pant,(-.18,.05,-.14),(.18,.56,.14),.0108,lambda v:mixc(DN,(.23,.36,.53),.55*np.exp(-((v[:,1]-.25)/.05)**2)*(v[:,2]>.02)+.25*ss(.15,.115,v[:,1])),wleg)
bib=lambda p:smax2(np.abs(hood(p)-.002)-.0105,rbox(p,(0,.60,.10),(.078,.085,.09),.018))
def strap(p):q=mir(p);return smax2(np.abs(hood(p)-.002)-.0100,np.abs(q[...,0]-.066+.02*ss(.6,.8,p[...,1]))-.015+1*(p[...,1]<.5)+1*(p[...,1]>.80))
add('denim',lambda p:np.minimum(bib(p),strap(p)),(-.13,.47,-.16),(.13,.83,.16),.0062,DN,wtor)
add('metal',lambda p:np.minimum(cap(mir(p),(.060,.665,.106),(.060,.665,.114),.011),1),(-.09,.64,.08),(.09,.69,.14),.004,(.86,.72,.36),wtor)
# 장화
def boot(p):
    q=mir(p);d=cap(q,(.076,.185,-.004),(.076,.075,-.006),.064,.056);d=smin(d,ell(q,(.080,.046,.040),(.055,.048,.094)),.04);d=smax(d,q[...,1]-.182,.006);d=smax(d,-cap(q,(.076,.24,-.004),(.076,.150,-.004),.044),.006);d=smax(d,.004-q[...,1],.01)
    return smin(d,L(np.stack([np.hypot(q[...,0]-.076,q[...,2]+.004)-.062,q[...,1]-.178],-1),axis=-1)-.007,.004)
add('boot',boot,(-.16,-.01,-.09),(.16,.20,.16),.0082,(.97,.70,.10),lambda v:(lambda s,f:{8:s*(1-f),9:s*f,11:(1-s)*(1-f),12:(1-s)*f})((v[:,0]>0)*1.,ss(.125,.075,v[:,1])))
add('black',lambda p:np.maximum(ell(mir(p)*np.array([1,0,1]),(.080,0,.036),(.061,1,.103)),np.abs(p[...,1]-.007)-.010),(-.16,-.01,-.09),(.16,.03,.16),.0062,(.12,.10,.09),lambda v:{9:(v[:,0]>0)*1.,12:(v[:,0]<=0)*1.})
# 배낭
def bag(p):
    d=rbox(p,(0,.635,-.160),(.098,.118,.052),.045);d=smin(d,rbox(p,(0,.590,-.212),(.070,.052,.022),.02),.010);d=smin(d,np.maximum(ell(p,(0,.735,-.165),(.105,.035,.062)),-p[...,1]+.70),.010);d=smin(d,cap(p,(-.022,.770,-.13),(.022,.770,-.13),.008),.006);return d+.0016*wr(p)
add('pack',bag,(-.13,.49,-.25),(.13,.80,-.09),.0098,(1,1,1),wtor)
def pst(p):q=mir(p);return smax2(np.abs(hood(p)-.005)-.0125,np.maximum(np.abs(q[...,0]-.098)-.013,np.maximum(.55-p[...,1],p[...,1]-.80)))
add('pack',pst,(-.14,.53,-.16),(.14,.83,.15),.0064,(.8,.8,.8),wtor)
def refl(p):return np.maximum(np.abs(bag(p)-.0015)-.002,np.abs(p[...,1]-.668)-.011)
add('reflect',refl,(-.13,.64,-.25),(.13,.70,-.09),.0046,(.9,.93,.95),wtor)
buf=b'';meta=[];lo,sc=-.4,1.8
for n,v,N,C,ix,w,t in parts:
    m={'m':n,'v':len(v),'i':t.size,'o':len(buf)};buf+=np.round((v-lo)/sc*65535).astype('<u2').tobytes()+np.round(N*127).astype('i1').tobytes()+np.round(clip(C,0,1)*255).astype('u1').tobytes()+ix.astype('u1').tobytes()+np.round(w*255).astype('u1').tobytes();buf+=b'\0'*(-len(buf)%4);m['io']=len(buf);buf+=t.astype('<u2' if len(v)<65536 else '<u4').tobytes();buf+=b'\0'*(-len(buf)%4);meta.append(m)
json.dump({'lo':lo,'sc':sc,'joints':J,'parts':meta,'data':base64.b64encode(buf).decode()},open('/home/claude/game/kid.json','w'));print('total tris',sum(len(p[6]) for p in parts),len(buf))
