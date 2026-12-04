import { describe, expect, it } from "vitest";
import { join, releaseExpiredHolds } from "@/server/applications/service";
import { prisma } from "@/server/db";
import { getEventPage } from "@/server/events/service";
import { makeEvent, makeUser } from "./helpers";

const MIN = 60_000;

describe("payment holds", () => {
  it("expired hold frees the seat for the queue", async () => {
    const event = await makeEvent(await makeUser(), {
      priceKop: 10_000,
      capacity: 1,
    });
    const holder = await join(await makeUser(), event.id);
    const waiting = await join(await makeUser(), event.id);
    expect(waiting.status).toBe("WAITLISTED");

    const later = new Date(Date.now() + 31 * MIN);
    expect(await releaseExpiredHolds(event.id, later)).toBe(1);

    const h = await prisma.application.findUniqueOrThrow({
      where: { id: holder.id },
    });
    expect(h.status).toBe("CANCELLED");
    expect(h.cancelReason).toBe("USER_LEFT");
    const p = await prisma.payment.findFirstOrThrow({
      where: { applicationId: holder.id },
    });
    expect(p.status).toBe("FAILED");
    const w = await prisma.application.findUniqueOrThrow({
      where: { id: waiting.id },
    });
    expect(w.status).toBe("AWAITING_PAYMENT");
  });

  it("live hold is kept", async () => {
    const event = await makeEvent(await makeUser(), { priceKop: 10_000 });
    const holder = await join(await makeUser(), event.id);
    expect(
      await releaseExpiredHolds(event.id, new Date(Date.now() + 10 * MIN)),
    ).toBe(0);
    expect(
      (await prisma.application.findUniqueOrThrow({ where: { id: holder.id } }))
        .status,
    ).toBe("AWAITING_PAYMENT");
  });

  it("event page and join release expired holds first", async () => {
    const event = await makeEvent(await makeUser(), {
      priceKop: 10_000,
      capacity: 1,
    });
    await join(await makeUser(), event.id);
    await prisma.application.updateMany({
      where: { eventId: event.id },
      data: { holdExpiresAt: new Date(Date.now() - MIN) },
    });
    expect((await getEventPage(event.id, null)).freeSeats).toBe(1);
    const late = await join(await makeUser(), event.id);
    expect(late.status).toBe("AWAITING_PAYMENT");
  });
});
