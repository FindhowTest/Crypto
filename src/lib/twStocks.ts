export type TwStockRaw = Record<string, unknown>;

export type TwStockRow = {
  code: string;
  name: string;
  market: "上市" | "上櫃";
  close: number;
  open: number;
  high: number;
  low: number;
  change: number;
  changePercent: number;
  volume: number;
  tradeValue: number;
  transactions: number;
  pe?: number;
  dividendYield?: number;
  pb?: number;
};

export type TwSector =
  | "AI伺服器"
  | "半導體"
  | "PCB"
  | "散熱"
  | "重電"
  | "機器人"
  | "光通訊"
  | "金融"
  | "航運"
  | "鋼鐵"
  | "生技"
  | "其他";

export type TwInstitutionRow = {
  code: string;
  name: string;
  foreignBuySell: number;
  investmentTrustBuySell: number;
  dealerBuySell: number;
  totalBuySell: number;
};

export type TwStockSignal = {
  stock: TwStockRow;
  sector: TwSector;
  stockScore: number;
  breakoutScore: number;
  volumeScore: number;
  institutionScore: number;
  relativeStrengthScore: number;
  structureScore: number;
  marginScore: number;
  lifecycleStage: "NEW" | "BUILDING" | "NEAR_BREAKOUT" | "CONFIRMED" | "FADING" | "WATCH";
  decision: "可研究" | "接近突破" | "值得觀察" | "觀望";
  reasons: string[];
  institution?: TwInstitutionRow;
};

export type TwSectorFlow = {
  sector: TwSector;
  count: number;
  avgChange: number;
  totalTradeValue: number;
  volumePower: number;
  score: number;
  leaders: TwStockRow[];
};

const TWSE_DAY_ALL = "/api/twse/stocks";
const TPEX_DAY_ALL = "/api/tpex/stocks";
const TWSE_INSTITUTION = "/api/twse/institutions";

export function toNumber(value: unknown): number {
  if (value == null) return 0;
  const raw = String(value).replace(/,/g, "").replace(/%/g, "").trim();
  if (!raw || raw === "--" || raw === "-" || raw.toLowerCase() === "nan") return 0;
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

function pick(obj: TwStockRaw, keys: string[]): unknown {
  for (const k of keys) {
    if (Object.prototype.hasOwnProperty.call(obj, k)) return obj[k];
  }
  return undefined;
}

function normalizeTwse(row: TwStockRaw): TwStockRow | null {
  const code = String(pick(row, ["Code", "證券代號", "股票代號", "有價證券代號"]) ?? "").trim();
  const name = String(pick(row, ["Name", "證券名稱", "股票名稱", "有價證券名稱"]) ?? "").trim();
  if (!/^\d{4}$/.test(code) || !name) return null;
  const close = toNumber(pick(row, ["ClosingPrice", "收盤價", "Close"]));
  if (close <= 0) return null;
  const change = toNumber(pick(row, ["Change", "漲跌價差", "漲跌"]));
  const open = toNumber(pick(row, ["OpeningPrice", "開盤價", "Open"])) || close;
  const high = toNumber(pick(row, ["HighestPrice", "最高價", "High"])) || close;
  const low = toNumber(pick(row, ["LowestPrice", "最低價", "Low"])) || close;
  const prev = close - change;
  const changePercent = prev > 0 ? (change / prev) * 100 : toNumber(pick(row, ["漲跌幅", "ChangePercent"]));
  return {
    code,
    name,
    market: "上市",
    close,
    open,
    high,
    low,
    change,
    changePercent,
    volume: toNumber(pick(row, ["TradeVolume", "成交股數", "成交量"])),
    tradeValue: toNumber(pick(row, ["TradeValue", "成交金額"])),
    transactions: toNumber(pick(row, ["Transaction", "成交筆數"])),
    pe: toNumber(pick(row, ["PEratio", "本益比"])),
    dividendYield: toNumber(pick(row, ["DividendYield", "殖利率(%)", "殖利率"])),
    pb: toNumber(pick(row, ["PBratio", "股價淨值比"])),
  };
}

function normalizeTpex(row: TwStockRaw): TwStockRow | null {
  const code = String(pick(row, ["SecuritiesCompanyCode", "Code", "證券代號", "股票代號"]) ?? "").trim();
  const name = String(pick(row, ["CompanyName", "Name", "證券名稱", "股票名稱"]) ?? "").trim();
  if (!/^\d{4}$/.test(code) || !name) return null;
  const close = toNumber(pick(row, ["Close", "ClosingPrice", "收盤", "收盤價"]));
  if (close <= 0) return null;
  const change = toNumber(pick(row, ["Change", "漲跌", "漲跌價差"]));
  const open = toNumber(pick(row, ["Open", "OpeningPrice", "開盤", "開盤價"])) || close;
  const high = toNumber(pick(row, ["High", "HighestPrice", "最高", "最高價"])) || close;
  const low = toNumber(pick(row, ["Low", "LowestPrice", "最低", "最低價"])) || close;
  const pct = toNumber(pick(row, ["ChangePercent", "漲跌幅"]));
  const prev = close - change;
  return {
    code,
    name,
    market: "上櫃",
    close,
    open,
    high,
    low,
    change,
    changePercent: pct || (prev > 0 ? (change / prev) * 100 : 0),
    volume: toNumber(pick(row, ["Volume", "TradeVolume", "成交股數", "成交量"])),
    tradeValue: toNumber(pick(row, ["Value", "TradeValue", "成交金額"])),
    transactions: toNumber(pick(row, ["Transaction", "成交筆數"])),
    pe: toNumber(pick(row, ["PE", "PEratio", "本益比"])),
    dividendYield: toNumber(pick(row, ["DividendYield", "殖利率"])),
    pb: toNumber(pick(row, ["PB", "PBratio", "股價淨值比"])),
  };
}

export async function fetchTwStocks(): Promise<TwStockRow[]> {
  const results = await Promise.allSettled([
    fetch(TWSE_DAY_ALL).then((r) => r.json()),
    fetch(TPEX_DAY_ALL).then((r) => r.json()),
  ]);

  const rows: TwStockRow[] = [];
  const twse = results[0].status === "fulfilled" && Array.isArray(results[0].value) ? results[0].value : [];
  for (const row of twse) {
    const n = normalizeTwse(row as TwStockRaw);
    if (n) rows.push(n);
  }
  const tpex = results[1].status === "fulfilled" && Array.isArray(results[1].value) ? results[1].value : [];
  for (const row of tpex) {
    const n = normalizeTpex(row as TwStockRaw);
    if (n) rows.push(n);
  }

  const unique = new Map<string, TwStockRow>();
  for (const row of rows) unique.set(`${row.market}-${row.code}`, row);
  return [...unique.values()].filter((x) => x.tradeValue > 0).sort((a, b) => b.tradeValue - a.tradeValue);
}

function normalizeInstitution(row: TwStockRaw): TwInstitutionRow | null {
  const code = String(pick(row, ["證券代號", "Code", "股票代號"]) ?? "").trim();
  const name = String(pick(row, ["證券名稱", "Name", "股票名稱"]) ?? "").trim();
  if (!/^\d{4}$/.test(code)) return null;
  const foreignBuySell =
    toNumber(pick(row, ["外陸資買賣超股數(不含外資自營商)", "外資買賣超股數", "外資及陸資買賣超股數", "ForeignInvestorBuySell"]));
  const investmentTrustBuySell = toNumber(pick(row, ["投信買賣超股數", "InvestmentTrustBuySell"]));
  const dealerBuySell = toNumber(pick(row, ["自營商買賣超股數", "DealerBuySell"]));
  return { code, name, foreignBuySell, investmentTrustBuySell, dealerBuySell, totalBuySell: foreignBuySell + investmentTrustBuySell + dealerBuySell };
}

export async function fetchTwInstitutions(): Promise<Map<string, TwInstitutionRow>> {
  try {
    const data = await fetch(TWSE_INSTITUTION).then((r) => r.json());
    const map = new Map<string, TwInstitutionRow>();
    if (Array.isArray(data)) {
      for (const row of data) {
        const n = normalizeInstitution(row as TwStockRaw);
        if (n) map.set(n.code, n);
      }
    }
    return map;
  } catch {
    return new Map();
  }
}

const SECTOR_MAP: Record<TwSector, string[]> = {
  AI伺服器: ["緯穎", "廣達", "緯創", "英業達", "技嘉", "華碩", "鴻海", "世芯", "創意", "信驊", "勤誠", "川湖"],
  半導體: ["台積電", "聯發科", "聯電", "日月光", "力積電", "矽力", "祥碩", "世芯", "創意", "瑞昱", "聯詠", "旺宏", "南亞科"],
  PCB: ["欣興", "景碩", "南電", "臻鼎", "台燿", "金像電", "健鼎", "華通", "燿華", "台光電"],
  散熱: ["雙鴻", "奇鋐", "建準", "泰碩", "健策", "力致", "尼得科"],
  重電: ["華城", "士電", "中興電", "亞力", "大同", "東元", "樂事綠能"],
  機器人: ["所羅門", "羅昇", "上銀", "直得", "廣明", "盟立", "東元", "佳能"],
  光通訊: ["上詮", "波若威", "華星光", "聯亞", "光聖", "前鼎", "眾達", "全新"],
  金融: ["金", "銀行", "證", "保", "富邦", "國泰", "中信", "玉山", "兆豐", "第一"],
  航運: ["長榮", "陽明", "萬海", "慧洋", "裕民", "台航", "四維航"],
  鋼鐵: ["中鋼", "中鴻", "燁輝", "春雨", "新光鋼", "豐興", "大成鋼"],
  生技: ["藥", "生技", "醫", "疫苗", "保瑞", "藥華", "中裕", "智擎"],
  其他: [],
};

export function detectTwSector(stock: TwStockRow): TwSector {
  for (const [sector, keywords] of Object.entries(SECTOR_MAP) as [TwSector, string[]][]) {
    if (sector === "其他") continue;
    if (keywords.some((kw) => stock.name.includes(kw))) return sector;
  }
  return "其他";
}

function scoreFromRange(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
}

export function calcTwSectorFlows(stocks: TwStockRow[]): TwSectorFlow[] {
  const groups = new Map<TwSector, TwStockRow[]>();
  for (const s of stocks) {
    const sector = detectTwSector(s);
    if (!groups.has(sector)) groups.set(sector, []);
    groups.get(sector)!.push(s);
  }
  const flows: TwSectorFlow[] = [];
  for (const [sector, list] of groups) {
    if (sector === "其他" || list.length < 2) continue;
    const totalTradeValue = list.reduce((sum, x) => sum + x.tradeValue, 0);
    const avgChange = list.reduce((sum, x) => sum + x.changePercent, 0) / list.length;
    const volumePower = Math.log10(Math.max(totalTradeValue, 1));
    const score = Math.round(Math.max(0, avgChange * 10 + volumePower * 5 + Math.min(list.length * 2, 20)));
    flows.push({
      sector,
      count: list.length,
      avgChange,
      totalTradeValue,
      volumePower,
      score,
      leaders: [...list].sort((a, b) => b.changePercent - a.changePercent || b.tradeValue - a.tradeValue).slice(0, 4),
    });
  }
  return flows.sort((a, b) => b.score - a.score || b.totalTradeValue - a.totalTradeValue);
}

export function calcTwStockSignals(stocks: TwStockRow[], institutions = new Map<string, TwInstitutionRow>()): TwStockSignal[] {
  const marketAvg = stocks.length ? stocks.reduce((sum, x) => sum + x.changePercent, 0) / stocks.length : 0;
  const sortedValue = [...stocks].sort((a, b) => b.tradeValue - a.tradeValue);
  const valueRank = new Map<string, number>();
  sortedValue.forEach((s, i) => valueRank.set(`${s.market}-${s.code}`, i + 1));

  return stocks.map((stock) => {
    const sector = detectTwSector(stock);
    const inst = institutions.get(stock.code);
    const relative = stock.changePercent - marketAvg;
    const rank = valueRank.get(`${stock.market}-${stock.code}`) ?? stocks.length;
    const liquidityScore = scoreFromRange(stocks.length - rank, 0, stocks.length) * 0.55 + scoreFromRange(Math.log10(Math.max(stock.tradeValue, 1)), 6, 10) * 0.45;
    const volumeScore = Math.round(Math.max(0, Math.min(100, liquidityScore + Math.max(stock.changePercent, 0) * 4)));
    const relativeStrengthScore = Math.round(scoreFromRange(relative, -3, 6));
    const nearHigh = stock.high > 0 ? stock.close / stock.high : 0;
    const intradayRange = stock.high > stock.low ? (stock.close - stock.low) / (stock.high - stock.low) : 0.5;
    const structureScore = Math.round(Math.max(0, Math.min(100, nearHigh * 55 + intradayRange * 45)));
    const breakoutScore = Math.round(volumeScore * 0.35 + relativeStrengthScore * 0.35 + structureScore * 0.3);
    let institutionScore = 45;
    if (inst) {
      const totalMillions = inst.totalBuySell * stock.close / 1_000_000;
      institutionScore = Math.round(scoreFromRange(totalMillions, -100, 800));
      if (inst.foreignBuySell > 0 && inst.investmentTrustBuySell > 0) institutionScore += 10;
      if (inst.totalBuySell < 0) institutionScore -= 10;
      institutionScore = Math.max(0, Math.min(100, institutionScore));
    }
    const marginScore = 50; // 預留：融資融券資料接入後替換。
    const stockScore = Math.round(volumeScore * 0.3 + institutionScore * 0.25 + relativeStrengthScore * 0.2 + structureScore * 0.15 + marginScore * 0.1);
    const reasons: string[] = [];
    if (volumeScore >= 70) reasons.push("成交量/成交金額明顯放大");
    if (relativeStrengthScore >= 70) reasons.push("相對大盤強勢");
    if (structureScore >= 75) reasons.push("收盤靠近區間高點");
    if (institutionScore >= 70) reasons.push("法人買超偏強");
    if (stock.changePercent > 5) reasons.push("漲幅強勢，注意追價風險");
    if (stock.close < stock.open && stock.changePercent > 0) reasons.push("高檔震盪，需等確認");
    if (reasons.length === 0) reasons.push("條件尚未明顯集中");

    let lifecycleStage: TwStockSignal["lifecycleStage"] = "WATCH";
    if (stockScore >= 88 || breakoutScore >= 90) lifecycleStage = "CONFIRMED";
    else if (stockScore >= 78 || breakoutScore >= 80) lifecycleStage = "NEAR_BREAKOUT";
    else if (stockScore >= 68 || breakoutScore >= 70) lifecycleStage = "BUILDING";
    else if (stockScore >= 58) lifecycleStage = "NEW";
    else if (stock.changePercent < -3) lifecycleStage = "FADING";

    let decision: TwStockSignal["decision"] = "觀望";
    if (stockScore >= 78 && breakoutScore >= 70) decision = "可研究";
    else if (stockScore >= 68 || breakoutScore >= 75) decision = "接近突破";
    else if (stockScore >= 58) decision = "值得觀察";

    return { stock, sector, stockScore, breakoutScore, volumeScore, institutionScore, relativeStrengthScore, structureScore, marginScore, lifecycleStage, decision, reasons, institution: inst };
  }).sort((a, b) => b.stockScore - a.stockScore || b.breakoutScore - a.breakoutScore || b.stock.tradeValue - a.stock.tradeValue);
}

export function twStageLabel(stage: TwStockSignal["lifecycleStage"]) {
  switch (stage) {
    case "NEW": return { icon: "🆕", label: "剛出現", tone: "text-sky-500" };
    case "BUILDING": return { icon: "📈", label: "增強中", tone: "text-bull" };
    case "NEAR_BREAKOUT": return { icon: "🚀", label: "接近突破", tone: "text-primary" };
    case "CONFIRMED": return { icon: "🔥", label: "已確認", tone: "text-bull" };
    case "FADING": return { icon: "⚠", label: "轉弱", tone: "text-bear" };
    default: return { icon: "👀", label: "觀察中", tone: "text-muted-foreground" };
  }
}

export function twFmtMoney(value: number) {
  if (!Number.isFinite(value)) return "-";
  if (Math.abs(value) >= 100_000_000) return `${(value / 100_000_000).toFixed(1)}億`;
  if (Math.abs(value) >= 10_000) return `${(value / 10_000).toFixed(0)}萬`;
  return value.toFixed(0);
}

export type TwDailyCandle = {
  date: string;
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  tradeValue: number;
  transactions: number;
  change: number;
};

export async function fetchTwStockHistory(stockNo: string, market: "上市" | "上櫃" = "上市", months = 18): Promise<TwDailyCandle[]> {
  const qs = new URLSearchParams({ stockNo, market, months: String(months) });
  const res = await fetch(`/api/twse/stock-history?${qs.toString()}`);
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`日K資料載入失敗 ${res.status}: ${text.slice(0, 160)}`);
  }
  const json = await res.json();
  const candles = Array.isArray(json?.candles) ? json.candles : [];
  return candles
    .map((x: any) => ({
      date: String(x.date),
      time: Number(x.time),
      open: Number(x.open),
      high: Number(x.high),
      low: Number(x.low),
      close: Number(x.close),
      volume: Number(x.volume),
      tradeValue: Number(x.tradeValue),
      transactions: Number(x.transactions),
      change: Number(x.change),
    }))
    .filter((x: TwDailyCandle) => x.time > 0 && x.close > 0)
    .sort((a: TwDailyCandle, b: TwDailyCandle) => a.time - b.time);
}

export function calcSma(candles: TwDailyCandle[], period: number) {
  const out: Array<{ time: number; value: number }> = [];
  for (let i = period - 1; i < candles.length; i += 1) {
    const slice = candles.slice(i - period + 1, i + 1);
    const value = slice.reduce((s, x) => s + x.close, 0) / period;
    out.push({ time: candles[i].time, value });
  }
  return out;
}

export function calcTwDailySummary(candles: TwDailyCandle[]) {
  const last = candles.at(-1);
  const prev = candles.at(-2);
  const avgVol20 = candles.slice(-21, -1).reduce((s, x) => s + x.volume, 0) / Math.max(1, Math.min(20, candles.length - 1));
  const high20 = Math.max(...candles.slice(-21, -1).map((x) => x.high), 0);
  const low20 = Math.min(...candles.slice(-21, -1).map((x) => x.low).filter((x) => x > 0));
  const changePct = last && prev ? ((last.close - prev.close) / prev.close) * 100 : 0;
  const volumeRatio = last && avgVol20 > 0 ? last.volume / avgVol20 : 1;
  const breakout = last && high20 > 0 ? last.close > high20 : false;
  const breakdown = last && low20 > 0 ? last.close < low20 : false;
  return { last, prev, changePct, volumeRatio, high20, low20, breakout, breakdown };
}
