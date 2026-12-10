import { useState } from "react";
import { dateLabel, memberName } from "./logic";
import { ApprovalList, ExternalLink, Panel } from "./ui";
import type { Run } from "./ui";
import type { Agreement, Allocation, Member, Project, Task } from "./types";

export function AgreementPage({
  project,
  actor,
  run,
}: {
  project: Project;
  actor: Member;
  run: Run;
}) {
  const [editing, setEditing] = useState(false),
    [copied, setCopied] = useState(false);
  const draft = project.phase === "draft",
    active = project.data.active,
    proposal = project.data.proposal;
  const target = draft
    ? project.data.agreement
    : (proposal ?? active ?? project.data.agreement);
  const total = target.tasks
    .filter((t) => !t.archived)
    .reduce((sum, t) => sum + t.weight, 0);
  const canApprove =
    (draft || !!proposal) &&
    !target.approvals.includes(actor.id) &&
    total === 100 &&
    project.members.length >= 2;
  return (
    <>
      {draft && (
        <Panel title="Invite your teammates">
          <p>
            Share this private invite code with 1–3 teammates before everyone
            approves the agreement.
          </p>
          <div className="invite-code">
            <code>{project.joinCode}</code>
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(project.joinCode);
                  setCopied(true);
                } catch {
                  setCopied(false);
                }
              }}
            >
              {copied ? "Copied" : "Copy code"}
            </button>
          </div>
          <p className="help">
            Joining resets initial approvals. Team membership locks once the
            agreement is active.
          </p>
        </Panel>
      )}
      {proposal && (
        <Panel title={`Proposed amendment · v${proposal.version}`}>
          <p>{proposal.reason}</p>
          <p className="muted">
            The active v{active?.version} remains in effect until everyone
            agrees.
          </p>
        </Panel>
      )}
      <Panel
        title={`${draft ? "Initial agreement" : proposal ? "Review proposed agreement" : "Active agreement"} · v${target.version}`}
        action={
          (project.phase === "draft" || project.phase === "active") &&
          !editing && (
            <button onClick={() => setEditing(true)}>
              {draft
                ? "Edit draft"
                : proposal
                  ? "Edit proposal"
                  : "Propose changes"}
            </button>
          )
        }
      >
        {editing ? (
          <AgreementEditor
            project={project}
            target={target}
            run={run}
            onClose={() => setEditing(false)}
          />
        ) : (
          <>
            <p
              className={`weight-total ${total === 100 ? "balanced" : "unbalanced"}`}
            >
              {total} / 100 workload points{" "}
              {total !== 100 && `· ${100 - total} remaining`}
            </p>
            {!target.tasks.length && (
              <p className="empty">
                Add your deliverables, owners, deadlines and completion
                criteria.
              </p>
            )}
            <div className="agreement-tasks">
              {target.tasks.map((t) => (
                <article
                  key={t.id}
                  className={
                    t.archived ? "archived agreement-task" : "agreement-task"
                  }
                >
                  <div className="task-heading">
                    <h3>{t.title}</h3>
                    <strong>
                      {t.weight} points{t.archived && " · Archived"}
                    </strong>
                  </div>
                  <p>{t.criteria || "Completion criteria not set yet."}</p>
                  <p className="muted small">
                    {memberName(project, t.ownerId)} · Due{" "}
                    {dateLabel(t.dueDate)}
                  </p>
                </article>
              ))}
            </div>
            <h3>Team expectations</h3>
            <p className="pre-wrap">
              {target.expectations || "No expectations added yet."}
            </p>
            <ApprovalList
              members={project.members}
              approvals={target.approvals}
            />
            {(draft || proposal) && (
              <div className="button-row">
                <button
                  className="primary"
                  disabled={!canApprove}
                  onClick={() => run("approve_agreement")}
                >
                  {target.approvals.includes(actor.id)
                    ? "You approved this version"
                    : "Approve this agreement"}
                </button>
                {proposal?.authorId === actor.id && (
                  <button onClick={() => run("withdraw_proposal")}>
                    Withdraw my proposal
                  </button>
                )}
              </div>
            )}
            {draft && project.members.length < 2 && (
              <p className="help">Invite a teammate before approving.</p>
            )}
            {(draft || proposal) && (
              <p className="help">
                Approving confirms the whole version. Any further edit resets
                approvals.
              </p>
            )}
          </>
        )}
      </Panel>
      {proposal && active && (
        <details className="panel">
          <summary>View current active agreement · v{active.version}</summary>
          {active.tasks.map((t) => (
            <p key={t.id}>
              {t.title} · {memberName(project, t.ownerId)} · {t.weight} points
              {t.archived ? " · Archived" : ""}
            </p>
          ))}
        </details>
      )}
      <History project={project} />
    </>
  );
}
function AgreementEditor({
  project,
  target,
  run,
  onClose,
}: {
  project: Project;
  target: Agreement;
  run: Run;
  onClose: () => void;
}) {
  const [tasks, setTasks] = useState<Task[]>(structuredClone(target.tasks)),
    [expectations, setExpectations] = useState(target.expectations),
    [reason, setReason] = useState(target.reason ?? ""),
    [revision] = useState(project.revision),
    [original] = useState(JSON.stringify(target));
  const total = tasks
    .filter((t) => !t.archived)
    .reduce((sum, t) => sum + t.weight, 0);
  function update(id: string, change: Partial<Task>) {
    setTasks((current) =>
      current.map((t) => (t.id === id ? { ...t, ...change } : t)),
    );
  }
  function add(title = "", ownerId = project.members[0].id, criteria = "") {
    setTasks((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        title,
        ownerId,
        criteria,
        dueDate: project.dueDate,
        weight: 0,
        archived: false,
      },
    ]);
  }
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (
          await run(
            "save_agreement",
            { tasks, expectations, reason },
            JSON.stringify(target) === original ? project.revision : revision,
          )
        )
          onClose();
      }}
    >
      <p className="callout">
        {project.phase === "draft"
          ? "Save the draft, then have each teammate approve it."
          : "Save one batch of changes for everyone to review. Your current agreement stays active."}{" "}
        Existing entries are archived, never deleted.
      </p>
      <p
        className={`weight-total ${total === 100 ? "balanced" : "unbalanced"}`}
      >
        Total: {total} / 100 points
      </p>
      {tasks.map((t, i) => (
        <fieldset className="task-editor" key={t.id}>
          <legend>
            Deliverable {i + 1}
            {t.archived ? " · Archived" : ""}
          </legend>
          <label>
            Title
            <input
              value={t.title}
              onChange={(e) => update(t.id, { title: e.target.value })}
              required
              maxLength={150}
            />
          </label>
          <div className="form-grid">
            <label>
              Owner
              <select
                value={t.ownerId}
                onChange={(e) => update(t.id, { ownerId: e.target.value })}
              >
                {project.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Weight
              <input
                type="number"
                value={t.weight}
                min={0}
                max={100}
                step={1}
                disabled={t.archived}
                required
                onChange={(e) =>
                  update(t.id, { weight: Number(e.target.value) })
                }
              />
            </label>
            <label>
              Deadline
              <input
                type="date"
                value={t.dueDate}
                max={project.dueDate}
                required
                onChange={(e) => update(t.id, { dueDate: e.target.value })}
              />
            </label>
          </div>
          <label>
            What counts as done?
            <textarea
              value={t.criteria}
              onChange={(e) => update(t.id, { criteria: e.target.value })}
              maxLength={1000}
              required={!t.archived}
            />
          </label>
          <label className="check-label">
            <input
              type="checkbox"
              checked={t.archived}
              onChange={(e) =>
                update(t.id, { archived: e.target.checked, weight: 0 })
              }
            />
            Archive this deliverable (weight becomes 0)
          </label>
        </fieldset>
      ))}
      <button type="button" disabled={tasks.length >= 30} onClick={() => add()}>
        + Add deliverable
      </button>
      {project.data.extras.length > 0 && (
        <details>
          <summary>Add recorded extra work to this proposal</summary>
          {project.data.extras.map((e) => (
            <div className="extra-import" key={e.id}>
              <span>
                {e.title} · {memberName(project, e.authorId)}
              </span>
              <button
                type="button"
                disabled={tasks.length >= 30}
                onClick={() => add(e.title, e.authorId, e.note)}
              >
                Add to proposal
              </button>
            </div>
          ))}
        </details>
      )}
      <label>
        Team expectations
        <textarea
          value={expectations}
          onChange={(e) => setExpectations(e.target.value)}
          maxLength={2000}
          placeholder="e.g. Flag blockers early. Keep evidence and links here."
        />
      </label>
      {project.phase !== "draft" && (
        <label>
          Why is the scope changing?
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
            maxLength={1000}
          />
        </label>
      )}
      <div className="button-row">
        <button className="primary">
          {project.phase === "draft" ? "Save draft" : "Save amendment proposal"}
        </button>
        <button type="button" onClick={onClose}>
          Cancel editing
        </button>
      </div>
      <p className="help">
        Drafts can be saved while weights are incomplete. Approval requires
        active weights to total 100.
      </p>
    </form>
  );
}
function History({ project }: { project: Project }) {
  return (
    <Panel title="Project history">
      <p className="muted small">
        Agreement versions, submissions and approvals are kept here. The latest
        100 events are shown.
      </p>
      <ol className="history-list">
        {project.history.map((e) => {
          const snapshot =
            e.snapshot && typeof e.snapshot === "object"
              ? (e.snapshot as {
                  tasks?: Task[];
                  expectations?: string;
                  note?: string;
                  allocations?: Record<string, Allocation>;
                  work?: { note?: string; evidenceUrl?: string };
                })
              : null;
          return (
            <li key={e.id}>
              <p>{e.detail}</p>
              <span className="muted small">
                {e.actor} · {new Date(e.at).toLocaleString()}
              </span>
              {snapshot && (
                <details>
                  <summary>Saved version / details</summary>
                  {snapshot.tasks?.map((t) => (
                    <p key={t.id}>
                      {t.title} · {t.weight} points ·{" "}
                      {memberName(project, t.ownerId)}
                      {t.archived ? " · Archived" : ""}
                      <br />
                      <span className="muted small">{t.criteria}</span>
                    </p>
                  ))}
                  {snapshot.expectations && <p>{snapshot.expectations}</p>}
                  {snapshot.work?.note && <p>{snapshot.work.note}</p>}
                  {snapshot.work?.evidenceUrl && (
                    <ExternalLink href={snapshot.work.evidenceUrl}>
                      Saved evidence
                    </ExternalLink>
                  )}
                  {snapshot.note && <p>{snapshot.note}</p>}
                  {snapshot.allocations &&
                    Object.entries(snapshot.allocations).map(
                      ([id, allocation]) => (
                        <p key={id}>
                          <strong>
                            {project.data.active?.tasks.find(
                              (task) => task.id === id,
                            )?.title ?? "Deliverable"}
                          </strong>{" "}
                          · {allocation.status}
                          {allocation.status === "credited" && (
                            <>
                              <br />
                              {project.members
                                .map(
                                  (member) =>
                                    `${member.name} ${allocation.shares[member.id] ?? 0}%`,
                                )
                                .join(" · ")}
                            </>
                          )}
                        </p>
                      ),
                    )}
                </details>
              )}
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}
