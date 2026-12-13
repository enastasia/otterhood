import "dotenv/config";
import { hashPassword } from "better-auth/crypto";
import type {
  ApplicationStatus,
  PrismaClient,
} from "@/generated/prisma/client";
import { kyivParts, toUtcFromKyiv } from "@/lib/dates";
import { assertMayWipeFromEnv } from "./wipe-guard";

export const DEMO_PASSWORD = "otterhood123";

const DAY = 86_400_000;

type FieldDef = {
  key: string;
  label: string;
  type: "text" | "number" | "select";
  options?: string[];
  required?: boolean;
};

const CATEGORIES: { slug: string; name: string; fields: FieldDef[] }[] = [
  {
    slug: "board-games",
    name: "Настільні ігри",
    fields: [
      { key: "games", label: "Ігри", type: "text" },
      {
        key: "level",
        label: "Рівень",
        type: "select",
        options: ["Для новачків", "Для досвідчених"],
      },
    ],
  },
  {
    slug: "sport",
    name: "Спорт",
    fields: [
      { key: "distance", label: "Дистанція, км", type: "number" },
      {
        key: "pace",
        label: "Темп",
        type: "select",
        options: ["Легкий", "Середній", "Швидкий"],
      },
    ],
  },
  {
    slug: "book-clubs",
    name: "Книжкові клуби",
    fields: [
      { key: "book", label: "Книга", type: "text", required: true },
      { key: "author", label: "Автор", type: "text" },
    ],
  },
  {
    slug: "languages",
    name: "Мови",
    fields: [
      {
        key: "language",
        label: "Мова",
        type: "select",
        options: ["Англійська", "Німецька", "Польська", "Іспанська"],
        required: true,
      },
      {
        key: "level",
        label: "Рівень",
        type: "select",
        options: ["A1–A2", "B1–B2", "C1+"],
      },
    ],
  },
  {
    slug: "creativity",
    name: "Творчість",
    fields: [
      {
        key: "level",
        label: "Рівень",
        type: "select",
        options: ["Для початківців", "Середній"],
      },
      {
        key: "materials",
        label: "Матеріали",
        type: "select",
        options: ["Входять у вартість", "Свої"],
      },
      { key: "age", label: "Вік", type: "text" },
    ],
  },
  {
    slug: "walks",
    name: "Прогулянки",
    fields: [
      { key: "route", label: "Маршрут", type: "text" },
      { key: "length", label: "Тривалість, год", type: "number" },
    ],
  },
];

const PEOPLE: [string, string][] = [
  ["Марина", "Ткаченко"],
  ["Андрій", "Кравець"],
  ["Ірина", "Бондар"],
  ["Олег", "Шевчук"],
  ["Софія", "Литвин"],
  ["Дмитро", "Савченко"],
  ["Юлія", "Мороз"],
  ["Тарас", "Гнатюк"],
  ["Катерина", "Павленко"],
  ["Вадим", "Романенко"],
];

function kyivAt(now: Date, days: number, time: string): Date {
  const p = kyivParts(new Date(now.getTime() + days * DAY));
  const pad = (n: number) => String(n).padStart(2, "0");
  return toUtcFromKyiv(`${p.year}-${pad(p.month)}-${pad(p.day)}`, time);
}

async function truncateAll(prisma: PrismaClient): Promise<void> {
  const rows = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (rows.length === 0) return;
  const list = rows.map((r) => `"public"."${r.tablename}"`).join(", ");
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`,
  );
}

export async function seed(
  prisma: PrismaClient,
  now: Date = new Date(),
): Promise<void> {
  await truncateAll(prisma);
  const hash = await hashPassword(DEMO_PASSWORD);

  const makeUser = async (
    email: string,
    firstName: string,
    lastName: string,
    extra: { role?: "ADMIN"; phone?: string; telegram?: string } = {},
  ) => {
    const user = await prisma.user.create({
      data: {
        email,
        name: `${firstName} ${lastName}`,
        firstName,
        lastName,
        emailVerified: true,
        role: extra.role ?? "USER",
        phone: extra.phone,
        telegram: extra.telegram,
      },
    });
    await prisma.account.create({
      data: {
        userId: user.id,
        accountId: user.id,
        providerId: "credential",
        password: hash,
      },
    });
    return user;
  };

  const admin = await makeUser("admin@otterhood.test", "Адмін", "Otterhood", {
    role: "ADMIN",
  });
  const org = await makeUser("org@otterhood.test", "Богдан", "Мельник", {
    phone: "+380671234567",
    telegram: "@bohdan_m",
  });
  const olena = await makeUser("olena@otterhood.test", "Олена", "Коваль", {
    phone: "+380501112233",
    telegram: "@olena_k",
  });
  const people = [];
  for (const [i, [first, last]] of PEOPLE.entries()) {
    people.push(
      await makeUser(`user${i + 1}@otterhood.test`, first, last, {
        phone: `+38063000${String(i).padStart(4, "0")}`,
      }),
    );
  }
  const [marina, andriy, iryna, oleh, sofia, dmytro, yulia, taras, kateryna] =
    people;
  const vadym = people[9];

  const cat: Record<string, string> = {};
  for (const [i, c] of CATEGORIES.entries()) {
    const row = await prisma.category.create({
      data: { slug: c.slug, name: c.name, sortOrder: i, fields: c.fields },
    });
    cat[c.slug] = row.id;
  }
  await prisma.userInterest.createMany({
    data: [
      { userId: olena.id, categoryId: cat["board-games"] },
      { userId: olena.id, categoryId: cat["book-clubs"] },
      { userId: olena.id, categoryId: cat["creativity"] },
    ],
  });

  const community = async (
    name: string,
    description: string,
    slug: string,
    members: { id: string }[],
  ) => {
    const c = await prisma.community.create({
      data: { ownerId: org.id, name, description, categoryId: cat[slug] },
    });
    await prisma.communityMember.createMany({
      data: [
        { communityId: c.id, userId: org.id, role: "OWNER" as const },
        ...members.map((m) => ({
          communityId: c.id,
          userId: m.id,
          role: "MEMBER" as const,
        })),
      ],
    });
    return c;
  };
  const boardGames = await community(
    "Настолки на Подолі",
    "Щотижня граємо в кооперативні та партійні ігри. Новачкам пояснюємо правила.",
    "board-games",
    [olena, marina, andriy, iryna, oleh],
  );
  const runners = await community(
    "Бігаємо разом",
    "Ранкові пробіжки в парках Києва в легкому темпі. Без рейтингів і поспіху.",
    "sport",
    [sofia, dmytro, yulia],
  );
  const books = await community(
    "Книжковий клуб «Сторінка»",
    "Раз на місяць обговорюємо українську прозу. Читаємо заздалегідь, приходимо з думками.",
    "book-clubs",
    [olena, kateryna, taras],
  );

  type Seat = {
    user: { id: string };
    status: ApplicationStatus;
    paid?: boolean;
  };
  const addApps = async (
    event: { id: string; priceKop: number },
    seats: Seat[],
  ) => {
    for (const [i, s] of seats.entries()) {
      const createdAt = new Date(
        now.getTime() - (seats.length - i) * 3_600_000,
      );
      const app = await prisma.application.create({
        data: {
          eventId: event.id,
          userId: s.user.id,
          status: s.status,
          createdAt,
          statusChangedAt: createdAt,
        },
      });
      if (s.paid) {
        await prisma.payment.create({
          data: {
            applicationId: app.id,
            amountKop: event.priceKop,
            status: "PAID",
            providerRef: `seed-${app.id}`,
            paidAt: createdAt,
          },
        });
      }
    }
  };
  const accepted = (users: { id: string }[], paid = false): Seat[] =>
    users.map((user) => ({ user, status: "ACCEPTED", paid }));

  const base = {
    organizerId: org.id,
    format: "OFFLINE" as const,
    city: "Київ",
  };

  const games = await prisma.event.create({
    data: {
      ...base,
      categoryId: cat["board-games"],
      communityId: boardGames.id,
      title: "Вечір кооперативних настолок",
      description:
        "Граємо в «Пандемію» та «Острів Духів». Пояснимо правила, приносьте гарний настрій.",
      startsAt: kyivAt(now, 3, "18:30"),
      endsAt: kyivAt(now, 3, "22:00"),
      address: "вул. Сагайдачного, 25, антикафе «Хатинка»",
      capacity: 8,
      categoryFields: {
        games: "Пандемія, Острів Духів",
        level: "Для новачків",
      },
    },
  });
  await addApps(games, accepted([marina, andriy, iryna]));

  const english = await prisma.event.create({
    data: {
      ...base,
      categoryId: cat["languages"],
      title: "Розмовний клуб англійської B1–B2",
      description:
        "Дві години живої розмови англійською на теми подорожей і роботи. Модерує викладачка з досвідом.",
      startsAt: kyivAt(now, 4, "19:00"),
      endsAt: kyivAt(now, 4, "21:00"),
      address: "вул. Хрещатик, 15, коворкінг «Простір»",
      capacity: 10,
      priceKop: 20_000,
      categoryFields: { language: "Англійська", level: "B1–B2" },
    },
  });
  await addApps(english, accepted([oleh, sofia], true));

  const clay = await prisma.event.create({
    data: {
      ...base,
      categoryId: cat["creativity"],
      title: "Майстер-клас з ліплення з глини",
      description:
        "Зліпимо чашку або тарілку на гончарному крузі. Глина й випал — у вартості, результат заберете за тиждень.",
      startsAt: kyivAt(now, 5, "12:00"),
      endsAt: kyivAt(now, 5, "15:00"),
      address: "вул. Велика Васильківська, 72, студія «Глек»",
      capacity: 6,
      priceKop: 45_000,
      confirmationMode: "MANUAL",
      categoryFields: {
        level: "Для початківців",
        materials: "Входять у вартість",
        age: "16+",
      },
    },
  });
  await addApps(clay, [
    { user: dmytro, status: "PENDING" },
    { user: yulia, status: "PENDING" },
    { user: kateryna, status: "PENDING" },
  ]);

  const run = await prisma.event.create({
    data: {
      ...base,
      categoryId: cat["sport"],
      communityId: runners.id,
      title: "Ранкова пробіжка 5 км у парку",
      description:
        "Збираємось біля центрального входу, розминка, 5 км у легкому темпі й кава після.",
      startsAt: kyivAt(now, 2, "08:00"),
      endsAt: kyivAt(now, 2, "09:30"),
      address: "Маріїнський парк, центральний вхід",
      capacity: 4,
      categoryFields: { distance: 5, pace: "Легкий" },
    },
  });
  await addApps(run, [
    ...accepted([sofia, dmytro, yulia, taras]),
    { user: olena, status: "WAITLISTED" },
    { user: oleh, status: "WAITLISTED" },
  ]);

  const bookNow = await prisma.event.create({
    data: {
      ...base,
      categoryId: cat["book-clubs"],
      communityId: books.id,
      title: "Книжковий клуб: «Тигролови»",
      description:
        "Обговорюємо роман Івана Багряного. Чай і печиво від клубу, книжку прочитайте заздалегідь.",
      startsAt: new Date(now.getTime() - 3_600_000),
      endsAt: new Date(now.getTime() + 3_600_000),
      address: "вул. Ярославів Вал, 14, книгарня «Сенс»",
      capacity: 10,
      categoryFields: { book: "Тигролови", author: "Іван Багряний" },
    },
  });
  await addApps(bookNow, accepted([olena, kateryna, taras, iryna, marina]));

  const series = await prisma.series.create({
    data: { organizerId: org.id, frequency: "WEEKLY", interval: 1, count: 4 },
  });
  for (let i = 0; i < 4; i++) {
    const e = await prisma.event.create({
      data: {
        ...base,
        seriesId: series.id,
        categoryId: cat["creativity"],
        title: "Скетчинг у кавʼярні",
        description:
          "Малюємо людей і інтерʼєри з натури. Підійде будь-який блокнот і ручка, техніки покажемо.",
        startsAt: kyivAt(now, 6 + i * 7, "17:00"),
        endsAt: kyivAt(now, 6 + i * 7, "19:00"),
        address: "вул. Пушкінська, 9, кавʼярня «Зерно»",
        capacity: 8,
        priceKop: 15_000,
        categoryFields: { level: "Для початківців", materials: "Свої" },
      },
    });
    if (i === 0) await addApps(e, accepted([iryna, andriy], true));
  }

  await prisma.event.create({
    data: {
      ...base,
      categoryId: cat["walks"],
      title: "Прогулянка Андріївським узвозом",
      description:
        "Історії будинків і людей узвозу від гіда-волонтера. Закінчуємо на Контрактовій площі.",
      startsAt: kyivAt(now, 7, "11:00"),
      endsAt: kyivAt(now, 7, "13:00"),
      address: "Андріївська церква, біля сходів",
      capacity: 15,
      categoryFields: { route: "Андріївський узвіз — Контрактова", length: 2 },
    },
  });
  await prisma.event.create({
    data: {
      organizerId: org.id,
      format: "ONLINE",
      onlineUrl: "https://meet.example.com/otterhood-deutsch",
      categoryId: cat["languages"],
      title: "Німецька для початківців онлайн",
      description:
        "Перша зустріч розмовного клубу: знайомство, привітання, прості фрази на щодень.",
      startsAt: kyivAt(now, 8, "20:00"),
      endsAt: kyivAt(now, 8, "21:00"),
      capacity: 12,
      categoryFields: { language: "Німецька", level: "A1–A2" },
    },
  });

  const scam = await prisma.event.create({
    data: {
      ...base,
      organizerId: vadym.id,
      categoryId: cat["creativity"],
      title: "Майстер-клас «Заробіток за 1 вечір»",
      description:
        "Розкажу, як заробити на хендмейді за один вечір. Передоплата на картку після запису.",
      startsAt: kyivAt(now, 9, "19:00"),
      address: "уточню в особистих повідомленнях",
      capacity: 20,
      priceKop: 50_000,
    },
  });

  await prisma.complaint.createMany({
    data: [
      {
        reporterId: olena.id,
        targetType: "EVENT",
        eventId: scam.id,
        reason:
          "Шахрайство або оплата поза сайтом: просять передоплату на картку",
        createdAt: new Date(now.getTime() - 2 * 3_600_000),
      },
      {
        reporterId: marina.id,
        targetType: "USER",
        targetUserId: vadym.id,
        reason: "Образлива поведінка: грубо поводився з учасниками на зустрічі",
        createdAt: new Date(now.getTime() - DAY),
      },
    ],
  });

  await prisma.notification.createMany({
    data: [
      {
        userId: olena.id,
        type: "APPLICATION_ACCEPTED",
        eventId: bookNow.id,
        data: { eventTitle: bookNow.title },
        createdAt: new Date(now.getTime() - 2 * DAY),
      },
      {
        userId: org.id,
        type: "APPLICATION_RECEIVED",
        eventId: clay.id,
        data: { eventTitle: clay.title },
        createdAt: new Date(now.getTime() - 3_600_000),
      },
    ],
  });

  void admin;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("prisma/seed.ts")) {
  void (async () => {
    try {
      assertMayWipeFromEnv();
    } catch (err) {
      console.error((err as Error).message);
      process.exit(1);
    }
    const { prisma } = await import("@/server/db");
    try {
      await seed(prisma);
      console.log("Демо-дані завантажено. Пароль усіх акаунтів: otterhood123");
    } finally {
      await prisma.$disconnect();
    }
  })();
}
