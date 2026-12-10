import { useEffect, useState } from "react";
import {
  contributionReport,
  dateLabel,
  finalDefaults,
  liveTasks,
  ownerShares,
  percent,
  surveyDefaults,
  memberName,
  statusLabels,
} from "./logic";
import { ApprovalList, ExternalLink, Panel } from "./ui";
import type { Run } from "./ui";
import type {
  Allocation,
  Final,
  Member,
  Project,
  Review,
  Shares,
} from "./types";

export function ReviewPage({
  project,
  actor,
  run,
}: {
  project: Project;
  actor: Member;
  run: Run;
}) {
  const [editing, setEditing] = useState(false);
  const [day, setDay] = useState(() => new Date().toISOString().slice(0, 10));
  useEffect(() => {
    const timer = window.setInterval(
      () => setDay(new Date().toISOString().slice(0, 10)),
      60000,
    );
    return () => window.clearInterval(timer);
  }, []);
  const afterDeadline = day > project.dueDate;
  if (project.phase === "draft")
    return (
      <Panel title="Final review">
        <p>
          First, agree on the deliverables and complete the project. The
          independent final survey opens after the project deadline.
        </p>
      </Panel>
    );
  if (project.phase === "active")
    return (
      <Panel title="Post-project review">
        <p>
          After the deadline, each person independently reviews the submitted
          work. The evidence is already here; there’s no need to enter it again.
        </p>
        <p className="muted">
          Deadline: {dateLabel(project.dueDate)}. Review opens after that date,
          using UTC.
        </p>
        <button
          className="primary"
          disabled={!afterDeadline || !!project.data.proposal}
          onClick={() => run("start_review")}
        >
          Open final surveys
        </button>
        {project.data.proposal && (
          <p className="help">
            Resolve or withdraw the pending agreement change first.
          </p>
        )}
        <p className="help">
          Opening the surveys locks task and agreement changes so everyone
          reviews the same work.
        </p>
      </Panel>
    );
  return (
    <>
      <ContributionReport project={project} />
      {project.phase !== "closed" && (
        <Panel
          title={`Independent surveys · ${project.reviewCount}/${project.members.length} submitted`}
        >
          {project.myReview ? (
            <p className="success-text">
              ✓ Your survey is submitted.{" "}
              {project.reviews
                ? "Everyone has submitted; responses are visible below."
                : "Your answers stay private until everyone submits."}
            </p>
          ) : (
            <SurveyForm project={project} run={run} />
          )}
        </Panel>
      )}
      {project.reviews && (
        <Panel title="Team responses">
          <p className="muted small">
            Discuss differences before proposing the final allocation. No one’s
            survey overrides another’s.
          </p>
          {Object.entries(project.reviews).map(([id, review]) => (
            <details key={id}>
              <summary>
                {memberName(project, id) === "You"
                  ? "Your survey"
                  : `${memberName(project, id)}’s survey`}
              </summary>
              <p className="pre-wrap">
                {review.note || "No additional notes."}
              </p>
              {liveTasks(project).map((t) => (
                <div className="survey-response" key={t.id}>
                  <strong>{t.title}</strong>
                  <span>
                    {review.disputedTasks.includes(t.id)
                      ? "Flagged for discussion"
                      : "No dispute flagged"}
                  </span>
                  {project.data.work[t.id]?.status === "submitted" && (
                    <span>
                      {project.members
                        .map(
                          (m) =>
                            `${m.name} ${review.splits[t.id]?.[m.id] ?? 0}%`,
                        )
                        .join(" · ")}
                    </span>
                  )}
                </div>
              ))}
            </details>
          ))}
        </Panel>
      )}
      {project.reviews && (
        <Panel
          title={
            project.phase === "closed"
              ? "Agreed final allocation"
              : "Final allocation"
          }
          action={
            project.phase !== "closed" &&
            !editing && (
              <button onClick={() => setEditing(true)}>
                {project.data.final
                  ? "Revise allocation"
                  : "Propose allocation"}
              </button>
            )
          }
        >
          {editing ? (
            <FinalEditor
              project={project}
              run={run}
              onClose={() => setEditing(false)}
            />
          ) : project.data.final ? (
            <>
              <p className="pre-wrap">
                {project.data.final.note || "No additional resolution note."}
              </p>
              <AllocationRows project={project} final={project.data.final} />
              <ApprovalList
                members={project.members}
                approvals={project.data.final.approvals}
              />
              {project.phase !== "closed" && (
                <>
                  <button
                    className="primary"
                    disabled={project.data.final.approvals.includes(actor.id)}
                    onClick={() => run("approve_final")}
                  >
                    {project.data.final.approvals.includes(actor.id)
                      ? "You approved this allocation"
                      : "Approve final allocation"}
                  </button>
                  <p className="help">
                    This confirms the credited, unfinished and disputed work
                    shown above. Any revision resets everyone’s approvals.
                  </p>
                </>
              )}
            </>
          ) : (
            <p className="empty">
              Compare the surveys, then propose the final task outcomes and
              contribution shares.
            </p>
          )}
        </Panel>
      )}
      {project.phase === "closed" && (
        <div className="callout success-text">
          Everyone approved this report. Project records are now read-only.
        </div>
      )}
    </>
  );
}
function SharesEditor({
  members,
  shares,
  onChange,
  label,
}: {
  members: Member[];
  shares: Shares;
  onChange: (s: Shares) => void;
  label: string;
}) {
  const total = members.reduce((sum, m) => sum + (shares[m.id] ?? 0), 0);
  return (
    <div className="shares-editor">
      {members.map((m) => (
        <label key={m.id}>
          {m.name} (%)
          <input
            aria-label={`${label}: ${m.name} share`}
            type="number"
            min={0}
            max={100}
            step={1}
            required
            value={shares[m.id] ?? 0}
            onChange={(e) =>
              onChange({ ...shares, [m.id]: Number(e.target.value) })
            }
          />
        </label>
      ))}
      <span className={total === 100 ? "success-text" : "warning-text"}>
        Total {total}%
      </span>
    </div>
  );
}
function SurveyForm({ project, run }: { project: Project; run: Run }) {
  const [review, setReview] = useState<Review>(() => surveyDefaults(project));
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void run("submit_review", review);
      }}
    >
      <p className="muted">
        Shares start with the agreed owner at 100%. Adjust them for actual
        collaboration. These are your independent observations, not the final
        result.
      </p>
      {liveTasks(project).map((t) => {
        const work = project.data.work[t.id],
          submitted = work?.status === "submitted";
        return (
          <article className="survey-task" key={t.id}>
            <h3>
              {t.title} <span className="muted small">{t.weight} points</span>
            </h3>
            <span className={`badge ${work?.status ?? "todo"}`}>
              {statusLabels[work?.status ?? "todo"]}
            </span>
            {work?.note && <p>{work.note}</p>}
            {work?.evidenceUrl && (
              <ExternalLink href={work.evidenceUrl}>
                Submitted evidence
              </ExternalLink>
            )}
            {submitted ? (
              <SharesEditor
                members={project.members}
                shares={review.splits[t.id]}
                label={t.title}
                onChange={(shares) =>
                  setReview((r) => ({
                    ...r,
                    splits: { ...r.splits, [t.id]: shares },
                  }))
                }
              />
            ) : (
              <p className="help">
                No completed work submitted. This starts as unfinished in the
                final allocation.
              </p>
            )}
            <label className="check-label">
              <input
                type="checkbox"
                checked={review.disputedTasks.includes(t.id)}
                onChange={(e) =>
                  setReview((r) => ({
                    ...r,
                    disputedTasks: e.target.checked
                      ? [...r.disputedTasks, t.id]
                      : r.disputedTasks.filter((id) => id !== t.id),
                  }))
                }
              />
              Needs team discussion
            </label>
          </article>
        );
      })}
      <label>
        Anything missing, unexpected or disputed?
        <textarea
          value={review.note}
          onChange={(e) => setReview((r) => ({ ...r, note: e.target.value }))}
          maxLength={2000}
          placeholder="Include collaboration or extra work the team should discuss."
        />
      </label>
      <button className="primary">Submit my independent survey</button>
      <p className="help">
        Review before submitting. Your response cannot be edited after
        submission.
      </p>
    </form>
  );
}
function FinalEditor({
  project,
  run,
  onClose,
}: {
  project: Project;
  run: Run;
  onClose: () => void;
}) {
  const [allocations, setAllocations] = useState<Record<string, Allocation>>(
    () =>
      structuredClone(
        project.data.final?.allocations ?? finalDefaults(project),
      ),
  );
  const [note, setNote] = useState(project.data.final?.note ?? ""),
    [revision] = useState(project.revision),
    [original] = useState(JSON.stringify(project.data.final));
  function update(id: string, change: Partial<Allocation>) {
    setAllocations((current) => ({
      ...current,
      [id]: { ...current[id], ...change },
    }));
  }
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (
          await run(
            "save_final",
            { allocations, note },
            JSON.stringify(project.data.final) === original
              ? project.revision
              : revision,
          )
        )
          onClose();
      }}
    >
      <p className="callout">
        Matching surveys prefill credited work. Disagreements stay disputed
        until the team resolves them. Everyone must approve the final version.
      </p>
      {liveTasks(project).map((t) => (
        <article className="survey-task" key={t.id}>
          <h3>
            {t.title} · {t.weight} points
          </h3>
          <label>
            Outcome
            <select
              value={allocations[t.id].status}
              onChange={(e) =>
                update(t.id, {
                  status: e.target.value as Allocation["status"],
                  shares: Object.keys(allocations[t.id].shares).length
                    ? allocations[t.id].shares
                    : ownerShares(t, project.members),
                })
              }
            >
              <option
                value="credited"
                disabled={project.data.work[t.id]?.status !== "submitted"}
              >
                Completed — assign credit
              </option>
              <option value="unfinished">Unfinished — keep unallocated</option>
              <option value="disputed">Disputed — keep unallocated</option>
            </select>
          </label>
          {allocations[t.id].status === "credited" && (
            <SharesEditor
              members={project.members}
              shares={allocations[t.id].shares}
              label={t.title}
              onChange={(shares) => update(t.id, { shares })}
            />
          )}
        </article>
      ))}
      <label>
        Resolution / allocation notes
        <textarea
          value={note}
          maxLength={2000}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Explain how the team resolved differences."
        />
      </label>
      <div className="button-row">
        <button className="primary">Save allocation proposal</button>
        <button type="button" onClick={onClose}>
          Cancel editing
        </button>
      </div>
    </form>
  );
}
function AllocationRows({
  project,
  final,
}: {
  project: Project;
  final: Final;
}) {
  return (
    <div className="allocation-rows">
      {liveTasks(project).map((t) => {
        const allocation = final.allocations[t.id];
        return (
          <div key={t.id}>
            <strong>
              {t.title} · {t.weight} points
            </strong>
            <span className={`badge ${allocation.status}`}>
              {allocation.status}
            </span>
            {allocation.status === "credited" && (
              <span className="muted small">
                {project.members
                  .map((m) => `${m.name} ${allocation.shares[m.id] ?? 0}%`)
                  .join(" · ")}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
function ContributionReport({ project }: { project: Project }) {
  const report = contributionReport(project),
    agreed = project.phase === "closed";
  return (
    <Panel
      title={agreed ? "Agreed contribution report" : "Contribution review"}
    >
      <p className="muted">
        {agreed
          ? "Agreed share of the total project scope."
          : project.data.final
            ? "Proposed shares — waiting for whole-team approval."
            : "No contribution credit has been agreed yet."}{" "}
        The original 100-point scope stays the baseline.
      </p>
      {project.members.map((m) => (
        <div className="contribution-row" key={m.id}>
          <div>
            <strong>{m.name}</strong>
            <strong>{percent(report.totals[m.id])}</strong>
          </div>
          <div className="progress-track">
            <span style={{ width: `${report.totals[m.id]}%` }} />
          </div>
        </div>
      ))}
      <div className="report-totals">
        <span>
          Unfinished <strong>{percent(report.unfinished)}</strong>
        </span>
        <span>
          Disputed <strong>{percent(report.disputed)}</strong>
        </span>
        <span>
          Not allocated yet <strong>{percent(report.unreviewed)}</strong>
        </span>
      </div>
      <p className="help">
        Task weight × agreed share. For example, 60 points × 75% = 45% of the
        project. Unfinished and disputed work is not redistributed to inflate
        anyone’s share.
      </p>
    </Panel>
  );
}
