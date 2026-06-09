# Hunter AI V22 — Watchlist / Prediction Candle / Exit Engine

這版以 `Crypto-115-signal-verify` 為基底整理，不推翻原本架構。

## 新增重點

### 1. My Watchlist AI 自選幣追蹤
- 每個幣卡片與全市場表格都可以點 `☆ / ★` 加入自選。
- 自選清單存在瀏覽器 `localStorage`。
- 自選區會顯示：Trade Grade、Current State、Next State、Smart、NMS、RS、Exit Risk。

### 2. Exit Engine 出場風險
新增 `Exit Risk`：
- SAFE：安全抱
- WATCH：開始注意
- REDUCE：建議減碼
- EXIT：高風險，建議出場

判斷來源：
- Weakening transition probability
- 巨量 / 漲幅後動能衰退
- Funding 過熱
- RS 轉弱
- State = Weakening

### 3. Prediction Candle 預測K線雛形
在 Coin Deep Dive 裡新增 `未來 1H 預測區間`：
- 上漲機率
- 盤整機率
- 下跌機率
- 預測高點 H
- 最可能價格 M
- 預測低點 L

注意：這不是保證走勢，是用 1H MTF + NMS + 24h 波動估算的交易輔助。

### 4. Dashboard 整理
首頁保留：
- BTC Market Regime
- Sector Rotation
- 今日前三機會
- 我的自選幣方向
- Entry / Setup / Smart Money / Watchlist
- 開單計畫
- 全市場掃描
- Coin Deep Dive

## 建議操作

1. 先看 BTC Regime：Bull / Range 可積極，Bear / Panic 保守。
2. 看「今日前三機會」：A / A+ 才考慮開單。
3. Smart Money 是起漲前觀察，不是直接追價。
4. 將你關注的幣加入自選。
5. 點進 Coin Deep Dive 看 Prediction Candle 與 Exit Risk。
6. 持倉時 Exit Risk > 70 建議減碼，> 85 建議出場。

## Build 驗證

已實際執行：

```bash
npm install --legacy-peer-deps --no-audit --no-fund
npm run build
```

Build 成功。

## Cloudflare Workers 設定

本專案 build 產物為：

```text
dist/server/server.js
dist/client/
```

`wrangler.jsonc` 應使用：

```json
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "predictive-pulse",
  "compatibility_date": "2026-06-08",
  "compatibility_flags": ["nodejs_compat"],
  "main": "./dist/server/server.js",
  "assets": {
    "directory": "./dist/client"
  }
}
```
