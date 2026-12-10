import { describe, expect, it } from "vitest";
import {
  approve,
  cancelOwn,
  join,
  releaseExpiredHolds,
} from "@/server/applications/service";
import { prisma } from "@/server/db";
import { notificationText } from "@/server/notifications/service";
import { safeNext } from "@/lib/safe-next";
import { makeEvent, makeUser } from "./helpers";

const status = async (id: string) =>
  (await prisma.application.findUniqueOrThrow({ where: { id } })).status;

describe("final review fixes", () => {
  it("MANUAL: a new applicant does not jump ahead of the waitlist", async () => {
    const org = await makeUser();
    const event = await makeEvent(org, {
      capacity: 2,
      confirmationMode: "MANUAL",
    });
    const a = await join(await makeUser(), event.id);
    const b = await join(await makeUser(), event.id);
    const c = await join(await makeUser(), event.id);
    await approve(org, a.id);
    await approve(org, b.id);
    expect(await status(c.id)).toBe("PENDING");
    const dUser = await makeUser();
    const d = await join(dUser, event.id);
    expect(d.status).toBe("WAITLISTED");
    await cancelOwn(
      await prisma.user
        .findUniqueOrThrow({ where: { id: a.userId } })
        .then((u) => ({ id: u.id, role: u.role, status: u.status })),
      a.id,
    );
    const e = await join(await makeUser(), event.id);
    expect(e.status).toBe("WAITLISTED");
    const waiting = await prisma.application.findMany({
      where: { eventId: event.id, status: "WAITLISTED" },
      orderBy: { createdAt: "asc" },
    });
    expect(waiting.map((w) => w.id)).toEqual([d.id, e.id]);
  });

  it("MANUAL promotion tells the person the application went to the organizer", async () => {
    const org = await makeUser();
    const event = await makeEvent(org, {
      capacity: 1,
      confirmationMode: "MANUAL",
    });
    const aUser = await makeUser();
    const a = await join(aUser, event.id);
    await approve(org, a.id);
    const b = await join(await makeUser(), event.id);
    expect(b.status).toBe("WAITLISTED");
    await cancelOwn(aUser, a.id);
    expect(await status(b.id)).toBe("PENDING");
    const n = await prisma.notification.findFirstOrThrow({
      where: { userId: b.userId, eventId: event.id },
      orderBy: { createdAt: "desc" },
    });
    expect(n.type).toBe("SEAT_FREED_PENDING");
    expect(notificationText(n)).toContain("організатор");
    expect(notificationText(n)).not.toContain("воно ваше");
  });

  it("paid approval mentions the payment deadline; an expired hold notifies the user", async () => {
    const org = await makeUser();
    const event = await makeEvent(org, {
      capacity: 2,
      priceKop: 30_000,
      confirmationMode: "MANUAL",
    });
    const user = await makeUser();
    const app = await join(user, event.id);
    await approve(org, app.id);
    const accepted = await prisma.notification.findFirstOrThrow({
      where: { userId: user.id, type: "APPLICATION_ACCEPTED" },
    });
    expect(notificationText(accepted)).toContain("30 хвилин");

    await releaseExpiredHolds(event.id, new Date(Date.now() + 31 * 60_000));
    expect(await status(app.id)).toBe("CANCELLED");
    const expired = await prisma.notification.findFirstOrThrow({
      where: { userId: user.id, type: "HOLD_EXPIRED" },
    });
    expect(notificationText(expired)).toContain("оплат");
  });

  it("safeNext rejects backslash tricks that browsers treat as another host", () => {
    expect(safeNext("/\\evil.com")).toBe("/me");
    expect(safeNext("/\\/evil.com")).toBe("/me");
    expect(safeNext("//evil.com")).toBe("/me");
    expect(safeNext("/events?when=week")).toBe("/events?when=week");
  });
});
