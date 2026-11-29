import { describe, expect, it } from "vitest";
import { prisma } from "@/server/db";
import { registerUser, signInUser } from "@/server/users/service";
import { makeCategory } from "./helpers";

const input = (over: Record<string, unknown> = {}) => ({
  firstName: "Олена",
  lastName: "Коваль",
  email: "olena@example.com",
  password: "otterhood123",
  phone: "+380670000000",
  telegram: "@olena_k",
  interestIds: [] as string[],
  ...over,
});

describe("registerUser", () => {
  it("registerUser saves interests", async () => {
    const a = await makeCategory();
    const b = await makeCategory();
    const { id } = await registerUser(input({ interestIds: [a.id, b.id] }));
    expect(await prisma.userInterest.count({ where: { userId: id } })).toBe(2);
    const user = await prisma.user.findUniqueOrThrow({ where: { id } });
    expect(user).toMatchObject({
      firstName: "Олена",
      lastName: "Коваль",
      name: "Олена Коваль",
      telegram: "@olena_k",
      role: "USER",
      status: "ACTIVE",
    });
  });

  it("duplicate email → VALIDATION", async () => {
    await registerUser(input());
    await expect(
      registerUser(input({ email: "OLENA@example.com" })),
    ).rejects.toMatchObject({
      code: "VALIDATION",
    });
  });

  it("rejects short password and unknown fields cannot set role", async () => {
    await expect(
      registerUser(input({ password: "short" })),
    ).rejects.toMatchObject({
      code: "VALIDATION",
    });
    const { id } = await registerUser(
      input({ email: "x@example.com", role: "ADMIN" }),
    );
    expect((await prisma.user.findUniqueOrThrow({ where: { id } })).role).toBe(
      "USER",
    );
  });
});

describe("duplicate email message", () => {
  it("tells the user the email is taken", async () => {
    await registerUser(input());
    await expect(registerUser(input())).rejects.toMatchObject({
      messageUk: "Користувач із такою поштою вже зареєстрований",
    });
  });
});

describe("signInUser", () => {
  it("rejects wrong password with a Ukrainian message", async () => {
    await registerUser(input());
    await expect(
      signInUser(
        { email: "olena@example.com", password: "wrong-password" },
        new Headers(),
      ),
    ).rejects.toMatchObject({
      messageUk: "Невірна пошта або пароль. Спробуй ще раз.",
    });
  });

  it("blocked user cannot sign in and keeps no session", async () => {
    const { id } = await registerUser(input());
    await prisma.user.update({ where: { id }, data: { status: "BLOCKED" } });
    await prisma.session.deleteMany({ where: { userId: id } });
    await expect(
      signInUser(
        { email: "olena@example.com", password: "otterhood123" },
        new Headers(),
      ),
    ).rejects.toMatchObject({ code: "USER_BLOCKED" });
    expect(await prisma.session.count({ where: { userId: id } })).toBe(0);
  });
});
