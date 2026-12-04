"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Dialog({
  open,
  onClose,
  label,
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={cn(
        "bg-surface text-ink m-auto w-[min(520px,calc(100vw-32px))] rounded-[28px] p-0 backdrop:bg-[color-mix(in_srgb,var(--ink)_45%,transparent)]",
        className,
      )}
    >
      {open ? <div className="flex flex-col gap-4 p-8">{children}</div> : null}
    </dialog>
  );
}

export const dialogBtn = {
  secondary:
    "border-line bg-surface text-ink min-h-12 cursor-pointer rounded-xl border-[1.5px] px-[18px] py-3 font-semibold disabled:opacity-60",
  primary:
    "bg-primary text-on-primary min-h-12 cursor-pointer rounded-xl px-[18px] py-3 font-bold disabled:opacity-60",
  danger:
    "bg-danger text-on-primary min-h-12 cursor-pointer rounded-xl px-[18px] py-3 font-bold disabled:opacity-60",
};

export function ConfirmDialog({
  open,
  onClose,
  kicker,
  title,
  children,
  cancelLabel,
  confirmLabel,
  tone = "primary",
  pending,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  kicker?: string;
  title: string;
  children?: ReactNode;
  cancelLabel: string;
  confirmLabel: string;
  tone?: "primary" | "danger";
  pending?: boolean;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} label={title}>
      {kicker ? (
        <span className="text-ink-muted text-[13px] font-bold">{kicker}</span>
      ) : null}
      <h2 className="text-2xl font-semibold">{title}</h2>
      {children}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={dialogBtn.secondary} onClick={onClose}>
          {cancelLabel}
        </button>
        <button
          type="button"
          className={dialogBtn[tone]}
          disabled={pending}
          onClick={onConfirm}
        >
          {confirmLabel}
        </button>
      </div>
    </Dialog>
  );
}
