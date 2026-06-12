// React-Query hooks orchestrating Binance fetches + engines.
// Prior snapshots are kept in a module-level ring so we can compute NMS acceleration.
import { useQuery } from "@tanstack/react-query";
import { getAllPremiumIndex, getAllTickers24h } from "./binance";
import { getDerivativeSupplements, type DerivativeSupplement } from "./free-derivatives";
import { getPatternWinRates, type PatternWinRate } from "./pattern-winrate";
import {
  buildSnapshots,
  computeEarly,
  computeMomentum,
  computeNms,
  computePotential,
  computeSmartMoneyScore,
  classifyState,
  predictTransition,
  rollupSectors,
  buildTradeDecision,
  computeExitRisk,
  type ExitRisk,
  type CoinSnapshot,
  type EarlyComponents,
  type CoinState,
  type Transition,
  type SectorRollup,
  type TradeDecision,
  computeBreakoutScore,
  computeCurrentStrength,
  computeFutureProbabilityV2,
  computeExplosionScore,
  computeRelativeStrengthScore,
} from "./engines/scoring";
import { computeBtcRegime, type BtcRegime } from "./engines/regime";
import { getAltFlow, type AltFlow } from "./alt-flow";

export interface CoinRow {
  snap: CoinSnapshot;
  nms: number;
  momentum: number;
  potential: number;
  early: number;
  smartMoney: number;
  state: CoinState;
  transitions: Transition[];
  decision: TradeDecision;
  exitRisk: ExitRisk;
  breakoutScore: number;
  futureProbability: number;
  explosionScore: number;
  currentStrength: number;
  prevEarly?: number;
  derivative: DerivativeSupplement;
  pattern: PatternWinRate;
}

export interface MarketView {
  regime: BtcRegime;
  rows: CoinRow[];
  sectors: SectorRollup[];
  altFlow: AltFlow;
  updatedAt: number;
}

// Snapshot ring per symbol. Keeps last few CoinSnapshots with timestamps.
const HISTORY: Map<string, CoinSnapshot[]> = new Map();
const EARLY_HISTORY: Map<string, number[]> = new Map();
const MAX_KEEP = 8;

function pushSnap(s: CoinSnapshot) {
  const arr = HISTORY.get(s.symbol) ?? [];
  arr.push(s);
  while (arr.length > MAX_KEEP) arr.shift();
  HISTORY.set(s.symbol, arr);
}
function pushEarly(symbol: string, e: number) {
  const arr = EARLY_HISTORY.get(symbol) ?? [];
  arr.push(e);
  while (arr.length > MAX_KEEP) arr.shift();
  EARLY_HISTORY.set(symbol, arr);
}
function findPrior(symbol: string, targetAgoMs: number): CoinSnapshot | undefined {
  const arr = HISTORY.get(symbol);
  if (!arr || arr.length < 2) return undefined;
  const now = Date.now();
  let best: CoinSnapshot | undefined;
  let bestDiff = Infinity;
  for (let i = 0; i < arr.length - 1; i++) {
    const age = now - arr[i].ts;
    const diff = Math.abs(age - targetAgoMs);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = arr[i];
    }
  }
  return best;
}

async function fetchMarketView(): Promise<MarketView> {
  const [tickers, prems, regime, altFlow] = await Promise.all([
    getAllTickers24h(),
    getAllPremiumIndex(),
    computeBtcRegime(),
    getAltFlow(),
  ]);
  const snaps = buildSnapshots(tickers, prems);

  for (const s of snaps) pushSnap(s);

  // Free real-data enrichments are intentionally limited to high-liquidity / high-signal symbols
  // to avoid hammering Binance public endpoints. All other symbols get neutral values.
  const rankedForEnrichment = [...snaps]
    .filter((s) => s.symbol.endsWith("USDT"))
    .sort((a, b) => b.quoteVolume24h - a.quoteVolume24h)
    .slice(0, 60)
    .map((s) => s.symbol);
  for (const core of ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "FILUSDT"]) {
    if (!rankedForEnrichment.includes(core)) rankedForEnrichment.unshift(core);
  }
  const [derivatives, patterns] = await Promise.all([
    getDerivativeSupplements(rankedForEnrichment, "5m"),
    getPatternWinRates(rankedForEnrichment.slice(0, 45)),
  ]);

  const btcCur = snaps.find((s) => s.symbol === "BTCUSDT");
  const btcPrev = findPrior("BTCUSDT", 5 * 60_000);

  const baseRows = snaps.map((snap) => {
    const derivative = derivatives.get(snap.symbol) ?? { symbol: snap.symbol, oiAccel: 50, oiChangePct: 0, oiSource: "neutral" as const, longShortScore: 50 };
    const pattern = patterns.get(snap.symbol) ?? { symbol: snap.symbol, winRate: 50, sampleSize: 0, avgForwardReturn: 0, horizonHours: 12, source: "neutral" as const, label: "Pattern neutral" };
    const prev = findPrior(snap.symbol, 5 * 60_000);
    const prev15 = findPrior(snap.symbol, 15 * 60_000);
    const nms = computeNms({ cur: snap, prev, prev15, btcCur, btcPrev });
    const momentum = computeMomentum(snap, prev, prev15);
    const potential = computePotential(snap, btcCur);
    const comps: EarlyComponents = { nms, momentum, potential };
    const early = computeEarly(comps);
    const smartMoney = computeSmartMoneyScore({
      cur: snap,
      nms,
      momentum,
      btcCur,
      prev,
      btcPrev,
      oiAccel: derivative.oiAccel,
    }).score;
    const earlyHist = EARLY_HISTORY.get(snap.symbol);
    const prevEarly =
      earlyHist && earlyHist.length > 0 ? earlyHist[earlyHist.length - 1] : undefined;
    pushEarly(snap.symbol, early);
    const state = classifyState(comps, prevEarly);
    const transitions = predictTransition(state, comps, regime.regime, prevEarly);
    const rsScore = computeRelativeStrengthScore(snap, btcCur);
    const breakoutScore = computeBreakoutScore({ cur: snap, nms, btcCur, prev, btcPrev });
    const currentStrength = computeCurrentStrength({ cur: snap, momentum, btcCur });
    const futureProbability = computeFutureProbabilityV2({
      smartMoney,
      breakout: breakoutScore,
      rsScore,
      altFlow,
      regime: regime.regime,
      patternWinRate: pattern.winRate,
    });
    const explosionScore = computeExplosionScore({ cur: snap, nms, breakout: breakoutScore, rsScore });
    const exitRisk = computeExitRisk({
      cur: snap,
      prev,
      btcCur,
      btcPrev,
      state,
      momentum,
      nms,
      smartMoney,
    });
    return { snap, nms, momentum, potential, early, smartMoney, state, transitions, exitRisk, prevEarly, breakoutScore, futureProbability, explosionScore, currentStrength, derivative, pattern };
  });

  const sectors = rollupSectors(baseRows);
  const sectorRank = new Map(sectors.map((s) => [s.sector, s.rank]));
  const rows: CoinRow[] = baseRows.map((row) => {
    const rank = sectorRank.get(row.snap.sector);
    const rsScore = computeRelativeStrengthScore(row.snap, btcCur);
    const futureProbability = computeFutureProbabilityV2({
      smartMoney: row.smartMoney,
      breakout: row.breakoutScore,
      rsScore,
      altFlow,
      regime: regime.regime,
      sectorRank: rank,
      patternWinRate: row.pattern.winRate,
    });
    const enriched = { ...row, futureProbability };
    return {
      ...enriched,
      decision: buildTradeDecision({
        ...enriched,
        regime: regime.regime,
        btcCur,
        smartMoney: row.smartMoney,
        sectorRank: rank,
        altFlow,
        patternWinRate: row.pattern.winRate,
      }),
    };
  });
  return { regime, rows, sectors, altFlow, updatedAt: Date.now() };
}

export function useMarketView(intervalMs = 60_000) {
  return useQuery({
    queryKey: ["market-view"],
    queryFn: fetchMarketView,
    refetchInterval: intervalMs,
    staleTime: intervalMs / 2,
  });
}
