import { describe, expect, it } from "vitest";
import type { Project, TeamPlan } from "./types";
import { orderedTasks, personalWork } from "./coordination";
const plan: TeamPlan = {
  version: 1,
  course: "MKT1705",
  expectations: "",
  approvals: ["me", "sam"],
  deliverables: [
    {
      id: "report",
      title: "Research report",
      criteria: "",
      dueDate: "2026-12-20",
      archived: false,
      tasks: [
        {
          id: "finished",
          title: "Review findings",
          ownerId: "me",
          dueDate: "2026-12-12",
          archived: false,
        },
        {
          id: "sam-task",
          title: "Draft report",
          ownerId: "sam",
          dueDate: "2026-12-13",
          archived: false,
        },
        {
          id: "later",
          title: "Check citations",
          ownerId: "me",
          dueDate: "2026-12-16",
          archived: false,
        },
        {
          id: "earlier",
          title: "Check sources",
          ownerId: "me",
          dueDate: "2026-12-17",
          archived: false,
        },
        {
          id: "archived-task",
          title: "Old task",
          ownerId: "me",
          dueDate: "2026-12-10",
          archived: true,
        },
      ],
    },
    {
      id: "slides",
      title: "Slide deck",
      criteria: "",
      dueDate: "2026-12-21",
      archived: false,
      tasks: [
        {
          id: "design",
          title: "Design slides",
          ownerId: "sam",
          dueDate: "2026-12-20",
          archived: false,
        },
      ],
    },
    {
      id: "archived-deliverable",
      title: "Old deliverable",
      criteria: "",
      dueDate: "2026-12-15",
      archived: true,
      tasks: [
        {
          id: "old",
          title: "Old work",
          ownerId: "me",
          dueDate: "2026-12-14",
          archived: false,
        },
      ],
    },
  ],
};
const project = {
  data: {
    plan,
    checks: {
      finished: { done: true, by: "me", at: "" },
      "sam-task": { done: true, by: "sam", at: "" },
    },
    targetDates: { earlier: "2026-12-14" },
    completions: { report: { done: true, by: "sam", at: "" } },
  },
} as unknown as Project;
describe("personal task view", () => {
  it("shows only the current member’s live tasks and retains empty deliverables for adding work", () => {
    const mine = personalWork(project, "me");
    expect(mine.deliverables.map((d) => d.id)).toEqual(["report", "slides"]);
    expect(mine.deliverables[0].tasks.map((t) => t.id)).toEqual([
      "earlier",
      "later",
      "finished",
    ]);
    expect(mine.deliverables[1].tasks).toEqual([]);
    expect(mine.taskCount).toBe(3);
    expect(mine.doneTaskCount).toBe(1);
    expect(mine.doneDeliverableCount).toBe(1);
  });
  it("switches the personal list and counts with the signed-in teammate", () => {
    const sams = personalWork(project, "sam");
    expect(sams.deliverables.flatMap((d) => d.tasks.map((t) => t.id))).toEqual([
      "sam-task",
      "design",
    ]);
    expect(sams.taskCount).toBe(2);
    expect(sams.doneTaskCount).toBe(1);
  });
  it("sorts shared and personal lists without modifying the saved plan", () => {
    const initial = plan.deliverables[0].tasks.map((t) => t.id);
    expect(
      orderedTasks(
        plan.deliverables[0].tasks,
        project.data.checks,
        project.data.targetDates,
      ).map((t) => t.id),
    ).toEqual(["earlier", "later", "finished", "sam-task"]);
    expect(plan.deliverables[0].tasks.map((t) => t.id)).toEqual(initial);
  });
});
