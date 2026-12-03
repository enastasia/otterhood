export default function CatalogLoading() {
  return (
    <main
      aria-busy="true"
      aria-label="Завантаження"
      className="mx-auto w-full max-w-[1240px] px-8 pt-10 pb-[72px]"
    >
      <div className="bg-line mb-7 h-12 w-56 animate-pulse rounded-2xl" />
      <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-6">
        {Array.from({ length: 6 }, (_, i) => (
          <div
            key={i}
            className="bg-surface border-line flex h-[300px] animate-pulse flex-col overflow-hidden rounded-3xl border"
          >
            <div className="bg-line h-32" />
          </div>
        ))}
      </div>
    </main>
  );
}
