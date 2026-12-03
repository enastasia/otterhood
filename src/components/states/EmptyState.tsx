import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function EmptyState({
  title,
  text,
  action,
  className,
}: {
  title: string;
  text?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "bg-surface border-line flex flex-col items-center gap-4 rounded-3xl border px-8 py-12 text-center",
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="bg-pearl flex size-36 items-center justify-center rounded-[40px] text-sm font-semibold"
      >
        Видра шукає
      </div>
      <h2 className="text-[22px] font-semibold">{title}</h2>
      {text ? <p className="text-ink-muted max-w-[440px]">{text}</p> : null}
      {action}
    </div>
  );
}
