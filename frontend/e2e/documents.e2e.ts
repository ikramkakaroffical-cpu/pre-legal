import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import {
  chooseDocument,
  conversation,
  mockDocumentChat,
  mockSelect,
  say,
  signInThroughUi,
  type DocumentTurn,
} from "./helpers";

// Every test fakes the API, so no test calls the real Claude.

const preview = (page: Page) => page.locator("article.nda-document");
const steps = (page: Page) => page.getByRole("list", { name: "Steps" }).getByRole("listitem");
const startOver = (page: Page) => page.getByRole("button", { name: "Start over" });

const acme = { company: "Acme, Inc.", name: "Jane Doe", title: "CEO", noticeAddress: "legal@acme.com" };
const globex = { company: "Globex", name: "John Roe", title: "CTO", noticeAddress: "ops@globex.com" };

test("starts by asking which document is needed, listing every option", async ({ page }, testInfo) => {
  await signInThroughUi(page);

  await expect(conversation(page)).toContainText("What document do you need?");
  for (const name of ["Mutual Non-Disclosure Agreement", "Cloud Service Agreement", "Pilot Agreement", "Partnership Agreement"]) {
    await expect(conversation(page)).toContainText(name);
  }
  await expect(page.getByText("Your document will appear here")).toBeVisible();
  await expect(page.getByRole("list", { name: "Steps" })).toHaveCount(0);
  await expect(startOver(page)).toHaveCount(0);

  await page.screenshot({ path: testInfo.outputPath("1-choose.png") });
});

test("an unsupported document gets an explanation and a suggestion, and nothing is chosen yet", async ({ page }) => {
  const bodies = await mockSelect(page, () => ({
    reply: "Pre-Legal can't draft employment contracts yet. The closest is a Professional Services Agreement. Want that?",
    documentId: null,
  }));
  await signInThroughUi(page);
  await say(page, "I need an employment contract");

  await expect(conversation(page)).toContainText("can't draft employment contracts yet");
  await expect(startOver(page)).toHaveCount(0);
  await expect(page.getByText("Your document will appear here")).toBeVisible();
  // The greeting is never sent; the conversation starts with the user.
  expect(bodies[0].messages).toEqual([{ role: "user", content: "I need an employment contract" }]);
});

test("choosing a document shows its first question and checklist, then the answers fill it in", async ({ page }, testInfo) => {
  await mockSelect(page, () => ({ reply: "Great, let's draft your Pilot Agreement.", documentId: "pilot-agreement" }));
  const bodies = await mockDocumentChat(page, (_, n): DocumentTurn =>
    n === 0
      ? { reply: "Got it. Who signs for Acme?", parties: { provider: acme } }
      : {
          reply: "Thanks. That's everything.",
          parties: { customer: globex },
          values: { product: "Acme Analytics", pilotPeriod: "30 days", governingLaw: "Delaware", chosenCourts: "New Castle County, Delaware" },
        },
  );
  await signInThroughUi(page);
  await say(page, "We want a customer to trial our app");

  await expect(conversation(page)).toContainText("Great, let's draft your Pilot Agreement.");
  await expect(conversation(page)).toContainText("First, the Provider (the company offering the product). What is its full legal name?");
  await expect(page.getByText("Your Pilot Agreement will appear here")).toBeVisible();
  await expect(steps(page)).toHaveText([/Provider/, /Customer/, /Pilot/, /Law & courts/]);
  await expect(page.getByText("0 of 4 done")).toBeVisible();

  await say(page, "Acme, Inc., Jane Doe, CEO, legal@acme.com");
  await expect(preview(page).getByRole("heading", { level: 1, name: "Pilot Agreement" }).first()).toBeVisible();
  await expect(preview(page).locator("tr", { hasText: "Company" })).toContainText("Acme, Inc.");
  await expect(page.getByText("1 of 4 done")).toBeVisible();

  await say(page, "Globex, John Roe, CTO, ops@globex.com. Acme Analytics for 30 days, Delaware law.");
  await expect(page.getByText("3 of 4 done")).toBeVisible();
  await expect(preview(page).locator("tr", { hasText: "Pilot Period" })).toContainText("30 days");
  await expect(preview(page)).toContainText("Pilot Access"); // the Standard Terms follow the Cover Page

  // Only messages after the choice are sent, with the document's details.
  expect(bodies[0].messages).toEqual([{ role: "user", content: "Acme, Inc., Jane Doe, CEO, legal@acme.com" }]);
  expect(bodies[1].fields.parties.provider).toEqual(acme);

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download Markdown" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("Pilot-Acme-Inc-Globex.md");
  const text = readFileSync(await download.path(), "utf-8");
  expect(text).toMatch(/^# Pilot Agreement\n\n> \*\*Draft, subject to legal review\.\*\*.*\n\n## Cover Page/);
  expect(text).toContain("| Company | Acme, Inc. | Globex |");
  expect(text).not.toContain("<span");

  await page.screenshot({ path: testInfo.outputPath("2-pilot.png") });
});

test("Start over goes back to choosing a document", async ({ page }) => {
  await mockDocumentChat(page, () => ({ reply: "Noted.", parties: { provider: acme } }));
  await signInThroughUi(page);
  await chooseDocument(page, "cloud-service-agreement");
  await say(page, "Acme, Inc.");
  await expect(preview(page)).toBeVisible();

  await startOver(page).click();
  await expect(conversation(page)).toContainText("What document do you need?");
  await expect(conversation(page)).not.toContainText("Acme, Inc.");
  await expect(page.getByText("Your document will appear here")).toBeVisible();
  await expect(startOver(page)).toHaveCount(0);
});

test("the Mutual NDA keeps its own chat and cover page", async ({ page }) => {
  await signInThroughUi(page);
  await chooseDocument(page, "mutual-nda", "A mutual NDA please");
  await expect(conversation(page)).toContainText("Let's start with you: what is your company's full legal name?");
  await expect(steps(page)).toHaveText([/Your company/, /You/, /Other company/, /Purpose/, /Dates & terms/, /Law & courts/]);
});
