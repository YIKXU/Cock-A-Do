# Cock-a-do implementation — 11 December 2026

## Live deployment

Cock-A-Do is public at https://project-lknjr.vercel.app/. Supabase migrations 001–007 are applied and tracked; the existing project was preserved. Public Google sign-in and account preferences work. The phone reminder worker and one hourly Cron schedule are active. Each phone must opt in; physical device receipt remains to be checked. Resend's restricted own-address email test was delivered. Team email is disabled until a sending domain is verified. See [deployment-2026-12-11.md](deployment-2026-12-11.md).

The sections below are the implementation history and retain their original verification status at each stage.

## Progress summary and notification update

You now shows only the member's task count. Deliverable heading status pills have been removed from You; individual task pills remain. Shared deliverables done is displayed on Overview.

Phone notification opt-in, device opt-out and a local display test are prepared in account preferences. A push-only service worker opens the project Overview. New migration 007 adds private device subscriptions, public readiness settings and a server-only push outbox. The scheduled reminder function can send email and encrypted Web Push independently. Completed/archived work is excluded, retry claims are deduplicated, and expired devices are removed. Explicit sign-out disconnects the device. No app caching or native app build was added.

All pending migrations are now **002–007**. No live migrations, deployment, email activation or phone subscription were performed. Both external delivery channels default to off until configured. Activation and operational limits are documented in [reminder-setup.md](reminder-setup.md).

Validation: 47 tests, lint and production build pass. Supabase's Deno runtime type check and Web Push encryption smoke check pass; no network message was sent. Browser verified You, Overview, in-app reminders, saving preferences and the phone layout at 390px. Actual background delivery remains unverified until service activation.

## Scheduled You / Overview update, completed 11 December

The first tab is now You, opening by default for active projects. It shows only the current member's tasks, grouped by deliverable, with small completion counts and right-aligned yellow To do / green Done pills. Completed tasks follow unfinished tasks. Empty personal groups remain available for adding tasks. The second tab is Overview and shows the full team's deliverables and responsibilities.

Both tabs use the same task and Project links records. Adding in You fixes ownership to the current member; Overview retains the teammate selector for outlining team work. The contribution-survey form is no longer displayed in You; its existing backend, source and stored responses are preserved. Draft project creation still opens shared setup in Overview.

The header now uses the transparent peeking mascot with no navy box or clipping. Displayed branding, browser title, manifest name and future email copy use Cock-A-Do.

Validation: 35 tests, lint and production build pass. Browser exercised adding/completing a personal task, adding a task assigned to another teammate from Overview, personal filtering, task/link sharing between tabs, and phone/desktop layout. No overlap between task text and pills or horizontal overflow was found. Slowed animation playback and assistive technology remain unverified. This change has no new database migration and does not deploy the previously pending Supabase migrations or activate Resend.

## Latest workspace simplification

The separate Team plan page is removed. Existing deliverables have an inline Add task form with title, teammate and target date. Small tasks save immediately in active projects, are attributed in history, and do not reset the shared agreement. Draft additions reset initial approvals. Task IDs prevent duplicate retries. Shared scope/deadline edits use Edit deliverables and an inline agreement panel; proposals remain separate until everyone agrees. If a quick task is added while a proposal is waiting, it survives when that proposal is accepted. Completed deliverables must be reopened before adding tasks.

Course name is collected with the project name during creation. With no course, the due date occupies its former label position. Dropdown arrows have dedicated spacing.

Migration 006 adds the task command; all migrations 002–006 remain pending on the live server. Local demo task creation was exercised through the visible form. Repository lint, 32 database tests and the production build pass. The rest of this document records the initial implementation and deployment requirements.

The selected design is Pocket companion, with bundled Inter, yellow accents, neutral readable surfaces, and the supplied cockatiel artwork. Both light and dark appearances follow the device preference. To do pills use #FFD35A; Done uses #86D7A0; both use #171717 text. Status metadata uses rounded labels, without dot separators or filler lines.

## Implemented locally

- Project home shows upcoming deliverables per project. Create and Join open dialogs.
- Guided setup: course, deliverable templates, completion criteria, owners and dates; then one shared agreement. No workload points or contribution percentages.
- Draft members can collaborate. Joining resets approvals. Active plan revisions keep the current plan until everyone approves; earlier entries are archived rather than deleted.
- Tasks appear directly underneath deliverables. Owners mark To do / Done. Done tasks sort to the bottom within the deliverable. Own target dates can change without team approval, bounded by the shared deliverable date; history records changes.
- Any teammate can mark a deliverable done or reopen it. Completion author and time are recorded. Attributed comments support discussion and blockers.
- Shared project links, activity history, one-time account reminder preferences and in-app upcoming/overdue reminders.
- Recap opens after the project deadline in Singapore time and locks work updates. One short contribution account per member; only their own is visible until everyone submits. Missing replies are never treated as zero contribution.
- Supabase RPC authorization, revision checks, no direct table writes from the client. Local demo uses the same sequential migrations as the server.

## Not yet activated on live services

The new migrations have NOT been applied to live Supabase. The current signed-in cloud workspace reports the missing update. The complete redesigned flow is available in the local demo at http://localhost:5173/?demo=1. No push or live deployment was performed.

Apply and track migrations 002–007 before rolling out the frontend. Applied migration 001 was preserved. Existing project records remain present; old plans can be reviewed into the new plan flow.

Email is prepared using Resend, but actual email sending is NOT configured, deployed or exercised. It requires:

1. A Resend API key and verified sender (a test sender is restricted by Resend).
2. Server-only Edge Function secrets: RESEND_API_KEY, REMINDER_FROM, REMINDER_CRON_SECRET, APP_URL. The standard SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY stay server-side.
3. Deploy `supabase/functions/deadline-reminders` with `supabase/config.toml`.
4. Put the project URL and matching cron secret in Supabase Vault, then run `supabase/schedule-reminders.sql` once. It schedules the worker hourly.
5. Send a controlled test to verify delivery before inviting real teammates.

The server outbox deduplicates one upcoming reminder and one overdue follow-up for each member/deliverable/due-date combination. Completed, archived and inactive work is excluded when claiming. Retries use the same frozen payload and Resend idempotency key; uncertain jobs stop auto-retrying after 23 hours for manual inspection, inside Resend's 24-hour idempotency window. Supabase cron and actual inbox delivery are not verified locally.

References: [Resend sending](https://resend.com/docs/api-reference/emails/send-email), [Resend idempotency](https://resend.com/docs/dashboard/emails/idempotency-keys), [Supabase scheduling](https://supabase.com/docs/guides/functions/schedule-functions).

## Validation

Repository lint, database integration tests and production build pass. Browser exercised account recovery, onboarding, home, create with date entry, templates, invite joining, both-member approval, active workspace, task completion and sorting, attributed comments, team plan and recap summary. Phone workspace at 390px and plan editor at 320px fit without horizontal overflow. Desktop workspace was inspected at 1100px. Browser console had no errors during the final demo check.

Native date entry needed input-event handling; this was fixed and project creation subsequently verified. Actual OAuth sign-in, live database migration, Resend delivery, assistive technology and slowed animation playback remain unverified. Existing PGlite build warnings concern the lazy-loaded local demo bundle.
