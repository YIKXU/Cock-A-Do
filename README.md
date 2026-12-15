# Cock-A-Do
<p align="center">
  <img src="public/mascot-peek.png" width="140" alt="Cock-A-Do">
</p>
A phone-friendly workspace for student group projects. Agree on deliverables, see what you need to do, keep project links together and get deadline reminders.

**[Open the public app](https://project-lknjr.vercel.app/)**

Built with React, TypeScript, Vite and Supabase. Inter, yellow To do pills and green Done pills keep the interface compact and readable.

## Current MVP

- Google sign-in, project creation and joining by private invite code.
- Guided deliverable setup, optional course name, task templates and one whole-team agreement. Shared scope/deadline revisions need unanimous approval; the current plan remains active meanwhile.
- **You:** only your tasks, grouped by deliverable, with your completed-task count. Finished tasks sort below unfinished ones.
- **Overview:** the shared deliverable count, every teammate’s tasks, completion controls and attributed comments.
- Add a task directly in either view. You assigns it to yourself; Overview can assign a teammate. Small task additions do not reset an active agreement.
- Shared project links in both views and an activity history. Owners can move personal target dates within the shared deadline.
- Account-wide reminder preferences, in-app reminders and optional Web Push per device.

Workload points, contribution percentages, external integrations and the old survey interface are outside the current MVP. Earlier backend records and survey privacy rules are preserved; the old source files are retained for reference.

## Reminder status

Phone delivery is configured on the live server, with an hourly Supabase schedule. Each device must opt in from Account and preferences. On iPhone/iPad, first add the site to the Home Screen using Safari and open the installed app. A real background push on a physical phone remains to be verified.

Resend is connected and the own-address setup test was confirmed Delivered. **Team email is off until a sending domain is verified.** The server-only test mode cannot accept an arbitrary recipient. The demo sends neither email nor phone notifications.

Only unfinished shared deliverables in active projects generate reminders. Personal task targets do not. See [reminder setup](.plans/reminder-setup.md) and the [deployment record](.plans/deployment-2026-12-11.md).

## Run locally

```sh
npm ci
cp .env.example .env.local
# Set the Supabase publishable key in .env.local.
npm run dev
```

Use http://localhost:5173/ for Google OAuth. Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` belong in browser settings. Server credentials, Resend keys and private VAPID keys stay in Supabase.

For an independent demo, choose **Explore the demo** or open `/?demo=1`. It runs the same SQL migrations in browser-local PGlite and lets you switch between You and Sam. Its records stay separate from cloud projects. The first launch downloads the local database engine; use one demo tab at a time.

## Database and permissions

Supabase migrations 001–007 are applied to the existing project. Apply the sequential migration files to a fresh environment; never edit an applied migration in place. Browser users call membership-checked RPCs rather than writing tables directly. Mutations use revision checks and row locks. Internal worker RPCs and subscription records are not exposed to browser roles. Earlier survey responses remain private until every member submits.

The app polls for project updates every eight seconds. It does not measure work in Docs or Canva, and task completion does not prove how much effort someone spent.

## Checks

```sh
npm run check
```

This runs lint, 47 tests, TypeScript and the production build. Tests cover shared agreements, authorization, task ownership, concurrent changes, reminder eligibility, time zones, duplicate claims, subscription cleanup, push encryption and safe notification links. Public sign-in and preference saving were also checked against the hosted app.

## Main files

- `src/App.tsx`: sign-in, projects, preferences and synchronization.
- `src/Workspace.tsx`: You, Overview, shared setup, tasks, comments and links.
- `src/NotificationSettings.tsx`, `src/notifications.ts`: device permission and subscription lifecycle.
- `public/sw.js`: background notification display and navigation.
- `src/api.ts`, `src/demo.ts`: cloud and isolated demo backends.
- `supabase/migrations/`: database workflow and authorization.
- `supabase/functions/`: private deadline delivery and restricted email testing.

AI coding assistance was used to build this implementation. Disclose that assistance as required by the hackathon.
