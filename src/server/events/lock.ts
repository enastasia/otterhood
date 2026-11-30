import type { Event } from "@/generated/prisma/client";
import { prisma, type Tx } from "../db";
import { DomainError } from "../errors";

export async function lockEvent(tx: Tx, eventId: string): Promise<Event> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "Event" WHERE id = ${eventId} FOR UPDATE`;
  if (rows.length === 0) throw new DomainError("NOT_FOUND");
  return tx.event.findUniqueOrThrow({ where: { id: eventId } });
}

export async function countTaken(tx: Tx, eventId: string): Promise<number> {
  return tx.application.count({
    where: { eventId, status: { in: ["ACCEPTED", "AWAITING_PAYMENT"] } },
  });
}

export function withEventLock<T>(
  eventId: string,
  fn: (tx: Tx, event: Event) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(
    async (tx) => fn(tx, await lockEvent(tx, eventId)),
    {
      maxWait: 10_000,
      timeout: 15_000,
    },
  );
}
