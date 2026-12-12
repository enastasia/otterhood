import { describe, expect, it } from "vitest";
import {
  cancelOwn,
  join,
  listMyApplications,
  reconfirm,
} from "@/server/applications/service";
import { markAttendance } from "@/server/attendance/service";
import { auth } from "@/server/auth";
import {
  createCommunity,
  joinCommunity,
  listCommunityMembers,
} from "@/server/communities/service";
import { prisma } from "@/server/db";
import { registerUser } from "@/server/users/service";
import { makeCategory, makeEvent, makeUser } from "./helpers";

const HOUR = 3_600_000;
const inHours = (h: number) => new Date(Date.now() + h * HOUR);

describe("leaving after the event has started", () => {
  it("cancelOwn and «Не зможу» → INVALID_STATE, the payment stays PAID", async () => {
    const event = await makeEvent(await makeUser(), {
      priceKop: 10_000,
      startsAt: inHours(1),
    });
    const user = await makeUser();
    const app = await join(user, event.id);
    await prisma.payment.updateMany({
      where: { applicationId: app.id },
      data: { status: "PAID" },
    });
    await prisma.application.update({
      where: { id: app.id },
      data: { status: "ACCEPTED", holdExpiresAt: null },
    });

    for (const leave of [
      () => cancelOwn(user, app.id, inHours(3)),
      () => reconfirm(user, app.id, false, inHours(3)),
      () => cancelOwn(user, app.id, event.startsAt),
    ]) {
      await expect(leave()).rejects.toMatchObject({ code: "INVALID_STATE" });
    }
    const payment = await prisma.payment.findFirstOrThrow({
      where: { applicationId: app.id },
    });
    expect(payment.status).toBe("PAID");

    await cancelOwn(user, app.id);
    expect(
      (await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } }))
        .status,
    ).toBe("REFUNDED");
  });
});

describe("my applications carry the attendance mark", () => {
  it("null before marking, then true / false as marked", async () => {
    const org = await makeUser();
    const event = await makeEvent(org, { startsAt: inHours(1) });
    const user = await makeUser();
    const app = await join(user, event.id);
    const present = async () => (await listMyApplications(user))[0].present;

    expect(await present()).toBeNull();
    await markAttendance(org, app.id, false, inHours(2));
    expect(await present()).toBe(false);
    await markAttendance(org, app.id, true, inHours(2));
    expect(await present()).toBe(true);
  });
});

describe("password needs letters and digits", () => {
  const input = (password: string) => ({
    firstName: "Олена",
    lastName: "Коваль",
    email: "pass@example.com",
    password,
    interestIds: [],
  });

  it.each(["abcdefgh", "12345678", "парольпароль"])(
    "%s → VALIDATION with an explanation",
    async (password) => {
      await expect(registerUser(input(password))).rejects.toMatchObject({
        code: "VALIDATION",
        messageUk: "Пароль має містити літери й цифри",
      });
      expect(await prisma.user.count()).toBe(0);
    },
  );

  it("Latin or Cyrillic letters with a digit are fine", async () => {
    await registerUser(input("видра2026"));
    expect(await prisma.user.count()).toBe(1);
  });

  it("the Better Auth endpoint itself refuses a weak password", async () => {
    const res = await auth.handler(
      new Request("http://localhost:3000/api/auth/sign-up/email", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
        },
        body: JSON.stringify({ ...input("abcdefgh"), name: "Олена Коваль" }),
      }),
    );
    expect(res.status).toBe(400);
    expect(await prisma.user.count()).toBe(0);
  });
});

describe("listCommunityMembers", () => {
  it("owner sees every member, without contacts; others → FORBIDDEN", async () => {
    const owner = await makeUser();
    const { id } = await createCommunity(owner, {
      name: "Настолки на Подолі",
      description: "Граємо щосуботи в кооперативні ігри.",
      categoryId: (await makeCategory()).id,
    });
    const member = await makeUser({
      firstName: "Олена",
      lastName: "Коваль",
      phone: "+380670000000",
    });
    await joinCommunity(member, id);
    for (let i = 0; i < 13; i++) await joinCommunity(await makeUser(), id);

    const list = await listCommunityMembers(owner, id);
    expect(list).toHaveLength(15);
    expect(list[0].role).toBe("OWNER");
    expect(list[1]).toMatchObject({ name: "Олена Коваль", role: "MEMBER" });
    expect(JSON.stringify(list)).not.toContain("+380670000000");

    await expect(listCommunityMembers(member, id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(listCommunityMembers(owner, "nope")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});
