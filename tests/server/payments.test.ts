import { describe, expect, it } from "vitest";
import { cancelOwn, join } from "@/server/applications/service";
import { prisma } from "@/server/db";
import { countTaken } from "@/server/events/lock";
import { handleWebhook, signPayload } from "@/server/payments/webhook";
import { makeEvent, makeUser } from "./helpers";

async function paidSetup(capacity = 5) {
  const event = await makeEvent(await makeUser(), {
    priceKop: 20_000,
    capacity,
  });
  const user = await makeUser();
  const app = await join(user, event.id);
  const payment = await prisma.payment.findFirstOrThrow({
    where: { applicationId: app.id },
  });
  return { event, user, app, payment };
}

function body(
  payment: { id: string; providerRef: string },
  outcome: "paid" | "failed",
) {
  return JSON.stringify({
    paymentId: payment.id,
    providerRef: payment.providerRef,
    outcome,
  });
}

const send = (raw: string) => handleWebhook(raw, signPayload(raw));

describe("payment webhook", () => {
  it("valid paid webhook → PAID + ACCEPTED", async () => {
    const { app, payment, user } = await paidSetup();
    expect(app.status).toBe("AWAITING_PAYMENT");
    expect(await send(body(payment, "paid"))).toBe("applied");
    const p = await prisma.payment.findUniqueOrThrow({
      where: { id: payment.id },
    });
    expect(p.status).toBe("PAID");
    expect(p.paidAt).not.toBeNull();
    const a = await prisma.application.findUniqueOrThrow({
      where: { id: app.id },
    });
    expect(a.status).toBe("ACCEPTED");
    expect(a.holdExpiresAt).toBeNull();
    expect(
      await prisma.notification.count({
        where: { userId: user.id, type: "PAYMENT_RECEIVED" },
      }),
    ).toBe(1);
  });

  it("bad signature → INVALID_SIGNATURE, nothing changes", async () => {
    const { app, payment } = await paidSetup();
    const raw = body(payment, "paid");
    await expect(handleWebhook(raw, "deadbeef")).rejects.toMatchObject({
      code: "INVALID_SIGNATURE",
    });
    await expect(handleWebhook(raw, null)).rejects.toMatchObject({
      code: "INVALID_SIGNATURE",
    });
    const p = await prisma.payment.findUniqueOrThrow({
      where: { id: payment.id },
    });
    expect(p.status).toBe("PENDING");
    const a = await prisma.application.findUniqueOrThrow({
      where: { id: app.id },
    });
    expect(a.status).toBe("AWAITING_PAYMENT");
  });

  it('same webhook twice → second returns "ignored"', async () => {
    const { payment, user } = await paidSetup();
    const raw = body(payment, "paid");
    expect(await send(raw)).toBe("applied");
    expect(await send(raw)).toBe("ignored");
    expect(
      await prisma.notification.count({
        where: { userId: user.id, type: "PAYMENT_RECEIVED" },
      }),
    ).toBe(1);
  });

  it("failed webhook → seat freed and queue promoted", async () => {
    const { event, app, payment } = await paidSetup(1);
    const waiting = await join(await makeUser(), event.id);
    expect(waiting.status).toBe("WAITLISTED");
    expect(await send(body(payment, "failed"))).toBe("applied");
    const p = await prisma.payment.findUniqueOrThrow({
      where: { id: payment.id },
    });
    expect(p.status).toBe("FAILED");
    const a = await prisma.application.findUniqueOrThrow({
      where: { id: app.id },
    });
    expect(a.status).toBe("CANCELLED");
    expect(a.cancelReason).toBe("USER_LEFT");
    const w = await prisma.application.findUniqueOrThrow({
      where: { id: waiting.id },
    });
    expect(w.status).toBe("AWAITING_PAYMENT");
  });

  it("paid after user cancelled → payment REFUNDED, application stays CANCELLED, countTaken unchanged", async () => {
    const { event, app, payment, user } = await paidSetup();
    await cancelOwn(user, app.id);
    const takenBefore = await prisma.$transaction((tx) =>
      countTaken(tx, event.id),
    );
    expect(await send(body(payment, "paid"))).toBe("applied");
    const p = await prisma.payment.findUniqueOrThrow({
      where: { id: payment.id },
    });
    expect(p.status).toBe("REFUNDED");
    expect(p.paidAt).not.toBeNull();
    expect(p.refundReason).toBe("заявка вже скасована");
    const a = await prisma.application.findUniqueOrThrow({
      where: { id: app.id },
    });
    expect(a.status).toBe("CANCELLED");
    expect(
      await prisma.$transaction((tx) => countTaken(tx, event.id)),
    ).toBe(takenBefore);
  });

  it("providerRef mismatch → ignored", async () => {
    const { payment } = await paidSetup();
    const raw = JSON.stringify({
      paymentId: payment.id,
      providerRef: "mock_other",
      outcome: "paid",
    });
    expect(await send(raw)).toBe("ignored");
    const p = await prisma.payment.findUniqueOrThrow({
      where: { id: payment.id },
    });
    expect(p.status).toBe("PENDING");
  });
});
