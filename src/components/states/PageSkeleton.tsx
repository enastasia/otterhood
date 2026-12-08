export function PageSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <main
      aria-busy="true"
      aria-label="Завантаження"
      className="mx-auto flex w-full max-w-[1240px] flex-col gap-4 px-8 pt-10 pb-[72px]"
    >
      <div className="bg-line mb-3 h-12 w-64 animate-pulse rounded-2xl" />
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          className="bg-surface border-line h-24 animate-pulse rounded-3xl border"
        />
      ))}
    </main>
  );
}
