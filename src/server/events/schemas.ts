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
    z
      .url({
        protocol: /^https?$/,
        hostname: z.regexes.domain,
        error: "Посилання має починатися з http:// або https://",
      })
      .optional(),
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

export type CatalogFilters = {
  categoryIds?: string[];
  when?: "today" | "weekend" | "week";
  city?: string;
  format?: "OFFLINE" | "ONLINE";
  priceMin?: number;
  priceMax?: number;
  freeOnly?: boolean;
  hasSeats?: boolean;
  sort?: "soonest" | "cheapest";
  q?: string;
};

const WHENS = ["today", "weekend", "week"] as const;
const SORTS = ["soonest", "cheapest"] as const;

const oneOf = <T extends string>(list: readonly T[], v: string | null) =>
  v !== null && (list as readonly string[]).includes(v) ? (v as T) : undefined;

const price = (v: string | null) => {
  if (v === null || v.trim() === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};

const text = (v: string | null, max = 80) => {
  const t = v?.trim().slice(0, max);
  return t ? t : undefined;
};

export function parseCatalogParams(sp: URLSearchParams): CatalogFilters {
  const f: CatalogFilters = {};
  const cats = sp
    .getAll("cat")
    .map((c) => c.trim())
    .filter((c) => c.length > 0 && c.length <= 64);
  if (cats.length) f.categoryIds = cats.slice(0, 20);
  const when = oneOf(WHENS, sp.get("when"));
  if (when) f.when = when;
  const city = text(sp.get("city"));
  if (city) f.city = city;
  const format = sp.get("format")?.toUpperCase() ?? null;
  if (format === "OFFLINE" || format === "ONLINE") f.format = format;
  const min = price(sp.get("min"));
  if (min !== undefined) f.priceMin = min;
  const max = price(sp.get("max"));
  if (max !== undefined) f.priceMax = max;
  if (sp.get("free") === "1") f.freeOnly = true;
  if (sp.get("seats") === "1") f.hasSeats = true;
  const sort = oneOf(SORTS, sp.get("sort"));
  if (sort) f.sort = sort;
  const q = text(sp.get("q"), 100);
  if (q) f.q = q;
  return f;
}

export function catalogQueryString(f: CatalogFilters): string {
  const sp = new URLSearchParams();
  for (const c of f.categoryIds ?? []) sp.append("cat", c);
  if (f.when) sp.set("when", f.when);
  if (f.city) sp.set("city", f.city);
  if (f.format) sp.set("format", f.format.toLowerCase());
  if (f.priceMin !== undefined) sp.set("min", String(f.priceMin));
  if (f.priceMax !== undefined) sp.set("max", String(f.priceMax));
  if (f.freeOnly) sp.set("free", "1");
  if (f.hasSeats) sp.set("seats", "1");
  if (f.sort) sp.set("sort", f.sort);
  if (f.q) sp.set("q", f.q);
  return sp.toString();
}

export function toUrlSearchParams(
  sp: Record<string, string | string[] | undefined>,
): URLSearchParams {
  const out = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    for (const item of Array.isArray(v) ? v : v === undefined ? [] : [v]) {
      out.append(k, item);
    }
  }
  return out;
}

export type EventFormValues = {
  title: string;
  description: string;
  categoryId: string;
  communityId: string;
  date: string;
  startTime: string;
  endTime: string;
  format: "OFFLINE" | "ONLINE";
  city: string;
  address: string;
  onlineUrl: string;
  capacity: string;
  priceUah: string;
  confirmationMode: "AUTO" | "MANUAL";
  categoryFields: Record<string, string>;
  isSeries: boolean;
  frequency: "WEEKLY" | "MONTHLY";
  count: string;
};
