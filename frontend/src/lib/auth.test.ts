import { describe, expect, it } from "vitest";
import { AUTH_STORAGE_KEY, isLoginInputValid, isSignedIn, signIn, signOut, type KeyValueStore } from "./auth";

/** An in-memory stand-in for localStorage. */
function fakeStore(initial: Record<string, string> = {}): KeyValueStore & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

describe("isLoginInputValid", () => {
  it("rejects a blank or whitespace-only email", () => {
    expect(isLoginInputValid("", "secret")).toBe(false);
    expect(isLoginInputValid("   ", "secret")).toBe(false);
  });

  it("rejects an empty password", () => {
    expect(isLoginInputValid("jane@example.com", "")).toBe(false);
  });

  it("accepts any non-blank values, even ones that aren't real emails", () => {
    expect(isLoginInputValid("jane@example.com", "secret")).toBe(true);
    expect(isLoginInputValid("a", "b")).toBe(true);
    expect(isLoginInputValid("not an email", " ")).toBe(true);
  });
});

describe("signIn / signOut / isSignedIn", () => {
  it("starts signed out", () => {
    expect(isSignedIn(fakeStore())).toBe(false);
  });

  it("signs in and out", () => {
    const store = fakeStore();
    signIn(store);
    expect(isSignedIn(store)).toBe(true);
    signOut(store);
    expect(isSignedIn(store)).toBe(false);
  });

  it("stores only the flag", () => {
    const store = fakeStore();
    signIn(store);
    expect([...store.data.entries()]).toEqual([[AUTH_STORAGE_KEY, "1"]]);
  });

  it("signing out when already signed out is harmless", () => {
    const store = fakeStore();
    expect(() => signOut(store)).not.toThrow();
    expect(isSignedIn(store)).toBe(false);
  });

  it("treats any other stored value as signed out", () => {
    expect(isSignedIn(fakeStore({ [AUTH_STORAGE_KEY]: "0" }))).toBe(false);
    expect(isSignedIn(fakeStore({ [AUTH_STORAGE_KEY]: "true" }))).toBe(false);
  });

  it("treats storage that throws as signed out", () => {
    const broken: KeyValueStore = {
      getItem: () => {
        throw new Error("storage blocked");
      },
      setItem: () => {},
      removeItem: () => {},
    };
    expect(isSignedIn(broken)).toBe(false);
  });
});
