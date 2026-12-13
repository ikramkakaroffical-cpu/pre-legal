import { expect, test } from "@playwright/test";
import { mockAccount, signInThroughUi } from "./helpers";

// Each test gets a fresh browser context and a fresh fake backend, so every test starts signed out.

// Next.js adds its own empty role="alert" route announcer, so match ours by its text.
const alertWith = (page: import("@playwright/test").Page, text: string) => page.getByRole("alert").filter({ hasText: text });

test("a signed-out visitor is sent to the sign-in page", async ({ page }, testInfo) => {
  await mockAccount(page);
  await page.goto("/");
  await page.waitForURL((url) => url.pathname === "/login/");
  await expect(page).toHaveTitle("Sign in | Pre-Legal");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByText("Draft legal agreements in minutes, not days.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Draft with AI" })).toHaveCount(0);

  await page.screenshot({ path: testInfo.outputPath("login.png") });
});

test("blank fields show an error and stay on the sign-in page", async ({ page }) => {
  await mockAccount(page);
  await page.goto("/login/");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(alertWith(page, "Enter your email and password.")).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/login/");
});

test("a wrong password shows the server's message", async ({ page }) => {
  await mockAccount(page);
  await page.goto("/login/");
  await page.getByLabel("Email").fill("jane@acme.com");
  await page.getByLabel("Password").fill("wrong password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(alertWith(page, "That email and password don't match.")).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/login/");
});

test("a new user signs up and lands in the app", async ({ page }, testInfo) => {
  const account = await mockAccount(page);
  await page.goto("/login/");
  await page.getByRole("link", { name: "Create an account" }).click();
  await page.waitForURL((url) => url.pathname === "/signup/");
  await expect(page).toHaveTitle("Create account | Pre-Legal");
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("signup.png") });

  await page.getByLabel("Email").fill("jane@acme.com");
  await page.getByLabel("Password").fill("short");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(alertWith(page, "Use a password of at least 8 characters.")).toBeVisible();

  await page.getByLabel("Password").fill("correct horse");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await expect(page.getByRole("navigation", { name: "Main" })).toContainText("jane@acme.com");
  await expect(page.getByRole("heading", { name: "Draft with AI" })).toBeVisible();
  expect(account.signedIn).toBe(true);
});

test("signing up with an email that already has an account says so", async ({ page }) => {
  await mockAccount(page);
  await page.goto("/signup/");
  await page.getByLabel("Email").fill("taken@acme.com");
  await page.getByLabel("Password").fill("correct horse");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(alertWith(page, "An account with this email already exists.")).toBeVisible();
  await page.getByRole("link", { name: "Sign in" }).click();
  await page.waitForURL((url) => url.pathname === "/login/");
});

test("a reload stays signed in; signing out locks the app again", async ({ page }) => {
  await signInThroughUi(page);
  await expect(page).toHaveTitle("Legal Document Creator | Pre-Legal");

  await page.reload();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/");

  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL((url) => url.pathname === "/login/");
  await page.goto("/");
  await page.waitForURL((url) => url.pathname === "/login/");
});

test("a signed-in user visiting the sign-in page goes straight to the app", async ({ page }) => {
  await signInThroughUi(page);
  await page.goto("/login/");
  await page.waitForURL((url) => url.pathname === "/");
  await expect(page.getByRole("heading", { name: "Draft with AI" })).toBeVisible();
});

test("the sign-in page uses the brand colours", async ({ page }) => {
  await mockAccount(page);
  await page.goto("/login/");
  const button = page.getByRole("button", { name: "Sign in" });
  await expect(button).toHaveCSS("background-color", "rgb(117, 57, 145)"); // purple #753991
  await expect(page.getByRole("heading", { name: "Sign in" })).toHaveCSS("color", "rgb(3, 33, 71)"); // navy #032147
});

test("if the session ends mid-use (e.g. the server restarted), the app goes back to sign in", async ({ page }) => {
  const account = await signInThroughUi(page);
  account.signedIn = false; // the server forgot the session
  await page.route("**/api/select", (route) => route.fulfill({ status: 401, json: { detail: "Please sign in to continue." } }));
  await page.getByLabel("Your message").fill("A pilot please");
  await page.getByRole("button", { name: "Send" }).click();
  await page.waitForURL((url) => url.pathname === "/login/");
});
