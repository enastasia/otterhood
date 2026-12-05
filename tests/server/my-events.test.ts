import { describe, expect, it } from "vitest";
import { cancelOwn, join } from "@/server/applications/service";
import { listMyApplications } from "@/server/applications/service";
import { listMyOrganizedEvents } from "@/server/events/service";
import { makeEvent, makeUser } from "./helpers";

describe("my events", () => {
  it("lists my applications with event info", async () => {
    const me = await makeUser();
    const a = await makeEvent(await makeUser(), { title: "Перша" });
    const b = await makeEvent(await makeUser(), { title: "Друга" });
    await join(me, a.id);
    const app = await join(me, b.id);
    await cancelOwn(me, app.id);
    const list = await listMyApplications(me);
    expect(list.map((x) => [x.event.title, x.status])).toEqual(
      expect.arrayContaining([
        ["Перша", "ACCEPTED"],
        ["Друга", "CANCELLED"],
      ]),
    );
  });

  it("organized events carry taken and pending counters", async () => {
    const org = await makeUser();
    const auto = await makeEvent(org, { capacity: 1 });
    const manual = await makeEvent(org, { confirmationMode: "MANUAL" });
    await join(await makeUser(), auto.id);
    await join(await makeUser(), auto.id);
    await join(await makeUser(), manual.id);
    const list = await listMyOrganizedEvents(org);
    const byId = Object.fromEntries(list.map((e) => [e.id, e]));
    expect(byId[auto.id]).toMatchObject({
      taken: 1,
      pending: 0,
      waitlisted: 1,
    });
    expect(byId[manual.id]).toMatchObject({ taken: 0, pending: 1 });
  });
});
