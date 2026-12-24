"""Foliage atlas (4x2 cells of 512) + bark strips. usage: foliage.py <0ad public.zip> <out>"""
import zipfile,io,sys,math,random,numpy as np
from PIL import Image,ImageDraw
from scipy.ndimage import gaussian_filter
Z=zipfile.ZipFile(sys.argv[1]); O=sys.argv[2]; g='art/textures/skins/gaia/'
ld=lambda n:Image.open(io.BytesIO(Z.read(g+n+'.cached.dds'))).convert('RGBA')
S=512; K=3
def pine(seed):
    r=random.Random(seed); n=S*K; im=Image.new('RGBA',(n,n)); d=ImageDraw.Draw(im); tufts=[]
    def seg(x,y,a,l,w,dep):
        pts=[(x,y)]; k=7
        for i in range(k): a+=r.uniform(-.09,.09)+(.025 if math.cos(a)>0 else -.025)*(1 if dep else 0); x+=math.cos(a)*l/k; y-=math.sin(a)*l/k; pts.append((x,y))
        for i in range(k): d.line([pts[i],pts[i+1]],fill=(78+r.randrange(18),60+r.randrange(12),46,255),width=max(2,int(w*(1-i/k*.6))))
        if dep<2:
            m=(8,5)[dep]
            for i in range(m):
                t=.22+.74*i/m; q=pts[min(k,int(t*k)+1)]; s=1 if i%2 else -1; seg(q[0],q[1],a+s*r.uniform(.5,.95),l*(.50 if dep==0 else .42)*(1.15-t*.7),w*.5,dep+1)
        if dep>0:
            for t in (.45,.7,1): q=pts[int(t*k)]; tufts.append((q[0],q[1],a,1 if t==1 else .72))
        else: tufts.append((x,y,a,1.05))
    seg(n*.5,n*.985,math.pi/2,n*.67,n*.016,0); tufts.sort(key=lambda t:r.random())
    for i,(x,y,a,s) in enumerate(tufts):
        dk=.55+.6*i/len(tufts)
        for _ in range(int(74*s)):
            b=a+r.gauss(0,.72); l=n*.082*s*r.uniform(.7,1.1); c=r.uniform(-.25,.25); up=max(0,math.sin(b)); v=dk*(.62+.55*up)*r.uniform(.8,1.2)
            p=[(x+math.cos(b+c*t)*l*t,y-math.sin(b+c*t)*l*t) for t in(0,.35,.7,1)]; col=(int(62*v+10*up),int(92*v+8*up),int(44*v),255); d.line(p,fill=col,width=K)
    return im.resize((S,S),Image.LANCZOS)
def grass(seed):
    r=random.Random(seed); n=S*K; im=Image.new('RGBA',(n,n)); d=ImageDraw.Draw(im)
    for i in range(300):
        dk=.45+.65*i/300; x=n*r.uniform(.1,.9); h=n*r.uniform(.3,.93)*(1-abs(x/n-.5)*.9); lean=r.gauss(0,.22)*h; w=n*r.uniform(.005,.011); q=r.random(); c=(int(118*dk),int(142*dk),int(58*dk)) if q<.72 else (int(172*dk),int(158*dk),int(92*dk))
        L=[];R=[]
        for t in np.linspace(0,1,9): cx=x+lean*t*t; cy=n-h*t; ww=w*(1-t)**.6; L.append((cx-ww,cy)); R.append((cx+ww,cy))
        d.polygon(L+R[::-1],fill=c+(255,)); d.line([(a[0]*.5+b[0]*.5,a[1]) for a,b in zip(L,R)],fill=tuple(int(v*1.18) for v in c)+(255,),width=2)
        if q>.9:
            tx,ty=x+lean,n-h
            for k in range(26): b=r.uniform(-.5,.5); d.ellipse([tx-lean*.0+b*n*.012-3,ty+k*n*.0045-4,tx+b*n*.012+3,ty+k*n*.0045+4],fill=(int(178*dk),int(156*dk),int(104*dk),255))
    return im.resize((S,S),Image.LANCZOS)
def cell(im,box): return im.crop(box).resize((S,S),Image.LANCZOS)
def tone(im,m,sat=1):
    a=np.asarray(im).astype('f4'); l=a[...,:3]@np.array([.3,.59,.11]); a[...,:3]=(l[...,None]+(a[...,:3]-l[...,None])*sat)*np.array(m); return Image.fromarray(np.clip(a,0,255).astype('uint8'),'RGBA')
C=[pine(4),pine(11),tone(cell(ld('tree_fir_tall_5.png'),(0,0,186,256)),(.95,.98,.92),.75),tone(cell(ld('birch_tree_02.png'),(0,0,186,256)),(.9,.95,.8),.8),tone(cell(ld('maple_tree_a.png'),(0,0,170,256)),(1.05,1.08,.95),.75),tone(cell(ld('tree_juniper_prickly_2.png'),(0,0,512,436)),(1.15,1.15,1.0),.9),cell(ld('fern_lush_a.png'),(0,0,256,256)),grass(5)]
A=Image.new('RGBA',(4*S,2*S)); [A.paste(c,(i%4*S,i//4*S)) for i,c in enumerate(C)]
a=np.asarray(A).astype('f4')/255; al=a[...,3:]; rgb=a[...,:3]*al; f=rgb.copy(); w=al.copy()
for s in(2,6,18,50): r_=gaussian_filter(rgb,(s,s,0)); w_=gaussian_filter(al,(s,s,0)); fill=r_/np.maximum(w_,1e-4); f=f+fill*(1-np.clip(w,0,1))*np.clip(w_*20,0,1); w=np.clip(w+(1-w)*np.clip(w_*20,0,1),0,1)
al=np.clip((al-.12)*1.25,0,1); out=np.dstack([np.clip(f,0,1),al[...,0]]); Image.fromarray((out*255).astype('uint8'),'RGBA').save(O+'/foliage.webp',quality=82,method=6,exact=True)
b=[tone(ld('maple_tree_a.png').crop((196,0,252,256)),(1.02,.9,.8),.8),tone(ld('birch_tree_02.png').crop((192,0,254,256)),(.62,.62,.58),.5),tone(ld('temperate_tree_01.png').crop((192,0,254,256)),(1.05,1.02,.93),.7),ld('tree_fir_tall_1.png').crop((194,0,254,256))]
B=Image.new('RGB',(1024,512))
for i,t in enumerate(b): t=t.convert('RGB').resize((128,512),Image.LANCZOS); B.paste(t,(i*256,0)); B.paste(t.transpose(0),(i*256+128,0))
B.save(O+'/bark.webp',quality=82)
bg=Image.new('RGB',A.size,'#8fa8c4'); o=Image.open(O+'/foliage.webp'); bg.paste(o,(0,0),o); bg.save(O+'/../a/fol2.png'); 
