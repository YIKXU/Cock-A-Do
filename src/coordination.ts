import type {
  Deliverable,
  Preferences,
  Project,
  ProjectSummary,
  TeamPlan,
  Commitment,
  Completion,
} from "./types";
export function orderedTasks(
  tasks: Commitment[],
  checks: Record<string, Completion> = {},
  targetDates: Record<string, string> = {},
) {
  return tasks
    .filter((task) => !task.archived)
    .toSorted(
      (a, b) =>
        Number(!!checks[a.id]?.done) - Number(!!checks[b.id]?.done) ||
        (targetDates[a.id] ?? a.dueDate).localeCompare(
          targetDates[b.id] ?? b.dueDate,
        ),
    );
}
export function personalWork(project: Project, memberId: string) {
  const deliverables = planFor(project)
    .deliverables.filter((d) => !d.archived)
    .map((d) => ({
      ...d,
      tasks: orderedTasks(
        d.tasks.filter((t) => t.ownerId === memberId),
        project.data.checks,
        project.data.targetDates,
      ),
    }));
  const tasks = deliverables.flatMap((d) => d.tasks);
  return {
    deliverables,
    taskCount: tasks.length,
    doneTaskCount: tasks.filter((t) => project.data.checks?.[t.id]?.done)
      .length,
    doneDeliverableCount: deliverables.filter(
      (d) => project.data.completions?.[d.id]?.done,
    ).length,
  };
}
export const defaultPreferences: Preferences = {
  beforeDays: 1,
  overdue: true,
  email: true,
  timezone:
    Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Singapore",
  onboarded: false,
};
export function today(timezone = "Asia/Singapore") {
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  return `${p.find((p) => p.type === "year")!.value}-${p.find((p) => p.type === "month")!.value}-${p.find((p) => p.type === "day")!.value}`;
}
export function formatDate(v: string) {
  return v
    ? new Intl.DateTimeFormat("en-SG", {
        day: "numeric",
        month: "short",
      }).format(new Date(v + "T12:00:00"))
    : "No date";
}
export function newDeliverable(dueDate: string, title = ""): Deliverable {
  return {
    id: crypto.randomUUID(),
    title,
    criteria: "",
    dueDate,
    archived: false,
    tasks: [],
  };
}
export function planFor(p: Project): TeamPlan {
  return (
    p.data.plan ?? {
      version: 0,
      course: p.data.course ?? "",
      expectations: "",
      approvals: [],
      deliverables: (p.data.active ?? p.data.agreement).tasks.map((t) => ({
        ...newDeliverable(t.dueDate, t.title),
        id: t.id,
        criteria: t.criteria,
        archived: t.archived,
      })),
    }
  );
}
export function reminders(projects: ProjectSummary[], prefs: Preferences) {
  const day = today(prefs.timezone);
  return projects
    .filter((p) => p.phase === "active")
    .flatMap((p) =>
      (p.upcoming ?? []).flatMap((d) => {
        const days = Math.round(
          (Date.parse(d.dueDate) - Date.parse(day)) / 86400000,
        );
        return (days >= 0 && days <= prefs.beforeDays) ||
          (days < 0 && prefs.overdue)
          ? [{ ...d, projectId: p.id, projectName: p.name, overdue: days < 0 }]
          : [];
      }),
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}
