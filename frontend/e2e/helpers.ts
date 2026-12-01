import { expect, type Page } from "@playwright/test";

/** Sign in through the login page, the way a user would, and wait for the app to show. */
export async function signInThroughUi(page: Page, email = "jane@acme.com", password = "anything") {
  await page.goto("/login/");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}
