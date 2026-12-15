// Entry 2 for the Dec 15 Pump.fun 6h paper sprint.
//
// Why this shape exists. Entry 1 of this sprint graded -1.841 SOL on dev with
// 512 fills spread over 147 mints (rank 2378 on the dev board), while the paid
// cutoff sat at +70.30 SOL and the winner printed +199.29 SOL from 1258 fills
// over only 48 mints. The whole top 10 used 31-145 mints and 775-2522 fills:
// few coins, bought again and again, size pyramided into the ones that kept
// running, profits banked in stages instead of in one exit. A fixed SOL cost
// target cannot reproduce that arithmetic on a 10 SOL bankroll: a 5.5 SOL top
// tier caps a single runner's contribution near 5.5x its multiple, so even a
// perfect catch lands an order of magnitude under a +70 SOL cutoff. The Dec 14
// entry 2 (seed 0.15, tiers 1.8/6.0/6.5, dev +0.228, best simulated 6h quarter
// +14.56) proved the pyramid direction and also proved its ceiling.
//
// So entry 2 changes three things, all aimed at the cutoff distance:
//  1. Cost targets scale with marked equity, not fixed SOL. Seed is a slice of
//     equity; winner tiers are large fractions of equity (the top tier above
//     100%, so banked profits recycle straight back into the same runner).
//     As equity compounds, position size compounds with it.
//  2. Entry is far more selective (broad demand only: many distinct buyers,
//     high buy share, price already multiplied, real reserve behind it), to
//     land in the 30-70 mint band the paid places used instead of 147.
//  3. Banking is staged: partial sells at several mark multiples, and after a
//     bank the bot only re-adds once price has pushed clearly above the bank
//     price, so recycling pays curve fees for new upside, not for churn.
//
// Losers still leave on a hard stop / time stop, winners ride a trailing stop,
// and a drawdown brake scales every target down before the 50% max-drawdown
// guardrail is threatened. Deterministic: no clock, env, or randomness.

import { LAMPORTS_PER_SOL, type Batch, type BotState, type OrderInput } from './vendor/makefun-bot.ts';

const SOL = Number(LAMPORTS_PER_SOL);

export interface Params {
  // Entry filter (broad demand, already moving).
  minReserveSol: number;
  maxReserveSol: number;
  maxAgeSlots: number;
  minTrades: number;
  minBuyers: number;
  minBuyShare: number;
  minPriceMult: number;
  minFlowSol: number;
  flowDecayPerSlot: number;
  // Equity-scaled cost targets (fractions of marked equity, with SOL floors
  // so early sizing is not dust when equity is still the starting 10 SOL).
  seedEquityFrac: number;
  seedFloorSol: number;
  tier1ArmMult: number;
  tier1EquityFrac: number;
  tier2ArmMult: number;
  tier2EquityFrac: number;
  tier3ArmMult: number;
  tier3EquityFrac: number;
  /** Tier adds need the current mark at least this multiple of cost. */
  addMinMult: number;
  /** Adds stop when price is this far under the coin's peak price. */
  addMaxDrawdownFromPeak: number;
  addMaxMult: number;
  addMaxReserveSol: number;
  // Exits.
  hardStopMult: number;
  trailArmMult: number;
  trailGiveback: number;
  timeStopSlots: number;
  timeStopMinMult: number;
  // Staged banks: sell bankFrac of the position at each mark in bankMults.
  bankFrac: number;
  bankMults: number[];
  /** After a bank, re-adds wait until price is this fraction above bank price. */
  readdAboveBankFrac: number;
  // Drawdown brake.
  ddBrakeAt: number;
  ddBrakeScale: number;
  buySlippageBps: number;
  sellSlippageBps: number;
}

// V1 graded -5.750 SOL, DD 0.681 (guardrail breached), 216 mints: the filter
// still admitted far too many coins over 24h and a 0.5 SOL seed floor bled on
// churn. V2 tightened demand (10 buyers, 2.5x price, 1.5 SOL decayed flow),
// shrank seed/tiers, braked earlier: -0.916 SOL, DD 0.407, 106 mints. A
// 20-variant grade-local sweep from V2 then moved three things: looser winner
// adds (addMinMult 1.15 -> 1.05, peak-drawdown tolerance 0.2 -> 0.3, add cap
// 12x -> 20x), bigger equity tiers (25/60/110% -> 40/100/180%), and earlier,
// larger staged banks (25% at 2.5/4/7/12x -> 40% at 2/3/5/8x). Shipped shape
// grades +4.086 SOL, DD 0.443, 405 fills, 106 mints (TEST_RESULTS.md).
export const DEFAULT_PARAMS: Params = {
  minReserveSol: 3.0,
  maxReserveSol: 25,
  maxAgeSlots: 400,
  minTrades: 15,
  minBuyers: 10,
  minBuyShare: 0.7,
  minPriceMult: 2.5,
  minFlowSol: 1.5,
  flowDecayPerSlot: 0.995,
  seedEquityFrac: 0.035,
  seedFloorSol: 0.35,
  tier1ArmMult: 1.5,
  tier1EquityFrac: 0.4,
  tier2ArmMult: 2.2,
  tier2EquityFrac: 1.0,
  tier3ArmMult: 3.5,
  tier3EquityFrac: 1.8,
  addMinMult: 1.05,
  addMaxDrawdownFromPeak: 0.3,
  addMaxMult: 20,
  addMaxReserveSol: 200,
  hardStopMult: 0.65,
  trailArmMult: 2.2,
  trailGiveback: 0.25,
  timeStopSlots: 300,
  timeStopMinMult: 1.05,
  bankFrac: 0.4,
  bankMults: [2, 3, 5, 8],
  readdAboveBankFrac: 0.15,
  ddBrakeAt: 0.18,
  ddBrakeScale: 0.25,
  buySlippageBps: 3_500,
  sellSlippageBps: 5_000,
};

const MIN_BUY_SOL = 0.02;

interface CoinStats {
  createdSlot: number;
  launchPrice: number;
  trades: number;
  buyers: Set<string>;
  buySol: number;
  sellSol: number;
  flow: number;
  flowSlot: number;
  peakPrice: number;
  dead: boolean;
}

interface HeldInfo {
  firstBuySlot: number;
  peakValueSol: number;
  peakMult: number;
  banksTaken: number;
  lastBankPrice: number;
}

function priceOf(virtualQuote: bigint, virtualToken: bigint): number {
  if (virtualToken === 0n) return 0;
  return Number(virtualQuote) / Number(virtualToken);
}

export function createStrategy(p: Params) {
  const stats = new Map<string, CoinStats>();
  const held = new Map<string, HeldInfo>();
  let peakEquitySol = 0;

  function sellValueSol(state: BotState, mint: string, tokens: bigint): number {
    const curve = state.curves.get(mint);
    if (!curve || tokens === 0n) return 0;
    const vt = Number(curve.virtual_token_reserves);
    const vq = Number(curve.virtual_quote_reserves);
    const t = Number(tokens);
    if (vt <= 0 || vq <= 0) return 0;
    return (vq * t) / (vt + t) / SOL;
  }

  function pendingBuySol(state: BotState, mint: string): number {
    let sum = 0;
    for (const o of state.pending.values()) {
      if (o.order.side === 'buy' && o.order.mint === mint) sum += Number(o.order.quote_lamports) / SOL;
    }
    return sum;
  }

  function hasPendingSell(state: BotState, mint: string): boolean {
    for (const o of state.pending.values()) {
      if (o.order.side === 'sell' && o.order.mint === mint) return true;
    }
    return false;
  }

  function entrySignal(state: BotState, mint: string, slot: number): boolean {
    const s = stats.get(mint);
    const curve = state.curves.get(mint);
    if (!s || !curve || curve.complete || s.dead) return false;
    if (slot - s.createdSlot > p.maxAgeSlots) return false;
    const reserveSol = Number(curve.real_quote_reserves) / SOL;
    if (reserveSol < p.minReserveSol || reserveSol > p.maxReserveSol) return false;
    if (s.trades < p.minTrades || s.buyers.size < p.minBuyers) return false;
    const total = s.buySol + s.sellSol;
    if (total <= 0 || s.buySol / total < p.minBuyShare) return false;
    const price = priceOf(curve.virtual_quote_reserves, curve.virtual_token_reserves);
    if (s.launchPrice <= 0 || price / s.launchPrice < p.minPriceMult) return false;
    if (s.flow < p.minFlowSol) return false;
    return true;
  }

  /** Equity-scaled cost target for a held position, tier latched on peak mark. */
  function costTarget(peakMult: number, equitySol: number): number {
    let frac = p.seedEquityFrac;
    if (peakMult >= p.tier1ArmMult) frac = Math.max(frac, p.tier1EquityFrac);
    if (peakMult >= p.tier2ArmMult) frac = Math.max(frac, p.tier2EquityFrac);
    if (peakMult >= p.tier3ArmMult) frac = Math.max(frac, p.tier3EquityFrac);
    return Math.max(p.seedFloorSol, frac * equitySol);
  }

  return function onBatch(state: BotState, batch: Batch): OrderInput[] {
    const slot = batch.slot;
    const orders: OrderInput[] = [];
    const maxOrders = state.hello.caps.max_orders_per_batch;

    for (const e of batch.events) {
      if (e.event === 'CreateEvent') {
        stats.set(e.mint, {
          createdSlot: e.slot,
          launchPrice: priceOf(BigInt(e.virtual_quote_reserves), BigInt(e.virtual_token_reserves)),
          trades: 0,
          buyers: new Set(),
          buySol: 0,
          sellSol: 0,
          flow: 0,
          flowSlot: e.slot,
          peakPrice: 0,
          dead: false,
        });
      } else if (e.event === 'TradeEvent') {
        const s = stats.get(e.mint);
        if (!s) continue;
        const sol = Number(BigInt(e.quote_amount)) / SOL;
        const gap = Math.max(0, e.slot - s.flowSlot);
        s.flow *= Math.pow(p.flowDecayPerSlot, gap);
        s.flowSlot = e.slot;
        s.flow += e.is_buy ? sol : -sol;
        s.trades += 1;
        if (e.is_buy) {
          s.buySol += sol;
          if (s.buyers.size < 128) s.buyers.add(e.user);
        } else {
          s.sellSol += sol;
        }
        const price = priceOf(BigInt(e.virtual_quote_reserves), BigInt(e.virtual_token_reserves));
        if (price > s.peakPrice) s.peakPrice = price;
      } else if (e.event === 'CompleteEvent') {
        const s = stats.get(e.mint);
        if (s) s.dead = true;
      }
    }

    for (const mint of [...held.keys()]) {
      if (!state.positions.has(mint) && !hasPendingSell(state, mint) && pendingBuySol(state, mint) === 0) {
        held.delete(mint);
      }
    }
    for (const mint of state.positions.keys()) {
      if (!held.has(mint)) {
        held.set(mint, { firstBuySlot: slot, peakValueSol: 0, peakMult: 0, banksTaken: 0, lastBankPrice: 0 });
      }
    }

    // Exits first: they free slots and cash for entries in the same reply.
    const sellingNow = new Set<string>();
    for (const [mint, pos] of state.positions) {
      if (orders.length >= maxOrders) break;
      if (hasPendingSell(state, mint)) continue;
      const info = held.get(mint);
      const costSol = Number(pos.cost_lamports) / SOL;
      if (costSol <= 0) continue;
      const valueSol = sellValueSol(state, mint, pos.token_amount);
      if (info && valueSol > info.peakValueSol) info.peakValueSol = valueSol;
      const mult = valueSol / costSol;
      if (info && mult > info.peakMult) info.peakMult = mult;
      const peakMult = info ? info.peakMult : mult;
      const curve = state.curves.get(mint);
      if (curve?.complete) continue; // harness closes these itself
      let sellAll = false;
      if (mult <= p.hardStopMult) sellAll = true;
      else if (peakMult >= p.trailArmMult && info && valueSol <= info.peakValueSol * (1 - p.trailGiveback)) sellAll = true;
      else if (info && slot - info.firstBuySlot > p.timeStopSlots && mult < p.timeStopMinMult && peakMult < p.trailArmMult) sellAll = true;
      if (sellAll) {
        sellingNow.add(mint);
        orders.push({ side: 'sell', mint, token_amount: pos.token_amount, max_slippage_bps: p.sellSlippageBps });
      } else if (info && info.banksTaken < p.bankMults.length && mult >= p.bankMults[info.banksTaken]) {
        // Staged bank: take a slice off at each rung, keep the core riding.
        const part = (pos.token_amount * BigInt(Math.round(p.bankFrac * 1000))) / 1000n;
        if (part > 0n) {
          info.banksTaken += 1;
          info.lastBankPrice = curve ? priceOf(curve.virtual_quote_reserves, curve.virtual_token_reserves) : 0;
          orders.push({ side: 'sell', mint, token_amount: part, max_slippage_bps: p.sellSlippageBps });
        }
      }
    }

    // Marked equity drives both the sizing fractions and the drawdown brake.
    let equitySol = Number(state.cash) / SOL;
    for (const [mint, pos] of state.positions) equitySol += sellValueSol(state, mint, pos.token_amount);
    if (equitySol > peakEquitySol) peakEquitySol = equitySol;
    const drawdown = peakEquitySol > 0 ? 1 - equitySol / peakEquitySol : 0;
    let brake = 1;
    if (drawdown > p.ddBrakeAt * 2) brake = p.ddBrakeScale * p.ddBrakeScale;
    else if (drawdown > p.ddBrakeAt) brake = p.ddBrakeScale;

    let freeCash = Number(state.freeCashLamports()) / SOL;
    let slotsFree = state.hello.caps.max_open_positions - state.committedPositionCount();
    const touched = new Set<string>();
    for (const e of batch.events) if (e.event === 'TradeEvent') touched.add(e.mint);
    // Confirmed winners first (highest latched peak mark), then fresh flow: when
    // cash or the per-batch order cap binds, the pyramid fills before new seeds.
    const candidates = [...touched].sort((a, b) => {
      const pa = held.get(a)?.peakMult ?? 0;
      const pb = held.get(b)?.peakMult ?? 0;
      const wa = pa >= p.tier1ArmMult ? pa : 0;
      const wb = pb >= p.tier1ArmMult ? pb : 0;
      if (wa !== wb) return wb - wa;
      return (stats.get(b)?.flow ?? 0) - (stats.get(a)?.flow ?? 0);
    });

    for (const mint of candidates) {
      if (orders.length >= maxOrders) break;
      const curve = state.curves.get(mint);
      if (!curve || curve.complete) continue;
      if (sellingNow.has(mint) || hasPendingSell(state, mint)) continue;
      const pos = state.positions.get(mint);
      const isHeld = pos !== undefined || pendingBuySol(state, mint) > 0;
      const price = priceOf(curve.virtual_quote_reserves, curve.virtual_token_reserves);
      let currentMult = 0;
      if (pos) {
        const costSol = Number(pos.cost_lamports) / SOL;
        currentMult = costSol > 0 ? sellValueSol(state, mint, pos.token_amount) / costSol : 0;
        const info = held.get(mint);
        if (info && currentMult > info.peakMult) info.peakMult = currentMult;
      }
      if (!isHeld) {
        if (slotsFree <= 0) continue;
        if (!entrySignal(state, mint, slot)) continue;
      } else {
        const s = stats.get(mint);
        const reserveSol = Number(curve.real_quote_reserves) / SOL;
        if (reserveSol > p.addMaxReserveSol) continue;
        if (s && s.flow <= 0) continue;
        if (s && s.peakPrice > 0 && price < s.peakPrice * (1 - p.addMaxDrawdownFromPeak)) continue;
        if (pos && currentMult > p.addMaxMult) continue;
        // After a staged bank, only recycle into strength clearly above the
        // bank price; re-buying the same level just pays curve fees twice.
        const info = held.get(mint);
        if (info && info.lastBankPrice > 0 && price < info.lastBankPrice * (1 + p.readdAboveBankFrac)) continue;
      }
      const costSoFar = (pos ? Number(pos.cost_lamports) / SOL : 0) + pendingBuySol(state, mint);
      let target = costTarget(pos ? (held.get(mint)?.peakMult ?? 0) : 0, equitySol);
      if (pos && target > Math.max(p.seedFloorSol, p.seedEquityFrac * equitySol) && currentMult < p.addMinMult) {
        // Latched tier, rolled-over mark: no adds until it pays again.
        target = Math.max(p.seedFloorSol, p.seedEquityFrac * equitySol);
      }
      const room = target * brake - costSoFar;
      if (room < MIN_BUY_SOL) continue;
      // Full per-batch cap: the cap is rechecked at fill time two slots later,
      // so some orders reject when the reserve shrank in between. Rejects are
      // free and retried next batch; accumulation speed is worth more.
      const capSol = Number(state.maxBuyLamports(mint)) / SOL;
      const amountSol = Math.min(capSol, room, freeCash);
      if (amountSol < MIN_BUY_SOL) continue;
      const lamports = BigInt(Math.floor(amountSol * SOL));
      if (lamports <= 0n) continue;
      orders.push({ side: 'buy', mint, quote_lamports: lamports, max_slippage_bps: p.buySlippageBps });
      freeCash -= amountSol;
      if (!isHeld) {
        slotsFree -= 1;
        if (!held.has(mint)) {
          held.set(mint, { firstBuySlot: slot, peakValueSol: 0, peakMult: 0, banksTaken: 0, lastBankPrice: 0 });
        }
      }
    }

    if (stats.size > 4000) {
      for (const [mint, s] of stats) {
        if (slot - s.createdSlot > 30_000 && !state.positions.has(mint)) stats.delete(mint);
        if (stats.size <= 3000) break;
      }
    }

    return orders;
  };
}
