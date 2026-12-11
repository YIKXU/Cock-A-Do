# AGENTS.md — Cross-Agent Guardrails (Antigravity & ChatGPT/Codex)

This repository (`group-project-workspace`) is worked on with both **Google Antigravity** and **ChatGPT/Codex**. Follow these rules on every turn so sessions never clash, overwrite each other, or drift from live services.

## 1. Multi-Agent Anti-Clash Rules
- **Pre-flight disk & git check:** Before editing any file, run `git status --short --branch` and `git log -n 3 --oneline`, and re-read target files from disk rather than relying on earlier chat context.
- **Never discard uncommitted work:** Never run `git reset --hard`, `git checkout --`, or `git clean` without explicit user approval. If uncommitted edits from another agent exist, inspect `git diff` and integrate cleanly.
- **Ask before pushing or switching branches:** Do **not** run `git push` or create/push `main` unless explicitly requested by the user (pushing triggers GitHub/Vercel deployments).
- **Database & migration parity (`supabase/migrations/`):**
  - `001_workspace.sql` is already applied to live Supabase (`bjjqouorsvlwpvvrcsto`). Do not edit applied migrations in place.
  - Add every schema or RPC change as a new sequential migration (`002_<name>.sql`, `003_<name>.sql`, ...).
  - `src/migrations.ts` automatically discovers and applies all `supabase/migrations/*.sql` files in lexical order for both `npm test` (`src/workflow.test.ts`) and the local PGlite demo (`src/demo.ts`).
  - Never apply ad-hoc DDL to live Supabase without committing the matching migration file.
- **Secrets & environment safety:** Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` belong in `.env.local` or browser code. Never commit `.env*` (except `.env.example`), service-role keys, database passwords, or Google OAuth secrets.
- **Dev server & port (`5173`):** `npm run dev` binds to port `5173` (`--strictPort`). Check whether port `5173` is already listening before starting another server. Always test Google OAuth at `http://localhost:5173/` (not `127.0.0.1`).
- **Verification gate:** Always run `npm run check` (`lint` + `test` + `build`) before committing or finishing a code change.

## 2. Shared Stack Reference (Non-Secret IDs)
- **GitHub:** `https://github.com/YIKXU/group-project-workspace` (active branch: `feature/essential-mvp`; Vercel production branch target: `main`)
- **Supabase:** project ref `bjjqouorsvlwpvvrcsto` (`ap-southeast-1`, `https://bjjqouorsvlwpvvrcsto.supabase.co`), RLS + 5 RPC endpoints, Google Auth enabled
- **Google Cloud OAuth:** project `heroic-vine-517213-b4`, Web Client ID `227201570150-4ure8fdu39l1pgumvqvmfg3q4mm5ecep.apps.googleusercontent.com` (Testing mode; JS origin `http://localhost:5173`, callback `https://bjjqouorsvlwpvvrcsto.supabase.co/auth/v1/callback`)
- **Vercel:** project `group-project-workspace` (`prj_LVrnJGoaYkn9VzmPwHbl94fq9sB0`), public URL `https://project-lknjr.vercel.app/`. Production now tracks `feature/essential-mvp`; pushing that branch triggers a public deployment. SPA routing/headers are in `vercel.json`.
- **Live rollout (11 December 2026):** migrations 001–007 are applied and tracked; do not edit them in place. Deadline worker deployed; phone delivery enabled; one hourly Supabase Cron job active. Resend own-address test delivered; team email remains disabled until a sending domain is verified. Physical phone receipt is not yet verified. See `.plans/deployment-2026-12-11.md`.

## 3. Key Files
- `src/App.tsx`: sign-in, project selection, polling sync
- `src/AgreementPage.tsx`: scope editor, approvals, amendments, history
- `src/WorkPage.tsx`: task updates, resource links, extra work
- `src/ReviewPage.tsx`: private surveys, reconciliation, contribution report
- `src/api.ts`: Supabase RPC client; `src/demo.ts`: local PGlite demo client
- `src/migrations.ts`: sequential local migration runner for demo & tests
- `src/logic.ts`, `src/types.ts`: report math, defaults, shared types
- `src/workflow.test.ts`: PGlite database integration tests
- `supabase/migrations/`: authoritative Postgres schema and RPC migrations
