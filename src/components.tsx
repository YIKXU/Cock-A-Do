import { useEffect, useRef } from "react";
import type { ReactNode, SelectHTMLAttributes } from "react";
import { ChevronDown, X } from "lucide-react";
export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className="select-shell">
      <select {...props} />
      <ChevronDown aria-hidden="true" />
    </span>
  );
}
export function Modal({
  title,
  children,
  onClose,
  locked = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  locked?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        if (locked) e.preventDefault();
        else onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !locked) onClose();
      }}
    >
      <div className="dialog-heading">
        <h2>{title}</h2>
        {!locked && (
          <button
            className="icon-button"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <X />
          </button>
        )}
      </div>
      {children}
    </dialog>
  );
}
export function StatusPill({ done }: { done: boolean }) {
  return (
    <span className={`status-pill ${done ? "done" : "todo"}`}>
      {done ? "Done" : "To do"}
    </span>
  );
}
export function Loading({
  label = "Loading your projects…",
}: {
  label?: string;
}) {
  return (
    <div className="loading" role="status">
      <div className="skeleton" />
      <div className="skeleton short" />
      <span>{label}</span>
    </div>
  );
}
