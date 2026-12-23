"""Build the public item and station catalogue of the site from the official EVE static data."""
import json,sys
from pathlib import Path
from urllib.request import urlopen
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
from catalogue_eve import ROOT,rows,stations
def main():
    with urlopen(ROOT+'latest/',timeout=30) as response:tables=json.load(response)['tables']
    cats={c['categoryID']:c['name'] for c in rows(tables,'categories')}
    groups={g['groupID']:[g['name']['en'],g['categoryID']] for g in rows(tables,'groups')}
    metas={m['metaGroupID']:m['name']['en'] for m in rows(tables,'metaGroups')}
    # Only published items can be traded.
    types=[(t['typeID'],t['groupID'],t.get('metaGroupID'),t['name']) for t in rows(tables,'types') if t.get('published') and 'name' in t]
    places=dict(stations(tables))
    assert len(types)>10000 and len(places)>4000,'Incomplete catalogue'
    out=root/'web/catalogue';out.mkdir(exist_ok=True)
    def save(file,data):(out/file).write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf8',newline='\n')
    save('stations.json',places)
    # Names stay in English in every language of the site.
    save('en.json',{'types':{i:[n['en'],g,m] if m else [n['en'],g] for i,g,m,n in types},'groups':{g:groups[g] for g in sorted({g for _,g,_,_ in types})},'metas':metas,'cats':{i:n['en'] for i,n in cats.items()}})
    # Star map: the flat layout of the game's own map, systems joined by stargates only.
    systems={s['solarSystemID']:s for s in rows(tables,'mapSolarSystems') if 'position2D' in s}
    regions={r['regionID']:r['name']['en'] for r in rows(tables,'mapRegions')}
    gates=sorted({tuple(sorted((g['solarSystemID'],g['destination']['solarSystemID']))) for g in rows(tables,'mapStargates')})
    near={}
    for a,b in gates:
        near.setdefault(a,set()).add(b);near.setdefault(b,set()).add(a)
    found={30000142};todo=[30000142] # Jita
    while todo:
        for b in near[todo.pop()]-found:
            if b in systems:found.add(b);todo.append(b)
    ids=sorted(found);at={s:i for i,s in enumerate(ids)};used=sorted({systems[s]['regionID'] for s in ids})
    xs=[systems[s]['position2D']['x'] for s in ids];ys=[-systems[s]['position2D']['y'] for s in ids]
    left,top=min(xs),min(ys);scale=max(max(xs)-left,max(ys)-top)/10000
    def security(v):return .1 if 0<v<.05 else round(v,1)
    kind=lambda a,b:2 if systems[a]['regionID']!=systems[b]['regionID'] else 1 if systems[a]['constellationID']!=systems[b]['constellationID'] else 0
    assert len(ids)>5000,'Incomplete map'
    # systems: [id, name, x, y, security, region]. gates: [system, system, 0 constellation | 1 region | 2 between regions]. stations: {id: system}
    save('map.json',{'regions':[regions[r] for r in used],
        'systems':[[s,systems[s]['name']['en'],round((x-left)/scale),round((y-top)/scale),security(systems[s]['securityStatus']),used.index(systems[s]['regionID'])] for s,x,y in zip(ids,xs,ys)],
        'gates':[[at[a],at[b],kind(a,b)] for a,b in gates if a in at and b in at],
        'stations':{s['stationID']:at[s['solarSystemID']] for s in rows(tables,'npcStations') if s['solarSystemID'] in at}})
    print('Catalogue :',len(types),'objets,',len(places),'stations')
main()
