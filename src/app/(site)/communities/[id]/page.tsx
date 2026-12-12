import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { MembershipButton } from "@/components/communities/MembershipButton";
import { ImageUpload } from "@/components/ui/ImageUpload";
import { SeatsBadge } from "@/components/events/SeatsBadge";
import { categoryBg } from "@/lib/category-colors";
import { formatCardDate, formatKyiv } from "@/lib/dates";
import { formatUah } from "@/lib/money";
import { pluralUk } from "@/lib/plural";
import { cn } from "@/lib/utils";
import { getCurrentUser } from "@/server/auth";
import {
  getCommunity,
  listCommunityMembers,
  type CommunityPage,
} from "@/server/communities/service";
import { DomainError } from "@/server/errors";
import { uploadCommunityCoverAction } from "@/server/storage/actions";

const load = cache(async (id: string): Promise<CommunityPage> => {
  try {
    return await getCommunity(id, await getCurrentUser());
  } catch (err) {
    if (err instanceof DomainError && err.code === "NOT_FOUND") notFound();
    throw err;
  }
});

export async function generateMetadata({
  params,
}: PageProps<"/communities/[id]">): Promise<Metadata> {
  const c = await load((await params).id);
  return { title: `${c.name} — Otterhood` };
}

export default async function CommunityPageView({
  params,
}: PageProps<"/communities/[id]">) {
  const { id } = await params;
  const [c, viewer] = await Promise.all([load(id), getCurrentUser()]);
  const members =
    viewer && c.isOwner ? await listCommunityMembers(viewer, id) : null;

  return (
    <main className="mx-auto flex w-full max-w-[1240px] flex-col gap-7 px-8 pt-7 pb-[72px]">
      <div
        className={cn(
          "relative h-60 w-full rounded-[28px] bg-cover bg-center",
          !c.coverUrl && categoryBg(c.category.sortOrder),
        )}
        style={
          c.coverUrl
            ? { backgroundImage: `url(${JSON.stringify(c.coverUrl)})` }
            : undefined
        }
      >
        {c.isOwner ? (
          <div className="absolute right-4 bottom-4">
            <ImageUpload
              action={uploadCommunityCoverAction}
              fields={{ communityId: c.id }}
              label={c.coverUrl ? "Змінити обкладинку" : "Додати обкладинку"}
              done="Обкладинку оновлено"
            />
          </div>
        ) : null}
      </div>
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div className="flex flex-[1_1_560px] flex-col gap-2.5">
          <span className="bg-status self-start rounded-full px-3 py-1 text-[13px] font-bold">
            {c.category.name} · відкрита
          </span>
          <h1 className="text-[30px] leading-[1.15] font-bold sm:text-[40px]">
            {c.name}
          </h1>
          <p className="text-ink-muted max-w-[640px] whitespace-pre-line">
            {c.description}
          </p>
          <span className="text-sm">
            Власник:{" "}
            <b>
              {c.owner.firstName} {c.owner.lastName.charAt(0)}.
            </b>{" "}
            · {c.members}{" "}
            {pluralUk(c.members, ["учасник", "учасники", "учасників"])} · з{" "}
            {formatKyiv(c.createdAt, "MMMM yyyy")}
          </span>
        </div>
        <MembershipButton
          communityId={c.id}
          isMember={c.isMember}
          isOwner={c.isOwner}
          isGuest={!viewer}
        />
      </div>

      <div className="flex flex-wrap items-start gap-8">
        <section className="flex min-w-0 flex-[999_1_600px] flex-col gap-4">
          <h2 className="text-2xl font-semibold">Найближчі події</h2>
          {c.events.length === 0 ? (
            <p className="text-ink-muted bg-surface border-line rounded-[20px] border p-6">
              Нових подій поки немає.
              {c.isOwner
                ? " Створіть першу!"
                : " Вступайте, щоб не пропустити."}
            </p>
          ) : (
            c.events.map((e) => (
              <Link
                key={e.id}
                href={`/events/${e.id}`}
                className="bg-surface border-line flex flex-wrap items-center gap-[18px] rounded-[20px] border px-5 py-[18px]"
              >
                <span
                  className={cn(
                    "flex size-16 flex-col items-center justify-center rounded-2xl leading-[1.1]",
                    categoryBg(e.category.sortOrder),
                  )}
                >
                  <span className="font-heading text-xl font-bold">
                    {formatKyiv(e.startsAt, "dd")}
                  </span>
                  <span className="text-xs font-bold uppercase">
                    {formatKyiv(e.startsAt, "MMMM").slice(0, 3)}
                  </span>
                </span>
                <span className="min-w-0 flex-[1_1_240px]">
                  <span className="block text-[17px] font-bold">{e.title}</span>
                  <span className="text-ink-muted text-sm">
                    {formatCardDate(e.startsAt)} ·{" "}
                    {e.format === "ONLINE" ? "онлайн" : e.city} ·{" "}
                    {formatUah(e.priceKop).toLowerCase()}
                  </span>
                </span>
                <SeatsBadge freeSeats={e.freeSeats} />
              </Link>
            ))
          )}
        </section>
        <aside className="bg-surface border-line flex max-w-[360px] flex-[1_1_300px] flex-col gap-4 rounded-3xl border p-6">
          <h2 className="text-lg font-semibold">
            Учасники{members ? ` (${members.length})` : ""}
          </h2>
          {members ? (
            <ul className="flex max-h-[420px] flex-col overflow-y-auto">
              {members.map((m) => (
                <li
                  key={m.userId}
                  className="border-line flex flex-col border-b py-2.5 last:border-b-0"
                >
                  <span className="font-semibold break-words">{m.name}</span>
                  <span className="text-ink-muted text-[13px]">
                    {m.role === "OWNER"
                      ? "Власник"
                      : `У спільноті з ${formatKyiv(m.joinedAt, "d MMMM yyyy")}`}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-wrap gap-2">
              {c.memberPreview.map((m, i) => (
                <span
                  key={i}
                  title={m.name}
                  className={cn(
                    "flex size-11 items-center justify-center rounded-full text-[13px] font-bold",
                    categoryBg(i),
                  )}
                >
                  {m.initials}
                </span>
              ))}
            </div>
          )}
          {!members && c.members > c.memberPreview.length ? (
            <span className="text-ink-muted text-sm">
              і ще {c.members - c.memberPreview.length}
            </span>
          ) : null}
        </aside>
      </div>
    </main>
  );
}
