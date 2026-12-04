"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { formatKyiv } from "@/lib/dates";
import { formatUah } from "@/lib/money";
import { pluralUk } from "@/lib/plural";
import { cancelOwnAction, joinAction } from "@/server/applications/actions";
import type { EventPageView } from "@/server/events/service";
import { startCheckoutAction } from "@/server/payments/actions";

const primaryBtn =
  "bg-primary text-on-primary min-h-14 w-full cursor-pointer rounded-2xl text-[17px] font-bold transition-opacity hover:opacity-90 disabled:cursor-wait disabled:opacity-60 flex items-center justify-center";
const secondaryBtn =
  "border-line bg-surface text-ink min-h-12 w-full cursor-pointer rounded-2xl border-[1.5px] font-semibold disabled:opacity-60";
const note = "text-ink-muted text-sm";

type Props = {
  event: Pick<
    EventPageView,
    | "id"
    | "title"
    | "startsAt"
    | "priceKop"
    | "capacity"
    | "freeSeats"
    | "waitlistCount"
    | "confirmationMode"
    | "status"
    | "cancelReason"
    | "isPast"
    | "isOrganizer"
    | "format"
    | "city"
    | "address"
    | "onlineUrl"
    | "myApplication"
  >;
  isGuest: boolean;
};

export function ApplyPanel({ event, isGuest }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const app = event.myApplication;
  const paid = event.priceKop > 0;
  const taken = event.capacity - event.freeSeats;
  const price = formatUah(event.priceKop);

  const goPay = async (applicationId: string) => {
    const res = await startCheckoutAction({ applicationId });
    if (res.ok) router.push(res.data.url);
    else toast("error", res.error);
  };

  const onJoin = () =>
    startTransition(async () => {
      const res = await joinAction({ eventId: event.id });
      if (!res.ok) {
        toast("error", res.error);
        router.refresh();
        return;
      }
      const { status, applicationId } = res.data;
      if (status === "AWAITING_PAYMENT") {
        await goPay(applicationId);
        return;
      }
      if (status === "ACCEPTED") toast("success", "Готово! Ви йдете.");
      if (status === "PENDING") toast("done", "Заявку надіслано організатору");
      if (status === "WAITLISTED") {
        toast("info", "Місця закінчились — ви в листі очікування");
      }
      router.refresh();
    });

  const onCancel = () =>
    startTransition(async () => {
      if (!app) return;
      const res = await cancelOwnAction({ applicationId: app.id });
      setConfirmCancel(false);
      if (res.ok) toast("done", "Заявку скасовано");
      else toast("error", res.error);
      router.refresh();
    });

  let body: React.ReactNode;
  if (event.isOrganizer) {
    body = (
      <div className="flex flex-col gap-3">
        <StatusBox
          title="Це ваша подія"
          text="Учасники та заявки — у кабінеті."
        />
        <Link href={`/events/${event.id}/manage`} className={primaryBtn}>
          Кабінет події
        </Link>
      </div>
    );
  } else if (event.status === "CANCELLED") {
    body = (
      <StatusBox
        tone="danger"
        title="Подію скасовано"
        text={
          event.cancelReason
            ? `Причина: ${event.cancelReason}. Оплачені кошти повернуто.`
            : "Оплачені кошти повернуто."
        }
      />
    );
  } else if (event.isPast) {
    body = <StatusBox title="Подія вже відбулася" />;
  } else if (app?.status === "AWAITING_PAYMENT") {
    body = (
      <div className="flex flex-col gap-3">
        <StatusBox
          tone="sand"
          title="Очікує оплати"
          text={
            app.holdExpiresAt
              ? `Місце заброньоване за вами до ${formatKyiv(app.holdExpiresAt, "HH:mm")}.`
              : "Місце заброньоване за вами."
          }
        />
        <button
          type="button"
          className={primaryBtn}
          disabled={pending}
          onClick={() => startTransition(() => goPay(app.id))}
        >
          Оплатити {price}
        </button>
        <button
          type="button"
          className={secondaryBtn}
          disabled={pending}
          onClick={() => setConfirmCancel(true)}
        >
          Скасувати заявку
        </button>
      </div>
    );
  } else if (app?.status === "ACCEPTED") {
    const where =
      event.format === "ONLINE"
        ? event.onlineUrl
        : [event.city, event.address].filter(Boolean).join(", ");
    body = (
      <div className="flex flex-col gap-3">
        <div className="bg-status flex flex-col gap-1 rounded-2xl px-4 py-3.5">
          <div className="font-bold">Ви йдете!</div>
          <div className="text-sm">
            {paid ? "Оплачено. " : ""}
            {event.format === "ONLINE" ? "Посилання: " : "Адреса: "}
            {event.format === "ONLINE" && event.onlineUrl ? (
              <a
                href={event.onlineUrl}
                className="font-semibold underline"
                target="_blank"
                rel="noreferrer"
              >
                {event.onlineUrl}
              </a>
            ) : (
              <span className="font-semibold">{where}</span>
            )}
          </div>
        </div>
        <button
          type="button"
          className={secondaryBtn}
          disabled={pending}
          onClick={() => setConfirmCancel(true)}
        >
          Не зможу прийти
        </button>
        <p className={note}>
          {paid
            ? "Гроші повернуться повністю, а місце перейде наступному в черзі."
            : "Місце перейде наступному в черзі."}
        </p>
      </div>
    );
  } else if (app?.status === "WAITLISTED") {
    body = (
      <div className="flex flex-col gap-3">
        <div className="border-ink flex flex-col gap-1 rounded-2xl border-[1.5px] px-4 py-3.5">
          <div className="font-bold">Ви в листі очікування</div>
          <div className="text-sm">
            {app.waitlistPosition
              ? `Ваш номер у черзі: ${app.waitlistPosition}. `
              : ""}
            Щойно місце звільниться, ми повідомимо.
          </div>
        </div>
        <button
          type="button"
          className={secondaryBtn}
          disabled={pending}
          onClick={() => setConfirmCancel(true)}
        >
          Вийти з черги
        </button>
      </div>
    );
  } else if (app?.status === "PENDING") {
    body = (
      <div className="flex flex-col gap-3">
        <StatusBox
          title="Організатор розгляне заявку"
          text="Ми повідомимо, щойно буде рішення."
        />
        <button
          type="button"
          className={secondaryBtn}
          disabled={pending}
          onClick={() => setConfirmCancel(true)}
        >
          Відкликати заявку
        </button>
      </div>
    );
  } else if (
    app?.status === "REJECTED" ||
    (app?.status === "CANCELLED" && app.cancelReason !== "USER_LEFT")
  ) {
    body = (
      <StatusBox
        title={
          app.status === "REJECTED"
            ? "Організатор не прийняв заявку"
            : app.cancelReason === "EVENT_CANCELLED"
              ? "Подію скасовано"
              : "Організатор прибрав вас зі списку"
        }
        text="Повторно записатися на цю подію не можна."
      />
    );
  } else {
    const full = event.freeSeats <= 0;
    const label = full
      ? "Стати в чергу"
      : event.confirmationMode === "MANUAL"
        ? "Подати заявку"
        : "Записатися";
    body = (
      <div className="flex flex-col gap-3">
        {isGuest ? (
          <Link
            href={`/login?next=${encodeURIComponent(`/events/${event.id}`)}`}
            className={primaryBtn}
          >
            {label}
          </Link>
        ) : (
          <button
            type="button"
            className={primaryBtn}
            disabled={pending}
            onClick={onJoin}
          >
            {pending ? "Записуємо…" : label}
          </button>
        )}
        <p className={note}>
          {full
            ? `Місць немає. У черзі ${event.waitlistCount} ${pluralUk(event.waitlistCount, ["людина", "людини", "людей"])} — звільнене місце отримає перший.`
            : event.confirmationMode === "MANUAL"
              ? "Організатор переглядає заявки вручну."
              : paid
                ? "Місце тримається 30 хвилин, поки ви оплачуєте."
                : "Місце закріплюється одразу після запису."}
        </p>
      </div>
    );
  }

  return (
    <aside className="bg-surface border-line flex max-w-[400px] flex-[1_1_340px] flex-col gap-5 self-start rounded-[28px] border p-7 lg:sticky lg:top-6">
      <div className="flex items-baseline justify-between">
        <span className="font-heading text-[32px] font-bold">{price}</span>
        {paid ? (
          <span className="text-ink-muted text-sm">за участь</span>
        ) : null}
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex justify-between text-sm font-semibold">
          <span>
            Зайнято {taken} з {event.capacity}{" "}
            {pluralUk(event.capacity, ["місця", "місць", "місць"])}
          </span>
          <span className="text-ink-muted">
            {event.freeSeats > 0
              ? `Залишилось ${event.freeSeats} ${pluralUk(event.freeSeats, ["місце", "місця", "місць"])}`
              : "Місць немає"}
          </span>
        </div>
        <div className="bg-status h-2.5 overflow-hidden rounded-full">
          <div
            className="bg-ink h-full rounded-full"
            style={{
              width: `${Math.min(100, Math.round((taken / Math.max(1, event.capacity)) * 100))}%`,
            }}
          />
        </div>
      </div>
      {body}
      <div className="text-ink-muted flex items-start gap-2 text-sm">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
          className="mt-0.5 shrink-0"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M12 8v4M12 16h.01" />
        </svg>
        Організатор може перенести подію не пізніше ніж за 24 години.
      </div>

      <ConfirmDialog
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        kicker={
          app?.status === "ACCEPTED" ? "Учасник · «Не зможу прийти»" : undefined
        }
        title={
          app?.status === "ACCEPTED"
            ? "Скасувати участь?"
            : app?.status === "WAITLISTED"
              ? "Вийти з черги?"
              : "Скасувати заявку?"
        }
        cancelLabel="Залишитися"
        confirmLabel={
          app?.status === "ACCEPTED" ? "Скасувати участь" : "Скасувати"
        }
        tone="danger"
        pending={pending}
        onConfirm={onCancel}
      >
        <p className="text-ink-muted">
          «{event.title}», {formatKyiv(event.startsAt, "EE, d MMMM")}.{" "}
          {app?.status === "ACCEPTED" && paid
            ? `${price} повернуться повністю, а ваше місце отримає наступна людина з черги.`
            : "Ваше місце отримає наступна людина з черги."}
        </p>
      </ConfirmDialog>
    </aside>
  );
}

function StatusBox({
  title,
  text,
  tone = "status",
}: {
  title: string;
  text?: string;
  tone?: "status" | "sand" | "danger";
}) {
  const bg =
    tone === "sand"
      ? "bg-cat-sand"
      : tone === "danger"
        ? "bg-danger-soft text-danger"
        : "bg-status";
  return (
    <div className={`${bg} flex flex-col gap-1 rounded-2xl px-4 py-3.5`}>
      <div className="font-bold">{title}</div>
      {text ? <div className="text-sm">{text}</div> : null}
    </div>
  );
}
