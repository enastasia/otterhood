import { cn } from "@/lib/utils";
import type { ComponentProps, ReactNode } from "react";

export const inputClass =
  "min-h-12 w-full rounded-xl border border-line bg-surface px-3.5 py-3 text-base font-normal text-ink outline-none placeholder:text-ink-muted/70 focus-visible:border-ink focus-visible:ring-2 focus-visible:ring-ink/15 aria-invalid:border-danger";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(inputClass, className)} {...props} />;
}

export function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("flex flex-col gap-1.5 font-semibold", className)}>
      <span>
        {label}
        {hint ? (
          <span className="text-ink-muted ml-1.5 text-[13px] font-normal">
            {hint}
          </span>
        ) : null}
      </span>
      {children}
      {error ? (
        <span className="text-danger text-sm font-medium">{error}</span>
      ) : null}
    </label>
  );
}

export function FormAlert({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="bg-danger-soft text-danger rounded-[14px] px-4 py-3 text-sm font-semibold"
    >
      {children}
    </div>
  );
}

export function PrimaryButton({
  className,
  ...props
}: ComponentProps<"button">) {
  return (
    <button
      className={cn(
        "bg-primary text-on-primary min-h-12 cursor-pointer rounded-2xl px-6 py-3.5 text-[17px] font-bold transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60",
        className,
      )}
      {...props}
    />
  );
}
