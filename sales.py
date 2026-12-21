"""Estimate activity from comparable auction IDs, never from a repeated poll."""
import json
from collections import defaultdict
from email.utils import parsedate_to_datetime

MIN_LEFT = {'VERY_LONG': 43200, 'LONG': 7200, 'MEDIUM': 1800}


def observe(db, kind, modified, rows):
    if not modified:
        return
    stamp = int(parsedate_to_datetime(modified).timestamp())
    db.execute('CREATE TABLE IF NOT EXISTS previous_book(kind TEXT PRIMARY KEY, stamp INTEGER, listings TEXT)')
    db.execute('''CREATE TABLE IF NOT EXISTS flow(
        stamp INTEGER, item INTEGER, seconds INTEGER, partial INTEGER, vanished INTEGER, copper REAL)''')
    previous = db.execute('SELECT stamp,listings FROM previous_book WHERE kind=?', (kind,)).fetchone()
    if previous and previous[0] >= stamp:
        return
    current, floor = {}, {}
    for row in rows:
        qty = row.get('quantity', 1)
        if qty <= 0:
            continue
        unit = row.get('unit_price') or (row.get('buyout') or 0)/qty
        if unit <= 0:
            continue
        if row.get('id') is None:
            return
        item = row['item']['id']
        current[str(row['id'])] = [item, unit, qty, MIN_LEFT.get(row.get('time_left'), 0)]
        floor[item] = min(unit, floor.get(item, unit))
    if not current:
        return
    if previous and stamp - previous[0] <= 7200:
        gap = stamp - previous[0]
        stats = defaultdict(lambda: [0, 0, 0])
        for key, (item, price, qty, remaining) in json.loads(previous[1]).items():
            partial = vanished = 0
            after = current.get(key)
            if after and after[:2] == [item, price]:
                partial = max(0, qty - after[2])
            elif not after and remaining > gap and item in floor and price <= floor[item]:
                vanished = qty
            result = stats[item]
            result[0] += partial
            result[1] += vanished
            result[2] += (partial + vanished)*price
        db.executemany('INSERT INTO flow VALUES (?,?,?,?,?,?)',
                       ((stamp, item, gap, *v) for item, v in stats.items()))
    db.execute('INSERT OR REPLACE INTO previous_book VALUES (?,?,?)',
               (kind, stamp, json.dumps(current, separators=(',', ':'))))
    db.execute('DELETE FROM flow WHERE stamp < ?', (stamp - 8*86400,))


def recent_flow(db, now):
    if not db.execute("SELECT 1 FROM sqlite_master WHERE name='flow'").fetchone():
        return {}
    return {item: [secs, partial, vanished, value] for item, secs, partial, vanished, value in
            db.execute('''SELECT item,sum(seconds),sum(partial),sum(vanished),sum(copper)
                          FROM flow WHERE stamp BETWEEN ? AND ? GROUP BY item''', (now-7*86400, now))}
