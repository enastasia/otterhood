"use server";

import { revalidatePath } from "next/cache";
import { runAction, type ActionResult } from "../action";
import { requireUser } from "../auth";
import { DomainError } from "../errors";
import { markAttendance } from "./service";

export async function markAttendanceAction(input: {
  applicationId: string;
  present: boolean;
}): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await requireUser();
    if (
      typeof input?.applicationId !== "string" ||
      typeof input.present !== "boolean"
    ) {
      throw new DomainError("VALIDATION");
    }
    const eventId = await markAttendance(
      user,
      input.applicationId,
      input.present,
    );
    revalidatePath(`/events/${eventId}/manage`);
    return null;
  });
}
