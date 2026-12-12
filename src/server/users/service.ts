import { APIError } from "better-auth/api";
import { auth, type CurrentUser } from "../auth";
import { prisma } from "../db";
import { DomainError } from "../errors";
import {
  imageKey,
  type StorageService,
  storage,
  validateImage,
} from "../storage/storage";
import {
  LoginSchema,
  ProfileSchema,
  RegisterSchema,
  type LoginInput,
  type ProfileInput,
  type RegisterInput,
} from "./schemas";

export async function registerUser(
  input: RegisterInput,
): Promise<{ id: string }> {
  const parsed = RegisterSchema.safeParse(input);
  if (!parsed.success) {
    const messageUk = parsed.error.issues[0]?.message;
    throw new DomainError("VALIDATION", messageUk, { messageUk });
  }
  const { interestIds, password, ...profile } = parsed.data;

  let userId: string;
  try {
    const res = await auth.api.signUpEmail({
      body: {
        ...profile,
        name: `${profile.firstName} ${profile.lastName}`,
        password,
      },
    });
    userId = res.user.id;
  } catch (err) {
    if (err instanceof APIError) {
      const taken = String(err.body?.code ?? "").startsWith(
        "USER_ALREADY_EXISTS",
      );
      throw new DomainError(
        "VALIDATION",
        err.message,
        taken
          ? { messageUk: "Користувач із такою поштою вже зареєстрований" }
          : {},
      );
    }
    throw err;
  }

  if (interestIds.length > 0) {
    const known = await prisma.category.findMany({
      where: { id: { in: interestIds } },
      select: { id: true },
    });
    await prisma.userInterest.createMany({
      data: known.map((c) => ({ userId, categoryId: c.id })),
      skipDuplicates: true,
    });
  }
  return { id: userId };
}

export type HeaderUser = {
  initials: string;
  image: string | null;
  role: "USER" | "ADMIN";
  unread: number;
};

export async function getHeaderUser(user: CurrentUser): Promise<HeaderUser> {
  const [u, unread] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { firstName: true, lastName: true, role: true, image: true },
    }),
    prisma.notification.count({ where: { userId: user.id, readAt: null } }),
  ]);
  const initials =
    `${u.firstName.charAt(0)}${u.lastName.charAt(0)}`.toUpperCase();
  return { initials, image: u.image, role: u.role, unread };
}

export async function signInUser(
  input: LoginInput & { rememberMe?: boolean },
  requestHeaders: Headers,
): Promise<void> {
  const parsed = LoginSchema.safeParse(input);
  if (!parsed.success) throw new DomainError("VALIDATION");
  let userId: string;
  try {
    const res = await auth.api.signInEmail({
      body: { ...parsed.data, rememberMe: input.rememberMe ?? true },
      headers: requestHeaders,
    });
    userId = res.user.id;
  } catch (err) {
    if (err instanceof APIError) {
      throw new DomainError("VALIDATION", err.message, {
        messageUk: "Невірна пошта або пароль. Спробуй ще раз.",
      });
    }
    throw err;
  }
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { status: true },
  });
  if (user?.status === "BLOCKED") {
    await prisma.session.deleteMany({ where: { userId } });
    throw new DomainError("USER_BLOCKED");
  }
}

export async function updateProfile(
  user: CurrentUser,
  input: ProfileInput,
): Promise<void> {
  const parsed = ProfileSchema.safeParse(input);
  if (!parsed.success) {
    const messageUk = parsed.error.issues[0]?.message;
    throw new DomainError("VALIDATION", messageUk, { messageUk });
  }
  const { firstName, lastName, phone, telegram } = parsed.data;
  await prisma.user.update({
    where: { id: user.id },
    data: {
      firstName,
      lastName,
      name: `${firstName} ${lastName}`,
      phone: phone ?? null,
      telegram: telegram ?? null,
    },
  });
}

export async function setInterests(
  user: CurrentUser,
  categoryIds: string[],
): Promise<void> {
  const ids = [...new Set(categoryIds)].slice(0, 20);
  const existing = await prisma.category.findMany({
    where: { id: { in: ids } },
    select: { id: true },
  });
  await prisma.$transaction([
    prisma.userInterest.deleteMany({ where: { userId: user.id } }),
    prisma.userInterest.createMany({
      data: existing.map((c) => ({ userId: user.id, categoryId: c.id })),
    }),
  ]);
}

export type ProfileView = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  telegram: string | null;
  image: string | null;
  createdAt: Date;
  interestIds: string[];
  stats: { attended: number; upcoming: number; organized: number };
};

export async function getProfile(
  user: CurrentUser,
  now: Date = new Date(),
): Promise<ProfileView> {
  const u = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    include: { interests: { select: { categoryId: true } } },
  });
  const [attended, upcoming, organized] = await Promise.all([
    prisma.attendance.count({
      where: { present: true, application: { userId: user.id } },
    }),
    prisma.application.count({
      where: {
        userId: user.id,
        status: {
          in: ["ACCEPTED", "AWAITING_PAYMENT", "PENDING", "WAITLISTED"],
        },
        event: { status: "ACTIVE", startsAt: { gt: now } },
      },
    }),
    prisma.event.count({ where: { organizerId: user.id } }),
  ]);
  return {
    firstName: u.firstName,
    lastName: u.lastName,
    email: u.email,
    phone: u.phone,
    telegram: u.telegram,
    image: u.image,
    createdAt: u.createdAt,
    interestIds: u.interests.map((i) => i.categoryId),
    stats: { attended, upcoming, organized },
  };
}

export async function setAvatar(
  user: CurrentUser,
  file: File,
  store: StorageService = storage,
): Promise<string> {
  const ext = await validateImage(file);
  const { url } = await store.put(imageKey("avatars", ext), file);
  await prisma.user.update({ where: { id: user.id }, data: { image: url } });
  return url;
}
