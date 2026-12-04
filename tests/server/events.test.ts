import { describe, expect, it } from "vitest";
import { join } from "@/server/applications/service";
import { prisma } from "@/server/db";
import type { EventInputRaw } from "@/server/events/schemas";
import {
  createEvent,
  getEventPage,
  listCatalog,
  updateEvent,
} from "@/server/events/service";
import { formatUah } from "@/lib/money";
import { makeCategory, makeEvent, makeUser } from "./helpers";

const DAY = 86_400_000;

async function input(
  over: Partial<EventInputRaw> = {},
): Promise<EventInputRaw> {
  const categoryId = over.categoryId ?? (await makeCategory()).id;
  return {
    title: "Настолки у Видри",
    description: "Граємо в Каркасон і Азул.",
    categoryId,
    date: "2027-12-18",
    startTime: "12:00",
    endTime: "15:00",
    format: "OFFLINE",
    city: "Київ",
    address: "вул. Хрещатик, 1",
    capacity: 6,
    priceUah: 0,
    confirmationMode: "AUTO",
    categoryFields: {},
    ...over,
  };
}

const updateFrom = (e: {
  title: string;
  description: string;
  categoryId: string;
  capacity: number;
  priceKop: number;
  confirmationMode: "AUTO" | "MANUAL";
}) => ({
  title: e.title,
  description: e.description,
  categoryId: e.categoryId,
  format: "OFFLINE" as const,
  city: "Київ",
  capacity: e.capacity,
  priceUah: e.priceKop / 100,
  confirmationMode: e.confirmationMode,
  categoryFields: {},
});

describe("money", () => {
  it("formats kopecks", () => {
    expect(formatUah(0)).toBe("Безкоштовно");
    expect(formatUah(45_000)).toBe("450 грн");
  });
});

describe("events", () => {
  it("create stores 12:00 Kyiv as 10:00Z in December", async () => {
    const org = await makeUser();
    const { eventIds } = await createEvent(org, await input());
    expect(eventIds).toHaveLength(1);
    const e = await prisma.event.findUniqueOrThrow({
      where: { id: eventIds[0] },
    });
    expect(e.startsAt.toISOString()).toBe("2027-12-18T10:00:00.000Z");
    expect(e.endsAt?.toISOString()).toBe("2027-12-18T13:00:00.000Z");
    expect(e.organizerId).toBe(org.id);
  });

  it("creates a weekly series as separate events", async () => {
    const org = await makeUser();
    const { eventIds } = await createEvent(
      org,
      await input({ series: { frequency: "WEEKLY", count: 3 } }),
    );
    expect(eventIds).toHaveLength(3);
    const events = await prisma.event.findMany({
      where: { id: { in: eventIds } },
      orderBy: { startsAt: "asc" },
    });
    expect(new Set(events.map((e) => e.seriesId)).size).toBe(1);
    expect(events[0].seriesId).not.toBeNull();
    expect(events[2].startsAt.toISOString()).toBe("2028-01-01T10:00:00.000Z");
  });

  it("required category field missing → VALIDATION", async () => {
    const cat = await makeCategory({
      fields: [
        { key: "game", label: "Гра", type: "text", required: true },
        {
          key: "level",
          label: "Рівень",
          type: "select",
          options: ["Новачки", "Досвідчені"],
        },
      ] as never,
    });
    const org = await makeUser();
    await expect(
      createEvent(org, await input({ categoryId: cat.id })),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(
      createEvent(
        org,
        await input({
          categoryId: cat.id,
          categoryFields: { game: "Азул", level: "Профі" },
        }),
      ),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    const ok = await createEvent(
      org,
      await input({
        categoryId: cat.id,
        categoryFields: { game: "Азул", level: "Новачки", junk: "x" },
      }),
    );
    const e = await prisma.event.findUniqueOrThrow({
      where: { id: ok.eventIds[0] },
    });
    expect(e.categoryFields).toEqual({ game: "Азул", level: "Новачки" });
  });

  it("past date → VALIDATION", async () => {
    await expect(
      createEvent(await makeUser(), await input({ date: "2020-01-01" })),
    ).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("price change after first application → FIELD_LOCKED", async () => {
    const org = await makeUser();
    const event = await makeEvent(org);
    await updateEvent(org, event.id, { ...updateFrom(event), priceUah: 100 });
    const changed = await prisma.event.findUniqueOrThrow({
      where: { id: event.id },
    });
    expect(changed.priceKop).toBe(10_000);
    await join(await makeUser(), event.id);
    await expect(
      updateEvent(org, event.id, { ...updateFrom(changed), priceUah: 200 }),
    ).rejects.toMatchObject({ code: "FIELD_LOCKED" });
    await expect(
      updateEvent(org, event.id, {
        ...updateFrom(changed),
        confirmationMode: "MANUAL",
      }),
    ).rejects.toMatchObject({ code: "FIELD_LOCKED" });
    await updateEvent(org, event.id, {
      ...updateFrom(changed),
      title: "Нова назва",
    });
  });

  it("only organizer may update", async () => {
    const event = await makeEvent(await makeUser());
    await expect(
      updateEvent(await makeUser(), event.id, updateFrom(event)),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("capacity below taken → CAPACITY_BELOW_TAKEN", async () => {
    const org = await makeUser();
    const event = await makeEvent(org, { capacity: 3 });
    await join(await makeUser(), event.id);
    await join(await makeUser(), event.id);
    await expect(
      updateEvent(org, event.id, { ...updateFrom(event), capacity: 1 }),
    ).rejects.toMatchObject({ code: "CAPACITY_BELOW_TAKEN" });
    await updateEvent(org, event.id, { ...updateFrom(event), capacity: 2 });
  });

  it("capacity increase promotes waitlist", async () => {
    const org = await makeUser();
    const event = await makeEvent(org, { capacity: 1 });
    await join(await makeUser(), event.id);
    const w1 = await join(await makeUser(), event.id);
    const w2 = await join(await makeUser(), event.id);
    const w3 = await join(await makeUser(), event.id);
    expect(w1.status).toBe("WAITLISTED");
    await updateEvent(org, event.id, { ...updateFrom(event), capacity: 3 });
    const statuses = await prisma.application.findMany({
      where: { id: { in: [w1.id, w2.id, w3.id] } },
      orderBy: { createdAt: "asc" },
    });
    expect(statuses.map((a) => a.status)).toEqual([
      "ACCEPTED",
      "ACCEPTED",
      "WAITLISTED",
    ]);
  });

  it("non-owner attaches event to community → FORBIDDEN", async () => {
    const owner = await makeUser();
    const cat = await makeCategory();
    const community = await prisma.community.create({
      data: {
        ownerId: owner.id,
        name: "Видри-настольщики",
        description: "Граємо щосуботи",
        categoryId: cat.id,
      },
    });
    await expect(
      createEvent(
        await makeUser(),
        await input({ categoryId: cat.id, communityId: community.id }),
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    const ok = await createEvent(
      owner,
      await input({ categoryId: cat.id, communityId: community.id }),
    );
    expect(ok.eventIds).toHaveLength(1);
  });

  it("catalog hides cancelled, hidden and past events; hasSeats filter works", async () => {
    const org = await makeUser();
    const visible = await makeEvent(org, { title: "Видима" });
    const full = await makeEvent(org, { title: "Повна", capacity: 1 });
    await join(await makeUser(), full.id);
    await makeEvent(org, { title: "Скасована", status: "CANCELLED" });
    await makeEvent(org, { title: "Прихована", hiddenAt: new Date() });
    await makeEvent(org, {
      title: "Минула",
      startsAt: new Date(Date.now() - DAY),
    });

    const all = await listCatalog({});
    expect(all.map((c) => c.title).sort()).toEqual(["Видима", "Повна"]);
    const fullCard = all.find((c) => c.id === full.id);
    expect(fullCard?.freeSeats).toBe(0);

    const withSeats = await listCatalog({ hasSeats: true });
    expect(withSeats.map((c) => c.id)).toEqual([visible.id]);
  });

  it("catalog filters by price and sorts cheapest first", async () => {
    const org = await makeUser();
    const free = await makeEvent(org, { priceKop: 0 });
    const cheap = await makeEvent(org, { priceKop: 10_000 });
    const pricey = await makeEvent(org, { priceKop: 50_000 });
    expect((await listCatalog({ freeOnly: true })).map((c) => c.id)).toEqual([
      free.id,
    ]);
    expect(
      (await listCatalog({ priceMin: 50, priceMax: 200 })).map((c) => c.id),
    ).toEqual([cheap.id]);
    expect((await listCatalog({ sort: "cheapest" })).map((c) => c.id)).toEqual([
      free.id,
      cheap.id,
      pricey.id,
    ]);
  });

  it("event page shows waitlist position and no contacts", async () => {
    const org = await makeUser({ phone: "+380501112233" });
    const event = await makeEvent(org, {
      capacity: 1,
      address: "вул. Секретна, 7",
    });
    await join(await makeUser(), event.id);
    await join(await makeUser(), event.id);
    const viewer = await makeUser();
    await join(viewer, event.id);
    const page = await getEventPage(event.id, viewer);
    expect(page.freeSeats).toBe(0);
    expect(page.myApplication?.status).toBe("WAITLISTED");
    expect(page.myApplication?.waitlistPosition).toBe(2);
    expect(JSON.stringify(page)).not.toContain("+380501112233");
    expect(page.address).toBeNull();
    expect((await getEventPage(event.id, org)).address).toBe(
      "вул. Секретна, 7",
    );
    const guest = await getEventPage(event.id, null);
    expect(guest.myApplication).toBeUndefined();
  });

  it("hidden event page → NOT_FOUND for others, visible to organizer", async () => {
    const org = await makeUser();
    const event = await makeEvent(org, { hiddenAt: new Date() });
    await expect(
      getEventPage(event.id, await makeUser()),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await getEventPage(event.id, org)).id).toBe(event.id);
  });
});
