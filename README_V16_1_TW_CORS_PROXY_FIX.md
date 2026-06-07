# V16.1 台股 CORS Proxy 修正版

## 修正內容

台股分頁原本在瀏覽器前端直接呼叫：

- `https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL`
- `https://www.tpex.org.tw/openapi/v1/tpex_mainboard_daily_close_quotes`
- `https://openapi.twse.com.tw/v1/exchangeReport/TWT38U`

瀏覽器會被 TWSE / TPEx 的 CORS 擋掉，造成台股頁面完全沒有資料。

本版改成：

```text
前端 /tw-stocks
  ↓
fetch('/api/twse/stocks')
fetch('/api/tpex/stocks')
fetch('/api/twse/institutions')
  ↓
Cloudflare Worker server.ts 代理抓 TWSE / TPEx
  ↓
回傳同源 JSON 給前端
```

## 新增 Proxy API

- `/api/twse/stocks`
- `/api/tpex/stocks`
- `/api/twse/institutions`

## 部署設定

Cloudflare Workers Git Integration：

```bash
Build command:
npm install --legacy-peer-deps --no-audit --no-fund && npm run build

Deploy command:
npx wrangler deploy

NODE_VERSION:
22.16.0
```

## 本機測試

```bash
npm install --legacy-peer-deps --no-audit --no-fund
npm run dev
```

打開 `/tw-stocks`，Console 不應再出現 TWSE / TPEx CORS 錯誤。

