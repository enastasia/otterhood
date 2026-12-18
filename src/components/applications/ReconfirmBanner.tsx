"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { formatCardDate } from "@/lib/dates";
import { reconfirmAction } from "@/server/applications/actions";

export function ReconfirmBanner({
  applicationId,
  previousStartsAt,
  startsAt,
}: {
  applicationId: string;
  previousStartsAt: Date | null;
  startsAt: Date;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [declining, setDeclining] = useState(false);

  const answer = (going: boolean) =>
    startTransition(async () => {
      const res = await reconfirmAction({ applicationId, going });
      if (!res.ok) toast("error", res.error);
      else if (going) toast("success", "Чудово! Чекаємо вас у новий час.");
      else toast("done", "Участь скасовано");
      router.refresh();
    });

  return (
    <section
      aria-label="Подію перенесено"
      className="bg-warn-soft flex flex-wrap items-center justify-between gap-4 rounded-3xl px-6 py-5"
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold">Подію перенесено</h2>
        {previousStartsAt ? (
          <span className="text-ink-muted line-through">
            {formatCardDate(previousStartsAt)}
          </span>
        ) : null}
        <span className="font-bold">{formatCardDate(startsAt)}</span>
        <span className="text-ink-muted text-sm">
          Чи зможете ви прийти в новий час?
        </span>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() => setDeclining(true)}
          className="border-line bg-surface min-h-12 cursor-pointer rounded-xl border-[1.5px] px-[18px] font-semibold disabled:opacity-60"
        >
          Не зможу
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => answer(true)}
          className="bg-primary text-on-primary min-h-12 cursor-pointer rounded-xl px-[18px] font-bold disabled:opacity-60"
        >
          Я йду
        </button>
      </div>
      <ConfirmDialog
        open={declining}
        onClose={() => setDeclining(false)}
        title="Скасувати участь?"
        cancelLabel="Назад"
        confirmLabel="Скасувати участь"
        tone="danger"
        pending={pending}
        onConfirm={() => {
          setDeclining(false);
          answer(false);
        }}
      >
        <p className="text-ink-muted">
          Місце перейде наступному в черзі, а сплачені кошти повернуться.
        </p>
      </ConfirmDialog>
    </section>
  );
}
