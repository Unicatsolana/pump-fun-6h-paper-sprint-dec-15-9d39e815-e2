# Test results — entry 2

All runs `grade-local --driver process` on the Dec 15 kit dev window (24h,
128,058 events). The final is a fresh 6h window; dev numbers measure shape
and guardrail headroom. Guardrails: round trip ≥0.01 SOL in ≥20 coins, max
drawdown ≤50%, PnL > 0 for a prize. Paid cutoff reference (dev board):
+70.30 SOL at rank 10, winner +199.29 SOL / 1258 fills / 48 mints.

## Iterations

| # | Change | Net PnL (SOL) | DD | Fills / mints | Guardrails |
|---|---|---|---|---|---|
| V1 | Equity tiers 35/80/140%, seed floor 0.5, loose filter (6 buyers, 2.0x, flow 0.5) | −5.750 | 0.681 | 575 / 216 | NOT met (DD) |
| V2 | Tight filter (10 buyers, 15 trades, 2.5x, flow 1.5, reserve 3–25, age ≤400), seed 3.5%/0.35 floor, tiers 25/60/110%, brake 18%→25% | −0.916 | 0.407 | 326 / 106 | met |
| V3 (shipped) | V2 + sweep winners below | +4.086 | 0.443 | 405 / 106 | met |

## Sweep record (20 grade-local variants, one factor at a time from V2, then combos)

From V2 (−0.916): strict entry (14 buyers/3.0x/flow 3) −3.857 at 22 mints —
fewer mints alone is not the answer, it just misses the runners; tiers up
(35/90/160%) −0.478; bank early (30% at 2/3/5/8x) −0.706; trail wide
(32% giveback) −0.925; seed up (5%/0.5) −0.806; adds loose (addMin 1.05,
peak tolerance 30%, add cap 20x) −0.149; brake loose (28%→40%) −2.531,
DD 0.618 breached; stops loose (0.55x/500 slots) −3.639.

Combos: adds-loose + tiers-up +1.293; + seed up +0.863; + bank early
+2.673; tiers huge (45/120/220%) +0.025; entry 12 buyers −0.522.

Around adds-loose + tiers-up + bank-early (+2.673): bank 40% +3.763; bank
rungs 1.8/2.5/4/6/9 −2.491; re-add above bank 5% +2.022, 25% +2.673
(unchanged); tiers 40/100/180% +2.967; trail 30% +2.246; brake 20%→30%
+1.859 (DD 0.493, too close); seed down (2.5%/0.25) +1.900 at 77 mints.

Final round around bank 40%: bank 45% +2.213; bank 50% +2.167; bank 40% +
tiers 40/100/180% **+4.086 (shipped)**; extra 13x rung +3.763 (never hit);
seed up +1.298; hard stop 0.6x +2.335.

Read: the gains stack from three independent directions — letting winner
adds continue through dips, sizing tiers as large equity fractions, and
banking 40% early and often. Each alone is worth roughly +0.2 to +1.4 SOL
over V2; together +5.0. Neighbouring points (bank 45/50%, tiers huge,
brake looser) all fall back, so the shipped point is a local peak, not a
plateau — treat the exact +4.086 as window-specific.

## Shipped parameters

Entry: age ≤400 slots, reserve 3–25 SOL, price ≥2.5x launch, ≥15 trades,
≥10 buyers, ≥70% buy share, decayed flow ≥1.5 SOL. Seed 3.5% of equity
(0.35 SOL floor). Winner tiers 40% / 100% / 180% of equity at peak marks
1.5x / 2.2x / 3.5x; adds need mark ≥1.05x, positive flow, price within 30%
of coin peak, mark ≤20x. Banks: sell 40% at 2x / 3x / 5x / 8x, re-add only
15% above bank price. Hard stop 0.65x, trail arm 2.2x / 25% giveback, time
stop 300 slots under 1.05x. Brake 18% DD → targets ×0.25 (×0.0625 past 36%).

```
grade-local --driver process (shipped)
net PnL   4.085601175 SOL  (return 0.408560117, 90% interval -6.001768902 .. 18.954569844 SOL)
top coins 3 coins made 76% of the gains; without them net PnL is -5.38 SOL
trading   405 fills over 106 coins, 106 round trips, win rate 0.216981132, max drawdown 0.443191491, 15 rejected, 11 failed
fees      1.492750202 SOL curve + 0.043680000 SOL tx; at 2x fees net PnL 2.520424775 SOL
guardrails met (106 coins hold a round trip of at least 0.010000000 SOL, over 106 such round trips, drawdown ok)
action_log_sha256 f392bafb0e4e67896d886dd5dfb2992182c63b2de22e115cec73776ea0588bc2
L1 regrade reproduced byte for byte
```

Process driver, not docker (no docker on this machine): score stands,
result_sha256 differs from the server's for that reason alone.

Stress (`grade-local --stress 10`): median −3.38 SOL, p10 −4.32, p90 −1.03;
9 of 10 rebuilt copies lost money and the dev score sits above all 10. The
+4.086 leans hard on this window's particular coins — exactly the
concentration the shape trades for, and a warning against reading dev PnL
as expected final PnL.

## Distance to cutoff, honestly

+4.086 dev24h is 66.2 SOL under the +70.30 paid cutoff and 195.2 under the
winner. It beats entry 1 (−1.841, 147 mints) and Dec 14 entry 2 (+0.228,
362 mints) on the same window, with fills concentrated on fewer mints
(405/106 vs 512/147), but 106 mints is still above the 30–70 target band —
the strict-entry variant that hit 22 mints graded −3.857, so on this window
selectivity past the shipped point destroys the runner catch. The top-3
concentration (76% of gains) is the entry: paid places need the fresh 6h
window to contain a runner this filter catches early and compounds; dev
says the compounding machinery works when it does, and bleeds ~5 SOL when
it does not.
