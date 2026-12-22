import { describe, expect, it } from "vitest";
import { applyConnection } from "../../scripts/connect-db.mjs";

const ENV = [
  "# коментар",
  'DATABASE_URL="postgresql://otterhood:otterhood@localhost:5432/otterhood"',
  'DIRECT_URL="postgresql://otterhood:otterhood@localhost:5432/otterhood"',
  'BETTER_AUTH_SECRET="keep-me"',
  "",
].join("\r\n");
const DIRECT =
  "postgresql://owner:pa$$word@ep-x-1.c-2.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require";
const POOLED = DIRECT.replace("ep-x-1.", "ep-x-1-pooler.");
const SAFE_DIRECT = DIRECT.replace("sslmode=require", "sslmode=verify-full");
const SAFE_POOLED = POOLED.replace("sslmode=require", "sslmode=verify-full");

describe("connect-db", () => {
  it.each([
    ["pooled string", POOLED],
    ["direct string", DIRECT],
    ["psql command", `psql '${POOLED}'`],
    [".env line", `DATABASE_URL="${DIRECT}"\n`],
  ])("%s → both addresses, local ones kept as comments", (_name, clip) => {
    const { text, host } = applyConnection(ENV, clip);
    const lines = text.split(/\r?\n/);
    expect(lines).toContain(`DATABASE_URL="${SAFE_POOLED}"`);
    expect(lines).toContain(`DIRECT_URL="${SAFE_DIRECT}"`);
    expect(lines).toContain('BETTER_AUTH_SECRET="keep-me"');
    expect(
      lines.filter((l: string) => /^#\s*D\w+_URL=.*localhost/.test(l)),
    ).toHaveLength(2);
    expect(
      lines.filter((l: string) => /^(DATABASE|DIRECT)_URL=/.test(l)),
    ).toHaveLength(2);
    expect(host).toBe("ep-x-1.c-2.eu-central-1.aws.neon.tech");
  });

  it("running it twice changes nothing the second time", () => {
    const once = applyConnection(ENV, POOLED).text;
    expect(applyConnection(once, DIRECT).text).toBe(once);
  });

  it("adds sslmode=verify-full when the string has none", () => {
    const bare =
      "postgresql://owner:secret@ep-x-1.c-2.eu-central-1.aws.neon.tech/neondb";
    const lines = applyConnection(ENV, bare).text.split(/\r?\n/);
    expect(lines).toContain(`DIRECT_URL="${bare}?sslmode=verify-full"`);
  });

  it("refuses anything that is not a full Neon string", () => {
    for (const bad of [
      "",
      "hello",
      "postgresql://u:p@localhost:5432/db",
      "postgresql://u:p@evil.com/db?x=neon.tech",
      "postgresql://u:********@ep-x-1.eu-central-1.aws.neon.tech/neondb",
      "postgresql://u@ep-x-1.eu-central-1.aws.neon.tech/neondb",
    ]) {
      expect(() => applyConnection(ENV, bad)).toThrow();
    }
  });
});
