import { describe, expect, it, vi } from "vitest";
import { GENERIC_ERROR_UK, runAction } from "@/server/action";
import { parseEnv } from "@/server/env";
import { DomainError, errorMessageUk } from "@/server/errors";

describe("errors", () => {
  it("maps codes to Ukrainian", () => {
    expect(errorMessageUk("NO_FREE_SEATS")).toBe("Немає вільних місць");
    expect(errorMessageUk("ALREADY_APPLIED")).toBe(
      "Ви вже записані на цю подію",
    );
    expect(errorMessageUk("TOO_LATE_TO_RESCHEDULE")).toBe(
      "Перенести можна не пізніше ніж за 24 години до початку",
    );
  });
});

describe("runAction", () => {
  it("returns data on success", async () => {
    await expect(runAction(async () => 42)).resolves.toEqual({
      ok: true,
      data: 42,
    });
  });

  it("turns DomainError into a Ukrainian message", async () => {
    const r = await runAction(async () => {
      throw new DomainError("NO_FREE_SEATS");
    });
    expect(r).toEqual({ ok: false, error: "Немає вільних місць" });
  });

  it("hides technical errors", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await runAction(async () => {
      throw new Error("connection refused at 10.0.0.1");
    });
    expect(r).toEqual({ ok: false, error: GENERIC_ERROR_UK });
    spy.mockRestore();
  });
});

describe("parseEnv", () => {
  it("lists missing variables", () => {
    expect(() => parseEnv({})).toThrow(
      /DATABASE_URL[\s\S]*PAYMENT_WEBHOOK_SECRET/,
    );
  });
});
