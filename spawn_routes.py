"""Rebuild spawnStats from a local CMaNGOS ClassicDB z2815 SQL gzip archive."""
import gzip
import math
import sys
from collections import defaultdict

NPCS = (7132, 8520, 9879, 5991, 6200, 6011, 6520, 11745, 7855, 1815, 6505, 7431, 7458, 9698, 7108)


def records(path, table):
    prefix = f"INSERT INTO `{table}` VALUES ("
    with gzip.open(path, "rt") as stream:
        for line in stream:
            if line.startswith(prefix):
                for row in line[len(prefix):].rstrip(");\n").split("),("):
                    yield row.split(",")


def loop(start, cluster):
    here = start
    remaining = list(cluster)
    remaining.remove(start)
    length = 0
    while remaining:
        nxt = min(remaining, key=lambda point: math.dist(point, here))
        length += math.dist(here, nxt)
        remaining.remove(nxt)
        here = nxt
    return length + math.dist(here, start)


def stats(path):
    choices = defaultdict(list)
    for guid, npc in records(path, "creature_spawn_entry"):
        choices[guid].append(int(npc))
    points = defaultdict(list)
    for guid, npc, world, _, x, y, _, _, low, high, *_ in records(path, "creature"):
        pool = choices.get(guid, [int(npc)])
        for entry in pool:
            if entry in NPCS and world in ("0", "1"):
                points[entry].append(((float(x), float(y)), int(low), int(high), len(pool)))
    for npc in NPCS:
        coords = [p for p, *_ in points[npc]]
        cluster = max(([p for p in coords if math.dist(p, origin) <= 150]
                       for origin in coords), key=len)
        timers = {(low, high, pool) for p, low, high, pool in points[npc] if p in cluster}
        if len(timers) != 1:
            raise ValueError(f"Missing or mixed timers for {npc}")
        low, high, pool = timers.pop()
        yards = min(loop(p, cluster) for p in cluster) / len(cluster)
        yield npc, [len(cluster), (low + high) / 2, round(yards, 1), 1 / pool]


if __name__ == "__main__":
    for entry, values in stats(sys.argv[1]):
        print(f"{entry}:{values},")
