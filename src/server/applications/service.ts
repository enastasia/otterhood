import { randomUUID } from "node:crypto";
import {
  Prisma,
  type Application,
  type ApplicationStatus,
  type Event,
} from "@/generated/prisma/client";
import type { CurrentUser } from "../auth";
import type { Tx } from "../db";
import { DomainError } from "../errors";
import { countTaken, withEventLock } from "../events/lock";
import { notify } from "../notifications/service";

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
  return confirmSeat(tx, event, applicationId, now);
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

      if ((await countTaken(tx, eventId)) < event.capacity) {
        await allocate(tx, event, applicationId, now);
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
