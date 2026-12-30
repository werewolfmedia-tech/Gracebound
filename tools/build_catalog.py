"""Rebuild the bundled factual tables. This script is not used at runtime."""
from pathlib import Path
import collections, hashlib, json, re, sys, urllib.request, unicodedata
from concurrent.futures import ThreadPoolExecutor

ROOT=Path(__file__).resolve().parents[1]
CACHE=ROOT/'.work'
UI=ROOT/'app/ui'
manifest=Path(__file__).with_name('sources.json')
def verify_source(record):
    repo,rev,file,sha=record
    dst=CACHE/repo.split('/')[-1]/file
    if not dst.exists():
        dst.parent.mkdir(parents=True,exist_ok=True)
        with urllib.request.urlopen(f'https://raw.githubusercontent.com/{repo}/{rev}/{file}',timeout=45) as src:
            content=src.read()
        assert hashlib.sha256(content).hexdigest()==sha, file
        dst.write_bytes(content)
    assert hashlib.sha256(dst.read_bytes()).hexdigest()==sha, file

if manifest.exists():
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(verify_source,json.loads(manifest.read_text())))

def data(file):
    return json.loads((CACHE/file).read_bytes())

def key(name):
    return re.sub('[^a-z0-9]','',unicodedata.normalize('NFKD',name.lower()).replace('+','plus'))
def para(table):
    result={}
    for row in (CACHE/f'Paramdex/ER/Names/EquipParam{table}.txt').read_text(encoding='utf-8-sig').splitlines():
        a,_,s=row.partition(' ')
        if a.isdecimal() and s.strip(): result[int(a)]=s.strip()
    return result

stats=(CACHE/'elden-ring-build-calc/src/engine.js').read_text(encoding='utf-8')
curves={k:json.loads(re.search(r'\b'+k+r': (\[[\d., ]+\])',stats)[1]) for k in ('hp','fp','stamina','equipLoad')}
assert all(len(v)==99 for v in curves.values())
items={}
def add(cat,num,name,group,**extra):
    items[cat+str(num)]=dict(n=name,c=group,**extra)

categories=data('er-guide/data/items.json')
routes={}
for file in sorted((CACHE/'er-guide/data/regions').glob('*.json')):
    region=json.loads(file.read_bytes())
    for leg in region['legs']:
        for step in leg['steps']:
            if 'itemId' in step:
                routes.setdefault(step['itemId'],(region['name'],leg.get('from'),leg.get('to')))
guides={key(row['name']):row for row in categories}
te=(CACHE/'eldenring-practice-tool/xtask/src/codegen/item_ids.yml').read_text(encoding='utf-8').split('"Tarnished Edition":')[-1]
new={int(hexcode,16):n for n,hexcode in re.findall(r'"([^"]+)": (0x[0-9A-Fa-f]+)',te)}
weapons=para('Weapon')
weapons.update({i:n for i,n in new.items() if i<100_000_000})
by_name={key(n):num for num,n in weapons.items() if num%10000==0 and '[' not in n}
db=data('elden-ring-weapon-calculator/public/regulation-vanilla-v1.17.js')
weapon_types={int(v):k.replace('_',' ').title() for k,v in re.findall(r'([A-Z_]+): (\d+)',(CACHE/'elden-ring-weapon-calculator/src/calculator/weaponTypes.ts').read_text())}

weights={}
for p in sorted((CACHE/'elden-ring-build-calc/data/weapons').rglob('*.json')):
    li=json.loads(p.read_bytes())
    if isinstance(li,list):
        for w in li:
            if isinstance(w,dict) and 'weight' in w: weights[key(w['name'])]=(w['weight'],w.get('source')=='dlc')
weights_extra={"Gargoyle's Great Axe":8.5,"Leontiel's Greatsword":9.5,'Hefty Scimitar':9.5,'Golden Order Flail':5,'Ritual Thrusting Shield':10,
    'Reverse-Bladed Sword':3,'Reed Great Katana':10,'Idus Sword':7,'Silver Grooved Shield':3,
    "Prince of Death's Staff":3,'Staff of the Great Beyond':2.5,'Maternal Staff':2.5,'Dryleaf Seal':1.5,
    'Spiraltree Seal':1.5,"Fire Knight's Seal":1.5,'Gravel Stone Seal':1.5}
shields={key(d['name']):[d['defence'][0]['amount'],d['defence'][-1]['amount']] for d in data('er-guide/scripts/cache/fanapi/shields.json') if d.get('defence')}
shields.update(silvergroovedshield=[100,50],brassshield=[100,56])
shields.update({"shieldofnight":[74,43],"smithscriptshield":[84,47],"messmersoldiershield":[100,59],"wolfcrestshield":[100,59],"serpentcrestshield":[100,60],"goldenlionshield":[100,64],"blacksteelgreatshield":[100,71],"verdigrisgreatshield":[100,82],"duelingshield":[88,58],"carianthrustingshield":[94,64],"ritualthrustingshield":[82,55]})
variants={}
for entry in db.pop('weapons'):
    name=entry.pop('weaponName')
    if name=='Unarmed':continue
    num=by_name[key(name)]
    cls=entry['weaponType']
    variant=num+100*max(0,entry.pop('affinityId'))
    variants[variant]=entry
    if variant!=num: continue
    guide=guides.get(key(name),{})
    weight,dlc=weights.get(key(name),(guide.get('details',{}).get('weight',0),guide.get('dlc',False)))
    weight=weights_extra.get(name,weight)
    dlc=dlc or entry.get('dlc',False) or num in new
    add('w',num,name,weapon_types[cls],w=weight,d=dlc,m=len(db['reinforceTypes'][str(entry['reinforceTypeId'])])-1,type=cls)
    if key(name) in shields:items['w'+str(num)]['guard']=shields[key(name)]
for i,n in weapons.items():
    if 50000000<=i<54000000 and '[' not in n: add('w',i,n,'Ammunition',w=0,m=0)
for armor in data('elden-ring-build-calc/data/armor.json')['items']:
    i=int(armor['id'])
    c={'head':'Head','body':'Chest','arms':'Arms','legs':'Legs'}[armor['slot']]
    add('a',i,armor['name'],c,w=armor['weight'],p=armor['poise'],defense=list(armor['negation'].values()),d=i>=5000000)
# EIP's 1.17 item tables, in weight, poise, and negation order
new_armor={"a5340000":[2,2,2,1.7,1.8,1.1,4.2,4,4.2,4.4],"a5350100":[7.1,16,10.2,9.4,10,9.8,6.8,7.4,5.8,7.7],"a5350200":[2.4,3,3.1,2.1,2.7,2.5,2,2.2,1.8,2.6],"a5351100":[6.5,12,9.7,9,9.6,9.3,6.3,7,5.2,7.1],"a5360000":[3.2,3,3.5,3.8,3.1,3.9,2.8,3.5,2.6,3.5],"a5360100":[8.3,8,11.9,12.7,11.5,10.1,7.6,11.3,6.5,7.7],"a5361000":[3,3,3.2,3.4,2.9,3.6,2.4,3.2,2.3,3.2],"a5370000":[7.9,13,7.2,5.4,7.5,6.8,3.5,5.1,2.6,3.4],"a5370100":[18.5,35,18.5,16.3,18.3,17.8,12.4,14.2,11.2,12.1],"a5370200":[6.1,10,5.6,4.2,5.8,5.2,2.1,2.5,1.7,2.4],"a5340100":[2.2,5,3.8,2.1,2.1,0.3,10.4,11,10.4,11.9],"a5340200":[0.6,1,0.8,0.4,0.4,0.1,2.2,2.1,2.2,2.4],"a5340300":[3.5,4,3.2,3,3,2.2,5.9,5.6,5.9,6.5],"a5350000":[3,6,3.7,3.1,3.6,3.7,2.4,2.6,2.2,2.8],"a5350300":[4.4,8,6.4,5.6,6.2,6,3.5,3.8,3.2,3.8],"a5360200":[1.9,2,3,2.9,2.5,2.3,2.3,2.9,1.4,2.1],"a5360300":[4.7,5,6.7,5.7,7,6.8,4.5,5.2,3.1,4.3],"a5370300":[11.3,19,10.8,10.1,11,10.5,7.1,7.4,6.6,7.1]}
for i,n in new.items():
    if i>>28==1:
        num=i&0xFFFFFFF
        c=['Head','Chest','Arms','Legs'][num//100%10]
        weight,poise,*defense=new_armor['a'+str(num)]
        add('a',num,n,c,d=True,w=weight,p=poise,defense=defense)
tals=data('elden-ring-build-calc/data/talismans.json')['items']
talNames={key(a['name']):a for a in tals}
talIds={a['param']['rowId']:a for a in tals if a.get('param')}
for i,n in para('Accessory').items():
    a=talIds.get(i,talNames.get(key(n)))
    if not a:continue  # cut content, e.g. Entwining Umbilical Cord
    name=a['name']
    group=a.get('conflictGroup') or 'param-'+str(i)
    # Later upgrades of older items are still mutually exclusive.
    base=re.sub(r'\s*\+\d$','',name)
    if key(base) in talNames: group=talNames[key(base)].get('conflictGroup') or group
    # Some different names are upgrades, while both Graven talismans can stack.
    group={7030:'param-1150',3001:'param-3001',7120:'param-4040',8070:'param-2100'}.get(i,group)
    add('t',i,name,'Talisman',w=a['weight'],family=group,d=a['source']=='dlc')
for i,n in para('Gem').items():
    if i>=10000 and n.startswith('Ash of War:'):add('x',i,n.split(': ',1)[1],'Ash of War',d=i>=400000)
goods=para('Goods')
goods.update({i&0xFFFFFFF:n for i,n in new.items() if i>>28==4})
for i,n in goods.items():
    if 'dummy' in n.lower() or 'test ' in n.lower():continue
    group='Consumable'
    if 4000<=i<8000 or 4300000<=i<4800000:
        if 'Sorcery' in n:group='Sorcery'
        if 'Incantation' in n:group='Incantation'
    if 8000<=i<10000 or 190<=i<200:group='Key item'
    if 9100<=i<9200:group='Guide'
    if 10100<=i<=10999 or i in (1001000,1001010):group='Upgrade material'
    if 11000<=i<12000:group='Crystal tear'
    if 15000<=i<30000 or 2015000<=i<2100000:group='Crafting material'
    if 2008000<=i<2010000:group='Key item'
    if 2011000<=i<2012000:group='Crystal tear'
    if i in (2010000,2010100):group='Upgrade material'
    if 200000<=i<290000 or 2200000<=i<2300000:group='Spirit ash'
    if 'Cookbook' in n:group='Cookbook'
    if 'Bearing' in n:group='Bell bearing'
    if 'Remembrance' in n:group='Remembrance'
    if 'Glovewort' in n or 'Smithing Stone [' in n:group='Upgrade material'
    if 100<=i<190 or i==130:group='Tool'
    n=re.sub(r'^\[[^\]]+\]\s*','',n)
    add('g',i,n,group,d=i>=1000000)
for spell in data('elden-ring-build-calc/data/spells.json')['items']:
    i=int(spell['gameId'])
    add('g',i,spell['name'],spell['type'].title(),req={k.lower():v for k,v in spell['requirements'].items() if v},
        fp=spell['fp'],slots=spell['slots'],d=spell['source']=='dlc')
for it in items.values():
    entry=guides.get(key(it['n']))
    if entry:
        route=routes.get(entry['id'])
        if route:it['route']=[r for r in dict.fromkeys(route) if r]
        if entry.get('dlc'):it['d']=True
    if not it.get('d'):it.pop('d',None)
db.update(items=items,variants=variants,curves=curves)
(UI/'catalog.json').write_text(json.dumps(db,separators=(',',':'),ensure_ascii=False),encoding='utf-8')
print('Items',len(items),'Weapon variants',len(variants),'Routes',sum('route' in x for x in items.values()))
print('Types',collections.Counter(a['c'] for a in items.values()).most_common(14))
if (CACHE/'fixture.json').exists():
    for ch in data('fixture.json')['characters']:
        missing=set()
        for a in ch['items']:
            i=a['id']
            if a['kind']=='w':i-=i%10000
            k=a['kind']+str(i)
            if k not in items: missing.add(k)
        if missing:print('Slot',ch['slot'],'unmatched',sorted(missing))

