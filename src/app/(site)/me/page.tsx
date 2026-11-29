import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { logoutAction } from "@/server/users/actions";

export const metadata: Metadata = { title: "Мій профіль — Otterhood" };

export default async function MePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/me");

  async function logout() {
    "use server";
    await logoutAction();
    redirect("/login");
  }

  return (
    <main className="mx-auto w-full max-w-[1240px] px-8 py-10">
      <h1 className="text-4xl font-bold">Профіль</h1>
      <form action={logout} className="mt-6">
        <button
          type="submit"
          className="text-ink-muted cursor-pointer font-semibold underline"
        >
          Вийти
        </button>
      </form>
    </main>
  );
}
