import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { fmtPrice, getAllPrices } from "@/lib/binance";
import {
  calcStats,
  clearSignals,
  formatSignalTime,
  getHorizonLabels,
  getSignals,
  refreshSignalOutcomes,
  type SignalRecord,
} from "@/lib/signalHistory";
import { TIMEZONE_OPTIONS, getSelectedTimezone, setSelectedTimezone } from "@/lib/timezone";

export const Route = createFileRoute("/strategy-lab")({
  head: () => ({
    meta: [
      { title: "Strategy Lab · Crypto Hunter AI" },
      { name: "description", content: "驗證短線訊號勝率、平均報酬、TP/SL 與不同持有時間結果。" },
    ],
  }),
  component: StrategyLab,
});

type HorizonKey = "m15" | "h1" | "h4" | "h24";

function StrategyLab() {
  const [records, setRecords] = useState<SignalRecord[]>([]);
  const [horizon, setHorizon] = useState<HorizonKey>("h1");
  const [symbolFilter, setSymbolFilter] = useState("");
  const [lastRefresh, setLastRefresh] = useState<number | null>(null);
  const [timezone, setTimezoneState] = useState(() => getSelectedTimezone());

  const changeTimezone = (tz: string) => {
    setTimezoneState(tz);
    setSelectedTimezone(tz);
  };

  const reload = async () => {
    try {
      const prices = await getAllPrices();
      const priceMap = Object.fromEntries(prices.map((p) => [p.symbol, parseFloat(p.price)]));
      const updated = refreshSignalOutcomes(priceMap);
      setRecords(updated);
      setLastRefresh(Date.now());
    } catch {
      setRecords(getSignals());
      setLastRefresh(Date.now());
    }
  };

  useEffect(() => {
    setRecords(getSignals());
    reload();
    const timer = window.setInterval(reload, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const filtered = useMemo(() => {
    const q = symbolFilter.trim().toUpperCase();
    return q ? records.filter((r) => r.symbol.includes(q)) : records;
  }, [records, symbolFilter]);

  const stats = useMemo(() => calcStats(filtered, horizon), [filtered, horizon]);

  const byGrade = useMemo(() => {
    const map = new Map<string, SignalRecord[]>();
    for (const r of filtered) {
      const key = r.grade || "-";
      map.set(key, [...(map.get(key) ?? []), r]);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [filtered]);

  const clearAll = () => {
    if (!window.confirm("確定清除本機所有訊號紀錄？這不會影響 GitHub 或 Cloudflare。")) return;
    clearSignals();
    setRecords([]);
  };

  return (
    <div className="min-h-screen">
      <header className="safe-header border-b border-border bg-card/40 backdrop-blur sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center gap-3 min-h-[56px]">
          <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">← 返回</Link>
          <h1 className="text-base font-semibold tracking-tight">Strategy Lab</h1>
          <span className="text-xs text-muted-foreground">訊號準確度驗證</span>
          <select
            value={timezone}
            onChange={(e) => changeTimezone(e.target.value)}
            className="ml-auto rounded-md bg-input/60 border border-border px-2 py-1.5 text-xs text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            title="訊號顯示時區"
          >
            {TIMEZONE_OPTIONS.map((tz) => <option key={tz.value} value={tz.value}>{tz.label}</option>)}
          </select>
          <button onClick={reload} className="rounded-md border border-border bg-secondary px-3 py-1.5 text-xs hover:bg-accent">
            重新驗證
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-4 grid gap-4">
        <section className="rounded-lg border border-border bg-card p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">Crypto Hunter AI v6 · Backtest Lite</h2>
              <p className="text-sm text-muted-foreground mt-1">
                這版先不用資料庫，訊號紀錄存在瀏覽器 localStorage；可驗證 15m / 1h / 4h / 24h 後的方向是否正確。
              </p>
            </div>
            <div className="text-xs text-muted-foreground text-right">
              <div>紀錄數：{records.length}</div>
              <div>最後刷新：{lastRefresh ? formatSignalTime(lastRefresh, timezone) : "—"}</div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {getHorizonLabels().map((h) => (
              <button
                key={h.key}
                onClick={() => setHorizon(h.key)}
                className={`rounded-md px-3 py-1.5 text-xs ${horizon === h.key ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground"}`}
              >
                {h.label}
              </button>
            ))}
            <input
              value={symbolFilter}
              onChange={(e) => setSymbolFilter(e.target.value)}
              placeholder="篩選 FIL / ETH..."
              className="ml-auto w-full max-w-xs px-3 py-1.5 rounded-md bg-input/60 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
        </section>

        <section className="grid md:grid-cols-5 gap-3">
          <StatCard label="可驗證筆數" value={`${stats.resolved}/${stats.total}`} />
          <StatCard label="勝率" value={`${stats.winRate.toFixed(1)}%`} tone={stats.winRate >= 55 ? "bull" : stats.resolved ? "bear" : undefined} />
          <StatCard label="平均報酬" value={`${stats.avgReturn >= 0 ? "+" : ""}${stats.avgReturn.toFixed(2)}%`} tone={stats.avgReturn >= 0 ? "bull" : "bear"} />
          <StatCard label="TP1達成率" value={`${stats.tp1Rate.toFixed(1)}%`} />
          <StatCard label="SL觸發率" value={`${stats.slRate.toFixed(1)}%`} tone={stats.slRate >= 35 ? "bear" : undefined} />
        </section>

        <section className="rounded-lg border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div>
              <h2 className="text-sm font-medium">A/B/C 級訊號勝率</h2>
              <p className="text-xs text-muted-foreground mt-1">用這裡判斷哪一級訊號比較有 edge，之後可以只看 A 級或高勝率條件。</p>
            </div>
          </div>
          <div className="grid md:grid-cols-4 gap-2 text-xs">
            {byGrade.length === 0 ? <div className="text-muted-foreground">目前尚無紀錄。</div> : byGrade.map(([grade, list]) => {
              const s = calcStats(list, horizon);
              return (
                <div key={grade} className="rounded-md border border-border bg-background/40 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-foreground">{grade}級</span>
                    <span className="text-muted-foreground">{list.length}筆</span>
                  </div>
                  <div className="mt-2 text-lg font-semibold tabular-nums">{s.winRate.toFixed(1)}%</div>
                  <div className="text-muted-foreground">Avg {s.avgReturn >= 0 ? "+" : ""}{s.avgReturn.toFixed(2)}%</div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-lg border border-border bg-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-3 border-b border-border bg-muted/20">
            <div>
              <h2 className="text-sm font-medium">訊號紀錄</h2>
              <p className="text-xs text-muted-foreground mt-1">圖上的 BUY / SELL 標記也來自這份紀錄。</p>
            </div>
            <button onClick={clearAll} className="rounded-md border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-accent">
              清除本機紀錄
            </button>
          </div>
          {filtered.length === 0 ? (
            <div className="px-3 py-10 text-center text-sm text-muted-foreground">
              尚無訊號紀錄。進入幣種明細頁，當 Signal Strength 達標時會自動記錄，也可以手動按「記錄這筆訊號」。
            </div>
          ) : (
            <div className="divide-y divide-border max-h-[70vh] overflow-auto">
              {filtered.slice(0, 250).map((r) => <SignalRow key={r.id} record={r} horizon={horizon} timezone={timezone} />)}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

function StatCard({ label, value, tone }: { label: string; value: string; tone?: "bull" | "bear" }) {
  const cls = tone === "bull" ? "text-bull" : tone === "bear" ? "text-bear" : "text-foreground";
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`mt-1 text-xl font-semibold tabular-nums ${cls}`}>{value}</div>
    </div>
  );
}

function SignalRow({ record, horizon, timezone }: { record: SignalRecord; horizon: HorizonKey; timezone: string }) {
  const outcome = record.outcomes[horizon];
  const sideTone = record.side === "BUY" ? "text-bull" : "text-bear";
  const retTone = outcome?.returnPct == null ? "text-muted-foreground" : outcome.returnPct >= 0 ? "text-bull" : "text-bear";
  return (
    <Link to="/symbol/$symbol" params={{ symbol: record.symbol }} className="block px-3 py-3 hover:bg-accent/30 transition-colors">
      <div className="grid md:grid-cols-[1.2fr_0.7fr_0.8fr_0.9fr_0.8fr_0.8fr] gap-2 items-center text-sm">
        <div>
          <div className="font-medium text-foreground">{record.symbol}</div>
          <div className="text-xs text-muted-foreground">{formatSignalTime(record.time, timezone)} · {record.interval}</div>
        </div>
        <div className={`font-semibold ${sideTone}`}>{record.side}</div>
        <div className="tabular-nums">Entry {fmtPrice(record.entryPrice)}</div>
        <div className="text-xs text-muted-foreground">S {record.signalStrength} · R {record.riskScore}</div>
        <div className="text-xs text-muted-foreground">{record.status}{record.source === "DASHBOARD_LIVE" ? " · LIVE" : ""}</div>
        <div className={`text-right tabular-nums ${retTone}`}>
          {outcome?.returnPct == null ? "未到驗證時間" : `${outcome.returnPct >= 0 ? "+" : ""}${outcome.returnPct.toFixed(2)}%`}
        </div>
      </div>
    </Link>
  );
}
