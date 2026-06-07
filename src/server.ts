import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

const TW_PROXY_TARGETS: Record<string, string> = {
  "/api/twse/stocks": "https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL",
  "/api/tpex/stocks": "https://www.tpex.org.tw/openapi/v1/tpex_mainboard_daily_close_quotes",
  "/api/twse/institutions": "https://openapi.twse.com.tw/v1/exchangeReport/TWT38U",
};

function jsonResponse(data: unknown, init?: ResponseInit) {
  const headers = new Headers(init?.headers);
  headers.set("content-type", "application/json; charset=utf-8");
  headers.set("access-control-allow-origin", "*");
  headers.set("cache-control", "public, max-age=180, s-maxage=300");
  return new Response(JSON.stringify(data), { ...init, headers });
}


function formatTwseDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  return `${y}${m}01`;
}

function formatTpexMonth(d: Date): string {
  const roc = d.getFullYear() - 1911;
  const m = String(d.getMonth() + 1).padStart(2, "0");
  return `${roc}/${m}`;
}

function parseRocDate(value: unknown): string | null {
  const raw = String(value ?? "").trim();
  const m = raw.match(/^(\d{2,3})[\/年](\d{1,2})[\/月](\d{1,2})/);
  if (!m) return null;
  const y = Number(m[1]) + 1911;
  const mm = String(Number(m[2])).padStart(2, "0");
  const dd = String(Number(m[3])).padStart(2, "0");
  return `${y}-${mm}-${dd}`;
}

function parseNum(value: unknown): number {
  const n = Number(String(value ?? "").replace(/,/g, "").replace(/X/g, "").trim());
  return Number.isFinite(n) ? n : 0;
}

async function fetchTextJson(url: string): Promise<any> {
  const upstream = await fetch(url, {
    headers: {
      accept: "application/json,text/plain,*/*",
      "user-agent": "Mozilla/5.0 CryptoHunterAI/1.0",
    },
  });
  const text = await upstream.text();
  if (!upstream.ok) throw new Error(`upstream ${upstream.status}: ${text.slice(0, 200)}`);
  return JSON.parse(text);
}

async function handleTwStockHistory(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const stockNo = (url.searchParams.get("stockNo") || url.searchParams.get("code") || "").trim();
  const market = (url.searchParams.get("market") || "上市").trim();
  const months = Math.max(3, Math.min(36, Number(url.searchParams.get("months") || 18)));
  if (!/^\d{4}$/.test(stockNo)) {
    return jsonResponse({ error: "stockNo must be a 4 digit Taiwan stock code" }, { status: 400 });
  }

  const now = new Date();
  const targets: Date[] = [];
  for (let i = 0; i < months; i += 1) {
    targets.push(new Date(now.getFullYear(), now.getMonth() - i, 1));
  }

  const rows: Array<{ date: string; time: number; open: number; high: number; low: number; close: number; volume: number; tradeValue: number; transactions: number; change: number }> = [];
  const errors: string[] = [];

  for (const d of targets) {
    try {
      if (market.includes("上櫃")) {
        const tpexUrl = `https://www.tpex.org.tw/web/stock/aftertrading/daily_trading_info/st43_result.php?d=${formatTpexMonth(d)}&stkno=${stockNo}`;
        const data = await fetchTextJson(tpexUrl);
        const list = Array.isArray(data?.aaData) ? data.aaData : Array.isArray(data?.data) ? data.data : [];
        for (const r of list) {
          if (!Array.isArray(r)) continue;
          const date = parseRocDate(r[0]);
          if (!date) continue;
          const open = parseNum(r[4]);
          const high = parseNum(r[5]);
          const low = parseNum(r[6]);
          const close = parseNum(r[2] || r[7]);
          if (close <= 0) continue;
          rows.push({ date, time: Math.floor(new Date(date + "T00:00:00+08:00").getTime() / 1000), open: open || close, high: high || close, low: low || close, close, volume: parseNum(r[8] || r[1]), tradeValue: parseNum(r[9]), transactions: parseNum(r[10]), change: parseNum(r[3]) });
        }
      } else {
        const twseUrl = `https://www.twse.com.tw/rwd/zh/afterTrading/STOCK_DAY?date=${formatTwseDate(d)}&stockNo=${stockNo}&response=json`;
        const data = await fetchTextJson(twseUrl);
        const list = Array.isArray(data?.data) ? data.data : [];
        for (const r of list) {
          if (!Array.isArray(r)) continue;
          const date = parseRocDate(r[0]);
          if (!date) continue;
          const open = parseNum(r[3]);
          const high = parseNum(r[4]);
          const low = parseNum(r[5]);
          const close = parseNum(r[6]);
          if (close <= 0) continue;
          rows.push({ date, time: Math.floor(new Date(date + "T00:00:00+08:00").getTime() / 1000), open, high, low, close, volume: parseNum(r[1]), tradeValue: parseNum(r[2]), transactions: parseNum(r[8]), change: parseNum(r[7]) });
        }
      }
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e));
    }
  }

  const unique = new Map<string, typeof rows[number]>();
  for (const r of rows) unique.set(r.date, r);
  const sorted = [...unique.values()].sort((a, b) => a.time - b.time);
  return jsonResponse({ stockNo, market, candles: sorted, errors: errors.slice(0, 3) });
}

async function handleTwProxy(request: Request): Promise<Response | undefined> {
  const url = new URL(request.url);
  if (url.pathname === "/api/twse/stock-history") return await handleTwStockHistory(request);

  const target = TW_PROXY_TARGETS[url.pathname];
  if (!target) return undefined;

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "GET, OPTIONS",
        "access-control-allow-headers": "content-type",
        "access-control-max-age": "86400",
      },
    });
  }

  if (request.method !== "GET") {
    return jsonResponse({ error: "Method not allowed" }, { status: 405 });
  }

  try {
    const upstream = await fetch(target, {
      headers: {
        accept: "application/json,text/plain,*/*",
        "user-agent": "Mozilla/5.0 CryptoHunterAI/1.0",
      },
    });

    const text = await upstream.text();
    if (!upstream.ok) {
      return jsonResponse(
        { error: "TW data source failed", status: upstream.status, body: text.slice(0, 500) },
        { status: upstream.status },
      );
    }

    try {
      return jsonResponse(JSON.parse(text));
    } catch {
      return jsonResponse({ error: "TW data source returned non-json", body: text.slice(0, 500) }, { status: 502 });
    }
  } catch (error) {
    return jsonResponse({ error: error instanceof Error ? error.message : String(error) }, { status: 502 });
  }
}


async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!body.includes('"unhandled":true') || !body.includes('"message":"HTTPError"')) {
    return response;
  }

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    const twProxyResponse = await handleTwProxy(request);
    if (twProxyResponse) return twProxyResponse;

    try {
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response);
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
