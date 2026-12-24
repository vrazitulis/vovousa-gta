"""Bake real geodata -> compact game assets.  usage: bake.py <vectors_dir> <rasters_dir> <out_dir>
Local frame: origin = the 1748 stone bridge, +x east, +z SOUTH, metres. Playable square 4096 m, centre z=+800."""
import numpy as np, json, os, sys, zlib, struct, math
from PIL import Image
from pyproj import Transformer
from shapely.geometry import shape, Polygon, LineString, Point, box
from shapely.ops import linemerge, unary_union
from shapely.strtree import STRtree
from shapely import affinity
from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates, maximum_filter, minimum_filter, uniform_filter
V,R,O=sys.argv[1:4]
LON,LAT=21.04905,39.93695
T=Transformer.from_crs("EPSG:4326",f"+proj=tmerc +lat_0={LAT} +lon_0={LON} +k=1 +ellps=WGS84 +units=m",always_xy=True)
def P(c):
    x,y=T.transform(c[0],c[1]); return (x,-y)
X0,Z0,N,C=-2048.,-1248.,2049,2.
L=lambda n:json.load(open(f'{V}/{n}.json')); nm=lambda r:(r.get('names') or {}).get('primary')
gx=X0+np.arange(N)*C; gz=Z0+np.arange(N)*C; GX,GZ=np.meshgrid(gx,gz)
play=box(X0+4,Z0+4,X0+4092,Z0+4092)
smooth=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def png(path,a):   # 8-bit gray, filter 0 -> trivially decodable without canvas
    a=np.asarray(a,'uint8'); raw=b''.join(b'\0'+r.tobytes() for r in a)
    ch=lambda t,d:struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d))
    open(path,'wb').write(b'\x89PNG\r\n\x1a\n'+ch(b'IHDR',struct.pack('>IIBBBBB',a.shape[1],a.shape[0],8,0,0,0,0))+ch(b'IDAT',zlib.compress(raw,9))+ch(b'IEND',b''))

# ---------- bare-earth terrain: Copernicus DSM minus canopy ----------
chm=np.load(R+'/chm.npy'); cop=np.load(R+'/cop.npy')
cb=gaussian_filter(chm,14)
H=map_coordinates(cop,[(GZ-(Z0+2048-2300))/10,(GX+2300)/10],order=3)-0.7*cb[::2,::2]
H=gaussian_filter(H,5)
hs=lambda x,z,A=None:map_coordinates(H if A is None else A,[(np.atleast_1d(z)-Z0)/C,(np.atleast_1d(x)-X0)/C],order=1,mode='nearest')

# ---------- helpers on polylines ----------
def dens(pts,st=2.):
    l=LineString(pts); n=max(2,int(l.length/st)+1); return np.array([l.interpolate(t).coords[0] for t in np.linspace(0,l.length,n)])
def dist(lines,rad,vals=None):
    """min distance grid to polylines [(pts,hw)], optional per-vertex value of nearest"""
    D=np.full((N,N),1e3,'f4'); W=np.zeros((N,N),'f4')
    for k,(pts,hw) in enumerate(lines):
        for i in range(len(pts)-1):
            a,b=pts[i],pts[i+1]
            i0=max(0,int((min(a[0],b[0])-rad-X0)/C)); i1=min(N,int((max(a[0],b[0])+rad-X0)/C)+2)
            j0=max(0,int((min(a[1],b[1])-rad-Z0)/C)); j1=min(N,int((max(a[1],b[1])+rad-Z0)/C)+2)
            if i0>=i1 or j0>=j1: continue
            x,z=GX[j0:j1,i0:i1],GZ[j0:j1,i0:i1]; dx,dz=b[0]-a[0],b[1]-a[1]; q=dx*dx+dz*dz or 1e-9
            t=np.clip(((x-a[0])*dx+(z-a[1])*dz)/q,0,1); d=np.hypot(x-a[0]-t*dx,z-a[1]-t*dz)-hw
            m=d<D[j0:j1,i0:i1]; D[j0:j1,i0:i1][m]=d[m]
            if vals is not None: W[j0:j1,i0:i1][m]=(vals[k][i]*(1-t)+vals[k][i+1]*t)[m]
    return (D,W) if vals is not None else D

# ---------- roads ----------
HW={'secondary':3.3,'unclassified':2.4,'residential':1.9,'service':1.7,'track':1.7,'path':.7,'footway':.7,'steps':.8,'pedestrian':1.5}
roads=[]
for r in L('segment'):
    if r['subtype']!='road': continue
    g=LineString([P(c) for c in r['geometry']['coordinates']]).intersection(play)
    for p in (g.geoms if hasattr(g,'geoms') else [g]):
        if p.geom_type=='LineString' and p.length>3: roads.append(dict(c=r['class'],n=nm(r),p=np.array(p.coords)))
print('roads',len(roads))
# A few village lanes follow the satellite image instead of the map where the two disagree and a house would stand on the lane
# (roads.json: "was" = first and last point of the mapped lane). The trees below keep using the mapped lanes for their random draws.
roads0=[dict(r) for r in roads]
for f in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'roads.json'))):
    r=[r for r in roads if all(np.hypot(*(r['p'][k]-np.array(q)))<.2 for k,q in zip((0,-1),f['was']))]; assert len(r)==1,f; r=r[0]; P0=r['p']; n=np.array(f['p'],float)
    if 'near' in f: i,j=[int(np.hypot(*(P0-np.array(q)).T).argmin()) for q in f['near']]; r['p']=np.vstack([P0[:i],n,P0[j+1:]])
    else: ends=[any(np.hypot(*(o['p']-q).T).min()<.1 for o in roads if o is not r) for q in (n[0],n[-1])]; dead=[not any(np.hypot(*(o['p']-q).T).min()<.1 for o in roads if o is not r) for q in(P0[0],P0[-1])]; r['p']=np.vstack(([] if dead[0] or ends[0] else [P0[:1]])+[n]+([] if dead[1] or ends[1] else [P0[-1:]]))

# ---------- the Aoos ----------
rv=[LineString([P(c) for c in r['geometry']['coordinates']]) for r in L('water') if r['class']=='river' and r['geometry']['type']=='LineString']
m=linemerge(rv); m=max(m.geoms,key=lambda g:g.intersection(play).length) if hasattr(m,'geoms') else m
m=m.intersection(play.buffer(3)); m=max(m.geoms,key=lambda g:g.length) if hasattr(m,'geoms') else m
rp=dens(m.coords,4.)
rp=np.c_[gaussian_filter1d(rp[:,0],2,mode='nearest'),gaussian_filter1d(rp[:,1],2,mode='nearest')]
if rp[0,1]<rp[-1,1]: rp=rp[::-1]      # flows south -> north
s=np.r_[0,np.cumsum(np.hypot(*np.diff(rp,axis=0).T))]
low=minimum_filter(H,15); prof=hs(rp[:,0],rp[:,1],low)-1.3
prof=np.minimum.accumulate(prof); prof=gaussian_filter1d(prof,14,mode='nearest')
rl=LineString(rp); weirs=[]
for r in L('infrastructure'):
    if r['class']=='weir':
        c=LineString([P(c) for c in r['geometry']['coordinates']]).centroid
        if play.contains(c):
            w=rl.project(c); weirs.append(w); prof=prof+.55*np.sign(w-s+1e-6)*np.exp(-np.abs(s-w)/70)
prof=np.minimum.accumulate(prof)
# half width: from bare gravel in the canopy + base
rw=np.full(len(rp),7.5); rw+=2.2*np.sin(s/47)+1.4*np.sin(s/19+1); rw=np.where(np.hypot(rp[:,0],rp[:,1])<60,np.minimum(rw,7),rw); rw=gaussian_filter1d(rw,6)
print('river',len(rp),round(s[-1]),'m',prof[0],prof[-1],'weirs',[round(w) for w in weirs])

# ---------- streams ----------
streams=[]
for r in L('water'):
    if r['class']=='stream':
        g=LineString([P(c) for c in r['geometry']['coordinates']]).intersection(play)
        for p in (g.geoms if hasattr(g,'geoms') else [g]):
            if p.geom_type=='LineString' and p.length>25:
                q=dens(p.coords,4.); h=hs(q[:,0],q[:,1])
                if h[0]<h[-1]: q=q[::-1];h=h[::-1]
                streams.append(dict(n=nm(r),p=q,big=nm(r)=='Ασπρόρεμα'))

# The brook "La Pounti" runs under the square and comes out of an arch in its retaining wall (seen in photographs; OSM draws it straight on).
for t in streams:
    if np.hypot(*(t['p'][0]-[74.8,18.7]))<3:
        t['p']=np.array([(31.8,17.9),(29.6,19.2),(27.2,20.4),(24.8,21.6),(21.6,23.1),(18.2,24.7),(15,26),(12,27)]); t['fy']=np.array([965.9,965.75,965.55,965.3,964.95,964.5,964.0,963.6])
# the lower riverside terrace, the flagged lane south of the brook, and the steps down from the bridgehead (levels estimated from photographs)
LOW=Polygon([(14.2,-1.5),(21.2,-4.4),(27.2,4.76),(30.34,16.18),(29.2,17),(24,19.4),(17,22.4),(14.6,20),(13.4,12),(13,5)]); LOWY=967.2
LANE=Polygon([(33.7,20.1),(30.4,21.4),(25.9,23.6),(20.0,26.6),(20.6,31),(21.6,37.5),(23.6,41),(28,40.3),(25.9,31.3),(30.7,24.6),(34.2,23.6)]); LANEY=966.95
EDGE=LineString([(21.63,-4.25),(27.2,4.76),(30.34,16.18),(35.68,22.17)]); STAIR=((18.9,-8.6),(17.6,-2.0),970.2,LOWY); ENDY=(969.9,970.4)

# ---------- grade roads into the slope ----------
order=[('track','path','footway','steps'),('service','residential','pedestrian','unclassified'),('secondary',)]
for cl in order:
    ls=[];vs=[]
    for r in roads:
        if r['c'] in cl and r['c'] not in('path','footway','steps'):
            q=dens(r['p'],3.); h=hs(q[:,0],q[:,1]); sm=gaussian_filter1d(h,6,mode='nearest')
            t=np.minimum(np.arange(len(h)),np.arange(len(h))[::-1])/8; t=np.clip(t,0,1)
            ls.append((q,HW[r['c']])); vs.append(h*(1-t)+sm*t)
    if ls:
        D,W=dist(ls,14,vs); w=1-smooth(.6,7,D); H=H*(1-w)+W*w
H=np.where(True,gaussian_filter(H,.8),H)

# ---------- buildings ----------
church=None; B=[]
raw=[]
for r in L('building'):
    g=shape(r['geometry']); g=max(g.geoms,key=lambda a:a.area) if g.geom_type=='MultiPolygon' else g
    p=Polygon([P(c) for c in g.exterior.coords]).buffer(0)
    if p.geom_type!='Polygon' or p.area<12 or not play.contains(p.centroid): continue
    raw.append((r,p))
# Agia Paraskevi: not mapped as a building in OSM. Placed in the only clearing (1 m canopy model) at the top of the
# footpath that OSM names after it. Footprint size is an estimate for a small single-nave country chapel.
AP=(-434.,-877.); apa=math.radians(-12)
def rectp(c,hw,hd,a): return Polygon([(c[0]+u*hw*math.cos(a)-v*hd*math.sin(a),c[1]+u*hw*math.sin(a)+v*hd*math.cos(a)) for u,v in((-1,-1),(1,-1),(1,1),(-1,1))])
raw.append((dict(sources=[dict(dataset='OpenStreetMap')],names=dict(primary='Αγία Παρασκευή'),**{'class':'chapel'}),rectp(AP,4.6,2.7,apa)))
raw.sort(key=lambda t:(t[0]['sources'][0]['dataset']!='OpenStreetMap',-t[1].area)); keep=[]
roadU=unary_union([LineString(r['p']).buffer(HW[r['c']]*.75) for r in roads if r['c'] not in('path',)])
for r,p in raw:
    if any(p.intersection(q).area>.15*p.area for _,q in keep): continue
    keep.append((r,p))
def rects(p):
    mr=p.minimum_rotated_rectangle; c=np.array(mr.exterior.coords)[:4]; e=c[1]-c[0]; f=c[2]-c[1]
    if np.hypot(*e)<np.hypot(*f): e=f
    an=math.atan2(e[1],e[0]); o=p.centroid; q=affinity.rotate(p,-math.degrees(an),origin=o)
    out=[]; rest=q
    for _ in range(3):
        if rest.is_empty or rest.area<14 or (out and rest.area<.12*p.area): break
        xs=sorted({round(x,1) for g in (rest.geoms if hasattr(rest,'geoms') else [rest]) for x,_ in g.exterior.coords}|{round(x,1) for x,_ in q.exterior.coords})
        ys=sorted({round(y,1) for g in (rest.geoms if hasattr(rest,'geoms') else [rest]) for _,y in g.exterior.coords}|{round(y,1) for _,y in q.exterior.coords})
        if len(xs)>14: xs=list(np.linspace(xs[0],xs[-1],12))
        if len(ys)>14: ys=list(np.linspace(ys[0],ys[-1],12))
        best=None
        for i,a in enumerate(xs):
            for b in xs[i+1:]:
                if b-a<2.2: continue
                for j,c0 in enumerate(ys):
                    for d in ys[j+1:]:
                        if d-c0<2.2: continue
                        A=(b-a)*(d-c0); k=box(a,c0,b,d)
                        gain=k.intersection(rest).area-2.2*(A-k.intersection(q).area)-.02*A
                        if best is None or gain>best[0]: best=(gain,a,c0,b,d)
        if best is None or best[0]<8: break
        _,a,c0,b,d=best; out.append((a,c0,b,d)); rest=rest.difference(box(a,c0,b,d).buffer(.3))
    if not out: a,c0,b,d=q.bounds; out=[(a,c0,b,d)]
    res=[]
    for a,c0,b,d in out:
        cc=affinity.rotate(Point((a+b)/2,(c0+d)/2),math.degrees(an),origin=o)
        res.append([round(cc.x,2),round(cc.y,2),round((b-a)/2,2),round((d-c0)/2,2),round(an,4)])
    return res
rng=np.random.default_rng(1748)
pads=[]
for r,p in keep:
    p=p.simplify(.35); p=Polygon(p.exterior) if p.exterior.is_ccw else Polygon(list(p.exterior.coords)[::-1])
    c=np.array(p.exterior.coords)[:-1]; h=hs(c[:,0],c[:,1]); cx,cz=p.centroid.x,p.centroid.y
    n=nm(r); k='house'
    if r.get('class')=='church': k='church'
    elif r.get('class')=='chapel': k='chapel'
    elif n and 'Υδροκίνησης' in n: k='museum'
    elif n and 'αταφ' in n: k='refuge'
    elif r.get('class') in('hut','shelter','farm') or p.area<28: k='shed'
    lv=1 if k in('shed','chapel') else (2 if p.area<230 else 2); 
    if k=='house' and h.max()-h.min()<1.2 and rng.random()<.25: lv=1
    if k=='house' and p.area>150 and rng.random()<.3: lv=3
    y=float(np.mean(h)*.5+h.max()*.5); pads.append((p,y))
    B.append(dict(k=k,n=n,p=np.round(c,2).tolist(),r=rects(p),y=y,lo=float(h.min()),lv=lv,roof=int(rng.choice([0,1,2],p=[.5,.27,.23])),wall=int(rng.choice([0,1,2],p=[.6,.28,.12])),s=int(rng.integers(1e6))))
# Corrections traced by hand from 0.5 m satellite imagery of 22 July 2024 (roofs.json). Entries are found by the centroid
# of the footprint they correct. rect = [x, z, width, depth, degrees] and poly are roof outlines, so the walls are set back
# a little. Applied after every random draw above, and the trees below still use the first footprints for their own draws,
# which keeps everything that is not corrected exactly where it was.
keep0=list(keep); FIX=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'roofs.json'))); r2=np.random.default_rng(2024); gone=[]
cen=np.array([p.centroid.coords[0] for _,p in keep0]); ccw_=lambda p:p if p.exterior.is_ccw else Polygon(list(p.exterior.coords)[::-1])
# how each roof material looks from the ground (dry, sunlit); the measured colours only add the difference between roofs, because haze flattens them
BASE=dict(p=(196,102,82),t=(158,122,98),s=(142,138,128),g=(150,156,158),w=(222,224,220),f=(196,190,176))
mc={m:np.median([[int(e['col'][i:i+2],16) for i in(1,3,5)] for e in FIX if e.get('m')==m and 'col' in e],0) for m in BASE}
def tint(e):
    v=np.array([int(e['col'][i:i+2],16) for i in(1,3,5)],float) if 'col' in e else mc[e['m']]; d=np.clip(v-mc[e['m']],-34,34); d=d if e['m'] in 'pt' else d.mean()+.45*(d-d.mean()); hid=v[1]>v[0]+6 and e['m'] in 'pt'   # greener than red: a tree covers the roof
    return '#%02x%02x%02x'%tuple(int(c) for c in np.clip(np.array(BASE[e['m']])+(0 if hid else 1.15)*d,40,250))
def flatb(p,b):
    c=np.round(np.array(p.exterior.coords)[:-1],2); h=hs(c[:,0],c[:,1]); b.update(p=c.tolist(),r=rects(p),y=float(np.mean(h)*.5+h.max()*.5),lo=float(h.min())); return b
for e in FIX:
    o=e.get('rect'); q=None
    if o: q=rectp(o[:2],o[2]/2,o[3]/2,math.radians(o[4]))
    elif 'poly' in e: q=Polygon(e['poly'])
    if q is not None: q=ccw_(q.buffer(-.35,join_style=2)); assert q.geom_type=='Polygon',e
    if e.get('new'):
        b=flatb(q,dict(k=e.get('k','house'),n=None,p=0,r=0,y=0,lo=0,lv=e.get('lv',1),roof=2,wall=int(r2.choice([0,1,2],p=[.6,.28,.12])),s=int(r2.integers(1e6)))); B.append(b); keep.append((dict(names=None),q)); pads.append((q,b['y']))
    else:
        d=np.hypot(*(cen-np.array(e['at'])).T); i=int(d.argmin()); assert d[i]<1,(e['at'],d[i]); b=B[i]
        if e.get('drop'): gone.append(i); continue
        if 'shift' in e: q=ccw_(affinity.translate(keep0[i][1],*e['shift']))
        if q is not None: flatb(q,b); keep[i]=(keep[i][0],q); pads[i]=(q,b['y'])
        if 'k' in e: b['k']=e['k']
        if 'lv' in e: b['lv']=e['lv']
        elif b['k']=='shed': b['lv']=1
    if e.get('form')=='ruin': b['k']='ruin'; b['lv']=1; continue
    if 'm' in e: b['m']=e['m']; b['c']=tint(e)
    if e.get('form') not in(None,'hip'): b['f']=e['form']
for i in sorted(gone,reverse=True): del B[i],keep[i],pads[i]
for i,b in enumerate(B):   # a lean-to rises towards the building it stands against, or towards the hill
    if b.get('f')!='lean': continue
    q=max(b['r'],key=lambda r:r[2]*r[3]); u=(-math.sin(q[4]),math.cos(q[4]),q[3]) if q[2]>=q[3] else (math.cos(q[4]),math.sin(q[4]),q[2]); s=[]
    for g in(1,-1):
        P_=Point(q[0]+g*u[0]*(u[2]+.6),q[1]+g*u[1]*(u[2]+.6)); near_=min(k[1].distance(P_) for j,k in enumerate(keep) if j!=i); s.append((8 if near_<1.2 else 0)+float(hs(np.array([P_.x]),np.array([P_.y]))[0]))
    b['h']=1 if s[0]>=s[1] else -1
print('buildings',len(B),[ (b['k'],b['n']) for b in B if b['n']])
allR=dist([(dens(r['p'],6),HW[r['c']]) for r in roads if r['c'] not in('path','footway','steps')],16)
for p,y in pads:
    a,b,c,d=p.buffer(5).bounds; i0,i1,j0,j1=int((a-X0)/C),int((c-X0)/C)+2,int((b-Z0)/C),int((d-Z0)/C)+2
    for j in range(max(j0,0),min(j1,N)):
        for i in range(max(i0,0),min(i1,N)):
            dd=p.distance(Point(gx[i],gz[j])); w=.55*(1-min(1,dd/4))*float(smooth(.3,3.5,allR[j,i])); H[j,i]=H[j,i]*(1-w)+(y-.15)*w

# level yards round the refuge (its flagged terrace) and St George (its porch)
for (r,_),(p,y) in zip(keep,pads):
    n=nm(r) or ''
    if 'αταφ' in n or 'Γεώργ' in n:
        for j in np.where(np.abs(gz-p.centroid.y)<34)[0]:
            for i in np.where(np.abs(gx-p.centroid.x)<34)[0]:
                w=1-float(smooth(5.6,14,p.distance(Point(gx[i],gz[j])))); w*=float(smooth(-.3,2.5,allR[j,i])); H[j,i]=H[j,i]*(1-w)+(y-.12)*w
# level the little terrace round the chapel
for j in np.where(np.abs(gz-AP[1])<26)[0]:
    for i in np.where(np.abs(gx-AP[0])<26)[0]:
        d=math.hypot(gx[i]-AP[0],gz[j]-AP[1]); w=1-float(smooth(9,20,d)); H[j,i]=H[j,i]*(1-w)+w*float(hs(*AP)[0])
print('Agia Paraskevi ground',hs(*AP),'bridge ends',hs(0,0))
# ---------- plaza ----------
plaza=[Polygon([P(c) for c in r['geometry']['coordinates'][0]]) for r in L('land_use') if r['class']=='plaza'][0]
pv=np.array(plaza.exterior.coords)[:-1]; rq=np.array([[28,-27],[36.5,-10.7],[52,5],[68,22]]); q=np.r_[pv,rq,rq]; A=np.c_[q,np.ones(len(q))]  # photographs show a nearly level terrace about 3 m above the riverside one
pl=np.array([.045,-.03,970.7-38*.045+6*.03]); print('plaza plane',pl); py=float(pl@[plaza.centroid.x,plaza.centroid.y,1])
for j in range(N):
    if abs(gz[j]-plaza.centroid.y)>60: continue
    for i in np.where(np.abs(gx-plaza.centroid.x)<60)[0]:
        w=1-min(1,plaza.distance(Point(gx[i],gz[j]))/8); w=w*w*(3-2*w); H[j,i]=H[j,i]*(1-w)+float(pl@[gx[i],gz[j],1])*w

# ---------- bridges ----------
bridges=[]
for r in L('infrastructure'):
    if r['class']=='bridge' and r['geometry']['type']=='LineString':
        q=LineString([P(c) for c in r['geometry']['coordinates']])
        if play.contains(q): bridges.append(dict(n=nm(r),p=np.array(q.coords),k='stone' if nm(r) and 'Βωβούσας' in nm(r) else 'foot' if nm(r) and 'Πουντ' in nm(r) else 'road'))
for r in roads:   # any other crossing of the Aoos gets a plain timber/concrete bridge
    x=LineString(r['p']).intersection(rl)
    for q in (x.geoms if hasattr(x,'geoms') else [] if x.is_empty else [x]):
        if q.geom_type!='Point': continue
        near=[b for b in bridges if LineString(b['p']).distance(q)<14]
        if not near:
            l=LineString(r['p']); t=l.project(q); a,b=l.interpolate(max(0,t-14)),l.interpolate(min(l.length,t+14))
            bridges.append(dict(n=None,p=np.array([a.coords[0],b.coords[0]]),k='foot' if r['c'] in('path','footway') else 'road')); print('extra bridge',r['c'],q)
# ---------- carve water ----------
sl=[];sv=[]
for t in streams:
    h=hs(t['p'][:,0],t['p'][:,1]); y=np.minimum.accumulate(h)-(.9 if t['big'] else .55); y=t.get('fy',y); t['y']=y; t['w']=2.6 if t['big'] else 1.1
    sl.append((t['p'],t['w'])); sv.append(y)
roadD=dist([(dens(r['p'],6),HW[r['c']]) for r in roads if r['c'] not in('path','footway','steps')],16)
D,W=dist(sl,9,sv); bed=W-.45+np.maximum(0,D)*.55; w=(1-smooth(1.5,6,D))*smooth(.2,2.2,roadD); H=H*(1-w)+np.minimum(H,bed)*w; streamD=D
D=np.full((N,N),1e3);W=np.zeros((N,N));
Dc,W=dist([(rp,0)],42,[prof]); _,RW=dist([(rp,0)],42,[rw]); riverD=Dc-RW
inside=W-.25-1.35*np.clip(1-(Dc/np.maximum(RW,1))**2,0,1)
bank=np.maximum(H,W+.35+np.clip(riverD,0,12)*.12); t=smooth(0,9,riverD); bank=(W+.1)*(1-t)+bank*t
H=np.where(Dc>40,H,np.where(riverD<0,inside,bank))
# the abutments: photographs show both ends of the deck standing about 6.5 m above the water
def ends(b):
    q=b['p']; d=q[-1]-q[0]; l=np.hypot(*d); u=d/l; ext=8 if b['k']!='stone' else (41.0-l)/2   # published deck length: 41.00 m
    return q[0]-u*ext,q[-1]+u*ext,u
for b in bridges:
    if b['k']!='stone': continue
    a0,a1,u=ends(b)
    for c,o,y in((a0,-u,ENDY[0]),(a1,u,ENDY[1])):
        if (c[0]>0)!=(y==ENDY[1]): y=ENDY[0] if y==ENDY[1] else ENDY[1]
        d=np.hypot(GX-c[0]-np.clip((GX-c[0])*o[0]+(GZ-c[1])*o[1],0,5)*o[0],GZ-c[1]-np.clip((GX-c[0])*o[0]+(GZ-c[1])*o[1],0,5)*o[1]); w=(1-smooth(2.2,13,d))*smooth(-1,4,riverD); H=np.where(H<y,H*(1-w)+y*w,H)
# terraces of the square
up=plaza.buffer(1.2)
for j in np.where(np.abs(gz-10)<50)[0]:
    for i in np.where(np.abs(gx-35)<40)[0]:
        q=Point(gx[i],gz[j]); e=EDGE.distance(q)
        if LOW.buffer(.3).contains(q): H[j,i]=LOWY-.06
        elif LANE.buffer(.2).contains(q): H[j,i]=LANEY-.06
        elif up.contains(q): H[j,i]=float(pl@[gx[i],gz[j],1])-(.06 if plaza.contains(q) else 0) if e>2.4 else min(H[j,i],LOWY-.1)
        else:
            sx,sz=STAIR[1][0]-STAIR[0][0],STAIR[1][1]-STAIR[0][1]; t=((gx[i]-STAIR[0][0])*sx+(gz[j]-STAIR[0][1])*sz)/(sx*sx+sz*sz); off=abs((gx[i]-STAIR[0][0])*sz-(gz[j]-STAIR[0][1])*sx)/math.hypot(sx,sz)
            if -.15<t<1.15 and off<2.6: H[j,i]=STAIR[2]+(STAIR[3]-STAIR[2])*min(1,max(0,t))-.15
for b in bridges:
    q=b['p']; e=[float(hs(*q[0])[0]),float(hs(*q[-1])[0])]; near=[k for k in range(len(rp)) if np.hypot(*(rp[k]-q.mean(0)))<25]
    b['w']=float(prof[near[0]]) if near else min(e)-2
    a0,a1,u=ends(b); l=np.hypot(*(q[-1]-q[0]))
    b['a']=[round(float(v),2) for v in a0]; b['b']=[round(float(v),2) for v in a1]; b['ya']=float(hs(*a0)[0]); b['yb']=float(hs(*a1)[0]); print('bridge',b['k'],b['n'],round(l),b['a'],b['b'],round(b['ya'],1),round(b['yb'],1),'water',round(b['w'],1))
H=np.maximum(H,H.min())
h0=float(math.floor(H.min())); q=np.round((H-h0)/.03).astype('int64'); print('H',H.min(),H.max())
r=q.copy(); r[:,1:]-=q[:,:-1]; r2=r.copy(); r2[1:]-=r[:-1]   # 2-D gradient predictor
zz=np.where(r2>=0,2*r2,-2*r2-1).astype('int64'); print('resid max',zz.max()); assert zz.max()<65536
png(O+'/height.png',np.vstack([zz&255,zz>>8]))

# ---------- masks ----------
enc=lambda d,k=12.:np.clip(128-d*k,0,255)
asph=dist([(dens(r['p'],6),HW[r['c']]) for r in roads if r['c'] in('secondary','unclassified')],14)
cob=dist([(dens(r['p'],6),HW[r['c']]) for r in roads if r['c'] in('residential','service','pedestrian')],14)
dirt=dist([(dens(r['p'],6),HW[r['c']]) for r in roads if r['c'] in('track','path','footway','steps')],14)
mask=np.zeros((N,N),bool)
from PIL import ImageDraw
im=Image.new('L',(N,N)); ImageDraw.Draw(im).polygon([((x-X0)/C,(z-Z0)/C) for x,z in plaza.exterior.coords],fill=1); pm=np.array(im)>0
cob=np.where(pm,-6,cob)
fd=np.clip(gaussian_filter(chm,3)[::2,::2]*22,0,255)
Image.fromarray(np.dstack([enc(asph),enc(np.minimum(cob,99)),fd])[:2048,:2048].astype('uint8')).save(O+'/maskA.png',optimize=True)
wet=np.minimum(riverD,streamD+1.0)
Image.fromarray(np.dstack([enc(wet,8),enc(dirt),np.zeros((N,N))])[:2048,:2048].astype('uint8')).save(O+'/maskB.png',optimize=True)
def tone(a):
    f=a.astype('f4')/255; f=np.clip(f*1.75+.01,0,1)**.92; return (f*255).astype('uint8')
sat=tone(np.load(R+'/tci.npy').transpose(1,2,0)[:1024,:1024]).astype('f4'); _b4,_b8=[np.load(f'{R}/{n}.npy').astype('f4') for n in('sum_B04','sum_B08')]; _v=(_b8-_b4)/(_b8+_b4+1); from scipy.ndimage import zoom
_v=smooth(.42,.72,zoom(_v,1025/_v.shape[0],order=1)[:1024,:1024])[...,None]; sat=sat*(1-_v*np.array([.26,.02,.16])); _l=sat@np.array([.3,.6,.1]); _o=(smooth(.86,1.02,sat[...,0]/np.maximum(sat[...,1],1))*(1-smooth(95,150,_l)))[...,None]*.45; sat=sat*(1-_o)+_l[...,None]*np.array([.86,1.12,.62])*_o
Image.fromarray(np.clip(sat,0,255).astype('uint8')).save(O+'/sat.jpg',quality=88)
Image.fromarray(tone(np.load(R+'/tcifar.npy').transpose(1,2,0)[:1024,:1024])).save(O+'/satfar.jpg',quality=85)

# ---------- far mountains (60 m -> 120 m) ----------
F=np.max([np.load(f'{R}/far_{a}_{b}.npy') for a,b in((39,20),(39,21),(40,20),(40,21))],axis=0); print('far',F.shape,F.min(),F.max())
F=gaussian_filter(F,.8)[::2,::2]; q=np.round(F).astype(int); png(O+'/far.png',np.vstack([q&255,q>>8]))

# ---------- trees: local maxima of the 1 m canopy model ----------
g=gaussian_filter(chm,.6); pk=(g==maximum_filter(g,size=5))&(chm>3.2); X1,Z1=-2048.+np.arange(chm.shape[1]),Z0+np.arange(chm.shape[0]); nearV=np.zeros(chm.shape,bool)
for cx,cz,rr in((0,40,650),(546,2454,320),(-434,-877,220)): nearV|=((X1[None,:]-cx)**2+(Z1[:,None]-cz)**2)<rr*rr
pk|=(g==maximum_filter(g,size=5))&(chm>1.2)&(chm<=3.2)&nearV   # bushes and young trees where the player spends time
edge0=np.minimum(np.minimum(*[dist([(dens(r['p'],6),HW[r['c']]) for r in roads0 if r['c'] in q],14) for q in(('secondary','unclassified'),('residential','service','pedestrian'))]),dist([(dens(r['p'],6),HW[r['c']]) for r in roads0 if r['c'] in('track','path','footway','steps')],14)); edge0=np.where(pm,-6,edge0); edge1=np.minimum(np.minimum(asph,cob),dirt)
jj,ii=np.where(pk); x=-2048.+ii; z=Z0+jj; h=chm[pk]
nd=lambda n:(lambda r,i:(i-r)/(i+r+1))(np.load(f'{R}/{n}_B04.npy'),np.load(f'{R}/{n}_B08.npy'))
at=lambda A:A[np.clip(((z-Z0)/8).astype(int),0,512),np.clip(((x+2048)/8).astype(int),0,512)]
sN,wN,pN=nd('sum'),nd('win'),nd('spr'); evg=np.minimum(at(wN),at(pN))/np.maximum(at(sN),.2)
print('peaks',len(x),'evergreen ratio pct',np.percentile(evg,[5,25,50,75,95]))
gi=lambda A:A[np.clip(((z-Z0)/C).round().astype(int),0,N-1),np.clip(((x-X0)/C).round().astype(int),0,N-1)]
ok=(gi(edge0)>1.3)&(gi(riverD)>.5)&(gi(streamD)>.3)&(x>X0+6)&(x<X0+4090)&(z>Z0+6)&(z<Z0+4090)
tr=STRtree([p.buffer(1.6) for _,p in keep0]+[Point(AP).buffer(10.5)]+[plaza.buffer(2),LOW.buffer(1.2),LANE.buffer(1.2),LineString(STAIR[:2]).buffer(3),Point(-27.8,76).buffer(5),Point(-57,84).buffer(3)]+[LineString([b['a'],b['b']]).buffer(6) for b in bridges])
hit=np.unique(tr.query([Point(a,b) for a,b in zip(x,z)],predicate='intersects')[0]); ok[hit]=False
x,z,h,evg=x[ok],z[ok],h[ok],evg[ok]; el=hs(x,z)
near=np.hypot(x,z-200); jit=rng.random(len(x)); thin=(near<900)|(jit<min(1,190000/len(x))); x,z,h,evg,el=[a[thin] for a in(x,z,h,evg,el)]
ty=np.where(evg<.62,1,0); ty=np.where((ty==0)&(el>1350)&(rng.random(len(x))<.45),2,ty); lowr=np.abs(gi(riverD))<14; ty=np.where(lowr|(h<=3.2),1,ty)  # 0 black pine,1 broadleaf,2 fir/bosnian pine
x=x+rng.uniform(-.4,.4,len(x)); z=z+rng.uniform(-.4,.4,len(x))
# The canopy model misses much woodland that photographs and Sentinel-2 show (river gallery, ravine, gardens): infill where the red band is dark and NDVI high.
bl=lambda n,x,z:map_coordinates(np.load(f'{R}/{n}.npy').astype('f4'),[(z-Z0)/8,(x+2048)/8],order=1,mode='nearest')
s=5.3; xx,zz=np.meshgrid(np.arange(X0+8,X0+4088,s),np.arange(Z0+8,Z0+4088,s)); xx=(xx+rng.uniform(-1.9,1.9,xx.shape)).ravel(); zz=(zz+rng.uniform(-1.9,1.9,zz.shape)).ravel()
core=np.min([np.hypot(xx-a,zz-b)-r_ for a,b,r_ in((0,30,420),(546,2454,200),(-420,-840,120))],0); mr=dist([(dens(r_['p'],12),0) for r_ in roads0 if r_['c'] in('secondary','unclassified','track') and r_['p'][:,1].max()>-500],320)
gi2=lambda A:A[np.clip(((zz-Z0)/C).round().astype(int),0,N-1),np.clip(((xx-X0)/C).round().astype(int),0,N-1)]; keepP=np.maximum(1-smooth(0,380,core),.26*(1-smooth(20,300,gi2(mr)))); m=rng.random(len(xx))<keepP; xx,zz=xx[m],zz[m]
g2=lambda A:A[np.clip(((zz-Z0)/C).round().astype(int),0,N-1),np.clip(((xx-X0)/C).round().astype(int),0,N-1)]
from scipy.spatial import cKDTree
b4,b8=bl('sum_B04',xx,zz),bl('sum_B08',xx,zz); nd4=(b8-b4)/(b8+b4+1); wood=(1-smooth(330,600,b4))*smooth(.58,.74,nd4); rv_=np.abs(g2(riverD)); cd_=cKDTree(np.array([p.centroid.coords[0] for _,p in keep0])).query(np.c_[xx,zz])[0]; vil=np.hypot(xx-10,zz-20)<330
wood=np.maximum(wood,np.where(vil&(rv_<26),.62,0)); wood=np.maximum(wood,np.where(vil&(cd_<34),.20,0)); wood=np.where((np.hypot(xx-2,zz-14)<17),0,wood)   # photographs: willows and walnuts along both banks, trees between the houses
m=rng.random(len(xx))<wood*.9; xx,zz,b8,wood=xx[m],zz[m],b8[m],wood[m]
ok=(g2(edge0)>1.5)&(g2(riverD)>.8)&(g2(streamD)>.5)&((g2(riverD)>4)|(np.abs(g2(riverD))>1.4)); hit=np.unique(tr.query([Point(a,b) for a,b in zip(xx,zz)],predicate='intersects')[0]); ok[hit]=False
from scipy.spatial import cKDTree
d0,_=cKDTree(np.c_[x,z]).query(np.c_[xx,zz]); ok&=(d0>3.1)&(np.hypot(xx-388,zz-564)>34)&(np.hypot(xx+274,zz-505)>16); cl=cKDTree(np.array([p.centroid.coords[0] for _,p in keep0])).query(np.c_[xx,zz])[0]; xx,zz,b8,cl,wood=[a[ok] for a in(xx,zz,b8,cl,wood)]
wn=(lambda i,r_:(i-r_)/(i+r_+1))(bl('win_B08',xx,zz),bl('win_B04',xx,zz)); low_=(np.abs(g2(riverD))<45)|(cl<45); br=(rng.random(len(xx))<np.where(low_,.86,np.where((b8>3500)|(wn<.45),.75,.10)))
hh=np.where(br,rng.uniform(6,12.5,len(xx)),rng.uniform(11,20,len(xx))); hh=np.where(cl<22,np.minimum(hh,rng.uniform(4.5,9,len(xx))),hh); print('infill',len(xx),'broadleaf',int(br.sum()))
x=np.r_[x,xx]; z=np.r_[z,zz]; h=np.r_[h,hh]; ty=np.r_[ty,br.astype(int)]
hit=np.unique(STRtree([p.buffer(1.6) for _,p in keep]).query([Point(a,b) for a,b in zip(x,z)],predicate='intersects')[0]); q=gi(np.where(np.abs(edge0-edge1)>.05,edge1,9))>1; q[hit]=False; x,z,h,ty=x[q],z[q],h[q],ty[q]; print('trees under corrected roofs and lanes',int((~q).sum()))
ci=np.clip(((x-X0)//128).astype(int),0,31); cj=np.clip(((z-Z0)//128).astype(int),0,31); c=cj*32+ci; o=np.argsort(c,kind='stable')
cnt=np.bincount(c,minlength=1024); dx=((x-X0)%128*2); dz=((z-Z0)%128*2)
M=len(o); W_=512; rows=math.ceil(M/W_); pad=lambda a:np.r_[a,np.zeros(rows*W_-M)].reshape(rows,W_)
png(O+'/trees.png',np.vstack([pad(dx[o]),pad(dz[o]),pad(np.clip(h[o]*6,0,255)),pad(ty[o])])); print('trees',M,np.bincount(ty))

rd=lambda a,n=2:np.round(np.asarray(a,float),n).tolist()
pois=[dict(n=nm(r),k=r['class'],p=rd(P(r['geometry']['coordinates'])),e=r.get('elevation')) for r in L('land')+L('infrastructure')+L('water') if r['geometry']['type']=='Point' and (play.contains(Point(P(r['geometry']['coordinates']))) or r['class']=='peak')]
world=dict(x0=X0,z0=Z0,n=N,c=C,h0=h0,hq=.03,treeRows=rows,treeN=M,treeCounts=cnt.tolist(),far=dict(half=15360,n=F.shape[0]),
 roads=[dict(c=r['c'],n=r['n'],p=rd(r['p'],1)) for r in roads],river=dict(p=rd(rp,1),y=rd(prof),w=rd(rw,1),weirs=rd(weirs,1)),
 streams=[dict(n=t['n'],p=rd(t['p'],1),y=rd(t['y']),w=t['w']) for t in streams],plaza=rd(np.array(plaza.exterior.coords)[:-1]),plazaY=py,plazaP=rd(pl,5),low=dict(p=rd(np.array(LOW.exterior.coords)[:-1]),y=LOWY),lane=dict(p=rd(np.array(LANE.exterior.coords)[:-1]),y=LANEY),edge=rd(np.array(EDGE.coords)),stair=dict(a=STAIR[0],b=STAIR[1],y0=STAIR[2],y1=STAIR[3]),
 bridges=[dict(k=b['k'],n=b['n'],a=b['a'],b=b['b'],ya=rd(b['ya']),yb=rd(b['yb']),w=rd(b['w'])) for b in bridges],pois=pois,buildings=[{**b,'y':round(b['y'],2),'lo':round(b['lo'],2)} for b in B])
json.dump(world,open(O+'/world.json','w'),ensure_ascii=False,separators=(',',':'))
