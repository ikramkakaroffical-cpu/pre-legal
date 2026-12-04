import { expect, type Page } from "@playwright/test";
import type { NdaFormData, Party } from "../src/lib/nda";

/** Sign in through the login page, the way a user would, and wait for the app to show. */
export async function signInThroughUi(page: Page, email = "jane@acme.com", password = "anything") {
  await page.goto("/login/");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}

export type ChatBody = {
  messages: { role: "user" | "assistant"; content: string }[];
  fields: NdaFormData;
  today: string;
};

export type FieldChanges = Partial<Omit<NdaFormData, "party1" | "party2">> & {
  party1?: Partial<Party>;
  party2?: Partial<Party>;
};

/** What a mocked chat turn returns: a reply plus field changes, or an HTTP error. */
export type MockTurn = { reply: string; changes?: FieldChanges } | { status: number; detail: string } | "network-error";

/**
 * Replace the real /api/chat (and so Claude) with `handler`. The handler gets each request body
 * and its number (0, 1, ...). Changes are merged into the request's fields, as the server does.
 * Returns the list of request bodies, for checking what the page sent.
 */
export async function mockChat(page: Page, handler: (body: ChatBody, n: number) => MockTurn | Promise<MockTurn>) {
  const bodies: ChatBody[] = [];
  await page.route("**/api/chat", async (route) => {
    const body = route.request().postDataJSON() as ChatBody;
    bodies.push(body);
    const turn = await handler(body, bodies.length - 1);
    if (turn === "network-error") return route.abort("failed");
    if ("status" in turn) return route.fulfill({ status: turn.status, json: { detail: turn.detail } });
    const { party1, party2, ...rest } = turn.changes ?? {};
    const fields = {
      ...body.fields,
      ...rest,
      party1: { ...body.fields.party1, ...party1 },
      party2: { ...body.fields.party2, ...party2 },
    };
    // Like the server, every given value counts as confirmed, even if it didn't change.
    const confirmed = [
      ...Object.keys(rest),
      ...Object.keys(party1 ?? {}).map((key) => `party1.${key}`),
      ...Object.keys(party2 ?? {}).map((key) => `party2.${key}`),
    ];
    return route.fulfill({ json: { reply: turn.reply, fields, updated: [], confirmed } });
  });
  return bodies;
}

/** Type a message in the chat and send it. */
export async function say(page: Page, text: string) {
  await page.getByLabel("Your message").fill(text);
  await page.getByRole("button", { name: "Send" }).click();
}

/** The chat's message list. */
export const conversation = (page: Page) => page.getByRole("log", { name: "Conversation" });
