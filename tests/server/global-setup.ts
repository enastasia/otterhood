import { execSync } from "node:child_process";
import { loadEnv } from "vite";

export default function setup() {
  const env = { ...loadEnv("test", process.cwd(), ""), ...process.env };
  const url = env.DATABASE_URL ?? "";
  if (!url.includes("_test")) {
    throw new Error("DATABASE_URL для тестів має вказувати на базу *_test");
  }
  execSync("pnpm exec prisma migrate deploy", {
    stdio: "pipe",
    env: { ...env, DIRECT_URL: url },
  });
}
