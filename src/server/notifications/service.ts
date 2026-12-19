import { formatCardDate } from "@/lib/dates";
import { formatUah } from "@/lib/money";
import type { CurrentUser } from "../auth";
import { prisma, type Tx } from "../db";

export const NOTIFICATION_TYPES = [
  "APPLICATION_RECEIVED",
  "PARTICIPANT_JOINED",
  "WAITLIST_JOINED",
  "APPLICATION_ACCEPTED",
  "APPLICATION_REJECTED",
  "APPLICATION_RESTORED",
  "SEAT_FREED",
  "SEAT_FREED_PENDING",
  "HOLD_EXPIRED",
  "PAYMENT_RECEIVED",
  "EVENT_RESCHEDULED",
  "EVENT_CANCELLED",
  "REMOVED_BY_ORGANIZER",
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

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

export type NotificationView = {
  id: string;
  type: string;
  text: string;
  eventId: string | null;
  createdAt: Date;
  read: boolean;
};

const str = (v: unknown) => (typeof v === "string" ? v : "");
const date = (v: unknown) => {
  const d = typeof v === "string" ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? formatCardDate(d) : "";
};

export function notificationText(n: { type: string; data: unknown }): string {
  const d = (n.data && typeof n.data === "object" ? n.data : {}) as Record<
    string,
    unknown
  >;
  const title = `«${str(d.eventTitle) || "подія"}»`;
  switch (n.type) {
    case "APPLICATION_RECEIVED":
      return `Нова заявка на ${title} — перегляньте її в кабінеті події.`;
    case "PARTICIPANT_JOINED":
      return `Новий учасник на ${title}.`;
    case "WAITLIST_JOINED":
      return `Нова заявка на ${title} — вільних місць немає, тож людина в черзі.`;
    case "APPLICATION_ACCEPTED":
      return d.paymentRequired === true
        ? `Організатор підтвердив вашу заявку на ${title}. Оплатіть участь протягом 30 хвилин, інакше бронь зніметься.`
        : `Організатор підтвердив вашу заявку на ${title}.`;
    case "APPLICATION_REJECTED":
      return `Організатор не прийняв заявку на ${title}.`;
    case "APPLICATION_RESTORED":
      return `Організатор повернув вашу заявку на ${title} — вона знову в силі.`;
    case "SEAT_FREED":
      return `Звільнилося місце на ${title} — воно ваше! Якщо подія платна, оплатіть протягом 30 хвилин.`;
    case "SEAT_FREED_PENDING":
      return `Звільнилося місце на ${title} — вашу заявку передано організатору на підтвердження.`;
    case "HOLD_EXPIRED":
      return `Час на оплату ${title} минув, бронь знято. Можна записатися знову, якщо будуть місця.`;
    case "PAYMENT_RECEIVED":
      return `Оплату ${typeof d.amountKop === "number" ? formatUah(d.amountKop) + " " : ""}за ${title} отримано. Ви йдете!`;
    case "EVENT_RESCHEDULED": {
      const from = date(d.previousStartsAt);
      const to = date(d.startsAt);
      return `${title} перенесено${from ? ` з ${from}` : ""}${to ? ` на ${to}` : ""}. Підтвердіть, чи прийдете.`;
    }
    case "EVENT_CANCELLED":
      return `${title} скасовано${str(d.reason) ? `: ${str(d.reason)}` : ""}. Оплачені кошти повернуто.`;
    case "REMOVED_BY_ORGANIZER":
      return `Організатор прибрав вас зі списку учасників ${title}. Оплачені кошти повернуто.`;
    default:
      return `Оновлення щодо ${title}.`;
  }
}

export async function listNotifications(
  user: CurrentUser,
  take = 50,
): Promise<NotificationView[]> {
  const rows = await prisma.notification.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take,
  });
  return rows.map((n) => ({
    id: n.id,
    type: n.type,
    text: notificationText(n),
    eventId: n.eventId,
    createdAt: n.createdAt,
    read: n.readAt !== null,
  }));
}

export function unreadCount(user: CurrentUser): Promise<number> {
  return prisma.notification.count({
    where: { userId: user.id, readAt: null },
  });
}

export async function markRead(
  user: CurrentUser,
  notificationId: string,
  now: Date = new Date(),
): Promise<void> {
  await prisma.notification.updateMany({
    where: { id: notificationId, userId: user.id, readAt: null },
    data: { readAt: now },
  });
}

export async function markAllRead(
  user: CurrentUser,
  now: Date = new Date(),
): Promise<void> {
  await prisma.notification.updateMany({
    where: { userId: user.id, readAt: null },
    data: { readAt: now },
  });
}
