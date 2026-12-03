import Link from "next/link";
import { categoryBg } from "@/lib/category-colors";
import { pluralUk } from "@/lib/plural";
import { cn } from "@/lib/utils";
import type { CategoryWithCount } from "@/server/categories/service";

export function CategoryTiles({
  categories,
}: {
  categories: CategoryWithCount[];
}) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-4">
      {categories.map((c) => (
        <Link
          key={c.id}
          href={`/events?cat=${encodeURIComponent(c.slug)}`}
          className={cn(
            "flex min-h-[120px] flex-col justify-between rounded-[22px] p-5 transition-transform hover:-translate-y-0.5",
            categoryBg(c.sortOrder),
          )}
        >
          <span className="font-heading text-ink text-base font-semibold">
            {c.name}
          </span>
          <span className="text-cat-sub text-sm">
            {c.upcoming} {pluralUk(c.upcoming, ["подія", "події", "подій"])}
          </span>
        </Link>
      ))}
    </div>
  );
}
