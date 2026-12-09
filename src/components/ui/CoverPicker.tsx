"use client";

import { IMAGE_ACCEPT } from "./ImageUpload";

const MAX = 5 * 1024 * 1024;

export function CoverPicker({
  file,
  onChange,
  onError,
}: {
  file: File | null;
  onChange: (file: File | null) => void;
  onError: (message: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <span className="font-semibold">
        Обкладинка{" "}
        <span className="text-ink-muted text-sm font-normal">
          необовʼязково · JPEG або PNG до 5 МБ
        </span>
      </span>
      <div className="flex flex-wrap items-center gap-3">
        <label className="border-line bg-surface text-ink min-h-11 cursor-pointer rounded-xl border-[1.5px] px-4 py-2.5 text-sm font-semibold focus-within:outline-2">
          {file ? "Обрати інше фото" : "Обрати фото"}
          <input
            type="file"
            accept={IMAGE_ACCEPT}
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              e.target.value = "";
              if (!f) return;
              if (!["image/jpeg", "image/png"].includes(f.type)) {
                onError("Підходять лише фото JPEG або PNG");
                return;
              }
              if (f.size > MAX) {
                onError("Фото має бути до 5 МБ");
                return;
              }
              onChange(f);
            }}
          />
        </label>
        {file ? (
          <>
            <span className="text-ink-muted max-w-[220px] truncate text-sm">
              {file.name}
            </span>
            <button
              type="button"
              className="text-ink-muted cursor-pointer text-sm underline"
              onClick={() => onChange(null)}
            >
              Прибрати
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}

export async function uploadCover(
  action: (
    fd: FormData,
  ) => Promise<{ ok: true } | { ok: false; error: string }>,
  fields: Record<string, string>,
  file: File,
): Promise<string | null> {
  const fd = new FormData();
  fd.set("file", file);
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  const res = await action(fd);
  return res.ok ? null : res.error;
}
