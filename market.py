"""Private ESI reads and transactional snapshots per linked character."""
import json
import math
import time
import ccp

SCHEMA = """
CREATE TABLE IF NOT EXISTS pilots(
 id INTEGER PRIMARY KEY, lang TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS accounts(
 id INTEGER PRIMARY KEY, pilot INTEGER NOT NULL REFERENCES pilots,
 label TEXT NOT NULL, UNIQUE(pilot,label));
CREATE TABLE IF NOT EXISTS characters(
 id INTEGER PRIMARY KEY, account INTEGER NOT NULL REFERENCES accounts,
 cid INTEGER NOT NULL, owner TEXT NOT NULL, name TEXT NOT NULL,
 refresh BLOB, status TEXT DEFAULT '', synced INTEGER, balance REAL,
 UNIQUE(cid,owner));
CREATE TABLE IF NOT EXISTS closed_sync(
 character INTEGER PRIMARY KEY REFERENCES characters, synced INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS records(
 character INTEGER NOT NULL REFERENCES characters, kind TEXT NOT NULL,
 item INTEGER NOT NULL, content TEXT NOT NULL, active INTEGER NOT NULL,
 PRIMARY KEY(character,kind,item));
CREATE TABLE IF NOT EXISTS history(
 character INTEGER NOT NULL REFERENCES characters, kind TEXT NOT NULL,
 item INTEGER NOT NULL, content TEXT, changed INTEGER NOT NULL);
"""

KINDS = {'assets':'item_id', 'orders':'order_id', 'orders/history':'order_id', 'wallet/journal':'id',
         'wallet/transactions':'transaction_id'}


def download(cid, access, history_only=False):
    headers = {'Authorization':'Bearer '+access,'X-Compatibility-Date':'2025-12-01'}
    base = f'https://esi.evetech.net/characters/{cid}/'
    balance, snapshot = None, {}
    if not history_only:
        balance, _ = ccp.request(base+'wallet', headers=headers)
        if type(balance) not in (int,float) or not math.isfinite(balance):
            raise ValueError()
        snapshot['wallet'] = {0:json.dumps(balance)}
    for path, key in KINDS.items():
        if history_only and path!='orders/history':
            continue
        rows = snapshot[path] = {}
        pages = 1
        page = 1
        cursor = None
        modified = None
        while page <= pages:
            paged = path in ('assets','wallet/journal','orders/history')
            url = base+path+(f'?page={page}' if paged else '')
            if cursor is not None:
                url += f'?from_id={cursor}'
            items, meta = ccp.request(url, headers=headers)
            if paged:
                count = int(meta['X-Pages'])
                if page == 1:
                    pages, modified = count, meta.get('Last-Modified')
                if count < 1 or count != pages or modified != meta.get('Last-Modified'):
                    raise ValueError()
            if not isinstance(items,list):
                raise ValueError()
            for item in items:
                i = item[key]
                if type(i) is not int or i in rows:
                    raise ValueError()
                rows[i] = json.dumps(item, sort_keys=True, allow_nan=False)
            if path == 'wallet/transactions' and len(items) >= 2500:
                oldest = min(rows)
                if cursor is not None and oldest >= cursor:
                    raise ValueError()
                cursor = oldest
                pages += 1
            page += 1
    return balance, snapshot


def store(db, link, balance, snapshot):
    now = int(time.time())
    for kind, rows in snapshot.items():
        old = dict(db.execute('SELECT item,content FROM records WHERE character=? AND kind=? AND active=1',
                              (link,kind)))
        changes = [(link,kind,i,value,now) for i,value in rows.items() if old.get(i)!=value]
        db.executemany('INSERT OR REPLACE INTO records VALUES (?,?,?,?,1)',
                       [row[:4] for row in changes])
        if kind in ('assets','orders'):
            gone = [(link,kind,i) for i in old.keys()-rows.keys()]
            db.executemany('UPDATE records SET active=0 WHERE character=? AND kind=? AND item=?',gone)
            changes.extend((*key,None,now) for key in gone)
        db.executemany('INSERT INTO history VALUES (?,?,?,?,?)',changes)
    if 'orders/history' in snapshot:
        db.execute('INSERT OR REPLACE INTO closed_sync VALUES (?,?)',(link,now))
    if balance is not None:
        db.execute("UPDATE characters SET synced=?, balance=?, status='' WHERE id=?", (now,balance,link))


def profile(db, pilot, current):
    accounts = []
    for account,label in db.execute('SELECT id,label FROM accounts WHERE pilot=? ORDER BY id',(pilot,)):
        people = []
        for link,cid,name,status,synced,balance in db.execute(
                'SELECT id,cid,name,status,synced,balance FROM characters WHERE account=? ORDER BY name',(account,)):
            counts = dict(db.execute("""SELECT CASE WHEN kind='orders' THEN
                CASE WHEN json_extract(content,'$.is_buy_order') THEN 'buy' ELSE 'sell' END
                ELSE kind END AS category, count(*) FROM records
                WHERE character=? AND active=1 GROUP BY category""",(link,)))
            people.append(dict(id=link,cid=cid,name=name,current=link==current,status=status,
                               synced=synced,balance=balance,counts=counts))
        accounts.append(dict(id=account,label=label,characters=people))
    lang, = db.execute('SELECT lang FROM pilots WHERE id=?',(pilot,)).fetchone()
    return dict(lang=lang,accounts=accounts)



def orders(db,pilot,lang,folder):
    """Only return the authenticated profile's trade fields, never wallet counterparties."""
    import catalogue_eve
    rows=[]
    for character,kind,raw in db.execute("""
        SELECT r.character,r.kind,r.content FROM accounts a
        JOIN characters c ON c.account=a.id JOIN records r ON r.character=c.id
        WHERE a.pilot=? AND r.active=1 AND r.kind IN ('orders','orders/history','wallet/transactions')
    """,(pilot,)):
        item=json.loads(raw)
        trade=kind=='wallet/transactions'
        closed=kind=='orders/history'
        if trade and not item.get('is_personal',True):
            continue
        if not trade and item.get('is_corporation',False):
            continue
        if 'type_id' not in item or 'location_id' not in item:
            continue
        volume=item['quantity'] if trade else item['volume_total']
        remaining=0 if trade else item['volume_remain']
        if closed and remaining>=volume:
            continue
        rows.append(dict(mode='trades' if trade else 'closed' if closed else 'open',
                         character=character, type=item['type_id'], location=str(item['location_id']),
                         ref=str(item['transaction_id' if trade else 'order_id']),
                         buy=item.get('is_buy' if trade else 'is_buy_order',False),
                         date=item['date' if trade else 'issued'],total=volume,left=remaining,
                         price=item['unit_price' if trade else 'price']))
    types,places=catalogue_eve.lookup(folder,{r['type'] for r in rows},lang,
                                      {int(r['location']) for r in rows})
    missing=[i for i, in db.execute('''SELECT c.id FROM accounts a JOIN characters c ON c.account=a.id
        LEFT JOIN closed_sync h ON h.character=c.id WHERE a.pilot=? AND h.character IS NULL
        AND c.refresh IS NOT NULL''',(pilot,))]
    return dict(rows=rows,types=types,places=places,missing=missing,ready=(folder/'catalogue.db').exists())
