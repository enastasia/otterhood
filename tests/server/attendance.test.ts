import { describe, expect, it } from "vitest";
import { join } from "@/server/applications/service";
import { markAttendance } from "@/server/attendance/service";
import { prisma } from "@/server/db";
import { makeEvent, makeUser } from "./helpers";

const HOUR = 3_600_000;

describe("attendance", () => {
  it("attendance before start → INVALID_STATE; after start upserts once", async () => {
    const org = await makeUser();
    const startsAt = new Date(Date.now() + 2 * HOUR);
    const event = await makeEvent(org, { startsAt });
    const app = await join(await makeUser(), event.id);

    await expect(
      markAttendance(org, app.id, true, new Date()),
    ).rejects.toMatchObject({ code: "INVALID_STATE" });

    const after = new Date(startsAt.getTime() + HOUR);
    await markAttendance(org, app.id, true, after);
    await markAttendance(org, app.id, false, after);
    const rows = await prisma.attendance.findMany({
      where: { applicationId: app.id },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].present).toBe(false);
    expect(rows[0].markedById).toBe(org.id);
  });

  it("only organizer, only ACCEPTED", async () => {
    const org = await makeUser();
    const startsAt = new Date(Date.now() + 2 * HOUR);
    const event = await makeEvent(org, { startsAt, capacity: 1 });
    const accepted = await join(await makeUser(), event.id);
    const waiting = await join(await makeUser(), event.id);
    const after = new Date(startsAt.getTime() + HOUR);
    await expect(
      markAttendance(await makeUser(), accepted.id, true, after),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      markAttendance(org, waiting.id, true, after),
    ).rejects.toMatchObject({ code: "INVALID_STATE" });
  });
});
