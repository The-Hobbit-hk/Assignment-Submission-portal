/**
 * Shared password rules for self-serve reset (and future alignment).
 * Min 10 characters, at least one letter and one number.
 */
export const PASSWORD_MIN_LENGTH = 10;

export type PasswordPolicyResult =
  | { ok: true }
  | { ok: false; message: string };

export function validatePasswordPolicy(password: string): PasswordPolicyResult {
  const value = password.trim();
  if (value.length < PASSWORD_MIN_LENGTH) {
    return {
      ok: false,
      message: `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`,
    };
  }
  if (value.length > 100) {
    return { ok: false, message: "Password must be at most 100 characters." };
  }
  if (!/[A-Za-z]/.test(value)) {
    return { ok: false, message: "Password must include at least one letter." };
  }
  if (!/[0-9]/.test(value)) {
    return { ok: false, message: "Password must include at least one number." };
  }
  return { ok: true };
}
