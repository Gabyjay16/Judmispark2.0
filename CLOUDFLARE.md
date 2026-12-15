# Cloudflare deployment notes

Judmispark is deployed as a Cloudflare Pages static frontend with Pages Functions. The Pages project binds D1 `judmispark-db` as `DB` and the private R2 bucket `judmispark-media` as `MEDIA`.

Apply `migrations/0001_media.sql` and `migrations/0002_wallet_payments.sql` to the project's D1 database before deploying the matching code. Publicly shareable profile, listing, and community images/videos are stored in R2; their UUID metadata and per-IP hourly upload quota counters are kept in D1. The R2 bucket itself is not public. Files are returned through `/api/media/:id`, with an immutable cache policy. The upload endpoint accepts only a limited set of media MIME types, limits each item to 25 MiB, and caps each IP at 40 uploads / 100 MiB per hour.

## Wallet authentication and Fapshi top-ups

The browser's existing profile, social data, and non-payment wallet activity remain local. Before a user can start a Fapshi top-up, they create or sign in to a separate email/password wallet account. Passwords are PBKDF2-hashed in D1; successful sign-in uses an HttpOnly session cookie. D1's generated `account_id` and wallet credentials are the authorization boundary; client-local app-profile and wallet IDs are only metadata and are not proof of profile ownership. Email ownership is not yet verified, and there is no self-service password reset, so users should use an email they control and keep their wallet password safe.

Fapshi hosted Initiate Pay requests are created only by `/api/fapshi/initiate-pay`. New attempts are limited to 5 per wallet account and 20 per IP per 15-minute window. Top-ups must be in 500-CFA increments because each 500 CFA converts to one Spark. The order and verified top-up credit are stored in `fapshi_topups` and the append-only `wallet_ledger`; status checks verify transaction ID, external order reference, wallet account, and exact amount before inserting a credit once. The client paginates through D1 ledger entries after sign-in and replays them idempotently into its local wallet view. Other spending, escrow, savings, and allowance records remain browser-local. Transfers and Fapshi withdrawals are recorded in D1 and debit only confirmed top-up credits plus received transfers, so D1 remains authoritative for funds that entered through Fapshi; it is not yet a complete server-authoritative wallet balance for locally-created activity. Direct Pay is not enabled.

## Mobile money withdrawals (Fapshi payouts)

Apply `migrations/0008_wallet_payouts.sql` before deploying payout code. Withdrawals are paid through Fapshi's `POST /payout` endpoint, which must use a **separate payout-enabled service** — the collection service credentials cannot be reused, and enabling payouts on a service disables collections on it. Fapshi pays out from the payout service balance, so fund that balance from the dashboard (transfer from the collections service is instant and free).

Payout credentials are server-side secrets named `FAPSHI_PAYOUT_API_USER` and `FAPSHI_PAYOUT_API_KEY`. `FAPSHI_PAYOUT_BASE_URL` accepts only `https://sandbox.fapshi.com` or `https://live.fapshi.com` and defaults to sandbox. Set `FAPSHI_PAYOUTS_ENABLED=false` as an emergency switch. Never expose these values to the browser.

Each payout must be 100–500,000 XAF, so the app enforces a 550 CFA minimum gross withdrawal and caps the gross amount at 500,000 CFA. The app deducts a 5% service fee and sends the net amount to the provider. Fapshi has **no idempotency**: a repeated request sends money twice. The server therefore records the request in D1 with a client request reference, holds the gross amount against the confirmed balance before calling Fapshi, and reconciles timeouts with `GET /transaction/{userId}` (matching `externalId` and amount) instead of retrying. Funds remain held for statuses other than `FAILED` / `CREATE_FAILED`, so pending and successful withdrawals cannot be spent or transferred again.

Payouts are disabled by default in Fapshi's live environment. Test in sandbox first, then email Fapshi developer support with the **live API user of the payout service** to request activation. IP whitelisting (if enabled on the service) applies to payout creation and would block Cloudflare Pages Functions, whose egress IPs are not fixed, so leave IP whitelisting disabled for the payout service.

Fapshi credentials must be configured as Cloudflare Pages server-side secrets named `FAPSHI_API_USER` and `FAPSHI_API_KEY`; never put them in Vite variables or browser code. `FAPSHI_BASE_URL` accepts only `https://sandbox.fapshi.com` or `https://live.fapshi.com` and defaults to sandbox. Use rotated credentials because the prior API key was disclosed in chat. Do not create real Fapshi transactions during code testing. The client checks status every 15 seconds, and the server enforces a 12-second per-order minimum between provider checks.

This integration stays disabled until valid server secrets are installed. Before using it with real customer funds, add email verification and recovery, migrate the complete wallet balance/spend ledger to D1, implement server-verifiable ownership for existing application profiles, and validate account-ownership and merchant requirements for the intended wallet use. The original Express/WebSocket realtime server is not deployed on Pages, so online presence, typing indicators, and in-app call signaling are unavailable there.

For local changes, use Node 22 and npm. Pages builds `dist` from the repository root; Functions are discovered from `functions/`.

## Payment and payout webhooks

Fapshi can push final statuses to the app instead of relying only on polling. Set a webhook URL on **each** service in the Fapshi dashboard:

- Collections service: `https://judmispark.pages.dev/api/fapshi/webhook/collection`
- Payout service: `https://judmispark.pages.dev/api/fapshi/webhook/payout`

Set the **same** webhook secret on both services and install it as the Pages secret `FAPSHI_WEBHOOK_SECRET`. Requests without a matching `x-wh-secret` header are rejected. The payload is the same shape as Fapshi's payment-status response; the app verifies `externalId`, `userId`, `amount` and `transId` against D1 before applying a status. A successful collection webhook credits `wallet_ledger` once; a successful payout webhook marks the withdrawal complete and releases its balance hold only when the status is final and failed. Webhooks are not retried by Fapshi, so the status-polling endpoints remain the fallback for missed events.

## Google sign-in (simple registration)

`/api/auth/config` exposes the public `GOOGLE_CLIENT_ID` so the Simple registration form can render a Google Identity Services button. In Google Cloud Console, create an OAuth client of type **Web application** with authorized JavaScript origins `https://judmispark.pages.dev` (and `http://localhost:3000` for local development). Set `GOOGLE_CLIENT_ID` as a Pages environment variable and redeploy; until it is set, the button stays hidden.

The button returns a Google ID token to `POST /api/auth/google`. The server verifies it with Google's `tokeninfo` endpoint and checks audience, issuer, `email_verified`, expiry and email format before creating a session. A verified email matching an existing wallet account signs that account in; otherwise a new `simple` profile is created from the Google name and email. Google-created accounts have an unreachable random password, so they can only be accessed through Google sign-in.

## Jobs, events and notifications

Jobs and events are stored in the browser (localStorage/IndexedDB), not in D1. Jobs older than 7 days are automatically marked inactive when the list loads, and their owner can set them active again. General job alerts cost 500 CFA, match keywords against new job titles/categories/descriptions, and create in-app notifications. Because job data is local to each browser, these notifications cannot be delivered to other devices or to a user whose app is closed; real background push would require moving jobs/alerts to a server with Web Push subscriptions and a VAPID key.

## Match chat calls (audio/video)

Calls use WebRTC peer-to-peer media with HTTP polling signaling (Pages Functions cannot host WebSockets): `POST /api/calls/signals` stores an offer/answer/ICE/end/reject signal in the `call_signals` D1 table (migration `0014_call_signals.sql`, 10-minute retention) addressed to the other signed-in user, who polls `GET /api/calls/signals?after=<id>` about once a second while the app is open. The sender is always derived from the server session. An offer also sends a Web Push ring when the recipient's last-seen heartbeat is older than 90 seconds; opening the app polls up the stored offer (offers older than 90 seconds are ignored). `GET /api/calls/ice` returns ICE servers: public STUN by default. STUN alone fails for many mobile/CGNAT peer pairs, so for reliable calls set Pages secrets `TURN_URLS` (comma-separated), `TURN_USERNAME`, and `TURN_CREDENTIAL` (e.g. Cloudflare Calls TURN or Metered) — no code change needed.

## Match chat (server-side)

Match conversations, messages, and likes live in D1 (migration `0015_match_chat.sql`): `GET/POST /api/match/conversations`, `GET/POST /api/match/messages` (send, `action:'read'`, `action:'delete'`; sends are idempotent by client message id, enforce the 5-message voice rule and blocked status server-side, and push-notify the receiver), and `GET/POST /api/match/likes`. The client hydrates conversations/likes/notifications from the server on login and polls every 20s (plus on tab focus); an open chat polls new messages every ~2.5s. Local copies remain as an offline cache: new local conversations/messages/likes are auto-synced to the server, and a one-time migration on first hydration uploads pre-existing local-only conversations/messages/likes (voice notes are uploaded to `/api/media` when a live blob is available).

## Community chats, Moments and events (server-side)

Event chats, social-page chats, and trip chats share one D1-backed store (`community_messages`, migration `0016_community_chats_moments_events.sql`) behind `GET/POST /api/community/messages?kind=event|page|trip&roomId=...`. Page threads live in `page_chat_threads` (`GET/POST /api/community/page-threads`); page-chat reads/writes are restricted to the visitor and page owner, private trip messages are only returned to their sender/recipient, sends are idempotent by client message id, deletes are sender-only, and event/page sends push-notify the other participants from the server. Moments (`GET/POST/DELETE /api/moments`, 24h expiry enforced server-side) are posted only as yourself, with `action:'interact'` for view/like/unlike/comment applied to the stored payload. Events (`GET/POST /api/events`) are creator-owned upserts with an `action:'join'` endpoint. The client auto-syncs new local moments/events/threads/messages, loads each open chat room from the server and polls it every ~2.5s, hydrates moments/events/page threads on login and every 20s, and migrates pre-existing local data to the server on first hydration (local media (`data:`/`blob:`) is uploaded to `/api/media` when a live copy is available).

## Shared collections and job inquiries (server-side)

Rides, ride bookings, travel reviews, passenger ratings, route alerts, social pages, lifestyle posts, LinkUps, Talk posts/replies, event tickets, and service reviews live in one owner-checked D1 store (`shared_collection_items`, migration `0017_shared_collections_job_inquiries.sql`) behind `GET/POST/DELETE /api/collections/[name]`. Creates must name the signed-in user as the collection's owner field; updates are owner-only (ride bookings also allow the ride's driver; social pages also allow admins). `POST` with `action:'interact'` applies server-side mutations: lifestyle like/unlike/share/comment/comment-delete/reply/reply-delete, social-page follow/unfollow, Talk reply-count deltas, and event-ticket check-in (event creator only, verified against the `events` table). Route alerts and tickets are owner-scoped on read; creators can list an event's tickets with `?eventId=` on the event_tickets collection. Booking a ride decrements the shared ride's `availableSeats` on the server. Job/service inquiry threads and messages have dedicated participant-checked endpoints (`/api/job-inquiries`, `/api/job-inquiry-messages`) with server push notifications. The client diff-syncs every storage setter for these domains, hydrates all collections on login and every 20s, migrates pre-existing local items/messages once, and polls open inquiry chats every ~2.5s.

## Cloudflare references

- [Pages Git integration](https://developers.cloudflare.com/pages/get-started/git-integration/) — connected repository pushes trigger builds and deployments.
- [Pages Functions bindings](https://developers.cloudflare.com/pages/functions/bindings/) — configure D1 and R2 bindings for Pages Functions.
- [D1 getting started](https://developers.cloudflare.com/d1/get-started/) — database creation, bindings, and schema initialization.
- [R2 with Pages](https://developers.cloudflare.com/pages/tutorials/use-r2-as-static-asset-storage-for-files/) — use a bound R2 bucket from Pages Functions.
