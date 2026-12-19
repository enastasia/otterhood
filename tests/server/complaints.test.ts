import { describe, expect, it } from "vitest";
import { join } from "@/server/applications/service";
import {
  blockUser,
  createComplaint,
  dismissComplaint,
  hideEvent,
  listAdminActions,
  listComplaints,
  unblockUser,
} from "@/server/complaints/service";
import { prisma } from "@/server/db";
import { getEventPage, listCatalog } from "@/server/events/service";
import { makeEvent, makeUser } from "./helpers";

const DAY = 86_400_000;

const makeAdmin = () => makeUser({ role: "ADMIN" });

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

async function eventComplaint(eventId: string) {
  const reporter = await makeUser();
  await createComplaint(reporter, {
    targetType: "EVENT",
    eventId,
    reason: "Шахрайство або оплата поза сайтом",
  });
  return prisma.complaint.findFirstOrThrow({ where: { eventId } });
}

describe("complaints", () => {
  it("createComplaint validates target and reason", async () => {
    const user = await makeUser();
    await expect(
      createComplaint(user, { targetType: "EVENT", reason: "Інше" }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(
      createComplaint(user, {
        targetType: "USER",
        targetUserId: user.id,
        reason: "Інше",
      }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    const event = await makeEvent(await makeUser());
    await createComplaint(user, {
      targetType: "EVENT",
      eventId: event.id,
      reason: "Інше: щось дивне",
    });
    expect(await prisma.complaint.count({ where: { eventId: event.id } })).toBe(
      1,
    );
  });

  it("non-admin → FORBIDDEN", async () => {
    const event = await makeEvent(await makeUser());
    const c = await eventComplaint(event.id);
    const user = await makeUser();
    await expect(hideEvent(user, c.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(blockUser(user, c.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(dismissComplaint(user, c.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(listComplaints(user, "OPEN")).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("hideEvent refunds paid participants and hides from catalog", async () => {
    const org = await makeUser();
    const event = await makeEvent(org, {
      priceKop: 10_000,
      title: "Заробіток за 1 вечір",
    });
    const paid = await join(await makeUser(), event.id);
    await markPaid(paid.id);
    const c = await eventComplaint(event.id);
    const admin = await makeAdmin();

    await hideEvent(admin, c.id);

    const e = await prisma.event.findUniqueOrThrow({ where: { id: event.id } });
    expect(e.hiddenAt).not.toBeNull();
    expect(e.status).toBe("CANCELLED");
    const pay = await prisma.payment.findFirstOrThrow({
      where: { applicationId: paid.id },
    });
    expect(pay.status).toBe("REFUNDED");
    const catalog = await listCatalog({ q: "Заробіток" });
    expect(catalog.find((x) => x.id === event.id)).toBeUndefined();
    const done = await prisma.complaint.findUniqueOrThrow({
      where: { id: c.id },
    });
    expect(done.status).toBe("RESOLVED");
    expect(done.resolvedById).toBe(admin.id);
  });

  it("blockUser deletes sessions, cancels his future events and his applications, frees seats", async () => {
    const bad = await makeUser();
    await prisma.session.create({
      data: {
        token: `t-${Date.now()}`,
        userId: bad.id,
        expiresAt: new Date(Date.now() + DAY),
      },
    });
    const own = await makeEvent(bad);
    const fan = await join(await makeUser(), own.id);
    const past = await makeEvent(bad, {
      startsAt: new Date(Date.now() - DAY),
    });

    const other = await makeEvent(await makeUser(), { capacity: 1 });
    const badApp = await join(bad, other.id);
    const waiting = await join(await makeUser(), other.id);
    expect(waiting.status).toBe("WAITLISTED");

    const reporter = await makeUser();
    await createComplaint(reporter, {
      targetType: "USER",
      targetUserId: bad.id,
      reason: "Образлива поведінка",
    });
    const c = await prisma.complaint.findFirstOrThrow({
      where: { targetUserId: bad.id },
    });
    const admin = await makeAdmin();
    await blockUser(admin, c.id);

    const u = await prisma.user.findUniqueOrThrow({ where: { id: bad.id } });
    expect(u.status).toBe("BLOCKED");
    expect(await prisma.session.count({ where: { userId: bad.id } })).toBe(0);
    expect(
      (await prisma.event.findUniqueOrThrow({ where: { id: own.id } })).status,
    ).toBe("CANCELLED");
    expect(
      (await prisma.event.findUniqueOrThrow({ where: { id: past.id } })).status,
    ).toBe("ACTIVE");
    expect(
      (await prisma.application.findUniqueOrThrow({ where: { id: fan.id } }))
        .cancelReason,
    ).toBe("EVENT_CANCELLED");
    expect(
      (await prisma.application.findUniqueOrThrow({ where: { id: badApp.id } }))
        .status,
    ).toBe("CANCELLED");
    expect(
      (
        await prisma.application.findUniqueOrThrow({
          where: { id: waiting.id },
        })
      ).status,
    ).toBe("ACCEPTED");
  });

  it("events of a blocked organizer: planned ones close, past ones stay", async () => {
    const bad = await makeUser();
    const planned = await makeEvent(bad);
    const past = await makeEvent(bad, {
      startsAt: new Date(Date.now() - DAY),
    });
    const fan = await makeUser();
    await join(fan, planned.id);
    const admin = await makeAdmin();
    await blockUser(admin, (await eventComplaint(planned.id)).id);

    await expect(getEventPage(planned.id, null)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(
      getEventPage(planned.id, await makeUser()),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await getEventPage(planned.id, fan)).status).toBe("CANCELLED");
    expect((await getEventPage(planned.id, admin)).id).toBe(planned.id);
    expect((await getEventPage(past.id, null)).id).toBe(past.id);
  });

  it("unblockUser gives access back once and is logged", async () => {
    const bad = await makeUser();
    const event = await makeEvent(bad);
    const admin = await makeAdmin();
    await blockUser(admin, (await eventComplaint(event.id)).id);
    const [row] = await listComplaints(admin, "RESOLVED");
    expect(row.unblockTarget?.id).toBe(bad.id);
    expect(row.unblockedAt).toBeNull();

    await expect(unblockUser(bad, bad.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await unblockUser(admin, bad.id);
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: bad.id } })).status,
    ).toBe("ACTIVE");
    const [after] = await listComplaints(admin, "RESOLVED");
    expect(after.unblockTarget).toBeNull();
    expect(after.unblockedAt).toBeInstanceOf(Date);
    expect((await listAdminActions(admin)).map((l) => l.action)).toContain(
      "UNBLOCK_USER",
    );
    await expect(unblockUser(admin, bad.id)).rejects.toMatchObject({
      code: "INVALID_STATE",
    });
  });

  it("each action writes AdminAction", async () => {
    const admin = await makeAdmin();
    const e1 = await makeEvent(await makeUser());
    const e2 = await makeEvent(await makeUser());
    await hideEvent(admin, (await eventComplaint(e1.id)).id);
    const c2 = await eventComplaint(e2.id);
    await dismissComplaint(admin, c2.id);
    expect(
      (await prisma.complaint.findUniqueOrThrow({ where: { id: c2.id } }))
        .status,
    ).toBe("DISMISSED");
    const log = await listAdminActions(admin);
    expect(log.map((l) => l.action).sort()).toEqual([
      "DISMISS_COMPLAINT",
      "HIDE_EVENT",
    ]);
    const open = await listComplaints(admin, "OPEN");
    expect(open).toHaveLength(0);
    const resolved = await listComplaints(admin, "RESOLVED");
    expect(resolved).toHaveLength(1);
    await expect(hideEvent(admin, c2.id)).rejects.toMatchObject({
      code: "INVALID_STATE",
    });
  });
});
