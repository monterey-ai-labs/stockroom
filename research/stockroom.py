"""Local analysis and import tools. Only run trusted SQL on your own machine."""

import argparse
import csv
import gzip
import json
import re
from pathlib import Path

import duckdb

HERE = Path(__file__).resolve().parent
DATES = ["signal", "start", "end"]
NEEDED = set(DATES + ["id", "entry", "exit_return"])


def column(key):
    if not re.fullmatch("[a-z_][a-z_0-9]*", key):
        raise ValueError("Use lowercase field names with underscores: " + key)
    return '"' + key + '"'


def unpack(target):
    """Materialize the bundled data once. Subsequent queries scan typed Parquet."""
    db = duckdb.connect()
    db.execute(
        """CREATE TABLE panel AS FROM read_json_auto(
        ?, compression='gzip', maximum_object_size=80000000)""",
        [str(HERE.parent / "equities.gz")],
    )
    names = db.execute("SELECT columns FROM panel").fetchall()[0][0]
    fields = []
    for i, key in enumerate(names, 1):
        kind = (
            "VARCHAR"
            if key in ("name", "ticker", "sector", "ceo", "ceo_gender")
            else "DOUBLE"
        )
        if key in ("entry", "founder_ceo"):
            kind = "BOOLEAN"
        if key == "id":
            kind = "BIGINT"
        value = (
            f"json_extract_string(r[{i}], '$')"
            if kind == "VARCHAR"
            else f"r[{i}]::{kind}"
        )
        fields.append(f"{value} AS {column(key)}")
    db.sql(f"""SELECT p.signal::date AS signal, p.start::date AS start, p.end::date AS "end",
               {", ".join(fields)}
               FROM panel, unnest(periods) AS q(p), unnest(p.rows) AS t(r)
               ORDER BY start, id""").write_parquet(str(target))
    db.close()


def source(db, path, name):
    if Path(path).suffix.lower() == ".parquet":
        relation = db.read_parquet(str(path))
    else:
        relation = db.read_csv(str(path), header=True, sample_size=-1)
    for key in relation.columns:
        column(key)
    relation.create_view(name)
    return set(relation.columns)


def connect(market, facts=()):
    """Prepare the market and optionally attach timestamped feature snapshots by security."""
    db = duckdb.connect()
    cols = source(db, market, "base")
    if NEEDED - cols:
        raise ValueError("Missing columns: " + ", ".join(sorted(NEEDED - cols)))
    db.execute("""CREATE TEMP TABLE universe AS
        SELECT * REPLACE (signal::DATE AS signal, start::DATE AS start, "end"::DATE AS "end",
            entry::BOOLEAN AS entry, exit_return::DOUBLE AS exit_return) FROM base""")
    if db.execute("""SELECT count(*) FROM universe WHERE signal IS NULL OR start IS NULL OR "end" IS NULL
        OR signal >= start OR ("end"-start) NOT BETWEEN 80 AND 100 OR id IS NULL OR entry IS NULL
        OR (NOT entry AND exit_return IS NOT NULL) OR exit_return < -1 OR NOT isfinite(exit_return)""").fetchall()[
        0
    ][0]:
        raise ValueError(
            "Check dates, ids, entry flags and returns in your quarterly market panel."
        )
    if db.execute("""SELECT start FROM (
        SELECT DISTINCT start, "end", signal FROM universe
    ) x QUALIFY lag("end") OVER (ORDER BY start) <> start""").fetchall():
        raise ValueError(
            "Quarters must be consecutive and share the same signal and execution dates."
        )
    if db.execute(
        "SELECT id FROM universe GROUP BY start,id HAVING count(*)>1 LIMIT 1"
    ).fetchall():
        raise ValueError("Duplicate ID in a quarter.")
    current = "universe"
    for n, file in enumerate(facts):
        table = f"facts_{n}"
        extra = source(db, file, table)
        if not {"id", "known_on"} <= extra:
            raise ValueError("A feature file needs id and known_on.")
        extra -= {"id", "known_on"}
        if not extra or extra & cols:
            raise ValueError("Give each imported feature a new name.")
        if db.execute(f"""SELECT id FROM {table} GROUP BY id, known_on::date
                         HAVING count(*)>1 OR id IS NULL OR known_on::date IS NULL LIMIT 1""").fetchall():
            raise ValueError("Expected one snapshot per ID and publication date.")
        cols |= extra
        selected = ", ".join("f." + column(key) for key in sorted(extra))
        db.execute(f"""CREATE TEMP TABLE joined_{n} AS SELECT m.*, {selected}
            FROM {current} m ASOF LEFT JOIN {table} f
            ON m.id = f.id AND m.signal >= f.known_on::date""")
        current = f"joined_{n}"
    db.execute(f"CREATE VIEW market AS FROM {current}")
    return db


def study(db, where, bps=10, missing=0):
    """One buy-and-hold cohort per start and horizon. Returns are decimal, net of costs."""
    if not (0 <= bps <= 500 and -1 <= missing <= 0):
        raise ValueError("Check trading assumptions.")
    fee = bps / 10000
    # Evaluate the user's predicate solely against columns known before entry.
    db.execute(f"""CREATE OR REPLACE TEMP TABLE chosen AS
        SELECT id, start FROM (SELECT * EXCLUDE(entry, exit_return, "end") FROM market)
        WHERE {where}""")
    return db.execute(
        """
        WITH RECURSIVE dates AS (SELECT DISTINCT start, "end" FROM market),
        held(id, bought, until_date, n, live, invested, wealth) AS (
          SELECT id, start, "end", 1, entry AND exit_return IS NOT NULL, entry,
            IF(entry, (1- $fee) * (1 + coalesce(exit_return, $loss)), 1.0)::DOUBLE
          FROM chosen JOIN market USING(id, start)
          UNION ALL
          SELECT h.id, h.bought, d."end", h.n+1, h.live AND m.exit_return IS NOT NULL,
                 h.invested, IF(h.live, h.wealth * (1 + coalesce(m.exit_return, $loss)), h.wealth)
          FROM held h JOIN dates d ON h.until_date=d.start
          LEFT JOIN market m ON m.start=d.start AND m.id=h.id WHERE h.n<8
        )
        SELECT bought, n*3 AS months, count(*) AS matches,
               avg(IF(invested, wealth * (1- $fee), 1.0)) - 1 AS net_return,
               count(*) FILTER (WHERE invested AND NOT live) AS unknown_exits
        FROM held WHERE n IN (1,2,4,8) GROUP BY bought,n ORDER BY bought,n
    """,
        {"fee": fee, "loss": missing},
    ).fetchall()


def pack(db, target):
    """Write a private local import, one quarter at a time."""
    columns = [
        c[0] for c in db.execute("DESCRIBE market").fetchall() if c[0] not in DATES
    ]
    with gzip.open(target, "wt", encoding="utf-8") as f:
        f.write('{"columns":' + json.dumps(columns) + ',"periods":[')
        for i, (signal, start, end) in enumerate(
            db.execute(
                'SELECT DISTINCT signal,start,"end" FROM market ORDER BY start'
            ).fetchall()
        ):
            if i:
                f.write(",")
            rows = db.execute(
                'SELECT * EXCLUDE(signal,start,"end") FROM market WHERE start=? ORDER BY id',
                [start],
            ).fetchall()
            json.dump(
                dict(signal=signal, start=start, end=end, rows=rows),
                f,
                default=str,
                allow_nan=False,
                separators=(",", ":"),
            )
        f.write("]}")


def portfolio123(target):
    """Dated example factors. Each file is one Portfolio123 imported stock factor."""
    target.mkdir(exist_ok=True, parents=True)
    people = json.loads((HERE / "people.json").read_text())
    for key in ["age", "male", "staff"]:
        with (target / (key + ".csv")).open("w", newline="") as f:
            writer = csv.writer(f, lineterminator="\n")
            writer.writerow(["date", "CIK", "value"])
            for person in people:
                if key == "staff":
                    for day, value in person["staff"].items():
                        writer.writerow([day, person["cik"], value])
                else:
                    value = (
                        person["age"]
                        if key == "age"
                        else int(person["gender"] == "male")
                    )
                    writer.writerow([person["from"], person["cik"], value])
                    writer.writerow([person["until"], person["cik"], "NA"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="action", required=True)
    for action in ("unpack", "portfolio123"):
        sub.add_parser(action).add_argument("target", type=Path)
    for action in ("study", "pack"):
        p = sub.add_parser(action)
        p.add_argument("market", type=Path)
        p.add_argument("--facts", action="append", default=[])
        if action == "study":
            p.add_argument(
                "where",
                help="Trusted DuckDB SQL predicate, e.g. cash / market_cap > 0.1",
            )
            p.add_argument("--bps", type=float, default=10)
            p.add_argument("--missing", type=float, default=0)
        else:
            p.add_argument("target", type=Path)
    args = parser.parse_args()
    if args.action == "unpack":
        unpack(args.target)
    elif args.action == "portfolio123":
        portfolio123(args.target)
    else:
        db = connect(args.market, args.facts)
        if args.action == "pack":
            pack(db, args.target)
        else:
            result = study(db, args.where, args.bps, args.missing)
            print("Months   Starts    Mean return    Unknown exits")
            for n in (3, 6, 12, 24):
                tests = [r for r in result if r[1] == n]
                if tests:
                    print(
                        f"{n:6d} {len(tests):8d} {sum(t[3] for t in tests) / len(tests):14.2%} {sum(t[4] for t in tests):16d}"
                    )
                else:
                    print(f"{n:6d}        0              —                —")
