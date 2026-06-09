# Hunter AI V30.1 — TradeView Prediction Fix

本版從 V30 Professional TradeView 修正：

- K 線圖亮度提升，Bull/Bear/EMA/VWAP/支撐壓力改為高對比顏色。
- 圖表高度提升至 520px，行動裝置更容易看清楚。
- 自動縮放改為最近 96 根 K + 近端區間，不再被舊低點或預測高低點壓扁。
- 新增 Upper / Lower Channel 顯示通道區。
- 預測蠟燭波動縮小，避免把 Y 軸拉太大。
- 新增 Future Score 與 Explosion Score：
  - Future：下一階段變強機率導向。
  - Explosion：起漲前壓力累積導向。
- Trade Grade 權重改為 Future / Explosion / Smart Money 優先，不再只看現在 Momentum。

部署建議：

```bash
npm install --legacy-peer-deps --no-audit --no-fund
npm run build
```

Cloudflare Workers：

```json
{
  "name": "crypto-hunter-ai",
  "compatibility_date": "2026-06-08",
  "compatibility_flags": ["nodejs_compat"],
  "main": "./dist/server/server.js",
  "assets": {
    "directory": "./dist/client"
  }
}
```
