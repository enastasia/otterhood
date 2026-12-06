import { z } from "zod";

export const CommunityInput = z.object({
  name: z.string().trim().min(3, "Мінімум 3 символи").max(80),
  description: z.string().trim().min(10, "Мінімум 10 символів").max(2000),
  categoryId: z.string().min(1, "Оберіть категорію"),
});

export type CommunityInputRaw = z.input<typeof CommunityInput>;
