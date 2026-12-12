export function connectionConfig(connectionString: string): {
  connectionString: string;
  options?: string;
} {
  if (new URL(connectionString).hostname.includes("-pooler")) {
    return { connectionString };
  }
  return { connectionString, options: "-c timezone=UTC" };
}
