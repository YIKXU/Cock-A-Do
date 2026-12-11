# Momen research and current project direction

Checked against official documentation on 10 December 2026 (Singapore time).

Decision update: the user declined Momen after this research. Continue with the existing React/Supabase app. The subsequent design request is recorded in [the UX blueprint](cock-a-do-ux-blueprint.md); the Momen recommendation below is historical research, not the current plan.

## Current instruction

The user authorised implementing the reduced Cock-a-do MVP one feature at a time, starting with a visual-design discussion. The user then explicitly paused that design discussion to research Momen first, aiming to conserve ChatGPT usage. No visual direction has been selected and no Momen migration, paid purchase or external project creation has been authorised by this research request.

The reduced feature scope is:

1. Project home with upcoming deliverables grouped by project.
2. Quick setup with templates, owners, deadlines and an initial agreement.
3. Shared tasks, links, blockers and identified deliverable comments.
4. One reminder channel for approaching shared deadlines/overdue commitments.
5. Simple project recap of planned work, submitted work and members' accounts of their contributions.

The earlier detailed metric exploration is a set of proposals, not a requirement to implement automatic difficulty scoring or a full dispute-resolution system.

## What Momen does

Momen combines a visual/no-code editor with AI Copilot, a managed database, authentication/permissions, server-side workflows called Actionflows, external API integration, and deployment. Copilot can create and edit pages, components, theme settings, tables, relations, permissions, Actionflows and APIs from instructions. Its normal output is editable Momen resources rather than a conventional React repository.

Official sources:
- https://docs.momen.app/docs/build_with_ai/
- https://docs.momen.app/docs/build_with_ai/ai_copilot/
- https://docs.momen.app/docs/code/headless/

## Building with its own AI

Using AI Copilot directly in Momen is the relevant way to offload building work from this chat. It has its own account-level points balance and model/effort selection. Research mode inspects and proposes; Build mode asks before applying changes; Auto accept applies changes as it works.

Usage is metered. Complex requests may run multiple model calls; higher-cost models/effort and cloud command execution can spend more points. A message is not a fixed unit of cost. Keep experiments narrow and inspect the displayed costs.

Source: https://docs.momen.app/docs/build_with_ai/using_ai_copilot/

## Three balances that should not be confused

| Item | Purpose |
| --- | --- |
| Account credit / coupons | Pay for eligible plans, resources or other products under their conditions. |
| Copilot AI Points | Planning, generating and editing an app with Momen's AI builder. |
| Project AI points | AI Agents, vectorisation and vector search inside the running app. |

Momen documents a manual transfer from project AI points to Copilot. Transferred points are restricted to building their source project, retain the source expiry, and cannot be transferred back. This does not prove the hackathon perk grants any particular balance or purchase eligibility.

My Assets shows balances, coupon eligibility, conditions and expiry. Redeem is available in its coupon section when a redemption code is supplied. General account credit must cover the full order to pay with credit; the docs say it cannot be combined with another payment method. Coupon eligibility is determined at checkout.

Sources:
- https://docs.momen.app/docs/account/my_assets/
- https://docs.momen.app/docs/billing/resource_management/

## Hackathon perk: confirmed offer, unverified entitlement details

Ryze's official hackathon page advertises $130 in Momen credits per participant. The user's launch email says Momen credits are available from 10 December. Earlier Outlook searches did not locate actual redemption terms/code. The participant-guide link was found, but its file contents have not been verified.

Unverified: whether the user has redeemed the perk; which account/email is eligible; whether it grants general credit, coupons, project resources or Copilot points; whether it can pay for Copilot-building usage; expiry; and any plan restrictions.

Source: https://ryzeapp.org/hackathon

## Compatibility with the current React/Supabase MVP

Momen supports custom React/TypeScript component libraries. It also supports an external code frontend connected to a Momen backend through its Runtime API and deployed either externally or to Momen.

Those capabilities are not proof that the built-in Copilot can import our complete GitHub repository, edit its existing React files and Supabase migrations, and export changes back unchanged. No such drop-in GitHub import/edit/export workflow was verified in this research.

Adopting a Momen backend would require integration work against the existing Supabase database/auth/RPC model. Rebuilding the no-code version would create a different implementation. Do not migrate or discard the existing app simply because a sponsor offers credits.

Sources:
- https://docs.momen.app/docs/code/code_component/
- https://docs.momen.app/docs/code/headless/
- https://docs.momen.app/docs/build_with_ai/bring_your_own_agent/

## Publishing

The current pricing page lists Free as preview-only; the headless deployment guide also explicitly says Free projects cannot publish to production. A paid plan or applicable promotion needs verification for a public submission demo. The displayed Basic/Pro prices on the fetched pricing page are billed annually; do not represent them as month-to-month checkout prices or assume $130 covers an annual subscription.

Sources:
- https://momen.app/pricing
- https://docs.momen.app/docs/code/headless/

## Recommendation

Momen is worth an isolated trial if the actual perk can fund enough Copilot building and the required publishing plan. First inspect My Assets and the redemption conditions. Then try one small feature in a separate test project before choosing whether to rebuild or integrate. Keep the existing GitHub/Supabase app intact throughout that evaluation.

For the stated goal, using Momen's own Copilot is the meaningful alternative workflow. Merely using Momen for hosting or connecting an external AI coding tool does not establish that the building work has moved to Momen Copilot's balance.
