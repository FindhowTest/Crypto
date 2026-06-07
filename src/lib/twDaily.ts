export type TwDailyRaw = Record<string, unknown>;

export type TwDailyK = {
  time: number;
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  tradeValue: number;
  transactions: number;
  change: number;
};

export type TwDailyAnalysis = {
  ma5?: number;
  ma20?: number;
  ma60?: number;
  volumeRatio: number;
  change20Pct: number;
  breakout20: boolean;
  breakout60: boolean;
  breakdown20: boolean;
  trend: "上升趨勢" | "下降趨勢" | "盤整";
  trendScore: number;
  volumeScore: number;
  breakoutScore: number;
  support: number;
  resistance: number;
  poc: number;
  vah: number;
  val: number;
  channelUpper: number;
  channelLower: number;
  channelMid: number;
  decision: "可研究" | "接近突破" | "觀察" | "觀望";
  reasons: string[];
};

export function twNumber(value: unknown): number {
  if (value == null) return 0;
  const raw = String(value).replace(/,/g, "").replace(/%/g, "").replace(/X/g, "").trim();
  if (!raw || raw === "--" || raw === "-" || raw.toLowerCase() === "nan") return 0;
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

function rocDateToIso(date: unknown): string | null {
  const raw = String(date ?? "").trim();
  const m = raw.match(/^(\d{2,3})\/(\d{1,2})\/(\d{1,2})$/);
  if (!m) return null;
  const y = Number(m[1]) + 1911;
  const mm = String(Number(m[2])).padStart(2, "0");
  const dd = String(Number(m[3])).padStart(2, "0");
  return `${y}-${mm}-${dd}`;
}

export function normalizeTwDailyRows(payload: unknown): TwDailyK[] {
  const obj = payload as any;
  const fields: string[] = Array.isArray(obj?.fields) ? obj.fields : [];
  const data: unknown[][] = Array.isArray(obj?.data) ? obj.data : [];
  const rows: TwDailyK[] = [];
  for (const item of data) {
    const record: Record<string, unknown> = {};
    fields.forEach((field, i) => (record[field] = item[i]));
    const iso = rocDateToIso(record["日期"] ?? item[0]);
    if (!iso) continue;
    const time = Math.floor(new Date(`${iso}T00:00:00+08:00`).getTime() / 1000);
    const open = twNumber(record["開盤價"] ?? item[3]);
    const high = twNumber(record["最高價"] ?? item[4]);
    const low = twNumber(record["最低價"] ?? item[5]);
    const close = twNumber(record["收盤價"] ?? item[6]);
    if (open <= 0 || high <= 0 || low <= 0 || close <= 0) continue;
    rows.push({
      time,
      date: iso,
      open,
      high,
      low,
      close,
      volume: twNumber(record["成交股數"] ?? item[1]),
      tradeValue: twNumber(record["成交金額"] ?? item[2]),
      change: twNumber(record["漲跌價差"] ?? item[7]),
      transactions: twNumber(record["成交筆數"] ?? item[8]),
    });
  }
  const unique = new Map<number, TwDailyK>();
  rows.forEach((row) => unique.set(row.time, row));
  return [...unique.values()].sort((a, b) => a.time - b.time);
}

export async function fetchTwDailyK(stockNo: string, months = 12): Promise<TwDailyK[]> {
  const res = await fetch(`/api/twse/stock-history?stockNo=${encodeURIComponent(stockNo)}&months=${months}`);
  if (!res.ok) throw new Error(`TWSE 日K載入失敗 ${res.status}`);
  const data = await res.json();
  if (Array.isArray(data)) {
    return data as TwDailyK[];
  }
  return normalizeTwDailyRows(data);
}

function avg(values: number[]): number {
  if (!values.length) return 0;
  return values.reduce((sum, x) => sum + x, 0) / values.length;
}

export function smaAt(rows: TwDailyK[], period: number, idx = rows.length - 1): number | undefined {
  if (idx + 1 < period) return undefined;
  return avg(rows.slice(idx + 1 - period, idx + 1).map((x) => x.close));
}

export function calcSmaSeries(rows: TwDailyK[], period: number) {
  return rows
    .map((row, idx) => {
      const value = smaAt(rows, period, idx);
      return value ? { time: row.time as any, value } : null;
    })
    .filter(Boolean) as { time: any; value: number }[];
}

export function calcVolumeProfile(rows: TwDailyK[], bins = 24) {
  const sample = rows.slice(-120);
  if (sample.length < 5) return { poc: 0, vah: 0, val: 0 };
  const low = Math.min(...sample.map((x) => x.low));
  const high = Math.max(...sample.map((x) => x.high));
  const step = (high - low) / bins || 1;
  const buckets = Array.from({ length: bins }, (_, i) => ({ price: low + step * (i + 0.5), volume: 0 }));
  for (const k of sample) {
    const typical = (k.high + k.low + k.close) / 3;
    const index = Math.max(0, Math.min(bins - 1, Math.floor((typical - low) / step)));
    buckets[index].volume += k.volume;
  }
  const total = buckets.reduce((sum, b) => sum + b.volume, 0);
  const sorted = [...buckets].sort((a, b) => b.volume - a.volume);
  const poc = sorted[0]?.price ?? 0;
  let acc = 0;
  const selected: number[] = [];
  for (const b of sorted) {
    selected.push(b.price);
    acc += b.volume;
    if (total > 0 && acc / total >= 0.7) break;
  }
  return { poc, vah: Math.max(...selected), val: Math.min(...selected) };
}

function linearRegressionChannel(rows: TwDailyK[]) {
  const sample = rows.slice(-60);
  if (sample.length < 10) {
    const latest = rows.at(-1)?.close ?? 0;
    return { upper: latest, mid: latest, lower: latest };
  }
  const n = sample.length;
  const xs = sample.map((_, i) => i);
  const ys = sample.map((x) => x.close);
  const meanX = avg(xs);
  const meanY = avg(ys);
  const slope = xs.reduce((sum, x, i) => sum + (x - meanX) * (ys[i] - meanY), 0) / xs.reduce((sum, x) => sum + (x - meanX) ** 2, 0);
  const intercept = meanY - slope * meanX;
  const residuals = xs.map((x, i) => ys[i] - (slope * x + intercept));
  const width = Math.max(...residuals.map(Math.abs));
  const mid = slope * (n - 1) + intercept;
  return { upper: mid + width, mid, lower: mid - width };
}

export function analyzeTwDaily(rows: TwDailyK[]): TwDailyAnalysis | null {
  if (rows.length < 20) return null;
  const latest = rows.at(-1)!;
  const prev20 = rows.slice(-21, -1);
  const prev60 = rows.slice(-61, -1);
  const ma5 = smaAt(rows, 5);
  const ma20 = smaAt(rows, 20);
  const ma60 = smaAt(rows, 60);
  const avgVol20 = avg(prev20.map((x) => x.volume));
  const volumeRatio = avgVol20 > 0 ? latest.volume / avgVol20 : 1;
  const close20Ago = rows.at(-21)?.close ?? latest.close;
  const change20Pct = close20Ago > 0 ? ((latest.close - close20Ago) / close20Ago) * 100 : 0;
  const high20 = Math.max(...prev20.map((x) => x.high));
  const high60 = prev60.length ? Math.max(...prev60.map((x) => x.high)) : high20;
  const low20 = Math.min(...prev20.map((x) => x.low));
  const breakout20 = latest.close > high20;
  const breakout60 = latest.close > high60;
  const breakdown20 = latest.close < low20;
  const volumeScore = Math.round(Math.max(0, Math.min(100, (volumeRatio - 1) * 35 + Math.max(latest.change, 0) * 2 + 45)));
  const trendBull = ma5 != null && ma20 != null && latest.close > ma5 && ma5 > ma20 && (!ma60 || ma20 >= ma60 * 0.98);
  const trendBear = ma5 != null && ma20 != null && latest.close < ma5 && ma5 < ma20;
  const trend: TwDailyAnalysis["trend"] = trendBull ? "上升趨勢" : trendBear ? "下降趨勢" : "盤整";
  const trendScore = trendBull ? 85 : trendBear ? 25 : 55;
  const structureScore = (breakout60 ? 100 : breakout20 ? 85 : latest.close / high20 > 0.97 ? 70 : breakdown20 ? 15 : 50);
  const breakoutScore = Math.round(Math.min(100, structureScore * 0.45 + volumeScore * 0.35 + Math.max(0, change20Pct) * 2));
  const profile = calcVolumeProfile(rows);
  const channel = linearRegressionChannel(rows);
  const support = Math.min(low20, profile.val || low20, channel.lower || low20);
  const resistance = Math.max(high20, profile.vah || high20, channel.upper || high20);
  const reasons: string[] = [];
  if (breakout60) reasons.push("收盤突破近60日高點");
  else if (breakout20) reasons.push("收盤突破近20日高點");
  if (volumeRatio >= 2) reasons.push(`成交量放大 ${volumeRatio.toFixed(1)}x`);
  if (trendBull) reasons.push("MA5 > MA20，短線偏多");
  if (latest.close > profile.poc && profile.poc > 0) reasons.push("站上交易密集區 POC");
  if (latest.close >= resistance * 0.985) reasons.push("接近上方壓力/突破區");
  if (latest.close <= support * 1.02) reasons.push("接近下方支撐，追空需小心");
  if (!reasons.length) reasons.push("日K結構尚未集中，先觀察");
  let decision: TwDailyAnalysis["decision"] = "觀望";
  if (breakoutScore >= 82 && volumeScore >= 65 && trend !== "下降趨勢") decision = "可研究";
  else if (breakoutScore >= 70 || (volumeScore >= 75 && trend === "上升趨勢")) decision = "接近突破";
  else if (breakoutScore >= 55 || volumeScore >= 60) decision = "觀察";
  return {
    ma5,
    ma20,
    ma60,
    volumeRatio,
    change20Pct,
    breakout20,
    breakout60,
    breakdown20,
    trend,
    trendScore,
    volumeScore,
    breakoutScore,
    support,
    resistance,
    poc: profile.poc,
    vah: profile.vah,
    val: profile.val,
    channelUpper: channel.upper,
    channelLower: channel.lower,
    channelMid: channel.mid,
    decision,
    reasons,
  };
}

export function fmtTwPrice(value?: number) {
  if (value == null || !Number.isFinite(value)) return "-";
  if (Math.abs(value) >= 1000) return value.toFixed(0);
  if (Math.abs(value) >= 100) return value.toFixed(1);
  return value.toFixed(2);
}
