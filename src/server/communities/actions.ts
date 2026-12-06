"use server";

import { revalidatePath } from "next/cache";
import { runAction, type ActionResult } from "../action";
import { requireUser } from "../auth";
import { DomainError } from "../errors";
import type { CommunityInputRaw } from "./schemas";
import { createCommunity, joinCommunity, leaveCommunity } from "./service";

export async function createCommunityAction(
  input: CommunityInputRaw,
): Promise<ActionResult<{ id: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const res = await createCommunity(user, input);
    revalidatePath("/communities");
    return res;
  });
}

function membershipAction(
  fn: (
    user: Awaited<ReturnType<typeof requireUser>>,
    id: string,
  ) => Promise<void>,
) {
  return async (input: { communityId: string }): Promise<ActionResult<null>> =>
    runAction(async () => {
      const user = await requireUser();
      if (typeof input?.communityId !== "string" || !input.communityId) {
        throw new DomainError("VALIDATION");
      }
      await fn(user, input.communityId);
      revalidatePath(`/communities/${input.communityId}`);
      revalidatePath("/communities");
      revalidatePath("/me");
      return null;
    });
}

export async function joinCommunityAction(input: { communityId: string }) {
  return membershipAction(joinCommunity)(input);
}

export async function leaveCommunityAction(input: { communityId: string }) {
  return membershipAction(leaveCommunity)(input);
}
