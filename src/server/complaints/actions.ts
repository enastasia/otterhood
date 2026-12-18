"use server";

import { revalidatePath } from "next/cache";
import { runAction, type ActionResult } from "../action";
import { requireAdmin, requireUser } from "../auth";
import { DomainError } from "../errors";
import type { ComplaintInputRaw } from "./schemas";
import {
  blockUser,
  createComplaint,
  dismissComplaint,
  hideEvent,
  unblockUser,
} from "./service";

export async function createComplaintAction(
  input: ComplaintInputRaw,
): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await requireUser();
    await createComplaint(user, input);
    return null;
  });
}

type AdminFn = typeof hideEvent;

function adminAction(fn: AdminFn) {
  return async (input: { complaintId: string }): Promise<ActionResult<null>> =>
    runAction(async () => {
      const admin = await requireAdmin();
      if (typeof input?.complaintId !== "string" || !input.complaintId) {
        throw new DomainError("VALIDATION");
      }
      await fn(admin, input.complaintId);
      revalidatePath("/admin");
      revalidatePath("/events");
      return null;
    });
}

export async function hideEventAction(input: { complaintId: string }) {
  return adminAction(hideEvent)(input);
}

export async function blockUserAction(input: { complaintId: string }) {
  return adminAction(blockUser)(input);
}

export async function unblockUserAction(input: {
  userId: string;
}): Promise<ActionResult<null>> {
  return runAction(async () => {
    const admin = await requireAdmin();
    if (typeof input?.userId !== "string" || !input.userId) {
      throw new DomainError("VALIDATION");
    }
    await unblockUser(admin, input.userId);
    revalidatePath("/admin");
    revalidatePath("/events");
    return null;
  });
}

export async function dismissComplaintAction(input: { complaintId: string }) {
  return adminAction(dismissComplaint)(input);
}
