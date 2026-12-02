import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { FormAlert } from "@/components/ui/field";
import { getCurrentUser } from "@/server/auth";
import { DomainError } from "@/server/errors";
import { simulatePaymentAction } from "@/server/payments/actions";
import { getMockPayment, type MockPayView } from "@/server/payments/service";

export const metadata: Metadata = { title: "Тестова оплата — Otterhood" };

const money = (kop: number) =>
  `${(kop / 100).toLocaleString("uk-UA", { maximumFractionDigits: 2 })} грн`;

const dateFmt = new Intl.DateTimeFormat("uk-UA", {
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Kyiv",
});

export default async function MockPayPage({
  params,
  searchParams,
}: PageProps<"/mock-pay/[paymentId]">) {
  const { paymentId } = await params;
  const { error } = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=/mock-pay/${paymentId}`);

  let view: MockPayView;
  try {
    view = await getMockPayment(user, paymentId);
  } catch (err) {
    if (err instanceof DomainError) notFound();
    throw err;
  }

  return (
    <main className="mx-auto flex w-full max-w-[560px] flex-col gap-6 px-6 py-16">
      <div className="bg-warn-soft text-ink rounded-[14px] px-4 py-3 text-sm font-semibold">
        Тестова оплата · справжні гроші не списуються
      </div>
      <section className="bg-surface border-line flex flex-col gap-5 rounded-[28px] border p-8">
        <div className="flex flex-col gap-1">
          <p className="text-ink-muted text-sm font-semibold tracking-wide uppercase">
            Otterhood Pay (демо)
          </p>
          <h1 className="text-[26px] leading-tight font-semibold">
            {view.eventTitle}
          </h1>
          <p className="text-ink-muted">{dateFmt.format(view.startsAt)}</p>
        </div>
        <div className="border-line flex items-baseline justify-between border-t pt-5">
          <span className="text-ink-muted">До сплати</span>
          <span className="font-heading text-[28px] font-semibold">
            {money(view.amountKop)}
          </span>
        </div>
        {error ? (
          <FormAlert>Не вдалося провести оплату. Спробуй ще раз.</FormAlert>
        ) : null}
        {view.status === "PENDING" ? (
          <form action={simulatePaymentAction} className="flex flex-col gap-3">
            <input type="hidden" name="paymentId" value={view.paymentId} />
            <button
              name="outcome"
              value="paid"
              className="bg-primary text-on-primary min-h-12 cursor-pointer rounded-2xl px-6 py-3.5 text-[17px] font-bold hover:opacity-90"
            >
              Оплатити {money(view.amountKop)}
            </button>
            <button
              name="outcome"
              value="failed"
              className="border-line text-ink hover:bg-pearl min-h-12 cursor-pointer rounded-2xl border px-6 py-3.5 font-semibold"
            >
              Скасувати оплату
            </button>
          </form>
        ) : (
          <p className="bg-status rounded-[14px] px-4 py-3 font-semibold">
            {view.status === "PAID"
              ? "Оплату вже отримано."
              : "Цей платіж уже закрито."}
          </p>
        )}
        <Link
          href={`/events/${view.eventId}`}
          className="text-ink-muted text-center text-sm underline"
        >
          Повернутися до події
        </Link>
      </section>
    </main>
  );
}
