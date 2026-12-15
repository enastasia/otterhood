import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CabinetNav } from "@/components/layout/CabinetNav";
import { NotificationList } from "@/components/notifications/NotificationList";
import { EmptyState } from "@/components/states/EmptyState";
import { getCurrentUser } from "@/server/auth";
import { listNotifications, unreadCount } from "@/server/notifications/service";

export const metadata: Metadata = { title: "Сповіщення — Otterhood" };

export default async function NotificationsPage() {
  const user = await getCurrentUser();
  if (!user || user.status !== "ACTIVE") redirect("/login?next=/notifications");
  const [items, unread] = await Promise.all([
    listNotifications(user),
    unreadCount(user),
  ]);

  return (
    <div className="mx-auto flex w-full max-w-[1240px] flex-wrap items-start gap-8 px-8 pt-10 pb-[72px]">
      <CabinetNav active="notifications" unread={unread} />
      <main className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
        <h1 className="text-[36px] font-bold">Сповіщення</h1>
        {items.length === 0 ? (
          <EmptyState
            title="Поки тихо"
            text="Тут зʼявляться новини про ваші заявки, оплати й перенесення."
          />
        ) : (
          <NotificationList items={items} />
        )}
      </main>
    </div>
  );
}
