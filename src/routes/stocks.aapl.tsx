import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { createChart, CandlestickSeries, type UTCTimestamp } from "lightweight-charts";
import { getStockQuote, getStockChart } from "@/lib/yahoo.functions";
import { fmtNum, fmtPrice } from "@/lib/binance";

export const Route = createFileRoute("/stocks/aapl")({
  head: () => ({
    meta: [
      { title: "AAPL · Apple Inc. 即時行情" },
      { name: "description", content: "Apple (AAPL) 美股即時報價與 K 線圖,資料來源 Yahoo Finance。" },
    ],
  }),
  component: AAPLPage,
  errorComponent: ({ error }) => <div className="p-6 text-bear">{error.message}</div>,
});

function AAPLPage() {
  const router = useRouter();
  const quoteFn = useServerFn(getStockQuote);
  const chartFn = useServerFn(getStockChart);

  const quote = useQuery({
    queryKey: ["yahoo", "quote", "AAPL"],
    queryFn: () => quoteFn({ data: { symbol: "AAPL" } }),
    refetchInterval: 15000,
  });
  const chart = useQuery({
    queryKey: ["yahoo", "chart", "AAPL", "1mo", "1d"],
    queryFn: () => chartFn({ data: { symbol: "AAPL", range: "3mo", interval: "1d" } }),
  });

  return (
    <div className="min-h-screen">
      <header className="border-b border-border bg-card/40 backdrop-blur sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center gap-4">
          <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">← 返回</Link>
          <h1 className="text-base font-semibold tracking-tight">AAPL · Apple Inc.</h1>
          <span className="text-xs text-muted-foreground">Yahoo Finance · 每 15s</span>
          <button onClick={() => router.invalidate()} className="ml-auto text-xs px-2 py-1 rounded bg-secondary hover:bg-accent">重新整理</button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-4 grid gap-4">
        <section className="rounded-lg border border-border bg-card p-4">
          {quote.isLoading ? <div className="text-sm text-muted-foreground">載入中…</div> : quote.data && (
            <div className="flex flex-wrap items-baseline gap-4">
              <div className="text-3xl font-semibold tabular-nums">${fmtPrice(quote.data.regularMarketPrice)}</div>
              <div className={`text-sm tabular-nums ${quote.data.regularMarketChange >= 0 ? "text-bull" : "text-bear"}`}>
                {quote.data.regularMarketChange >= 0 ? "+" : ""}{quote.data.regularMarketChange.toFixed(2)} ({quote.data.regularMarketChangePercent.toFixed(2)}%)
              </div>
              <div className="text-xs text-muted-foreground ml-auto">{quote.data.marketState}</div>
            </div>
          )}
          {quote.data && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4 text-sm">
              <Stat label="日內最高" value={"$" + fmtPrice(quote.data.regularMarketDayHigh ?? 0)} />
              <Stat label="日內最低" value={"$" + fmtPrice(quote.data.regularMarketDayLow ?? 0)} />
              <Stat label="成交量" value={fmtNum(quote.data.regularMarketVolume ?? 0)} />
              <Stat label="市值" value={"$" + fmtNum(quote.data.marketCap ?? 0)} />
            </div>
          )}
        </section>

        <section className="rounded-lg border border-border bg-card p-3">
          <h2 className="text-sm font-medium mb-3">日 K (3 個月)</h2>
          {chart.data && <StockChart data={chart.data} />}
        </section>
      </main>
    </div>
  );
}

function StockChart({ data }: { data: Array<{ t: number; o: number; h: number; l: number; c: number; v: number }> }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const c = createChart(ref.current, {
      layout: { background: { color: "transparent" }, textColor: "#9aa3b2", fontSize: 11 },
      grid: { vertLines: { color: "rgba(255,255,255,0.04)" }, horzLines: { color: "rgba(255,255,255,0.04)" } },
      rightPriceScale: { borderColor: "rgba(255,255,255,0.08)" },
      timeScale: { borderColor: "rgba(255,255,255,0.08)", timeVisible: false },
      autoSize: true, height: 400,
    });
    const s = c.addSeries(CandlestickSeries, { upColor: "#22c55e", downColor: "#ef4444", borderVisible: false, wickUpColor: "#22c55e", wickDownColor: "#ef4444" });
    s.setData(data.map((d) => ({ time: (d.t / 1000) as UTCTimestamp, open: d.o, high: d.h, low: d.l, close: d.c })));
    return () => c.remove();
  }, [data]);
  return <div ref={ref} className="w-full h-[400px]" />;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="tabular-nums font-medium">{value}</div>
    </div>
  );
}
