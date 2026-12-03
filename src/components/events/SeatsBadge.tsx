import { cn } from "@/lib/utils";
import { pluralUk } from "@/lib/plural";

export function SeatsBadge({
  freeSeats,
  className,
}: {
  freeSeats: number;
  className?: string;
}) {
  const full = freeSeats <= 0;
  return (
    <span
      className={cn(
        "self-start rounded-full border-[1.5px] px-3 py-1 text-[13px] font-bold",
        full ? "border-ink bg-transparent" : "bg-status border-transparent",
        className,
      )}
    >
      {full
        ? "Лист очікування"
        : `Залишилось ${freeSeats} ${pluralUk(freeSeats, ["місце", "місця", "місць"])}`}
    </span>
  );
}
