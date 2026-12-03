# Cloudflare release preparation (local work; never a deployment record)

## Scope and task gates

The release target is Cloudflare Pages static hosting plus a separate Worker on the same custom domain's `/api/*` route. Firestore and Firebase Auth remain on Spark. No Cloud Run, Firebase Functions, Scheduler, paid Google Maps, AI, automatic WhatsApp, or payment gateway is a release dependency. The legacy code remains reference material until its launch dependency is removed in task 5. No Cloudflare/Firebase/GCP account was modified during this work.

Task 1: clean root/Functions installations completed in a separate directory; 33 tests, TypeScript and client/PWA production build passed. See dependency-installation.md.

Task 2 exposes `/api/health`, `/api/config`, `/api/maps-config` (empty Maps key), `/api/staff/session`, owner notification configuration status, and private voucher read/link issuance. The old sync endpoint is an authenticated no-op. Unknown or disabled endpoints return JSON errors; they never fall through to the SPA. Task 2 is not itself a launchable release.

Task 2 validation: the 33 legacy tests, 29 Worker tests and 2 release-feature runtime tests all passed (64 total, zero failures). Root and Worker TypeScript checks passed. The client/PWA build and browser-only Worker bundle passed. The release-feature test resolver and Worker build load only scoped project sources, avoiding inaccessible parent-directory traversal on this restricted host. No real Firebase/provider requests or deployment occurred.

Task 3 adds the same-origin booking route. It validates the request, recalculates its price from the approved Firestore trip, requires one Active supplier profile and (when linked) an Active supplier staff role, verifies Turnstile for guests, and atomically creates the booking, public status receipt and private idempotency record. Only verified owner/operations requests skip Turnstile. Browser creation of bookings and receipts remains denied for every role. The guest form no longer collects passport photos or stores full booking PII in local storage; it keeps booking details in memory and removes the legacy PII key. Empty Firestore booking collections no longer receive demo booking records.

Task 3 local validation: all 53 Worker tests, 5 booking-client tests, 33 root tests and 43 Firestore Rules emulator tests passed. Root/Worker TypeScript checks and the browser-only Worker build passed. The Vite/PWA production build passed using a writable temporary directory; its current largest client chunk is 896 kB before compression and still raises Vite's 500 kB advisory. The emulator used the dedicated demo project and local port only. No real Turnstile, Firebase, Cloudflare or provider request was made, and no cloud deployment occurred. Task 3 is locally complete but not yet validated against staging credentials or deployed infrastructure.

## Identity, permissions and errors

Firebase ID tokens are checked with WebCrypto against Google's trusted JWK endpoint: signature, algorithm, issuer, audience, subject, expiry, issued-at and verified email. Current staff roles are checked with the caller's token on every request. Service-account OAuth is used only after the Worker authorizes a request or validates a public booking. It bypasses Firestore Rules, so Worker input/authorization checks are mandatory.

The service-account credentials and voucher signer are Worker secrets: FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY, VOUCHER_LINK_SECRET. Keep the account's data permissions limited to what this deployment needs. Do not place private keys in Vite variables, Pages frontend settings, source files, tests, logs, or committed .dev.vars. No real credentials are included here.

Public guest booking is handled by the same-origin `POST /api/bookings` Worker route. The Worker recalculates the trip price, verifies approved trip and active supplier records, verifies Cloudflare Turnstile, and atomically writes the booking, zero-PII receipt and idempotency mapping through Firestore REST. Verified owner/operations requests may bypass Turnstile. Browser Firestore create rules for bookings and receipts stay denied for every role. The route returns the saved guest details only to the submitting browser; voucher reads still use the separate private capability. Passport images are not accepted in the public form; Operations requests documents separately when required.

Required non-secret settings: APP_URL, FIREBASE_PROJECT_ID, FIRESTORE_DATABASE_ID, BOOTSTRAPPED_OWNER_EMAIL, ENVIRONMENT, TURNSTILE_SITE_KEY. Required secrets for public booking: FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY, VOUCHER_LINK_SECRET, TURNSTILE_SECRET_KEY. Use separate staging/production values, credentials and limiter namespace IDs. Wrangler placeholders are intentionally non-operational; replacing only the project/database is not sufficient.

Rate Limiting bindings fail closed when missing or unavailable. They are approximate per Cloudflare location, not a strict global quota or invoice cap. The binding's availability on the actual free account and Worker CPU performance are not established by local tests. Workers Free CPU/quota constraints must be checked during the separately approved staging validation; never upgrade billing as a fallback. Booking POST bodies are limited to 8KiB; other POST bodies are limited to 1KiB of actual streamed bytes. Error responses have generic messages and matching X-Request-ID identifiers; provider exceptions, request bodies and credentials are not logged.

AI, ads, voice, website conversations and Maps are guarded off in the frontend and Worker. Hotel entry stays manual. The frontend is not redesigned. A retained legacy Express server is not the public release runtime.

## Local checks

Run npm test, npm run test:worker, npm run test:release-features, npm run lint, npm run check:worker, npm run build, and npm run build:worker. The worker bundle contains browser/WebCrypto code only; its build rejects external/Node source imports. These commands do not deploy. Mocked provider/identity tests never contact real Firebase or send messages.

On the restricted Windows host, use a writable work directory for TEMP/TMP/TMPDIR when building the PWA. Building does not verify Cloudflare account configuration, actual IAM, a deployed route or real email arrival.

## Future routing requirements — do not execute during local preparation

Attach the custom domain to Pages first, then configure a Worker Route for `/api/*` in the same Cloudflare DNS zone. A Worker Custom Domain is not a substitute for this route. Disable workers.dev and preview URLs for the API. Use fail-closed routing on free quota exhaustion.

Pages must be uploaded from an isolated static artifact directory that has no Firebase `functions` sibling/root discovery. Do not connect the repository root as an unreviewed Pages Functions project: its existing functions directory is Firebase code. Production/staging Firebase frontend build isolation and the final artifact process are completed in task 7.

Reference documentation: https://developers.cloudflare.com/workers/configuration/routing/routes/ ; https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/ ; https://developers.cloudflare.com/workers/platform/limits/ ; https://developers.cloudflare.com/pages/functions/get-started/ ; https://firebase.google.com/docs/firestore/use-rest-api .
