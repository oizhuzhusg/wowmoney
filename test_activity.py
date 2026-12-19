import sqlite3
import unittest
from datetime import datetime, timedelta, timezone
from activity import inventory_activity


class ActivityTests(unittest.TestCase):
    def test_comparable_snapshots_only(self):
        db = sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        db.execute('CREATE TABLE prices(kind,checked,item,quantity)')
        now = datetime(2026, 12, 19, 12, tzinfo=timezone.utc)
        for hours, items in [(25,{1:500}), (24,{1:400}), (2,{1:147,2:900,3:12}),
                             (1,{1:185,3:9}), (0,{1:151,2:1,3:5})]:
            t = (now - timedelta(hours=hours)).isoformat()
            db.executemany('INSERT INTO prices VALUES (?,?,?,?)',
                           [('goods', t, i, q) for i,q in items.items()])
        db.execute('INSERT INTO prices VALUES (?,?,?,?)', ('other',now.isoformat(),1,1))
        self.assertEqual(inventory_activity(db,now), {1:[34,1,2],3:[7,2,2]})


if __name__ == '__main__':
    unittest.main()
