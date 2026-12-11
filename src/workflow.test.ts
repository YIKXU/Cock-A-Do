import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { applyLocalMigrations } from "./migrations";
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
  await applyLocalMigrations(db);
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
  it("applies local migrations idempotently", async () => {
    await expect(applyLocalMigrations(db)).resolves.toBeUndefined();
  });
});

const deliverableId = "20000000-0000-4000-8000-000000000001";
const coordinationPlan = {
  course: "MKT1705",
  expectations: "Flag blockers early.",
  deliverables: [
    {
      id: deliverableId,
      title: "Report",
      criteria: "Sources checked",
      dueDate: "2020-01-01",
      archived: false,
      tasks: [
        {
          id: task1,
          title: "Research",
          ownerId: alice,
          dueDate: "2020-01-01",
          archived: false,
        },
        {
          id: task2,
          title: "Write up",
          ownerId: bob,
          dueDate: "2020-01-01",
          archived: false,
        },
      ],
    },
  ],
};
async function activePlan() {
  await command(alice, "save_plan", coordinationPlan);
  await command(alice, "approve_plan");
  await command(bob, "approve_plan");
}

describe("device reminders", () => {
  const subscription = {
    endpoint: "https://fcm.googleapis.com/fcm/send/test-device",
    keys: { p256dh: "A".repeat(87), auth: "B".repeat(22) },
  };
  const prefs = {
    beforeDays: 1,
    overdue: true,
    email: false,
    timezone: "Asia/Singapore",
    onboarded: true,
  };
  type PushJob = { id: string; token: string; payload: { dueDate: string } };
  const device = (user: string, action = "save", value = subscription) =>
    query<boolean>(
      user,
      "select public.workspace_push_device($1,$2) as result",
      [action, JSON.stringify(value)],
    );
  const jobs = async () =>
    (
      await db.query<{ jobs: PushJob[] }>(
        "select public.workspace_push_jobs() as jobs",
      )
    ).rows[0].jobs;
  const preferences = (value = prefs) =>
    query(alice, "select public.workspace_preferences($1) as result", [
      JSON.stringify(value),
    ]);
  beforeEach(async () => {
    await db.exec("delete from public.workspace_push_devices");
    await db.query(
      "select public.workspace_configure_delivery($1,true,false)",
      ["C".repeat(87)],
    );
    await activePlan();
    await db.query("update public.workspaces set phase='closed' where id<>$1", [
      project.id,
    ]);
    await preferences();
  });
  it("keeps subscriptions and worker settings private and rejects unsafe endpoints", async () => {
    await device(alice);
    expect(await device(bob, "status")).toBe(false);
    await device(bob, "remove");
    expect(await device(alice, "status")).toBe(true);
    await expect(
      device(alice, "save", {
        ...subscription,
        endpoint: "https://127.0.0.1/internal",
      }),
    ).rejects.toThrow("not supported");
    await expect(
      device(alice, "save", {
        ...subscription,
        endpoint: "https://fcm.googleapis.com.attacker.test/send",
      }),
    ).rejects.toThrow("not supported");
    await expect(
      device(alice, "save", {
        ...subscription,
        keys: { p256dh: "bad", auth: "bad" },
      }),
    ).rejects.toThrow("Invalid notification keys");
    for (const statement of [
      "select * from public.workspace_push_devices",
      "select * from public.workspace_push_outbox",
      "select public.workspace_push_jobs()",
      "select public.workspace_configure_delivery(null,true,true)",
    ]) {
      await expect(
        db.transaction(async (tx) => {
          await tx.exec("set local role authenticated");
          await tx.query(statement);
        }),
      ).rejects.toThrow("permission denied");
    }
    await expect(
      query("", "select public.workspace_notification_config() as result"),
    ).rejects.toThrow("Please sign in");
  });
  it("claims once per device, retries with a new token, and ignores stale acknowledgements", async () => {
    await device(alice);
    const [first] = await jobs();
    expect(first).toBeDefined();
    expect(await jobs()).toHaveLength(0);
    await db.exec(
      "update public.workspace_push_outbox set attempted_at=now()-interval '16 minutes'",
    );
    const [retry] = await jobs();
    expect(retry.id).toBe(first.id);
    expect(retry.token).not.toBe(first.token);
    await db.query("select public.workspace_push_result($1,$2,true)", [
      first.id,
      first.token,
    ]);
    expect(await device(alice, "status")).toBe(true);
    await db.query("select public.workspace_push_result($1,$2,false)", [
      retry.id,
      retry.token,
    ]);
    expect(await jobs()).toHaveLength(0);
  });
  it("honours deadline preferences independently from email and suppresses finished work", async () => {
    await device(alice);
    await preferences({ ...prefs, overdue: false });
    expect(await jobs()).toHaveLength(0);
    await preferences({ ...prefs, onboarded: false });
    expect(await jobs()).toHaveLength(0);
    await preferences();
    expect(await jobs()).toHaveLength(1); // email=false does not disable phone reminders.
    await db.exec(
      "update public.workspace_push_outbox set attempted_at=now()-interval '16 minutes'",
    );
    await command(alice, "complete_deliverable", { deliverableId, done: true });
    expect(await jobs()).toHaveLength(0);
    await command(alice, "complete_deliverable", {
      deliverableId,
      done: false,
    });
    await db.query(
      "update public.workspaces set data=jsonb_set(data,'{plan,deliverables,0,archived}','true') where id=$1",
      [project.id],
    );
    expect(await jobs()).toHaveLength(0);
  });
  it("uses the member's local calendar day and stops when delivery is disabled", async () => {
    await device(alice);
    await db.query(
      "update public.workspaces set data=jsonb_set(data,'{plan,deliverables,0,dueDate}',to_jsonb((now() at time zone 'Pacific/Kiritimati')::date::text)) where id=$1",
      [project.id],
    );
    await preferences({
      ...prefs,
      beforeDays: 0,
      overdue: false,
      timezone: "Pacific/Honolulu",
    });
    expect(await jobs()).toHaveLength(0);
    await preferences({
      ...prefs,
      beforeDays: 0,
      overdue: false,
      timezone: "Pacific/Kiritimati",
    });
    await db.exec(
      "select public.workspace_configure_delivery(null,false,null)",
    );
    expect(await jobs()).toHaveLength(0);
    await db.exec("select public.workspace_configure_delivery(null,true,null)");
    expect(await jobs()).toHaveLength(1);
  });
  it("removes expired devices and their pending jobs", async () => {
    await device(alice);
    const [job] = await jobs();
    await db.query("select public.workspace_push_result($1,$2,true)", [
      job.id,
      job.token,
    ]);
    expect(await device(alice, "status")).toBe(false);
    expect(await jobs()).toHaveLength(0);
  });
});
describe("simplified coordination workflow", () => {
  it("saves an unweighted plan and activates only after everyone agrees", async () => {
    await command(alice, "save_plan", coordinationPlan);
    await command(alice, "approve_plan");
    expect(project.phase).toBe("draft");
    await command(bob, "approve_plan");
    expect(project.phase).toBe("active");
    expect(project.data.plan?.deliverables[0].tasks).toHaveLength(2);
  });
  it("resets plan approvals when another teammate joins", async () => {
    await command(alice, "save_plan", coordinationPlan);
    await command(alice, "approve_plan");
    await query(outsider, "select public.workspace_join($1,$2) as result", [
      project.joinCode,
      "Chris",
    ]);
    expect((await get()).data.plan?.approvals).toEqual([]);
  });
  it("protects other members’ tasks while allowing completion and reopening", async () => {
    await activePlan();
    await expect(
      command(bob, "toggle_task", { taskId: task1, done: true }),
    ).rejects.toThrow("Only the task owner");
    await command(alice, "toggle_task", { taskId: task1, done: true });
    expect(project.data.checks?.[task1].done).toBe(true);
    await command(alice, "toggle_task", { taskId: task1, done: false });
    expect(project.data.checks?.[task1].done).toBe(false);
    expect(
      project.history.filter((e) => e.kind === "toggle_task"),
    ).toHaveLength(2);
  });
  it("attributes deliverable completion and comments to the signed-in member", async () => {
    await activePlan();
    await command(bob, "complete_deliverable", { deliverableId, done: true });
    expect(project.data.completions?.[deliverableId].by).toBe(bob);
    await command(alice, "add_comment", {
      deliverableId,
      text: "References are missing.",
      authorId: bob,
    });
    expect(project.data.comments?.[0].authorId).toBe(alice);
    await expect(
      command(outsider, "add_comment", { deliverableId, text: "No access" }),
    ).rejects.toThrow("not a member");
  });
  it("keeps the current plan until all teammates approve a revision", async () => {
    await activePlan();
    await command(alice, "save_plan", {
      ...coordinationPlan,
      course: "Updated",
      reason: "Clarify module",
    });
    expect(project.data.plan?.course).toBe("MKT1705");
    await command(alice, "approve_plan");
    expect(project.data.plan?.course).toBe("MKT1705");
    await command(bob, "approve_plan");
    expect(project.data.plan?.course).toBe("Updated");
    await expect(
      command(alice, "save_plan", {
        ...coordinationPlan,
        deliverables: [],
        reason: "Delete",
      }),
    ).rejects.toThrow("Archive existing");
  });
  it("does not reveal contribution accounts until everyone submits", async () => {
    await activePlan();
    await command(alice, "open_recap");
    await command(alice, "submit_account", { note: "I researched the topic." });
    expect(project.reviews).toBeNull();
    expect((await get(bob)).myReview).toBeNull();
    await expect(
      command(alice, "submit_account", { note: "Again" }),
    ).rejects.toThrow("already been submitted");
    await command(bob, "submit_account", { note: "I wrote the report." });
    expect(project.reviews?.[alice].note).toBe("I researched the topic.");
    await expect(
      command(alice, "toggle_task", { taskId: task1, done: true }),
    ).rejects.toThrow("while the project is active");
  });
  it("saves reminders per identity and rejects invalid preference values", async () => {
    const prefs = {
      beforeDays: 2,
      overdue: true,
      email: true,
      timezone: "Asia/Singapore",
      onboarded: true,
    };
    await query(alice, "select public.workspace_preferences($1) as result", [
      JSON.stringify(prefs),
    ]);
    expect(
      await query(bob, "select public.workspace_preferences() as result"),
    ).toMatchObject({ onboarded: false });
    await expect(
      query(alice, "select public.workspace_preferences($1) as result", [
        JSON.stringify({ ...prefs, timezone: "Not/AZone" }),
      ]),
    ).rejects.toThrow("valid reminder");
  });
  it("enforces dates and keeps archived task records", async () => {
    await expect(
      command(alice, "save_plan", {
        ...coordinationPlan,
        deliverables: [
          { ...coordinationPlan.deliverables[0], dueDate: "2099-01-01" },
        ],
      }),
    ).rejects.toThrow("by the project deadline");
    await activePlan();
    await expect(
      command(alice, "save_plan", {
        ...coordinationPlan,
        reason: "Remove",
        deliverables: [{ ...coordinationPlan.deliverables[0], tasks: [] }],
      }),
    ).rejects.toThrow("Archive existing tasks");
  });
  it("isolates and deduplicates email reminders, and suppresses completed work", async () => {
    await activePlan();
    await db.exec(
      "create table if not exists auth.users(id uuid primary key,email text)",
    );
    await db.query(
      "insert into auth.users values($1,$2) on conflict(id) do nothing",
      [alice, "alice@example.com"],
    );
    await query(alice, "select public.workspace_preferences($1) as result", [
      JSON.stringify({
        beforeDays: 1,
        overdue: true,
        email: true,
        timezone: "Asia/Singapore",
        onboarded: true,
      }),
    ]);
    await expect(
      db.transaction(async (tx) => {
        await tx.exec("set local role authenticated");
        await tx.query("select public.workspace_email_jobs()");
      }),
    ).rejects.toThrow("permission denied");
    // Only this fixture's project should be selected, independent of earlier fixtures.
    await db.query("update public.workspaces set phase='closed' where id<>$1", [
      project.id,
    ]);
    const first = await db.query<{ jobs: { id: string; token: string }[] }>(
      "select public.workspace_email_jobs() as jobs",
    );
    expect(first.rows[0].jobs).toHaveLength(1);
    expect(
      (
        await db.query<{ jobs: unknown[] }>(
          "select public.workspace_email_jobs() as jobs",
        )
      ).rows[0].jobs,
    ).toHaveLength(0);
    const job = first.rows[0].jobs[0];
    await db.query("select public.workspace_email_sent($1,$2)", [
      job.id,
      job.token,
    ]);
    await command(alice, "complete_deliverable", { deliverableId, done: true });
    expect(
      (
        await db.query<{ jobs: unknown[] }>(
          "select public.workspace_email_jobs() as jobs",
        )
      ).rows[0].jobs,
    ).toHaveLength(0);
  });
});

it("lets owners move personal targets without changing the agreed plan", async () => {
  await activePlan();
  const version = project.data.plan?.version;
  await command(alice, "set_task_target", {
    taskId: task1,
    date: "2019-12-31",
  });
  expect(project.data.targetDates?.[task1]).toBe("2019-12-31");
  expect(project.data.plan?.version).toBe(version);
  expect(project.data.planProposal).toBeNull();
  await expect(
    command(bob, "set_task_target", { taskId: task1, date: "2019-12-30" }),
  ).rejects.toThrow("Only the task owner");
  await expect(
    command(alice, "set_task_target", { taskId: task1, date: "2020-01-02" }),
  ).rejects.toThrow("on or before");
});

it("captures the optional course during creation and includes it on project cards", async () => {
  const created = await query<Project>(
    alice,
    "select public.workspace_create($1,$2,$3,$4) as result",
    ["Course project", "2030-01-01", "Alice", "  MKT1705 Marketing  "],
  );
  expect(created.data.course).toBe("MKT1705 Marketing");
  const items = await query<{ id: string; course: string }[]>(
    alice,
    "select public.workspace_list() as result",
  );
  expect(items.find((p) => p.id === created.id)?.course).toBe(
    "MKT1705 Marketing",
  );
  const blank = await query<Project>(
    alice,
    "select public.workspace_create($1,$2,$3,$4) as result",
    ["No course", "2030-01-01", "Alice", "   "],
  );
  expect(blank.data.course).toBe("");
  await expect(
    query(outsider, "select public.workspace_snapshot($1) as result", [
      created.id,
    ]),
  ).rejects.toThrow("not a member");
});

const quickTaskId = "30000000-0000-4000-8000-000000000001";
const quickTask = {
  id: quickTaskId,
  deliverableId,
  title: "Check the bibliography",
  ownerId: bob,
  dueDate: "2020-01-01",
};
describe("quick tasks inside deliverables", () => {
  it("adds active tasks immediately without resetting the shared agreement", async () => {
    await activePlan();
    const version = project.data.plan!.version,
      approvals = project.data.plan!.approvals;
    await command(alice, "add_task", quickTask);
    expect(project.phase).toBe("active");
    expect(project.data.plan?.version).toBe(version);
    expect(project.data.plan?.approvals).toEqual(approvals);
    expect(project.data.plan?.deliverables[0].tasks.at(-1)).toMatchObject({
      id: quickTaskId,
      ownerId: bob,
    });
    await expect(
      command(alice, "toggle_task", { taskId: quickTaskId, done: true }),
    ).rejects.toThrow("Only the task owner");
    await command(bob, "toggle_task", { taskId: quickTaskId, done: true });
    expect(project.data.checks?.[quickTaskId].done).toBe(true);
  });
  it("preserves quick tasks when an existing shared change is approved", async () => {
    await activePlan();
    await command(alice, "save_plan", {
      ...coordinationPlan,
      course: "Revised",
      reason: "Clarify the course",
    });
    await command(alice, "approve_plan");
    await command(bob, "add_task", quickTask);
    await command(bob, "approve_plan");
    expect(
      project.data.plan?.deliverables[0].tasks.some(
        (t) => t.id === quickTaskId,
      ),
    ).toBe(true);
  });
  it("invalidates draft approvals and makes duplicate retries idempotent", async () => {
    await command(alice, "save_plan", coordinationPlan);
    await command(alice, "approve_plan");
    await command(alice, "add_task", quickTask);
    expect(project.data.plan?.approvals).toEqual([]);
    const revision = project.revision;
    await command(alice, "add_task", quickTask);
    expect(project.revision).toBe(revision);
    expect(
      project.data.plan?.deliverables[0].tasks.filter(
        (t) => t.id === quickTaskId,
      ),
    ).toHaveLength(1);
  });
  it("rejects outsiders, invalid assignees and dates, and completed deliverables", async () => {
    await activePlan();
    await expect(command(outsider, "add_task", quickTask)).rejects.toThrow(
      "not a member",
    );
    await expect(
      command(alice, "add_task", { ...quickTask, ownerId: outsider }),
    ).rejects.toThrow("Choose a teammate");
    await expect(
      command(alice, "add_task", { ...quickTask, dueDate: "2020-01-02" }),
    ).rejects.toThrow("on or before");
    await command(alice, "complete_deliverable", { deliverableId, done: true });
    await expect(command(alice, "add_task", quickTask)).rejects.toThrow(
      "Reopen the deliverable",
    );
    await command(alice, "open_recap");
    await expect(command(alice, "add_task", quickTask)).rejects.toThrow(
      "during recap",
    );
  });
});
