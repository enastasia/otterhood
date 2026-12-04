"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Dialog, dialogBtn } from "@/components/ui/dialog";
import { FormAlert, inputClass } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { rescheduleEventAction } from "@/server/events/actions";

export function RescheduleDialog({
  eventId,
  canReschedule,
  initialDate,
  initialTime,
  triggerClass,
}: {
  eventId: string;
  canReschedule: boolean;
  initialDate: string;
  initialTime: string;
  triggerClass: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(initialDate);
  const [time, setTime] = useState(initialTime);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = () =>
    startTransition(async () => {
      setError(null);
      const res = await rescheduleEventAction({ eventId, date, time });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setOpen(false);
      toast("done", "Подію перенесено, учасників повідомлено");
      router.refresh();
    });

  return (
    <>
      <button
        type="button"
        className={triggerClass}
        onClick={() => {
          if (canReschedule) setOpen(true);
          else
            toast("error", "Перенести вже не можна: до початку менше 24 годин");
        }}
      >
        Перенести
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        label="Перенести подію"
      >
        <h2 className="text-2xl font-semibold">Перенести подію</h2>
        <p className="text-ink-muted">
          Перенести можна не пізніше ніж за 24 години до початку. Учасники
          отримають сповіщення й мають підтвердити участь ще раз.
        </p>
        {error ? <FormAlert>{error}</FormAlert> : null}
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1.5 font-semibold">
            Нова дата
            <input
              type="date"
              className={inputClass}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1.5 font-semibold">
            Час
            <input
              type="time"
              className={inputClass}
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
          </label>
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            className={dialogBtn.secondary}
            onClick={() => setOpen(false)}
          >
            Назад
          </button>
          <button
            type="button"
            className={dialogBtn.primary}
            disabled={pending}
            onClick={submit}
          >
            Перенести й повідомити
          </button>
        </div>
      </Dialog>
    </>
  );
}
