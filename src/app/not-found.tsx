import type { Metadata } from "next";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { NotFoundView } from "@/components/states/NotFoundView";

export const metadata: Metadata = { title: "Сторінку не знайдено — Otterhood" };

export default function RootNotFound() {
  return (
    <>
      <SiteHeader />
      <div className="flex flex-1 flex-col">
        <NotFoundView />
      </div>
      <SiteFooter />
    </>
  );
}
