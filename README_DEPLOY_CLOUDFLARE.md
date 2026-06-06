# Crypto Heartbeat Pro - Cloudflare 部署版

## 本版新增

- 首頁：大額買賣單雷達
  - 監控成交額前 18 個 USDT-M 合約
  - 使用 Binance Futures `aggTrade` WebSocket
  - BTC/ETH 單筆約 250K USDT 以上列入；其他合約約 60K USDT 以上列入
  - 顯示近 3 分鐘大額買單 / 賣單壓力

- 合約明細頁：大額買賣單監測
  - 可調整門檻：10K / 30K / 50K / 100K / 250K / 500K USDT
  - 顯示近 5 分鐘主動買入、主動賣出、買賣壓力

- AI 規則訊號加強
  - Long Score
  - Short Score
  - Risk Score
  - RSI、量能倍率、OI 變化、Funding、多空比

> 注意：這是行情輔助工具，不是保證獲利或自動下單系統。

## 本機執行

```bash
npm install --legacy-peer-deps
npm run dev
```

開啟：

```text
http://localhost:5173
```

## Build 測試

```bash
npm run build
```

## Cloudflare 部署

第一次先登入：

```bash
npx wrangler login
```

部署：

```bash
npm run deploy:cloudflare
```

或：

```bash
npm run build
npx nitro deploy --prebuilt
```

## 常見錯誤

### 'vite' 不是內部或外部命令

代表套件還沒裝成功，請執行：

```bash
npm install --legacy-peer-deps
```

### Node 版本太舊

建議使用 Node.js 20 LTS 或以上。
