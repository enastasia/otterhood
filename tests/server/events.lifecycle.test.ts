import { describe, expect, it } from "vitest";
import { join, reconfirm } from "@/server/applications/service";
import { prisma } from "@/server/db";
import {
  cancelEvent,
  cancelSeries,
  createEvent,
  rescheduleEvent,
} from "@/server/events/service";
import { makeCategory, makeEvent, makeUser } from "./helpers";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const app = (id: string) =>
  prisma.application.findUniqueOrThrow({ where: { id } });

async function markPaid(applicationId: string) {
  await prisma.payment.updateMany({
    where: { applicationId },
    data: { status: "PAID", paidAt: new Date() },
  });
  await prisma.application.update({
    where: { id: applicationId },
    data: { status: "ACCEPTED", holdExpiresAt: null },
  });
}

describe("reschedule", () => {
  it("reschedule 23h before start → TOO_LATE_TO_RESCHEDULE", async () => {
    const org = await makeUser();
    const now = new Date();
    const event = await makeEvent(org, {
      startsAt: new Date(now.getTime() + 23 * HOUR),
    });
    await expect(
      rescheduleEvent(org, event.id, new Date(now.getTime() + 5 * DAY), now),
    ).rejects.toMatchObject({ code: "TOO_LATE_TO_RESCHEDULE" });
  });

  it("reschedule 25h before → ok, participants reconfirmRequired", async () => {
    const org = await makeUser();
    const now = new Date();
    const startsAt = new Date(now.getTime() + 25 * HOUR);
    const event = await makeEvent(org, {
      startsAt,
      endsAt: new Date(startsAt.getTime() + 2 * HOUR),
      capacity: 1,
    });
    const accepted = await join(await makeUser(), event.id);
    const waiting = await join(await makeUser(), event.id);
    const newStart = new Date(now.getTime() + 10 * DAY);
    await rescheduleEvent(org, event.id, newStart, now);

    const e = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(e.startsAt.toISOString()).toBe(newStart.toISOString());
    expect(e.endsAt?.toISOString()).toBe(
      new Date(newStart.getTime() + 2 * HOUR).toISOString(),
    );
    expect(e.previousStartsAt?.toISOString()).toBe(startsAt.toISOString());
    expect(e.rescheduledAt?.toISOString()).toBe(now.toISOString());
    expect((await app(accepted.id)).reconfirmRequired).toBe(true);
    expect((await app(waiting.id)).reconfirmRequired).toBe(false);
    expect(
      await prisma.notification.count({
        where: { eventId: event.id, type: "EVENT_RESCHEDULED" },
      }),
    ).toBe(2);
  });

  it("reschedule into the past → RESCHEDULE_IN_PAST", async () => {
    const org = await makeUser();
    const now = new Date();
    const event = await makeEvent(org);
    await expect(
      rescheduleEvent(org, event.id, new Date(now.getTime() - HOUR), now),
    ).rejects.toMatchObject({ code: "RESCHEDULE_IN_PAST" });
  });

  it("stranger reschedules → FORBIDDEN", async () => {
    const event = await makeEvent(await makeUser());
    await expect(
      rescheduleEvent(
        await makeUser(),
        event.id,
        new Date(Date.now() + 10 * DAY),
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("reconfirm", () => {
  it("reconfirm true clears the flag", async () => {
    const org = await makeUser();
    const event = await makeEvent(org);
    const user = await makeUser();
    const a = await join(user, event.id);
    await rescheduleEvent(org, event.id, new Date(Date.now() + 10 * DAY));
    await reconfirm(user, a.id, true);
    const after = await app(a.id);
    expect(after.status).toBe("ACCEPTED");
    expect(after.reconfirmRequired).toBe(false);
  });

  it("reconfirm false → USER_LEFT + refund", async () => {
    const org = await makeUser();
    const event = await makeEvent(org, { priceKop: 30_000, capacity: 1 });
    const user = await makeUser();
    const a = await join(user, event.id);
    await markPaid(a.id);
    const waiting = await join(await makeUser(), event.id);
    await rescheduleEvent(org, event.id, new Date(Date.now() + 10 * DAY));
    await reconfirm(user, a.id, false);
    const after = await app(a.id);
    expect(after.status).toBe("CANCELLED");
    expect(after.cancelReason).toBe("USER_LEFT");
    const p = await prisma.payment.findFirstOrThrow({
      where: { applicationId: a.id },
    });
    expect(p.status).toBe("REFUNDED");
    expect((await app(waiting.id)).status).toBe("AWAITING_PAYMENT");
  });

  it("someone else's application → FORBIDDEN", async () => {
    const event = await makeEvent(await makeUser());
    const a = await join(await makeUser(), event.id);
    await expect(reconfirm(await makeUser(), a.id, true)).rejects.toMatchObject(
      { code: "FORBIDDEN" },
    );
  });
});

describe("cancel event", () => {
  it("cancel event → all applications CANCELLED/EVENT_CANCELLED, paid REFUNDED, pending FAILED, everyone notified", async () => {
    const org = await makeUser();
    const event = await makeEvent(org, { priceKop: 20_000, capacity: 2 });
    const paid = await join(await makeUser(), event.id);
    await markPaid(paid.id);
    const unpaid = await join(await makeUser(), event.id);
    const waiting = await join(await makeUser(), event.id);
    expect(unpaid.status).toBe("AWAITING_PAYMENT");
    expect(waiting.status).toBe("WAITLISTED");

    await cancelEvent(org, event.id, "Захворів ведучий");

    const e = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(e.status).toBe("CANCELLED");
    expect(e.cancelReason).toBe("Захворів ведучий");
    for (const id of [paid.id, unpaid.id, waiting.id]) {
      const a = await app(id);
      expect(a.status).toBe("CANCELLED");
      expect(a.cancelReason).toBe("EVENT_CANCELLED");
    }
    const payments = await prisma.payment.findMany({
      where: { applicationId: { in: [paid.id, unpaid.id] } },
    });
    const byApp = Object.fromEntries(
      payments.map((p) => [p.applicationId, p.status]),
    );
    expect(byApp[paid.id]).toBe("REFUNDED");
    expect(byApp[unpaid.id]).toBe("FAILED");
    expect(
      await prisma.notification.count({
        where: { eventId: event.id, type: "EVENT_CANCELLED" },
      }),
    ).toBe(3);
  });

  it("stranger cancels → FORBIDDEN", async () => {
    const event = await makeEvent(await makeUser());
    await expect(
      cancelEvent(await makeUser(), event.id, "просто так"),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("cancelling twice → INVALID_STATE", async () => {
    const org = await makeUser();
    const event = await makeEvent(org);
    await cancelEvent(org, event.id, "Причина");
    await expect(cancelEvent(org, event.id, "Ще раз")).rejects.toMatchObject({
      code: "INVALID_STATE",
    });
  });

  it("cancel series cancels only future active events", async () => {
    const org = await makeUser();
    const cat = await makeCategory();
    const { eventIds } = await createEvent(org, {
      title: "Щотижневі прогулянки",
      description: "Гуляємо Ботсадом разом.",
      categoryId: cat.id,
      date: "2027-06-05",
      startTime: "10:00",
      format: "OFFLINE",
      city: "Київ",
      capacity: 10,
      priceUah: 0,
      confirmationMode: "AUTO",
      categoryFields: {},
      series: { frequency: "WEEKLY", count: 3 },
    });
    const first = await prisma.event.findUniqueOrThrow({
      where: { id: eventIds[0] },
    });
    await prisma.event.update({
      where: { id: first.id },
      data: { startsAt: new Date(Date.now() - DAY) },
    });
    await cancelSeries(org, first.seriesId!);
    const events = await prisma.event.findMany({
      where: { id: { in: eventIds } },
    });
    const byId = Object.fromEntries(events.map((e) => [e.id, e.status]));
    expect(byId[eventIds[0]]).toBe("ACTIVE");
    expect(byId[eventIds[1]]).toBe("CANCELLED");
    expect(byId[eventIds[2]]).toBe("CANCELLED");
    await expect(
      cancelSeries(await makeUser(), first.seriesId!),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
