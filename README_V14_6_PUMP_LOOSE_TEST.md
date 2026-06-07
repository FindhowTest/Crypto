# Crypto Hunter AI V14.6 Pump Radar 放寬測試版

本版基於 V14.5 direct-open，保留首頁「可直接開單」門檻不動，專門放寬 Pump Radar。

## 調整重點

- Pump Radar 顯示門檻：Pump Score >= 45
- Pump 自動記錄門檻：Pump Score >= 58 且 Risk <= 86
- 目的：提早發現尚未完全突破的小幣異常，避免 BUY 訊號太晚才出現。

## 使用建議

- ⭐ 可直接開單：仍看 Open Score，適合已確認訊號。
- 🚀 Pump Radar：只代表早期觀察，不等於直接進場。
- Pump Score 45~57：觀察。
- Pump Score 58~77：早期候選，可加入自選。
- Pump Score 78+：強烈關注，進明細頁確認交易密集區、支撐阻力、通道與 Entry Quality。

## 部署

Cloudflare Build command:

```bash
npm install --legacy-peer-deps --no-audit --no-fund && npm run build
```

Node:

```text
22.16.0
```
