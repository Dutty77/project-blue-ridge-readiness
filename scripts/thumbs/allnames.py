import json,glob,os,re
D='/workspace/blue-ridge-readiness-site-v22-thumbs/data'
names=[]  # (list, name)
for l,l2,sec,k,n in [(x.split('\t')[0],0,x.split('\t')[1],x.split('\t')[2],x.rstrip('\n').split('\t')[3]) for x in open('items.tsv')]:
    lst='food'
    if 'gear' in l: lst='gear'
    elif 'health' in l: lst='health'
    elif 'power' in l: lst='power'
    elif 'defense' in l: lst='defense'
    elif 'jar' in l: lst='jars'
    names.append((lst,n))
# livestock
g=json.load(open(D+'/households/demo/gear.json'))['livestock']
def walk(o):
    if isinstance(o,dict):
        if 'name' in o and isinstance(o['name'],str) and 'key' in o: names.append(('livestock',o['name']))
        for v in o.values(): walk(v)
    elif isinstance(o,list):
        for x in o: walk(x)
walk(g)
s=json.load(open(D+'/shared/seed-bank.json'))
for c in s['crops']: names.append(('seedbank',c['name']))
for c in s['plants']: names.append(('seedbank',c['name']))
m=json.load(open(D+'/shared/meat-game.json'))
for t in m['types']: names.append(('meat',t.get('name') or t.get('label') or t['id']))
