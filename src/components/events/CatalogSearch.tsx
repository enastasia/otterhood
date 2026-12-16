"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import {
  catalogQueryString,
  type CatalogFilters,
} from "@/server/events/schemas";

const caption = "text-ink-muted text-xs font-bold";
const field = "text-ink w-full bg-transparent py-0.5 outline-0";

export function CatalogSearch({ filters }: { filters: CatalogFilters }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const read = (name: string) =>
      String(data.get(name) ?? "").trim() || undefined;
    const qs = catalogQueryString({
      ...filters,
      q: read("q"),
      city: read("city"),
    });
    startTransition(() => {
      router.push(qs ? `/events?${qs}` : "/events", { scroll: false });
    });
  };

  return (
    <form
      role="search"
      onSubmit={submit}
      className="bg-surface border-line mb-7 flex flex-wrap gap-2 rounded-[20px] border p-2"
    >
      <label className="flex flex-[2_1_220px] flex-col px-3.5 py-1.5">
        <span className={caption}>Що шукаєш</span>
        <input
          name="q"
          type="search"
          maxLength={100}
          defaultValue={filters.q ?? ""}
          placeholder="Настолки, йога, англійська…"
          className={field}
        />
      </label>
      <label className="border-line flex flex-[1_1_140px] flex-col border-l px-3.5 py-1.5">
        <span className={caption}>Місто</span>
        <input
          name="city"
          type="search"
          maxLength={80}
          defaultValue={filters.city ?? ""}
          placeholder="Усі міста"
          className={field}
        />
      </label>
      <button
        type="submit"
        disabled={pending}
        className="bg-primary text-on-primary min-h-[52px] cursor-pointer rounded-[14px] px-6 font-bold hover:opacity-90 disabled:opacity-60"
      >
        Знайти
      </button>
    </form>
  );
}
