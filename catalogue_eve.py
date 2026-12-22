"""Local public SDE cache. No character data or CCP credentials required."""
import gzip
import json
import os
import sqlite3
import tempfile
import threading
from contextlib import closing
from pathlib import Path
from urllib.request import Request, urlopen



ROOT = 'https://sde.evetech.net/tranquility/'
building = threading.Lock()



def rows(tables, name):
    url = tables[name]['jsonl']['url']
    if not url.startswith(ROOT):
        raise ValueError('Unexpected SDE origin')
    req = Request(url, headers={'Accept-Encoding':'gzip','User-Agent':'EMA-Cloud/0.4.0'})
    with urlopen(req, timeout=60) as response:
        source = gzip.GzipFile(fileobj=response) if response.headers.get('Content-Encoding')=='gzip' else response
        for line in source:
            yield json.loads(line)


def roman(number):
    result=''
    for value,mark in [(10,'X'),(9,'IX'),(5,'V'),(4,'IV'),(1,'I')]:
        count,number=divmod(number,value)
        result+=mark*count
    return result


def stations(tables):
    systems={r['solarSystemID']:r['name']['en'] for r in rows(tables,'mapSolarSystems')}
    owners={r['corporationID']:r['name']['en'] for r in rows(tables,'npcCorporations') if 'name' in r}
    ops={r['operationID']:r['operationName']['en'] for r in rows(tables,'stationOperations')}
    for r in rows(tables,'npcStations'):
        name=systems[r['solarSystemID']]
        if r.get('celestialIndex'):
            name+=' '+roman(r['celestialIndex'])
        if r.get('orbitIndex'):
            name+=' - Moon '+str(r['orbitIndex'])
        name+=' - '+owners.get(r['ownerID'],str(r['ownerID']))
        if r.get('useOperationName'):
            name+=' '+ops.get(r['operationID'],'')
        yield r['stationID'],name


def build(folder):
    with building:
        with urlopen(ROOT+'latest/',timeout=30) as response:
            tables = json.load(response)['tables']
        cats = {c['categoryID']:c['name'] for c in rows(tables,'categories')}
        groups = {g['groupID']:g['categoryID'] for g in rows(tables,'groups')}
        with tempfile.TemporaryDirectory(dir=folder) as temp:
            path = Path(temp)/'catalogue.db'
            with closing(sqlite3.connect(path)) as db,db:
                db.execute('CREATE TABLE stations(id INTEGER PRIMARY KEY, name TEXT)')
                db.executemany('INSERT INTO stations VALUES(?,?)',stations(tables))
                db.execute('CREATE TABLE categories(id INTEGER PRIMARY KEY, names TEXT)')
                db.execute('CREATE TABLE types(id INTEGER PRIMARY KEY, category INTEGER, names TEXT)')
                db.executemany('INSERT INTO categories VALUES(?,?)',
                               ((key,json.dumps(value,ensure_ascii=False)) for key,value in cats.items()))
                db.executemany('INSERT INTO types VALUES(?,?,?)',
                               ((t['typeID'],groups.get(t['groupID']),json.dumps(t['name'],ensure_ascii=False))
                                for t in rows(tables,'types') if 'name' in t))
                if db.execute('SELECT count(*) FROM types').fetchone()[0]<1000:
                    raise ValueError('Incomplete catalogue')
            os.replace(path,folder/'catalogue.db')


def prepare(folder):
    if (folder/'catalogue.db').exists() or building.locked():
        return
    try:
        build(folder)
    except Exception as exc:
        print('Catalogue EVE indisponible',type(exc).__name__)


def localize(names,lang):
    values=json.loads(names)
    return values.get(lang.split('-')[0]) or values.get('en') or next(iter(values.values()),'')


def lookup(folder,ids,lang,places):
    path=folder/'catalogue.db'
    result={}
    locations={}
    if path.exists():
        with closing(sqlite3.connect(path.as_uri()+'?mode=ro',uri=True)) as db:
            for i in places:
                row=db.execute('SELECT name FROM stations WHERE id=?',(i,)).fetchone()
                if row:
                    locations[i]=row[0]
            cats={i:localize(names,lang) for i,names in db.execute('SELECT * FROM categories')}
            ids=list(ids)
            for start in range(0,len(ids),500):
                batch=ids[start:start+500]
                params=','.join('?'*len(batch))
                for i,cat,names in db.execute(f'SELECT * FROM types WHERE id IN ({params})',batch):
                    result[i]=[localize(names,lang),cat,cats.get(cat,'')]
    return result,locations


if __name__=='__main__':
    folder=Path(__file__).resolve().parent/'players'
    folder.mkdir(exist_ok=True)
    build(folder)
    print('Catalogue EVE disponible.')

