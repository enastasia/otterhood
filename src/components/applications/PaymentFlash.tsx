"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useToast } from "@/components/ui/toast";

export function PaymentFlash({
  outcome,
  eventId,
}: {
  outcome: "paid" | "failed";
  eventId: string;
}) {
  const toast = useToast();
  const router = useRouter();
  const shown = useRef(false);
  useEffect(() => {
    if (shown.current) return;
    shown.current = true;
    if (outcome === "paid") toast("success", "Оплату отримано. Ви йдете!");
    else toast("info", "Оплату скасовано, місце звільнено");
    router.replace(`/events/${eventId}`, { scroll: false });
  }, [outcome, eventId, toast, router]);
  return null;
}
