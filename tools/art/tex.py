"""Bakes the photographic / photo-derived material textures. usage: tex.py <0ad public.zip> <out>"""
import zipfile,io,sys,numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter,map_coordinates,zoom,sobel
Z=zipfile.ZipFile(sys.argv[1]); O=sys.argv[2]; T='art/textures/terrain/types/'
names=set(Z.namelist())
def dds(p,size=None,mode='RGB'):
    for e in('.png.cached.dds','.dds.cached.dds'):
        if p+e in names: im=Image.open(io.BytesIO(Z.read(p+e))); im=im.convert(mode); break
    else: return None
    if size: im=im.resize((size,size) if isinstance(size,int) else size,Image.LANCZOS)
    return np.asarray(im).astype('f4')/255
rng=np.random.default_rng(1748)
G=lambda a,s:gaussian_filter(a,(s,s)+(0,)*(a.ndim-2),mode='wrap')
def norm(h,k):  # height -> packed normal xy, y up = image up
    gx=(np.roll(h,-1,1)-np.roll(h,1,1))*k; gy=(np.roll(h,-1,0)-np.roll(h,1,0))*k; l=np.sqrt(gx*gx+gy*gy+1); return np.dstack([-gx/l*.5+.5,gy/l*.5+.5])
def noise(n,f,seed,oct=4,ay=1):
    r=np.random.default_rng(seed); o=np.zeros((n,n),'f4'); a=1;s=0
    for i in range(oct):
        gx,gy=max(1,int(f*2**i)),max(1,int(f*ay*2**i)); g=r.random((gy,gx)).astype('f4'); y=np.arange(n)/n*gy; x=np.arange(n)/n*gx
        o+=a*map_coordinates(g,np.meshgrid(y,x,indexing='ij'),order=1,mode='grid-wrap'); s+=a; a*=.5
    return o/s
def flat(a,s=90): # remove large-scale light so it tiles without visible blotches
    m=a.mean((0,1)); return np.clip(a*(m/np.maximum(G(a,s),.02))**.75,0,1)
def save(n,a,q=None):
    q=q or (68 if n.endswith('jpg') else 80)
    Image.fromarray((np.clip(a,0,1)*255+.5).astype('uint8')).save(f'{O}/{n}',quality=q,**({'subsampling':0} if n.endswith('jpg') else {'method':6}))
lum=lambda a:a@np.array([.3,.59,.11],'f4')
S=1024; ONLY=set(sys.argv[3].split(',')) if len(sys.argv)>3 else None; on=lambda n:ONLY is None or n in ONLY
# ---- masonry: every stone gets its own patch of photographed rock ----
rockA=flat(dds(T+'aegean_anatolia/cliff_04')); rockB=flat(dds(T+'aegean_anatolia/cliff_01')); sand=flat(dds(T+'aegean_anatolia/dirt_01'))
def patch(src,ox,oy,n=S,k=1.): 
    y,x=np.mgrid[0:n,0:n]; return src[((y*k).astype(int)+oy)%src.shape[0],((x*k).astype(int)+ox)%src.shape[1]]
def layout(n,hmin,hmax,wmin,wmax,seed,split=.25):
    r=np.random.default_rng(seed); ys=[0]
    while ys[-1]<n: ys.append(ys[-1]+r.integers(hmin,hmax))
    ys=np.round(np.array(ys)*n/ys[-1]).astype(int); R=[]
    for a,b in zip(ys[:-1],ys[1:]):
        xs=[0]
        while xs[-1]<n: xs.append(xs[-1]+r.integers(wmin,wmax))
        xs=np.round(np.array(xs)*n/xs[-1]).astype(int); o=r.integers(0,n)
        for c,d in zip(xs[:-1],xs[1:]):
            if b-a>hmin*1.35 and r.random()<split: m=a+int((b-a)*r.uniform(.35,.65)); R+=[(c+o,a,d+o,m),(c+o,m,d+o,b)]
            else: R.append((c+o,a,d+o,b))
    return R
def masonry(seed,hmin,hmax,wmin,wmax,gap,wob,mort,tones,relief,srcs,split=.25,rnd=9,sat=.35):
    n=S; wx=(noise(n,14,seed,3)-.5)*wob*2; wy=(noise(n,14,seed+1,3)-.5)*wob*2
    yy,xx=np.mgrid[0:n,0:n].astype('f4'); U=(xx+wx); V=(yy+wy)%n
    H=np.zeros((n,n),'f4'); C=np.zeros((n,n,3),'f4'); r=np.random.default_rng(seed+2); E=np.full((n,n),-99,'f4')
    for a,b,c,d in layout(n,hmin,hmax,wmin,wmax,seed+3,split):
        u=(U-a)%n; w,h=c-a,d-b; m=(u<w)&(V>=b)&(V<d)
        if not m.any(): continue
        uu,vv=u[m],V[m]-b; rad=min(w,h)*.28; dx=np.minimum(uu,w-uu)-gap/2; dy=np.minimum(vv,h-vv)-gap/2
        qx,qy=np.maximum(rad-dx,0),np.maximum(rad-dy,0); e=rad-np.hypot(qx,qy); E[m]=e
        s=srcs[r.integers(len(srcs))]; ox,oy=r.integers(0,2048,2); j,i=np.where(m); p=s[(j+oy)%2048,(i+ox)%2048]; g=(p@np.array([.3,.59,.11],'f4'))
        t=np.array(tones[r.integers(len(tones))],'f4')*r.uniform(.8,1.16); mean=g.mean()
        C[m]=((p/mean)*sat+(g/mean)[:,None]*(1-sat))*t; H[m]=np.clip(e/rnd,0,1)**.6*(1+r.uniform(-.25,.25))+(g-mean)*1.5+(uu/w-.5)*r.uniform(-.3,.3)+(vv/h-.5)*r.uniform(-.3,.3)
    jo=1-np.clip(E/2.2,0,1); mc=patch(sand,3,77); mc=mc/mc.mean()*np.array(mort,'f4'); C=C*(1-jo[...,None])+mc*jo[...,None]; H=H*(1-jo)+(-.35+lum(mc)*.5)*jo
    ao=np.clip(1+(H-G(H,7))*.45,.45,1.12); C*=ao[...,None]; st=noise(n,3,seed+9,5); C*=(.86+.28*st)[...,None]
    return C,H,relief
lime=[(.50,.485,.45),(.56,.54,.49),(.44,.44,.43),(.53,.48,.40),(.42,.42,.41),(.60,.58,.53)]
if on('stone'):
    C,H,k=masonry(5,46,96,70,210,5,7,(.50,.47,.41),lime,3.2,[rockA,rockB]); save('stone.webp',C); save('stone_n.jpg',np.dstack([norm(H,k),np.clip(.9-.12*H,0,1)]))
if on('ashlar'):
    q=[(.58,.56,.50),(.55,.54,.50),(.62,.59,.52)]; C,H,k=masonry(31,120,150,230,420,4,2.5,(.50,.47,.41),q,3,[rockA],0,7,.3); save('ashlar.webp',C); save('ashlar_n.jpg',np.dstack([norm(H,k),np.clip(.88-.1*H,0,1)]))
# irregular flagstones (plateia, kalderimia): warped voronoi
def flags(seed,cells,tones,mort,relief):
    n=S; r=np.random.default_rng(seed); P=(np.stack(np.meshgrid(np.arange(cells),np.arange(cells)),-1).reshape(-1,2)+.5+r.uniform(-.38,.38,(cells*cells,2)))*n/cells
    yy,xx=np.mgrid[0:n,0:n].astype('f4'); xx=xx+(noise(n,10,seed,3)-.5)*22; yy=yy+(noise(n,10,seed+1,3)-.5)*22; D1=np.full((n,n),1e9,'f4');D2=D1.copy();I=np.zeros((n,n),int)
    for k,(px,py) in enumerate(P):
        dx=np.abs((xx-px+n/2)%n-n/2); dy=np.abs((yy-py+n/2)%n-n/2); d=np.hypot(dx,dy); c=d<D1; D2=np.where(c,D1,np.minimum(D2,d)); I=np.where(c,k,I); D1=np.where(c,d,D1)
    e=(D2-D1)*.5-2; g=patch(rockA,0,0); C=np.zeros((n,n,3),'f4'); H=np.zeros((n,n),'f4')
    for k in range(len(P)):
        m=I==k; ox,oy=r.integers(0,2048,2); j,i=np.where(m); p=rockA[(j+oy)%2048,(i+ox)%2048]; l=p@np.array([.3,.59,.11],'f4'); t=np.array(tones[r.integers(len(tones))])*r.uniform(.82,1.15); C[m]=((l/l.mean())[:,None]*.6+p/l.mean()*.4)*t; H[m]=(l-l.mean())*.8+r.uniform(-.15,.15)
    H+=np.clip(e/6,0,1)**.6; jo=1-np.clip(e/2.5,0,1); mc=patch(sand,9,9); mc=mc/mc.mean()*np.array(mort); C=C*(1-jo[...,None])+mc*jo[...,None]; H=H*(1-jo)-.3*jo; C*=np.clip(1+(H-G(H,6))*.4,.5,1.1)[...,None]; return C,H,relief
# ---- roofs ----
def tiles(seed,nx,ny,cols):
    n=S; r=np.random.default_rng(seed); yy,xx=np.mgrid[0:n,0:n].astype('f4'); w,h=n/nx,n/ny; row=(yy//h).astype(int); u=(xx%w)/w; v=(yy%h)/h; col=(xx//w).astype(int)
    barrel=.5-.5*np.cos(np.clip(u/.66,0,1)*2*np.pi); barrel=barrel**.6-.1*np.clip((u-.66)/.05,0,1)*np.clip((1-u)/.05,0,1); v=(v+.10*(barrel-.5))%1; j=r.uniform(-.06,.06,(ny,nx))[row%ny,col%nx]; H=barrel*.9+v*.75+j*2 # lower end of each tile lies on top of the next
    lip=np.clip((v-.93)/.05,0,1); t=np.array(cols)[r.integers(0,len(cols),(ny,nx))][row%ny,col%nx]*r.uniform(.86,1.1,(ny,nx))[row%ny,col%nx][...,None]
    g=lum(patch(rockB,50,90)); g=g/g.mean(); d=noise(n,9,seed,5); C=t*(.72+.28*g)[...,None]*(.75+.5*d)[...,None]; li=np.clip((noise(n,26,seed+4,4)-.6)*7,0,1)*np.clip((noise(n,4,seed+5,3)-.42)*4,0,1); C=C*(1-li[...,None]*.75)+np.array([.50,.49,.38])*li[...,None]*.75
    ao=np.clip(.5+.65*(barrel*.7+.35),.32,1)*(1-.55*np.clip(1-v/.12,0,1)); C*=ao[...,None]; return C,H,2.6*n/1024*3
if on('tile'):
    C,H,k=tiles(3,16,8,[(.58,.30,.20),(.62,.34,.23),(.53,.28,.20),(.65,.39,.28),(.50,.30,.23)]); save('tile.webp',C); save('tile_n.jpg',np.dstack([norm(H,k),np.clip(.82+.05*H,0,1)]))
def slate(seed):
    n=S; H=np.zeros((n,n),'f4'); C=np.zeros((n,n,3),'f4'); r=np.random.default_rng(seed); ny=12; h=n/ny; yy,xx=np.mgrid[0:n,0:n].astype('f4'); yy=(yy+(noise(n,18,seed,3)-.5)*16)%n
    for row in range(ny):
        xs=[0]
        while xs[-1]<n: xs.append(xs[-1]+r.integers(60,150))
        xs=np.array(xs)*n/xs[-1]; o=r.integers(0,n)
        for a,b in zip(xs[:-1],xs[1:]):
            u=(xx-a-o)%n; y0=row*h; end=h+r.uniform(-7,7); m=(u<b-a)&(yy>=y0)&(yy<y0+h); 
            j,i=np.where(m); ox,oy=r.integers(0,2048,2); p=rockA[(j+oy)%2048,(i+ox)%2048]; l=p@np.array([.3,.59,.11],'f4'); t=np.array([(.36,.37,.38),(.42,.42,.41),(.31,.32,.34),(.45,.43,.39)][r.integers(4)])*r.uniform(.8,1.2); uu=u[m]; e=np.minimum(uu,b-a-uu)
            v=(yy[m]-y0)/h; H[m]=v*1.0+r.uniform(-.12,.12)+(l-l.mean())*.7-(e<2.5)*.6; C[m]=((l/l.mean())[:,None]*.7+p/l.mean()*.3)*t*(1-.55*np.clip(1-v/.1,0,1))[:,None]*(1-(e<2.5)*.5)[:,None]
    li=np.clip((noise(n,22,seed+4,4)-.56)*8,0,1)[...,None]*.6; C=C*(1-li)+np.array([.52,.52,.42])*li; return C,H,3.2
if on('slate'):
    C,H,k=slate(8); save('slate.webp',C); save('slate_n.jpg',np.dstack([norm(H,k),np.clip(.72+.1*H,0,1)]))
# ---- plaster, wood, corrugated sheet, asphalt ----
def res(a,n): return a[::S//n,::S//n]
if on('plaster'):
    p=noise(S,5,71,6); f=noise(S,90,72,3); H=f*.5+p*.6; cr=np.clip(1-np.abs(noise(S,6,73,5)-.5)*90,0,1)*np.clip((noise(S,3,74)-.5)*4,0,1); C=np.ones((S,S,3))*np.array([.90,.885,.85])*(.84+.22*p+.05*f)[...,None]*(1-.12*cr)[...,None]; save('plaster.webp',C[::2,::2]); save('plaster_n.jpg',np.dstack([norm(H-.1*cr,1.6),np.full((S,S),.92)])[::2,::2])
def wood(seed,planks,base):
    n=S; r=np.random.default_rng(seed); yy,xx=np.mgrid[0:n,0:n]; w=n/planks; k=(xx//w).astype(int); u=(xx%w)/w; g=noise(n,128,seed,4,ay=1/24); g2=noise(n,28,seed+1,5,ay=1/9); kn=r.uniform(.72,1.2,planks)[k%planks]; e=np.minimum(u,1-u)*w; gap=np.clip(1-e/3,0,1)
    C=np.array(base)*(kn*(.55+.6*g+.3*(g2-.5)))[...,None]*(1-.8*gap)[...,None]; gr=lum(C)[...,None]; C=C*.75+gr*.25*np.array([1.02,1,.95]); return C,g*.7+g2*.2-gap*1.2,2.4
if on('wood'):
    C,H,k=wood(21,7,(.80,.74,.66)); save('wood.webp',C[::2,::2]); save('wood_n.jpg',np.dstack([norm(H,k),np.clip(.8+.1*H,0,1)])[::2,::2])
if on('sheet'):
    yy,xx=np.mgrid[0:S,0:S]; H=np.sin(xx/S*np.pi*2*16)*.5; ru=np.clip((noise(S,9,91,7,ay=.35)-.57)*9,0,1); C=np.array([.55,.565,.57])*(.86+.24*noise(S,20,92,4))[...,None]*(.82+.18*H*2)[...,None]; C=C*(1-ru[...,None])+np.array([.36,.18,.09])*(.6+.8*noise(S,40,93,4))[...,None]*ru[...,None]; save('sheet.webp',C[::2,::2]); save('sheet_n.jpg',np.dstack([norm(H*7,1.2),.38+.5*ru])[::2,::2])
if on('flag'):
    C,H,k=flags(77,7,[(.60,.57,.50),(.55,.53,.49),(.64,.60,.53),(.50,.49,.46)],(.40,.36,.29),2.6); save('flag.webp',C); save('flag_n.jpg',np.dstack([norm(H,k),np.clip(.84-.12*H,0,1)]))
if on('paint'): # painted pressed-steel roofing; the colour comes from the vertices
    n=512; yy,xx=np.mgrid[0:n,0:n]; u=(xx/n*8)%1; H=np.exp(-((u-.5)/.10)**2)+.35*np.exp(-((u-.0)/.05)**2)+.35*np.exp(-((u-1)/.05)**2); st=np.clip((yy/n*2)%1/.03,0,1); H=H+.25*st
    d=noise(n,3,31,6,ay=.25); f=noise(n,24,32,4,ay=.12); C=np.ones((n,n,3))*(.80+.16*d+.08*f)[...,None]*(.90+.10*np.clip(H,0,1))[...,None]*(.86+.14*st)[...,None]; save('paint.webp',C); save('paint_n.jpg',np.dstack([norm(H*5,.9),np.clip(.42+.3*(1-d),0,1)]))
# ---- terrain array: 8 layers stacked vertically ----
def ter(p,k=1.,gain=(1,1,1),fl=60):
    a=dds(T+p); n=dds(T+p+'_norm'); 
    if a.shape[0]!=2048: a=np.tile(a,(2,2,1)); n=None if n is None else np.tile(n,(2,2,1))
    a=np.asarray(Image.fromarray((flat(a,fl)*255).astype('uint8')).resize((S,S),Image.LANCZOS)).astype('f4')/255*np.array(gain); h=lum(a); h=np.clip((h-G(h,40))*2.2+.5,0,1)
    if n is None: nn=norm(h,1.8)
    else: nn=np.asarray(Image.fromarray((n*255).astype('uint8')).resize((S,S),Image.LANCZOS)).astype('f4')/255; nn=nn[...,:2]
    return a,np.dstack([nn,h])
if on("ground"):
    L=[ter('temperate/grass_05',gain=(.95,.98,.8)),ter('aegean_anatolia/grass_01',gain=(1,.98,.85)),ter('alpine_arctic/forestfloor_01',gain=(.95,.86,.76)),ter('aegean_anatolia/cliff_04',gain=(1.1,1.06,.98)),ter('aegean_anatolia/rocks_dirt_01',gain=(1,1,1)),ter('aegean_anatolia/dirt_rocks_01',gain=(1.08,.98,.84))]
    # river cobbles: photographed gravel is too fine, so generate rounded stones from rock photos
    def pebbles(seed,n=S):
        r=np.random.default_rng(seed); H=np.full((n,n),0.,'f4'); C=patch(sand,0,0)/sand.mean()*np.array([.34,.33,.30]); tn=[(.62,.61,.58),(.50,.51,.52),(.42,.43,.44),(.70,.68,.63),(.52,.46,.40),(.36,.39,.40)]
        for q,(cnt,lo,hi) in enumerate(((2600,5,11),(900,11,24),(190,24,46))):
            for _ in range(cnt):
                cx,cy=r.uniform(0,n,2); a,b=r.uniform(lo,hi),0; b=a*r.uniform(.55,.9); th=r.uniform(0,np.pi); R=int(a)+3; X=np.arange(int(cx)-R,int(cx)+R+1); Y=np.arange(int(cy)-R,int(cy)+R+1); dx,dy=np.meshgrid(X-cx,Y-cy); u=(dx*np.cos(th)+dy*np.sin(th))/a; v=(-dx*np.sin(th)+dy*np.cos(th))/b; d=np.abs(u)**2.4+np.abs(v)**2.4; m=d<1
                if not m.any(): continue
                iy,ix=np.ix_(Y%n,X%n); h=np.sqrt(np.clip(1-d,0,1))*b*.045+q*.12; old=H[iy,ix]; mm=m&(h>old*.6); H[iy,ix]=np.where(mm,h,old); o=r.integers(0,1900,2); p=rockA[o[0]:o[0]+len(Y),o[1]:o[1]+len(X)]; l=lum(p); t=np.array(tn[r.integers(6)])*r.uniform(.8,1.15); sh=np.clip(.45+.75*np.sqrt(np.clip(1-d,0,1)),0,1.1); C[iy,ix]=np.where(mm[...,None],(l/l.mean()*.5+.5)[...,None]*t*sh[...,None],C[iy,ix])
        return np.clip(C,0,1),np.dstack([norm(H,4.5),np.clip(H/2.2,0,1)])
    L[4]=pebbles(77)
    C,H,k=flags(12,7,[(.50,.49,.46),(.44,.44,.43),(.55,.52,.46),(.47,.46,.44)],(.36,.34,.29),3); L.append((C,np.dstack([norm(H,k),np.clip(H*.6+.3,0,1)])))
    g=ter('alpine_arctic/gravel_dirt_01'); a=lum(g[0])[...,None]; a=a/a.mean(); cr=np.clip(1-np.abs(noise(S,5,173,6)-.5)*110,0,1)*np.clip((noise(S,3,174)-.45)*5,0,1); L.append((np.clip((.62+.38*a)*np.array([.225,.225,.23])*(.85+.3*noise(S,4,8,4))[...,None]*(1-.5*cr)[...,None],0,1),np.dstack([(g[1][...,:2]-.5)*.8+.5,np.clip(g[1][...,2]-.5*cr,0,1)])))
    save('ground.webp',np.vstack([a for a,_ in L]),74); save('ground_n.jpg',np.vstack([np.dstack([G(b[...,:2],.6),b[...,2]]) for _,b in L]),58)
    