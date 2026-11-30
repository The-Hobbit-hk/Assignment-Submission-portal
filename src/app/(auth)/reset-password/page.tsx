import { AuthLayout } from "@/components/layout/auth-layout";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export const metadata = {
  title: "Reset Password | Rotaract District 3131",
  description: "Choose a new password for your Rotaract District 3131 account.",
};

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";

  return (
    <AuthLayout
      title="Set a new password"
      subtitle="Use a strong password you have not used here before."
    >
      <ResetPasswordForm token={token} />
    </AuthLayout>
  );
}
