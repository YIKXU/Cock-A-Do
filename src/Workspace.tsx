import { useState } from "react";
import type { FormEvent } from "react";
import {
  ArrowRight,
  Check,
  CheckCheck,
  Copy,
  ExternalLink,
  Link2,
  MessageCircle,
  Pencil,
  Plus,
  RotateCcw,
  Users,
} from "lucide-react";
import type {
  Commitment,
  Deliverable,
  Member,
  Project,
  TeamPlan,
} from "./types";
import type { Run } from "./ui";
import {
  formatDate,
  newDeliverable,
  orderedTasks,
  personalWork,
  planFor,
  today,
} from "./coordination";
import { Modal, Select, StatusPill } from "./components";

function memberName(p: Project, id: string, me: Member) {
  return id === me.id
    ? "You"
    : (p.members.find((m) => m.id === id)?.name ?? "Teammate");
}
function AgreementPanel({
  project: p,
  actor,
  run,
}: {
  project: Project;
  actor: Member;
  run: Run;
}) {
  const plan = p.data.planProposal ?? planFor(p);
  if (p.phase !== "draft" && !p.data.planProposal) return null;
  return (
    <section className="panel inline-agreement">
      <div className="section-heading">
        <div>
          <span className="eyebrow">Team agreement</span>
          <h2>
            {p.data.planProposal
              ? "A shared change needs agreement"
              : "Agree on the deliverables below"}
          </h2>
        </div>
        <Users />
      </div>
      {p.data.planProposal ? (
        <>
          <p className="small preserve-lines">{plan.reason}</p>
          <p className="small muted">
            The current deliverables stay in place until everyone agrees.
          </p>
          <details className="proposal-review">
            <summary>Review proposed deliverables</summary>
            {plan.deliverables.map((d) => (
              <div className="plan-summary" key={d.id}>
                <div className="section-heading">
                  <h3>
                    {d.title}
                    {d.archived ? " (archived)" : ""}
                  </h3>
                  <time className="small muted">{formatDate(d.dueDate)}</time>
                </div>
                {d.criteria && <p className="small muted">{d.criteria}</p>}
                {d.tasks.map((t) => (
                  <div className="plan-task" key={t.id}>
                    <span>
                      {t.title}
                      {t.archived ? " (archived)" : ""}
                    </span>
                    <span>
                      {memberName(p, t.ownerId, actor)}
                      <time>{formatDate(t.dueDate)}</time>
                    </span>
                  </div>
                ))}
              </div>
            ))}
            {plan.expectations && (
              <p className="small preserve-lines">{plan.expectations}</p>
            )}
          </details>
        </>
      ) : (
        <p className="small muted">
          Check the shared deadlines and responsibilities before agreeing. You
          can add small tasks here any time.
        </p>
      )}
      <div className="agreement-chips" aria-label="Team agreement">
        {p.members.map((m) => (
          <span key={m.id}>
            {plan.approvals.includes(m.id) ? (
              <Check />
            ) : (
              <span className="waiting-dot" />
            )}
            {memberName(p, m.id, actor)}
            <span className="muted">
              {plan.approvals.includes(m.id) ? "Agreed" : "Waiting"}
            </span>
          </span>
        ))}
      </div>
      <div className="button-row">
        <button
          className="primary"
          disabled={
            p.members.length < 2 ||
            plan.approvals.includes(actor.id) ||
            !plan.deliverables.some((d) => !d.archived)
          }
          onClick={() => run("approve_plan")}
        >
          {plan.approvals.includes(actor.id)
            ? "You’ve agreed"
            : p.data.planProposal
              ? "Agree to this change"
              : "Agree to these deliverables"}
          <Check />
        </button>
        {p.data.planProposal?.authorId === actor.id && (
          <button className="text-button" onClick={() => run("withdraw_plan")}>
            Withdraw change
          </button>
        )}
      </div>
      {p.members.length < 2 && (
        <p className="small muted">
          Share the invite code below to bring in your teammates first.
        </p>
      )}
    </section>
  );
}
function TeamInfo({ project: p, actor }: { project: Project; actor: Member }) {
  const [copied, setCopied] = useState(false);
  return (
    <section className="panel invite-panel">
      <h3>Your team</h3>
      <p className="small muted">
        {p.members.map((m) => memberName(p, m.id, actor)).join(", ")}
      </p>
      {p.phase === "draft" && (
        <>
          <p className="small muted">
            Invite teammates before everyone agrees.
          </p>
          <code>{p.joinCode}</code>
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(p.joinCode);
                setCopied(true);
              } catch {
                setCopied(false);
              }
            }}
          >
            <Copy />
            {copied ? "Copied" : "Copy invite code"}
          </button>
        </>
      )}
    </section>
  );
}

function PlanEditor({
  project: p,
  plan,
  run,
  onClose,
}: {
  project: Project;
  plan: TeamPlan;
  run: Run;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(() => structuredClone(plan)),
    [reason, setReason] = useState(""),
    [baseRevision] = useState(p.revision);
  const [localError, setLocalError] = useState("");
  function edit(id: string, patch: Partial<Deliverable>) {
    setDraft((v) => ({
      ...v,
      deliverables: v.deliverables.map((d) =>
        d.id === id ? { ...d, ...patch } : d,
      ),
    }));
  }
  function editTask(d: Deliverable, id: string, patch: Partial<Commitment>) {
    edit(d.id, {
      tasks: d.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    });
  }
  function templates() {
    const reports = ["Research report", "Slide deck"]
      .filter(
        (title) =>
          !draft.deliverables.some((d) => d.title === title && !d.archived),
      )
      .map((title) => ({
        ...newDeliverable(p.dueDate, title),
        criteria:
          title === "Research report"
            ? "Final report with sources checked."
            : "Final presentation ready to present.",
        tasks: (title === "Research report"
          ? ["Research the topic", "Draft the report", "Check sources"]
          : ["Outline the story", "Design slides"]
        ).map((title, i) => ({
          id: crypto.randomUUID(),
          title,
          ownerId: p.members[i % p.members.length].id,
          dueDate: p.dueDate,
          archived: false,
        })),
      }));
    setDraft({ ...draft, deliverables: [...draft.deliverables, ...reports] });
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    setLocalError("");
    if (!draft.deliverables.some((d) => !d.archived)) {
      setLocalError("Add at least one deliverable.");
      return;
    }
    if (await run("save_plan", { ...draft, reason }, baseRevision)) onClose();
  }
  return (
    <section className="panel plan-editor">
      <div className="section-heading">
        <div>
          <span className="eyebrow">
            {p.phase === "draft"
              ? "Project setup"
              : "Change shared deliverables"}
          </span>
          <h2>
            {p.phase === "draft"
              ? "Make a plan together"
              : "Edit shared deliverables"}
          </h2>
        </div>
        {p.data.plan && (
          <button type="button" className="text-button" onClick={onClose}>
            Cancel
          </button>
        )}
      </div>
      <p className="small muted">
        Deliverables are your shared deadlines. Tasks are the smaller steps
        underneath.
      </p>
      {p.revision !== baseRevision && (
        <p className="callout" role="alert">
          The project has changed since you opened this editor. Your draft is
          still here. Save will check for conflicts; cancel and reopen to start
          from the latest plan.
        </p>
      )}
      <form onSubmit={submit}>
        <button type="button" className="template-button" onClick={templates}>
          <Plus />
          Use report & slides template
        </button>
        {draft.deliverables.map((d, i) => (
          <fieldset
            className={`deliverable-editor ${d.archived ? "archived" : ""}`}
            key={d.id}
          >
            <legend>
              Deliverable {i + 1}
              {d.archived ? " — archived" : ""}
            </legend>
            <div className="editor-fields">
              <label>
                Deliverable name
                <input
                  required={!d.archived}
                  maxLength={150}
                  value={d.title}
                  onChange={(e) => edit(d.id, { title: e.target.value })}
                />
              </label>
              <label>
                Deadline
                <input
                  required
                  type="date"
                  max={p.dueDate}
                  value={d.dueDate}
                  onInput={(e) =>
                    edit(d.id, { dueDate: e.currentTarget.value })
                  }
                  onChange={(e) => edit(d.id, { dueDate: e.target.value })}
                />
              </label>
            </div>
            <label>
              What needs to be finished? <span className="muted">optional</span>
              <textarea
                maxLength={1000}
                value={d.criteria}
                onChange={(e) => edit(d.id, { criteria: e.target.value })}
                placeholder="What should the team check before marking this done?"
              />
            </label>
            {d.tasks.map((t) => (
              <div
                className={`task-editor-row ${t.archived ? "archived" : ""}`}
                key={t.id}
              >
                <label>
                  Task
                  <input
                    required
                    maxLength={150}
                    value={t.title}
                    onChange={(e) =>
                      editTask(d, t.id, { title: e.target.value })
                    }
                  />
                </label>
                <label>
                  Teammate
                  <Select
                    value={t.ownerId}
                    onChange={(e) =>
                      editTask(d, t.id, { ownerId: e.target.value })
                    }
                  >
                    {p.members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </Select>
                </label>
                <label>
                  Target date
                  <input
                    required
                    type="date"
                    max={d.dueDate}
                    value={t.dueDate}
                    onInput={(e) =>
                      editTask(d, t.id, { dueDate: e.currentTarget.value })
                    }
                    onChange={(e) =>
                      editTask(d, t.id, { dueDate: e.target.value })
                    }
                  />
                </label>
                <button
                  className="text-button"
                  type="button"
                  onClick={() => editTask(d, t.id, { archived: !t.archived })}
                >
                  {t.archived ? "Restore" : "Archive"}
                </button>
              </div>
            ))}
            {!d.archived && (
              <button
                type="button"
                className="text-button"
                onClick={() =>
                  edit(d.id, {
                    tasks: [
                      ...d.tasks,
                      {
                        id: crypto.randomUUID(),
                        title: "",
                        ownerId: p.members[0].id,
                        dueDate: d.dueDate,
                        archived: false,
                      },
                    ],
                  })
                }
              >
                <Plus />
                Add task
              </button>
            )}
            <div>
              <button
                type="button"
                className="text-button muted"
                onClick={() => edit(d.id, { archived: !d.archived })}
              >
                {d.archived ? "Restore deliverable" : "Archive deliverable"}
              </button>
            </div>
          </fieldset>
        ))}
        <button
          type="button"
          onClick={() =>
            setDraft({
              ...draft,
              deliverables: [...draft.deliverables, newDeliverable(p.dueDate)],
            })
          }
        >
          <Plus />
          Add deliverable
        </button>
        <label>
          How we’ll work together <span className="muted">optional</span>
          <textarea
            maxLength={2000}
            value={draft.expectations}
            onChange={(e) =>
              setDraft({ ...draft, expectations: e.target.value })
            }
            placeholder="e.g. Tell the team early if you’re stuck."
          />
        </label>
        {p.phase === "active" && (
          <label>
            Why is the plan changing?
            <textarea
              required
              maxLength={1000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
        )}
        {localError && (
          <p className="field-error" role="alert">
            {localError}
          </p>
        )}
        <div className="button-row">
          <button className="primary">
            {p.phase === "draft" ? "Save deliverables" : "Propose change"}
            <ArrowRight />
          </button>
        </div>
      </form>
    </section>
  );
}
export function Workspace({
  project: p,
  actor,
  run,
}: {
  project: Project;
  actor: Member;
  run: Run;
}) {
  const [editing, setEditing] = useState(!p.data.plan && !p.data.planProposal);
  const plan = planFor(p),
    editable = p.phase === "active" && !!p.data.plan;
  const canPlan = p.phase === "draft" || p.phase === "active";
  if (editing && canPlan)
    return (
      <PlanEditor
        project={p}
        plan={p.data.planProposal ?? plan}
        run={run}
        onClose={() => setEditing(false)}
      />
    );
  return (
    <div className="workspace-layout">
      <div className="deliverables">
        <AgreementPanel project={p} actor={actor} run={run} />
        <div
          className="overview-progress"
          aria-label="Shared deliverable progress"
        >
          <strong>
            {
              plan.deliverables.filter(
                (d) => !d.archived && p.data.completions?.[d.id]?.done,
              ).length
            }
            /{plan.deliverables.filter((d) => !d.archived).length}
          </strong>
          <span>shared deliverables done</span>
        </div>
        <div className="section-heading">
          <h2>Deliverables</h2>
          {canPlan && (
            <button className="text-button" onClick={() => setEditing(true)}>
              <Pencil />
              Edit deliverables
            </button>
          )}
        </div>
        {plan.deliverables
          .filter((d) => !d.archived)
          .sort(
            (a, b) =>
              Number(!!p.data.completions?.[a.id]?.done) -
                Number(!!p.data.completions?.[b.id]?.done) ||
              a.dueDate.localeCompare(b.dueDate),
          )
          .map((d) => {
            const completion = p.data.completions?.[d.id],
              done = !!completion?.done;
            return (
              <section
                className="panel deliverable-card"
                key={d.id}
                id={`deliverable-${d.id}`}
              >
                <div className="deliverable-header">
                  <div>
                    <h2>{d.title}</h2>
                    <span className="small muted">
                      Due {formatDate(d.dueDate)}
                    </span>
                  </div>
                  {done && <StatusPill done />}
                </div>
                {d.criteria && <p className="criteria">{d.criteria}</p>}
                <div className="task-list">
                  {orderedTasks(d.tasks, p.data.checks, p.data.targetDates).map(
                    (t) => {
                      const checked = !!p.data.checks?.[t.id]?.done,
                        own = t.ownerId === actor.id;
                      return (
                        <div
                          className={`task-row ${checked ? "is-done" : ""}`}
                          key={t.id}
                        >
                          <label className="task-check">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!own || !editable}
                              aria-label={`${checked ? "Reopen" : "Complete"} ${t.title}${own ? "" : `, assigned to ${memberName(p, t.ownerId, actor)}`}`}
                              onChange={(e) =>
                                run("toggle_task", {
                                  taskId: t.id,
                                  done: e.target.checked,
                                })
                              }
                            />
                          </label>
                          <div className="task-body">
                            <span className="task-title">{t.title}</span>
                            <div className="task-meta">
                              <span>{memberName(p, t.ownerId, actor)}</span>
                              <StatusPill done={checked} />
                            </div>
                          </div>
                          <TaskTarget
                            key={`${t.id}-${p.data.targetDates?.[t.id] ?? t.dueDate}`}
                            task={t}
                            date={p.data.targetDates?.[t.id] ?? t.dueDate}
                            max={d.dueDate}
                            editable={own && editable}
                            run={run}
                          />
                        </div>
                      );
                    },
                  )}
                  {!d.tasks.some((t) => !t.archived) && (
                    <p className="small muted empty-tasks">
                      No smaller tasks planned.
                    </p>
                  )}
                </div>
                {canPlan && p.data.plan && (
                  <AddTask
                    project={p}
                    actor={actor}
                    deliverable={d}
                    run={run}
                    done={done}
                  />
                )}
                <div className="deliverable-actions">
                  {editable && (
                    <button
                      className="text-button"
                      onClick={() =>
                        run("complete_deliverable", {
                          deliverableId: d.id,
                          done: !done,
                        })
                      }
                    >
                      {done ? <RotateCcw /> : <CheckCheck />}
                      {done ? "Reopen deliverable" : "Mark deliverable done"}
                    </button>
                  )}
                  {completion && (
                    <span className="small muted">
                      {done ? "Marked done" : "Reopened"} by{" "}
                      {memberName(p, completion.by, actor)}
                    </span>
                  )}
                </div>
                <Comments project={p} actor={actor} deliverable={d} run={run} />
              </section>
            );
          })}
      </div>
      <aside>
        <Resources project={p} run={run} />
        <TeamInfo project={p} actor={actor} />
        {plan.expectations && (
          <section className="panel">
            <h3>Team agreement</h3>
            <p className="small muted preserve-lines">{plan.expectations}</p>
          </section>
        )}
        <History project={p} />
      </aside>
    </div>
  );
}
function Comments({
  project: p,
  actor,
  deliverable: d,
  run,
}: {
  project: Project;
  actor: Member;
  deliverable: Deliverable;
  run: Run;
}) {
  const [text, setText] = useState("");
  const comments = (p.data.comments ?? []).filter(
    (c) => c.deliverableId === d.id,
  );
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (await run("add_comment", { deliverableId: d.id, text })) setText("");
  }
  return (
    <details className="comments">
      <summary>
        <MessageCircle />
        {comments.length} {comments.length === 1 ? "comment" : "comments"}
      </summary>
      <div className="comments-body">
        {!comments.length && (
          <p className="small muted">
            Questions, blockers or something missing? Leave a note here.
          </p>
        )}
        {comments.map((c) => (
          <div className="comment" key={c.id}>
            <div>
              <strong>{memberName(p, c.authorId, actor)}</strong>
              <time>
                {new Date(c.at).toLocaleDateString("en-SG", {
                  day: "numeric",
                  month: "short",
                })}
              </time>
            </div>
            <p>{c.text}</p>
          </div>
        ))}
        {p.phase !== "closed" && (
          <form onSubmit={submit} className="comment-form">
            <label className="sr-only" htmlFor={`comment-${d.id}`}>
              Comment on {d.title}
            </label>
            <input
              id={`comment-${d.id}`}
              placeholder="Add a comment…"
              required
              maxLength={2000}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <button
              className="primary"
              aria-label={`Post comment on ${d.title}`}
            >
              <ArrowRight />
            </button>
          </form>
        )}
      </div>
    </details>
  );
}
function Resources({ project: p, run }: { project: Project; run: Run }) {
  const [adding, setAdding] = useState(false),
    [title, setTitle] = useState(""),
    [url, setUrl] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (await run("add_resource", { title, url })) {
      setTitle("");
      setUrl("");
      setAdding(false);
    }
  }
  return (
    <section className="panel resources">
      <div className="section-heading">
        <h2>Project links</h2>
        {p.phase !== "closed" && (
          <button
            className="icon-button"
            aria-label="Add project link"
            onClick={() => setAdding(!adding)}
          >
            <Plus />
          </button>
        )}
      </div>
      {p.data.resources.map((r) => (
        <a
          href={r.url}
          target="_blank"
          rel="noopener noreferrer"
          className="resource-link"
          key={r.id}
        >
          <Link2 />
          <span>{r.title}</span>
          <ExternalLink />
        </a>
      ))}
      {!p.data.resources.length && !adding && (
        <p className="small muted">
          Keep your docs, slides and meeting links together.
        </p>
      )}
      {adding && (
        <form onSubmit={submit}>
          <label>
            Link name
            <input
              autoFocus
              required
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <label>
            URL
            <input
              required
              type="url"
              pattern="https?://.*"
              maxLength={2000}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://"
            />
          </label>
          <div className="button-row">
            <button className="primary">Add link</button>
            <button
              type="button"
              className="text-button"
              onClick={() => setAdding(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
export function YouPage({
  project: p,
  actor,
  run,
  onOverview,
}: {
  project: Project;
  actor: Member;
  run: Run;
  onOverview: () => void;
}) {
  const { deliverables, taskCount, doneTaskCount } = personalWork(p, actor.id);
  const editable = p.phase === "active" && !!p.data.plan;
  const canAdd = !!p.data.plan && (p.phase === "draft" || p.phase === "active");
  return (
    <div className="workspace-layout you-layout">
      <section className="panel you-summary" aria-label="Your tasks">
        <div
          className="recap-counts personal-counts"
          aria-label="Your progress"
        >
          <div>
            <strong>
              {doneTaskCount}/{taskCount}
            </strong>
            <span>your tasks done</span>
          </div>
        </div>
        {!deliverables.length && (
          <div className="empty">
            <h2>No deliverables yet.</h2>
            <p>Set up the shared work in Overview first.</p>
            <button onClick={onOverview}>
              Go to Overview
              <ArrowRight />
            </button>
          </div>
        )}
        {deliverables.map((d) => {
          const done = !!p.data.completions?.[d.id]?.done;
          return (
            <section
              className="personal-deliverable"
              aria-label={d.title}
              key={d.id}
            >
              <div className="section-heading">
                <h3>{d.title}</h3>
              </div>
              <div className="personal-task-list">
                {d.tasks.map((t) => {
                  const checked = !!p.data.checks?.[t.id]?.done;
                  return (
                    <label
                      className={`personal-task-row ${checked ? "is-done" : ""}`}
                      key={t.id}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!editable}
                        aria-label={`${checked ? "Reopen" : "Complete"} ${t.title}`}
                        onChange={(e) =>
                          run("toggle_task", {
                            taskId: t.id,
                            done: e.target.checked,
                          })
                        }
                      />
                      <span className="personal-task-title">{t.title}</span>
                      <StatusPill done={checked} />
                    </label>
                  );
                })}
              </div>
              {!d.tasks.length && (
                <p className="small muted personal-empty">
                  No tasks assigned to you yet.
                </p>
              )}
              {canAdd && (
                <AddTask
                  project={p}
                  actor={actor}
                  deliverable={d}
                  run={run}
                  done={done}
                  personal
                />
              )}
            </section>
          );
        })}
      </section>
      <aside>
        <Resources project={p} run={run} />
      </aside>
    </div>
  );
}

// Preserve the former contribution-account screen and all stored responses.
// The requested personal task view intentionally does not render this form.
export function Recap({
  project: p,
  actor,
  run,
}: {
  project: Project;
  actor: Member;
  run: Run;
}) {
  const [note, setNote] = useState("");
  const plan = planFor(p),
    deliverables = plan.deliverables.filter((d) => !d.archived),
    tasks = deliverables.flatMap((d) => d.tasks.filter((t) => !t.archived));
  const ready = today() > p.dueDate;
  return (
    <div className="recap-layout">
      <section className="panel">
        <span className="eyebrow">Project recap</span>
        <h2>The work you planned and finished.</h2>
        <div className="recap-counts">
          <div>
            <strong>
              {
                deliverables.filter((d) => p.data.completions?.[d.id]?.done)
                  .length
              }
              /{deliverables.length}
            </strong>
            <span>deliverables marked done</span>
          </div>
          <div>
            <strong>
              {tasks.filter((t) => p.data.checks?.[t.id]?.done).length}/
              {tasks.length}
            </strong>
            <span>tasks marked done</span>
          </div>
        </div>
        {deliverables.map((d) => (
          <div key={d.id} className="recap-deliverable">
            <div className="section-heading">
              <h3>{d.title}</h3>
              <StatusPill done={!!p.data.completions?.[d.id]?.done} />
            </div>
            {d.tasks
              .filter((t) => !t.archived)
              .map((t) => (
                <div key={t.id} className="recap-task">
                  <span>
                    {p.data.checks?.[t.id]?.done ? (
                      <Check />
                    ) : (
                      <span className="small-square" />
                    )}
                    {t.title}
                  </span>
                  <span className="small muted">
                    {memberName(p, t.ownerId, actor)}
                  </span>
                </div>
              ))}
          </div>
        ))}
      </section>
      <section className="panel">
        <h2>Your contribution account</h2>
        {p.phase === "active" ? (
          <>
            <p className="muted small">
              After the deadline, each teammate writes what they contributed and
              any blockers. Answers stay private until everyone submits.
            </p>
            {ready ? (
              <>
                <p className="small">
                  Starting the recap locks task and plan updates.
                </p>
                <button
                  className="primary"
                  disabled={!p.data.plan || !!p.data.planProposal}
                  onClick={() => run("open_recap")}
                >
                  Start project recap
                  <ArrowRight />
                </button>
              </>
            ) : (
              <p className="callout">
                Opens after {formatDate(p.dueDate)} (Singapore time).
              </p>
            )}
          </>
        ) : p.myReview ? (
          <>
            <div className="receipt">
              <Check />
              <strong>Your survey is submitted.</strong>
            </div>
            <p className="preserve-lines">{p.myReview.note}</p>
            <p className="muted small">
              {p.reviewCount} of {p.members.length} teammates have submitted.
            </p>
          </>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (await run("submit_account", { note })) setNote("");
            }}
          >
            <label>
              What did you work on?
              <textarea
                required
                maxLength={2000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Your contribution, any work that changed, and anything that got in the way."
                rows={6}
              />
            </label>
            <p className="small muted">
              One final response per teammate. Visible to the team after
              everyone submits.
            </p>
            <button className="primary">
              Submit my survey
              <ArrowRight />
            </button>
          </form>
        )}
        {p.reviews && (
          <div className="team-accounts">
            <h3>Team contribution accounts</h3>
            {p.members
              .filter((m) => m.id !== actor.id)
              .map((m) => (
                <div className="comment" key={m.id}>
                  <strong>{m.name}</strong>
                  <p>{p.reviews?.[m.id]?.note || "No account recorded."}</p>
                </div>
              ))}
          </div>
        )}
      </section>
    </div>
  );
}
function History({ project: p }: { project: Project }) {
  return (
    <details className="panel history">
      <summary>Project history</summary>
      <ol>
        {p.history.slice(0, 30).map((e) => (
          <li key={e.id}>
            <strong>{e.actor}</strong>
            <p>{e.detail}</p>
            <time>
              {new Date(e.at).toLocaleString("en-SG", {
                day: "numeric",
                month: "short",
                hour: "numeric",
                minute: "2-digit",
              })}
            </time>
          </li>
        ))}
      </ol>
    </details>
  );
}

function TaskTarget({
  task,
  date,
  max,
  editable,
  run,
}: {
  task: Commitment;
  date: string;
  max: string;
  editable: boolean;
  run: Run;
}) {
  const [open, setOpen] = useState(false),
    [target, setTarget] = useState(date);
  if (!editable) return <time className="task-date">{formatDate(date)}</time>;
  return (
    <>
      <button
        className="task-target-button"
        aria-label={`Change target date for ${task.title}`}
        onClick={() => setOpen(true)}
      >
        {formatDate(date)}
        <Pencil size={11} />
      </button>
      {open && (
        <Modal title="Your task target" onClose={() => setOpen(false)}>
          <p className="small muted">
            {task.title}. Your team’s deliverable deadline stays{" "}
            {formatDate(max)}.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await run("set_task_target", { taskId: task.id, date: target })
              )
                setOpen(false);
            }}
          >
            <label>
              Target date
              <input
                required
                type="date"
                max={max}
                value={target}
                onInput={(e) => setTarget(e.currentTarget.value)}
                onChange={(e) => setTarget(e.target.value)}
              />
            </label>
            <button className="primary">Save target</button>
          </form>
        </Modal>
      )}
    </>
  );
}

function AddTask({
  project: p,
  actor,
  deliverable: d,
  run,
  done,
  personal = false,
}: {
  project: Project;
  actor: Member;
  deliverable: Deliverable;
  run: Run;
  done: boolean;
  personal?: boolean;
}) {
  const [adding, setAdding] = useState(false),
    [id, setId] = useState(() => crypto.randomUUID());
  const [title, setTitle] = useState(""),
    [ownerId, setOwnerId] = useState(actor.id),
    [dueDate, setDueDate] = useState(d.dueDate);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (
      await run("add_task", {
        id,
        deliverableId: d.id,
        title,
        ownerId: personal ? actor.id : ownerId,
        dueDate,
      })
    ) {
      setTitle("");
      setId(crypto.randomUUID());
      setAdding(false);
    }
  }
  if (!adding)
    return (
      <div className="quick-task-action">
        <button
          className="text-button"
          disabled={done}
          onClick={() => setAdding(true)}
        >
          <Plus />
          Add task
        </button>
        {done && <span className="small muted">Reopen to add a task</span>}
      </div>
    );
  return (
    <form className="quick-task-form" onSubmit={submit}>
      <label>
        Task name
        <input
          autoFocus
          required
          maxLength={150}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="What needs to be done?"
        />
      </label>
      <div className="quick-task-fields">
        {!personal && (
          <label>
            Teammate
            <Select
              value={ownerId}
              onChange={(e) => setOwnerId(e.target.value)}
            >
              {p.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {memberName(p, m.id, actor)}
                </option>
              ))}
            </Select>
          </label>
        )}
        <label>
          Target date
          <input
            required
            type="date"
            max={d.dueDate}
            value={dueDate}
            onInput={(e) => setDueDate(e.currentTarget.value)}
            onChange={(e) => setDueDate(e.target.value)}
          />
        </label>
      </div>
      <div className="button-row">
        <button className="primary">Add task</button>
        <button
          className="text-button"
          type="button"
          onClick={() => setAdding(false)}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
