import re,sys,collections
sys.path.insert(0,'.')
from rules2 import R,STRIP
from allnames import names
S=re.compile(STRIP,re.I)
rules=[(i,re.compile(r,re.I)) for i,r,_ in R]
def match(n):
    low=n.lower()
    parts=S.split(low)
    head=parts[0].strip() or low
    for i,r in rules:
        if r.search(head): return i
    if ':' in low:
        after=S.split(low.split(':',1)[1].strip())[0].strip()
        for i,r in rules:
            if r.search(after): return i
    return None
if __name__=='__main__':
    by=collections.defaultdict(list); un=[]; seen=set()
    for l,n in names:
        if (l,n) in seen: continue
        seen.add((l,n))
        m=match(n)
        if m: by[m].append((l,n))
        else: un.append((l,n))
    which=sys.argv[1]
    if which=='u':
        for l,n in un: print(l,'|',n[:100])
    else:
        lo,hi=int(sys.argv[2]),int(sys.argv[3])
        for i,_ in rules[lo:hi]:
            if i in by:
                print('##',i,len(by[i]))
                for l,n in by[i][:int(sys.argv[4])]: print('   ',n[:70])
    print('unmatched',len(un),'of',len(seen))
