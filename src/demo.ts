// A separate, browser-local Postgres database runs the very same migration/RPCs as Supabase.
// Identity switching exists ONLY in this explicitly selected demo backend.
import { PGlite } from "@electric-sql/pglite";
import { applyLocalMigrations, mockAuthSql as mockAuth } from "./migrations";
import type {
  Backend,
  Member,
  Preferences,
  Project,
  ProjectSummary,
} from "./types";

export { mockAuth };

export const demoMembers: Member[] = [
  { id: "00000000-0000-4000-8000-000000000001", name: "You" },
  { id: "00000000-0000-4000-8000-000000000002", name: "Sam" },
];
let database: Promise<PGlite> | null = null;
async function getDatabase() {
  if (!database)
    database = (async () => {
      const db = new PGlite("idb://group-workspace-mvp-v1");
      await db.waitReady;
      await applyLocalMigrations(db);
      return db;
    })();
  return database;
}
let queue: Promise<unknown> = Promise.resolve();
export function demoBackend(member: Member): Backend {
  async function query<T>(sql: string, args: unknown[] = []): Promise<T> {
    const operation = queue.then(async () => {
      const db = await getDatabase();
      return db.transaction(async (tx) => {
        await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [
          member.id,
        ]);
        const result = await tx.query<{ result: T }>(sql, args);
        return result.rows[0].result;
      });
    });
    queue = operation.catch(() => undefined);
    return operation;
  }
  return {
    notificationConfig: async () => ({
      publicKey: "",
      pushReady: false,
      emailReady: false,
    }),
    pushDevice: async () => {
      throw new Error("Phone notifications are not sent in the demo.");
    },
    preferences: (value) =>
      query<Preferences>("select public.workspace_preferences($1) as result", [
        value ? JSON.stringify(value) : null,
      ]),
    list: () =>
      query<ProjectSummary[]>("select public.workspace_list() as result"),
    get: (id) =>
      query<Project>("select public.workspace_snapshot($1) as result", [id]),
    create: (name, due, memberName, course = "") =>
      query<Project>("select public.workspace_create($1,$2,$3,$4) as result", [
        name,
        due,
        memberName,
        course,
      ]),
    join: (code, memberName) =>
      query<Project>("select public.workspace_join($1,$2) as result", [
        code,
        memberName,
      ]),
    command: (project, action, payload = {}) =>
      query<Project>("select public.workspace_command($1,$2,$3,$4) as result", [
        project.id,
        project.revision,
        action,
        JSON.stringify(payload),
      ]),
  };
}
export async function prepareDemo() {
  const me = demoBackend(demoMembers[0]);
  if ((await me.list()).some((project) => project.name === "Marketing project"))
    return;
  const deadline = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  let project = await me.create(
    "Marketing project",
    deadline,
    "You",
    "MKT1705",
  );
  const sam = demoBackend(demoMembers[1]);
  await sam.join(project.joinCode, "Sam");
  project = await me.get(project.id);
  const reportId = crypto.randomUUID(),
    slidesId = crypto.randomUUID();
  const findingsId = crypto.randomUUID(),
    draftId = crypto.randomUUID();
  project = await me.command(project, "save_plan", {
    course: "MKT1705",
    expectations: "Flag blockers early. Keep shared links and decisions here.",
    deliverables: [
      {
        id: reportId,
        title: "Research report",
        criteria: "Final report with sources checked.",
        dueDate: deadline,
        archived: false,
        tasks: [
          {
            id: findingsId,
            title: "Review findings",
            ownerId: demoMembers[0].id,
            dueDate: deadline,
            archived: false,
          },
          {
            id: draftId,
            title: "Draft report",
            ownerId: demoMembers[1].id,
            dueDate: deadline,
            archived: false,
          },
          {
            id: crypto.randomUUID(),
            title: "Check citations",
            ownerId: demoMembers[0].id,
            dueDate: deadline,
            archived: false,
          },
        ],
      },
      {
        id: slidesId,
        title: "Slide deck",
        criteria: "Slides ready to present.",
        dueDate: deadline,
        archived: false,
        tasks: [
          {
            id: crypto.randomUUID(),
            title: "Outline the story",
            ownerId: demoMembers[0].id,
            dueDate: deadline,
            archived: false,
          },
          {
            id: crypto.randomUUID(),
            title: "Design slides",
            ownerId: demoMembers[1].id,
            dueDate: deadline,
            archived: false,
          },
        ],
      },
    ],
  });
  project = await me.command(project, "approve_plan");
  project = await sam.command(project, "approve_plan");
  project = await sam.command(project, "toggle_task", {
    taskId: draftId,
    done: true,
  });
  await sam.command(project, "add_comment", {
    deliverableId: reportId,
    text: "Report draft is ready. Please check the findings before I finalise it.",
  });
}
