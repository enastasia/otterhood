import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { cache } from "react";
import { prisma } from "./db";
import { env } from "./env";
import { DomainError } from "./errors";
import { PasswordSchema } from "./users/schemas";

export const auth = betterAuth({
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    autoSignIn: true,
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-up/email") return;
      const r = PasswordSchema.safeParse(ctx.body?.password);
      if (!r.success) {
        throw new APIError("BAD_REQUEST", {
          code: "WEAK_PASSWORD",
          message: r.error.issues[0]?.message,
        });
      }
    }),
  },
  user: {
    additionalFields: {
      firstName: { type: "string", required: true, input: true },
      lastName: { type: "string", required: true, input: true },
      phone: { type: "string", required: false, input: true },
      telegram: { type: "string", required: false, input: true },
      role: {
        type: "string",
        required: false,
        input: false,
        defaultValue: "USER",
      },
      status: {
        type: "string",
        required: false,
        input: false,
        defaultValue: "ACTIVE",
      },
    },
  },
  advanced: {
    database: { generateId: false },
  },
  plugins: [nextCookies()],
});

export type CurrentUser = {
  id: string;
  role: "USER" | "ADMIN";
  status: "ACTIVE" | "BLOCKED";
};

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, role: true, status: true },
  });
  return user;
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new DomainError("UNAUTHENTICATED");
  if (user.status === "BLOCKED") throw new DomainError("USER_BLOCKED");
  return user;
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== "ADMIN") throw new DomainError("FORBIDDEN");
  return user;
}
