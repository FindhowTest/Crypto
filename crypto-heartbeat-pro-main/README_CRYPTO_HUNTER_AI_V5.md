# Crypto Hunter AI v5 全面優化版

這版重點不是單純顯示「做多/做空」，而是避免失準訊號，加入多因子判斷：

- Signal Strength：真正決定是否給強訊號
- Volume Filter：量能 < 0.5x 直接降級，不給強訊號
- OI 四象限：新多增倉 / 新空增倉 / 空單回補 / 多單止損
- 多週期共振：5m、15m、1h、4h
- Pump Score：垃圾幣短線啟動觀察分數
- Position Manager：Entry、SL、TP1、TP2、TP3、建議持有時間
- Risk / Warning：顯示降級原因，避免低信心硬做單
- iPhone Safe Area：修正動態島遮住返回鍵問題

## 本機執行

建議 Node.js 22.12 以上，因為 TanStack Start 套件要求 >=22.12.0。

```bash
npm install --legacy-peer-deps --no-audit --no-fund
npm run dev
```

## Cloudflare Workers 部署

這個專案是 TanStack Start + Nitro SSR，輸出不是 `dist`，不要用 Cloudflare Pages 的 `dist` 設定。

```bash
npm run build
npx nitro deploy --prebuilt
```

如果用 Cloudflare GitHub Workers，Build command 建議：

```bash
npm install --legacy-peer-deps --no-audit --no-fund && npm run build
```

Node 版本建議設：

```text
NODE_VERSION=22.12.0
```

## 判斷邏輯重點

- Signal Strength < 60：觀望
- Volume Ratio < 0.5：觀望，不給強訊號
- RSI < 30：不追空，標示反彈風險
- RSI > 70：不追多，標示追高風險
- 價格 ↑ + OI ↑：新多增倉
- 價格 ↓ + OI ↑：新空增倉
- 價格 ↑ + OI ↓：空單回補，延續性降級
- 價格 ↓ + OI ↓：多單止損/去槓桿，不宜低位追空
