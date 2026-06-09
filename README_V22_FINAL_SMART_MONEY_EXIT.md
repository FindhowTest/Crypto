# Hunter AI V22 Final — Smart Money / Watchlist AI / Prediction Candle / Exit Engine

基底：Crypto-115-signal-verify

## 這版整合內容

### 1. Watchlist AI 自選幣追蹤
- 任一幣種卡片與全市場掃描表都可點星號加入自選。
- 自選幣會保存在 localStorage。
- 首頁新增「我的自選幣方向」，顯示該幣：方向/狀態/下一階段/Trade Grade/Exit Risk。

### 2. Smart Money 起漲前雷達
- Early Score 已調整為更偏「起漲前」：
  - 50% NMS
  - 30% Potential
  - 20% Momentum
- 避免 Momentum 權重過高導致已經漲一段才進榜。
- Smart Money Score 保留「價格未明顯噴出但資金進場」的邏輯。

### 3. Prediction Candle 預測 K 線區間
- 個幣 Deep Dive 會顯示未來 1H 預測區間。
- 顯示 High / Mid / Low 估計區間。
- 顯示 1H Bull / Neutral / Bear 機率。
- 用於輔助 TP/SL 與是否追價，不是保證走勢。

### 4. Exit Engine 出場/減碼警報
新增 Exit Risk：
- 25% 巨量後回撤 / Volume Exhaustion
- 20% Funding 過熱
- 16% RS 轉弱
- 14% 結構轉弱
- 其餘 Smart Money 衰退

輸出：
- HOLD
- WATCH
- REDUCE
- EXIT

首頁會顯示「出場 / 減碼警報」。

### 5. 全市場掃描強化
全市場掃描表新增：
- 自選星號
- Exit Risk
- Trade Grade
- Current State
- Next State

## 使用方式

### 懶人開單
1. 先看「今日前三機會」。
2. A+ / A 才進一步看 Entry / SL / TP。
3. Smart Money 是提早觀察，不等於直接開單。
4. Exit Risk >= 75 時，如果有持倉要優先檢查是否減碼。

### 自選幣
1. 點星號加入自選。
2. 之後只看「我的自選幣方向」。
3. 如果自選幣從 Building → Setup 或 Entry，就可以重點關注。

## Cloudflare Workers 設定

Build command：

```bash
npm install --legacy-peer-deps --no-audit --no-fund && npm run build
```

Deploy command：

```bash
npx wrangler deploy
```

wrangler.jsonc 已設定：

```json
{
  "main": "./dist/server/server.js",
  "assets": {
    "directory": "./dist/client"
  }
}
```

## 驗證

本包已執行：

```bash
npm run build
```

Build 成功。
