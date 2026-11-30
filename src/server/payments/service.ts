import type { Tx } from "../db";

export async function refundIfPaid(
  tx: Tx,
  applicationId: string,
  reason: string,
  now: Date = new Date(),
): Promise<void> {
  await tx.payment.updateMany({
    where: { applicationId, status: "PAID" },
    data: { status: "REFUNDED", refundedAt: now, refundReason: reason },
  });
  await tx.payment.updateMany({
    where: { applicationId, status: "PENDING" },
    data: { status: "FAILED" },
  });
}
