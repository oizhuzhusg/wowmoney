"""One observed low per item per Taipei publication date, scoped to a house."""
from datetime import date, datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from functools import lru_cache
import sqlite3

TAIPEI = timezone(timedelta(hours=8))
EPOCH = date(2020, 1, 1)


def publication_day(modified, checked):
    instant = parsedate_to_datetime(modified) if modified else datetime.fromisoformat(checked)
    return (instant.astimezone(TAIPEI).date() - EPOCH).days


@lru_cache(maxsize=4)
def daily_lows(path, through):
    # Price rows exist only for changed snapshots. Do not count repeated polls.
    start = (datetime.fromisoformat(through) - timedelta(days=31)).isoformat()
    result = {}
    with sqlite3.connect(path) as db:
        stamps = {(ts, kind): publication_day(modified, ts)
                  for ts, kind, modified in db.execute(
                      'SELECT checked, kind, modified FROM checks WHERE checked BETWEEN ? AND ?',
                      (start, through))}
        for ts, kind, item, low in db.execute(
                'SELECT checked, kind, item, lowest_copper FROM prices WHERE checked BETWEEN ? AND ?',
                (start, through)):
            day = stamps[ts, kind]
            prices = result.setdefault(item, {})
            if day not in prices or low < prices[day]:
                prices[day] = low
    return result
