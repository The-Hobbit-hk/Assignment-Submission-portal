/**
 * Provider-agnostic transactional mailer.
 * Resend when RESEND_API_KEY is set; otherwise logs in development only.
 */

export type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

export type SendEmailResult =
  | { ok: true; id?: string; mode: "resend" | "dev-log" }
  | { ok: false; error: string };

function mailFrom(): string {
  return (
    process.env.MAIL_FROM?.trim() ||
    "Rotaract District 3131 <noreply@rotaract3131.org>"
  );
}

export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const to = input.to.trim().toLowerCase();
  if (!to) {
    return { ok: false, error: "Missing recipient." };
  }

  if (!apiKey) {
    if (process.env.NODE_ENV === "production") {
      console.error(
        "[mailer] RESEND_API_KEY is not set; cannot send email in production."
      );
      return { ok: false, error: "Email delivery is not configured." };
    }
    console.info(
      `[mailer] RESEND_API_KEY missing (dev). Would send to ${to}\nSubject: ${input.subject}\n${input.text}`
    );
    return { ok: true, mode: "dev-log" };
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: mailFrom(),
        to: [to],
        subject: input.subject,
        html: input.html,
        text: input.text,
      }),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      console.error("[mailer] Resend error", response.status, body.slice(0, 500));
      return { ok: false, error: "Email provider rejected the message." };
    }

    const data = (await response.json().catch(() => null)) as { id?: string } | null;
    return { ok: true, id: data?.id, mode: "resend" };
  } catch (err) {
    console.error("[mailer] send failed", err);
    return { ok: false, error: "Failed to reach email provider." };
  }
}

export async function sendPasswordResetEmail(params: {
  to: string;
  resetUrl: string;
  expiresMinutes: number;
}): Promise<SendEmailResult> {
  const subject = "Reset your Rotaract District 3131 password";
  const text = [
    "You requested a password reset for your Rotaract District 3131 account.",
    "",
    `Open this link within ${params.expiresMinutes} minutes:`,
    params.resetUrl,
    "",
    "If you did not request this, you can ignore this email.",
  ].join("\n");

  const html = `
    <p>You requested a password reset for your <strong>Rotaract District 3131</strong> account.</p>
    <p><a href="${params.resetUrl}">Reset your password</a> (link expires in ${params.expiresMinutes} minutes).</p>
    <p>If you did not request this, you can ignore this email.</p>
  `.trim();

  return sendEmail({ to: params.to, subject, html, text });
}
