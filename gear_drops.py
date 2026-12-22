"""Print supplementary loot and combat inputs for farming.js from ClassicDB z2815."""
import csv
import gzip
import json
import sys
from collections import defaultdict

from spawn_routes import NPCS


def models(path):
    items, combat = {}, {}
    pools, rolls, direct = defaultdict(list), defaultdict(list), defaultdict(list)
    with gzip.open(path, "rt") as stream:
        for line in stream:
            if not line.startswith("INSERT INTO "):
                continue
            table = line.split("`")[1]
            if table not in ("item_template", "creature_template", "reference_loot_template", "creature_loot_template"):
                continue
            data = line.split(" VALUES (", 1)[1].rstrip(");\n").split("),(")
            for row in csv.reader(data, quotechar="'", escapechar="\\"):
                key = int(row[0])
                if table == "item_template":
                    items[key] = (int(row[1]), int(row[5]), int(row[9]), int(row[105]))
                elif table == "reference_loot_template":
                    pools[key].append(row)
                elif key in NPCS and table == "creature_template":
                    assert int(row[56]) == key
                    combat[key] = [(int(row[40])+int(row[41]))/2, int(row[48])]
                elif key in NPCS and float(row[2]) > 0 and row[6] == "0":
                    chance, low, high = float(row[2]), int(row[4]), int(row[5])
                    if low < 0:
                        assert high == 1
                        rolls[key].append([-low, chance])
                    elif chance < .5:
                        assert row[3] == "0"
                        direct[key].append([int(row[1]), chance*(low+high)/2])
    world, grey_green, bonus, fallback = {}, {}, {}, {}

    def remember(item):
        _, _, price, bind = items[item]
        fallback[item] = [price, int(bind not in (0, 2))]

    for npc in NPCS:
        pair = [0, 0]
        extra = []
        for pool, chance in rolls[npc]:
            entries = pools[pool]
            assert entries and all(x[3:6] == ["1","1","1"] for x in entries)
            remainder = 100 - sum(float(x[2]) for x in entries)
            zeros = sum(x[2] == "0" for x in entries)
            assert remainder >= 0
            if 60007 <= pool <= 60008 or 60173 <= pool <= 60197 or pool == 60291:
                index = int(pool > 60008)
                assert chance == [6, 2][index] and zeros == len(entries) and not pair[index]
                prices = []
                for x in entries:
                    cls, quality, price, _ = items[int(x[1])]
                    assert cls in (2, 4) and quality == 2*index and price and x[6] == "0"
                    prices.append(price)
                grey_green[pool] = round(sum(prices)/len(prices), 4)
                pair[index] = pool
                continue
            kind = "blue" if 60249 <= pool <= 60277 else "epic" if 60309 <= pool <= 60337 else "other"
            world[pool] = []
            for x in entries:
                if x[6] != "0":
                    continue  # Do not reallocate conditional or event-only probability.
                item = int(x[1])
                remember(item)
                weight = float(x[2]) or remainder/zeros
                world[pool].append([item, round(weight/100, 10)])
            extra.append([kind, pool, chance])
        for item, _ in direct[npc]:
            remember(item)
        assert pair[1] and npc in combat
        bonus[npc] = [pair, extra, sorted(direct[npc])]
    return dict(gearPrices=grey_green, combatStats=combat, worldPools=world,
                fallbackItems=fallback, bonusTables=bonus)


if __name__ == "__main__":
    for key, values in models(sys.argv[1]).items():
        print(f"const {key}={{")
        for k, v in sorted(values.items()):
            print(f" {k}:{json.dumps(v, separators=(',', ':'))},")
        print("}")
