"use server";

import { revalidatePath } from "next/cache";
import { runAction, type ActionResult } from "../action";
import { requireUser } from "../auth";
import { DomainError } from "../errors";
import type { EventInputRaw, EventUpdateRaw } from "./schemas";
import { createEvent, updateEvent } from "./service";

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
