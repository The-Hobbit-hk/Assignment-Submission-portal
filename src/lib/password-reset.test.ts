import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildPasswordResetUrl,
  emailFromPasswordResetIdentifier,
  hashPasswordResetToken,
  passwordResetExpiresAt,
  passwordResetIdentifier,
  PASSWORD_RESET_TTL_MS,
} from "./password-reset";

describe("password-reset helpers", () => {
  it("normalizes identifier email", () => {
    assert.equal(
      passwordResetIdentifier("  Admin@Rotaract3131.org "),
      "password-reset:admin@rotaract3131.org"
    );
  });

  it("round-trips email from identifier", () => {
    const id = passwordResetIdentifier("club@example.com");
    assert.equal(emailFromPasswordResetIdentifier(id), "club@example.com");
    assert.equal(emailFromPasswordResetIdentifier("other:x"), null);
  });

  it("hashes tokens stably", () => {
    const a = hashPasswordResetToken("abc");
    const b = hashPasswordResetToken("abc");
    const c = hashPasswordResetToken("abd");
    assert.equal(a, b);
    assert.notEqual(a, c);
    assert.equal(a.length, 64);
  });

  it("sets expiry 30 minutes ahead", () => {
    const now = new Date("2026-11-30T12:00:00.000Z");
    const expires = passwordResetExpiresAt(now);
    assert.equal(expires.getTime() - now.getTime(), PASSWORD_RESET_TTL_MS);
  });

  it("builds reset URL with token query", () => {
    const url = buildPasswordResetUrl("https://www.rotaractdistrict3131.org/", "tok_123");
    assert.equal(
      url,
      "https://www.rotaractdistrict3131.org/reset-password?token=tok_123"
    );
  });
});
