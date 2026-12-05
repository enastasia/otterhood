"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FormAlert, inputClass } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { updateProfileAction } from "@/server/users/actions";

export function ProfileForm({
  initial,
}: {
  initial: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    telegram: string;
  };
}) {
  const router = useRouter();
  const toast = useToast();
  const [v, setV] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const field = (key: keyof typeof v, label: string, type = "text") => (
    <label className="flex flex-col gap-1.5 font-semibold">
      {label}
      <input
        type={type}
        className={inputClass}
        value={v[key]}
        disabled={key === "email"}
        onChange={(e) => setV({ ...v, [key]: e.target.value })}
      />
    </label>
  );

  return (
    <form
      className="bg-surface border-line flex flex-col gap-4 rounded-3xl border p-7"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        startTransition(async () => {
          const res = await updateProfileAction({
            firstName: v.firstName,
            lastName: v.lastName,
            phone: v.phone,
            telegram: v.telegram,
          });
          if (!res.ok) setError(res.error);
          else {
            toast("done", "Профіль збережено");
            router.refresh();
          }
        });
      }}
    >
      <h2 className="text-xl font-semibold">Особисті дані</h2>
      {error ? <FormAlert>{error}</FormAlert> : null}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4">
        {field("firstName", "Імʼя")}
        {field("lastName", "Прізвище")}
        {field("email", "Електронна пошта", "email")}
        {field("phone", "Телефон", "tel")}
        {field("telegram", "Telegram")}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="submit"
          disabled={pending}
          className="bg-primary text-on-primary min-h-12 cursor-pointer rounded-2xl px-6 font-bold disabled:opacity-60"
        >
          Зберегти
        </button>
        <span className="text-ink-muted text-sm">
          Контакти бачать лише організатори твоїх подій.
        </span>
      </div>
    </form>
  );
}
