import { describe, expect, it } from "vitest";
import { prisma } from "@/server/db";

async function base() {
  const user = await prisma.user.create({
    data: {
      name: "Оля К",
      firstName: "Оля",
      lastName: "К",
      email: `u${Date.now()}@test.local`,
    },
  });
  const category = await prisma.category.create({
    data: { slug: `c${Date.now()}`, name: "Настільні ігри" },
  });
  return {
    organizerId: user.id,
    categoryId: category.id,
    title: "Подія",
    description: "Опис",
    startsAt: new Date(Date.now() + 7 * 86_400_000),
    format: "OFFLINE" as const,
    capacity: 5,
    priceKop: 0,
  };
}

describe("schema CHECK constraints", () => {
  it("rejects capacity 0 and negative price", async () => {
    const data = await base();
    await expect(
      prisma.event.create({ data: { ...data, capacity: 0 } }),
    ).rejects.toThrow();
    await expect(
      prisma.event.create({ data: { ...data, priceKop: -1 } }),
    ).rejects.toThrow();
    await expect(prisma.event.create({ data })).resolves.toMatchObject({
      capacity: 5,
    });
  });

  it("requires exactly one complaint target", async () => {
    const data = await base();
    const event = await prisma.event.create({ data });
    await expect(
      prisma.complaint.create({
        data: {
          reporterId: data.organizerId,
          targetType: "EVENT",
          reason: "спам",
        },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.complaint.create({
        data: {
          reporterId: data.organizerId,
          targetType: "EVENT",
          eventId: event.id,
          targetUserId: data.organizerId,
          reason: "спам",
        },
      }),
    ).rejects.toThrow();
  });
});
