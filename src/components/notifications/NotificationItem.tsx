"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { formatKyiv } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { markReadAction } from "@/server/notifications/actions";
import type { NotificationView } from "@/server/notifications/service";

const ICONS: Record<string, string> = {
  EVENT_CANCELLED: "M18 6L6 18M6 6l12 12",
  REMOVED_BY_ORGANIZER: "M18 6L6 18M6 6l12 12",
  APPLICATION_REJECTED: "M18 6L6 18M6 6l12 12",
  EVENT_RESCHEDULED: "M12 6v6l4 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18",
  APPLICATION_RECEIVED: "M4 4h16v16H4zM4 9h16",
  PARTICIPANT_JOINED: "M4 4h16v16H4zM4 9h16",
  WAITLIST_JOINED: "M4 4h16v16H4zM4 9h16",
};
const FOR_ORGANIZER = new Set([
  "APPLICATION_RECEIVED",
  "PARTICIPANT_JOINED",
  "WAITLIST_JOINED",
]);
const CHECK = "M20 6L9 17l-5-5";

export function NotificationItem({ n }: { n: NotificationView }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const markRead = async () => {
    if (!n.read) await markReadAction({ notificationId: n.id });
  };
  const body = (
    <>
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-full",
          n.read ? "bg-bg" : "bg-status",
        )}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d={ICONS[n.type] ?? CHECK} />
        </svg>
      </span>
      <span className="flex min-w-0 grow flex-col gap-0.5">
        <span className={cn(!n.read && "font-semibold")}>{n.text}</span>
        <span className="text-ink-muted text-[13px]">
          {formatKyiv(n.createdAt, "d MMMM, HH:mm")}
        </span>
      </span>
      {!n.read ? (
        <span
          aria-label="Нове"
          className="bg-ink size-2.5 shrink-0 rounded-full"
        />
      ) : null}
    </>
  );
  const cls =
    "border-line flex items-center gap-4 border-b px-6 py-4 last:border-b-0";
  if (!n.eventId) {
    return (
      <button
        type="button"
        disabled={n.read || pending}
        onClick={() => startTransition(markRead)}
        className={cn(cls, "w-full text-left", !n.read && "cursor-pointer")}
      >
        {body}
      </button>
    );
  }
  const href = FOR_ORGANIZER.has(n.type)
    ? `/events/${n.eventId}/manage`
    : `/events/${n.eventId}`;
  return (
    <Link
      href={href}
      aria-busy={pending}
      onAuxClick={(e) => {
        if (e.button === 1) void markRead();
      }}
      onClick={(e) => {
        if (n.read) return;
        if (e.ctrlKey || e.metaKey || e.shiftKey) {
          void markRead();
          return;
        }
        e.preventDefault();
        startTransition(async () => {
          try {
            await markRead();
          } finally {
            router.push(href);
          }
        });
      }}
      className={cn(cls, "hover:bg-bg")}
    >
      {body}
    </Link>
  );
}
