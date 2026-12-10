export type Member = { id: string; name: string };
export type Task = {
  id: string;
  title: string;
  criteria: string;
  ownerId: string;
  weight: number;
  dueDate: string;
  archived: boolean;
};
export type Agreement = {
  version: number;
  tasks: Task[];
  expectations: string;
  approvals: string[];
  reason?: string;
  authorId?: string;
};
export type WorkStatus = "todo" | "doing" | "blocked" | "submitted";
export type Work = {
  status: WorkStatus;
  note: string;
  evidenceUrl: string;
  updatedBy: string;
  updatedAt: string;
};
export type Resource = {
  id: string;
  title: string;
  url: string;
  authorId: string;
};
export type Extra = {
  id: string;
  title: string;
  note: string;
  authorId: string;
  at: string;
};
export type Shares = Record<string, number>;
export type Review = {
  splits: Record<string, Shares>;
  disputedTasks: string[];
  note: string;
};
export type Allocation = {
  status: "credited" | "unfinished" | "disputed";
  shares: Shares;
};
export type Final = {
  version: number;
  allocations: Record<string, Allocation>;
  note: string;
  approvals: string[];
};
export type Project = {
  id: string;
  name: string;
  dueDate: string;
  joinCode: string;
  revision: number;
  phase: "draft" | "active" | "review" | "closed";
  members: Member[];
  reviewCount: number;
  myReview: Review | null;
  reviews: Record<string, Review> | null;
  history: {
    id: number;
    actor: string;
    kind: string;
    detail: string;
    at: string;
    snapshot: unknown;
  }[];
  data: {
    agreement: Agreement;
    active: Agreement | null;
    proposal: Agreement | null;
    work: Record<string, Work>;
    resources: Resource[];
    extras: Extra[];
    final: Final | null;
  };
};
export type ProjectSummary = Pick<Project, "id" | "name" | "dueDate" | "phase">;
export interface Backend {
  list(): Promise<ProjectSummary[]>;
  create(name: string, due: string, memberName: string): Promise<Project>;
  join(code: string, memberName: string): Promise<Project>;
  get(id: string): Promise<Project>;
  command(
    project: Project,
    action: string,
    payload?: unknown,
  ): Promise<Project>;
}
