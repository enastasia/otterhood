import { describe, expect, it } from "vitest";
import {
  approve,
  join,
  reject,
  removeByOrganizer,
  restoreByOrganizer,
} from "@/server/applications/service";
import { prisma } from "@/server/db";
import { makeEvent, makeUser } from "./helpers";

const statusOf = async (id: string) =>
  (await prisma.application.findUniqueOrThrow({ where: { id } })).status;

describe("restoreByOrganizer", () => {
  it("MANUAL: a rejected application can be reviewed again", async () => {
    const org = await makeUser();
    const event = await makeEvent(org, { confirmationMode: "MANUAL" });
    const person = await makeUser();
    const app = await join(person, event.id);
    await reject(org, app.id);
    await restoreByOrganizer(org, app.id);
    expect(await statusOf(app.id)).toBe("PENDING");
    expect(
      await prisma.notification.count({
        where: { userId: person.id, type: "APPLICATION_RESTORED" },
      }),
    ).toBe(1);
    await approve(org, app.id);
    expect(await statusOf(app.id)).toBe("ACCEPTED");
  });

  it("AUTO: a removed person gets a free seat or goes first in the queue", async () => {
    const org = await makeUser();
    const event = await makeEvent(org, { capacity: 1 });
    const app = await join(await makeUser(), event.id);
    await removeByOrganizer(org, app.id);
    await restoreByOrganizer(org, app.id);
    expect(await statusOf(app.id)).toBe("ACCEPTED");

    await removeByOrganizer(org, app.id);
    await join(await makeUser(), event.id);
    await restoreByOrganizer(org, app.id);
    expect(await statusOf(app.id)).toBe("WAITLISTED");
  });

  it("paid event: a removed person has to pay again", async () => {
    const org = await makeUser();
    const event = await makeEvent(org, { priceKop: 10_000 });
    const app = await join(await makeUser(), event.id);
    await removeByOrganizer(org, app.id);
    await restoreByOrganizer(org, app.id);
    expect(await statusOf(app.id)).toBe("AWAITING_PAYMENT");
  });

  it("refuses strangers, active applications, blocked people and past events", async () => {
    const org = await makeUser();
    const event = await makeEvent(org, { confirmationMode: "MANUAL" });
    const person = await makeUser();
    const app = await join(person, event.id);
    await expect(restoreByOrganizer(org, app.id)).rejects.toMatchObject({
      code: "INVALID_STATE",
    });
    await reject(org, app.id);
    await expect(
      restoreByOrganizer(await makeUser(), app.id),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      restoreByOrganizer(org, app.id, event.startsAt),
    ).rejects.toMatchObject({ code: "INVALID_STATE" });
    await prisma.user.update({
      where: { id: person.id },
      data: { status: "BLOCKED" },
    });
    await expect(restoreByOrganizer(org, app.id)).rejects.toMatchObject({
      code: "INVALID_STATE",
    });
  });
});
