"""Build the public item and station catalogue of the site from the official EVE static data."""
import json,sys
from pathlib import Path
from urllib.request import urlopen
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
from localweb import LANGS
from catalogue_eve import ROOT,rows,stations
def main():
    with urlopen(ROOT+'latest/',timeout=30) as response:tables=json.load(response)['tables']
    cats={c['categoryID']:c['name'] for c in rows(tables,'categories')}
    groups={g['groupID']:g['categoryID'] for g in rows(tables,'groups')}
    # Only published items can be traded.
    types=[(t['typeID'],groups.get(t['groupID']),t['name']) for t in rows(tables,'types') if t.get('published') and 'name' in t]
    places=dict(stations(tables))
    assert len(types)>10000 and len(places)>4000,'Incomplete catalogue'
    out=root/'web/catalogue';out.mkdir(exist_ok=True)
    def save(file,data):(out/file).write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf8',newline='\n')
    save('stations.json',places)
    for lang in LANGS:
        key=lang.split('-')[0]
        name=lambda n:n.get(key) or n['en']
        data={'types':{i:[name(n),c] for i,c,n in types},'cats':{i:name(n) for i,n in cats.items()}}
        save(lang+'.json',data)
    print('Catalogue :',len(types),'objets,',len(places),'stations')
main()
