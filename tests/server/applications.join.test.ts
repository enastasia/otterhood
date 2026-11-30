import { describe, expect, it } from "vitest";
import { join } from "@/server/applications/service";
import { prisma } from "@/server/db";
import { countTaken } from "@/server/events/lock";
import { makeEvent, makeUser } from "./helpers";

const HOUR = 3_600_000;

describe("applications.join", () => {
  it("auto free → ACCEPTED", async () => {
    const event = await makeEvent(await makeUser());
    const app = await join(await makeUser(), event.id);
    expect(app.status).toBe("ACCEPTED");
  });

  it("auto paid → AWAITING_PAYMENT with PENDING payment of priceKop", async () => {
    const event = await makeEvent(await makeUser(), { priceKop: 45_000 });
    const app = await join(await makeUser(), event.id);
    expect(app.status).toBe("AWAITING_PAYMENT");
    expect(app.holdExpiresAt).not.toBeNull();
    const payments = await prisma.payment.findMany({
      where: { applicationId: app.id },
    });
    expect(payments).toHaveLength(1);
    expect(payments[0]).toMatchObject({
      status: "PENDING",
      amountKop: 45_000,
      currency: "UAH",
    });
  });

  it("manual → PENDING and organizer notified", async () => {
    const org = await makeUser();
    const event = await makeEvent(org, { confirmationMode: "MANUAL" });
    const app = await join(await makeUser(), event.id);
    expect(app.status).toBe("PENDING");
    expect(
      await prisma.notification.count({
        where: { userId: org.id, type: "APPLICATION_RECEIVED" },
      }),
    ).toBe(1);
  });

  it("full event → WAITLISTED", async () => {
    const event = await makeEvent(await makeUser(), { capacity: 1 });
    await join(await makeUser(), event.id);
    const second = await join(await makeUser(), event.id);
    expect(second.status).toBe("WAITLISTED");
  });

  it("manual with no free seat → WAITLISTED", async () => {
    const event = await makeEvent(await makeUser(), {
      capacity: 1,
      priceKop: 10_000,
    });
    await join(await makeUser(), event.id);
    await prisma.event.update({
      where: { id: event.id },
      data: { confirmationMode: "MANUAL" },
    });
    const app = await join(await makeUser(), event.id);
    expect(app.status).toBe("WAITLISTED");
  });

  it("10 concurrent joins for 1 seat → exactly 1 taken, 9 WAITLISTED", async () => {
    const event = await makeEvent(await makeUser(), { capacity: 1 });
    const users = await Promise.all(
      Array.from({ length: 10 }, () => makeUser()),
    );
    const apps = await Promise.all(users.map((u) => join(u, event.id)));
    expect(apps.filter((a) => a.status === "ACCEPTED")).toHaveLength(1);
    expect(apps.filter((a) => a.status === "WAITLISTED")).toHaveLength(9);
    expect(await prisma.$transaction((tx) => countTaken(tx, event.id))).toBe(1);
  });

  it("second join by same user → ALREADY_APPLIED", async () => {
    const event = await makeEvent(await makeUser());
    const user = await makeUser();
    await join(user, event.id);
    await expect(join(user, event.id)).rejects.toMatchObject({
      code: "ALREADY_APPLIED",
    });
  });

  it("double click: two simultaneous joins by same user → one succeeds, one ALREADY_APPLIED", async () => {
    const event = await makeEvent(await makeUser());
    const user = await makeUser();
    const results = await Promise.allSettled([
      join(user, event.id),
      join(user, event.id),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find(
      (r) => r.status === "rejected",
    ) as PromiseRejectedResult;
    expect(rejected.reason).toMatchObject({ code: "ALREADY_APPLIED" });
  });

  it("join cancelled / hidden / started event → EVENT_NOT_OPEN", async () => {
    const org = await makeUser();
    const user = await makeUser();
    const cancelled = await makeEvent(org, { status: "CANCELLED" });
    const hidden = await makeEvent(org, { hiddenAt: new Date() });
    const started = await makeEvent(org, {
      startsAt: new Date(Date.now() - HOUR),
    });
    for (const e of [cancelled, hidden, started]) {
      await expect(join(user, e.id)).rejects.toMatchObject({
        code: "EVENT_NOT_OPEN",
      });
    }
  });

  it("unknown event → NOT_FOUND", async () => {
    await expect(join(await makeUser(), "nope")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("organizer joins own event → OWN_EVENT", async () => {
    const org = await makeUser();
    const event = await makeEvent(org);
    await expect(join(org, event.id)).rejects.toMatchObject({
      code: "OWN_EVENT",
    });
  });

  it("blocked user → USER_BLOCKED", async () => {
    const event = await makeEvent(await makeUser());
    const user = await makeUser();
    await prisma.user.update({
      where: { id: user.id },
      data: { status: "BLOCKED" },
    });
    await expect(join(user, event.id)).rejects.toMatchObject({
      code: "USER_BLOCKED",
    });
  });

  it("rejoin after USER_LEFT goes to end of queue", async () => {
    const event = await makeEvent(await makeUser(), { capacity: 1 });
    await join(await makeUser(), event.id);
    const leaver = await makeUser();
    const first = await join(leaver, event.id);
    const other = await join(await makeUser(), event.id);
    await prisma.application.update({
      where: { id: first.id },
      data: { status: "CANCELLED", cancelReason: "USER_LEFT" },
    });
    const again = await join(leaver, event.id);
    expect(again.id).toBe(first.id);
    expect(again.status).toBe("WAITLISTED");
    expect(again.cancelReason).toBeNull();
    expect(again.createdAt.getTime()).toBeGreaterThan(
      other.createdAt.getTime(),
    );
  });

  it("rejoin after REJECTED or REMOVED_BY_ORGANIZER → REAPPLY_FORBIDDEN", async () => {
    const event = await makeEvent(await makeUser());
    const a = await makeUser();
    const b = await makeUser();
    const appA = await join(a, event.id);
    const appB = await join(b, event.id);
    await prisma.application.update({
      where: { id: appA.id },
      data: { status: "REJECTED" },
    });
    await prisma.application.update({
      where: { id: appB.id },
      data: { status: "CANCELLED", cancelReason: "REMOVED_BY_ORGANIZER" },
    });
    await expect(join(a, event.id)).rejects.toMatchObject({
      code: "REAPPLY_FORBIDDEN",
    });
    await expect(join(b, event.id)).rejects.toMatchObject({
      code: "REAPPLY_FORBIDDEN",
    });
  });
});
