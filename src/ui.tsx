import type { ReactNode } from "react";
import type { Member } from "./types";
export type Run = (
  action: string,
  payload?: unknown,
  revision?: number,
) => Promise<boolean>;
export function Panel({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="panel">
      <div className="section-heading">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
export function ExternalLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children} ↗
    </a>
  );
}
export function ApprovalList({
  members,
  approvals,
}: {
  members: Member[];
  approvals: string[];
}) {
  return (
    <div className="approval-list" aria-label="Team approvals">
      {members.map((m) => (
        <span key={m.id} className={approvals.includes(m.id) ? "approved" : ""}>
          {approvals.includes(m.id) ? "✓" : "○"} {m.name}
          {approvals.includes(m.id) ? " approved" : " pending"}
        </span>
      ))}
    </div>
  );
}
