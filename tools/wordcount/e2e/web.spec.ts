import { test, expect } from "@playwright/test";
test("live counts", async ({ page }) => {
  await page.goto("/index.html");
  await page.locator("#in").pressSequentially("Hello hello Crème");
  await expect(page.locator("#out")).toHaveText(JSON.stringify({ hello: 2, crème: 1 }));
});
