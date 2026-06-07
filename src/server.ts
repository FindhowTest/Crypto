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
