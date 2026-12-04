import { expect, test } from "@playwright/test";
import { signInThroughUi } from "./helpers";

// Each test gets a fresh browser context, so every test starts signed out.

test("a signed-out visitor is sent to the login page", async ({ page }, testInfo) => {
  await page.goto("/");
  await page.waitForURL((url) => url.pathname === "/login/");
  await expect(page).toHaveTitle("Sign in | Pre-Legal");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Draft with AI" })).toHaveCount(0);

  await page.screenshot({ path: testInfo.outputPath("login.png") });
});

test("blank fields show an error and stay on the login page", async ({ page }) => {
  // Next.js adds its own empty role="alert" route announcer, so match ours by its text.
  const error = page.getByRole("alert").filter({ hasText: "Enter an email and a password." });

  await page.goto("/login/");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(error).toBeVisible();

  await page.getByLabel("Email").fill("jane@acme.com");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(error).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/login/");
});

test("any email and password sign in, and a reload stays signed in", async ({ page }) => {
  await signInThroughUi(page, "x", "y");
  await expect(page.getByRole("heading", { name: "Draft with AI" })).toBeVisible();
  await expect(page).toHaveTitle("Legal Document Creator | Pre-Legal");

  await page.reload();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/");
});

test("signing out returns to the login page and locks the app again", async ({ page }) => {
  await signInThroughUi(page);
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL((url) => url.pathname === "/login/");

  await page.goto("/");
  await page.waitForURL((url) => url.pathname === "/login/");
});

test("a signed-in user visiting the login page goes straight to the app", async ({ page }) => {
  await signInThroughUi(page);
  await page.goto("/login/");
  await page.waitForURL((url) => url.pathname === "/");
  await expect(page.getByRole("heading", { name: "Draft with AI" })).toBeVisible();
});

test("the login page uses the brand colours", async ({ page }) => {
  await page.goto("/login/");
  const button = page.getByRole("button", { name: "Sign in" });
  await expect(button).toHaveCSS("background-color", "rgb(117, 57, 145)"); // purple #753991
  await expect(page.getByRole("heading", { name: "Sign in" })).toHaveCSS("color", "rgb(3, 33, 71)"); // navy #032147
});
