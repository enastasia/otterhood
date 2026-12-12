import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CabinetNav } from "@/components/layout/CabinetNav";
import { EmptyState } from "@/components/states/EmptyState";
import { categoryBg } from "@/lib/category-colors";
import { formatCardDate, formatKyiv } from "@/lib/dates";
import { formatUah } from "@/lib/money";
import { pluralUk } from "@/lib/plural";
import { cn } from "@/lib/utils";
import {
  listMyApplications,
  type MyApplicationRow,
} from "@/server/applications/service";
import { getCurrentUser } from "@/server/auth";
import { listMyOrganizedEvents } from "@/server/events/service";
import { unreadCount } from "@/server/notifications/service";

export const metadata: Metadata = { title: "Мої події — Otterhood" };

const badge = "rounded-full border-[1.5px] px-3 py-1.5 text-[13px] font-bold";
const action =
  "bg-primary text-on-primary rounded-xl px-4 py-2.5 text-sm font-bold";

function describe(a: MyApplicationRow, now: Date) {
  const past = a.event.startsAt <= now;
  if (a.event.status === "CANCELLED" || a.cancelReason === "EVENT_CANCELLED") {
    return {
      label: "Скасовано",
      cls: "bg-danger-soft text-danger border-transparent",
      note: `Організатор скасував подію.${a.event.priceKop > 0 ? " Кошти повернуто." : ""}`,
    };
  }
  switch (a.status) {
    case "ACCEPTED":
      if (past) {
        return {
          label:
            a.present === null
              ? "Подія минула"
              : a.present
                ? "Відвідано"
                : "Пропущено",
          cls:
            a.present === true
              ? "bg-status border-transparent"
              : "bg-bg border-line",
          note:
            a.present === false ? "Організатор відмітив, що вас не було." : "",
        };
      }
      if (a.reconfirmRequired) {
        return {
          label: "Перенесено",
          cls: "bg-warn-soft border-transparent",
          note: "Подію перенесено. Підтвердіть участь.",
          action: "Відповісти",
        };
      }
      return {
        label: "Ви йдете",
        cls: "bg-status border-transparent",
        note: "Адреса — на сторінці події.",
      };
    case "AWAITING_PAYMENT":
      return {
        label: "Очікує оплати",
        cls: "bg-cat-sand border-transparent",
        note: a.holdExpiresAt
          ? `Місце тримається до ${formatKyiv(a.holdExpiresAt, "HH:mm")}.`
          : "",
        action: "Оплатити",
      };
    case "WAITLISTED":
      return {
        label: "Лист очікування",
        cls: "border-ink bg-transparent",
        note: "Повідомимо, щойно звільниться місце.",
      };
    case "PENDING":
      return {
        label: "На розгляді",
        cls: "bg-cat-sand border-transparent",
        note: "Організатор розгляне заявку.",
      };
    case "REJECTED":
      return {
        label: "Не прийнято",
        cls: "bg-danger-soft text-danger border-transparent",
        note: "Організатор не прийняв заявку.",
      };
    default:
      return {
        label: "Скасовано",
        cls: "bg-bg border-line",
        note:
          a.cancelReason === "REMOVED_BY_ORGANIZER"
            ? "Організатор прибрав вас зі списку."
            : "Ви скасували участь.",
      };
  }
}

export default async function MyEventsPage({
  searchParams,
}: PageProps<"/me/events">) {
  const user = await getCurrentUser();
  if (!user || user.status !== "ACTIVE") redirect("/login?next=/me/events");
  const tab = (await searchParams).tab === "org" ? "org" : "going";
  const [apps, orgs, unread] = await Promise.all([
    tab === "going" ? listMyApplications(user) : Promise.resolve([]),
    tab === "org" ? listMyOrganizedEvents(user) : Promise.resolve([]),
    unreadCount(user),
  ]);
  const now = new Date();
  const upcomingApps = apps.filter((a) => a.event.startsAt > now);
  const pastApps = apps.filter((a) => a.event.startsAt <= now).reverse();
  const tabCls = (on: boolean) =>
    cn(
      "min-h-11 rounded-full px-5 py-2.5 font-bold",
      on ? "bg-ink text-on-primary" : "text-ink",
    );

  return (
    <div className="mx-auto flex w-full max-w-[1240px] flex-wrap items-start gap-8 px-8 pt-10 pb-[72px]">
      <CabinetNav active="events" unread={unread} />
      <main className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-[36px] font-bold">Мої події</h1>
          <div
            role="tablist"
            className="bg-surface border-line flex rounded-full border p-1"
          >
            <Link
              role="tab"
              aria-selected={tab === "going"}
              href="/me/events"
              className={tabCls(tab === "going")}
            >
              Я учасник
            </Link>
            <Link
              role="tab"
              aria-selected={tab === "org"}
              href="/me/events?tab=org"
              className={tabCls(tab === "org")}
            >
              Я організовую
            </Link>
          </div>
        </div>

        {tab === "going" ? (
          apps.length === 0 ? (
            <EmptyState
              title="Ви ще нікуди не записані"
              text="Оберіть подію в каталозі — видри вже чекають."
              action={
                <Link href="/events" className={action}>
                  До каталогу
                </Link>
              }
            />
          ) : (
            <div className="flex flex-col gap-3">
              {[...upcomingApps, ...pastApps].map((a) => {
                const d = describe(a, now);
                return (
                  <article
                    key={a.id}
                    className={cn(
                      "bg-surface border-line flex flex-wrap items-center gap-[18px] rounded-[20px] border px-5 py-[18px]",
                      a.event.startsAt <= now && "opacity-75",
                    )}
                  >
                    <div
                      className={cn(
                        "flex size-16 flex-col items-center justify-center rounded-2xl leading-[1.1]",
                        categoryBg(a.event.categorySortOrder),
                      )}
                    >
                      <span className="font-heading text-xl font-bold">
                        {formatKyiv(a.event.startsAt, "dd")}
                      </span>
                      <span className="text-xs font-bold uppercase">
                        {formatKyiv(a.event.startsAt, "MMMM").slice(0, 3)}
                      </span>
                    </div>
                    <div className="min-w-0 flex-[1_1_260px]">
                      <Link
                        href={`/events/${a.event.id}`}
                        className="text-[17px] font-bold hover:underline"
                      >
                        {a.event.title}
                      </Link>
                      <div className="text-ink-muted text-sm">
                        {formatCardDate(a.event.startsAt)} ·{" "}
                        {a.event.format === "ONLINE" ? "онлайн" : a.event.city}{" "}
                        · {formatUah(a.event.priceKop).toLowerCase()}
                      </div>
                      {d.note ? (
                        <div className="mt-1 text-sm">{d.note}</div>
                      ) : null}
                    </div>
                    <span className={cn(badge, d.cls)}>{d.label}</span>
                    {"action" in d && d.action && a.event.startsAt > now ? (
                      <Link href={`/events/${a.event.id}`} className={action}>
                        {d.action}
                      </Link>
                    ) : null}
                  </article>
                );
              })}
            </div>
          )
        ) : (
          <div className="flex flex-col gap-3">
            {orgs.map((o) => (
              <article
                key={o.id}
                className={cn(
                  "bg-surface border-line flex flex-wrap items-center gap-[18px] rounded-[20px] border px-5 py-[18px]",
                  o.startsAt <= now && "opacity-75",
                )}
              >
                <div className="min-w-0 flex-[1_1_260px]">
                  <span className="text-[17px] font-bold">{o.title}</span>
                  <div className="text-ink-muted text-sm">
                    {formatCardDate(o.startsAt)}
                    {o.confirmationMode === "MANUAL"
                      ? " · ручне підтвердження"
                      : ""}
                    {o.seriesId ? " · серія" : ""}
                  </div>
                </div>
                {o.status === "CANCELLED" ? (
                  <span
                    className={cn(
                      badge,
                      "bg-danger-soft text-danger border-transparent",
                    )}
                  >
                    Скасовано
                  </span>
                ) : (
                  <span className="text-sm font-semibold">
                    {o.taken} з {o.capacity}{" "}
                    {pluralUk(o.capacity, ["місця", "місць", "місць"])}
                    {o.waitlisted ? ` · ${o.waitlisted} у черзі` : ""}
                  </span>
                )}
                {o.pending > 0 ? (
                  <span
                    className={cn(badge, "bg-cat-slate border-transparent")}
                  >
                    {o.pending}{" "}
                    {pluralUk(o.pending, [
                      "заявка чекає",
                      "заявки чекають",
                      "заявок чекають",
                    ])}
                  </span>
                ) : null}
                <Link href={`/events/${o.id}/manage`} className={action}>
                  Керувати
                </Link>
              </article>
            ))}
            <Link
              href="/events/new"
              className="border-line rounded-[20px] border-2 border-dashed p-5 text-center font-bold"
            >
              + Створити нову подію
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}
