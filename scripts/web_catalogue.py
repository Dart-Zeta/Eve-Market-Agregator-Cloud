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
    print('Catalogue :',len(types),'objets,',len(places),'stations')
main()
