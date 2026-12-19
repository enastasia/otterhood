"use client";

import { useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/ui/dialog";
import { signOutAndRedirect } from "@/server/users/actions";

export function SignOutButton({ className }: { className: string }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        Вийти
      </button>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Вийти з акаунту?"
        cancelLabel="Залишитися"
        confirmLabel="Вийти"
        pending={pending}
        onConfirm={() => startTransition(() => signOutAndRedirect())}
      >
        <p className="text-ink-muted">
          Щоб повернутися, потрібно буде знову ввести пошту й пароль.
        </p>
      </ConfirmDialog>
    </>
  );
}
