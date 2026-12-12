"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Field, FormAlert, Input, PrimaryButton } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import type { CategoryOption } from "@/server/categories/service";
import { registerAction } from "@/server/users/actions";
import { RegisterSchema, type RegisterInput } from "@/server/users/schemas";

export function RegisterForm({ categories }: { categories: CategoryOption[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(RegisterSchema),
    defaultValues: { interestIds: [] },
  });
  const interestIds = useWatch({ control, name: "interestIds" }) ?? [];

  const toggle = (id: string) =>
    setValue(
      "interestIds",
      interestIds.includes(id)
        ? interestIds.filter((x) => x !== id)
        : [...interestIds, id],
    );

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    if (!agreed) return setError("Потрібно погодитися з правилами платформи");
    const res = await registerAction(values);
    if (!res.ok) return setError(res.error);
    router.replace("/me");
    router.refresh();
  });

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="border-line bg-surface flex flex-col gap-[22px] rounded-[32px] border p-10"
    >
      <div className="flex flex-col gap-2">
        <h1 className="text-[32px] font-bold">Реєстрація</h1>
        <p className="text-ink-muted">
          Один акаунт, щоб записуватися на події та створювати власні.
        </p>
      </div>
      {error ? <FormAlert>{error}</FormAlert> : null}
      <div className="grid grid-cols-2 gap-4">
        <Field label="Ім’я" error={errors.firstName?.message}>
          <Input
            autoComplete="given-name"
            placeholder="Олена"
            {...register("firstName")}
          />
        </Field>
        <Field label="Прізвище" error={errors.lastName?.message}>
          <Input
            autoComplete="family-name"
            placeholder="Коваль"
            {...register("lastName")}
          />
        </Field>
      </div>
      <Field label="Електронна пошта" error={errors.email?.message}>
        <Input
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          {...register("email")}
        />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field
          label="Телефон"
          hint="необов’язково"
          error={errors.phone?.message}
        >
          <Input
            type="tel"
            autoComplete="tel"
            placeholder="+380"
            {...register("phone")}
          />
        </Field>
        <Field
          label="Telegram"
          hint="необов’язково"
          error={errors.telegram?.message}
        >
          <Input placeholder="@username" {...register("telegram")} />
        </Field>
      </div>
      <p className="text-ink-muted -mt-2.5 text-[13px]">
        Контакти бачить лише організатор події, на яку ти записався.
      </p>
      <Field label="Пароль" error={errors.password?.message}>
        <Input
          type="password"
          autoComplete="new-password"
          placeholder="Від 8 символів, літери й цифри"
          {...register("password")}
        />
      </Field>
      {categories.length > 0 ? (
        <fieldset className="flex flex-col gap-2.5">
          <legend className="mb-2.5 font-semibold">
            Що тобі цікаво?{" "}
            <span className="text-ink-muted font-normal">
              Покажемо такі події першими
            </span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => {
              const on = interestIds.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(c.id)}
                  className={cn(
                    "min-h-11 cursor-pointer rounded-full px-4 py-2 text-sm font-semibold",
                    on
                      ? "bg-status border-ink border-[1.5px]"
                      : "border-line bg-surface border",
                  )}
                >
                  {on ? "✓ " : ""}
                  {c.name}
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : null}
      <label className="flex items-start gap-2.5 text-[15px]">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(e) => setAgreed(e.target.checked)}
          className="accent-ink mt-[3px] size-[18px]"
        />
        Погоджуюся з правилами платформи
      </label>
      <PrimaryButton type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Створюємо акаунт…" : "Створити акаунт"}
      </PrimaryButton>
      <p className="text-ink-muted text-center">
        Вже є акаунт?{" "}
        <Link href="/login" className="text-ink font-bold underline">
          Увійти
        </Link>
      </p>
    </form>
  );
}
