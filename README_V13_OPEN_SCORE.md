# Crypto Hunter AI V13 - 首頁可直接開單 / Open Score

本版以 v12-entry-quality 為基底，新增首頁第一區塊：

## ⭐ 可直接開單｜Open Score 排行

首頁直接列出符合開單條件的標的，不需要一個一個點進去。

顯示內容：
- Open Score
- BUY / SELL 方向
- Signal Strength
- Entry Quality
- 成功率估計
- RR 風報比
- Entry / SL / TP1 / TP2
- 建議倉位
- 訊號年齡

篩選條件：
- Open Score >= 82
- Signal Strength >= 86
- Entry Quality >= 76
- RR >= 2.3R
- Risk <= 70

沒有標的出現時，代表目前沒有高品質單，不建議硬開。

## 🟡 等回踩/反彈

方向有訊號，但 Entry Quality 或 RR 還沒到可直接開單的標準。
這區只做觀察，不建議立刻追價。

## 操作原則

- 只考慮「⭐ 可直接開單」區塊的標的。
- 「🟡 等回踩/反彈」只觀察，不急著開。
- TP1 出 30%。
- TP2 再出 30%。
- 剩下用移動停利。
- 打 SL 直接出，不攤平。

## 部署

Cloudflare Worker Git Integration：

Build command:
```bash
npm install --legacy-peer-deps --no-audit --no-fund && npm run build
```

Deploy command:
```bash
npx wrangler deploy
```

Node:
```text
22.16.0
```

本地驗證：
```bash
npm install --legacy-peer-deps --no-audit --no-fund
npm run build
```
