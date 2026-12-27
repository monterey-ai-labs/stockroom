// Each rule is specified independently of realized returns.
export const screens = [
  {
    title: 'Cash after a fall',
    icon: 'shield',
    summary: 'Companies with growing cash reserves after a double-digit price drop.',
    rule: 'cash / market_cap > 10% AND cash_growth > 0%\nAND last_quarter < -10% AND market_cap > 1B',
    thesis:
      'Cash can buy management time when lenders pull back. A distressed business can also look cheap right before it burns through that cash. Compare against other beaten-down firms of similar size, then exclude companies that just issued shares.',
  },
  {
    title: 'Young CEOs',
    icon: 'person',
    summary: 'Tech companies whose CEO was under 24 when the company was founded.',
    rule: 'sector = "Technology" AND employees > 80\nAND ceo_gender = "male" AND ceo_age_at_founding < 24\nAND cash / market_cap > 10%',
    thesis:
      'This tests whether the historical filters work. The nine profiles include later hires. Add founder_ceo = true to restrict the test to founders. Age and gender alone give no reason to expect better returns. Test founder control and reinvestment against mature peers separately.',
  },
  {
    title: 'Inventory unwind',
    icon: 'boxes',
    summary: 'Stock on hand is falling while sales and cash are growing.',
    rule: 'inventory_growth < -10% AND sales_growth > 0%\nAND cash_growth > 0% AND market_cap > 500M',
    thesis:
      'Selling through a glut can free working capital before the improvement reaches earnings. Discounting could produce the same pattern. Check that gross margins hold up, then compare competitors in the same industry.',
  },
  {
    title: 'Patient research',
    icon: 'flask',
    summary: 'R&D spending rises through a sales slump, with cash to keep going.',
    rule: 'rd_growth > 0% AND sales_growth < 0%\nAND cash > short_liabilities AND rd > 0',
    thesis:
      'Well-funded firms may keep scarce teams together when competitors cut projects. Expensive failed projects look similar. Track subsequent launch revenue and margins over two years and separate drug developers from software firms.',
  },
  {
    title: 'Fast collections',
    icon: 'bolt',
    summary: 'Customers appear to be paying faster as revenue grows.',
    rule: 'sales_growth > 5% AND receivables_growth < 0%\nAND cash_growth > 0% AND receivables > 0',
    thesis:
      'Faster cash collection may show bargaining power before margins improve. Receivables sales or write-offs can mimic it. Check factoring disclosures and require a second quarter of faster collections.',
  },
  {
    title: 'No refinancing',
    icon: 'safe',
    summary: 'Cash covers every current liability even after a losing year.',
    rule: 'cash > short_liabilities AND last_year < 0%\nAND cash_growth > 0% AND sector != "Financials"',
    thesis:
      'Cash-rich firms can avoid raising capital on bad terms. A biotech waiting for one trial outcome may have no such advantage. Remove healthcare and compare outcomes in tight and easy credit markets.',
  },
  {
    title: 'Margin reset',
    icon: 'rising',
    summary: 'Gross margins recover before sales do, while the stock still lags.',
    rule: 'margin_change > 3% AND sales_growth < 0%\nAND last_quarter < 0% AND market_cap > 500M',
    thesis:
      'Leaving low-margin contracts can improve a business while shrinking reported sales. An accounting change can do the same. Check discontinued operations and whether operating income turns positive later.',
  },
]
