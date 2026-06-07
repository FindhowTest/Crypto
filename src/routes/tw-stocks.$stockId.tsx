import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { createChart, CandlestickSeries, HistogramSeries, LineSeries, type IChartApi, type ISeriesApi, type UTCTimestamp } from "lightweight-charts";
import { analyzeTwDaily, calcSmaSeries, fetchTwDailyK, fmtTwPrice, type TwDailyAnalysis, type TwDailyK } from "@/lib/twDaily";
import { fetchTwStocks, type TwStockRow, twFmtMoney } from "@/lib/twStocks";

export const Route = createFileRoute("/tw-stocks/$stockId")({
  head: ({ params }) => ({
    meta: [
      { title: `${params.stockId} · 台股日K` },
      { name: "description", content: `${params.stockId} 台股日K、均線、成交量、支撐壓力、交易密集區與突破分析。` },
    ],
  }),
  component: TwStockDetailPage,
});

function TwStockDetailPage() {
  const { stockId } = Route.useParams();
  const [rows, setRows] = useState<TwDailyK[]>([]);
  const [stock, setStock] = useState<TwStockRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        setLoading(true);
        const [daily, all] = await Promise.all([
          fetchTwDailyK(stockId, 14),
          fetchTwStocks().catch(() => [] as TwStockRow[]),
        ]);
        if (!alive) return;
        setRows(daily);
        setStock(all.find((x) => x.code === stockId) ?? null);
        setErr(null);
      } catch (e) {
        if (!alive) return;
        setErr(e instanceof Error ? e.message : String(e));
      } finally {
        if (alive) setLoading(false);
      }
    };
    load();
    return () => { alive = false; };
  }, [stockId]);

  const analysis = useMemo(() => analyzeTwDaily(rows), [rows]);
  const latest = rows.at(-1);
  const title = stock ? `${stock.code} ${stock.name}` : stockId;

  return (
    <div className="min-h-screen">
      <header className="safe-header border-b border-border bg-card/40 backdrop-blur sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center gap-3 min-h-[56px]">
          <Link to="/tw-stocks" className="text-sm text-muted-foreground hover:text-foreground">← 返回台股</Link>
          <h1 className="text-base font-semibold tracking-tight">{title}</h1>
          <span className="text-xs text-muted-foreground">台股日K</span>
          <Link to="/" className="ml-auto text-xs text-muted-foreground hover:text-foreground">Crypto</Link>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-4 grid gap-4">
        <section className="rounded-lg border border-border bg-card p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-xs text-muted-foreground mb-1">TWSE 日K · 台股專用技術分析</div>
              <h2 className="text-2xl font-semibold tabular-nums">{latest ? fmtTwPrice(latest.close) : loading ? "載入中…" : "—"}</h2>
              <p className="text-sm text-muted-foreground mt-1">{stock ? `${stock.market} · 今日成交 ${twFmtMoney(stock.tradeValue)} · 漲跌 ${stock.changePercent.toFixed(2)}%` : "使用 TWSE 歷史日K計算，不套用幣圈 OI/Funding。"}</p>
            </div>
            <div className="text-right">
              <div className={`inline-flex rounded-full px-3 py-1 text-sm font-medium ${analysis?.decision === "可研究" ? "bg-bull/15 text-bull" : analysis?.decision === "接近突破" ? "bg-primary/15 text-primary" : "bg-secondary text-muted-foreground"}`}>{analysis?.decision ?? "讀取中"}</div>
              <div className="mt-2 text-xs text-muted-foreground">Breakout Score</div>
              <div className="text-2xl font-semibold tabular-nums">{analysis?.breakoutScore ?? "—"}</div>
            </div>
          </div>
          {err && <div className="mt-3 rounded-md border border-bear/30 bg-bear/5 px-3 py-2 text-xs text-bear">{err}</div>}
        </section>

        {analysis && <TwDailyDecision analysis={analysis} latest={latest} />}

        <section className="rounded-lg border border-border bg-card p-3">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-medium">日 K 線</h2>
              <p className="text-[11px] text-muted-foreground mt-0.5">MA5 / MA20 / MA60、成交量、POC / VAH / VAL、支撐壓力與回歸通道。</p>
            </div>
          </div>
          {rows.length ? <TwDailyChart rows={rows} analysis={analysis} /> : <div className="h-[360px] grid place-items-center text-sm text-muted-foreground">{loading ? "日K載入中…" : "查無日K資料；目前第一版主要支援上市股票 TWSE 日K。"}</div>}
        </section>

        {analysis && <TwIndicatorGrid analysis={analysis} latest={latest} />}
      </main>
    </div>
  );
}

function TwDailyDecision({ analysis, latest }: { analysis: TwDailyAnalysis; latest?: TwDailyK }) {
  const chaseRisk = latest && analysis.resistance > 0 ? ((analysis.resistance - latest.close) / latest.close) * 100 : 0;
  return (
    <section className="rounded-lg border border-primary/25 bg-primary/5 p-4">
      <div className="text-xs text-muted-foreground mb-1">台股開單/研究判斷 · 日K版</div>
      <h2 className="text-xl font-semibold">{analysis.decision === "可研究" ? "🟢 可研究 / 可進一步看風控" : analysis.decision === "接近突破" ? "🟡 接近突破 / 等確認" : analysis.decision === "觀察" ? "👀 觀察中" : "⚪ 觀望"}</h2>
      <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
        台股版主要看成交量異常、均線趨勢、突破結構、交易密集區與壓力支撐；不使用幣圈 OI / Funding。
      </p>
      <div className="grid sm:grid-cols-4 gap-2 mt-4 text-xs">
        <Metric label="Breakout" value={`${analysis.breakoutScore}`} />
        <Metric label="Volume" value={`${analysis.volumeScore}`} />
        <Metric label="Trend" value={`${analysis.trendScore}`} />
        <Metric label="Volume Ratio" value={`${analysis.volumeRatio.toFixed(2)}x`} />
        <Metric label="20日漲跌" value={`${analysis.change20Pct.toFixed(2)}%`} />
        <Metric label="趨勢" value={analysis.trend} />
        <Metric label="距上壓" value={chaseRisk ? `${chaseRisk.toFixed(2)}%` : "-"} />
        <Metric label="目前狀態" value={analysis.breakout60 ? "突破60日" : analysis.breakout20 ? "突破20日" : analysis.breakdown20 ? "跌破20日" : "區間內"} />
      </div>
      <div className="mt-4 rounded-md border border-border bg-background/50 p-3">
        <div className="text-xs font-medium mb-2">判斷原因</div>
        <ul className="list-disc pl-4 space-y-1 text-xs text-muted-foreground">
          {analysis.reasons.map((r) => <li key={r}>{r}</li>)}
        </ul>
      </div>
    </section>
  );
}

function Metric({ label, value }: { label: string; value?: string | number }) {
  return <div className="rounded-md border border-border bg-background/50 px-3 py-2"><div className="text-muted-foreground">{label}</div><div className="mt-1 text-sm font-semibold tabular-nums text-foreground">{value ?? "-"}</div></div>;
}

function TwIndicatorGrid({ analysis, latest }: { analysis: TwDailyAnalysis; latest?: TwDailyK }) {
  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <h2 className="text-sm font-medium mb-3">台股技術指標</h2>
      <div className="grid md:grid-cols-3 gap-2 text-xs">
        <Metric label="MA5" value={fmtTwPrice(analysis.ma5)} />
        <Metric label="MA20" value={fmtTwPrice(analysis.ma20)} />
        <Metric label="MA60" value={fmtTwPrice(analysis.ma60)} />
        <Metric label="POC 成交密集價" value={fmtTwPrice(analysis.poc)} />
        <Metric label="VAH 密集區上緣" value={fmtTwPrice(analysis.vah)} />
        <Metric label="VAL 密集區下緣" value={fmtTwPrice(analysis.val)} />
        <Metric label="強支撐" value={fmtTwPrice(analysis.support)} />
        <Metric label="強阻力" value={fmtTwPrice(analysis.resistance)} />
        <Metric label="現價" value={fmtTwPrice(latest?.close)} />
      </div>
    </section>
  );
}

function TwDailyChart({ rows, analysis }: { rows: TwDailyK[]; analysis: TwDailyAnalysis | null }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volumeRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const lineRefs = useRef<ISeriesApi<"Line">[]>([]);

  useEffect(() => {
    if (!ref.current) return;
    const chart = createChart(ref.current, {
      height: 420,
      layout: { background: { color: "transparent" }, textColor: "#9ca3af" },
      grid: { vertLines: { color: "rgba(148,163,184,0.12)" }, horzLines: { color: "rgba(148,163,184,0.12)" } },
      rightPriceScale: { borderColor: "rgba(148,163,184,0.2)" },
      timeScale: { borderColor: "rgba(148,163,184,0.2)", timeVisible: true },
    });
    chartRef.current = chart;
    candleRef.current = chart.addSeries(CandlestickSeries, {
      upColor: "#22c55e", downColor: "#ef4444", borderUpColor: "#22c55e", borderDownColor: "#ef4444", wickUpColor: "#22c55e", wickDownColor: "#ef4444",
    });
    volumeRef.current = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" }, priceScaleId: "volume", base: 0,
    });
    chart.priceScale("volume").applyOptions({ scaleMargins: { top: 0.78, bottom: 0 } });
    const resize = () => ref.current && chart.applyOptions({ width: ref.current.clientWidth });
    resize();
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("resize", resize);
      chart.remove();
      chartRef.current = null;
      candleRef.current = null;
      volumeRef.current = null;
      lineRefs.current = [];
    };
  }, []);

  useEffect(() => {
    if (!chartRef.current || !candleRef.current || !volumeRef.current) return;
    const candleData = rows.map((x) => ({ time: x.time as UTCTimestamp, open: x.open, high: x.high, low: x.low, close: x.close }));
    candleRef.current.setData(candleData);
    volumeRef.current.setData(rows.map((x) => ({ time: x.time as UTCTimestamp, value: x.volume, color: x.close >= x.open ? "rgba(34,197,94,0.45)" : "rgba(239,68,68,0.45)" })));
    for (const l of lineRefs.current) chartRef.current.removeSeries(l);
    lineRefs.current = [];

    const addLine = (data: { time: UTCTimestamp; value: number }[], title: string, width = 1) => {
      if (!chartRef.current || data.length < 2) return;
      const s = chartRef.current.addSeries(LineSeries, { lineWidth: width as any, title });
      s.setData(data);
      lineRefs.current.push(s);
    };

    addLine(calcSmaSeries(rows, 5), "MA5", 1);
    addLine(calcSmaSeries(rows, 20), "MA20", 1);
    addLine(calcSmaSeries(rows, 60), "MA60", 1);

    const start = rows[0]?.time as UTCTimestamp;
    const end = rows.at(-1)?.time as UTCTimestamp;
    if (analysis && start && end) {
      const flat = (value: number, title: string, width = 1) => value > 0 && addLine([{ time: start, value }, { time: end, value }], title, width);
      flat(analysis.poc, "POC", 2);
      flat(analysis.vah, "VAH", 1);
      flat(analysis.val, "VAL", 1);
      flat(analysis.support, "Support", 1);
      flat(analysis.resistance, "Resistance", 1);
      flat(analysis.channelUpper, "Channel Upper", 1);
      flat(analysis.channelMid, "Channel Mid", 1);
      flat(analysis.channelLower, "Channel Lower", 1);
    }

    chartRef.current.timeScale().fitContent();
  }, [rows, analysis]);

  return <div ref={ref} className="h-[420px] w-full" />;
}
