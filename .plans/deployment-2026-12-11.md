# Cock-A-Do live deployment — 11 December 2026

Public URL: https://project-lknjr.vercel.app/

## Completed

- Committed and pushed the coordinated workspace to the existing private GitHub repository. Vercel built and promoted the app to Production. Its two browser-safe Supabase variables are configured in Production. Production branch tracking was changed from the nonexistent `main` branch to the repository's existing `feature/essential-mvp`, so future approved pushes publish automatically. No server secrets belong in Vercel's frontend variables.
- Recorded the already-installed migration 001, previewed migrations 002–007, then applied them using Supabase's deployment tool. All seven versions appear in hosted migration history. The existing project record was preserved.
- Deployed `deadline-reminders` with its shared module. The endpoint accepts authenticated scheduled POST requests using its own server secret. Google and Supabase credentials remain in their existing service settings.
- Stored VAPID keys, cron secret, app URL and sender settings in private Edge secrets. The database exposes only the public VAPID key and delivery readiness to signed-in app users.
- Created the two named Vault entries and one Cron job, `cockado-deadline-reminders`, on `0 * * * *` (hourly, at the hour). Phone readiness is on. Team email readiness is off.
- The first timed run at **22:00 Singapore time** succeeded, and its actual HTTP response was 200 with zero delivery failures. No devices were subscribed at that point. The scheduler's HTTP timeout is explicitly 120 seconds so a populated batch has time to finish.
- Created a Resend key with Sending access and stored it privately in Supabase. Added a server-only test mode fixed to the configured Resend account address. The actual test returned HTTP 200 and Resend recorded Delivered, subject “Cock-A-Do reminder test”. No team email was enabled.
- Verified the public page, manifest, icons and service worker return HTTP 200. The worker script has `Cache-Control: no-cache`. Google sign-in returned to the public site, loaded the existing project and saved reminder preferences.
- Verified the worker with zero subscribed devices: HTTP 200, phone channel active, no failures or sends, email skipped.
- Local validation: 47 tests, lint, TypeScript build and Deno function check pass. Node and Deno both generated encrypted Web Push requests without errors.

## Phone activation

On iPhone/iPad, open the public URL in Safari, use Share → Add to Home Screen, and launch the installed app. Sign in, open Account and preferences, choose Enable on this device, and allow notifications. Android users can enable notifications in a supporting browser. Preferences apply across projects; device permission is specific to that device.

Test on this device checks local display. An actual background push still needs verification on the user's physical phone. Only unfinished shared deliverables in active, agreed projects generate scheduled reminders; local demo projects and personal task targets do not.

## Google sign-in scope

The actual authorization redirect requests only `email profile`. Google Auth Platform remains External / Testing. Google's documented basic-identity exception permits users outside the tester list for these scopes. No Gmail, Drive or other sensitive scope is requested. Publishing the Google app's branding is a separate future step; branding edits attempted during setup were discarded after Google returned a save error. Another person's account and institution-managed account policies have not been tested.

References: [Google basic-identity testing exception](https://support.google.com/cloud/answer/15549945?hl=en), [Google OAuth app states](https://developers.google.com/identity/protocols/oauth2/production-readiness/overview), [Resend test-domain restriction](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain), [Apple web push requirements](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers).

## Remaining verification

- Enable notifications and confirm a real background push on a physical phone.
- Verify an owned sending domain before enabling email for teammates.

No private keys or tokens are included in this record. This project has no configured Space mapping; the deployment record is saved locally in the repository under `outputs/`.
