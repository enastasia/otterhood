"use server";

import { revalidatePath } from "next/cache";
import { runAction, type ActionResult } from "../action";
import { requireUser } from "../auth";
import { setCommunityCover } from "../communities/service";
import { DomainError } from "../errors";
import { setEventCover } from "../events/service";
import { setAvatar } from "../users/service";

function fileFrom(formData: FormData): File {
  const file = formData.get("file");
  if (!(file instanceof File)) throw new DomainError("VALIDATION");
  return file;
}

function idFrom(formData: FormData, name: string): string {
  const id = formData.get(name);
  if (typeof id !== "string" || !id) throw new DomainError("VALIDATION");
  return id;
}

export async function uploadAvatarAction(
  formData: FormData,
): Promise<ActionResult<{ url: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const url = await setAvatar(user, fileFrom(formData));
    revalidatePath("/", "layout");
    return { url };
  });
}

export async function uploadEventCoverAction(
  formData: FormData,
): Promise<ActionResult<{ url: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const eventId = idFrom(formData, "eventId");
    const url = await setEventCover(user, eventId, fileFrom(formData));
    revalidatePath(`/events/${eventId}`);
    revalidatePath("/events");
    return { url };
  });
}

export async function uploadCommunityCoverAction(
  formData: FormData,
): Promise<ActionResult<{ url: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const id = idFrom(formData, "communityId");
    const url = await setCommunityCover(user, id, fileFrom(formData));
    revalidatePath(`/communities/${id}`);
    revalidatePath("/communities");
    return { url };
  });
}
