import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  ComplaintCard,
  type ComplaintCardData,
} from "@/components/admin/ComplaintCard";
import { EmptyState } from "@/components/states/EmptyState";
import { formatKyiv } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { getCurrentUser } from "@/server/auth";
import {
  COMPLAINT_STATUSES,
  type ComplaintStatusFilter,
} from "@/server/complaints/schemas";
import { listAdminActions, listComplaints } from "@/server/complaints/service";

export const metadata: Metadata = { title: "Адміністрування — Otterhood" };

const TABS: { key: ComplaintStatusFilter; label: string }[] = [
  { key: "OPEN", label: "Відкриті" },
  { key: "RESOLVED", label: "Вирішені" },
  { key: "DISMISSED", label: "Відхилені" },
];

const when = (d: Date) => formatKyiv(d, "d MMMM, HH:mm");

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  const user = await getCurrentUser();
  if (!user || user.status !== "ACTIVE") redirect("/login?next=/admin");
  if (user.role !== "ADMIN") notFound();

  const raw = (await searchParams).tab;
  const tabParam = typeof raw === "string" ? raw.toUpperCase() : "OPEN";
  const tab = (COMPLAINT_STATUSES as readonly string[]).includes(tabParam)
    ? (tabParam as ComplaintStatusFilter)
    : "OPEN";

  const [rows, openRows, log] = await Promise.all([
    listComplaints(user, tab),
    tab === "OPEN" ? null : listComplaints(user, "OPEN"),
    listAdminActions(user),
  ]);
  const openCount = (openRows ?? rows).length;
  const cards: ComplaintCardData[] = rows.map((r) => ({
    id: r.id,
    targetType: r.targetType,
    targetLabel: r.targetLabel,
    href: r.href,
    reason: r.reason,
    reporter: r.reporter,
    when: when(r.createdAt),
    isOpen: r.status === "OPEN",
    resolution: r.resolution,
    blockTarget: r.blockTarget,
    unblockTarget: r.unblockTarget,
    unblockedWhen: r.unblockedAt ? when(r.unblockedAt) : null,
  }));

  return (
    <div className="mx-auto flex w-full max-w-[1240px] flex-wrap items-start gap-8 px-8 pt-10 pb-[72px]">
      <main className="flex min-w-0 flex-[999_1_640px] flex-col gap-6">
        <h1 className="text-[36px] font-bold">Скарги</h1>
        <nav aria-label="Статус скарг" className="flex flex-wrap gap-2">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={
                t.key === "OPEN"
                  ? "/admin"
                  : `/admin?tab=${t.key.toLowerCase()}`
              }
              aria-current={tab === t.key ? "page" : undefined}
              className={cn(
                "rounded-full px-4 py-2 font-semibold",
                tab === t.key ? "bg-status" : "hover:bg-surface",
              )}
            >
              {t.key === "OPEN" ? `${t.label} (${openCount})` : t.label}
            </Link>
          ))}
        </nav>
        {cards.length === 0 ? (
          <EmptyState title="Тут поки порожньо." text="Нових скарг немає." />
        ) : (
          <div className="flex flex-col gap-4">
            {cards.map((c) => (
              <ComplaintCard key={c.id} c={c} />
            ))}
          </div>
        )}
      </main>
      <aside className="bg-surface border-line flex flex-[1_1_300px] flex-col gap-4 rounded-3xl border p-6">
        <h2 className="text-xl font-bold">Журнал дій</h2>
        {log.length === 0 ? (
          <p className="text-ink-muted">Дій ще не було.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {log.map((l) => (
              <li key={l.id} className="flex flex-col">
                <span className="font-semibold">{l.text}</span>
                <span className="text-ink-muted text-sm">
                  {when(l.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}
