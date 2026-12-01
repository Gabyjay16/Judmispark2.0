# Cloudflare deployment notes

Judmispark is deployed as a Cloudflare Pages static frontend with Pages Functions. The Pages project binds D1 `judmispark-db` as `DB` and the private R2 bucket `judmispark-media` as `MEDIA`.

Apply `migrations/0001_media.sql` to the project's D1 database before or during first deployment. Publicly shareable profile, listing, and community images/videos are stored in R2; their UUID metadata and per-IP hourly upload quota counters are kept in D1. The R2 bucket itself is not public. Files are returned through `/api/media/:id`, with an immutable cache policy. The upload endpoint accepts only a limited set of media MIME types, limits each item to 25 MiB, and caps each IP at 40 uploads / 100 MiB per hour.

Sensitive verification images, payment evidence, direct-message attachments, support-chat attachments, ride-chat photos, and report evidence are kept in the browser's local state rather than uploaded to the public-media endpoint. The app's profile/account, conversation, wallet, and listing records are still browser-local; D1 is not yet the application's account database. The original Express/WebSocket realtime server is not deployed on Pages, so online presence, typing indicators, and in-app call signaling are unavailable there. Do not use this deployment for real KYC documents, real payments, or production customer data until secure authentication, server-side data ownership, and a suitable realtime service are implemented.

For local changes, use Node 22 and npm. Pages builds `dist` from the repository root; Functions are discovered from `functions/`.

## Cloudflare references

- [Pages Git integration](https://developers.cloudflare.com/pages/get-started/git-integration/) — connected repository pushes trigger builds and deployments.
- [Pages Functions bindings](https://developers.cloudflare.com/pages/functions/bindings/) — configure D1 and R2 bindings for Pages Functions.
- [D1 getting started](https://developers.cloudflare.com/d1/get-started/) — database creation, bindings, and schema initialization.
- [R2 with Pages](https://developers.cloudflare.com/pages/tutorials/use-r2-as-static-asset-storage-for-pages/) — use a bound R2 bucket from Pages Functions.
