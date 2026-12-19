"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ConfirmDialog, dialogBtn } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import {
  blockUserAction,
  dismissComplaintAction,
  hideEventAction,
  unblockUserAction,
} from "@/server/complaints/actions";
import type { ActionResult } from "@/server/action";
import { BlockUserDialog } from "./BlockUserDialog";

export type ComplaintCardData = {
  id: string;
  targetType: "EVENT" | "USER";
  targetLabel: string;
  href: string | null;
  reason: string;
  reporter: string;
  when: string;
  isOpen: boolean;
  resolution: string | null;
  blockTarget: { name: string; futureEvents: number } | null;
  unblockTarget: { id: string; name: string } | null;
  unblockedWhen: string | null;
};

type Pending = "hide" | "block" | "unblock" | "dismiss" | null;

export function ComplaintCard({ c }: { c: ComplaintCardData }) {
  const router = useRouter();
  const toast = useToast();
  const [dialog, setDialog] = useState<Pending>(null);
  const [pending, startTransition] = useTransition();
  const isEvent = c.targetType === "EVENT";
  const { unblockTarget } = c;

  const perform = (fn: () => Promise<ActionResult<null>>, done: string) =>
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) {
        toast("error", res.error);
        return;
      }
      setDialog(null);
      toast("done", done);
      router.refresh();
    });
  const run = (
    fn: (i: { complaintId: string }) => Promise<ActionResult<null>>,
    done: string,
  ) => perform(() => fn({ complaintId: c.id }), done);

  return (
    <article className="bg-surface border-line flex flex-col gap-3 rounded-3xl border p-6">
      <div className="flex flex-wrap items-center gap-3">
        <span
          className={cn(
            "rounded-full px-3 py-1 text-[13px] font-bold",
            isEvent ? "bg-pearl" : "bg-status",
          )}
        >
          {isEvent ? "Подія" : "Користувач"}
        </span>
        {c.href ? (
          <Link href={c.href} className="font-bold underline">
            {c.targetLabel}
          </Link>
        ) : (
          <span className="font-bold">{c.targetLabel}</span>
        )}
        <span className="text-ink-muted ml-auto text-sm">{c.when}</span>
      </div>
      <p className="text-[17px]">«{c.reason}»</p>
      <p className="text-ink-muted text-sm">Скаржник: {c.reporter}</p>
      {c.isOpen ? (
        <div className="flex flex-wrap gap-2">
          {isEvent ? (
            <button
              type="button"
              className={dialogBtn.danger}
              onClick={() => setDialog("hide")}
            >
              Приховати подію
            </button>
          ) : null}
          {c.blockTarget ? (
            <button
              type="button"
              className={isEvent ? dialogBtn.secondary : dialogBtn.danger}
              onClick={() => setDialog("block")}
            >
              {isEvent ? "Заблокувати організатора" : "Заблокувати"}
            </button>
          ) : null}
          <button
            type="button"
            className={dialogBtn.secondary}
            disabled={pending}
            onClick={() => setDialog("dismiss")}
          >
            Відхилити скаргу
          </button>
        </div>
      ) : (
        <p className="bg-bg rounded-xl px-4 py-3 font-semibold">
          {c.unblockedWhen
            ? `Користувача було заблоковано. Розблоковано ${c.unblockedWhen}`
            : c.resolution}
        </p>
      )}
      {!c.isOpen && unblockTarget ? (
        <button
          type="button"
          className={cn(dialogBtn.secondary, "self-start")}
          onClick={() => setDialog("unblock")}
        >
          Розблокувати {unblockTarget.name}
        </button>
      ) : null}

      <ConfirmDialog
        open={dialog === "hide"}
        onClose={() => setDialog(null)}
        kicker="Адміністрування"
        title="Приховати подію?"
        cancelLabel="Назад"
        confirmLabel="Приховати"
        tone="danger"
        pending={pending}
        onConfirm={() =>
          run(hideEventAction, "Подію приховано, учасникам повернуто кошти")
        }
      >
        <p className="text-ink-muted">
          Подію буде скасовано й прибрано з каталогу. Учасники отримають
          сповіщення, сплачені кошти повернуться.
        </p>
      </ConfirmDialog>
      <ConfirmDialog
        open={dialog === "dismiss"}
        onClose={() => setDialog(null)}
        kicker="Адміністрування"
        title="Відхилити скаргу?"
        cancelLabel="Назад"
        confirmLabel="Відхилити"
        tone="danger"
        pending={pending}
        onConfirm={() => run(dismissComplaintAction, "Скаргу відхилено")}
      >
        <p className="text-ink-muted">
          Скаргу буде закрито без наслідків. Відкрити її знову не можна.
        </p>
      </ConfirmDialog>
      {unblockTarget ? (
        <ConfirmDialog
          open={dialog === "unblock"}
          onClose={() => setDialog(null)}
          kicker="Адміністрування"
          title={`Розблокувати користувача «${unblockTarget.name}»?`}
          cancelLabel="Назад"
          confirmLabel="Розблокувати"
          pending={pending}
          onConfirm={() =>
            perform(
              () => unblockUserAction({ userId: unblockTarget.id }),
              "Користувача розблоковано",
            )
          }
        >
          <p className="text-ink-muted">
            Він знову зможе увійти, створювати події та записуватися. Події й
            заявки, скасовані під час блокування, не відновляться.
          </p>
        </ConfirmDialog>
      ) : null}
      {c.blockTarget ? (
        <BlockUserDialog
          open={dialog === "block"}
          onClose={() => setDialog(null)}
          name={c.blockTarget.name}
          futureEvents={c.blockTarget.futureEvents}
          pending={pending}
          onConfirm={() => run(blockUserAction, "Користувача заблоковано")}
        />
      ) : null}
    </article>
  );
}
