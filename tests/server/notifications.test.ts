import { describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import {
  listNotifications,
  markAllRead,
  markRead,
  notificationText,
  NOTIFICATION_TYPES,
  unreadCount,
} from "@/server/notifications/service";
import { makeEvent, makeUser } from "./helpers";

describe("notifications", () => {
  it("markAllRead → unreadCount 0, only own notifications touched", async () => {
    const me = await makeUser();
    const other = await makeUser();
    const event = await makeEvent(await makeUser());
    for (const userId of [me.id, me.id, other.id]) {
      await prisma.notification.create({
        data: {
          userId,
          type: "SEAT_FREED",
          data: { eventTitle: "Настолки" },
          eventId: event.id,
        },
      });
    }
    expect(await unreadCount(me)).toBe(2);
    expect(await listNotifications(me)).toHaveLength(2);
    await markAllRead(me);
    expect(await unreadCount(me)).toBe(0);
    expect(await unreadCount(other)).toBe(1);
  });

  it("markRead touches only the opened notification and only its owner", async () => {
    const me = await makeUser();
    const create = () =>
      prisma.notification.create({
        data: { userId: me.id, type: "SEAT_FREED" },
      });
    const opened = await create();
    await create();
    await listNotifications(me);
    expect(await unreadCount(me)).toBe(2);
    await markRead(await makeUser(), opened.id);
    expect(await unreadCount(me)).toBe(2);
    await markRead(me, opened.id);
    expect(await unreadCount(me)).toBe(1);
  });

  it("notificationText covers every NotificationType", () => {
    for (const type of NOTIFICATION_TYPES) {
      const text = notificationText({
        type,
        data: {
          eventTitle: "Настолки",
          reason: "Захворів ведучий",
          previousStartsAt: "2026-12-19T10:00:00.000Z",
          startsAt: "2026-12-26T10:00:00.000Z",
          amountKop: 15000,
        },
      });
      expect(text.length).toBeGreaterThan(10);
      expect(text).toContain("Настолки");
    }
    expect(
      notificationText({ type: "SOMETHING_NEW", data: {} }).length,
    ).toBeGreaterThan(0);
  });
});
