# Cloudflare deployment notes

Judmispark is deployed as a Cloudflare Pages static frontend with Pages Functions. The Pages project binds D1 `judmispark-db` as `DB` and the private R2 bucket `judmispark-media` as `MEDIA`.

Apply `migrations/0001_media.sql` and `migrations/0002_wallet_payments.sql` to the project's D1 database before deploying the matching code. Publicly shareable profile, listing, and community images/videos are stored in R2; their UUID metadata and per-IP hourly upload quota counters are kept in D1. The R2 bucket itself is not public. Files are returned through `/api/media/:id`, with an immutable cache policy. The upload endpoint accepts only a limited set of media MIME types, limits each item to 25 MiB, and caps each IP at 40 uploads / 100 MiB per hour.

## Wallet authentication and Fapshi top-ups

The browser's existing profile, social data, and non-payment wallet activity remain local. Before a user can start a Fapshi top-up, they create or sign in to a separate email/password wallet account. Passwords are PBKDF2-hashed in D1; successful sign-in uses an HttpOnly session cookie. D1's generated `account_id` and wallet credentials are the authorization boundary; client-local app-profile and wallet IDs are only metadata and are not proof of profile ownership. Email ownership is not yet verified, and there is no self-service password reset, so users should use an email they control and keep their wallet password safe.

Fapshi hosted Initiate Pay requests are created only by `/api/fapshi/initiate-pay`. New attempts are limited to 5 per wallet account and 20 per IP per 15-minute window. Top-ups must be in 500-CFA increments because each 500 CFA converts to one Spark. The order and verified top-up credit are stored in `fapshi_topups` and the append-only `wallet_ledger`; status checks verify transaction ID, external order reference, wallet account, and exact amount before inserting a credit once. The client paginates through D1 ledger entries after sign-in and replays them idempotently into its local wallet view. Other spending, transfers, escrow, and withdrawal records remain browser-local, so D1 currently provides authoritative persistence only for Fapshi top-up credits; it is not yet a complete server-authoritative wallet balance. Withdrawals and Direct Pay are not enabled.

Fapshi credentials must be configured as Cloudflare Pages server-side secrets named `FAPSHI_API_USER` and `FAPSHI_API_KEY`; never put them in Vite variables or browser code. `FAPSHI_BASE_URL` accepts only `https://sandbox.fapshi.com` or `https://live.fapshi.com` and defaults to sandbox. Use rotated credentials because the prior API key was disclosed in chat. Do not create real Fapshi transactions during code testing. The client checks status every 15 seconds, and the server enforces a 12-second per-order minimum between provider checks.

This integration stays disabled until valid server secrets are installed. Before using it with real customer funds, add email verification and recovery, migrate the complete wallet balance/spend ledger to D1, implement server-verifiable ownership for existing application profiles, and validate account-ownership and merchant requirements for the intended wallet use. The original Express/WebSocket realtime server is not deployed on Pages, so online presence, typing indicators, and in-app call signaling are unavailable there.

For local changes, use Node 22 and npm. Pages builds `dist` from the repository root; Functions are discovered from `functions/`.

## Cloudflare references

- [Pages Git integration](https://developers.cloudflare.com/pages/get-started/git-integration/) — connected repository pushes trigger builds and deployments.
- [Pages Functions bindings](https://developers.cloudflare.com/pages/functions/bindings/) — configure D1 and R2 bindings for Pages Functions.
- [D1 getting started](https://developers.cloudflare.com/d1/get-started/) — database creation, bindings, and schema initialization.
- [R2 with Pages](https://developers.cloudflare.com/pages/tutorials/use-r2-as-static-asset-storage-for-files/) — use a bound R2 bucket from Pages Functions.
