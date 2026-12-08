# Station reports: Cloudflare Pages setup

Station reports are stored in Cloudflare KV. There is no Telegram bot, external messaging service, bot token, or chat ID.

## 1. Create and bind the KV namespace

1. In Cloudflare, open **Workers & Pages → solomudradio → Settings → Bindings**.
2. Add a **KV namespace** binding named `REPORTS_KV`.
3. Select the namespace for Solomud station reports (for example, `SOLOMUD_REPORTS`).
4. Add the binding to both **Preview** and **Production** environments.

No environment variables or encrypted secrets are required for reports.

## 2. How reports are stored

Each accepted report is saved as a JSON value under a key beginning with `report:`. The value contains the station name, country, selected reason, stream URL, creation time, and a hashed station identifier. Reports expire automatically after **30 days**.

A separate `dedup:<sha256>` key prevents another report for the same station for **15 minutes**. Cloudflare KV is eventually consistent, so simultaneous requests at different edge locations can still race; this is best-effort deduplication, not a globally atomic lock.

To inspect reports, open the bound KV namespace in the Cloudflare dashboard and view keys beginning with `report:`. Do not expose the namespace or its contents publicly.

## 3. Optional edge rate limiting

In **Security → WAF → Rate limiting rules**, a rule can be scoped to:

```
(http.request.uri.path eq "/api/report" and http.request.method eq "POST")
```

A conservative example is 5 requests per 60 seconds per IP, if supported by the account plan. Apply it to the production hostname and Preview hostname as appropriate.

The endpoint also validates same-host Origin/Referer, uses a honeypot, restricts reason values, limits payload size, and deduplicates by station in KV.

## 4. Preview verification

- Confirm the Preview deployment has the `REPORTS_KV` binding.
- Submit one report and verify a `report:` record appears in KV.
- Submit another report for the same station within 15 minutes and verify the UI reports that it was already reported.
- Test all four reasons and all three UI languages.
- Confirm `POST /api/report` is not intercepted or cached by the Service Worker.
- Verify an unrelated Origin is rejected with HTTP 403.

Do not merge to `main` until Preview checks pass.
