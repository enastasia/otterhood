import { DomainError, errorMessageUk } from "./errors";

export type ActionResult<T> =
  { ok: true; data: T } | { ok: false; error: string };

export const GENERIC_ERROR_UK = "Щось пішло не так. Спробуйте ще раз.";

export async function runAction<T>(
  fn: () => Promise<T>,
): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (err) {
    if (err instanceof DomainError) {
      return { ok: false, error: errorMessageUk(err.code) };
    }
    console.error(err);
    return { ok: false, error: GENERIC_ERROR_UK };
  }
}
