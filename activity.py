"""Availability changes from adjacent official snapshots, never inferred sales."""
from datetime import datetime, timedelta, timezone


def inventory_activity(connection, now=None):
    end = now or datetime.now(timezone.utc)
    start = end - timedelta(hours=24)
    rows = connection.execute("""
        SELECT kind, checked, item, quantity FROM prices
        WHERE checked BETWEEN ? AND ?
        ORDER BY kind, checked
    """, (start.isoformat(), end.isoformat()))
    last = {}
    current = {}
    totals = {}
    previous = None
    for kind, checked, item, qty in rows:
        if previous != (kind, checked):
            instant = datetime.fromisoformat(checked)
            adjacent = (previous and previous[0] == kind and
                        instant - datetime.fromisoformat(previous[1]) <= timedelta(hours=2))
            last, current = (current if adjacent else {}), {}
            previous = kind, checked
        current[item] = qty
        if item not in last:
            continue
        change = last[item] - qty
        stat = totals.setdefault(item, [0, 0, 0])
        stat[0] += max(0, change)
        stat[1] += int(change > 0)
        stat[2] += 1
    return totals
