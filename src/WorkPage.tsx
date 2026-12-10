import { useState } from "react";
import { dateLabel, liveTasks, memberName, statusLabels } from "./logic";
import { ExternalLink, Panel } from "./ui";
import type { Run } from "./ui";
import type { Member, Project, Task, WorkStatus } from "./types";

export function WorkPage({
  project,
  actor,
  run,
  goAgreement,
}: {
  project: Project;
  actor: Member;
  run: Run;
  goAgreement: () => void;
}) {
  const tasks = liveTasks(project),
    submitted = tasks.filter(
      (t) => project.data.work[t.id]?.status === "submitted",
    ).length;
  const [linkTitle, setLinkTitle] = useState(""),
    [url, setUrl] = useState(""),
    [extraTitle, setExtraTitle] = useState(""),
    [extraNote, setExtraNote] = useState("");
  return (
    <>
      {project.phase === "draft" && (
        <div className="callout">
          Your scope is still a draft.{" "}
          <button className="text-button" onClick={goAgreement}>
            Agree on the deliverables →
          </button>
        </div>
      )}
      {project.data.proposal && (
        <div className="callout">
          An agreement change is waiting for the team. The current tasks stay in
          effect.{" "}
          <button className="text-button" onClick={goAgreement}>
            Review change →
          </button>
        </div>
      )}
      <div className="stats">
        <div>
          <strong>{tasks.length}</strong>
          <span>
            {project.phase === "draft" ? "Draft" : "Agreed"} deliverables
          </span>
        </div>
        <div>
          <strong>
            {submitted} / {tasks.length}
          </strong>
          <span>Submitted for review</span>
        </div>
        <div>
          <strong>{project.data.resources.length}</strong>
          <span>Shared links</span>
        </div>
      </div>
      <div className="two-col work-columns">
        <Panel title="Deliverables">
          <p className="muted small">
            Owners update each task once. Submitted evidence carries into the
            final survey.
          </p>
          {tasks.length ? (
            tasks.map((t) => (
              <TaskCard
                key={t.id}
                project={project}
                task={t}
                actor={actor}
                run={run}
              />
            ))
          ) : (
            <p className="empty">Add deliverables in the team agreement.</p>
          )}
        </Panel>
        <div>
          <Panel title="Project links">
            <p className="muted small">
              Docs, Canva, slides, meeting notes — keep the links together.
            </p>
            <ul className="resource-list">
              {project.data.resources.map((r) => (
                <li key={r.id}>
                  <ExternalLink href={r.url}>{r.title}</ExternalLink>
                  <span className="muted small">
                    Added by {memberName(project, r.authorId)}
                  </span>
                </li>
              ))}
            </ul>
            {!project.data.resources.length && (
              <p className="empty">No shared links yet.</p>
            )}
            {project.phase !== "closed" && (
              <form
                className="compact-form"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (await run("add_resource", { title: linkTitle, url })) {
                    setLinkTitle("");
                    setUrl("");
                  }
                }}
              >
                <label>
                  Link title
                  <input
                    value={linkTitle}
                    onChange={(e) => setLinkTitle(e.target.value)}
                    required
                    maxLength={100}
                    placeholder="e.g. Shared presentation"
                  />
                </label>
                <label>
                  URL
                  <input
                    type="url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    required
                    maxLength={2000}
                    placeholder="https://…"
                  />
                </label>
                <button>Add link</button>
              </form>
            )}
          </Panel>
          <Panel title="Unplanned work">
            <p className="muted small">
              Record extra effort now. It earns credit only if it is added to an
              agreed deliverable and included in the final review.
            </p>
            {project.data.extras.map((e) => (
              <article className="extra-card" key={e.id}>
                <strong>{e.title}</strong>
                <p>{e.note}</p>
                <span className="muted small">
                  {memberName(project, e.authorId)} · Recorded extra work
                </span>
              </article>
            ))}
            {project.phase === "active" && (
              <details>
                <summary>Record extra work</summary>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (
                      await run("record_extra", {
                        title: extraTitle,
                        note: extraNote,
                      })
                    ) {
                      setExtraTitle("");
                      setExtraNote("");
                    }
                  }}
                >
                  <label>
                    What did you do?
                    <input
                      value={extraTitle}
                      onChange={(e) => setExtraTitle(e.target.value)}
                      maxLength={150}
                      required
                    />
                  </label>
                  <label>
                    Details / evidence
                    <textarea
                      value={extraNote}
                      onChange={(e) => setExtraNote(e.target.value)}
                      maxLength={2000}
                      required
                    />
                  </label>
                  <button>Record work</button>
                </form>
              </details>
            )}
            {project.data.extras.length > 0 && (
              <button className="text-button" onClick={goAgreement}>
                Propose an update to the agreement →
              </button>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
function TaskCard({
  project,
  task,
  actor,
  run,
}: {
  project: Project;
  task: Task;
  actor: Member;
  run: Run;
}) {
  const work = project.data.work[task.id];
  const canEdit = actor.id === task.ownerId && project.phase === "active";
  return (
    <article className="task-card">
      <div className="task-heading">
        <h3>{task.title}</h3>
        <span className={`badge ${work?.status ?? "todo"}`}>
          {statusLabels[work?.status ?? "todo"]}
        </span>
      </div>
      <div className="task-meta">
        {memberName(project, task.ownerId)} · {task.weight} workload points ·
        Due {dateLabel(task.dueDate)}
      </div>
      <p className="criteria">{task.criteria}</p>
      {work?.note && <p className="work-note">{work.note}</p>}
      {work?.evidenceUrl && (
        <ExternalLink href={work.evidenceUrl}>View evidence</ExternalLink>
      )}
      {canEdit && (
        <details>
          <summary>Update my task</summary>
          <WorkForm
            key={work?.updatedAt ?? "new"}
            project={project}
            task={task}
            run={run}
          />
        </details>
      )}
      {work?.status === "submitted" && (
        <p className="help">
          Submitted for review. Contribution credit is agreed at the end.
        </p>
      )}
    </article>
  );
}
function WorkForm({
  project,
  task,
  run,
}: {
  project: Project;
  task: Task;
  run: Run;
}) {
  const initial = project.data.work[task.id];
  const [status, setStatus] = useState<WorkStatus>(initial?.status ?? "todo"),
    [note, setNote] = useState(initial?.note ?? ""),
    [evidenceUrl, setEvidence] = useState(initial?.evidenceUrl ?? "");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void run("update_work", { taskId: task.id, status, note, evidenceUrl });
      }}
    >
      <label>
        Status
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as WorkStatus)}
        >
          {Object.entries(statusLabels).map(([id, label]) => (
            <option value={id} key={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Update / blocker / completion note
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={2000}
          placeholder="What’s done? What do you need from the team?"
        />
      </label>
      <label>
        Evidence URL (optional)
        <input
          type="url"
          value={evidenceUrl}
          onChange={(e) => setEvidence(e.target.value)}
          maxLength={2000}
          placeholder="https://…"
        />
      </label>
      <button className="primary">Save update</button>
    </form>
  );
}
