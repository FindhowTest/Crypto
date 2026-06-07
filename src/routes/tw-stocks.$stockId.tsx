import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { createChart, CandlestickSeries, HistogramSeries, LineSeries, type IChartApi, type ISeriesApi, type UTCTimestamp } from "lightweight-charts";
import { analyzeMarketStructure, type MarketStructureResult } from "@/lib/marketStructure";
import type { Kline } from "@/lib/binance";
import { fmtPrice } from "@/lib/binance";
import { calcSma, calcTwDailySummary, fetchTwStockHistory, fetchTwStocks, type TwDailyCandle, type TwStockRow, twFmtMoney } from "@/lib/twStocks";

export const Route = createFileRoute("/tw-stocks/$stockId")({
  validateSearch: (search: Record<string, unknown>) => ({
    market: typeof search.market === "string" && search.market.includes("上櫃") ? "上櫃" : "上市",
  }),
  head: ({ params }) => ({
    meta: [
      { title: `${params.stockId} 台股日K | Hunter AI` },
      { name: "description", content: "台股日K、MA、交易密集區、支撐阻力與通道結構。" },
    ],
  }),
  component: TwStockDetailPage,
});

function toKline(c: TwDailyCandle): Kline {
  return {
    openTime: c.time * 1000,
    open: c.open,
    high: c.high,
    low: c.low,
    close: c.close,
    volume: c.volume,
    closeTime: c.time * 1000,
  };
}

function TwStockDetailPage() {
  const { stockId } = Route.useParams();
  const { market } = Route.useSearch();
  const [candles, setCandles] = useState<TwDailyCandle[]>([]);
  const [stock, setStock] = useState<TwStockRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        setLoading(true);
        setErr(null);
        const [history, rows] = await Promise.all([
          fetchTwStockHistory(stockId, market as "上市" | "上櫃", 18),
          fetchTwStocks().catch(() => []),
        ]);
        if (!alive) return;
        setCandles(history);
        setStock(rows.find((x) => x.code === stockId) ?? null);
      } catch (e) {
        if (!alive) return;
        setErr(e instanceof Error ? e.message : String(e));
      } finally {
        if (alive) setLoading(false);
      }
    };
    load();
    return () => { alive = false; };
  }, [stockId, market]);

  const structure = useMemo<MarketStructureResult | null>(() => {
    if (candles.length < 40) return null;
    return analyzeMarketStructure(candles.map(toKline), Math.min(180, candles.length));
  }, [candles]);

  const summary = useMemo(() => calcTwDailySummary(candles), [candles]);

  return (
    <div className="min-h-screen">
      <header className="safe-header border-b border-border bg-card/40 backdrop-blur sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center gap-4 min-h-[56px]">
          <Link to="/tw-stocks" className="text-sm text-muted-foreground hover:text-foreground">← 台股</Link>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">{stockId} {stock?.name ?? "台股日K"}</h1>
            <div className="text-xs text-muted-foreground">{stock?.market ?? market} · TWSE / TPEx 日K · 台股專用：MA / 交易密集區 / 支撐阻力 / 通道</div>
          </div>
          <nav className="ml-auto flex items-center gap-3 text-sm text-muted-foreground">
            <Link to="/" className="hover:text-foreground">Crypto</Link>
            <Link to="/tw-stocks" className="hover:text-foreground">台股</Link>
          </nav>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-4">
        {err && <div className="mb-3 rounded-md border border-bear/40 bg-bear/5 px-3 py-2 text-sm text-bear">日K載入失敗：{err}</div>}
        <section className="grid md:grid-cols-4 gap-3 mb-4">
          <MetricCard title="收盤價" value={summary.last ? fmtPrice(summary.last.close) : "—"} detail={summary.last?.date ?? "等待資料"} tone="text-primary" />
          <MetricCard title="日漲跌" value={`${summary.changePct >= 0 ? "+" : ""}${summary.changePct.toFixed(2)}%`} detail={`成交 ${summary.last ? twFmtMoney(summary.last.tradeValue) : "—"}`} tone={summary.changePct >= 0 ? "text-bull" : "text-bear"} />
          <MetricCard title="量能倍率" value={`${summary.volumeRatio.toFixed(2)}x`} detail="相對近20日均量" tone={summary.volumeRatio >= 1.5 ? "text-bull" : "text-muted-foreground"} />
          <MetricCard title="結構" value={structure ? structure.channel.label : "—"} detail={structure ? structure.summary : "資料不足時不顯示"} tone="text-muted-foreground" />
        </section>

        {loading ? (
          <div className="rounded-lg border border-border bg-card p-8 text-center text-muted-foreground">載入日K資料中…</div>
        ) : candles.length === 0 ? (
          <div className="rounded-lg border border-border bg-card p-8 text-center text-muted-foreground">沒有取得日K資料。若是上櫃股票，可能是 TPEx 歷史資料來源格式異動。</div>
        ) : (
          <>
            <section className="rounded-lg border border-border bg-card p-3 mb-4">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-sm font-medium">📈 日K / MA / 交易密集區</h2>
                <span className="text-xs text-muted-foreground">{candles.length} 筆</span>
              </div>
              <TwDailyChart candles={candles} structure={structure} />
            </section>
            {structure && <TwStructurePanel structure={structure} />}
          </>
        )}
      </main>
    </div>
  );
}

function TwDailyChart({ candles, structure }: { candles: TwDailyCandle[]; structure: MarketStructureResult | null }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const chart: IChartApi = createChart(ref.current, {
      layout: { background: { color: "transparent" }, textColor: "#9aa3b2", fontSize: 10 },
      grid: { vertLines: { color: "rgba(255,255,255,0.04)" }, horzLines: { color: "rgba(255,255,255,0.04)" } },
      rightPriceScale: { borderColor: "rgba(255,255,255,0.08)" },
      timeScale: { borderColor: "rgba(255,255,255,0.08)", timeVisible: true, secondsVisible: false },
      autoSize: true,
      height: 430,
    });
    const candleSeries: ISeriesApi<"Candlestick"> = chart.addSeries(CandlestickSeries, {
      upColor: "#ef4444",
      downColor: "#22c55e",
      borderVisible: false,
      wickUpColor: "#ef4444",
      wickDownColor: "#22c55e",
    });
    const volSeries: ISeriesApi<"Histogram"> = chart.addSeries(HistogramSeries, { priceFormat: { type: "volume" }, priceScaleId: "" });
    const ma5 = chart.addSeries(LineSeries, { color: "#60a5fa", lineWidth: 1, title: "MA5" });
    const ma20 = chart.addSeries(LineSeries, { color: "#f59e0b", lineWidth: 1, title: "MA20" });
    const ma60 = chart.addSeries(LineSeries, { color: "#a78bfa", lineWidth: 1, title: "MA60" });

    candleSeries.setData(candles.map((c) => ({ time: c.time as UTCTimestamp, open: c.open, high: c.high, low: c.low, close: c.close })));
    volSeries.setData(candles.map((c) => ({ time: c.time as UTCTimestamp, value: c.volume, color: c.close >= c.open ? "rgba(239,68,68,0.35)" : "rgba(34,197,94,0.35)" })));
    ma5.setData(calcSma(candles, 5).map((x) => ({ time: x.time as UTCTimestamp, value: x.value })));
    ma20.setData(calcSma(candles, 20).map((x) => ({ time: x.time as UTCTimestamp, value: x.value })));
    ma60.setData(calcSma(candles, 60).map((x) => ({ time: x.time as UTCTimestamp, value: x.value })));

    if (structure) {
      candleSeries.createPriceLine({ price: structure.profile.poc, color: "#eab308", lineWidth: 2, lineStyle: 2, axisLabelVisible: true, title: "POC" });
      candleSeries.createPriceLine({ price: structure.profile.vah, color: "#38bdf8", lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: "VAH" });
      candleSeries.createPriceLine({ price: structure.profile.val, color: "#38bdf8", lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: "VAL" });
      for (const z of structure.supports.slice(0, 2)) candleSeries.createPriceLine({ price: z.price, color: "#22c55e", lineWidth: 1, lineStyle: 1, axisLabelVisible: true, title: "支撐" });
      for (const z of structure.resistances.slice(0, 2)) candleSeries.createPriceLine({ price: z.price, color: "#ef4444", lineWidth: 1, lineStyle: 1, axisLabelVisible: true, title: "阻力" });
    }

    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [candles, structure]);

  return <div ref={ref} className="w-full h-[430px]" />;
}

function TwStructurePanel({ structure }: { structure: MarketStructureResult }) {
  const location = structure.location === "ABOVE_VALUE" ? "站上密集區" : structure.location === "BELOW_VALUE" ? "跌破密集區" : "密集區內";
  return (
    <section className="rounded-lg border border-border bg-card p-3 mb-4">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <h2 className="text-sm font-medium">📊 台股結構分析</h2>
          <p className="text-xs text-muted-foreground mt-1">{structure.summary}</p>
        </div>
        <div className="text-xs font-semibold text-primary">{location}</div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-6 gap-2 text-xs">
        <SignalMetric label="POC" value={fmtPrice(structure.profile.poc)} />
        <SignalMetric label="VAH" value={fmtPrice(structure.profile.vah)} />
        <SignalMetric label="VAL" value={fmtPrice(structure.profile.val)} />
        <SignalMetric label="通道" value={`${structure.channel.label} ${structure.channel.quality}%`} />
        <SignalMetric label="突破分" value={`${structure.breakoutScore}`} />
        <SignalMetric label="跌破分" value={`${structure.breakdownScore}`} />
        <SignalMetric label="近支撐" value={structure.nearSupport ? fmtPrice(structure.nearSupport.price) : "—"} />
        <SignalMetric label="近阻力" value={structure.nearResistance ? fmtPrice(structure.nearResistance.price) : "—"} />
        <SignalMetric label="最強支撐" value={structure.supports[0] ? `${fmtPrice(structure.supports[0].price)} / ${Math.round(structure.supports[0].strength)}` : "—"} />
        <SignalMetric label="最強阻力" value={structure.resistances[0] ? `${fmtPrice(structure.resistances[0].price)} / ${Math.round(structure.resistances[0].strength)}` : "—"} />
      </div>
      {structure.warnings.length > 0 && <div className="mt-3 rounded-md border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-[11px] text-muted-foreground">{structure.warnings.slice(0, 4).map((w) => <div key={w}>⚠ {w}</div>)}</div>}
    </section>
  );
}

function MetricCard({ title, value, detail, tone }: { title: string; value: string; detail: string; tone: string }) {
  return <div className="rounded-lg border border-border bg-card/75 p-3"><div className="text-xs text-muted-foreground">{title}</div><div className={`mt-1 text-lg font-semibold ${tone}`}>{value}</div><div className="mt-1 text-xs text-muted-foreground line-clamp-2">{detail}</div></div>;
}

function SignalMetric({ label, value }: { label: string; value: string }) {
  return <div className="rounded-md border border-border bg-background/50 p-2"><div className="text-[11px] text-muted-foreground">{label}</div><div className="mt-1 font-medium tabular-nums">{value}</div></div>;
}
