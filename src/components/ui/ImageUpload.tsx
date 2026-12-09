"use client";

import { useRouter } from "next/navigation";
import { useRef, useTransition } from "react";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "@/server/action";

export const IMAGE_ACCEPT = "image/jpeg,image/png";

export function ImageUpload({
  action,
  fields = {},
  label,
  done,
  className,
}: {
  action: (formData: FormData) => Promise<ActionResult<{ url: string }>>;
  fields?: Record<string, string>;
  label: string;
  done: string;
  className?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();

  const upload = (file: File) =>
    startTransition(async () => {
      const fd = new FormData();
      fd.set("file", file);
      for (const [k, v] of Object.entries(fields)) fd.set(k, v);
      const res = await action(fd);
      if (input.current) input.current.value = "";
      if (!res.ok) {
        toast("error", res.error);
        return;
      }
      toast("done", done);
      router.refresh();
    });

  return (
    <>
      <input
        ref={input}
        type="file"
        accept={IMAGE_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) upload(file);
        }}
      />
      <button
        type="button"
        disabled={pending}
        onClick={() => input.current?.click()}
        className={
          className ??
          "border-line bg-surface text-ink min-h-11 cursor-pointer rounded-xl border-[1.5px] px-4 py-2.5 text-sm font-semibold disabled:opacity-60"
        }
      >
        {pending ? "Завантажуємо…" : label}
      </button>
    </>
  );
}
