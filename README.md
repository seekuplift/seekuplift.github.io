# seekuplift.com

GitHub Pages site for `seekuplift.com`.

- `.well-known/assetlinks.json` — Android App Links + Mobile Wallet Adapter identity for
  `com.seekuplift.app`. The fingerprint is the EAS release keystore's SHA-256. When Google Play
  App Signing is added, append its fingerprint; never remove the dApp Store key's entry.
- `.well-known/security.txt` — RFC 9116 security contact (`security@seekuplift.com`). Renew
  `Expires` before 2027-10-11.
- `SECURITY.md` — human-readable security policy at `seekuplift.com/SECURITY.md`; keep its
  contact in step with `security.txt`.
- `.nojekyll` must stay, or Pages drops the `.well-known/` directory.
- DNS is on Cloudflare (proxied). A Cloudflare Response Header Transform Rule sets
  `Content-Type: application/json` on `/.well-known/assetlinks.json`. Phantom's identity check
  (solana-mobile digital-asset-links) rejects GitHub Pages' `application/json; charset=utf-8`,
  so don't remove that rule.
- `workers/site-edge/` — Cloudflare Worker `seekuplift-site-edge` (not served by Pages logic;
  deploy with `npx wrangler deploy` from that folder). It 302-redirects `seekuplift.com/token/*`,
  `/news/*` and `/r/*` (username invite links, IF-A-5) to `app.seekuplift.com` with path and query
  kept, because shared links 404 on Pages outside a Seeker with the app installed. Its 5-minute cron probes
  `https://app.seekuplift.com/` (plus its entry bundle), `https://seekuplift.com/` and
  `https://skill.seekuplift.com/skill.json`, and pings the healthchecks.io check `synthetic-web`,
  which pages PagerDuty on failure or a missed ping. A failure's ping body names the target.
  The ping URL is the Worker secret `HC_PING_URL`.
- **In-app status banner** (`seekuplift.com/service-notice.json`, served by the same Worker from
  the Workers KV namespace `SERVICE_NOTICE`, key `current`). The app polls it every 60 s and shows
  the message in its screen headers, dismissible per notice `id`. It does not depend on the
  backend. From `workers/site-edge/`:
  - show: `npx wrangler kv key put --binding=SERVICE_NOTICE --remote current
    '{"id":"2026-12-01-slow","message":"Trading is slow right now. We are on it.","level":"warning"}'`
    (`level` is `warning` or `info`; optional `"expiresAt":"<ISO time>"`; message up to 280
    characters; use a new `id` for a new message so people who dismissed the old one see it).
  - clear: `npx wrangler kv key delete --binding=SERVICE_NOTICE --remote current`.
  - The same key can be edited in the Cloudflare dashboard: Storage & Databases → KV →
    `SERVICE_NOTICE` → `current`. Allow up to about 2 minutes to reach open apps.
