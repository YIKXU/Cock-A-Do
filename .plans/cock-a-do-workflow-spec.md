# Cock-a-do: updated workflow and MVP decisions

Status: draft for discussion, consolidated 10 December 2026 (Singapore time).
This records the product discussion, not implemented behaviour. Existing source changes from other work are outside this planning update.

Scope update: the user subsequently chose a reduced five-feature MVP and requested barebones UX sketches. Use [the UX blueprint](cock-a-do-ux-blueprint.md) for the current implementation scope. More elaborate contribution and escalation rules below are retained as discussion history, not a requirement to implement them now.

## Product purpose and direction

Help student groups remember shared deadlines, coordinate deliverables and keep a fair contribution record with little administrative effort. The main everyday value is coordination; the final contribution review uses the work recorded during the project.

Use one responsive web app designed for phone use first, with a desktop layout for planning and review. Keep screens concise and reveal actions at the relevant stage. Cock-a-do is the working display name; cockado can be used where punctuation is inconvenient. The visual direction is a minimalist peeking cockatiel. A final crest has not been selected.

## Confirmed workflow

### 1. Home

- A new user sees Create project and Join project buttons.
- Each button opens its form on demand rather than showing both forms permanently.
- Returning users see projects, with upcoming deliverables/checkpoints grouped beneath each project.
- Create and Join remain below the project list.
- Opening a project reveals its workspace and next relevant actions. Avoid confronting a new user with three unexplained feature tabs.

### 2. Create, invite and establish the plan

- Create the project, add the course/project details needed for coordination, and invite teammates.
- Establish the major deliverables and official submission dates known from the course brief.
- Use editable templates for common work such as a report, slides or a write-up. Templates suggest tasks and internal checkpoints so the team does not start from a blank page.
- For each deliverable, establish its completion criteria and agreed workload weight. Weights belong to deliverables, not every small task; preserve the existing 100-point project baseline.
- Break deliverables into assigned tasks and shared checkpoints.
- Add the main shared work links in the project/deliverable context.
- Keep the original pre-project survey intent as a guided agreement setup: collect essential commitments without duplicating the same information in a separate long form.

### 3. Agree once on the baseline

- Teammates review and approve the initial plan together.
- No member can silently delete another person's recorded work or rewrite an agreed commitment.
- Preserve the history of material changes. Batch changes to scope, deliverables or contribution weights into an agreement update rather than requesting approval for every ordinary update.
- A revised team target does not change an external course submission deadline.
- Exact approval rules for later shared-checkpoint changes remain to be settled; flexible personal task dates are different from shared commitments.

### 4. Coordinate daily work

- Within a project, show approaching deliverables/shared checkpoints and the associated work.
- Let members update their assigned task progress, blockers and work evidence in one place.
- Treat ordinary task dates as flexible planning aids. Owners can adjust their own planning dates with changes visible to teammates; avoid a whole-team approval for routine planning.
- Missing a task target does not automatically reduce contribution credit or trigger coordinator escalation.
- Keep project and deliverable links together so students do not have to recover them from group chat.
- Record unplanned useful work as it happens. If it changes the agreed deliverable scope or weights, bring that change into the agreement explicitly.

### 5. Report completion and discuss missing work

- A member marks a deliverable complete and attaches its work link/evidence.
- Identify who marked it complete. That action does not assign all contribution credit to the submitter or prove that everyone has checked it.
- Other members use an identified comment thread under that deliverable to flag missing work, ask questions, and coordinate corrections.
- Record authors and timestamps and retain the discussion for the final review.
- Do not require unanimous completion approval, add a voting threshold, or introduce anonymous thumbs-down feedback.
- @mentions, notifications from comments, and a Needs action flag are possible enhancements, not yet confirmed requirements.

### 6. Reminders and unresolved participation concerns

- Desired sequence: app reminder, optional teammate follow-up, then escalation if the remaining teammates agree and the concern remains unresolved.
- The team wants reminders for shared deadlines and potentially meeting preparation. Notification delivery and timing are not yet decided.
- Keep the original missed shared commitment visible when the team gives someone more time; record the new agreed date rather than erasing history.
- Distinguish a delayed task from sustained non-response or an unmet shared deliverable. Reminder volume alone must not be presented as proof of non-contribution.
- Ordinary planning slips should remain low pressure.
- Class/module adoption and a coordinator's ability to inspect evidence are longer-term possibilities. The next MVP does not yet have an agreed coordinator-account workflow.

### 7. End-of-project survey

- After the project deadline, each member completes an independent contribution survey.
- Show the agreed deliverables, recorded work, evidence and discussions as reference material.
- For each deliverable, members suggest the contribution split and explain material discrepancies or missing work.
- Count research, writing, design, reviewing and useful coordination within each deliverable's split. Do not reserve a separate fixed coordination percentage.
- Do not award coordination credit automatically for sending reminders or scheduling a meeting.
- Survey privacy/reveal rules for an absent member remain unresolved. The current implementation waits for all submissions, which can block a group when someone disappears.

### 8. Reconcile contribution splits

- Compare the survey responses and discuss disagreements using the recorded work.
- Keep peer assessments separate from an agreed final allocation; do not label an automatic average or majority vote as objective effort measurement.
- Propose final per-deliverable outcomes and contributor shares and gather the required team agreement.
- Mark missing responses, disputed outcomes or unconfirmed allocations visibly rather than fabricating agreement.

### 9. Produce the contribution report

- Credited project percentage = sum of each deliverable's agreed weight multiplied by that person's agreed share.
- Example: a report weighted at 40% of the project, with a member's agreed share of 25%, contributes 10 percentage points to that member's project total.
- Retain the current MVP principle that unfinished/disputed weight is visible and unallocated rather than redistributed to make credited totals appear complete.
- A missed date does not automatically subtract credit from work that was actually contributed.
- Show evidence, the final allocation and unresolved issues. Clearly distinguish a team-confirmed report from a provisional report.
- Preserve the existing read-only closed-report behaviour unless a later explicit revision workflow is agreed.

## Proposed additions: not yet agreed

### Lightweight meetings

The problem is missing preparation and leadership: people join calls and work silently instead of discussing decisions. A meeting reminder alone may not solve this.

A low-effort option is a meeting time/link plus an agenda drawn from existing blockers, approaching checkpoints and comments needing a decision. A preparation reminder could point to those existing items rather than require another mandatory pre-meeting survey. Whether meeting support belongs in the next MVP remains open.

### Notifications

Email reminders first, with optional web push later, would be a possible implementation order. Neither delivery channel is yet selected. A scheduled background sender is necessary for reminders when nobody has the app open; in-app banners alone cannot provide that behaviour.

### Missing final survey response

Proposed rule: declare a survey window upfront; reveal submitted responses when everyone finishes or the window closes; label missing responses; permit a provisional report with visible disagreements. Do not turn silence into agreement or an automatic zero contribution. A 48-hour window was an example, not an agreed policy.

### Coordinator escalation

For a manageable MVP, let the consenting remaining members prepare an evidence report to send through their existing course channels. A coordinator dashboard, automatic email sending and module-wide administration are not yet agreed requirements. The exact approval group, escalation threshold and response window need definition before implementing this workflow.

## Readiness and remaining decisions

There is enough information to implement the home/project hierarchy, guided setup, deliverable/task distinction, central links, low-friction completion and identified comments.

Resolve these policies before building the dependent features:

1. Final survey timeout and the treatment of a missing member's response and approval.
2. Which notification channel to deliver first and which events merit reminders.
3. Whether a minimal meeting agenda belongs in the next MVP or follows the core flow.
4. Material-change approval details for shared checkpoints and the exact escalation/export workflow.

Avoid expanding the next MVP into external Docs/Canva activity measurement, group chat replacement, attendance surveillance, automatic misconduct judgments or a full course-management platform.

## Implementation guardrails

- Build new database/RPC behaviour through sequential migrations; do not edit an already-applied migration in place.
- Enforce author and membership permissions on the server; preserving a name in the interface is not sufficient protection.
- Align live Supabase behaviour and the local demo.
- Do not expose purportedly private survey content through snapshots or activity history.
- Preserve append-only evidence of agreed commitments and contribution allocations; define correction/redaction needs before claiming records are immutable in all circumstances.
- Validate the changed workflow, then run the repository's required check before completing an implementation change.
