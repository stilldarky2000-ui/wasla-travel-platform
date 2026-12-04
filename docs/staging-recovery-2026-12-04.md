# Staging recovery checkpoint — 2026-12-04

This checkpoint preserves the recovery work on release-prep. It does not deploy anything.

## Saved changes

- The Worker maps-config endpoint reads GOOGLE_MAPS_PLATFORM_KEY; the Maps feature remains disabled.
- Firebase identity failures log only a fixed stage, provider HTTP status and allowlisted OAuth error code. Credentials and provider response bodies are not logged.
- Firestore trip images and gallery captions allow up to 30 items, retaining the canonical galleries.
- The supplier_dispatches index is versioned and referenced by firebase.json; hosting settings are preserved.
- Deployment tooling dependencies and the Pages header-preservation fix are saved.
- Staging seed, emulator validation and booking QA utilities live in scripts/staging. Their generated data and results stay under ignored work/staging-recovery.

## Last safe live booking check

Checked at: 2026-12-04T20:49:32.833Z.

- GET /api/config: 200; public Turnstile site key matched the expected build configuration.
- POST /api/bookings without a CAPTCHA token: 503 / SERVICE_UNAVAILABLE.
- Expected safe rejection: 400 / CAPTCHA_REQUIRED.
- Request ID: 258c8560-cdca-4e81-903f-98e4465d935d.
- No booking or notification was created by this check. The request failed before CAPTCHA validation. Full booking end-to-end success remains unverified.
- A fresh Worker log capture was unavailable because automatic approval timed out. The current 503 must not be attributed to a specific provider failure without fresh logs.

## Cloud state reported by the preceding recovery session

These are prior verification results, not new live checks performed for this Git backup:

- Firebase Auth authorized domains included staging.waslatravel.com.
- wasla-staging / (default) contained 21 approved canonical trips, 11 staging-only supplier directory records with blank contacts, and public storefront settings.
- The supplier dispatch index and updated Firestore rules were verified in that session.
- Maps billing/API setup and a browser key remained outstanding in that session.
- The user subsequently reported rotating the service-account secrets and deploying a new version. The safe booking check above still returned 503.

Cloud secrets are intentionally absent from Git. Firebase Auth domains, live database records, Cloudflare secrets and deployments remain cloud state and cannot be restored merely by checking out this branch.

## Recovery utilities

From the repository root, install the locked npm dependencies and build the staging frontend first. Seed preparation reads built assets under dist/assets:

~~~powershell
npm ci
npm run build:staging

# Local-only: prepare catalog data from repository sources.
node scripts/staging/seed-staging.mjs prepare

# Local-only: prepare synthetic booking input; sends no booking request.
node scripts/staging/check-bookings.mjs prepare

# Live staging check: no CAPTCHA token, no booking/email creation.
node scripts/staging/check-bookings.mjs safe
~~~

The seed plan/apply/verify modes require an existing Firebase CLI login and target only wasla-staging. Apply is an explicit cloud mutation and was not run for this backup. Run the validator only against the Firestore emulator at 127.0.0.1:8097 with project demo-wasla-staging-seed. It produces the validation record required before apply. The booking utility's submit mode creates a real staging booking and can send configured notifications; it requires explicit test intent and a fresh real CAPTCHA token.

The older staging-runbook-ar.md describes the original pre-deployment preparation phase; use this dated checkpoint to distinguish later recovery status.

## Validation before the Git backup

- Worker tests: 64 passed.
- Staging and Cloudflare configuration tests: 4 passed.
- Worker TypeScript check and browser-only bundle build: passed.
- Syntax checks for all three recovery utilities: passed.
- Local seed preparation: 33 documents for 21 approved trips; synthetic booking preparation: passed without submitting.
- Changed-file whitespace check and token/private-key pattern scan: passed.
- The emulator seed validator was preserved and syntax checked; it was not rerun against an emulator during this backup.
- No cloud deployment, secret update, seed apply or real booking submission was performed for this backup.
