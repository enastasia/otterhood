import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { EventForm } from "@/components/events/EventForm";
import { getCurrentUser } from "@/server/auth";
import { listCategoriesForForm } from "@/server/categories/service";
import { listOwnedCommunities } from "@/server/communities/service";
import { DomainError } from "@/server/errors";
import { getEventForEdit } from "@/server/events/service";

export const metadata: Metadata = { title: "Редагування події — Otterhood" };

export default async function EditEventPage({
  params,
}: PageProps<"/events/[id]/edit">) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user || user.status !== "ACTIVE")
    redirect(`/login?next=/events/${id}/edit`);

  let data: Awaited<ReturnType<typeof getEventForEdit>>;
  try {
    data = await getEventForEdit(user, id);
  } catch (err) {
    if (err instanceof DomainError) notFound();
    throw err;
  }
  if (data.status !== "ACTIVE") redirect(`/events/${id}/manage`);
  const [categories, communities] = await Promise.all([
    listCategoriesForForm(),
    listOwnedCommunities(user),
  ]);

  return (
    <main className="mx-auto w-full max-w-[1240px] px-8 pt-10 pb-[72px]">
      <Link href={`/events/${id}/manage`} className="text-ink-muted text-sm">
        ← Кабінет події
      </Link>
      <h1 className="mt-2 mb-7 text-[36px] font-bold">Редагування події</h1>
      <EventForm
        mode="edit"
        eventId={id}
        categories={categories}
        communities={communities}
        initial={data.values}
        hasApplications={data.hasApplications}
      />
    </main>
  );
}
