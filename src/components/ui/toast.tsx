"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";

export type ToastKind = "done" | "success" | "info" | "error";
type Toast = { id: number; kind: ToastKind; text: string };

const STYLE: Record<ToastKind, string> = {
  done: "bg-ink text-on-primary",
  success: "bg-status text-ink",
  info: "bg-cat-slate text-ink",
  error: "bg-danger-soft text-danger",
};

const ToastContext = createContext<(kind: ToastKind, text: string) => void>(
  () => {},
);

export function useToast() {
  return useContext(ToastContext);
}

function Icon({ kind }: { kind: ToastKind }) {
  const common = {
    width: 20,
    height: 20,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2.5,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  if (kind === "error") {
    return (
      <svg {...common}>
        <path d="M18 6L6 18M6 6l12 12" />
      </svg>
    );
  }
  if (kind === "info") {
    return (
      <svg {...common} strokeWidth={2}>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 8v4M12 16h.01" />
      </svg>
    );
  }
  return (
    <svg {...common} className={kind === "done" ? "text-pearl" : undefined}>
      <path d="M20 6L9 17l-5-5" />
    </svg>
  );
}

let seq = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((kind: ToastKind, text: string) => {
    const id = ++seq;
    setToasts((t) => [...t.slice(-2), { id, kind, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 5000);
  }, []);
  const value = useMemo(() => push, [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex flex-col items-center gap-3 px-4">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.kind === "error" ? "alert" : "status"}
            className={cn(
              "pointer-events-auto flex max-w-[520px] items-center gap-3 rounded-2xl px-[18px] py-3.5 font-semibold shadow-[0_10px_30px_-12px_var(--ink)]",
              STYLE[t.kind],
            )}
          >
            <Icon kind={t.kind} />
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
