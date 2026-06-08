# Hunter AI V21 — Smart Money Lazy Trade

這版從 V20 現行版整理而來，目標是更接近「預測起漲點」而不是只找已經漲過的強勢幣。

## 首頁流程

1. **⭐ 今日前三機會**  
   優先顯示 Entry Now 與 Smart Money 裡最值得看的前三名。

2. **⭐ Entry Now**  
   懶人可開單區。只列 A / A+，但仍要依 Entry / SL / TP 控倉。

3. **🚀 Setup**  
   準備開單，代表條件接近成熟，不建議無腦追價。

4. **🧲 Smart Money**  
   起漲前雷達。專門找「資金先進來、價格還沒明顯噴出」的幣。

5. **👀 Watchlist**  
   只觀察，尚未形成交易條件。

## Smart Money Score

Smart Money Score 不再單純看已經漲多少，而是偏重：

- 30% OI Acceleration proxy
- 25% Volume Acceleration
- 20% RS Acceleration
- 15% Funding Quality
- 10% Price Compression

目前為避免全市場 600+ 幣逐一抓 OI history 造成 Binance rate-limit，OI Acceleration 使用 NMS + RS proxy。後續若要更精準，可以再做快取型 OI history engine。

## 操作方式

- **Smart Money**：提早關注，不代表立刻開。
- **Setup**：等突破 / 回踩 / Entry 計畫。
- **Entry Now**：才是懶人可開單區。
- **No Trade**：不要碰。

## 部署

Build command:

```bash
npm install --legacy-peer-deps --no-audit --no-fund && npm run build
```

Deploy command:

```bash
npx wrangler deploy
```

Worker 設定：

```json
{
  "main": "./dist/server/server.js",
  "assets": { "directory": "./dist/client" }
}
```
