import type {
  AdminActionType,
  ApplicationStatus,
} from "@/generated/prisma/client";
import { cancelApplicationTx, promoteNext } from "../applications/service";
import type { CurrentUser } from "../auth";
import { prisma, type Tx } from "../db";
import { DomainError } from "../errors";
import { withEventLock } from "../events/lock";
import { cancelEventTx } from "../events/service";
import {
  COMPLAINT_STATUSES,
  ComplaintInput,
  type ComplaintInputRaw,
  type ComplaintStatusFilter,
} from "./schemas";

const ACTIVE_APPS: ApplicationStatus[] = [
  "PENDING",
  "WAITLISTED",
  "AWAITING_PAYMENT",
  "ACCEPTED",
];

export const HIDE_REASON = "Подію приховано адміністрацією Otterhood";
const BLOCK_RESOLUTION = "Користувача заблоковано";
export const BLOCK_REASON = "Організатора заблоковано адміністрацією Otterhood";

function assertAdmin(user: CurrentUser) {
  if (user.role !== "ADMIN" || user.status !== "ACTIVE") {
    throw new DomainError("FORBIDDEN");
  }
}

export async function createComplaint(
  user: CurrentUser,
  raw: ComplaintInputRaw,
): Promise<void> {
  const r = ComplaintInput.safeParse(raw);
  if (!r.success) {
    const messageUk = r.error.issues[0]?.message;
    throw new DomainError("VALIDATION", messageUk, { messageUk });
  }
  const input = r.data;
  if (input.targetType === "EVENT") {
    const event = await prisma.event.findUnique({
      where: { id: input.eventId },
      select: { organizerId: true },
    });
    if (!event) throw new DomainError("NOT_FOUND");
    if (event.organizerId === user.id) throw new DomainError("VALIDATION");
    await prisma.complaint.create({
      data: {
        reporterId: user.id,
        targetType: "EVENT",
        eventId: input.eventId,
        reason: input.reason,
      },
    });
    return;
  }
  if (input.targetUserId === user.id) throw new DomainError("VALIDATION");
  const target = await prisma.user.findUnique({
    where: { id: input.targetUserId },
    select: { id: true },
  });
  if (!target) throw new DomainError("NOT_FOUND");
  await prisma.complaint.create({
    data: {
      reporterId: user.id,
      targetType: "USER",
      targetUserId: input.targetUserId,
      reason: input.reason,
    },
  });
}

async function openComplaint(id: string) {
  const c = await prisma.complaint.findUnique({
    where: { id },
    include: { event: { select: { organizerId: true } } },
  });
  if (!c) throw new DomainError("NOT_FOUND");
  if (c.status !== "OPEN") throw new DomainError("INVALID_STATE");
  return c;
}

async function closeComplaints(
  tx: Tx,
  admin: CurrentUser,
  complaintId: string,
  action: AdminActionType,
  resolution: string,
  target: { eventId?: string; userId?: string },
  now: Date,
): Promise<void> {
  const data = {
    status: action === "DISMISS_COMPLAINT" ? "DISMISSED" : "RESOLVED",
    resolution,
    resolvedById: admin.id,
    resolvedAt: now,
  } as const;
  await tx.complaint.update({ where: { id: complaintId }, data });
  if (action !== "DISMISS_COMPLAINT") {
    await tx.complaint.updateMany({
      where: {
        status: "OPEN",
        OR: [
          ...(target.eventId ? [{ eventId: target.eventId }] : []),
          ...(target.userId ? [{ targetUserId: target.userId }] : []),
        ],
      },
      data,
    });
  }
  await tx.adminAction.create({
    data: {
      adminId: admin.id,
      action,
      complaintId,
      eventId: target.eventId,
      userId: target.userId,
      createdAt: now,
    },
  });
}

export async function hideEvent(
  admin: CurrentUser,
  complaintId: string,
  now: Date = new Date(),
): Promise<void> {
  assertAdmin(admin);
  const c = await openComplaint(complaintId);
  if (c.targetType !== "EVENT" || !c.eventId) {
    throw new DomainError("INVALID_STATE");
  }
  const eventId = c.eventId;
  await withEventLock(eventId, async (tx, event) => {
    const fresh = await tx.complaint.findUniqueOrThrow({
      where: { id: complaintId },
    });
    if (fresh.status !== "OPEN") throw new DomainError("INVALID_STATE");
    if (event.status === "ACTIVE") {
      await cancelEventTx(tx, eventId, HIDE_REASON, now);
    }
    await tx.event.update({ where: { id: eventId }, data: { hiddenAt: now } });
    await closeComplaints(
      tx,
      admin,
      complaintId,
      "HIDE_EVENT",
      "Приховано подію, учасникам повернуто кошти",
      { eventId },
      now,
    );
  });
}

export async function blockUser(
  admin: CurrentUser,
  complaintId: string,
  now: Date = new Date(),
): Promise<void> {
  assertAdmin(admin);
  const c = await openComplaint(complaintId);
  const userId = c.targetUserId ?? c.event?.organizerId;
  if (!userId) throw new DomainError("INVALID_STATE");
  const target = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { role: true },
  });
  if (userId === admin.id || target.role === "ADMIN") {
    throw new DomainError("FORBIDDEN");
  }

  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { status: "BLOCKED" } }),
    prisma.session.deleteMany({ where: { userId } }),
  ]);

  const events = await prisma.event.findMany({
    where: { organizerId: userId, status: "ACTIVE", startsAt: { gt: now } },
    select: { id: true },
  });
  for (const { id } of events) {
    await withEventLock(id, async (tx, event) => {
      if (event.status !== "ACTIVE") return;
      await cancelEventTx(tx, id, BLOCK_REASON, now);
    });
  }

  const apps = await prisma.application.findMany({
    where: { userId, status: { in: ACTIVE_APPS } },
    select: { id: true, eventId: true },
  });
  for (const { id, eventId } of apps) {
    await withEventLock(eventId, async (tx, event) => {
      const app = await tx.application.findUniqueOrThrow({ where: { id } });
      if (!ACTIVE_APPS.includes(app.status)) return;
      await cancelApplicationTx(tx, app, "USER_LEFT", now);
      await promoteNext(tx, event, now);
    });
  }

  await prisma.$transaction(async (tx) => {
    await closeComplaints(
      tx,
      admin,
      complaintId,
      "BLOCK_USER",
      BLOCK_RESOLUTION,
      { userId },
      now,
    );
  });
}

export async function unblockUser(
  admin: CurrentUser,
  userId: string,
  now: Date = new Date(),
): Promise<void> {
  assertAdmin(admin);
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.user.updateMany({
      where: { id: userId, status: "BLOCKED" },
      data: { status: "ACTIVE" },
    });
    if (count === 0) throw new DomainError("INVALID_STATE");
    await tx.adminAction.create({
      data: {
        adminId: admin.id,
        action: "UNBLOCK_USER",
        userId,
        createdAt: now,
      },
    });
  });
}

export async function dismissComplaint(
  admin: CurrentUser,
  complaintId: string,
  now: Date = new Date(),
): Promise<void> {
  assertAdmin(admin);
  const c = await openComplaint(complaintId);
  await prisma.$transaction(async (tx) => {
    await closeComplaints(
      tx,
      admin,
      complaintId,
      "DISMISS_COMPLAINT",
      "Скаргу відхилено",
      { eventId: c.eventId ?? undefined, userId: c.targetUserId ?? undefined },
      now,
    );
  });
}

export type ComplaintRow = {
  id: string;
  targetType: "EVENT" | "USER";
  targetLabel: string;
  href: string | null;
  reason: string;
  reporter: string;
  createdAt: Date;
  status: ComplaintStatusFilter;
  resolution: string | null;
  blockTarget: { name: string; futureEvents: number } | null;
  unblockTarget: { id: string; name: string } | null;
  unblockedAt: Date | null;
};

const short = (u: { firstName: string; lastName: string }) =>
  `${u.firstName} ${u.lastName.slice(0, 1)}.`;

export async function listComplaints(
  admin: CurrentUser,
  status: ComplaintStatusFilter,
  now: Date = new Date(),
): Promise<ComplaintRow[]> {
  assertAdmin(admin);
  if (!COMPLAINT_STATUSES.includes(status)) throw new DomainError("VALIDATION");
  const userSel = {
    select: { id: true, firstName: true, lastName: true, status: true },
  };
  const rows = await prisma.complaint.findMany({
    where: { status },
    orderBy: { createdAt: status === "OPEN" ? "asc" : "desc" },
    take: 100,
    include: {
      reporter: userSel,
      targetUser: userSel,
      event: { select: { id: true, title: true, organizer: userSel } },
    },
  });
  const targetIds = [
    ...new Set(
      rows
        .map((r) => r.targetUser?.id ?? r.event?.organizer.id)
        .filter((x): x is string => !!x),
    ),
  ];
  const counts = await prisma.event.groupBy({
    by: ["organizerId"],
    where: {
      organizerId: { in: targetIds },
      status: "ACTIVE",
      startsAt: { gt: now },
    },
    _count: { _all: true },
  });
  const unblocks = await prisma.adminAction.findMany({
    where: { action: "UNBLOCK_USER", userId: { in: targetIds } },
    orderBy: { createdAt: "asc" },
    select: { userId: true, createdAt: true },
  });
  const unblockedAfter = (userId: string, blockedAt: Date) =>
    unblocks.find((u) => u.userId === userId && u.createdAt >= blockedAt)
      ?.createdAt ?? null;
  const future = (id: string) =>
    counts.find((c) => c.organizerId === id)?._count._all ?? 0;

  return rows.map((r) => {
    const person = r.targetUser ?? r.event?.organizer ?? null;
    return {
      id: r.id,
      targetType: r.targetType,
      targetLabel:
        r.targetType === "EVENT"
          ? `Подія «${r.event?.title ?? "—"}»`
          : `Користувач «${r.targetUser ? short(r.targetUser) : "—"}»`,
      href: r.event ? `/events/${r.event.id}` : null,
      reason: r.reason,
      reporter: `${r.reporter.firstName} ${r.reporter.lastName}`,
      createdAt: r.createdAt,
      status: r.status,
      resolution: r.resolution,
      blockTarget:
        person && person.status === "ACTIVE"
          ? { name: short(person), futureEvents: future(person.id) }
          : null,
      unblockTarget:
        person && person.status === "BLOCKED"
          ? { id: person.id, name: short(person) }
          : null,
      unblockedAt:
        person && r.resolvedAt && r.resolution === BLOCK_RESOLUTION
          ? unblockedAfter(person.id, r.resolvedAt)
          : null,
    };
  });
}

export type AdminActionRow = {
  id: string;
  action: AdminActionType;
  text: string;
  createdAt: Date;
};

export async function listAdminActions(
  admin: CurrentUser,
  take = 20,
): Promise<AdminActionRow[]> {
  assertAdmin(admin);
  const rows = await prisma.adminAction.findMany({
    orderBy: { createdAt: "desc" },
    take,
    include: {
      event: { select: { title: true } },
      user: { select: { firstName: true, lastName: true } },
      complaint: {
        select: {
          event: { select: { title: true } },
          targetUser: { select: { firstName: true, lastName: true } },
        },
      },
    },
  });
  return rows.map((r) => {
    const title = r.event?.title ?? r.complaint?.event?.title;
    const person = r.user ?? r.complaint?.targetUser;
    const about = title
      ? `«${title}»`
      : person
        ? `користувача ${short(person)}`
        : "—";
    const text =
      r.action === "HIDE_EVENT"
        ? `Приховано подію ${about}`
        : r.action === "BLOCK_USER"
          ? `Заблоковано ${person ? short(person) : "користувача"}`
          : r.action === "UNBLOCK_USER"
            ? `Розблоковано ${person ? short(person) : "користувача"}`
            : `Відхилено скаргу на ${about}`;
    return { id: r.id, action: r.action, text, createdAt: r.createdAt };
  });
}
