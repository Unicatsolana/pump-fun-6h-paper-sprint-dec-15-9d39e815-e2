// Pump.fun 6H Paper Sprint (Dec 15), entry 2. Wiring only: strategy.ts holds the
// logic, vendor/makefun-bot.ts is the kit SDK shim for the replay protocol
// (10 SOL paper capital, 5 open positions, buys capped at 1% of a coin's real
// SOL reserve per batch, 2-slot fill latency).

import { runBot } from './vendor/makefun-bot.ts';
import { createStrategy, DEFAULT_PARAMS } from './strategy.ts';

await runBot({ onBatch: createStrategy(DEFAULT_PARAMS) });
