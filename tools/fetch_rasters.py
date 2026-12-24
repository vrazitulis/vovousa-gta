# Clip every raster source to local metric grids. origin = 1748 bridge. x east, z south (metres).
import rasterio,numpy as np,sys,os
from rasterio.warp import reproject,Resampling
from rasterio.transform import from_origin
from rasterio.windows import from_bounds
from pyproj import Transformer
from concurrent.futures import ThreadPoolExecutor
out=sys.argv[1]
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif',GDAL_HTTP_MAX_RETRY='4',GDAL_HTTP_RETRY_DELAY='2')
LON,LAT=21.04905,39.93695
crs=f"+proj=tmerc +lat_0={LAT} +lon_0={LON} +k=1 +x_0=0 +y_0=0 +ellps=WGS84 +units=m"
def grab(name,url,half,res,rs,cy=0,bands=1,dtype='float32'):
    with rasterio.Env():
        with rasterio.open('/vsicurl/'+url) as s:
            n=int(round(2*half/res))+1
            T=from_origin(-half-res/2,cy+half+res/2,res,res)
            a=np.zeros((bands,n,n),dtype)
            for b in range(bands): reproject(rasterio.band(s,b+1),a[b],dst_transform=T,dst_crs=crs,resampling=rs)
            np.save(f'{out}/{name}.npy',a[0] if bands==1 else a); print(name,s.crs,s.res,a.shape,a.min(),a.max(),flush=True)
C='https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N%d_00_E%03d_00_DEM/Copernicus_DSM_COG_10_N%d_00_E%03d_00_DEM.tif'
S='https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/34/T/EK/'
CY=-800 # playable centre 800 m south of the bridge: room for both Agia Paraskevi (north) and the refuge (south)
J=[]
for la,lo in((39,21),(39,20),(40,21),(40,20)): J.append((f'far_{la}_{lo}',C%(la,lo,la,lo),15360,60,Resampling.bilinear))
J.append(('cop',C%(39,21,39,21),2300,10,Resampling.cubic,CY))
J.append(('chm','https://dataforgood-fb-data.s3.amazonaws.com/forests/v1/alsgedi_global_v6_float/chm/122011103.tif',2048,1,Resampling.nearest,CY))
sm=S+'2024/8/S2B_34TEK_20240815_0_L2A/'; wi=S+'2024/11/S2A_34TEK_20241118_0_L2A/'; sp=S+'2025/4/S2A_34TEK_20250419_0_L2A/'
J.append(('tci',sm+'TCI.tif',2048,4,Resampling.cubic,CY,3,'uint8'))
J.append(('tcifar',sm+'TCI.tif',15360,30,Resampling.average,0,3,'uint8'))
for n,u in(('sum',sm),('win',wi),('spr',sp)):
    for b in('B04','B08','B11'): J.append((f'{n}_{b}',u+b+'.tif',2048,8,Resampling.bilinear,CY))
def run(j):
    try: grab(*j)
    except Exception as e: print('ERR',j[0],e)
with ThreadPoolExecutor(8) as ex: list(ex.map(run,J))
