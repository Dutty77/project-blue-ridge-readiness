import json,sys,os,shutil,re
sys.path.insert(0,'/workspace/blue-ridge-readiness-thumbs-work')
import importlib,rules2
importlib.reload(rules2)
SITE=sys.argv[1]
imgs=json.load(open('/workspace/blue-ridge-readiness-thumbs-work/images.json'))
images=imgs['images']; alias=imgs['alias']
files={k:v['file'] for k,v in images.items()}
for k,t in alias.items(): files[k]=files[t]
# extra aliases (no own picture)
extra={'fridge':'freezer','crop-greens_mustard_turnip':'crop-collards','crop-onion':'onions','crop-garlic':'onions','crop-potato':'potatoes','crop-bean_dry':'dry-beans','crop-bean_snap_bush':'crop-bean_snap_pole'}
seeds={}
for k,t in extra.items():
    if t in files and k not in files: files[k]=files[t]
sb=json.load(open(SITE+'/data/shared/seed-bank.json'))
for c in sb['crops']: seeds['crop-'+c['id']]='crop-'+c['id']
for c in sb['plants']: seeds['plant-'+c['id']]='plant-'+c['id']
seeds['crop-onion']='onions'; seeds['crop-garlic']='onions'; seeds['crop-potato']='potatoes'; seeds['crop-bean_dry']='dry-beans'
seeds['crop-bean_snap_bush']='crop-bean_snap_pole'; seeds['crop-greens_mustard_turnip']='crop-collards'
seeds['crop-cannabis']='seed-packet'; seeds['cannabis']='seed-packet'
icons={i:ic for i,_,ic in rules2.R}
icons.update({'crop-herbs_cool':'sprout','plant-aloe':'sprout'})
for k in list(seeds): 
    icons.setdefault(k,'sprout')
lists={'default':'compass','food':'wheat','health':'kitaid','gear':'tent','power':'bolt','defense':'shield','livestock':'chicken','seedbank':'sprout','dogfood':'bone','doghealth':'bone','jars':'mason','meat':'bowl'}
rules=[[i,r] for i,r,_ in rules2.R]
compact=dict(rules=rules,files=files,icons=icons,lists=lists,seeds=seeds,strip=rules2.STRIP)
json.dump(compact,open(SITE+'/lib/thumb-rules.json','w'),separators=(',',':'))
out=os.path.join(SITE,'public/thumbs')
json.dump(sorted(set(files.values())),open(out+'/index.json','w'))
manifest=dict(
  version=1,
  note="Small list-item thumbnails. Each file is a 112x112 WebP cropped and resized from a free-licensed photo. Many items share one picture; rules match the item name. Items with no picture get a category icon.",
  generated="2026-12-06",
  sizePx=112,
  images={k:dict(images[k]) for k in images},
  aliases=alias|{k:v for k,v in extra.items()},
  rules=[dict(id=i,match=r) for i,r in rules],
  seeds=seeds, listIcons=lists, icons=icons)
os.makedirs(SITE+'/data/shared',exist_ok=True)
json.dump(manifest,open(SITE+'/data/shared/thumbnails.json','w'),indent=1)
print('files',len(set(files.values())),'rules',len(rules),'bytes',os.path.getsize(SITE+'/lib/thumb-rules.json'))
