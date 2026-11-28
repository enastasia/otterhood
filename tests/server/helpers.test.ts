import { describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import { makeEvent, makeUser, resetDb } from "./helpers";

describe("test helpers", () => {
  it("makeEvent creates an ACTIVE future event", async () => {
    const organizer = await makeUser();
    const event = await makeEvent(organizer);
    expect(event.status).toBe("ACTIVE");
    expect(event.startsAt.getTime()).toBeGreaterThan(Date.now());
    expect(event).toMatchObject({
      capacity: 5,
      priceKop: 0,
      confirmationMode: "AUTO",
    });
    expect(organizer).toMatchObject({ role: "USER", status: "ACTIVE" });
  });

  it("resetDb empties tables", async () => {
    await makeEvent(await makeUser());
    await resetDb();
    expect(await prisma.event.count()).toBe(0);
    expect(await prisma.user.count()).toBe(0);
  });
});
