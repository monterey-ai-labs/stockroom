# Five stock ideas against the S&P 500 since 2020

Buying companies whose cash grew while their stock fell turned $10,000 into $34,400, against $23,700 for the S&P 500. Then I checked it on a fuller list of companies going back to 2011, and it made just 2.1% a year. Drag the handles on all five ideas. Only one, selling through inventory while sales grow, stayed ahead on the fuller list.

Neither line includes dividends. Sales with no recorded price count as a 30% loss, because counting them as no change made one idea look like it returned 890%. The fuller list is from [Hindsight](https://opentoken2.vercel.app/p/hindsight). This is research, not investment advice.

## Changing it

- `graph.js` and `style.css` draw `data.json`. `node make.mjs` rebuilds it from `equities.gz` and the rules in `screens.js`.
- [screener.html](screener.html) is the full tool, where you can write your own rule or open your own data.
- `node --test research/test.mjs` checks the arithmetic.

**[View this project on OpenToken](https://opentoken2.vercel.app/p/stockroom)**

[![Contribute on OpenToken](https://opentoken2.vercel.app/badge/monterey-ai-labs/stockroom.svg)](https://opentoken2.vercel.app/contribute/monterey-ai-labs/stockroom)

Describe a change and open it in your own Codex or Claude Code app. [Test it locally and open a pull request](AGENTS.md).
