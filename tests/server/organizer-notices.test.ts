import { describe, expect, it } from "vitest";
import { cancelOwn, join } from "@/server/applications/service";
import { prisma } from "@/server/db";
import { handleWebhook, signPayload } from "@/server/payments/webhook";
import { makeEvent, makeUser } from "./helpers";

async function typesFor(userId: string) {
  const rows = await prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
  });
  return rows.map((r) => r.type);
}

describe("organizer notices", () => {
  it("AUTO event: joined, queued and promoted people are all reported", async () => {
    const org = await makeUser();
    const event = await makeEvent(org, { capacity: 1 });
    const first = await makeUser();
    const app = await join(first, event.id);
    expect(await typesFor(org.id)).toEqual(["PARTICIPANT_JOINED"]);
    await join(await makeUser(), event.id);
    expect(await typesFor(org.id)).toEqual([
      "PARTICIPANT_JOINED",
      "WAITLIST_JOINED",
    ]);
    await cancelOwn(first, app.id);
    expect(await typesFor(org.id)).toEqual([
      "PARTICIPANT_JOINED",
      "WAITLIST_JOINED",
      "PARTICIPANT_JOINED",
    ]);
  });

  it("paid event: organizer is told after the payment, once", async () => {
    const org = await makeUser();
    const event = await makeEvent(org, { priceKop: 10_000 });
    const app = await join(await makeUser(), event.id);
    expect(await typesFor(org.id)).toEqual([]);
    const payment = await prisma.payment.findFirstOrThrow({
      where: { applicationId: app.id },
    });
    const body = JSON.stringify({
      paymentId: payment.id,
      providerRef: payment.providerRef,
      outcome: "paid",
    });
    await handleWebhook(body, signPayload(body));
    await handleWebhook(body, signPayload(body));
    expect(await typesFor(org.id)).toEqual(["PARTICIPANT_JOINED"]);
  });
});
