# Cloudflare Workers Deploy 修正

這版新增 `wrangler.jsonc`，解決 Cloudflare Workers Git Integration 在 Deploy 階段出現：

```text
No entry-point to your Worker script was found
```

## 建議設定

### Build command

```bash
npm install --legacy-peer-deps --no-audit --no-fund && npm run build
```

### Deploy command

```bash
npx wrangler versions upload
```

或正式發布用：

```bash
npx wrangler deploy
```

## Node 版本

```text
NODE_VERSION = 22.16.0
```

## 原因

此專案是 TanStack Start / Nitro 專案，Build 後輸出位置通常是：

```text
.output/server/index.mjs
.output/public
```

Cloudflare Workers Deploy 需要知道 Worker 入口與靜態資產目錄，所以加入：

```json
{
  "main": "./.output/server/index.mjs",
  "assets": {
    "directory": "./.output/public"
  }
}
```
