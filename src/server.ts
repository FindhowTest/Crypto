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


function twseMonthDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${y}${m}01`;
}

function normalizeTwseStockDayPayload(payload: any) {
  const fields = Array.isArray(payload?.fields) ? payload.fields : [];
  const data = Array.isArray(payload?.data) ? payload.data : [];
  return data.map((item: unknown[]) => {
    const rec: Record<string, unknown> = {};
    fields.forEach((field: string, i: number) => (rec[field] = item[i]));
    return rec;
  });
}

async function handleTwHistoryProxy(request: Request): Promise<Response | undefined> {
  const url = new URL(request.url);
  if (url.pathname !== "/api/twse/stock-history") return undefined;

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

  const stockNo = (url.searchParams.get("stockNo") ?? "").trim();
  const months = Math.max(1, Math.min(24, Number(url.searchParams.get("months") ?? 12) || 12));
  if (!/^\d{4}$/.test(stockNo)) return jsonResponse({ error: "Invalid stockNo" }, { status: 400 });

  const now = new Date();
  const rows: unknown[] = [];
  for (let i = 0; i < months; i++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const target = `https://www.twse.com.tw/exchangeReport/STOCK_DAY?response=json&date=${twseMonthDate(d)}&stockNo=${stockNo}`;
    try {
      const upstream = await fetch(target, {
        headers: { accept: "application/json,text/plain,*/*", "user-agent": "Mozilla/5.0 CryptoHunterAI/1.0" },
      });
      if (!upstream.ok) continue;
      const payload = await upstream.json();
      rows.push(...normalizeTwseStockDayPayload(payload));
    } catch {
      // 單月失敗不阻斷整體歷史資料。
    }
  }
  return jsonResponse(rows, { headers: { "cache-control": "public, max-age=1800, s-maxage=3600" } });
}

function jsonResponse(data: unknown, init?: ResponseInit) {
  const headers = new Headers(init?.headers);
  headers.set("content-type", "application/json; charset=utf-8");
  headers.set("access-control-allow-origin", "*");
  headers.set("cache-control", "public, max-age=180, s-maxage=300");
  return new Response(JSON.stringify(data), { ...init, headers });
}

async function handleTwProxy(request: Request): Promise<Response | undefined> {
  const url = new URL(request.url);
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
    const twHistoryResponse = await handleTwHistoryProxy(request);
    if (twHistoryResponse) return twHistoryResponse;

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
