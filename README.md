# groupwork MVP

A minimal student group-project workspace: agree on the scope, coordinate work and links, then agree on a contribution report. Built with React, TypeScript, Vite and Supabase Postgres/Auth.

## Run locally

```sh
npm ci
cp .env.example .env.local
# Put your Supabase publishable key in .env.local.
npm run dev
```

Open **http://localhost:5173/**. On the original development machine `.env.local` is already configured, and the schema is already applied to the existing Supabase project. Avoid using `127.0.0.1` for Google sign-in: the configured allowed return origin is `localhost`.

Use **Continue with Google** for real shared projects, or **Try the local demo** to explore with two sample members. A signed-in user can also enter the demo from the header, then exit it to return to their real account.

## What works

1. Create a project and invite 1–3 teammates with a private code. Google identifies real users; display names never grant access.
2. Collaboratively draft deliverables, owners, deadlines, completion criteria, workload weights and team expectations. Active weights must total 100 before approval.
3. Everyone approves the same agreement version. Edits reset approvals; new members joining the draft reset approvals too. Membership locks when the initial agreement becomes active.
4. Owners update task status, blockers and evidence once. Everyone can add project-resource links without an approval step.
5. Material changes are batched into a proposed amendment. The previous agreement remains active until everyone approves. Tasks are archived, not hard-deleted; old versions remain in history.
6. Record unplanned work immediately. It receives no automatic credit; it can be brought into scope through an agreed amendment.
7. After the project deadline, open independent final surveys. Each member sees existing work evidence, suggests contribution splits, and flags disputes. Submitted surveys are immutable and stay private until everyone submits.
8. Review the revealed surveys, propose final task outcomes and shares, and collect whole-team approval. Revisions reset final approvals.
9. The final report credits `task weight × agreed share`. Unfinished and disputed weight remains visible and unallocated; it is not renormalized away. The closed project becomes read-only.

## Try the entire flow alone

1. Click **Try the local demo**, then open **Student research project**.
2. Approve the draft as **You**, switch the **Acting as** menu to **Sam**, reopen the project, and approve as Sam.
3. Use **Work & links** to submit each member's work while acting as that member. A completion note is sufficient when there is no external integration.
4. Optionally propose an amendment and approve it as both members.
5. Open **Final review → Open final surveys**. The sample deadline is yesterday so you can test this immediately; real projects enforce their deadline on the server.
6. Submit an independent survey as each member. Suggest different shares to exercise dispute handling.
7. Propose the final allocation, then approve as both members. Leave a task unfinished to see its weight stay separate from credited percentages.

Demo data stays in this browser's IndexedDB, separate from Supabase. The demo uses a local Postgres engine (PGlite) running the same migration and RPCs. Member switching is exclusively a demo feature and cannot impersonate real Supabase users. The first demo launch downloads roughly 16 MB of database assets. After all demo projects are closed, entering the demo again creates a fresh sample alongside the finished report. Use one demo tab at a time.

## Supabase setup for a new environment

- Create a Supabase project; enable Google Auth with the callback shown in its provider settings.
- Apply `supabase/migrations/001_workspace.sql` once in the SQL editor. For an all-or-nothing initial install, wrap the script in `begin;` and `commit;`. It creates new tables/functions and does not drop existing data. Subsequent schema changes should use new migrations.
- Add `http://localhost:5173/` and your exact hosted return URL to Auth's allowed redirect URLs. Set Site URL to your hosted origin.
- Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` locally and in the host's environment configuration.
- Only these two browser-safe values belong in the frontend. Never use a database password, Google client secret, or Supabase service-role/secret key in browser code.

The existing project is `bjjqouorsvlwpvvrcsto` (Singapore). Google OAuth is currently in **Testing**, with the owner's personal Google account added. Check tester access before sharing with other people.

## Data and permission model

The client calls five membership-aware SQL endpoints: list, snapshot, create, join and command. Four tables hold workspaces, memberships, independent reviews and append-only events. RLS is enabled, direct table access is revoked from browser roles, and internal validation functions are not exposed to the API. Commands lock the workspace row and check its revision, so concurrent edits fail clearly instead of silently overwriting data. Survey contents are returned only to their author until all responses are submitted.

This MVP polls the selected project every eight seconds. Forms retain local edits, and critical proposal forms check the version they began editing. Deadlines use UTC and final surveys open after the selected calendar date ends. Evidence URLs are references; the app does not verify that external work is complete or automatically measure Docs/Canva activity. Contribution percentages are team-approved allocations, not objective effort measurements or grading recommendations.

## Checks

```sh
npm test
npm run lint
npm run build
```

The integration tests execute the actual migration in PGlite/Postgres and cover membership, direct-access denial, unanimous/versioned approvals, stale updates, immutable entries, owner-only submissions, evidence requirements, extra work, private surveys, disputes, deadline enforcement, final share validation, and the unchanged 100-point baseline. Live Google sign-in, project creation, agreement editing, resource creation and reload persistence were also smoke-tested against the configured Supabase project.

## Hosting and source layout

`vercel.json` configures a Vite build, `dist` output and SPA fallback. Vercel is connected to the repository, but production deployment and host environment variables are separate from this local MVP delivery. Set the two public environment variables before deployment, then test the hosted OAuth return URL.

- `src/App.tsx`: sign-in, project selection and state synchronization.
- `src/AgreementPage.tsx`: scope editor, approvals, amendments and history.
- `src/WorkPage.tsx`: task updates, resource links and unplanned work.
- `src/ReviewPage.tsx`: private surveys, reconciliation and contribution report.
- `src/api.ts`: Supabase transport; `src/demo.ts`: isolated local demo transport.
- `src/logic.ts`: report calculations and form defaults.
- `supabase/migrations/001_workspace.sql`: authoritative workflow and permission checks.

The MVP intentionally omits automatic integrations, file hosting, chat, notifications, team-member changes after activation and unilateral edits to a closed report. AI coding assistance was used to build this implementation; review and disclose that assistance for any hackathon submission.
