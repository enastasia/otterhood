"use client";

import { useEffect, useState } from "react";
import { markSeenAction } from "@/server/notifications/actions";
import type { NotificationView } from "@/server/notifications/service";
import { NotificationItem } from "./NotificationItem";

export function NotificationList({ items }: { items: NotificationView[] }) {
  const [fresh, setFresh] = useState<string[]>([]);
  const added = items.filter((n) => !n.read && !fresh.includes(n.id));
  if (added.length > 0) setFresh([...fresh, ...added.map((n) => n.id)]);

  const newestUnread = items.find((n) => !n.read)?.createdAt.toISOString();
  useEffect(() => {
    if (newestUnread) void markSeenAction({ upTo: newestUnread });
  }, [newestUnread]);

  return (
    <div className="bg-surface border-line overflow-hidden rounded-3xl border">
      {items.map((n) => (
        <NotificationItem
          key={n.id}
          n={fresh.includes(n.id) ? { ...n, read: false } : n}
        />
      ))}
    </div>
  );
}
