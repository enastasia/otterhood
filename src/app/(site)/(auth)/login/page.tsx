import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/LoginForm";
import { safeNext } from "@/lib/safe-next";
import { getCurrentUser } from "@/server/auth";

export const metadata: Metadata = { title: "Вхід — Otterhood" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const next = safeNext((await searchParams).next);
  const user = await getCurrentUser();
  if (user?.status === "ACTIVE") redirect(next);

  return (
    <main className="mx-auto flex w-full max-w-[1080px] flex-wrap items-stretch gap-8 px-8 py-16">
      <section className="bg-pearl flex flex-[1_1_400px] flex-col justify-between gap-5 rounded-[32px] p-10">
        <div className="flex flex-col gap-3">
          <h2 className="text-[28px] leading-[1.2] font-semibold">
            З поверненням!
          </h2>
          <p className="text-[17px]">
            Твої заявки, сповіщення та події вже чекають.
          </p>
        </div>
        <div
          aria-hidden="true"
          className="bg-cat-slate flex aspect-[4/3] w-full items-center justify-center rounded-3xl font-semibold"
        >
          Видра махає лапкою
        </div>
      </section>
      <LoginForm next={next} />
    </main>
  );
}
