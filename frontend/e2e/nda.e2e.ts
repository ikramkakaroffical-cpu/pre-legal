import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { chooseDocument, conversation, mockChat, say, signInThroughUi, type FieldChanges } from "./helpers";

// Every test fakes the chat API, so no test calls the real Claude.

const preview = (page: Page) => page.locator("article.nda-document");
const tableRow = (page: Page, label: string) => preview(page).locator("tr", { hasText: label });
const messageBox = (page: Page) => page.getByLabel("Your message");
const emptyDocument = (page: Page) => page.getByText("Enter your information to fill the doc and get yours.");
const GREETING = "Let's start with you: what is your company's full legal name?";

/** Today as yyyy-mm-dd in local time. */
function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/** Everything the assistant might fill in over a whole conversation. */
const filledIn: FieldChanges = {
  purpose: "Exploring a joint venture.",
  effectiveDate: "2026-12-01",
  governingLaw: "Delaware",
  jurisdiction: "New Castle, DE",
  modifications: "Section 8 is removed.\nNotices by email only.",
  party1: { company: "Acme, Inc.", name: "Jane Doe", title: "CEO", noticeAddress: "legal@acme.com" },
  party2: { company: "Globex", name: "John Roe", title: "CTO", noticeAddress: "1 Main St\nDover, DE" },
};

test("starts with the first question and an empty document area", async ({ page }, testInfo) => {
  await mockChat(page, () => ({ reply: "unused" }));
  await signInThroughUi(page);
  await chooseDocument(page, "mutual-nda");

  await expect(page).toHaveTitle("Legal Document Creator | Pre-Legal");
  await expect(page.getByRole("heading", { name: "Draft with AI" })).toBeVisible();
  await expect(conversation(page)).toContainText(GREETING);
  await expect(conversation(page)).toContainText("what is your company's full legal name?");
  await expect(page.getByLabel("Purpose")).toHaveCount(0);

  // No agreement and no download buttons until something is filled in.
  await expect(emptyDocument(page)).toBeVisible();
  await expect(preview(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Download PDF" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Download Markdown" })).toHaveCount(0);

  // Send stays off until something is typed.
  await expect(page.getByRole("button", { name: "Send" })).toBeDisabled();
  await messageBox(page).fill("   ");
  await expect(page.getByRole("button", { name: "Send" })).toBeDisabled();

  await page.screenshot({ path: testInfo.outputPath("1-start.png") });
});

test("the assistant's answers fill in the NDA", async ({ page }, testInfo) => {
  await mockChat(page, () => ({ reply: "Great, I've filled that in. Anything to change?", changes: filledIn }));
  await signInThroughUi(page);
  await chooseDocument(page, "mutual-nda");
  await say(page, "Acme and Globex are exploring a joint venture.");

  await expect(conversation(page)).toContainText("Acme and Globex are exploring a joint venture.");
  await expect(conversation(page)).toContainText("Great, I've filled that in.");
  await expect(messageBox(page)).toHaveValue("");

  const doc = preview(page);
  const sectionText = (heading: string) => doc.locator("h3", { hasText: heading }).locator("xpath=following-sibling::p[1]");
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
  await expect(sectionText("MNDA Modifications").locator("br")).toHaveCount(1);

  await page.screenshot({ path: testInfo.outputPath("2-filled.png"), fullPage: true });
});

test("sends the conversation, current fields and today's date each turn", async ({ page }) => {
  const bodies = await mockChat(page, (_, n) =>
    n === 0
      ? { reply: "Who signs for Acme?", changes: { party1: { company: "Acme, Inc." } } }
      : { reply: "Thanks!", changes: { party1: { name: "Jane Doe" } } },
  );
  await signInThroughUi(page);
  await chooseDocument(page, "mutual-nda");

  await say(page, "Acme and Globex");
  await expect(conversation(page)).toContainText("Who signs for Acme?");
  await say(page, "Jane Doe");
  await expect(conversation(page)).toContainText("Thanks!");

  // The greeting is never sent; the conversation starts with the user.
  expect(bodies[0].messages).toEqual([{ role: "user", content: "Acme and Globex" }]);
  expect(bodies[0].today).toBe(todayIso());
  expect(bodies[0].fields.effectiveDate).toBe(todayIso()); // defaults to today
  expect(bodies[0].fields.party1.company).toBe("");

  expect(bodies[1].messages).toEqual([
    { role: "user", content: "Acme and Globex" },
    { role: "assistant", content: "Who signs for Acme?" },
    { role: "user", content: "Jane Doe" },
  ]);
  // The fields from the first answer are sent back with the second message.
  expect(bodies[1].fields.party1.company).toBe("Acme, Inc.");
  await expect(tableRow(page, "Print Name")).toContainText("Jane Doe");
});

test("shows that the assistant is thinking and locks the message box meanwhile", async ({ page }) => {
  let answer!: () => void;
  const answered = new Promise<void>((resolve) => (answer = resolve));
  await mockChat(page, async () => {
    await answered;
    return { reply: "Done thinking." };
  });
  await signInThroughUi(page);
  await chooseDocument(page, "mutual-nda");
  await say(page, "Hello");

  await expect(page.getByRole("status").filter({ hasText: "Assistant is thinking" })).toBeVisible();
  await expect(messageBox(page)).toBeDisabled();

  answer();
  await expect(conversation(page)).toContainText("Done thinking.");
  await expect(page.getByRole("status").filter({ hasText: "Assistant is thinking" })).toHaveCount(0);
  await expect(messageBox(page)).toBeEnabled();
  await expect(messageBox(page)).toBeFocused();
});

test("an error shows the server's message, and Try again resends the same message", async ({ page }) => {
  const bodies = await mockChat(page, (_, n) =>
    n === 0 ? { status: 429, detail: "The assistant is busy right now." } : { reply: "Back now. Who are the parties?" },
  );
  await signInThroughUi(page);
  await chooseDocument(page, "mutual-nda");
  await say(page, "Hello");

  const alert = page.getByRole("alert").filter({ hasText: "The assistant is busy right now." });
  await expect(alert).toBeVisible();
  await alert.getByRole("button", { name: "Try again" }).click();

  await expect(conversation(page)).toContainText("Back now.");
  await expect(alert).toHaveCount(0);
  expect(bodies[1].messages).toEqual([{ role: "user", content: "Hello" }]);
  // Not duplicated. Each bubble starts with a screen-reader-only "You: " or "Assistant: ".
  await expect(conversation(page).getByText("You: Hello", { exact: true })).toHaveCount(1);
});

test("a lost connection shows a clear message", async ({ page }) => {
  await mockChat(page, () => "network-error");
  await signInThroughUi(page);
  await chooseDocument(page, "mutual-nda");
  await say(page, "Hello");
  await expect(page.getByRole("alert").filter({ hasText: "Couldn't reach the server" })).toBeVisible();
});

test("switching the agreement and confidentiality terms updates the NDA", async ({ page }) => {
  await mockChat(page, () => ({
    reply: "Done.",
    changes: { mndaTerm: "untilTerminated", confidentialityTerm: "perpetuity" },
  }));
  await signInThroughUi(page);
  await chooseDocument(page, "mutual-nda");
  await say(page, "Make it last until terminated, and keep things confidential forever.");

  await expect(preview(page)).toContainText("Continues until terminated in accordance with the terms of the MNDA.");
  await expect(preview(page)).toContainText("In perpetuity.");
});

test("shows HTML and Markdown as plain text, in the chat and in the NDA", async ({ page }) => {
  const attack = '<img src=x onerror="window.__hacked=1"> **bold** | pipe';
  await mockChat(page, () => ({ reply: `Noted: ${attack}`, changes: { party1: { company: attack } } }));
  await signInThroughUi(page);
  await chooseDocument(page, "mutual-nda");
  await say(page, attack);

  await expect(tableRow(page, "Company")).toContainText(attack);
  await expect(conversation(page)).toContainText(`Noted: ${attack}`);
  await expect(page.locator("img")).toHaveCount(0);
  await expect(tableRow(page, "Company").locator("strong")).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __hacked?: number }).__hacked)).toBeUndefined();
});

test("Enter sends, Shift+Enter adds a new line", async ({ page }) => {
  const bodies = await mockChat(page, () => ({ reply: "Got it." }));
  await signInThroughUi(page);
  await chooseDocument(page, "mutual-nda");

  await messageBox(page).fill("Line one");
  await messageBox(page).press("Shift+Enter");
  await messageBox(page).pressSequentially("Line two");
  await expect(messageBox(page)).toHaveValue("Line one\nLine two");
  expect(bodies).toHaveLength(0);

  await messageBox(page).press("Enter");
  await expect(conversation(page)).toContainText("Got it.");
  expect(bodies[0].messages[0].content).toBe("Line one\nLine two");
});

test("Download Markdown saves the completed NDA", async ({ page }) => {
  await mockChat(page, () => ({ reply: "All set.", changes: filledIn }));
  await signInThroughUi(page);
  await chooseDocument(page, "mutual-nda");
  await say(page, "Fill it all in");
  await expect(tableRow(page, "Company")).toContainText("Acme, Inc.");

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
  await mockChat(page, () => ({ reply: "All set.", changes: filledIn }));
  await signInThroughUi(page);
  await chooseDocument(page, "mutual-nda");
  await say(page, "Fill it all in");
  await expect(tableRow(page, "Company")).toContainText("Acme, Inc.");

  // Record the print call instead of opening a real dialog.
  await page.evaluate(() => {
    const w = window as unknown as { __printed: number };
    w.__printed = 0;
    window.print = () => void w.__printed++;
  });
  await page.getByRole("button", { name: "Download PDF" }).click();
  expect(await page.evaluate(() => (window as unknown as { __printed: number }).__printed)).toBe(1);

  // In print mode, the chat, header and buttons are hidden; the agreement remains.
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("heading", { name: "Draft with AI" })).toBeHidden();
  await expect(messageBox(page)).toBeHidden();
  await expect(page.getByRole("button", { name: "Download PDF" })).toBeHidden();
  await expect(page.getByText("Legal Document Creator")).toBeHidden();
  await expect(preview(page)).toBeVisible();

  await page.screenshot({ path: testInfo.outputPath("3-print-view.png"), fullPage: true });
  await page.pdf({ path: testInfo.outputPath("mutual-nda.pdf"), format: "Letter" });
});

test("works on a phone-sized screen", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockChat(page, () => ({ reply: "Noted.", changes: { party1: { company: "Acme, Inc." } } }));
  await signInThroughUi(page);
  await chooseDocument(page, "mutual-nda");
  await say(page, "Acme, Inc.");
  await expect(tableRow(page, "Company")).toContainText("Acme, Inc.");

  // Nothing should force the page wider than the screen.
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth).toBeLessThanOrEqual(390);

  await page.screenshot({ path: testInfo.outputPath("4-mobile.png") });
});

test("the agreement appears with the first filled-in detail, with blanks for the rest", async ({ page }, testInfo) => {
  await mockChat(page, () => ({
    reply: "Got it: Acme, Inc. What is your full name, as the person signing? (For example: Jane Doe)",
    changes: { party1: { company: "Acme, Inc." } },
  }));
  await signInThroughUi(page);
  await chooseDocument(page, "mutual-nda");
  await say(page, "Acme, Inc.");

  await expect(emptyDocument(page)).toHaveCount(0);
  await expect(preview(page).getByRole("heading", { level: 1, name: "Mutual Non-Disclosure Agreement" })).toBeVisible();
  await expect(tableRow(page, "Company")).toContainText("Acme, Inc.");
  await expect(tableRow(page, "Print Name")).toContainText("[Name]");
  await expect(preview(page)).toContainText("Governing Law: State of [Fill in state]");
  await expect(preview(page)).toContainText("Equitable Relief");
  await expect(page.getByRole("button", { name: "Download PDF" })).toBeVisible();

  await page.screenshot({ path: testInfo.outputPath("1b-first-detail.png") });
});

test("a reply that fills in nothing keeps the document area empty", async ({ page }) => {
  await mockChat(page, () => ({ reply: "No problem. What is your company's full legal name?" }));
  await signInThroughUi(page);
  await chooseDocument(page, "mutual-nda");
  await say(page, "Hi, what do you need from me?");

  await expect(conversation(page)).toContainText("No problem.");
  await expect(emptyDocument(page)).toBeVisible();
  await expect(preview(page)).toHaveCount(0);
});

test("on a wide screen the document is on the left and the chat takes at least half the width", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockChat(page, () => ({ reply: "unused" }));
  await signInThroughUi(page);
  await chooseDocument(page, "mutual-nda");

  const docBox = (await emptyDocument(page).boundingBox())!;
  const chatBox = (await conversation(page).boundingBox())!;
  expect(docBox.x).toBeLessThan(chatBox.x);
  // The chat panel (heading + conversation) is the larger half of the work area beside the sidebar.
  const panel = (await page.locator("aside").boundingBox())!;
  const workArea = (await page.locator("main").boundingBox())!;
  expect(panel.width).toBeGreaterThan(workArea.width / 2 - 40);
  expect(panel.width).toBeGreaterThan(docBox.width);
});

test("refreshing the page starts a fresh conversation and an empty document", async ({ page }) => {
  await mockChat(page, () => ({ reply: "Noted.", changes: { governingLaw: "Delaware" } }));
  await signInThroughUi(page);
  await chooseDocument(page, "mutual-nda");
  await say(page, "Delaware law please");
  await expect(preview(page)).toContainText("Governing Law: State of Delaware");

  await page.reload();
  await expect(conversation(page)).toContainText("What document do you need?");
  await expect(page.getByRole("button", { name: "Start over" })).toHaveCount(0);
  await expect(conversation(page)).not.toContainText("Delaware law please");
  await expect(emptyDocument(page)).toBeVisible();
  await expect(preview(page)).toHaveCount(0);
});

test("the checklist above the chat ticks off steps as answers come in", async ({ page }, testInfo) => {
  await mockChat(page, (_, n) =>
    n === 0
      ? { reply: "Got it. What is your full name?", changes: { party1: { company: "Acme, Inc." } } }
      : {
          reply: "Thanks. Why are the companies sharing information?",
          changes: { party1: { name: "Jane Doe", title: "CEO", noticeAddress: "legal@acme.com" } },
        },
  );
  await signInThroughUi(page);
  await chooseDocument(page, "mutual-nda");

  const steps = page.getByRole("list", { name: "Steps" });
  await expect(page.getByText("0 of 6 done")).toBeVisible();
  await expect(steps.getByRole("listitem")).toHaveText([
    /Your company/,
    /You/,
    /Other company/,
    /Purpose/,
    /Dates & terms/,
    /Law & courts/,
  ]);
  await expect(steps.getByRole("listitem").first()).toContainText("(to do)");

  await say(page, "Acme, Inc.");
  await expect(page.getByText("1 of 6 done")).toBeVisible();
  await expect(steps.getByRole("listitem").first()).toContainText("(done)");

  await say(page, "Jane Doe, CEO, legal@acme.com");
  await expect(page.getByText("2 of 6 done")).toBeVisible();

  // Accepting the default purpose (an unchanged value) still ticks it off.
  await page.unrouteAll();
  await mockChat(page, () => ({
    reply: "Great.",
    changes: { purpose: "Evaluating whether to enter into a business relationship with the other party." },
  }));
  await say(page, "yes, the default is fine");
  await expect(page.getByText("3 of 6 done")).toBeVisible();

  await page.screenshot({ path: testInfo.outputPath("5-checklist.png") });
});
