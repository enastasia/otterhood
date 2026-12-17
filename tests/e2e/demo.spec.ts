import { expect, test, type Browser, type Page } from "@playwright/test";

const PASSWORD = "otterhood123";

async function loginAs(browser: Browser, email: string): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/login?next=/me");
  await page.getByLabel("Електронна пошта").fill(email);
  await page.getByLabel("Пароль").fill(PASSWORD);
  await page.getByRole("button", { name: "Увійти" }).click();
  await page.waitForURL((url) => url.pathname === "/me");
  return page;
}

function kyivDate(days: number): string {
  return new Intl.DateTimeFormat("uk-UA", {
    timeZone: "Europe/Kyiv",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(Date.now() + days * 86_400_000));
}

test("demo: create → join → waitlist → seat moves on → attendance", async ({
  browser,
}) => {
  const title = `Е2Е: партія в «Каркасон» ${Date.now().toString(36)}`;

  const org = await loginAs(browser, "org@otterhood.test");
  await org.goto("/events/new");
  await org.getByLabel("Назва").fill(title);
  await org.getByLabel("Категорія").selectOption({ label: "Настільні ігри" });
  await org
    .getByLabel("Опис")
    .fill("Коротка партія для перевірки запису й черги.");
  await org.getByLabel("Дата").fill(kyivDate(10));
  await org.getByLabel("Початок").fill("18:00");
  await org.getByLabel("Місто").fill("Київ");
  await org.getByLabel("Кількість місць").fill("1");
  await org.getByRole("button", { name: "Опублікувати" }).click();
  await org.waitForURL(/\/events\/[^/]+\/manage$/);
  const eventUrl = org.url().replace(/\/manage$/, "");

  const a = await loginAs(browser, "user1@otterhood.test");
  await a.goto(eventUrl);
  await a.getByRole("button", { name: "Записатися" }).click();
  await expect(a.getByText("Ви йдете!")).toBeVisible();

  const b = await loginAs(browser, "user2@otterhood.test");
  await b.goto(eventUrl);
  await b.getByRole("button", { name: "Стати в чергу" }).click();
  await expect(b.getByText("Ви в листі очікування")).toBeVisible();

  await a.getByRole("button", { name: "Не зможу прийти" }).click();
  await a.getByRole("button", { name: "Скасувати участь" }).click();
  await expect(a.getByText("Ви йдете!")).toBeHidden();

  await b.reload();
  await expect(b.getByText("Ви йдете!")).toBeVisible();

  await org.goto("/me/events?tab=org");
  await org
    .getByRole("article")
    .filter({ hasText: "Книжковий клуб: «Тигролови»" })
    .getByRole("link", { name: "Керувати" })
    .click();
  await org.waitForURL(/\/manage$/);
  await org.getByRole("tab", { name: "Відвідуваність" }).click();
  const first = org.getByRole("group", { name: /^Відвідування:/ }).first();
  await first.getByRole("button", { name: "Прийшов", exact: true }).click();
  await expect(
    first.getByRole("button", { name: "Прийшов", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
});
