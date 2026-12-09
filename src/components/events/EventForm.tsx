"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { CoverPicker, uploadCover } from "@/components/ui/CoverPicker";
import { FormAlert, inputClass } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { categoryBg } from "@/lib/category-colors";
import { formatCardDate, formatKyiv, toUtcFromKyiv } from "@/lib/dates";
import { formatUah } from "@/lib/money";
import { pluralUk } from "@/lib/plural";
import { cn } from "@/lib/utils";
import type { CategoryForForm } from "@/server/categories/service";
import { createEventAction, updateEventAction } from "@/server/events/actions";
import type { EventFormValues } from "@/server/events/schemas";
import { uploadEventCoverAction } from "@/server/storage/actions";
import { buildSeriesDates } from "@/server/events/series";

const section =
  "bg-surface border-line flex flex-col gap-4 rounded-3xl border p-7";
const label = "flex flex-col gap-1.5 font-semibold";
const hint = "text-ink-muted text-[13px] font-normal";
const LOCK_DATE = "Змінити можна лише через перенесення";
const LOCK_PRICE = "Не можна змінити після першої заявки";

function Hint({ children }: { children: ReactNode }) {
  return <span className={hint}>{children}</span>;
}

export function EventForm({
  mode,
  eventId,
  categories,
  communities,
  initial,
  hasApplications = false,
}: {
  mode: "create" | "edit";
  eventId?: string;
  categories: CategoryForForm[];
  communities: { id: string; name: string }[];
  initial: EventFormValues;
  hasApplications?: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [v, setV] = useState<EventFormValues>(initial);
  const [error, setError] = useState<string | null>(null);
  const [cover, setCover] = useState<File | null>(null);
  const coverPreview = useMemo(
    () => (cover ? URL.createObjectURL(cover) : null),
    [cover],
  );
  useEffect(
    () => () => {
      if (coverPreview) URL.revokeObjectURL(coverPreview);
    },
    [coverPreview],
  );
  const sendCover = async (id: string) => {
    if (!cover) return;
    const err = await uploadCover(
      uploadEventCoverAction,
      { eventId: id },
      cover,
    );
    if (err) toast("error", `Обкладинку не збережено: ${err}`);
  };
  const [pending, startTransition] = useTransition();
  const set = <K extends keyof EventFormValues>(
    k: K,
    val: EventFormValues[K],
  ) => setV((prev) => ({ ...prev, [k]: val }));

  const category = categories.find((c) => c.id === v.categoryId);
  const dateLocked = mode === "edit";
  const moneyLocked = mode === "edit" && hasApplications;

  const startsAt = useMemo(() => {
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(v.date) ||
      !/^\d{2}:\d{2}$/.test(v.startTime)
    ) {
      return null;
    }
    return toUtcFromKyiv(v.date, v.startTime);
  }, [v.date, v.startTime]);

  const seriesDates = useMemo(() => {
    if (!v.isSeries || !startsAt) return null;
    try {
      return buildSeriesDates(startsAt, v.frequency, Number(v.count));
    } catch {
      return null;
    }
  }, [v.isSeries, v.frequency, v.count, startsAt]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const common = {
      title: v.title,
      description: v.description,
      categoryId: v.categoryId,
      communityId: v.communityId,
      endTime: v.endTime,
      format: v.format,
      city: v.city,
      address: v.address,
      onlineUrl: v.onlineUrl,
      capacity: v.capacity,
      priceUah: v.priceUah,
      confirmationMode: v.confirmationMode,
      categoryFields: v.categoryFields,
    };
    startTransition(async () => {
      if (mode === "create") {
        const res = await createEventAction({
          ...common,
          date: v.date,
          startTime: v.startTime,
          series: v.isSeries
            ? { frequency: v.frequency, count: v.count }
            : undefined,
        });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        await sendCover(res.data.eventIds[0]);
        toast(
          "done",
          res.data.eventIds.length > 1
            ? `Серію з ${res.data.eventIds.length} подій опубліковано`
            : "Подію опубліковано",
        );
        router.push(`/events/${res.data.eventIds[0]}/manage`);
      } else if (eventId) {
        const res = await updateEventAction({ eventId, data: common });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        await sendCover(eventId);
        toast("done", "Зміни збережено");
        router.push(`/events/${eventId}/manage`);
      }
    });
  };

  const capacity = Number(v.capacity) || 0;
  const priceKop = Math.round((Number(v.priceUah) || 0) * 100);

  return (
    <div className="flex flex-wrap items-start gap-8">
      <form
        onSubmit={submit}
        className="flex min-w-0 flex-[999_1_600px] flex-col gap-5"
        noValidate
      >
        {error ? <FormAlert>{error}</FormAlert> : null}

        <section className={section}>
          <h2 className="text-xl font-semibold">Основне</h2>
          <label className={label}>
            Назва
            <input
              className={inputClass}
              required
              maxLength={120}
              value={v.title}
              onChange={(e) => set("title", e.target.value)}
            />
          </label>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
            <label className={label}>
              Категорія
              <select
                className={inputClass}
                required
                value={v.categoryId}
                onChange={(e) => {
                  set("categoryId", e.target.value);
                  set("categoryFields", {});
                }}
              >
                <option value="" disabled>
                  Оберіть категорію
                </option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={label}>
              <span>
                Спільнота <Hint>необовʼязково</Hint>
              </span>
              <select
                className={inputClass}
                value={v.communityId}
                onChange={(e) => set("communityId", e.target.value)}
              >
                <option value="">Без спільноти</option>
                {communities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className={label}>
            Опис
            <textarea
              className={cn(inputClass, "min-h-28")}
              rows={4}
              required
              maxLength={5000}
              placeholder="Що будемо робити, для кого підійде, що взяти з собою"
              value={v.description}
              onChange={(e) => set("description", e.target.value)}
            />
          </label>
          <CoverPicker file={cover} onChange={setCover} onError={setError} />
        </section>

        <section className={section}>
          <h2 className="text-xl font-semibold">Коли і де</h2>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-4">
            <label className={label}>
              Дата
              <input
                type="date"
                className={inputClass}
                required
                disabled={dateLocked}
                value={v.date}
                onChange={(e) => set("date", e.target.value)}
              />
            </label>
            <label className={label}>
              Початок
              <input
                type="time"
                className={inputClass}
                required
                disabled={dateLocked}
                value={v.startTime}
                onChange={(e) => set("startTime", e.target.value)}
              />
            </label>
            <label className={label}>
              <span>
                Кінець <Hint>необовʼязково</Hint>
              </span>
              <input
                type="time"
                className={inputClass}
                value={v.endTime}
                onChange={(e) => set("endTime", e.target.value)}
              />
            </label>
          </div>
          {dateLocked ? <Hint>Дата й час початку: {LOCK_DATE}.</Hint> : null}

          <div role="radiogroup" aria-label="Формат" className="flex gap-2">
            {(["OFFLINE", "ONLINE"] as const).map((f) => (
              <button
                key={f}
                type="button"
                role="radio"
                aria-checked={v.format === f}
                onClick={() => set("format", f)}
                className={cn(
                  "border-ink min-h-11 cursor-pointer rounded-xl border px-[18px] py-2.5 font-bold",
                  v.format === f
                    ? "bg-ink text-on-primary"
                    : "bg-surface text-ink",
                )}
              >
                {f === "OFFLINE" ? "Офлайн" : "Онлайн"}
              </button>
            ))}
          </div>
          {v.format === "OFFLINE" ? (
            <div className="grid grid-cols-[1fr_2fr] gap-4">
              <label className={label}>
                Місто
                <input
                  className={inputClass}
                  required
                  value={v.city}
                  onChange={(e) => set("city", e.target.value)}
                />
              </label>
              <label className={label}>
                <span>
                  Адреса <Hint>побачать лише учасники</Hint>
                </span>
                <input
                  className={inputClass}
                  placeholder="Вулиця, будинок"
                  value={v.address}
                  onChange={(e) => set("address", e.target.value)}
                />
              </label>
            </div>
          ) : (
            <label className={label}>
              <span>
                Посилання на зустріч <Hint>побачать лише учасники</Hint>
              </span>
              <input
                type="url"
                className={inputClass}
                placeholder="https://"
                required
                value={v.onlineUrl}
                onChange={(e) => set("onlineUrl", e.target.value)}
              />
            </label>
          )}

          {mode === "create" ? (
            <>
              <label className="flex items-center gap-2.5 font-semibold">
                <input
                  type="checkbox"
                  className="size-5 accent-[var(--ink)]"
                  checked={v.isSeries}
                  onChange={(e) => set("isSeries", e.target.checked)}
                />
                Повторювати подію (серія)
              </label>
              {v.isSeries ? (
                <div className="bg-bg flex flex-col gap-3 rounded-2xl p-[18px]">
                  <div className="grid grid-cols-2 gap-4">
                    <label className={label}>
                      Як часто
                      <select
                        className={inputClass}
                        value={v.frequency}
                        onChange={(e) =>
                          set(
                            "frequency",
                            e.target.value === "MONTHLY" ? "MONTHLY" : "WEEKLY",
                          )
                        }
                      >
                        <option value="WEEKLY">Щотижня</option>
                        <option value="MONTHLY">Щомісяця</option>
                      </select>
                    </label>
                    <label className={label}>
                      <span>
                        Скільки разів <Hint>від 2 до 26</Hint>
                      </span>
                      <input
                        type="number"
                        min={2}
                        max={26}
                        className={inputClass}
                        value={v.count}
                        onChange={(e) => set("count", e.target.value)}
                      />
                    </label>
                  </div>
                  <span className="text-sm">
                    {seriesDates
                      ? `Буде створено ${seriesDates.length} ${pluralUk(seriesDates.length, ["подію", "події", "подій"])}: ${seriesDates.map((d) => formatKyiv(d, "d MMMM")).join(", ")}. На кожну записуються окремо.`
                      : "Оберіть дату та кількість повторів від 2 до 26."}
                  </span>
                </div>
              ) : null}
            </>
          ) : null}
        </section>

        <section className={section}>
          <h2 className="text-xl font-semibold">Учасники й оплата</h2>
          <div className="grid grid-cols-2 gap-4">
            <label className={label}>
              Кількість місць
              <input
                type="number"
                min={1}
                className={inputClass}
                required
                value={v.capacity}
                onChange={(e) => set("capacity", e.target.value)}
              />
            </label>
            <label className={label}>
              <span>
                Ціна, грн <Hint>0 — безкоштовно</Hint>
              </span>
              <input
                type="number"
                min={0}
                step="0.01"
                className={inputClass}
                disabled={moneyLocked}
                value={v.priceUah}
                onChange={(e) => set("priceUah", e.target.value)}
              />
            </label>
          </div>
          <fieldset
            disabled={moneyLocked}
            className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3 disabled:opacity-60"
          >
            <legend className="mb-2.5 font-semibold">Як приймати заявки</legend>
            {(
              [
                [
                  "AUTO",
                  "Автоматично",
                  "Хто перший записався й оплатив — той іде",
                ],
                ["MANUAL", "Вручну", "Ви переглядаєте кожну заявку"],
              ] as const
            ).map(([value, title, text]) => (
              <label
                key={value}
                className={cn(
                  "flex cursor-pointer items-start gap-2.5 rounded-2xl p-3.5",
                  v.confirmationMode === value
                    ? "border-ink border-2"
                    : "border-line border",
                )}
              >
                <input
                  type="radio"
                  name="confirmationMode"
                  className="mt-[3px] size-[18px] accent-[var(--ink)]"
                  checked={v.confirmationMode === value}
                  onChange={() => set("confirmationMode", value)}
                />
                <span>
                  <b>{title}</b>
                  <br />
                  <span className="text-ink-muted text-sm">{text}</span>
                </span>
              </label>
            ))}
          </fieldset>
          {moneyLocked ? (
            <Hint>Ціна й спосіб підтвердження: {LOCK_PRICE}.</Hint>
          ) : null}
        </section>

        {category && category.fields.length ? (
          <section className={section}>
            <h2 className="text-xl font-semibold">
              Деталі для категорії «{category.name}»
            </h2>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
              {category.fields.map((f) => (
                <label key={f.key} className={label}>
                  <span>
                    {f.label} {f.required ? null : <Hint>необовʼязково</Hint>}
                  </span>
                  {f.type === "select" ? (
                    <select
                      className={inputClass}
                      value={v.categoryFields[f.key] ?? ""}
                      onChange={(e) =>
                        set("categoryFields", {
                          ...v.categoryFields,
                          [f.key]: e.target.value,
                        })
                      }
                    >
                      <option value="">—</option>
                      {(f.options ?? []).map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={f.type === "number" ? "number" : "text"}
                      className={inputClass}
                      value={v.categoryFields[f.key] ?? ""}
                      onChange={(e) =>
                        set("categoryFields", {
                          ...v.categoryFields,
                          [f.key]: e.target.value,
                        })
                      }
                    />
                  )}
                </label>
              ))}
            </div>
          </section>
        ) : null}

        <div className="flex flex-wrap gap-3">
          <button
            type="submit"
            disabled={pending}
            className="bg-primary text-on-primary cursor-pointer rounded-2xl px-8 py-[15px] text-[17px] font-bold hover:opacity-90 disabled:opacity-60"
          >
            {pending
              ? "Зберігаємо…"
              : mode === "create"
                ? "Опублікувати"
                : "Зберегти зміни"}
          </button>
          <Link
            href={
              mode === "edit" && eventId
                ? `/events/${eventId}/manage`
                : "/me/events"
            }
            className="px-5 py-[15px] font-semibold"
          >
            Скасувати
          </Link>
        </div>
      </form>

      <aside className="flex max-w-[360px] flex-[1_1_300px] flex-col gap-3 lg:sticky lg:top-6">
        <span className="text-ink-muted text-sm font-bold">
          Так подію побачать у каталозі
        </span>
        <div className="bg-surface border-line flex flex-col overflow-hidden rounded-3xl border">
          <div
            className={cn(
              "flex h-32 items-start justify-between gap-2 bg-cover bg-center p-3.5",
              !coverPreview && categoryBg(category?.sortOrder ?? 0),
            )}
            style={
              coverPreview
                ? { backgroundImage: `url(${JSON.stringify(coverPreview)})` }
                : undefined
            }
          >
            <span className="bg-surface rounded-full px-3 py-1 text-[13px] font-bold">
              {category?.name ?? "Категорія"}
            </span>
            <span className="bg-ink text-on-primary rounded-full px-3 py-1 text-[13px] font-bold whitespace-nowrap">
              {formatUah(priceKop)}
            </span>
          </div>
          <div className="flex flex-col gap-2 p-[18px]">
            <span className="text-ink-muted text-sm font-bold">
              {startsAt ? formatCardDate(startsAt) : "Дата й час"}
            </span>
            <span className="font-heading text-[17px] leading-[1.3] font-semibold">
              {v.title || "Назва події"}
            </span>
            <span className="text-ink-muted text-sm">
              {v.format === "ONLINE" ? "Онлайн" : v.city || "Місто"}
            </span>
            <span className="bg-status self-start rounded-full px-3 py-1 text-[13px] font-bold">
              {capacity}{" "}
              {pluralUk(capacity, [
                "вільне місце",
                "вільні місця",
                "вільних місць",
              ])}
            </span>
          </div>
        </div>
      </aside>
    </div>
  );
}
