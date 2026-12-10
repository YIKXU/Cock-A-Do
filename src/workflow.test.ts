import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import migration from "../supabase/migrations/001_workspace.sql?raw";
import { contributionReport, finalDefaults, surveyDefaults } from "./logic";
import type { Project, Task } from "./types";

const alice = "00000000-0000-4000-8000-000000000001";
const bob = "00000000-0000-4000-8000-000000000002";
const outsider = "00000000-0000-4000-8000-000000000003";
const task1 = "10000000-0000-4000-8000-000000000001";
const task2 = "10000000-0000-4000-8000-000000000002";
const db = new PGlite();
let project: Project;
const tasks: Task[] = [
  {
    id: task1,
    title: "Research",
    criteria: "Three sources",
    ownerId: alice,
    weight: 60,
    dueDate: "2020-01-01",
    archived: false,
  },
  {
    id: task2,
    title: "Slides",
    criteria: "Five slides",
    ownerId: bob,
    weight: 40,
    dueDate: "2020-01-01",
    archived: false,
  },
];
async function query<T>(
  user: string,
  sql: string,
  args: unknown[] = [],
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [
      user,
    ]);
    const result = await tx.query<{ result: T }>(sql, args);
    return result.rows[0].result;
  });
}
async function get(user = alice) {
  return query<Project>(
    user,
    "select public.workspace_snapshot($1) as result",
    [project.id],
  );
}
async function command(
  user: string,
  action: string,
  payload: unknown = {},
  revision = project.revision,
) {
  project = await query<Project>(
    user,
    "select public.workspace_command($1,$2,$3,$4) as result",
    [project.id, revision, action, JSON.stringify(payload)],
  );
  return project;
}
async function activate() {
  await command(alice, "approve_agreement");
  await command(bob, "approve_agreement");
}
async function submitWork() {
  await command(alice, "update_work", {
    taskId: task1,
    status: "submitted",
    note: "Completed with three sources.",
    evidenceUrl: "",
  });
}
async function reviews(dispute = false) {
  await activate();
  await submitWork();
  await command(alice, "start_review");
  const a = surveyDefaults(project);
  await command(alice, "submit_review", a);
  await command(bob, "submit_review", {
    ...a,
    disputedTasks: dispute ? [task1] : [],
  });
}
beforeAll(async () => {
  await db.waitReady;
  await db.exec(
    "create schema auth; create role anon; create role authenticated; create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;",
  );
  await db.exec(migration);
}, 30000);
afterAll(async () => {
  await db.close();
});
beforeEach(async () => {
  project = await query<Project>(
    alice,
    "select public.workspace_create('Test project','2020-01-01','Alice') as result",
  );
  await query<Project>(bob, "select public.workspace_join($1,$2) as result", [
    project.joinCode,
    "Bob",
  ]);
  project = await get();
  await command(alice, "save_agreement", {
    tasks,
    expectations: "Flag blockers early.",
  });
});

describe("database-enforced team workflow", () => {
  it("denies outsiders and direct table access", async () => {
    await expect(get(outsider)).rejects.toThrow("not a member");
    await expect(
      db.transaction(async (tx) => {
        await tx.exec("set local role authenticated");
        await tx.query("select * from public.workspace_reviews");
      }),
    ).rejects.toThrow("permission denied");
    await expect(
      db.transaction(async (tx) => {
        await tx.exec("set local role anon");
        await tx.query("select public.workspace_snapshot($1)", [project.id]);
      }),
    ).rejects.toThrow("permission denied");
  });
  it("requires the active weights to total 100", async () => {
    await command(alice, "save_agreement", {
      tasks: [{ ...tasks[0], weight: 59 }, tasks[1]],
    });
    await expect(command(alice, "approve_agreement")).rejects.toThrow(
      "total exactly 100",
    );
  });
  it("activates only after every member approves the same version", async () => {
    await command(alice, "approve_agreement");
    expect(project.phase).toBe("draft");
    await command(bob, "save_agreement", {
      tasks,
      expectations: "Updated expectations",
    });
    expect(project.data.agreement.approvals).toEqual([]);
    await command(bob, "approve_agreement");
    expect(project.phase).toBe("draft");
    await command(alice, "approve_agreement");
    expect(project.phase).toBe("active");
  });
  it("resets initial approvals when a new member joins and locks membership once active", async () => {
    await command(alice, "approve_agreement");
    await query(outsider, "select public.workspace_join($1,$2) as result", [
      project.joinCode,
      "Chris",
    ]);
    project = await get();
    expect(project.data.agreement.approvals).toEqual([]);
    await command(alice, "approve_agreement");
    await command(bob, "approve_agreement");
    await command(outsider, "approve_agreement");
    await expect(
      query(
        "00000000-0000-4000-8000-000000000004",
        "select public.workspace_join($1,$2) as result",
        [project.joinCode, "Dana"],
      ),
    ).rejects.toThrow("membership is locked");
  });
  it("rejects stale updates instead of silently overwriting a teammate", async () => {
    const oldRevision = project.revision;
    await command(alice, "add_resource", {
      title: "Notes",
      url: "https://example.com/notes",
    });
    await expect(
      command(
        bob,
        "add_resource",
        { title: "Slides", url: "https://example.com/slides" },
        oldRevision,
      ),
    ).rejects.toThrow("Refresh and try again");
  });
  it("keeps the active agreement while an amendment waits for all approvals", async () => {
    await activate();
    await command(alice, "save_agreement", {
      tasks: [
        { ...tasks[0], weight: 50 },
        { ...tasks[1], weight: 50 },
      ],
      reason: "Slides need more effort.",
    });
    expect(project.data.active?.tasks[0].weight).toBe(60);
    await command(alice, "approve_agreement");
    expect(project.data.active?.tasks[0].weight).toBe(60);
    await command(bob, "approve_agreement");
    expect(project.data.active?.tasks[0].weight).toBe(50);
    expect(project.history.some((e) => e.snapshot !== null)).toBe(true);
  });
  it("preserves task entries and allows only the author to withdraw an amendment", async () => {
    await activate();
    await expect(
      command(alice, "save_agreement", {
        tasks: [tasks[0]],
        reason: "Remove slides",
      }),
    ).rejects.toThrow("Archive them");
    await command(alice, "save_agreement", { tasks, reason: "Discuss" });
    await expect(command(bob, "withdraw_proposal")).rejects.toThrow(
      "Only the proposal author",
    );
    await command(alice, "withdraw_proposal");
    expect(project.data.proposal).toBeNull();
  });
  it("prevents teammates from altering someone else’s work and requires submission evidence", async () => {
    await activate();
    await expect(
      command(bob, "update_work", { taskId: task1, status: "doing" }),
    ).rejects.toThrow("Only the task owner");
    await expect(
      command(alice, "update_work", { taskId: task1, status: "submitted" }),
    ).rejects.toThrow("Add evidence");
    await submitWork();
    expect(contributionReport(project).totals[alice]).toBe(0);
    expect(contributionReport(project).unreviewed).toBe(100);
  });
  it("records extra work without awarding automatic credit", async () => {
    await activate();
    await command(alice, "record_extra", {
      title: "Organised the meeting",
      note: "Coordinated everyone’s availability.",
    });
    expect(project.data.extras).toHaveLength(1);
    expect(project.data.active?.tasks).toHaveLength(2);
  });
  it("rejects unsafe link schemes", async () => {
    await expect(
      command(alice, "add_resource", {
        title: "Bad",
        url: "javascript:alert(1)",
      }),
    ).rejects.toThrow("http(s)");
  });
  it("opens the survey only after the deadline", async () => {
    await activate();
    await db.query(
      "update public.workspaces set due_date='2099-01-01' where id=$1",
      [project.id],
    );
    await expect(command(alice, "start_review")).rejects.toThrow(
      "after the project deadline",
    );
  });
  it("keeps submitted surveys private until all members have submitted", async () => {
    await activate();
    await submitWork();
    await command(alice, "start_review");
    await command(alice, "submit_review", surveyDefaults(project));
    expect(project.myReview).not.toBeNull();
    expect(project.reviews).toBeNull();
    const bobView = await get(bob);
    expect(bobView.myReview).toBeNull();
    expect(bobView.reviews).toBeNull();
    await expect(
      command(alice, "submit_review", surveyDefaults(project)),
    ).rejects.toThrow("already been submitted");
    await command(bob, "submit_review", surveyDefaults(project));
    expect(Object.keys(project.reviews ?? {})).toHaveLength(2);
    await expect(
      command(alice, "update_work", { taskId: task1, status: "todo" }),
    ).rejects.toThrow("while the project is active");
  });
  it("flags disagreeing survey responses for discussion", async () => {
    await reviews(true);
    expect(finalDefaults(project)[task1].status).toBe("disputed");
  });
  it("requires valid shares and submitted evidence before awarding final credit", async () => {
    await reviews();
    const allocations = finalDefaults(project);
    await expect(
      command(alice, "save_final", {
        allocations: {
          ...allocations,
          [task2]: { status: "credited", shares: { [bob]: 100 } },
        },
      }),
    ).rejects.toThrow("Only submitted work");
    await expect(
      command(alice, "save_final", {
        allocations: {
          ...allocations,
          [task1]: { status: "credited", shares: { [alice]: 99 } },
        },
      }),
    ).rejects.toThrow("total 100%");
  });
  it("keeps the 100-point baseline and finalizes only after whole-team approval", async () => {
    await reviews();
    const allocations = {
      ...finalDefaults(project),
      [task1]: {
        status: "credited" as const,
        shares: { [alice]: 75, [bob]: 25 },
      },
    };
    await command(alice, "save_final", {
      allocations,
      note: "Alice researched, Bob edited.",
    });
    await command(alice, "approve_final");
    expect(project.phase).toBe("review");
    await command(bob, "approve_final");
    const report = contributionReport(project);
    expect(project.phase).toBe("closed");
    expect(report.totals).toEqual({ [alice]: 45, [bob]: 15 });
    expect(report.unfinished).toBe(40);
    await expect(
      command(alice, "add_resource", {
        title: "Late",
        url: "https://example.com",
      }),
    ).rejects.toThrow("read-only");
  });
  it("resets final approvals when the allocation changes", async () => {
    await reviews();
    const allocations = finalDefaults(project);
    await command(alice, "save_final", { allocations });
    await command(alice, "approve_final");
    await command(bob, "save_final", {
      allocations,
      note: "Clarified the resolution.",
    });
    expect(project.data.final?.approvals).toEqual([]);
    expect(project.data.final?.version).toBe(2);
  });
});
