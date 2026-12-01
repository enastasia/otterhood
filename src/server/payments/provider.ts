import type { Payment } from "@/generated/prisma/client";

export interface PaymentProvider {
  createCheckout(p: Payment): Promise<{ url: string }>;
  refund(p: Payment): Promise<void>;
}
