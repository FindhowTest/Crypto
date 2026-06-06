import type { Kline } from "./binance";
import type { TradingSignal } from "./signal";

export type TradeDirection = "LONG" | "SHORT" | "WAIT";

export interface PositionPlan {
  direction: TradeDirection;
  entry: number;
  stopLoss: number;
  takeProfit1: number;
  takeProfit2: number;
  takeProfit3: number;
  invalidation: string;
  holdTime: string;
  planTitle: string;
  action: string;
  exitRules: string[];
  riskReward: string;
  atrPct: number;
  positionNote: string;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function pctValue(price: number, pct: number): number {
  return price * (pct / 100);
}

function roundToMarket(price: number): number {
  if (!isFinite(price)) return 0;
  if (price >= 1000) return Number(price.toFixed(2));
  if (price >= 100) return Number(price.toFixed(3));
  if (price >= 1) return Number(price.toFixed(4));
  if (price >= 0.01) return Number(price.toFixed(5));
  return Number(price.toPrecision(5));
}

function atr(klines: Kline[], period = 14): number | undefined {
  if (klines.length < period + 1) return undefined;
  const tail = klines.slice(-(period + 1));
  const trs: number[] = [];
  for (let i = 1; i < tail.length; i++) {
    const k = tail[i];
    const prev = tail[i - 1];
    trs.push(Math.max(k.high - k.low, Math.abs(k.high - prev.close), Math.abs(k.low - prev.close)));
  }
  return trs.reduce((a, b) => a + b, 0) / trs.length;
}

function chooseHoldTime(signal: TradingSignal, atrPct: number): string {
  const risk = signal.scores?.riskScore ?? 50;
  const strength = Math.max(signal.scores?.longScore ?? 0, signal.scores?.shortScore ?? 0);
  if (atrPct >= 4 || risk >= 78) return "15 分鐘～4 小時，屬於快進快出單";
  if (strength >= 82 && risk <= 60) return "4～24 小時，可用移動停利觀察延伸";
  if (strength >= 70) return "1～8 小時，達 TP1 後要保護獲利";
  return "先觀望，訊號未達短線強單標準";
}

export function buildPositionPlan(args: {
  symbol: string;
  klines: Kline[];
  signal: TradingSignal;
}): PositionPlan {
  const { klines, signal } = args;
  const last = klines.at(-1);
  const entry = last?.close ?? 0;
  const atrValue = atr(klines) ?? pctValue(entry, 1.8);
  const atrPct = entry > 0 ? (atrValue / entry) * 100 : 0;
  const riskScore = signal.scores?.riskScore ?? 50;
  const longScore = signal.scores?.longScore ?? 50;
  const shortScore = signal.scores?.shortScore ?? 50;
  const strength = signal.scores?.signalStrength ?? signal.confidence ?? 0;
  const isActionableGrade = signal.grade === "A+" || signal.grade === "A";
  const direction: TradeDirection = signal.side === "LONG" && longScore >= 75 && strength >= 75 && isActionableGrade
    ? "LONG"
    : signal.side === "SHORT" && shortScore >= 75 && strength >= 75 && isActionableGrade
      ? "SHORT"
      : "WAIT";

  const baseStopPct = clamp(atrPct * 1.1 + riskScore * 0.015, 1.2, 6.5);
  const tp1Pct = clamp(baseStopPct * 1.15, 1.8, 8);
  const tp2Pct = clamp(baseStopPct * 2.0, 3.2, 16);
  const tp3Pct = clamp(baseStopPct * 3.2, 5, 30);

  if (direction === "LONG") {
    return {
      direction,
      entry: roundToMarket(entry),
      stopLoss: roundToMarket(entry - pctValue(entry, baseStopPct)),
      takeProfit1: roundToMarket(entry + pctValue(entry, tp1Pct)),
      takeProfit2: roundToMarket(entry + pctValue(entry, tp2Pct)),
      takeProfit3: roundToMarket(entry + pctValue(entry, tp3Pct)),
      invalidation: `跌破進場價下方約 ${baseStopPct.toFixed(1)}% 或 5m K 線跌回突破區下方，短線多單失效`,
      holdTime: chooseHoldTime(signal, atrPct),
      planTitle: "短線偏多計畫",
      action: riskScore >= 75 ? "可以觀察，但風險偏高，建議等回踩或降低倉位" : "可等待回踩不破或再次突破後分批進場",
      exitRules: [
        `TP1 約 +${tp1Pct.toFixed(1)}%：先出 30%，避免有賺變沒賺`,
        `TP2 約 +${tp2Pct.toFixed(1)}%：再出 30%，剩餘部位改移動停利`,
        `TP3 約 +${tp3Pct.toFixed(1)}%：只留小倉位賭延伸，不要整倉硬抱`,
        `最高價回落 ${Math.max(atrPct * 0.9, 2).toFixed(1)}% 或 OI 下滑且大額賣單增加，就主動停利`,
      ],
      riskReward: `約 1 : ${(tp2Pct / baseStopPct).toFixed(1)}，TP2 前不建議加碼`,
      atrPct,
      positionNote: "短線單重點是先保住 TP1，山寨幣拉升後很常快速回吐。",
    };
  }

  if (direction === "SHORT") {
    return {
      direction,
      entry: roundToMarket(entry),
      stopLoss: roundToMarket(entry + pctValue(entry, baseStopPct)),
      takeProfit1: roundToMarket(entry - pctValue(entry, tp1Pct)),
      takeProfit2: roundToMarket(entry - pctValue(entry, tp2Pct)),
      takeProfit3: roundToMarket(entry - pctValue(entry, tp3Pct)),
      invalidation: `站回進場價上方約 ${baseStopPct.toFixed(1)}% 或 5m K 線收回壓力區上方，短線空單失效`,
      holdTime: chooseHoldTime(signal, atrPct),
      planTitle: "短線偏空計畫",
      action: riskScore >= 75 ? "可以觀察空方，但風險偏高，避免追在急跌後最低點" : "可等待反彈壓力不過或跌破支撐後分批進場",
      exitRules: [
        `TP1 約 +${tp1Pct.toFixed(1)}%：先出 30%，防止急跌反彈`,
        `TP2 約 +${tp2Pct.toFixed(1)}%：再出 30%，剩餘部位改移動停利`,
        `TP3 約 +${tp3Pct.toFixed(1)}%：只留小倉位賭延伸，不要整倉硬抱`,
        `最低價反彈 ${Math.max(atrPct * 0.9, 2).toFixed(1)}% 或 OI 下滑且大額買單增加，就主動停利`,
      ],
      riskReward: `約 1 : ${(tp2Pct / baseStopPct).toFixed(1)}，TP2 前不建議加碼`,
      atrPct,
      positionNote: "短空最怕急跌後反抽，TP1 到了先收一部分比較穩。",
    };
  }

  return {
    direction: "WAIT",
    entry: roundToMarket(entry),
    stopLoss: 0,
    takeProfit1: 0,
    takeProfit2: 0,
    takeProfit3: 0,
    invalidation: "目前多空分數不足，不建議硬做；等 A/A+ 訊號、Signal Strength ≥ 75、且 Long/Short Score ≥ 75 再看。",
    holdTime: "觀望，等待更強訊號",
    planTitle: "暫不進場",
    action: "訊號沒有明顯優勢，容易來回洗。先放進觀察清單，不要急著開單。",
    exitRules: [
      "沒有明確方向時，不要因為怕錯過而進場",
      "等多週期、OI四象限、量能、突破/跌破方向一致再做",
      "若已持倉，至少把停損設在最近高低點外側",
    ],
    riskReward: "尚未形成有效交易計畫",
    atrPct,
    positionNote: "觀望也是策略，尤其垃圾幣無訊號時最容易被刷量騙進去。",
  };
}
