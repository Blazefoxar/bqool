# Sponsored Products Search Term report columns

Typical columns in an Amazon Sponsored Products Search Term report:

- Campaign Name
- Ad Group Name
- Targeting
- Match Type
- Customer Search Term
- Impressions
- Clicks
- CTR
- CPC
- Spend
- 7 Day Total Sales
- ACOS
- 7 Day Total Orders
- 7 Day Total Units

Header names can vary slightly by marketplace or export tool. Map a column only when the meaning is the same. If a required field is missing, stop and ask for a new export.

## Definitions

- Customer Search Term: the query the shopper typed. This is not always the same as Targeting.
- Targeting: the keyword or product target that served the ad.
- Spend: advertising cost for the row.
- 7 Day Total Sales: attributed sales in the Sponsored Products 7 day window used by this report.
- 7 Day Total Orders: attributed orders in that same window.
- ACOS = Spend / Sales. If Sales is 0, ACOS is not available.
- Spend with no sales = Spend > 0 and Orders = 0.

CTR and CPC should be recomputed from grouped totals when you roll rows up to Customer Search Term. Do not average the row-level percentages.
