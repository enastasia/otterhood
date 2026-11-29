"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Field, FormAlert, Input, PrimaryButton } from "@/components/ui/field";
import { loginAction } from "@/server/users/actions";
import { LoginSchema, type LoginInput } from "@/server/users/schemas";

export function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [rememberMe, setRememberMe] = useState(true);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(LoginSchema) });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    const res = await loginAction({ ...values, rememberMe });
    if (!res.ok) return setError(res.error);
    router.replace(next);
    router.refresh();
  });

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="border-line bg-surface flex flex-[1_1_400px] flex-col gap-5 rounded-[32px] border p-10"
    >
      <h1 className="text-[32px] font-bold">Вхід</h1>
      {error ? <FormAlert>{error}</FormAlert> : null}
      <Field label="Електронна пошта" error={errors.email?.message}>
        <Input
          type="email"
          autoComplete="email"
          aria-invalid={!!errors.email || !!error}
          {...register("email")}
        />
      </Field>
      <Field label="Пароль" error={errors.password?.message}>
        <Input
          type="password"
          autoComplete="current-password"
          aria-invalid={!!errors.password || !!error}
          {...register("password")}
        />
      </Field>
      <label className="flex items-center gap-2.5 text-[15px]">
        <input
          type="checkbox"
          checked={rememberMe}
          onChange={(e) => setRememberMe(e.target.checked)}
          className="accent-ink size-[18px]"
        />
        Запам’ятати мене
      </label>
      <PrimaryButton type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Входимо…" : "Увійти"}
      </PrimaryButton>
      <p className="text-ink-muted text-center">
        Ще немає акаунта?{" "}
        <Link href="/register" className="text-ink font-bold underline">
          Зареєструватися
        </Link>
      </p>
    </form>
  );
}
