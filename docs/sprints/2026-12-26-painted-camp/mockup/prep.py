"""Cut the painted pieces to webp for the mock-up, relight the ground, and find places for leaves."""
import sys, json, os
from PIL import Image
import numpy as np
from scipy import ndimage as nd
S=sys.argv[1]; D=S+'/dl/'; M=S+'/mock/'
info={}
def clean(im):
    a=np.array(im.convert('RGBA')); al=a[...,3]; al[al>=240]=255; al[al<=8]=0; return Image.fromarray(a)
def put(im,name,h,q=86):
    im=im.crop(im.getchannel('A').point(lambda v:255 if v>24 else 0).getbbox()); s=h/im.height
    if s<1: im=im.resize((round(im.width*s),h),Image.LANCZOS)
    im.save(M+name+'.webp',quality=q); info[name]=[im.width,im.height]; return im
def sheet(path,rows,names,h,step=4):
    im=clean(Image.open(D+path)); a=np.array(im); lab,n=nd.label(nd.binary_dilation(a[::step,::step,3]>40,iterations=4)); size=nd.sum(lab>0,lab,range(1,n+1)); box=nd.find_objects(lab)
    big=np.argsort(-size)[:len(names)]; items=[]
    for i in big:
        ys,xs=(slice(b.start*step,b.stop*step) for b in box[i]); p=a[ys,xs].copy(); own=np.kron(lab[box[i]]==i+1,np.ones((step,step),bool))[:p.shape[0],:p.shape[1]]; p[...,3][~own]=0
        cy=(ys.start+ys.stop)/2; items.append((int(cy/a.shape[0]*rows),xs.start,Image.fromarray(p)))
    items.sort(key=lambda t:t[:2])
    for nme,(_,_,p) in zip(names,items): put(p,nme,h)
for t in ['stag','turtle-clean','library','waterfall','harbour','song']:
    n=t.replace('-clean',''); im=put(clean(Image.open(D+t+'.png')),'tree-'+n,900)
    a=np.array(im)[...,3]; H,W=a.shape; solid=nd.uniform_filter((a>200).astype(float),41)>.8
    pts=[]
    rng=np.random.default_rng(4)
    ys,xs=np.nonzero(solid[:int(H*.52)])
    order=rng.permutation(len(ys))
    for i in order:
        p=(xs[i]/W,ys[i]/H)
        if all((p[0]-q[0])**2*(W/H)**2+(p[1]-q[1])**2>.021 for q in pts): pts.append((round(float(p[0]),3),round(float(p[1]),3)))
        if len(pts)==9: break
    info['tree-'+n]+= [pts]
base=clean(Image.open(D+'resting.png')); bb=base.getchannel('A').point(lambda v:255 if v>24 else 0).getbbox()
for p in ('resting','speaking','sipping'):
    im=clean(Image.open(D+p+'.png')).crop(bb); im=im.resize((1100,round(1100*im.height/im.width)),Image.LANCZOS); im.save(M+p+'.webp',quality=88); info[p]=[im.width,im.height]
put(clean(Image.open(D+'fire.png')),'fire',520)
sheet('animals1.png',2,['owl','badger','deer','heron','fox','frog','hedgehog','rabbit'],300)
sheet('animals2.png',2,['mouse','raccoon','mole','squirrel','otter','bear','magpie','goose'],300)
sheet('near.png',1,['n-fern','n-star','n-mush','n-broad','n-grass'],520)
if os.path.exists(D+'bits.png'): sheet('bits.png',1,['flame-a','flame-b','flame-c','flame-s','leaf','blossom'],420)
for n in ('wide','phone'):
    im=Image.open(D+f'valley-{n}.png').convert('RGB'); im.save(M+f'valley-{n}.webp',quality=88)
    g=np.asarray(im).astype(np.float32)/255; l=(g@np.array([.3,.59,.11],np.float32))
    d=l-nd.gaussian_filter(l,24); v=np.clip(l*2.5+d*1.6+.10,0,1.15)[...,None]
    warm=v*np.array([1.0,.80,.40],np.float32)*.9+np.clip(g*1.5,0,1)*np.array([.3,.2,.2],np.float32)
    Image.fromarray((np.clip(warm,0,1)*255).astype(np.uint8)).save(M+f'lit-{n}.webp',quality=82)
json.dump(info,open(M+'info.json','w'))
print({k:v[:2] for k,v in info.items()})
