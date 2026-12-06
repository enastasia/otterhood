import Link from "next/link";
import { categoryBg } from "@/lib/category-colors";
import { pluralUk } from "@/lib/plural";
import { cn } from "@/lib/utils";
import type { CommunityCard as Card } from "@/server/communities/service";

export function CommunityCard({ c }: { c: Card }) {
  return (
    <Link
      href={`/communities/${c.id}`}
      className="bg-surface border-line text-ink flex flex-col overflow-hidden rounded-3xl border transition-shadow hover:shadow-[0_6px_24px_-12px_var(--ink)]"
    >
      <div
        className={cn(
          "h-28 bg-cover bg-center",
          !c.coverUrl && categoryBg(c.category.sortOrder),
        )}
        style={
          c.coverUrl
            ? { backgroundImage: `url(${JSON.stringify(c.coverUrl)})` }
            : undefined
        }
      />
      <div className="flex flex-1 flex-col gap-2 p-5">
        <span className="bg-bg self-start rounded-full px-2.5 py-0.5 text-[13px] font-bold">
          {c.category.name}
        </span>
        <span className="font-heading text-lg leading-[1.3] font-semibold">
          {c.name}
        </span>
        <span className="text-ink-muted line-clamp-2 text-sm">
          {c.description}
        </span>
        <span className="border-line mt-auto border-t pt-2.5 text-sm font-semibold">
          {c.members}{" "}
          {pluralUk(c.members, ["учасник", "учасники", "учасників"])} ·{" "}
          {c.upcoming
            ? `${c.upcoming} ${pluralUk(c.upcoming, ["подія попереду", "події попереду", "подій попереду"])}`
            : "нових подій поки немає"}
        </span>
      </div>
    </Link>
  );
}
