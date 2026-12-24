import pyarrow.fs as fs, pyarrow.dataset as ds, pyarrow.compute as pc, pyarrow.parquet as pq, json,sys,time,os
from shapely import wkb
from shapely.geometry import mapping
from concurrent.futures import ThreadPoolExecutor
out=sys.argv[1]
opt={k:v for k,v in (('proxy_options',os.environ.get('HTTPS_PROXY')),('tls_ca_file_path',os.environ.get('SSL_CERT_FILE'))) if v}
s3=fs.S3FileSystem(anonymous=True,region='us-west-2',**opt)
x0,y0,x1,y1=20.98,39.89,21.11,39.99
def scan(p):
    for a in range(4):
        try:
            f=pq.ParquetFile(s3.open_input_file(p)); md=f.metadata; res=[]
            names={md.row_group(0).column(i).path_in_schema:i for i in range(md.num_columns)}
            rgs=[]
            for r in range(md.num_row_groups):
                g=md.row_group(r); st=lambda c:g.column(names['bbox.'+c]).statistics
                if st('xmin').min<x1 and st('xmax').max>x0 and st('ymin').min<y1 and st('ymax').max>y0: rgs.append(r)
            if rgs:
                t=f.read_row_groups(rgs)
                b=t['bbox']; m=pc.and_(pc.and_(pc.less(pc.struct_field(b,'xmin'),x1),pc.greater(pc.struct_field(b,'xmax'),x0)),pc.and_(pc.less(pc.struct_field(b,'ymin'),y1),pc.greater(pc.struct_field(b,'ymax'),y0)))
                res=t.filter(m).to_pylist()
            return res
        except Exception as e: err=e; time.sleep(2)
    print('FAIL',p,str(err)[:200]); return []
for th,ty in [("buildings","building"),("places","place"),("transportation","segment"),("base","water"),("base","land_use"),("base","land"),("base","infrastructure"),("divisions","division")]:
    t=time.time()
    fl=[i.path for i in s3.get_file_info(fs.FileSelector(f"overturemaps-us-west-2/release/2026-12-16.0/theme={th}/type={ty}/")) if i.path.endswith('.parquet')]
    with ThreadPoolExecutor(24) as ex: rows=[r for l in ex.map(scan,fl) for r in l]
    for r in rows: r['geometry']=mapping(wkb.loads(r['geometry']))
    json.dump(rows,open(f"{out}/{ty}.json","w"),default=str,ensure_ascii=False)
    print(ty,len(fl),'files',len(rows),'rows',round(time.time()-t),'s',flush=True)
