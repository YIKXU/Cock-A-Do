import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Check,
  ChevronRight,
  LogOut,
  Plus,
  RefreshCw,
  Settings2,
  Users,
  X,
} from "lucide-react";
import { cloudBackend, supabase } from "./api";
import { readableError } from "./logic";
import type {
  Backend,
  Member,
  Preferences,
  Project,
  ProjectSummary,
} from "./types";
import type { Run } from "./ui";
import { Modal, Loading, Select } from "./components";
import { formatDate, reminders } from "./coordination";
import { Workspace, YouPage } from "./Workspace";
import { NotificationSettings } from "./NotificationSettings";
import { disconnectDevice } from "./notifications";
import "./App.css";
type DemoModule = typeof import("./demo");
type Overlay = "create" | "join" | "preferences" | "notifications" | null;
export default function App() {
  const [session, setSession] = useState<Session | null>(null),
    [authReady, setAuthReady] = useState(!supabase);
  const [demo, setDemo] = useState<DemoModule | null>(null),
    [demoIndex, setDemoIndex] = useState(0),
    [openingDemo, setOpeningDemo] = useState(false);
  const [projects, setProjects] = useState<ProjectSummary[]>([]),
    [project, setProject] = useState<Project | null>(null),
    [view, setView] = useState("you"),
    [focusDeliverable, setFocusDeliverable] = useState("");
  const [busy, setBusy] = useState(false),
    [loaded, setLoaded] = useState(false),
    [error, setError] = useState(
      () =>
        new URLSearchParams(window.location.hash.slice(1)).get(
          "error_description",
        ) ?? "",
    ),
    [notice, setNotice] = useState("");
  const [overlay, setOverlay] = useState<Overlay>(null),
    [preferences, setPreferences] = useState<Preferences | null>(null);
  const actor = useMemo(
    () =>
      demo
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
          : null,
    [demo, demoIndex, session],
  );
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
    let alive = true;
    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (alive) {
          setSession(data.session);
          setAuthReady(true);
          if (error) setError(error.message);
        }
      })
      .catch((e) => {
        if (alive) {
          setAuthReady(true);
          setError(readableError(e));
        }
      });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setAuthReady(true);
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);
  const load = useCallback(async () => {
    if (!backend) return;
    const [items, prefs] = await Promise.all([
      backend.list(),
      backend.preferences(),
    ]);
    setProjects(items);
    setPreferences(prefs);
    setLoaded(true);
  }, [backend]);
  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(async () => {
      if (cancelled) return;
      setProject(null);
      setProjects([]);
      setPreferences(null);
      setOverlay(null);
      setLoaded(false);
      setError("");
      if (!backend) return;
      setBusy(true);
      try {
        const [items, prefs] = await Promise.all([
          backend.list(),
          backend.preferences(),
        ]);
        if (!cancelled) {
          setProjects(items);
          setPreferences(prefs);
          setLoaded(true);
        }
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
  const openedLink = useRef("");
  useEffect(() => {
    if (!backend || !loaded || !actor || demo) return;
    const id = new URLSearchParams(window.location.search).get("project");
    if (!id || !/^[0-9a-f-]{36}$/.test(id)) return;
    const key = `${actor.id}/${id}`;
    if (openedLink.current === key) return;
    let cancelled = false;
    void backend
      .get(id)
      .then((next) => {
        if (cancelled) return;
        openedLink.current = key;
        setProject(next);
        setView("overview");
        setOverlay(null);
      })
      .catch((e) => {
        if (!cancelled) {
          openedLink.current = key;
          setError(readableError(e));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [backend, loaded, actor, demo]);
  useEffect(() => {
    if (!projectId || view !== "overview") return;
    const id = focusDeliverable || window.location.hash.slice(1);
    if (!/^deliverable-[0-9a-f-]{36}$/.test(id)) return;
    const frame = requestAnimationFrame(() =>
      document.getElementById(id)?.scrollIntoView({ block: "start" }),
    );
    return () => cancelAnimationFrame(frame);
  }, [projectId, view, focusDeliverable]);
  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (
        !cancelled &&
        new URLSearchParams(window.location.search).get("demo") === "1"
      )
        void startDemo();
    });
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    if (!backend) return;
    let cancelled = false;
    const interval = window.setInterval(async () => {
      if (document.visibilityState !== "visible" || busy) return;
      try {
        const [items, next] = await Promise.all([
          backend.list(),
          projectId ? backend.get(projectId) : Promise.resolve(null),
        ]);
        if (!cancelled) {
          setProjects(items);
          if (next)
            setProject((current) =>
              current?.id === next.id && current.revision !== next.revision
                ? next
                : current,
            );
        }
      } catch {
        if (!cancelled) setNotice("Updates paused. Refresh to reconnect.");
      }
    }, 8000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [backend, projectId, busy]);
  async function openProject(id: string, deliverableId?: string) {
    if (!backend) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const next = await backend.get(id);
      setProject(next);
      setView(deliverableId || next.phase === "draft" ? "overview" : "you");
      setFocusDeliverable(deliverableId ? `deliverable-${deliverableId}` : "");
      setOverlay(null);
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
        setNotice("Saved");
        return true;
      } catch (e) {
        setError(readableError(e));
        if (readableError(e).includes("Refresh and try again")) {
          try {
            setProject(await backend.get(project.id));
          } catch {
            /* Keep original error. */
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
      setError(readableError(e));
    } finally {
      setOpeningDemo(false);
    }
  }
  async function signIn() {
    if (!supabase) return;
    setBusy(true);
    try {
      const returnTo = new URL("/", window.location.origin);
      const id = new URLSearchParams(window.location.search).get("project");
      if (id && /^[0-9a-f-]{36}$/.test(id)) {
        returnTo.searchParams.set("project", id);
        returnTo.searchParams.set("view", "overview");
        if (/^#deliverable-[0-9a-f-]{36}$/.test(window.location.hash))
          returnTo.hash = window.location.hash;
      }
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: returnTo.href },
      });
      if (error) throw error;
    } catch (e) {
      setError(readableError(e));
      setBusy(false);
    }
  }
  async function exit() {
    if (demo) {
      setDemo(null);
      return;
    }
    if (supabase) {
      if (backend) await disconnectDevice(backend).catch(() => undefined);
      const { error } = await supabase.auth.signOut();
      if (error) setError(error.message);
    }
  }
  function home() {
    setProject(null);
    setNotice("");
    setError("");
    setOverlay(null);
    if (backend) void load().catch((e) => setError(readableError(e)));
  }
  async function refresh() {
    setBusy(true);
    setError("");
    try {
      await load();
      if (project && backend) setProject(await backend.get(project.id));
      setNotice("Up to date");
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }
  const alerts = preferences ? reminders(projects, preferences) : [],
    onboard = !!actor && !!preferences && !preferences.onboarded;
  return (
    <>
      <header className="app-header">
        <div className="header-inner">
          <button
            className="brand"
            onClick={home}
            aria-label="Cock-A-Do projects"
          >
            <span className="brand-mark">
              <img src="/mascot-peek.png" alt="" />
            </span>
            Cock-A-Do
          </button>
          {actor && (
            <div className="header-actions">
              <button
                className="icon-button notification-button"
                aria-label={`Reminders${alerts.length ? `, ${alerts.length} upcoming` : ""}`}
                onClick={() => setOverlay("notifications")}
              >
                <Bell />
                {alerts.length > 0 && <span className="notification-dot" />}
              </button>
              <button
                className="icon-button"
                aria-label="Account and preferences"
                onClick={() => setOverlay("preferences")}
              >
                <Settings2 />
              </button>
            </div>
          )}
        </div>
      </header>
      {demo && (
        <aside className="demo-banner">
          <span className="small">
            Demo <span className="muted">Saved on this device</span>
          </span>
          <label className="demo-switch">
            Viewing as
            <Select
              aria-label="Demo team member"
              value={demoIndex}
              disabled={busy}
              onChange={(e) => setDemoIndex(Number(e.target.value))}
            >
              {demo.demoMembers.map((m, i) => (
                <option value={i} key={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          </label>
          <button className="text-button" onClick={exit} disabled={busy}>
            Exit
          </button>
        </aside>
      )}
      <main className="container">
        {error && (
          <div className="message error" role="alert">
            <span>{error}</span>
            <button
              className="icon-button"
              aria-label="Dismiss error"
              onClick={() => setError("")}
            >
              <X />
            </button>
          </div>
        )}
        <div className="save-status" role="status">
          {busy && project ? "Saving…" : notice}
        </div>
        {!authReady ? (
          <Loading label="Checking sign-in…" />
        ) : !actor || !backend ? (
          <section className="welcome">
            <div className="welcome-art">
              <img
                src="/mascot-full.png"
                alt="Cock-A-Do cockatiel in a pink checkered shirt"
              />
            </div>
            <span className="eyebrow">A little less group-project chaos</span>
            <h1>
              Get your team
              <br />
              on the same page.
            </h1>
            <p>One shared plan. Clear next steps.</p>
            <div className="welcome-actions">
              <button
                className="primary"
                disabled={!supabase || busy}
                onClick={signIn}
              >
                Continue with Google <ArrowRight />
              </button>
              <button disabled={openingDemo} onClick={startDemo}>
                {openingDemo ? "Opening demo…" : "Explore the demo"}
              </button>
            </div>
          </section>
        ) : !project ? (
          <>
            <div className="home-heading">
              <div>
                <span className="eyebrow">Your workspace</span>
                <h1>Projects</h1>
              </div>
              <button
                className="icon-button"
                disabled={busy}
                onClick={refresh}
                aria-label="Refresh projects"
              >
                <RefreshCw />
              </button>
            </div>
            {!loaded ? (
              busy ? (
                <Loading />
              ) : (
                <div className="empty">
                  <p>Couldn’t load your projects.</p>
                  <button onClick={refresh}>Try again</button>
                </div>
              )
            ) : (
              <>
                <div className="project-list">
                  {projects.map((p) => (
                    <button
                      key={p.id}
                      className="project-tile"
                      disabled={busy}
                      onClick={() => openProject(p.id)}
                    >
                      <span className="project-tile-top">
                        {p.course ? (
                          <span className="course-chip">{p.course}</span>
                        ) : (
                          <time className="project-due">
                            Due {formatDate(p.dueDate)}
                          </time>
                        )}
                        <ChevronRight />
                      </span>
                      <h2>{p.name}</h2>
                      {p.phase === "draft" ? (
                        <span className="small muted">Continue team setup</span>
                      ) : p.phase === "review" || p.phase === "closed" ? (
                        <span className="small muted">
                          {p.phase === "closed"
                            ? "Project complete"
                            : "View your tasks"}
                        </span>
                      ) : (
                        <div className="upcoming-list">
                          {(p.upcoming ?? []).slice(0, 2).map((d) => (
                            <div key={d.id}>
                              <span>{d.title}</span>
                              <time>{formatDate(d.dueDate)}</time>
                            </div>
                          ))}
                          {!p.upcoming?.length && (
                            <span className="small muted">
                              {p.upcoming
                                ? "All deliverables marked done"
                                : `Project due ${formatDate(p.dueDate)}`}
                            </span>
                          )}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
                {!projects.length && (
                  <div className="empty home-empty">
                    <img src="/mascot-peek.png" alt="" />
                    <h2>Your first project starts here.</h2>
                    <p>Create a space or join your team.</p>
                  </div>
                )}
                <div className="home-actions">
                  <button
                    className="primary"
                    onClick={() => setOverlay("create")}
                    disabled={busy}
                  >
                    <Plus />
                    Create project
                  </button>
                  <button onClick={() => setOverlay("join")} disabled={busy}>
                    <Users />
                    Join project
                  </button>
                </div>
              </>
            )}
          </>
        ) : (
          <>
            <button className="back-link" onClick={home} disabled={busy}>
              <ArrowLeft />
              Projects
            </button>
            <section className="project-hero">
              <div>
                <div className="hero-kicker">
                  {(project.data.course ?? project.data.plan?.course) && (
                    <span className="course-chip">
                      {project.data.course ?? project.data.plan?.course}
                    </span>
                  )}
                  <span>Due {formatDate(project.dueDate)}</span>
                </div>
                <h1>{project.name}</h1>
                <div className="team-line">
                  <span className="avatars">
                    {project.members.map((m) => (
                      <span key={m.id}>
                        {m.id === actor.id ? "Y" : m.name.charAt(0)}
                      </span>
                    ))}
                  </span>
                  <span>
                    {project.members
                      .map((m) => (m.id === actor.id ? "You" : m.name))
                      .join(", ")}
                  </span>
                </div>
              </div>
              <img src="/mascot-peek.png" alt="" />
            </section>
            {(project.phase !== "draft" || project.data.plan) && (
              <nav className="project-nav" aria-label="Project views">
                {[
                  ["you", "You"],
                  ["overview", "Overview"],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    aria-current={view === id ? "page" : undefined}
                    onClick={() => setView(id)}
                  >
                    {label}
                  </button>
                ))}
              </nav>
            )}
            <fieldset disabled={busy} aria-busy={busy}>
              {view === "you" &&
              (project.phase !== "draft" || project.data.plan) ? (
                <YouPage
                  project={project}
                  actor={actor}
                  run={run}
                  key={`you-${project.id}-${actor.id}`}
                  onOverview={() => setView("overview")}
                />
              ) : (
                <Workspace
                  project={project}
                  actor={actor}
                  run={run}
                  key={project.id}
                />
              )}
            </fieldset>
          </>
        )}
      </main>
      {actor && backend && (overlay === "create" || overlay === "join") && (
        <Modal
          title={overlay === "create" ? "Create a project" : "Join your team"}
          onClose={() => setOverlay(null)}
          locked={busy}
        >
          <ProjectEntry
            kind={overlay}
            actor={actor}
            backend={backend}
            onResult={(p) => {
              setProject(p);
              setView(p.phase === "draft" ? "overview" : "you");
              setOverlay(null);
            }}
            setBusy={setBusy}
          />
        </Modal>
      )}
      {actor && backend && (overlay === "preferences" || onboard) && (
        <Modal
          title={onboard ? "Make reminders work for you" : "Your preferences"}
          onClose={() => setOverlay(null)}
          locked={onboard || busy}
        >
          {preferences ? (
            <PreferencesForm
              key={actor.id}
              value={preferences}
              demo={!!demo}
              backend={backend}
              onSave={async (value) => {
                const next = await backend.preferences(value);
                setPreferences(next);
                setOverlay(null);
                setNotice("Preferences saved");
              }}
            />
          ) : (
            <p className="small muted">
              Reminder preferences are temporarily unavailable.
            </p>
          )}
          {!onboard && (
            <div className="account-actions">
              <span className="small muted">{actor.name}</span>
              {!demo && (
                <button
                  className="text-button"
                  disabled={openingDemo}
                  onClick={() => {
                    setOverlay(null);
                    void startDemo();
                  }}
                >
                  Explore demo
                </button>
              )}
              <button className="text-button" onClick={exit}>
                <LogOut />
                {demo ? "Exit demo" : "Sign out"}
              </button>
            </div>
          )}
        </Modal>
      )}
      {overlay === "notifications" && (
        <Modal title="Reminders" onClose={() => setOverlay(null)}>
          {alerts.length ? (
            <div className="reminder-list">
              {alerts.map((a) => (
                <button
                  key={`${a.projectId}-${a.id}`}
                  onClick={() => openProject(a.projectId, a.id)}
                >
                  <span className="small muted">{a.projectName}</span>
                  <strong>{a.title}</strong>
                  <span className="small">
                    {a.overdue ? "Overdue" : "Due"} {formatDate(a.dueDate)}
                  </span>
                  <ChevronRight />
                </button>
              ))}
            </div>
          ) : (
            <div className="empty">
              <Check />
              <h3>You’re all caught up.</h3>
              <p>No deliverables need a reminder right now.</p>
            </div>
          )}
          <button
            className="text-button"
            onClick={() => setOverlay("preferences")}
          >
            Reminder preferences
          </button>
        </Modal>
      )}
    </>
  );
}
function ProjectEntry({
  kind,
  actor,
  backend,
  onResult,
  setBusy,
}: {
  kind: "create" | "join";
  actor: Member;
  backend: Backend;
  onResult: (p: Project) => void;
  setBusy: (v: boolean) => void;
}) {
  const [name, setName] = useState(""),
    [course, setCourse] = useState(""),
    [due, setDue] = useState(""),
    [display, setDisplay] = useState(actor.name),
    [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setBusy(true);
    setError("");
    try {
      onResult(
        kind === "create"
          ? await backend.create(name, due, display, course)
          : await backend.join(name, display),
      );
    } catch (e) {
      setError(readableError(e));
    } finally {
      setSaving(false);
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit}>
      <fieldset disabled={saving}>
        <label>
          Your name
          <input
            required
            maxLength={60}
            autoComplete="name"
            value={display}
            onChange={(e) => setDisplay(e.target.value)}
          />
        </label>
        <label>
          {kind === "create" ? "Project name" : "Invite code"}
          <input
            autoFocus
            required
            maxLength={kind === "create" ? 100 : 64}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={
              kind === "create"
                ? "e.g. Marketing project"
                : "Paste your team’s code"
            }
          />
        </label>
        {kind === "create" && (
          <label>
            Course name <span className="muted">optional</span>
            <input
              maxLength={60}
              value={course}
              onChange={(e) => setCourse(e.target.value)}
              placeholder="e.g. MKT1705 Marketing"
            />
          </label>
        )}
        {kind === "create" && (
          <label>
            Project deadline
            <input
              required
              type="date"
              value={due}
              onInput={(e) => setDue(e.currentTarget.value)}
              onChange={(e) => setDue(e.target.value)}
            />
          </label>
        )}
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <button className="primary full-width">
          {saving
            ? "Opening…"
            : kind === "create"
              ? "Create project"
              : "Join project"}
          <ArrowRight />
        </button>
      </fieldset>
    </form>
  );
}
function PreferencesForm({
  value,
  onSave,
  demo,
  backend,
}: {
  value: Preferences;
  onSave: (v: Preferences) => Promise<void>;
  demo: boolean;
  backend: Backend;
}) {
  const [prefs, setPrefs] = useState(value),
    [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await onSave({ ...prefs, onboarded: true });
    } catch (e) {
      setError(readableError(e));
    } finally {
      setSaving(false);
    }
  }
  return (
    <form onSubmit={submit}>
      <p className="muted small">
        Set once for all your projects. You can change this any time.
      </p>
      <fieldset disabled={saving}>
        <label>
          Remind me
          <Select
            value={prefs.beforeDays}
            onChange={(e) =>
              setPrefs({ ...prefs, beforeDays: Number(e.target.value) })
            }
          >
            <option value={0}>On the deadline</option>
            <option value={1}>1 day before</option>
            <option value={2}>2 days before</option>
            <option value={3}>3 days before</option>
          </Select>
        </label>
        <label className="switch-label">
          Follow up on overdue deliverables
          <input
            type="checkbox"
            checked={prefs.overdue}
            onChange={(e) => setPrefs({ ...prefs, overdue: e.target.checked })}
          />
        </label>
        <label className="switch-label">
          Email me reminders too
          <input
            type="checkbox"
            checked={prefs.email}
            onChange={(e) => setPrefs({ ...prefs, email: e.target.checked })}
          />
        </label>
        <label>
          Time zone
          <Select
            value={prefs.timezone}
            onChange={(e) => setPrefs({ ...prefs, timezone: e.target.value })}
          >
            {Array.from(
              new Set([
                prefs.timezone,
                "Asia/Singapore",
                "Asia/Kuala_Lumpur",
                "Asia/Hong_Kong",
                "Asia/Kolkata",
                "Europe/London",
                "America/New_York",
                "America/Los_Angeles",
                "Australia/Sydney",
                "UTC",
              ]),
            ).map((z) => (
              <option key={z}>{z}</option>
            ))}
          </Select>
        </label>
        <NotificationSettings backend={backend} demo={demo} />
        {error && (
          <p role="alert" className="field-error">
            {error}
          </p>
        )}
        <button className="primary full-width">
          {saving
            ? "Saving…"
            : value.onboarded
              ? "Save preferences"
              : "Let’s go"}
          <ArrowRight />
        </button>
      </fieldset>
    </form>
  );
}
