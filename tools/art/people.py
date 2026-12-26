"""Bake the villagers: MakeHuman base mesh + CC0 core clothes, own-made scarves, vests, skirts, beards.
people.py <makehuman package> <out dir> [look ...]  -> <look>.raw.json (geometry) ; 'atlas' as look -> atlas images"""
import sys,json,os,array,math
import numpy as np
from PIL import Image,ImageFilter
P,OUT=sys.argv[1],sys.argv[2]; D=P+'/public/data/'; rs=np.random.RandomState
NV=19158
def faces(f):
    a=np.array(f,dtype=np.int64); q=[];t=[];i=0;n=len(a)
    while i<n:
        ty=a[i]; assert ty in(11,10),ty
        k=4 if ty==11 else 3; v=a[i+1:i+1+k]; m=a[i+1+k]; u=a[i+2+k:i+2+2*k]; i+=2+2*k
        for c in ((0,1,2),(0,2,3)) if k==4 else ((0,1,2),): q.append([v[c[0]],v[c[1]],v[c[2]],m]); t.append([u[c[0]],u[c[1]],u[c[2]]])
    return np.array(q),np.array(t)
def load(p):
    j=json.load(open(p)); q,t=faces(j['faces']); j['F']=q; j['T']=t; j['UV']=np.array(j['uvs'][0]).reshape(-1,2); return j
base=load(D+'models/human_full_size.json'); V0=np.array(base['vertices']).reshape(-1,3); JI=base['metadata']['joint_pos_idxs']
BN=[b['name'] for b in base['bones']]; SI=np.array(base['skinIndices']).reshape(-1,4); SW=np.array(base['skinWeights']).reshape(-1,4); SW=SW/np.maximum(1e-9,SW.sum(1,keepdims=True))
TL=sorted(json.load(open(P+'/src/json/targets/target-list.json'))['targets']); TB=open(D+'targets/targets.bin','rb')
def tgt(n):
    TB.seek(TL.index('data/targets/'+n+'.target')*NV*6); a=np.frombuffer(TB.read(NV*6),dtype='<i2').reshape(-1,3); return a/1000.
def body(sex,age,mus=0,wt=0,extra={}):
    """age: dict of stage weights; mus,wt in -1..1"""
    v=V0.copy()
    for a,w in age.items():
        v+=w*tgt(f'macrodetails/caucasian-{sex}-{a}')
        for mn,mw in (('averagemuscle',1-abs(mus)),('maxmuscle',max(0,mus)),('minmuscle',max(0,-mus))):
            for wn,ww in (('averageweight',1-abs(wt)),('maxweight',max(0,wt)),('minweight',max(0,-wt))):
                if mw*ww>0: v+=w*mw*ww*tgt(f'macrodetails/universal-{sex}-{a}-{mn}-{wn}')
    for n,w in extra.items(): v+=w*tgt(n)
    return v
B={n:i for i,n in enumerate(['hips','torso','head','armL','armR','foreL','foreR','legL','legR','shinL','shinR'])}
def mapb(n):
    n=n.replace('____head',''); s=n.split('.')[1] if '.' in n else ''; b=n.split('.')[0]
    if b in('root','pelvis'): return {'hips':1}
    if b=='spine05': return {'hips':.7,'torso':.3}
    if b=='spine04': return {'hips':.3,'torso':.7}
    if b.startswith(('spine','breast','clavicle')): return {'torso':1}
    if b=='shoulder01': return {'torso':.55,'arm'+s:.45}
    if b.startswith('upperarm'): return {'arm'+s:1}
    if b.startswith(('lowerarm','wrist','metacarpal','finger')): return {'fore'+s:1}
    if b=='neck01': return {'torso':.75,'head':.25}
    if b=='neck02': return {'torso':.35,'head':.65}
    if b=='upperleg01': return {'leg'+s:.75,'hips':.25}
    if b.startswith('upperleg'): return {'leg'+s:1}
    if b.startswith(('lowerleg','foot','toe')): return {'shin'+s:1}
    return {'head':1}
MAP=np.zeros((len(BN),11))
for i,n in enumerate(BN):
    for k,w in mapb(n).items(): MAP[i,B[k]]=w
def wts(si,sw):
    W=np.zeros((len(si),11))
    for k in range(4): W+=MAP[si[:,k]]*sw[:,k:k+1]
    return W
FULLW=np.zeros((NV,len(BN)));
for k in range(4): np.add.at(FULLW,(np.arange(NV),SI[:,k]),SW[:,k])
W0=wts(SI,SW)
def rot(a,b):
    a=a/np.linalg.norm(a); b=b/np.linalg.norm(b); v=np.cross(a,b); c=a@b; K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]); return np.eye(3)+K+K@K/(1+c)
def axr(ax,t):
    ax=ax/np.linalg.norm(ax); K=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]]); return np.eye(3)+math.sin(t)*K+(1-math.cos(t))*K@K
class Poser:
    def __init__(s,v):
        J=lambda n:v[JI[n]].mean(0); s.J=J; s.palm={'L':1,'R':-1}; s.close=1.3
        s.S={k:J(f'upperarm01.{k}____head') for k in 'LR'}; s.E={k:J(f'lowerarm01.{k}____head') for k in 'LR'}; s.Wr={k:J(f'wrist.{k}____head') for k in 'LR'}; s.R1={};s.R2={};s.E2={}
        for k,sg in (('L',1),('R',-1)):
            s.R1[k]=rot(s.E[k]-s.S[k],np.array([sg*.17,-1,-.03])); s.R2[k]=rot(s.Wr[k]-s.E[k],np.array([sg*.07,-1,.16])); s.E2[k]=s.R1[k]@(s.E[k]-s.S[k])+s.S[k]
    def curl(s,v,FW):
        """Relaxed hands: fingers closed up and bent towards the palm, a little more towards the little finger; the thumb lies alongside."""
        for k in 'LR':
            H=lambda f,g,e='head': v[JI[f'finger{f}-{g}.{k}____{e}']].mean(0); W_=lambda f,g: FW[:,[i for i,b in enumerate(BN) if any(b.startswith(f'finger{f}-{h}.{k}') for h in range(g,4))]].sum(1)[:,None]
            side=H(5,1)-H(2,1); side/=np.linalg.norm(side); d3=H(3,3,'tail')-H(3,1); d3/=np.linalg.norm(d3); pn=np.cross(side,d3); pn/=np.linalg.norm(pn)
            pn*=s.palm[k]
            for f in range(2,6): # no spreading
                d=H(f,3,'tail')-H(f,1); p=d-pn*(d@pn); q=d3-pn*(d3@pn); a=math.atan2(np.cross(p,q)@pn,p@q)*s.close; c=H(f,1); R=axr(pn,a); v=v+W_(f,1)*(((v-c)@R.T+c)-v)
            for f in range(1,6):
                for g in (1,2,3):
                    c=H(f,g); d=H(f,g,'tail')-c; w=W_(f,g)
                    if w.max()==0: continue
                    ax=np.cross(d/np.linalg.norm(d),pn); a=({1:.17,2:.32,3:.22}[g]*(1+.13*(f-3))) if f>1 else {1:.0,2:.18,3:.22}[g]; R=axr(ax,a); v=v+w*(((v-c)@R.T+c)-v)
            c=H(1,1); d=H(1,3,'tail')-c; a=.72; ax=np.cross(d,d3); R=axr(ax,a); v=v+W_(1,1)*(((v-c)@R.T+c)-v)
        return v
    def pose(s,v,W):
        o=v.copy()
        for k in 'LR':
            wa=W[:,B['arm'+k]][:,None]; wf=W[:,B['fore'+k]][:,None]
            o+=wa*(((v-s.S[k])@s.R1[k].T+s.S[k])-v)+wf*(((v-s.E[k])@s.R2[k].T+s.E2[k])-v)
        return o
CELL={'h_ym':(0,0),'h_mm':(1,0),'h_om':(2,0),'h_yf':(3,0),'h_mf':(0,1),'h_of':(1,1),'c01':(2,1),'hero':(3,1),'check':(0,2),'c05':(1,2),'c06':(2,2),'suit':(3,2),'fe':(0,3),'fc':(1,3),'skin':(2,3),'wool':(3,3),'floral':(0,4),
 'shoes1':(2,8),'shoes3':(3,8),'short02':(2,9),'short04':(3,9),'bob02':(4,8),'ponytail01':(5,8),'fur':(4,9),'misc':(5,9),'fedora':(6,8),'cotton':(6,9),'braid':(7,8),'ink':(7,9)}
AW,AH=2048,2560
def rect(c): # x,y,size in px
    x,y=CELL[c]; return (x*256,y*256,256) if y>=8 else (x*512,y*512,512)
def uvto(c,uv,pad=1.5):
    x,y,s=rect(c); u=np.clip(uv,0,1); return np.stack([(x+pad+u[:,0]*(s-2*pad))/AW,1-(y+pad+(1-u[:,1])*(s-2*pad))/AH],1)
HC=(.615,.165,.385,.52) # head crop in the skin texture: u0, top (from top), width, height -> stretched to a square cell
def headuv(uv): return np.stack([(uv[:,0]-HC[0])/HC[2],1-((1-uv[:,1])-HC[1])/HC[3]],1)
class Mesh:
    def __init__(s): s.p=[];s.u=[];s.w=[];s.f={};s.n=0
    def add(s,part,p,uv,w,f):
        s.p.append(p);s.u.append(uv);s.w.append(w);s.f.setdefault(part,[]).append(np.asarray(f)+s.n);s.n+=len(p)
def unweld(F,T,p,uv,w):
    key=F.astype(np.int64)*200000+T; u,inv=np.unique(key.reshape(-1),return_inverse=True); return p[u//200000],uv[u%200000],w[u//200000],inv.reshape(-1,3),u//200000
def proxy(path,v,size=1.):
    j=load(path); m=j['metadata']; r=np.array(j['ref_vIdxs']); w=np.array(m['weights'] if 'weights' in m else j['weights']); o=np.array(j['offsets']); p=(v[r]*w[:,:,None]).sum(1)+o*size; si=np.array(j['skinIndices']).reshape(-1,4); sw=np.array(j['skinWeights']).reshape(-1,4); sw=sw/np.maximum(1e-9,sw.sum(1,keepdims=True)); dv=m.get('deleteVerts') or [0]*NV
    W=(W0[r]*np.abs(w)[:,:,None]).sum(1); W/=np.maximum(1e-9,W.sum(1,keepdims=True)); return j,p,W,np.array(dv,bool)
def normals(p,f):
    n=np.zeros_like(p); a=np.cross(p[f[:,1]]-p[f[:,0]],p[f[:,2]]-p[f[:,0]]); [np.add.at(n,f[:,k],a) for k in range(3)]; return n/np.maximum(1e-9,np.linalg.norm(n,axis=1,keepdims=True))
def smooth(p,f,n,k=.5,keep=None):
    nb=np.zeros_like(p);c=np.zeros(len(p)); E=np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]); E=np.unique(np.sort(E,1),axis=0)
    cnt=np.bincount(E.reshape(-1),minlength=len(p))
    for _ in range(n):
        a=np.zeros_like(p); np.add.at(a,E[:,0],p[E[:,1]]); np.add.at(a,E[:,1],p[E[:,0]]); a/=np.maximum(1,cnt)[:,None]; q=p+k*(a-p); p=np.where(keep[:,None],p,q) if keep is not None else q
    return p
def clip(P,U,W,F,g):
    """Keep the part of the mesh where g>0, cutting triangles exactly."""
    P,U,W,g=list(P),list(U),list(W),list(g); E={}; out=[]
    def cut(a,b):
        k=(min(a,b),max(a,b))
        if k not in E: t=g[a]/(g[a]-g[b]); P.append(P[a]*(1-t)+P[b]*t); U.append(U[a]*(1-t)+U[b]*t); W.append(W[a]*(1-t)+W[b]*t); g.append(0.); E[k]=len(P)-1
        return E[k]
    for f in F:
        q=[]
        for i in range(3):
            a,b=f[i],f[(i+1)%3]
            if g[a]>=0: q.append(a)
            if (g[a]>0 and g[b]<0) or (g[a]<0 and g[b]>0): q.append(cut(a,b))
        for i in range(1,len(q)-1): out.append([q[0],q[i],q[i+1]])
    out=np.array(out); a0,inv=np.unique(out.reshape(-1),return_inverse=True); return np.array(P)[a0],np.array(U)[a0],np.array(W)[a0],inv.reshape(-1,3)
Y3={'young':.55,'old':.45}
LOOKS={
 'hero':dict(b=('male',{'young':1},.25,0,{'nose/nose-greek-moregreek':.6,'chin/chin-prominent-more':.3}),head='h_ym',cl=('male_casualsuit02','hero'),shoes=('shoes02','shoes1'),hair='short02',brow='eyebrow006',stub=1),
 'man':dict(b=('male',{'young':.6,'old':.4},0,.15,{'nose/nose-greek-moregreek':.8}),head='h_mm',cl=('male_casualsuit01','c01'),shoes=('shoes01','shoes1'),hair='short04',brow='eyebrow002',mous=1),
 'man2':dict(b=('male',{'young':.75,'old':.25},.2,.0,{'nose/nose-curve-convex':.8,'head/head-oval':.6}),head='h_ym',cl=('male_casualsuit05','c05'),shoes=('shoes01','shoes1'),hair='short02',brow='eyebrow006',beard=1),
 'old':dict(b=('male',{'old':.9,'young':.1},-.2,.25,{'nose/nose-greek-moregreek':.8}),head='h_om',cl=('male_casualsuit01','c01'),shoes=('shoes03','shoes3'),hair='short04',brow='eyebrow002',mous=2,vest=1,apron=1),
 'old2':dict(b=('male',{'old':1},-.4,-.25,{'nose/nose-curve-convex':1,'head/head-rectangular':.5}),head='h_om',cl=('male_casualsuit01','c01'),shoes=('shoes03','shoes3'),hair='short04',brow='eyebrow006',mous=2,vest=1),
 'yiayia':dict(b=('female',{'old':1},-.3,.35,{'nose/nose-greek-moregreek':.5}),head='h_of',cl=('female_elegantsuit01','fe'),shoes=('shoes03','shoes3'),brow='eyebrow009',skirt=(.30,.055),apron=1,scarf=1),
 'yiayia2':dict(b=('female',{'old':1},-.5,-.2,{'nose/nose-point-down':.8,'chin/chin-prominent-more':.7}),head='h_of',cl=('female_elegantsuit01','fe'),shoes=('shoes03','shoes3'),brow='eyebrow009',skirt=(.24,.05),apron=1,scarf=1),
 'woman':dict(b=('female',{'young':.65,'old':.35},0,.1,{}),head='h_mf',cl=('female_elegantsuit01','fe'),shoes=('shoes03','shoes3'),hair='bob02',brow='eyebrow009',skirt=(.46,.04)),
 'woman2':dict(b=('female',{'young':.85,'old':.15},0,0,{'nose/nose-greek-moregreek':.5}),head='h_yf',cl=('female_casualsuit01','fc'),shoes=('shoes01','shoes1'),hair='ponytail01',brow='eyebrow009'),
 'priest':dict(b=('male',{'old':.6,'young':.4},0,.45,{}),head='h_mm',cl=('male_casualsuit02','suitless'),shoes=('shoes03','shoes3'),hair='short04',brow='eyebrow002',beard=2,skirt=(.07,.06),loose=.012),
 'shepherd':dict(b=('male',{'old':.65,'young':.35},.3,0,{'nose/nose-greek-moregreek':1}),head='h_om',cl=('male_casualsuit05','c05'),shoes=('shoes01','shoes1'),hair='short04',brow='eyebrow006',mous=2,cape=1),
 'cop':dict(b=('male',{'young':.55,'old':.45},0,.65,{}),head='h_mm',cl=('male_casualsuit01','c01'),shoes=('shoes03','shoes3'),hair='short04',brow='eyebrow002',mous=1),
 'tourist':dict(b=('male',{'young':.85,'old':.15},0,.1,{'nose/nose-scale-horiz-incr':.4}),head='h_ym',cl=('male_casualsuit06','c06'),shoes=('shoes02','shoes1'),hair='short02',brow='eyebrow009',shorts=1),
 'music':dict(b=('male',{'old':.55,'young':.45},0,.2,{'nose/nose-greek-moregreek':1}),head='h_mm',cl=('male_casualsuit01','c01'),shoes=('shoes03','shoes3'),hair='short02',brow='eyebrow002',mous=1,vest=1),
 'wood':dict(b=('male',{'young':.7,'old':.3},.7,.3,{}),head='h_mm',cl=('male_casualsuit03','check'),shoes=('shoes01','shoes1'),hair='short02',brow='eyebrow006',beard=1),
 'president':dict(b=('male',{'old':.7,'young':.3},-.2,.8,{}),head='h_om',cl=('male_elegantsuit01','suit'),shoes=('shoes03','shoes3'),hair='short04',brow='eyebrow002',mous=1),
 'opa':dict(b=('male',{'old':1},.1,.45,{'nose/nose-scale-horiz-incr':.5,'head/head-oval':.4}),head='h_om',cl=('male_casualsuit06','c06'),shoes=('shoes02','shoes1'),hair='ponytail01',brow='eyebrow006',beard=1,shorts=1),
 'oma':dict(b=('female',{'old':1},-.1,.2,{'nose/nose-greek-moregreek':.3}),head='h_of',cl=('female_casualsuit01','fc'),shoes=('shoes01','shoes1'),hair='bob02',brow='eyebrow009'),
 'kid':dict(b=('male',{'child':.72,'baby':.28},0,0,{}),head='h_yf',cl=('male_casualsuit04','c06'),shoes=('shoes02','shoes1'),hair='short02',hair2='ponytail01',brow='eyebrow009'),
}
def cl_faces(j,p,W,hipY):
    """top/legs split of a clothes proxy by connected component, falling back to height"""
    F=j['F'][:,:3]; par=np.arange(len(p))
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    E=np.concatenate([F[:,[0,1]],F[:,[1,2]]]); n,l=connected_components(coo_matrix((np.ones(len(E)),(E[:,0],E[:,1])),shape=(len(p),len(p))),directed=False); top=np.zeros(len(F),bool)
    for c in range(n):
        m=l[F[:,0]]==c; y=p[F[m]].mean(1)[:,1]
        if len(y)==0: continue
        if y.min()<hipY-2.5 and y.max()>hipY+2.6: top[m]=y>hipY+.75
        else: top[m]=y.mean()>hipY+.35
    return top
def bake(name):
    L=LOOKS[name]; v=body(*L['b']); ps=Poser(v); k=(v[:,1].max()-v[:,1].min())/(V0[:,1].max()-V0[:,1].min()); M=Mesh(); hip=ps.J('upperleg01.L____head')[1]; info={}
    pv=lambda q,W:ps.pose(q,W); vb=ps.curl(v,FULLW); vp=pv(vb,W0)
    hide=np.zeros(NV,bool); col=[]
    sz=k if name=='kid' else 1.
    j,p,W,dv=proxy(D+f'proxies/clothes/{L["cl"][0]}/{L["cl"][0]}.json',v,sz); hide|=dv; F,T=j['F'][:,:3],j['T']; top=cl_faces(j,p,W,hip); pc=pv(p,W); cell=L['cl'][1]; cell={'suitless':'cotton'}.get(cell,cell)
    if L.get('loose'): nn=normals(pc,F); pc=pc+nn*L['loose']*10*W[:,[1,3,4,5,6]].sum(1)[:,None]
    keep=np.ones(len(F),bool)
    if L.get('shorts'): knee=ps.J('lowerleg01.L____head')[1]; keep&=~((~top)&(pc[F].mean(1)[:,1]<knee+.35)); lowleg=(W0[:,9]+W0[:,10]>.35)&(v[:,1]<knee+.9)&(v[:,1]>ps.J('foot.L____head')[1]-.2); hide&=~lowleg
    if L.get('skirt'): keep&=top|(pc[F].mean(1)[:,1]>hip+.5)
    if name=='yiayia' or name=='yiayia2' or name=='woman': pass
    for part,m in (('top',top&keep),('legs',~top&keep)):
        if not m.any(): continue
        a,u,w,f,_=unweld(F[m],T[m],pc,j['UV'],W); M.add(part if not(L.get('skirt') and part=='legs') else 'skirt',a,uvto(cell,(u*6%1) if cell=='cotton' else u),w,f)
    if L.get('vest'):
        nn=normals(pc,F); ch=ps.J('spine01____head')[1]; ny=ps.J('neck01____head')[1]; q=smooth(pc,F,3,.4)+nn*.17; vw=np.clip((q[:,1]-(ch-1.6))/(ny-ch+1.2),0,1)*.85+.10
        m=top&(pc[F].mean(1)[:,1]>hip+.3); a,u,w,f,_=unweld(F[m],T[m],q,j['UV'],np.concatenate([W,vw[:,None],nn[:,2:3]],1)); b=w[:,11]; fz=w[:,12]; g=np.minimum(np.minimum(.50-w[:,3:7].sum(1),(a[:,1]-(hip+.95))*.6),np.minimum((ny+.10-a[:,1])*.6,np.where((a[:,2]>.1),np.abs(a[:,0])-b,1))); a,u,w,f=clip(a,u,w,f,g); w=w[:,:11]; uu=np.stack([(a[:,0]+3)/6,(a[:,1]-hip)/7],1); M.add('vest',a,uvto('wool',uu),w,f)
    js,p2,W2,dv=proxy(D+f'proxies/clothes/{L["shoes"][0]}/{L["shoes"][0]}.json',v,sz); W2[:]=0; W2[p2[:,0]>0,9]=1; W2[p2[:,0]<=0,10]=1; hide|=dv; a,u,w,f,_=unweld(js['F'][:,:3],js['T'],p2,js['UV'],W2); M.add('shoes',a,uvto(L['shoes'][1],u),w,f); ground=p2[:,1].min()
    # body: only what clothes leave visible
    bm=base['F'][:,3]==0; F,T=base['F'][bm][:,:3],base['T'][bm]; vis=~hide[F].all(1); F,T=F[vis],T[vis]; uv=base['UV']; hu=headuv(uv); inh=((hu[T]>0)&(hu[T]<1)).all(2).all(1)&(W0[F][:,:,2].mean(1)>.02)
    for m,fn in ((inh,lambda u:uvto(L['head'],headuv(u))),(~inh,lambda u:uvto('skin',u))):
        if m.any(): a,u,w,f,_=unweld(F[m],T[m],vp,uv,W0); M.add('skin',a,fn(u),w,f)
    HB=np.zeros(11); HB[2]=1
    j,p,W,_=proxy(D+'proxies/eyes/Low-Poly/Low-Poly.json',v,sz) if os.path.exists(D+'proxies/eyes/Low-Poly/Low-Poly.json') else proxy(D+'proxies/eyes/Low-Poly/'+[x for x in os.listdir(D+'proxies/eyes/Low-Poly') if x.endswith('.json')][0],v,sz); a,u,w,f,_=unweld(j['F'][:,:3],j['T'],p,j['UV'],W); w=np.tile(HB,(len(a),1)); M.add('eyes',a,uvto('misc',np.stack([u[:,0]*.5,.5+u[:,1]*.5],1)),w,f)
    j,p,W,_=proxy(D+f'proxies/eyebrows/{L["brow"]}/{L["brow"]}.json',v,sz); a,u,w,f,_=unweld(j['F'][:,:3],j['T'],p+[0,0,.02],j['UV'],W); M.add('hair',a,uvto('misc',np.stack([.5+u[:,0]*.5,.5+u[:,1]*.5],1)),np.tile(HB,(len(a),1)),f)
    for key,part in (('hair','hair'),('hair2','hair2')):
        if L.get(key):
            h=L[key]; j,p,W,_=proxy(D+f'proxies/hair/{h}/{h}.json',v,sz); a,u,w,f,_=unweld(j['F'][:,:3],j['T'],p,j['UV'],W); w=np.tile(HB,(len(a),1)); 
            low=np.clip((ps.J('neck01____head')[1]+.3-a[:,1])/1.0,0,.8); w[:,2]-=low; w[:,1]+=low; M.add('hairA' if key=='hair' else 'hairB',a,uvto(h,u),w,f)
    eye=(ps.J('eye.L____head')+ps.J('eye.R____head'))/2; mouth=ps.J('oris05____tail') if 'oris05____tail' in JI else ps.J('oris05.L____tail') if 'oris05.L____tail' in JI else ps.J('jaw____tail'); chin=ps.J('jaw____tail'); ed=eye[1]-mouth[1]
    nb=normals(vp,base['F'][bm][:,:3])
    def fur(part,fld,n,ln,down=.5,cell='fur'):
        m=inh&(vp[F].mean(1)[:,1]<eye[1]+.1); FF=F[m]; a0=np.unique(FF); idx=np.full(NV,-1); idx[a0]=np.arange(len(a0)); a,nn,w,f=clip(vp[a0],nb[a0],np.tile(HB,(len(a0),1)),idx[FF],fld(vp[a0])); y0=a[:,1].copy(); ed=np.clip(fld(a)/.10,0,1)[:,None]
        for i in range(n):
            t=(i+.6)/n; q=a+nn*ln*t*np.array([1,.6,1])*(.25+.75*ed)+np.array([0,-1,0])*ln*t*t*down; q=smooth(q,f,3 if i else 1,.4*t); uu=np.stack([np.clip((q[:,0]-mouth[0])/2.6+.5,.02,.98),np.clip((y0-chin[1]+.8)/2.6,.02,.98)],1); uu=np.stack([(uu[:,0]+(i%2))*.5,(uu[:,1]+1-(i//2)%2)*.5],1); M.add(part,q,uvto(cell,uu),w,f)
    bx=lambda c:np.abs(c[:,0]-mouth[0]); mn=lambda *a:np.minimum.reduce(a)
    ms=lambda w:lambda c:mn(w-bx(c),c[:,1]-(mouth[1]+.045-.45*np.clip(bx(c)-.22,0,1)),mouth[1]+.235-.34*bx(c)-c[:,1],c[:,2]-(eye[2]-.6))
    if L.get('mous'): fur('mous',ms(.46 if L['mous']>1 else .36),4,.20 if L['mous']>1 else .13,.7)
    if L.get('beard'):
        ln=.26 if L['beard']<2 else .95; fur('beard',lambda c:mn(mouth[1]-.08+np.clip(bx(c)-.28,0,9)*1.35-c[:,1],c[:,1]-(chin[1]-.55),eye[1]-.15-c[:,1],c[:,2]-(ps.J('neck03____head')[2]+.32)),4,ln,.8 if L['beard']<2 else 1.1); fur('beard',ms(.42),4,.14,.7)
    # lofts
    allp=[(pc,W1) for pc,W1 in ((M.p[0],M.w[0]),(M.p[1],M.w[1]))]+[(vp,W0)]; hy=hip
    def sup(y,A,sel,dy=.35):
        r=np.full(len(A),.3)
        for q,w in allp:
            s=(np.abs(q[:,1]-y)<dy)&sel(w); q2=q[s][:,[0,2]]
            if len(q2): r=np.maximum(r,(q2@np.stack([np.sin(A),np.cos(A)])).max(0))
        return r
    trunk=lambda w:w[:,3:7].sum(1)<.3
    def loft(part,A,ys,rad,cell,wf,closed=True,cx=0,uvs=(1,1)):
        n=len(A); p=[];u=[];w=[]
        for i,y in enumerate(ys):
            r=rad(i,y); p.append(np.stack([np.sin(A)*r,np.full(n,y)if np.isscalar(y) else y,np.cos(A)*r],1)); u.append(np.stack([(A-A[0])/(A[-1]-A[0])*uvs[0],np.full(n,1-i/(len(ys)-1))*uvs[1]],1)); w.append(wf(p[-1]))
        f=[]; m=len(ys)
        for i in range(m-1):
            for q in range(n-1): a=i*n+q; f+=[[a,a+n,a+1],[a+1,a+n,a+n+1]]
        M.add(part,np.concatenate(p),uvto(cell,np.concatenate(u)),np.concatenate(w),f)
    kn=ps.J('lowerleg01.L____head')[1]
    def skw(p):
        t=np.clip((hy+.5-p[:,1])/(hy+.5-kn),0,1); s=np.clip(p[:,0]/1.6*.5+.5,0,1); s=s*s*(3-2*s); w=np.zeros((len(p),11)); lw=.8*t; sh=np.clip((kn+.3-p[:,1])/3.2,0,.55)*0; w[:,0]=1-lw; w[:,7]=lw*s; w[:,8]=lw*(1-s); return w
    rs_=rs(5)
    if L.get('skirt'):
        hem,fl=L['skirt']; hem=ground+hem*10; ytop=hy+(1.55 if name!='priest' else 1.2); A=np.linspace(-math.pi,math.pi,49); N=12; ys=np.linspace(ytop,hem,N); R=[sup(y,A,trunk)+.10 for y in ys]; 
        for i in range(1,N): R[i]=np.maximum(R[i],R[i-1]*(.995 if ys[i]>hy-.6 else 1)+(0 if ys[i]>hy-.6 else fl*.9*(1 if name!='woman' else .3)))
        R=[(np.roll(r[:-1],1)+r[:-1]*2+np.roll(r[:-1],-1))/4 for r in R]; R=[np.append(r,r[0]) for r in R]; fr=lambda i:(i/N)**1.5*(.17 if name!='woman' else .06)
        fold=np.sin(A*11+np.sin(A*3)*1.2)*.6+np.sin(A*17+1)*.4; rad=lambda i,y:R[i]*(1 if i else .97)+fold*fr(i); loft('skirt',A,ys,rad,'cotton',skw,uvs=(1,1))
        if L.get('apron'): B2=np.linspace(-.95,.95,17); rr=lambda i,y:np.interp(B2,A,R[i]+fold*fr(i))+.09; loft('apron',B2,ys[1:10],lambda i,y:rr(i+1,y),'floral',skw)
    elif L.get('apron'):
        ys=np.linspace(hy+1.0,kn+.2,9); B2=np.linspace(-1.05,1.05,17); R=[sup(y,B2,trunk)+.12 for y in ys]
        for i in range(1,9): R[i]=np.maximum(R[i],R[i-1]*.985)
        loft('apron',B2,ys,lambda i,y:R[i]+np.sin(B2*9)*.05*i/9,'cotton',skw)
    if L.get('cape'):
        A=np.linspace(math.pi*.36,math.pi*1.64,33); ny=ps.J('neck01____head')[1]; ys=np.linspace(ny+.15,kn-1.0,12); al=lambda w:w[:,0]*0<1; R=[sup(y,A,al,.4)+.14 for y in ys]; R[0]=R[0]*0+.95; R[1]=np.minimum(R[1],1.75); R[2]=np.minimum(R[2],2.45)
        for i in range(3,12): R[i]=np.maximum(np.minimum(R[i],3.6),R[i-1]*.99+.03)
        def cw(p): w=np.zeros((len(p),11)); t=np.clip((hy+2.5-p[:,1])/4,0,1); w[:,1]=1-t; w[:,0]=t; return w
        loft('cape',A,ys,lambda i,y:R[i]+np.sin(A*9)*.13*i/12,'wool',cw,uvs=(1,1))
    if L.get('scarf'):
        c=vp[F].mean(1); hh=eye[1]; ncy=ps.J('neck02____head')[1]; mask=(W0[F][:,:,2].mean(1)>.5)&(c[:,1]>ncy-.1); FF=F[mask]; a0=np.unique(FF); idx=np.full(NV,-1); idx[a0]=np.arange(len(a0)); f=idx[FF]
        q=vp[a0].copy(); fo=np.sqrt(((q[:,0])/.60)**2+((q[:,1]-(hh-.27))/np.where(q[:,1]>hh-.27,.74,.95))**2); g=np.where(q[:,2]>eye[2]-.95,(fo-1)*.6,1.); q,_,_,f=clip(q,np.zeros((len(q),1)),np.zeros((len(q),1)),f,g); ctr=np.array([0,hh+.1,eye[2]-1.0]); d=q-ctr; l=np.linalg.norm(d,axis=1,keepdims=True); 
        q=smooth(q,f,14,.6); d=q-ctr; l=np.linalg.norm(d,axis=1,keepdims=True); up=np.clip((q[:,1]-hh)/1.2,-1,1)[:,None]; q=q+d/l*(.20+.10*np.maximum(up,0)); q[:,1]+=.03; q=np.where((q[:,1]<chin[1]+.1)[:,None],q+np.stack([d[:,0]*.10,d[:,1]*0,d[:,2]*.06],1),q)
        an=np.arctan2(q[:,0],q[:,2]-ctr[2]); uu=np.stack([an/(2*math.pi)+.5,np.clip((q[:,1]-chin[1]+.8)/3.8,0,1)],1); M.add('scarf',q,uvto('floral',uu),np.tile(HB,(len(q),1)),f)
        # tails tied under the chin and the triangle down the back
        cz=ps.J('neck02____head')[2]; pts=[];uv=[];ff=[]
        for sx in(-1,1):
            b=len(pts)
            for i in range(6):
                t=i/5
                for e in(-1,1): pts.append([sx*(.03+.32*t)+e*(.06+.17*math.sin(t*2.6)),chin[1]-.22-1.05*t,eye[2]-.10+.32*t+.05*e]); uv.append([.3+.2*e*t,.2+t*.3])
            for i in range(5): a=b+i*2; ff+=[[a,a+2,a+1],[a+1,a+2,a+3]]
        w=np.zeros((len(pts),11)); w[:,2]=.5; w[:,1]=.5; M.add('scarf',np.array(pts),uvto('floral',np.array(uv)),w,ff)
        A=np.linspace(math.pi*.55,math.pi*1.45,15); ys=np.linspace(chin[1]+.15,chin[1]-2.3,7); bk=[sup(y,A,lambda w:w[:,0]<9,.3)+.10 for y in ys]
        def rr(i,y): lim=1.25 if i<2 else 1.9; return np.minimum(bk[i],lim)*np.where(np.abs(A-math.pi)<math.pi*.45*(1-i/6.3)+.03,1,.2)
        # triangle: narrow the angular range as it descends
        n=len(A); pts=[];uv=[];ff=[]
        for i,y in enumerate(ys):
            g=1-i/6.4; Ai=math.pi+(A-math.pi)*g; r=np.minimum(np.interp(Ai,A,bk[i]),1.2 if i==0 else 1.55 if i==1 else 2.2); pts+=list(np.stack([np.sin(Ai)*r,np.full(n,y),np.cos(Ai)*r+ (0 if i>1 else ctr[2]*.6)],1)); uv+=[[k/(n-1),.45-i*.06] for k in range(n)]
        for i in range(6):
            for q in range(n-1): a=i*n+q; ff+=[[a,a+n,a+1],[a+1,a+n,a+n+1]]
        w=np.zeros((len(pts),11)); t=np.repeat(np.clip(np.arange(7)/3,0,1),n); w[:,2]=1-t; w[:,1]=t; M.add('scarf',np.array(pts),uvto('floral',np.array(uv)),w,ff)
    P_=np.concatenate(M.p); P_=(P_-[0,ground,0])/10; W=np.concatenate(M.w); U=np.concatenate(M.u)
    g=lambda q:[round(float(x)/10-(ground/10 if i==1 else 0),4) for i,x in enumerate(q)]
    J={'hips':g([0,hip+.2,0]),'torso':g(ps.J('spine04____head')),'head':g(ps.J('neck02____head')),**{f'arm{k}':g(ps.S[k]) for k in'LR'},**{f'fore{k}':g(ps.E2[k]) for k in'LR'},**{f'leg{k}':g(ps.J(f'upperleg01.{k}____head')) for k in'LR'},**{f'shin{k}':g(ps.J(f'lowerleg01.{k}____head')) for k in'LR'}}
    hv=vp[(W0[:,2]>.9)&(np.arange(NV)<13380)]; J['eye']=g(eye); J['chin']=g(chin); J['headbox']=[g(hv.min(0)),g(hv.max(0))]; J['hand']=g(((ps.J('wrist.R____head')-ps.E['R'])@ps.R2['R'].T+ps.E2['R'])*.55+.45*vp[JI['finger3-1.R____head']].mean(0)); [J.update({f'grip{k}':g(np.mean([vp[JI[f'finger{f}-1.{k}____head']].mean(0) for f in range(2,6)],0)),f'tip{k}':g(np.mean([vp[JI[f'finger{f}-1.{k}____tail']].mean(0) for f in range(2,6)],0)),f'thumb{k}':g(vp[JI[f'finger1-3.{k}____tail']].mean(0)),f'nail{k}':g(vp[JI[f'finger3-3.{k}____tail']].mean(0))}) for k in 'LR']; J['height']=round(float((v[:13380,1].max()-ground)/10),3)
    J['belly']=round(float(sup(hy+1.6,np.array([0.]),trunk)[0]/10),3); J['chest']=round(float(sup(ps.J('spine01____head')[1],np.array([0.]),trunk)[0]/10),3); J['chestY']=g(ps.J('spine01____head'))[1]
    out={'J':J,'p':np.round(P_,5).reshape(-1).tolist(),'u':np.round(U,5).reshape(-1).tolist(),'w':np.round(W,3).reshape(-1).tolist(),'f':{k:np.concatenate(x).reshape(-1).tolist() for k,x in M.f.items()}}
    json.dump(out,default=float,fp=open(f'{OUT}/{name}.raw.json','w')); print(name,len(P_),{k:len(x)//3 for k,x in out['f'].items()},J['height'],J['hips'],J['torso'],J['armL'],J['foreL'])
if __name__=='__main__':
    os.makedirs(OUT,exist_ok=True)
    for n in sys.argv[3:]: bake(n)
