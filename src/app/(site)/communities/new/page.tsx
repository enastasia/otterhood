import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CommunityForm } from "@/components/communities/CommunityForm";
import { getCurrentUser } from "@/server/auth";
import { listCategories } from "@/server/categories/service";

export const metadata: Metadata = { title: "Нова спільнота — Otterhood" };

export default async function NewCommunityPage() {
  const user = await getCurrentUser();
  if (!user || user.status !== "ACTIVE")
    redirect("/login?next=/communities/new");
  const categories = await listCategories();
  return (
    <main className="mx-auto w-full max-w-[760px] px-8 pt-10 pb-[72px]">
      <Link href="/communities" className="text-ink-muted text-sm">
        ← Спільноти
      </Link>
      <h1 className="mt-2 mb-7 text-[36px] font-bold">Нова спільнота</h1>
      <CommunityForm categories={categories} />
    </main>
  );
}
