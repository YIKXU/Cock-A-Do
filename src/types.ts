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
    course?: string;
    plan?: TeamPlan;
    planProposal?: TeamPlan | null;
    checks?: Record<string, Completion>;
    targetDates?: Record<string, string>;
    completions?: Record<string, Completion>;
    comments?: ProjectComment[];
    agreement: Agreement;
    active: Agreement | null;
    proposal: Agreement | null;
    work: Record<string, Work>;
    resources: Resource[];
    extras: Extra[];
    final: Final | null;
  };
};
export type Commitment = {
  id: string;
  title: string;
  ownerId: string;
  dueDate: string;
  archived: boolean;
};
export type Deliverable = {
  id: string;
  title: string;
  criteria: string;
  dueDate: string;
  archived: boolean;
  tasks: Commitment[];
};
export type TeamPlan = {
  version: number;
  course: string;
  expectations: string;
  deliverables: Deliverable[];
  approvals: string[];
  authorId?: string;
  reason?: string;
};
export type Completion = { done: boolean; by: string; at: string };
export type ProjectComment = {
  id: string;
  deliverableId: string;
  text: string;
  authorId: string;
  at: string;
};
export type Preferences = {
  beforeDays: number;
  overdue: boolean;
  email: boolean;
  timezone: string;
  onboarded: boolean;
};
export type Upcoming = { id: string; title: string; dueDate: string };
export type NotificationConfig = {
  publicKey: string;
  pushReady: boolean;
  emailReady: boolean;
};
export type DeviceSubscription = {
  endpoint: string;
  keys?: { p256dh?: string; auth?: string };
};
export type ProjectSummary = Pick<
  Project,
  "id" | "name" | "dueDate" | "phase"
> & { upcoming?: Upcoming[]; course?: string };
export interface Backend {
  notificationConfig(): Promise<NotificationConfig>;
  pushDevice(
    action: "save" | "remove" | "status",
    subscription: DeviceSubscription,
  ): Promise<boolean>;
  preferences(value?: Preferences): Promise<Preferences>;
  list(): Promise<ProjectSummary[]>;
  create(
    name: string,
    due: string,
    memberName: string,
    course?: string,
  ): Promise<Project>;
  join(code: string, memberName: string): Promise<Project>;
  get(id: string): Promise<Project>;
  command(
    project: Project,
    action: string,
    payload?: unknown,
  ): Promise<Project>;
}
