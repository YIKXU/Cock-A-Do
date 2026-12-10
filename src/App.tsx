import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { cloudBackend, supabase } from "./api";
import { dateLabel, readableError } from "./logic";
import type { Backend, Member, Project, ProjectSummary } from "./types";
import { Panel } from "./ui";
import type { Run } from "./ui";
import { WorkPage } from "./WorkPage";
import { AgreementPage } from "./AgreementPage";
import { ReviewPage } from "./ReviewPage";
import "./App.css";

type DemoModule = typeof import("./demo");
export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!supabase);
  const [demo, setDemo] = useState<DemoModule | null>(null);
  const [demoIndex, setDemoIndex] = useState(0);
  const [openingDemo, setOpeningDemo] = useState(false);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [project, setProject] = useState<Project | null>(null);
  const [tab, setTab] = useState("work");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(
    () =>
      new URLSearchParams(window.location.hash.slice(1)).get(
        "error_description",
      ) ?? "",
  );
  const [notice, setNotice] = useState("");
  const actor = demo
    ? demo.demoMembers[demoIndex]
    : session
      ? {
          id: session.user.id,
          name: String(
            session.user.user_metadata.full_name ??
              session.user.email?.split("@")[0] ??
              "You",
          ),
        }
      : null;
  const backend: Backend | null = useMemo(
    () =>
      demo
        ? demo.demoBackend(demo.demoMembers[demoIndex])
        : session
          ? cloudBackend
          : null,
    [demo, demoIndex, session],
  );

  useEffect(() => {
    if (!supabase) return;
    let mounted = true;
    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (mounted) {
          setSession(data.session);
          setAuthReady(true);
          if (error) setError(error.message);
        }
      })
      .catch((e) => {
        if (mounted) {
          setError(readableError(e));
          setAuthReady(true);
        }
      });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setAuthReady(true);
    });
    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    let cancelled = false;
    // Synchronize the view with the selected external identity/backend.
    void Promise.resolve().then(async () => {
      if (cancelled) return;
      setProjects([]);
      setProject(null);
      if (!backend) return;
      setBusy(true);
      setError("");
      try {
        const items = await backend.list();
        if (!cancelled) setProjects(items);
      } catch (e) {
        if (!cancelled) setError(readableError(e));
      } finally {
        if (!cancelled) setBusy(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [backend]);
  const projectId = project?.id;
  useEffect(() => {
    if (!backend || !projectId) return;
    let cancelled = false;
    const interval = window.setInterval(() => {
      if (document.visibilityState !== "visible" || busy) return;
      backend
        .get(projectId)
        .then((next) => {
          if (!cancelled)
            setProject((current) =>
              current?.id === next.id && current.revision !== next.revision
                ? next
                : current,
            );
        })
        .catch(() => {
          if (!cancelled)
            setNotice(
              "Could not refresh. Your saved work is safe; use Refresh to reconnect.",
            );
        });
    }, 8000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [backend, projectId, busy]);

  async function openProject(id: string) {
    if (!backend) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const next = await backend.get(id);
      setProject(next);
      setTab(next.phase === "draft" ? "agreement" : "work");
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }
  const run: Run = useCallback(
    async (action, payload = {}, revision) => {
      if (!backend || !project || busy) return false;
      setBusy(true);
      setError("");
      setNotice("");
      try {
        setProject(
          await backend.command(
            { ...project, revision: revision ?? project.revision },
            action,
            payload,
          ),
        );
        setNotice("Saved.");
        return true;
      } catch (e) {
        setError(readableError(e));
        if (readableError(e).includes("Refresh and try again")) {
          try {
            setProject(await backend.get(project.id));
          } catch {
            /* Preserve the original error. */
          }
        }
        return false;
      } finally {
        setBusy(false);
      }
    },
    [backend, project, busy],
  );
  async function startDemo() {
    setOpeningDemo(true);
    setError("");
    try {
      const module = await import("./demo");
      await module.prepareDemo();
      setDemoIndex(0);
      setDemo(module);
    } catch (e) {
      setError(`Could not open the local demo: ${readableError(e)}`);
    } finally {
      setOpeningDemo(false);
    }
  }
  async function signIn() {
    if (!supabase) return;
    setBusy(true);
    setError("");
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin + "/" },
    });
    if (error) {
      setError(error.message);
      setBusy(false);
    }
  }
  async function exit() {
    if (demo) {
      setDemo(null);
      setProject(null);
      return;
    }
    if (supabase) {
      const { error } = await supabase.auth.signOut();
      if (error) setError(error.message);
    }
  }
  function allProjects() {
    setProject(null);
    setNotice("");
    if (backend)
      backend
        .list()
        .then(setProjects)
        .catch((e) => setError(readableError(e)));
  }
  return (
    <>
      <header className="app-header">
        <div className="header-inner">
          <button className="brand" onClick={allProjects}>
            <span className="brand-mark">g</span>groupwork
            <span className="tag">MVP</span>
          </button>
          {actor && (
            <div className="identity">
              <span>{actor.name}</span>
              {!demo && (
                <button
                  className="text-button"
                  disabled={openingDemo || busy}
                  onClick={startDemo}
                >
                  {openingDemo ? "Opening demo…" : "Try demo"}
                </button>
              )}
              <button className="text-button" onClick={exit} disabled={busy}>
                {demo ? "Exit demo" : "Sign out"}
              </button>
            </div>
          )}
        </div>
      </header>
      {demo && (
        <div className="demo-banner">
          <div>
            <strong>Local demo</strong> · Stored in this browser, separate from
            real team projects. Switch members to try approvals. The sample
            deadline is in the past so you can test the final review.
          </div>
          <label>
            Acting as{" "}
            <select
              aria-label="Demo team member"
              value={demoIndex}
              disabled={busy}
              onChange={(e) => {
                setDemoIndex(Number(e.target.value));
                setProject(null);
                setNotice("");
              }}
            >
              {demo.demoMembers.map((m, i) => (
                <option key={m.id} value={i}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <main className="container">
        {error && (
          <div role="alert" className="message error">
            {error}
            <button aria-label="Dismiss error" onClick={() => setError("")}>
              ×
            </button>
          </div>
        )}
        {notice && (
          <div role="status" className="message notice">
            {notice}
            <button
              aria-label="Dismiss notification"
              onClick={() => setNotice("")}
            >
              ×
            </button>
          </div>
        )}
        {!authReady ? (
          <p role="status">Checking sign-in…</p>
        ) : !actor || !backend ? (
          <section className="welcome panel">
            <div className="eyebrow">For student project teams</div>
            <h1>
              Agree on the work.
              <br />
              Keep the team in sync.
            </h1>
            <p>
              One place for deliverables, project links and a contribution
              review everyone can agree on.
            </p>
            <div className="button-row">
              <button
                className="primary"
                disabled={!supabase || busy}
                onClick={signIn}
              >
                Continue with Google
              </button>
              <button disabled={openingDemo} onClick={startDemo}>
                {openingDemo ? "Opening local demo…" : "Try the local demo"}
              </button>
            </div>
            {!supabase && (
              <p className="muted small">
                Team sign-in isn’t available in this preview. You can explore
                the full workflow in the local demo.
              </p>
            )}
            <ol className="welcome-steps">
              <li>
                <strong>Agree</strong>
                <span>Set deliverables, owners and workload together.</span>
              </li>
              <li>
                <strong>Work</strong>
                <span>Keep updates and resources in one place.</span>
              </li>
              <li>
                <strong>Review</strong>
                <span>
                  Compare contributions and agree on the final report.
                </span>
              </li>
            </ol>
          </section>
        ) : !project ? (
          <>
            <div className="page-heading">
              <div>
                <div className="eyebrow">Your workspace</div>
                <h1>Projects</h1>
                <p className="muted">
                  Start with a shared agreement. Keep everyday updates simple.
                </p>
              </div>
              {busy && <span role="status">Loading…</span>}
            </div>
            <div className="project-list">
              {projects.map((p) => (
                <button
                  className="project-tile"
                  key={p.id}
                  onClick={() => openProject(p.id)}
                  disabled={busy}
                >
                  <span className={`badge ${p.phase}`}>{p.phase}</span>
                  <strong>{p.name}</strong>
                  <span className="muted">Due {dateLabel(p.dueDate)}</span>
                  <span>Open project →</span>
                </button>
              ))}
            </div>
            {!projects.length && !busy && (
              <p className="empty">
                No projects yet. Create one or join your team using its invite
                code.
              </p>
            )}
            <fieldset disabled={busy}>
              <div className="two-col">
                <ProjectEntry
                  key={`create-${actor.id}`}
                  kind="create"
                  backend={backend}
                  actor={actor}
                  onResult={(p) => {
                    setProject(p);
                    setTab("agreement");
                  }}
                  onError={setError}
                  setBusy={setBusy}
                />
                <ProjectEntry
                  key={`join-${actor.id}`}
                  kind="join"
                  backend={backend}
                  actor={actor}
                  onResult={(p) => {
                    setProject(p);
                    setTab(p.phase === "draft" ? "agreement" : "work");
                  }}
                  onError={setError}
                  setBusy={setBusy}
                />
              </div>
            </fieldset>
          </>
        ) : (
          <>
            <div className="page-heading">
              <div>
                <button className="text-button" onClick={allProjects}>
                  ← All projects
                </button>
                <h1>{project.name}</h1>
                <div className="project-meta">
                  <span className={`badge ${project.phase}`}>
                    {project.phase === "draft"
                      ? "Agreeing on scope"
                      : project.phase === "active"
                        ? "Project active"
                        : project.phase === "review"
                          ? "Final review"
                          : "Review complete"}
                  </span>
                  <span>Due {dateLabel(project.dueDate)}</span>
                  <span>{project.members.map((m) => m.name).join(" · ")}</span>
                </div>
              </div>
              <button
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    setProject(await backend.get(project.id));
                    setNotice("Up to date.");
                  } catch (e) {
                    setError(readableError(e));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {busy ? "Saving…" : "Refresh"}
              </button>
            </div>
            <nav className="tabs" aria-label="Project sections">
              {[
                ["work", "Work & links"],
                ["agreement", "Team agreement"],
                ["review", "Final review"],
              ].map(([id, label]) => (
                <button
                  key={id}
                  aria-current={tab === id ? "page" : undefined}
                  onClick={() => {
                    setTab(id);
                    setNotice("");
                  }}
                >
                  {label}
                  {id === "agreement" && project.data.proposal && (
                    <span className="dot" aria-label="Pending amendment" />
                  )}
                </button>
              ))}
            </nav>
            <fieldset disabled={busy} className="workspace-body">
              {tab === "work" && (
                <WorkPage
                  project={project}
                  actor={actor}
                  run={run}
                  goAgreement={() => setTab("agreement")}
                />
              )}
              {tab === "agreement" && (
                <AgreementPage project={project} actor={actor} run={run} />
              )}
              {tab === "review" && (
                <ReviewPage project={project} actor={actor} run={run} />
              )}
            </fieldset>
            <p className="footer-note">
              Shared changes refresh automatically every 8 seconds. Statuses and
              links need no team approval.
            </p>
          </>
        )}
      </main>
    </>
  );
}
function ProjectEntry({
  kind,
  backend,
  actor,
  onResult,
  onError,
  setBusy,
}: {
  kind: "create" | "join";
  backend: Backend;
  actor: Member;
  onResult: (p: Project) => void;
  onError: (s: string) => void;
  setBusy: (v: boolean) => void;
}) {
  const [name, setName] = useState(""),
    [due, setDue] = useState(""),
    [display, setDisplay] = useState(actor.name);
  async function submit(e: FormEvent) {
    e.preventDefault();
    onError("");
    if (kind === "create" && !due) {
      onError("Choose a project deadline.");
      return;
    }
    setBusy(true);
    try {
      onResult(
        kind === "create"
          ? await backend.create(name, due, display)
          : await backend.join(name, display),
      );
    } catch (e) {
      onError(readableError(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel title={kind === "create" ? "Create a project" : "Join your team"}>
      <form onSubmit={submit}>
        <label>
          Your name
          <input
            value={display}
            onChange={(e) => setDisplay(e.target.value)}
            required
            maxLength={60}
            autoComplete="name"
          />
        </label>
        <label>
          {kind === "create" ? "Project name" : "Invite code"}
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={kind === "create" ? 100 : 64}
            placeholder={
              kind === "create"
                ? "e.g. Consumer behaviour project"
                : "Paste the code from your teammate"
            }
          />
        </label>
        {kind === "create" && (
          <label>
            Project deadline
            <input
              type="date"
              value={due}
              onChange={(e) => setDue(e.target.value)}
              required
            />
            <span className="help">
              Final surveys open after this date, using UTC.
            </span>
          </label>
        )}
        <button className="primary">
          {kind === "create" ? "Create project" : "Join project"}
        </button>
      </form>
    </Panel>
  );
}
