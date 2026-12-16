import type { Metadata } from "next";
import { CatalogFilters, SortSelect } from "@/components/events/CatalogFilters";
import { CatalogSearch } from "@/components/events/CatalogSearch";
import { EventCard } from "@/components/events/EventCard";
import { EmptyState } from "@/components/states/EmptyState";
import { pluralUk } from "@/lib/plural";
import { listCategories } from "@/server/categories/service";
import {
  catalogQueryString,
  parseCatalogParams,
  toUrlSearchParams,
} from "@/server/events/schemas";
import { listCatalog } from "@/server/events/service";
import Link from "next/link";

export const metadata: Metadata = { title: "Події — Otterhood" };

export default async function CatalogPage({
  searchParams,
}: PageProps<"/events">) {
  const filters = parseCatalogParams(toUrlSearchParams(await searchParams));
  const [categories, events] = await Promise.all([
    listCategories(),
    listCatalog(filters),
  ]);
  const heading = filters.q ? `Пошук: «${filters.q}»` : "Події";

  return (
    <main className="mx-auto w-full max-w-[1240px] px-8 pt-10 pb-[72px]">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[30px] leading-[1.15] font-bold sm:text-[40px]">
            {heading}
          </h1>
          <p className="text-ink-muted mt-2">
            {filters.city ? `${filters.city} · ` : ""}Знайдено {events.length}{" "}
            {pluralUk(events.length, ["подію", "події", "подій"])}
          </p>
        </div>
        <SortSelect filters={filters} />
      </div>

      <CatalogSearch
        key={`${filters.q ?? ""}|${filters.city ?? ""}`}
        filters={filters}
      />

      <div className="flex flex-wrap items-start gap-8">
        <CatalogFilters
          key={catalogQueryString(filters)}
          categories={categories}
          filters={filters}
        />
        <div className="min-w-0 flex-[999_1_560px]">
          {events.length ? (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-6">
              {events.map((e) => (
                <EventCard key={e.id} event={e} compact />
              ))}
            </div>
          ) : (
            <EmptyState
              title="Нічого не знайшлося"
              text="Спробуй прибрати частину фільтрів або обрати інші дати."
              action={
                <Link
                  href="/events"
                  className="bg-primary text-on-primary rounded-full px-6 py-3 font-bold"
                >
                  Показати всі події
                </Link>
              }
            />
          )}
        </div>
      </div>
    </main>
  );
}
