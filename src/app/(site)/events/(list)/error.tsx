"use client";

import { RouteError } from "@/components/states/RouteError";

export default function EventsError(props: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <RouteError
      {...props}
      text="Не вдалося завантажити події. Спробуй ще раз."
    />
  );
}
