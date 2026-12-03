const BG = ["bg-cat-pearl", "bg-cat-slate", "bg-cat-sand"] as const;

export function categoryBg(sortOrder: number): string {
  return BG[((sortOrder % BG.length) + BG.length) % BG.length];
}
