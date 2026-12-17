import type {
  ApplicationStatus,
  Event,
  Prisma,
} from "@/generated/prisma/client";
import { z } from "zod";
import {
  kyivParts,
  kyivWallToUtc,
  toKyivInputs,
  toUtcFromKyiv,
} from "@/lib/dates";
import {
  cancelApplicationTx,
  promoteNext,
  releaseExpiredHolds,
  releaseExpiredHoldsWhere,
} from "../applications/service";
import { notify } from "../notifications/service";
import type { CurrentUser } from "../auth";
import { prisma, type Tx } from "../db";
import { DomainError } from "../errors";
import { countTaken, withEventLock } from "./lock";
import {
  imageKey,
  type StorageService,
  storage,
  validateImage,
} from "../storage/storage";
import {
  CategoryFieldSchema,
  type CatalogFilters,
  EventInput,
  EventUpdateInput,
  type CategoryField,
  type EventFormValues,
  type EventInputRaw,
  type EventUpdateRaw,
} from "./schemas";
import { buildSeriesDates } from "./series";

const TAKEN: ApplicationStatus[] = ["ACCEPTED", "AWAITING_PAYMENT"];

function invalid(messageUk?: string): DomainError {
  return new DomainError("VALIDATION", messageUk, { messageUk });
}

function parse<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const r = schema.safeParse(value);
  if (!r.success) throw invalid(r.error.issues[0]?.message);
  return r.data;
}

export function parseCategoryFields(json: unknown): CategoryField[] {
  const r = CategoryFieldSchema.array().safeParse(json);
  return r.success ? r.data : [];
}

export function validateCategoryFields(
  fields: CategoryField[],
  values: unknown,
): Record<string, string | number> {
  const src =
    values && typeof values === "object"
      ? (values as Record<string, unknown>)
      : {};
  const out: Record<string, string | number> = {};
  for (const f of fields) {
    const raw = src[f.key];
    const empty =
      raw === undefined ||
      raw === null ||
      (typeof raw === "string" && raw.trim() === "");
    if (empty) {
      if (f.required) throw invalid(`Заповніть поле «${f.label}»`);
      continue;
    }
    if (f.type === "number") {
      const n = typeof raw === "number" ? raw : Number(String(raw).trim());
      if (!Number.isFinite(n)) throw invalid(`«${f.label}»: потрібне число`);
      out[f.key] = n;
    } else {
      const s = String(raw).trim().slice(0, 200);
      if (f.type === "select" && !(f.options ?? []).includes(s)) {
        throw invalid(`«${f.label}»: оберіть варіант зі списку`);
      }
      out[f.key] = s;
    }
  }
  return out;
}

async function loadCategoryFields(
  db: Tx,
  categoryId: string,
  values: unknown,
): Promise<Record<string, string | number>> {
  const cat = await db.category.findUnique({ where: { id: categoryId } });
  if (!cat) throw invalid("Оберіть категорію");
  return validateCategoryFields(parseCategoryFields(cat.fields), values);
}

async function assertCommunityOwner(
  db: Tx,
  user: CurrentUser,
  communityId: string | undefined,
) {
  if (!communityId) return;
  const c = await db.community.findUnique({ where: { id: communityId } });
  if (!c) throw invalid("Спільноту не знайдено");
  if (c.ownerId !== user.id) throw new DomainError("FORBIDDEN");
}

function endsAtFor(startsAt: Date, endTime: string | undefined): Date | null {
  if (!endTime) return null;
  const p = kyivParts(startsAt);
  const [hh, mm] = endTime.split(":").map(Number);
  const end = kyivWallToUtc(p.year, p.month, p.day, hh, mm);
  if (end <= startsAt) throw invalid("Кінець має бути пізніше за початок");
  return end;
}

const place = (d: {
  format: "OFFLINE" | "ONLINE";
  city?: string;
  address?: string;
  onlineUrl?: string;
}) =>
  d.format === "OFFLINE"
    ? { city: d.city ?? null, address: d.address ?? null, onlineUrl: null }
    : { city: null, address: null, onlineUrl: d.onlineUrl ?? null };

export function kyivStart(date: string, time: string): Date {
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const tm = /^(\d{2}):(\d{2})$/.exec(time);
  if (!dm || !tm) throw invalid("Перевірте дату й час");
  const [y, m, d] = dm.slice(1).map(Number);
  const [hh, mm] = tm.slice(1).map(Number);
  const probe = new Date(Date.UTC(y, m - 1, d));
  if (
    probe.getUTCFullYear() !== y ||
    probe.getUTCMonth() !== m - 1 ||
    probe.getUTCDate() !== d ||
    hh > 23 ||
    mm > 59
  ) {
    throw invalid("Такої дати або часу не існує");
  }
  return toUtcFromKyiv(date, time);
}

export async function createEvent(
  user: CurrentUser,
  raw: EventInputRaw,
  now: Date = new Date(),
): Promise<{ eventIds: string[] }> {
  const input = parse(EventInput, raw);
  const startsAt = kyivStart(input.date, input.startTime);
  if (startsAt <= now) throw invalid("Дата має бути в майбутньому");
  const endsAt = endsAtFor(startsAt, input.endTime);
  const durationMs = endsAt ? endsAt.getTime() - startsAt.getTime() : null;
  const dates = input.series
    ? buildSeriesDates(startsAt, input.series.frequency, input.series.count)
    : [startsAt];

  return prisma.$transaction(async (tx) => {
    const categoryFields = await loadCategoryFields(
      tx,
      input.categoryId,
      input.categoryFields,
    );
    await assertCommunityOwner(tx, user, input.communityId);
    const series = input.series
      ? await tx.series.create({
          data: {
            organizerId: user.id,
            frequency: input.series.frequency,
            count: input.series.count,
          },
        })
      : null;
    const eventIds: string[] = [];
    for (const start of dates) {
      const e = await tx.event.create({
        data: {
          organizerId: user.id,
          categoryId: input.categoryId,
          communityId: input.communityId ?? null,
          seriesId: series?.id ?? null,
          title: input.title,
          description: input.description,
          startsAt: start,
          endsAt:
            durationMs === null ? null : new Date(start.getTime() + durationMs),
          format: input.format,
          ...place(input),
          capacity: input.capacity,
          priceKop: Math.round(input.priceUah * 100),
          confirmationMode: input.confirmationMode,
          categoryFields: categoryFields as Prisma.InputJsonValue,
        },
      });
      eventIds.push(e.id);
    }
    return { eventIds };
  });
}

export async function updateEvent(
  user: CurrentUser,
  eventId: string,
  raw: EventUpdateRaw,
  now: Date = new Date(),
): Promise<void> {
  const input = parse(EventUpdateInput, raw);
  await withEventLock(eventId, async (tx, event) => {
    if (event.organizerId !== user.id) throw new DomainError("FORBIDDEN");
    if (event.status !== "ACTIVE") throw new DomainError("INVALID_STATE");

    const priceKop = Math.round(input.priceUah * 100);
    const hasApplications =
      (await tx.application.count({ where: { eventId } })) > 0;
    if (
      hasApplications &&
      (priceKop !== event.priceKop ||
        input.confirmationMode !== event.confirmationMode)
    ) {
      throw new DomainError("FIELD_LOCKED");
    }
    if (input.capacity < (await countTaken(tx, eventId))) {
      throw new DomainError("CAPACITY_BELOW_TAKEN");
    }
    const categoryFields = await loadCategoryFields(
      tx,
      input.categoryId,
      input.categoryFields,
    );
    if (input.communityId !== (event.communityId ?? undefined)) {
      await assertCommunityOwner(tx, user, input.communityId);
    }

    const updated = await tx.event.update({
      where: { id: eventId },
      data: {
        title: input.title,
        description: input.description,
        categoryId: input.categoryId,
        communityId: input.communityId ?? null,
        endsAt: endsAtFor(event.startsAt, input.endTime),
        format: input.format,
        ...place(input),
        capacity: input.capacity,
        priceKop,
        confirmationMode: input.confirmationMode,
        categoryFields: categoryFields as Prisma.InputJsonValue,
      },
    });
    if (updated.capacity > event.capacity) {
      await promoteNext(tx, updated, now);
    }
  });
}

export type { CatalogFilters };

export type EventCard = {
  id: string;
  title: string;
  startsAt: Date;
  endsAt: Date | null;
  format: "OFFLINE" | "ONLINE";
  city: string | null;
  priceKop: number;
  capacity: number;
  freeSeats: number;
  coverUrl: string | null;
  seriesId: string | null;
  category: { id: string; slug: string; name: string; sortOrder: number };
  communityName: string | null;
};

const DAY = 86_400_000;

export function whenRange(
  when: NonNullable<CatalogFilters["when"]>,
  now: Date,
): { from: Date; to: Date } {
  const p = kyivParts(now);
  const midnight = (offsetDays: number) => {
    const d = new Date(Date.UTC(p.year, p.month - 1, p.day + offsetDays));
    return kyivWallToUtc(
      d.getUTCFullYear(),
      d.getUTCMonth() + 1,
      d.getUTCDate(),
      0,
      0,
    );
  };
  if (when === "today") return { from: now, to: midnight(1) };
  if (when === "week")
    return { from: now, to: new Date(now.getTime() + 7 * DAY) };
  const toSaturday = p.weekday === 0 ? -1 : 6 - p.weekday;
  const from = midnight(toSaturday);
  return { from: from > now ? from : now, to: midnight(toSaturday + 2) };
}

const cardInclude = {
  category: { select: { id: true, slug: true, name: true, sortOrder: true } },
  community: { select: { name: true } },
  _count: {
    select: { applications: { where: { status: { in: TAKEN } } } },
  },
} satisfies Prisma.EventInclude;

type CardRow = Prisma.EventGetPayload<{ include: typeof cardInclude }>;

function toCard(e: CardRow): EventCard {
  return {
    id: e.id,
    title: e.title,
    startsAt: e.startsAt,
    endsAt: e.endsAt,
    format: e.format,
    city: e.city,
    priceKop: e.priceKop,
    capacity: e.capacity,
    freeSeats: Math.max(0, e.capacity - e._count.applications),
    coverUrl: e.coverUrl,
    seriesId: e.seriesId,
    category: e.category,
    communityName: e.community?.name ?? null,
  };
}

export function publicEventWhere(now: Date): Prisma.EventWhereInput {
  return {
    status: "ACTIVE",
    hiddenAt: null,
    startsAt: { gt: now },
    organizer: { status: "ACTIVE" },
  };
}

export async function listCatalog(
  filters: CatalogFilters,
  now: Date = new Date(),
  take = 60,
): Promise<EventCard[]> {
  await releaseExpiredHoldsWhere({}, now);
  const and: Prisma.EventWhereInput[] = [publicEventWhere(now)];
  if (filters.categoryIds?.length) {
    and.push({
      OR: [
        { categoryId: { in: filters.categoryIds } },
        { category: { slug: { in: filters.categoryIds } } },
      ],
    });
  }
  if (filters.when) {
    const r = whenRange(filters.when, now);
    and.push({ startsAt: { gte: r.from, lt: r.to } });
  }
  if (filters.city) {
    and.push({ city: { equals: filters.city.trim(), mode: "insensitive" } });
  }
  if (filters.format) and.push({ format: filters.format });
  if (filters.freeOnly) and.push({ priceKop: 0 });
  if (filters.priceMin !== undefined) {
    and.push({ priceKop: { gte: Math.round(filters.priceMin * 100) } });
  }
  if (filters.priceMax !== undefined) {
    and.push({ priceKop: { lte: Math.round(filters.priceMax * 100) } });
  }
  if (filters.q?.trim()) {
    const q = filters.q.trim();
    and.push({
      OR: [
        { title: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
      ],
    });
  }
  const rows = await prisma.event.findMany({
    where: { AND: and },
    include: cardInclude,
    orderBy:
      filters.sort === "cheapest"
        ? [{ priceKop: "asc" }, { startsAt: "asc" }, { id: "asc" }]
        : [{ startsAt: "asc" }, { id: "asc" }],
    take: filters.hasSeats ? take * 3 : take,
  });
  const cards = rows.map(toCard);
  return (
    filters.hasSeats ? cards.filter((c) => c.freeSeats > 0) : cards
  ).slice(0, take);
}

export type MyApplication = {
  id: string;
  status: ApplicationStatus;
  cancelReason: string | null;
  reconfirmRequired: boolean;
  holdExpiresAt: Date | null;
  waitlistPosition?: number;
  paymentId?: string;
};

export type EventPageView = {
  id: string;
  title: string;
  description: string;
  startsAt: Date;
  endsAt: Date | null;
  format: "OFFLINE" | "ONLINE";
  city: string | null;
  address: string | null;
  onlineUrl: string | null;
  capacity: number;
  freeSeats: number;
  waitlistCount: number;
  priceKop: number;
  confirmationMode: "AUTO" | "MANUAL";
  status: "ACTIVE" | "CANCELLED";
  cancelReason: string | null;
  previousStartsAt: Date | null;
  rescheduledAt: Date | null;
  hidden: boolean;
  coverUrl: string | null;
  category: { id: string; slug: string; name: string; sortOrder: number };
  categoryFields: { label: string; value: string | number }[];
  organizer: { id: string; firstName: string; lastName: string };
  community: { id: string; name: string } | null;
  series: {
    id: string;
    frequency: "WEEKLY" | "MONTHLY";
    dates: { id: string; startsAt: Date }[];
  } | null;
  isOrganizer: boolean;
  isPast: boolean;
  myApplication?: MyApplication;
};

async function myApplicationFor(
  event: Event,
  viewerId: string,
): Promise<MyApplication | undefined> {
  const app = await prisma.application.findUnique({
    where: { eventId_userId: { eventId: event.id, userId: viewerId } },
    include: { payments: { where: { status: "PENDING" }, take: 1 } },
  });
  if (!app) return undefined;
  const view: MyApplication = {
    id: app.id,
    status: app.status,
    cancelReason: app.cancelReason,
    reconfirmRequired: app.reconfirmRequired,
    holdExpiresAt: app.holdExpiresAt,
  };
  if (app.status === "WAITLISTED") {
    view.waitlistPosition =
      1 +
      (await prisma.application.count({
        where: {
          eventId: event.id,
          status: "WAITLISTED",
          OR: [
            { createdAt: { lt: app.createdAt } },
            { createdAt: app.createdAt, id: { lt: app.id } },
          ],
        },
      }));
  }
  if (app.status === "AWAITING_PAYMENT" && app.payments[0]) {
    view.paymentId = app.payments[0].id;
  }
  return view;
}

export async function getEventPage(
  eventId: string,
  viewer: CurrentUser | null,
  now: Date = new Date(),
): Promise<EventPageView> {
  await releaseExpiredHolds(eventId, now);
  const e = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      category: true,
      organizer: {
        select: { id: true, firstName: true, lastName: true, status: true },
      },
      community: { select: { id: true, name: true } },
      series: {
        select: {
          id: true,
          frequency: true,
          events: {
            where: { status: "ACTIVE", hiddenAt: null },
            select: { id: true, startsAt: true },
            orderBy: { startsAt: "asc" },
          },
        },
      },
    },
  });
  const isOrganizer = !!viewer && e?.organizerId === viewer.id;
  const isAdmin = viewer?.role === "ADMIN";
  if (!e || (e.hiddenAt && !isOrganizer && !isAdmin)) {
    throw new DomainError("NOT_FOUND");
  }
  const myApplication = viewer
    ? await myApplicationFor(e, viewer.id)
    : undefined;
  const closedWithOrganizer =
    e.organizer.status === "BLOCKED" &&
    (e.status === "CANCELLED" || e.startsAt > now);
  if (closedWithOrganizer && !isAdmin && !myApplication) {
    throw new DomainError("NOT_FOUND");
  }
  const [taken, waitlistCount] = await Promise.all([
    prisma.application.count({
      where: { eventId, status: { in: TAKEN } },
    }),
    prisma.application.count({ where: { eventId, status: "WAITLISTED" } }),
  ]);
  const fields = parseCategoryFields(e.category.fields);
  const values = (e.categoryFields ?? {}) as Record<string, string | number>;
  const canSeeLink = isOrganizer || myApplication?.status === "ACCEPTED";

  return {
    id: e.id,
    title: e.title,
    description: e.description,
    startsAt: e.startsAt,
    endsAt: e.endsAt,
    format: e.format,
    city: e.city,
    address: canSeeLink ? e.address : null,
    onlineUrl: canSeeLink ? e.onlineUrl : null,
    capacity: e.capacity,
    freeSeats: Math.max(0, e.capacity - taken),
    waitlistCount,
    priceKop: e.priceKop,
    confirmationMode: e.confirmationMode,
    status: e.status,
    cancelReason: e.cancelReason,
    previousStartsAt: e.previousStartsAt,
    rescheduledAt: e.rescheduledAt,
    hidden: !!e.hiddenAt,
    coverUrl: e.coverUrl,
    category: {
      id: e.category.id,
      slug: e.category.slug,
      name: e.category.name,
      sortOrder: e.category.sortOrder,
    },
    categoryFields: fields
      .filter((f) => values[f.key] !== undefined)
      .map((f) => ({ label: f.label, value: values[f.key] })),
    organizer: {
      id: e.organizer.id,
      firstName: e.organizer.firstName,
      lastName: e.organizer.lastName,
    },
    community: e.community,
    series: e.series
      ? {
          id: e.series.id,
          frequency: e.series.frequency,
          dates: e.series.events,
        }
      : null,
    isOrganizer,
    isPast: e.startsAt <= now,
    myApplication,
  };
}

export async function getEventForEdit(
  user: CurrentUser,
  eventId: string,
): Promise<{
  values: EventFormValues;
  hasApplications: boolean;
  status: "ACTIVE" | "CANCELLED";
  title: string;
}> {
  const e = await prisma.event.findUnique({ where: { id: eventId } });
  if (!e) throw new DomainError("NOT_FOUND");
  if (e.organizerId !== user.id) throw new DomainError("FORBIDDEN");
  const hasApplications =
    (await prisma.application.count({ where: { eventId } })) > 0;
  const start = toKyivInputs(e.startsAt);
  const fields = (e.categoryFields ?? {}) as Record<string, string | number>;
  return {
    hasApplications,
    status: e.status,
    title: e.title,
    values: {
      title: e.title,
      description: e.description,
      categoryId: e.categoryId,
      communityId: e.communityId ?? "",
      date: start.date,
      startTime: start.time,
      endTime: e.endsAt ? toKyivInputs(e.endsAt).time : "",
      format: e.format,
      city: e.city ?? "",
      address: e.address ?? "",
      onlineUrl: e.onlineUrl ?? "",
      capacity: String(e.capacity),
      priceUah: String(e.priceKop / 100),
      confirmationMode: e.confirmationMode,
      categoryFields: Object.fromEntries(
        Object.entries(fields).map(([k, v]) => [k, String(v)]),
      ),
      isSeries: false,
      frequency: "WEEKLY",
      count: "4",
    },
  };
}

const RESCHEDULE_MIN_MS = 24 * 3_600_000;
const ACTIVE_APPS: ApplicationStatus[] = [
  "PENDING",
  "WAITLISTED",
  "AWAITING_PAYMENT",
  "ACCEPTED",
];

export async function rescheduleEvent(
  user: CurrentUser,
  eventId: string,
  newStartsAt: Date,
  now: Date = new Date(),
): Promise<void> {
  await withEventLock(eventId, async (tx, event) => {
    if (event.organizerId !== user.id) throw new DomainError("FORBIDDEN");
    if (event.status !== "ACTIVE") throw new DomainError("INVALID_STATE");
    if (now.getTime() > event.startsAt.getTime() - RESCHEDULE_MIN_MS) {
      throw new DomainError("TOO_LATE_TO_RESCHEDULE");
    }
    if (Number.isNaN(newStartsAt.getTime()) || newStartsAt <= now) {
      throw new DomainError("RESCHEDULE_IN_PAST");
    }
    const endsAt = event.endsAt
      ? new Date(
          newStartsAt.getTime() +
            (event.endsAt.getTime() - event.startsAt.getTime()),
        )
      : null;
    await tx.event.update({
      where: { id: eventId },
      data: {
        startsAt: newStartsAt,
        endsAt,
        previousStartsAt: event.startsAt,
        rescheduledAt: now,
      },
    });
    await tx.application.updateMany({
      where: { eventId, status: "ACCEPTED" },
      data: { reconfirmRequired: true },
    });
    const active = await tx.application.findMany({
      where: { eventId, status: { in: ACTIVE_APPS } },
      select: { userId: true },
    });
    for (const a of active) {
      await notify(
        tx,
        a.userId,
        "EVENT_RESCHEDULED",
        {
          eventTitle: event.title,
          previousStartsAt: event.startsAt.toISOString(),
          startsAt: newStartsAt.toISOString(),
        },
        eventId,
      );
    }
  });
}

export async function cancelEventTx(
  tx: Tx,
  eventId: string,
  reason: string,
  now: Date = new Date(),
): Promise<void> {
  const event = await tx.event.update({
    where: { id: eventId },
    data: { status: "CANCELLED", cancelReason: reason },
  });
  const apps = await tx.application.findMany({
    where: { eventId, status: { in: ACTIVE_APPS } },
  });
  for (const app of apps) {
    await cancelApplicationTx(tx, app, "EVENT_CANCELLED", now);
    await notify(
      tx,
      app.userId,
      "EVENT_CANCELLED",
      { eventTitle: event.title, reason },
      eventId,
    );
  }
}

const CancelReasonText = z
  .string()
  .trim()
  .min(3, "Вкажіть причину скасування")
  .max(500);

export async function cancelEvent(
  user: CurrentUser,
  eventId: string,
  reason: string,
  now: Date = new Date(),
): Promise<void> {
  const text = parse(CancelReasonText, reason);
  await withEventLock(eventId, async (tx, event) => {
    if (event.organizerId !== user.id) throw new DomainError("FORBIDDEN");
    if (event.status !== "ACTIVE") throw new DomainError("INVALID_STATE");
    await cancelEventTx(tx, eventId, text, now);
  });
}

export async function cancelSeries(
  user: CurrentUser,
  seriesId: string,
  reason = "Організатор скасував серію",
  now: Date = new Date(),
): Promise<void> {
  const series = await prisma.series.findUnique({ where: { id: seriesId } });
  if (!series) throw new DomainError("NOT_FOUND");
  if (series.organizerId !== user.id) throw new DomainError("FORBIDDEN");
  const events = await prisma.event.findMany({
    where: { seriesId, status: "ACTIVE", startsAt: { gt: now } },
    select: { id: true },
  });
  for (const { id } of events) {
    await withEventLock(id, async (tx, event) => {
      if (event.status !== "ACTIVE") return;
      await cancelEventTx(tx, id, reason, now);
    });
  }
}

export type OrganizedEventRow = {
  id: string;
  title: string;
  startsAt: Date;
  status: "ACTIVE" | "CANCELLED";
  capacity: number;
  priceKop: number;
  confirmationMode: "AUTO" | "MANUAL";
  seriesId: string | null;
  hidden: boolean;
  taken: number;
  pending: number;
  waitlisted: number;
};

export async function listMyOrganizedEvents(
  user: CurrentUser,
): Promise<OrganizedEventRow[]> {
  await releaseExpiredHoldsWhere({ event: { organizerId: user.id } });
  const events = await prisma.event.findMany({
    where: { organizerId: user.id },
    orderBy: { startsAt: "asc" },
  });
  const groups = await prisma.application.groupBy({
    by: ["eventId", "status"],
    where: { eventId: { in: events.map((e) => e.id) } },
    _count: { _all: true },
  });
  const count = (eventId: string, statuses: ApplicationStatus[]) =>
    groups
      .filter((g) => g.eventId === eventId && statuses.includes(g.status))
      .reduce((s, g) => s + g._count._all, 0);
  return events.map((e) => ({
    id: e.id,
    title: e.title,
    startsAt: e.startsAt,
    status: e.status,
    capacity: e.capacity,
    priceKop: e.priceKop,
    confirmationMode: e.confirmationMode,
    seriesId: e.seriesId,
    hidden: !!e.hiddenAt,
    taken: count(e.id, TAKEN),
    pending: count(e.id, ["PENDING"]),
    waitlisted: count(e.id, ["WAITLISTED"]),
  }));
}

export async function listCommunityEvents(
  communityId: string,
  now: Date = new Date(),
  take = 30,
): Promise<EventCard[]> {
  await releaseExpiredHoldsWhere({ event: { communityId } }, now);
  const rows = await prisma.event.findMany({
    where: { ...publicEventWhere(now), communityId },
    include: cardInclude,
    orderBy: [{ startsAt: "asc" }, { id: "asc" }],
    take,
  });
  return rows.map(toCard);
}

export async function setEventCover(
  user: CurrentUser,
  eventId: string,
  file: File,
  store: StorageService = storage,
  now: Date = new Date(),
): Promise<string> {
  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) throw new DomainError("NOT_FOUND");
  if (event.organizerId !== user.id) throw new DomainError("FORBIDDEN");
  const ext = await validateImage(file);
  const { url } = await store.put(imageKey("events", ext), file);
  await prisma.event.update({
    where: { id: eventId },
    data: { coverUrl: url },
  });
  if (event.seriesId) {
    await prisma.event.updateMany({
      where: {
        seriesId: event.seriesId,
        coverUrl: null,
        status: "ACTIVE",
        startsAt: { gt: now },
      },
      data: { coverUrl: url },
    });
  }
  return url;
}
