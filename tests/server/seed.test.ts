import { describe, expect, it } from "vitest";
import { verifyPassword } from "better-auth/crypto";
import { prisma } from "@/server/db";
import { DEMO_PASSWORD, seed } from "../../prisma/seed";

describe("seed", () => {
  it("seed is idempotent", async () => {
    await seed(prisma);
    const users = await prisma.user.count();
    const events = await prisma.event.count();
    await seed(prisma);
    expect(await prisma.user.count()).toBe(users);
    expect(await prisma.event.count()).toBe(events);
    expect(users).toBe(13);
    const admin = await prisma.user.findUniqueOrThrow({
      where: { email: "admin@otterhood.test" },
      include: { accounts: true },
    });
    expect(admin.role).toBe("ADMIN");
    expect(
      await verifyPassword({
        hash: admin.accounts[0].password!,
        password: DEMO_PASSWORD,
      }),
    ).toBe(true);
  }, 60_000);

  it("covers every demo scenario", async () => {
    const now = new Date();
    await seed(prisma, now);
    const count = (where: object) => prisma.application.count({ where });
    const manual = await prisma.event.findFirstOrThrow({
      where: { confirmationMode: "MANUAL" },
    });
    expect(await count({ eventId: manual.id, status: "PENDING" })).toBe(3);
    const full = await prisma.event.findFirstOrThrow({
      where: { title: { startsWith: "Ранкова пробіжка" } },
    });
    expect(await count({ eventId: full.id, status: "ACCEPTED" })).toBe(
      full.capacity,
    );
    expect(await count({ eventId: full.id, status: "WAITLISTED" })).toBe(2);
    expect(await prisma.event.count({ where: { startsAt: { lt: now } } })).toBe(
      1,
    );
    expect(
      await prisma.event.count({ where: { seriesId: { not: null } } }),
    ).toBe(4);
    expect(
      await prisma.event.count({ where: { priceKop: 0 } }),
    ).toBeGreaterThan(0);
    expect(await prisma.complaint.count({ where: { status: "OPEN" } })).toBe(2);
    expect(await prisma.community.count()).toBe(3);
    expect(await prisma.category.count()).toBe(6);
  }, 60_000);
});
