import Link from "next/link";
import { cn } from "@/lib/utils";
import { signOutAndRedirect } from "@/server/users/actions";

const item = "rounded-[14px] px-4 py-3 font-semibold";

export function CabinetNav({
  active,
  unread,
}: {
  active: "profile" | "events" | "notifications";
  unread: number;
}) {
  const links = [
    { key: "profile", href: "/me", label: "Профіль" },
    { key: "events", href: "/me/events", label: "Мої події" },
    { key: "notifications", href: "/notifications", label: "Сповіщення" },
  ] as const;
  return (
    <nav
      aria-label="Кабінет"
      className="bg-surface border-line flex max-w-[300px] flex-[1_1_260px] flex-col rounded-3xl border p-2"
    >
      {links.map((l) => (
        <Link
          key={l.key}
          href={l.href}
          aria-current={active === l.key ? "page" : undefined}
          className={cn(
            item,
            "flex justify-between",
            active === l.key && "bg-status font-bold",
          )}
        >
          {l.label}
          {l.key === "notifications" && unread > 0 ? (
            <span className="bg-ink text-on-primary rounded-full px-2 text-[13px]">
              {unread}
            </span>
          ) : null}
        </Link>
      ))}
      <form action={signOutAndRedirect}>
        <button
          type="submit"
          className={cn(item, "text-ink-muted w-full cursor-pointer text-left")}
        >
          Вийти
        </button>
      </form>
    </nav>
  );
}
