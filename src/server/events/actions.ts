"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { toUtcFromKyiv } from "@/lib/dates";
import { runAction, type ActionResult } from "../action";
import { requireUser } from "../auth";
import { DomainError } from "../errors";
import type { EventInputRaw, EventUpdateRaw } from "./schemas";
import {
  cancelEvent,
  cancelSeries,
  createEvent,
  rescheduleEvent,
  updateEvent,
} from "./service";

export async function createEventAction(
  input: EventInputRaw,
): Promise<ActionResult<{ eventIds: string[] }>> {
  return runAction(async () => {
    const user = await requireUser();
    const result = await createEvent(user, input);
    revalidatePath("/");
    revalidatePath("/events");
    revalidatePath("/me/events");
    return result;
  });
}

export async function updateEventAction(input: {
  eventId: string;
  data: EventUpdateRaw;
}): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await requireUser();
    if (typeof input?.eventId !== "string" || !input.eventId) {
      throw new DomainError("VALIDATION");
    }
    await updateEvent(user, input.eventId, input.data);
    revalidatePath("/");
    revalidatePath("/events");
    revalidatePath(`/events/${input.eventId}`);
    revalidatePath(`/events/${input.eventId}/manage`);
    return null;
  });
}

function revalidateEventPages(eventId: string) {
  revalidatePath("/");
  revalidatePath("/events");
  revalidatePath(`/events/${eventId}`);
  revalidatePath(`/events/${eventId}/manage`);
  revalidatePath("/me/events");
}

const RescheduleSchema = z.object({
  eventId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
});

export async function rescheduleEventAction(input: {
  eventId: string;
  date: string;
  time: string;
}): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await requireUser();
    const parsed = RescheduleSchema.safeParse(input);
    if (!parsed.success) throw new DomainError("VALIDATION");
    const { eventId, date, time } = parsed.data;
    await rescheduleEvent(user, eventId, toUtcFromKyiv(date, time));
    revalidateEventPages(eventId);
    return null;
  });
}

export async function cancelEventAction(input: {
  eventId: string;
  reason: string;
}): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await requireUser();
    if (
      typeof input?.eventId !== "string" ||
      typeof input.reason !== "string"
    ) {
      throw new DomainError("VALIDATION");
    }
    await cancelEvent(user, input.eventId, input.reason);
    revalidateEventPages(input.eventId);
    return null;
  });
}

export async function cancelSeriesAction(input: {
  seriesId: string;
  eventId: string;
  reason?: string;
}): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await requireUser();
    if (typeof input?.seriesId !== "string")
      throw new DomainError("VALIDATION");
    await cancelSeries(
      user,
      input.seriesId,
      typeof input.reason === "string" && input.reason.trim().length >= 3
        ? input.reason.trim().slice(0, 500)
        : undefined,
    );
    revalidateEventPages(input.eventId);
    return null;
  });
}
