import { describe, expect, it } from "vitest";
import { join, listMyApplications } from "@/server/applications/service";
import { prisma } from "@/server/db";
import {
  createEvent,
  kyivStart,
  listCatalog,
  listMyOrganizedEvents,
} from "@/server/events/service";
import { makeCategory, makeEvent, makeUser } from "./helpers";

const MIN = 60_000;

describe("impossible dates", () => {
  it("kyivStart rejects 31 February and 25:00 instead of rolling over", () => {
    expect(() => kyivStart("2027-02-31", "12:00")).toThrow(
      expect.objectContaining({ code: "VALIDATION" }),
    );
    expect(() => kyivStart("2027-04-31", "12:00")).toThrow(
      expect.objectContaining({ code: "VALIDATION" }),
    );
    expect(() => kyivStart("2027-03-10", "25:00")).toThrow(
      expect.objectContaining({ code: "VALIDATION" }),
    );
    expect(kyivStart("2027-02-28", "12:00").toISOString()).toBe(
      "2027-02-28T10:00:00.000Z",
    );
  });

  it("createEvent with 2027-02-31 → VALIDATION, nothing created", async () => {
    const org = await makeUser();
    await expect(
      createEvent(org, {
        title: "Лютнева подія",
        description: "Подія на неіснуючу дату",
        categoryId: (await makeCategory()).id,
        date: "2027-02-31",
        startTime: "12:00",
        format: "OFFLINE",
        city: "Київ",
        capacity: "5",
        priceUah: "0",
        confirmationMode: "AUTO",
        categoryFields: {},
      } as never),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    expect(await prisma.event.count()).toBe(0);
  });
});

describe("expired holds in lists", () => {
  it("catalog, my events and organizer list release expired holds", async () => {
    const org = await makeUser();
    const event = await makeEvent(org, { capacity: 1, priceKop: 10_000 });
    const user = await makeUser();
    const app = await join(user, event.id);
    expect(app.status).toBe("AWAITING_PAYMENT");
    const later = new Date(Date.now() + 31 * MIN);

    const card = (await listCatalog({}, later)).find((c) => c.id === event.id);
    expect(card?.freeSeats).toBe(1);
    expect(
      (await listCatalog({ hasSeats: true }, later)).map((c) => c.id),
    ).toContain(event.id);
    expect(
      (await prisma.application.findUniqueOrThrow({ where: { id: app.id } }))
        .status,
    ).toBe("CANCELLED");

    const row = (await listMyOrganizedEvents(org)).find(
      (r) => r.id === event.id,
    );
    expect(row?.taken).toBe(0);
    const mine = await listMyApplications(user, later);
    expect(mine.find((m) => m.id === app.id)?.status).toBe("CANCELLED");
  });

  it("organizer list alone also releases expired holds", async () => {
    const org = await makeUser();
    const event = await makeEvent(org, { capacity: 1, priceKop: 10_000 });
    await join(await makeUser(), event.id);
    await prisma.application.updateMany({
      where: { eventId: event.id },
      data: { holdExpiresAt: new Date(Date.now() - MIN) },
    });
    const row = (await listMyOrganizedEvents(org)).find(
      (r) => r.id === event.id,
    );
    expect(row?.taken).toBe(0);
  });
});
