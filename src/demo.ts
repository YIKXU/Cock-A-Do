// A separate, browser-local Postgres database runs the very same migration/RPCs as Supabase.
// Identity switching exists ONLY in this explicitly selected demo backend.
import { PGlite } from "@electric-sql/pglite";
import migration from "../supabase/migrations/001_workspace.sql?raw";
import type { Backend, Member, Project, ProjectSummary } from "./types";

export const demoMembers: Member[] = [
  { id: "00000000-0000-4000-8000-000000000001", name: "You" },
  { id: "00000000-0000-4000-8000-000000000002", name: "Sam" },
];
export const mockAuth = `create schema auth;
  create role anon; create role authenticated;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;`;
let database: Promise<PGlite> | null = null;
async function getDatabase() {
  if (!database)
    database = (async () => {
      const db = new PGlite("idb://group-workspace-mvp-v1");
      await db.waitReady;
      const check = await db.query<{ name: string | null }>(
        "select to_regclass('public.workspaces')::text as name",
      );
      if (!check.rows[0].name) {
        await db.exec(mockAuth);
        await db.exec(migration);
      }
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
    list: () =>
      query<ProjectSummary[]>("select public.workspace_list() as result"),
    get: (id) =>
      query<Project>("select public.workspace_snapshot($1) as result", [id]),
    create: (name, due, memberName) =>
      query<Project>("select public.workspace_create($1,$2,$3) as result", [
        name,
        due,
        memberName,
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
  if ((await me.list()).some((project) => project.phase !== "closed")) return;
  const deadline = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  let project = await me.create("Student research project", deadline, "You");
  const sam = demoBackend(demoMembers[1]);
  await sam.join(project.joinCode, "Sam");
  project = await me.get(project.id);
  await me.command(project, "save_agreement", {
    expectations:
      "Flag blockers early. Keep work links here. Discuss changes before changing the workload.",
    tasks: [
      {
        id: crypto.randomUUID(),
        title: "Research summary",
        criteria: "Summarise three credible sources and link the notes.",
        ownerId: demoMembers[0].id,
        weight: 60,
        dueDate: deadline,
        archived: false,
      },
      {
        id: crypto.randomUUID(),
        title: "Presentation slides",
        criteria: "Create five slides using the agreed research.",
        ownerId: demoMembers[1].id,
        weight: 40,
        dueDate: deadline,
        archived: false,
      },
    ],
  });
}
