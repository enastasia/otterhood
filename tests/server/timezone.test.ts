import { describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import { connectionConfig } from "@/server/connection";
import { makeEvent, makeUser } from "./helpers";

async function storedUtc(id: string): Promise<string> {
  const [row] = await prisma.$queryRaw<{ t: string }[]>`
    SELECT to_char("startsAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI') AS t
    FROM "Event" WHERE id = ${id}`;
  return row.t;
}

describe("time in the database", () => {
  it("is the real moment even if PostgreSQL runs in another time zone", async () => {
    const [{ tz }] = await prisma.$queryRaw<{ tz: string }[]>`
      SELECT current_setting('TimeZone') AS tz`;
    expect(tz).toBe("UTC");
    const startsAt = new Date("2026-12-19T16:30:00Z");
    const e = await makeEvent(await makeUser(), { startsAt });
    expect(await storedUtc(e.id)).toBe("2026-12-19 16:30");
  });

  it("survives the hour skipped by the switch to summer time", async () => {
    const startsAt = new Date("2027-03-28T03:30:00Z");
    const e = await makeEvent(await makeUser(), { startsAt });
    const back = await prisma.event.findUniqueOrThrow({ where: { id: e.id } });
    expect(back.startsAt.toISOString()).toBe(startsAt.toISOString());
  });

  it("does not send startup options to a connection pooler", () => {
    expect(
      connectionConfig("postgresql://u:p@localhost:5432/db"),
    ).toHaveProperty("options", "-c timezone=UTC");
    expect(
      connectionConfig("postgresql://u:p@ep-x-pooler.eu.neon.tech/db"),
    ).not.toHaveProperty("options");
  });
});
