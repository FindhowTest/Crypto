import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { createChart, createSeriesMarkers, CandlestickSeries, HistogramSeries, LineSeries, type IChartApi, type ISeriesApi, type UTCTimestamp } from "lightweight-charts";
import {
  getKlines, getPremium, getOpenInterest, getOIHist, getTopLongShortAccount, getGlobalLongShort, getPrice,
  fmtNum, fmtPrice,
  type Kline, type Premium, type OIHist, type LSRatio,
} from "@/lib/binance";
import { buildTradingSignal, type TradingSignal } from "@/lib/signal";
import { buildEntryDecision, buildEntryDecisionFromRecord, buildPositionPlan, type EntryDecision, type PositionPlan } from "@/lib/position";
import { autoRecordStrongSignal, calcSignalReturnPct, getSignals, makeSignalRecord, upsertSignal, type SignalRecord } from "@/lib/signalHistory";
import { generateHistoricalSignals, summarizeHistoricalSignals, type BacktestSummary } from "@/lib/backtestSignal";
import { analyzeMarketStructure, type MarketStructureResult } from "@/lib/marketStructure";

export const Route = createFileRoute("/symbol/$symbol")({
  head: ({ params }) => ({
    meta: [
      { title: `${params.symbol} · Binance 合約` },
      { name: "description", content: `${params.symbol} 即時價格、K線、資金費率、未平倉量、多空比、清算資料。` },
    ],
  }),
  component: SymbolPage,
});

const INTERVALS = ["1m", "5m", "15m", "1h", "4h", "1d"] as const;
type Interval = typeof INTERVALS[number];

interface Liq {
  s: string; S: "BUY" | "SELL"; o: string; q: string; p: string; T: number;
}

function SymbolPage() {
  const { symbol } = Route.useParams();
  const [interval, setInterval_] = useState<Interval>("15m");

  return (
    <div className="min-h-screen">
      <header className="safe-header border-b border-border bg-card/40 backdrop-blur sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center gap-3 min-h-[56px]">
          <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">← 返回</Link>
          <h1 className="text-base font-semibold tracking-tight">{symbol}</h1>
          <span className="text-xs text-muted-foreground">USDT-M 永續</span>
          <Link to="/strategy-lab" className="ml-auto text-xs text-muted-foreground hover:text-foreground">Strategy Lab</Link>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-4 grid gap-4">
        <PriceHeader symbol={symbol} />
        <SignalCard symbol={symbol} interval={interval} />
        <ActiveSignalManager symbol={symbol} />
        <BigOrderFlow symbol={symbol} />

        <section className="rounded-lg border border-border bg-card p-3">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-medium">K 線</h2>
              <p className="text-[11px] text-muted-foreground mt-0.5">歷史 BUY/SELL 是用當前週期 K 線回推的策略標記；即時強訊號會另存到 Strategy Lab 驗證。</p>
            </div>
            <div className="flex gap-1">
              {INTERVALS.map((iv) => (
                <button
                  key={iv}
                  onClick={() => setInterval_(iv)}
                  className={`px-2 py-1 text-xs rounded ${interval === iv ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground"}`}
                >{iv}</button>
              ))}
            </div>
          </div>
          <KlineChart symbol={symbol} interval={interval} />
        </section>

        <div className="grid md:grid-cols-2 gap-4">
          <FundingCard symbol={symbol} />
          <OpenInterestCard symbol={symbol} />
        </div>

        <section className="rounded-lg border border-border bg-card p-3">
          <h2 className="text-sm font-medium mb-3">多空比 (頂級交易員帳戶 / 全網)</h2>
          <LongShortChart symbol={symbol} />
        </section>

        <LeverageCard symbol={symbol} />

        <section className="rounded-lg border border-border bg-card p-3">
          <h2 className="text-sm font-medium mb-3">即時清算流 (WebSocket)</h2>
          <Liquidations symbol={symbol} />
        </section>
      </main>
    </div>
  );
}


function SignalCard({ symbol, interval }: { symbol: string; interval: Interval }) {
  const [signal, setSignal] = useState<TradingSignal | null>(null);
  const [plan, setPlan] = useState<PositionPlan | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const [klines, k5m, k15m, k1h, k4h, premium, oiHist, topLongShort, globalLongShort] = await Promise.all([
          getKlines(symbol, interval, 180),
          getKlines(symbol, "5m", 180).catch(() => []),
          getKlines(symbol, "15m", 180).catch(() => []),
          getKlines(symbol, "1h", 180).catch(() => []),
          getKlines(symbol, "4h", 180).catch(() => []),
          getPremium(symbol).catch(() => null),
          getOIHist(symbol, "5m", 96).catch(() => []),
          getTopLongShortAccount(symbol, "5m", 96).catch(() => []),
          getGlobalLongShort(symbol, "5m", 96).catch(() => []),
        ]);
        if (!alive) return;
        const nextSignal = buildTradingSignal({
          klines,
          premium,
          oiHist,
          topLongShort,
          globalLongShort,
          multiKlines: { "5m": k5m, "15m": k15m, "1h": k1h, "4h": k4h },
        });
        const nextPlan = buildPositionPlan({ symbol, klines, signal: nextSignal });
        setSignal(nextSignal);
        setPlan(nextPlan);
        const saved = autoRecordStrongSignal({ symbol, interval, signal: nextSignal, plan: nextPlan });
        if (saved.saved) setSaveMsg("已自動記錄強訊號，可到 Strategy Lab 驗證結果");
        setErr(null);
      } catch (e) {
        if (!alive) return;
        setErr((e as Error).message);
      }
    };
    tick();
    const t = window.setInterval(tick, 30000);
    return () => { alive = false; window.clearInterval(t); };
  }, [symbol, interval]);

  const tone = signal?.side === "LONG" ? "text-bull border-bull/40 bg-bull/5" : signal?.side === "SHORT" ? "text-bear border-bear/40 bg-bear/5" : "text-muted-foreground border-border bg-card";
  const badge = signal?.side === "LONG" ? "做多 / 偏多" : signal?.side === "SHORT" ? "做空 / 偏空" : "觀望";
  const saveCurrentSignal = () => {
    if (!signal || !plan) return;
    const record = makeSignalRecord({ symbol, interval, signal, plan });
    if (!record) {
      setSaveMsg("目前不是有效做多/做空訊號，未記錄");
      return;
    }
    const result = upsertSignal(record, { dedupeMinutes: 1 });
    setSaveMsg(result.saved ? "已記錄這筆訊號，可到 Strategy Lab 查看勝率" : "這個時間點已有相同方向訊號，避免重複記錄");
  };

  return (
    <section className={`rounded-lg border p-4 ${tone}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-xs text-muted-foreground mb-1">LIVE 多因子訊號 · 多週期/OI/量能 · 每 30 秒更新並符合條件自動記錄</div>
          <h2 className="text-xl font-semibold tracking-tight text-foreground">{signal ? signal.title : "訊號計算中…"}</h2>
          <p className="text-sm mt-1 text-muted-foreground">{err ? `訊號載入失敗：${err}` : signal?.summary ?? "正在讀取 K 線、OI、Funding、多空比。"}</p>
        </div>
        <div className="text-right">
          <div className={`inline-flex rounded-full px-3 py-1 text-sm font-medium ${signal?.side === "LONG" ? "bg-bull/15 text-bull" : signal?.side === "SHORT" ? "bg-bear/15 text-bear" : "bg-secondary text-muted-foreground"}`}>{badge}</div>
          <div className="mt-2 text-xs text-muted-foreground">Signal Strength</div>
          <div className="text-2xl font-semibold tabular-nums text-foreground">{signal ? `${signal.scores?.signalStrength ?? signal.confidence}%` : "—"}</div>
          <div className="text-[11px] text-muted-foreground mt-1">信心 {signal ? `${signal.confidence}%` : "—"}</div>
          <button onClick={saveCurrentSignal} disabled={!signal || !plan} className="mt-2 rounded-md border border-border bg-background/50 px-3 py-1.5 text-xs text-foreground hover:bg-accent disabled:opacity-40">
            記錄這筆訊號
          </button>
        </div>
      </div>
      {saveMsg && <div className="mt-3 rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-muted-foreground">{saveMsg}</div>}

      {signal && (
        <>
          <div className="grid sm:grid-cols-4 gap-2 mt-4 text-xs">
            <SignalMetric label="Long Score" value={signal.scores ? `${signal.scores.longScore}` : undefined} />
            <SignalMetric label="Short Score" value={signal.scores ? `${signal.scores.shortScore}` : undefined} />
            <SignalMetric label="Signal Strength" value={signal.scores ? `${signal.scores.signalStrength}` : undefined} />
            <SignalMetric label="Risk Score" value={signal.scores ? `${signal.scores.riskScore}` : undefined} />
            <SignalMetric label="Pump Score" value={signal.scores ? `${signal.scores.pumpScore}` : undefined} />
            <SignalMetric label="RSI" value={signal.metrics.rsi?.toFixed(1)} />
            <SignalMetric label="近20K漲跌" value={signal.metrics.priceChangePct != null ? `${signal.metrics.priceChangePct.toFixed(2)}%` : undefined} />
            <SignalMetric label="量能倍率" value={signal.metrics.volumeRatio != null ? `${signal.metrics.volumeRatio.toFixed(2)}x` : undefined} />
            <SignalMetric label="OI四象限" value={signal.metrics.oiPhase} />
            <SignalMetric label="OI變化" value={signal.metrics.oiChangePct != null ? `${signal.metrics.oiChangePct.toFixed(2)}%` : undefined} />
            <SignalMetric label="多空比" value={signal.metrics.longShortRatio?.toFixed(2)} />
            <SignalMetric label="多週期一致" value={signal.metrics.multiAgree != null ? `${Math.round(signal.metrics.multiAgree * 100)}%` : undefined} />
          </div>

          {signal.timeframes && <TimeframeConsensus timeframes={signal.timeframes} />}
          {signal.warnings?.length > 0 && <WarningBox warnings={signal.warnings} />}
          {plan && signal && <EntryDecisionCard decision={buildEntryDecision({ signal, plan })} />}
          {plan && <PositionPlanCard plan={plan} />}
          <div className="mt-4 grid md:grid-cols-2 gap-3">
            <div className="rounded-md bg-background/40 border border-border p-3">
              <div className="text-xs font-medium text-foreground mb-2">判斷原因</div>
              <ul className="space-y-1 text-xs text-muted-foreground list-disc pl-4">
                {signal.reasons.slice(0, 6).map((r) => <li key={r}>{r}</li>)}
              </ul>
            </div>
            <div className="rounded-md bg-background/40 border border-border p-3">
              <div className="text-xs font-medium text-foreground mb-2">風控提醒</div>
              <p className="text-xs text-muted-foreground leading-relaxed">{signal.risk}</p>
            </div>
          </div>
        </>
      )}
    </section>
  );
}




function ActiveSignalManager({ symbol }: { symbol: string }) {
  const [record, setRecord] = useState<SignalRecord | null>(null);
  const [price, setPrice] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const now = Date.now();
      const latest = getSignals()
        .filter((x) => x.symbol === symbol)
        .filter((x) => x.status === "OPEN" || x.status === "TP1" || x.status === "TP2" || x.status === "TP3")
        .filter((x) => now - x.time <= 24 * 60 * 60 * 1000)
        .sort((a, b) => b.time - a.time)[0] ?? null;
      if (!alive) return;
      setRecord(latest);
      try {
        const p = await getPrice(symbol);
        if (!alive) return;
        setPrice(parseFloat(p.price));
      } catch {
        // ignore temporary network errors
      }
    };
    load();
    const t = window.setInterval(load, 10000);
    return () => { alive = false; window.clearInterval(t); };
  }, [symbol]);

  if (!record) {
    return (
      <section className="rounded-lg border border-border bg-card p-4">
        <div className="text-xs text-muted-foreground">開單管理 · 最近 24 小時 LIVE 訊號</div>
        <h2 className="text-base font-semibold mt-1">目前沒有可管理的 LIVE 訊號</h2>
        <p className="text-xs text-muted-foreground mt-1">等圖上出現 LIVE BUY / LIVE SELL，或手動記錄訊號後，這裡會自動顯示 Entry / SL / TP 與目前該不該跑。</p>
      </section>
    );
  }

  const isBuy = record.side === "BUY";
  const current = price ?? record.entryPrice;
  const pnl = calcSignalReturnPct(record.side, record.entryPrice, current) ?? 0;
  const hitTp1 = !!record.tp1 && (isBuy ? current >= record.tp1 : current <= record.tp1);
  const hitTp2 = !!record.tp2 && (isBuy ? current >= record.tp2 : current <= record.tp2);
  const hitTp3 = !!record.tp3 && (isBuy ? current >= record.tp3 : current <= record.tp3);
  const hitSl = !!record.sl && (isBuy ? current <= record.sl : current >= record.sl);
  const sideText = isBuy ? "做多 BUY" : "做空 SELL";
  const tone = isBuy ? "text-bull border-bull/40 bg-bull/5" : "text-bear border-bear/40 bg-bear/5";
  const moveStop = hitTp2 ? "TP2 已達，可再出 30%，剩餘小倉用移動停利。" : hitTp1 ? "TP1 已達，建議先出 30%，並把停損移到進場價附近。" : "尚未到 TP1，嚴格遵守 SL，不要凹單。";
  const action = hitSl ? "已觸發 SL 條件，應該優先離場或至少大幅降倉。" : hitTp3 ? "TP3 已達，這筆單已完成主要目標，不建議再貪。" : moveStop;
  const trailingPct = Math.max(1.2, Math.min(4.5, (record.riskScore || 50) / 30));

  return (
    <section className={`rounded-lg border p-4 ${tone}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <div className="text-xs text-muted-foreground">LIVE 開單管理 · 由最近即時訊號產生</div>
          <h2 className="text-lg font-semibold tracking-tight text-foreground">{sideText} {record.grade} · 強度 {Math.round(record.signalStrength)}%</h2>
          <p className="text-xs text-muted-foreground mt-1">這區是給你開單後管理用；訊號會留在 Strategy Lab，後續可驗證 TP / SL / 15m / 1h / 4h / 24h 結果。</p>
        </div>
        <div className="text-right text-xs">
          <div className="text-muted-foreground">目前浮動</div>
          <div className={`text-2xl font-semibold tabular-nums ${pnl >= 0 ? "text-bull" : "text-bear"}`}>{pnl >= 0 ? "+" : ""}{pnl.toFixed(2)}%</div>
          <div className="text-muted-foreground mt-1">現價 {fmtPrice(current)}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-6 gap-2 text-xs">
        <SignalMetric label="Entry 參考進場" value={fmtPrice(record.entryPrice)} />
        <SignalMetric label="SL 停損" value={record.sl ? fmtPrice(record.sl) : "—"} />
        <SignalMetric label="TP1 出30%" value={record.tp1 ? fmtPrice(record.tp1) : "—"} />
        <SignalMetric label="TP2 再出30%" value={record.tp2 ? fmtPrice(record.tp2) : "—"} />
        <SignalMetric label="TP3 留小倉" value={record.tp3 ? fmtPrice(record.tp3) : "—"} />
        <SignalMetric label="狀態" value={hitSl ? "SL 風險" : hitTp3 ? "TP3 達成" : hitTp2 ? "TP2 達成" : hitTp1 ? "TP1 達成" : "持有中"} />
      </div>

      <EntryDecisionCard decision={buildEntryDecisionFromRecord({
        side: record.side,
        entryPrice: record.entryPrice,
        currentPrice: current,
        signalStrength: record.signalStrength,
        grade: record.grade,
        riskScore: record.riskScore,
        tp2: record.tp2,
        sl: record.sl,
      })} compact />

      <div className="grid md:grid-cols-2 gap-3 mt-3">
        <div className="rounded-md border border-border bg-card/40 p-3">
          <div className="text-xs font-medium text-foreground mb-2">現在該怎麼做</div>
          <ul className="space-y-1 text-xs text-muted-foreground list-disc pl-4">
            <li>{action}</li>
            <li>到 TP1 前不要加碼；到 TP1 後先收 30%，避免有賺變沒賺。</li>
            <li>若反向 LIVE 訊號出現，或大額反向單連續出現，先減倉。</li>
            <li>若已達 TP2，剩餘部位可用約 {trailingPct.toFixed(1)}% 回撤作移動停利。</li>
          </ul>
        </div>
        <div className="rounded-md border border-border bg-card/40 p-3">
          <div className="text-xs font-medium text-foreground mb-2">失效 / 風控</div>
          <ul className="space-y-1 text-xs text-muted-foreground list-disc pl-4">
            <li>跌破/突破 SL 價，不要凹單，先出場再等下一筆訊號。</li>
            <li>若 Signal Strength 後續跌破 55，代表原訊號優勢消失。</li>
            <li>垃圾幣波動大，建議用小倉位；A 級也不是保證獲利。</li>
            <li>這筆訊號來源：{record.source ?? "DETAIL"}，週期：{record.interval}。</li>
          </ul>
        </div>
      </div>
    </section>
  );
}

function TimeframeConsensus({ timeframes }: { timeframes: NonNullable<TradingSignal["timeframes"]> }) {
  return (
    <div className="mt-4 rounded-lg border border-border bg-background/40 p-3">
      <div className="text-xs font-medium text-foreground mb-2">多週期共振</div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
        {timeframes.map((tf) => {
          const tone = tf.direction === "LONG" ? "text-bull" : tf.direction === "SHORT" ? "text-bear" : "text-muted-foreground";
          return (
            <div key={tf.interval} className="rounded-md border border-border bg-card/40 px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">{tf.interval}</span>
                <span className={`font-medium ${tone}`}>{tf.direction === "LONG" ? "多" : tf.direction === "SHORT" ? "空" : "中性"}</span>
              </div>
              <div className="mt-1 text-foreground tabular-nums">Score {tf.score}</div>
              <div className="text-muted-foreground tabular-nums">RSI {tf.rsi?.toFixed(1) ?? "—"} · Vol {tf.volumeRatio?.toFixed(2) ?? "—"}x</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function WarningBox({ warnings }: { warnings: string[] }) {
  return (
    <div className="mt-4 rounded-lg border border-primary/30 bg-primary/5 p-3">
      <div className="text-xs font-medium text-foreground mb-2">降級 / 風險警示</div>
      <ul className="space-y-1 text-xs text-muted-foreground list-disc pl-4">
        {warnings.slice(0, 5).map((w) => <li key={w}>{w}</li>)}
      </ul>
    </div>
  );
}

function EntryDecisionCard({ decision, compact = false }: { decision: EntryDecision; compact?: boolean }) {
  const tone = decision.level === "OPEN_NOW"
    ? "border-bull/40 bg-bull/5 text-bull"
    : decision.level === "WAIT_PULLBACK"
      ? "border-primary/40 bg-primary/5 text-primary"
      : "border-bear/35 bg-bear/5 text-bear";
  return (
    <div className={`mt-4 rounded-lg border p-3 ${tone}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <div className="text-xs text-muted-foreground">Entry Quality · 開單決策</div>
          <h3 className="text-base font-semibold mt-1 text-foreground">{decision.title}</h3>
          <p className="text-xs text-muted-foreground mt-1">{decision.action}</p>
        </div>
        <div className="text-right text-xs">
          <div className="text-muted-foreground">方向</div>
          <div className="text-foreground font-semibold">{decision.directionText}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
        <SignalMetric label="Entry Quality" value={`${decision.entryQuality}%`} />
        <SignalMetric label="Risk Reward" value={decision.riskRewardRatio > 0 ? `${decision.riskRewardRatio.toFixed(1)}R` : "—"} />
        <SignalMetric label="是否追價" value={decision.missedMovePct > 0 ? `${decision.missedMovePct.toFixed(2)}%` : "未偏離"} />
        <SignalMetric label="建議倉位" value={decision.positionSize} />
      </div>

      {!compact && (
        <div className="grid md:grid-cols-2 gap-3 mt-3">
          <div className="rounded-md border border-border bg-card/40 p-3">
            <div className="text-xs font-medium text-foreground mb-2">為什麼可以/不可以開</div>
            <ul className="space-y-1 text-xs text-muted-foreground list-disc pl-4">
              {decision.reasons.length === 0 ? <li>目前缺少足夠優勢，不建議硬做。</li> : decision.reasons.map((x) => <li key={x}>{x}</li>)}
            </ul>
          </div>
          <div className="rounded-md border border-border bg-card/40 p-3">
            <div className="text-xs font-medium text-foreground mb-2">不要開 / 等待原因</div>
            <ul className="space-y-1 text-xs text-muted-foreground list-disc pl-4">
              {decision.warnings.length === 0 ? <li>若進場，仍須嚴格照 SL / TP；不要攤平。</li> : decision.warnings.map((x) => <li key={x}>{x}</li>)}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

function PositionPlanCard({ plan }: { plan: PositionPlan }) {
  const isLong = plan.direction === "LONG";
  const isShort = plan.direction === "SHORT";
  const tone = isLong ? "text-bull" : isShort ? "text-bear" : "text-muted-foreground";
  return (
    <div className="mt-4 rounded-lg border border-primary/30 bg-background/50 p-3">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <div className="text-xs text-muted-foreground">Position Manager · 止盈止損建議</div>
          <h3 className={`text-base font-semibold mt-1 ${tone}`}>{plan.planTitle}</h3>
          <p className="text-xs text-muted-foreground mt-1">{plan.action}</p>
        </div>
        <div className="text-right text-xs">
          <div className="text-muted-foreground">建議持有</div>
          <div className="text-foreground font-medium">{plan.holdTime}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-xs">
        <SignalMetric label="參考進場" value={fmtPrice(plan.entry)} />
        <SignalMetric label="停損 SL" value={plan.stopLoss ? fmtPrice(plan.stopLoss) : "—"} />
        <SignalMetric label="TP1 先出30%" value={plan.takeProfit1 ? fmtPrice(plan.takeProfit1) : "—"} />
        <SignalMetric label="TP2 再出30%" value={plan.takeProfit2 ? fmtPrice(plan.takeProfit2) : "—"} />
        <SignalMetric label="TP3 留小倉" value={plan.takeProfit3 ? fmtPrice(plan.takeProfit3) : "—"} />
      </div>

      <div className="grid md:grid-cols-2 gap-3 mt-3">
        <div className="rounded-md border border-border bg-card/40 p-3">
          <div className="text-xs font-medium text-foreground mb-2">什麼時候該跑</div>
          <ul className="space-y-1 text-xs text-muted-foreground list-disc pl-4">
            {plan.exitRules.map((x) => <li key={x}>{x}</li>)}
          </ul>
        </div>
        <div className="rounded-md border border-border bg-card/40 p-3 text-xs text-muted-foreground leading-relaxed">
          <div className="text-xs font-medium text-foreground mb-2">失效條件 / 風險報酬</div>
          <p>{plan.invalidation}</p>
          <p className="mt-2">{plan.riskReward}</p>
          <p className="mt-2">ATR 波動：約 {plan.atrPct.toFixed(2)}%。{plan.positionNote}</p>
        </div>
      </div>
    </div>
  );
}

function SignalMetric({ label, value }: { label: string; value?: string }) {
  return (
    <div className="rounded-md bg-background/40 border border-border px-3 py-2">
      <div className="text-muted-foreground">{label}</div>
      <div className="text-foreground font-medium tabular-nums">{value ?? "—"}</div>
    </div>
  );
}


interface AggTradeHit {
  side: "BUY" | "SELL";
  price: number;
  qty: number;
  notional: number;
  time: number;
}

function BigOrderFlow({ symbol }: { symbol: string }) {
  const [hits, setHits] = useState<AggTradeHit[]>([]);
  const [buyNotional, setBuyNotional] = useState(0);
  const [sellNotional, setSellNotional] = useState(0);
  const [threshold, setThreshold] = useState(50000);

  useEffect(() => {
    const ws = new WebSocket(`wss://fstream.binance.com/ws/${symbol.toLowerCase()}@aggTrade`);
    const windowMs = 5 * 60 * 1000;
    let bucket: AggTradeHit[] = [];
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      const price = parseFloat(d.p);
      const qty = parseFloat(d.q);
      const notional = price * qty;
      const side: "BUY" | "SELL" = d.m ? "SELL" : "BUY";
      const now = d.T || Date.now();
      if (notional < threshold) return;
      const hit: AggTradeHit = { side, price, qty, notional, time: now };
      bucket = [hit, ...bucket.filter((x) => now - x.time <= windowMs)].slice(0, 100);
      setHits(bucket.slice(0, 30));
      setBuyNotional(bucket.filter((x) => x.side === "BUY").reduce((sum, x) => sum + x.notional, 0));
      setSellNotional(bucket.filter((x) => x.side === "SELL").reduce((sum, x) => sum + x.notional, 0));
    };
    return () => ws.close();
  }, [symbol, threshold]);

  const total = buyNotional + sellNotional;
  const pressure = total === 0 ? 0 : ((buyNotional - sellNotional) / total) * 100;
  const conclusion = pressure > 30 ? "大額買單連續進場" : pressure < -30 ? "大額賣單壓力較重" : "大單多空尚未明顯失衡";
  const tone = pressure > 30 ? "text-bull" : pressure < -30 ? "text-bear" : "text-muted-foreground";

  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <h2 className="text-sm font-medium">大額買賣單監測</h2>
          <p className="text-xs text-muted-foreground mt-1">使用 Binance Futures aggTrade WebSocket，依 taker 方向判斷主動買入或主動賣出。</p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="text-muted-foreground">門檻 USDT</span>
          <select value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} className="bg-input border border-border rounded px-2 py-1">
            <option value={10000}>10K</option>
            <option value={30000}>30K</option>
            <option value={50000}>50K</option>
            <option value={100000}>100K</option>
            <option value={250000}>250K</option>
            <option value={500000}>500K</option>
          </select>
        </div>
      </div>
      <div className="grid sm:grid-cols-4 gap-2 text-xs mb-3">
        <SignalMetric label="近5分買單" value={`$${fmtNum(buyNotional)}`} />
        <SignalMetric label="近5分賣單" value={`$${fmtNum(sellNotional)}`} />
        <SignalMetric label="買賣壓力" value={`${pressure.toFixed(1)}%`} />
        <SignalMetric label="結論" value={conclusion} />
      </div>
      <div className={`text-xs mb-3 ${tone}`}>{conclusion}。這可以提早捕捉掃單，但仍要搭配 OI / Funding / K 線確認，避免假拉盤。</div>
      {hits.length === 0 ? (
        <div className="text-xs text-muted-foreground py-4 text-center">等待大額成交事件…</div>
      ) : (
        <div className="text-xs divide-y divide-border max-h-64 overflow-auto">
          {hits.map((h, idx) => (
            <div key={`${h.time}-${idx}`} className="grid grid-cols-5 gap-2 py-1.5 tabular-nums">
              <span className="text-muted-foreground">{new Date(h.time).toLocaleTimeString()}</span>
              <span className={h.side === "BUY" ? "text-bull" : "text-bear"}>{h.side === "BUY" ? "主動買入" : "主動賣出"}</span>
              <span className="text-right">{fmtPrice(h.price)}</span>
              <span className="text-right">{fmtNum(h.qty)}</span>
              <span className="text-right">${fmtNum(h.notional)}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function PriceHeader({ symbol }: { symbol: string }) {
  const [p, setP] = useState<number | null>(null);
  const prevRef = useRef<number | null>(null);
  const [dir, setDir] = useState<"up" | "down" | "flat">("flat");
  useEffect(() => {
    let alive = true;
    const update = (next: number) => {
      const prev = prevRef.current;
      if (prev != null) setDir(next > prev ? "up" : next < prev ? "down" : "flat");
      prevRef.current = next;
      setP(next);
    };
    const ws = new WebSocket(`wss://fstream.binance.com/ws/${symbol.toLowerCase()}@ticker`);
    ws.onmessage = (m) => { if (alive) update(parseFloat(JSON.parse(m.data).c)); };
    getPrice(symbol).then((r) => alive && update(parseFloat(r.price))).catch(() => {});
    return () => { alive = false; ws.close(); };
  }, [symbol]);
  const cls = dir === "up" ? "text-bull" : dir === "down" ? "text-bear" : "text-foreground";
  return (
    <section className="rounded-lg border border-border bg-card px-4 py-3 flex items-baseline gap-3">
      <div className="text-xs text-muted-foreground">最新價</div>
      <div className={`text-2xl font-semibold tabular-nums ${cls}`}>{p != null ? fmtPrice(p) : "—"}</div>
    </section>
  );
}

function intervalToMs(interval: string) {
  const m = interval.match(/^(\d+)([mhd])$/);
  if (!m) return 60 * 1000;
  const n = Number(m[1]);
  const unit = m[2];
  if (unit === "m") return n * 60 * 1000;
  if (unit === "h") return n * 60 * 60 * 1000;
  return n * 24 * 60 * 60 * 1000;
}

function alignToCandleTime(ts: number, interval: string): UTCTimestamp {
  const ms = intervalToMs(interval);
  return Math.floor(Math.floor(ts / ms) * ms / 1000) as UTCTimestamp;
}

function KlineChart({ symbol, interval }: { symbol: string; interval: Interval }) {
  const ref = useRef<HTMLDivElement>(null);
  const [summary, setSummary] = useState<BacktestSummary | null>(null);
  const [structure, setStructure] = useState<MarketStructureResult | null>(null);
  useEffect(() => {
    if (!ref.current) return;
    const chart: IChartApi = createChart(ref.current, {
      layout: { background: { color: "transparent" }, textColor: "#9aa3b2", fontSize: 11 },
      grid: { vertLines: { color: "rgba(255,255,255,0.04)" }, horzLines: { color: "rgba(255,255,255,0.04)" } },
      rightPriceScale: { borderColor: "rgba(255,255,255,0.08)" },
      timeScale: { borderColor: "rgba(255,255,255,0.08)", timeVisible: true, secondsVisible: false },
      crosshair: { mode: 1 },
      autoSize: true,
      height: 400,
    });
    const candles: ISeriesApi<"Candlestick"> = chart.addSeries(CandlestickSeries, {
      upColor: "#22c55e", downColor: "#ef4444", borderVisible: false, wickUpColor: "#22c55e", wickDownColor: "#ef4444",
    });
    const channelUpper = chart.addSeries(LineSeries, { color: "#60a5fa", lineWidth: 1, lineStyle: 2 as any, title: "通道上緣" });
    const channelLower = chart.addSeries(LineSeries, { color: "#60a5fa", lineWidth: 1, lineStyle: 2 as any, title: "通道下緣" });
    const vol: ISeriesApi<"Histogram"> = chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" }, priceScaleId: "",
    });
    vol.priceScale().applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
    const markerApi = createSeriesMarkers(candles, [] as any);

    let alive = true;
    let ws: WebSocket | null = null;
    let markerTimer: number | undefined;
    (async () => {
      const ks: Kline[] = await getKlines(symbol, interval, 500);
      if (!alive) return;
      candles.setData(ks.map((k) => ({ time: (k.openTime / 1000) as UTCTimestamp, open: k.open, high: k.high, low: k.low, close: k.close })));
      vol.setData(ks.map((k) => ({ time: (k.openTime / 1000) as UTCTimestamp, value: k.volume, color: k.close >= k.open ? "rgba(34,197,94,0.5)" : "rgba(239,68,68,0.5)" })));
      const historicalSignals = generateHistoricalSignals(ks, interval);
      setSummary(summarizeHistoricalSignals(historicalSignals));
      const ms = analyzeMarketStructure(ks, 180);
      setStructure(ms);
      const firstCandleTime = (ks[0]?.openTime / 1000) as UTCTimestamp;
      const lastCandleTime = (ks[ks.length - 1]?.openTime / 1000) as UTCTimestamp;
      const priceLines: any[] = [];
      const addPriceLine = (price: number | undefined, color: string, title: string, style: number = 2) => {
        if (!price || !Number.isFinite(price)) return;
        priceLines.push(candles.createPriceLine({ price, color, lineWidth: 1, lineStyle: style as any, axisLabelVisible: true, title } as any));
      };
      addPriceLine(ms.profile.poc, "#f59e0b", "POC 交易密集價", 0);
      addPriceLine(ms.profile.vah, "#eab308", "VAH 密集區上緣");
      addPriceLine(ms.profile.val, "#eab308", "VAL 密集區下緣");
      for (const z of ms.supports.slice(0, 2)) addPriceLine(z.price, "#22c55e", `支撐 ${z.touches ?? ""}`);
      for (const z of ms.resistances.slice(0, 2)) addPriceLine(z.price, "#ef4444", `阻力 ${z.touches ?? ""}`);
      if (ms.channel.upperStart && ms.channel.upperEnd && Number.isFinite(ms.channel.upperStart) && Number.isFinite(ms.channel.upperEnd)) {
        channelUpper.setData([{ time: firstCandleTime, value: ms.channel.upperStart }, { time: lastCandleTime, value: ms.channel.upperEnd }]);
      }
      if (ms.channel.lowerStart && ms.channel.lowerEnd && Number.isFinite(ms.channel.lowerStart) && Number.isFinite(ms.channel.lowerEnd)) {
        channelLower.setData([{ time: firstCandleTime, value: ms.channel.lowerStart }, { time: lastCandleTime, value: ms.channel.lowerEnd }]);
      }

      const applyMarkers = () => {
        const firstTime = ks[0]?.openTime ?? 0;
        const lastTime = (ks[ks.length - 1]?.openTime ?? Date.now()) + intervalToMs(interval);
        const records = getSignals()
          .filter((r) => r.symbol === symbol && (r.interval === interval || r.interval === "LIVE"))
          .filter((r) => r.time >= firstTime && r.time <= lastTime);

        const historicalMarkers = historicalSignals.slice(-160).map((r) => ({
          time: (r.signalTime / 1000) as UTCTimestamp,
          position: r.side === "BUY" ? "belowBar" : "aboveBar",
          color: r.side === "BUY" ? "#22c55e" : "#ef4444",
          shape: r.side === "BUY" ? "arrowUp" : "arrowDown",
          text: `${r.side} ${r.grade} ${Math.round(r.signalStrength)}`,
        }));

        const liveMarkers = records.slice(0, 80).map((r) => ({
          time: alignToCandleTime(r.time, interval),
          position: r.side === "BUY" ? "belowBar" : "aboveBar",
          color: r.side === "BUY" ? "#86efac" : "#fca5a5",
          shape: r.side === "BUY" ? "arrowUp" : "arrowDown",
          text: `LIVE ${r.side} ${Math.round(r.signalStrength)}`,
        }));

        const markers = [...historicalMarkers, ...liveMarkers]
          .sort((a, b) => Number(a.time) - Number(b.time));

        markerApi.setMarkers(markers as any);
      };
      applyMarkers();
      markerTimer = window.setInterval(applyMarkers, 15000);

      ws = new WebSocket(`wss://fstream.binance.com/ws/${symbol.toLowerCase()}@kline_${interval}`);
      ws.onmessage = (m) => {
        const k = JSON.parse(m.data).k;
        const t = (k.t / 1000) as UTCTimestamp;
        candles.update({ time: t, open: +k.o, high: +k.h, low: +k.l, close: +k.c });
        vol.update({ time: t, value: +k.v, color: +k.c >= +k.o ? "rgba(34,197,94,0.5)" : "rgba(239,68,68,0.5)" });
      };
    })().catch(() => {});

    return () => { alive = false; if (markerTimer) window.clearInterval(markerTimer); ws?.close(); chart.remove(); };
  }, [symbol, interval]);
  return (
    <div>
      <div ref={ref} className="w-full h-[400px]" />
      <div className="mt-3 grid grid-cols-2 md:grid-cols-6 gap-2 text-xs">
        <SignalMetric label="歷史訊號" value={summary ? `${summary.total}` : "—"} />
        <SignalMetric label="BUY / SELL" value={summary ? `${summary.buy} / ${summary.sell}` : "—"} />
        <SignalMetric label="TP達成率" value={summary ? `${summary.tp1Rate.toFixed(0)}%` : "—"} />
        <SignalMetric label="SL觸發率" value={summary ? `${summary.slRate.toFixed(0)}%` : "—"} />
        <SignalMetric label="平均順向幅度" value={summary ? `${summary.avgReturn.toFixed(2)}%` : "—"} />
        <SignalMetric label="最近訊號" value={summary?.lastSignal ? `${summary.lastSignal.side} ${summary.lastSignal.grade}` : "—"} />
      </div>
      {structure && <MarketStructurePanel structure={structure} />}
      <p className="mt-2 text-[11px] text-muted-foreground leading-relaxed">
        圖上的 BUY/SELL 是「歷史回測標記」：只使用該根 K 線以前的價格與量能計算。新增圖層包含 POC/VAH/VAL 交易密集區、強支撐/阻力，以及目前週期的上升/下降通道，可協助判斷是否已追高/追空。
      </p>
    </div>
  );
}

function MarketStructurePanel({ structure }: { structure: MarketStructureResult }) {
  const locText = structure.location === "ABOVE_VALUE" ? "站上密集區" : structure.location === "BELOW_VALUE" ? "跌破密集區" : "密集區內震盪";
  const locTone = structure.location === "ABOVE_VALUE" ? "text-bull" : structure.location === "BELOW_VALUE" ? "text-bear" : "text-muted-foreground";
  return (
    <div className="mt-3 rounded-lg border border-border bg-background/40 p-3">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <div className="text-xs font-medium text-foreground">📊 結構圖層 / 交易密集區</div>
          <div className="text-[11px] text-muted-foreground mt-1">{structure.summary}</div>
        </div>
        <div className={`text-xs font-semibold ${locTone}`}>{locText}</div>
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
      {structure.warnings.length > 0 && (
        <div className="mt-3 rounded-md border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-[11px] text-muted-foreground">
          {structure.warnings.slice(0, 3).map((w) => <div key={w}>⚠ {w}</div>)}
        </div>
      )}
    </div>
  );
}

function FundingCard({ symbol }: { symbol: string }) {
  const [p, setP] = useState<Premium | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    let alive = true;
    const tick = () => getPremium(symbol).then((d) => alive && setP(d)).catch(() => {});
    tick();
    const i = window.setInterval(tick, 10000);
    const n = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { alive = false; window.clearInterval(i); window.clearInterval(n); };
  }, [symbol]);
  const fr = p ? parseFloat(p.lastFundingRate) * 100 : 0;
  const remain = p ? Math.max(0, p.nextFundingTime - now) : 0;
  const hh = Math.floor(remain / 3600000), mm = Math.floor((remain % 3600000) / 60000), ss = Math.floor((remain % 60000) / 1000);
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <h2 className="text-sm font-medium mb-3">資金費率 / 標記價</h2>
      {!p ? <div className="text-muted-foreground text-sm">載入中…</div> : (
        <div className="grid grid-cols-2 gap-3 text-sm">
          <Stat label="當前費率" value={(fr >= 0 ? "+" : "") + fr.toFixed(4) + "%"} tone={fr >= 0 ? "bull" : "bear"} />
          <Stat label="下次結算" value={`${String(hh).padStart(2,"0")}:${String(mm).padStart(2,"0")}:${String(ss).padStart(2,"0")}`} />
          <Stat label="標記價" value={fmtPrice(p.markPrice)} />
          <Stat label="指數價" value={fmtPrice(p.indexPrice)} />
        </div>
      )}
    </div>
  );
}

function OpenInterestCard({ symbol }: { symbol: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [oi, setOI] = useState<{ now: string; value: string } | null>(null);
  useEffect(() => {
    if (!ref.current) return;
    const chart = createChart(ref.current, {
      layout: { background: { color: "transparent" }, textColor: "#9aa3b2", fontSize: 10 },
      grid: { vertLines: { color: "rgba(255,255,255,0.04)" }, horzLines: { color: "rgba(255,255,255,0.04)" } },
      rightPriceScale: { borderColor: "rgba(255,255,255,0.08)" },
      timeScale: { borderColor: "rgba(255,255,255,0.08)", timeVisible: true, secondsVisible: false },
      autoSize: true, height: 200,
    });
    const line = chart.addSeries(LineSeries, { color: "#eab308", lineWidth: 2 });
    let alive = true;
    (async () => {
      const [hist, cur] = await Promise.all([getOIHist(symbol, "5m", 96), getOpenInterest(symbol)]);
      if (!alive) return;
      line.setData(hist.map((h: OIHist) => ({ time: (h.timestamp / 1000) as UTCTimestamp, value: parseFloat(h.sumOpenInterest) })));
      const last = hist[hist.length - 1];
      setOI({ now: cur.openInterest, value: last?.sumOpenInterestValue ?? "0" });
    })().catch(() => {});
    return () => { alive = false; chart.remove(); };
  }, [symbol]);
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <div className="flex items-baseline justify-between mb-2">
        <h2 className="text-sm font-medium">未平倉量 (OI)</h2>
        {oi && (
          <div className="text-xs text-muted-foreground">
            <span className="text-foreground tabular-nums">{fmtNum(oi.now)}</span>
            <span className="ml-2">≈ ${fmtNum(oi.value)}</span>
          </div>
        )}
      </div>
      <div ref={ref} className="w-full h-[200px]" />
    </div>
  );
}

function LongShortChart({ symbol }: { symbol: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [latest, setLatest] = useState<{ top?: LSRatio; global?: LSRatio } | null>(null);
  useEffect(() => {
    if (!ref.current) return;
    const chart = createChart(ref.current, {
      layout: { background: { color: "transparent" }, textColor: "#9aa3b2", fontSize: 10 },
      grid: { vertLines: { color: "rgba(255,255,255,0.04)" }, horzLines: { color: "rgba(255,255,255,0.04)" } },
      rightPriceScale: { borderColor: "rgba(255,255,255,0.08)" },
      timeScale: { borderColor: "rgba(255,255,255,0.08)", timeVisible: true, secondsVisible: false },
      autoSize: true, height: 220,
    });
    const top = chart.addSeries(LineSeries, { color: "#3b82f6", lineWidth: 2, title: "頂級交易員" });
    const glb = chart.addSeries(LineSeries, { color: "#a855f7", lineWidth: 2, title: "全網" });
    let alive = true;
    (async () => {
      const [t, g] = await Promise.all([getTopLongShortAccount(symbol), getGlobalLongShort(symbol)]);
      if (!alive) return;
      top.setData(t.map((d) => ({ time: (d.timestamp / 1000) as UTCTimestamp, value: parseFloat(d.longShortRatio) })));
      glb.setData(g.map((d) => ({ time: (d.timestamp / 1000) as UTCTimestamp, value: parseFloat(d.longShortRatio) })));
      setLatest({ top: t[t.length - 1], global: g[g.length - 1] });
    })().catch(() => {});
    return () => { alive = false; chart.remove(); };
  }, [symbol]);
  return (
    <>
      {latest && (
        <div className="flex gap-4 text-xs mb-2">
          <div><span className="text-[#3b82f6]">●</span> 頂級交易員 <span className="tabular-nums">{latest.top ? parseFloat(latest.top.longShortRatio).toFixed(3) : "-"}</span></div>
          <div><span className="text-[#a855f7]">●</span> 全網 <span className="tabular-nums">{latest.global ? parseFloat(latest.global.longShortRatio).toFixed(3) : "-"}</span></div>
        </div>
      )}
      <div ref={ref} className="w-full h-[220px]" />
    </>
  );
}

function LeverageCard({ symbol }: { symbol: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <h2 className="text-sm font-medium mb-2">槓桿資訊</h2>
      <p className="text-xs text-muted-foreground">
        Binance 的槓桿階梯 (leverageBracket) 屬於私有 API,需要 API Key 簽章才能取得個別合約的最大槓桿與維持保證金率。本應用為純行情監控,未連接帳戶,故此區僅作說明。
        合約預設最大槓桿通常為 20x–125x,實際以 Binance 介面為準。
      </p>
    </div>
  );
}

function Liquidations({ symbol }: { symbol: string }) {
  const [items, setItems] = useState<Liq[]>([]);
  useEffect(() => {
    const ws = new WebSocket(`wss://fstream.binance.com/ws/${symbol.toLowerCase()}@forceOrder`);
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      const o = d.o;
      setItems((prev) => [{ s: o.s, S: o.S, o: o.o, q: o.q, p: o.p, T: o.T }, ...prev].slice(0, 30));
    };
    return () => ws.close();
  }, [symbol]);
  const totalLong = useMemo(() => items.filter((i) => i.S === "SELL").reduce((s, i) => s + parseFloat(i.q) * parseFloat(i.p), 0), [items]);
  const totalShort = useMemo(() => items.filter((i) => i.S === "BUY").reduce((s, i) => s + parseFloat(i.q) * parseFloat(i.p), 0), [items]);
  return (
    <div>
      <div className="flex gap-4 text-xs mb-3">
        <div>多單爆倉 <span className="text-bear tabular-nums">${fmtNum(totalLong)}</span></div>
        <div>空單爆倉 <span className="text-bull tabular-nums">${fmtNum(totalShort)}</span></div>
        <div className="text-muted-foreground ml-auto">最近 30 筆</div>
      </div>
      {items.length === 0 ? (
        <div className="text-xs text-muted-foreground py-4 text-center">等待清算事件…</div>
      ) : (
        <div className="text-xs divide-y divide-border max-h-64 overflow-auto">
          {items.map((i, idx) => {
            const side = i.S === "SELL" ? "多單" : "空單";
            const tone = i.S === "SELL" ? "text-bear" : "text-bull";
            const val = parseFloat(i.q) * parseFloat(i.p);
            return (
              <div key={idx} className="grid grid-cols-4 gap-2 py-1.5 tabular-nums">
                <span className="text-muted-foreground">{new Date(i.T).toLocaleTimeString()}</span>
                <span className={tone}>{side}清算</span>
                <span className="text-right">{fmtPrice(i.p)}</span>
                <span className="text-right">${fmtNum(val)}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "bull" | "bear" }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`tabular-nums font-medium ${tone === "bull" ? "text-bull" : tone === "bear" ? "text-bear" : ""}`}>{value}</div>
    </div>
  );
}
