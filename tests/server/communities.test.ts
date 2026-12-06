import { describe, expect, it } from "vitest";
import { join } from "@/server/applications/service";
import {
  createCommunity,
  getCommunity,
  joinCommunity,
  leaveCommunity,
  listCommunities,
  listMyCommunities,
} from "@/server/communities/service";
import { prisma } from "@/server/db";
import { makeCategory, makeEvent, makeUser } from "./helpers";

const input = async (over: Record<string, unknown> = {}) => ({
  name: "Настолки на Подолі",
  description: "Граємо щосуботи в кооперативні ігри.",
  categoryId: (await makeCategory()).id,
  ...over,
});

describe("communities", () => {
  it("creator is OWNER", async () => {
    const owner = await makeUser();
    const { id } = await createCommunity(owner, {
      ...(await input()),
      access: "INVITE",
    } as never);
    const c = await prisma.community.findUniqueOrThrow({ where: { id } });
    expect(c.ownerId).toBe(owner.id);
    expect(c.access).toBe("OPEN");
    const m = await prisma.communityMember.findUniqueOrThrow({
      where: { communityId_userId: { communityId: id, userId: owner.id } },
    });
    expect(m.role).toBe("OWNER");
  });

  it("invalid input → VALIDATION", async () => {
    await expect(
      createCommunity(await makeUser(), await input({ name: "Х" })),
    ).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("join twice is idempotent", async () => {
    const { id } = await createCommunity(await makeUser(), await input());
    const user = await makeUser();
    await joinCommunity(user, id);
    await joinCommunity(user, id);
    expect(
      await prisma.communityMember.count({ where: { communityId: id } }),
    ).toBe(2);
    expect((await getCommunity(id, user)).isMember).toBe(true);
  });

  it("leaving keeps applications to community events", async () => {
    const owner = await makeUser();
    const { id } = await createCommunity(owner, await input());
    const event = await makeEvent(owner, { communityId: id });
    const user = await makeUser();
    await joinCommunity(user, id);
    const app = await join(user, event.id);
    await leaveCommunity(user, id);
    expect((await getCommunity(id, user)).isMember).toBe(false);
    const after = await prisma.application.findUniqueOrThrow({
      where: { id: app.id },
    });
    expect(after.status).toBe("ACCEPTED");
  });

  it("owner cannot leave", async () => {
    const owner = await makeUser();
    const { id } = await createCommunity(owner, await input());
    await expect(leaveCommunity(owner, id)).rejects.toMatchObject({
      code: "INVALID_STATE",
    });
  });

  it("lists, filters and shows upcoming events", async () => {
    const owner = await makeUser();
    const cat = await makeCategory();
    const { id } = await createCommunity(
      owner,
      await input({ categoryId: cat.id, name: "Книжковий клуб Видри" }),
    );
    await createCommunity(owner, await input({ name: "Бігуни Голосієва" }));
    await makeEvent(owner, { communityId: id, title: "Зустріч клубу" });
    await makeEvent(owner, { communityId: id, status: "CANCELLED" });

    expect(
      (await listCommunities({ categoryId: cat.id })).map((c) => c.id),
    ).toEqual([id]);
    const found = await listCommunities({ q: "книжков" });
    expect(found.map((c) => c.id)).toEqual([id]);
    expect(found[0]).toMatchObject({ members: 1, upcoming: 1 });

    const page = await getCommunity(id, null);
    expect(page.events.map((e) => e.title)).toEqual(["Зустріч клубу"]);
    expect(page.isMember).toBe(false);
    expect(page.isOwner).toBe(false);
    expect((await listMyCommunities(owner)).length).toBe(2);
  });
});
