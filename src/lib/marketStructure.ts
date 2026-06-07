import type { Kline } from "./binance";

export interface PriceZone {
  type: "SUPPORT" | "RESISTANCE" | "POC" | "VAH" | "VAL";
  price: number;
  strength: number;
  touches?: number;
  label: string;
}

export interface TrendChannel {
  direction: "UP" | "DOWN" | "RANGE";
  upperStart?: number;
  upperEnd?: number;
  lowerStart?: number;
  lowerEnd?: number;
  slopePct?: number;
  quality: number;
  label: string;
}

export interface VolumeProfileResult {
  poc: number;
  vah: number;
  val: number;
  bins: Array<{ low: number; high: number; mid: number; volume: number; ratio: number }>;
  densityScore: number;
}

export interface MarketStructureResult {
  currentPrice: number;
  profile: VolumeProfileResult;
  zones: PriceZone[];
  supports: PriceZone[];
  resistances: PriceZone[];
  channel: TrendChannel;
  nearSupport?: PriceZone;
  nearResistance?: PriceZone;
  breakoutScore: number;
  breakdownScore: number;
  location: "ABOVE_VALUE" | "IN_VALUE" | "BELOW_VALUE";
  summary: string;
  warnings: string[];
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function avg(nums: number[]): number {
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
}

function std(nums: number[]): number {
  if (nums.length < 2) return 0;
  const m = avg(nums);
  return Math.sqrt(avg(nums.map((x) => (x - m) ** 2)));
}

function linReg(points: Array<{ x: number; y: number }>): { a: number; b: number; r2: number } | null {
  if (points.length < 2) return null;
  const n = points.length;
  const sx = points.reduce((s, p) => s + p.x, 0);
  const sy = points.reduce((s, p) => s + p.y, 0);
  const sxx = points.reduce((s, p) => s + p.x * p.x, 0);
  const sxy = points.reduce((s, p) => s + p.x * p.y, 0);
  const denom = n * sxx - sx * sx;
  if (Math.abs(denom) < 1e-9) return null;
  const b = (n * sxy - sx * sy) / denom;
  const a = (sy - b * sx) / n;
  const yMean = sy / n;
  const ssTot = points.reduce((s, p) => s + (p.y - yMean) ** 2, 0);
  const ssRes = points.reduce((s, p) => s + (p.y - (a + b * p.x)) ** 2, 0);
  const r2 = ssTot === 0 ? 0 : 1 - ssRes / ssTot;
  return { a, b, r2: clamp(r2, 0, 1) };
}

function findPivots(ks: Kline[], side: "HIGH" | "LOW", left = 3, right = 3) {
  const out: Array<{ idx: number; price: number; time: number }> = [];
  for (let i = left; i < ks.length - right; i++) {
    const p = side === "HIGH" ? ks[i].high : ks[i].low;
    let ok = true;
    for (let j = i - left; j <= i + right; j++) {
      if (j === i) continue;
      const other = side === "HIGH" ? ks[j].high : ks[j].low;
      if (side === "HIGH" ? other >= p : other <= p) { ok = false; break; }
    }
    if (ok) out.push({ idx: i, price: p, time: ks[i].openTime });
  }
  return out;
}

export function calculateVolumeProfile(klines: Kline[], binCount = 28): VolumeProfileResult {
  const ks = klines.filter((k) => isFinite(k.close) && isFinite(k.volume));
  const high = Math.max(...ks.map((k) => k.high));
  const low = Math.min(...ks.map((k) => k.low));
  const width = (high - low) / Math.max(1, binCount);
  if (!isFinite(width) || width <= 0) {
    const p = ks.at(-1)?.close ?? 0;
    return { poc: p, vah: p, val: p, bins: [], densityScore: 0 };
  }
  const bins = Array.from({ length: binCount }, (_, i) => ({
    low: low + i * width,
    high: low + (i + 1) * width,
    mid: low + (i + 0.5) * width,
    volume: 0,
    ratio: 0,
  }));

  for (const k of ks) {
    const typical = (k.high + k.low + k.close) / 3;
    const idx = clamp(Math.floor((typical - low) / width), 0, binCount - 1);
    bins[idx].volume += k.volume;
  }

  const total = bins.reduce((s, b) => s + b.volume, 0) || 1;
  const maxVol = Math.max(...bins.map((b) => b.volume), 1);
  for (const b of bins) b.ratio = b.volume / maxVol;

  const pocBin = bins.reduce((best, b) => (b.volume > best.volume ? b : best), bins[0]);
  const sorted = [...bins].sort((a, b) => b.volume - a.volume);
  let cum = 0;
  const selected = new Set<number>();
  for (const b of sorted) {
    const idx = bins.indexOf(b);
    selected.add(idx);
    cum += b.volume;
    if (cum / total >= 0.7) break;
  }
  const selectedBins = [...selected].map((i) => bins[i]).sort((a, b) => a.low - b.low);
  const val = selectedBins[0]?.low ?? pocBin.low;
  const vah = selectedBins.at(-1)?.high ?? pocBin.high;
  const densityScore = clamp((pocBin.volume / total) * 100 * 3, 0, 100);
  return { poc: pocBin.mid, vah, val, bins, densityScore };
}

function clusterZones(levels: Array<{ price: number; weight: number }>, tolerancePct: number, type: "SUPPORT" | "RESISTANCE"): PriceZone[] {
  const sorted = [...levels].sort((a, b) => a.price - b.price);
  const clusters: Array<{ prices: number[]; weight: number }> = [];
  for (const lv of sorted) {
    const c = clusters.find((x) => Math.abs(lv.price - avg(x.prices)) / lv.price * 100 <= tolerancePct);
    if (c) { c.prices.push(lv.price); c.weight += lv.weight; }
    else clusters.push({ prices: [lv.price], weight: lv.weight });
  }
  return clusters
    .map((c) => {
      const price = avg(c.prices);
      const touches = c.prices.length;
      const strength = clamp(touches * 18 + c.weight * 6, 0, 100);
      return { type, price, strength, touches, label: `${type === "SUPPORT" ? "強支撐" : "強阻力"} ${touches} 次` } as PriceZone;
    })
    .filter((z) => z.touches != null && z.touches >= 2)
    .sort((a, b) => b.strength - a.strength)
    .slice(0, 5);
}

export function analyzeMarketStructure(klines: Kline[], lookback = 180): MarketStructureResult {
  const ks = klines.filter((k) => isFinite(k.close)).slice(-lookback);
  const last = ks.at(-1);
  const currentPrice = last?.close ?? 0;
  const profile = calculateVolumeProfile(ks, 28);
  const atrProxy = avg(ks.slice(-30).map((k) => k.high - k.low)) || currentPrice * 0.01;
  const tolerancePct = clamp((atrProxy / Math.max(currentPrice, 1e-9)) * 100 * 1.1, 0.25, 2.2);

  const highs = findPivots(ks, "HIGH", 3, 3);
  const lows = findPivots(ks, "LOW", 3, 3);
  const supports = clusterZones(lows.map((p) => ({ price: p.price, weight: 1 })), tolerancePct, "SUPPORT");
  const resistances = clusterZones(highs.map((p) => ({ price: p.price, weight: 1 })), tolerancePct, "RESISTANCE");

  const highReg = linReg(highs.slice(-8).map((p) => ({ x: p.idx, y: p.price })));
  const lowReg = linReg(lows.slice(-8).map((p) => ({ x: p.idx, y: p.price })));
  const startX = 0;
  const endX = Math.max(0, ks.length - 1);
  const priceBase = currentPrice || 1;
  const slopePct = lowReg ? (lowReg.b * Math.max(1, ks.length) / priceBase) * 100 : 0;
  const quality = Math.round(clamp(((highReg?.r2 ?? 0) + (lowReg?.r2 ?? 0)) * 50, 0, 100));
  let direction: TrendChannel["direction"] = "RANGE";
  if (slopePct > 1.2) direction = "UP";
  else if (slopePct < -1.2) direction = "DOWN";
  const channel: TrendChannel = {
    direction,
    upperStart: highReg ? highReg.a + highReg.b * startX : undefined,
    upperEnd: highReg ? highReg.a + highReg.b * endX : undefined,
    lowerStart: lowReg ? lowReg.a + lowReg.b * startX : undefined,
    lowerEnd: lowReg ? lowReg.a + lowReg.b * endX : undefined,
    slopePct,
    quality,
    label: direction === "UP" ? "上升通道" : direction === "DOWN" ? "下降通道" : "震盪通道",
  };

  const zoneTolerance = Math.max(atrProxy * 1.2, currentPrice * 0.006);
  const nearSupport = supports.filter((z) => currentPrice >= z.price && currentPrice - z.price <= zoneTolerance).sort((a, b) => currentPrice - a.price - (currentPrice - b.price))[0];
  const nearResistance = resistances.filter((z) => currentPrice <= z.price && z.price - currentPrice <= zoneTolerance).sort((a, b) => a.price - currentPrice - (b.price - currentPrice))[0];

  const high20 = Math.max(...ks.slice(-21, -1).map((k) => k.high));
  const low20 = Math.min(...ks.slice(-21, -1).map((k) => k.low));
  const high50 = Math.max(...ks.slice(-51, -1).map((k) => k.high));
  const low50 = Math.min(...ks.slice(-51, -1).map((k) => k.low));
  const volRatio = last ? last.volume / Math.max(avg(ks.slice(-31, -1).map((k) => k.volume)), 1e-9) : 1;
  const breakoutScore = Math.round(clamp(
    (currentPrice > high50 ? 42 : currentPrice > high20 ? 28 : currentPrice > profile.vah ? 16 : 0) +
      (volRatio >= 2 ? 24 : volRatio >= 1.4 ? 12 : 0) +
      (channel.direction === "UP" ? 12 : 0) -
      (nearResistance ? 18 : 0),
    0, 100,
  ));
  const breakdownScore = Math.round(clamp(
    (currentPrice < low50 ? 42 : currentPrice < low20 ? 28 : currentPrice < profile.val ? 16 : 0) +
      (volRatio >= 2 ? 24 : volRatio >= 1.4 ? 12 : 0) +
      (channel.direction === "DOWN" ? 12 : 0) -
      (nearSupport ? 18 : 0),
    0, 100,
  ));

  const zones: PriceZone[] = [
    { type: "POC", price: profile.poc, strength: 95, label: "POC 最大交易密集價" },
    { type: "VAH", price: profile.vah, strength: 78, label: "VAH 密集區上緣" },
    { type: "VAL", price: profile.val, strength: 78, label: "VAL 密集區下緣" },
    ...supports,
    ...resistances,
  ].sort((a, b) => b.strength - a.strength);

  const location: MarketStructureResult["location"] = currentPrice > profile.vah ? "ABOVE_VALUE" : currentPrice < profile.val ? "BELOW_VALUE" : "IN_VALUE";
  const warnings: string[] = [];
  if (nearResistance) warnings.push(`價格接近強阻力 ${nearResistance.price.toPrecision(6)}，追多品質下降。`);
  if (nearSupport) warnings.push(`價格接近強支撐 ${nearSupport.price.toPrecision(6)}，追空品質下降。`);
  if (location === "IN_VALUE") warnings.push("價格仍在交易密集區內，容易震盪洗盤。 ");
  const summary = location === "ABOVE_VALUE"
    ? "價格站上交易密集區上緣，若量能延續偏多。"
    : location === "BELOW_VALUE"
      ? "價格跌破交易密集區下緣，若量能延續偏空。"
      : "價格位於交易密集區內，需等待突破或跌破。";

  return { currentPrice, profile, zones, supports, resistances, channel, nearSupport, nearResistance, breakoutScore, breakdownScore, location, summary, warnings };
}
