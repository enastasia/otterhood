import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { getCurrentUser } from "@/server/auth";
import { listCategories } from "@/server/categories/service";

export const metadata: Metadata = { title: "Реєстрація — Otterhood" };

export default async function RegisterPage() {
  const user = await getCurrentUser();
  if (user?.status === "ACTIVE") redirect("/me");
  const categories = await listCategories();

  return (
    <main className="mx-auto w-full max-w-[720px] px-8 pt-14 pb-[72px]">
      <RegisterForm categories={categories} />
    </main>
  );
}
