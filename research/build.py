"""Rebuild the public quarterly panel from SEC disclosures. Python 3.11+."""

import argparse
import csv
import gzip
import json
import os
import re
import time
import zlib
from collections import defaultdict
from datetime import date
from pathlib import Path
from subprocess import check_output
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
TAGS = {
    "cash": "CashAndCashEquivalentsAtCarryingValue",
    "shares": "EntityCommonStockSharesOutstanding",
    "assets": "Assets",
    "equity": "StockholdersEquity",
    "earnings": "NetIncomeLoss",
    "operating_income": "OperatingIncomeLoss",
    "sales": "RevenueFromContractWithCustomerExcludingAssessedTax",
    "other_sales": "Revenues",
    "rd": "ResearchAndDevelopmentExpense",
    "inventory": "InventoryNet",
    "receivables": "AccountsReceivableNetCurrent",
    "gross_profit": "GrossProfit",
    "short_liabilities": "LiabilitiesCurrent",
    "short_assets": "AssetsCurrent",
}
FLOWS = {"earnings", "sales", "other_sales", "rd", "gross_profit", "operating_income"}
FIELDS = """id name ticker sector price fund_weight market_cap cash assets equity earnings
sales operating_income rd inventory receivables gross_profit short_assets short_liabilities
sales_growth rd_growth inventory_growth receivables_growth cash_growth margin_change
last_quarter last_year ceo ceo_gender ceo_age_at_founding founder_ceo employees
entry exit_return""".split()
PROFILES = {
    int(p["cik"]): p for p in json.loads((ROOT / "research/people.json").read_text())
}


def retrieve(url, *extra):
    agent = os.environ.get("SEC_USER_AGENT")
    if not agent:
        raise SystemExit(
            "Set SEC_USER_AGENT to your name and contact email for SEC downloads."
        )
    time.sleep(0.3)
    return check_output(
        [
            "curl",
            "-fsSL",
            "--compressed",
            "--retry",
            "2",
            "--max-time",
            "180",
            "-A",
            agent,
            *extra,
            url,
        ]
    )


def refresh(cache, docs):
    cache.mkdir(exist_ok=True, parents=True)

    def fetch(filename, url):
        target = cache / filename
        if not target.exists():
            data = retrieve(url)
            if filename.endswith(".xml"):
                ElementTree.fromstring(data)
            else:
                json.loads(data)
            target.write_bytes(data)

    base = "https://www.sec.gov"
    api = "https://data.sec.gov/api/xbrl"
    fetch("company_tickers.json", base + "/files/company_tickers.json")
    for period, filed, accession in docs:
        fetch(
            period + ".xml",
            base
            + "/Archives/edgar/data/36405/"
            + accession.replace("-", "")
            + "/primary_doc.xml",
        )
    for cik in PROFILES:
        fetch(f"{cik}-facts.json", f"{api}/companyfacts/CIK{cik:010}.json")
    for year in range(2018, 2027):
        for q in range(1, 5):
            key = f"{year}q{q}"
            if not "2018q3" <= key <= "2026q3":
                continue
            # SEC puts sub.txt first. Only the submission dates and names are needed.
            path = cache / (key + "-sub")
            if not path.exists():
                url = f"{base}/files/dera/data/financial-statement-data-sets/{key}.zip"
                data = retrieve(url, "--range", "0-900000")
                if data[30:37] != b"sub.txt":
                    raise ValueError(f"Unexpected SEC archive format for {key}")
                decoder = zlib.decompressobj(-15)
                raw = decoder.decompress(data[37:])
                if not decoder.eof:
                    raise ValueError(f"Increase byte range for {key}")
                path.write_bytes(raw)
            if year >= 2019:
                frame = f"CY{year}Q{q}I.json"
                fetch(
                    frame,
                    f"{api}/frames/us-gaap/StockholdersEquityNoteStockSplitConversionRatio1/pure/{frame}",
                )
            for field, tag in TAGS.items():
                tax, unit = (
                    ("dei", "shares") if field == "shares" else ("us-gaap", "USD")
                )
                frame = f"CY{year}Q{q}" + ("" if field in FLOWS else "I")
                fetch(key + "-" + tag, f"{api}/frames/{tax}/{tag}/{unit}/{frame}.json")


def marks(filename):
    root = ElementTree.parse(filename)
    for node in root.iter():
        node.tag = node.tag.split("}")[-1]
    assert root.findtext(".//seriesId") == "S000002848"
    assert root.findtext(".//repPdDate") == filename.stem
    result = {}
    for detail in root.findall(".//invstOrSec"):
        tag = detail.findtext
        if (
            tag("assetCat"),
            tag("curCd"),
            tag("units"),
            tag("fairValLevel"),
            tag("payoffProfile"),
        ) != ("EC", "USD", "NS", "1", "Long"):
            continue
        code = tag("cusip", "")
        if len(code) != 9 or float(tag("balance")) <= 0 or float(tag("valUSD")) <= 0:
            continue
        assert code not in result
        result[code] = dict(
            name=tag("name"),
            qty=float(tag("balance")),
            price=round(float(tag("valUSD")) / float(tag("balance")), 5),
            weight=float(tag("pctVal")) / 100,
        )
    return result


def name_key(name):
    name = name.lower().replace("&", "and")
    name = re.sub(r"\s*/[a-z ]{2,4}/?$|\s+\([a-z]{2}\)$", "", name)
    name = re.sub(
        r"\b(the|incorporated|inc|corp|corporation|company|co|ltd|limited|plc|llc|lp|delaware)\b",
        "",
        name,
    )
    return re.sub("[^a-z0-9]", "", name.replace("companies", "cos"))


def sector(sic):
    if not sic:
        return None
    s = int(sic)
    if (
        3570 <= s <= 3579
        or 3660 <= s <= 3679
        or 7370 <= s <= 7379
        or s in (4812, 4813, 4899, 3812, 3823, 3825)
    ):
        return "Technology"
    if 2830 <= s <= 2839 or 3840 <= s <= 3851 or 8000 <= s < 8100:
        return "Healthcare"
    if 6000 <= s < 6800:
        return "Real estate" if 6500 <= s < 6600 or s == 6798 else "Financials"
    if 1300 <= s < 1400 or 2900 <= s < 3000:
        return "Energy"
    if 4900 <= s < 5000:
        return "Utilities"
    if 1000 <= s < 1500 or 2600 <= s < 2900 or 3200 <= s < 3500:
        return "Materials"
    if 2000 <= s < 2600 or 5000 <= s < 6000 or 7800 <= s < 8000:
        return "Consumer"
    return "Industrials" if s < 4900 else "Services"


def sources(cache):
    by_accession = {}
    reports = defaultdict(list)
    for path in sorted(cache.glob("*-sub")):
        with path.open(errors="replace") as f:
            for r in csv.DictReader(f, delimiter="\t", quoting=csv.QUOTE_NONE):
                if r["form"] not in ("10-Q", "10-K", "10-Q/A", "10-K/A"):
                    continue
                filed = date.fromisoformat(r["filed"]).isoformat()
                cik = int(r["cik"])
                by_accession[r["adsh"]] = filed
                reports[name_key(r["name"])].append((filed, cik, sector(r["sic"])))
    facts = defaultdict(lambda: defaultdict(list))
    for field, tag in TAGS.items():
        paths = list(cache.glob("*-" + tag))
        if len(paths) != 33:
            raise ValueError(f"Expected 33 frames for {tag}, found {len(paths)}")
        for path in paths:
            for r in json.loads(path.read_bytes())["data"]:
                filed = by_accession.get(r["accn"])
                if filed and r["end"] <= filed:
                    facts[r["cik"]][field].append((r["end"], filed, r["val"]))
    for cik, person in PROFILES.items():
        # Use full filing vintages for these issuers. Class-specific shares often
        # aren't exposed by Company Facts. Use their dated cover-page sums.
        data = json.loads((cache / f"{cik}-facts.json").read_bytes())["facts"]
        for field, tag in TAGS.items():
            tax, unit = ("dei", "shares") if field == "shares" else ("us-gaap", "USD")
            for v in data.get(tax, {}).get(tag, {}).get("units", {}).get(unit, []):
                if v["form"] not in ("10-Q", "10-K") or v["end"] < "2018":
                    continue
                if field in FLOWS and not 75 <= days(v["start"], v["end"]) <= 105:
                    continue
                facts[cik][field].append((v["end"], v["filed"], v["val"]))
        for filed, shares in person["shares"].items():
            facts[cik]["shares"].append((filed, filed, shares))
    for fields in facts.values():
        for values in fields.values():
            values.sort(reverse=True)
    return reports, facts


def days(a, b):
    return (date.fromisoformat(b) - date.fromisoformat(a)).days


def snapshot(fields, signal, entry, year_ago):
    values = {}
    for key, obs in fields.items():
        # Keep the latest period actually filed before the trading cutoff.
        # Historical comparisons may use updates public by that same cutoff.
        for end, filed, value in obs:
            if filed >= entry or end > signal or days(end, signal) > 185:
                continue
            values[key] = value
            if key in (
                "sales",
                "other_sales",
                "cash",
                "rd",
                "inventory",
                "receivables",
                "gross_profit",
            ):
                year_ago[key] = next(
                    (
                        v
                        for prior, pub, v in obs
                        if pub < entry and 350 <= days(prior, end) <= 380
                    ),
                    None,
                )
            values[key + "_end"] = end
            break
    if "sales" not in values and "other_sales" in values:
        values["sales"] = values["other_sales"]
        values["sales_end"] = values["other_sales_end"]
        year_ago["sales"] = year_ago["other_sales"]
    return values


def split_events(cache):
    result = defaultdict(dict)
    for path in cache.glob("CY*I.json"):
        for item in json.loads(path.read_bytes())["data"]:
            if item["val"] > 0:
                result[item["cik"]][item["end"]] = item["val"]
    return result


# Extra split factors for quarter-end pairs missing an effective-date fact.
# Only apply these with an offsetting change in the position size.
EXTRA = {
    "2020-09": {"Trex Co Inc": 2},
    "2020-12": {
        "NextEra Energy Inc": 4,
        "McCormick & Co Inc/MD": 2,
        "Tempur Sealy International Inc": 4,
    },
    "2021-03": {"National Beverage Corp": 2, "Hawkins Inc": 2},
    "2021-06": {
        "Neogen Corp": 2,
        "Sherwin-Williams Co/The": 3,
        "CoStar Group Inc": 10,
        "Trade Desk Inc/The": 10,
        "CSX Corp": 3,
    },
    "2021-09": {"FS Bancorp Inc": 2, "Shoe Carnival Inc": 2},
    "2021-12": {"Microchip Technology Inc": 2, "Intuitive Surgical Inc": 3},
    "2022-03": {"SMART Global Holdings Inc": 2, "Napco Security Technologies Inc": 2},
    "2022-09": {"Alphabet Inc": 20},
    "2023-12": {"Mueller Industries Inc": 2},
    "2024-03": {"Hub Group Inc": 2},
    "2024-09": {
        "Cintas Corp": 4,
        "MicroStrategy Inc": 10,
        "Deckers Outdoor Corp": 6,
        "Williams-Sonoma Inc": 2,
        "Broadcom Inc": 10,
    },
    "2024-12": {
        "CorVel Corp": 3,
        "NV5 Global Inc": 4,
        "Palo Alto Networks Inc": 2,
        "Tractor Supply Co": 5,
    },
    "2025-03": {"Sezzle Inc": 6, "RLI Corp": 2},
    "2025-06": {
        "Coca-Cola Consolidated Inc": 10,
        "O'Reilly Automotive Inc": 15,
        "Interactive Brokers Group Inc": 4,
        "Fastenal Co": 2,
    },
    "2025-12": {"Netflix Inc": 10, "ServiceNow Inc": 5, "Texas Pacific Land Corp": 3},
    "2026-06": {
        "Booking Holdings Inc": 25,
        "Carvana Co": 5,
        "Powell Industries Inc": 3,
    },
    "2026-09": {
        "Mueller Industries Inc": 2,
        "Crowdstrike Holdings Inc": 4,
        "Monster Beverage Corp": 2,
        "Amphenol Corp": 2,
        "IES Holdings Inc": 2,
        "Willis Lease Finance Corp": 3,
    },
}


def split_ratio(events, start, end, a, b):
    # Require corroboration from the fund's position, as filings can use
    # declaration dates or round the reverse split factor to a few decimals.
    qty = b["qty"] / a["qty"]
    extra = EXTRA.get(end[:7], {}).get(a["name"])
    if extra and 0.75 < qty / extra < 1.25:
        return extra
    for when, value in sorted(events.items(), reverse=True):
        if start < when <= end:
            if value < 0.5:
                value = 1 / round(1 / value)
            if 0.65 < qty / value < 1.45:
                return value  # announcement and execution can repeat the same split
    return 1


def build(cache, docs):
    reports, facts = sources(cache)
    splits = split_events(cache)
    tickers = {}
    for x in json.loads((cache / "company_tickers.json").read_bytes()).values():
        tickers.setdefault(x["cik_str"], x["ticker"])
    prices = [marks(cache / (d[0] + ".xml")) for d in docs]
    ids = {}
    panel = []
    returns = {}
    actions = {}
    for i, group in enumerate(prices[:-1]):
        signal, filed, _ = docs[i]
        start = docs[i + 1][0]
        assert days(filed, start) >= 7
        cutoff = date.fromordinal(date.fromisoformat(start).toordinal() - 6).isoformat()
        rows = []
        for code, current in group.items():
            name = current["name"]
            matches = [
                x
                for x in reports.get(name_key(name), [])
                if x[0] < cutoff and days(x[0], start) < 370
            ]
            cik, industry = None, None
            if len({x[1] for x in matches}) == 1:
                _, cik, industry = max(matches, key=lambda x: x[0])
            following = prices[i + 1].get(code)
            if following:
                ratio = split_ratio(splits[cik], signal, start, current, following)
                if ratio != 1:
                    actions[i, code] = ratio
                returns[i, code] = round(
                    following["price"] * ratio / current["price"] - 1, 7
                )
            if i == len(prices) - 2:
                continue
            sid = ids.setdefault(code, len(ids) + 1)
            row = dict(
                id=sid,
                name=name,
                ticker=tickers.get(cik),
                sector=industry,
                price=current["price"],
                fund_weight=round(current["weight"], 9),
                last_quarter=returns.get((i - 1, code)),
                entry=bool(following),
            )
            if i >= 4 and all((j, code) in returns for j in range(i - 4, i)):
                total = 1
                for j in range(i - 4, i):
                    total *= 1 + returns[j, code]
                row["last_year"] = round(total - 1, 6)
            prior = {}
            row.update(snapshot(facts[cik], signal, cutoff, prior))
            shares = row.get("shares", 0)
            # A stale cover-page count may be in pre-split units. A position
            # larger than the entire issue is a common XBRL scaling error.
            for j in range(max(0, i - 3), i):
                if (j, code) in actions and row.get("shares_end", "") <= docs[j][0]:
                    shares *= actions[j, code]
            cap = round(shares * row["price"])
            if shares >= current["qty"] and 1e6 <= cap <= 1e13:
                row["market_cap"] = cap
            if (
                "cash" in row
                and "assets" in row
                and row["cash_end"] == row["assets_end"]
                and row["cash"] > row["assets"]
            ):
                row.pop("cash")
                prior.pop("cash", None)
            for field in ("cash", "sales", "rd", "inventory", "receivables"):
                if (prior.get(field) or 0) > 0:
                    row[field + "_growth"] = round(row[field] / prior[field] - 1, 6)
            if (
                row.get("gross_profit_end") == row.get("sales_end")
                and row.get("sales", 0) > 0
                and (prior.get("sales") or 0) > 0
                and prior.get("gross_profit") is not None
            ):
                row["margin_change"] = round(
                    row["gross_profit"] / row["sales"]
                    - prior["gross_profit"] / prior["sales"],
                    6,
                )
            person = PROFILES.get(cik)
            if person:
                counts = [
                    (d, v)
                    for d, v in person["staff"].items()
                    if d < cutoff and days(d, start) < 460
                ]
                if counts:
                    row["employees"] = max(counts)[1]
                if person["from"] < cutoff < person["until"]:
                    row.update(
                        ceo=person["ceo"],
                        ceo_gender=person["gender"],
                        ceo_age_at_founding=person["age"],
                        founder_ceo=person["founder"],
                    )
            rows.append((code, row))
        if rows:
            panel.append(
                dict(signal=signal, start=start, end=docs[i + 2][0], rows=rows)
            )
    for i, period in enumerate(panel):
        packed = []
        for code, row in period["rows"]:
            row["exit_return"] = returns.get((i + 1, code))
            packed.append([row.get(k) for k in FIELDS])
        period["rows"] = packed
    return {"columns": FIELDS, "periods": panel}


if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("cache", type=Path)
    args.add_argument("--download", action="store_true")
    opts = args.parse_args()
    docs = json.loads((ROOT / "research/filings.json").read_text())
    if opts.download:
        refresh(opts.cache, docs)
    panel = build(opts.cache, docs)
    data = json.dumps(panel, separators=(",", ":"), allow_nan=False).encode()
    (ROOT / "equities.gz").write_bytes(gzip.compress(data, compresslevel=6, mtime=0))
    print(
        len(panel["periods"]),
        "quarters,",
        sum(len(p["rows"]) for p in panel["periods"]),
        "observations",
    )
