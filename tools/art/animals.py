"""Convert 0 A.D. animal models (PMD/PSA, CC-BY-SA 3.0, Wildfire Games) to one compact file + texture atlas.
animals.py <public.zip> <out dir>"""
import sys,struct,zipfile,io,json
import numpy as np
from PIL import Image
z=zipfile.ZipFile(sys.argv[1]); OUT=sys.argv[2]; NL=z.namelist(); S='art/meshes/skeletal/'; T='art/textures/skins/skeletal/'; Q='art/animation/quadraped/'
A={'donkey':('donkey',[ 'animal_donkey'],'donkey_idle_01','donkey_walk_01',1.42),'goat':('goat_male',['animal_goat','animal_goat_black','animal_goat_grey','animal_goat_white'],'goat_idle_01','goat_walk',.98),'sheep':('sheep',['animal_sheep_a'],'sheep_idle_01','sheep_walk',.92),'bear':('bear',['animal_bear_brown'],'bear_idle_01','bear_walk',1.5),'dog':('wolfhound',['brit/wolfhound'],'wolfhound_idle1','wolfhound_walk',.78),'chicken':('chicken',['animal_chicken'],'chicken_idle_01','chicken_walk',.42),'cow':('cattle_female_a',['animal_cattle_black_and_white','animal_cattle_beige','animal_zebu_white_and_brown'],'bovidae_feeding','bovidae_walk_relax',1.5)}
def pmd(n):
    b=z.read(S+n+'.dae.cached.pmd'); nv,nu=struct.unpack_from('<II',b,12); st=24+8*nu+20; o=20; a=np.frombuffer(b,'u1',nv*st,o).reshape(nv,st); f=lambda i,k:np.frombuffer(a[:,i:i+4*k].tobytes(),'<f4').reshape(nv,k).copy(); p,nn,uv=f(0,3),f(12,3),f(24,2); q=24+8*nu; bi=a[:,q:q+4].copy(); bw=f(q+4,4); o+=nv*st; nf,=struct.unpack_from('<I',b,o); o+=4; t=np.frombuffer(b,'<u2',nf*3,o).reshape(-1,3).copy(); o+=nf*6; nb,=struct.unpack_from('<I',b,o); o+=4; B=np.frombuffer(b,'<f4',nb*7,o).reshape(nb,7).copy(); return p,nn,uv,bi,bw,t,B
def psa(n):
    b=z.read(Q+n+'.dae.cached.psa'); l,=struct.unpack_from('<I',b,12); o=16+l; fl,nb,nf=struct.unpack_from('<fII',b,o); o+=12; return fl,np.frombuffer(b,'<f4',nf*nb*7,o).reshape(nf,nb,7).copy()
def flip(B): B=B.copy(); B[...,0]*=-1; B[...,4]*=-1; B[...,5]*=-1; return B
cells=[]; at=Image.new('RGB',(1024,768)); buf=io.BytesIO(); meta={}
def push(a): 
    while buf.tell()%4: buf.write(b'\0')
    o=buf.tell(); buf.write(a.tobytes()); return o
for k,(m,tx,idle,walk,h) in A.items():
    p,nn,uv,bi,bw,t,B=pmd(m); p[:,0]*=-1; nn[:,0]*=-1; t=t[:,::-1]; bi[bi==255]=0; bw=np.where(bw.sum(1,keepdims=True)>0,bw/np.maximum(1e-6,bw.sum(1,keepdims=True)),0); B=flip(B); w8=np.round(bw*255).astype('u1'); w8[:,0]=255-w8[:,1:].sum(1); C=[]
    for x in tx:
        f=[q for q in NL if q.startswith(T+x) and q.endswith('.dds')]; im=Image.open(io.BytesIO(z.read(f[0]))).convert('RGB'); c=len(cells); cells.append(x); at.paste(im.resize((256,256),Image.LANCZOS),(c%4*256,c//4*256)); C.append(c); print(k,f[0],im.size)
    uv=np.clip(uv%1.0001,0,1); L={}
    for nme,a,mx in (('idle',idle,18),('walk',walk,14)):
        fl,F=psa(a); F=flip(F); n=len(F); ii=np.round(np.linspace(0,n,min(n,mx),endpoint=False)).astype(int); L[nme]=[push(F[ii].astype('<f4')),len(ii),round(fl*n/1000,3),F.shape[1]]
    meta[k]={'v':len(p),'i':t.size,'h':h,'box':[p.min(0).round(3).tolist(),p.max(0).round(3).tolist()],'cells':C,'nb':len(B),'p':push(p.astype('<f4')),'n':push(nn.astype('<f4')),'u':push(uv.astype('<f4')),'si':push(bi),'sw':push(w8),'ix':push(t.astype('<u2').copy()),'rest':push(B.astype('<f4')),**L}; print(k,meta[k]['box'],len(B),L)
import base64; open(OUT+'/animals.txt','wb').write(base64.b64encode(buf.getvalue())); json.dump(meta,open(OUT+'/animals.json','w'),default=float); at.save(OUT+'/animals.webp',quality=88); print(buf.tell()//1024,'KB')
