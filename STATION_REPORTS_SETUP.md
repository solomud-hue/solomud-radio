# Station reports: Cloudflare Pages setup

The station-report endpoint is deployed as a Pages Function at `/api/report`.

## 1. Create and bind the KV namespace

1. In Cloudflare, open **Workers & Pages → solomudradio → Settings → Bindings**.
2. Add a **KV namespace** binding named `REPORTS_KV`.
3. Select the namespace created for Solomud station reports (for example, `SOLOMUD_REPORTS`).
4. Add the binding separately to **Production** and **Preview** environments if the dashboard presents environment-specific binding controls.

The function fails closed with `server_not_configured` if the binding is absent. It stores `dedup:<sha256>` keys for 900 seconds. KV is eventually consistent, so simultaneous requests in different edge locations can still race; this is best-effort deduplication, not a globally atomic lock.

## 2. Add Telegram secrets

Under **Settings → Variables and Secrets** (the exact label may vary):

- `TELEGRAM_BOT_TOKEN` — encrypted secret containing the bot token.
- `TELEGRAM_CHAT_ID` — encrypted secret containing the destination chat ID.

Add both to **Production** and **Preview**. Never put either value in frontend code, repository files, or client-visible logs. Trigger a new deployment after changing bindings or variables.

The function calls `https://api.telegram.org/bot<TOKEN>/sendMessage`.

## 3. Add an edge rate-limit rule

In **Security → WAF → Rate limiting rules**, create a rule scoped to:

```
(http.request.uri.path eq "/api/report" and http.request.method eq "POST")
```

Choose a conservative per-IP threshold suitable for the site's expected traffic (for example, 5 requests per 60 seconds) and a mitigation period supported by the plan/UI. Apply the rule to the production hostname and Preview hostname if Preview testing should also be rate-limited.

Cloudflare's rate-limit counters can be scoped by edge location and plan capabilities vary. Treat this as an additional perimeter control, not as a globally atomic counter. The endpoint also validates same-host Origin/Referer, uses a honeypot, restricts reason values, limits payload size, and deduplicates by station in KV.

## 4. Preview verification checklist

- Confirm the Preview deployment has the `REPORTS_KV` binding and both encrypted Telegram secrets.
- Confirm the function returns a generic configuration error if any required binding/secret is missing.
- Send one report and verify the Telegram message contains station, country, reason, stream URL, and hashed station ID.
- Send a second report for the same station within 15 minutes and verify the UI displays the duplicate message.
- Test all four reasons and all three UI languages.
- Confirm `POST /api/report` is not intercepted or cached by the Service Worker.
- Verify an unrelated Origin is rejected with HTTP 403.

Do not merge to `main` until Preview checks pass.
