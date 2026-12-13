import { describe, expect, it } from "vitest";
import { assertMayWipe } from "../../prisma/wipe-guard";

const LOCAL = "postgresql://u:p@localhost:5432/otterhood";
const NEON = "postgresql://u:p@ep-x-pooler.eu-central-1.aws.neon.tech/neondb";

describe("wipe guard", () => {
  it("lets local databases be wiped", () => {
    expect(() => assertMayWipe([LOCAL])).not.toThrow();
    expect(() =>
      assertMayWipe(["postgresql://u:p@127.0.0.1:5432/db"]),
    ).not.toThrow();
  });

  it("refuses when any of the addresses is remote, without leaking the password", () => {
    expect(() => assertMayWipe([LOCAL, NEON])).toThrow(/спільна база/);
    try {
      assertMayWipe([NEON.replace("u:p@", "u:topsecret@")]);
    } catch (err) {
      expect(String(err)).not.toContain("topsecret");
    }
  });

  it("refuses when the address is missing", () => {
    expect(() => assertMayWipe([undefined])).toThrow();
  });

  it("only the exact host name unlocks a remote database", () => {
    const host = "ep-x-pooler.eu-central-1.aws.neon.tech";
    expect(() => assertMayWipe([NEON], "1")).toThrow();
    expect(() => assertMayWipe([NEON], host)).not.toThrow();
    expect(() =>
      assertMayWipe([NEON.replace("-pooler", ""), NEON], host),
    ).not.toThrow();
  });
});
