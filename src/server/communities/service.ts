import { Prisma } from "@/generated/prisma/client";
import type { CurrentUser } from "../auth";
import { prisma } from "../db";
import { DomainError } from "../errors";
import { listCommunityEvents, type EventCard } from "../events/service";
import {
  imageKey,
  type StorageService,
  storage,
  validateImage,
} from "../storage/storage";
import { CommunityInput, type CommunityInputRaw } from "./schemas";

export type CommunityCard = {
  id: string;
  name: string;
  description: string;
  coverUrl: string | null;
  category: { id: string; name: string; sortOrder: number };
  members: number;
  upcoming: number;
};

export type CommunityPage = CommunityCard & {
  owner: { firstName: string; lastName: string };
  createdAt: Date;
  isMember: boolean;
  isOwner: boolean;
  events: EventCard[];
  memberPreview: { initials: string; name: string }[];
};

const cardSelect = (now: Date) =>
  ({
    id: true,
    name: true,
    description: true,
    coverUrl: true,
    category: { select: { id: true, name: true, sortOrder: true } },
    _count: {
      select: {
        members: true,
        events: {
          where: { status: "ACTIVE", hiddenAt: null, startsAt: { gt: now } },
        },
      },
    },
  }) satisfies Prisma.CommunitySelect;

type CardRow = Prisma.CommunityGetPayload<{
  select: ReturnType<typeof cardSelect>;
}>;

const toCard = (c: CardRow): CommunityCard => ({
  id: c.id,
  name: c.name,
  description: c.description,
  coverUrl: c.coverUrl,
  category: c.category,
  members: c._count.members,
  upcoming: c._count.events,
});

export async function createCommunity(
  user: CurrentUser,
  raw: CommunityInputRaw,
): Promise<{ id: string }> {
  const r = CommunityInput.safeParse(raw);
  if (!r.success) {
    const messageUk = r.error.issues[0]?.message;
    throw new DomainError("VALIDATION", messageUk, { messageUk });
  }
  const cat = await prisma.category.findUnique({
    where: { id: r.data.categoryId },
  });
  if (!cat) {
    throw new DomainError("VALIDATION", "category", {
      messageUk: "Оберіть категорію",
    });
  }
  const c = await prisma.community.create({
    data: {
      ownerId: user.id,
      name: r.data.name,
      description: r.data.description,
      categoryId: r.data.categoryId,
      access: "OPEN",
      members: { create: { userId: user.id, role: "OWNER" } },
    },
  });
  return { id: c.id };
}

async function findCommunity(id: string) {
  const c = await prisma.community.findUnique({ where: { id } });
  if (!c) throw new DomainError("NOT_FOUND");
  return c;
}

export async function joinCommunity(
  user: CurrentUser,
  communityId: string,
): Promise<void> {
  await findCommunity(communityId);
  await prisma.communityMember.upsert({
    where: { communityId_userId: { communityId, userId: user.id } },
    create: { communityId, userId: user.id, role: "MEMBER" },
    update: {},
  });
}

export async function leaveCommunity(
  user: CurrentUser,
  communityId: string,
): Promise<void> {
  const c = await findCommunity(communityId);
  if (c.ownerId === user.id) throw new DomainError("INVALID_STATE");
  await prisma.communityMember.deleteMany({
    where: { communityId, userId: user.id },
  });
}

export async function listCommunities(
  filter: { categoryId?: string; q?: string } = {},
  now: Date = new Date(),
): Promise<CommunityCard[]> {
  const q = filter.q?.trim();
  const rows = await prisma.community.findMany({
    where: {
      ...(filter.categoryId ? { categoryId: filter.categoryId } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { description: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    select: cardSelect(now),
    orderBy: [{ members: { _count: "desc" } }, { createdAt: "desc" }],
    take: 60,
  });
  return rows.map(toCard);
}

export async function getCommunity(
  id: string,
  viewer: CurrentUser | null,
  now: Date = new Date(),
): Promise<CommunityPage> {
  const c = await prisma.community.findUnique({
    where: { id },
    select: {
      ...cardSelect(now),
      createdAt: true,
      ownerId: true,
      owner: { select: { firstName: true, lastName: true } },
    },
  });
  if (!c) throw new DomainError("NOT_FOUND");
  const [membership, events, preview] = await Promise.all([
    viewer
      ? prisma.communityMember.findUnique({
          where: { communityId_userId: { communityId: id, userId: viewer.id } },
        })
      : null,
    listCommunityEvents(id, now),
    prisma.communityMember.findMany({
      where: { communityId: id },
      orderBy: { joinedAt: "asc" },
      take: 12,
      select: { user: { select: { firstName: true, lastName: true } } },
    }),
  ]);
  return {
    ...toCard(c),
    owner: c.owner,
    createdAt: c.createdAt,
    isMember: !!membership,
    isOwner: viewer?.id === c.ownerId,
    events,
    memberPreview: preview.map(({ user: u }) => ({
      initials: `${u.firstName.charAt(0)}${u.lastName.charAt(0)}`.toUpperCase(),
      name: `${u.firstName} ${u.lastName.charAt(0)}.`,
    })),
  };
}

export type CommunityMemberRow = {
  userId: string;
  name: string;
  role: "OWNER" | "MEMBER";
  joinedAt: Date;
};

export async function listCommunityMembers(
  user: CurrentUser,
  communityId: string,
): Promise<CommunityMemberRow[]> {
  const c = await findCommunity(communityId);
  if (c.ownerId !== user.id) throw new DomainError("FORBIDDEN");
  const rows = await prisma.communityMember.findMany({
    where: { communityId },
    orderBy: [{ joinedAt: "asc" }, { userId: "asc" }],
    select: {
      userId: true,
      role: true,
      joinedAt: true,
      user: { select: { firstName: true, lastName: true } },
    },
  });
  return rows.map((m) => ({
    userId: m.userId,
    name: `${m.user.firstName} ${m.user.lastName}`.trim(),
    role: m.role,
    joinedAt: m.joinedAt,
  }));
}

export async function listMyCommunities(
  user: CurrentUser,
): Promise<
  { id: string; name: string; role: "OWNER" | "MEMBER"; sortOrder: number }[]
> {
  const rows = await prisma.communityMember.findMany({
    where: { userId: user.id },
    include: {
      community: {
        select: {
          id: true,
          name: true,
          category: { select: { sortOrder: true } },
        },
      },
    },
    orderBy: { joinedAt: "asc" },
  });
  return rows.map((m) => ({
    id: m.community.id,
    name: m.community.name,
    role: m.role,
    sortOrder: m.community.category.sortOrder,
  }));
}

export async function listOwnedCommunities(
  user: CurrentUser,
): Promise<{ id: string; name: string }[]> {
  return prisma.community.findMany({
    where: { ownerId: user.id },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}

export async function setCommunityCover(
  user: CurrentUser,
  communityId: string,
  file: File,
  store: StorageService = storage,
): Promise<string> {
  const c = await prisma.community.findUnique({
    where: { id: communityId },
    select: { ownerId: true },
  });
  if (!c) throw new DomainError("NOT_FOUND");
  if (c.ownerId !== user.id) throw new DomainError("FORBIDDEN");
  const ext = await validateImage(file);
  const { url } = await store.put(imageKey("communities", ext), file);
  await prisma.community.update({
    where: { id: communityId },
    data: { coverUrl: url },
  });
  return url;
}
