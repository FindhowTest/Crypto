# Crypto Hunter AI v8 - LIVE Signal Dashboard

這版新增主表 LIVE 即時訊號榜：

- 主表每 5 秒掃描全部 Binance USDT-M 合約
- 符合條件才顯示 BUY / SELL
- 條件：Signal Strength >= 68、Risk Score <= 82、方向不是 NEUTRAL
- 出現的即時訊號會自動存入 localStorage
- Strategy Lab 會用 15m / 1h / 4h / 24h 自動驗證後續結果
- 幣種 K 線圖會顯示 LIVE 標記與歷史回測標記
- 支援訊號顯示時區選擇，預設依瀏覽器時區，常用台灣 Asia/Taipei

## 重要觀念

歷史 BUY/SELL：用過去 K 線回推策略，用來看策略過去表現。

LIVE BUY/SELL：你正在開著 App 時，主表掃描到符合條件的即時訊號，會自動存入 Strategy Lab，之後才會變成你的歷史驗證資料。

## 安裝與執行

```bash
npm install --legacy-peer-deps --no-audit --no-fund
npm run dev
```

## Build

```bash
npm run build
```

## Cloudflare Worker 部署

這個專案是 TanStack Start + Nitro，不是普通 Vite dist 靜態站。

Build command：

```bash
npm install --legacy-peer-deps --no-audit --no-fund && npm run build
```

Deploy command：

```bash
npx nitro deploy --prebuilt
```

建議 Node：>=22.12.0
