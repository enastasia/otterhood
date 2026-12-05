"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { markAllReadAction } from "@/server/notifications/actions";

export function MarkAllRead({ disabled }: { disabled: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={disabled || pending}
      onClick={() =>
        startTransition(async () => {
          await markAllReadAction();
          router.refresh();
        })
      }
      className="border-line bg-surface min-h-11 cursor-pointer rounded-xl border-[1.5px] px-4 font-semibold disabled:cursor-default disabled:opacity-50"
    >
      Позначити все прочитаним
    </button>
  );
}
