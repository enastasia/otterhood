"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CoverPicker, uploadCover } from "@/components/ui/CoverPicker";
import { FormAlert, inputClass } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { createCommunityAction } from "@/server/communities/actions";
import { uploadCommunityCoverAction } from "@/server/storage/actions";

export function CommunityForm({
  categories,
}: {
  categories: { id: string; name: string }[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [cover, setCover] = useState<File | null>(null);
  const [pending, startTransition] = useTransition();
  const label = "flex flex-col gap-1.5 font-semibold";

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        startTransition(async () => {
          const res = await createCommunityAction({
            name,
            categoryId,
            description,
          });
          if (!res.ok) {
            setError(res.error);
            return;
          }
          if (cover) {
            const err = await uploadCover(
              uploadCommunityCoverAction,
              { communityId: res.data.id },
              cover,
            );
            if (err) toast("error", `Обкладинку не збережено: ${err}`);
          }
          toast("done", "Спільноту створено");
          router.push(`/communities/${res.data.id}`);
        });
      }}
      className="bg-surface border-line flex flex-col gap-[18px] rounded-[28px] border p-8"
    >
      {error ? <FormAlert>{error}</FormAlert> : null}
      <label className={label}>
        Назва
        <input
          className={inputClass}
          placeholder="Наприклад: Настолки на Подолі"
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label className={label}>
        Категорія
        <select
          className={inputClass}
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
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
        Опис
        <textarea
          rows={4}
          maxLength={2000}
          className={inputClass}
          placeholder="Хто ви, як часто збираєтесь, кого чекаєте"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>
      <CoverPicker file={cover} onChange={setCover} onError={setError} />
      <fieldset className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3">
        <legend className="mb-2.5 font-semibold">Хто може вступити</legend>
        <label className="border-ink flex items-start gap-2.5 rounded-2xl border-2 p-3.5">
          <input
            type="radio"
            name="access"
            checked
            readOnly
            className="mt-[3px] size-[18px] accent-[var(--ink)]"
          />
          <span>
            <b>Усі охочі</b>
            <br />
            <span className="text-ink-muted text-sm">
              Будь-хто вступає одним натиском
            </span>
          </span>
        </label>
        <label className="border-line text-ink-muted flex items-start gap-2.5 rounded-2xl border p-3.5">
          <input
            type="radio"
            name="access"
            disabled
            className="mt-[3px] size-[18px]"
          />
          <span>
            <b>За запрошенням</b>{" "}
            <span className="bg-status text-ink rounded-full px-2 py-0.5 text-xs font-bold">
              Незабаром
            </span>
            <br />
            <span className="text-sm">Ви схвалюєте кожного учасника</span>
          </span>
        </label>
      </fieldset>
      <div className="mt-1.5 flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={pending}
          className="bg-primary text-on-primary cursor-pointer rounded-2xl px-8 py-[15px] text-[17px] font-bold disabled:opacity-60"
        >
          Створити
        </button>
        <Link href="/communities" className="px-5 py-[15px] font-semibold">
          Скасувати
        </Link>
      </div>
    </form>
  );
}
