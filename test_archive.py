import sqlite3
import tempfile
import unittest
from datetime import date
from pathlib import Path
from server import archived_prices


class ArchiveTest(unittest.TestCase):
    def test_publication_date_and_snapshot_grouping(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)/'market.sqlite'
            with sqlite3.connect(path) as db:
                db.execute('CREATE TABLE checks (checked,kind,modified)')
                db.execute('CREATE TABLE prices (checked,kind,item,lowest_copper)')
                for kind,item,hour in [('items',1,15),('commodities',2,16),('other',3,15)]:
                    stamp='2026-12-21T16:05:00+00:00'
                    modified=f'Mon, 21 Dec 2026 {hour}:59:00 GMT'
                    db.execute('INSERT INTO checks VALUES (?,?,?)',(stamp,kind,modified))
                    db.execute('INSERT INTO prices VALUES (?,?,?,?)',(stamp,kind,item,item*10))
            self.assertEqual(archived_prices(path,date(2026,12,21)),[{1:10,3:30}])
            self.assertEqual(archived_prices(path,date(2026,12,22)),[{2:20}])
            self.assertEqual(archived_prices(path,date(2026,12,20)),[])
