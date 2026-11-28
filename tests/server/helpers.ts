import type { Category, Event, User } from "@/generated/prisma/client";
import type { CurrentUser } from "@/server/auth";
import { prisma } from "@/server/db";

export type { CurrentUser };

const DAY = 86_400_000;
let seq = 0;
const next = () => `${Date.now().toString(36)}${(seq++).toString(36)}`;

export async function resetDb(): Promise<void> {
  const rows = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (rows.length === 0) return;
  const list = rows.map((r) => `"public"."${r.tablename}"`).join(", ");
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`,
  );
}

export async function makeUser(over: Partial<User> = {}): Promise<CurrentUser> {
  const n = next();
  const firstName = over.firstName ?? "Тест";
  const lastName = over.lastName ?? `Користувач ${n}`;
  const user = await prisma.user.create({
    data: {
      name: `${firstName} ${lastName}`,
      firstName,
      lastName,
      email: `user-${n}@otterhood.test`,
      ...over,
    },
  });
  return { id: user.id, role: user.role, status: user.status };
}

export async function makeCategory(
  over: Partial<Category> = {},
): Promise<Category> {
  const n = next();
  return prisma.category.create({
    data: {
      slug: `cat-${n}`,
      name: `Категорія ${n}`,
      ...over,
      fields: (over.fields ?? []) as never,
    },
  });
}

export async function makeEvent(
  organizer: CurrentUser,
  over: Partial<Event> = {},
): Promise<Event> {
  const categoryId = over.categoryId ?? (await makeCategory()).id;
  return prisma.event.create({
    data: {
      title: "Тестова подія",
      description: "Опис тестової події",
      startsAt: new Date(Date.now() + 7 * DAY),
      format: "OFFLINE",
      city: "Київ",
      capacity: 5,
      priceKop: 0,
      confirmationMode: "AUTO",
      status: "ACTIVE",
      ...over,
      organizerId: organizer.id,
      categoryId,
      categoryFields: (over.categoryFields ?? {}) as never,
    },
  });
}
