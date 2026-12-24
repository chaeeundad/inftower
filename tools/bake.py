import cv2,numpy as np
D='/home/claude/dl/';O='/home/claude/game/';N=1024
rs=np.random.RandomState(4)
def sn(beta,sx=1,sy=1,lo=0,hi=1e9):
    """tileable spectral noise, 0..1, mean .5"""
    fy=np.fft.fftfreq(N)[:,None]*N*sy;fx=np.fft.rfftfreq(N)[None]*N*sx;f=np.sqrt(fx**2+fy**2);f[0,0]=1
    a=f**(-beta/2)*(f>lo)*(f<hi);a[0,0]=0
    z=np.fft.irfft2(a*np.exp(2j*np.pi*rs.rand(*a.shape)),s=(N,N));z/=z.std();return np.clip(z*.17+.5,0,1).astype('f4')
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def lay(*c):return np.array(c,'f4')[None,None]
def mx(a,b,t):return a+(b-a)*t[...,None]
def blur(a,s):
    k=int(s*4)|1;p=k;b=cv2.GaussianBlur(np.pad(a,p,mode='wrap'),(k,k),s);return b[p:-p,p:-p]
def out(n,rgb,h,ro,me,st,ao=None,rs_=512):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*st;dy=(np.roll(h,-1,0)-np.roll(h,1,0))*st;l=np.sqrt(dx*dx+dy*dy+1)
    nm=np.dstack([-dx/l,dy/l,1/l])*.5+.5
    if ao is None: ao=np.clip(1-(blur(h,8)-h)*2.2,.35,1)
    rgb=np.clip(rgb,0,255)*(.55+.45*ao[...,None])
    cv2.imwrite(O+n+'_c.jpg',rgb[...,::-1],[1,88]);cv2.imwrite(O+n+'_n.jpg',(nm*255)[...,::-1],[1,90])
    orm=np.dstack([ao,np.clip(ro,0.03,1),np.broadcast_to(me,(N,N))])*255
    cv2.imwrite(O+n+'_r.jpg',cv2.resize(orm.astype('f4'),(rs_,rs_),interpolation=cv2.INTER_AREA)[...,::-1],[1,88])
Y,X=np.mgrid[0:N,0:N].astype('f4')/N
line=lambda c,n,w:sm(w,w*.35,np.abs((c*n+.5)%1-.5)/n)
# --- 콘크리트
big=sn(2.6);mid=sn(1.8,lo=6);fine=sn(.6,lo=60);str_=sn(2,.07,1,lo=3)
crack=sm(.006,.0015,np.abs(sn(2.6,lo=2)-.5))*sm(.5,.64,sn(2.4,lo=1))
pit=sm(.80,.86,blur(sn(.2,lo=50,hi=260),1.1)*1.0+ (sn(2,lo=3)-.5)*.25)
seams=np.maximum(line(X,1,.0028),line(Y,1,.0028));sub=np.maximum(line(X,2,.0012),line(Y,2,.0012))*.35
hx=np.hypot((X*2)%1-.5,(Y*2)%1-.5)/2;hole=sm(.0125,.0095,hx);ring=sm(.02,.013,hx)-hole
g=136+(big-.5)*88+(mid-.5)*58+(fine-.5)*34-sm(.5,.85,str_)*46+sm(.55,.8,sn(2.2,lo=2))*20
c=g[...,None]*lay(1.0,.985,.95);c=mx(c,c*lay(.80,.74,.66),sm(.56,.8,sn(2.5,lo=1))*.55)
c=mx(c,lay(52,50,47),np.clip(crack*.75+seams*.6+sub*.4+hole*.92+pit*.55,0,1));c=mx(c,lay(120,80,52),ring*.35)
h=(mid-.5)*.35+(fine-.5)*.22-crack*.5-seams*.9-sub*.4-hole*2-pit*.75+ring*.1
out('concrete',c,h,.72+(mid-.5)*.3+(fine-.5)*.15-sm(.55,.8,big)*.16,0,5)
# --- 도장 강재 (바탕색 버전별)
def paint(n,col,chip,stripe=False,rough=.42):
    a=sn(2.3,lo=2);b=sn(1.5,lo=12);f=sn(.4,lo=90);v=sn(2,.05,1.0,lo=4)
    ch=sm(.0,.02,a*.62+b*.38-(1-chip));ed=sm(-.03,.0,a*.62+b*.38-(1-chip))-ch
    base=np.broadcast_to(lay(*col),(N,N,3)).copy()
    if stripe:
        s=((X+Y)*4)%1;base=mx(base,lay(24,24,26),sm(.0,.006,s)*sm(.5,.494,s))
    base=base*(.86+(b-.5)*.34+(f-.5)*.12+.1)[...,None];base=mx(base,lay(122,112,98),sm(.5,.8,sn(2.2,lo=2))*.33)
    ru=mx(np.broadcast_to(lay(104,56,30),(N,N,3)),lay(58,34,24),sm(.35,.65,b))*(.75+f*.5)[...,None]
    base=mx(base,ru,ch);base=mx(base,lay(112,62,34),sm(.6,.82,v)*(a>.5)*.45*(1-ch));base=mx(base,base*1.35+12,ed*.5)
    sc=sm(.012,.003,np.abs(sn(2.0,1,.10,lo=5)-.5))*sm(.6,.72,sn(2,lo=3));base=mx(base,lay(150,146,140),sc*.5*(1-ch))
    h=-ch*.8+ch*(f-.5)*1.3+(b-.5)*.1-sc*.2
    out(n,base,h,mx1(rough+(b-.5)*.3+(f-.5)*.1,.88,ch),np.clip(ch*.35+sc*.6,0,1),3.2)
mx1=lambda a,b,t:a+(b-a)*t
paint('red',(122,47,33),.355,rough=.5);paint('yellow',(206,140,24),.31);paint('hazard',(214,158,20),.33,True)
# --- 컨테이너 골판
a=sn(2.3,lo=2);b=sn(1.4,lo=12);v=sn(2,.05,1,lo=5);w=np.clip(np.sin(X*2*np.pi*10)*1.6,-1,1)
ch=sm(0,.02,a*.6+b*.4-.63);c=lay(34,78,104)*(.9+(b-.5)*.4)[...,None];c=mx(c,lay(98,54,32)*np.ones((N,N,1)),np.clip(ch+sm(.62,.85,v)*.45,0,1))
out('cont',c,w*1.7-ch*.4+(b-.5)*.1,.5+ch*.35+(b-.5)*.2,ch*.2,3)
# --- 체크무늬 철판
u=X*16;vv=Y*16;d=(np.floor(u)+np.floor(vv))%2;p=u%1-.5;q=vv%1-.5;l1=np.where(d>0,p+q,p-q);l2=np.where(d>0,p-q,p+q)
bar=sm(.17,.09,np.abs(l1))*sm(.62,.48,np.abs(l2));a=sn(2.2,lo=2);b=sn(1.3,lo=15);f=sn(.4,1,.2,lo=60);ru=sm(.56,.7,a*.6+b*.4)
g=118+(b-.5)*60+(f-.5)*36+bar*34;c=g[...,None]*lay(.98,1,1.02);c=mx(c,lay(108,68,42)*(.7+b*.6)[...,None],ru*.75*(1-bar*.6))
out('steel',c,bar*1.5+(b-.5)*.15,.34+(b-.5)*.35+ru*.4-bar*.08,.9-ru*.7,3.5)
# --- 거푸집 널판
P=4;pi=np.floor(Y*P);fy=(Y*P)%1;wv=np.zeros((N,N),'f4');off=(rs.rand(P)*N).astype(int);W1=sn(2.6,.35,1,lo=1);G=sn(1.0,1,.03,lo=20)
ring_=np.zeros((N,N),'f4');tone=np.zeros((N,N),'f4');kn=np.zeros((N,N),'f4')
for i in range(P):
    s=pi==i;w1=np.roll(W1,off[i],1);dd=np.abs(fy-.5+(w1-.5)*.5)*9
    for k in range(2):
        kx,ky=rs.rand(),.25+.5*rs.rand();rx=np.abs((X-kx+.5)%1-.5)*P;r=np.hypot(rx*.55,fy-ky);dd=dd+np.exp(-(r/.12)**2)*3;kn=np.maximum(kn,s*sm(.055,.035,r))
    ring_=np.where(s,.5+.5*np.sin(dd*5.5),ring_);tone=np.where(s,rs.rand()*.3-.15,tone)
gap=sm(.022,.010,np.minimum(fy,1-fy));Gg=np.roll(G,137,1)
c=mx(np.broadcast_to(lay(164,134,98),(N,N,3)),lay(112,82,54),ring_**2*.55+(Gg-.5)*.9);c=c*(1+tone+(sn(2.2,lo=2)-.5)*.5)[...,None]
c=mx(c,lay(70,42,24),kn*.85);gr=sm(.52,.78,sn(2.3,lo=2));c=mx(c,lay(128,124,116),gr*.62)
nail=np.zeros((N,N),'f4')
for nx in(.12,.62):nail=np.maximum(nail,sm(.03,.022,np.hypot(np.abs((X-nx+.5)%1-.5)*P,np.abs(fy-.5)-.3)))
c=mx(c,lay(74,62,54),nail);c=mx(c,lay(22,16,12),gap)
out('wood',c,-ring_*.16+(Gg-.5)*.7-gap*2.4-nail*.6+gr*.1,.74+(Gg-.5)*.3+gr*.1-kn*.2,nail*.4,4)
# --- 도시 외벽 두 종류
def facade(n,bay,flo,glass,wall,mg):
    u=(X*bay)%1;v=(Y*flo)%1;iu=np.floor(X*bay).astype(int);iv=np.floor(Y*flo).astype(int);R=rs.rand(flo,bay)[iv,iu];R2=rs.rand(flo,bay)[iv,iu]
    m=mg;win=sm(m[0],m[0]+.02,u)*sm(1-m[0],1-m[0]-.02,u)*sm(m[1],m[1]+.02,v)*sm(m[2],m[2]-.02,v)
    fr=np.maximum(sm(.03,.018,np.abs(u-.5)),sm(.022,.012,np.abs(v-(m[1]+.3*(m[2]-m[1])))))*win
    st=sn(2,.06,1,lo=3);f=sn(.8,lo=30);wl=lay(*wall)*(1+(sn(2.4,lo=1)-.5)*.3+(f-.5)*.2-sm(.5,.85,st)*.28)[...,None]
    gl=lay(*glass)*(.75+R*.5)[...,None];bl=(R2>.62)*sm(m[1]+(m[2]-m[1])*(.3+R*.6),m[1]+(m[2]-m[1])*(.3+R*.6)-.01,v);gl=mx(gl,lay(150,146,136),bl*.55)
    c=mx(wl,gl,win);c=mx(c,lay(60,63,66),fr);slab=line(Y,flo,.0025);c=mx(c,c*.6,slab)
    w=win*(1-fr);out(n,c,-win*1.2+fr*.6-slab*.4,.82-w*.76+w*bl*.25,w*(.85-bl*.6),2.2,rs_=1024)
facade('fac1',6,5,(74,92,104),(168,164,156),(.16,.18,.80));facade('fac2',8,6,(58,82,98),(82,86,90),(.05,.10,.94))
# --- 지면: 스캔 자갈 + 스캔 흙, 물웅덩이
tr=cv2.imread(D+'trail.jpg')[...,::-1].astype('f4');di=cv2.imread(D+'dirt_aerial_02.jpg')[...,::-1].astype('f4')
tl=tr.mean(2)/255;dl=di.mean(2)/255;m=sm(.42,.58,sn(2.4,lo=1)*.7+tl*.3)
c=mx(di*.95+(tr-tr.mean((0,1)))*.35,tr*.92,m)*lay(.92,.93,.95);h=(tl-blur(tl,14))*mx1(1.2,3.0,m)+m*.25
wet=sm(.60,.70,sn(2.7,lo=1)-.3*(h-h.mean()));c=mx(c,c*.42,wet);h2=h*(1-wet*.93)
out('ground',c,h2,.93-wet*.88,0,5,rs_=1024)
# --- 구름 밀도(타일)
cl=sn(2.9,lo=1);bi=1-np.abs(sn(2.3,lo=3)-.5)*4;cl=np.clip((cl*.75+bi*.25),0,1);cl=(cl-cl.min())/(cl.max()-cl.min());cv2.imwrite(O+'cloud.jpg',cv2.resize(cl*255,(512,512),interpolation=cv2.INTER_AREA),[1,92])
# --- 하늘: 실제 HDR -> 4K 확대 + 구름 결 보강, 압축 톤 인코딩
s=cv2.imread(D+'eve.hdr',-1)[...,::-1].copy();L=blur(s.mean(2),4);L[:40]=0;yy,xx=np.unravel_index(np.argmax(L),L.shape);u=(xx+.5)/1024;v=(yy+.5)/512
th=(u-.5)*2*np.pi;el=(.5-v)*np.pi;print('sun',u,v,'el',np.degrees(el),'dir',np.cos(el)*np.cos(th),np.sin(el),np.cos(el)*np.sin(th),'peak',s[yy,xx])
S=cv2.resize(np.pad(s,((0,0),(8,8),(0,0)),mode='wrap'),(4160,2048),interpolation=cv2.INTER_CUBIC)[:,32:-32];S=np.maximum(S,0)
lum=S.mean(2);sat=1-S.min(2)/np.maximum(S.max(2),1e-4);cm=sm(.42,.2,sat)
nz=np.tile(cv2.resize(sn(1.9,lo=8),(1024,1024)),(2,4))-.5;yy2=np.mgrid[0:2048,0:4096][0]/2048;up=sm(.5,.46,yy2)
S*=(1+nz*.55*cm*up*sm(20,3,lum))[...,None]
k=.42/np.median(s[100:230]);S*=k;print('k',k,'horizon',s[236:252].mean((0,1))*k,'zenith',s[:60].mean((0,1))*k,'low',s[300:].mean((0,1))*k)
E=np.sqrt(S/(1+S));cv2.imwrite(O+'sky.jpg',(E*255+(rs.rand(*E.shape)-.5))[...,::-1].clip(0,255),[1,88])
