import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { validatePasswordPolicy } from "./password-policy";

describe("validatePasswordPolicy", () => {
  it("rejects short passwords", () => {
    const result = validatePasswordPolicy("Ab1");
    assert.equal(result.ok, false);
  });

  it("rejects letters-only", () => {
    const result = validatePasswordPolicy("abcdefghij");
    assert.equal(result.ok, false);
  });

  it("rejects numbers-only", () => {
    const result = validatePasswordPolicy("1234567890");
    assert.equal(result.ok, false);
  });

  it("accepts letter + number mix of length 10+", () => {
    const result = validatePasswordPolicy("Reign2026!");
    assert.equal(result.ok, true);
  });
});
