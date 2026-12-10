import type {
  Allocation,
  Member,
  Project,
  Review,
  Shares,
  Task,
} from "./types";

export function liveTasks(project: Project): Task[] {
  return (project.data.active ?? project.data.agreement).tasks.filter(
    (t) => !t.archived,
  );
}
export function ownerShares(task: Task, members: Member[]): Shares {
  return Object.fromEntries(
    members.map((m) => [m.id, m.id === task.ownerId ? 100 : 0]),
  );
}
export function surveyDefaults(project: Project): Review {
  return {
    note: "",
    disputedTasks: [],
    splits: Object.fromEntries(
      liveTasks(project).map((t) => [t.id, ownerShares(t, project.members)]),
    ),
  };
}
export function finalDefaults(project: Project): Record<string, Allocation> {
  return Object.fromEntries(
    liveTasks(project).map((task) => {
      if (project.data.work[task.id]?.status !== "submitted")
        return [task.id, { status: "unfinished", shares: {} }];
      const responses = Object.values(project.reviews ?? {});
      const shares =
        responses[0]?.splits[task.id] ?? ownerShares(task, project.members);
      const unanimous =
        responses.length === project.members.length &&
        responses.every(
          (r) =>
            !r.disputedTasks.includes(task.id) &&
            project.members.every(
              (m) => (r.splits[task.id]?.[m.id] ?? 0) === (shares[m.id] ?? 0),
            ),
        );
      return [task.id, { status: unanimous ? "credited" : "disputed", shares }];
    }),
  );
}
export function contributionReport(project: Project) {
  const totals: Shares = Object.fromEntries(
    project.members.map((m) => [m.id, 0]),
  );
  let unfinished = 0,
    disputed = 0,
    unreviewed = 0;
  for (const task of liveTasks(project)) {
    const allocation = project.data.final?.allocations[task.id];
    if (!allocation) {
      unreviewed += task.weight;
      continue;
    }
    if (allocation.status === "unfinished") unfinished += task.weight;
    else if (allocation.status === "disputed") disputed += task.weight;
    else
      for (const member of project.members)
        totals[member.id] +=
          (task.weight * (allocation.shares[member.id] ?? 0)) / 100;
  }
  return { totals, unfinished, disputed, unreviewed };
}
export function readableError(error: unknown) {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "object" && error !== null && "message" in error
        ? String(error.message)
        : "Something went wrong. Please try again.";
  if (message.includes("schema cache") || message.includes("does not exist"))
    return "The project database is not set up yet. Apply the SQL migration in Supabase first.";
  return message;
}
export function validUrl(value: string) {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}
export const dateLabel = (value: string) =>
  new Date(value + "T12:00:00Z").toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export const percent = (value: number) => `${Number(value.toFixed(2))}%`;

export const statusLabels = {
  todo: "Not started",
  doing: "In progress",
  blocked: "Blocked",
  submitted: "Submitted",
};
export const memberName = (project: Project, id: string) =>
  project.members.find((m) => m.id === id)?.name ?? "Team member";
