import { z } from "zod";
import { cancelApplicationTx, promoteNext } from "../applications/service";
import { prisma } from "../db";
import { DomainError } from "../errors";
import { withEventLock } from "../events/lock";
import { notify } from "../notifications/service";
import { paymentProvider } from "./mock-provider";
import { verifySignature } from "./signature";

export { signPayload } from "./signature";

const WebhookBody = z.object({
  paymentId: z.string().min(1),
  providerRef: z.string().min(1),
  outcome: z.enum(["paid", "failed"]),
});

export const LATE_PAYMENT_REASON = "заявка вже скасована";

export async function handleWebhook(
  rawBody: string,
  signature: string | null,
  now: Date = new Date(),
): Promise<"applied" | "ignored"> {
  if (!verifySignature(rawBody, signature)) {
    throw new DomainError("INVALID_SIGNATURE");
  }
  let parsed: z.infer<typeof WebhookBody>;
  try {
    parsed = WebhookBody.parse(JSON.parse(rawBody));
  } catch {
    throw new DomainError("VALIDATION", "Malformed webhook body");
  }

  const found = await prisma.payment.findUnique({
    where: { id: parsed.paymentId },
    select: { application: { select: { eventId: true } } },
  });
  if (!found) return "ignored";

  return withEventLock(found.application.eventId, async (tx, event) => {
    const payment = await tx.payment.findUniqueOrThrow({
      where: { id: parsed.paymentId },
      include: { application: true },
    });
    if (payment.providerRef !== parsed.providerRef) return "ignored";
    if (payment.status === "PAID" || payment.status === "REFUNDED") {
      return "ignored";
    }
    const app = payment.application;

    if (parsed.outcome === "failed") {
      if (payment.status === "FAILED") return "ignored";
      await tx.payment.update({
        where: { id: payment.id },
        data: { status: "FAILED" },
      });
      if (app.status === "AWAITING_PAYMENT") {
        await cancelApplicationTx(tx, app, "USER_LEFT", now);
        await promoteNext(tx, event, now);
      }
      return "applied";
    }

    const paid = await tx.payment.update({
      where: { id: payment.id },
      data: { status: "PAID", paidAt: now },
    });
    if (app.status === "AWAITING_PAYMENT") {
      await tx.application.update({
        where: { id: app.id },
        data: { status: "ACCEPTED", statusChangedAt: now, holdExpiresAt: null },
      });
      await notify(
        tx,
        app.userId,
        "PAYMENT_RECEIVED",
        { eventTitle: event.title, amountKop: payment.amountKop },
        event.id,
      );
      await notify(
        tx,
        event.organizerId,
        "PARTICIPANT_JOINED",
        { applicationId: app.id, eventTitle: event.title },
        event.id,
      );
    } else {
      await paymentProvider.refund(paid);
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: "REFUNDED",
          refundedAt: now,
          refundReason: LATE_PAYMENT_REASON,
        },
      });
    }
    return "applied";
  });
}
