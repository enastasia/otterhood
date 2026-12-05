"use client";

import { useState, useTransition } from "react";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { setInterestsAction } from "@/server/users/actions";

export function InterestsEditor({
  categories,
  initial,
}: {
  categories: { id: string; name: string }[];
  initial: string[];
}) {
  const toast = useToast();
  const [selected, setSelected] = useState(new Set(initial));
  const [, startTransition] = useTransition();

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
    startTransition(async () => {
      const res = await setInterestsAction({ categoryIds: [...next] });
      if (!res.ok) toast("error", res.error);
    });
  };

  return (
    <div className="flex flex-wrap gap-2">
      {categories.map((c) => {
        const on = selected.has(c.id);
        return (
          <button
            key={c.id}
            type="button"
            aria-pressed={on}
            onClick={() => toggle(c.id)}
            className={cn(
              "min-h-10 cursor-pointer rounded-full border px-4 py-2 font-semibold",
              on ? "bg-status border-ink" : "bg-surface border-line",
            )}
          >
            {on ? "✓ " : ""}
            {c.name}
          </button>
        );
      })}
    </div>
  );
}
