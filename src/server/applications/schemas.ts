import { z } from "zod";

export const EventIdSchema = z.object({ eventId: z.string().min(1) });
export const ApplicationIdSchema = z.object({
  applicationId: z.string().min(1),
});
