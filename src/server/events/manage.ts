import type { ApplicationStatus } from "@/generated/prisma/client";
import { releaseExpiredHolds } from "../applications/service";
import type { CurrentUser } from "../auth";
import { prisma } from "../db";
import { DomainError } from "../errors";

const RESCHEDULE_MIN_MS = 24 * 3_600_000;

export type ManageRow = {
  applicationId: string;
  userId: string;
  name: string;
  initials: string;
  email: string;
  phone: string | null;
  telegram: string | null;
  status: ApplicationStatus;
  cancelReason: string | null;
  createdAt: Date;
  reconfirmRequired: boolean;
  paymentStatus: "PENDING" | "PAID" | "REFUNDED" | "FAILED" | null;
  present: boolean | null;
};

export type ManageView = {
  event: {
    id: string;
    title: string;
    startsAt: Date;
    endsAt: Date | null;
    capacity: number;
    priceKop: number;
    status: "ACTIVE" | "CANCELLED";
    cancelReason: string | null;
    confirmationMode: "AUTO" | "MANUAL";
    seriesId: string | null;
    hidden: boolean;
  };
  freeSeats: number;
  pending: ManageRow[];
  participants: ManageRow[];
  waitlist: ManageRow[];
  rejected: ManageRow[];
  left: ManageRow[];
  counts: {
    pending: number;
    accepted: number;
    awaitingPayment: number;
    waitlisted: number;
    rejected: number;
    present: number;
  };
  canReschedule: boolean;
  isStarted: boolean;
};

export async function getManageView(
  user: CurrentUser,
  eventId: string,
  now: Date = new Date(),
): Promise<ManageView> {
  const owner = await prisma.event.findUnique({
    where: { id: eventId },
    select: { organizerId: true },
  });
  if (!owner) throw new DomainError("NOT_FOUND");
  if (owner.organizerId !== user.id) throw new DomainError("FORBIDDEN");
  await releaseExpiredHolds(eventId, now);

  const e = await prisma.event.findUniqueOrThrow({
    where: { id: eventId },
    include: {
      applications: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        include: {
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              phone: true,
              telegram: true,
            },
          },
          payments: {
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { status: true },
          },
          attendance: { select: { present: true } },
        },
      },
    },
  });

  const rows: ManageRow[] = e.applications.map((a) => ({
    applicationId: a.id,
    userId: a.user.id,
    name: `${a.user.firstName} ${a.user.lastName}`.trim(),
    initials:
      `${a.user.firstName.charAt(0)}${a.user.lastName.charAt(0)}`.toUpperCase(),
    email: a.user.email,
    phone: a.user.phone,
    telegram: a.user.telegram,
    status: a.status,
    cancelReason: a.cancelReason,
    createdAt: a.createdAt,
    reconfirmRequired: a.reconfirmRequired,
    paymentStatus: a.payments[0]?.status ?? null,
    present: a.attendance?.present ?? null,
  }));
  const by = (...s: ApplicationStatus[]) =>
    rows.filter((r) => s.includes(r.status));
  const participants = by("ACCEPTED", "AWAITING_PAYMENT");
  const rejected = rows.filter(
    (r) =>
      r.status === "REJECTED" ||
      (r.status === "CANCELLED" && r.cancelReason === "REMOVED_BY_ORGANIZER"),
  );

  return {
    event: {
      id: e.id,
      title: e.title,
      startsAt: e.startsAt,
      endsAt: e.endsAt,
      capacity: e.capacity,
      priceKop: e.priceKop,
      status: e.status,
      cancelReason: e.cancelReason,
      confirmationMode: e.confirmationMode,
      seriesId: e.seriesId,
      hidden: !!e.hiddenAt,
    },
    freeSeats: Math.max(0, e.capacity - participants.length),
    pending: by("PENDING"),
    participants,
    waitlist: by("WAITLISTED"),
    rejected,
    left: rows.filter(
      (r) => r.status === "CANCELLED" && r.cancelReason === "USER_LEFT",
    ),
    counts: {
      pending: by("PENDING").length,
      accepted: by("ACCEPTED").length,
      awaitingPayment: by("AWAITING_PAYMENT").length,
      waitlisted: by("WAITLISTED").length,
      rejected: rejected.length,
      present: rows.filter((r) => r.present === true).length,
    },
    canReschedule:
      e.status === "ACTIVE" &&
      now.getTime() <= e.startsAt.getTime() - RESCHEDULE_MIN_MS,
    isStarted: now >= e.startsAt,
  };
}
