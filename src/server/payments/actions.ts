"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { runAction, type ActionResult } from "../action";
import { requireUser } from "../auth";
import { DomainError } from "../errors";
import { ApplicationIdSchema } from "../applications/schemas";
import { simulateProvider, startCheckout } from "./service";

export async function startCheckoutAction(input: {
  applicationId: string;
}): Promise<ActionResult<{ url: string }>> {
  return runAction(async () => {
    const user = await requireUser();
    const parsed = ApplicationIdSchema.safeParse(input);
    if (!parsed.success) throw new DomainError("VALIDATION");
    return startCheckout(user, parsed.data.applicationId);
  });
}

const SimulateSchema = z.object({
  paymentId: z.string().min(1),
  outcome: z.enum(["paid", "failed"]),
});

export async function simulatePaymentAction(formData: FormData) {
  const parsed = SimulateSchema.safeParse({
    paymentId: formData.get("paymentId"),
    outcome: formData.get("outcome"),
  });
  if (!parsed.success) redirect("/me");
  let eventId: string;
  try {
    const user = await requireUser();
    eventId = await simulateProvider(
      user,
      parsed.data.paymentId,
      parsed.data.outcome,
    );
  } catch (err) {
    console.error(err);
    redirect(`/mock-pay/${parsed.data.paymentId}?error=1`);
  }
  revalidatePath(`/events/${eventId}`);
  revalidatePath("/me/events");
  redirect(`/events/${eventId}?pay=${parsed.data.outcome}`);
}
