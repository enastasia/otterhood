import { describe, expect, it } from "vitest";
import { join, reject } from "@/server/applications/service";
import { prisma } from "@/server/db";
import { getManageView } from "@/server/events/manage";
import { getEventPage } from "@/server/events/service";
import { makeEvent, makeUser } from "./helpers";

const HOUR = 3_600_000;

describe("organizer dashboard", () => {
  it("manage view returns contacts only to organizer", async () => {
    const org = await makeUser();
    const event = await makeEvent(org, {
      capacity: 1,
      confirmationMode: "MANUAL",
    });
    const a = await makeUser({ phone: "+380501112233", telegram: "@otter_a" });
    const b = await makeUser({ phone: "+380504445566" });
    const c = await makeUser();
    const appA = await join(a, event.id);
    const appB = await join(b, event.id);
    const appC = await join(c, event.id);
    await reject(org, appC.id);

    const view = await getManageView(org, event.id);
    expect(view.event.id).toBe(event.id);
    expect(view.pending.map((r) => r.applicationId)).toEqual([
      appA.id,
      appB.id,
    ]);
    expect(view.pending[0]).toMatchObject({
      phone: "+380501112233",
      telegram: "@otter_a",
    });
    expect(view.waitlist).toHaveLength(0);
    expect(view.rejected.map((r) => r.applicationId)).toEqual([appC.id]);
    expect(view.counts).toMatchObject({
      pending: 2,
      waitlisted: 0,
      accepted: 0,
      rejected: 1,
    });
    expect(view.canReschedule).toBe(true);
    expect(view.isStarted).toBe(false);

    await expect(getManageView(a, event.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("canReschedule is false within 24h of start", async () => {
    const org = await makeUser();
    const event = await makeEvent(org, {
      startsAt: new Date(Date.now() + 10 * HOUR),
    });
    expect((await getManageView(org, event.id)).canReschedule).toBe(false);
  });

  it("getEventPage never includes phone/telegram", async () => {
    const org = await makeUser({ phone: "+380671234567", telegram: "@org" });
    const event = await makeEvent(org);
    const p = await makeUser({ phone: "+380931234567", telegram: "@p" });
    await join(p, event.id);
    for (const viewer of [null, p, org]) {
      const json = JSON.stringify(await getEventPage(event.id, viewer));
      expect(json).not.toMatch(/"phone"|"telegram"/);
      expect(json).not.toContain("+380");
    }
    expect(await prisma.user.count({ where: { phone: { not: null } } })).toBe(
      2,
    );
  });
});
