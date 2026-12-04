import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import {
  chooseDocument,
  conversation,
  mockChat,
  mockDocumentChat,
  say,
  signInThroughUi,
  type DocumentTurn,
} from "./helpers";

// Every test fakes the API (accounts, saved documents and Claude), so no test calls the real Claude.

const myDocuments = (page: Page) => page.getByRole("list", { name: "My documents" });
const preview = (page: Page) => page.locator("article.nda-document");
const acme = { company: "Acme, Inc.", name: "Jane Doe", title: "CEO", noticeAddress: "legal@acme.com" };

test("a document saves itself after each answer and shows up in My documents", async ({ page }, testInfo) => {
  await mockDocumentChat(page, (_, n): DocumentTurn =>
    n === 0
      ? { reply: "Got it. Who is the customer?", parties: { provider: acme } }
      : { reply: "Thanks.", parties: { customer: { company: "Globex" } } },
  );
  const account = await signInThroughUi(page);
  await expect(page.getByText("No documents yet.")).toBeVisible();

  await chooseDocument(page, "pilot-agreement");
  expect(account.drafts).toHaveLength(0); // nothing filled in yet, so nothing saved

  await say(page, "Acme, Inc., Jane Doe, CEO, legal@acme.com");
  await expect(page.getByText("Saved to My documents")).toBeVisible();
  await expect(myDocuments(page).getByRole("button", { name: /^Pilot · Acme, Inc\./ })).toBeVisible();

  await say(page, "Globex");
  await expect(myDocuments(page).getByRole("button", { name: /^Pilot · Acme, Inc\. & Globex/ })).toBeVisible();
  expect(account.drafts).toHaveLength(1); // the same draft is updated, not a new one each time
  expect(account.drafts[0].documentType).toBe("pilot-agreement");

  await page.screenshot({ path: testInfo.outputPath("1-saved.png") });
});

test("reopening a document brings back the chat and the document, ready to continue", async ({ page }) => {
  const bodies = await mockDocumentChat(page, (_, n): DocumentTurn =>
    n === 0 ? { reply: "Got it. Who signs for Acme?", parties: { provider: { company: "Acme, Inc." } } } : { reply: "Thanks, Jane." },
  );
  await signInThroughUi(page);
  await chooseDocument(page, "pilot-agreement");
  await say(page, "Acme, Inc.");
  await expect(page.getByText("Saved to My documents")).toBeVisible();

  await page.getByRole("button", { name: "+ New document" }).click();
  await expect(conversation(page)).toContainText("What document do you need?");
  await expect(conversation(page)).not.toContainText("Acme, Inc.");

  await myDocuments(page).getByRole("button", { name: /^Pilot · Acme, Inc\./ }).click();
  await expect(conversation(page)).toContainText("Got it. Who signs for Acme?");
  await expect(preview(page).locator("tr", { hasText: "Company" })).toContainText("Acme, Inc.");
  await expect(page.getByText("1 of 4 done")).toBeHidden(); // provider needs all four details
  await expect(myDocuments(page).getByRole("button", { name: /^Pilot · Acme, Inc\./ })).toHaveAttribute("aria-current", "page");

  await say(page, "Jane Doe");
  await expect(conversation(page)).toContainText("Thanks, Jane.");
  // The earlier answer is part of the conversation again; the app's own messages are not.
  expect(bodies[1].messages).toEqual([
    { role: "user", content: "Acme, Inc." },
    { role: "assistant", content: "Got it. Who signs for Acme?" },
    { role: "user", content: "Jane Doe" },
  ]);
  expect(bodies[1].fields.parties.provider.company).toBe("Acme, Inc.");
});

test("a document can be deleted from My documents", async ({ page }) => {
  await mockDocumentChat(page, () => ({ reply: "Noted.", parties: { provider: acme } }));
  const account = await signInThroughUi(page);
  await chooseDocument(page, "cloud-service-agreement");
  await say(page, "Acme");
  await expect(myDocuments(page).getByRole("button", { name: /^CSA · Acme, Inc\./ })).toBeVisible();

  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Delete CSA · Acme, Inc." }).click();
  await expect(page.getByText("No documents yet.")).toBeVisible();
  expect(account.drafts).toHaveLength(0);
  // The deleted document was open, so the screen starts a new one.
  await expect(conversation(page)).toContainText("What document do you need?");
});

test("every document says it is a draft subject to legal review, on screen and when downloaded", async ({ page }) => {
  await mockChat(page, () => ({ reply: "Noted.", changes: { party1: { company: "Acme, Inc." } } }));
  await signInThroughUi(page);
  await chooseDocument(page, "mutual-nda");
  await say(page, "Acme, Inc.");

  await expect(preview(page).locator("blockquote")).toContainText("Draft, subject to legal review.");
  await expect(page.getByRole("list", { name: "My documents" })).toContainText("Mutual NDA · Acme, Inc.");

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download Markdown" }).click(),
  ]);
  const text = readFileSync(await download.path(), "utf-8");
  expect(text).toMatch(/^# Mutual Non-Disclosure Agreement\n\n> \*\*Draft, subject to legal review\.\*\*/);
});
