import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-line border-t">
      <div className="text-ink-muted mx-auto flex max-w-[1240px] flex-wrap justify-between gap-6 px-8 py-8 text-sm">
        <span className="font-heading text-ink font-semibold">Otterhood</span>
        <div className="flex flex-wrap gap-6">
          <Link href="/#how" className="text-ink-muted hover:text-ink">
            Як це працює
          </Link>
          <Link href="/events" className="text-ink-muted hover:text-ink">
            Події
          </Link>
          <Link href="/communities" className="text-ink-muted hover:text-ink">
            Спільноти
          </Link>
        </div>
      </div>
    </footer>
  );
}
