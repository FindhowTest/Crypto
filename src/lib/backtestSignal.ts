import type { Kline } from "./binance";

export type BacktestSide = "BUY" | "SELL";
export type BacktestGrade = "A" | "B" | "C";
export type BacktestOutcome = "TP1" | "TP2" | "TP3" | "SL" | "OPEN";

export interface BacktestSignalPoint {
  id: string;
  side: BacktestSide;
  grade: BacktestGrade;
  signalTime: number;
  entryTime: number;
  entryPrice: number;
  signalStrength: number;
  longScore: number;
  shortScore: number;
  riskScore: number;
  volumeRatio: number;
  rsi: number;
  priceChangePct: number;
  sl: number;
  tp1: number;
  tp2: number;
  tp3: number;
  outcome: BacktestOutcome;
  maxReturnPct: number;
  barsHeld: number;
  reason: string;
}

export interface BacktestSummary {
  total: number;
  buy: number;
  sell: number;
  winRate: number;
  avgReturn: number;
  tp1Rate: number;
  slRate: number;
  lastSignal?: BacktestSignalPoint;
}

function avg(values: number[]) {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function pct(a: number, b: number) {
  return b ? ((a - b) / b) * 100 : 0;
}

function ema(values: number[], period: number): number[] {
  if (!values.length) return [];
  const k = 2 / (period + 1);
  const out: number[] = [];
  let prev = values[0];
  for (let i = 0; i < values.length; i++) {
    prev = i === 0 ? values[i] : values[i] * k + prev * (1 - k);
    out.push(prev);
  }
  return out;
}

function rsiAt(closes: number[], period = 14) {
  if (closes.length <= period) return 50;
  let gains = 0;
  let losses = 0;
  for (let i = closes.length - period; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  if (losses === 0) return 100;
  const rs = gains / losses;
  return 100 - 100 / (1 + rs);
}

function atrPct(ks: Kline[], period = 14) {
  if (ks.length < period + 1) return 1.2;
  const tail = ks.slice(-(period + 1));
  const trs: number[] = [];
  for (let i = 1; i < tail.length; i++) {
    const cur = tail[i];
    const prev = tail[i - 1];
    trs.push(Math.max(cur.high - cur.low, Math.abs(cur.high - prev.close), Math.abs(cur.low - prev.close)));
  }
  const last = tail.at(-1)?.close ?? 0;
  return last ? clamp((avg(trs) / last) * 100, 0.4, 8) : 1.2;
}

function outcomeFor(side: BacktestSide, entry: number, sl: number, tp1: number, tp2: number, tp3: number, future: Kline[]) {
  let maxReturnPct = 0;
  let outcome: BacktestOutcome = "OPEN";
  let barsHeld = 0;

  for (let i = 0; i < future.length; i++) {
    const k = future[i];
    barsHeld = i + 1;
    const favorablePrice = side === "BUY" ? k.high : k.low;
    const adversePrice = side === "BUY" ? k.low : k.high;
    const favorableReturn = side === "BUY" ? pct(favorablePrice, entry) : pct(entry, favorablePrice);
    maxReturnPct = Math.max(maxReturnPct, favorableReturn);

    const hitSl = side === "BUY" ? adversePrice <= sl : adversePrice >= sl;
    const hitTp3 = side === "BUY" ? favorablePrice >= tp3 : favorablePrice <= tp3;
    const hitTp2 = side === "BUY" ? favorablePrice >= tp2 : favorablePrice <= tp2;
    const hitTp1 = side === "BUY" ? favorablePrice >= tp1 : favorablePrice <= tp1;

    // 保守處理：同一根同時打到 TP 和 SL 時，先算 SL，避免回測過度樂觀。
    if (hitSl) { outcome = "SL"; break; }
    if (hitTp3) { outcome = "TP3"; break; }
    if (hitTp2) { outcome = "TP2"; break; }
    if (hitTp1) { outcome = "TP1"; break; }
  }

  return { outcome, maxReturnPct, barsHeld };
}

export function generateHistoricalSignals(klines: Kline[], interval: string): BacktestSignalPoint[] {
  const ks = klines.filter((k) => Number.isFinite(k.close) && Number.isFinite(k.volume));
  if (ks.length < 80) return [];

  const signals: BacktestSignalPoint[] = [];
  let lastSignalIndex = -999;
  let lastSide: BacktestSide | null = null;
  const minGapBars = interval === "1m" ? 12 : interval === "5m" ? 8 : interval === "15m" ? 6 : 4;

  for (let i = 60; i < ks.length - 2; i++) {
    const history = ks.slice(0, i + 1);
    const current = ks[i];
    const next = ks[i + 1];
    const closes = history.map((k) => k.close);
    const volumes = history.map((k) => k.volume);
    const e20 = ema(closes, 20).at(-1) ?? current.close;
    const e50 = ema(closes, 50).at(-1) ?? current.close;
    const rsi = rsiAt(closes, 14);
    const avgVol = avg(volumes.slice(-21, -1));
    const volumeRatio = avgVol ? current.volume / avgVol : 1;
    const prev20 = history[Math.max(0, history.length - 21)];
    const priceChangePct = pct(current.close, prev20.close);
    const range = history.slice(-21, -1);
    const prevHigh = Math.max(...range.map((k) => k.high));
    const prevLow = Math.min(...range.map((k) => k.low));
    const breakout = current.close > prevHigh;
    const breakdown = current.close < prevLow;
    const candleBodyPct = Math.abs(pct(current.close, current.open));

    let raw = 0;
    let riskScore = 18;
    const reasons: string[] = [];

    if (e20 > e50) { raw += 18; reasons.push("EMA20>EMA50"); }
    else { raw -= 18; reasons.push("EMA20<EMA50"); }

    if (breakout) { raw += 24; reasons.push("突破近20K高點"); }
    if (breakdown) { raw -= 24; reasons.push("跌破近20K低點"); }

    if (priceChangePct > 1) raw += 10;
    if (priceChangePct < -1) raw -= 10;

    if (volumeRatio >= 2.5) { raw += current.close >= current.open ? 16 : -16; riskScore += 8; reasons.push(`量能${volumeRatio.toFixed(1)}x`); }
    else if (volumeRatio >= 1.3) { raw += current.close >= current.open ? 10 : -10; reasons.push(`量能${volumeRatio.toFixed(1)}x`); }
    else if (volumeRatio < 0.7) { riskScore += 25; }

    if (rsi >= 52 && rsi <= 68) raw += 8;
    else if (rsi > 74) { raw -= 10; riskScore += 20; }
    else if (rsi <= 45 && rsi >= 32) raw -= 8;
    else if (rsi < 28) { raw += 6; riskScore += 18; }

    if (candleBodyPct > 4) riskScore += 10;

    let signalStrength = Math.round(clamp(Math.abs(raw) * 1.05 + Math.min(volumeRatio, 4) * 10 - riskScore * 0.28, 0, 100));
    if (volumeRatio < 0.7) signalStrength = Math.min(signalStrength, 45);
    if (!breakout && !breakdown && Math.abs(priceChangePct) < 0.7) signalStrength = Math.min(signalStrength, 58);

    const side: BacktestSide | null = signalStrength >= 68 && raw >= 34 ? "BUY" : signalStrength >= 68 && raw <= -34 ? "SELL" : null;
    if (!side) continue;
    if (i - lastSignalIndex < minGapBars && side === lastSide) continue;

    const unit = atrPct(history, 14);
    const entry = next.open;
    const grade: BacktestGrade = signalStrength >= 82 && riskScore <= 65 ? "A" : signalStrength >= 74 ? "B" : "C";
    const slPct = clamp(unit * 1.25, 0.8, 6);
    const tp1Pct = clamp(unit * 1.1, 0.7, 5);
    const tp2Pct = clamp(unit * 2.0, 1.4, 10);
    const tp3Pct = clamp(unit * 3.2, 2.2, 18);
    const sl = side === "BUY" ? entry * (1 - slPct / 100) : entry * (1 + slPct / 100);
    const tp1 = side === "BUY" ? entry * (1 + tp1Pct / 100) : entry * (1 - tp1Pct / 100);
    const tp2 = side === "BUY" ? entry * (1 + tp2Pct / 100) : entry * (1 - tp2Pct / 100);
    const tp3 = side === "BUY" ? entry * (1 + tp3Pct / 100) : entry * (1 - tp3Pct / 100);
    const future = ks.slice(i + 1, Math.min(ks.length, i + 25));
    const result = outcomeFor(side, entry, sl, tp1, tp2, tp3, future);

    signals.push({
      id: `${interval}-${current.openTime}-${side}`,
      side,
      grade,
      signalTime: current.openTime,
      entryTime: next.openTime,
      entryPrice: entry,
      signalStrength,
      longScore: Math.round(clamp(50 + raw, 0, 100)),
      shortScore: Math.round(clamp(50 - raw, 0, 100)),
      riskScore: Math.round(clamp(riskScore, 0, 100)),
      volumeRatio,
      rsi,
      priceChangePct,
      sl,
      tp1,
      tp2,
      tp3,
      outcome: result.outcome,
      maxReturnPct: result.maxReturnPct,
      barsHeld: result.barsHeld,
      reason: reasons.join(" / "),
    });
    lastSignalIndex = i;
    lastSide = side;
  }

  return signals;
}

export function summarizeHistoricalSignals(signals: BacktestSignalPoint[]): BacktestSummary {
  const total = signals.length;
  const wins = signals.filter((s) => s.outcome === "TP1" || s.outcome === "TP2" || s.outcome === "TP3").length;
  const sl = signals.filter((s) => s.outcome === "SL").length;
  const avgReturn = total ? avg(signals.map((s) => s.maxReturnPct)) : 0;
  return {
    total,
    buy: signals.filter((s) => s.side === "BUY").length,
    sell: signals.filter((s) => s.side === "SELL").length,
    winRate: total ? (wins / total) * 100 : 0,
    avgReturn,
    tp1Rate: total ? (wins / total) * 100 : 0,
    slRate: total ? (sl / total) * 100 : 0,
    lastSignal: signals.at(-1),
  };
}
