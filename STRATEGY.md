# Strategy — entry 2

## The problem entry 2 answers

Entry 1 (this sprint): dev −1.841 SOL, 512 fills, 147 mints, DD 0.315, dev
rank 2378. Paid cutoff on the dev board: +70.30 SOL at rank 10. Winner:
+199.29 SOL, 1258 fills, 48 mints. Top 10: 775–2522 fills over 31–145 mints.

Two arithmetic facts follow:

1. **Breadth loses.** 147 mints at small size is fee bleed (entry 1 paid
   1.11 SOL in fees) with no position large enough to matter. Paid places
   concentrated: few mints, bought repeatedly.
2. **Fixed SOL targets cap the upside below the cutoff.** The Dec 14 entry 2
   (seed 0.15, tiers 1.8/6.0/6.5 SOL) graded +0.228 on dev24h with a best
   simulated 6h quarter of +14.56 — the pyramid direction works, but a 6.5 SOL
   top tier cannot print +70 SOL. From a 10 SOL bankroll, +70 needs size that
   grows with equity: bank profits, recycle them into the same runner at
   larger scale, repeat.

## Shape

- **Entry (broad demand, already moving):** age ≤400 slots, real reserve
  3–25 SOL, price ≥2.5x launch, ≥15 trades, ≥10 distinct buyers, ≥70% buy
  share, decayed net inflow ≥1.5 SOL. Target band 30–70 mints per window.
- **Sizing (equity fractions, peak-mark latched):** seed 3.5% of marked
  equity (0.35 SOL floor); tiers 40% / 100% / 180% of equity armed at peak
  marks 1.5x / 2.2x / 3.5x. Tier adds require current mark ≥1.05x, positive
  flow, price within 30% of the coin's peak, mark ≤20x. Buys are full
  per-batch cap (1% of real reserve); cap recheck rejects at fill time are
  free and retried, accumulation speed matters more.
- **Staged banks:** sell 40% at marks 2x / 3x / 5x / 8x. After a bank,
  re-adds wait for price ≥15% above the bank price, so recycling buys new
  upside instead of paying curve fees to re-buy the same level.
- **Exits:** hard stop 0.65x, trailing stop armed at 2.2x with 25% giveback
  from peak value, time stop 300 slots under 1.05x (only if trail never
  armed).
- **Drawdown brake:** equity drawdown >18% scales all targets to 25%, >36%
  to 6.25%. This is the guardrail keeper (max DD ≤50%) and the main cost:
  it also shrinks the pyramid after early losses.

## What would have to happen to reach paid places

One coin with broad demand that runs 10x+ while the bot is seeded early,
pyramids to >100% of a growing equity, banks in stages, and re-adds above
each bank. On dev24h the shipped shape grades +4.086 SOL (DD 0.443, 405
fills, 106 mints) — better than entry 1 (−1.841) and the Dec 14 entry 2
(+0.228) on the same window, and still 66.2 SOL short of the +70.30 cutoff
reference. The honest claim is shape plus direction, not score: entry 1's
fixed-size breadth mathematically could not reach +70; equity-scaled
pyramiding with staged banks at least compounds when a runner appears, at
the cost of a 0.44 drawdown and a result carried by its top 3 coins (76% of
gains; without them −5.38 SOL). Guardrails (≥20 coins round-tripping
≥0.01 SOL, DD ≤50%) are met on dev, with 5.7 points of DD headroom.
