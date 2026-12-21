import sqlite3
import unittest
from email.utils import formatdate
from sales import observe, recent_flow
from opportunities import inputs
from unittest.mock import patch
import tempfile
from pathlib import Path
import json


def listing(key, quantity, price=100, left='LONG'):
    return dict(id=key,item={'id':42},quantity=quantity,unit_price=price,time_left=left)


class FlowTest(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(':memory:')
        self.addCleanup(self.db.close)

    def observe(self, hour, rows):
        observe(self.db, 'items', formatdate(hour*3600, usegmt=True), rows)

    def test_repeated_poll_and_disappearances(self):
        self.observe(0, [listing(1, 12), listing(2, 5), listing(3, 9, 200),
                         listing(4, 8, left='MEDIUM')])
        self.observe(0, [listing(1, 1)])
        self.observe(1, [listing(1, 10)])
        self.observe(1, [listing(1, 5)])
        self.assertEqual(recent_flow(self.db, 3600), {42: [3600, 2, 5, 700]})
        self.observe(5, [listing(1, 2)])
        self.assertEqual(recent_flow(self.db, 18000), {42: [3600, 2, 5, 700]})
        self.assertEqual(recent_flow(self.db, 9*86400), {})

    def test_missing_market_or_missing_ids(self):
        self.observe(0, [listing(1, 5)])
        row = listing(2, 2)
        del row['id']
        self.observe(1, [row])
        self.observe(2, [dict(listing(3, 2), item={'id':99})])
        self.assertEqual(recent_flow(self.db, 7200), {42: [7200, 0, 0, 0]})

    def test_only_gear_can_be_disenchanted(self):
        names = {str(i): ['測試', cls, 'forever', 20, 'UNCOMMON', slot, 100, True]
                 for i,(cls,slot) in enumerate([(6,'AMMO'),(1,'BAG'),(2,'THROWN'),(4,'HAND')])}
        with tempfile.TemporaryDirectory() as tmp, patch('opportunities.CACHE', Path(tmp)), patch('opportunities.learning', return_value={}):
            Path(tmp,'de.json').write_text(json.dumps(dict(excluded=[],rules={'a':[[30,1]]},loot={'1':[]})))
            self.assertEqual(list(inputs(names)['de']), ['3'])

    def test_quality_specific_level_limits(self):
        names={str(i): ['測試',cls,'forever',level,quality,'HEAD',100,True]
               for i,(cls,level,quality) in enumerate([(4,65,'RARE'),(2,66,'RARE'),
                                                       (4,50,'EPIC'),(2,50,'EPIC')])}
        with tempfile.TemporaryDirectory() as tmp, patch('opportunities.CACHE', Path(tmp)), patch('opportunities.learning',return_value={}):
            rules={'RARE':{'a':[[65,1]],'w':[[65,1]]},'EPIC':{'a':[[49,2],[55,3]],'w':[[50,2]]}}
            Path(tmp,'de.json').write_text(json.dumps(dict(excluded=[],tiers=rules,rules={},loot={'1':[1],'2':[2],'3':[3]})))
            result=inputs(names)
            self.assertEqual(result['highDe'],{'0':[1],'2':[3],'3':[2]})
            self.assertFalse(result['de'])
