import Link from "next/link";
import { categoryBg } from "@/lib/category-colors";
import { formatCardDate } from "@/lib/dates";
import { formatUah } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { EventCard as EventCardData } from "@/server/events/service";
import { SeatsBadge } from "./SeatsBadge";

export function eventPlace(e: {
  format: "OFFLINE" | "ONLINE";
  city: string | null;
}): string {
  return e.format === "ONLINE" ? "Онлайн" : (e.city ?? "");
}

export function EventCard({
  event,
  compact = false,
}: {
  event: EventCardData;
  compact?: boolean;
}) {
  return (
    <Link
      href={`/events/${event.id}`}
      className="bg-surface border-line text-ink flex flex-col overflow-hidden rounded-3xl border transition-shadow hover:shadow-[0_6px_24px_-12px_var(--ink)]"
    >
      <div
        className={cn(
          "relative flex items-start justify-between gap-2 bg-cover bg-center",
          compact ? "h-32 p-3.5" : "h-40 p-4",
          event.coverUrl ? "" : categoryBg(event.category.sortOrder),
        )}
        style={
          event.coverUrl
            ? { backgroundImage: `url(${JSON.stringify(event.coverUrl)})` }
            : undefined
        }
      >
        <span className="bg-surface rounded-full px-3 py-1 text-[13px] font-bold">
          {event.category.name}
        </span>
        <span className="bg-ink text-on-primary rounded-full px-3 py-1 text-[13px] font-bold whitespace-nowrap">
          {formatUah(event.priceKop)}
        </span>
      </div>
      <div
        className={cn(
          "flex flex-1 flex-col",
          compact ? "gap-2 p-[18px]" : "gap-2.5 p-5",
        )}
      >
        <span className="text-ink-muted text-sm font-bold">
          {formatCardDate(event.startsAt)}
        </span>
        <span
          className={cn(
            "font-heading leading-[1.3] font-semibold",
            compact ? "text-[17px]" : "text-lg",
          )}
        >
          {event.title}
        </span>
        <span className="text-ink-muted text-sm">{eventPlace(event)}</span>
        <SeatsBadge freeSeats={event.freeSeats} className="mt-1" />
      </div>
    </Link>
  );
}
