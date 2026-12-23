import { describe, expect, it } from "vitest";
import { EventInput } from "@/server/events/schemas";

const base = {
  title: "Онлайн-зустріч",
  description: "Зустрічаємося в Zoom і граємо.",
  categoryId: "cat",
  date: "2027-12-18",
  startTime: "12:00",
  format: "ONLINE",
  capacity: 6,
  priceUah: 0,
  confirmationMode: "AUTO",
};

const parse = (onlineUrl: string) =>
  EventInput.safeParse({ ...base, onlineUrl });

describe("online event link", () => {
  it.each(["https://zoom.us/j/123", "http://meet.google.com/abc-defg-hij"])(
    "accepts %s",
    (url) => {
      expect(parse(url).success).toBe(true);
    },
  );

  it.each([
    "javascript:alert(1)",
    "javascript://zoom.us/%0aalert(1)",
    "data:text/html,<script>alert(1)</script>",
    "ftp://files.example.com/a",
    "https://localhost/x",
  ])("rejects %s", (url) => {
    const r = parse(url);
    expect(r.success).toBe(false);
    expect(r.error?.issues.some((i) => i.path[0] === "onlineUrl")).toBe(true);
  });
});
