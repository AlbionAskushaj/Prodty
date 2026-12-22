import numpy as np
from PIL import Image, ImageFilter
from collections import deque
C='../art/cut/'
def load(n): return np.array(Image.open(C+n+'.webp').convert('RGBA')).astype(float)
def save(a,n): Image.fromarray(np.clip(a,0,255).astype('uint8'),'RGBA').save('img/'+n+'.webp',quality=90,method=4)
def gm(v,stops):
    xs=[s[0] for s in stops]
    return np.stack([np.interp(v,xs,[s[1][k] for s in stops]) for k in range(3)],-1)
def night(a,mix=.12):
    l=a[...,:3]@[.35,.5,.15]; o=a.copy()
    m=gm(l,[(0,(12,12,30)),(35,(17,18,42)),(75,(36,41,80)),(120,(56,64,110)),(255,(104,116,166))])
    o[...,:3]=m*(1-mix)+a[...,:3]*mix*.6; return o
P={'rust':((122,40,34),(212,84,44)),'moss':((70,80,34),(152,160,60)),'gold':((160,88,26),(230,150,42)),
   'teal':((26,82,84),(84,160,140)),'rose':((126,54,76),(218,130,132))}
for i in range(1,7):
    a=load(f'clump-{i}'); v=a[...,0]
    save(night(a),f'clump-{i}-n')
    for c,(s,l) in P.items():
        o=a.copy(); o[...,:3]=gm(v,[(0,(24,16,20)),(45,(34,24,26)),(122,s),(208,l),(255,tuple(min(255,x*1.2) for x in l))]); save(o,f'clump-{i}-{c}'); q=night(a,0); d=gm(v,[(0,(10,10,28)),(45,(12,13,34)),(122,tuple(x*.36 for x in s)),(208,tuple(x*.44 for x in l)),(255,l)]); q[...,:3]=q[...,:3]*.6*[.86,1,1.12]+d*.55; save(q,f'clump-{i}-n{c}')
for n in ['trunk-right','trunk-broad','trunk-slender','taper-sitting','campfire','tent-cream','rocks','grass','fern-1','fern-2','bush','fox','hedgehog','owl']:
    a=load(n); save(a,n+'-l'); save(night(a),n+'-n')
# sky key: flood from the top on the cream
d=np.array(Image.open(C+'bg-forest-day.webp').convert('RGB')).astype(int); h,w,_=d.shape
ok=(np.abs(d-np.array(d[60,1000])).max(-1)<26)
seen=np.zeros((h,w),bool); q=deque([(60,1000)]); seen[60,1000]=1
while q:
    y,x=q.popleft()
    for yy,xx in((y+1,x),(y-1,x),(y,x+1),(y,x-1)):
        if 0<=yy<h and 0<=xx<w and ok[yy,xx] and not seen[yy,xx]: seen[yy,xx]=1;q.append((yy,xx))
seen|=ok&(np.arange(h)[:,None]<560)
al=np.array(Image.fromarray((~seen*255).astype('uint8')).filter(ImageFilter.GaussianBlur(.8)))
for k in('day','night'):
    b=Image.open(C+f'bg-forest-{k}.webp').convert('RGB'); b.putalpha(Image.fromarray(al)); b.save(f'img/bg-{k}.webp',quality=88)
