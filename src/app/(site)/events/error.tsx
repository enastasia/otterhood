"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/states/ErrorState";

export default function EventsError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="mx-auto w-full max-w-[1240px] px-8 py-16">
      <ErrorState
        text="Не вдалося завантажити події. Спробуй ще раз."
        action={
          <button
            type="button"
            onClick={() => retry()}
            className="bg-primary text-on-primary cursor-pointer rounded-full px-6 py-3 font-bold"
          >
            Спробувати ще раз
          </button>
        }
      />
    </main>
  );
}
