import { describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import { setCommunityCover } from "@/server/communities/service";
import { setEventCover } from "@/server/events/service";
import { type StorageService, validateImage } from "@/server/storage/storage";
import { setAvatar } from "@/server/users/service";
import { makeCategory, makeEvent, makeUser } from "./helpers";

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const png = (size = 64) => {
  const bytes = new Uint8Array(size);
  bytes.set(PNG);
  return new File([bytes], "cover.png", { type: "image/png" });
};

class FakeStorage implements StorageService {
  keys: string[] = [];
  async put(key: string): Promise<{ url: string }> {
    this.keys.push(key);
    return { url: `/uploads/${key}` };
  }
}

describe("storage", () => {
  it("validateImage rejects gif and 6 MB png", async () => {
    const gif = new File([new Uint8Array([0x47, 0x49, 0x46, 0x38])], "a.gif", {
      type: "image/gif",
    });
    await expect(validateImage(gif)).rejects.toMatchObject({
      code: "VALIDATION",
    });
    await expect(validateImage(png(6 * 1024 * 1024))).rejects.toMatchObject({
      code: "VALIDATION",
    });
    const fakePng = new File([new Uint8Array(16)], "x.png", {
      type: "image/png",
    });
    await expect(validateImage(fakePng)).rejects.toMatchObject({
      code: "VALIDATION",
    });
    await expect(validateImage(png())).resolves.toBe("png");
  });

  it("setEventCover by stranger → FORBIDDEN", async () => {
    const storage = new FakeStorage();
    const event = await makeEvent(await makeUser());
    await expect(
      setEventCover(await makeUser(), event.id, png(), storage),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(storage.keys).toHaveLength(0);
  });

  it("organizer sets a cover; avatar and community cover are saved", async () => {
    const storage = new FakeStorage();
    const org = await makeUser();
    const event = await makeEvent(org);
    const url = await setEventCover(org, event.id, png(), storage);
    expect(url).toMatch(/^\/uploads\/events\/.+\.png$/);
    expect(
      (await prisma.event.findUniqueOrThrow({ where: { id: event.id } }))
        .coverUrl,
    ).toBe(url);

    await setAvatar(org, png(), storage);
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: org.id } })).image,
    ).toMatch(/^\/uploads\/avatars\//);

    const community = await prisma.community.create({
      data: {
        ownerId: org.id,
        name: "Тест",
        description: "Тестова спільнота",
        categoryId: (await makeCategory()).id,
      },
    });
    await expect(
      setCommunityCover(await makeUser(), community.id, png(), storage),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await setCommunityCover(org, community.id, png(), storage);
    expect(
      (
        await prisma.community.findUniqueOrThrow({
          where: { id: community.id },
        })
      ).coverUrl,
    ).toMatch(/^\/uploads\/communities\//);
  });
});
