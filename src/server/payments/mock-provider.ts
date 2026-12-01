import type { Payment } from "@/generated/prisma/client";
import type { PaymentProvider } from "./provider";

export class MockPaymentProvider implements PaymentProvider {
  async createCheckout(p: Payment): Promise<{ url: string }> {
    return { url: `/mock-pay/${p.id}` };
  }

  async refund(): Promise<void> {}
}

export const paymentProvider: PaymentProvider = new MockPaymentProvider();
