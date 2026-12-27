# Stockroom research kit

[Compare tools and data providers](TOOLS.md) · [Review strategy tests](IDEAS.md) · [Check the sources](SOURCES.md)

Open the browser app for fast experiments. Its example rule is:

```text
sector = "Technology" AND employees > 80
AND ceo_gender = "male" AND ceo_age_at_founding < 24
AND cash / market_cap > 10%
```

Add `AND founder_ceo = true` if the CEO must have founded the firm. Use **Fields** to see how much data exists before drawing conclusions. Click the chart or a quarter to inspect the names and their 3-, 6-, 12- and 24-month price changes. The separate **Holding periods** table follows the original stocks unchanged. The chart reruns the screen quarterly.

## Python and DuckDB

Use Python 3.12 and run these commands from the project folder. The examples keep the environment and generated files outside the web root. No service account is required.

```sh
python3.12 -m venv ../stockroom-env
source ../stockroom-env/bin/activate
python -m pip install -r research/requirements.txt
python research/stockroom.py unpack ../market.parquet
python research/stockroom.py study ../market.parquet "sector='Technology' AND ceo_gender='male' AND ceo_age_at_founding < 24 AND employees > 80 AND cash / market_cap > 0.10"
```

In a Python session, keep the connection open for repeated questions. Use normal DuckDB SQL with single quotes around strings and decimal ratios. The local SQL interface is for your own trusted expressions.

```python
from research.stockroom import connect, study

db = connect('../market.parquet')
rule = "cash > short_liabilities AND cash_growth > 0 AND last_year < 0"
tests = study(db, rule, bps=10, missing=-0.30)
# Start date, months held, count, net return and unresolved exits
print(tests[:4])
print(db.sql("""
    SELECT start, name, cash / market_cap AS fraction
    FROM market
    WHERE sector = 'Technology' AND cash / market_cap > .10
    ORDER BY start DESC, market_cap DESC LIMIT 10
""").fetchall())
```

Every start has equal weight in the average. Empty starts are skipped for holding-period tests. The command accepts `--bps 50` and `--missing -1` to stress costs and missing exits.

## Bring private data

Use a CSV or Parquet file containing one row per security per quarter. Required columns:

| Column | Meaning |
| --- | --- |
| `id` | Stable security identifier. The built-in sample uses internal numeric IDs. Avoid reused ticker symbols. |
| `signal` | Date by which external signals must be publicly known, strictly before trading. |
| `start`, `end` | Execution and exit dates in YYYY-MM-DD format. Each end is the next start. Use one common calendar. |
| `entry` | True if the security could be priced at entry, otherwise false and its weight stays in cash. |
| `exit_return` | Decimal return over this interval. Use blank for unknown and -1 for a verified total loss. Supply dividend and delisting returns when available. |

Other lowercase fields become queryable automatically. Use finite numbers, text, true/false and blanks. Cast decimal columns to DOUBLE in Parquet. Include inactive securities and keep reporting any open positions through their final return. For a larger private study, build a quarterly panel from unadjusted market caps and total returns. Never use the next return to decide inclusion.

For new information, use a separate CSV or Parquet with `id`, `known_on` and any new fields. Each row replaces the prior snapshot for that security. Use the publication date, include a blank snapshot to retire stale data, and keep different release calendars in separate files. The join selects the most recent snapshot at or before `signal`. Repeating `--facts` adds independent sources. Inspect a few dates around changes before relying on the results.

```sh
python research/stockroom.py study ../market.parquet "insider_buys > 2" --facts ../insiders.csv
python research/stockroom.py pack ../market.parquet ../private.gz --facts ../insiders.csv
```

Open **Import** and pick the gzip file. It replaces the active dataset for this tab. Refresh to restore the public sample. For confidential research, serve your own checkout on localhost and keep both your files and credentials outside the public repository.

## Verification and rebuilding

```sh
node --test research/test.mjs
python research/test_python.py
node research/compare.mjs
```

The tests use Node 24. The public snapshot is included. To rebuild using a local cache, supply your own SEC contact string and run:

```sh
export SEC_USER_AGENT="Your name and your contact email"
python research/build.py ../sec-cache --download
```

This repopulates the same historical date range. SEC frames, submission corrections and the ticker map can change on subsequent downloads. The build uses sequential curl requests with pauses. Keep one download process running at a time. The local cache contains public disclosures and need not be committed.
