# Staging email acceptance test (for Ahmed)

Nothing here is live until you run this. The automatic sender (cron) is OFF in the code. Real customer sending stays off until you say the test passed.

## Before you start (developer does this once, with your OK)
1. Turn on the cron in `workers/api/wrangler.toml` (`*/10 * * * *`) and deploy to STAGING only.
2. Check on staging that OWNER_ALERT_EMAIL is your email.

## Test 1: normal confirmation
1. On https://staging.waslatravel.com make a booking for a date in the future (not in the past). Use YOUR OWN email as the guest email.
2. Open the real owner panel. Open that booking. Change it to Confirmed and save.
3. Close the browser tab right away. This is on purpose.
4. Wait up to 10 minutes.
5. Check your inbox. Pass if: ONE confirmation email arrived, the pickup time is right, the Wasla number and branding show, and the voucher link opens a working voucher.
6. Open the booking in the panel again. Pass if the green line says the email was sent, with the time.
7. Save the booking again with no change. Wait 10 minutes. Pass if NO second email arrives.

## Test 2: failure is visible and can be retried
1. Make a second test booking. Use an email address that is clearly wrong, for example `nobody@invalid`.
2. Confirm it in the panel and wait up to 10 minutes.
3. Pass if: you get an alert email (it shows only the booking number), and the booking in the panel shows a RED line "NOT sent to the guest" with a Send now button.
4. Correct the guest email on the booking and save. Press Send now.
5. Pass if: the red line turns green, and the guest email arrives ONCE.
6. Press "Send again" once on purpose. Pass if exactly one more email arrives (this is the only way to send twice).

## Test 3: cancel
1. Change the first test booking to Cancelled and save. Wait up to 10 minutes.
2. Pass if one cancellation email arrives and the panel shows it as sent.

## Warnings
- With the cron on, any future-dated booking in Confirmed or Cancelled status gets an email. Fake emails will bounce and trigger the red alert.
- Old trips (date in the past) are skipped on purpose.
- Reminder emails go the day before from 8am Cairo time. Follow-ups go the day after from 10am.
- If any step fails, do not go live. Tell the developer which step.
