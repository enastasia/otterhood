"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import {
  joinCommunityAction,
  leaveCommunityAction,
} from "@/server/communities/actions";

export function MembershipButton({
  communityId,
  isMember,
  isOwner,
  isGuest,
}: {
  communityId: string;
  isMember: boolean;
  isOwner: boolean;
  isGuest: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [leaving, setLeaving] = useState(false);
  const primary =
    "bg-primary text-on-primary flex min-h-[52px] cursor-pointer items-center justify-center rounded-2xl px-7 py-3.5 text-[17px] font-bold disabled:opacity-60";

  if (isOwner) {
    return (
      <div className="flex min-w-[220px] flex-col gap-2">
        <div className="bg-surface border-line rounded-2xl border px-4 py-3 text-center font-bold">
          Ви власник спільноти
        </div>
        <Link href={`/events/new?community=${communityId}`} className={primary}>
          Створити подію
        </Link>
      </div>
    );
  }
  if (isGuest) {
    return (
      <Link
        href={`/login?next=${encodeURIComponent(`/communities/${communityId}`)}`}
        className={primary}
      >
        Вступити
      </Link>
    );
  }
  const run = (join: boolean) =>
    startTransition(async () => {
      const res = join
        ? await joinCommunityAction({ communityId })
        : await leaveCommunityAction({ communityId });
      if (!res.ok) toast("error", res.error);
      else
        toast(
          "done",
          join ? "Ви вступили до спільноти" : "Ви вийшли зі спільноти",
        );
      router.refresh();
    });
  return isMember ? (
    <div className="flex min-w-[220px] flex-col gap-2">
      <div className="bg-surface border-line rounded-2xl border px-4 py-3 text-center font-bold">
        Ви в спільноті ✓
      </div>
      <button
        type="button"
        disabled={pending}
        onClick={() => setLeaving(true)}
        className="text-ink-muted min-h-11 cursor-pointer font-semibold"
      >
        Вийти зі спільноти
      </button>
      <ConfirmDialog
        open={leaving}
        onClose={() => setLeaving(false)}
        title="Вийти зі спільноти?"
        cancelLabel="Залишитися"
        confirmLabel="Вийти"
        tone="danger"
        pending={pending}
        onConfirm={() => {
          setLeaving(false);
          run(false);
        }}
      >
        <p className="text-ink-muted">
          Ви зникнете зі списку учасників. Записи на події залишаться.
        </p>
      </ConfirmDialog>
    </div>
  ) : (
    <button
      type="button"
      disabled={pending}
      onClick={() => run(true)}
      className={primary}
    >
      Вступити
    </button>
  );
}
