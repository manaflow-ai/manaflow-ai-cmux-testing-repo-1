import { test, expect } from "@playwright/test";

test("types a table, clicks Format, sees the formatted table", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("h1")).toHaveText("mdtable");
  const input = page.locator("#input");
  await input.pressSequentially("|name|n|\n|:-|-:|\n|漢字|`a|b`|\n");
  await page.getByRole("button", { name: "Format" }).click();
  await expect(input).toHaveValue("| name | n     |\n| :--- | ----: |\n| 漢字 | `a|b` |\n");
});
