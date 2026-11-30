import { describe, expect, it } from "vitest";
import {
  approve,
  cancelOwn,
  join,
  reject,
  removeByOrganizer,
} from "@/server/applications/service";
import { prisma } from "@/server/db";
import { makeEvent, makeUser } from "./helpers";

const statusOf = async (id: string) =>
  (await prisma.application.findUniqueOrThrow({ where: { id } })).status;

describe("cancel and waitlist promotion", () => {
  it("cancel frees seat → first WAITLISTED gets it", async () => {
    const event = await makeEvent(await makeUser(), { capacity: 1 });
    const holder = await makeUser();
    const holderApp = await join(holder, event.id);
    const first = await join(await makeUser(), event.id);
    const second = await join(await makeUser(), event.id);
    await cancelOwn(holder, holderApp.id);
    expect(await statusOf(holderApp.id)).toBe("CANCELLED");
    expect(await statusOf(first.id)).toBe("ACCEPTED");
    expect(await statusOf(second.id)).toBe("WAITLISTED");
    const firstApp = await prisma.application.findUniqueOrThrow({
      where: { id: first.id },
    });
    expect(
      await prisma.notification.count({
        where: { userId: firstApp.userId, type: "SEAT_FREED" },
      }),
    ).toBe(1);
  });

  it("paid participant cancels → payment REFUNDED", async () => {
    const event = await makeEvent(await makeUser(), { priceKop: 20_000 });
    const user = await makeUser();
    const app = await join(user, event.id);
    await prisma.payment.updateMany({
      where: { applicationId: app.id },
      data: { status: "PAID", paidAt: new Date() },
    });
    await prisma.application.update({
      where: { id: app.id },
      data: { status: "ACCEPTED" },
    });
    await cancelOwn(user, app.id);
    const payment = await prisma.payment.findFirstOrThrow({
      where: { applicationId: app.id },
    });
    expect(payment.status).toBe("REFUNDED");
    expect(payment.refundedAt).not.toBeNull();
  });

  it("unpaid participant cancels → pending payment FAILED", async () => {
    const event = await makeEvent(await makeUser(), { priceKop: 20_000 });
    const user = await makeUser();
    const app = await join(user, event.id);
    await cancelOwn(user, app.id);
    const payment = await prisma.payment.findFirstOrThrow({
      where: { applicationId: app.id },
    });
    expect(payment.status).toBe("FAILED");
  });

  it("manual: promoted goes to PENDING, not ACCEPTED", async () => {
    const org = await makeUser();
    const event = await makeEvent(org, {
      capacity: 1,
      confirmationMode: "MANUAL",
    });
    const a = await makeUser();
    const appA = await join(a, event.id);
    await approve(org, appA.id);
    const waiting = await join(await makeUser(), event.id);
    expect(waiting.status).toBe("WAITLISTED");
    await cancelOwn(a, appA.id);
    expect(await statusOf(waiting.id)).toBe("PENDING");
  });

  it("manual: one free seat promotes only one waitlisted to PENDING", async () => {
    const org = await makeUser();
    const event = await makeEvent(org, {
      capacity: 1,
      confirmationMode: "MANUAL",
    });
    const a = await makeUser();
    const appA = await join(a, event.id);
    await approve(org, appA.id);
    const w1 = await join(await makeUser(), event.id);
    const w2 = await join(await makeUser(), event.id);
    await cancelOwn(a, appA.id);
    expect(await statusOf(w1.id)).toBe("PENDING");
    expect(await statusOf(w2.id)).toBe("WAITLISTED");
  });

  it("cancelling twice → INVALID_STATE; someone else's application → FORBIDDEN", async () => {
    const event = await makeEvent(await makeUser());
    const user = await makeUser();
    const app = await join(user, event.id);
    await expect(cancelOwn(await makeUser(), app.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await cancelOwn(user, app.id);
    await expect(cancelOwn(user, app.id)).rejects.toMatchObject({
      code: "INVALID_STATE",
    });
  });
});

describe("organizer decisions", () => {
  it("approve → ACCEPTED and participant notified; paid → AWAITING_PAYMENT", async () => {
    const org = await makeUser();
    const free = await makeEvent(org, { confirmationMode: "MANUAL" });
    const paid = await makeEvent(org, {
      confirmationMode: "MANUAL",
      priceKop: 10_000,
    });
    const user = await makeUser();
    const a = await join(user, free.id);
    const b = await join(user, paid.id);
    await approve(org, a.id);
    await approve(org, b.id);
    expect(await statusOf(a.id)).toBe("ACCEPTED");
    expect(await statusOf(b.id)).toBe("AWAITING_PAYMENT");
    expect(
      await prisma.notification.count({
        where: { userId: user.id, type: "APPLICATION_ACCEPTED" },
      }),
    ).toBe(2);
  });

  it("approve without free seat → NO_FREE_SEATS", async () => {
    const org = await makeUser();
    const event = await makeEvent(org, {
      capacity: 1,
      confirmationMode: "MANUAL",
    });
    const a = await join(await makeUser(), event.id);
    const b = await join(await makeUser(), event.id);
    expect(b.status).toBe("PENDING");
    await approve(org, a.id);
    await expect(approve(org, b.id)).rejects.toMatchObject({
      code: "NO_FREE_SEATS",
    });
    expect(await statusOf(b.id)).toBe("PENDING");
  });

  it("approve a non-PENDING application → INVALID_STATE", async () => {
    const org = await makeUser();
    const event = await makeEvent(org);
    const app = await join(await makeUser(), event.id);
    await expect(approve(org, app.id)).rejects.toMatchObject({
      code: "INVALID_STATE",
    });
  });

  it("stranger cannot approve / reject / remove → FORBIDDEN", async () => {
    const org = await makeUser();
    const event = await makeEvent(org, { confirmationMode: "MANUAL" });
    const app = await join(await makeUser(), event.id);
    const stranger = await makeUser();
    await expect(approve(stranger, app.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(reject(stranger, app.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(removeByOrganizer(stranger, app.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("reject → REJECTED and participant notified", async () => {
    const org = await makeUser();
    const event = await makeEvent(org, { confirmationMode: "MANUAL" });
    const user = await makeUser();
    const app = await join(user, event.id);
    await reject(org, app.id);
    expect(await statusOf(app.id)).toBe("REJECTED");
    expect(
      await prisma.notification.count({
        where: { userId: user.id, type: "APPLICATION_REJECTED" },
      }),
    ).toBe(1);
  });

  it("removed participant cannot rejoin → REAPPLY_FORBIDDEN; seat goes to the queue", async () => {
    const org = await makeUser();
    const event = await makeEvent(org, { capacity: 1, priceKop: 15_000 });
    const user = await makeUser();
    const app = await join(user, event.id);
    await prisma.payment.updateMany({
      where: { applicationId: app.id },
      data: { status: "PAID" },
    });
    await prisma.application.update({
      where: { id: app.id },
      data: { status: "ACCEPTED" },
    });
    const next = await join(await makeUser(), event.id);
    await removeByOrganizer(org, app.id);
    const removed = await prisma.application.findUniqueOrThrow({
      where: { id: app.id },
    });
    expect(removed).toMatchObject({
      status: "CANCELLED",
      cancelReason: "REMOVED_BY_ORGANIZER",
    });
    expect(
      (
        await prisma.payment.findFirstOrThrow({
          where: { applicationId: app.id },
        })
      ).status,
    ).toBe("REFUNDED");
    expect(
      await prisma.notification.count({
        where: { userId: user.id, type: "REMOVED_BY_ORGANIZER" },
      }),
    ).toBe(1);
    expect(await statusOf(next.id)).toBe("AWAITING_PAYMENT");
    await expect(join(user, event.id)).rejects.toMatchObject({
      code: "REAPPLY_FORBIDDEN",
    });
  });
});
