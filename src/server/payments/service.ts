import type { CurrentUser } from "../auth";
import { prisma, type Tx } from "../db";
import { env } from "../env";
import { DomainError } from "../errors";
import { paymentProvider } from "./mock-provider";
import { signPayload } from "./signature";

export async function refundIfPaid(
  tx: Tx,
  applicationId: string,
  reason: string,
  now: Date = new Date(),
): Promise<void> {
  const paid = await tx.payment.findMany({
    where: { applicationId, status: "PAID" },
  });
  for (const p of paid) {
    await paymentProvider.refund(p);
    await tx.payment.update({
      where: { id: p.id },
      data: { status: "REFUNDED", refundedAt: now, refundReason: reason },
    });
  }
  await tx.payment.updateMany({
    where: { applicationId, status: "PENDING" },
    data: { status: "FAILED" },
  });
}

export async function startCheckout(
  user: CurrentUser,
  applicationId: string,
): Promise<{ url: string }> {
  const app = await prisma.application.findUnique({
    where: { id: applicationId },
    include: { payments: { where: { status: "PENDING" } } },
  });
  if (!app) throw new DomainError("NOT_FOUND");
  if (app.userId !== user.id) throw new DomainError("FORBIDDEN");
  const payment = app.payments[0];
  if (app.status !== "AWAITING_PAYMENT" || !payment) {
    throw new DomainError("INVALID_STATE");
  }
  return paymentProvider.createCheckout(payment);
}

export type MockPayView = {
  paymentId: string;
  eventId: string;
  eventTitle: string;
  startsAt: Date;
  amountKop: number;
  currency: string;
  status: "PENDING" | "PAID" | "REFUNDED" | "FAILED";
};

export async function getMockPayment(
  user: CurrentUser,
  paymentId: string,
): Promise<MockPayView> {
  const p = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: { application: { include: { event: true } } },
  });
  if (!p) throw new DomainError("NOT_FOUND");
  if (p.application.userId !== user.id) throw new DomainError("FORBIDDEN");
  return {
    paymentId: p.id,
    eventId: p.application.eventId,
    eventTitle: p.application.event.title,
    startsAt: p.application.event.startsAt,
    amountKop: p.amountKop,
    currency: p.currency,
    status: p.status,
  };
}

export async function simulateProvider(
  user: CurrentUser,
  paymentId: string,
  outcome: "paid" | "failed",
): Promise<string> {
  const view = await getMockPayment(user, paymentId);
  const p = await prisma.payment.findUniqueOrThrow({
    where: { id: paymentId },
  });
  const body = JSON.stringify({
    paymentId: p.id,
    providerRef: p.providerRef,
    outcome,
  });
  const res = await fetch(`${env.APP_URL}/api/payments/webhook`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-signature": signPayload(body),
    },
    body,
  });
  if (!res.ok) throw new Error(`Webhook відповів ${res.status}`);
  return view.eventId;
}
