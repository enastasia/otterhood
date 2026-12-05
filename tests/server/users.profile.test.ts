import { describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import { setInterests, updateProfile } from "@/server/users/service";
import { makeCategory, makeUser } from "./helpers";

describe("profile", () => {
  it("updateProfile cannot change email/role", async () => {
    const user = await makeUser();
    const before = await prisma.user.findUniqueOrThrow({
      where: { id: user.id },
    });
    await updateProfile(user, {
      firstName: "Марта",
      lastName: "Видренко",
      phone: "+380501234567",
      telegram: "@marta",
      email: "hacker@evil.test",
      role: "ADMIN",
    } as never);
    const after = await prisma.user.findUniqueOrThrow({
      where: { id: user.id },
    });
    expect(after.firstName).toBe("Марта");
    expect(after.name).toBe("Марта Видренко");
    expect(after.phone).toBe("+380501234567");
    expect(after.email).toBe(before.email);
    expect(after.role).toBe("USER");
  });

  it("invalid profile → VALIDATION", async () => {
    const user = await makeUser();
    await expect(
      updateProfile(user, { firstName: "", lastName: "Х" }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
  });

  it("setInterests replaces the set", async () => {
    const user = await makeUser();
    const [a, b, c] = [
      await makeCategory(),
      await makeCategory(),
      await makeCategory(),
    ];
    await setInterests(user, [a.id, b.id]);
    await setInterests(user, [b.id, c.id, "missing"]);
    const rows = await prisma.userInterest.findMany({
      where: { userId: user.id },
    });
    expect(rows.map((r) => r.categoryId).sort()).toEqual([b.id, c.id].sort());
  });
});
