import numpy as np, json
from PIL import Image, ImageFilter
from scipy import ndimage as nd
S='../art/cut/'; O='art/'
def load(n,k=2):
    im=Image.open(S+n+'.webp').convert('RGBA')
    if k!=1: im=im.resize((round(im.width*k),round(im.height*k)),Image.LANCZOS).filter(ImageFilter.UnsharpMask(2,60,2))
    return np.asarray(im).astype(float)/255
def save(a,n,q=88): Image.fromarray((np.clip(a,0,1)*255).round().astype('uint8')).save(O+n+'.webp',quality=q)
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def relight(a,side,amt=1,s=7,base=.25,fall=.55,down=.5):
    """hard-stepped warm light from one side, night blue on the other"""
    rgb,al=a[...,:3],a[...,3]; H,W=al.shape
    h=nd.gaussian_filter(al,s); gy,gx=np.gradient(h); d=-(gx*side)-gy*down
    lum=rgb@[.3,.59,.11]
    lit=ss(.004,.012,d)                       # ink step
    x=np.linspace(0,1,W)[None,:]; near=x if side>0 else 1-x
    y=np.linspace(0,1,H)[:,None]
    prox=(1-fall)+fall*near; prox=prox*(.62+.38*y)
    l=np.clip((base+(1-base)*lit)*prox*amt,0,1)[...,None]
    night=rgb*[.23,.27,.46]+lum[...,None]*[.02,.035,.09]+[.012,.016,.045]
    warm=rgb*[1.28,.93,.60]+[.05,.018,0]
    rim=(ss(.022,.04,d)*prox*amt*.5)[...,None]
    out=night*(1-l)+warm*l+rim*np.array([.55,.27,.07])
    return np.dstack([out,al])
meta={}
import colorsys
def hsv(rgb):
    mx=rgb.max(-1);mn=rgb.min(-1);return (mx-mn)/np.maximum(mx,1e-3),mx
for name,side,tasks,tint in [('ember-low',1,3,None),('ember-tall',1,2,None),('ember-young',-1,1,None),('ember-curl',-1,2,None),('ember-fork',-1,3,None)]:
    a=load(name); rgb,al=a[...,:3],a[...,3]; s,v=hsv(rgb)
    H,W=al.shape
    m=((s>.30)&(v>.29) if name in('ember-curl','ember-young') else (s>.42)&(v>.33))&(al>.5)
    if name=='ember-curl': m&=~((rgb[...,0]>rgb[...,2]+.02)&(v<.42))
    if name=='ember-young': m&=~((v<.42)&(rgb[...,1]>rgb[...,2]-.01))
    lab,n=nd.label(m); sizes=nd.sum(m,lab,range(1,n+1)); boxes=nd.find_objects(lab)
    dist=nd.distance_transform_edt(m)
    leaf=[];seam=np.zeros_like(m)
    for i in range(n):
        c=lab[boxes[i]]==i+1; thick=dist[boxes[i]][c].max()
        col=rgb[boxes[i]][c].mean(0); orange=col[0]>.72 and .3<col[1]<.62 and col[2]<.4 and name!='ember-fork'
        fill=c.mean()
        if thick>4.6 and sizes[i]>130 and not (boxes[i][0].stop>H*.9 or (orange and thick<8 and fill<.28)): leaf.append(i)
        else: seam|=(lab==i+1)&(rgb[...,0]>.55)
    allleaf=np.isin(lab,[i+1 for i in leaf])
    allleaf=nd.binary_closing(np.pad(allleaf,6),iterations=4)[6:-6,6:-6]; grow=nd.binary_dilation(allleaf,iterations=3)&(al>.02)
    dark=(s<.36)&(v<.36)&(al>.5)
    bark=a.copy(); bk=grow&~(dark&~nd.binary_dilation(allleaf,iterations=1)); bark[...,3][bk]=0
    # seams go dark in the bark; the ember is its own breathing layer
    sg=nd.gaussian_filter(nd.binary_dilation(seam,iterations=1).astype(float),.8)[...,None]
    bark[...,:3]=bark[...,:3]*(1-sg)+np.array([.32,.13,.10])*sg
    save(relight(bark,side,1.0,6,.22),name+'-bark')
    st=nd.gaussian_filter(seam.astype(float),.7); e=np.dstack([np.full((H,W),1.),.52+.33*nd.gaussian_filter(seam.astype(float),2),np.full((H,W),.2),st]); save(e,name+'-seam')
    pad=60; seam=seam&~nd.binary_dilation(allleaf,iterations=4); g=np.pad(seam.astype(float),pad); g=np.clip(nd.gaussian_filter(g,5)*1.3+nd.gaussian_filter(g,20)*2.2,0,.9)
    save(np.dstack([np.ones_like(g),np.full_like(g,.42),np.full_like(g,.1),g])[::2,::2],name+'-glow')
    sil=np.pad(al,40); save(np.dstack([np.zeros(sil.shape+(3,)),nd.gaussian_filter(sil,9)])[::3,::3],name+'-cast')
    order=sorted(leaf,key=lambda i:-sizes[i]); L=[]
    owner=nd.distance_transform_edt(~allleaf,return_distances=False,return_indices=True); near=lab[owner[0],owner[1]]
    big=order[:14]
    for k,i in enumerate(order):
        sub=np.where((near==i+1)&grow)
        y0,y1,x0,x1=sub[0].min(),sub[0].max()+1,sub[1].min(),sub[1].max()+1
        p=a[y0:y1,x0:x1].copy(); mk=(near[y0:y1,x0:x1]==i+1)&grow[y0:y1,x0:x1]; p[...,3]*=mk
        body=nd.binary_fill_holes(mk&nd.binary_dilation(allleaf,iterations=2)[y0:y1,x0:x1]); p[...,3]=a[y0:y1,x0:x1,3]*np.clip(nd.gaussian_filter(body.astype(float),1.1)*1.5-.25,0,1)*(nd.binary_dilation(body,iterations=2))
        q=np.zeros((p.shape[0]+16,p.shape[1]+16,4)); q[8:-8,8:-8]=p
        dim=relight(q,side,.8,14,.5,.45); save(dim,f'{name}-l{k}')
        touch=nd.binary_dilation(lab==i+1,iterations=6 if sizes[i]<900 else 16)&dark; t=np.where(touch)
        ax,ay=(t[1].mean(),t[0].mean()) if len(t[0]) else (x0,y1); loose=not len(t[0])
        r=dict(x=(x0-8)/W,y=(y0-8)/H,w=q.shape[1]/W,ox=(ax-x0+8)/q.shape[1],oy=(ay-y0+8)/q.shape[0],size=float(sizes[i]),loose=bool(loose),task=False)
        L.append((r,q,k))
    # task leaves: biggest, kept apart from each other
    chosen=[]
    for r,q,k in L:
        if r['loose']: continue
        c=(r['x']+r['w']/2,r['y']); 
        if all(abs(c[0]-d[0])*W/H+abs(c[1]-d[1])>.17 for d in chosen) and len(chosen)<tasks:
            chosen.append(c); r['task']=True
            lum=(q[...,:3]@[.3,.59,.11])[...,None]
            br=q.copy(); br[...,:3]=np.clip(q[...,:3]*1.32+[.10,.07,.01]+lum*.12*np.array([1,.8,.3]),0,1); save(br,f'{name}-l{k}')
            p2=np.pad(q[...,3],70); hal=np.clip(nd.gaussian_filter(p2,9)*.45+nd.gaussian_filter(p2,24)*.7,0,1)
            col=q[...,:3][q[...,3]>.9].mean(0); col=col/col.max()*.75+np.array([1,.7,.3])*.35
            save(np.dstack([np.broadcast_to(np.clip(col,0,1),hal.shape+(3,)),hal])[::2,::2],f'{name}-h{k}')
            r['hw']=(q.shape[1]+140)/W; r['hx']=r['x']-70/W; r['hy']=r['y']-70/H
    meta[name]=dict(ar=W/H,W=W,H=H,leaves=[r for r,_,_ in L]); print(name,len(L),len(chosen))
# people, tents, creatures
for n,side,amt,base in [('taper-sitting',1,1,.62),('tent-rust',-1,.62,.3),('tent-cream',1,.62,.3),('fox',-1,1,.5),('owl',1,.85,.4),('rabbit',1,.9,.4),('heron',1,.55,.25),('deer',-1,.9,.4),('bunting',-1,.7,.4)]:
    a=load(n,1 if n[0]=='t' and n[1]=='a' else 1.6); o=relight(a,side,amt,7,base,.45); save(o,n)
    sil=np.pad(a[...,3],30); save(np.dstack([np.zeros(sil.shape+(3,)),nd.gaussian_filter(sil,7)])[::2,::2],n+'-cast'); meta[n]=dict(ar=a.shape[1]/a.shape[0])
a=load('campfire',1.2); rgb=a[...,:3]; H,W=a.shape[:2]
y=np.linspace(0,1,H)[:,None,None]; dx=abs(np.linspace(-1,1,W))[None,:,None]
k=np.clip(1.15-abs(y-.78)*1.0-dx*.35,.12,1); o=(rgb*[.25,.28,.45])*(1-k)+(rgb*[1.35,.95,.6]+[.06,.02,0])*k; save(np.dstack([o,a[...,3]]),'campfire'); meta['campfire']=dict(ar=W/H)
for n in ['fern-1','fern-2','grass','bush','rocks']:
    a=load(n,2); al=a[...,3]; lum=a[...,:3]@[.3,.59,.11]
    for sd,t in ((1,'r'),(-1,'l')):
        h=nd.gaussian_filter(al,5); gy,gx=np.gradient(h); d=-gx*sd+gy*.9
        rim=ss(.012,.03,d)[...,None]
        o=np.array([.018,.022,.05])+lum[...,None]*[.035,.05,.10]; o=o+rim*np.array([.40,.17,.05])*(.35+lum[...,None])
        save(np.dstack([o,al]),f'{n}-{t}')
    meta[n]=dict(ar=al.shape[1]/al.shape[0])
# the giants
t=load('taper-sitting',1)[...,3]; H,W=t.shape; t[int(.58*H):int(.683*H),int(.70*W):int(.80*W)]=0
P=60
for n,al in (('giant',t),('guest',load('apprentice',.8)[...,3])):
    al=np.pad(al,P)
    meta[n]=dict(ar=al.shape[1]/al.shape[0],pad=P/al.shape[0],padx=P/al.shape[1])
    for sfx,b in (('',4.5),('-soft',16)): 
        g=nd.gaussian_filter(al,b)
        hh=g.shape[0]; g=g*(1-.5*ss(.76,.95,np.arange(hh)/hh))[:,None]
        save(np.dstack([np.broadcast_to([.045,.05,.15],g.shape+(3,)),g]),n+sfx)
# mist and ground, taken apart
d=np.asarray(Image.open(S+'bg-mist-day.webp').convert('RGB')).astype(float)/255; H,W=d.shape[:2]
lum=d@[.3,.59,.11]; yy=np.arange(H)[:,None]
top=np.array([np.argmax(lum[int(.695*H):,x]<.5)+int(.695*H) for x in range(W)]); top=nd.gaussian_filter1d(nd.median_filter(top.astype(float),31),9)
gm=ss(-3,2.5,yy-top[None,:]+3)
cloud=ss(.30,.42,nd.gaussian_filter(lum,.8)); cloud=np.maximum(cloud,ss(.41*H,.45*H,yy*np.ones((1,W))))*(1-ss(0,2,yy-top[None,:]-6))
print('horizon',top.min()/H,top.max()/H)
L=lum[...,None]
night=np.stack([.05+.21*lum**1.3,.06+.235*lum**1.25,.16+.40*lum**1.1],-1)
fire=np.stack([.32+.84*lum**1.4,.11+.70*lum**2,.11+.28*lum**2.5],-1)
y1=int(H*.76)
save(np.dstack([night,cloud])[:y1],'mist-night'); save(np.dstack([fire,cloud])[:y1],'mist-fire')
meta['mist']=dict(ar=W/y1); g0=int(H*.70)
gn=np.stack([.02+.115*lum,.03+.15*lum,.075+.255*lum],-1); gd=d*[1.62,1.10,.58]+[.10,.03,0]
save(np.dstack([gn,gm])[g0:],'ground-night'); save(np.dstack([gd,gm])[g0:],'ground-fire')
meta['ground']=dict(ar=W/(H-g0),h=(top.mean()-g0)/(H-g0))
open('art/meta.js','w').write('const META='+json.dumps(meta))
