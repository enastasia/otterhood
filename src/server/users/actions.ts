"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { runAction, type ActionResult } from "../action";
import { auth, requireUser } from "../auth";
import type { LoginInput, ProfileInput, RegisterInput } from "./schemas";
import {
  registerUser,
  setInterests,
  signInUser,
  updateProfile,
} from "./service";

export async function registerAction(
  input: RegisterInput,
): Promise<ActionResult<null>> {
  return runAction(async () => {
    await registerUser(input);
    return null;
  });
}

export async function loginAction(
  input: LoginInput & { rememberMe?: boolean },
): Promise<ActionResult<null>> {
  return runAction(async () => {
    await signInUser(input, await headers());
    return null;
  });
}

export async function logoutAction(): Promise<void> {
  await auth.api.signOut({ headers: await headers() });
}

export async function signOutAndRedirect(): Promise<void> {
  await auth.api.signOut({ headers: await headers() });
  redirect("/login");
}

export async function updateProfileAction(
  input: ProfileInput,
): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await requireUser();
    await updateProfile(user, input);
    revalidatePath("/me");
    revalidatePath("/", "layout");
    return null;
  });
}

export async function setInterestsAction(input: {
  categoryIds: string[];
}): Promise<ActionResult<null>> {
  return runAction(async () => {
    const user = await requireUser();
    const ids = Array.isArray(input?.categoryIds)
      ? input.categoryIds.filter((x): x is string => typeof x === "string")
      : [];
    await setInterests(user, ids);
    revalidatePath("/me");
    return null;
  });
}
