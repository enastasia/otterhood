import "dotenv/config";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const base = (host: string) => host.replace("-pooler", "");

export function assertMayWipe(
  urls: (string | undefined)[],
  confirmedHost?: string,
): void {
  for (const url of urls) {
    if (!url) throw new Error("Не задано адресу бази (DATABASE_URL у .env).");
    const host = new URL(url).hostname;
    if (LOCAL_HOSTS.has(host)) continue;
    if (confirmedHost && base(confirmedHost) === base(host)) continue;
    throw new Error(
      `Зупинено: ${host} — це спільна база, команда стерла б дані всієї команди. ` +
        `Якщо всі згодні, задайте WIPE_DATABASE=${host} і повторіть.`,
    );
  }
}

export function assertMayWipeFromEnv(): void {
  assertMayWipe(
    [process.env.DATABASE_URL, process.env.DIRECT_URL],
    process.env.WIPE_DATABASE,
  );
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("prisma/wipe-guard.ts")) {
  try {
    assertMayWipeFromEnv();
  } catch (err) {
    console.error((err as Error).message);
    process.exit(1);
  }
}
