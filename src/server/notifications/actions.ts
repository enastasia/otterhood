"use server";

import { revalidatePath } from "next/cache";
import { runAction, type ActionResult } from "../action";
import { requireUser } from "../auth";
import { DomainError } from "../errors";
import { markAllRead } from "./service";

export async function markSeenAction(input: {
  upTo: string;
}): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await requireUser();
    const upTo = new Date(typeof input?.upTo === "string" ? input.upTo : "");
    if (Number.isNaN(upTo.getTime())) throw new DomainError("VALIDATION");
    await markAllRead(user, upTo);
    revalidatePath("/", "layout");
    return null;
  });
}
