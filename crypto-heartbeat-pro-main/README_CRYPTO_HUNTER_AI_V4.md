# Crypto Hunter AI V4 - 短線強訊號 + 止盈止損 App 版

這版已整入：

1. 首頁「短線強訊號榜」
   - 依 Long Score / Short Score / Risk Score 篩選強訊號
   - 顯示現價、TP1、SL
   - 標記：強烈做多觀察、強烈做空觀察、垃圾幣起飛觀察、疑似誘多、殺多/回落風險

2. 幣種明細頁「Position Manager」
   - 參考進場價
   - 停損 SL
   - TP1：先出 30%
   - TP2：再出 30%
   - TP3：只留小倉位
   - 建議持有時間
   - 什麼時候該跑
   - 失效條件 / 風險報酬

3. 仍保留原本功能
   - Binance Futures 合約列表
   - AI 規則訊號
   - 大額買賣單雷達
   - 大額買賣單監測
   - K 線
   - OI
   - Funding
   - 多空比
   - 即時清算流
   - PWA，可加入手機主畫面

## 建議環境

請用 Node.js 20 LTS，不建議 Node 22。

```bash
node -v
```

建議看到：

```text
v20.x.x
```

## 本機啟動

```bash
cd crypto-heartbeat-pro-main
rmdir /s /q node_modules
del package-lock.json
npm cache verify
npm install --legacy-peer-deps --no-audit --no-fund
npm run dev
```

如果 Windows 還是缺 @babel/parser：

```bash
npm install @babel/parser --save-dev --legacy-peer-deps --no-audit --no-fund
npm run dev
```

## Build

```bash
npm run build
```

## Cloudflare Pages 部署

Cloudflare Pages 設定：

```text
Build command:
npm install --legacy-peer-deps --no-audit --no-fund && npm run build

Build output directory:
dist

Environment variable:
NODE_VERSION=20
```

## 重要提醒

這是行情輔助工具，不是保證獲利訊號，也沒有自動下單。垃圾幣短線容易假拉、刷量、拉高出貨，請一定搭配停損與分批止盈。
