"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cn } from "@/lib/utils";
import {
  catalogQueryString,
  type CatalogFilters as Filters,
} from "@/server/events/schemas";

type Category = { id: string; slug: string; name: string };

const WHENS: { value: Filters["when"]; label: string }[] = [
  { value: undefined, label: "Будь-коли" },
  { value: "today", label: "Сьогодні" },
  { value: "weekend", label: "Вихідні" },
  { value: "week", label: "Цей тиждень" },
];

const FORMATS: { value: Filters["format"]; label: string }[] = [
  { value: undefined, label: "Будь-який" },
  { value: "OFFLINE", label: "Офлайн" },
  { value: "ONLINE", label: "Онлайн" },
];

const box = "size-[18px] accent-[var(--ink)]";
const legend = "mb-2.5 font-bold";

export function CatalogFilters({
  categories,
  filters,
}: {
  categories: Category[];
  filters: Filters;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [min, setMin] = useState(filters.priceMin?.toString() ?? "");
  const [max, setMax] = useState(filters.priceMax?.toString() ?? "");

  const apply = (next: Filters) => {
    const qs = catalogQueryString(next);
    startTransition(() => {
      router.push(qs ? `/events?${qs}` : "/events", { scroll: false });
    });
  };

  const selected = new Set(filters.categoryIds ?? []);
  const isOn = (c: Category) => selected.has(c.slug) || selected.has(c.id);
  const toggleCat = (c: Category) => {
    const rest = (filters.categoryIds ?? []).filter(
      (v) => v !== c.slug && v !== c.id,
    );
    apply({
      ...filters,
      categoryIds: isOn(c) ? rest : [...rest, c.slug],
    });
  };

  const applyPrice = () => {
    const toNum = (s: string) => {
      const n = Number(s);
      return s.trim() !== "" && Number.isFinite(n) && n >= 0 ? n : undefined;
    };
    const priceMin = toNum(min);
    const priceMax = toNum(max);
    if (priceMin === filters.priceMin && priceMax === filters.priceMax) return;
    apply({ ...filters, priceMin, priceMax });
  };

  return (
    <aside
      aria-busy={pending}
      className={cn(
        "bg-surface border-line flex max-w-[300px] flex-[1_1_260px] flex-col gap-6 rounded-3xl border p-6 transition-opacity",
        pending && "opacity-70",
      )}
    >
      <fieldset className="flex flex-col gap-2.5">
        <legend className={legend}>Категорія</legend>
        {categories.map((c) => (
          <label key={c.id} className="flex min-h-8 items-center gap-2.5">
            <input
              type="checkbox"
              className={box}
              checked={isOn(c)}
              onChange={() => toggleCat(c)}
            />
            {c.name}
          </label>
        ))}
      </fieldset>

      <fieldset className="flex flex-col gap-2.5">
        <legend className={legend}>Коли</legend>
        <div className="flex flex-wrap gap-2">
          {WHENS.map((w) => {
            const on = filters.when === w.value;
            return (
              <button
                key={w.label}
                type="button"
                aria-pressed={on}
                onClick={() => apply({ ...filters, when: w.value })}
                className={cn(
                  "text-ink min-h-10 cursor-pointer rounded-full border px-3.5 py-2 text-sm font-semibold",
                  on ? "bg-status border-ink" : "bg-surface border-line",
                )}
              >
                {w.label}
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2.5">
        <legend className={legend}>Формат</legend>
        {FORMATS.map((f) => (
          <label key={f.label} className="flex items-center gap-2.5">
            <input
              type="radio"
              name="format"
              className={box}
              checked={filters.format === f.value}
              onChange={() => apply({ ...filters, format: f.value })}
            />
            {f.label}
          </label>
        ))}
      </fieldset>

      <fieldset className="flex flex-col gap-2.5">
        <legend className={legend}>Ціна, грн</legend>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            applyPrice();
          }}
        >
          {[
            { label: "від", value: min, set: setMin, ph: "0" },
            { label: "до", value: max, set: setMax, ph: "1000" },
          ].map((p) => (
            <label
              key={p.label}
              className="text-ink-muted flex flex-1 flex-col text-[13px]"
            >
              {p.label}
              <input
                type="number"
                min={0}
                inputMode="numeric"
                placeholder={p.ph}
                value={p.value}
                disabled={filters.freeOnly}
                onChange={(e) => p.set(e.target.value)}
                onBlur={applyPrice}
                className="border-line text-ink min-h-10 w-full rounded-[10px] border px-2.5 py-2 text-base disabled:opacity-50"
              />
            </label>
          ))}
          <button type="submit" hidden />
        </form>
        <label className="mt-1 flex items-center gap-2.5">
          <input
            type="checkbox"
            className={box}
            checked={!!filters.freeOnly}
            onChange={() =>
              apply({ ...filters, freeOnly: !filters.freeOnly || undefined })
            }
          />
          Тільки безкоштовні
        </label>
      </fieldset>

      <label className="bg-status flex items-center gap-2.5 rounded-[14px] px-3.5 py-3 font-semibold">
        <input
          type="checkbox"
          className={box}
          checked={!!filters.hasSeats}
          onChange={() =>
            apply({ ...filters, hasSeats: !filters.hasSeats || undefined })
          }
        />
        Є вільні місця
      </label>

      {catalogQueryString({
        ...filters,
        sort: undefined,
        q: undefined,
        city: undefined,
      }) ? (
        <button
          type="button"
          onClick={() =>
            apply({ sort: filters.sort, q: filters.q, city: filters.city })
          }
          className="text-ink-muted cursor-pointer self-start text-sm font-semibold underline"
        >
          Скинути фільтри
        </button>
      ) : null}
    </aside>
  );
}

export function SortSelect({ filters }: { filters: Filters }) {
  const router = useRouter();
  return (
    <label className="flex items-center gap-2.5 font-semibold">
      Сортування
      <select
        value={filters.sort ?? "soonest"}
        onChange={(e) => {
          const sort =
            e.target.value === "cheapest" ? ("cheapest" as const) : undefined;
          const qs = catalogQueryString({ ...filters, sort });
          router.push(qs ? `/events?${qs}` : "/events", { scroll: false });
        }}
        className="bg-surface border-line text-ink min-h-11 rounded-xl border px-3.5 py-2.5"
      >
        <option value="soonest">Найближчі спершу</option>
        <option value="cheapest">Дешевші спершу</option>
      </select>
    </label>
  );
}
