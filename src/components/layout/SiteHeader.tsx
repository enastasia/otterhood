import Link from "next/link";
import { getCurrentUser } from "@/server/auth";
import { getHeaderUser } from "@/server/users/service";
import { NavLinks } from "./NavLinks";
import { RefreshOnFocus } from "./RefreshOnFocus";
import { Avatar } from "@/components/ui/Avatar";

const pill =
  "rounded-full bg-primary px-5 py-3 font-bold text-on-primary transition-opacity hover:opacity-90";

export async function SiteHeader() {
  const current = await getCurrentUser();
  const user =
    current && current.status === "ACTIVE"
      ? await getHeaderUser(current)
      : null;

  return (
    <header className="border-line bg-bg border-b">
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-8 px-8 py-[18px]">
        <Link href="/" className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="bg-pearl flex size-11 items-center justify-center rounded-xl text-[10px]"
          >
            Лого
          </span>
          <span className="font-heading text-xl font-semibold">Otterhood</span>
        </Link>
        <NavLinks isAdmin={user?.role === "ADMIN"} />
        {user ? (
          <div className="flex items-center gap-3">
            <RefreshOnFocus />
            <Link href="/events/new" className={pill}>
              Створити подію
            </Link>
            <Link
              href="/notifications"
              aria-label={
                user.unread > 0
                  ? `Сповіщення: ${user.unread} нових`
                  : "Сповіщення"
              }
              className="border-line bg-surface relative flex size-11 items-center justify-center rounded-full border"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
              </svg>
              {user.unread > 0 ? (
                <span className="bg-danger text-on-primary absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-bold">
                  {user.unread > 9 ? "9+" : user.unread}
                </span>
              ) : null}
            </Link>
            <Link href="/me" aria-label="Мій профіль" className="rounded-full">
              <Avatar
                image={user.image}
                initials={user.initials}
                className="size-11"
              />
            </Link>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <Link href="/login" className="px-[18px] py-3 font-semibold">
              Увійти
            </Link>
            <Link href="/register" className={pill}>
              Зареєструватися
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
