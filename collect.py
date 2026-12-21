"""Read-only Forever market check. Run with --watch to compare 15-minute samples."""
import argparse
from sales import observe
import base64
import hashlib
import json
import os
import time
import sqlite3
from pathlib import Path
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


http = urllib.request.build_opener(NoRedirect)


def fetch(label, req):
    try:
        with http.open(req, timeout=90) as response:
            return json.load(response), response.headers.get("Last-Modified")
    except urllib.error.HTTPError as exc:
        raise RuntimeError(f"{label} HTTP {exc.code}") from None
    except (OSError, ValueError) as exc:
        raise RuntimeError(f"{label} {type(exc).__name__}") from None


def sample():
    pair = os.environ["BLIZZARD_CLIENT_ID"].strip() + ":" + os.environ["BLIZZARD_CLIENT_SECRET"]
    basic = base64.b64encode(pair.encode()).decode()
    auth, _ = fetch("OAuth", urllib.request.Request("https://oauth.battle.net/token",
        b"grant_type=client_credentials", {"Authorization": "Basic " + basic}))
    if not auth.get("access_token"):
        raise RuntimeError("No OAuth access token")

    def market(path):
        url = "https://tw.api.blizzard.com/data/wow/ruleset/2/auctions/" + path
        req = urllib.request.Request(url + "?namespace=dynamic-forever-tw&locale=en_US",
                                     headers={"Authorization": "Bearer " + auth["access_token"]})
        return fetch("Auction index" if not path else path, req)

    index, _ = market("")
    books = {}
    errors = []
    for number, name in [(111, "alliance"), (117, "blackwater")]:
        try:
            books.update(collect_house(index, market, number, name))
        except (RuntimeError, sqlite3.Error, KeyError, ValueError) as exc:
            errors.append(f"{name} {exc}")
    if books:
        import catalog
        catalog.update(books,{"Authorization":"Bearer "+auth["access_token"]})
    if errors:
        raise RuntimeError(", ".join(errors))


def collect_house(index, market, number, name):
    previous = {}
    house = next((h for h in index.get("auctions", []) if h.get("id") == number), {})
    if name not in str(house.get("name")).lower():
        raise RuntimeError("Index did not confirm auction house")
    data, modified = market(str(number))
    if data.get("id") != number or name not in str(data.get("name")).lower():
        raise RuntimeError("Unexpected auction house")
    rule = data.get("ruleset")
    if isinstance(rule, dict):
        rule = rule.get("id") or urllib.parse.urlsplit(rule.get("href","")).path.rstrip("/").split("/")[-1]
    if str(rule).lower() not in ("2", "normal"):
        raise RuntimeError("Could not confirm Normal ruleset")
    goods = data.get("commodities")
    goods_modified = modified
    if not isinstance(goods, list):
        separate, goods_modified = market(f"{number}/commodities")
        goods = separate.get("auctions")
    if not isinstance(goods, list) or not goods or not data.get("auctions"):
        raise RuntimeError("Incomplete market")
    db = sqlite3.connect(Path(__file__).resolve().parent.parent / f"tw-normal-{name}.sqlite")
    db.execute("CREATE TABLE IF NOT EXISTS checks (checked TEXT, kind TEXT, modified TEXT, digest TEXT, listings INTEGER)")
    db.execute("CREATE TABLE IF NOT EXISTS prices (checked TEXT, kind TEXT, item INTEGER, lowest_copper REAL, quantity INTEGER, listings INTEGER)")
    now = datetime.now(timezone.utc).isoformat()
    for label, rows, stamp in (("items", data.get("auctions"), modified),
                               ("commodities", goods, goods_modified)):
        if not isinstance(rows, list) or not rows:
            raise RuntimeError(f"No listings for {label}")
        observe(db, label, stamp, rows)
        prices = sorted((r["item"]["id"], r.get("quantity", 1),
                         r.get("unit_price") or r.get("buyout") or 0) for r in rows)
        digest = hashlib.sha256(json.dumps(prices).encode()).hexdigest()
        last = db.execute("SELECT digest FROM checks WHERE kind=? ORDER BY checked DESC LIMIT 1", (label,)).fetchone()
        if last:
            previous[label] = last[0]
        db.execute("INSERT INTO checks VALUES (?,?,?,?,?)", (now,label,stamp,digest,len(rows)))
        if previous.get(label) != digest:
            totals = {}
            for r in rows:
                qty = r.get("quantity",1)
                if qty <= 0:
                    continue
                price = r.get("unit_price") or (r.get("buyout") or 0)/qty
                if price <= 0:
                    continue
                item = r["item"]["id"]
                low, units, count = totals.get(item,(price,0,0))
                totals[item] = min(low,price), units+qty, count+1
            db.executemany("INSERT INTO prices VALUES (?,?,?,?,?,?)",
                           ((now,label,k,*v) for k,v in totals.items()))
        status = "baseline" if label not in previous else (
            "unchanged" if previous[label] == digest else "changed")
        print(datetime.now(timezone.utc).isoformat(), name, label, len(rows), stamp, status, flush=True)
        previous[label] = digest
    book={}
    for row in data["auctions"]+goods:
        qty=row.get("quantity",1)
        if qty<=0:continue
        price=row.get("unit_price") or (row.get("buyout") or 0)/qty
        if price<=0:continue
        levels=book.setdefault(row["item"]["id"],{})
        levels[price]=levels.get(price,0)+qty
    db.execute("CREATE TABLE IF NOT EXISTS depth (id INTEGER PRIMARY KEY, levels TEXT)")
    db.execute("DELETE FROM depth")
    db.executemany("INSERT INTO depth VALUES (?,?)",((k,json.dumps(sorted(v.items()))) for k,v in book.items()))
    db.commit()
    db.close()
    return book


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--watch", action="store_true")
    watch = parser.parse_args().watch
    for key in ("BLIZZARD_CLIENT_ID", "BLIZZARD_CLIENT_SECRET"):
        if not os.getenv(key):
            parser.error(f"Missing {key}")
    while True:
        start = time.monotonic()
        try:
            sample()
        except RuntimeError as error:
            if not watch:raise SystemExit(str(error))
            print(error,flush=True)
        if not watch:
            break
        time.sleep(max(0, 900 - (time.monotonic() - start)))
