# Crypto Hunter AI v11 - Signal Quality Upgrade

這版重點不是增加更多訊號，而是**減少垃圾訊號、提高可交易訊號品質**。

## 主要補強

### 1. A+ / A / B / C / WAIT 分級
- **A+**：高強度、低風險、多週期共振、量能足、且有突破/跌破。
- **A**：可考慮開單，但仍需按照 SL/TP 執行。
- **B / C**：只觀察，不建議直接開單。
- **WAIT**：不交易。

### 2. No Trade Engine
以下情況會自動降級或不出可交易訊號：
- Signal Strength < 75
- 量能倍率 < 0.8x
- 多週期方向矛盾
- 沒有突破/跌破且市場結構盤整
- Risk Score > 82
- OI 沒有明確增倉方向

### 3. OI 四象限強化
- 價格↑ + OI↑：新多增倉
- 價格↓ + OI↑：新空增倉
- 價格↑ + OI↓：空單回補，延續性保守
- 價格↓ + OI↓：多單止損/去槓桿，不宜低位追空

### 4. Market Structure / Breakout Engine
新增：
- Higher High / Higher Low 偏多結構
- Lower High / Lower Low 偏空結構
- 近 48 根 K 高點突破
- 近 48 根 K 低點跌破
- 區間中段避免硬追

### 5. Position Manager 更嚴格
只有 A / A+ 且 Signal Strength >= 75，才會產生可開單的 Entry / SL / TP。

## 建議操作規則

### 可以考慮開單
只看：
- A+
- A

且同時符合：
- Signal Strength >= 75
- Risk Score <= 78
- 有 Entry / SL / TP
- 不在警示裡出現 NO TRADE

### 不要開單
看到以下任一情況：
- B / C / WAIT
- 量能不足
- 多週期矛盾
- RSI 過熱或過度超賣但還想追方向
- 沒有明確 SL / TP

### 開單後處理
- TP1：先出 30%
- TP2：再出 30%
- TP3：只留小倉賭延伸
- 打到 SL：直接出，不攤平
- 達 TP1 後：停損移到進場價附近

## Build 驗證
本版已在本機執行：

```bash
npm install --legacy-peer-deps --no-audit --no-fund
npm run build
```

Build 成功。

## Cloudflare
保持原本 Worker / Nitro 部署方式：

```bash
npm run build
npx nitro deploy --prebuilt
```

Cloudflare 建議環境：

```text
NODE_VERSION=22.16.0 或 >=22.12.0
```
