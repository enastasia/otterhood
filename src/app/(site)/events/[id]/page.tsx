import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ApplyPanel } from "@/components/applications/ApplyPanel";
import { PaymentFlash } from "@/components/applications/PaymentFlash";
import { ReconfirmBanner } from "@/components/applications/ReconfirmBanner";
import { ComplaintDialog } from "@/components/complaints/ComplaintDialog";
import { categoryBg } from "@/lib/category-colors";
import { formatCardDate, formatKyiv } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { getCurrentUser } from "@/server/auth";
import { DomainError } from "@/server/errors";
import { getEventPage, type EventPageView } from "@/server/events/service";

const load = cache(async (id: string): Promise<EventPageView> => {
  const viewer = await getCurrentUser();
  try {
    return await getEventPage(id, viewer);
  } catch (err) {
    if (err instanceof DomainError && err.code === "NOT_FOUND") notFound();
    throw err;
  }
});

export async function generateMetadata({
  params,
}: PageProps<"/events/[id]">): Promise<Metadata> {
  const e = await load((await params).id);
  return { title: `${e.title} — Otterhood` };
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function InfoCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: React.ReactNode;
}) {
  return (
    <div className="bg-surface border-line flex flex-col gap-1 rounded-[20px] border p-[18px]">
      <span className="text-ink-muted text-[13px] font-bold">{label}</span>
      <span className="font-bold">{value}</span>
      {sub ? <span className="break-words">{sub}</span> : null}
    </div>
  );
}

export default async function EventPage({
  params,
  searchParams,
}: PageProps<"/events/[id]">) {
  const { id } = await params;
  const { pay } = await searchParams;
  const [e, viewer] = await Promise.all([load(id), getCurrentUser()]);
  const app = e.myApplication;
  const time = e.endsAt
    ? `${formatKyiv(e.startsAt, "HH:mm")} – ${formatKyiv(e.endsAt, "HH:mm")}`
    : formatKyiv(e.startsAt, "HH:mm");
  const canSeePlace = e.isOrganizer || app?.status === "ACCEPTED";

  return (
    <main className="mx-auto w-full max-w-[1240px] px-8 pt-7 pb-[72px]">
      {pay === "paid" || pay === "failed" ? (
        <PaymentFlash outcome={pay} eventId={e.id} />
      ) : null}
      <nav aria-label="Навігація" className="text-ink-muted mb-5 text-sm">
        <Link href="/events" className="text-ink-muted hover:underline">
          Події
        </Link>{" "}
        /{" "}
        <Link
          href={`/events?cat=${encodeURIComponent(e.category.slug)}`}
          className="text-ink-muted hover:underline"
        >
          {e.category.name}
        </Link>
      </nav>

      <div className="flex flex-wrap items-start gap-10">
        <div className="flex min-w-0 flex-[999_1_600px] flex-col gap-7">
          {e.hidden ? (
            <div className="bg-danger-soft text-danger rounded-2xl px-4 py-3 font-semibold">
              Подію приховано модератором — її бачите лише ви.
            </div>
          ) : null}
          {app?.reconfirmRequired && app.status === "ACCEPTED" ? (
            <ReconfirmBanner
              applicationId={app.id}
              previousStartsAt={e.previousStartsAt}
              startsAt={e.startsAt}
            />
          ) : e.previousStartsAt && e.status === "ACTIVE" ? (
            <div className="bg-warn-soft rounded-2xl px-4 py-3">
              <span className="font-bold">Подію перенесено</span> з{" "}
              <span className="line-through">
                {formatCardDate(e.previousStartsAt)}
              </span>{" "}
              на <span className="font-bold">{formatCardDate(e.startsAt)}</span>
            </div>
          ) : null}

          <div
            aria-hidden={!e.coverUrl}
            role={e.coverUrl ? "img" : undefined}
            aria-label={e.coverUrl ? `Обкладинка: ${e.title}` : undefined}
            className={cn(
              "aspect-[16/7] w-full rounded-[28px] bg-cover bg-center",
              !e.coverUrl && categoryBg(e.category.sortOrder),
            )}
            style={
              e.coverUrl
                ? { backgroundImage: `url(${JSON.stringify(e.coverUrl)})` }
                : undefined
            }
          />

          <div className="flex flex-col gap-3.5">
            <div className="flex flex-wrap gap-2">
              <span
                className={cn(
                  "rounded-full px-3 py-1 text-[13px] font-bold",
                  categoryBg(e.category.sortOrder),
                )}
              >
                {e.category.name}
              </span>
              <span className="bg-status rounded-full px-3 py-1 text-[13px] font-bold">
                {e.format === "ONLINE" ? "Онлайн" : "Офлайн"}
              </span>
              {e.status === "CANCELLED" ? (
                <span className="bg-danger-soft text-danger rounded-full px-3 py-1 text-[13px] font-bold">
                  Скасовано
                </span>
              ) : null}
            </div>
            <h1 className="text-[30px] leading-[1.15] font-bold sm:text-[40px]">
              {e.title}
            </h1>
          </div>

          <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
            <InfoCard
              label="Коли"
              value={capitalize(formatKyiv(e.startsAt, "EE, d MMMM"))}
              sub={time}
            />
            <InfoCard
              label="Де"
              value={e.format === "ONLINE" ? "Онлайн" : (e.city ?? "—")}
              sub={
                canSeePlace
                  ? e.format === "ONLINE"
                    ? e.onlineUrl
                    : e.address || "Адресу уточнить організатор"
                  : e.format === "ONLINE"
                    ? "Посилання побачать учасники"
                    : "Адресу побачать учасники"
              }
            />
            <InfoCard
              label="Підтвердження"
              value={
                e.confirmationMode === "AUTO" ? "Автоматичне" : "Організатором"
              }
              sub={
                e.confirmationMode === "MANUAL"
                  ? "Організатор переглядає заявки"
                  : e.priceKop > 0
                    ? "Місце — одразу після оплати"
                    : "Місце — одразу після запису"
              }
            />
          </div>

          <section className="flex flex-col gap-3">
            <h2 className="text-[22px] font-semibold">Про подію</h2>
            <p className="max-w-[680px] whitespace-pre-line">{e.description}</p>
          </section>

          {e.categoryFields.length ? (
            <section className="flex flex-col gap-3">
              <h2 className="text-[22px] font-semibold">Деталі</h2>
              <dl className="grid max-w-[680px] grid-cols-[200px_minmax(0,1fr)] gap-x-6 gap-y-2.5">
                {e.categoryFields.map((f) => (
                  <div key={f.label} className="contents">
                    <dt className="text-ink-muted font-semibold">{f.label}</dt>
                    <dd>{f.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}

          {e.series && e.series.dates.length > 1 ? (
            <section className="flex flex-col gap-3">
              <h2 className="text-[22px] font-semibold">Усі дати серії</h2>
              <p className="text-ink-muted text-sm">
                Кожне заняття — окрема подія, записуватися потрібно на кожне.
              </p>
              <div className="flex flex-wrap gap-2">
                {e.series.dates.map((d) => (
                  <Link
                    key={d.id}
                    href={`/events/${d.id}`}
                    aria-current={d.id === e.id ? "page" : undefined}
                    className={cn(
                      "rounded-full border px-3.5 py-2 text-sm font-semibold",
                      d.id === e.id
                        ? "bg-status border-ink"
                        : "bg-surface border-line",
                    )}
                  >
                    {formatCardDate(d.startsAt)}
                  </Link>
                ))}
              </div>
            </section>
          ) : null}

          <section className="bg-surface border-line flex items-center gap-4 rounded-3xl border p-5">
            <div
              aria-hidden="true"
              className="bg-cat-slate font-heading flex size-14 shrink-0 items-center justify-center rounded-full font-bold"
            >
              {e.organizer.firstName.charAt(0)}
              {e.organizer.lastName.charAt(0)}
            </div>
            <div className="grow">
              <span className="text-ink-muted text-[13px] font-bold">
                Організатор
              </span>
              <div className="font-bold">
                {e.organizer.firstName} {e.organizer.lastName.charAt(0)}.
              </div>
              {e.community ? (
                <Link
                  href={`/communities/${e.community.id}`}
                  className="text-sm underline"
                >
                  Спільнота «{e.community.name}»
                </Link>
              ) : null}
            </div>
            {viewer && !e.isOrganizer ? (
              <div className="flex flex-col items-end gap-2">
                <ComplaintDialog
                  trigger="Поскаржитись на подію"
                  target={{ targetType: "EVENT", eventId: e.id }}
                />
                <ComplaintDialog
                  trigger="Поскаржитись на організатора"
                  title="Поскаржитись на організатора"
                  target={{
                    targetType: "USER",
                    targetUserId: e.organizer.id,
                  }}
                />
              </div>
            ) : null}
          </section>
        </div>

        <ApplyPanel event={e} isGuest={!viewer} />
      </div>
    </main>
  );
}
