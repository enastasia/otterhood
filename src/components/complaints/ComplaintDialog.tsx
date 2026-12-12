"use client";

import { useState } from "react";
import { Dialog, dialogBtn } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { createComplaintAction } from "@/server/complaints/actions";

const REASONS = {
  EVENT: [
    "Шахрайство або оплата поза сайтом",
    "Образлива поведінка",
    "Подія не відбулася",
    "Інше",
  ],
  USER: ["Шахрайство або оплата поза сайтом", "Образлива поведінка", "Інше"],
} as const;

export function ComplaintDialog({
  title = "Поскаржитись на подію",
  kicker = "Сторінка події",
  trigger = "Поскаржитись",
  target,
}: {
  title?: string;
  kicker?: string;
  trigger?: string;
  target:
    | { targetType: "EVENT"; eventId: string }
    | { targetType: "USER"; targetUserId: string };
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>(REASONS.EVENT[0]);
  const [details, setDetails] = useState("");
  const [pending, setPending] = useState(false);

  const toast = useToast();

  const submit = async () => {
    setPending(true);
    const text = details.trim();
    const res = await createComplaintAction({
      ...target,
      reason: text ? `${reason}: ${text}` : reason,
    });
    setPending(false);
    if (!res.ok) {
      toast("error", res.error);
      return;
    }
    toast("done", "Скаргу надіслано. Дякуємо, ми перевіримо.");
    setOpen(false);
    setDetails("");
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-ink-muted cursor-pointer text-sm underline"
      >
        {trigger}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} label={title}>
        <span className="text-ink-muted text-[13px] font-bold">{kicker}</span>
        <h2 className="text-2xl font-semibold">{title}</h2>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 font-semibold">Що сталося?</legend>
          {REASONS[target.targetType].map((r) => (
            <label key={r} className="flex items-center gap-2.5">
              <input
                type="radio"
                name="complaint-reason"
                className="size-[18px] accent-[var(--ink)]"
                checked={reason === r}
                onChange={() => setReason(r)}
              />
              {r}
            </label>
          ))}
        </fieldset>
        <textarea
          rows={3}
          aria-label="Подробиці"
          placeholder="Подробиці (необовʼязково)"
          maxLength={1000}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          className="border-line text-ink rounded-xl border px-3.5 py-3"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            className={dialogBtn.secondary}
            onClick={() => setOpen(false)}
          >
            Скасувати
          </button>
          <button
            type="button"
            className={dialogBtn.primary}
            disabled={pending}
            onClick={submit}
          >
            Надіслати
          </button>
        </div>
      </Dialog>
    </>
  );
}
