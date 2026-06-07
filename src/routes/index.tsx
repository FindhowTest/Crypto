import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { getAll24h, getAllPremium, fmtNum, fmtPrice, type Ticker24h, type Premium } from "@/lib/binance";
import { fullMarketTickerSignal, pumpRadarSignal } from "@/lib/signal";
import { autoRecordLiveTickerSignal, getSignals, type SignalRecord } from "@/lib/signalHistory";
import { TIMEZONE_OPTIONS, formatSignalDateTime, formatSignalTimeOnly, getSelectedTimezone, setSelectedTimezone } from "@/lib/timezone";
import { formatLifecycleDuration, getLifecycleStageMeta, updateRadarLifecycles, type RadarLifecycleState } from "@/lib/radarLifecycle";
import { buildPredictiveRadar, type PredictiveRadarItem } from "@/lib/predictiveRadar";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Binance 合約行情監控" },
      { name: "description", content: "所有 Binance USDT-M 永續合約即時價格、漲跌、成交量、資金費率。" },
    ],
  }),
  component: Index,
});

type Row = Ticker24h & { funding?: string };
type SortKey = "symbol" | "lastPrice" | "priceChangePercent" | "quoteVolume" | "funding";

function Index() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("quoteVolume");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [timezone, setTimezoneState] = useState(() => getSelectedTimezone());

  const changeTimezone = (tz: string) => {
    setTimezoneState(tz);
    setSelectedTimezone(tz);
  };

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const [t24, prem] = await Promise.all([getAll24h(), getAllPremium()]);
        if (!alive) return;
        const fundingMap = new Map<string, string>(prem.map((p: Premium) => [p.symbol, p.lastFundingRate]));
        const data = t24
          .filter((t) => t.symbol.endsWith("USDT"))
          .map((t) => ({ ...t, funding: fundingMap.get(t.symbol) }));
        setRows(data);
        setLoading(false);
        setErr(null);
      } catch (e) {
        setErr((e as Error).message);
        setLoading(false);
      } finally {
        if (alive) timer = setTimeout(tick, 5000);
      }
    };
    tick();
    return () => { alive = false; clearTimeout(timer); };
  }, []);

  const filtered = useMemo(() => {
    const needle = q.trim().toUpperCase();
    const list = needle ? rows.filter((r) => r.symbol.includes(needle)) : rows;
    const dir = sortDir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      const av = sortKey === "symbol" ? a.symbol : parseFloat((a[sortKey] as string) ?? "0");
      const bv = sortKey === "symbol" ? b.symbol : parseFloat((b[sortKey] as string) ?? "0");
      if (av < bv) return -1 * dir;
      if (av > bv) return 1 * dir;
      return 0;
    });
  }, [rows, q, sortKey, sortDir]);

  const toggleSort = (k: SortKey) => {
    if (k === sortKey) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(k); setSortDir(k === "symbol" ? "asc" : "desc"); }
  };

  const SortBtn = ({ k, children, className = "" }: { k: SortKey; children: React.ReactNode; className?: string }) => (
    <button onClick={() => toggleSort(k)} className={`hover:text-foreground transition-colors ${className} ${sortKey === k ? "text-foreground" : ""}`}>
      {children}{sortKey === k ? (sortDir === "asc" ? " ↑" : " ↓") : ""}
    </button>
  );

  return (
    <div className="min-h-screen">
      <header className="safe-header border-b border-border bg-card/40 backdrop-blur sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center gap-4 min-h-[56px]">
          <h1 className="text-lg font-semibold tracking-tight">
            <span className="text-primary">Binance</span> Futures
          </h1>
          <nav className="flex items-center gap-3 text-sm text-muted-foreground">
            <Link to="/" className="hover:text-foreground" activeOptions={{ exact: true }} activeProps={{ className: "text-foreground" }}>合約</Link>
            <Link to="/tw-stocks" className="hover:text-foreground" activeProps={{ className: "text-foreground" }}>台股</Link>
            <Link to="/stocks/aapl" className="hover:text-foreground" activeProps={{ className: "text-foreground" }}>AAPL</Link>
            <Link to="/strategy-lab" className="hover:text-foreground" activeProps={{ className: "text-foreground" }}>Strategy Lab</Link>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <select
              value={timezone}
              onChange={(e) => changeTimezone(e.target.value)}
              className="hidden sm:block rounded-md bg-input/60 border border-border px-2 py-1.5 text-xs text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              title="訊號顯示時區"
            >
              {TIMEZONE_OPTIONS.map((tz) => <option key={tz.value} value={tz.value}>{tz.label}</option>)}
            </select>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="搜尋 BTC, ETH..."
              className="w-full max-w-xs px-3 py-1.5 rounded-md bg-input/60 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-4">
        {err && <div className="text-bear text-sm mb-3">載入失敗: {err}</div>}
        <div className="text-xs text-muted-foreground mb-2">
          USDT-M 永續合約 · {filtered.length} 個 · 每 5 秒掃描 · 訊號時區：{timezone}
        </div>
        <RadarLifecycleMarquee rows={rows} timezone={timezone} />
        <PredictiveTradingBoard rows={rows} timezone={timezone} />
        <DirectOpenBoard rows={rows} timezone={timezone} />
        <PumpRadar rows={rows} timezone={timezone} />
        <LiveSignalBoard rows={rows} timezone={timezone} />
        <StrongSignalBoard rows={rows} />
        <BigMoneyRadar rows={rows} />
        <div className="rounded-lg border border-border overflow-hidden bg-card mt-4">
          <div className="grid grid-cols-[1.25fr_0.9fr_0.9fr_1fr_0.9fr_0.9fr] gap-2 px-3 py-2 text-xs text-muted-foreground border-b border-border bg-muted/30">
            <SortBtn k="symbol" className="text-left">合約</SortBtn>
            <SortBtn k="lastPrice" className="text-right">價格</SortBtn>
            <SortBtn k="priceChangePercent" className="text-right">24h %</SortBtn>
            <SortBtn k="quoteVolume" className="text-right">成交額</SortBtn>
            <SortBtn k="funding" className="text-right">資金費率</SortBtn>
            <div className="text-right">訊號</div>
          </div>
          {loading && rows.length === 0 ? (
            <div className="px-3 py-12 text-center text-muted-foreground text-sm">載入中…</div>
          ) : (
            <div className="divide-y divide-border max-h-[calc(100vh-180px)] overflow-auto">
              {filtered.map((r) => {
                const chg = parseFloat(r.priceChangePercent);
                const fr = r.funding ? parseFloat(r.funding) * 100 : null;
                const sig = fullMarketTickerSignal({ priceChangePercent: r.priceChangePercent, funding: r.funding, quoteVolume: r.quoteVolume, lastPrice: r.lastPrice, highPrice: r.highPrice, lowPrice: r.lowPrice });
                const sigCls = sig.side === "LONG" ? "text-bull" : sig.side === "SHORT" ? "text-bear" : "text-muted-foreground";
                return (
                  <Link
                    key={r.symbol}
                    to="/symbol/$symbol"
                    params={{ symbol: r.symbol }}
                    className="grid grid-cols-[1.25fr_0.9fr_0.9fr_1fr_0.9fr_0.9fr] gap-2 px-3 py-2 text-sm hover:bg-accent/40 transition-colors items-center"
                  >
                    <div className="font-medium tabular-nums">{r.symbol}</div>
                    <div className="text-right tabular-nums">{fmtPrice(r.lastPrice)}</div>
                    <div className={`text-right tabular-nums ${chg >= 0 ? "text-bull" : "text-bear"}`}>
                      {chg >= 0 ? "+" : ""}{chg.toFixed(2)}%
                    </div>
                    <div className="text-right tabular-nums text-muted-foreground">{fmtNum(r.quoteVolume)}</div>
                    <div className={`text-right tabular-nums ${fr == null ? "text-muted-foreground" : fr >= 0 ? "text-bull" : "text-bear"}`}>
                      {fr == null ? "-" : (fr >= 0 ? "+" : "") + fr.toFixed(4) + "%"}
                    </div>
                    <div className={`text-right text-xs font-medium ${sigCls}`}>{sig.title}</div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}




function scanPumpRadarRows(rows: Row[]) {
  return rows
    .map((r) => {
      const sig = pumpRadarSignal({
        priceChangePercent: r.priceChangePercent,
        funding: r.funding,
        quoteVolume: r.quoteVolume,
        lastPrice: r.lastPrice,
        highPrice: r.highPrice,
        lowPrice: r.lowPrice,
      });
      const pumpScore = sig.scores?.pumpScore ?? sig.confidence ?? 0;
      const risk = sig.scores?.riskScore ?? 50;
      const price = parseFloat(r.lastPrice);
      const change = parseFloat(r.priceChangePercent);
      const quoteVol = parseFloat(r.quoteVolume);
      return { r, sig, pumpScore, risk, price, change, quoteVol };
    })
    .filter((x) => x.pumpScore >= 45)
    .sort((a, b) => b.pumpScore - a.pumpScore || a.risk - b.risk || b.change - a.change);
}

function RadarLifecycleMarquee({ rows, timezone }: { rows: Row[]; timezone: string }) {
  const [lifecycles, setLifecycles] = useState<RadarLifecycleState[]>([]);
  const [now, setNow] = useState(() => Date.now());

  const pumpItems = useMemo(() => scanPumpRadarRows(rows).slice(0, 80), [rows]);

  useEffect(() => {
    const update = () => {
      const states = updateRadarLifecycles(
        pumpItems.map((x) => ({
          symbol: x.r.symbol,
          pumpScore: x.pumpScore,
          risk: x.risk,
          price: x.price,
          side: x.sig.side,
          source: "PUMP_RADAR",
        })),
      );
      setLifecycles(states);
      setNow(Date.now());
    };
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, [pumpItems.map((x) => `${x.r.symbol}:${Math.round(x.pumpScore)}:${Math.round(x.risk)}`).join("|")]);

  const topLifecycle = lifecycles
    .filter((x) => x.currentPumpScore >= 45)
    .sort((a, b) => {
      const stageWeight = { CONFIRMED: 5, NEAR_BREAKOUT: 4, BUILDING: 3, NEW: 2, WATCH: 1, FADING: 0 } as Record<string, number>;
      return (stageWeight[b.stage] ?? 0) - (stageWeight[a.stage] ?? 0) || b.currentPumpScore - a.currentPumpScore || a.firstDetectedAt - b.firstDetectedAt;
    })
    .slice(0, 10);

  const snippets = topLifecycle.map((x) => {
    const meta = getLifecycleStageMeta(x.stage);
    const age = formatLifecycleDuration(now - x.firstDetectedAt);
    const delta = x.currentPumpScore - x.previousPumpScore;
    const trend = delta > 3 ? "持續增強" : delta < -5 ? "轉弱" : "維持";
    return `${meta.icon} ${x.symbol} ${meta.label} · ${age} · Pump ${x.currentPumpScore} · ${trend}`;
  });

  if (topLifecycle.length === 0) {
    return (
      <section className="rounded-lg border border-border bg-card/70 p-3 mb-4">
        <div className="text-xs text-muted-foreground">🚀 Radar 生命週期：目前尚無 Pump Score ≥ 45 的觀察幣。</div>
      </section>
    );
  }

  return (
    <section className="rounded-lg border border-primary/35 bg-primary/5 p-3 mb-4 overflow-hidden">
      <div className="flex items-center justify-between gap-3 mb-2">
        <div>
          <h2 className="text-sm font-medium">🚀 Radar 生命週期跑馬燈</h2>
          <p className="text-xs text-muted-foreground mt-1">所有進入 Pump Radar 的幣都會追蹤：剛出現 → 增強中 → 接近突破 → 已確認。</p>
        </div>
        <div className="text-xs text-muted-foreground text-right">更新 {formatSignalTimeOnly(now, timezone)}</div>
      </div>
      <div className="rounded-md border border-border bg-background/50 px-3 py-2 overflow-hidden whitespace-nowrap">
        <div className="inline-block animate-[marquee_38s_linear_infinite] text-xs text-foreground">
          {snippets.join("　　｜　　")}
        </div>
      </div>
      <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-2 mt-3 text-xs">
        {topLifecycle.slice(0, 4).map((x) => {
          const meta = getLifecycleStageMeta(x.stage);
          return (
            <Link key={x.symbol} to="/symbol/$symbol" params={{ symbol: x.symbol }} className="rounded-md border border-border bg-background/55 p-3 hover:bg-accent/30 transition-colors">
              <div className="flex justify-between gap-2">
                <div>
                  <div className="font-semibold text-foreground">{x.symbol}</div>
                  <div className={`mt-1 font-medium ${meta.tone}`}>{meta.icon} {meta.label}</div>
                </div>
                <div className="text-right tabular-nums">
                  <div className="text-lg font-semibold text-primary">{x.currentPumpScore}</div>
                  <div className="text-muted-foreground">最高 {x.highestPumpScore}</div>
                </div>
              </div>
              <div className="mt-2 text-muted-foreground">生命週期 {formatLifecycleDuration(now - x.firstDetectedAt)} · 觀察 {x.observations} 次</div>
              <div className="mt-1 text-muted-foreground">Risk {Math.round(x.risk ?? 0)} · {formatSignalDateTime(x.firstDetectedAt, timezone)}</div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

type PredictiveStageTone = {
  border: string;
  bg: string;
  label: string;
  icon: string;
};

function predictiveTone(stage: PredictiveRadarItem["stage"]): PredictiveStageTone {
  if (stage === "SETUP") return { border: "border-orange-400/40", bg: "bg-orange-500/5", label: "準備交易", icon: "🚀" };
  if (stage === "ENTRY") return { border: "border-emerald-400/40", bg: "bg-emerald-500/5", label: "接近可開", icon: "⭐" };
  if (stage === "FADING") return { border: "border-muted", bg: "bg-muted/20", label: "轉弱中", icon: "⚠" };
  return { border: "border-sky-400/40", bg: "bg-sky-500/5", label: "提早關注", icon: "👀" };
}

function PredictiveTradingBoard({ rows, timezone }: { rows: Row[]; timezone: string }) {
  const items = useMemo(() => buildPredictiveRadar(rows).filter((x) => x.potential >= 58 || x.newMoneySpeed >= 62), [rows]);
  const newMoneyItems = items
    .filter((x) => x.newMoneySpeed >= 68 && x.current <= 86 && x.stage !== "FADING")
    .sort((a, b) => b.newMoneySpeed - a.newMoneySpeed || b.potential - a.potential)
    .slice(0, 6);
  const watchItems = items
    .filter((x) => x.stage === "WATCHLIST" && x.potential >= 66 && x.current <= 82)
    .slice(0, 6);
  const setupItems = items
    .filter((x) => x.stage === "SETUP" && x.rr >= 1.8)
    .sort((a, b) => b.momentum - a.momentum || b.potential - a.potential)
    .slice(0, 6);
  const entryItems = items
    .filter((x) => (x.stage === "ENTRY" || (x.stage === "SETUP" && x.current >= 70)) && x.rr >= 2 && x.momentum >= 62 && x.potential >= 62)
    .sort((a, b) => b.current + b.momentum + b.potential - (a.current + a.momentum + a.potential))
    .slice(0, 5);

  const renderPredictiveCard = (x: PredictiveRadarItem, mode: "watch" | "setup" | "entry" | "money") => {
    const tone = predictiveTone(x.stage);
    const sideTone = x.side === "BUY" ? "text-bull" : x.side === "SELL" ? "text-bear" : "text-muted-foreground";
    const title = mode === "money" ? "資金剛進來" : mode === "entry" ? "可準備開單" : mode === "setup" ? "形成交易計畫" : "先加入關注";
    return (
      <Link key={`${mode}-${x.symbol}`} to="/symbol/$symbol" params={{ symbol: x.symbol }} className={`rounded-md border ${tone.border} ${tone.bg} p-3 hover:bg-accent/30 transition-colors`}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="font-semibold text-foreground">{x.symbol}</div>
            <div className={`mt-1 font-medium ${sideTone}`}>{tone.icon} {title} · {x.side}</div>
            <div className="mt-1 text-muted-foreground">{tone.label} · 已觀察 {x.ageLabel}</div>
          </div>
          <div className="text-right tabular-nums">
            <div className="text-lg font-semibold text-primary">{x.potential}</div>
            <div className="text-muted-foreground">Potential</div>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 mt-3 text-muted-foreground">
          <div>資金速度 <span className="text-foreground tabular-nums">{x.newMoneySpeed}</span></div>
          <div>Momentum <span className="text-foreground tabular-nums">{x.momentum}</span></div>
          <div>Current <span className="text-foreground tabular-nums">{x.current}</span></div>
        </div>
        <div className="grid grid-cols-4 gap-2 mt-2 text-muted-foreground">
          <div>Entry <span className="text-foreground tabular-nums">{fmtPrice(String(x.entryPrice))}</span></div>
          <div>SL <span className="text-foreground tabular-nums">{fmtPrice(String(x.stopLoss))}</span></div>
          <div>TP1 <span className="text-foreground tabular-nums">{fmtPrice(String(x.target1))}</span></div>
          <div>RR <span className="text-foreground tabular-nums">{x.rr}R</span></div>
        </div>
        {mode !== "entry" && (
          <div className="grid grid-cols-3 gap-2 mt-2 text-muted-foreground">
            <div>突破 <span className="text-foreground tabular-nums">{fmtPrice(String(x.breakoutPrice))}</span></div>
            <div>回踩 <span className="text-foreground tabular-nums">{fmtPrice(String(x.retestPrice))}</span></div>
            <div>失效 <span className="text-foreground tabular-nums">{fmtPrice(String(x.invalidationPrice))}</span></div>
          </div>
        )}
        <div className="mt-2 flex flex-wrap gap-1">
          {x.reasonTags.slice(0, 4).map((tag) => <span key={tag} className="rounded-full bg-primary/10 text-primary px-2 py-0.5">{tag}</span>)}
          {x.warningTags.slice(0, 2).map((tag) => <span key={tag} className="rounded-full bg-bear/10 text-bear px-2 py-0.5">{tag}</span>)}
        </div>
        <div className="mt-2 text-muted-foreground">24h {x.changePct >= 0 ? "+" : ""}{x.changePct.toFixed(2)}% · 區間位置 {x.rangePosition}% · {formatSignalTimeOnly(Date.now(), timezone)}</div>
      </Link>
    );
  };

  const marquee = [
    ...newMoneyItems.slice(0, 4).map((x) => `🚨 ${x.symbol} 資金速度 ${x.newMoneySpeed} · Potential ${x.potential}`),
    ...setupItems.slice(0, 4).map((x) => `🚀 ${x.symbol} Setup形成 · 突破 ${fmtPrice(String(x.breakoutPrice))} · RR ${x.rr}R`),
    ...entryItems.slice(0, 3).map((x) => `⭐ ${x.symbol} 接近可開 · Entry ${fmtPrice(String(x.entryPrice))} · SL ${fmtPrice(String(x.stopLoss))}`),
  ];

  return (
    <section className="rounded-lg border border-sky-400/35 bg-sky-500/5 p-3 mb-4">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <h2 className="text-sm font-medium">🧭 V18 預測交易漏斗｜資金速度 → 關注 → Setup → Entry</h2>
          <p className="text-xs text-muted-foreground mt-1">這區把「提早發現」和「可開單」分開：Watchlist 不買，Setup 等突破/回踩，Entry 才看 Entry/SL/TP/RR。</p>
        </div>
        <div className="text-xs text-muted-foreground text-right">更新 {formatSignalDateTime(Date.now(), timezone)}</div>
      </div>
      {marquee.length > 0 && (
        <div className="rounded-md border border-border bg-background/50 px-3 py-2 mb-3 overflow-hidden whitespace-nowrap">
          <div className="inline-block animate-[marquee_42s_linear_infinite] text-xs text-foreground">{marquee.join("　　｜　　")}</div>
        </div>
      )}

      <div className="grid xl:grid-cols-2 gap-3">
        <div className="rounded-md border border-border bg-background/35 p-3">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium">🚨 New Money Radar｜資金剛進來</h3>
            <span className="text-xs text-muted-foreground">不是下單，只是提早盯</span>
          </div>
          {newMoneyItems.length === 0 ? <div className="text-xs text-muted-foreground py-4 text-center">目前沒有明顯資金加速標的。</div> : <div className="grid gap-2 text-xs">{newMoneyItems.slice(0, 3).map((x) => renderPredictiveCard(x, "money"))}</div>}
        </div>
        <div className="rounded-md border border-border bg-background/35 p-3">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium">👀 Watchlist｜提早關注</h3>
            <span className="text-xs text-muted-foreground">Potential 高但 Current 不追高</span>
          </div>
          {watchItems.length === 0 ? <div className="text-xs text-muted-foreground py-4 text-center">目前沒有符合提早關注條件的標的。</div> : <div className="grid gap-2 text-xs">{watchItems.slice(0, 3).map((x) => renderPredictiveCard(x, "watch"))}</div>}
        </div>
        <div className="rounded-md border border-border bg-background/35 p-3">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium">🚀 Setup｜可掛單/等突破</h3>
            <span className="text-xs text-muted-foreground">顯示突破位、回踩位、失效位</span>
          </div>
          {setupItems.length === 0 ? <div className="text-xs text-muted-foreground py-4 text-center">目前沒有形成 Setup 的標的。</div> : <div className="grid gap-2 text-xs">{setupItems.slice(0, 3).map((x) => renderPredictiveCard(x, "setup"))}</div>}
        </div>
        <div className="rounded-md border border-emerald-500/30 bg-emerald-500/5 p-3">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium">⭐ Entry Candidate｜接近可開單</h3>
            <span className="text-xs text-muted-foreground">仍需控倉，SL 必守</span>
          </div>
          {entryItems.length === 0 ? <div className="text-xs text-muted-foreground py-4 text-center">目前沒有符合 Entry 條件的標的。</div> : <div className="grid gap-2 text-xs">{entryItems.slice(0, 3).map((x) => renderPredictiveCard(x, "entry"))}</div>}
        </div>
      </div>
    </section>
  );
}


type OpenCandidate = {
  r: Row;
  sig: ReturnType<typeof fullMarketTickerSignal>;
  sideLabel: "做多" | "做空";
  sideText: "BUY" | "SELL";
  price: number;
  openScore: number;
  entryQuality: number;
  rr: number;
  successProbability: number;
  signalStrength: number;
  risk: number;
  signalAgeMin: number;
  chaseLabel: string;
  actionLabel: string;
  tp1: number;
  tp2: number;
  sl: number;
  source: string;
};

function calcOpenCandidate(r: Row): OpenCandidate | null {
  const sig = fullMarketTickerSignal({
    priceChangePercent: r.priceChangePercent,
    funding: r.funding,
    quoteVolume: r.quoteVolume,
    lastPrice: r.lastPrice,
    highPrice: r.highPrice,
    lowPrice: r.lowPrice,
  });
  if (sig.side === "NEUTRAL") return null;

  const price = parseFloat(r.lastPrice);
  const high = parseFloat(r.highPrice || r.lastPrice);
  const low = parseFloat(r.lowPrice || r.lastPrice);
  const change = parseFloat(r.priceChangePercent || "0");
  const quoteVol = parseFloat(r.quoteVolume || "0");
  const fundingPct = r.funding ? parseFloat(r.funding) * 100 : 0;
  if (!isFinite(price) || price <= 0) return null;

  const signalStrength = sig.scores?.signalStrength ?? sig.confidence ?? 0;
  const risk = sig.scores?.riskScore ?? 55;
  const pumpScore = sig.scores?.pumpScore ?? 0;
  const sideText: "BUY" | "SELL" = sig.side === "LONG" ? "BUY" : "SELL";
  const sideLabel = sideText === "BUY" ? "做多" : "做空";

  const range = high > low ? high - low : price * 0.02;
  const posInRange = Math.max(0, Math.min(1, (price - low) / range));
  const isChasingLong = sideText === "BUY" && (posInRange > 0.82 || change > 9);
  const isChasingShort = sideText === "SELL" && (posInRange < 0.18 || change < -9);
  const isNearBetterEntryLong = sideText === "BUY" && posInRange <= 0.72;
  const isNearBetterEntryShort = sideText === "SELL" && posInRange >= 0.28;

  let entryQuality = 50;
  entryQuality += signalStrength >= 88 ? 16 : signalStrength >= 78 ? 10 : signalStrength >= 68 ? 4 : -16;
  entryQuality += sig.grade === "A+" ? 12 : sig.grade === "A" ? 8 : sig.grade === "B" ? 0 : -12;
  entryQuality += risk <= 50 ? 12 : risk <= 68 ? 6 : risk <= 82 ? -4 : -16;
  entryQuality += quoteVol >= 80_000_000 ? 10 : quoteVol >= 20_000_000 ? 4 : -10;
  entryQuality += sideText === "BUY" ? (isNearBetterEntryLong ? 10 : 0) : (isNearBetterEntryShort ? 10 : 0);
  if (isChasingLong || isChasingShort) entryQuality -= 24;
  if (Math.abs(fundingPct) > 0.08) entryQuality -= 10;
  entryQuality = Math.round(Math.max(0, Math.min(100, entryQuality)));

  const atrLikePct = Math.max(1.2, Math.min(5.5, Math.abs(change) / 3 + 1.4));
  const riskPct = Math.max(1.0, atrLikePct * (risk >= 75 ? 0.8 : 1.0));
  const rewardPct = Math.max(2.0, atrLikePct * (signalStrength >= 88 ? 2.8 : 2.25));
  const rr = Number(Math.max(0.8, Math.min(5, rewardPct / riskPct)).toFixed(2));

  const successProbability = Math.round(Math.max(35, Math.min(78,
    38 + signalStrength * 0.22 + entryQuality * 0.18 + (rr >= 2.5 ? 8 : rr >= 2 ? 4 : -4) - Math.max(0, risk - 60) * 0.22 + (pumpScore >= 75 && sideText === "BUY" ? 5 : 0)
  )));
  const openScore = Math.round(Math.max(0, Math.min(100,
    signalStrength * 0.30 + entryQuality * 0.30 + Math.min(100, rr * 28) * 0.20 + successProbability * 0.20
  )));

  const sl = sideText === "BUY" ? price * (1 - riskPct / 100) : price * (1 + riskPct / 100);
  const tp1 = sideText === "BUY" ? price * (1 + rewardPct * 0.45 / 100) : price * (1 - rewardPct * 0.45 / 100);
  const tp2 = sideText === "BUY" ? price * (1 + rewardPct / 100) : price * (1 - rewardPct / 100);

  let chaseLabel = "🟢 可追";
  if (isChasingLong || isChasingShort) chaseLabel = "🔴 已錯過/不追";
  else if (entryQuality < 72) chaseLabel = sideText === "BUY" ? "🟡 等回踩" : "🟡 等反彈";

  let actionLabel = "🟡 等回踩/反彈";
  if (openScore >= 80 && signalStrength >= 75 && entryQuality >= 65 && rr >= 2.0 && risk <= 82 && chaseLabel !== "🔴 已錯過/不追") {
    actionLabel = "🟢 可直接開單";
  } else if (openScore < 68 || risk > 88 || rr < 1.6) {
    actionLabel = "🔴 不開";
  }

  return {
    r,
    sig,
    sideLabel,
    sideText,
    price,
    openScore,
    entryQuality,
    rr,
    successProbability,
    signalStrength,
    risk,
    signalAgeMin: 0,
    chaseLabel,
    actionLabel,
    tp1,
    tp2,
    sl,
    source: "全市場快速掃描",
  };
}

function DirectOpenBoard({ rows, timezone }: { rows: Row[]; timezone: string }) {
  const { openItems, waitItems } = useMemo(() => {
    const candidates = rows
      .map(calcOpenCandidate)
      .filter((x): x is OpenCandidate => Boolean(x))
      .sort((a, b) => b.openScore - a.openScore || b.entryQuality - a.entryQuality || b.signalStrength - a.signalStrength);

    const openItems = candidates
      .filter((x) => x.actionLabel.includes("可直接"))
      .slice(0, 8);
    const waitItems = candidates
      .filter((x) => !x.actionLabel.includes("可直接") && x.openScore >= 70 && x.signalStrength >= 68 && x.rr >= 1.6)
      .slice(0, 8);
    return { openItems, waitItems };
  }, [rows]);

  const renderCard = (x: OpenCandidate) => {
    const tone = x.sideText === "BUY" ? "text-bull" : "text-bear";
    return (
      <Link key={`${x.r.symbol}-${x.sideText}`} to="/symbol/$symbol" params={{ symbol: x.r.symbol }} className="rounded-md border border-border bg-background/60 p-3 hover:bg-accent/30 transition-colors">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="font-semibold text-foreground">{x.r.symbol}</div>
            <div className={`mt-1 font-semibold ${tone}`}>{x.sideLabel} {x.sideText} · {x.actionLabel}</div>
            <div className="mt-1 text-muted-foreground">{x.chaseLabel} · {x.source}</div>
          </div>
          <div className="text-right tabular-nums">
            <div className="text-lg font-semibold text-primary">{x.openScore}</div>
            <div className="text-muted-foreground">Open Score</div>
          </div>
        </div>
        <div className="grid grid-cols-4 gap-2 mt-3 text-muted-foreground">
          <div>Signal <span className="text-foreground tabular-nums">{Math.round(x.signalStrength)}</span></div>
          <div>Entry <span className="text-foreground tabular-nums">{x.entryQuality}</span></div>
          <div>RR <span className="text-foreground tabular-nums">{x.rr}R</span></div>
          <div>成功率 <span className="text-foreground tabular-nums">{x.successProbability}%</span></div>
        </div>
        <div className="grid grid-cols-4 gap-2 mt-2 text-muted-foreground">
          <div>現價 <span className="text-foreground tabular-nums">{fmtPrice(x.price)}</span></div>
          <div>TP1 <span className="text-foreground tabular-nums">{fmtPrice(x.tp1)}</span></div>
          <div>TP2 <span className="text-foreground tabular-nums">{fmtPrice(x.tp2)}</span></div>
          <div>SL <span className="text-foreground tabular-nums">{fmtPrice(x.sl)}</span></div>
        </div>
        <div className="mt-2 text-muted-foreground">Risk {Math.round(x.risk)} · Funding {x.r.funding ? (parseFloat(x.r.funding) * 100).toFixed(4) + "%" : "—"} · {formatSignalTimeOnly(Date.now(), timezone)}</div>
      </Link>
    );
  };

  return (
    <section className="rounded-lg border border-emerald-500/35 bg-emerald-500/5 p-3 mb-4">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <h2 className="text-sm font-medium">⭐ 可直接開單｜Open Score 排行</h2>
          <p className="text-xs text-muted-foreground mt-1">放寬版門檻：Open ≥ 80、Signal ≥ 75、Entry ≥ 65、RR ≥ 2.0、Risk ≤ 82。這區是首頁最優先看的開單候選。</p>
        </div>
        <div className="text-xs text-muted-foreground text-right">更新 {formatSignalDateTime(Date.now(), timezone)}</div>
      </div>
      {openItems.length === 0 ? (
        <div className="text-xs text-muted-foreground py-3 text-center">目前沒有達到「可直接開單」門檻的標的；可看下方等回踩與 Pump Radar。</div>
      ) : (
        <div className="grid md:grid-cols-2 gap-2 text-xs">{openItems.map(renderCard)}</div>
      )}

      <div className="mt-4 pt-3 border-t border-border/70">
        <div className="flex items-center justify-between gap-2 mb-2">
          <h3 className="text-sm font-medium">🟡 等回踩 / 等反彈</h3>
          <span className="text-xs text-muted-foreground">Open 70~79 或 Entry 位置不佳</span>
        </div>
        {waitItems.length === 0 ? (
          <div className="text-xs text-muted-foreground py-2 text-center">目前沒有值得等待回踩/反彈的候選。</div>
        ) : (
          <div className="grid md:grid-cols-2 gap-2 text-xs">{waitItems.map(renderCard)}</div>
        )}
      </div>
    </section>
  );
}


function PumpRadar({ rows, timezone }: { rows: Row[]; timezone: string }) {
  const [lifecycleMap, setLifecycleMap] = useState<Map<string, RadarLifecycleState>>(() => new Map());
  const [now, setNow] = useState(() => Date.now());

  const items = useMemo(() => scanPumpRadarRows(rows).slice(0, 12), [rows]);

  useEffect(() => {
    const states = updateRadarLifecycles(
      scanPumpRadarRows(rows).slice(0, 80).map((x) => ({
        symbol: x.r.symbol,
        pumpScore: x.pumpScore,
        risk: x.risk,
        price: x.price,
        side: x.sig.side,
        source: "PUMP_RADAR",
      })),
    );
    setLifecycleMap(new Map(states.map((x) => [x.symbol, x])));
    setNow(Date.now());
  }, [rows.map((r) => `${r.symbol}:${r.lastPrice}:${r.priceChangePercent}`).slice(0, 180).join("|")]);

  useEffect(() => {
    for (const item of items.slice(0, 6)) {
      if (item.pumpScore < 58 || item.risk > 86 || item.sig.side !== "LONG") continue;
      autoRecordLiveTickerSignal({
        symbol: item.r.symbol,
        interval: "PUMP-LIVE",
        price: item.price,
        signal: item.sig,
        time: Date.now(),
      });
    }
  }, [items.map((x) => `${x.r.symbol}:${Math.round(x.pumpScore)}:${Math.round(x.price)}`).join("|")]);

  return (
    <section className="rounded-lg border border-amber-500/35 bg-amber-500/5 p-3 mb-4">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <h2 className="text-sm font-medium">🚀 Pump Radar｜全市場垃圾幣起飛預測</h2>
          <p className="text-xs text-muted-foreground mt-1">
            全掃 Binance USDT 永續。測試版 Pump Radar 已放寬：Pump Score ≥ 45 即顯示觀察，≥58 會自動記錄；適合提早看到尚未完全突破的小幣異常。
          </p>
        </div>
        <div className="text-right text-xs text-muted-foreground">
          <div>掃描：{rows.length} 個 USDT 永續</div>
          <div>訊號時區：{timezone}</div>
        </div>
      </div>
      {items.length === 0 ? (
        <div className="rounded-md border border-border bg-background/40 px-3 py-3 text-xs text-muted-foreground text-center">
          目前沒有 Pump Score 達標的小幣。沒有訊號時不要硬追。
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-2 text-xs">
          {items.map((x) => {
            const qualified = x.pumpScore >= 58 && x.risk <= 86;
            const tone = qualified ? "text-bull" : "text-muted-foreground";
            const tp1 = x.price * (x.pumpScore >= 78 ? 1.055 : 1.028);
            const sl = x.price * (x.risk >= 74 ? 0.984 : 0.974);
            const lifecycle = lifecycleMap.get(x.r.symbol);
            const meta = getLifecycleStageMeta(lifecycle?.stage ?? "WATCH");
            const age = lifecycle ? formatLifecycleDuration(now - lifecycle.firstDetectedAt) : "0m";
            const delta = lifecycle ? lifecycle.currentPumpScore - lifecycle.previousPumpScore : 0;
            const trendText = delta > 3 ? "持續增強" : delta < -5 ? "轉弱中" : "維持觀察";
            return (
              <Link key={x.r.symbol} to="/symbol/$symbol" params={{ symbol: x.r.symbol }} className="rounded-md border border-border bg-background/60 p-3 hover:bg-accent/30 transition-colors">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-foreground">{x.r.symbol}</div>
                    <div className={`mt-1 font-semibold ${tone}`}>{qualified ? `${x.sig.grade}級早期觀察` : "早期候選"}</div>
                    <div className={`mt-1 font-medium ${meta.tone}`}>{meta.icon} {meta.label} · {age} · {trendText}</div>
                    <div className="mt-1 text-muted-foreground">24h {x.change >= 0 ? "+" : ""}{x.change.toFixed(2)}% · 成交額 ${fmtNum(x.quoteVol)}</div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className={`text-lg font-semibold ${tone}`}>{Math.round(x.pumpScore)}</div>
                    <div className="text-muted-foreground">最高 {lifecycle?.highestPumpScore ?? Math.round(x.pumpScore)}</div>
                    <div className="text-muted-foreground">Risk {Math.round(x.risk)}</div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 mt-3 text-muted-foreground">
                  <div>Entry <span className="text-foreground tabular-nums">{fmtPrice(x.price)}</span></div>
                  <div>TP1 <span className="text-foreground tabular-nums">{fmtPrice(tp1)}</span></div>
                  <div>SL <span className="text-foreground tabular-nums">{fmtPrice(sl)}</span></div>
                </div>
                <div className="mt-2 text-muted-foreground">Funding {x.r.funding ? (parseFloat(x.r.funding) * 100).toFixed(4) + "%" : "—"} · 首次出現 {lifecycle ? formatSignalDateTime(lifecycle.firstDetectedAt, timezone) : "—"}</div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}


function LiveSignalBoard({ rows, timezone }: { rows: Row[]; timezone: string }) {
  const [now, setNow] = useState(() => Date.now());
  const [recentRecords, setRecentRecords] = useState<SignalRecord[]>([]);

  useEffect(() => {
    const load = () => {
      const cutoff = Date.now() - 60 * 60 * 1000;
      const records = getSignals()
        .filter((r) => r.time >= cutoff)
        .filter((r) => r.status === "OPEN")
        .filter((r) => r.signalStrength >= 68 && r.riskScore <= 82)
        .sort((a, b) => b.signalStrength - a.signalStrength || b.time - a.time)
        .slice(0, 12);
      setRecentRecords(records);
      setNow(Date.now());
    };

    load();
    const timer = window.setInterval(load, 5000);
    return () => window.clearInterval(timer);
  }, []);

  const rowMap = useMemo(() => new Map(rows.map((r) => [r.symbol, r])), [rows]);

  const quickItems = useMemo(() => {
    return rows
      .map((r) => {
        const sig = fullMarketTickerSignal({ priceChangePercent: r.priceChangePercent, funding: r.funding, quoteVolume: r.quoteVolume, lastPrice: r.lastPrice, highPrice: r.highPrice, lowPrice: r.lowPrice });
        const strength = sig.scores?.signalStrength ?? sig.confidence ?? 0;
        const risk = sig.scores?.riskScore ?? 50;
        const price = parseFloat(r.lastPrice);
        const side = sig.side === "LONG" ? "BUY" : sig.side === "SHORT" ? "SELL" : "WAIT";
        const grade = sig.grade;
        const qualified = side !== "WAIT" && strength >= 68 && risk <= 82 && Number.isFinite(price);
        return { type: "quick" as const, r, sig, strength, risk, price, side, grade, qualified, time: now, sourceLabel: "主表快速掃描" };
      })
      .filter((x) => x.qualified);
  }, [rows, now]);

  useEffect(() => {
    if (quickItems.length === 0) return;
    for (const item of quickItems.slice(0, 8)) {
      autoRecordLiveTickerSignal({
        symbol: item.r.symbol,
        interval: "LIVE",
        price: item.price,
        signal: item.sig,
        time: Date.now(),
      });
    }
  }, [quickItems.map((x) => `${x.r.symbol}:${x.side}:${Math.floor(x.strength)}:${Math.floor(x.price)}`).join("|")]);

  const recordItems = useMemo(() => {
    return recentRecords.map((rec) => {
      const r = rowMap.get(rec.symbol);
      const price = r ? parseFloat(r.lastPrice) : rec.entryPrice;
      return {
        type: "record" as const,
        rec,
        r,
        strength: rec.signalStrength,
        risk: rec.riskScore,
        price,
        side: rec.side,
        grade: rec.grade,
        time: rec.time,
        sourceLabel: rec.source === "DETAIL" ? "明細頁多因子 LIVE" : rec.source === "MANUAL" ? "手動記錄" : "主表快速掃描",
      };
    });
  }, [recentRecords, rowMap]);

  const items = useMemo(() => {
    const map = new Map<string, (typeof quickItems[number]) | (typeof recordItems[number])>();
    for (const item of [...quickItems, ...recordItems]) {
      const symbol = item.type === "quick" ? item.r.symbol : item.rec.symbol;
      const side = item.side;
      const key = `${symbol}-${side}`;
      const old = map.get(key);
      if (!old || item.strength > old.strength || (item.strength === old.strength && item.time > old.time)) {
        map.set(key, item);
      }
    }
    return [...map.values()]
      .sort((a, b) => b.strength - a.strength || a.risk - b.risk || b.time - a.time)
      .slice(0, 12);
  }, [quickItems, recordItems]);

  return (
    <section className="rounded-lg border border-primary/30 bg-primary/5 p-3 mb-4">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <h2 className="text-sm font-medium">⚡ LIVE 即時訊號榜</h2>
          <p className="text-xs text-muted-foreground mt-1">
            來源合併：全 USDT 永續每 5 秒快速掃描 + 明細頁多因子 LIVE 已自動記錄訊號；符合 Signal Strength ≥ 68、Risk ≤ 82 才顯示，之後會進 Strategy Lab 驗證。
          </p>
        </div>
        <div className="text-right text-xs text-muted-foreground">
          <div>目前時區：{timezone}</div>
          <div>最後掃描：{formatSignalTimeOnly(now, timezone)}</div>
        </div>
      </div>
      {items.length === 0 ? (
        <div className="rounded-md border border-border bg-background/40 px-3 py-3 text-xs text-muted-foreground text-center">
          目前沒有符合條件的即時強訊號。沒有訊號時不要硬做，等 A/B 級訊號出現。
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-2 text-xs">
          {items.map((x) => {
            const symbol = x.type === "quick" ? x.r.symbol : x.rec.symbol;
            const isBuy = x.side === "BUY";
            const tone = isBuy ? "text-bull" : "text-bear";
            const tp1 = x.type === "record" && x.rec.tp1 ? x.rec.tp1 : isBuy ? x.price * 1.025 : x.price * 0.975;
            const sl = x.type === "record" && x.rec.sl ? x.rec.sl : isBuy ? x.price * 0.975 : x.price * 1.025;
            return (
              <Link key={`${symbol}-${x.side}-${x.type}`} to="/symbol/$symbol" params={{ symbol }} className="rounded-md border border-border bg-background/60 p-3 hover:bg-accent/30 transition-colors">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-foreground">{symbol}</div>
                    <div className={`mt-1 font-semibold ${tone}`}>{x.side} {x.grade} · 即時可觀察</div>
                    <div className="mt-1 text-muted-foreground">來源：{x.sourceLabel}</div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className={`text-lg font-semibold ${tone}`}>{Math.round(x.strength)}</div>
                    <div className="text-muted-foreground">Risk {Math.round(x.risk)}</div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 mt-3 text-muted-foreground">
                  <div>Entry <span className="text-foreground tabular-nums">{fmtPrice(x.price)}</span></div>
                  <div>TP1 <span className="text-foreground tabular-nums">{fmtPrice(tp1)}</span></div>
                  <div>SL <span className="text-foreground tabular-nums">{fmtPrice(sl)}</span></div>
                </div>
                <div className="mt-2 text-muted-foreground">出現時間 {formatSignalDateTime(x.time, timezone)} · 後續自動進 Strategy Lab 驗證</div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}


function StrongSignalBoard({ rows }: { rows: Row[] }) {
  const items = useMemo(() => {
    return rows
      .map((r) => {
        const sig = fullMarketTickerSignal({ priceChangePercent: r.priceChangePercent, funding: r.funding, quoteVolume: r.quoteVolume, lastPrice: r.lastPrice, highPrice: r.highPrice, lowPrice: r.lowPrice });
        const strength = sig.scores?.signalStrength ?? Math.max(sig.scores?.longScore ?? 0, sig.scores?.shortScore ?? 0);
        const risk = sig.scores?.riskScore ?? 50;
        const price = parseFloat(r.lastPrice);
        const chg = parseFloat(r.priceChangePercent);
        const isTrashVol = parseFloat(r.quoteVolume) < 250_000_000;
        const tp1 = sig.side === "LONG" ? price * 1.05 : sig.side === "SHORT" ? price * 0.95 : price;
        const sl = sig.side === "LONG" ? price * 0.97 : sig.side === "SHORT" ? price * 1.03 : price;
        const tag = sig.side === "LONG"
          ? risk >= 75 ? "偏多但風險高" : isTrashVol ? "垃圾幣起飛觀察" : `${sig.grade}級做多觀察`
          : sig.side === "SHORT"
            ? risk >= 75 ? "偏空但易反彈" : `${sig.grade}級做空觀察`
            : "觀望";
        return { r, sig, strength, risk, price, chg, tp1, sl, tag };
      })
      .filter((x) => x.sig.side !== "NEUTRAL" && x.strength >= 45)
      .sort((a, b) => b.strength - a.strength || b.risk - a.risk)
      .slice(0, 8);
  }, [rows]);

  return (
    <section className="rounded-lg border border-border bg-card p-3 mt-4">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <h2 className="text-sm font-medium">🔥 短線強訊號榜</h2>
          <p className="text-xs text-muted-foreground mt-1">v9 以全市場 USDT 永續快速掃描強買/強賣；真正下單前請進明細頁確認多週期、OI四象限、量能與 TP/SL。</p>
        </div>
        <div className="text-xs text-muted-foreground">只列 Signal Strength 較高的標的</div>
      </div>
      {items.length === 0 ? (
        <div className="text-xs text-muted-foreground py-3 text-center">目前沒有足夠強的短線訊號。</div>
      ) : (
        <div className="grid md:grid-cols-2 gap-2 text-xs">
          {items.map((x) => {
            const tone = x.sig.side === "LONG" ? "text-bull" : "text-bear";
            return (
              <Link key={x.r.symbol} to="/symbol/$symbol" params={{ symbol: x.r.symbol }} className="rounded-md border border-border bg-background/40 p-3 hover:bg-accent/30 transition-colors">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-foreground">{x.r.symbol}</div>
                    <div className={`mt-1 font-medium ${tone}`}>{x.tag}</div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className={tone}>{x.strength}</div>
                    <div className="text-muted-foreground">Risk {x.risk}</div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 mt-3 text-muted-foreground">
                  <div>現價 <span className="text-foreground tabular-nums">{fmtPrice(x.price)}</span></div>
                  <div>TP1 <span className="text-foreground tabular-nums">{fmtPrice(x.tp1)}</span></div>
                  <div>SL <span className="text-foreground tabular-nums">{fmtPrice(x.sl)}</span></div>
                </div>
                <div className="mt-2 text-muted-foreground">24h {x.chg >= 0 ? "+" : ""}{x.chg.toFixed(2)}% · Funding {x.r.funding ? (parseFloat(x.r.funding) * 100).toFixed(4) + "%" : "—"}</div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

interface RadarHit {
  symbol: string;
  side: "BUY" | "SELL";
  price: number;
  qty: number;
  notional: number;
  time: number;
}

function BigMoneyRadar({ rows }: { rows: Row[] }) {
  const topSymbols = useMemo(() => rows
    .filter((r) => r.symbol.endsWith("USDT"))
    .sort((a, b) => parseFloat(b.quoteVolume) - parseFloat(a.quoteVolume))
    .slice(0, 18)
    .map((r) => r.symbol), [rows]);
  const [hits, setHits] = useState<RadarHit[]>([]);
  const [buyNotional, setBuyNotional] = useState(0);
  const [sellNotional, setSellNotional] = useState(0);

  useEffect(() => {
    if (topSymbols.length === 0) return;
    const streams = topSymbols.map((s) => `${s.toLowerCase()}@aggTrade`).join("/");
    const ws = new WebSocket(`wss://fstream.binance.com/stream?streams=${streams}`);
    const windowMs = 3 * 60 * 1000;
    let bucket: RadarHit[] = [];

    ws.onmessage = (m) => {
      const payload = JSON.parse(m.data);
      const d = payload.data;
      if (!d?.s) return;
      const price = parseFloat(d.p);
      const qty = parseFloat(d.q);
      const notional = price * qty;
      const side: "BUY" | "SELL" = d.m ? "SELL" : "BUY";
      const now = d.T || Date.now();
      const dynamicThreshold = d.s.includes("BTC") || d.s.includes("ETH") ? 250000 : 60000;
      if (notional < dynamicThreshold) return;
      const hit: RadarHit = { symbol: d.s, side, price, qty, notional, time: now };
      bucket = [hit, ...bucket.filter((x) => now - x.time <= windowMs)].slice(0, 80);
      setHits(bucket.slice(0, 12));
      setBuyNotional(bucket.filter((x) => x.side === "BUY").reduce((sum, x) => sum + x.notional, 0));
      setSellNotional(bucket.filter((x) => x.side === "SELL").reduce((sum, x) => sum + x.notional, 0));
    };
    return () => ws.close();
  }, [topSymbols.join(",")]);

  const pressure = buyNotional + sellNotional === 0 ? 0 : ((buyNotional - sellNotional) / (buyNotional + sellNotional)) * 100;
  const label = pressure > 25 ? "大額買盤偏強" : pressure < -25 ? "大額賣盤偏強" : "多空大單接近";
  const tone = pressure > 25 ? "text-bull" : pressure < -25 ? "text-bear" : "text-muted-foreground";

  return (
    <section className="rounded-lg border border-border bg-card p-3">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <h2 className="text-sm font-medium">大額買賣單雷達</h2>
          <p className="text-xs text-muted-foreground mt-1">熱門大單監控：僅監控成交額前 18 個合約的 aggTrade；妖幣起飛請看上方全市場 Pump Radar。</p>
        </div>
        <div className="text-right text-xs">
          <div className={`font-medium ${tone}`}>{label}</div>
          <div className="text-muted-foreground mt-1">近 3 分鐘壓力 <span className="tabular-nums">{pressure.toFixed(1)}%</span></div>
        </div>
      </div>
      <div className="grid sm:grid-cols-3 gap-2 mb-3 text-xs">
        <RadarStat label="大額買單" value={`$${fmtNum(buyNotional)}`} tone="bull" />
        <RadarStat label="大額賣單" value={`$${fmtNum(sellNotional)}`} tone="bear" />
        <RadarStat label="監控合約" value={`${topSymbols.length} 個`} />
      </div>
      {hits.length === 0 ? (
        <div className="text-xs text-muted-foreground py-3 text-center">等待大額成交事件…</div>
      ) : (
        <div className="grid md:grid-cols-2 gap-x-4 text-xs max-h-44 overflow-auto">
          {hits.map((h, idx) => (
            <Link key={`${h.symbol}-${h.time}-${idx}`} to="/symbol/$symbol" params={{ symbol: h.symbol }} className="grid grid-cols-[0.9fr_0.7fr_1fr_1fr] gap-2 py-1.5 border-b border-border/70 hover:bg-accent/30 px-1 rounded">
              <span className="font-medium">{h.symbol}</span>
              <span className={h.side === "BUY" ? "text-bull" : "text-bear"}>{h.side === "BUY" ? "買單" : "賣單"}</span>
              <span className="text-right tabular-nums">${fmtNum(h.notional)}</span>
              <span className="text-right text-muted-foreground">{new Date(h.time).toLocaleTimeString()}</span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

function RadarStat({ label, value, tone }: { label: string; value: string; tone?: "bull" | "bear" }) {
  return (
    <div className="rounded-md border border-border bg-background/40 px-3 py-2">
      <div className="text-muted-foreground">{label}</div>
      <div className={`font-medium tabular-nums ${tone === "bull" ? "text-bull" : tone === "bear" ? "text-bear" : "text-foreground"}`}>{value}</div>
    </div>
  );
}
