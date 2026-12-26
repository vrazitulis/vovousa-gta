"""Atlas for the villagers. patlas.py <package> <raw dir> <out dir>"""
import sys,json,os,math
import numpy as np
from PIL import Image,ImageFilter,ImageDraw
sys.argv=[sys.argv[0]]+sys.argv[1:]; P,RAW,OUT=sys.argv[1:4]
import importlib.util; sp=importlib.util.spec_from_file_location('people',os.path.join(os.path.dirname(os.path.abspath(__file__)),'people.py')); pp=importlib.util.module_from_spec(sp); sp.loader.exec_module(pp)
D=P+'/public/data/'; A=np.zeros((pp.AH,pp.AW,4),np.float32); A[...,:3]=.5; A[...,3]=1; N=np.zeros((pp.AH,pp.AW,3),np.float32); N[...]=(.5,.5,1); r=np.random.RandomState(3)
def im(p,s,mode='RGBA'): return np.asarray(Image.open(p).convert(mode).resize((s,s),Image.LANCZOS),dtype=np.float32)/255
def put(c,a,n=None):
    x,y,s=pp.rect(c); A[y:y+s,x:x+s,:a.shape[2]]=a
    if n is not None: N[y:y+s,x:x+s]=n[...,:3]
def noise(s,o=5,b=4,wx=1,wy=1):
    v=np.zeros((s,s),np.float32);a=1
    for i in range(o): n=b*2**i; q=Image.fromarray(r.rand(min(s,n*wy),min(s,n*wx)).astype(np.float32)).resize((s,s),Image.BICUBIC); v+=a*(np.asarray(q)-.5); a*=.55
    return v/np.abs(v).max()
def dil(a,m,k=6):
    a=a.copy(); m=m.copy()
    for _ in range(k):
        for d in ((0,1),(0,-1),(1,1),(1,-1)):
            b=np.roll(a,d[1],d[0]); mb=np.roll(m,d[1],d[0]); t=mb&~m; a[t]=b[t]; m=m|t
    return a
# faces
for c,f in {'h_ym':'young_caucasian_male/textures/young_lightskinned_male_diffuse','h_mm':'middleage_caucasian_male/textures/middleage_lightskinned_male_diffuse','h_om':'old_caucasian_male/textures/old_lightskinned_male_diffuse','h_yf':'young_caucasian_female/textures/young_lightskinned_female_diffuse','h_mf':'middleage_caucasian_female/textures/middleage_lightskinned_female_diffuse','h_of':'old_caucasian_female/textures/old_lightskinned_female_diffuse'}.items():
    I=Image.open(D+'skins/'+f+'.png').convert('RGB'); u,t,w,h=pp.HC; q=I.resize((512,512),Image.BICUBIC,box=(u*512,t*512,min(512,(u+w)*512),(t+h)*512)).filter(ImageFilter.UnsharpMask(3,90,0)); a=np.asarray(q,dtype=np.float32)/255; g=noise(512,4,64); fine=r.randn(512,512)*.018; a=a*(1+.05*g[...,None]+fine[...,None]); lum=a.mean(2); hp=lum-np.asarray(Image.fromarray((lum*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(5)))/255.+.02*g; gy,gx=np.gradient(hp); n=np.stack([.5-gx*3,.5+gy*3,np.ones_like(gx)],2); put(c,np.clip(a,0,1),np.clip(n,0,1)); print(c,a.reshape(-1,3).mean(0))
a=im(D+'skins/middleage_caucasian_male/textures/middleage_lightskinned_male_diffuse.png',512,'RGB'); put('skin',a)
def posmap(proxy,s=512):
    j=pp.load(D+f'proxies/clothes/{proxy}/{proxy}.json'); _,p,W,_=pp.proxy(D+f'proxies/clothes/{proxy}/{proxy}.json',pp.V0); hip=pp.V0[pp.JI['upperleg01.L____head']].mean(0)[1]; F=j['F'][:,:3]; T=j['T']; top=pp.cl_faces(j,p,W,hip); U=j['UV']*[s,-s]+[0,s]; nn=pp.normals(p,F); M=np.full((s,s,3),np.nan,np.float32); K=np.zeros((s,s),np.int8); NN=np.zeros((s,s,3),np.float32)
    for f,t,tp in zip(F,T,top):
        a,b,c=U[t]; x0,x1=int(max(0,min(a[0],b[0],c[0])-1)),int(min(s-1,max(a[0],b[0],c[0])+1)); y0,y1=int(max(0,min(a[1],b[1],c[1])-1)),int(min(s-1,max(a[1],b[1],c[1])+1)); d=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
        if abs(d)<1e-9 or x1<x0 or y1<y0: continue
        X,Y=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5); w1=((X-a[0])*(c[1]-a[1])-(c[0]-a[0])*(Y-a[1]))/d; w2=((b[0]-a[0])*(Y-a[1])-(X-a[0])*(b[1]-a[1]))/d; m=(w1>=-.02)&(w2>=-.02)&(w1+w2<=1.02); q=p[f[0]]*(1-w1-w2)[...,None]+p[f[1]]*w1[...,None]+p[f[2]]*w2[...,None]; M[y0:y1+1,x0:x1+1][m]=q[m]; K[y0:y1+1,x0:x1+1][m]=2 if tp else 1; NN[y0:y1+1,x0:x1+1][m]=nn[f].mean(0)
    return M,K,NN,{n:pp.V0[pp.JI[n]].mean(0) for n in('neck01____head','spine04____head','upperleg01.L____head','lowerleg01.L____head','foot.L____head','upperarm01.L____head','wrist.L____head','lowerarm01.L____head')}
def grey(a,K,ao,keep=()):
    l=a[...,:3]@np.array([.35,.5,.15]); o=np.ones_like(a[...,:3])*.72
    for k in (1,2):
        m=K==k
        if k in keep: o[m]=a[...,:3][m]; continue
        if m.any(): q=l[m]/max(.03,l[m].mean()); o[m]=np.clip(.74*q**.55,0,1)[:,None]
    return o*(.45+.55*ao[...,None])
def cloth(cell,prox,fn=None,keep=(),flat=False):
    d=D+f'proxies/clothes/{prox}/textures/{prox}_'; a=im(d+'diffuse.png',512); ao=im(d+'ao.png',512,'L') if os.path.exists(d+'ao.png') else np.ones((512,512)); n=im(d+'normal.png',512,'RGB') if os.path.exists(d+'normal.png') else np.full((512,512,3),(.5,.5,1.)); M,K,NN,J=posmap(prox); o=grey(a,K,ao,keep)
    if flat: m=K==2; w=noise(512,5,8); o[m]=((.74+.07*w)*(.42+.58*ao))[m][:,None]
    if fn: o=fn(o,M,K,NN,J,ao)
    weave=(np.sin(np.arange(512)*math.pi*.9)[None]*np.sin(np.arange(512)*math.pi*.9)[:,None])*.02; o=o*(1+weave[...,None]+.05*noise(512,4,32)[...,None]); put(cell,dil(np.clip(o,0,1),K>0),n)
cloth('c01','male_casualsuit01')
def stripes(o,M,K,NN,J,ao): # track suit: three white stripes down sleeves and legs, zip, collar
    S,E,W,H,k,f=J['upperarm01.L____head'],J['lowerarm01.L____head'],J['wrist.L____head'],J['upperleg01.L____head'],J['lowerleg01.L____head'],J['foot.L____head']; X=np.abs(M[...,0]); P_=np.stack([X,M[...,1],M[...,2]],2); d=(W-S)/np.linalg.norm(W-S); up=np.array([0,1,0])-d[1]*d; up/=np.linalg.norm(up); fw=np.cross(d,up); q=P_-S; t=q@d; ang=np.arctan2(q@fw-(q@d)*0,q@up); rad=np.linalg.norm(q-t[...,None]*d,axis=-1); arm=(K==2)&(t>.15)&(rad<1.05)&(NN@np.array([0,0,0])==0); z=q@fw-(E-S)@fw*np.clip(t/np.linalg.norm(E-S),0,1); st=lambda v:((np.abs(v)<.075)|(np.abs(np.abs(v)-.26)<.075)); upn=np.abs(NN[...,0])*d[0]*0+NN[...,1]*up[1]+np.sign(M[...,0])*NN[...,0]*up[0]; m=arm&st(z)&(upn>.25); 
    cx=H[2]+(k[2]-H[2])*np.clip((H[1]-M[...,1])/(H[1]-k[1]),0,2); m2=(K==1)&st(M[...,2]-cx)&(np.sign(M[...,0])*NN[...,0]>.45); o[K==1]=(np.clip(.74+.05*noise(512,4,8),0,1)*(.5+.5*ao))[K==1][:,None]; w=.98*(.6+.4*ao); o[K>0]*=np.array([.13,.36,.72])*1.25; o[m|m2]=(w[m|m2]*.75)[:,None]; zp=(K==2)&(X<.05)&(M[...,2]>0); o[zp]=.55; cl=(K==2)&(M[...,1]>J['neck01____head'][1]-.25)&(X<1.1); o[cl]*=.72; return o
cloth('hero','male_casualsuit02',stripes,flat=True)
def check(o,M,K,NN,J,ao):
    m=K==2; X=np.where(np.abs(M[...,0])>1.9,M[...,0]*.75-M[...,1]*.65,M[...,0]); f=lambda v,p:((v/p)%1<.42); a=f(X,.62); b=f(M[...,1]+np.abs(X)*.0,.62); s=1-.46*a-.46*b; o[m]=(s*(.95+.05*noise(512,3,64))*(.45+.55*ao))[m][:,None]; return o
cloth('check','male_casualsuit03',check)
cloth('c05','male_casualsuit05')
cloth('c06','male_casualsuit06',flat=True)
cloth('fe','female_elegantsuit01',flat=True); cloth('fc','female_casualsuit01',flat=True); cloth('suit','male_elegantsuit01',keep=(1,2))
x,y,s=pp.rect('suit'); g=A[y:y+s,x:x+s,:3]; A[y:y+s,x:x+s,:3]=np.clip(g*2.6,0,1)
def ink(cell='ink',k=8):
    """Two tattooed sleeves side by side, 128 x 256 each: u runs from the back of the arm round to the front, v from the shoulder to the wrist."""
    base=im(D+'skins/middleage_caucasian_male/textures/middleage_lightskinned_male_diffuse.png',512,'RGB'); W,H=128*k,256*k; out=[]; B,R_,G_,Y_=(28,34,44),(158,38,40),(46,92,62),(196,140,48)
    for d in (0,1):
        I=Image.new('RGBA',(W,H),B+(0,)); g=ImageDraw.Draw(I); q=np.random.RandomState(7+d); P_=lambda c,s,p:[(c[0]*k+x*s*k,c[1]*k+y*s*k) for x,y in p]
        def skull(x,y,s):
            g.ellipse([(x-s)*k,(y-s)*k,(x+s)*k,(y+s*.75)*k],fill=(214,206,190,255),outline=B+(255,),width=2*k); g.rounded_rectangle([(x-s*.55)*k,(y+s*.35)*k,(x+s*.55)*k,(y+s*1.25)*k],3*k,fill=(214,206,190,255),outline=B+(255,),width=2*k)
            for e in (-1,1): g.ellipse([(x+e*s*.42-s*.27)*k,(y-s*.22)*k,(x+e*s*.42+s*.27)*k,(y+s*.32)*k],fill=B+(255,))
            g.polygon(P_((x,y+s*.45),s,[(0,-.18),(-.14,.14),(.14,.14)]),fill=B+(255,)); [g.line([(x+t*s)*k,(y+s*.75)*k,(x+t*s)*k,(y+s*1.2)*k],fill=B+(255,),width=int(1.4*k)) for t in (-.28,0,.28)]
        def rose(x,y,s,c=R_):
            for a in range(3): t=a*2.1+x; g.polygon([((x+math.cos(t+b)*s*l)*k,(y+math.sin(t+b)*s*l)*k) for b,l in ((-.35,.9),(0,1.9),(.35,.9))],fill=G_+(255,),outline=B+(255,))
            for i,f in enumerate((1,.74,.48,.24)):
                g.polygon([((x+math.cos(t)*s*f*(1+.12*math.sin(t*5+i*2)))*k,(y+math.sin(t)*s*f*(1+.12*math.sin(t*5+i*2)))*k) for t in np.linspace(0,6.28,40)],fill=tuple(int(v*(1-.16*i)) for v in c)+(255,),outline=B+(255,),width=int(1.5*k))
        def band(y,h,n=9):
            g.rectangle([0,(y-h)*k,W,(y-h*.6)*k],fill=B+(255,)); g.rectangle([0,(y+h*.6)*k,W,(y+h)*k],fill=B+(255,)); s=128/n
            for i in range(n+1): g.polygon(P_((i*s,y),1,[(-s*.45,0),(0,-h*.45),(s*.45,0),(0,h*.45)]),fill=B+(255,))
        def wolf(x,y,s):
            g.polygon(P_((x,y),s,[(-.95,-1.15),(-.5,-.62),(0,-.7),(.5,-.62),(.95,-1.15),(1,-.1),(.62,.35),(.3,1.05),(0,1.25),(-.3,1.05),(-.62,.35),(-1,-.1)]),fill=B+(255,))
            for e in (-1,1): g.polygon(P_((x,y),s,[(e*.2,.02),(e*.68,-.26),(e*.55,.08)]),fill=Y_+(255,)); g.line(P_((x,y),s,[(e*.85,.0),(e*.4,.35),(e*.22,.8)]),fill=(150,150,150,255),width=int(1.6*k))
            g.polygon(P_((x,y),s,[(-.16,.78),(.16,.78),(0,1.0)]),fill=(170,160,150,255))
        def flame(x,y,s,c):
            g.polygon(P_((x,y),s,[(0,-1.7),(.32,-.7),(.8,-1.1),(.72,.1),(.3,.75),(-.3,.75),(-.72,.1),(-.62,-.8),(-.25,-.5)]),fill=c+(255,),outline=B+(255,),width=2*k)
        if d==0:
            for x,y in ((14,40),(112,46),(18,120),(110,128),(64,196),(8,190),(120,196)): flame(x,y,15,(168,74,34))
            wolf(64,66,30); band(112,8); skull(64,146,19); band(184,6,12); [g.regular_polygon((x*k,212*k,7*k),5,fill=B+(255,)) for x in (22,64,106)]
            for x in (30,98): g.polygon(P_((x,150),15,[(.2,-1),(-.5,.15),(-.05,.15),(-.25,1),(.5,-.2),(.05,-.2)]),fill=B+(255,))
        else:
            for a in range(26): x,y=q.rand()*128,30+q.rand()*190; g.arc([(x-9)*k,(y-9)*k,(x+9)*k,(y+9)*k],q.rand()*360,q.rand()*360+200,fill=B+(230,),width=2*k)
            rose(34,52,17); rose(96,60,19); skull(64,96,20); rose(22,112,14,(150,60,96)); rose(108,122,15); band(146,6,11); rose(64,172,18); rose(14,186,13,(150,60,96)); rose(114,184,14,(150,60,96)); band(212,5,13)
        a=np.asarray(I.resize((128,256),Image.LANCZOS),dtype=np.float32)/255; y=np.arange(256)[:,None]; f=np.clip((y-14)/14,0,1)*np.clip((238-y)/10,0,1)
        out.append((a[...,:3],a[...,3]*f*.88))
    c=np.concatenate([o[0] for o in out],1); m=np.concatenate([o[1] for o in out],1)[...,None]; s=SKIN*(1+.05*noise(256,4,8))[...,None]; put(cell,np.clip(s*(1-m)+(c*.82+s*.12)*m,0,1))
SKIN=np.array([.72,.52,.42]) # mean of the arm in the skin texture, measured below
def armskin():
    j=json.load(open(RAW+'/opa.raw.json')); f=np.unique(j['f']['skin']); u=np.array(j['u']).reshape(-1,2)[f]; w=np.array(j['w']).reshape(-1,11)[f]; p=np.array(j['p']).reshape(-1,3)[f]; m=(w[:,3:7].sum(1)>.9)&(p[:,1]>.98)&(p[:,1]<1.25); u=u[m]; return A[((1-u[:,1])*pp.AH).astype(int).clip(0,pp.AH-1),(u[:,0]*pp.AW).astype(int)][:,:3].mean(0)
def simp(c,f,s=256,bl=0,ch='RGBA'): put(c,im(f,s,ch))
simp('shoes1',D+'proxies/clothes/shoes01/textures/shoes01_diffuse.png',ch='RGB'); simp('shoes3',D+'proxies/clothes/shoes03/textures/shoes03_diffuse.png',ch='RGB'); x,y,s=pp.rect('shoes3'); A[y:y+s,x:x+s,:3]*=1.6; x,y,s=pp.rect('shoes1'); g=A[y:y+s,x:x+s,:3]; A[y:y+s,x:x+s,:3]=np.clip(g.mean(2,keepdims=True)*1.9,0,1)
for h in('short02','short04','bob02','ponytail01'):
    a=im(D+f'proxies/hair/{h}/textures/{h}_diffuse.png',256); l=a[...,:3].mean(2); m=a[...,3]>.3; l=np.clip(.62*(l/max(.02,l[m].mean()))**.7,0,1); put(h,np.concatenate([np.repeat(l[...,None],3,2),a[...,3:]],2))
# fur shells: 4 density levels, 128 px each
f=np.ones((256,256,4),np.float32); st=np.clip(.6*np.asarray(Image.fromarray((r.rand(30,128)*255).astype(np.uint8)).resize((128,128),Image.BICUBIC),dtype=np.float32)/255+.4*noise(256,4,30)[:128,:128]*.5+.3,0,1)
for i in range(4): x,y=(i%2)*128,(i//2)*128; f[y:y+128,x:x+128,3]=np.clip((st-(.02+i*.17))*7+.5,0,1); f[y:y+128,x:x+128,:3]=(.36+.12*i+.36*st)[...,None]
put('fur',f)
mi=np.ones((256,256,4),np.float32); e=im(D+'proxies/eyes/Low-Poly/textures/brown_eye.png',128); mi[:128,:128]=e; mi[:128,:128,3]=1; b=[im(D+f'proxies/eyebrows/{n}/textures/{n}.png',128) for n in('eyebrow002',)][0]; b[...,:3]=.55; mi[:128,128:]=b; mi[128:]=1; put('misc',mi)
def tileable(s): 
    a=noise(s,6,8); return a
w=noise(512,6,8); th=np.sin((np.arange(512)[:,None]+3*noise(512,3,16))*.55); put('wool',np.repeat(np.clip(.68+.13*w+.05*th+.05*r.randn(512,512),0,1)[...,None],3,2)); gy,gx=np.gradient(w*.5+th*.08); x,y,s=pp.rect('wool'); N[y:y+s,x:x+s]=np.clip(np.stack([.5-gx*3,.5+gy*3,np.ones_like(gx)],2),0,1)
c=noise(256,5,8); put('cotton',np.repeat(np.clip(.74+.07*c+.02*r.randn(256,256),0,1)[...,None],3,2))
I=Image.new('RGB',(512,512),(190,190,190)); d=ImageDraw.Draw(I)
for k in range(150):
    x,y=r.randint(0,512,2); s=r.randint(3,8); c=[(235,235,235),(236,214,140),(224,130,120),(240,226,200)][r.randint(4)]
    for ox in(-512,0,512):
        for t in range(3): a=r.rand()*6.28; d.line([(x+ox,y),(x+ox+math.cos(a)*s*2,y+math.sin(a)*s*2)],fill=(110,130,100),width=2)
        for q in range(5): a=q*1.2566; d.ellipse([x+ox+math.cos(a)*s*.7-s*.55,y+math.sin(a)*s*.7-s*.55,x+ox+math.cos(a)*s*.7+s*.55,y+math.sin(a)*s*.7+s*.55],fill=c)
        d.ellipse([x+ox-s*.3,y-s*.3,x+ox+s*.3,y+s*.3],fill=(150,110,60))
q=np.asarray(I,dtype=np.float32)/255*(1+.08*noise(512,5,8)[...,None]); put('floral',np.clip(q,0,1))
SKIN=armskin(); ink()
os.makedirs(OUT,exist_ok=True); Image.fromarray((np.clip(A,0,1)*255).astype(np.uint8)).save(OUT+'/people.webp',quality=86,method=4,exact=True); Image.fromarray((np.clip(N,0,1)*255).astype(np.uint8)).resize((pp.AW//2,pp.AH//2),Image.LANCZOS).save(OUT+'/people_n.jpg',quality=80); print(os.path.getsize(OUT+'/people.webp')//1024,os.path.getsize(OUT+'/people_n.jpg')//1024,'KB')
