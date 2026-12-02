import { z } from "zod";
import { SERIES_MAX, SERIES_MIN } from "./series";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const blankToUndefined = (v: unknown) =>
  typeof v === "string" && v.trim() === "" ? undefined : v;
const optionalText = (max: number) =>
  z.preprocess(blankToUndefined, z.string().trim().max(max).optional());

export const CategoryFieldSchema = z.object({
  key: z.string(),
  label: z.string(),
  type: z.enum(["text", "number", "select"]),
  options: z.array(z.string()).optional(),
  required: z.boolean().optional(),
});
export type CategoryField = z.infer<typeof CategoryFieldSchema>;

const EventBase = z.object({
  title: z.string().trim().min(3, "Мінімум 3 символи").max(120),
  description: z.string().trim().min(10, "Мінімум 10 символів").max(5000),
  categoryId: z.string().min(1, "Оберіть категорію"),
  communityId: z.preprocess(blankToUndefined, z.string().optional()),
  endTime: z.preprocess(
    blankToUndefined,
    z.string().regex(TIME, "Формат ГГ:ХХ").optional(),
  ),
  format: z.enum(["OFFLINE", "ONLINE"]),
  city: optionalText(80),
  address: optionalText(200),
  onlineUrl: z.preprocess(
    blankToUndefined,
    z.url("Некоректне посилання").optional(),
  ),
  capacity: z.coerce
    .number()
    .int("Ціле число")
    .min(1, "Щонайменше 1 місце")
    .max(10_000),
  priceUah: z.coerce.number().min(0, "Не менше 0").max(100_000),
  confirmationMode: z.enum(["AUTO", "MANUAL"]),
  categoryFields: z.record(z.string(), z.unknown()).default({}),
});

function placeRules(
  v: { format: "OFFLINE" | "ONLINE"; city?: string; onlineUrl?: string },
  ctx: z.RefinementCtx,
) {
  if (v.format === "OFFLINE" && !v.city) {
    ctx.addIssue({ code: "custom", path: ["city"], message: "Вкажіть місто" });
  }
  if (v.format === "ONLINE" && !v.onlineUrl) {
    ctx.addIssue({
      code: "custom",
      path: ["onlineUrl"],
      message: "Вкажіть посилання на зустріч",
    });
  }
}

export const EventInput = EventBase.extend({
  date: z.string().regex(DATE, "Оберіть дату"),
  startTime: z.string().regex(TIME, "Формат ГГ:ХХ"),
  series: z
    .object({
      frequency: z.enum(["WEEKLY", "MONTHLY"]),
      count: z.coerce.number().int().min(SERIES_MIN).max(SERIES_MAX),
    })
    .optional(),
}).superRefine(placeRules);

export const EventUpdateInput = EventBase.superRefine(placeRules);

export type EventInputRaw = z.input<typeof EventInput>;
export type EventInputData = z.output<typeof EventInput>;
export type EventUpdateRaw = z.input<typeof EventUpdateInput>;
