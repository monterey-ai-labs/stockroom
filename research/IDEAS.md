# Which ideas deserve another test?

**Start with the refinancing question.** A firm that can cover current liabilities from cash has less reason to sell shares at a bad price. That mechanism is testable in a future credit squeeze. The screen performed poorly in the earlier period and well in the later one. That reversal is a warning against treating it as a reliable buy signal.

## Results from the public sample

These figures are exploratory. The periods were chosen after the history existed. Nothing below is an untouched forward test. Run `node research/compare.mjs` to reproduce the table. Each rule is in [screens.js](../screens.js).

| Screen | Rows with every field | 2020–23 | 2024–Sep 2026 | Later, 50 bps | Later, unknown exits lost | Later, peer gap per quarter |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Cash after a fall | 50.2% | +187.9% | +30.5% | +19.6% | +18.7% | +0.2 pp |
| No refinancing | 40.8% | −19.0% | +76.1% | +61.8% | +14.2% | +1.5 pp |
| Fast collections | 7.5% | +234.4% | +50.0% | +38.9% | −18.7% | −4.6 pp |
| Inventory unwind | 5.4% | +156.3% | +51.8% | +40.4% | −53.5% | +4.2 pp |
| Margin reset | 4.7% | −66.5% | +44.0% | +35.7% | −19.5% | +2.8 pp |
| Patient research | 2.9% | +329.2% | +130.7% | +113.3% | −100.0% | +14.4 pp |
| Young CEOs | 0.2% | +23.8% | +4.3% | −3.0% | +4.3% | No peers |

Period returns compound quarterly price changes from December 2019 and December 2023 respectively. The broad equal-weight sample gained 37.4% in the later period. Default costs are 10 basis points each way. The two stress columns independently raise costs or assign a total loss to every missing exit. Neither assumption establishes an actual delisting payout. A single quarter with one unresolved position can wipe out a concentrated screen under the latter test.

For the last column, each qualifying stock needs at least five non-matches with the same broad sector, size band and available fields. Breakpoints are $300 million, $2 billion, $10 billion and $200 billion. Subtract the mean peer return, then average within and across quarters. This is a difference in percentage points per quarter, not a compounded return. Of 1,299 later observations in No refinancing, 1,138 had these controls. Only eight Margin reset observations had controls, spanning two quarters.

**What changed the interpretation**

- Most of the apparent advantage of Cash after a fall occurred early. Later it trailed the broad sample. A few volatile quarters can dominate a long chart.
- Fast collections beat the broad sample later but lost to similar companies. Patient research looks spectacular until missing exits and extremely sparse R&D history are considered. Rebuild income-statement tests using original filing vintages before interpreting any return.
- The exact CEO query returned Box on 18 dates and Snap on three of those dates. The same stocks recur in overlapping windows. Nine curated profiles and two matches cannot identify an effect of age or gender.

## Next experiments

| Hypothesis | Additional information needed before testing | What would undermine it |
| --- | --- | --- |
| Suppliers win share when rivals need refinancing | Debt maturities due in 12 months, unrestricted cash, credit spreads and rivals’ maturity schedules | No subsequent share gains when credit tightens, or all the effect comes from recent stock issuance |
| Collections improve because a supplier gained bargaining power | Customer concentration, receivables factoring, write-offs and two successive filings with faster collections | Cash generation disappears after removing sales of receivables |
| Inventory normalization frees cash before earnings recover | Unit volumes, inventory reserves and margin changes among direct peers | Clearance discounts or an acquisition explain the change |
| Firms keep scarce engineers through a downturn | R&D payroll, layoffs at competitors, dated product launches and patent publication dates | Subsequent revenue per research dollar fails to rise or the effect appears only in binary drug trials |
| Stock repurchases quietly offset employee dilution | Actual shares retired, grants, repurchase prices and free cash flow after stock compensation | Spend rises but diluted shares per unit of cash flow do not fall |
| Customer prepayments finance growth | Contract liabilities, payment terms, renewals and acquisition disclosures | Longer billing cycles explain the balance or renewals fall |

[Research on trade credit](https://www.nber.org/papers/w31026) motivates the collections test. [Research on innovation funding](https://www.nber.org/papers/w36061) motivates the research-budget test. Neither validates a stock strategy.

## A fair future test

Lock each rule, cutoff, cost, benchmark and measurement horizon before the next filing cycle. Save the candidate names and exclusions at each start, including no-match quarters. Keep failed variants in the log. Score realized total returns including dividends, acquisitions and terminal losses when the window ends. Require comparable liquidity and sector exposure, rerun without the best quarter, and inspect the result after excluding each industry in turn. Report the number of independent time periods. Overlapping two-year tests share most observations. [Multiple testing](https://www.nber.org/papers/w20592) makes selecting the best historical result particularly unreliable.
