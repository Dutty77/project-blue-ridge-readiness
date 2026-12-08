import json,os,re,sys
from PIL import Image
picks=json.load(open('picks.json'))
mc=json.load(open('cands.json')); mo=json.load(open('cands_ov.json'))
OUT='/workspace/blue-ridge-readiness-site-v22-thumbs/public/thumbs'
os.makedirs(OUT,exist_ok=True)
for f in os.listdir(OUT): os.remove(os.path.join(OUT,f))
images={}; alias={}
for cid,p in picks.items():
    if p.startswith('='): alias[cid]=p[1:]; continue
    if p.startswith('o'): meta=mo[cid][int(p[1:])]; src=f'cands/{cid}/{p}.jpg'; origin='Openverse'
    else: meta=mc[cid][int(p)]; src=f'cands/{cid}/{p}.jpg'; origin='Wikimedia Commons'
    im=Image.open(src).convert('RGB')
    w,h=im.size; s=min(w,h); l=(w-s)//2; t=(h-s)//2
    # bias crop slightly upward for tall photos
    if h>w: t=int((h-s)*0.35)
    im=im.crop((l,t,l+s,t+s)).resize((112,112),Image.LANCZOS)
    fn=f'{cid}.webp'
    im.save(os.path.join(OUT,fn),'WEBP',quality=68,method=6)
    title=re.sub(r'^File:','',meta['title']); title=re.sub(r'\.(jpe?g|png)$','',title,flags=re.I)
    lic=meta['lic']
    if lic.lower().startswith('pdm') or lic.lower()=='pdm': lic='Public domain'
    images[cid]=dict(file=fn,title=title[:110],by=(meta.get('artist') or 'Unknown')[:80],license=lic,licenseUrl=meta.get('licurl',''),page=meta['page'],origin=origin)
json.dump(dict(images=images,alias=alias),open('images.json','w'),indent=1)
sizes=[os.path.getsize(os.path.join(OUT,f)) for f in os.listdir(OUT)]
print(len(images),len(alias),sum(sizes),max(sizes),sum(sizes)/len(sizes))
from collections import Counter
print(Counter(v['license'] for v in images.values()))
