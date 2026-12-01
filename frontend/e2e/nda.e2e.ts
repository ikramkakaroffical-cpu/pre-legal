import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { signInThroughUi } from "./helpers";

const preview = (page: Page) => page.locator("article.nda-document");
const tableRow = (page: Page, label: string) => preview(page).locator("tr", { hasText: label });

/** Today as yyyy-mm-dd in local time, as the date input shows it. */
function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/** Fill in every field of the form with realistic answers. */
async function fillForm(page: Page) {
  await page.getByLabel("Purpose").fill("Exploring a joint venture.");
  await page.getByLabel(/^Effective date/).fill("2026-12-01");
  await page.getByLabel(/^State/).fill("Delaware");
  await page.getByLabel("Jurisdiction").fill("New Castle, DE");
  await page.getByLabel("Modifications (optional)").fill("Section 8 is removed.\nNotices by email only.");

  const parties = [
    { legend: "Party 1", company: "Acme, Inc.", name: "Jane Doe", title: "CEO", address: "legal@acme.com" },
    { legend: "Party 2", company: "Globex", name: "John Roe", title: "CTO", address: "1 Main St\nDover, DE" },
  ];
  for (const p of parties) {
    const group = page.getByRole("group", { name: p.legend });
    await group.getByLabel("Company").fill(p.company);
    await group.getByLabel("Signer name").fill(p.name);
    await group.getByLabel("Title").fill(p.title);
    await group.getByLabel("Notice address").fill(p.address);
  }
}

test.beforeEach(async ({ page }) => {
  await signInThroughUi(page);
});

test("shows the form and a blank NDA with placeholders", async ({ page }, testInfo) => {
  await expect(page).toHaveTitle("Mutual NDA Creator | Pre-Legal");
  await expect(preview(page).getByRole("heading", { level: 1, name: "Mutual Non-Disclosure Agreement" })).toBeVisible();
  await expect(preview(page)).toContainText("Governing Law: State of [Fill in state]");
  await expect(tableRow(page, "Print Name")).toContainText("[Name]");
  await expect(preview(page).getByRole("heading", { name: "Standard Terms" })).toBeVisible();
  await expect(preview(page)).toContainText("Equitable Relief");

  // Effective date defaults to today (set in the browser after load).
  await expect(page.getByLabel(/^Effective date/)).toHaveValue(todayIso());

  await page.screenshot({ path: testInfo.outputPath("1-blank.png") });
});

test("updates the NDA live as the form is filled in", async ({ page }, testInfo) => {
  await fillForm(page);

  const doc = preview(page);
  // Each cover-page section must show exactly the typed value (not mixed with the default).
  const sectionText = (heading: string) =>
    doc.locator("h3", { hasText: heading }).locator("xpath=following-sibling::p[1]");
  await expect(sectionText("Purpose")).toHaveText("Exploring a joint venture.");
  await expect(sectionText("Effective Date")).toHaveText("December 1, 2026");
  await expect(doc).toContainText("Expires 1 year from the Effective Date.");
  await expect(doc).toContainText("Governing Law: State of Delaware");
  await expect(doc).toContainText("Jurisdiction: Courts located in New Castle, DE");
  await expect(tableRow(page, "Print Name")).toContainText("Jane Doe");
  await expect(tableRow(page, "Print Name")).toContainText("John Roe");
  await expect(tableRow(page, "Company")).toContainText("Acme, Inc.");
  await expect(tableRow(page, "Notice Address")).toContainText("1 Main St, Dover, DE");

  // Multi-line modifications keep their line break.
  const mods = doc.locator("h3", { hasText: "MNDA Modifications" }).locator("xpath=following-sibling::p[1]");
  await expect(mods.locator("br")).toHaveCount(1);

  await page.screenshot({ path: testInfo.outputPath("2-filled.png"), fullPage: true });
});

test("switching terms and editing the year boxes works", async ({ page }) => {
  const term = page.getByRole("spinbutton", { name: "year(s) from the Effective Date (years)" });

  // Clear the box and type a new number: it must become 3, not 13.
  await term.first().fill("");
  await term.first().pressSequentially("3");
  await expect(preview(page)).toContainText("Expires 3 years from the Effective Date.");
  await term.first().blur();
  await expect(term.first()).toHaveValue("3");

  await page.getByLabel("Until terminated").check();
  await expect(preview(page)).toContainText("Continues until terminated in accordance with the terms of the MNDA.");
  await expect(term.first()).toBeDisabled();

  await page.getByLabel("In perpetuity").check();
  await expect(preview(page)).toContainText("In perpetuity.");
});

test("shows typed HTML and Markdown as plain text", async ({ page }) => {
  const attack = '<img src=x onerror="window.__hacked=1"> **bold** | pipe';
  await page.getByRole("group", { name: "Party 1" }).getByLabel("Company").fill(attack);

  await expect(tableRow(page, "Company")).toContainText(attack);
  await expect(preview(page).locator("img")).toHaveCount(0);
  await expect(tableRow(page, "Company").locator("strong")).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __hacked?: number }).__hacked)).toBeUndefined();
});

test("Download Markdown saves the completed NDA", async ({ page }) => {
  await fillForm(page);

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download Markdown" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("Mutual-NDA-Acme-Inc-Globex.md");

  const text = readFileSync(await download.path(), "utf-8");
  expect(text).toMatch(/^# Mutual Non-Disclosure Agreement/);
  expect(text).toContain("Governing Law: State of Delaware");
  expect(text).toContain("| Print Name | Jane Doe | John Roe |");
  expect(text).toContain("# Standard Terms");
  expect(text).toContain("**Equitable Relief**");
});

test("Download PDF opens the print dialog with only the agreement showing", async ({ page }, testInfo) => {
  await fillForm(page);

  // Record the print call instead of opening a real dialog.
  await page.evaluate(() => {
    const w = window as unknown as { __printed: number };
    w.__printed = 0;
    window.print = () => void w.__printed++;
  });
  await page.getByRole("button", { name: "Download PDF" }).click();
  expect(await page.evaluate(() => (window as unknown as { __printed: number }).__printed)).toBe(1);

  // In print mode, the form, header and buttons are hidden; the agreement remains.
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("heading", { name: "Your details" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Download PDF" })).toBeHidden();
  await expect(page.getByText("Mutual NDA Creator")).toBeHidden();
  await expect(preview(page)).toBeVisible();

  await page.screenshot({ path: testInfo.outputPath("3-print-view.png"), fullPage: true });
  await page.pdf({ path: testInfo.outputPath("mutual-nda.pdf"), format: "Letter" });
});

test("works on a phone-sized screen", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("group", { name: "Party 1" }).getByLabel("Company").fill("Acme, Inc.");
  await expect(tableRow(page, "Company")).toContainText("Acme, Inc.");
  // Typing straight after load must not wipe out the default Effective Date.
  await expect(page.getByLabel(/^Effective date/)).toHaveValue(todayIso());

  // Nothing should force the page wider than the screen.
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(390);

  await page.screenshot({ path: testInfo.outputPath("4-mobile.png") });
});
