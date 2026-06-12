# Hunter AI V32 PWA App Mode

This build supports install-to-home-screen app mode.

## What was added

- `public/manifest.webmanifest`
- `public/sw.js`
- App icons under `public/icons/`
- iPhone/Android PWA meta tags
- Header `Install App` button
- Service worker cache strategy that **does not cache Binance/CoinGecko/API market data**

## iPhone install

Open with Safari → Share → Add to Home Screen.

## Android install

Open with Chrome → Install App / Add to Home Screen.

## Deployment reminder

For Workers/TanStack Start, use the existing `wrangler.jsonc`:

```json
{
  "main": "./dist/server/server.js",
  "assets": { "directory": "./dist/client" }
}
```

Build:

```bash
npm install --legacy-peer-deps --no-audit --no-fund
npm run build
```
