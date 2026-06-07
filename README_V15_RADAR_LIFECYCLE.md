# Crypto Hunter AI V15 - Radar Lifecycle

本版以 v14.6 Pump Loose Test 為基底，新增「所有 Pump Radar 幣的生命週期追蹤」。

## 新增內容

- 所有進入 Pump Radar 的幣都會記錄生命週期。
- 首次出現時間 firstDetectedAt。
- 持續時間，例如 8m、1h20m。
- 當前階段：
  - 👀 觀察中
  - 🆕 剛出現
  - 📈 增強中
  - 🚀 接近突破
  - 🔥 已確認
  - ⚠ 轉弱中
- 目前 Pump Score、最高 Pump Score、觀察次數。
- 首頁新增 Radar 生命週期跑馬燈。
- Pump Radar 卡片也會顯示生命週期狀態。

## 分數階段

- Pump Score 45~59：剛出現
- Pump Score 60~74：增強中
- Pump Score 75~87：接近突破
- Pump Score 88+：已確認
- 若 Pump Score 明顯下降：轉弱中

## 用法

首頁先看：

1. Radar 生命週期跑馬燈
2. Pump Radar
3. 可直接開單 Open Score

生命週期越早出現，越適合觀察，不代表立刻開單。
「接近突破」與「已確認」才適合搭配 Entry Quality / RR / 支撐阻力進一步判斷。

## 部署

Cloudflare 設定維持：

```bash
npm install --legacy-peer-deps --no-audit --no-fund && npm run build
```

Node：

```text
22.16.0
```
