// React-Query hooks orchestrating Binance fetches + engines.
// Prior snapshots are kept in a module-level ring so we can compute NMS acceleration.
import { useQuery } from "@tanstack/react-query";
import { getAllPremiumIndex, getAllTickers24h } from "./binance";
import {
  buildSnapshots,
  computeEarly,
  computeMomentum,
  computeNms,
  computePotential,
  computeSmartMoneyScore,
  computeFutureExplosion,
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
} from "./engines/scoring";
import { computeBtcRegime, type BtcRegime } from "./engines/regime";

export interface CoinRow {
  snap: CoinSnapshot;
  nms: number;
  momentum: number;
  potential: number;
  early: number;
  smartMoney: number;
  future: number;
  explosion: number;
  state: CoinState;
  transitions: Transition[];
  decision: TradeDecision;
  exitRisk: ExitRisk;
  prevEarly?: number;
}

export interface MarketView {
  regime: BtcRegime;
  rows: CoinRow[];
  sectors: SectorRollup[];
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
  const [tickers, prems, regime] = await Promise.all([
    getAllTickers24h(),
    getAllPremiumIndex(),
    computeBtcRegime(),
  ]);
  const snaps = buildSnapshots(tickers, prems);

  for (const s of snaps) pushSnap(s);

  const btcCur = snaps.find((s) => s.symbol === "BTCUSDT");
  const btcPrev = findPrior("BTCUSDT", 5 * 60_000);

  const baseRows = snaps.map((snap) => {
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
    }).score;
    const predictive = computeFutureExplosion({
      cur: snap,
      nms,
      momentum,
      potential,
      smartMoney,
      btcCur,
    });
    const earlyHist = EARLY_HISTORY.get(snap.symbol);
    const prevEarly =
      earlyHist && earlyHist.length > 0 ? earlyHist[earlyHist.length - 1] : undefined;
    pushEarly(snap.symbol, early);
    const state = classifyState(comps, prevEarly);
    const transitions = predictTransition(state, comps, regime.regime, prevEarly);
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
    return { snap, nms, momentum, potential, early, smartMoney, future: predictive.future, explosion: predictive.explosion, state, transitions, exitRisk, prevEarly };
  });

  const sectors = rollupSectors(baseRows);
  const sectorRank = new Map(sectors.map((s) => [s.sector, s.rank]));
  const rows: CoinRow[] = baseRows.map((row) => {
    const predictive = computeFutureExplosion({
      cur: row.snap,
      nms: row.nms,
      momentum: row.momentum,
      potential: row.potential,
      smartMoney: row.smartMoney,
      btcCur,
      sectorRank: sectorRank.get(row.snap.sector),
    });
    const enriched = { ...row, future: predictive.future, explosion: predictive.explosion };
    return {
      ...enriched,
      decision: buildTradeDecision({
        ...enriched,
        regime: regime.regime,
        btcCur,
        smartMoney: row.smartMoney,
        future: predictive.future,
        explosion: predictive.explosion,
        sectorRank: sectorRank.get(row.snap.sector),
      }),
    };
  });
  return { regime, rows, sectors, updatedAt: Date.now() };
}

export function useMarketView(intervalMs = 60_000) {
  return useQuery({
    queryKey: ["market-view"],
    queryFn: fetchMarketView,
    refetchInterval: intervalMs,
    staleTime: intervalMs / 2,
  });
}
