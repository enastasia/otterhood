import type { Tx } from "../db";

export type NotificationType =
  | "APPLICATION_RECEIVED"
  | "APPLICATION_ACCEPTED"
  | "APPLICATION_REJECTED"
  | "SEAT_FREED"
  | "PAYMENT_RECEIVED"
  | "EVENT_RESCHEDULED"
  | "EVENT_CANCELLED"
  | "REMOVED_BY_ORGANIZER";

export async function notify(
  tx: Tx,
  userId: string,
  type: NotificationType,
  data: Record<string, unknown>,
  eventId?: string,
): Promise<void> {
  await tx.notification.create({
    data: { userId, type, data: data as never, eventId },
  });
}
