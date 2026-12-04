# Cloudflare release preparation — current local state (2026-12-04)

Nothing has been deployed or changed in Firebase, Google Cloud, Cloudflare or Resend during this task.

The current runtime is static Cloudflare Pages plus a same-origin Cloudflare Worker using Firebase Auth/Firestore on Spark and Resend for two booking messages. No Cloud Run, Firebase Functions, notification_outbox, Scheduler, AI, paid Maps, automatic WhatsApp or payment gateway is required. Retained Express/Functions modules and tests are legacy reference, not launch artifacts.

## Configuration and packaging

Frontend configuration is selected with Vite mode. npm run build and npm run build:staging select the tracked public .env.staging; npm run build:production requires independently supplied .env.production.local or build variables. Production deliberately has no staging fallback. Firebase browser API keys are public web identifiers, never service-account credentials. The old fixed firebase-applet-config.json remains only for retained legacy tooling.

Staging project: platinum-rarity-67k72. Named database: ai-studio-waslatravelhurgh-3fa1bc37-c47f-4aef-af93-bd53d7bb71d1. The frontend, Worker and firebase.json rules target all agree. Worker transports reject a missing database rather than falling back to default. Existing root emulator configurations stay in place unchanged; the new firebase.staging-test.json explicitly tests the named database in a demo project.

The host staging.waslatravel.com is confirmed for the requested instructions; cloud publication and domain attachment still require separate authorization. workers/api/wrangler.toml owns the exact /api and /api/* Routes before the Pages origin/SPA fallback. It disables workers.dev and preview URLs. cloudflare/pages/wrangler.toml points at the isolated static public artifact. Build with npm run build:pages:staging. Never upload from the repository root: its functions/ directory belongs to legacy Firebase code. The packaging script refuses a pre-existing populated artifact to prevent stale files.

## Notifications and permissions

See [staging-email.md](staging-email.md) for atomic Pending logs, independent sends, failure/manual follow-up and replay behavior. Sent means provider acceptance, not delivery. Browser audit writes are denied for every role. Missing secrets and provider failures do not invalidate a persisted booking.

The Worker currently needs a Firebase service account email/private key for Firestore REST OAuth. User ID tokens remain subject to Rules for live staff role checks; service OAuth uses IAM and bypasses Rules. Configure the least necessary database access. No full account JSON needs to be uploaded. Federation can avoid private keys but is more complex; a public Firebase web key cannot replace the server identity.

Required Worker secrets (names only): FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY, VOUCHER_LINK_SECRET, TURNSTILE_SECRET_KEY, RESEND_API_KEY. Required non-secret values include APP_URL, FIREBASE_PROJECT_ID, FIRESTORE_DATABASE_ID, BOOTSTRAPPED_OWNER_EMAIL, ENVIRONMENT, TURNSTILE_SITE_KEY, RESEND_FROM_EMAIL and OWNER_ALERT_EMAIL. The last two still require the owner's actual sender/operations addresses.

## Quotas and deployment gate

Eligibility of this exact named database for free usage remains unconfirmed from local files. Firebase's AI Studio integration documentation describes an AI shared quota group requiring no Cloud Billing; the name alone does not prove this database's membership. Confirm its existing quota group and Spark status before any deployment. Never enable Blaze as a workaround. Exhausting a shared quota can affect the other databases in that group.

Local tests do not establish deployed IAM, real email arrival, Turnstile hostname configuration, Worker Free CPU usage or actual account routing. Those require a separate explicitly approved staging validation. Keep free routing fail closed; never select fail open on Worker quota exhaustion.

Detailed Arabic setup, secret entry and future deployment steps: [staging-runbook-ar.md](staging-runbook-ar.md). These are future instructions, not an execution record.

Primary references: [Firebase AI Studio quotas](https://firebase.google.com/docs/ai-assistance/ai-studio-integration?hl=en), [Firestore pricing](https://firebase.google.com/docs/firestore/pricing), [Firestore REST authorization](https://firebase.google.com/docs/firestore/use-rest-api), [Cloudflare Routes](https://developers.cloudflare.com/workers/configuration/routing/routes/), [Pages domains](https://developers.cloudflare.com/pages/configuration/custom-domains/).
