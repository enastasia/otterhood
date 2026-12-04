"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Dialog, dialogBtn } from "@/components/ui/dialog";
import { FormAlert, inputClass } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { cancelEventAction, cancelSeriesAction } from "@/server/events/actions";

export function CancelEventDialog({
  eventId,
  seriesId,
  triggerClass,
}: {
  eventId: string;
  seriesId: string | null;
  triggerClass: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [wholeSeries, setWholeSeries] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = () =>
    startTransition(async () => {
      setError(null);
      if (reason.trim().length < 3) {
        setError("Вкажіть причину скасування");
        return;
      }
      const res =
        wholeSeries && seriesId
          ? await cancelSeriesAction({ seriesId, eventId, reason })
          : await cancelEventAction({ eventId, reason });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setOpen(false);
      toast("done", wholeSeries ? "Серію скасовано" : "Подію скасовано");
      router.refresh();
    });

  return (
    <>
      <button
        type="button"
        className={triggerClass}
        onClick={() => setOpen(true)}
      >
        Скасувати подію
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        label="Скасувати подію"
      >
        <h2 className="text-2xl font-semibold">Скасувати подію?</h2>
        <p className="text-ink-muted">
          Усі заявки буде скасовано, оплати повернуто повністю, а учасники
          отримають сповіщення. Цю дію не можна відмінити.
        </p>
        {error ? <FormAlert>{error}</FormAlert> : null}
        <label className="flex flex-col gap-1.5 font-semibold">
          Причина для учасників
          <textarea
            rows={3}
            maxLength={500}
            className={inputClass}
            placeholder="Наприклад: ведучий захворів"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        {seriesId ? (
          <label className="flex items-center gap-2.5 font-semibold">
            <input
              type="checkbox"
              className="size-[18px] accent-[var(--ink)]"
              checked={wholeSeries}
              onChange={(e) => setWholeSeries(e.target.checked)}
            />
            Скасувати всі майбутні заняття серії
          </label>
        ) : null}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            className={dialogBtn.secondary}
            onClick={() => setOpen(false)}
          >
            Залишити подію
          </button>
          <button
            type="button"
            className={dialogBtn.danger}
            disabled={pending}
            onClick={submit}
          >
            Скасувати подію
          </button>
        </div>
      </Dialog>
    </>
  );
}
