import numpy as np,cv2
rs=np.random.RandomState(8);N=512;Y,X=(np.mgrid[0:N,0:N]+.5)/N
def puff(n,seed):
    r=np.random.RandomState(seed);P=(np.stack(np.meshgrid(np.arange(n),np.arange(n)),-1).reshape(-1,2)+r.rand(n*n,2)*.9)/n;S=.65+r.rand(n*n)*.6;o=np.zeros((N,N))
    for p,s in zip(P,S):
        dx=np.abs(X-p[0]);dx=np.minimum(dx,1-dx);dy=np.abs(Y-p[1]);dy=np.minimum(dy,1-dy);d=(dx*dx+dy*dy)*n*n/(s*s)
        o=np.maximum(o,np.sqrt(np.clip(1-d*.8,0,1))*s/1.25)
    return o
b=lambda a,s:cv2.GaussianBlur(np.pad(a,64,mode='wrap'),(0,0),s)[64:-64,64:-64]
big=b(puff(4,1),9);mid=b(puff(9,2),3);sm=b(puff(20,3),1.4);f=b(puff(42,4),.8)
R=big*.55+mid*.30+sm*.15;G=mid*.4+sm*.35+f*.25
n=lambda a:(a-a.min())/(a.max()-a.min())*255
cv2.imwrite('game/cloud.png',np.dstack([n(b(G,1)),n(G),n(R)]).astype('u1'))
