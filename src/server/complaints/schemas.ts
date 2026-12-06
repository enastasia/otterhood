import { z } from "zod";

export const ComplaintInput = z.discriminatedUnion("targetType", [
  z.object({
    targetType: z.literal("EVENT"),
    eventId: z.string().min(1),
    reason: z.string().trim().min(3, "Опишіть, що сталося").max(1000),
  }),
  z.object({
    targetType: z.literal("USER"),
    targetUserId: z.string().min(1),
    reason: z.string().trim().min(3, "Опишіть, що сталося").max(1000),
  }),
]);

export type ComplaintInputRaw = {
  targetType: "EVENT" | "USER";
  eventId?: string;
  targetUserId?: string;
  reason: string;
};

export const COMPLAINT_STATUSES = ["OPEN", "RESOLVED", "DISMISSED"] as const;
export type ComplaintStatusFilter = (typeof COMPLAINT_STATUSES)[number];
