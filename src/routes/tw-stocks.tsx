import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  calcTwSectorFlows,
  calcTwStockSignals,
  fetchTwInstitutions,
  fetchTwStocks,
  twFmtMoney,
  twStageLabel,
  type TwSectorFlow,
  type TwStockSignal,
} from "@/lib/twStocks";

export const Route = createFileRoute("/tw-stocks")({
  head: () => ({
    meta: [
      { title: "台股 Hunter AI" },
      { name: "description", content: "台股專用雷達：法人資金流、族群輪動、Breakout Radar 與生命週期。" },
    ],
  }),
  component: TwStocksPage,
});

type SortKey = "stockScore" | "breakoutScore" | "changePercent" | "tradeValue" | "volumeScore" | "institutionScore";

function TwStocksPage() {
  const [signals, setSignals] = useState<TwStockSignal[]>([]);
  const [sectorFlows, setSectorFlows] = useState<TwSectorFlow[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("stockScore");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        setLoading(true);
        const [stocks, institutions] = await Promise.all([fetchTwStocks(), fetchTwInstitutions()]);
        if (!alive) return;
        setSignals(calcTwStockSignals(stocks, institutions));
        setSectorFlows(calcTwSectorFlows(stocks));
        setLastUpdated(new Date());
        setErr(null);
      } catch (e) {
        if (!alive) return;
        setErr((e as Error).message);
      } finally {
        if (alive) setLoading(false);
      }
    };
    load();
    return () => { alive = false; };
  }, []);

  const filtered = useMemo(() => {
    const needle = q.trim();
    const list = needle ? signals.filter((x) => x.stock.code.includes(needle) || x.stock.name.includes(needle)) : signals;
    return [...list].sort((a, b) => {
      if (sortKey === "changePercent") return b.stock.changePercent - a.stock.changePercent;
      if (sortKey === "tradeValue") return b.stock.tradeValue - a.stock.tradeValue;
      return (b[sortKey] as number) - (a[sortKey] as number);
    });
  }, [signals, q, sortKey]);

  const best = filtered.filter((x) => x.decision === "可研究").slice(0, 8);
  const breakout = filtered.filter((x) => x.breakoutScore >= 70).sort((a, b) => b.breakoutScore - a.breakoutScore).slice(0, 10);
  const watch = filtered.filter((x) => x.decision === "接近突破" || x.decision === "值得觀察").slice(0, 10);
  const institutionLeaders = filtered.filter((x) => x.institutionScore >= 65).sort((a, b) => b.institutionScore - a.institutionScore).slice(0, 8);
  const marketMood = useMemo(() => {
    if (!signals.length) return { label: "載入中", tone: "text-muted-foreground", up: 0, down: 0, avg: 0 };
    const up = signals.filter((x) => x.stock.changePercent > 0).length;
    const down = signals.filter((x) => x.stock.changePercent < 0).length;
    const avg = signals.reduce((s, x) => s + x.stock.changePercent, 0) / signals.length;
    const label = avg > 1 && up > down ? "偏多" : avg < -1 && down > up ? "偏空" : "中性";
    return { label, tone: label === "偏多" ? "text-bull" : label === "偏空" ? "text-bear" : "text-muted-foreground", up, down, avg };
  }, [signals]);

  return (
    <div className="min-h-screen">
      <header className="safe-header border-b border-border bg-card/40 backdrop-blur sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center gap-4 min-h-[56px]">
          <h1 className="text-lg font-semibold tracking-tight"><span className="text-primary">Hunter</span> AI</h1>
          <nav className="flex items-center gap-3 text-sm text-muted-foreground">
            <Link to="/" className="hover:text-foreground">Crypto</Link>
            <Link to="/tw-stocks" className="hover:text-foreground" activeProps={{ className: "text-foreground" }}>台股</Link>
            <Link to="/strategy-lab" className="hover:text-foreground">Strategy Lab</Link>
          </nav>
          <div className="ml-auto">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜尋 2330 / 台積電..." className="w-full max-w-xs px-3 py-1.5 rounded-md bg-input/60 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-4">
        {err && <div className="text-bear text-sm mb-3">台股資料載入失敗：{err}</div>}
        <div className="text-xs text-muted-foreground mb-2">
          TWSE / TPEx 免費公開日行情 · {filtered.length} 檔 · 台股專用邏輯：法人 / 族群 / 成交量 / 突破 · {lastUpdated ? `更新 ${lastUpdated.toLocaleString("zh-TW")}` : "載入中"}
        </div>

        <TwMarketMarquee signals={signals} sectors={sectorFlows} mood={marketMood} />

        <section className="grid md:grid-cols-4 gap-3 mb-4">
          <MetricCard title="市場情緒" value={marketMood.label} detail={`上漲 ${marketMood.up} / 下跌 ${marketMood.down} · 平均 ${marketMood.avg.toFixed(2)}%`} tone={marketMood.tone} />
          <MetricCard title="最強族群" value={sectorFlows[0]?.sector ?? "-"} detail={sectorFlows[0] ? `均漲 ${sectorFlows[0].avgChange.toFixed(2)}% · ${sectorFlows[0].count}檔` : "等待資料"} tone="text-bull" />
          <MetricCard title="最佳個股" value={best[0] ? `${best[0].stock.code} ${best[0].stock.name}` : "-"} detail={best[0] ? `Stock ${best[0].stockScore} · Breakout ${best[0].breakoutScore}` : "目前無"} tone="text-primary" />
          <MetricCard title="資料邏輯" value="台股專用" detail="法人、族群、成交量、RS、突破；不使用幣圈 OI/Funding" tone="text-muted-foreground" />
        </section>

        <TwSection title="⭐ 台股可研究清單" subtitle="Stock Score >= 78 且 Breakout 條件較集中；不是下單保證，代表值得進一步看圖與風控。" items={best} empty="目前沒有達到可研究標準的股票。" />
        <TwSectorFlowBoard sectors={sectorFlows} />
        <TwSection title="🚀 Breakout Radar" subtitle="用成交量異常、相對大盤強度、收盤位置與突破結構評分；取代幣圈 Pump Radar。" items={breakout} empty="目前沒有明顯突破雷達標的。" mode="breakout" />
        <TwSection title="💰 法人資金流雷達" subtitle="以 TWSE 法人資料估算；若來源當日尚未發布，會退回中性分數。" items={institutionLeaders} empty="目前法人資料尚未形成明顯集中買超。" mode="institution" />
        <TwSection title="👀 值得觀察" subtitle="條件正在形成，但尚未達到可研究等級。" items={watch} empty="目前沒有觀察名單。" />

        <div className="rounded-lg border border-border overflow-hidden bg-card mt-4">
          <div className="grid grid-cols-[0.9fr_1fr_0.8fr_0.75fr_0.8fr_0.8fr_0.8fr] gap-2 px-3 py-2 text-xs text-muted-foreground border-b border-border bg-muted/30">
            <div>股票</div><div>族群/階段</div>
            <button className="text-right" onClick={() => setSortKey("stockScore")}>Stock</button>
            <button className="text-right" onClick={() => setSortKey("breakoutScore")}>Breakout</button>
            <button className="text-right" onClick={() => setSortKey("changePercent")}>漲跌</button>
            <button className="text-right" onClick={() => setSortKey("tradeValue")}>成交金額</button>
            <div className="text-right">判斷</div>
          </div>
          {loading ? <div className="px-3 py-12 text-center text-muted-foreground text-sm">載入台股資料中…</div> : (
            <div className="divide-y divide-border max-h-[70vh] overflow-auto">
              {filtered.slice(0, 500).map((x) => <TwTableRow key={`${x.stock.market}-${x.stock.code}`} item={x} />)}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function MetricCard({ title, value, detail, tone }: { title: string; value: string; detail: string; tone: string }) {
  return <div className="rounded-lg border border-border bg-card/75 p-3"><div className="text-xs text-muted-foreground">{title}</div><div className={`mt-1 text-lg font-semibold ${tone}`}>{value}</div><div className="mt-1 text-xs text-muted-foreground">{detail}</div></div>;
}

function TwMarketMarquee({ signals, sectors, mood }: { signals: TwStockSignal[]; sectors: TwSectorFlow[]; mood: { label: string; tone: string; up: number; down: number; avg: number } }) {
  const snippets = [
    `🔥 台股市場情緒 ${mood.label} · 上漲 ${mood.up} / 下跌 ${mood.down}`,
    sectors[0] ? `🔥 ${sectors[0].sector} 成為最強族群 · 均漲 ${sectors[0].avgChange.toFixed(2)}%` : "🔥 族群資料載入中",
    signals[0] ? `⭐ ${signals[0].stock.code} ${signals[0].stock.name} Stock Score ${signals[0].stockScore}` : "⭐ 台股雷達載入中",
    ...signals.filter((x) => x.lifecycleStage === "NEAR_BREAKOUT" || x.lifecycleStage === "CONFIRMED").slice(0, 5).map((x) => `${twStageLabel(x.lifecycleStage).icon} ${x.stock.name} ${twStageLabel(x.lifecycleStage).label} · Breakout ${x.breakoutScore}`),
  ];
  return <section className="rounded-lg border border-primary/35 bg-primary/5 p-3 mb-4 overflow-hidden"><div className="flex items-center justify-between gap-3 mb-2"><h2 className="text-sm font-medium">🔥 台股市場情報跑馬燈</h2><span className="text-xs text-muted-foreground">法人 / 族群 / 突破 / 生命週期</span></div><div className="rounded-md border border-border bg-background/50 px-3 py-2 overflow-hidden whitespace-nowrap"><div className="inline-block animate-[marquee_42s_linear_infinite] text-xs text-foreground">{snippets.join("　　｜　　")}</div></div></section>;
}

function TwSectorFlowBoard({ sectors }: { sectors: TwSectorFlow[] }) {
  return <section className="rounded-lg border border-border bg-card/70 p-3 mb-4"><div className="flex justify-between gap-2 mb-3"><div><h2 className="text-sm font-medium">🔥 族群資金流</h2><p className="text-xs text-muted-foreground mt-1">以族群平均漲幅、成交金額與領漲股估算資金輪動。</p></div></div>{sectors.length === 0 ? <div className="text-xs text-muted-foreground py-2 text-center">族群資料不足。</div> : <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-2 text-xs">{sectors.slice(0, 9).map((s) => <div key={s.sector} className="rounded-md border border-border bg-background/55 p-3"><div className="flex justify-between"><div className="font-semibold">{s.sector}</div><div className={s.avgChange >= 0 ? "text-bull" : "text-bear"}>{s.avgChange >= 0 ? "+" : ""}{s.avgChange.toFixed(2)}%</div></div><div className="mt-1 text-muted-foreground">Score {s.score} · 成交 {twFmtMoney(s.totalTradeValue)}</div><div className="mt-2 text-muted-foreground">領漲：{s.leaders.map((x) => x.name).join("、")}</div></div>)}</div>}</section>;
}

function TwSection({ title, subtitle, items, empty, mode }: { title: string; subtitle: string; items: TwStockSignal[]; empty: string; mode?: "breakout" | "institution" }) {
  return <section className="rounded-lg border border-border bg-card/70 p-3 mb-4"><div className="mb-3"><h2 className="text-sm font-medium">{title}</h2><p className="text-xs text-muted-foreground mt-1">{subtitle}</p></div>{items.length === 0 ? <div className="text-xs text-muted-foreground py-2 text-center">{empty}</div> : <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-2 text-xs">{items.slice(0, 12).map((x) => <TwSignalCard key={`${title}-${x.stock.market}-${x.stock.code}`} item={x} mode={mode} />)}</div>}</section>;
}

function TwSignalCard({ item, mode }: { item: TwStockSignal; mode?: "breakout" | "institution" }) {
  const s = item.stock;
  const stage = twStageLabel(item.lifecycleStage);
  const mainScore = mode === "breakout" ? item.breakoutScore : mode === "institution" ? item.institutionScore : item.stockScore;
  return <div className="rounded-md border border-border bg-background/55 p-3"><div className="flex justify-between gap-2"><div><a href={`/tw-stocks/${s.code}?market=${encodeURIComponent(s.market)}`} className="font-semibold text-foreground hover:text-primary underline-offset-4 hover:underline">{s.code} {s.name}</a><div className="text-muted-foreground mt-1">{s.market} · {item.sector}</div></div><div className="text-right"><div className="text-lg font-semibold text-primary">{mainScore}</div><div className={`text-xs ${s.changePercent >= 0 ? "text-bull" : "text-bear"}`}>{s.changePercent >= 0 ? "+" : ""}{s.changePercent.toFixed(2)}%</div></div></div><div className={`mt-2 font-medium ${stage.tone}`}>{stage.icon} {stage.label} · {item.decision}</div><div className="grid grid-cols-3 gap-1 mt-2 text-[11px] text-muted-foreground"><div>Vol {item.volumeScore}</div><div>法人 {item.institutionScore}</div><div>RS {item.relativeStrengthScore}</div><div>結構 {item.structureScore}</div><div>突破 {item.breakoutScore}</div><div>成交 {twFmtMoney(s.tradeValue)}</div></div><div className="mt-2 text-muted-foreground line-clamp-2">{item.reasons.join("、")}</div></div>;
}

function TwTableRow({ item }: { item: TwStockSignal }) {
  const s = item.stock;
  const stage = twStageLabel(item.lifecycleStage);
  return <div className="grid grid-cols-[0.9fr_1fr_0.8fr_0.75fr_0.8fr_0.8fr_0.8fr] gap-2 px-3 py-2 text-sm hover:bg-accent/40 transition-colors items-center"><div><a href={`/tw-stocks/${s.code}?market=${encodeURIComponent(s.market)}`} className="font-medium tabular-nums hover:text-primary underline-offset-4 hover:underline">{s.code}</a><div className="text-xs text-muted-foreground">{s.name}</div></div><div><div className="text-xs">{item.sector}</div><div className={`text-xs ${stage.tone}`}>{stage.icon} {stage.label}</div></div><div className="text-right tabular-nums text-primary font-medium">{item.stockScore}</div><div className="text-right tabular-nums">{item.breakoutScore}</div><div className={`text-right tabular-nums ${s.changePercent >= 0 ? "text-bull" : "text-bear"}`}>{s.changePercent >= 0 ? "+" : ""}{s.changePercent.toFixed(2)}%</div><div className="text-right tabular-nums text-muted-foreground">{twFmtMoney(s.tradeValue)}</div><div className="text-right text-xs">{item.decision}</div></div>;
}
