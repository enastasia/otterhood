"use server";

import { headers } from "next/headers";
import { runAction, type ActionResult } from "../action";
import { auth } from "../auth";
import type { LoginInput, RegisterInput } from "./schemas";
import { registerUser, signInUser } from "./service";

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
