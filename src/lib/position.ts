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

export type EntryDecisionLevel = "OPEN_NOW" | "WAIT_PULLBACK" | "NO_TRADE";

export interface EntryDecision {
  level: EntryDecisionLevel;
  title: string;
  directionText: string;
  action: string;
  entryQuality: number;
  riskRewardRatio: number;
  positionSize: string;
  reasons: string[];
  warnings: string[];
  missedMovePct: number;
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

function calcRiskReward(plan: PositionPlan): number {
  if (plan.direction === "WAIT" || !plan.entry || !plan.stopLoss || !plan.takeProfit2) return 0;
  const risk = Math.abs(plan.entry - plan.stopLoss);
  const reward = Math.abs(plan.takeProfit2 - plan.entry);
  if (!risk || !Number.isFinite(risk) || !Number.isFinite(reward)) return 0;
  return reward / risk;
}

function missedMove(direction: TradeDirection, entry: number, currentPrice: number): number {
  if (!entry || !currentPrice || direction === "WAIT") return 0;
  if (direction === "LONG") return Math.max(0, ((currentPrice - entry) / entry) * 100);
  if (direction === "SHORT") return Math.max(0, ((entry - currentPrice) / entry) * 100);
  return 0;
}

export function buildEntryDecision(args: {
  signal: TradingSignal;
  plan: PositionPlan;
  currentPrice?: number;
}): EntryDecision {
  const { signal, plan } = args;
  const currentPrice = args.currentPrice ?? plan.entry;
  const strength = signal.scores?.signalStrength ?? signal.confidence ?? 0;
  const risk = signal.scores?.riskScore ?? 100;
  const rr = calcRiskReward(plan);
  const volumeRatio = signal.metrics.volumeRatio ?? 1;
  const multiAgree = signal.metrics.multiAgree ?? 0;
  const rsi = signal.metrics.rsi;
  const oiPhase = signal.metrics.oiPhase;
  const missedPct = missedMove(plan.direction, plan.entry, currentPrice);
  const reasons: string[] = [];
  const warnings: string[] = [];

  if (plan.direction === "WAIT" || signal.side === "NEUTRAL") {
    return {
      level: "NO_TRADE",
      title: "🔴 不開單",
      directionText: "觀望",
      action: "目前沒有有效交易計畫，先不要為了怕錯過而進場。",
      entryQuality: 0,
      riskRewardRatio: rr,
      positionSize: "0%",
      reasons: ["訊號尚未形成明確方向"],
      warnings: ["等待 A / A+ 級訊號與明確 SL/TP 後再考慮"],
      missedMovePct: missedPct,
    };
  }

  let quality = 50;
  quality += strength >= 90 ? 18 : strength >= 82 ? 12 : strength >= 74 ? 4 : -18;
  quality += signal.grade === "A+" ? 14 : signal.grade === "A" ? 8 : signal.grade === "B" ? -8 : -18;
  quality += risk <= 50 ? 14 : risk <= 65 ? 6 : risk <= 78 ? -6 : -18;
  quality += volumeRatio >= 2 ? 14 : volumeRatio >= 1.2 ? 8 : volumeRatio < 0.8 ? -18 : 0;
  quality += multiAgree >= 0.75 ? 12 : multiAgree >= 0.5 ? 4 : -14;
  quality += rr >= 3 ? 16 : rr >= 2.5 ? 10 : rr >= 1.8 ? 2 : -18;

  if (plan.direction === "LONG") {
    if (oiPhase === "新多增倉" || oiPhase === "空單回補") quality += 8;
    if (oiPhase === "新空增倉" || oiPhase === "多單止損/去槓桿") quality -= 12;
    if (rsi != null && rsi > 74) {
      quality -= 16;
      warnings.push("RSI 過熱，做多容易追在短線高點");
    }
  }

  if (plan.direction === "SHORT") {
    if (oiPhase === "新空增倉" || oiPhase === "多單止損/去槓桿") quality += 8;
    if (oiPhase === "新多增倉" || oiPhase === "空單回補") quality -= 12;
    if (rsi != null && rsi < 28) {
      quality -= 16;
      warnings.push("RSI 過低，追空容易遇到急反彈");
    }
  }

  const allowedMiss = Math.max(1.2, Math.min(4.0, plan.atrPct * 0.8));
  if (missedPct > allowedMiss * 1.6) {
    quality -= 28;
    warnings.push(`已離原訊號點 ${missedPct.toFixed(2)}%，大幅超過追價上限`);
  } else if (missedPct > allowedMiss) {
    quality -= 16;
    warnings.push(`已離原訊號點 ${missedPct.toFixed(2)}%，建議等回踩/反彈再進`);
  }

  if (strength >= 90) reasons.push("Signal Strength 達高強度區");
  if (signal.grade === "A+" || signal.grade === "A") reasons.push(`${signal.grade} 級訊號，優先級高於 B/C`);
  if (rr >= 2.5) reasons.push(`風報比約 ${rr.toFixed(1)}R，達可交易門檻`);
  if (volumeRatio >= 1.2) reasons.push(`量能 ${volumeRatio.toFixed(2)}x，有成交量支撐`);
  if (multiAgree >= 0.5) reasons.push(`多週期共振約 ${Math.round(multiAgree * 100)}%`);
  if (oiPhase && oiPhase !== "OI中性") reasons.push(`OI 四象限：${oiPhase}`);

  if (volumeRatio < 0.8) warnings.push("量能偏低，容易是假突破/假跌破");
  if (rr < 1.8) warnings.push("風報比不足，賺賠不划算");
  if (risk > 78) warnings.push("Risk Score 過高，不適合硬追");
  if (multiAgree < 0.5) warnings.push("多週期方向不一致，容易被洗");

  quality = Math.round(clamp(quality, 0, 100));

  const directionText = plan.direction === "LONG" ? "做多 BUY" : "做空 SELL";
  let level: EntryDecisionLevel = "NO_TRADE";
  let title = "🔴 不開單";
  let action = "訊號品質或風報比不足，先觀望，不要硬做。";
  let positionSize = "0%";

  if (strength >= 90 && quality >= 80 && rr >= 2.5 && risk <= 65) {
    level = "OPEN_NOW";
    title = "🟢 可開單";
    action = "可小倉～正常倉分批進場；進場後嚴格照 SL / TP 執行。";
    positionSize = risk <= 50 && quality >= 88 ? "正常倉 3%～5%" : "小倉 1%～3%";
  } else if (strength >= 80 && rr >= 1.8 && quality >= 55) {
    level = "WAIT_PULLBACK";
    title = "🟡 等回踩/反彈";
    action = plan.direction === "LONG" ? "方向偏多，但不要追高；等回踩不破或再次突破再進。" : "方向偏空，但不要追空；等反彈壓力不過或再次跌破再進。";
    positionSize = "等待，不急著開";
  }

  return {
    level,
    title,
    directionText,
    action,
    entryQuality: quality,
    riskRewardRatio: Number(rr.toFixed(2)),
    positionSize,
    reasons: reasons.slice(0, 6),
    warnings: warnings.slice(0, 6),
    missedMovePct: Number(missedPct.toFixed(2)),
  };
}

export function buildEntryDecisionFromRecord(args: {
  side: "BUY" | "SELL";
  entryPrice: number;
  currentPrice: number;
  signalStrength: number;
  grade: string;
  riskScore: number;
  tp2?: number;
  sl?: number;
}): EntryDecision {
  const { side, entryPrice, currentPrice } = args;
  const direction: TradeDirection = side === "BUY" ? "LONG" : "SHORT";
  const rr = args.tp2 && args.sl ? Math.abs(args.tp2 - entryPrice) / Math.abs(entryPrice - args.sl || 1) : 0;
  const moved = missedMove(direction, entryPrice, currentPrice);
  let quality = 50;
  quality += args.signalStrength >= 90 ? 18 : args.signalStrength >= 82 ? 10 : args.signalStrength >= 74 ? 2 : -18;
  quality += args.grade === "A+" ? 14 : args.grade === "A" ? 8 : args.grade === "B" ? -8 : -18;
  quality += args.riskScore <= 50 ? 12 : args.riskScore <= 65 ? 5 : args.riskScore <= 78 ? -8 : -20;
  quality += rr >= 2.5 ? 14 : rr >= 1.8 ? 4 : -16;
  if (moved > 4) quality -= 32;
  else if (moved > 2) quality -= 18;
  quality = Math.round(clamp(quality, 0, 100));
  const warnings: string[] = [];
  if (moved > 2) warnings.push(`已離訊號點 ${moved.toFixed(2)}%，不建議追價`);
  if (rr < 1.8) warnings.push("風報比不足，等待下一次更好的入場點");
  if (args.riskScore > 78) warnings.push("Risk Score 偏高，降低倉位或不做");
  let level: EntryDecisionLevel = "NO_TRADE";
  let title = "🔴 不開單";
  let action = "目前不適合追價，等待下一次訊號。";
  let positionSize = "0%";
  if (args.signalStrength >= 90 && quality >= 80 && rr >= 2.5 && args.riskScore <= 65) {
    level = "OPEN_NOW";
    title = "🟢 可開單";
    action = "訊號與進場品質都達標，可小倉～正常倉分批進場。";
    positionSize = quality >= 88 ? "正常倉 3%～5%" : "小倉 1%～3%";
  } else if (args.signalStrength >= 80 && quality >= 55 && rr >= 1.8) {
    level = "WAIT_PULLBACK";
    title = "🟡 等回踩/反彈";
    action = side === "BUY" ? "方向偏多，但等待回踩不破再進。" : "方向偏空，但等待反彈壓力不過再進。";
    positionSize = "等待，不急著開";
  }
  return {
    level,
    title,
    directionText: side === "BUY" ? "做多 BUY" : "做空 SELL",
    action,
    entryQuality: quality,
    riskRewardRatio: Number(rr.toFixed(2)),
    positionSize,
    reasons: [`Signal Strength ${Math.round(args.signalStrength)}%`, `Grade ${args.grade}`, `風報比約 ${rr.toFixed(1)}R`],
    warnings,
    missedMovePct: Number(moved.toFixed(2)),
  };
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
  const signalStrength = signal.scores?.signalStrength ?? signal.confidence ?? 0;
  const isActionableGrade = signal.grade === "A+" || signal.grade === "A";
  const direction: TradeDirection =
    signal.side === "LONG" && longScore >= 75 && signalStrength >= 80 && isActionableGrade
      ? "LONG"
      : signal.side === "SHORT" && shortScore >= 75 && signalStrength >= 80 && isActionableGrade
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
    invalidation: "目前多空分數、訊號強度或等級不足，不建議硬做；等 A / A+ 且 Signal Strength > 80 再看。",
    holdTime: "觀望，等待更強訊號",
    planTitle: "暫不進場",
    action: "訊號沒有明顯優勢，容易來回洗。先放進觀察清單，不要急著開單。",
    exitRules: [
      "沒有明確方向時，不要因為怕錯過而進場",
      "等大額買賣單、OI、Funding、K 線方向一致再做",
      "若已持倉，至少把停損設在最近高低點外側",
    ],
    riskReward: "尚未形成有效交易計畫",
    atrPct,
    positionNote: "觀望也是策略，尤其垃圾幣無訊號時最容易被刷量騙進去。",
  };
}
