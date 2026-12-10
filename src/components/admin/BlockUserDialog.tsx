"use client";

import { ConfirmDialog } from "@/components/ui/dialog";
import { pluralUk } from "@/lib/plural";

export function BlockUserDialog({
  open,
  onClose,
  name,
  futureEvents,
  pending,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  name: string;
  futureEvents: number;
  pending: boolean;
  onConfirm: () => void;
}) {
  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      kicker="Адміністрування"
      title={`Заблокувати користувача «${name}»?`}
      cancelLabel="Назад"
      confirmLabel="Заблокувати"
      tone="danger"
      pending={pending}
      onConfirm={onConfirm}
    >
      <ul className="text-ink-muted flex list-disc flex-col gap-1 pl-5">
        <li>його буде виведено з усіх сесій, і він не зможе увійти;</li>
        <li>
          {futureEvents > 0
            ? `${futureEvents} ${pluralUk(futureEvents, ["його майбутню подію", "його майбутні події", "його майбутніх подій"])} буде скасовано з поверненням коштів;`
            : "майбутніх подій у нього немає;"}
        </li>
        <li>його активні заявки буде скасовано.</li>
      </ul>
    </ConfirmDialog>
  );
}
