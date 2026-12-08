import Link from "next/link";
import { EmptyState } from "@/components/states/EmptyState";

export function NotFoundView() {
  return (
    <main className="mx-auto w-full max-w-[1240px] px-8 py-16">
      <EmptyState
        title="Сторінку не знайдено"
        text="Можливо, подію приховали або посилання застаріло. Подивіться інші події в каталозі."
        action={
          <Link
            href="/events"
            className="bg-primary text-on-primary rounded-full px-6 py-3 font-bold"
          >
            До каталогу подій
          </Link>
        }
      />
    </main>
  );
}
