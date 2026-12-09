import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ApplicationsTable } from "@/components/applications/ApplicationsTable";
import { CancelEventDialog } from "@/components/events/CancelEventDialog";
import { RescheduleDialog } from "@/components/events/RescheduleDialog";
import { ImageUpload } from "@/components/ui/ImageUpload";
import { ErrorState } from "@/components/states/ErrorState";
import { formatCardDate, toKyivInputs } from "@/lib/dates";
import { formatUah } from "@/lib/money";
import { pluralUk } from "@/lib/plural";
import { getCurrentUser } from "@/server/auth";
import { DomainError } from "@/server/errors";
import { getManageView, type ManageView } from "@/server/events/manage";
import { uploadEventCoverAction } from "@/server/storage/actions";

export const metadata: Metadata = { title: "Кабінет події — Otterhood" };

const btn =
  "border-line bg-surface text-ink min-h-12 cursor-pointer rounded-xl border-[1.5px] px-4 py-[11px] font-bold";
const dangerBtn =
  "border-danger-line bg-surface text-danger min-h-12 cursor-pointer rounded-xl border-[1.5px] px-4 py-[11px] font-bold";

function untilStart(view: ManageView): string {
  if (view.isStarted) return "Почалась";
  const ms = view.event.startsAt.getTime() - Date.now();
  const days = Math.floor(ms / 86_400_000);
  if (days >= 1) return `${days} ${pluralUk(days, ["день", "дні", "днів"])}`;
  const hours = Math.max(1, Math.floor(ms / 3_600_000));
  return `${hours} ${pluralUk(hours, ["година", "години", "годин"])}`;
}

export default async function ManagePage({
  params,
}: PageProps<"/events/[id]/manage">) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user || user.status !== "ACTIVE")
    redirect(`/login?next=/events/${id}/manage`);

  let view: ManageView;
  try {
    view = await getManageView(user, id);
  } catch (err) {
    if (err instanceof DomainError && err.code === "NOT_FOUND") notFound();
    if (err instanceof DomainError && err.code === "FORBIDDEN") {
      return (
        <main className="mx-auto w-full max-w-[1240px] px-8 py-16">
          <ErrorState
            title="Немає доступу"
            text="Кабінет події бачить лише її організатор."
            action={
              <Link href={`/events/${id}`} className="font-bold underline">
                До сторінки події
              </Link>
            }
          />
        </main>
      );
    }
    throw err;
  }

  const e = view.event;
  const active = e.status === "ACTIVE";
  const start = toKyivInputs(e.startsAt);
  const stats = [
    ["Учасники", `${view.participants.length} / ${e.capacity}`],
    ["На розгляді", String(view.counts.pending)],
    ["У черзі", String(view.counts.waitlisted)],
    [
      view.isStarted ? "Прийшли" : "До початку",
      view.isStarted ? String(view.counts.present) : untilStart(view),
    ],
  ];

  return (
    <main className="mx-auto flex w-full max-w-[1240px] flex-col gap-6 px-8 pt-10 pb-[72px]">
      <Link href="/me/events" className="text-ink-muted text-sm">
        ← Мої події
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            {active ? (
              <span className="bg-status rounded-full px-3 py-1 text-[13px] font-bold">
                Активна
              </span>
            ) : (
              <span className="bg-danger-soft text-danger rounded-full px-3 py-1 text-[13px] font-bold">
                Скасована
              </span>
            )}
            <span className="border-ink bg-surface rounded-full border-[1.5px] px-3 py-1 text-[13px] font-bold">
              {e.confirmationMode === "MANUAL"
                ? "Ручне підтвердження"
                : "Автоматичне підтвердження"}
            </span>
            {e.hidden ? (
              <span className="bg-danger-soft text-danger rounded-full px-3 py-1 text-[13px] font-bold">
                Приховано модератором
              </span>
            ) : null}
          </div>
          <h1 className="text-[34px] leading-[1.2] font-bold">
            <Link href={`/events/${e.id}`} className="hover:underline">
              {e.title}
            </Link>
          </h1>
          <span className="text-ink-muted">
            {formatCardDate(e.startsAt)} · {formatUah(e.priceKop).toLowerCase()}
          </span>
          {!active && e.cancelReason ? (
            <span className="text-danger text-sm">
              Причина скасування: {e.cancelReason}
            </span>
          ) : null}
        </div>
        {active ? (
          <div className="flex flex-wrap gap-2">
            {!view.isStarted ? (
              <Link href={`/events/${e.id}/edit`} className={btn}>
                Редагувати
              </Link>
            ) : null}
            <ImageUpload
              action={uploadEventCoverAction}
              fields={{ eventId: e.id }}
              label="Обкладинка"
              done="Обкладинку оновлено"
              className={btn}
            />
            <RescheduleDialog
              eventId={e.id}
              canReschedule={view.canReschedule}
              initialDate={start.date}
              initialTime={start.time}
              triggerClass={btn}
            />
            {!view.isStarted ? (
              <CancelEventDialog
                eventId={e.id}
                seriesId={e.seriesId}
                triggerClass={dangerBtn}
              />
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
        {stats.map(([label, value]) => (
          <div
            key={label}
            className="bg-surface border-line rounded-[20px] border p-[18px]"
          >
            <div className="text-ink-muted text-sm font-semibold">{label}</div>
            <div className="font-heading text-[26px] font-bold">{value}</div>
          </div>
        ))}
      </div>

      <ApplicationsTable view={view} />
    </main>
  );
}
