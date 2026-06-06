import type { TradingSignal } from "./signal";
import type { PositionPlan } from "./position";
import { formatSignalDateTime } from "./timezone";

export type StoredSignalSide = "BUY" | "SELL";
export type SignalOutcomeStatus = "OPEN" | "TP1" | "TP2" | "TP3" | "SL" | "EXPIRED";

export interface SignalOutcome {
  checkedAt?: number;
  price?: number;
  returnPct?: number;
  hit?: boolean;
}

export interface SignalRecord {
  id: string;
  symbol: string;
  side: StoredSignalSide;
  time: number;
  interval: string;
  entryPrice: number;
  signalStrength: number;
  confidence: number;
  grade: string;
  longScore: number;
  shortScore: number;
  riskScore: number;
  pumpScore: number;
  tp1?: number;
  tp2?: number;
  tp3?: number;
  sl?: number;
  status: SignalOutcomeStatus;
  reasons: string[];
  warnings: string[];
  source?: "DETAIL" | "DASHBOARD_LIVE" | "MANUAL";
  outcomes: {
    m15?: SignalOutcome;
    h1?: SignalOutcome;
    h4?: SignalOutcome;
    h24?: SignalOutcome;
  };
}

export interface SignalStats {
  total: number;
  resolved: number;
  winRate: number;
  avgReturn: number;
  bestReturn: number;
  worstReturn: number;
  tp1Rate: number;
  slRate: number;
}

const KEY = "crypto_hunter_signal_history_v8";
const MAX = 1500;

const horizons = [
  { key: "m15" as const, ms: 15 * 60 * 1000, label: "15m" },
  { key: "h1" as const, ms: 60 * 60 * 1000, label: "1h" },
  { key: "h4" as const, ms: 4 * 60 * 60 * 1000, label: "4h" },
  { key: "h24" as const, ms: 24 * 60 * 60 * 1000, label: "24h" },
];

function canUseStorage() {
  return typeof window !== "undefined" && !!window.localStorage;
}

function safeNumber(n: unknown): number | undefined {
  const v = typeof n === "string" ? parseFloat(n) : typeof n === "number" ? n : NaN;
  return Number.isFinite(v) ? v : undefined;
}

export function getSignals(): SignalRecord[] {
  if (!canUseStorage()) return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSignals(records: SignalRecord[]) {
  if (!canUseStorage()) return;
  window.localStorage.setItem(KEY, JSON.stringify(records.slice(0, MAX)));
}

export function clearSignals() {
  if (!canUseStorage()) return;
  window.localStorage.removeItem(KEY);
}

export function calcSignalReturnPct(side: StoredSignalSide, entry: number, price: number) {
  if (!Number.isFinite(entry) || entry <= 0 || !Number.isFinite(price)) return undefined;
  return side === "BUY" ? ((price - entry) / entry) * 100 : ((entry - price) / entry) * 100;
}

function calcStatus(record: SignalRecord, currentPrice: number): SignalOutcomeStatus {
  const isBuy = record.side === "BUY";
  if (record.sl && ((isBuy && currentPrice <= record.sl) || (!isBuy && currentPrice >= record.sl))) return "SL";
  if (record.tp3 && ((isBuy && currentPrice >= record.tp3) || (!isBuy && currentPrice <= record.tp3))) return "TP3";
  if (record.tp2 && ((isBuy && currentPrice >= record.tp2) || (!isBuy && currentPrice <= record.tp2))) return "TP2";
  if (record.tp1 && ((isBuy && currentPrice >= record.tp1) || (!isBuy && currentPrice <= record.tp1))) return "TP1";
  return "OPEN";
}

export function makeSignalRecord(args: {
  symbol: string;
  interval: string;
  signal: TradingSignal;
  plan?: PositionPlan | null;
}): SignalRecord | null {
  const { symbol, interval, signal, plan } = args;
  if (signal.side !== "LONG" && signal.side !== "SHORT") return null;
  const entry = safeNumber(plan?.entry);
  if (!entry) return null;
  const now = Date.now();
  const side: StoredSignalSide = signal.side === "LONG" ? "BUY" : "SELL";
  const strength = signal.scores?.signalStrength ?? signal.confidence ?? 0;
  return {
    id: `${symbol}-${side}-${Math.floor(now / 60000)}-${Math.random().toString(36).slice(2, 8)}`,
    symbol,
    side,
    time: now,
    interval,
    entryPrice: entry,
    signalStrength: strength,
    confidence: signal.confidence ?? strength,
    grade: signal.grade,
    longScore: signal.scores?.longScore ?? 0,
    shortScore: signal.scores?.shortScore ?? 0,
    riskScore: signal.scores?.riskScore ?? 0,
    pumpScore: signal.scores?.pumpScore ?? 0,
    tp1: safeNumber(plan?.takeProfit1),
    tp2: safeNumber(plan?.takeProfit2),
    tp3: safeNumber(plan?.takeProfit3),
    sl: safeNumber(plan?.stopLoss),
    status: "OPEN",
    source: "DETAIL",
    reasons: signal.reasons?.slice(0, 6) ?? [],
    warnings: signal.warnings?.slice(0, 6) ?? [],
    outcomes: {},
  };
}

export function upsertSignal(record: SignalRecord, options?: { dedupeMinutes?: number }) {
  const dedupeMs = (options?.dedupeMinutes ?? 15) * 60 * 1000;
  const list = getSignals();
  const exists = list.some((x) => x.symbol === record.symbol && x.side === record.side && Math.abs(x.time - record.time) <= dedupeMs);
  if (exists) return { saved: false, reason: "duplicated" as const, records: list };
  const next = [record, ...list].slice(0, MAX);
  saveSignals(next);
  return { saved: true, records: next };
}

export function autoRecordStrongSignal(args: {
  symbol: string;
  interval: string;
  signal: TradingSignal;
  plan?: PositionPlan | null;
}) {
  const strength = args.signal.scores?.signalStrength ?? args.signal.confidence ?? 0;
  const risk = args.signal.scores?.riskScore ?? 100;
  if (args.signal.side === "NEUTRAL" || strength < 75 || risk > 78 || !(args.signal.grade === "A+" || args.signal.grade === "A")) return { saved: false as const, reason: "not-qualified" as const };
  const record = makeSignalRecord(args);
  if (!record) return { saved: false as const, reason: "invalid" as const };
  return upsertSignal(record, { dedupeMinutes: 15 });
}


export function makeLiveTickerSignalRecord(args: {
  symbol: string;
  interval?: string;
  price: number;
  signal: TradingSignal;
  time?: number;
}): SignalRecord | null {
  const { symbol, signal } = args;
  const price = safeNumber(args.price);
  if (!price || (signal.side !== "LONG" && signal.side !== "SHORT")) return null;
  const now = args.time ?? Date.now();
  const side: StoredSignalSide = signal.side === "LONG" ? "BUY" : "SELL";
  const strength = signal.scores?.signalStrength ?? signal.confidence ?? 0;
  const risk = signal.scores?.riskScore ?? 0;
  const slPct = risk >= 70 ? 0.018 : 0.025;
  const tp1Pct = strength >= 82 ? 0.035 : 0.025;
  const tp2Pct = strength >= 82 ? 0.06 : 0.045;
  const tp3Pct = strength >= 82 ? 0.095 : 0.07;
  return {
    id: `${symbol}-${side}-LIVE-${Math.floor(now / 60000)}-${Math.random().toString(36).slice(2, 8)}`,
    symbol,
    side,
    time: now,
    interval: args.interval ?? "LIVE",
    entryPrice: price,
    signalStrength: strength,
    confidence: signal.confidence ?? strength,
    grade: signal.grade,
    longScore: signal.scores?.longScore ?? 0,
    shortScore: signal.scores?.shortScore ?? 0,
    riskScore: signal.scores?.riskScore ?? 0,
    pumpScore: signal.scores?.pumpScore ?? 0,
    tp1: side === "BUY" ? price * (1 + tp1Pct) : price * (1 - tp1Pct),
    tp2: side === "BUY" ? price * (1 + tp2Pct) : price * (1 - tp2Pct),
    tp3: side === "BUY" ? price * (1 + tp3Pct) : price * (1 - tp3Pct),
    sl: side === "BUY" ? price * (1 - slPct) : price * (1 + slPct),
    status: "OPEN",
    source: "DASHBOARD_LIVE",
    reasons: ["主表 LIVE 掃描符合條件", ...(signal.reasons?.slice(0, 5) ?? [])],
    warnings: signal.warnings?.slice(0, 6) ?? [],
    outcomes: {},
  };
}

export function autoRecordLiveTickerSignal(args: {
  symbol: string;
  interval?: string;
  price: number;
  signal: TradingSignal;
  time?: number;
}) {
  const strength = args.signal.scores?.signalStrength ?? args.signal.confidence ?? 0;
  const risk = args.signal.scores?.riskScore ?? 100;
  if (args.signal.side === "NEUTRAL" || strength < 75 || risk > 78 || !(args.signal.grade === "A+" || args.signal.grade === "A")) return { saved: false as const, reason: "not-qualified" as const };
  const record = makeLiveTickerSignalRecord(args);
  if (!record) return { saved: false as const, reason: "invalid" as const };
  return upsertSignal(record, { dedupeMinutes: 10 });
}

export function refreshSignalOutcomes(priceBySymbol: Record<string, number>) {
  const now = Date.now();
  const list = getSignals();
  let changed = false;
  const next = list.map((record) => {
    const price = priceBySymbol[record.symbol];
    if (!Number.isFinite(price)) return record;
    let updated = { ...record, outcomes: { ...record.outcomes } };
    for (const h of horizons) {
      const existing = updated.outcomes[h.key];
      if (existing?.checkedAt) continue;
      if (now - updated.time < h.ms) continue;
      const returnPct = calcSignalReturnPct(updated.side, updated.entryPrice, price);
      if (returnPct == null) continue;
      updated.outcomes[h.key] = {
        checkedAt: now,
        price,
        returnPct,
        hit: returnPct > 0,
      };
      changed = true;
    }
    const status = calcStatus(updated, price);
    if (status !== "OPEN" && status !== updated.status) {
      updated.status = status;
      changed = true;
    } else if (now - updated.time >= 24 * 60 * 60 * 1000 && updated.status === "OPEN") {
      updated.status = "EXPIRED";
      changed = true;
    }
    return updated;
  });
  if (changed) saveSignals(next);
  return next;
}

export function calcStats(records: SignalRecord[], horizon: keyof SignalRecord["outcomes"] = "h1"): SignalStats {
  const resolved = records
    .map((r) => r.outcomes[horizon]?.returnPct)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const wins = resolved.filter((v) => v > 0).length;
  const tp1 = records.filter((r) => r.status === "TP1" || r.status === "TP2" || r.status === "TP3").length;
  const sl = records.filter((r) => r.status === "SL").length;
  return {
    total: records.length,
    resolved: resolved.length,
    winRate: resolved.length ? (wins / resolved.length) * 100 : 0,
    avgReturn: resolved.length ? resolved.reduce((a, b) => a + b, 0) / resolved.length : 0,
    bestReturn: resolved.length ? Math.max(...resolved) : 0,
    worstReturn: resolved.length ? Math.min(...resolved) : 0,
    tp1Rate: records.length ? (tp1 / records.length) * 100 : 0,
    slRate: records.length ? (sl / records.length) * 100 : 0,
  };
}

export function formatSignalTime(ts: number, timezone?: string) {
  return formatSignalDateTime(ts, timezone);
}

export function getHorizonLabels() {
  return horizons;
}
