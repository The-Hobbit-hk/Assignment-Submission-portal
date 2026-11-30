import { AuthLayout } from "@/components/layout/auth-layout";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const metadata = {
  title: "Forgot Password | Rotaract District 3131",
  description: "Reset your Rotaract District 3131 account password.",
};

export default function ForgotPasswordPage() {
  return (
    <AuthLayout
      title="Forgot your password?"
      subtitle="Enter your login email and we will send a reset link if the account exists."
    >
      <ForgotPasswordForm />
    </AuthLayout>
  );
}
