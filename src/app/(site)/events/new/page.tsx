import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EventForm } from "@/components/events/EventForm";
import { getCurrentUser } from "@/server/auth";
import { listCategoriesForForm } from "@/server/categories/service";
import { listOwnedCommunities } from "@/server/communities/service";
import type { EventFormValues } from "@/server/events/schemas";

export const metadata: Metadata = { title: "Нова подія — Otterhood" };

export default async function NewEventPage({
  searchParams,
}: PageProps<"/events/new">) {
  const user = await getCurrentUser();
  if (!user || user.status !== "ACTIVE") redirect("/login?next=/events/new");
  const { community } = await searchParams;
  const [categories, communities] = await Promise.all([
    listCategoriesForForm(),
    listOwnedCommunities(user),
  ]);
  const communityId =
    typeof community === "string" && communities.some((c) => c.id === community)
      ? community
      : "";

  const initial: EventFormValues = {
    title: "",
    description: "",
    categoryId: "",
    communityId,
    date: "",
    startTime: "18:00",
    endTime: "",
    format: "OFFLINE",
    city: "Київ",
    address: "",
    onlineUrl: "",
    capacity: "10",
    priceUah: "0",
    confirmationMode: "AUTO",
    categoryFields: {},
    isSeries: false,
    frequency: "WEEKLY",
    count: "4",
  };

  return (
    <main className="mx-auto w-full max-w-[1240px] px-8 pt-10 pb-[72px]">
      <Link href="/me/events" className="text-ink-muted text-sm">
        ← Мої події
      </Link>
      <h1 className="mt-2 mb-7 text-[36px] font-bold">Нова подія</h1>
      <EventForm
        mode="create"
        categories={categories}
        communities={communities}
        initial={initial}
      />
    </main>
  );
}
