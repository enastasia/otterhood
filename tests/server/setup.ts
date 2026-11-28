import { beforeEach } from "vitest";
import { resetDb } from "./helpers";

if (!process.env.DATABASE_URL?.includes("_test")) {
  throw new Error(
    `Тести запускаються лише на тестовій базі (*_test). Зараз DATABASE_URL=${process.env.DATABASE_URL ?? "(не задано)"}`,
  );
}

beforeEach(async () => {
  await resetDb();
});
