from pathlib import Path
import sqlite3
import tempfile
import unittest
from daily import daily_lows


class DailyTests(unittest.TestCase):
    def test_taipei_midnight_and_separate_markets(self):
        with tempfile.TemporaryDirectory() as folder:
            for i in (0, 100):
                path = Path(folder) / str(i)
                with sqlite3.connect(path) as db:
                    db.execute('CREATE TABLE checks(checked,kind,modified)')
                    db.execute('CREATE TABLE prices(checked,kind,item,lowest_copper)')
                    for minute, (hour, price) in enumerate([(14, 25), (15, 10), (16, 30)]):
                        ts = f'2020-01-02T01:0{minute}:00+00:00'
                        modified = f'Wed, 01 Jan 2020 {hour}:00:00 GMT'
                        db.execute('INSERT INTO checks VALUES (?,?,?)', (ts, 'items', modified))
                        db.execute('INSERT INTO prices VALUES (?,?,?,?)', (ts, 'items', 1, price+i))
                self.assertEqual(daily_lows(path, ts), {1: {0: 10+i, 1: 30+i}})
