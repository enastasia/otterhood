"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ComplaintDialog } from "@/components/complaints/ComplaintDialog";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { formatKyiv } from "@/lib/dates";
import { cn } from "@/lib/utils";
import {
  approveAction,
  rejectAction,
  removeAction,
  restoreAction,
} from "@/server/applications/actions";
import { markAttendanceAction } from "@/server/attendance/actions";
import type { ManageRow, ManageView } from "@/server/events/manage";

type Tab = "pending" | "participants" | "waitlist" | "rejected" | "attendance";

const smallPrimary =
  "bg-primary text-on-primary min-h-11 cursor-pointer rounded-xl px-4 py-2.5 font-bold disabled:opacity-60";
const smallSecondary =
  "border-line bg-surface text-ink min-h-11 cursor-pointer rounded-xl border-[1.5px] px-4 py-2.5 font-semibold disabled:opacity-60";
const ghost =
  "text-ink-muted min-h-11 cursor-pointer px-3 py-2.5 font-semibold hover:text-danger disabled:opacity-60";
const chip = "rounded-full px-2.5 py-0.5 text-xs font-bold";

const CAN_RETURN = "Передумаєте — повернете з вкладки «Відхилені».";
const ASK = {
  reject: {
    title: (name: string) => `Відхилити заявку: ${name}?`,
    text: `Людина отримає сповіщення про відмову. ${CAN_RETURN}`,
    confirm: "Відхилити",
    done: "Заявку відхилено",
    action: rejectAction,
  },
  unqueue: {
    title: (name: string) => `Прибрати ${name} з черги?`,
    text: `Людина отримає сповіщення й втратить місце в черзі. ${CAN_RETURN}`,
    confirm: "Прибрати",
    done: "Прибрано з черги",
    action: rejectAction,
  },
  remove: {
    title: (name: string) => `Видалити ${name} з події?`,
    text: `Учасник отримає сповіщення й повне повернення коштів. Сам записатися знову він не зможе. ${CAN_RETURN}`,
    confirm: "Видалити",
    done: "Учасника видалено",
    action: removeAction,
  },
};

function contacts(r: ManageRow) {
  return [r.phone, r.telegram, r.email].filter(Boolean).join(" · ");
}

export function ApplicationsTable({ view }: { view: ManageView }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [tab, setTab] = useState<Tab>(
    view.counts.pending > 0 ? "pending" : "participants",
  );
  const [asking, setAsking] = useState<{
    kind: keyof typeof ASK;
    row: ManageRow;
  } | null>(null);
  const active = view.event.status === "ACTIVE";

  const run = (
    fn: () => Promise<{ ok: true } | { ok: false; error: string }>,
    done: string,
  ) =>
    startTransition(async () => {
      const res = await fn();
      if (res.ok) toast("done", done);
      else toast("error", res.error);
      router.refresh();
    });

  const tabs: [Tab, string][] = [
    ["pending", `Заявки (${view.counts.pending})`],
    ["participants", `Учасники (${view.participants.length})`],
    ["waitlist", `Черга (${view.counts.waitlisted})`],
    ["rejected", "Відхилені"],
    ["attendance", "Відвідуваність"],
  ];

  const rowsFor: Record<Tab, ManageRow[]> = {
    pending: view.pending,
    participants: view.participants,
    waitlist: view.waitlist,
    rejected: view.rejected,
    attendance: view.isStarted
      ? view.participants.filter((r) => r.status === "ACCEPTED")
      : [],
  };
  const rows = rowsFor[tab];
  const empty =
    tab === "attendance" && !view.isStarted
      ? "Відмітити, хто прийшов, можна після початку події."
      : "Тут поки порожньо.";

  return (
    <div className="bg-surface border-line overflow-hidden rounded-3xl border">
      <div
        role="tablist"
        className="border-line flex flex-wrap gap-1 border-b p-2"
      >
        {tabs.map(([k, l]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={cn(
              "text-ink min-h-11 cursor-pointer rounded-xl px-[18px] py-2.5 font-bold",
              tab === k ? "bg-status" : "bg-transparent",
            )}
          >
            {l}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <p className="text-ink-muted p-8 text-center">{empty}</p>
      ) : (
        <ul>
          {rows.map((r, i) => (
            <li
              key={r.applicationId}
              className="border-line flex flex-wrap items-center gap-4 border-b px-6 py-4 last:border-b-0"
            >
              <span
                aria-hidden="true"
                className="bg-cat-slate flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-bold"
              >
                {r.initials}
              </span>
              <span className="min-w-0 flex-[1_1_200px]">
                <span className="block font-bold">
                  {tab === "waitlist" ? `${i + 1}. ` : ""}
                  {r.name}
                </span>
                <span className="text-ink-muted flex flex-wrap items-center gap-1.5 text-sm">
                  Заявка від {formatKyiv(r.createdAt, "d MMMM, HH:mm")}
                  {r.status === "AWAITING_PAYMENT" ? (
                    <span className={cn(chip, "bg-warn-soft text-ink")}>
                      Очікує оплати
                    </span>
                  ) : null}
                  {r.status === "ACCEPTED" && r.paymentStatus === "PAID" ? (
                    <span className={cn(chip, "bg-status text-ink")}>
                      Оплачено
                    </span>
                  ) : null}
                  {r.reconfirmRequired ? (
                    <span className={cn(chip, "bg-warn-soft text-ink")}>
                      Чекаємо підтвердження
                    </span>
                  ) : null}
                  {r.cancelReason === "REMOVED_BY_ORGANIZER" ? (
                    <span className={cn(chip, "bg-danger-soft text-danger")}>
                      Видалено
                    </span>
                  ) : null}
                </span>
              </span>
              <span className="flex-[1_1_200px] text-sm break-words">
                {contacts(r)}
              </span>
              <ComplaintDialog
                title={`Скарга на користувача: ${r.name}`}
                kicker="Організатор · кабінет події"
                target={{ targetType: "USER", targetUserId: r.userId }}
              />

              {active && tab === "pending" ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    className={smallPrimary}
                    disabled={pending}
                    onClick={() =>
                      run(
                        () => approveAction({ applicationId: r.applicationId }),
                        "Заявку підтверджено",
                      )
                    }
                  >
                    Підтвердити
                  </button>
                  <button
                    type="button"
                    className={smallSecondary}
                    disabled={pending}
                    onClick={() => setAsking({ kind: "reject", row: r })}
                  >
                    Відхилити
                  </button>
                </div>
              ) : null}
              {active && tab === "participants" && !view.isStarted ? (
                <button
                  type="button"
                  className={ghost}
                  disabled={pending}
                  onClick={() => setAsking({ kind: "remove", row: r })}
                >
                  Видалити з події
                </button>
              ) : null}
              {active && tab === "waitlist" ? (
                <button
                  type="button"
                  className={ghost}
                  disabled={pending}
                  onClick={() => setAsking({ kind: "unqueue", row: r })}
                >
                  Прибрати з черги
                </button>
              ) : null}
              {active && tab === "rejected" && !view.isStarted ? (
                <button
                  type="button"
                  className={smallSecondary}
                  disabled={pending}
                  onClick={() =>
                    run(
                      () => restoreAction({ applicationId: r.applicationId }),
                      view.event.confirmationMode === "MANUAL"
                        ? "Заявку повернуто до вкладки «Заявки»"
                        : "Людину повернуто до події",
                    )
                  }
                >
                  Повернути
                </button>
              ) : null}
              {tab === "attendance" ? (
                <div
                  className="flex gap-2"
                  role="group"
                  aria-label={`Відвідування: ${r.name}`}
                >
                  {([true, false] as const).map((present) => (
                    <button
                      key={String(present)}
                      type="button"
                      aria-pressed={r.present === present}
                      disabled={pending}
                      onClick={() =>
                        run(
                          () =>
                            markAttendanceAction({
                              applicationId: r.applicationId,
                              present,
                            }),
                          "Відмітку збережено",
                        )
                      }
                      className={cn(
                        "min-h-11 cursor-pointer rounded-xl border-[1.5px] px-4 py-2.5 font-semibold",
                        r.present === present
                          ? "bg-ink text-on-primary border-ink"
                          : "border-line bg-surface text-ink",
                      )}
                    >
                      {present ? "Прийшов" : "Не прийшов"}
                    </button>
                  ))}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={asking !== null}
        onClose={() => setAsking(null)}
        kicker="Організатор · кабінет події"
        title={asking ? ASK[asking.kind].title(asking.row.name) : ""}
        cancelLabel="Назад"
        confirmLabel={asking ? ASK[asking.kind].confirm : ""}
        tone="danger"
        pending={pending}
        onConfirm={() => {
          if (!asking) return;
          const { kind, row } = asking;
          setAsking(null);
          run(
            () => ASK[kind].action({ applicationId: row.applicationId }),
            ASK[kind].done,
          );
        }}
      >
        <p className="text-ink-muted">{asking ? ASK[asking.kind].text : ""}</p>
      </ConfirmDialog>
    </div>
  );
}
