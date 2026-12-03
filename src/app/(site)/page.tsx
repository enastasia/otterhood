import Link from "next/link";
import { CategoryTiles } from "@/components/events/CategoryTiles";
import { EventCard } from "@/components/events/EventCard";
import { EmptyState } from "@/components/states/EmptyState";
import { listCategoriesWithCounts } from "@/server/categories/service";
import { listCatalog } from "@/server/events/service";

export const dynamic = "force-dynamic";

const STEPS = [
  {
    title: "Обери подію",
    text: "Фільтруй за категорією, датою, містом і ціною.",
  },
  {
    title: "Запишись",
    text: "Місця закінчились? Станеш у чергу, і ми повідомимо, щойно місце звільниться.",
  },
  {
    title: "Приходь і знайомся",
    text: "Організатор бачить список учасників і відмічає, хто прийшов.",
  },
];

export default async function HomePage() {
  const [categories, events] = await Promise.all([
    listCategoriesWithCounts(),
    listCatalog({}, new Date(), 3),
  ]);

  return (
    <main>
      <section className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-12 px-8 pt-[72px] pb-14">
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
          <span className="bg-pearl self-start rounded-full px-3.5 py-1.5 text-sm font-semibold">
            Невеликі зустрічі поруч з тобою
          </span>
          <h1 className="text-[52px] leading-[1.08] font-bold tracking-[-0.02em]">
            Знаходь своїх людей і проводь час разом
          </h1>
          <p className="text-ink-muted max-w-[560px] text-[19px]">
            Настолки, пробіжки, книжкові клуби, майстер-класи. Записуйся на
            подію за хвилину або збери власну компанію.
          </p>
          <form
            action="/events"
            className="bg-surface border-line flex max-w-[680px] flex-wrap gap-2 rounded-[20px] border p-2"
          >
            <label className="flex flex-[2_1_220px] flex-col px-3.5 py-1.5">
              <span className="text-ink-muted text-xs font-bold">
                Що шукаєш
              </span>
              <input
                name="q"
                type="text"
                placeholder="Настолки, йога, англійська…"
                className="text-ink bg-transparent py-0.5 outline-0"
              />
            </label>
            <label className="border-line flex flex-[1_1_140px] flex-col border-l px-3.5 py-1.5">
              <span className="text-ink-muted text-xs font-bold">Місто</span>
              <input
                name="city"
                type="text"
                defaultValue="Київ"
                className="text-ink bg-transparent py-0.5 outline-0"
              />
            </label>
            <button
              type="submit"
              className="bg-primary text-on-primary flex min-h-[52px] cursor-pointer items-center gap-2 rounded-[14px] px-6 font-bold hover:opacity-90"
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
              >
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </svg>
              Знайти
            </button>
          </form>
        </div>
        <div
          aria-hidden="true"
          className="bg-pearl flex aspect-square max-w-[460px] flex-[1_1_360px] items-center justify-center rounded-[40px] font-semibold"
        >
          Маскот-видра
        </div>
      </section>

      <section className="mx-auto max-w-[1240px] px-8 pt-6 pb-14">
        <h2 className="mb-6 text-[26px] font-bold">Категорії</h2>
        <CategoryTiles categories={categories} />
      </section>

      <section className="mx-auto max-w-[1240px] px-8 pt-6 pb-16">
        <div className="mb-6 flex flex-wrap items-baseline justify-between gap-4">
          <h2 className="text-[26px] font-bold">Найближчі події</h2>
          <Link href="/events" className="font-bold underline">
            Усі події →
          </Link>
        </div>
        {events.length ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-6">
            {events.map((e) => (
              <EventCard key={e.id} event={e} />
            ))}
          </div>
        ) : (
          <EmptyState
            title="Поки що подій немає"
            text="Стань першим — створи подію, і видри підтягнуться."
            action={
              <Link
                href="/events/new"
                className="bg-primary text-on-primary rounded-full px-6 py-3 font-bold"
              >
                Створити подію
              </Link>
            }
          />
        )}
      </section>

      <section id="how" className="bg-primary text-on-primary scroll-mt-4">
        <div className="mx-auto max-w-[1240px] px-8 py-16">
          <h2 className="mb-8 text-[26px] font-bold">Як це працює</h2>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-6">
            {STEPS.map((s, i) => (
              <div key={s.title} className="flex flex-col gap-3">
                <span className="bg-pearl text-ink font-heading flex size-12 items-center justify-center rounded-full font-bold">
                  {i + 1}
                </span>
                <h3 className="text-xl">{s.title}</h3>
                <p className="opacity-85">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-[1240px] px-8 py-16">
        <div className="bg-cat-sand flex flex-wrap items-center justify-between gap-8 rounded-[32px] p-12">
          <div className="flex flex-[1_1_480px] flex-col gap-3">
            <h2 className="text-[26px] font-bold">
              Організовуєш регулярні зустрічі?
            </h2>
            <p className="max-w-[560px] text-[17px]">
              Створи спільноту, запускай серії подій і приймай оплату прямо на
              платформі.
            </p>
          </div>
          <Link
            href="/communities/new"
            className="bg-primary text-on-primary rounded-full px-7 py-4 font-bold hover:opacity-90"
          >
            Створити спільноту
          </Link>
        </div>
      </section>
    </main>
  );
}
