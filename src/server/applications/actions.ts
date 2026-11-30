"use server";

import { revalidatePath } from "next/cache";
import { runAction, type ActionResult } from "../action";
import { requireUser } from "../auth";
import { DomainError } from "../errors";
import { EventIdSchema } from "./schemas";
import { join } from "./service";

export async function joinAction(input: {
  eventId: string;
}): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await requireUser();
    const parsed = EventIdSchema.safeParse(input);
    if (!parsed.success) throw new DomainError("VALIDATION");
    await join(user, parsed.data.eventId);
    revalidatePath(`/events/${parsed.data.eventId}`);
    revalidatePath("/me/events");
    return null;
  });
}
