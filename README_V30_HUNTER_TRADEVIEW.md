# Hunter AI V30 Professional TradeView

本版以 `Crypto-115-signal-verify` / V22.1 為基底，重點不是再加更多分數，而是把交易決策放回 K 線圖上。

## 新增重點

- CoinDeepDive 升級為 Hunter TradeView
- 5m / 15m / 1h / 4h / 1d 時間週期切換
- 真實 K 線蠟燭圖
- EMA20 / EMA50 / EMA200
- VWAP
- 自動支撐 / 壓力
- Breakout / Invalidation 水平線
- Smart Money / Setup Zone 區塊
- 預測蠟燭：每個時間週期有對應的未來 K 線預測
  - 5m：未來 12 根
  - 15m：未來 8 根
  - 1h：未來 6 根
  - 4h：未來 4 根
  - 1d：未來 3 根
- Entry / SL / TP1 / TP2 / RR 面板
- Exit Risk 高時在圖上標示警示

## 使用方式

1. 首頁先看 Top Opportunities / Smart Money / Setup。
2. 點一個幣進 CoinDeepDive。
3. 先切 15m 或 1h 看主要進場方向。
4. 用 5m 抓更精細進場點。
5. 用 4h / 1d 判斷大方向風險。
6. 若 Exit Risk >= 70，避免追高或考慮減碼。

## 開單判斷

比較理想的條件：

- Trade Grade A 或 A+
- Current State 不是 Weakening
- Alignment > 70
- Prediction Bull 高於 Bear
- 現價靠近 Entry 或回踩支撐
- RR > 2
- Exit Risk < 55

## 注意

預測蠟燭不是保證未來走勢，而是根據 MTF 預測機率、ATR 波動率、目前價格結構推估的「可能路徑」。
