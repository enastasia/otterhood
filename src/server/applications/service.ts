import { randomUUID } from "node:crypto";
import {
  Prisma,
  type Application,
  type ApplicationStatus,
  type Event,
} from "@/generated/prisma/client";
import type { CurrentUser } from "../auth";
import { prisma, type Tx } from "../db";
import { DomainError } from "../errors";
import { countTaken, withEventLock } from "../events/lock";
import { notify } from "../notifications/service";
import { refundIfPaid } from "../payments/service";

const HOLD_MS = 30 * 60_000;
const ACTIVE: ApplicationStatus[] = [
  "PENDING",
  "WAITLISTED",
  "AWAITING_PAYMENT",
  "ACCEPTED",
];

export async function allocate(
  tx: Tx,
  event: Event,
  applicationId: string,
  now: Date = new Date(),
): Promise<ApplicationStatus> {
  if (event.confirmationMode === "MANUAL") {
    const app = await tx.application.update({
      where: { id: applicationId },
      data: { status: "PENDING", statusChangedAt: now },
    });
    await notify(
      tx,
      event.organizerId,
      "APPLICATION_RECEIVED",
      { applicationId, eventTitle: event.title },
      event.id,
    );
    return app.status;
  }
  const status = await confirmSeat(tx, event, applicationId, now);
  if (status === "ACCEPTED") {
    await notify(
      tx,
      event.organizerId,
      "PARTICIPANT_JOINED",
      { applicationId, eventTitle: event.title },
      event.id,
    );
  }
  return status;
}

export async function confirmSeat(
  tx: Tx,
  event: Event,
  applicationId: string,
  now: Date = new Date(),
): Promise<ApplicationStatus> {
  if (event.priceKop === 0) {
    await tx.application.update({
      where: { id: applicationId },
      data: { status: "ACCEPTED", statusChangedAt: now, holdExpiresAt: null },
    });
    return "ACCEPTED";
  }
  await tx.application.update({
    where: { id: applicationId },
    data: {
      status: "AWAITING_PAYMENT",
      statusChangedAt: now,
      holdExpiresAt: new Date(now.getTime() + HOLD_MS),
    },
  });
  await tx.payment.create({
    data: {
      applicationId,
      amountKop: event.priceKop,
      currency: "UAH",
      status: "PENDING",
      provider: "mock",
      providerRef: `mock_${randomUUID()}`,
    },
  });
  return "AWAITING_PAYMENT";
}

export async function join(
  user: CurrentUser,
  eventId: string,
  now: Date = new Date(),
): Promise<Application> {
  try {
    return await withEventLock(eventId, async (tx, event) => {
      if (
        event.status !== "ACTIVE" ||
        event.hiddenAt !== null ||
        event.startsAt <= now
      ) {
        throw new DomainError("EVENT_NOT_OPEN");
      }
      if (event.organizerId === user.id) throw new DomainError("OWN_EVENT");
      await releaseExpiredHoldsTx(tx, event, now);
      const me = await tx.user.findUnique({
        where: { id: user.id },
        select: { status: true },
      });
      if (!me) throw new DomainError("UNAUTHENTICATED");
      if (me.status === "BLOCKED") throw new DomainError("USER_BLOCKED");

      const existing = await tx.application.findUnique({
        where: { eventId_userId: { eventId, userId: user.id } },
      });
      let applicationId: string;
      if (existing) {
        if (ACTIVE.includes(existing.status))
          throw new DomainError("ALREADY_APPLIED");
        if (
          existing.status === "REJECTED" ||
          existing.cancelReason !== "USER_LEFT"
        ) {
          throw new DomainError("REAPPLY_FORBIDDEN");
        }
        const reset = await tx.application.update({
          where: { id: existing.id },
          data: {
            status: "WAITLISTED",
            cancelReason: null,
            createdAt: now,
            statusChangedAt: now,
            reconfirmRequired: false,
            holdExpiresAt: null,
          },
        });
        applicationId = reset.id;
      } else {
        const created = await tx.application.create({
          data: {
            eventId,
            userId: user.id,
            status: "WAITLISTED",
            createdAt: now,
            statusChangedAt: now,
          },
        });
        applicationId = created.id;
      }

      const ahead = await tx.application.count({
        where: { eventId, status: "WAITLISTED", id: { not: applicationId } },
      });
      if (ahead === 0 && (await countTaken(tx, eventId)) < event.capacity) {
        await allocate(tx, event, applicationId, now);
      } else {
        await notify(
          tx,
          event.organizerId,
          "WAITLIST_JOINED",
          { applicationId, eventTitle: event.title },
          event.id,
        );
      }
      return tx.application.findUniqueOrThrow({ where: { id: applicationId } });
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      throw new DomainError("ALREADY_APPLIED");
    }
    throw err;
  }
}

export type CancelReasonCode =
  "USER_LEFT" | "REMOVED_BY_ORGANIZER" | "EVENT_CANCELLED";

export async function cancelApplicationTx(
  tx: Tx,
  app: Application,
  reason: CancelReasonCode,
  now: Date = new Date(),
): Promise<void> {
  await tx.application.update({
    where: { id: app.id },
    data: {
      status: "CANCELLED",
      cancelReason: reason,
      statusChangedAt: now,
      reconfirmRequired: false,
      holdExpiresAt: null,
    },
  });
  await refundIfPaid(tx, app.id, reason, now);
}

export async function promoteNext(
  tx: Tx,
  event: Event,
  now: Date = new Date(),
): Promise<void> {
  for (;;) {
    const taken = await countTaken(tx, event.id);
    const reserved =
      event.confirmationMode === "MANUAL"
        ? await tx.application.count({
            where: { eventId: event.id, status: "PENDING" },
          })
        : 0;
    if (taken + reserved >= event.capacity) return;
    const next = await tx.application.findFirst({
      where: { eventId: event.id, status: "WAITLISTED" },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    if (!next) return;
    const st = await allocate(tx, event, next.id, now);
    await notify(
      tx,
      next.userId,
      st === "PENDING" ? "SEAT_FREED_PENDING" : "SEAT_FREED",
      { eventTitle: event.title },
      event.id,
    );
  }
}

async function withApplication<T>(
  applicationId: string,
  fn: (tx: Tx, event: Event, app: Application) => Promise<T>,
): Promise<T> {
  const found = await prisma.application.findUnique({
    where: { id: applicationId },
    select: { eventId: true },
  });
  if (!found) throw new DomainError("NOT_FOUND");
  return withEventLock(found.eventId, async (tx, event) => {
    const app = await tx.application.findUniqueOrThrow({
      where: { id: applicationId },
    });
    return fn(tx, event, app);
  });
}

function assertOrganizer(user: CurrentUser, event: Event) {
  if (event.organizerId !== user.id) throw new DomainError("FORBIDDEN");
}

export async function cancelOwn(
  user: CurrentUser,
  applicationId: string,
  now: Date = new Date(),
): Promise<void> {
  await withApplication(applicationId, async (tx, event, app) => {
    if (app.userId !== user.id) throw new DomainError("FORBIDDEN");
    if (!ACTIVE.includes(app.status)) throw new DomainError("INVALID_STATE");
    if (event.startsAt <= now) {
      throw new DomainError("INVALID_STATE", "Event already started", {
        messageUk: "Подія вже почалася — відмовитися від участі не можна",
      });
    }
    await cancelApplicationTx(tx, app, "USER_LEFT", now);
    await promoteNext(tx, event, now);
  });
}

export async function removeByOrganizer(
  user: CurrentUser,
  applicationId: string,
  now: Date = new Date(),
): Promise<void> {
  await withApplication(applicationId, async (tx, event, app) => {
    assertOrganizer(user, event);
    if (!ACTIVE.includes(app.status)) throw new DomainError("INVALID_STATE");
    await cancelApplicationTx(tx, app, "REMOVED_BY_ORGANIZER", now);
    await notify(
      tx,
      app.userId,
      "REMOVED_BY_ORGANIZER",
      { eventTitle: event.title },
      event.id,
    );
    await promoteNext(tx, event, now);
  });
}

export async function approve(
  user: CurrentUser,
  applicationId: string,
  now: Date = new Date(),
): Promise<void> {
  await withApplication(applicationId, async (tx, event, app) => {
    assertOrganizer(user, event);
    if (app.status !== "PENDING") throw new DomainError("INVALID_STATE");
    if ((await countTaken(tx, event.id)) >= event.capacity) {
      throw new DomainError("NO_FREE_SEATS");
    }
    await confirmSeat(tx, event, app.id, now);
    await notify(
      tx,
      app.userId,
      "APPLICATION_ACCEPTED",
      { eventTitle: event.title, paymentRequired: event.priceKop > 0 },
      event.id,
    );
  });
}

export async function reject(
  user: CurrentUser,
  applicationId: string,
  now: Date = new Date(),
): Promise<void> {
  await withApplication(applicationId, async (tx, event, app) => {
    assertOrganizer(user, event);
    if (app.status !== "PENDING" && app.status !== "WAITLISTED") {
      throw new DomainError("INVALID_STATE");
    }
    await tx.application.update({
      where: { id: app.id },
      data: { status: "REJECTED", statusChangedAt: now },
    });
    await notify(
      tx,
      app.userId,
      "APPLICATION_REJECTED",
      { eventTitle: event.title },
      event.id,
    );
    await promoteNext(tx, event, now);
  });
}

export async function restoreByOrganizer(
  user: CurrentUser,
  applicationId: string,
  now: Date = new Date(),
): Promise<void> {
  await withApplication(applicationId, async (tx, event, app) => {
    assertOrganizer(user, event);
    const turnedDown =
      app.status === "REJECTED" ||
      (app.status === "CANCELLED" &&
        app.cancelReason === "REMOVED_BY_ORGANIZER");
    if (!turnedDown || event.status !== "ACTIVE" || event.startsAt <= now) {
      throw new DomainError("INVALID_STATE");
    }
    const person = await tx.user.findUniqueOrThrow({
      where: { id: app.userId },
      select: { status: true },
    });
    if (person.status === "BLOCKED") {
      throw new DomainError("INVALID_STATE", "Applicant is blocked", {
        messageUk: "Акаунт цього користувача заблоковано",
      });
    }
    await tx.application.update({
      where: { id: app.id },
      data: {
        status: event.confirmationMode === "MANUAL" ? "PENDING" : "WAITLISTED",
        cancelReason: null,
        statusChangedAt: now,
        reconfirmRequired: false,
        holdExpiresAt: null,
      },
    });
    await notify(
      tx,
      app.userId,
      "APPLICATION_RESTORED",
      { eventTitle: event.title },
      event.id,
    );
    await promoteNext(tx, event, now);
  });
}

export async function eventIdOfApplication(
  applicationId: string,
): Promise<string | null> {
  const app = await prisma.application.findUnique({
    where: { id: applicationId },
    select: { eventId: true },
  });
  return app?.eventId ?? null;
}

export async function reconfirm(
  user: CurrentUser,
  applicationId: string,
  going: boolean,
  now: Date = new Date(),
): Promise<void> {
  if (!going) return cancelOwn(user, applicationId, now);
  await withApplication(applicationId, async (tx, _event, app) => {
    if (app.userId !== user.id) throw new DomainError("FORBIDDEN");
    if (!ACTIVE.includes(app.status)) throw new DomainError("INVALID_STATE");
    await tx.application.update({
      where: { id: app.id },
      data: { reconfirmRequired: false },
    });
  });
}

export async function releaseExpiredHoldsTx(
  tx: Tx,
  event: Event,
  now: Date = new Date(),
): Promise<number> {
  const expired = await tx.application.findMany({
    where: {
      eventId: event.id,
      status: "AWAITING_PAYMENT",
      holdExpiresAt: { lt: now },
    },
  });
  for (const app of expired) {
    await cancelApplicationTx(tx, app, "USER_LEFT", now);
    await notify(
      tx,
      app.userId,
      "HOLD_EXPIRED",
      { eventTitle: event.title },
      event.id,
    );
  }
  if (expired.length) await promoteNext(tx, event, now);
  return expired.length;
}

export async function releaseExpiredHolds(
  eventId: string,
  now: Date = new Date(),
): Promise<number> {
  const any = await prisma.application.count({
    where: { eventId, status: "AWAITING_PAYMENT", holdExpiresAt: { lt: now } },
  });
  if (!any) return 0;
  return withEventLock(eventId, (tx, event) =>
    releaseExpiredHoldsTx(tx, event, now),
  );
}

export type MyApplicationRow = {
  id: string;
  status: ApplicationStatus;
  cancelReason: string | null;
  reconfirmRequired: boolean;
  holdExpiresAt: Date | null;
  present: boolean | null;
  event: {
    id: string;
    title: string;
    startsAt: Date;
    format: "OFFLINE" | "ONLINE";
    city: string | null;
    priceKop: number;
    status: "ACTIVE" | "CANCELLED";
    categoryName: string;
    categorySortOrder: number;
  };
};

export async function listMyApplications(
  user: CurrentUser,
  now: Date = new Date(),
): Promise<MyApplicationRow[]> {
  await releaseExpiredHoldsWhere({ userId: user.id }, now);
  const rows = await prisma.application.findMany({
    where: { userId: user.id },
    include: {
      attendance: { select: { present: true } },
      event: {
        select: {
          id: true,
          title: true,
          startsAt: true,
          format: true,
          city: true,
          priceKop: true,
          status: true,
          category: { select: { name: true, sortOrder: true } },
        },
      },
    },
    orderBy: { event: { startsAt: "asc" } },
  });
  return rows.map((a) => ({
    id: a.id,
    status: a.status,
    cancelReason: a.cancelReason,
    reconfirmRequired: a.reconfirmRequired,
    holdExpiresAt: a.holdExpiresAt,
    present: a.attendance?.present ?? null,
    event: {
      id: a.event.id,
      title: a.event.title,
      startsAt: a.event.startsAt,
      format: a.event.format,
      city: a.event.city,
      priceKop: a.event.priceKop,
      status: a.event.status,
      categoryName: a.event.category.name,
      categorySortOrder: a.event.category.sortOrder,
    },
  }));
}

export async function releaseExpiredHoldsWhere(
  where: Prisma.ApplicationWhereInput = {},
  now: Date = new Date(),
): Promise<void> {
  const rows = await prisma.application.findMany({
    where: { ...where, status: "AWAITING_PAYMENT", holdExpiresAt: { lt: now } },
    select: { eventId: true },
    distinct: ["eventId"],
  });
  for (const { eventId } of rows) await releaseExpiredHolds(eventId, now);
}
