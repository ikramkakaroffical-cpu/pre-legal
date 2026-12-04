import { describe, expect, it } from "vitest";
import { validateCredentials } from "./auth";

describe("validateCredentials", () => {
  it("needs both an email and a password", () => {
    expect(validateCredentials("signin", "", "")).toBe("Enter your email and password.");
    expect(validateCredentials("signin", "  ", "secret")).toBe("Enter your email and password.");
    expect(validateCredentials("signup", "jane@acme.com", "")).toBe("Enter your email and password.");
  });

  it("lets the server judge sign-in details", () => {
    expect(validateCredentials("signin", "jane", "x")).toBeNull();
  });

  it("checks the email format and password length when signing up", () => {
    expect(validateCredentials("signup", "jane", "correct horse")).toBe("Enter a valid email address.");
    expect(validateCredentials("signup", "jane@acme.com", "short")).toBe("Use a password of at least 8 characters.");
    expect(validateCredentials("signup", " jane@acme.com ", "correct horse")).toBeNull();
  });
});
