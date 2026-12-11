# Cock-A-Do reminder delivery

The public app is live at https://project-lknjr.vercel.app/. Supabase migrations 001–007 are recorded as applied. The phone reminder server is deployed and enabled, with one active hourly Cron job. Devices still need to opt in before receiving pushes; receipt on a real phone has not yet been verified.

Resend is connected using a Sending access key stored only in Supabase. The operator-only `test-email` mode sent to the configured account address, and Resend reported Delivered. The caller cannot select the recipient. Team email remains off (`email_ready=false`) because there is no verified sending domain. `REMINDER_TEST_EMAIL` controls the single allowed test recipient; the browser never receives the cron secret or email API key.

The empty-recipient production worker check returned HTTP 200 with phone delivery enabled, zero sends and zero failures. Public Google sign-in and preference saving were verified. See [deployment-2026-12-11.md](deployment-2026-12-11.md) for the rollout record. The activation procedure below is for a new environment or recovery; do not duplicate the existing schedule.

## Behaviour

- Account preferences apply across projects: advance days, overdue follow-up, email choice and time zone.
- Only active projects and unfinished, unarchived shared deliverables generate reminders. Personal task targets do not trigger messages.
- One upcoming reminder and one overdue follow-up per deliverable/due date. Email deduplicates per member; phone delivery deduplicates per subscribed device.
- Changing the shared due date creates a new reminder opportunity. Changing a personal target does not.
- The bell checks reminders while the app is open. The server checks email/phone reminders hourly. These are calendar-day reminders, rather than an exact chosen time.
- Phone notification text is generic on the lock screen. Opening it goes to the project Overview and the deliverable. Email opens the project Overview. Access still requires membership and sign-in.
- Devices opt in from account preferences. Browsers ask permission only after Enable is pressed. Students can turn a device off without affecting email or another device. Explicit sign-out also removes that browser's subscription.
- iPhone/iPad users need the installed Home Screen web app (iOS/iPadOS 16.4 or later). Android and desktop support depends on the browser. The app explains unsupported, blocked and installation states.
- Test on this device checks the browser's notification display. It is separate from testing a message sent by the server.

## Activation order

1. Apply all pending sequential migrations **002–007** to Supabase. Migration 001 is already live and must remain unchanged. Commit the migration files with the corresponding app rollout. This document does not authorize a GitHub push.
2. Publish the app at a stable HTTPS URL. Configure Supabase's Site URL and allowed production redirect URLs, including project query links, and the Google OAuth production origin. The root-hosted app must serve `/sw.js`, the manifest and icons. Vercel configuration prevents caching the worker.
3. Generate one VAPID key pair locally with the installed `web-push` package. Keep the private key in server settings; never put it in a browser environment variable or a public Page. Keep the same pair for later deployments. A key rotation requires device re-enrolment.
4. Configure Edge Function secrets using `supabase/functions/deadline-reminders/.env.example` as a field list:
   - `APP_URL`: the public HTTPS site origin.
   - `REMINDER_CRON_SECRET`: a strong random secret used only by Cron and the worker.
   - Phone: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (a real contact `mailto:` address).
   - Email: a Resend account, its `RESEND_API_KEY`, and `REMINDER_FROM` with an approved sender. Resend test senders have recipient restrictions.
   - Supabase supplies its service-role credentials to the Edge runtime. They must stay server-side.
5. Deploy `supabase/functions/deadline-reminders` using the checked-in `supabase/config.toml`. The worker verifies the cron secret and only accepts POST. Channels operate independently.
6. From a trusted service-role connection or the Supabase SQL editor, set readiness for the channels being activated:

   ```sql
   select public.workspace_configure_delivery(
     p_public_key := '<VAPID public key only>',
     p_push_ready := true,
     p_email_ready := false
   );
   ```

   Enable email separately after its sender and secrets exist:

   ```sql
   select public.workspace_configure_delivery(p_email_ready := true);
   ```

   Both flags default to false. Authenticated app users can read readiness and the public key, but cannot change them. The private key is never stored in this table. The worker will not claim jobs for an unconfigured channel.

7. Enable phone notifications from the public app on a test device and save reminder preferences. Use a controlled two-person test project, agree the plan, and choose a deliverable due within the configured reminder window. Manually invoke the worker with the cron secret. Verify an actual email, actual background phone notification, its tap destination, opt-out, completed-deliverable suppression, and a repeated invocation without a duplicate. Test on a real iPhone Home Screen app and an Android browser before claiming mobile support is verified.
8. Add `cockado_project_url` and `cockado_reminder_secret` to Supabase Vault. Run `supabase/schedule-reminders.sql` once to schedule hourly delivery. Confirm the next run in Cron history. Do not create another scheduler for the same worker.

To pause sending, call `workspace_configure_delivery(p_push_ready := false, p_email_ready := false)` from the trusted server connection. Existing devices can still opt out. Unpausing can deliver reminders that have not already been sent.

## Delivery limits and recovery

Worker claims are leased for 15 minutes and capped at 20 jobs per channel per invocation. Email calls are spaced to reduce rate limiting. Phone requests are encrypted and sent in parallel with a ten-second request timeout. Errors are counted without logging email addresses, subscription keys or payloads. A 404/410 push response removes the expired subscription. Temporary failures remain retryable.

Uncertain jobs stop automatic retrying after 23 hours and need inspection. Email retries retain the same payload and Resend idempotency key. Phone retries retain the same notification tag/topic to reduce visible duplicates; Web Push cannot guarantee exactly-once display. A reminder can arrive if its deliverable is completed after the server has already claimed it. Operating-system focus modes, permissions, offline devices and browser delivery policies can delay or suppress display.

## Verification for this change

Local checks cover database authorization, safe push providers, subscription ownership/removal, reminder preferences and time zones, duplicate claims, claim tokens, completed/archived suppression, expired devices, encryption, HTTP delivery outcomes, Resend idempotency, permission timing and service-worker click safety. The Supabase Deno runtime type check and local encryption smoke check pass without sending messages.

The browser check covered the simplified You page, Overview's shared count, in-app reminders, saving account preferences and a 390px phone layout without horizontal overflow. Public OAuth and saving cloud preferences also pass. The own-address server email test is confirmed Delivered. Physical phone receipt, assistive technology and slowed animation playback remain unverified. The hourly job is active; see the deployment record for timed-run verification.

Sources: [Apple web push requirements](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers), [WebKit Home Screen web push](https://webkit.org/blog/13878/), [Resend idempotency](https://resend.com/docs/dashboard/emails/idempotency-keys), [Supabase scheduling](https://supabase.com/docs/guides/functions/schedule-functions).
