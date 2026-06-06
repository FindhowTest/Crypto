import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { getAll24h, getAllPremium, fmtNum, fmtPrice, type Ticker24h, type Premium } from "@/lib/binance";
import { fullMarketTickerSignal, pumpRadarSignal } from "@/lib/signal";
import { buildEntryDecisionFromRecord } from "@/lib/position";
import { autoRecordLiveTickerSignal, getSignals, type SignalRecord } from "@/lib/signalHistory";
import { TIMEZONE_OPTIONS, formatSignalDateTime, formatSignalTimeOnly, getSelectedTimezone, setSelectedTimezone } from "@/lib/timezone";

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
        <BestOpenBoard rows={rows} timezone={timezone} />
        <WaitEntryBoard rows={rows} timezone={timezone} />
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



function clampScore(n: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, n));
}

function fmtAge(ms: number): string {
  const diff = Math.max(0, Date.now() - ms);
  const min = Math.floor(diff / 60000);
  if (min < 1) return "剛剛";
  if (min < 60) return `${min} 分鐘前`;
  const hr = Math.floor(min / 60);
  return `${hr} 小時 ${min % 60} 分前`;
}

function rrScore(rr: number): number {
  if (rr >= 4) return 100;
  if (rr >= 3) return 88;
  if (rr >= 2.5) return 78;
  if (rr >= 2) return 62;
  if (rr >= 1.5) return 45;
  return 20;
}

function estimateSuccessProbability(args: {
  strength: number;
  entryQuality: number;
  risk: number;
  rr: number;
  grade: string;
  source: "quick" | "record";
}): number {
  const gradeBonus = args.grade === "A+" ? 10 : args.grade === "A" ? 6 : args.grade === "B" ? -4 : -10;
  const sourceBonus = args.source === "record" ? 4 : 0;
  return Math.round(
    clampScore(
      32 + args.strength * 0.22 + args.entryQuality * 0.18 + rrScore(args.rr) * 0.08 + gradeBonus + sourceBonus - args.risk * 0.14,
      18,
      82,
    ),
  );
}

function buildHomepageCandidate(r: Row, now: number, source: "quick" | "record" = "quick", recordTime?: number) {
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
  if (!Number.isFinite(price) || price <= 0) return null;
  const side = sig.side === "LONG" ? "BUY" : "SELL";
  const strength = sig.scores?.signalStrength ?? sig.confidence ?? 0;
  const risk = sig.scores?.riskScore ?? 100;
  const grade = sig.grade;
  const stopPct = risk >= 70 ? 3.0 : 2.4;
  const tp2Pct = strength >= 90 ? 7.2 : 6.0;
  const tp1Pct = strength >= 90 ? 3.6 : 3.0;
  const tp3Pct = strength >= 90 ? 10.5 : 8.5;
  const sl = side === "BUY" ? price * (1 - stopPct / 100) : price * (1 + stopPct / 100);
  const tp1 = side === "BUY" ? price * (1 + tp1Pct / 100) : price * (1 - tp1Pct / 100);
  const tp2 = side === "BUY" ? price * (1 + tp2Pct / 100) : price * (1 - tp2Pct / 100);
  const tp3 = side === "BUY" ? price * (1 + tp3Pct / 100) : price * (1 - tp3Pct / 100);
  const decision = buildEntryDecisionFromRecord({
    side,
    entryPrice: price,
    currentPrice: price,
    signalStrength: strength,
    grade,
    riskScore: risk,
    tp2,
    sl,
  });
  const successProbability = estimateSuccessProbability({
    strength,
    entryQuality: decision.entryQuality,
    risk,
    rr: decision.riskRewardRatio,
    grade,
    source,
  });
  const openScore = Math.round(
    clampScore(strength * 0.32 + decision.entryQuality * 0.3 + rrScore(decision.riskRewardRatio) * 0.2 + successProbability * 0.18),
  );
  const signalTime = recordTime ?? now;
  const isOpenable =
    decision.level === "OPEN_NOW" &&
    openScore >= 82 &&
    strength >= 86 &&
    decision.entryQuality >= 76 &&
    decision.riskRewardRatio >= 2.3 &&
    risk <= 70;

  return {
    r,
    sig,
    side,
    grade,
    strength,
    risk,
    price,
    tp1,
    tp2,
    tp3,
    sl,
    decision,
    successProbability,
    openScore,
    signalTime,
    source,
    isOpenable,
  };
}

function BestOpenBoard({ rows, timezone }: { rows: Row[]; timezone: string }) {
  const [now, setNow] = useState(() => Date.now());
  const [records, setRecords] = useState<SignalRecord[]>([]);

  useEffect(() => {
    const load = () => {
      setNow(Date.now());
      const cutoff = Date.now() - 45 * 60 * 1000;
      setRecords(
        getSignals()
          .filter((r) => r.time >= cutoff)
          .filter((r) => r.status === "OPEN")
          .filter((r) => r.signalStrength >= 80 && r.riskScore <= 75)
          .slice(0, 40),
      );
    };
    load();
    const timer = window.setInterval(load, 5000);
    return () => window.clearInterval(timer);
  }, []);

  const rowMap = useMemo(() => new Map(rows.map((r) => [r.symbol, r])), [rows]);

  const items = useMemo(() => {
    const quick = rows
      .map((r) => buildHomepageCandidate(r, now, "quick"))
      .filter((x): x is NonNullable<ReturnType<typeof buildHomepageCandidate>> => !!x);
    const fromRecords = records
      .map((rec) => {
        const r = rowMap.get(rec.symbol);
        if (!r) return null;
        return buildHomepageCandidate(r, now, "record", rec.time);
      })
      .filter((x): x is NonNullable<ReturnType<typeof buildHomepageCandidate>> => !!x);
    const map = new Map<string, NonNullable<ReturnType<typeof buildHomepageCandidate>>>();
    for (const item of [...quick, ...fromRecords]) {
      if (!item.isOpenable) continue;
      const key = `${item.r.symbol}-${item.side}`;
      const old = map.get(key);
      if (!old || item.openScore > old.openScore || (item.openScore === old.openScore && item.signalTime > old.signalTime)) {
        map.set(key, item);
      }
    }
    return [...map.values()]
      .sort((a, b) => b.openScore - a.openScore || b.decision.entryQuality - a.decision.entryQuality || a.risk - b.risk)
      .slice(0, 8);
  }, [rows, records, rowMap, now]);

  return (
    <section className="rounded-lg border border-emerald-500/40 bg-emerald-500/5 p-3 mb-4">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <h2 className="text-sm font-medium">⭐ 可直接開單｜Open Score 排行</h2>
          <p className="text-xs text-muted-foreground mt-1">
            首頁直接列出最值得開的單。條件：Open Score ≥ 82、Entry Quality ≥ 76、RR ≥ 2.3R、Risk ≤ 70；沒有出現就代表目前不適合硬做。
          </p>
        </div>
        <div className="text-right text-xs text-muted-foreground">
          <div>掃描：{rows.length} 個 USDT 永續</div>
          <div>最後更新：{formatSignalTimeOnly(now, timezone)}</div>
        </div>
      </div>
      {items.length === 0 ? (
        <div className="rounded-md border border-border bg-background/40 px-3 py-3 text-xs text-muted-foreground text-center">
          目前沒有達到「可直接開單」門檻的標的。這是好事：沒有高品質訊號時不要硬開。
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-2 text-xs">
          {items.map((x) => {
            const isBuy = x.side === "BUY";
            const tone = isBuy ? "text-bull" : "text-bear";
            return (
              <Link key={`${x.r.symbol}-${x.side}`} to="/symbol/$symbol" params={{ symbol: x.r.symbol }} className="rounded-md border border-emerald-500/30 bg-background/70 p-3 hover:bg-accent/30 transition-colors">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-foreground">{x.r.symbol}</div>
                    <div className={`mt-1 font-semibold ${tone}`}>🟢 {x.side} {x.grade} · 可開單</div>
                    <div className="mt-1 text-muted-foreground">{x.decision.positionSize} · {fmtAge(x.signalTime)}</div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="text-lg font-semibold text-emerald-400">{x.openScore}</div>
                    <div className="text-muted-foreground">Open Score</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 mt-3 text-muted-foreground">
                  <div>Signal <span className="text-foreground tabular-nums">{Math.round(x.strength)}%</span></div>
                  <div>Entry Quality <span className="text-foreground tabular-nums">{x.decision.entryQuality}%</span></div>
                  <div>成功率估計 <span className="text-foreground tabular-nums">{x.successProbability}%</span></div>
                  <div>RR <span className="text-foreground tabular-nums">{x.decision.riskRewardRatio.toFixed(1)}R</span></div>
                </div>
                <div className="grid grid-cols-4 gap-2 mt-3 text-muted-foreground">
                  <div>Entry <span className="text-foreground tabular-nums">{fmtPrice(x.price)}</span></div>
                  <div>SL <span className="text-foreground tabular-nums">{fmtPrice(x.sl)}</span></div>
                  <div>TP1 <span className="text-foreground tabular-nums">{fmtPrice(x.tp1)}</span></div>
                  <div>TP2 <span className="text-foreground tabular-nums">{fmtPrice(x.tp2)}</span></div>
                </div>
                <div className="mt-2 text-muted-foreground">建議：TP1 出 30%，TP2 再出 30%，打 SL 直接出，不攤平。</div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

function WaitEntryBoard({ rows, timezone }: { rows: Row[]; timezone: string }) {
  const now = Date.now();
  const items = useMemo(() => {
    return rows
      .map((r) => buildHomepageCandidate(r, now, "quick"))
      .filter((x): x is NonNullable<ReturnType<typeof buildHomepageCandidate>> => !!x)
      .filter((x) => x.decision.level === "WAIT_PULLBACK" && x.openScore >= 68)
      .sort((a, b) => b.openScore - a.openScore || b.strength - a.strength)
      .slice(0, 6);
  }, [rows, now]);

  if (items.length === 0) return null;

  return (
    <section className="rounded-lg border border-yellow-500/35 bg-yellow-500/5 p-3 mb-4">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <h2 className="text-sm font-medium">🟡 等回踩/反彈｜不要追價</h2>
          <p className="text-xs text-muted-foreground mt-1">方向有訊號，但進場品質或風報比還沒到「直接開單」。適合放觀察，不適合立刻追。</p>
        </div>
        <div className="text-right text-xs text-muted-foreground">時區：{timezone}</div>
      </div>
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-2 text-xs">
        {items.map((x) => {
          const tone = x.side === "BUY" ? "text-bull" : "text-bear";
          return (
            <Link key={`${x.r.symbol}-${x.side}`} to="/symbol/$symbol" params={{ symbol: x.r.symbol }} className="rounded-md border border-border bg-background/60 p-3 hover:bg-accent/30 transition-colors">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-foreground">{x.r.symbol}</div>
                  <div className={`mt-1 font-semibold ${tone}`}>{x.side} {x.grade} · 等待更好進場</div>
                </div>
                <div className="text-right tabular-nums">
                  <div className="text-yellow-400 font-semibold">{x.openScore}</div>
                  <div className="text-muted-foreground">Open Score</div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 mt-3 text-muted-foreground">
                <div>Signal <span className="text-foreground">{Math.round(x.strength)}%</span></div>
                <div>Entry Q <span className="text-foreground">{x.decision.entryQuality}%</span></div>
                <div>RR <span className="text-foreground">{x.decision.riskRewardRatio.toFixed(1)}R</span></div>
              </div>
              <div className="mt-2 text-muted-foreground">{x.decision.action}</div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}


function PumpRadar({ rows, timezone }: { rows: Row[]; timezone: string }) {
  const items = useMemo(() => {
    return rows
      .map((r) => {
        const sig = pumpRadarSignal({ priceChangePercent: r.priceChangePercent, funding: r.funding, quoteVolume: r.quoteVolume, lastPrice: r.lastPrice, highPrice: r.highPrice, lowPrice: r.lowPrice });
        const pumpScore = sig.scores?.pumpScore ?? sig.confidence ?? 0;
        const risk = sig.scores?.riskScore ?? 50;
        const price = parseFloat(r.lastPrice);
        const change = parseFloat(r.priceChangePercent);
        const quoteVol = parseFloat(r.quoteVolume);
        return { r, sig, pumpScore, risk, price, change, quoteVol };
      })
      .filter((x) => x.pumpScore >= 55)
      .sort((a, b) => b.pumpScore - a.pumpScore || a.risk - b.risk || b.change - a.change)
      .slice(0, 12);
  }, [rows]);

  useEffect(() => {
    for (const item of items.slice(0, 6)) {
      if (item.pumpScore < 68 || item.risk > 82 || item.sig.side !== "LONG") continue;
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
            全掃 Binance USDT 永續，依 24h 漲幅、區間突破位置、成交額階段、Funding 擁擠度計算 Pump Score；適合找尚未進熱門榜的小幣異常。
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
            const qualified = x.pumpScore >= 68 && x.risk <= 82;
            const tone = qualified ? "text-bull" : "text-muted-foreground";
            const tp1 = x.price * (x.pumpScore >= 84 ? 1.055 : 1.035);
            const sl = x.price * (x.risk >= 70 ? 0.982 : 0.972);
            return (
              <Link key={x.r.symbol} to="/symbol/$symbol" params={{ symbol: x.r.symbol }} className="rounded-md border border-border bg-background/60 p-3 hover:bg-accent/30 transition-colors">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-foreground">{x.r.symbol}</div>
                    <div className={`mt-1 font-semibold ${tone}`}>{qualified ? `${x.sig.grade}級起飛觀察` : "起飛候選"}</div>
                    <div className="mt-1 text-muted-foreground">24h {x.change >= 0 ? "+" : ""}{x.change.toFixed(2)}% · 成交額 ${fmtNum(x.quoteVol)}</div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className={`text-lg font-semibold ${tone}`}>{Math.round(x.pumpScore)}</div>
                    <div className="text-muted-foreground">Risk {Math.round(x.risk)}</div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 mt-3 text-muted-foreground">
                  <div>Entry <span className="text-foreground tabular-nums">{fmtPrice(x.price)}</span></div>
                  <div>TP1 <span className="text-foreground tabular-nums">{fmtPrice(tp1)}</span></div>
                  <div>SL <span className="text-foreground tabular-nums">{fmtPrice(sl)}</span></div>
                </div>
                <div className="mt-2 text-muted-foreground">Funding {x.r.funding ? (parseFloat(x.r.funding) * 100).toFixed(4) + "%" : "—"} · 觸發後會進 Strategy Lab 驗證</div>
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
