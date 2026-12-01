import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../env";

export function signPayload(
  body: string,
  secret: string = env.PAYMENT_WEBHOOK_SECRET,
): string {
  return createHmac("sha256", secret).update(body).digest("hex");
}

export function verifySignature(
  body: string,
  signature: string | null,
): boolean {
  if (!signature) return false;
  const expected = Buffer.from(signPayload(body), "hex");
  const given = Buffer.from(signature, "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}
