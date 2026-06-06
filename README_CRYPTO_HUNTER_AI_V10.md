# Crypto Hunter AI v10 - Live Position Manager

這版在 v9 全市場 Pump Radar 基礎上補上「開單後管理」。

## 新增重點

- 幣種明細頁新增「LIVE 開單管理」區塊。
- 只要最近 24 小時有 LIVE BUY / LIVE SELL，會顯示：
  - Entry 參考進場
  - SL 停損
  - TP1 / TP2 / TP3 分批止盈
  - 目前浮動損益
  - 現在該怎麼做
  - 失效條件 / 風控
- TP1 達成：建議先出 30%，SL 移到進場價附近。
- TP2 達成：再出 30%，剩餘小倉用移動停利。
- SL 觸發：優先離場，不建議凹單。
- 訊號仍會存入 Strategy Lab，可後續驗證準確度。

## 建議部署

```bash
npm install --legacy-peer-deps --no-audit --no-fund
npm run build
```

Cloudflare Worker：

```bash
npx nitro deploy --prebuilt
```

## 注意

這是交易輔助工具，不是保證獲利或自動下單工具。尤其垃圾幣波動很大，建議用小倉位，並嚴格遵守 SL。
