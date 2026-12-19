"use server";

import { revalidatePath } from "next/cache";
import { runAction, type ActionResult } from "../action";
import { requireUser } from "../auth";
import { DomainError } from "../errors";
import { markAllRead, markRead } from "./service";

export async function markReadAction(input: {
  notificationId: string;
}): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await requireUser();
    if (typeof input?.notificationId !== "string" || !input.notificationId) {
      throw new DomainError("VALIDATION");
    }
    await markRead(user, input.notificationId);
    revalidatePath("/", "layout");
    return null;
  });
}

export async function markAllReadAction(): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await requireUser();
    await markAllRead(user);
    revalidatePath("/", "layout");
    return null;
  });
}
