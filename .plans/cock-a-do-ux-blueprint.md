# Cock-a-do: barebones UX blueprint

> **11 December implementation update:** The agreed design and implemented scope are recorded in [implementation-status.md](implementation-status.md). Later decisions supersede the exploratory workload controls and extra deliverable navigation below: workload scoring is deferred; tasks are inline beneath deliverables; reminder preferences are set once per account; the two statuses are To do and Done. Contribution accounts stay private until everyone submits. The draft below is preserved as design history.

10 December 2026. Design draft for discussion; this describes proposed interfaces, not changes already made to the production app.

## Current scope

The user declined Momen. Continue with the existing app and implement the reduced MVP one feature at a time after reviewing these wireframes.

1. Project home with upcoming deliverables grouped by project.
2. Quick setup with templates, owners, deadlines and one initial team agreement.
3. Shared tasks, links, blockers and attributed deliverable comments.
4. One reminder channel for shared deadlines and overdue commitments.
5. A simple project recap of planned work, submitted work and each member's contribution account.

Advanced contribution scoring, difficulty multipliers, detailed dispute resolution, coordinator dashboards, chat, integration activity tracking and meeting management are outside this reduced iteration. The earlier metric notes remain exploration material.

## Interface principles

- Phone-first responsive layout, with more room for context and links on desktop.
- Existing project cards show their own upcoming work; Create and Join appear below them.
- Forms appear when requested. Setup progresses through small steps.
- Project overview first, then the relevant deliverable. Do not require learning three unexplained app tabs.
- One principal action per step. Keep secondary actions available without a permanent dashboard of controls.
- Personal task target dates are flexible; shared checkpoints and official submission dates are explicit commitments.
- Completion records a member's claim with work evidence. It does not award credit or imply team approval.
- Comments identify authors. No anonymous voting or thumbs-down workflow.
- Every failure has an explanation, a recovery action and a rule for retaining the user's input.

## User flows

### First visit / create

```mermaid
flowchart TD
    A[Sign in] --> B[Projects home]
    B --> C[Create popup: name and optional course]
    C --> D[Draft project created]
    D --> E[Choose template or start blank]
    E --> F[Edit deliverables, owners, dates and completion criteria]
    F --> G[Review planned workload: equal or custom]
    G --> H[Share invite code and review team plan]
    H --> I{Everyone agreed to this version?}
    I -->|Not yet| J[Saved draft / waiting state]
    J --> H
    I -->|Yes| K[Active project workspace]
```

The Create popup is step 1. Draft plan is step 2. Team agreement is step 3. The team can collaborate on the draft and leave before finishing. In implementation, project cards must offer Resume setup / Review agreement for drafts instead of presenting them as active projects.

### Join

```mermaid
flowchart TD
    A[Projects home] --> B[Join popup]
    B --> C[Enter invite code]
    C --> D{Result}
    D -->|Valid new membership| E[Open project's current stage]
    D -->|Already a member| F[Open existing project]
    D -->|Unavailable code| G[Check code / request a fresh invitation]
    D -->|Network failure| H[Keep code and retry]
```

A code should not reveal private project details before access is established. Joining an agreed project later needs an explicit membership policy; the existing MVP locks membership after activation. The join wireframe does not silently override that rule.

### Daily use

```mermaid
flowchart TD
    A[Projects with upcoming items] --> B[Project overview]
    B --> C[Deliverable: expectations, owner, dates and work links]
    C --> D[Update own task / blocker]
    C --> E[Add or open work link]
    C --> F[Post an attributed comment]
    C --> G[Mark complete with work evidence]
    G --> H[Marked complete by member + timestamp]
    H --> F
    H --> I[Reopen if work remains]
    D --> B
    E --> B
    F --> B
```

Task status and date updates do not trigger whole-team approval. Comments do not automatically change completion or contribution. Reopening should preserve the previous completion event in the implementation's history.

### Reminders

```mermaid
flowchart LR
    A[Project overview] --> B[Reminder settings]
    B --> C[Enable or disable the chosen channel]
    C --> D[Save preference]
    D --> E[Clear saved confirmation]
    E --> F[Deadline reminder opens relevant work]
```

The wireframe illustrates email, a 24-hour lead time and one overdue follow-up as proposed defaults. Neither channel nor cadence is final. No real reminder is sent by the sketch. Background scheduling, deduplication, cancellation when work completes and timezone handling are implementation requirements once reminders are built. A sent reminder does not prove receipt or that someone ignored it.

### Recap

```mermaid
flowchart TD
    A[Project deadline reached] --> B[Planned vs submitted work summary]
    B --> C[Write own contribution account]
    C --> D[Submit and see receipt]
    D --> E{Responses complete?}
    E -->|Yes| F[Read the team's contribution accounts]
    E -->|Not yet| G[Show missing responses and own submitted account]
    G --> B
```

The work summary is still useful while replies are missing. For this design draft, other members' contribution accounts stay hidden until everyone submits, matching the previous privacy intent. The survey timeout / provisional release policy remains undecided. Missing input must not become zero credit. The reduced recap has no automatic percentage or difficulty score.

## Screen inventory and state map

| Screen | Primary action | States shown in the sketch | Recovery / retained input |
| --- | --- | --- | --- |
| Sign in | Continue with Google | Default, signing in, cancelled, failed | Retry; preserve the intended return destination. |
| Projects home | Open a project / Create / Join | With projects, no projects, loading, failed load, cached offline | Loading and failed loading are never presented as an empty account. Label stale data. |
| Create popup | Create draft | Default, missing name, creating, failed | Keep project name/course; prevent repeat submission during saving. |
| Join popup | Join project | Default, unavailable code, joining, network error, already a member | Retain code; retry network failure; open existing membership rather than duplicate it. |
| Draft plan | Review with team | Template draft, no deliverables, invalid field, saving, failed save | Keep draft values. Name the exact field that needs correction. |
| Initial agreement | Agree to this version | Ready, waiting, everyone agreed, changed version, saving, failed | Preserve the current agreement while rechecking; review changed content before approving again. |
| Project workspace | Open upcoming work | Active, nothing due soon, loading, failed load, offline/stale | Keep the last good data when available. No-due-soon is different from no deliverables. |
| Deliverable | Update work / mark complete / comment | In progress, empty, marked complete, blocked task, posting, failed comment, offline draft | Preserve failed comment text, validate evidence link, identify completion author/time. |
| Reminder settings | Save preference | Not enabled, enabled, saving, failed | Prior preference remains effective until server confirmation. |
| Own contribution update | Submit account | Draft, blank/invalid, submitting, failed, submitted | Retain text; show a clear receipt; avoid duplicate submissions. |
| Project recap | Add own update / read recap | Responses complete, before deadline, own update missing, loading, failed, other responses missing | Keep the work summary accessible; label missing input and privacy state. |

## Additional cross-screen states for implementation

| Situation | Intended behaviour |
| --- | --- |
| Session expires during editing | Ask the member to sign in again and return to the same step; protect drafts from disclosure if the signed-in identity changes. |
| Membership/access is unavailable | Explain that the project cannot be accessed; return to projects. Do not expose a cached private record to a different user. |
| Another teammate changes a shared record | Preserve the local draft, show that a newer version exists, and offer review. Never overwrite the newer record silently. |
| Network times out after an uncertain save | Reconcile with the saved server record before offering a repeat write; use operation identifiers to prevent duplicates. |
| External document is inaccessible | Keep the work link visible and offer edit/contact-owner actions. A stored URL does not prove the app can read or verify that document. |
| Someone tries to edit another member's task entry | Enforce ownership on the server. Teammates discuss missing work through comments; they cannot silently delete another person's record. |
| A project is already closed | Read-only summary with the closed state clearly indicated. Revising a closed record needs a later explicit policy. |

## Open decisions, clearly separated from wireframe assumptions

1. First reminder channel and delivery cadence. Email is only the illustrated placeholder.
2. What happens when a member never submits the final update: timeout, release rules and provisional recap wording.
3. Exact approval rules for material changes after activation. This sketch covers the initial agreement only.
4. Whether an actionable comment / mention notification is needed later. Basic attributed comments are enough for the first build.

## How to review the sketch

- Wireframes: choose a screen and state, or follow its main buttons.
- User flows: inspect entry, coordination and recap routes; route buttons open the corresponding wireframe.
- State map: jump directly to a failure, waiting or empty example.
- Desktop width: compare the phone layout with a wider workspace. This is a preview control, not app navigation.

The circle in setup is a diagram placeholder. Custom workload fields illustrate automatic redistribution to a 100% total. This is a proposed interaction preview, not the final contribution algorithm. Other forms use sample people, dates and records; no real sign-in, document, notification, project or database is changed.

## Validation

The local sketch passed offline JavaScript syntax and static DOM-reference checks. Its screen/state examples were exercised in the browser at a narrow phone viewport; rendered product surfaces did not overflow horizontally. The desktop project view uses two columns. Create validation and comment retry/attribution were exercised. No browser console errors were found during those checks. Light appearance, assistive-technology behaviour, notification delivery and real backend behaviour are not verified by this design prototype.

## Implementation sequence after UX review

1. Build project home and on-demand Create/Join forms.
2. Build guided setup and initial agreement, preserving server-side permissions/versioning.
3. Reshape the project/deliverable workspace and add persistent comments.
4. Implement the chosen reminder channel and its background job.
5. Implement the simple recap and the agreed missing-response policy.

Use new sequential database migrations for schema/RPC changes; keep the local demo and live Supabase behaviour aligned. Preserve existing uncommitted source changes from other work. Run the repository's required checks when implementing application changes. The current deliverable is a UX sketch, not that implementation.
