"use server";

import { revalidatePath } from "next/cache";
import { runAction, type ActionResult } from "../action";
import { requireUser } from "../auth";
import { markAllRead } from "./service";

export async function markAllReadAction(): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await requireUser();
    await markAllRead(user);
    revalidatePath("/notifications");
    revalidatePath("/", "layout");
    return null;
  });
}
