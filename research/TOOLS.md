# Choosing a stock query tool

**Try Portfolio123 first for historical screens.** Use Stockroom to try ideas privately and check the math. For many years of daily history, use Portfolio123 or a licensed data feed. For unusual company attributes the hard part is finding a dated source.

## What makes the difference

Imagine picking all the companies that qualify on June 30, 2020, then measuring their returns over the next three months, six months, one year and two years. Repeat this on every starting date. Filtering today's stocks by an old ratio can drop bankrupt firms. Filtering by today's CEO can even assign a successor to their predecessor's years.

These are documentation comparisons. The working implementation and measurements here are for Stockroom. No paid service was purchased or tested with an account.

| Product | Useful for this question | What still needs checking |
| --- | --- | --- |
| [Portfolio123](https://invest.portfolio123.com/quant-research/) | [Rolling screens](https://www.portfolio123.com/docs/dataminer/dataminer-operation-rolling-screen/) step the starting date by one or four weeks, with holding days, trading costs and a benchmark. [Imported factors](https://www.portfolio123.com/docs/research/imported-stock-factors/) accept a stock ID, date and value with an age limit. | Check the plan for imported factors, history, DataMiner or API access. Bring executive history. |
| [Bloomberg BQL](https://www.bloomberg.com/professional/insights/webinar/retrieving-bloomberg-data-via-bql/) | The benchmark for this type of query. Select a universe, filter members and request calculated series. [Polars-Bloomberg](https://marekozana.github.io/polars-bloomberg/usage/bql/) lets Python call BQL. | Requires Bloomberg access. Confirm a dated universe, field availability and delisting treatment in the licensed environment. |
| [FactSet Universal Screening](https://go.factset.com/hubfs/Website_Downloads/Statistical%20Package%20Integration/Docs%203.0/ExtractDataSnapshot.pdf) | Screening formulas and a historical test date with quantitative subscriptions. [FactSet People](https://www.factset.com/marketplace/catalog/product/factset-people-premium) is a promising source of individual careers. | Ask for a trial join on dated CEO roles, publication timestamps, birth data and founding events. Do not assume that one product includes both feeds. |
| [Equities Lab](https://www.equitieslab.com/guide/quickstart/equihack/equihack-introduction/) | Equihack is a dedicated language with an integrated [backtester](https://www.equitieslab.com/guide/quickstart/stockscreener/backtest/). A good option for visual formula editing and rebalancing. | Verify how dated external executive attributes can be supplied. |
| [QuantRocket](https://www.quantrocket.com/codeload/fundamental-factors/fundamental_factors/Lesson03-Basic-Usage.ipynb.html) | Python, Sharadar and Zipline Pipeline for computing rules across stocks by date. [Alphalens](https://www.quantrocket.com/codeload/pipeline-tutorial/pipeline_tutorial/Lesson14-Alphalens.ipynb.html) measures returns over multiple horizons. | More setup. Choose as-reported fundamentals and handle missing terminal returns explicitly. |
| [QuantConnect LEAN](https://www.quantconnect.com/docs/v2/writing-algorithms/universes/equity/fundamental-universes) | Historical fundamental universes including delisted U.S. stocks and [as-reported Morningstar data](https://www.quantconnect.com/docs/v2/writing-algorithms/datasets/morningstar/us-fundamental-data). Best here for simulating orders and fills after a screen looks promising. | More code per experiment. Check which executive data is licensed and what can be exported. |
| [SimFin](https://www.simfin.com/en/financial-analytics/) and [Uncle Stock](https://www.unclestock.com/jsp/app.jsp) | Integrated screening and historical strategy tests. Useful alternatives for exploring standard accounting signals. | Check vintage handling, custom joins, holding periods and the treatment of disappearing stocks. |
| [Koyfin](https://www.koyfin.com/help/release-notes/v3-67-historic-data-in-watchlist-screener/), [TIKR](https://support.tikr.com/hc/en-us/articles/5365410657563-How-to-use-the-powerful-Global-Equity-Screener), [Stock Rover](https://www.stockrover.com/support-database/can-i-use-screeners-for-backtesting/) | Quick comparisons, global idea discovery and historical fields. Stock Rover describes a historical equation workaround. | I could not verify the complete dated executive join and rolling test from these guides. |
| [OpenBB](https://docs.openbb.co/platform/reference/equity/screener/), [Fiscal.ai](https://docs.fiscal.ai/docs/guides/mcp-skills) | Useful adapters for finding companies and pulling financial metrics or returns. | Verify each provider’s history, revisions and usage rights. A company lookup alone does not supply a historical universe. |
| [LSEG SCREEN](https://community.developers.lseg.com/discussion/comment/74483/) and [Capital IQ](https://pages.marketintelligence.spglobal.com/TD-Bank-Screener-MI.html) | Worth testing if already licensed, particularly for global company discovery. | Have the vendor demonstrate a past universe including companies that have since disappeared. |

## Recreate the CEO screen in Portfolio123

The [three factor files](portfolio123/) use the documented date, CIK and value format. They cover nine selected companies. They are starter inputs, not an executive database. A switch to NA closes a profile at the end of its covered interval. Staff observations are annual filings. Set a maximum staff age of about 15 months. Give the CEO fields a validity span sufficient for their covered tenure and confirm the NA dates clear old values.

1. Under Research → Imported Factors, create one factor per file. Name them `age`, `male` and `staff` and import their respective CSVs using CIK. Verify the names in the formula picker. The [imported-factor syntax](https://community.portfolio123.com/t/imported-stock-factors/58805) uses a double dollar sign.
2. Create a stock screen. Enter each of the following expressions as its own rule. [Sector](https://www.portfolio123.com/docs/stock-analysis-reference/industry-and-sector/classification/industry-and-sector/), [cash](https://www.portfolio123.com/docs/stock-analysis-reference/financials/balance-sheet/assets-current/cash/) and [market capitalization](https://www.portfolio123.com/docs/stock-analysis-reference/ratios-and-statistics/other/market-capitalization/) come from the platform.
3. Check a handful of past dates before running a rolling backtest. Try 91, 182, 365 and 730 days, starts every four weeks, complete filings, next open and 0.1% slippage. Export results by starting date. The [screen API](https://www.portfolio123.com/docs/api/api-functions-screen/) also supports rolling tests.

```
Sector = TECH
CashQ / MktCap > 0.10
$$age < 24
$$male = 1
$$staff > 80
```

This is a documentation-based recipe. Stockroom uses broader SIC groups, different starting dates and estimated prices, so the two results can differ.

## Which data to pay for first

- **Unusual personal attributes.** [BoardEx through WRDS](https://wrds-www.wharton.upenn.edu/pages/about/data-vendors/boardex/) lists age, gender and positions. Join dated executive tenures to the issuer, and verify the business founding event separately. A simple year difference can misclassify a CEO near the age cutoff. Leave uncertain cases blank. Establish when each fact became public.
- **Local research at scale.** [Sharadar SF1](https://sharadar.com/docs/fundamentals) with as-reported quarters and [SEP](https://sharadar.com/docs/stocks) with listed and delisted prices is a practical commercial option. Use unadjusted prices for capitalization, an appropriate adjusted series for returns and a separate check on delisting proceeds. Academic access to [CRSP](https://www.crsp.org/crsp_pdf/crsp-us-stock-indexes-databases-data-descriptions-guide-crspaccess/) and point-in-time Compustat is worth checking first. Keep any licensed data private.
- **Packages.** [DuckDB](https://duckdb.org/docs/stable/sql/query_syntax/from) joins each observation to the latest then-known record and reads Parquet directly. [Polars](https://docs.pola.rs/user-guide/io/parquet/) is useful for large transformations. [VectorBT](https://vectorbt.dev/getting-started/features/) is more useful for portfolio orders and parameter grids. [DuckDB-Wasm](https://duckdb.org/docs/clients/wasm/overview) can run in a browser, but a small expression parser and precomputed rows keep this public page dependency-free.

Before paying, ask the vendor to demonstrate a CEO succession, a ticker change, a restatement, a bankruptcy and an acquisition. Inspect the companies returned just before and just after each event. That test is more informative than the advertised number of filters.
