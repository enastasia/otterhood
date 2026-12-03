import type { ReactNode } from "react";

export function ErrorState({
  title = "Щось пішло не так",
  text = "Спробуй оновити сторінку за хвилину.",
  action,
}: {
  title?: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <div
      role="alert"
      className="bg-danger-soft border-danger-line flex flex-col items-center gap-3 rounded-3xl border px-8 py-12 text-center"
    >
      <div
        aria-hidden="true"
        className="bg-surface flex size-28 items-center justify-center rounded-[32px] text-sm font-semibold"
      >
        Видра засмутилась
      </div>
      <h2 className="text-danger text-[22px] font-semibold">{title}</h2>
      <p className="text-ink max-w-[440px]">{text}</p>
      {action}
    </div>
  );
}
