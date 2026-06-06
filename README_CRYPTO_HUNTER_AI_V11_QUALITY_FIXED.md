# Crypto Hunter AI v11 Quality Fixed

這版以你上傳的 v10 專案為基底，改動重點是「提高訊號品質、降低亂出手」。已在本環境執行 `npm install --legacy-peer-deps --no-audit --no-fund` 與 `npm run build`，build 成功。

## 主要補強

1. **A+ / A / B / C / WAIT 分級**
   - A+：高強度、低風險、多週期較一致，才可重點觀察。
   - A：可小倉嘗試，但仍要等 Entry / SL / TP 出現。
   - B / C：只觀察，不建議直接開單。
   - WAIT：不開單。

2. **No Trade Engine**
   - 量能不足
   - 多週期不一致
   - 沒有突破/跌破結構
   - OI 四象限與方向不一致
   - Risk 過高

   出現以上條件時會降級，避免 40% 勝率被垃圾訊號拖低。

3. **Breakout / Breakdown Engine**
   - 突破近 20 根 / 50 根高點，加強做多可信度。
   - 跌破近 20 根 / 50 根低點，加強做空可信度。
   - 區間內盤整，降級為觀望。

4. **OI 四象限補強**
   - 價格↑ OI↑：新多增倉
   - 價格↓ OI↑：新空增倉
   - 價格↑ OI↓：空單回補
   - 價格↓ OI↓：多單止損/去槓桿

5. **操作原則**
   - A+：可重點觀察，若 Risk <= 55 且有明確 SL/TP，才考慮正常倉位。
   - A：可小倉嘗試。
   - B / C：不開單，只觀察。
   - WAIT：不開單。

## 開單規則建議

### 做多 Long
只在以下條件成立才考慮：

- LIVE 訊號，不是歷史標記
- Grade = A+ 或 A
- Signal Strength >= 82
- Risk Score <= 68
- 量能倍率 >= 1.2x 更佳
- OI 四象限不反向
- Position Manager 有 Entry / SL / TP

### 做空 Short
只在以下條件成立才考慮：

- LIVE 訊號，不是歷史標記
- Grade = A+ 或 A
- Signal Strength >= 82
- Risk Score <= 68
- 價格有跌破結構或 EMA 空頭
- 不在 RSI 極端超賣後硬追空

## 出場規則

- TP1：先出 30%
- TP2：再出 30%
- TP3：只留小倉
- 打 SL：直接出，不攤平
- 反向 A / A+ 訊號出現：至少減倉
- 獲利後量縮 + OI 下降：先收一部分

## Cloudflare 建議

Build command：

```bash
npm install --legacy-peer-deps --no-audit --no-fund && npm run build
```

Deploy command：

```bash
npx nitro deploy --prebuilt
```

環境變數：

```text
NODE_VERSION=22.16.0
```

如果 Cloudflare 卡在 `npm clean-install`，請改用上面的 Build command，並 Clear cache and deploy。
