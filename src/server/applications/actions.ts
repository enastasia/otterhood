"use server";

import { revalidatePath } from "next/cache";
import type { ApplicationStatus } from "@/generated/prisma/client";
import { runAction, type ActionResult } from "../action";
import { requireUser, type CurrentUser } from "../auth";
import { DomainError } from "../errors";
import { ApplicationIdSchema, EventIdSchema } from "./schemas";
import {
  approve,
  cancelOwn,
  eventIdOfApplication,
  join,
  reconfirm,
  reject,
  removeByOrganizer,
  restoreByOrganizer,
} from "./service";

function revalidateEvent(eventId: string) {
  revalidatePath(`/events/${eventId}`);
  revalidatePath(`/events/${eventId}/manage`);
  revalidatePath("/me/events");
}

export async function joinAction(input: {
  eventId: string;
}): Promise<
  ActionResult<{ applicationId: string; status: ApplicationStatus }>
> {
  return runAction(async () => {
    const user = await requireUser();
    const parsed = EventIdSchema.safeParse(input);
    if (!parsed.success) throw new DomainError("VALIDATION");
    const app = await join(user, parsed.data.eventId);
    revalidateEvent(parsed.data.eventId);
    return { applicationId: app.id, status: app.status };
  });
}

function applicationAction(
  fn: (user: CurrentUser, applicationId: string) => Promise<void>,
) {
  return (input: { applicationId: string }): Promise<ActionResult<null>> =>
    runAction(async () => {
      const user = await requireUser();
      const parsed = ApplicationIdSchema.safeParse(input);
      if (!parsed.success) throw new DomainError("VALIDATION");
      await fn(user, parsed.data.applicationId);
      const eventId = await eventIdOfApplication(parsed.data.applicationId);
      if (eventId) revalidateEvent(eventId);
      return null;
    });
}

export async function cancelOwnAction(input: { applicationId: string }) {
  return applicationAction(cancelOwn)(input);
}
export async function approveAction(input: { applicationId: string }) {
  return applicationAction(approve)(input);
}
export async function rejectAction(input: { applicationId: string }) {
  return applicationAction(reject)(input);
}
export async function removeAction(input: { applicationId: string }) {
  return applicationAction(removeByOrganizer)(input);
}
export async function restoreAction(input: { applicationId: string }) {
  return applicationAction(restoreByOrganizer)(input);
}
export async function reconfirmAction(input: {
  applicationId: string;
  going: boolean;
}) {
  const going = input?.going === true;
  return applicationAction((user, id) => reconfirm(user, id, going))(input);
}
