"use client";

import { useState } from "react";
import { Dialog, dialogBtn } from "@/components/ui/dialog";

export const COMPLAINT_REASONS = [
  "Шахрайство або оплата поза сайтом",
  "Образлива поведінка",
  "Подія не відбулася",
  "Інше",
] as const;

export function ComplaintDialog({
  title = "Поскаржитись на подію",
  kicker = "Сторінка події",
  onSubmit,
}: {
  title?: string;
  kicker?: string;
  onSubmit?: (reason: string, details: string) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>(COMPLAINT_REASONS[0]);
  const [details, setDetails] = useState("");
  const [pending, setPending] = useState(false);

  const submit = async () => {
    if (!onSubmit) return;
    setPending(true);
    const ok = await onSubmit(reason, details.trim());
    setPending(false);
    if (ok) {
      setOpen(false);
      setDetails("");
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-ink-muted cursor-pointer text-sm underline"
      >
        Поскаржитись
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} label={title}>
        <span className="text-ink-muted text-[13px] font-bold">{kicker}</span>
        <h2 className="text-2xl font-semibold">{title}</h2>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 font-semibold">Що сталося?</legend>
          {COMPLAINT_REASONS.map((r) => (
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
            disabled={!onSubmit || pending}
            onClick={submit}
          >
            Надіслати
          </button>
        </div>
      </Dialog>
    </>
  );
}
