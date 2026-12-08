import type { Metadata } from "next";
import Link from "next/link";
import { CommunityCard } from "@/components/communities/CommunityCard";
import { EmptyState } from "@/components/states/EmptyState";
import { cn } from "@/lib/utils";
import { listCategories } from "@/server/categories/service";
import { listCommunities } from "@/server/communities/service";

export const metadata: Metadata = { title: "Спільноти — Otterhood" };

export default async function CommunitiesPage({
  searchParams,
}: PageProps<"/communities">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 80) : "";
  const cat = typeof sp.cat === "string" ? sp.cat : "";
  const categories = await listCategories();
  const category = categories.find((c) => c.slug === cat || c.id === cat);
  const list = await listCommunities({ categoryId: category?.id, q });
  const chip = (on: boolean) =>
    cn(
      "text-ink flex min-h-11 items-center rounded-full border px-4 py-2 text-sm font-semibold",
      on ? "bg-status border-ink" : "bg-surface border-line",
    );
  const href = (slug?: string) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (slug) p.set("cat", slug);
    const s = p.toString();
    return s ? `/communities?${s}` : "/communities";
  };

  return (
    <main className="mx-auto flex w-full max-w-[1240px] flex-col gap-7 px-8 pt-10 pb-[72px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[30px] font-bold sm:text-[40px]">Спільноти</h1>
          <p className="text-ink-muted mt-2 max-w-[560px]">
            Групи людей, які регулярно збираються разом. Вступай, щоб першим
            бачити їхні нові події.
          </p>
        </div>
        <Link
          href="/communities/new"
          className="bg-primary text-on-primary rounded-full px-[22px] py-3.5 font-bold"
        >
          Створити спільноту
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <form
          action="/communities"
          className="bg-surface border-line flex min-h-[52px] flex-[1_1_320px] items-center gap-2.5 rounded-[14px] border px-4"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
            className="text-ink-muted"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          <input
            type="search"
            name="q"
            defaultValue={q}
            aria-label="Пошук спільнот"
            placeholder="Назва спільноти"
            className="grow bg-transparent outline-0"
          />
          {category ? (
            <input type="hidden" name="cat" value={category.slug} />
          ) : null}
        </form>
        <div className="flex flex-wrap gap-2">
          <Link href={href()} className={chip(!category)}>
            Усі
          </Link>
          {categories.map((c) => (
            <Link
              key={c.id}
              href={href(c.slug)}
              className={chip(category?.id === c.id)}
            >
              {c.name}
            </Link>
          ))}
        </div>
      </div>

      {list.length ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-6">
          {list.map((c) => (
            <CommunityCard key={c.id} c={c} />
          ))}
        </div>
      ) : (
        <EmptyState
          title="Спільнот не знайдено"
          text="Спробуй інший запит або створи власну — видри підтягнуться."
          action={
            <Link
              href="/communities/new"
              className="bg-primary text-on-primary rounded-full px-6 py-3 font-bold"
            >
              Створити спільноту
            </Link>
          }
        />
      )}
    </main>
  );
}
