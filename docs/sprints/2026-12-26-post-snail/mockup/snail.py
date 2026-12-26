import sys,numpy as np
from PIL import Image
from scipy import ndimage as nd
S=sys.argv[1]; a=np.array(Image.open(S+'/dlsnail/snail.png').convert('RGBA')); print(a.shape)
a[...,3][a[...,3]>=240]=255; a[...,3][a[...,3]<=8]=0
lab,n=nd.label(nd.binary_dilation(a[::4,::4,3]>40,iterations=4)); sz=nd.sum(lab>0,lab,range(1,n+1)); b=nd.find_objects(lab)
top=sorted(np.argsort(-sz)[:3],key=lambda i:b[i][1].start)
for k,i in enumerate(top):
    y,x=(slice(s.start*4,s.stop*4) for s in b[i]); im=Image.fromarray(a[y,x]); im=im.crop(im.getchannel('A').point(lambda v:255 if v>24 else 0).getbbox()); im.thumbnail((640,640)); im.save(f'{S}/mock/snail{k+1}.webp',quality=90); print(k,im.size)
bg=Image.new('RGBA',(a.shape[1],a.shape[0]),(14,50,58,255)); bg.alpha_composite(Image.fromarray(a)); bg.convert('RGB').resize((1200,round(1200*a.shape[0]/a.shape[1]))).save(S+'/snail-look.jpg')
