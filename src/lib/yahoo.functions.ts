import { createServerFn } from "@tanstack/react-start";

interface YahooQuote {
  symbol: string;
  shortName?: string;
  regularMarketPrice: number;
  regularMarketChange: number;
  regularMarketChangePercent: number;
  regularMarketDayHigh?: number;
  regularMarketDayLow?: number;
  regularMarketVolume?: number;
  regularMarketPreviousClose?: number;
  marketCap?: number;
  currency?: string;
  marketState?: string;
}

export const getStockQuote = createServerFn({ method: "GET" })
  .inputValidator((d: { symbol: string }) => d)
  .handler(async ({ data }) => {
    const r = await fetch(
      `https://query1.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(data.symbol)}`,
      { headers: { "User-Agent": "Mozilla/5.0" } },
    );
    if (!r.ok) throw new Error(`Yahoo ${r.status}`);
    const j = (await r.json()) as { quoteResponse: { result: YahooQuote[] } };
    const q = j.quoteResponse?.result?.[0];
    if (!q) throw new Error("No quote");
    return q;
  });

export const getStockChart = createServerFn({ method: "GET" })
  .inputValidator((d: { symbol: string; range?: string; interval?: string }) => d)
  .handler(async ({ data }) => {
    const range = data.range ?? "1mo";
    const interval = data.interval ?? "1d";
    const r = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(data.symbol)}?range=${range}&interval=${interval}`,
      { headers: { "User-Agent": "Mozilla/5.0" } },
    );
    if (!r.ok) throw new Error(`Yahoo ${r.status}`);
    const j = (await r.json()) as {
      chart: {
        result: Array<{
          timestamp: number[];
          indicators: { quote: Array<{ open: number[]; high: number[]; low: number[]; close: number[]; volume: number[] }> };
        }>;
      };
    };
    const res = j.chart?.result?.[0];
    if (!res) return [] as Array<{ t: number; o: number; h: number; l: number; c: number; v: number }>;
    const q = res.indicators.quote[0];
    return res.timestamp.map((t, i) => ({
      t: t * 1000,
      o: q.open[i], h: q.high[i], l: q.low[i], c: q.close[i], v: q.volume[i],
    })).filter((p) => p.c != null);
  });
