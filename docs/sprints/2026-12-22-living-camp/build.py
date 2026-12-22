import numpy as np, json, base64, random, sys
from PIL import Image, ImageFilter
from scipy import ndimage as nd
C='../art/cut/'
def load(n): return Image.open(C+n+'.webp').convert('RGBA')
ss=lambda a,b,x: np.clip((x-a)/(b-a),0,1)**2*(3-2*np.clip((x-a)/(b-a),0,1))
# name, x, base y, height, flip, extra class
L=dict(
 wide=dict(W=1440,H=900,s=.829,ox=-76,oy=0,fire=(812,712),R=300,objs=[
  ('willow',306,640,452,0,'tree'),('pine',540,596,424,0,'tree'),('oak',790,590,382,0,'tree'),('birch',1022,606,436,0,'tree'),('cherry',1236,694,430,0,'tree'),
  ('badger',404,686,100,0,'pal'),('heron',116,742,150,0,'pal'),('frog',348,770,56,0,'pal'),('rabbit',966,640,82,1,'pal'),
  ('hedgehog',1392,648,50,1,'pal'),('owl',1154,722,106,1,'pal'),('taper-sitting',622,716,262,0,'taper'),('campfire',812,718,168,0,'fire'),
  ('fox',900,776,62,1,'pal'),('deer',1022,804,142,1,'pal')]),
 phone=dict(W=390,H=844,s=.72,ox=-338,oy=18,fire=(280,642),R=165,objs=[
  ('willow',32,578,212,0,'tree'),('pine',90,534,292,0,'tree'),('oak',204,526,192,0,'tree'),('birch',290,540,300,0,'tree'),('cherry',352,594,186,0,'tree'),
  ('badger',46,606,54,0,'pal'),('heron',28,690,84,0,'pal'),('frog',94,702,32,0,'pal'),('rabbit',212,594,36,1,'pal'),
  ('hedgehog',168,704,32,0,'pal'),('owl',350,652,76,1,'pal'),('taper-sitting',162,646,146,0,'taper'),('campfire',280,646,94,0,'fire'),
  ('fox',240,694,36,0,'pal'),('deer',322,722,82,1,'pal')]))
def night(rgb):
  l=rgb@np.array([.3,.59,.11]); g=l[...,None]*.5+rgb*.5
  return g*np.array([.30,.335,.52])+np.array([9,11,30])
def warm(rgb): return np.clip(rgb*np.array([1.10,.96,.74])+np.array([10,4,0]),0,255)
WHO={}
def relight(n,x,by,h,flip,fire,R,k):
  im=load(n); w=round(im.width*h/im.height); K=2
  S=im.resize((w*K,round(h*K)),Image.LANCZOS)
  if im.height<h*K: S=S.filter(ImageFilter.UnsharpMask(2.2,110,2))
  if flip: S=S.transpose(0)
  a=np.asarray(S).astype(float); rgb=a[...,:3]; al=a[...,3]/255
  al=ss(.25,.8,al) if im.height<h*K else al
  H,W=al.shape; yy,xx=np.mgrid[0:H,0:W]
  X=x-w/2+xx/K; Y=by-h+yy/K; fx,fy=fire; ly=fy-(24 if R>200 else 12)
  dx,dy=fx-X,ly-Y; d=np.hypot(dx,dy)
  fall=1/(1+(d/R)**2.2)
  # rounded form: outward normals from the silhouette, plus drawn detail
  b=nd.gaussian_filter(al,W*.07); gy,gx=np.gradient(b); m=np.hypot(gx,gy)+1e-6; nrm=np.clip(m/m.max()*2.2,0,1)
  lam=(-gx/m*dx-gy/m*dy)/(d+1e-6)*nrm
  lum=(rgb@np.array([.3,.59,.11]))/255
  det=(lum-nd.gaussian_filter(lum*al,W*.03)/(nd.gaussian_filter(al,W*.03)+1e-3))
  side=np.clip((X-x)*np.sign(fx-x)/(w/2),-1,1)*min(1,abs(fx-x)/(R*.5))
  v=fall*(.78+.5*lam+.34*side)+det*.42*fall
  st=.30*ss(.13,.19,v)+.34*ss(.30,.36,v)+.30*ss(.52,.58,v)   # inked steps
  lit=np.clip(st*.72+np.clip(v,0,1)*.34,0,1)[...,None]
  # warm rim on the near edge
  tr=n in('willow','pine','oak','birch','cherry'); r=(1.3 if tr else 2)*K if R>200 else (.8 if tr else 1.2)*K; ux,uy=(fx-x),(ly-(by-h/2)); q=np.hypot(ux,uy)+1e-6; ux/=q; uy/=q
  sh=nd.shift(al,(-uy*r,-ux*r),order=1)
  rim=np.clip(al-sh,0,1)*ss(.08,.45,fall)*(.62 if tr else .9 if n!='campfire' else .5)
  # faint moon edge from above on the far side
  mr=np.clip(al-nd.shift(al,(1.2*K,ux*1.2*K),order=1),0,1)*.35*(1-ss(.1,.5,fall))
  out=night(rgb)*(1-lit)+warm(rgb)*lit
  out=out*(1-rim[...,None])+np.array([255,178,88] if tr else [255,200,115])*rim[...,None]
  out=out*(1-mr[...,None])+np.array([128,140,205])*mr[...,None]
  res=np.dstack([np.clip(out,0,255),al*255]).astype('uint8')
  f=f'lit/{k}-{n}.webp'; Image.fromarray(res).save(f,quality=88)
  return w,f,Image.fromarray((al*255).astype('uint8')).resize((w,round(h)))
def shadow(can,A,x,by,h,w,fire,n):
  dx,dy=x-fire[0],(by-fire[1]); q=np.hypot(dx,dy*2)+1e-6
  tree=h>w*0 and n in('willow','pine','oak','birch','cherry')
  sl=h*(.8 if tree else 1.15); sx=dx/q*sl; sy=dy*2/q*sl*.42
  if abs(sy)<h*.13: sy=h*.13*(1 if by>=fire[1]-30 else -1)
  # out->in
  M=(1,-sx/sy,w/2-x+by*sx/sy, 0,-h/sy,h+by*h/sy)
  im=A.transform(can.shape[::-1],Image.AFFINE,M,Image.BILINEAR)
  s=np.asarray(im)/255.; yy=np.mgrid[0:can.shape[0],0:1][0]
  t=np.clip((yy-by)/sy,0,1); return s*(1-.75*t)
D=Image.open('_day.png'); Nt=Image.open('_night.png')
da=np.asarray(D).astype(float)
sky=(np.abs(da-np.array([252,231,203])).max(-1)<26); lab,_=nd.label(sky); sky=np.isin(lab,[lab[5,900]])
skyA=nd.gaussian_filter(sky.astype(float),.8)
out={}
for k,P in L.items():
  W,H=P['W'],P['H']; s=P['s']; K2=1.5 if k=='wide' else 2
  # crop world to view
  def view(im,mode): return im.transform((round(W*K2),round(H*K2)),Image.AFFINE,(1/s/K2,0,-P['ox']/s,0,1/s/K2,-P['oy']/s),Image.BICUBIC)
  alpha=Image.fromarray(((1-skyA)*255).astype('uint8'))
  n_=view(Nt,0); d_=view(D,0); al=np.asarray(view(alpha,0))/255.
  yy,xx=np.mgrid[0:n_.height,0:n_.width]/K2; fx,fy=P['fire']; R=P['R']
  hor=600*s+P['oy']
  g=np.asarray(d_).astype(float); lum=g@np.array([.3,.59,.11])/255; det=lum-nd.gaussian_filter(lum,14*K2)
  dist=np.hypot((xx-fx)/(R*1.42),np.where(yy>fy,(yy-fy)/(R*.62),(yy-fy)/(R*.78)))
  v=1/(1+dist**2.3)+det*.34/(1+dist)
  v*=np.where(yy<hor,.35+.65*np.exp(-(hor-yy)/(R*.55)),1)
  m=.26*ss(.16,.21,v)+.26*ss(.33,.38,v)+.24*ss(.55,.6,v)
  m=np.clip(m*.72+np.clip(v,0,1)*.42,0,1)*ss(.06,.16,v)
  edge=1
  if k=='phone':
    bot=1086*s+P['oy']; edge=1-ss(bot-60,bot-4,yy)
  Image.fromarray(np.dstack([np.asarray(n_),(al*255*edge)]).astype('uint8')).save(f'lit/{k}-bgn.webp',quality=86)
  Image.fromarray(np.dstack([warm(g),(al*m*255*edge)]).astype('uint8')).save(f'lit/{k}-bgd.webp',quality=86)
  can=np.zeros((H,W)); objs=[]
  for n,x,by,h,fl,c in P['objs']:
    w,f,A=relight(n,x,by,h,fl,P['fire'],R*1.18,k)
    if n not in('campfire','heron'):
      can=np.maximum(can,.66*shadow(can,A,x,by,h,w,P['fire'],n))
    yy1,xx1=np.mgrid[0:H,0:W]; tr=c=='tree'
    rr=np.hypot((xx1-x)/(w*(.42 if tr else .5)),(yy1-by+(h*.035 if tr else 2))/(h*.05 if tr else max(5,h*.09)))
    can=np.maximum(can,(.62 if n!='heron' else .25)*(1-ss(.5,1.1,rr)))
    objs.append(dict(n=n,x=x,y=by,h=h,w=w,f=f,c=c,flip=fl))
  can=nd.gaussian_filter(can,1.3)*ss(hor-40,hor+15,np.mgrid[0:H,0:W][0])
  Image.fromarray(np.dstack([np.full((H,W),7),np.full((H,W),8),np.full((H,W),24),can*255]).astype('uint8')).save(f'lit/{k}-sh.webp',quality=85)
  out[k]=dict(W=W,H=H,s=s,ox=P['ox'],oy=P['oy'],fire=P['fire'],hor=hor,objs=objs)
# dark near plants
for n in ('fern-1','fern-2','grass','bush'):
  im=load(n); a=np.asarray(im.resize((im.width*2,im.height*2),Image.LANCZOS)).astype(float); al=a[...,3]/255
  c=night(a[...,:3])*.42; rim=np.clip(al-nd.shift(al,(4,0),order=1),0,1)[...,None]*.5
  c=c*(1-rim)+np.array([214,132,72])*rim
  Image.fromarray(np.dstack([c,al*255]).astype('uint8')).save(f'lit/fg-{n}.webp',quality=85)
# task leaves, in light of their own
json.dump(out,open('scene.json','w'))
