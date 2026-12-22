import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export function applyConnection(envText, clipboard) {
  const found = clipboard.match(/postgres(?:ql)?:\/\/[^\s'"]+/)?.[0];
  if (!found) {
    throw new Error("У буфері обміну немає рядка підключення postgresql://…");
  }
  const url = new URL(found);
  if (!url.hostname.endsWith(".neon.tech")) {
    throw new Error("Це не адреса Neon (має закінчуватися на .neon.tech).");
  }
  if (!url.password || /^(\*|%2A)+$/i.test(url.password)) {
    throw new Error(
      "У рядку немає справжнього пароля. Натисніть у Neon «Show password» або кнопку копіювання.",
    );
  }
  const secured = /[?&]sslmode=/.test(found)
    ? found.replace(/([?&]sslmode=)[^&#]*/, "$1verify-full")
    : `${found}${found.includes("?") ? "&" : "?"}sslmode=verify-full`;
  const host = url.hostname.replace("-pooler.", ".");
  const withHost = (h) => secured.replace(`@${url.host}`, () => `@${h}`);
  const next = {
    DATABASE_URL: withHost(host.replace(".", "-pooler.")),
    DIRECT_URL: withHost(host),
  };

  const eol = envText.includes("\r\n") ? "\r\n" : "\n";
  const lines = envText.split(/\r?\n/);
  for (const [key, value] of Object.entries(next)) {
    const line = `${key}="${value}"`;
    if (lines.includes(line)) continue;
    const isActive = (l) => l.startsWith(`${key}=`);
    const at = lines.findIndex(isActive);
    lines.forEach((l, i) => {
      if (isActive(l)) lines[i] = `# ${l}`;
    });
    lines.splice(at === -1 ? lines.length : at + 1, 0, line);
  }
  return { text: lines.join(eol), host };
}

function readClipboard() {
  if (process.platform === "win32") {
    return execFileSync(
      "powershell.exe",
      ["-NoProfile", "-Command", "Get-Clipboard -Raw"],
      { encoding: "utf8" },
    );
  }
  return process.platform === "darwin"
    ? execFileSync("pbpaste", { encoding: "utf8" })
    : execFileSync("xclip", ["-selection", "clipboard", "-o"], {
        encoding: "utf8",
      });
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const file = join(root, ".env");
  try {
    if (!existsSync(file)) copyFileSync(join(root, ".env.example"), file);
    const { text, host } = applyConnection(
      readFileSync(file, "utf8"),
      readClipboard(),
    );
    writeFileSync(file, text);
    console.log(`Готово: у .env записано базу ${host}`);
    console.log("Адреси локальної бази збережено в коментарях.");
  } catch (err) {
    console.error(
      err instanceof TypeError
        ? "Рядок підключення пошкоджено, скопіюйте його ще раз."
        : err.message,
    );
    process.exit(1);
  }
}
