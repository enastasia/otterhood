export function safeNext(
  next: string | string[] | undefined,
  fallback = "/me",
): string {
  const value = Array.isArray(next) ? next[0] : next;
  if (!value || !value.startsWith("/") || value.startsWith("//"))
    return fallback;
  return value;
}
