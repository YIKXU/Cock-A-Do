# Cock-a-do contribution metric: edge cases and design options

Status: proposal for discussion, 10 December 2026. This supplements the workflow draft and does not change its agreed requirements or application code.

## What the percentage means

Use the phrase "team-agreed contribution share". The app cannot establish an objective percentage of effort, ability, learning or responsibility from a task list, comment count, time estimate or survey. Its useful role is to organise commitments and evidence and make the team's reasoning inspectable.

Distinguish these questions:

- What workload was originally agreed?
- What useful work was actually contributed, including necessary investigation and coordination?
- How much agreed scope was fulfilled?
- Which allocation has the team confirmed, and which parts remain disputed?

These should not collapse into one unexplained score. Contribution percentages do not replace a course's grading rules.

## Edge cases and proposed treatment

| Situation | Failure of a naive metric | Proposed treatment |
| --- | --- | --- |
| One person solves one difficult problem; another completes ten small formatting tasks | Task counts reward fragmentation | Keep a fixed weight budget for the deliverable. If significant components are weighted, their shares sum to that parent budget; adding or splitting checklist items never creates extra credit. |
| A skilled member completes good work quickly, while another spends many hours learning | Logged time rewards slowness or self-reported hours | Assess useful contributions against the agreed scope. Time can supply context; it is not an automatic multiplier. Learning effort and contribution to the shared output are different quantities. |
| A deliverable carries many course marks but takes relatively little work | Course assessment weight is mistaken for workload | Ask explicitly for estimated project workload. Display course grade weighting separately if recorded. |
| A task proves unexpectedly complex | The initial estimate becomes a permanent unfair allocation | Let a member flag changed scope/difficulty with a reason when discovered. Present a batched team-approved re-estimate and show its effects on every member. Keep the original estimate. A request alone does not change credit. |
| An apparently hard task turns out to be routine | Inflated estimates become guaranteed rewards | Permit downward as well as upward re-estimates on the same transparent basis. Estimated difficulty does not entitle the assignee to credit. |
| Investigation rules out a bad approach and produces no final-page text | Visible-output measures omit valuable reasoning | Record the investigation, finding, evidence and decision it informed. Useful investigation can be an agreed component of the deliverable even if its conclusion is negative. |
| A good report is mostly finished but has one missing section | Binary complete/incomplete scoring wipes out substantial work | Credit agreed completed components; leave remaining scope visible. For a broad deliverable, allow a justified partial-fulfilment proposal if the team agrees. Avoid automatically reading the Mark complete button as full fulfilment. |
| Someone coordinates, integrates or reviews work without authoring many pages | Authorship counts omit necessary work | Surface prompts for useful reviewing, integration and coordination within each deliverable, supported by specific examples. No reward per reminder, message, meeting or attendance event. |
| One member submits poor work that another rewrites | Both can claim the same finished output | Record original useful work and the subsequent rescue/rework separately, then allocate a single fixed deliverable budget. Preserve evidence of retained ideas or groundwork; do not assume the last editor did everything. |
| A member creates avoidable rework and then fixes it | Every correction becomes a fresh source of points | Corrections do not expand the deliverable budget. Consider the useful retained work and team-agreed contribution rather than automatically awarding points for every fix. |
| Several people jointly brainstorm, pair or work in a physical classroom | A sole-owner field attributes all work to one person | Ownership denotes responsibility, not exclusive authorship. Permit multiple contributors and manual evidence/notes. Absence of app activity is not evidence of no contribution. |
| AI creates a draft that a person later checks and integrates | Word counts overstate contribution, or all AI-assisted work is dismissed | Judge the useful work and responsibility for verification within course rules; tool use alone does not determine a share. Do not infer authorship or quality from a link. |
| A blocked teammate cannot proceed because a dependency is late | Delay is treated as laziness | Keep blocker and handoff history. Account for useful alternative work or replanning; do not automatically penalise a late date. |
| The course brief changes or a deliverable is cancelled | Obsolete weights distort the final allocation | Use an explicit scope amendment and preserve prior work history. Do not silently normalise the remaining work or retrospectively erase useful work. |
| A teammate genuinely contributed, then disappears before the survey | Missing survey becomes zero credit, or the whole report is blocked | Close the survey after an agreed response window and label missing responses. Retain evidence and allow a provisional report; silence is neither agreement nor zero contribution. This policy is not yet agreed. |
| Friends coordinate ratings, someone retaliates, or a member overclaims | A simple average or majority vote looks authoritative | Show the spread of proposed shares, ask for explanations and evidence, and leave unresolved allocations provisional. Rating disagreement is a reason to review, not proof of collusion. |
| A quiet student logs less and an expressive student logs every action | Visibility becomes contribution | Make the final survey a chance to add omitted work, with corroboration or evidence where possible. Keep routine documentation light. |

## Workload and difficulty: recommended lightweight design

### Keep difficulty inside the workload estimate

The existing deliverable weight should express the team's expected share of project work. Consider amount of work, reasoning/technical complexity and uncertainty. Do not multiply that weight by a separate difficulty score later: it can count the same factor twice.

Do not treat "hard for this particular student" as a universal property of a task. Different skills and accessibility needs can change how long work takes. Use the team's shared scope and context rather than ranking people's abilities.

### Offer an optional helper for uneven deliverables

Default: a deliverable weight plus a final evidence-supported contribution split, as already discussed.

For a large deliverable whose internal work is uneven, offer a small number of meaningful components, for example research, drafting, and review/integration. These are work components, not points for every checklist action.

A template can suggest relative sizes such as Light = 1, Standard = 2, Demanding = 3. These numbers are a proposed planning convention, not a validated measurement scale or a rule that every demanding item is exactly three times as valuable. The team can edit the suggested split directly.

Example: research = 3, drafting = 2, review/integration = 1. Normalising those six units suggests 50%, 33.3% and 16.7% of that deliverable's workload. If the deliverable is 60% of the project, those components initially account for 30, 20 and 10 project percentage points. Keep full precision internally and round the display consistently.

If a checklist under drafting is split into five smaller tasks, their combined budget stays 20 project percentage points. Assignment and initial estimates are planning information, not automatic credit. Joint work, handoffs and useful corrections can change the final evidence-supported split.

This helper is optional and extends the current discussion; it has not been agreed for the next MVP. An MVP can start with difficulty/scope notes rather than implementing component arithmetic.

### Re-estimation is a visible proposal

When substantial new requirements, hidden dependencies or unexpected investigation emerge, allow an early "Workload changed" note with evidence. Batch the resulting estimate changes for the team's review. Preview how reweighting changes the total distribution, and retain the original agreement.

An unexplained claim of difficulty, more logged hours or a late deadline does not trigger an automatic increase. Legitimate reductions follow the same process. Changes may move budget between components within a deliverable; a change to the parent deliverable's weight affects the whole project and needs an appropriate scope agreement.

## Partial fulfilment: an earlier rule needs revision

The workflow draft preserves a binary approach in which unfinished deliverables can leave their whole weight unallocated. This is too blunt for broad deliverables and should be revisited before calling the report fair.

Prefer crediting smaller agreed completed components. Where these were not defined, allow the team to propose partial fulfilment with a short evidence-supported explanation. Keep completion of scope distinct from the usefulness of necessary investigation: a failed experiment can still fulfil an agreed investigation component.

If partial fulfilment is used, an illustrative extension is:

`project credit = deliverable weight × agreed fulfilled fraction × contributor share of that fulfilled work`

Example: a deliverable is worth 40 project points; the team agrees that 75% of its scope was fulfilled; a member contributed half of that fulfilled work. The member receives 15 project percentage points, and 10 points remain unfinished/unallocated. This is team judgment, not an automatic quality score.

All fractions need clear labels and bounds. Confirmed, disputed and unfinished portions must not overlap or be counted twice. A missing survey or completion claim alone must not set the fulfilled fraction.

If an optional view normalises members' shares of completed work to 100%, label that denominator explicitly and keep the original project coverage visible. Do not silently replace the whole-project baseline.

## Smarter review without pretending to know the answer

Useful lightweight checks:

- Show the original plan, material changes and evidence next to each proposed split.
- Prompt for useful work that is easy to overlook: investigation, integration, reviewing and coordination.
- Flag inconsistent shares, missing explanations, missing responses, disputed completion, and large differences between peer assessments.
- Treat those flags as questions requiring review, not misconduct labels.
- Keep draft peer assessments, proposed allocations and confirmed allocations visibly distinct.
- Make arithmetic and any normalisation inspectable. Avoid spurious precision in the displayed percentages.

Optional later AI assistance could summarise user-provided notes and suggest workload questions or overlooked contribution categories. It should identify the records supporting each suggestion and let people correct it. It should not assign supposedly objective effort, quality, trustworthiness or misconduct scores, or claim to have read linked documents without an actual authorised integration.

## Recommendation for the next MVP

1. Keep deliverable weights and per-deliverable contribution splits as the baseline.
2. Add short workload/difficulty notes and a visible re-estimation proposal; leave micro-task updates lightweight.
3. Improve the final survey prompts for overlooked work and support disagreement explanations.
4. Fix binary unfinished-work treatment using meaningful components or a justified partial-fulfilment proposal.
5. Label absent input and unresolved allocations and prevent a missing survey from silently turning into zero credit.
6. Offer the optional component-weight helper later if user testing shows that allocating a deliverable remains too vague. Do not introduce an automatic difficulty multiplier or time/activity-based leaderboard.

The key product decision is what to prioritise when time spent and useful contribution diverge. Proposed default: recognise useful contribution to agreed work, while preserving effort and context in the evidence. The user has not yet chosen that definition explicitly.

## Research informing these proposals

- CATME's peer-evaluation approach uses behaviour-anchored descriptions rather than an unrestricted overall opinion: https://info.catme.org/features/peer-evaluation/
- CATME explicitly covers helping the team, interaction, keeping work on track, quality and relevant skills: https://info.catme.org/features/catme-five-dimensions/
- CATME discusses exceptional rating patterns including conflict and cliques. These are prompts for review, not a justification for automatic sanctions in this app: https://info.catme.org/instructor/instructor-help/catme-terms-instructor-dictionary/
- Relative estimation considers workload/complexity and uncertainty rather than mechanically converting elapsed hours into points: https://www.atlassian.com/agile/project-management/estimation

The proposed scales, contribution formulas and partial-fulfilment workflow are product-design options. These sources do not validate them as fair individual grading instruments.
